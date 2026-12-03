import { lookupProduct, minimalQuery, normalizeBaseUrl, sanitizeCandidates } from '../lookup';

// ts-jest hoists jest.mock above the import.
jest.mock('expo-network', () => ({ getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }) }));

describe('lookup client', () => {
  it('is off unless the user enables it', async () => {
    expect(await lookupProduct({ lookupEnabled: false, lookupUrl: 'https://x.example' }, { gtin: '4006381333931' })).toEqual({ kind: 'off' });
  });

  it('reports a missing server instead of pretending', async () => {
    expect(await lookupProduct({ lookupEnabled: true, lookupUrl: '' }, { brand: 'Acme', styleCode: 'AC-1234' })).toEqual({ kind: 'notConfigured' });
    expect(normalizeBaseUrl('not a url')).toBeNull();
    expect(normalizeBaseUrl('https://lookup.example.com/')).toBe('https://lookup.example.com');
  });

  it('sends only identifier fields', () => {
    const q = minimalQuery({ gtin: '4006381333931', brand: 'Acme', styleCode: 'AC-1', color: 'navy', size: 'M', ...({ notes: 'secret', photo: 'x' } as object) });
    expect(Object.keys(q).sort()).toEqual(['brand', 'color', 'gtin', 'size', 'styleCode']);
  });

  it('drops malformed or unsafe server candidates', () => {
    const out = sanitizeCandidates([
      { title: 'OK', source: 'Feed', sourceKind: 'retailerFeed', url: 'javascript:alert(1)' },
      { title: 'No kind', source: 'X' },
      { title: 'Bad kind', source: 'X', sourceKind: 'exact' },
      'junk',
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].url).toBeNull();
  });

  it('classifies on the device: a server cannot promote web results to exact', async () => {
    const realFetch = global.fetch;
    global.fetch = (async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ title: 'Acme AC-1234', brand: 'Acme', styleCode: 'AC-1234', source: 'example.com', sourceKind: 'webSearch', level: 'exact' }],
        providers: { barcode: 'skipped', search: 'ok' },
      }),
    })) as unknown as typeof fetch;
    try {
      const r = await lookupProduct({ lookupEnabled: true, lookupUrl: 'https://lookup.example.com' }, { brand: 'Acme', styleCode: 'AC-1234' });
      expect(r.kind).toBe('done');
      if (r.kind === 'done') expect(r.result.level).toBe('possible');
    } finally {
      global.fetch = realFetch;
    }
  });

  it('looks barcodes up for free without a server, sending only the barcode', async () => {
    const calls: string[] = [];
    const orig = global.fetch;
    global.fetch = jest.fn(async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [{ title: 'Denim jacket', brand: 'Acme', ean: '4006381333931', color: 'Black', offers: [{ link: 'https://shop.example/p/1' }] }] }),
      };
    }) as unknown as typeof fetch;
    try {
      const r = await lookupProduct({ lookupEnabled: true, lookupUrl: '' }, { gtin: '4006381333931', brand: 'Acme', size: 'M' });
      expect(calls).toEqual(['https://api.upcitemdb.com/prod/trial/lookup?upc=4006381333931']);
      expect(r.kind).toBe('done');
      if (r.kind === 'done') {
        expect(r.result.results[0].level).toBe('exact');
        expect(r.result.results[0].candidate.url).toBe('https://shop.example/p/1');
      }
    } finally {
      global.fetch = orig;
    }
  });
});
