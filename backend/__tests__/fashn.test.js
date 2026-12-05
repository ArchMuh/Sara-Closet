const { createServer } = require('../src/server');
const { fashn } = require('../src/providers/fashn');
const { fashnStepPrompt, baseModelPrompt } = require('../src/prompts');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 7)]).toString('base64');
const IMG = { mimeType: 'image/jpeg', data: 'AAAA' };

function fakeApi(statuses, { runStatus = 200, runJson = { id: 'pred-1', error: null } } = {}) {
  const calls = [];
  let i = 0;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init, body: init.body ? JSON.parse(init.body) : null });
    if (String(url).endsWith('/run')) return { ok: runStatus < 400, status: runStatus, json: async () => runJson };
    const s = statuses[Math.min(i++, statuses.length - 1)];
    return { ok: true, status: 200, json: async () => s };
  };
  return { calls, fetchImpl };
}

describe('fashn provider', () => {
  const opts = { pollMs: 0, sleep: async () => {} };

  it('runs tryon-max with data URIs and the key in a header, polls, and returns the base64 image', async () => {
    const api = fakeApi([{ id: 'pred-1', status: 'processing' }, { id: 'pred-1', status: 'completed', output: [`data:image/png;base64,${PNG}`], error: null }]);
    const f = fashn({ key: 'fa-key', fetchImpl: api.fetchImpl, ...opts });
    const out = await f.tryOn({ person: IMG, product: { mimeType: 'image/png', data: 'BBBB' }, prompt: 'Put on the shirt.' });
    expect(out).toEqual({ mimeType: 'image/png', data: PNG });
    const run = api.calls[0];
    expect(run.url).toBe('https://api.fashn.ai/v1/run');
    expect(run.init.headers.Authorization).toBe('Bearer fa-key');
    expect(run.url).not.toContain('fa-key');
    expect(run.body).toEqual({
      model_name: 'tryon-max',
      inputs: { model_image: 'data:image/jpeg;base64,AAAA', product_image: 'data:image/png;base64,BBBB', return_base64: true, prompt: 'Put on the shirt.' },
    });
    expect(api.calls[1].url).toBe('https://api.fashn.ai/v1/status/pred-1');
    expect(api.calls).toHaveLength(3);
  });

  it('accepts bare base64 output', async () => {
    const api = fakeApi([{ status: 'completed', output: [PNG] }]);
    const out = await fashn({ key: 'k', fetchImpl: api.fetchImpl, ...opts }).tryOn({ person: IMG, product: IMG });
    expect(out.mimeType).toBe('image/png');
  });

  it('reports a failed run with its message', async () => {
    const api = fakeApi([{ status: 'failed', error: { name: 'ImageLoadError', message: 'cannot read model image' } }]);
    await expect(fashn({ key: 'k', fetchImpl: api.fetchImpl, ...opts }).tryOn({ person: IMG, product: IMG })).rejects.toThrow('FASHN: ImageLoadError: cannot read model image');
  });

  it('reports a rejected run (e.g. no credits)', async () => {
    const api = fakeApi([], { runStatus: 402, runJson: { error: 'Insufficient credits' } });
    await expect(fashn({ key: 'k', fetchImpl: api.fetchImpl, ...opts }).tryOn({ person: IMG, product: IMG })).rejects.toThrow('Insufficient credits');
  });

  it('times out', async () => {
    let t = 0;
    const api = fakeApi([{ status: 'processing' }]);
    const f = fashn({ key: 'k', fetchImpl: api.fetchImpl, pollMs: 0, sleep: async () => {}, timeoutMs: 1000, now: () => (t += 400) });
    await expect(f.tryOn({ person: IMG, product: IMG })).rejects.toThrow('timed out');
  });

  it('is not configured without a key', () => {
    expect(fashn({}).configured).toBe(false);
  });
});

describe('fashn prompts', () => {
  it('says what a layer goes over and under', () => {
    const p = fashnStepPrompt({ slot: 'top', label: 'Cream cable-knit cardigan', over: 'blue striped shirt', under: 'black leather jacket' });
    expect(p).toContain('Put on the Cream cable-knit cardigan.');
    expect(p).toContain('over the blue striped shirt');
    expect(p).toContain('under the black leather jacket');
    expect(p).toContain('unbuttoned');
  });
  it('builds a plain base model with the measurements', () => {
    const p = baseModelPrompt({ person: 'man', body: 'height 180 cm, weight 92 kg' });
    expect(p).toContain('of a man');
    expect(p).toContain('height 180 cm, weight 92 kg');
    expect(p).toContain('plain, close-fitting basics');
  });
});

describe('fashn routes', () => {
  let ctx;
  const seen = [];
  const image = { configured: true, generate: async (req) => { seen.push(req); return { mimeType: 'image/png', data: PNG }; } };
  const tryon = { configured: true, tryOn: async (req) => { seen.push(req); return { mimeType: 'image/jpeg', data: 'CCCC' }; } };
  const start = (deps) => new Promise((resolve) => { const server = createServer(deps); server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })); });
  beforeAll(async () => { ctx = await start({ image, tryon, accessCode: 'code' }); });
  afterAll(() => ctx.server.close());
  const post = (path, body, code = 'code') => fetch(ctx.base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sara-access': code }, body: JSON.stringify(body) });

  it('dresses one piece with a prompt built on the server', async () => {
    const res = await post('/v1/tryon/fashn', { person: IMG, product: IMG, slot: 'outerwear', label: 'Black biker jacket', over: 'cream cardigan' });
    expect(res.status).toBe(200);
    expect((await res.json()).image).toEqual({ mimeType: 'image/jpeg', data: 'CCCC' });
    const req = seen.pop();
    expect(req.person).toEqual(IMG);
    expect(req.prompt).toContain('Put on the Black biker jacket.');
    expect(req.prompt).toContain('over the cream cardigan');
  });

  it('needs the access code and both photos', async () => {
    expect((await post('/v1/tryon/fashn', { person: IMG, product: IMG }, 'nope')).status).toBe(401);
    expect((await post('/v1/tryon/fashn', { person: IMG })).status).toBe(400);
  });

  it('makes a base model with Gemini', async () => {
    const res = await post('/v1/tryon/base', { person: 'woman', body: 'height 165 cm' });
    expect(res.status).toBe(200);
    const req = seen.pop();
    expect(req.images).toEqual([]);
    expect(req.keepIdentity).toBe(true);
    expect(req.prompt).toContain('height 165 cm');
  });

  it('says when FASHN is not set up', async () => {
    const off = await start({ image, tryon: { configured: false }, accessCode: null });
    const res = await fetch(off.base + '/v1/tryon/fashn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ person: IMG, product: IMG }) });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain('FASHN_API_KEY');
    off.server.close();
  });
});
