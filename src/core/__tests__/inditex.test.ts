import { parseInditexCode, parseTagText } from '../tag';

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
