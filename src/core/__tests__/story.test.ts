import { blankStory, drawStoryPhoto, layoutStory, STORY_HEIGHT, STORY_WIDTH, STORY_WORDMARK, type StoryFrame } from '../story';
import { fromItems } from '../wear';

function overlaps(a: StoryFrame, b: StoryFrame) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

it('fits every layer and accessory onto one Story board', () => {
  const pieces = fromItems(
    { top: 'tee', bottom: 'trousers', outerwear: 'coat', shoes: 'loafers', accessory: 'bag' },
    ['belt', 'earrings', 'scarf'],
    ['shirt', 'sweater'],
  );
  const layout = layoutStory(pieces);
  expect(layout.map(({ id }) => id).sort()).toEqual(pieces.map(({ id }) => id).sort());
  expect(layout.find(({ id }) => id === 'tee')!.frame.width).toBeGreaterThan(layout.find(({ id }) => id === 'coat')!.frame.width);
  for (const [index, { frame }] of layout.entries()) {
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.y).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(STORY_WIDTH);
    expect(frame.y + frame.height).toBeLessThanOrEqual(STORY_HEIGHT);
    expect(overlaps(frame, STORY_WORDMARK)).toBe(false);
    expect(layout.slice(index + 1).some((other) => overlaps(frame, other.frame))).toBe(false);
  }
});

it('centres a single dress and keeps its aspect ratio when compositing', () => {
  const [{ frame }] = layoutStory(fromItems({ dress: 'dress' }));
  expect(frame.x + frame.width / 2).toBe(STORY_WIDTH / 2);
  const canvas = blankStory();
  drawStoryPhoto(canvas, { width: 2, height: 1, data: Uint8Array.from([200, 50, 0, 0, 0, 0, 0, 128]) }, { x: 10, y: 10, width: 4, height: 4 });
  const pixel = (x: number, y: number) => Array.from(canvas.data.slice((y * canvas.width + x) * 4, (y * canvas.width + x) * 4 + 4));
  expect(pixel(10, 11)).toEqual([247, 243, 235, 255]);
  expect(pixel(12, 11)).toEqual([123, 121, 117, 255]);
  expect(pixel(12, 10)).toEqual([247, 243, 235, 255]);
  expect(pixel(12, 13)).toEqual([247, 243, 235, 255]);
  expect([canvas.width, canvas.height]).toEqual([1080, 1920]);
});
