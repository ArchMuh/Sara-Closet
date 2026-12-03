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
    'Show only the item, front view, centred, filling about 70% of the frame.',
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
