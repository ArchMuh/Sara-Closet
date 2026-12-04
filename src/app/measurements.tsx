import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextStyle } from 'react-native';

import { BUILDS, MEASURES, parseMeasure, toDisplay, unitOf, type BodyProfile, type MeasureKey } from '@/core/body';
import { t } from '@/i18n';
import { useApp } from '@/state/app';
import { Banner, Button, Chip, ChipRow, Hairline, Header, Numbered, Screen, styles, Toggle, Txt } from '@/ui/components';
import { space, type } from '@/ui/theme';

type Drafts = Record<MeasureKey, string>;

const draftsFrom = (b: BodyProfile, imperial: boolean): Drafts =>
  Object.fromEntries(MEASURES.map((k) => [k, toDisplay(k, b[k], imperial)])) as Drafts;

/**
 * The user's body measurements, with how-to-measure help for each one. Used to give the try-on model (and
 * "On me") the user's real height and proportions. Offered once on first launch; always reachable from
 * Settings and the try-on screen.
 */
export default function Measurements() {
  const app = useApp();
  const c = app.colors;
  const saved = app.settings.body;
  const [imperial, setImperial] = useState(saved.imperial);
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFrom(saved, saved.imperial));
  const [build, setBuild] = useState(saved.build);
  const [useForModel, setUseForModel] = useState(saved.useForModel);
  const [open, setOpen] = useState<MeasureKey | null>(null);
  const [bad, setBad] = useState<MeasureKey[]>([]);
  const [busy, setBusy] = useState(false);

  // Offered once: opening it (on first launch or from anywhere) counts as asked.
  useEffect(() => {
    if (!app.settings.bodyAsked) app.updateSetting('bodyAsked', true).catch(() => undefined);
  }, [app]);

  /** Converts what is typed when the unit changes (unreadable fields are left as they are). */
  const switchUnits = (next: boolean) => {
    if (next === imperial) return;
    setDrafts((d) =>
      Object.fromEntries(
        MEASURES.map((k) => {
          const v = parseMeasure(k, d[k], imperial);
          return [k, v === undefined ? d[k] : toDisplay(k, v, next)];
        }),
      ) as Drafts,
    );
    setImperial(next);
  };

  const save = async () => {
    const next: BodyProfile = { ...saved, imperial, build, useForModel };
    const wrong: MeasureKey[] = [];
    for (const k of MEASURES) {
      const v = parseMeasure(k, drafts[k], imperial);
      if (v === undefined) wrong.push(k);
      else next[k] = v;
    }
    setBad(wrong);
    if (wrong.length) {
      setOpen(wrong[0]);
      return;
    }
    setBusy(true);
    try {
      await app.updateSetting('body', next);
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={t('body.title')} onBack={() => router.back()} backIcon="close" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space.sm }}>
            <Txt variant="body">{t('body.intro')}</Txt>
            <Txt variant="small" muted>
              {t('body.privacy')}
            </Txt>
          </View>

          <ChipRow>
            <Chip label={t('body.metric')} selected={!imperial} onPress={() => switchUnits(false)} />
            <Chip label={t('body.imperial')} selected={imperial} onPress={() => switchUnits(true)} />
          </ChipRow>

          <View style={{ gap: space.sm }}>
            <Numbered n={1} label={t('body.howTitle')} />
            <Txt variant="small" muted>
              {t('body.tape')}
            </Txt>
            {MEASURES.map((k) => {
              const isOpen = open === k;
              const wrong = bad.includes(k);
              return (
                <View key={k} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <Txt variant="body" style={{ flex: 1 }}>
                      {t(`body.${k}` as 'body.heightCm')}
                    </Txt>
                    <TextInput
                      value={drafts[k]}
                      onChangeText={(v) => {
                        setDrafts((d) => ({ ...d, [k]: v }));
                        if (wrong) setBad((b) => b.filter((x) => x !== k));
                      }}
                      keyboardType={k === 'heightCm' && imperial ? 'default' : 'decimal-pad'}
                      placeholder="—"
                      placeholderTextColor={c.textMuted}
                      accessibilityLabel={`${t(`body.${k}` as 'body.heightCm')} (${unitOf(k, imperial)})`}
                      style={[styles.input, type.body, { width: 80, textAlign: 'center', color: c.text, borderBottomColor: wrong ? c.accent : c.text } as TextStyle]}
                    />
                    <Txt variant="small" muted style={{ width: 24 }}>
                      {unitOf(k, imperial)}
                    </Txt>
                    <Pressable onPress={() => setOpen(isOpen ? null : k)} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={t('body.howTitle')} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: isOpen ? c.text : c.hairline, alignItems: 'center', justifyContent: 'center' }}>
                      <Txt variant="labelStrong">?</Txt>
                    </Pressable>
                  </View>
                  {wrong ? (
                    <Txt variant="small" color={c.accent}>
                      {t('body.invalid')}
                    </Txt>
                  ) : null}
                  {isOpen ? (
                    <Txt variant="small" muted>
                      {t(`body.how.${k}` as 'body.how.heightCm')}
                    </Txt>
                  ) : null}
                </View>
              );
            })}
          </View>

          <Hairline />
          <View style={{ gap: space.sm }}>
            <Numbered n={2} label={t('body.build')} />
            <ChipRow>
              {BUILDS.map((b) => (
                <Chip key={b} label={t(`body.build.${b}` as 'body.build.slim')} selected={build === b} onPress={() => setBuild(build === b ? null : b)} />
              ))}
            </ChipRow>
          </View>

          <Hairline />
          <Toggle label={t('body.useForModel')} sub={t('body.useForModelSub')} value={useForModel} onValueChange={setUseForModel} />

          {bad.length ? <Banner tone="error" text={t('body.invalid')} /> : null}
          <Button label={t('body.save')} variant="primary" onPress={save} busy={busy} />
          <Button label={t('body.skip')} variant="text" onPress={() => router.back()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
