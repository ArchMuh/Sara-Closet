import { describeBody, EMPTY_BODY, hasBody, parseMeasure, toDisplay } from '../body';

describe('measurements', () => {
  it('parses metric, imperial, feet-inches and comma decimals', () => {
    expect(parseMeasure('heightCm', '178', false)).toBe(178);
    expect(parseMeasure('heightCm', `5'10`, true)).toBeCloseTo(177.8);
    expect(parseMeasure('heightCm', '5 ft 10', false)).toBeCloseTo(177.8);
    expect(parseMeasure('weightKg', '180', true)).toBeCloseTo(81.6, 1);
    expect(parseMeasure('waistCm', '81,5', false)).toBe(81.5);
    expect(parseMeasure('waistCm', '32', true)).toBeCloseTo(81.3, 1);
  });
  it('rejects typos and treats empty as cleared', () => {
    expect(parseMeasure('heightCm', '1780', false)).toBeUndefined();
    expect(parseMeasure('heightCm', 'tall', false)).toBeUndefined();
    expect(parseMeasure('heightCm', '  ', false)).toBeNull();
  });
  it('shows values in the chosen unit', () => {
    expect(toDisplay('heightCm', 177.8, false)).toBe('178');
    expect(toDisplay('heightCm', 177.8, true)).toBe('70');
    expect(toDisplay('weightKg', 81.6, true)).toBe('180');
    expect(toDisplay('chestCm', null, true)).toBe('');
  });
  it('describes the body for the AI, with proportions', () => {
    expect(describeBody(EMPTY_BODY)).toBe('');
    expect(hasBody(EMPTY_BODY)).toBe(false);
    const d = describeBody({ ...EMPTY_BODY, heightCm: 178, weightKg: 95, chestCm: 104, waistCm: 106, hipsCm: 104, build: 'broad' });
    expect(d).toBe(
      '178 cm tall, 95 kg, chest 104 cm, waist 106 cm, hips 104 cm; broad build; a solid, fuller frame; a straight waist, little difference between waist and hips; the belly/waist as wide as or wider than the chest',
    );
    expect(describeBody({ ...EMPTY_BODY, build: 'slim' })).toBe('slim build');
  });
});
