'use strict';

const SLOT_WORDS = {
  outerwear: 'outerwear (coat or jacket)',
  top: 'top',
  dress: 'dress',
  bottom: 'bottoms (trousers, jeans, skirt or shorts)',
  shoes: 'shoes',
  accessory: 'accessory (bag, jewellery, belt, hat, scarf, eyewear or similar)',
};

function clean(s, max = 80) {
  return typeof s === 'string' ? s.replace(/[^\p{L}\p{N} ,.'&()/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Product-shot prompt for one garment photo. */
function studioPrompt({ label } = {}) {
  const what = clean(label) || 'garment or fashion item';
  return [
    `Turn this phone photo of a ${what} into a professional e-commerce product photo, like a premium fashion retailer's website.`,
    `Show ONLY the ${what}, front view, centred, filling about 70% of the frame.`,
    `If the photo also shows other clothing, a person, shoes, a belt or a room (for example a vest or jacket worn over a shirt, or trousers worn with shoes), remove all of it completely and show the ${what} alone; where something covered part of the ${what}, reconstruct that part plausibly in the same fabric and pattern.`,
    'Clothing: ghost-mannequin style, with natural three-dimensional shape and volume as if worn by an invisible mannequin; neat and smoothed, no hanger, no hands, no mannequin, no body.',
    'Shoes, bags and accessories: a clean three-quarter studio product view.',
    'Pure white (#FFFFFF) seamless background, soft even studio lighting, a subtle natural shadow under the item.',
    'Keep the exact colour, fabric texture, pattern, print, logos, stitching, buttons, zips, hardware and proportions of the original item. Do not add, remove or invent any details. No text, no watermark.',
  ].join(' ');
}

/** Virtual try-on prompt: one model wearing every supplied item. */
function tryOnPrompt({ items, person = 'woman' } = {}) {
  const who = person === 'man' ? 'a male fashion model' : person === 'neutral' ? 'a fashion model' : 'a female fashion model';
  const list = items.map((it, i) => `image ${i + 1}: ${clean(it.label) || 'item'} — ${SLOT_WORDS[it.slot] || 'item'}`).join('; ');
  return [
    `Create a full-length, head-to-toe editorial fashion photo of ${who} wearing ALL of the items shown in the ${items.length} reference images together as one outfit (${list}).`,
    'Every item must be clearly visible and worn or carried naturally: clothes worn, shoes on the feet, bags carried or on the shoulder, jewellery, belts, hats and eyewear worn.',
    'Reproduce each item faithfully: exact colours, fabric, pattern, print, logos, cut, length and hardware. Do not add any clothing or accessories that are not in the reference images, except plain underlayers only if needed for modesty.',
    'Minimal premium retail look: plain light-grey or off-white studio background, soft natural lighting, relaxed standing pose, the whole body including shoes in frame. No text, no watermark.',
  ].join(' ');
}

module.exports = { studioPrompt, tryOnPrompt, SLOT_WORDS };

/** Builds the detection prompt and JSON schema from the app's own vocabulary (sent by the app). */
function analyzeRequest(vocab) {
  const list = (v, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^[a-z][a-zA-Z0-9_-]{0,30}$/.test(x)).slice(0, max) : []);
  const subs = list(vocab && vocab.subcategories, 120);
  const colors = list(vocab && vocab.colors, 60);
  const patterns = list(vocab && vocab.patterns, 20);
  const styles = list(vocab && vocab.styles, 20);
  const seasons = list(vocab && vocab.seasons, 4);
  const str = (e) => (e && e.length ? { type: 'STRING', enum: e } : { type: 'STRING' });
  const schema = {
    type: 'OBJECT',
    properties: {
      items: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            category: str(Object.keys(SLOT_WORDS)),
            subcategory: str(subs),
            primaryColor: str(colors),
            accentColors: { type: 'ARRAY', items: str(colors) },
            pattern: str(patterns),
            styles: { type: 'ARRAY', items: str(styles) },
            seasons: { type: 'ARRAY', items: str(seasons) },
            box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } },
          },
          required: ['name', 'category', 'subcategory', 'primaryColor', 'pattern', 'styles', 'seasons', 'box_2d'],
        },
      },
    },
    required: ['items'],
  };
  const prompt = [
    'You are a fashion stylist cataloguing a wardrobe. Find every separate wearable fashion item clearly visible in this photo:',
    'clothing, shoes, bags, hats, eyewear, belts, scarves, jewellery and watches.',
    'A pair of shoes, earrings or socks is ONE item with one box covering both. Ignore bodies, faces, furniture, cars and background.',
    'Skip items that are mostly hidden or too small to recognise. At most 8 items, the most important first.',
    'For each item give a short shop-style name (e.g. "Pleated wool trousers"), its category, the closest subcategory,',
    'its main colour and up to two accent colours, its pattern ("solid" if plain), 1–3 style tags, the seasons it suits,',
    'and box_2d = [ymin, xmin, ymax, xmax] normalised to 0–1000 around the whole item.',
  ].join(' ');
  return { prompt, schema };
}

module.exports.analyzeRequest = analyzeRequest;
