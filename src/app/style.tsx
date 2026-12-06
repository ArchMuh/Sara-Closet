import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { MAX_OUTFITS, evaluateOutfit, generateOutfits, swapOptions } from '@/core/engine';
import { bandForTemperature } from '@/core/rules';
import type { CoverageLevel, Occasion, OutfitSuggestion, Slot, StyleRequest, StyleResult, WeatherBand } from '@/core/types';
import { applyRerank, type RerankedOutfit, type RerankResponse } from '@/core/rerank';
import { getLang, t, tk } from '@/i18n';
import { aiReady, aiStylist } from '@/services/ai';
import { useApp, type WardrobeSource } from '@/state/app';
import { Banner, Button, Chip, ChipRow, Field, Hairline, Header, Numbered, Screen, Toggle, Txt } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { Collage, describeGarment, FitLine, HairLine, inspirationQuery, reasonSentence } from '@/ui/outfit';
import { WeatherLine } from '@/ui/weatherLine';
import { useTodayWeather } from '@/state/weather';
import { space } from '@/ui/theme';

/** Looks shown at a time; "Show more" adds the next page. */
const PAGE = 10;

const OCCASIONS: Occasion[] = ['everyday', 'work', 'date', 'formal', 'active', 'lounge'];
const WEATHER: WeatherBand[] = ['cold', 'cool', 'mild', 'warm', 'hot'];
const COVERAGE: CoverageLevel[] = ['any', 'more', 'most'];

export default function StyleScreen() {
  const app = useApp();
  const c = app.colors;
  const params = useLocalSearchParams<{ anchor?: string; source?: string }>();
  const anchorGarment = params.anchor ? app.findGarment(params.anchor) : undefined;
  const [source, setSource] = useState<WardrobeSource>(params.source === 'sample' || anchorGarment?.isSample ? 'sample' : 'mine');
  const [occasion, setOccasion] = useState<Occasion | undefined>();
  const [weather, setWeather] = useState<WeatherBand | undefined>();
  const [temp, setTemp] = useState('');
  const today = useTodayWeather();
  // Start from today's real weather when the user has set a city; they can change it.
  const [weatherFromToday, setWeatherFromToday] = useState(false);
  const autoApplied = useRef(false);
  useEffect(() => {
    if (!autoApplied.current && today.data && weather === undefined) {
      autoApplied.current = true;
      setWeather(today.data.band);
      setWeatherFromToday(true);
    }
  }, [today.data, weather]);
  const [coverage, setCoverage] = useState<CoverageLevel>('any');
  const [noHeels, setNoHeels] = useState(false);
  const [locked, setLocked] = useState<Partial<Record<Slot, string>>>({});
  const [showFilters, setShowFilters] = useState(false);
  // Swaps edit the generated looks; edits belong to one generation and reset when filters/locks change.
  const [edited, setEdited] = useState<{ base: StyleResult; looks: OutfitSuggestion[]; swapIdx: Record<string, number>; note: string | null } | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, string>>({});
  const [wornKeys, setWornKeys] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  // The AI stylist's ranking and notes belong to one generation, like swaps.
  const [stylist, setStylist] = useState<{ base: StyleResult; rerank: RerankResponse } | null>(null);
  const [stylistBusy, setStylistBusy] = useState(false);
  const [stylistError, setStylistError] = useState<string | null>(null);

  const closet = app.closetFor(source);
  const req: StyleRequest = useMemo(
    () => ({ anchorId: params.anchor, locked, occasion, weather, coverage, noHeels, maxOutfits: MAX_OUTFITS }),
    [params.anchor, locked, occasion, weather, coverage, noHeels],
  );
  const result = useMemo(() => generateOutfits(closet, req), [closet, req]);

  const current = edited && edited.base === result ? edited : { base: result, looks: result.outfits, swapIdx: {} as Record<string, number>, note: null as string | null };
  const { looks, swapIdx, note } = current;
  const setNote = (text: string | null) => setEdited({ ...current, note: text });

  const onTemp = (s: string) => {
    setTemp(s);
    const n = parseFloat(s.replace(',', '.'));
    if (Number.isFinite(n)) {
      setWeather(bandForTemperature(n));
      setWeatherFromToday(false);
    }
  };

  const toggleLock = (slot: Slot, id: string) => {
    Haptics.selectionAsync().catch(() => undefined);
    setLocked((prev) => {
      const next = { ...prev };
      if (next[slot] === id) delete next[slot];
      else next[slot] = id;
      return next;
    });
  };

  // Looks are addressed by key: the AI stylist may show them in a different order than the engine made them.
  const swap = (shownLook: OutfitSuggestion, slot: Slot) => {
    const lookIndex = looks.findIndex((l) => l.key === shownLook.key);
    if (lookIndex < 0) return;
    const look = looks[lookIndex];
    const opts = swapOptions(closet, req, look.items, slot);
    if (!opts.length) {
      setNote(t('style.noSwap', { slot: tk('cat', slot).toLowerCase() }));
      return;
    }
    const k = `${lookIndex}:${slot}`;
    const i = (swapIdx[k] ?? -1) + 1;
    const nextId = opts[i % opts.length];
    const updated = evaluateOutfit(closet, req, { ...look.items, [slot]: nextId });
    // Keep a swapped look where the stylist ranked it; its note described the old pieces, so drop it.
    if (stylist && stylist.base === result) {
      const { order, explanations = {}, hair = {}, rejected = [] } = stylist.rerank;
      const { [look.key]: _old, ...rest } = explanations;
      const { [look.key]: _oldHair, ...restHair } = hair;
      setStylist({ base: result, rerank: { order: order.map((k) => (k === look.key ? updated.key : k)), explanations: rest, hair: restHair, rejected: rejected.filter((k) => k !== look.key) } });
    }
    setEdited({
      base: result,
      looks: looks.map((l, j) => (j === lookIndex ? { ...updated, warnings: [...new Set([...look.warnings.filter((w) => w !== 'fabricClash'), ...updated.warnings])] } : l)),
      swapIdx: { ...swapIdx, [k]: i },
      note: null,
    });
  };

  const save = async (look: OutfitSuggestion) => {
    if (savedKeys[look.key]) return;
    const id = uuid.v4();
    await app.saveOutfit({ id, source, items: look.items, occasion: occasion ?? null, weather: weather ?? null, createdAt: new Date().toISOString(), wornDates: [] });
    setSavedKeys({ ...savedKeys, [look.key]: id });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const worn = async (look: OutfitSuggestion) => {
    const ids = Object.values(look.items).filter(Boolean) as string[];
    await app.markWorn(ids);
    const savedId = savedKeys[look.key];
    const today = new Date().toISOString();
    if (savedId) {
      const o = app.outfits.find((x) => x.id === savedId);
      if (o) await app.saveOutfit({ ...o, wornDates: [...o.wornDates, today] });
    } else {
      const id = uuid.v4();
      await app.saveOutfit({ id, source, items: look.items, occasion: occasion ?? null, weather: weather ?? null, createdAt: today, wornDates: [today] });
      setSavedKeys({ ...savedKeys, [look.key]: id });
    }
    setWornKeys(new Set([...wornKeys, look.key]));
  };

  const styled = stylist && stylist.base === result ? stylist.rerank : null;
  const baseLooks = looks.filter((l) => l.key);
  const allLooks = styled ? applyRerank(baseLooks, styled, new Set(closet.map((g) => g.id))) : baseLooks;
  const canStyle = aiReady(app.settings) && baseLooks.length >= 2;

  const askStylist = async () => {
    setStylistBusy(true);
    setStylistError(null);
    try {
      const rerank = await aiStylist(app.settings, baseLooks, closet, req, getLang() === 'ar' ? 'ar' : 'en');
      setStylist({ base: result, rerank });
      setShown(PAGE);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (e) {
      setStylistError((e as Error).message || t('style.stylistFailed'));
    } finally {
      setStylistBusy(false);
    }
  };
  const realLooks = allLooks.slice(0, shown);
  const errors = looks.filter((l) => !l.key).flatMap((l) => l.warnings);
  const filterCount = [coverage !== 'any' ? coverage : undefined, noHeels || undefined].filter(Boolean).length;

  return (
    <Screen>
      <Header title={anchorGarment ? t('style.titlePiece') : t('style.titleBuild')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        <View style={{ paddingHorizontal: space.md, gap: space.md }}>
          {!params.anchor ? (
            <View style={{ flexDirection: 'row', gap: space.lg }} accessibilityRole="tablist">
              {(['mine', 'sample'] as WardrobeSource[]).map((s) => (
                <Pressable key={s} onPress={() => { setSource(s); setLocked({}); }} accessibilityRole="tab" accessibilityState={{ selected: source === s }} style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}>
                  <Txt variant={source === s ? 'labelStrong' : 'label'} muted={source !== s}>
                    {s === 'mine' ? t('closet.mine') : t('closet.sample')}
                  </Txt>
                  <View style={{ height: 1, backgroundColor: source === s ? c.text : 'transparent' }} />
                </Pressable>
              ))}
            </View>
          ) : anchorGarment ? (
            <Txt variant="body" muted>
              {describeGarment(anchorGarment)}
            </Txt>
          ) : null}

          <View style={{ gap: space.sm }}>
            <Txt variant="labelStrong">{t('style.whatOccasion')}</Txt>
            <ChipRow>
              {OCCASIONS.map((o) => (
                <Chip key={o} label={tk('occasion', o)} selected={occasion === o} onPress={() => setOccasion(occasion === o ? undefined : o)} />
              ))}
            </ChipRow>
            <Txt variant="labelStrong">{t('style.whatWeather')}</Txt>
            <ChipRow>
              {today.data ? (
                <Chip
                  label={t('style.todayWeather', { place: today.place!.name, temp: today.data.dayTemp, band: tk('weather', today.data.band) })}
                  selected={weatherFromToday && weather === today.data.band}
                  onPress={() => {
                    setTemp('');
                    const on = !(weatherFromToday && weather === today.data!.band);
                    setWeather(on ? today.data!.band : undefined);
                    setWeatherFromToday(on);
                  }}
                />
              ) : null}
              {WEATHER.map((w) => (
                <Chip
                  key={w}
                  label={`${tk('weather', w)} · ${t(`weather.${w}Hint` as 'weather.coldHint')}`}
                  selected={!weatherFromToday && weather === w}
                  onPress={() => {
                    setTemp('');
                    setWeatherFromToday(false);
                    setWeather(weather === w && !weatherFromToday ? undefined : w);
                  }}
                />
              ))}
            </ChipRow>
            {!today.place ? <WeatherLine /> : null}
          </View>

          <Pressable onPress={() => setShowFilters((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showFilters }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 }}>
            <Icon name="sliders" color={c.text} size={20} />
            <Txt variant="labelStrong" style={{ flex: 1 }}>
              {t('style.filters')}
              {filterCount ? ` (${filterCount})` : ''}
            </Txt>
            <Txt variant="small" muted>
              {t('style.offline')}
            </Txt>
          </Pressable>

          {showFilters ? (
            <View style={{ gap: space.md }}>
              <Field label={t('style.temperature')} value={temp} onChangeText={onTemp} keyboardType="number-pad" />
              <Txt variant="small" muted>
                {t('style.coverage')}
              </Txt>
              <ChipRow>
                {COVERAGE.map((cv) => (
                  <Chip key={cv} label={tk('coverage', cv)} selected={coverage === cv} onPress={() => setCoverage(cv)} />
                ))}
              </ChipRow>
              <Txt variant="small" muted>
                {t('style.coverageNote')}
              </Txt>
              <Toggle label={t('style.noHeels')} value={noHeels} onValueChange={setNoHeels} />
            </View>
          ) : null}
          <Hairline />

          {errors.map((w) => (
            <Banner key={w} tone="warn" text={t(`style.warn.${w}`)} />
          ))}
          {result.skippedUncategorized > 0 && source === 'mine' ? (
            <Txt variant="small" color={c.accent}>
              {t('style.skipped', { n: result.skippedUncategorized })}
            </Txt>
          ) : null}
          {note ? <Banner text={note} /> : null}

          {!realLooks.length && !errors.length ? (
            <View style={{ gap: space.md, paddingVertical: space.lg }}>
              <Txt variant="displaySm">{t('style.noneTitle')}</Txt>
              <Txt variant="body" muted>
                {t('style.noneBody')}
              </Txt>
              <Button label={t('today.takePhoto')} variant="primary" icon="camera" onPress={() => router.push('/add/camera')} />
              {source === 'mine' ? <Button label={t('today.trySample')} onPress={() => setSource('sample')} /> : null}
            </View>
          ) : null}
        </View>

        {canStyle ? (
          <View style={{ paddingHorizontal: space.md, marginTop: space.lg, gap: space.xs }}>
            <Button
              label={styled ? t('style.stylistDone') : t('style.askStylist')}
              icon={styled ? 'check' : 'sparkle'}
              variant={styled ? 'outline' : 'primary'}
              onPress={askStylist}
              busy={stylistBusy}
              disabled={!!styled}
            />
            <Txt variant="small" muted>
              {stylistError ?? t('style.stylistNote')}
            </Txt>
          </View>
        ) : null}

        {realLooks.map((look, i) => {
          const missingText = look.missing.map((m) => t(`style.missing.${m}`)).join(', ');
          const sentence = reasonSentence(look.reasons, closet);
          const isSaved = !!savedKeys[look.key];
          const isWorn = wornKeys.has(look.key);
          return (
            <View key={`${i}-${look.key}`} style={{ marginTop: space.lg, gap: space.sm }}>
              <View style={{ paddingHorizontal: space.md }}>
                <Numbered n={i + 1} label={look.complete ? t('style.look') : t('style.incomplete')} />
              </View>
              <Collage
                items={look.items}
                closet={closet}
                onPressItem={(_, id) => router.push(`/item/${id}`)}
                renderBadge={(slot, id) => {
                  const g = closet.find((x) => x.id === id);
                  const name = describeGarment(g);
                  const isLocked = locked[slot] === id || params.anchor === id;
                  return (
                    <>
                      <Pressable
                        onPress={() => swap(look, slot)}
                        disabled={params.anchor === id || locked[slot] === id}
                        accessibilityRole="button"
                        accessibilityLabel={t('style.swap', { item: name })}
                        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: params.anchor === id || locked[slot] === id ? 0 : 1 }}
                      >
                        <Icon name="swap" color="#000" size={18} />
                      </Pressable>
                      <Pressable
                        onPress={() => params.anchor !== id && toggleLock(slot, id)}
                        accessibilityRole="button"
                        accessibilityState={{ checked: isLocked }}
                        accessibilityLabel={isLocked ? t('style.unlock', { item: name }) : t('style.lock', { item: name })}
                        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name={isLocked ? 'lock' : 'unlock'} color="#000" size={18} strokeWidth={isLocked ? 1.8 : 1.2} />
                      </Pressable>
                    </>
                  );
                }}
              />
              <View style={{ paddingHorizontal: space.md, gap: space.sm }}>
                {sentence ? <Txt variant="body">{sentence}</Txt> : null}
                <FitLine items={look.items} closet={closet} weather={weather} occasion={occasion} />
                <HairLine items={look.items} closet={closet} occasion={occasion} weather={weather} prefs={app.settings.hair} stylistHair={(look as RerankedOutfit).modelHair} />
                {(look as RerankedOutfit).modelExplanation ? (
                  <Txt variant="body" muted>
                    {t('style.stylistSays', { note: (look as RerankedOutfit).modelExplanation! })}
                  </Txt>
                ) : null}
                {!look.complete && missingText ? (
                  <Txt variant="body" color={c.accent}>
                    {t('style.missingLine', { list: missingText })}
                  </Txt>
                ) : null}
                {look.warnings.map((w) => (
                  <Txt key={w} variant="small" color={c.accent}>
                    {t(`style.warn.${w}`)}
                  </Txt>
                ))}
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Button label={isSaved ? t('style.saved') : t('style.saveLook')} icon={isSaved ? 'bookmarkFilled' : 'bookmark'} onPress={() => save(look)} style={{ flex: 1 }} />
                  {source === 'mine' ? (
                    <Button label={isWorn ? t('style.wornLogged') : t('style.wornToday')} icon={isWorn ? 'check' : undefined} onPress={() => worn(look)} disabled={isWorn} style={{ flex: 1 }} />
                  ) : null}
                </View>
                <Button label={t('tryon.see')} icon="sparkle" variant="outline" onPress={() => router.push({ pathname: '/tryon', params: { items: JSON.stringify(look.items), source, ...(occasion ? { occasion } : {}), ...(weather ? { weather } : {}) } })} />
                <Button
                  label={t('board.open')}
                  icon="share"
                  variant="outline"
                  onPress={() => router.push({ pathname: '/board', params: { items: JSON.stringify(look.items), source, ...(occasion ? { occasion } : {}) } })}
                />
                <Button
                  label={t('style.inspiration')}
                  icon="search"
                  variant="text"
                  onPress={() => {
                    const q = inspirationQuery(look.items, closet);
                    if (q) WebBrowser.openBrowserAsync(`https://www.pinterest.com/search/pins/?q=${encodeURIComponent(q)}`).catch(() => undefined);
                  }}
                />
              </View>
            </View>
          );
        })}
        {allLooks.length > realLooks.length ? (
          <View style={{ paddingHorizontal: space.md }}>
            <Button label={t('style.showMore', { n: Math.min(PAGE, allLooks.length - realLooks.length) })} icon="plus" onPress={() => setShown((n) => n + PAGE)} />
          </View>
        ) : realLooks.length > 3 ? (
          <Txt variant="small" muted style={{ paddingHorizontal: space.md, textAlign: 'center' }}>
            {t('style.allShown', { n: realLooks.length })}
          </Txt>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
