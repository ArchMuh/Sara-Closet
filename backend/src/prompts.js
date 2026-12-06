'use strict';

const SLOT_WORDS = {
  outerwear: 'outerwear (coat or jacket)',
  top: 'top',
  dress: 'dress',
  bottom: 'bottoms (trousers, jeans, skirt or shorts)',
  shoes: 'shoes',
  accessory: 'accessory (bag, jewellery, belt, hat, scarf, eyewear or similar)',
};

/**
 * How the pieces go on the body. Without this, image models merge two jackets into one hybrid, move a
 * collar or lining from one piece to another, or invent an extra tee.
 */
function layeringRules(items) {
  const has = (slot) => items.some((it) => it.slot === slot);
  const rules = [
    'Each reference image is ONE separate item. Keep every item separate and complete: never merge two items into one garment, never move a collar, lining, sleeve, cuff, buckle or any other part from one item to another, and never show the same item twice.',
  ];
  const tops = items.filter((it) => it.slot === 'top');
  if (tops.length > 1) {
    const names = tops.map((it) => `the ${clean(it.label) || 'top'}`);
    rules.push(`The ${tops.length} tops are worn layered, from the body outwards: ${names.join(', then ')}. The inner layer shows naturally where it would (a shirt collar above a sweater neckline, cuffs at the wrists, a hem below the sweater); the outer layer covers the rest. Both are separate garments, each kept exactly as in its photo.`);
  }
  if (has('outerwear') && (has('top') || has('dress'))) {
    rules.push(`Layering from the body outwards: first the ${has('dress') ? 'dress' : 'top'}, then the outerwear as the single outermost layer, worn open so the ${has('dress') ? 'dress' : 'top'} underneath is clearly visible at the front. Only the outerwear's own sleeves show on the arms.`);
  }
  rules.push(EXACT_COPY);
  rules.push('Wear exactly the listed items: no extra t-shirt, shirt, jacket, scarf or other garment that is not listed.');
  rules.push('Keep every item at its true real-world size and proportions relative to the body. The reference photos are cropped to fill the frame, so do NOT judge size from how big an item looks in its photo: judge it from its own details (handle and strap length, strap width, hardware, buttons, zips, stitching, logo size). A small or mini bag stays small, a clutch stays clutch-sized; never enlarge or shrink bags, shoes, jewellery, belts, hats or eyewear, and keep each garment\'s own length and fit.');
  return rules.join(' ');
}

/** Shared "same physical item" rule: image models like to embellish bags, shoes and hardware. */
const EXACT_COPY =
  'Each item must be the SAME physical item, not a similar one: copy its exact outline and shape, and every seam, panel, pocket, flap, strap, handle, buckle, clasp, zip, chain, stud, logo and label in the same number, size, colour and position. Do not add anything that is not visible in its photo (no extra straps, chains, charms, tassels, pockets, studs, quilting, stitching, logos, monograms or hardware), do not remove or simplify anything, and do not restyle or improve the design.';

function clean(s, max = 80) {
  return typeof s === 'string' ? s.replace(/[^\p{L}\p{N} ,.'&()/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** The user's measurements line from the app (numbers and plain words only). */
function cleanBody(s) {
  return typeof s === 'string' ? s.replace(/[^\p{L}\p{N} ,.;/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 260) : '';
}

/** Body sentence for a try-on: real proportions from measurements, never idealised. */
function bodyRule(body, who) {
  const b = cleanBody(body);
  if (!b) return '';
  return `${who} has these real body measurements: ${b}. Build the body to match them realistically — the true height, leg length, weight, shoulder width, chest, waist and hips — not an idealised fashion-model figure; the clothes fit and drape over this exact body.`;
}

/** Product-shot prompt for one garment photo. */
function studioPrompt({ label, details, material } = {}) {
  const what = clean(label) || 'garment or fashion item';
  const shape = clean(details, 160);
  const fabric = clean(material, 30);
  return [
    `Turn this phone photo of a ${what} into a professional e-commerce product photo, like a premium fashion retailer's website.`,
    `Show ONLY the ${what}, front view, centred, filling about 70% of the frame.`,
    'SHAPE IS THE PRIORITY: keep the exact silhouette, length and proportions of this piece as in the photo — overall length, where the hem falls, the hem line (straight, curved, longer at the back, high-low, asymmetric, slits or vents), the collar or lapel shape, sleeve length, fit and volume. Do not standardise it into a generic version of the garment.',
    'If the back is longer than the front or the hem is uneven, use a slight three-quarter angle so the longer back panel stays clearly visible below the front.',
    shape ? `Key details to keep: ${shape}.` : '',
    fabric ? `The fabric is ${fabric}: render its true texture, weight, sheen and drape.` : '',
    `If the photo also shows other clothing, a person, shoes, a belt or a room (for example a vest or jacket worn over a shirt, or trousers worn with shoes), remove all of it completely and show the ${what} alone; where something covered part of the ${what}, reconstruct that part plausibly in the same fabric and pattern.`,
    'Clothing: ghost-mannequin style, with natural three-dimensional shape and volume as if worn by an invisible mannequin; neat and smoothed, no hanger, no hands, no mannequin, no body.',
    'Shoes, bags and accessories: a clean three-quarter studio product view.',
    'Pure white (#FFFFFF) seamless background, soft even studio lighting, a subtle natural shadow under the item.',
    'Keep the exact colour, fabric texture, pattern, print, logos, stitching, buttons, zips, hardware and proportions of the original item.',
    EXACT_COPY,
    'Only the background, lighting and smoothing of wrinkles may change. No text, no watermark.',
  ].filter(Boolean).join(' ');
}

/**
 * "On me": dress the person in the first selfCount photos in every supplied item, keeping them recognisably
 * themselves (face, body shape, skin tone, hair). Item images follow the person's photos.
 */
/** The look's hairstyle (or hijab) chosen by the app, e.g. "a sleek low bun". Empty = leave the hair alone. */
function hairRule(hair, self) {
  const h = clean(hair, 120);
  if (!h) return '';
  if (/hijab/i.test(h)) return `The person wears ${h}, covering the hair completely and framing the face.`;
  return self
    ? `Restyle only the hair into ${h}, keeping this person's own hair colour, texture and hairline (if their hair is too short for it, use the closest style their length allows).`
    : `Hair styled as ${h}.`;
}

function selfTryOnPrompt({ items, selfCount, hasFace = false, body = '', hair = '' }) {
  const n = selfCount;
  const people = n === 1 ? 'image 1 shows' : `images 1–${n} show`;
  // A close-up of the face (sent first) is what makes the result recognisable: full-body phone photos
  // show the face too small to copy, and the model then invents a look-alike.
  const face = hasFace
    ? `Image 1 is a close-up of this person's FACE${n > 1 ? `; images 2–${n} show their body` : ''}. The final photo must show exactly this face — the same eyes, eyebrows, nose, mouth, jaw, beard or facial hair shape and length, hairline, hair and skin tone — immediately recognisable as the same individual, not a look-alike. Match the head angle to that close-up: if it shows the face from the side (profile) or at three-quarters, turn the head in the final photo to the same side and angle (the body may face forward), so the visible side of the face matches the close-up exactly; never invent a front view of a face that was only seen from the side. `
    : '';
  const list = items.map((it, i) => `image ${n + i + 1}: ${clean(it.label) || 'item'} — ${SLOT_WORDS[it.slot] || 'item'}`).join('; ');
  return [
    `${face}Virtual try-on. ${people} one real person. Create a new full-length, head-to-toe photo of THIS SAME PERSON wearing ALL of the clothing and accessories from the remaining images together as one outfit (${list}).`,
    `Identity must be preserved exactly: the same face and facial features, expression style, skin tone, hair colour, ${clean(hair, 120) ? '' : 'hairstyle and length, '}beard or makeup, age and height.`,
    hairRule(hair, true),
    'The body must stay exactly as in the person\'s photos: the same weight, build, belly, chest, shoulder width, waist, hips, thighs, arms and proportions. If the person is heavier, curvier, shorter or broader, show them exactly so, with the clothes draping and fitting over their real body (for example a shirt that sits over the belly). Never slim, tone, lengthen, reshape, beautify or de-age them; only their clothes change.',
    bodyRule(body, 'This person'),
    'Remove the clothes the person is wearing in their own photos and replace them with the outfit. Every outfit item must be visible and worn naturally (clothes worn, shoes on the feet, bags carried, jewellery, belts, hats and eyewear worn), and must fit this person’s real body realistically.',
    'Reproduce each item faithfully: exact colours, fabric, pattern and print (keep fine stripes, checks and textures visible), logos, cut, length and hardware. Do not add clothing or accessories that are not in the item images.',
    layeringRules(items),
    'Plain light-grey or off-white studio background, soft natural lighting, a relaxed natural standing pose, the whole body including shoes in frame, photorealistic. No text, no watermark.',
  ].filter(Boolean).join(' ');
}

/** Virtual try-on prompt: one model wearing every supplied item. */
function tryOnPrompt({ items, person = 'woman', body = '', hair = '' } = {}) {
  const who = person === 'man' ? 'a male fashion model' : person === 'neutral' ? 'a fashion model' : 'a female fashion model';
  const list = items.map((it, i) => `image ${i + 1}: ${clean(it.label) || 'item'} — ${SLOT_WORDS[it.slot] || 'item'}`).join('; ');
  return [
    `Create a full-length, head-to-toe editorial fashion photo of ${who} wearing ALL of the items shown in the ${items.length} reference images together as one outfit (${list}).`,
    bodyRule(body, 'The model'),
    hairRule(hair, false),
    'Every item must be clearly visible and worn or carried naturally: clothes worn, shoes on the feet, bags carried or on the shoulder, jewellery, belts, hats and eyewear worn.',
    'Reproduce each item faithfully: exact colours, fabric, pattern, print, logos, cut, length and hardware. Do not add any clothing or accessories that are not in the reference images.',
    layeringRules(items),
    'Minimal premium retail look: plain light-grey or off-white studio background, soft natural lighting, relaxed standing pose, the whole body including shoes in frame. No text, no watermark.',
  ].filter(Boolean).join(' ');
}

module.exports = { studioPrompt, tryOnPrompt, selfTryOnPrompt, layeringRules, bodyRule, hairRule, SLOT_WORDS };

/** Builds the detection prompt and JSON schema from the app's own vocabulary (sent by the app). */
function analyzeRequest(vocab) {
  const list = (v, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^[a-z][a-zA-Z0-9_-]{0,30}$/.test(x)).slice(0, max) : []);
  const subs = list(vocab && vocab.subcategories, 120);
  const colors = list(vocab && vocab.colors, 60);
  const patterns = list(vocab && vocab.patterns, 20);
  const styles = list(vocab && vocab.styles, 20);
  const seasons = list(vocab && vocab.seasons, 4);
  const materials = list(vocab && vocab.materials, 40);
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
            material: str(materials),
            details: { type: 'STRING' },
            box_2d: { type: 'ARRAY', items: { type: 'INTEGER' } },
          },
          required: ['name', 'category', 'subcategory', 'primaryColor', 'pattern', 'styles', 'seasons', 'material', 'details', 'box_2d'],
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
    'material: the main fabric, judged from the visible weave, sheen, drape, wrinkling and thickness (linen is slubby and creases;',
    'silk and satin shine and drape; denim has a diagonal twill; knits show loops; wool and tweed look matte and fuzzy; leather and suede have no weave).',
    'Pick the closest listed fabric; if it truly cannot be told, pick "polyester" for shiny synthetics or "cotton" for plain matte woven or jersey tops.',
    'details: one short phrase (under 20 words) describing the cut and shape someone must keep when redrawing it:',
    'length (cropped, hip, thigh, knee, long), hem shape (straight, curved, longer at the back, high-low, asymmetric, split),',
    'collar or lapels, closure, sleeve length and fit (e.g. "hip length front, longer curved back hem, notch lapels, single button").',
  ].join(' ');
  return { prompt, schema };
}

module.exports.analyzeRequest = analyzeRequest;

/**
 * AI stylist pass: re-rank outfits the app's engine already built (text tags only, no photos) and write a
 * short note for each. The app maps the ids back and ignores anything it didn't send.
 */
/** Like clean(), but keeps the "slot: name — tags" punctuation of a piece line. */
function cleanPiece(s) {
  return typeof s === 'string' ? s.replace(/[^\p{L}\p{N} ,.'&()/:\u2014-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
}

function stylistRequest(body) {
  const outfits = (Array.isArray(body && body.outfits) ? body.outfits : [])
    .slice(0, 20)
    .map((o) => ({
      id: typeof (o && o.id) === 'string' && /^o\d{1,2}$/.test(o.id) ? o.id : null,
      pieces: (Array.isArray(o && o.pieces) ? o.pieces : []).slice(0, 7).map(cleanPiece).filter(Boolean),
    }))
    .filter((o) => o.id && o.pieces.length);
  const occasion = clean(body && body.occasion, 20);
  const weather = clean(body && body.weather, 20);
  const arabic = body && body.lang === 'ar';
  const list = outfits.map((o) => `${o.id}:\n${o.pieces.map((p) => `  - ${p}`).join('\n')}`).join('\n');
  const prompt = [
    'You are a senior fashion stylist with deep knowledge of runway, editorial and street-style dressing, and of how well-dressed public figures put outfits together.',
    `Rank ALL of the following ${outfits.length} outfits from the best to the weakest${occasion ? ` for a ${occasion} occasion` : ''}${weather ? ` in ${weather} weather` : ''}. Every outfit is made only of the listed pieces.`,
    'Work in this order for each outfit:',
    '1. Study the fabrics first. For every piece, decide its fabric (use the one given; otherwise infer it from the name and type), its weight (light, mid, heavy), its season (summer-only, winter-only or all-year) and its register (dressy, everyday, sporty).',
    '2. Check the fabric pairings. Never acceptable: a summer-only fabric (linen, seersucker, crochet, raffia or straw) with a winter-only one (fur or faux fur, shearling, down or puffer, fleece, velvet, tweed, corduroy), including in the shoes, bag or layer; satin, silk, sequins or lace with fleece or sweatshirt fabric; fur with a puffer, fleece or sweatshirt fabric.',
    '   Poor unless deliberate: linen with wool; denim on denim; leather on leather; two heavy textures fighting each other. Classic mixes: silk with denim, cashmere with leather, silk with wool, fur with silk or denim, a knit with a satin skirt. Every fabric must suit the weather.',
    '3. Then judge colour harmony and contrast; silhouette and proportion (a volume piece with a slim piece, cropped with high-waisted, long layers over short ones); formality consistency across pieces; and whether it follows a proven formula seen in street style and on well-dressed people.',
    'Set "clash" to true only when the outfit has a real mistake from step 2 or a glaring formality clash that a stylist would never send out; otherwise false. Clashing outfits go last.',
    `For each outfit write one specific note of at most 22 words${arabic ? ', in Arabic, addressing the reader in the feminine form' : ''}: what makes it work (mention the fabrics when they matter), or the one change that would lift it. Talk about these pieces only; do not invent pieces, and do not claim that any named real person wore them.`,
    `Also suggest one hairstyle for each outfit in at most 8 words${arabic ? ', in Arabic' : ''} (for example "sleek low bun", "soft loose waves", "high ponytail"), chosen for the neckline and collar, the occasion, the weather and the mood of the outfit.`,
    'Return every id exactly once.',
    '',
    list,
  ].join('\n');
  const schema = {
    type: 'OBJECT',
    properties: {
      ranking: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { id: { type: 'STRING', enum: outfits.map((o) => o.id) }, clash: { type: 'BOOLEAN' }, note: { type: 'STRING' }, hair: { type: 'STRING' } },
          required: ['id', 'clash', 'note', 'hair'],
        },
      },
    },
    required: ['ranking'],
  };
  return { prompt, schema, count: outfits.length };
}

module.exports.stylistRequest = stylistRequest;

/** Where an added item goes on the body, from its label. */
function wornWhere(slot, label) {
  const l = String(label || '').toLowerCase();
  if (/belt/.test(l)) return 'worn on the waist, through the trouser loops, buckle at the front';
  if (/\b(cap|hat|beanie|beret|bucket)\b/.test(l)) return 'worn on the head';
  if (/sunglass|glasses|eyewear/.test(l)) return 'worn on the face';
  if (/watch|bracelet/.test(l)) return 'worn on the wrist';
  if (/necklace|chain|pendant/.test(l)) return 'worn around the neck';
  if (/earring/.test(l)) return 'worn on the ears';
  if (/ring\b/.test(l)) return 'worn on a finger';
  if (/scarf/.test(l)) return 'worn around the neck';
  if (/bag|tote|clutch|backpack|purse/.test(l)) return 'carried naturally, on the shoulder or in the hand';
  if (slot === 'shoes') return 'on the feet';
  if (slot === 'outerwear') return 'worn as the outermost layer, open so the top shows';
  return 'worn naturally where it belongs';
}

/**
 * Edit an existing try-on photo: swap, add or remove only the listed pieces and keep everything else
 * (the person, pose, background, light and all other clothes) exactly as it is.
 * Image 1 is the current photo; then the face close-up (if any); then one image per new piece.
 */
function editTryOnPrompt({ changes = [], removes = [], hasFace = false }) {
  const offset = hasFace ? 3 : 2;
  const lines = changes.map((c, i) => {
    const img = `image ${offset + i}`;
    const what = clean(c.label) || 'item';
    if (c.from) return `Replace the ${clean(c.from) || SLOT_WORDS[c.slot] || 'item'} with the ${what} shown in ${img} (${SLOT_WORDS[c.slot] || 'item'}).`;
    if (c.under) return `Add the ${what} shown in ${img} as an inner layer, worn UNDER the ${clean(c.under)}, which stays on top: show the ${what} only where it naturally peeks out (collar at the neckline, cuffs at the wrists, hem at the bottom).`;
    if (c.over) return `Add the ${what} shown in ${img} as an outer layer, worn OVER the ${clean(c.over)}, which stays underneath: the ${clean(c.over)} shows only where it naturally peeks out (collar at the neckline, cuffs, hem).`;
    return `Add the ${what} shown in ${img}, ${wornWhere(c.slot, c.label)}.`;
  });
  for (const r of removes) lines.push(`Remove the ${clean(r.label) || SLOT_WORDS[r.slot] || 'item'} completely${r.slot === 'shoes' ? ' (the person stands barefoot)' : ''}, and show what was underneath it naturally.`);
  return [
    'Image 1 is a photo of a person wearing an outfit. Edit image 1; do not make a new photo.',
    hasFace ? 'Image 2 is a close-up of the same person\'s face, for reference only: keep their face and head angle exactly as in image 1.' : '',
    'Changes to make, and nothing else:',
    lines.map((l, i) => `${i + 1}. ${l}`).join(' '),
    'Keep everything else EXACTLY as in image 1: the same person, face, hair, skin tone, body shape and weight, the same pose and expression, the same background, lighting and framing, and every other piece of clothing and accessory unchanged.',
    EXACT_COPY,
    'Keep every new item at its true real-world size and proportions relative to the body; judge size from its own details (straps, hardware, buckle, brim), not from how big it looks in its photo. A new item that replaces another takes its place and fits the body naturally. No text, no watermark.',
  ].filter(Boolean).join(' ');
}

module.exports.editTryOnPrompt = editTryOnPrompt;

/**
 * FASHN step: a short note on how to wear the ONE piece being added (FASHN sees the person and the product
 * photo; this only adds what it can't know: what it goes under or over, and how it's worn).
 */
function fashnStepPrompt({ slot, label, under = null, over = null } = {}) {
  const what = clean(label) || SLOT_WORDS[slot] || 'item';
  const parts = [`Put on the ${what}.`];
  if (over) parts.push(`Wear it over the ${clean(over)}, which must stay visible at the neckline and front edges.`);
  if (under) parts.push(`It goes under the ${clean(under)}.`);
  if (slot === 'outerwear') parts.push('Wear it open over the clothes already on, arms in the sleeves.');
  if (slot === 'top' && over) parts.push('Wear it open or unbuttoned so the layer underneath shows.');
  if (slot === 'shoes') parts.push('On the feet; keep the trousers or skirt as they are.');
  if (slot === 'accessory') parts.push('Wear or carry it naturally (bag on the shoulder or in the hand, belt at the waist, hat on the head, jewellery and eyewear worn).');
  parts.push('Keep everything else exactly as it is: the same person, face, body, pose, background and the other clothes. Reproduce the item exactly: colour, pattern, print, text and hardware.');
  return parts.join(' ');
}

/**
 * Base photo for FASHN "On a model": one plain, realistic model in simple fitted basics, so FASHN can then
 * dress them piece by piece. Kept by the app and reused, so every look shows the same model.
 */
function baseModelPrompt({ person = 'woman', body = '' } = {}) {
  const who = person === 'man' ? 'a man' : person === 'neutral' ? 'a person with an androgynous look' : 'a woman';
  return [
    `A realistic full-length, head-to-toe studio photo of ${who} in their late twenties, standing straight and facing the camera, arms relaxed slightly away from the body, feet hip-width apart.`,
    bodyRule(body, 'They') || 'An everyday, natural build (not an idealised fashion figure).',
    'Wearing plain, close-fitting basics only: a simple white fitted tank top or t-shirt, plain light-grey leggings or slim trousers, and plain white sneakers. No accessories, no jewellery, hair away from the shoulders.',
    'Plain light-grey seamless background, soft even lighting, natural skin texture, sharp focus, the whole body including the feet in frame, photorealistic. No text, no watermark.',
  ].join(' ');
}

module.exports.fashnStepPrompt = fashnStepPrompt;
module.exports.baseModelPrompt = baseModelPrompt;
