import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { t, tk } from '../i18n';
import { conditionKey } from '../services/weather';
import { useColors } from '../state/app';
import { useTodayWeather } from '../state/weather';
import { Txt } from './components';
import { space } from './theme';

/** "Dubai · 23° (17–26°) · Warm · Clear · 5% rain", or a link to set a city. */
export function WeatherLine() {
  const c = useColors();
  const w = useTodayWeather();
  if (!w.place) {
    return (
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center' }}>
        <Txt variant="small" muted style={{ textDecorationLine: 'underline' }}>
          {t('weatherSet.prompt')}
        </Txt>
      </Pressable>
    );
  }
  if (!w.data) {
    return (
      <Pressable onPress={w.refresh} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center' }}>
        <Txt variant="small" muted>
          {w.loading ? t('weatherSet.loading', { place: w.place.name }) : t('weatherSet.unavailable')}
        </Txt>
      </Pressable>
    );
  }
  const d = w.data;
  const cond = conditionKey(d.code);
  const parts = [
    w.place.name,
    `${Math.round(d.now)}° (${Math.round(d.low)}–${Math.round(d.high)}°)`,
    tk('weather', d.band),
    cond ? t(`sky.${cond}` as 'sky.clear') : '',
    d.rainChance != null && d.rainChance >= 30 ? t('weatherSet.rain', { n: Math.round(d.rainChance) }) : '',
  ].filter(Boolean);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.text }} />
      <Txt variant="small">{parts.join(' · ')}</Txt>
    </View>
  );
}
