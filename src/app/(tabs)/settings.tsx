import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { hasBody, MEASURES, toDisplay, unitOf } from '@/core/body';
import { t } from '@/i18n';
import { exportAllData } from '@/services/dataio';
import { normalizeBaseUrl, testLookupServer } from '@/services/lookup';
import { recognitionCapabilities } from '@/services/recognition';
import { useApp } from '@/state/app';
import { Banner, Button, Chip, ChipRow, Field, Hairline, Numbered, Screen, Toggle, Txt } from '@/ui/components';
import { space } from '@/ui/theme';
import { WeatherSettings } from '@/ui/weatherSettings';

export default function Settings() {
  const app = useApp();
  const s = app.settings;
  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const url = urlDraft ?? s.lookupUrl;
  const [codeDraft, setCodeDraft] = useState<string | null>(null);
  const code = codeDraft ?? s.accessCode;
  const setUrl = setUrlDraft;
  const [testMsg, setTestMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [testing, setTesting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const caps = recognitionCapabilities();
  const [upd, setUpd] = useState<{ busy: boolean; msg: string | null; ready: boolean }>({ busy: false, msg: null, ready: false });

  const checkUpdates = async () => {
    setUpd({ busy: true, msg: null, ready: false });
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        setUpd({ busy: false, msg: t('settings.updatesNone'), ready: false });
        return;
      }
      await Updates.fetchUpdateAsync();
      setUpd({ busy: false, msg: t('settings.updatesReady'), ready: true });
    } catch (e) {
      setUpd({ busy: false, msg: t('settings.updatesFailed', { reason: (e as Error).message }), ready: false });
    }
  };

  const host = (() => {
    const b = normalizeBaseUrl(s.lookupUrl);
    return b ? b.replace(/^https?:\/\//, '') : null;
  })();
  const lookupStatus = !s.lookupEnabled ? t('settings.lookupStatus.off') : host ? t('settings.lookupStatus.ready', { host }) : t('settings.lookupStatus.notConfigured');

  const test = async () => {
    setTesting(true);
    const r = await testLookupServer(url);
    setTesting(false);
    setTestMsg(
      r.ok
        ? { ok: true, text: t('settings.testOk', { barcode: t(`scan.provider.${r.barcode}`), search: t(`scan.provider.${r.search}`) }) }
        : { ok: false, text: t('settings.testFailed', { reason: r.reason }) },
    );
  };

  const doExport = async () => {
    setExporting(true);
    setMsg(null);
    try {
      await exportAllData();
    } catch (e) {
      setMsg(t('settings.exportFailed', { reason: (e as Error).message }));
    } finally {
      setExporting(false);
    }
  };

  const deleteAll = () =>
    Alert.alert(t('settings.deleteAll'), t('settings.deleteAllConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await app.deleteEverything();
          setMsg(t('settings.deleted'));
        },
      },
    ]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        <Txt variant="display" accessibilityRole="header" style={{ paddingTop: space.md }}>
          {t('settings.title')}
        </Txt>

        <View style={{ gap: space.sm }}>
          <Numbered n={1} label={t('settings.appearance')} />
          <ChipRow>
            {(['system', 'light', 'dark'] as const).map((th) => (
              <Chip key={th} label={t(`settings.theme.${th}`)} selected={s.theme === th} onPress={() => app.updateSetting('theme', th)} />
            ))}
          </ChipRow>
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={2} label={t('settings.language')} />
          <ChipRow>
            <Chip label={t('settings.lang.system')} selected={s.language === 'system'} onPress={() => app.updateSetting('language', 'system')} />
            <Chip label="English" selected={s.language === 'en'} onPress={() => app.updateSetting('language', 'en')} />
            <Chip label="العربية" selected={s.language === 'ar'} onPress={() => app.updateSetting('language', 'ar')} />
          </ChipRow>
          {app.restartNeeded ? <Banner text={t('settings.restartNeeded')} action={{ label: t('settings.restartNow'), onPress: app.restart }} /> : null}
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={3} label={t('settings.recognition')} />
          <Txt variant="body">{t(`settings.engine.${caps.engine}`)}</Txt>
          <Txt variant="small" muted>
            {t('settings.privacy')}
          </Txt>
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={4} label={t('body.section')} />
          {hasBody(s.body) ? (
            <>
              {MEASURES.filter((k) => s.body[k] != null).map((k) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt variant="body">{t(`body.${k}` as 'body.heightCm')}</Txt>
                  <Txt variant="labelStrong">{`${toDisplay(k, s.body[k], s.body.imperial)} ${unitOf(k, s.body.imperial)}`}</Txt>
                </View>
              ))}
              {s.body.build ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt variant="body">{t('body.build')}</Txt>
                  <Txt variant="labelStrong">{t(`body.build.${s.body.build}` as 'body.build.slim')}</Txt>
                </View>
              ) : null}
            </>
          ) : (
            <Txt variant="small" muted>
              {t('body.none')}
            </Txt>
          )}
          <Button label={hasBody(s.body) ? t('common.edit') : t('body.open')} onPress={() => router.push('/measurements')} />
          <Txt variant="label" muted style={{ marginTop: space.sm }}>
            {t('hairSet.title')}
          </Txt>
          <ChipRow>
            {(['auto', 'hijab', 'off'] as const).map((m) => (
              <Chip key={m} label={t(`hairSet.mode.${m}`)} selected={s.hair.mode === m} onPress={() => app.updateSetting('hair', { ...s.hair, mode: m })} />
            ))}
          </ChipRow>
          {s.hair.mode === 'auto' ? (
            <ChipRow>
              {(['short', 'medium', 'long'] as const).map((l) => (
                <Chip key={l} label={t(`hairSet.length.${l}`)} selected={s.hair.length === l} onPress={() => app.updateSetting('hair', { ...s.hair, length: s.hair.length === l ? null : l })} />
              ))}
            </ChipRow>
          ) : null}
          <Txt variant="small" muted>
            {t('hairSet.why')}
          </Txt>
        </View>
        <Hairline />

        <WeatherSettings n={5} />
        <Hairline />

        <View style={{ gap: space.md }}>
          <Numbered n={6} label={t('settings.lookup')} right={<Txt variant="small" muted numberOfLines={1}>{lookupStatus}</Txt>} />
          <Toggle label={t('settings.lookupToggle')} value={s.lookupEnabled} onValueChange={(v) => app.updateSetting('lookupEnabled', v)} />
          <Txt variant="small" muted>
            {t('settings.lookupNote')}
          </Txt>
          <Toggle label={t('settings.aiToggle')} value={s.aiPhotos} onValueChange={(v) => app.updateSetting('aiPhotos', v)} />
          <Txt variant="small" muted>
            {t('settings.aiNote')}
          </Txt>
          {s.aiPhotos ? (
            <View style={{ gap: space.xs }}>
              <Txt variant="small" muted>
                {t('settings.engine')}
              </Txt>
              <ChipRow>
                <Chip label={t('settings.engine.gemini')} selected={s.tryOnEngine !== 'fashn'} onPress={() => app.updateSetting('tryOnEngine', 'gemini')} />
                <Chip label={t('settings.engine.fashn')} selected={s.tryOnEngine === 'fashn'} onPress={() => app.updateSetting('tryOnEngine', 'fashn')} />
              </ChipRow>
              <Txt variant="small" muted>
                {s.tryOnEngine === 'fashn' ? t('settings.engine.fashnNote') : t('settings.engine.geminiNote')}
              </Txt>
            </View>
          ) : null}
          <Button label={t('plans.open')} icon="sparkle" onPress={() => router.push('/plans')} />
          {s.lookupEnabled || s.aiPhotos ? (
            <>
              {s.aiPhotos ? <Field label={t('settings.accessCode')} value={code} onChangeText={setCodeDraft} autoCapitalize="none" /> : null}
              <Field label={t('settings.lookupUrl')} value={url} onChangeText={setUrl} placeholder="https://" autoCapitalize="none" keyboardType="url" />
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button label={t('common.save')} onPress={async () => { await app.updateSetting('lookupUrl', url.trim()); await app.updateSetting('accessCode', code.trim()); setUrlDraft(null); setCodeDraft(null); }} disabled={url.trim() === s.lookupUrl && code.trim() === s.accessCode} style={{ flex: 1 }} />
                <Button label={t('settings.test')} onPress={test} busy={testing} disabled={!normalizeBaseUrl(url)} style={{ flex: 1 }} />
              </View>
              {testMsg ? <Banner tone={testMsg.ok ? 'info' : 'error'} text={testMsg.text} /> : null}
            </>
          ) : null}
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={7} label={t('settings.data')} />
          <Txt variant="body">{t('settings.privacy')}</Txt>
          <Button label={exporting ? t('settings.exporting') : t('settings.export')} icon="share" onPress={doExport} busy={exporting} />
          <Button label={t('settings.deleteAll')} icon="trash" variant="danger" onPress={deleteAll} />
          {msg ? <Banner text={msg} /> : null}
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={8} label={t('settings.updates')} />
          {Updates.isEnabled ? (
            <>
              <Txt variant="small" muted>
                {t('settings.updatesCurrent', {
                  which: Updates.isEmbeddedLaunch || !Updates.createdAt ? t('settings.updatesBuiltIn') : Updates.createdAt.toLocaleString(),
                })}
                {Updates.channel ? ` · ${Updates.channel}` : ''}
              </Txt>
              {upd.ready ? (
                <Button label={t('settings.updatesRestart')} variant="primary" onPress={() => Updates.reloadAsync().catch(() => undefined)} />
              ) : (
                <Button label={upd.busy ? t('settings.updatesChecking') : t('settings.updatesCheck')} icon="refresh" onPress={checkUpdates} busy={upd.busy} />
              )}
              {upd.msg ? <Banner text={upd.msg} /> : null}
            </>
          ) : (
            <Txt variant="small" muted>
              {t('settings.updatesOff')}
            </Txt>
          )}
        </View>
        <Hairline />

        <View style={{ gap: space.sm }}>
          <Numbered n={9} label={t('settings.about')} />
          <Txt variant="small" muted>
            {t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}
          </Txt>
          <Txt variant="small" muted>
            {t('settings.sampleNote')}
          </Txt>
        </View>
      </ScrollView>
    </Screen>
  );
}
