const { tryOnPrompt, selfTryOnPrompt, hairRule } = require('../src/prompts');

const items = [{ slot: 'top', label: 'white shirt' }, { slot: 'bottom', label: 'navy trousers' }];

describe('hairstyle in try-on prompts', () => {
  it('styles the model hair as the app chose', () => {
    expect(tryOnPrompt({ items, hair: 'a sleek low bun' })).toContain('Hair styled as a sleek low bun.');
    expect(tryOnPrompt({ items })).not.toContain('Hair styled');
  });
  it('on me: restyles only the hair and no longer insists on the old hairstyle', () => {
    const p = selfTryOnPrompt({ items, selfCount: 1, hair: 'soft loose waves' });
    expect(p).toContain("Restyle only the hair into soft loose waves, keeping this person's own hair colour");
    expect(p).not.toContain('hairstyle and length');
    expect(selfTryOnPrompt({ items, selfCount: 1 })).toContain('hairstyle and length');
  });
  it('hijab covers the hair', () => {
    expect(hairRule('a neat, smooth jersey hijab wrap in burgundy', true)).toMatch(/^The person wears a neat, smooth jersey hijab wrap in burgundy, covering the hair/);
  });
});
