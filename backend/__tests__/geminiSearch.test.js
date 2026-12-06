const { geminiSearch, pickSearch, parseItems } = require('../src/providers/geminiSearch');
const { googleCse } = require('../src/providers/search');
const { depsFromEnv } = require('../src/config');

function answer(text, sites) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: sites.map((s) => ({ web: { uri: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${s}`, title: s } })) } }],
    }),
  };
}

describe('geminiSearch', () => {
  it('sends only the code (and brand/colour) with Google Search turned on', async () => {
    const calls = [];
    const s = geminiSearch({
      key: 'gem-key',
      fetchImpl: async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
        return answer('[]', []);
      },
    });
    const r = await s.lookup({ gtin: null, brand: 'Zara', styleCode: '7844/577/681', color: null, size: 'XL' });
    expect(r).toMatchObject({ status: 'ok', candidates: [], info: { listed: 0, sources: 0, kept: 0 } });
    expect(calls).toHaveLength(1);
    expect(calls[0].body.tools).toEqual([{ google_search: {} }]);
    const prompt = calls[0].body.contents[0].parts[0].text;
    expect(prompt).toContain('7844/577/681');
    expect(prompt).toContain('Zara');
    expect(calls[0].url).not.toContain('gem-key');
  });

  it('keeps only links on sites Google actually returned', async () => {
    const text = '```json\n' + JSON.stringify([
      { title: 'Linen blend shirt', brand: 'Zara', url: 'https://www.zara.com/ae/en/linen-shirt-p07844577.html', price: '149.00 AED', color: 'Ecru' },
      { title: 'Made-up listing', url: 'https://not-in-results.example/p/1' },
      { title: 'Not a link', url: 'javascript:alert(1)' },
    ]) + '\n```';
    const s = geminiSearch({ key: 'k', fetchImpl: async () => answer(text, ['zara.com']) });
    const r = await s.lookup({ brand: 'Zara', styleCode: '7844/577/681' });
    expect(r.status).toBe('ok');
    expect(r.candidates).toHaveLength(1);
    expect(r.candidates[0]).toMatchObject({ title: 'Linen blend shirt', url: 'https://www.zara.com/ae/en/linen-shirt-p07844577.html', price: '149.00 AED', color: 'Ecru', source: 'zara.com', sourceKind: 'webSearch' });
  });

  it('searches an Inditex article number without a brand, but not a short vague code', async () => {
    let n = 0;
    const s = geminiSearch({ key: 'k', fetchImpl: async () => (n++, answer('[]', [])) });
    expect((await s.lookup({ styleCode: '7844/577/681' })).status).toBe('ok');
    expect((await s.lookup({ styleCode: 'A12' })).status).toBe('skipped');
    expect((await s.lookup({ gtin: '4006381333931' })).status).toBe('skipped');
    expect(n).toBe(1);
  });

  it('is not configured without a key, and reports API errors', async () => {
    expect((await geminiSearch({}).lookup({ styleCode: '7844/577/681' })).status).toBe('notConfigured');
    const s = geminiSearch({ key: 'k', fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) }) });
    await expect(s.lookup({ brand: 'Zara', styleCode: '7844/577/681' })).rejects.toThrow('429');
  });

  it('moves to a model that really searches, skipping unknown names, and remembers it', async () => {
    const seen = [];
    const s = geminiSearch({
      key: 'k',
      fetchImpl: async (url) => {
        const m = url.match(/models\/([^:]+):/)[1];
        seen.push(m);
        if (m === 'gemini-3.1-flash-lite') return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '[{"title":"x","url":"https://www.zara.com/a-p07843577.html"}]' }] } }] }) };
        if (m === 'gemini-3.5-flash') return { ok: false, status: 404, json: async () => ({ error: { message: 'not found' } }) };
        return answer('[{"title":"Bomber jacket","url":"https://www.zara.com/ae/en/a-p07843577.html"}]', ['zara.com']);
      },
    });
    const r = await s.lookup({ brand: 'Zara', styleCode: '7843/577/681' });
    expect(seen).toEqual(['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview']);
    expect(r.candidates).toHaveLength(1);
    expect(r.info.model).toBe('gemini-3-flash-preview');
    seen.length = 0;
    await s.lookup({ brand: 'Zara', styleCode: '7843/577/681' });
    expect(seen).toEqual(['gemini-3-flash-preview']);
  });

  it('reads JSON loosely and ignores junk', () => {
    expect(parseItems('Here you go: [{"title":"a"}]')).toEqual([{ title: 'a' }]);
    expect(parseItems('no results')).toEqual([]);
    expect(parseItems('[not json')).toEqual([]);
  });
});

describe('search provider choice', () => {
  it('prefers Google Custom Search when configured, else Gemini', () => {
    const gem = geminiSearch({ key: 'k' });
    expect(pickSearch(googleCse({ key: 'a', cx: 'b' }), gem).id).toBe('googleCse');
    expect(pickSearch(googleCse({}), gem).id).toBe('geminiSearch');
    expect(depsFromEnv({ GEMINI_API_KEY: 'g' }).search.id).toBe('geminiSearch');
    expect(depsFromEnv({ GEMINI_API_KEY: 'g', SEARCH_WITH_GEMINI: 'off' }).search.configured).toBe(false);
    expect(depsFromEnv({ GEMINI_API_KEY: 'g', GOOGLE_CSE_KEY: 'a', GOOGLE_CSE_ID: 'b' }).search.id).toBe('googleCse');
  });
});
