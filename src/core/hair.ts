/**
 * Picks a hairstyle (or a hijab style) for a look. Pure and free: runs on the phone with the outfit engine.
 *
 * How a stylist chooses, in order:
 *  1. The neckline and collar: a high neck or turtleneck wants the hair up and sleek; a halter wants the
 *     neck clear; strapless and off-the-shoulder frame loose hair or a low chignon; a bow or ruffle collar
 *     wants the hair pulled back so the two don't fight.
 *  2. The occasion: formal = chignon, work = sleek low bun or pony, date = soft waves, active = high
 *     pony or braid, lounge = claw clip.
 *  3. The weather: heat puts hair up; cold with a coat and scarf keeps it down or low (it fits under a collar).
 *  4. A hat or a hood: a low braid or loose waves.
 *  5. The look's mood (minimal, romantic, edgy, boho…) breaks ties.
 * Short hair gets short-hair versions; "I wear a hijab" gets a hijab style and colour instead.
 */
import { isNeutral } from './color';
import { effective, type Effective } from './engine';
import type { Garment, Occasion, Slot, StyleTag, WeatherBand } from './types';

export type HairMode = 'auto' | 'hijab' | 'off';
export type HairLength = 'short' | 'medium' | 'long';
export interface HairPrefs {
  mode: HairMode;
  length: HairLength | null;
}
export const DEFAULT_HAIR: HairPrefs = { mode: 'auto', length: null };

export const HAIR_STYLES = [
  'chignon',
  'sleekBun',
  'highBun',
  'sleekPony',
  'highPony',
  'softWaves',
  'halfUp',
  'lowBraid',
  'clawClip',
  'messyBun',
  'sleekStraight',
  // Short hair
  'slickedBack',
  'tucked',
  'texturedCrop',
  'softBob',
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export const HIJAB_STYLES = ['silkWrap', 'neatWrap', 'looseDrape', 'turbanWrap', 'sportsHijab', 'tuckedWrap'] as const;
export type HijabStyle = (typeof HIJAB_STYLES)[number];

/** Why, for the one-line explanation. */
export type HairWhy = 'highNeck' | 'halter' | 'bareShoulders' | 'statementCollar' | 'hatOrHood' | 'heat' | 'coatAndScarf' | 'occasion' | 'mood';

export type HairPick = { kind: 'hair'; style: HairStyle; why: HairWhy } | { kind: 'hijab'; style: HijabStyle; why: HairWhy; color: string | null };

type Neck = 'high' | 'halter' | 'bare' | 'collar' | null;

const text = (g: Garment) => [g.name, g.shape, g.subcategory].filter(Boolean).join(' ').toLowerCase();

/** The neckline of the top or dress, read from its name, cut notes and type. */
export function necklineOf(items: Effective[]): Neck {
  const main = items.filter((e) => e.g.category === 'top' || e.g.category === 'dress');
  for (const e of main) {
    const t = text(e.g);
    if (/turtle ?neck|roll ?neck|polo ?neck|mock ?neck|funnel ?neck|high ?neck|كول/.test(t)) return 'high';
    if (/halter|رقبة مربوطة/.test(t)) return 'halter';
    if (/strapless|bandeau|off[- ]the[- ]shoulder|off[- ]shoulder|one[- ]shoulder|bardot|corset|كتف/.test(t) || (e.sleeve === 'sleeveless' && /sweetheart|square neck/.test(t))) return 'bare';
    if (/bow|pussy ?bow|ruffle|frill|jabot|statement collar|peter pan|ruffled/.test(t)) return 'collar';
  }
  return null;
}

/** The mood of the look: the style shared by most pieces. */
function moodOf(items: Effective[]): StyleTag | null {
  const counts = new Map<StyleTag, number>();
  for (const e of items) for (const s of e.styles) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

const SHORT: Partial<Record<HairStyle, HairStyle>> = {
  chignon: 'slickedBack',
  sleekBun: 'slickedBack',
  highBun: 'slickedBack',
  sleekPony: 'tucked',
  highPony: 'slickedBack',
  softWaves: 'softBob',
  halfUp: 'tucked',
  lowBraid: 'softBob',
  clawClip: 'tucked',
  messyBun: 'texturedCrop',
  sleekStraight: 'tucked',
};

function pickHairStyle(items: Effective[], occasion: Occasion | null, weather: WeatherBand | null): { style: HairStyle; why: HairWhy } {
  const neck = necklineOf(items);
  const has = (sub: string) => items.some((e) => e.g.subcategory === sub);
  const hot = weather === 'hot' || weather === 'warm';
  const cold = weather === 'cold' || weather === 'cool';
  const formal = occasion === 'formal';
  const mood = moodOf(items);

  // 1. Neckline first.
  if (neck === 'high') return { style: formal ? 'chignon' : occasion === 'active' ? 'highPony' : 'sleekBun', why: 'highNeck' };
  if (neck === 'halter') return { style: formal ? 'chignon' : hot ? 'highBun' : 'sleekPony', why: 'halter' };
  if (neck === 'bare') return { style: formal ? 'chignon' : hot ? 'highBun' : 'softWaves', why: 'bareShoulders' };
  if (neck === 'collar') return { style: formal ? 'chignon' : 'sleekPony', why: 'statementCollar' };
  // 2. Hat or hood.
  if (has('hat') || has('hoodie')) return { style: hot ? 'lowBraid' : occasion === 'active' ? 'lowBraid' : 'softWaves', why: 'hatOrHood' };
  // 3. Occasion.
  if (occasion === 'active') return { style: hot ? 'highBun' : 'highPony', why: 'occasion' };
  if (formal) return { style: 'chignon', why: 'occasion' };
  if (occasion === 'work') return { style: hot ? 'sleekBun' : 'sleekPony', why: 'occasion' };
  if (occasion === 'lounge') return { style: hot ? 'messyBun' : 'clawClip', why: 'occasion' };
  if (occasion === 'date') return { style: hot ? 'halfUp' : 'softWaves', why: 'occasion' };
  // 4. Weather.
  if (hot) return { style: mood === 'romantic' || mood === 'boho' ? 'lowBraid' : mood === 'sporty' ? 'highPony' : 'clawClip', why: 'heat' };
  if (cold && has('scarf') && items.some((e) => e.g.category === 'outerwear')) return { style: 'softWaves', why: 'coatAndScarf' };
  // 5. Mood.
  const byMood: Partial<Record<StyleTag, HairStyle>> = {
    minimal: 'sleekStraight',
    classic: 'sleekPony',
    elegant: 'sleekBun',
    romantic: 'halfUp',
    boho: 'lowBraid',
    edgy: 'sleekStraight',
    sporty: 'highPony',
    casual: 'messyBun',
  };
  return { style: (mood && byMood[mood]) || 'softWaves', why: 'mood' };
}

function pickHijab(items: Effective[], occasion: Occasion | null, weather: WeatherBand | null): { style: HijabStyle; why: HairWhy } {
  const neck = necklineOf(items);
  if (occasion === 'active') return { style: 'sportsHijab', why: 'occasion' };
  if (neck === 'high') return { style: 'tuckedWrap', why: 'highNeck' };
  if (occasion === 'formal' || occasion === 'date') return { style: 'silkWrap', why: 'occasion' };
  if (occasion === 'work') return { style: 'neatWrap', why: 'occasion' };
  if (neck === 'collar') return { style: 'tuckedWrap', why: 'statementCollar' };
  if (weather === 'hot') return { style: 'looseDrape', why: 'heat' };
  const mood = moodOf(items);
  if (mood === 'edgy' || mood === 'boho') return { style: 'turbanWrap', why: 'mood' };
  if (occasion === 'lounge') return { style: 'looseDrape', why: 'occasion' };
  return { style: mood === 'elegant' || mood === 'romantic' ? 'silkWrap' : 'neatWrap', why: 'mood' };
}

/**
 * Hijab colour: a neutral already in the look ties it together; with an all-neutral look, the one
 * coloured piece's colour; otherwise none (the user picks).
 */
function hijabColor(items: Effective[]): string | null {
  const clothes = items.filter((e) => e.g.category !== 'shoes' && e.g.primaryColor);
  const accent = clothes.find((e) => e.g.category === 'accessory' && e.g.primaryColor && !isNeutral(e.g.primaryColor));
  if (accent) return accent.g.primaryColor;
  const neutral = clothes.find((e) => e.g.category !== 'accessory' && isNeutral(e.g.primaryColor!) && e.g.category !== 'top' && e.g.category !== 'dress');
  return neutral?.g.primaryColor ?? clothes[0]?.g.primaryColor ?? null;
}

export function pickHair(closet: Garment[], items: Partial<Record<Slot, string>>, ctx: { occasion?: Occasion | null; weather?: WeatherBand | null; prefs?: HairPrefs }): HairPick | null {
  const prefs = ctx.prefs ?? DEFAULT_HAIR;
  if (prefs.mode === 'off') return null;
  const byId = new Map(closet.map((g) => [g.id, g]));
  const list = Object.values(items)
    .filter((id): id is string => !!id && byId.has(id))
    .map((id) => effective(byId.get(id)!));
  if (!list.some((e) => e.g.category === 'top' || e.g.category === 'dress' || e.g.category === 'bottom')) return null;
  const occasion = ctx.occasion ?? null;
  const weather = ctx.weather ?? null;
  if (prefs.mode === 'hijab') return { kind: 'hijab', ...pickHijab(list, occasion, weather), color: hijabColor(list) };
  const pick = pickHairStyle(list, occasion, weather);
  return { kind: 'hair', style: prefs.length === 'short' ? (SHORT[pick.style] ?? pick.style) : pick.style, why: pick.why };
}

/** Plain-English description for the try-on prompt (always English: it goes to the image model). */
export function hairPrompt(p: HairPick | null, colorName: (id: string) => string = (id) => id.replace(/([A-Z])/g, ' $1').toLowerCase()): string | null {
  if (!p) return null;
  if (p.kind === 'hijab') {
    const d: Record<HijabStyle, string> = {
      silkWrap: 'a softly draped silk hijab, neatly pinned',
      neatWrap: 'a neat, smooth jersey hijab wrap',
      looseDrape: 'a loose, light chiffon hijab drape',
      turbanWrap: 'a modern turban-style hijab wrap',
      sportsHijab: 'a fitted sports hijab',
      tuckedWrap: 'a hijab wrapped close and tucked into the neckline',
    };
    return `${d[p.style]}${p.color ? ` in ${colorName(p.color)}` : ''}`;
  }
  const d: Record<HairStyle, string> = {
    chignon: 'an elegant low chignon',
    sleekBun: 'a sleek low bun',
    highBun: 'a neat high bun',
    sleekPony: 'a sleek low ponytail',
    highPony: 'a high ponytail',
    softWaves: 'soft loose waves',
    halfUp: 'a soft half-up style',
    lowBraid: 'a loose low braid',
    clawClip: 'a twisted updo held with a claw clip',
    messyBun: 'an effortless messy bun',
    sleekStraight: 'sleek straight hair',
    slickedBack: 'short hair slicked back',
    tucked: 'short hair tucked neatly behind the ears',
    texturedCrop: 'short, tousled textured hair',
    softBob: 'a softly waved short bob',
  };
  return d[p.style];
}
