import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { getLang, t } from '../i18n';
import { findPlaces, type WeatherPlace } from '../services/weather';
import { useApp } from '../state/app';
import { Button, Field, Numbered, Txt } from './components';
import { space } from './theme';

/** Settings section: choose a city for today's weather (opt-in), or turn it off. */
export function WeatherSettings({ n }: { n: number }) {
  const app = useApp();
  const c = app.colors;
  const place = app.settings.weatherPlace;
  const [q, setQ] = useState('');
  const [found, setFound] = useState<WeatherPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    setBusy(true);
    setError(null);
    try {
      const list = await findPlaces(q, getLang() === 'ar' ? 'ar' : 'en');
      setFound(list);
      if (!list.length) setError(t('weatherSet.none'));
    } catch (e) {
      setError(t('weatherSet.failed', { reason: (e as Error).message || '—' }));
    } finally {
      setBusy(false);
    }
  };
  const choose = async (p: WeatherPlace | null) => {
    await app.updateSetting('weatherPlace', p);
    setFound(null);
    setQ('');
  };

  return (
    <View style={{ gap: space.sm }}>
      <Numbered n={n} label={t('weatherSet.section')} />
      {place ? (
        <>
          <Txt variant="body">{t('weatherSet.using', { place: place.label })}</Txt>
          <Button label={t('weatherSet.off')} variant="outline" onPress={() => choose(null)} />
        </>
      ) : (
        <>
          <Txt variant="small" muted>
            {t('weatherSet.why')}
          </Txt>
          <Field label={t('weatherSet.city')} value={q} onChangeText={setQ} autoCapitalize="words" />
          <Button label={t('weatherSet.find')} icon="search" onPress={search} busy={busy} disabled={q.trim().length < 2} />
          {found?.map((p) => (
            <Pressable
              key={`${p.latitude},${p.longitude}`}
              onPress={() => choose(p)}
              accessibilityRole="button"
              style={({ pressed }) => ({ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.hairline, opacity: pressed ? 0.6 : 1 })}
            >
              <Txt variant="body">{p.label}</Txt>
            </Pressable>
          ))}
          {error ? (
            <Txt variant="small" color={c.accent}>
              {error}
            </Txt>
          ) : null}
        </>
      )}
      <Txt variant="small" muted>
        {t('weatherSet.privacy')}
      </Txt>
    </View>
  );
}
