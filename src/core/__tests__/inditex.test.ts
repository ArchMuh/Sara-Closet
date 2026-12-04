import { brandDomain, brandSearchQuery, parseInditexCode, parseTagText } from '../tag';

describe('Inditex (Zara, Stradivarius…) tags', () => {
  it('reads the article reference and size from the 14-digit tag barcode', () => {
    expect(parseInditexCode('06704441010027')).toEqual({ reference: '6704/441/010', sizeCode: '02', size: 'S' });
    expect(parseInditexCode('08372144250033')).toEqual({ reference: '8372/144/250', sizeCode: '03', size: 'M' });
    expect(parseInditexCode('08372144250034')).toBeNull(); // bad check digit
    expect(parseInditexCode('4006381333931')).toBeNull(); // ordinary EAN-13
  });

  it('reads the brand from the website on the tag and a DHS price', () => {
    const p = parseTagText('TALLA/SIZE/TAILLE\nS\nArt. 6704/441/010\nwww.stradivarius.com\n189.00 DHS');
    expect(p.brandGuess).toBe('Stradivarius');
    expect(p.price).toBe('189.00 DHS');
  });

  it("doesn't read the LE in TAILLE as a currency", () => {
    expect(parseTagText('TALLA/SIZE/TAILLE 26').price).toBeNull();
  });
});

describe('brand site search', () => {
  it('searches the brand’s own site by model/quality', () => {
    expect(brandSearchQuery('Stradivarius', '6704/441/010')).toBe('site:stradivarius.com "6704/441"');
    expect(brandSearchQuery('Pull&Bear', '1234/567/800')).toBe('site:pullandbear.com "1234/567"');
    expect(brandDomain('massimo dutti')).toBe('massimodutti.com');
  });
  it('falls back to a plain search for unknown brands', () => {
    expect(brandSearchQuery('Acme', 'AB-12')).toBe('Acme AB-12');
    expect(brandSearchQuery('', '', '012345678905')).toBe('012345678905');
  });
});
