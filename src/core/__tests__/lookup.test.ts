import { classifyAll, classifyCandidate, type ProductCandidate } from '../match';
import { expandUpcE, gtinCheckDigitValid, parseGtin, parseTagText } from '../tag';

describe('GTIN / UPC / EAN', () => {
  it('validates check digits', () => {
    expect(gtinCheckDigitValid('4006381333931')).toBe(true); // EAN-13
    expect(gtinCheckDigitValid('036000291452')).toBe(true); // UPC-A
    expect(gtinCheckDigitValid('96385074')).toBe(true); // EAN-8
    expect(gtinCheckDigitValid('4006381333932')).toBe(false);
  });

  it('rejects bad barcodes with a reason', () => {
    expect(parseGtin('4006381333932')).toEqual({ ok: false, reason: 'badCheckDigit' });
    expect(parseGtin('12345')).toEqual({ ok: false, reason: 'badLength' });
    expect(parseGtin('ABC123')).toEqual({ ok: false, reason: 'notNumeric' });
    expect(parseGtin('SKU-99812', 'code128')).toEqual({ ok: false, reason: 'unsupportedSymbology' });
  });

  it('normalises UPC-A and EAN-13 to the same GTIN-14', () => {
    const a = parseGtin('036000291452');
    const b = parseGtin('0036000291452');
    expect(a.ok && b.ok && a.info.gtin14 === b.info.gtin14).toBe(true);
  });

  it('expands UPC-E', () => {
    expect(expandUpcE('04252614')).toBe('042100005264');
    const r = parseGtin('04252614', 'upc_e');
    expect(r.ok).toBe(true);
  });

  it('flags store-specific (restricted circulation) codes', () => {
    const r = parseGtin('2012345678903');
    expect(r.ok && r.info.storeSpecific).toBe(true);
    const r2 = parseGtin('4006381333931');
    expect(r2.ok && r2.info.storeSpecific).toBe(false);
  });
});

describe('price-tag OCR parsing', () => {
  it('reads style code, size, colour, barcode and price', () => {
    const tag = `NORDLINE\nSTYLE NO: NL-48213-02\nCOLOUR: NAVY\nSIZE: M\n4006381333931\nAED 189.00`;
    const p = parseTagText(tag);
    expect(p.brandGuess).toBe('NORDLINE');
    expect(p.styleCode).toBe('NL-48213-02');
    expect(p.color).toBe('navy');
    expect(p.size).toBe('M');
    expect(p.barcode).toBe('4006381333931');
    expect(p.price).toBe('AED 189.00');
  });

  it('handles EU numeric sizes and art. numbers', () => {
    const p = parseTagText('ART. 5562/301/800\nEU 38\nblack');
    expect(p.styleCode).toBe('5562/301/800');
    expect(p.size).toBe('EU 38');
    expect(p.color).toBe('black');
  });

  it('returns nulls when the text is unreadable', () => {
    const p = parseTagText('~~ ## ..');
    expect(p).toEqual({ barcode: null, styleCode: null, size: null, color: null, brandGuess: null, price: null });
  });

  it('ignores digit runs that are not valid barcodes', () => {
    expect(parseTagText('1234567890123').barcode).toBeNull();
  });
});

const db = (p: Partial<ProductCandidate>): ProductCandidate => ({
  title: 'Item', source: 'TestDB', sourceKind: 'barcodeDatabase', ...p,
});

describe('match classification', () => {
  it('exact: same GTIN from a database, no conflicts', () => {
    const r = classifyCandidate({ gtin: '036000291452', color: 'navy', size: 'M' }, db({ gtins: ['0036000291452'], color: 'Navy', size: 'M' }));
    expect(r.level).toBe('exact');
  });

  it('same GTIN but conflicting size → possible, with the conflict listed', () => {
    const r = classifyCandidate({ gtin: '036000291452', size: 'M' }, db({ gtins: ['036000291452'], size: 'L' }));
    expect(r.level).toBe('possible');
    expect(r.conflicts).toContain('size');
  });

  it('colour synonyms do not conflict; different colours do', () => {
    expect(classifyCandidate({ gtin: '036000291452', color: 'gray' }, db({ gtins: ['036000291452'], color: 'Heather Grey' })).level).toBe('exact');
    expect(classifyCandidate({ gtin: '036000291452', color: 'red' }, db({ gtins: ['036000291452'], color: 'Black' })).conflicts).toContain('color');
  });

  it('web search is never exact, even with the barcode in it', () => {
    const r = classifyCandidate({ gtin: '036000291452' }, db({ gtins: ['036000291452'], sourceKind: 'webSearch' }));
    expect(r.level).toBe('possible');
  });

  it('retailer feed: brand + exact style code → exact; similar item → not found', () => {
    const q = { brand: 'Nordline', styleCode: 'NL-48213-02', color: 'navy' };
    expect(classifyCandidate(q, db({ brand: 'NORDLINE', styleCode: 'nl4821302', color: 'navy', sourceKind: 'retailerFeed' })).level).toBe('exact');
    expect(classifyCandidate(q, db({ brand: 'Nordline', styleCode: 'NL-48999-01', title: 'Navy knit sweater', sourceKind: 'retailerFeed' })).level).toBe('notFound');
  });

  it('style code mentioned in a search title → possible', () => {
    const r = classifyCandidate({ brand: 'Nordline', styleCode: 'NL-48213-02' }, db({ title: 'Nordline NL-48213-02 wool sweater', sourceKind: 'webSearch' }));
    expect(r.level).toBe('possible');
  });

  it('different brand with same code → not exact', () => {
    const r = classifyCandidate({ brand: 'Nordline', styleCode: 'AB12345' }, db({ brand: 'Other', styleCode: 'AB12345', sourceKind: 'retailerFeed' }));
    expect(r.level).not.toBe('exact');
  });

  it('two different products claiming the same barcode → ambiguous, downgraded to possible', () => {
    const out = classifyAll({ gtin: '036000291452' }, [
      db({ gtins: ['036000291452'], title: 'Linen shirt' }),
      db({ gtins: ['036000291452'], title: 'Running shoe' }),
    ]);
    expect(out.level).toBe('possible');
    expect(out.results.every((r) => r.level === 'possible')).toBe(true);
  });

  it('nothing relevant → not found', () => {
    expect(classifyAll({ gtin: '036000291452' }, [db({ gtins: ['4006381333931'] })]).level).toBe('notFound');
    expect(classifyAll({ gtin: '036000291452' }, []).level).toBe('notFound');
  });
});
