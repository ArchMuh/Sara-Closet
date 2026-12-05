const { createServer } = require('../src/server');
const { retailerFeed } = require('../src/providers/feed');
const { upcItemDb } = require('../src/providers/upcitemdb');
const { googleCse } = require('../src/providers/search');
const { sanitizeQuery } = require('../src/validate');

function start(deps) {
  const server = createServer(deps);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

const FEED = [
  { title: 'Wide-leg trousers', brand: 'Acme', gtin: '4006381333931', styleCode: 'AC-1234', color: 'Navy', size: 'M', url: 'https://shop.example/acme-1234', retailer: 'Example Store' },
  { title: 'Silk blouse', brand: 'Other', styleCode: 'OT-5555', color: 'Ivory', url: 'https://shop.example/ot-5555' },
];

describe('sanitizeQuery', () => {
  it('keeps only lookup identifiers', () => {
    const q = sanitizeQuery({ gtin: '4006381333931', brand: ' Acme ', styleCode: 'AC-1234', photo: 'data:image/jpeg;base64,xxx', notes: 'private' });
    expect(q).toEqual({ gtin: '4006381333931', brand: 'Acme', styleCode: 'AC-1234', color: null, size: null });
  });
  it('drops malformed barcodes', () => {
    expect(sanitizeQuery({ gtin: '12ab' }).gtin).toBeNull();
  });
});

describe('lookup server', () => {
  let ctx;
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), headers: init && init.headers });
    if (String(url).includes('upcitemdb')) {
      return { ok: true, status: 200, json: async () => ({ items: [{ title: 'Acme trousers', brand: 'Acme', ean: '4006381333931', color: 'Navy' }] }) };
    }
    return { ok: true, status: 200, json: async () => ({ items: [{ title: 'Acme AC-1234 trousers', link: 'https://www.example.com/p/ac-1234' }] }) };
  };

  beforeAll(async () => {
    ctx = await start({
      barcode: upcItemDb({ key: 'secret-key', fetchImpl: fakeFetch }),
      feed: retailerFeed({ rows: FEED }),
      search: googleCse({ key: 'cse-key', cx: 'cx-id', fetchImpl: fakeFetch }),
      rateLimitPerMin: 5,
    });
  });
  afterAll(() => new Promise((r) => ctx.server.close(r)));

  it('reports provider configuration on /v1/health without exposing keys', async () => {
    const res = await fetch(`${ctx.base}/v1/health`);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(text).providers).toEqual({ barcode: 'ok', feed: 'ok', search: 'ok', image: 'notConfigured', fashn: 'notConfigured' });
    expect(text).not.toContain('secret-key');
  });

  it('returns raw candidates from every source and never echoes keys', async () => {
    const res = await fetch(`${ctx.base}/v1/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gtin: '4006381333931', brand: 'Acme', styleCode: 'AC-1234', color: 'Navy' }),
    });
    const text = await res.text();
    const json = JSON.parse(text);
    expect(res.status).toBe(200);
    expect(json.providers).toEqual({ barcode: 'ok', feed: 'ok', search: 'ok' });
    const kinds = json.candidates.map((c) => c.sourceKind).sort();
    expect(kinds).toEqual(['barcodeDatabase', 'retailerFeed', 'webSearch']);
    expect(text).not.toContain('secret-key');
    expect(text).not.toContain('cse-key');
    // the paid key goes to the provider in a header, not in the URL
    const upc = seen.find((s) => s.url.includes('upcitemdb'));
    expect(upc.url).not.toContain('secret-key');
    expect(upc.headers.user_key).toBe('secret-key');
  });

  it('rejects requests without an identifier', async () => {
    const res = await fetch(`${ctx.base}/v1/lookup`, { method: 'POST', body: JSON.stringify({ brand: 'Acme' }) });
    expect(res.status).toBe(400);
  });

  it('rejects oversized bodies', async () => {
    const res = await fetch(`${ctx.base}/v1/lookup`, { method: 'POST', body: JSON.stringify({ gtin: '4006381333931', pad: 'x'.repeat(10000) }) }).catch(() => ({ status: 413 }));
    expect(res.status).toBe(413);
  });

  it('rate-limits a single client', async () => {
    let last = 0;
    for (let i = 0; i < 8; i++) {
      const res = await fetch(`${ctx.base}/v1/lookup`, { method: 'POST', body: JSON.stringify({ styleCode: 'OT-5555' }) });
      last = res.status;
    }
    expect(last).toBe(429);
  });
});

describe('provider failures', () => {
  it('reports a failing provider as error and still answers', async () => {
    const broken = { id: 'x', configured: true, lookup: async () => { throw new Error('boom'); } };
    const ctx = await start({ barcode: broken, feed: retailerFeed({ rows: FEED }), search: googleCse({}) });
    try {
      const res = await fetch(`${ctx.base}/v1/lookup`, { method: 'POST', body: JSON.stringify({ gtin: '4006381333931' }) });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.providers.barcode).toBe('error');
      expect(json.providers.search).toBe('notConfigured');
      expect(json.candidates).toHaveLength(1);
    } finally {
      await new Promise((r) => ctx.server.close(r));
    }
  });

  it('search is skipped without brand and style code (never sends a vague query)', async () => {
    const s = googleCse({ key: 'k', cx: 'c', fetchImpl: async () => { throw new Error('should not be called'); } });
    expect((await s.lookup(sanitizeQuery({ gtin: '4006381333931' }))).status).toBe('skipped');
  });
});
