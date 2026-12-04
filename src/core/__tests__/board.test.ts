import { BOARD_BOTTOM, BOARD_TOP, BOARD_W, layoutBoard, type BoardBox } from '../board';
import { fromItems } from '../wear';

function overlaps(a: BoardBox, b: BoardBox) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function checkSane(boxes: BoardBox[]) {
  for (const b of boxes) {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(BOARD_W);
    expect(b.y).toBeGreaterThanOrEqual(BOARD_TOP);
    expect(b.y + b.h).toBeLessThanOrEqual(BOARD_BOTTOM + 2);
    expect(b.w).toBeGreaterThan(100);
    expect(b.h).toBeGreaterThan(100);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j])).toBe(false);
}

describe('layoutBoard', () => {
  it('puts the coat over the trousers in the main column, the rest at the side', () => {
    const worn = fromItems({ outerwear: 'coat', top: 'tee', bottom: 'jeans', shoes: 'boots', accessory: 'bag' });
    const boxes = layoutBoard(worn);
    checkSane(boxes);
    expect(boxes.map((b) => b.id).sort()).toEqual(['bag', 'boots', 'coat', 'jeans', 'tee']);
    const byId = Object.fromEntries(boxes.map((b) => [b.id, b]));
    expect(byId.coat.x).toBe(byId.jeans.x);
    expect(byId.coat.y).toBeLessThan(byId.jeans.y);
    expect(byId.tee.x).toBeGreaterThan(byId.coat.x);
    expect(byId.boots.y).toBeGreaterThan(byId.bag.y);
    expect(byId.coat.w).toBeGreaterThan(byId.tee.w);
  });

  it('gives a dress the whole main column', () => {
    const boxes = layoutBoard(fromItems({ dress: 'dress', shoes: 'heels' }));
    checkSane(boxes);
    const dress = boxes.find((b) => b.id === 'dress')!;
    expect(dress.h).toBe(BOARD_BOTTOM - BOARD_TOP);
  });

  it('centres a look with nothing for the side column', () => {
    const boxes = layoutBoard(fromItems({ top: 'tee', bottom: 'jeans' }));
    checkSane(boxes);
    const tee = boxes[0];
    expect(tee.x + tee.w / 2).toBeCloseTo(BOARD_W / 2, 0);
  });

  it('places layered tops and several accessories without overlap', () => {
    const worn = fromItems({ top: 'tee', bottom: 'jeans', shoes: 'sneakers', accessory: 'cap' }, ['belt', 'watch'], ['shirt', 'sweater']);
    const boxes = layoutBoard(worn);
    checkSane(boxes);
    expect(boxes).toHaveLength(worn.length);
    expect(boxes.find((b) => b.id === 'sweater')!.x).toBe(boxes.find((b) => b.id === 'jeans')!.x);
  });

  it('handles an empty look', () => {
    expect(layoutBoard([])).toEqual([]);
  });
});
