import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SaraVision } from '../../../modules/sara-vision';
import type { ClassifiedCandidate, ProductCandidate } from '@/core/match';
import type { Garment } from '@/core/types';
import { brandDomain, brandSearchQuery, INDITEX_BRANDS, parseGtin, parseInditexCode, parseTagText } from '@/core/tag';
import { COLORS } from '@/core/taxonomy';
import { t, tk } from '@/i18n';
import { lookupProduct, type LookupState } from '@/services/lookup';
import { recognitionCapabilities } from '@/services/recognition';
import { setPendingDetails, startProductDraft } from '@/state/addflow';
import { useApp } from '@/state/app';
import { updateDraftGarment, useDraft } from '@/state/draft';
import { Banner, Button, Chip, ChipRow, Field, Hairline, Header, Loading, Numbered, Screen, Toggle, Txt } from '@/ui/components';
import { space } from '@/ui/theme';

type Mode = 'barcode' | 'tag' | 'type';
type ImportKey = 'brand' | 'styleCode' | 'color' | 'size' | 'material' | 'link';

interface Form {
  barcode: string;
  symbology?: string;
  brand: string;
  brandFromOcr: boolean;
  styleCode: string;
  color: string;
  size: string;
  price: string;
}

function colorIdFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = text.toLowerCase();
  const byLength = [...COLORS].sort((a, b) => b.id.length - a.id.length);
  for (const c of byLength) {
    const name = tk('color', c.id).toLowerCase();
    if (s.includes(name) || s.includes(c.id.toLowerCase())) return c.id;
  }
  return null;
}

export default function Scan() {
  const app = useApp();
  const c = app.colors;
  const draft = useDraft();
  // Standalone: opened from "Add a piece" to start a new piece from a barcode or price tag (no draft yet).
  const solo = useLocalSearchParams<{ standalone?: string }>().standalone === '1';
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const caps = recognitionCapabilities();
  const [perm, request] = useCameraPermissions();
  const [mode, setMode] = useState<Mode>('barcode');
  const [form, setForm] = useState<Form>({ barcode: '', brand: draft?.garment.brand ?? '', brandFromOcr: false, styleCode: draft?.garment.productCode ?? '', color: '', size: draft?.garment.size ?? '', price: '' });
  const [reading, setReading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [state, setState] = useState<LookupState | null>(null);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<ClassifiedCandidate | null>(null);
  const [imports, setImports] = useState<Record<ImportKey, boolean>>({ brand: true, styleCode: true, color: false, size: false, material: true, link: true });
  const cam = useRef<CameraView>(null);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastScan = useRef('');

  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  const gtin = form.barcode ? parseGtin(form.barcode, form.symbology) : null;
  const gtinError = gtin && !gtin.ok ? t(`scan.bad.${gtin.reason}`) : null;
  // Zara / Stradivarius / Bershka… tags: the shop's own code, decoded into the article reference and size.
  const inditex = form.barcode ? parseInditexCode(form.barcode) : null;
  const storeSpecific = (gtin && gtin.ok && gtin.info.storeSpecific) || !!inditex;

  const onScanned = (r: BarcodeScanningResult) => {
    if (!r.data || r.data === lastScan.current) return;
    lastScan.current = r.data;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    const ind = parseInditexCode(r.data);
    if (ind) {
      const next = { ...form, barcode: r.data, symbology: r.type, styleCode: ind.reference, size: form.size || ind.size || '' };
      setForm(next);
      setOcrError(null);
      setMode('type');
      // Still try every barcode database: shop codes are rarely listed, but it costs nothing to ask.
      lookup(next);
      return;
    }
    const parsed = parseGtin(r.data, r.type);
    if (!parsed.ok && parsed.reason === 'unsupportedSymbology') {
      set({ styleCode: form.styleCode || r.data.slice(0, 40) });
      setOcrError(t('scan.bad.unsupportedSymbology'));
    } else {
      set({ barcode: r.data, symbology: r.type });
      setOcrError(null);
      // Look it up straight away; a valid barcode needs nothing else from the user.
      if (parsed.ok) lookup({ ...form, barcode: r.data, symbology: r.type });
    }
    setMode('type');
  };

  const readTag = async () => {
    if (!cam.current) return;
    setReading(true);
    setOcrError(null);
    let uri: string | null = null;
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.85 });
      uri = pic.uri;
      const res = await SaraVision.recognizeText(pic.uri);
      const p = parseTagText(res.text);
      const next: Form = {
        ...form,
        barcode: p.barcode ?? form.barcode,
        symbology: p.barcode ? undefined : form.symbology,
        brand: form.brand || p.brandGuess || '',
        brandFromOcr: !form.brand && !!p.brandGuess,
        styleCode: p.styleCode ?? form.styleCode,
        color: p.color ?? form.color,
        size: p.size ?? form.size,
        price: p.price ?? form.price,
      };
      const tagInditex = next.barcode ? parseInditexCode(next.barcode) : null;
      if (tagInditex) {
        next.styleCode = next.styleCode || tagInditex.reference;
        next.size = next.size || tagInditex.size || '';
      }
      const tagGtin = next.barcode ? parseGtin(next.barcode, next.symbology) : null;
      if (tagGtin?.ok || tagInditex) lookup(next);
      setForm((f) => ({
        ...f,
        barcode: p.barcode ?? f.barcode,
        symbology: p.barcode ? undefined : f.symbology,
        brand: f.brand || p.brandGuess || '',
        brandFromOcr: !f.brand && !!p.brandGuess,
        styleCode: next.styleCode,
        color: p.color ?? f.color,
        size: next.size,
        price: p.price ?? f.price,
      }));
      setMode('type');
    } catch {
      setOcrError(t('scan.ocrFailed'));
    } finally {
      setReading(false);
      if (uri) {
        try {
          new File(uri).delete(); // the tag photo is never kept
        } catch {
          /* ignore */
        }
      }
    }
  };

  const lookup = async (f: Form = form) => {
    const code = f.barcode ? parseGtin(f.barcode, f.symbology) : null;
    setSearching(true);
    setPicked(null);
    setState(null);
    const res = await lookupProduct(app.settings, {
      gtin: code && code.ok ? code.info.lookupCode : null,
      brand: f.brand,
      styleCode: f.styleCode,
      color: f.color,
      size: f.size,
    });
    setState(res);
    setSearching(false);
    // One exact barcode match: pick it, so adding it is a single tap. Possible matches are left for the user.
    if (res.kind === 'done') {
      const exact = res.result.results.filter((x) => x.level === 'exact');
      if (exact.length === 1) setPicked(exact[0]);
    }
    setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 150);
  };

  const useTyped = () => {
    updateDraftGarment({
      brand: form.brand.trim() || null,
      productCode: form.styleCode.trim() || null,
      size: form.size.trim() || null,
    });
    router.back();
  };

  const importSelected = () => {
    if (!picked) return;
    const p = picked.candidate;
    const patch: Record<string, unknown> = { lookupSource: p.source };
    if (imports.brand && p.brand) patch.brand = p.brand;
    if (imports.styleCode && p.styleCode) patch.productCode = p.styleCode;
    if (imports.size && p.size) patch.size = p.size;
    if (imports.material && p.material) patch.material = p.material;
    if (imports.link && p.url) patch.productUrl = p.url;
    if (imports.color) {
      const id = colorIdFromText(p.color);
      if (id) patch.primaryColor = id;
    }
    // Typed details fill anything the product didn't provide.
    if (!patch.brand && form.brand.trim()) patch.brand = form.brand.trim();
    if (!patch.productCode && form.styleCode.trim()) patch.productCode = form.styleCode.trim();
    if (!patch.size && form.size.trim()) patch.size = form.size.trim();
    updateDraftGarment(patch);
    router.back();
  };

  /** What a new piece gets from the tag the user scanned and, if chosen, the product found online. */
  const productPatch = (p: ProductCandidate | null): Partial<Garment> => {
    const v = (x: string | null | undefined) => (x && x.trim() ? x.trim() : null);
    return {
      name: v(p?.title)?.slice(0, 80) ?? null,
      brand: v(p?.brand) ?? v(form.brand),
      price: v(p?.price) ?? v(form.price),
      productCode: v(p?.styleCode) ?? v(form.styleCode),
      size: v(form.size) ?? v(p?.size),
      material: v(p?.material),
      productUrl: p?.url ?? null,
      lookupSource: p?.source ?? null,
      primaryColor: colorIdFromText(p?.color ?? form.color),
    };
  };

  const addWithPhoto = (p: ProductCandidate | null) => {
    setPendingDetails(productPatch(p));
    router.replace('/add/camera');
  };

  const addProduct = async (p: ProductCandidate) => {
    if (!p.image) return addWithPhoto(p);
    setAdding(true);
    setAddError(null);
    let tmp: File | null = null;
    try {
      const dir = new Directory(Paths.cache, 'products');
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      tmp = await File.downloadFileAsync(p.image, new File(dir, `p-${Date.now().toString(36)}.img`), { idempotent: true });
      await startProductDraft(tmp.uri, productPatch(p), app.settings);
      router.replace('/add/review');
    } catch {
      setAddError(t('scan.imageFailed'));
    } finally {
      setAdding(false);
      try {
        tmp?.delete();
      } catch {
        /* cache cleanup is best-effort */
      }
    }
  };

  const searchOnline = () => {
    // Shop codes search best as brand + reference (e.g. "Stradivarius 6704/441/010").
    const q = brandSearchQuery(form.brand, form.styleCode || inditex?.reference || '', form.barcode);
    if (q) WebBrowser.openBrowserAsync(`https://www.google.com/search?q=${encodeURIComponent(q)}`).catch(() => undefined);
  };
  const siteBrand = brandDomain(form.brand) ? form.brand.trim() : null;
  const searchLabel = siteBrand ? t('scan.findOn', { brand: siteBrand }) : t('scan.searchOnline');
  const hasDetails = !!(form.brand.trim() || form.styleCode.trim() || form.barcode.trim() || form.size.trim() || form.price.trim());

  const modeTab = (m: Mode, label: string) => (
    <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}>
      <Txt variant={mode === m ? 'labelStrong' : 'label'} muted={mode !== m}>
        {label}
      </Txt>
      <View style={{ height: 1, backgroundColor: mode === m ? c.text : 'transparent' }} />
    </Pressable>
  );

  const needsCamera = mode === 'barcode' || mode === 'tag';
  const levelLabel = (l: string) => (l === 'exact' ? t('scan.exact') : l === 'possible' ? t('scan.possible') : t('scan.notFound'));

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={solo ? t('scan.soloTitle') : t('scan.title')} onBack={() => router.back()} backIcon="close" />
      <View style={{ flexDirection: 'row', gap: space.lg, paddingHorizontal: space.md }} accessibilityRole="tablist">
        {modeTab('barcode', t('scan.modeBarcode'))}
        {modeTab('tag', t('scan.modeTag'))}
        {modeTab('type', t('scan.modeType'))}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroller} contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          {needsCamera ? (
            !perm ? (
              <Loading />
            ) : !perm.granted ? (
              <View style={{ gap: space.sm }}>
                <Txt variant="body">{t('camera.deniedBody')}</Txt>
                <Button label={perm.canAskAgain ? t('camera.allow') : t('camera.openSettings')} variant="primary" onPress={() => (perm.canAskAgain ? request() : Linking.openSettings())} />
                <Button label={t('scan.modeType')} onPress={() => setMode('type')} />
              </View>
            ) : mode === 'tag' && !caps.textRecognition ? (
              <Banner tone="warn" text={t('scan.ocrUnavailable')} action={{ label: t('scan.modeType'), onPress: () => setMode('type') }} />
            ) : (
              <View style={{ gap: space.sm }}>
                <View style={{ height: 320, backgroundColor: '#000', overflow: 'hidden' }}>
                  <CameraView
                    ref={cam}
                    style={StyleSheet.absoluteFill}
                    barcodeScannerSettings={mode === 'barcode' ? { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'itf14', 'code128'] } : undefined}
                    onBarcodeScanned={mode === 'barcode' ? onScanned : undefined}
                  />
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                    <View style={{ width: '80%', height: mode === 'barcode' ? 110 : 220, borderWidth: 1, borderColor: '#FFF' }} />
                  </View>
                </View>
                <Txt variant="small" muted>
                  {mode === 'barcode' ? t('scan.barcodeHint') : t('scan.tagHint')}
                </Txt>
                {mode === 'tag' ? <Button label={reading ? t('scan.reading') : t('scan.readTag')} variant="primary" icon="camera" onPress={readTag} busy={reading} /> : null}
              </View>
            )
          ) : null}
          {ocrError ? <Banner tone="warn" text={ocrError} /> : null}
          {inditex ? (
            <View style={{ gap: space.sm }}>
              <Banner text={t('scan.inditex', { ref: form.styleCode || inditex.reference, size: inditex.size ?? inditex.sizeCode })} />
              <Txt variant="small" muted>
                {t('scan.whichBrand')}
              </Txt>
              <ChipRow>
                {INDITEX_BRANDS.map((b) => (
                  <Chip key={b} label={b} selected={form.brand === b} onPress={() => set({ brand: b, brandFromOcr: false })} />
                ))}
              </ChipRow>
              <Button label={searchLabel} icon="search" variant="primary" onPress={searchOnline} />
              {solo ? <Button label={t('scan.addWithPhoto')} icon="camera" onPress={() => addWithPhoto(null)} /> : <Button label={t('scan.useTyped')} onPress={useTyped} />}
            </View>
          ) : null}

          <Hairline />
          <Field label={t('scan.barcode')} value={form.barcode} onChangeText={(v) => set({ barcode: v.replace(/[^\d\s]/g, ''), symbology: undefined })} keyboardType="number-pad" note={gtinError ?? (storeSpecific ? t('scan.storeSpecific') : undefined)} />
          <Field label={t('scan.brand')} value={form.brand} onChangeText={(v) => set({ brand: v, brandFromOcr: false })} autoCapitalize="words" note={form.brandFromOcr ? t('scan.brandCheck') : undefined} />
          <Field label={t('scan.styleCode')} value={form.styleCode} onChangeText={(v) => set({ styleCode: v })} autoCapitalize="characters" />
          <Field label={t('scan.colour')} value={form.color} onChangeText={(v) => set({ color: v })} />
          <Field label={t('scan.size')} value={form.size} onChangeText={(v) => set({ size: v })} autoCapitalize="characters" />
          {solo ? (
            <Field label={t('scan.price')} value={form.price} onChangeText={(v) => set({ price: v })} autoCapitalize="none" />
          ) : form.price ? (
            <Txt variant="small" muted>
              {t('scan.price')}: {form.price}
            </Txt>
          ) : null}

          <View style={{ gap: space.sm }}>
            <Button label={t('scan.lookup')} variant={inditex ? 'outline' : 'primary'} onPress={() => lookup()} busy={searching} disabled={!!gtinError || !(form.barcode || form.styleCode)} />
            {solo ? (
              <>
                <Button label={t('scan.addWithPhoto')} icon="camera" onPress={() => addWithPhoto(null)} disabled={!hasDetails} />
                <Button label={searchLabel} icon="search" variant="text" onPress={searchOnline} disabled={!(form.brand.trim() || form.styleCode.trim() || form.barcode.trim())} />
              </>
            ) : (
              <>
                <Button label={t('scan.useTyped')} onPress={useTyped} disabled={!(form.brand || form.styleCode || form.size)} />
                <Button label={t('scan.skip')} variant="text" onPress={() => router.back()} />
              </>
            )}
          </View>

          {searching ? <Loading label={t('scan.searching')} /> : null}
          {state && !searching ? (
            state.kind === 'off' ? (
              <Banner text={t('scan.lookupOff')} />
            ) : state.kind === 'notConfigured' ? (
              <Banner text={t('scan.lookupNotConfigured')} />
            ) : state.kind === 'offline' ? (
              <Banner tone="warn" text={t('scan.offline')} />
            ) : state.kind === 'error' ? (
              <Banner tone="error" text={t('scan.lookupFailed', { reason: state.reason })} />
            ) : (
              <View style={{ gap: space.md }}>
                <Txt variant="small" muted>
                  {t('scan.providers', { barcode: t(`scan.provider.${state.result.providers.barcode}`), search: t(`scan.provider.${state.result.providers.search}`) })}
                </Txt>
                {state.result.results.length === 0 ? (
                  <View style={{ gap: 4 }}>
                    <Numbered label={t('scan.notFound')} />
                    <Txt variant="body" muted>
                      {solo ? t('scan.soloNotFound') : t('scan.notFoundBody')}
                    </Txt>
                  </View>
                ) : (
                  state.result.results.slice(0, 6).map((r, i) => {
                    const sel = picked === r;
                    return (
                      <Pressable key={i} onPress={() => setPicked(sel ? null : r)} accessibilityRole="button" accessibilityState={{ selected: sel }} style={{ borderWidth: 1, borderColor: sel ? c.text : c.hairline, padding: space.md, gap: 6 }}>
                        <View style={{ flexDirection: 'row', gap: space.md }}>
                          {solo ? (
                            <View style={{ width: 84, aspectRatio: 2 / 3, backgroundColor: '#FFF' }}>
                              {r.candidate.image ? <Image source={{ uri: r.candidate.image }} style={{ flex: 1 }} contentFit="contain" transition={150} accessibilityLabel={r.candidate.title} /> : null}
                            </View>
                          ) : null}
                          <View style={{ flex: 1, gap: 6 }}>
                            <Txt variant="labelStrong" color={r.level === 'exact' ? c.text : c.accent}>
                              {levelLabel(r.level)}
                            </Txt>
                            <Txt variant="body">{r.candidate.title}</Txt>
                            {r.candidate.price ? <Txt variant="labelStrong">{r.candidate.price}</Txt> : null}
                          </View>
                        </View>
                        <Txt variant="small" muted>
                          {[r.candidate.brand, r.candidate.styleCode, r.candidate.color, r.candidate.size].filter(Boolean).join(' · ')}
                        </Txt>
                        {r.conflicts.length ? (
                          <Txt variant="small" color={c.accent}>
                            {t('scan.conflicts', { list: r.conflicts.map((x) => t(x === 'color' ? 'scan.colour' : x === 'size' ? 'scan.size' : 'scan.brand')).join(', ') })}
                          </Txt>
                        ) : null}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                          <Txt variant="small" muted style={{ flex: 1 }}>
                            {t('scan.source', { source: r.candidate.source })}
                          </Txt>
                          {r.candidate.url ? <Button label={t('scan.openSource')} variant="text" onPress={() => WebBrowser.openBrowserAsync(r.candidate.url!)} /> : null}
                        </View>
                      </Pressable>
                    );
                  })
                )}
                {solo ? (
                  <View style={{ gap: space.sm }}>
                    {addError ? <Banner tone="warn" text={addError} action={picked ? { label: t('scan.addWithPhoto'), onPress: () => addWithPhoto(picked.candidate) } : undefined} /> : null}
                    {picked ? (
                      <>
                        <Button label={picked.candidate.image ? t('scan.addToWardrobe') : t('scan.addWithPhoto')} variant="primary" icon={picked.candidate.image ? 'plus' : 'camera'} onPress={() => addProduct(picked.candidate)} busy={adding} />
                        <Txt variant="small" muted>
                          {picked.level === 'exact' ? t('scan.soloExactNote') : t('scan.soloPossibleNote')}
                        </Txt>
                      </>
                    ) : state.result.results.length ? (
                      <Txt variant="small" muted>
                        {t('scan.soloPick')}
                      </Txt>
                    ) : null}
                  </View>
                ) : picked ? (
                  <View style={{ gap: space.sm }}>
                    <Numbered label={t('scan.choose')} />
                    {(
                      [
                        ['brand', t('scan.brand'), picked.candidate.brand],
                        ['styleCode', t('scan.styleCode'), picked.candidate.styleCode],
                        ['color', t('scan.colour'), picked.candidate.color],
                        ['size', t('scan.size'), picked.candidate.size],
                        ['material', t('review.material'), picked.candidate.material],
                        ['link', t('item.source'), picked.candidate.url],
                      ] as [ImportKey, string, string | null | undefined][]
                    )
                      .filter(([, , v]) => !!v)
                      .map(([k, label, v]) => (
                        <Toggle key={k} label={label} sub={k === 'link' ? picked.candidate.source : (v as string)} value={imports[k]} onValueChange={(on) => setImports({ ...imports, [k]: on })} />
                      ))}
                    <Txt variant="small" muted>
                      {t('scan.photoStays')}
                    </Txt>
                    <Button label={t('scan.import')} variant="primary" onPress={importSelected} />
                  </View>
                ) : null}
              </View>
            )
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
