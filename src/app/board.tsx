import * as Haptics from 'expo-haptics';
import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { G, Image as SvgImage, Rect, Text as SvgText } from 'react-native-svg';

import { BOARD_H, BOARD_THEMES, BOARD_W, layoutBoard } from '@/core/board';
import type { Garment } from '@/core/types';
import { fromItems, type WornPiece } from '@/core/wear';
import { t, tk } from '@/i18n';
import { photoSource } from '@/services/photos';
import { useApp, type WardrobeSource } from '@/state/app';
import { Banner, Button, Field, Header, Screen, Toggle, Txt } from '@/ui/components';
import { describeGarment } from '@/ui/outfit';
import { fonts, space } from '@/ui/theme';

/** Splits the piece names into lines that fit the board's width (rough per-character estimate). */
function wrap(parts: string[], maxChars: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const p of parts) {
    const next = cur ? `${cur}  ·  ${p}` : p;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = p;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

/** "Navy blazer, Zara": the shop name when known, else colour + type, with the brand if the user typed one. */
function pieceName(g: Garment): string {
  const base = g.name?.trim() || describeGarment(g);
  const cap = base.charAt(0).toUpperCase() + base.slice(1);
  return g.brand ? `${cap}, ${g.brand}` : cap;
}

/**
 * Outfit board: the look's real photos laid out on a 9:16 Story canvas, exported as a PNG and shared.
 * Nothing leaves the phone except through the share sheet the user opens. Params: items (JSON slot →
 * garment id), source, and outfit (a saved look's id), as for the try-on.
 */
export default function Board() {
  const app = useApp();
  const c = app.colors;
  const params = useLocalSearchParams<{ items?: string; source?: string; outfit?: string; occasion?: string }>();
  const source: WardrobeSource = params.source === 'sample' ? 'sample' : 'mine';
  const closet = app.closetFor(source);
  const saved = params.outfit ? app.outfits.find((o) => o.id === params.outfit) : undefined;

  const worn: WornPiece[] = useMemo(() => {
    let list: WornPiece[] = [];
    if (saved) list = fromItems(saved.items, saved.extras ?? [], saved.layers ?? []);
    else
      try {
        list = fromItems(JSON.parse(params.items ?? '{}'));
      } catch {
        list = [];
      }
    const ids = new Set(closet.map((g) => g.id));
    return list.filter((p) => ids.has(p.id));
  }, [saved, params.items, closet]);
  const byId = useMemo(() => new Map(closet.map((g) => [g.id, g])), [closet]);
  const boxes = useMemo(() => layoutBoard(worn), [worn]);

  const occasionId = saved?.occasion ?? params.occasion;
  const occasion = occasionId ? tk('occasion', occasionId) : '';
  const [title, setTitle] = useState(occasion || t('board.defaultTitle'));
  const [themeId, setThemeId] = useState(BOARD_THEMES[0].id);
  const [showNames, setShowNames] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Set<string>>(new Set());
  const theme = BOARD_THEMES.find((x) => x.id === themeId) ?? BOARD_THEMES[0];
  const svgRef = useRef<Svg>(null);

  const { width } = useWindowDimensions();
  const previewW = Math.min(width - 2 * space.md, 420);
  const names = wrap(
    worn.map((p) => byId.get(p.id)).filter((g): g is Garment => !!g).map(pieceName),
    44,
    3,
  );
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  // Bundled sample art loads synchronously; files signal onLoad. Wait so the export isn't missing a piece.
  // If a load event never arrives, don't keep the button disabled forever.
  const [grace, setGrace] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGrace(true), 2500);
    return () => clearTimeout(timer);
  }, []);
  const allLoaded = grace || boxes.every((b) => loaded.has(b.id) || byId.get(b.id)?.photo.kind === 'asset');

  const share = () => {
    if (!svgRef.current) return;
    setBusy(true);
    setError(null);
    try {
      svgRef.current.toDataURL(
        async (b64: string) => {
          try {
            const file = new File(Paths.cache, `sara-look-${Date.now().toString(36)}.png`);
            file.write(b64, { encoding: 'base64' });
            if (!(await Sharing.isAvailableAsync())) throw new Error(t('board.noShare'));
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
            await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        },
        { width: BOARD_W, height: BOARD_H },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const namesTop = 1700;
  return (
    <Screen>
      <Header title={t('board.title')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {!boxes.length ? <Banner tone="warn" text={t('board.empty')} /> : null}
        <View style={{ alignSelf: 'center', width: previewW, aspectRatio: BOARD_W / BOARD_H, borderWidth: 1, borderColor: c.hairline }}>
          <Svg ref={svgRef} width="100%" height="100%" viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}>
            <Rect x={0} y={0} width={BOARD_W} height={BOARD_H} fill={theme.bg} />
            <SvgText x={BOARD_W / 2} y={150} fill={theme.text} fontFamily={fonts.display} fontSize={84} textAnchor="middle">
              {title.trim().slice(0, 28)}
            </SvgText>
            <SvgText x={BOARD_W / 2} y={210} fill={theme.muted} fontFamily={fonts.light} fontSize={28} letterSpacing={6} textAnchor="middle">
              {date.toUpperCase()}
            </SvgText>
            {boxes.map((b) => {
              const g = byId.get(b.id);
              const src = g ? photoSource(g.photo) : null;
              if (!src) return null;
              const cx = b.x + b.w / 2;
              const cy = b.y + b.h / 2;
              const pad = theme.card ? 16 : 0;
              return (
                <G key={b.id} rotation={b.rotate} origin={`${cx}, ${cy}`}>
                  {theme.card ? <Rect x={b.x} y={b.y} width={b.w} height={b.h} rx={18} fill={theme.card} /> : null}
                  <SvgImage
                    href={src}
                    x={b.x + pad}
                    y={b.y + pad}
                    width={b.w - 2 * pad}
                    height={b.h - 2 * pad}
                    preserveAspectRatio="xMidYMid meet"
                    onLoad={() => setLoaded((s) => (s.has(b.id) ? s : new Set(s).add(b.id)))}
                  />
                </G>
              );
            })}
            {showNames
              ? names.map((line, i) => (
                  <SvgText key={i} x={BOARD_W / 2} y={namesTop + i * 44} fill={theme.muted} fontFamily={fonts.light} fontSize={27} textAnchor="middle">
                    {line}
                  </SvgText>
                ))
              : null}
            <SvgText x={BOARD_W / 2} y={1860} fill={theme.text} fontFamily={fonts.display} fontSize={44} letterSpacing={14} textAnchor="middle">
              SARA
            </SvgText>
          </Svg>
        </View>

        <Field label={t('board.caption')} value={title} onChangeText={setTitle} placeholder={t('board.defaultTitle')} />
        <View style={{ gap: space.sm }}>
          <Txt variant="small" muted>
            {t('board.background')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: space.sm }} accessibilityRole="radiogroup">
            {BOARD_THEMES.map((th) => (
              <Pressable
                key={th.id}
                onPress={() => setThemeId(th.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: th.id === themeId }}
                accessibilityLabel={tk('board.bg', th.id)}
                hitSlop={4}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: th.bg, borderWidth: th.id === themeId ? 2 : 1, borderColor: th.id === themeId ? c.text : c.hairline }}
              />
            ))}
          </View>
        </View>
        <Toggle label={t('board.showNames')} value={showNames} onValueChange={setShowNames} />
        {error ? <Banner tone="error" text={error} /> : null}
        <Button
          label={busy ? t('board.preparing') : allLoaded ? t('board.share') : t('board.loading')}
          icon="share"
          variant="primary"
          disabled={busy || !boxes.length || !allLoaded}
          onPress={share}
        />
        <Txt variant="small" muted style={{ textAlign: 'center' }}>
          {t('board.privacy')}
        </Txt>
      </ScrollView>
    </Screen>
  );
}
