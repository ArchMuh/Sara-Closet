import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { lookFit } from '../core/fit';
import { pickHair, type HairPrefs } from '../core/hair';
import { MATERIAL_BY_ID } from '../core/material';
import { SUBCATEGORY_BY_ID } from '../core/taxonomy';
import type { Garment, Occasion, Reason, Slot, WeatherBand } from '../core/types';
import { getLang, t, tk } from '../i18n';
import { GarmentImage, Txt } from './components';

/** "navy blazer" — colour + type, from the user's own (editable) details. */
export function describeGarment(g: Garment | undefined): string {
  if (!g) return t('cat.unknown').toLowerCase();
  const type = g.subcategory && SUBCATEGORY_BY_ID[g.subcategory] ? tk('sub', g.subcategory) : g.category ? tk('cat', g.category) : t('cat.unknown');
  const color = g.primaryColor ? tk('color', g.primaryColor) : '';
  // "denim jacket" already says denim: don't repeat the colour word.
  const c = color.toLowerCase();
  const tt = type.toLowerCase();
  if (!c || tt.split(/\s+/).includes(c)) return tt;
  return (getLang() === 'ar' ? `${tt} ${c}` : `${c} ${tt}`).trim();
}

/** A stored fabric for display: AI-read ids ("linen") in the user's language, typed text as typed. */
export function fabricLabel(material: string | null | undefined): string {
  if (!material) return '';
  return MATERIAL_BY_ID[material] ? tk('fabric', material) : material;
}

/**
 * What the AI is told a piece is: its own shop-style name when known ("Shearling-lined suede jacket"),
 * otherwise colour + type, plus the fabric when the name doesn't already say it.
 */
export function aiLabel(g: Garment): string {
  const base = g.name?.trim() || describeGarment(g);
  const fabric = MATERIAL_BY_ID[g.material ?? ''] ? g.material! : g.material?.trim().slice(0, 30) || '';
  const color = (g.primaryColor ?? '').replace(/([A-Z])/g, ' $1').toLowerCase();
  const withColor = g.name && color && !base.toLowerCase().includes(color) ? `${color} ${base}` : base;
  return fabric && !withColor.toLowerCase().includes(fabric.toLowerCase()) ? `${withColor}, ${fabric}` : withColor;
}

/**
 * An English search for looks like this one ("white linen shirt beige trousers loafers outfit"), for
 * Pinterest and similar inspiration sites. Built from tags only; nothing else leaves the phone.
 */
export function inspirationQuery(items: Partial<Record<Slot, string>>, closet: Garment[]): string {
  const words = (id: string | null | undefined) => (id ?? '').replace(/([A-Z])/g, ' $1').toLowerCase();
  const order: Slot[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes'];
  const parts = order
    .map((slot) => closet.find((g) => g.id === items[slot]))
    .filter((g): g is Garment => !!g)
    .map((g) => [words(g.primaryColor), MATERIAL_BY_ID[g.material ?? ''] ? g.material : '', words(g.subcategory ?? g.category)].filter(Boolean).join(' '));
  return parts.length ? `${parts.join(' ')} outfit` : '';
}

function reasonText(r: Reason, byId: Map<string, Garment>): string {
  const p = r.params;
  const item = (id?: string) => describeGarment(id ? byId.get(id) : undefined);
  switch (r.code) {
    case 'neutralBase':
      return t('reason.neutralBase', { neutral: item(p.neutral), accent: item(p.accent) });
    case 'tonal':
      return t('reason.tonal', { color: tk('color', p.color).toLowerCase() });
    case 'complementary':
    case 'analogous':
      return t(`reason.${r.code}`, { a: item(p.a), b: item(p.b) });
    case 'allNeutral':
      return t('reason.allNeutral');
    case 'singlePattern':
    case 'dressLed':
      return t(`reason.${r.code}`, { item: item(p.item) });
    case 'layered':
      return t('reason.layered', { item: item(p.item), weather: tk('weather', p.weather).toLowerCase() });
    case 'weatherFit':
      return t('reason.weatherFit', { weather: tk('weather', p.weather).toLowerCase() });
    case 'occasionFit':
      return t('reason.occasionFit', { occasion: tk('occasion', p.occasion).toLowerCase() });
    case 'lookFormula':
      return tk('look', p.look);
    case 'fabricPair':
      return t('reason.fabricPair', { fa: tk('fabric', p.fa).toLowerCase(), fb: tk('fabric', p.fb).toLowerCase() });
    case 'fabricWeather':
      return t('reason.fabricWeather', { fabric: tk('fabric', p.fabric).toLowerCase(), weather: tk('weather', p.weather).toLowerCase() });
    case 'styleMatch':
      return t('reason.styleMatch', { style: tk('style', p.style).toLowerCase() });
    default:
      return '';
  }
}

/** One sentence built from the two strongest reasons. */
export function reasonSentence(reasons: Reason[], closet: Garment[]): string {
  const byId = new Map(closet.map((g) => [g.id, g]));
  const top = [...reasons].sort((a, b) => b.weight - a.weight);
  const parts: string[] = [];
  for (const r of top) {
    const s = reasonText(r, byId);
    if (s && !parts.includes(s)) parts.push(s);
    if (parts.length === 2) break;
  }
  if (!parts.length) return '';
  const joined = parts.length === 2 ? t('reason.join', { a: parts[0], b: parts[1] }) : parts[0];
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

/**
 * Collage of the user's actual photos: main pieces in a tall left column, layer/shoes/accessory on the right.
 */
export function Collage({
  items,
  closet,
  onPressItem,
  style,
  renderBadge,
}: {
  items: Partial<Record<Slot, string>>;
  closet: Garment[];
  onPressItem?: (slot: Slot, id: string) => void;
  style?: StyleProp<ViewStyle>;
  renderBadge?: (slot: Slot, id: string) => React.ReactNode;
}) {
  const byId = new Map(closet.map((g) => [g.id, g]));
  const left: Slot[] = items.dress ? ['dress'] : (['top', 'bottom'] as Slot[]).filter((s) => items[s]);
  const right: Slot[] = (['outerwear', 'shoes', 'accessory'] as Slot[]).filter((s) => items[s]);
  const tile = (slot: Slot, flex: number) => {
    const id = items[slot]!;
    const g = byId.get(id);
    const label = `${tk('cat', slot)}: ${describeGarment(g)}`;
    const img = <GarmentImage photo={g?.photo} inset={0.08} style={{ flex: 1 }} label={label} />;
    return (
      <View key={slot} style={{ flex }}>
        {onPressItem ? (
          <Pressable style={{ flex: 1 }} onPress={() => onPressItem(slot, id)} accessibilityRole="button" accessibilityLabel={label}>
            {img}
          </Pressable>
        ) : (
          img
        )}
        {renderBadge ? <View style={s.badge}>{renderBadge(slot, id)}</View> : null}
      </View>
    );
  };
  return (
    <View style={[s.wrap, style]}>
      {left.length ? <View style={[s.col, { flex: right.length ? 1.45 : 1 }]}>{left.map((sl) => tile(sl, 1))}</View> : null}
      {right.length ? <View style={[s.col, { flex: 1 }]}>{right.map((sl) => tile(sl, 1))}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 2, aspectRatio: 0.8 },
  col: { gap: 2 },
  badge: { position: 'absolute', top: 0, end: 0, flexDirection: 'row' },
});

/**
 * "Suits: cool, mild weather · Good for: work, date". `weather` and `occasion` are the ones asked for;
 * when the look doesn't suit them, that is said plainly.
 */
/** "Hair: Sleek low bun. Hair up keeps the high neckline clean." (or a hijab style), plus the AI stylist's pick if it made one. */
export function HairLine({ items, closet, occasion, weather, prefs, stylistHair }: { items: Partial<Record<Slot, string>>; closet: Garment[]; occasion?: Occasion | null; weather?: WeatherBand | null; prefs: HairPrefs; stylistHair?: string }) {
  const p = pickHair(closet, items, { occasion, weather, prefs });
  if (!p) return null;
  const why = t(`hair.why.${p.why}`);
  const line =
    p.kind === 'hair'
      ? t('hair.line', { style: tk('hair.style', p.style), why })
      : t('hair.hijabLine', { style: tk('hair.hijab', p.style), color: p.color ? t('hair.inColor', { color: tk('color', p.color).toLowerCase() }) : '', why });
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="small">{line}</Txt>
      {stylistHair && p.kind === 'hair' ? (
        <Txt variant="small" muted>
          {t('hair.stylist', { style: stylistHair })}
        </Txt>
      ) : null}
    </View>
  );
}

export function FitLine({ items, closet, weather, occasion }: { items: Partial<Record<Slot, string>>; closet: Garment[]; weather?: WeatherBand; occasion?: Occasion }) {
  const f = lookFit(closet, items);
  if (!f.weather.length && !f.occasions.length) return null;
  const w = f.weather.length ? f.weather.map((b) => tk('weather', b).toLowerCase()).join(', ') : t('fit.noWeather');
  const o = f.occasions.length ? f.occasions.map((x) => tk('occasion', x).toLowerCase()).join(', ') : t('fit.noOccasion');
  const off = (weather && !f.weather.includes(weather)) || (occasion && !f.occasions.includes(occasion));
  return (
    <Txt variant="small" muted>
      {t('fit.line', { weather: w, occasions: o })}
      {off ? ` · ${t('fit.notQuite')}` : ''}
    </Txt>
  );
}
