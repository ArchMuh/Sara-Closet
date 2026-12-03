import type { Garment } from '../types';

let n = 0;
export function garment(p: Partial<Garment> & Pick<Garment, 'category'>): Garment {
  n++;
  return {
    id: p.id ?? `g${n}`,
    isSample: false,
    subcategory: null,
    primaryColor: null,
    accentColors: [],
    pattern: null,
    styles: [],
    formality: null,
    seasons: [],
    sleeve: null,
    length: null,
    brand: null,
    size: null,
    material: null,
    productCode: null,
    productUrl: null,
    lookupSource: null,
    notes: null,
    photo: { kind: 'file', path: `closet/${p.id ?? n}/display.jpg` },
    originalPhoto: null,
    cutoutPhoto: null,
    crop: null,
    backgroundRemoved: false,
    timesWorn: 0,
    lastWornAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...p,
  };
}
