import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../i18n';
import { useColors } from '../state/app';
import { Txt } from './components';
import { Icon } from './icons';
import { HIT } from './theme';

const WORDMARK = require('../../assets/brand/wordmark-white.png');
const WORDMARK_ASPECT = 2.392; // printed by tools/generate-brand.py

/**
 * Start screen: black, with the SARA wordmark spanning the full width near the bottom edge.
 * Stays up until the app is ready (fonts + local data), at least briefly, then fades.
 */
export function SplashOverlay({ ready }: { ready: boolean }) {
  const { width, height } = useWindowDimensions();
  const [opacity] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  const [slow, setSlow] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const a = setTimeout(() => setMinElapsed(true), 900);
    const b = setTimeout(() => setSlow(true), 2500);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  useEffect(() => {
    if (ready && minElapsed) {
      Animated.timing(opacity, { toValue: 0, duration: 380, useNativeDriver: true }).start(() => setGone(true));
    }
  }, [ready, minElapsed, opacity]);

  if (gone) return null;
  const w = width;
  const h = w / WORDMARK_ASPECT;
  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity, zIndex: 100 }]} accessibilityLabel="Sara">
      <Image source={WORDMARK} style={{ position: 'absolute', left: 0, width: w, height: h, top: height * 0.82 - h }} resizeMode="contain" />
      {slow && !ready ? (
        <View style={{ position: 'absolute', bottom: height * 0.08, width: '100%', alignItems: 'center' }}>
          <Txt variant="small" color="#FFFFFF">
            {t('common.loading')}
          </Txt>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Text tab bar: ⌂  CLOSET  +  OUTFITS  SETTINGS — active tab marked with a short underline. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const routes = state.routes;
  const idx = (name: string) => routes.findIndex((r) => r.name === name);
  const tab = (name: string, render: (active: boolean) => React.ReactNode, label: string) => {
    const i = idx(name);
    if (i < 0) return null;
    const active = state.index === i;
    return (
      <Pressable
        key={name}
        onPress={() => navigateToTab(routes[i].key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        style={styles.tab}
      >
        {render(active)}
        <View style={[styles.mark, { backgroundColor: active ? c.text : 'transparent' }]} />
      </Pressable>
    );
  };
  function word(key: 'tab.closet' | 'tab.outfits' | 'tab.settings') {
    return function renderWord(active: boolean) {
      return (
        <Txt variant={active ? 'labelStrong' : 'label'} style={{ fontSize: 12 }} numberOfLines={1}>
          {t(key)}
        </Txt>
      );
    };
  }
  return (
    <View style={[styles.bar, { backgroundColor: c.bg, borderTopColor: c.hairline, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tab('index', () => <Icon name="home" color={c.text} size={22} />, t('tab.today'))}
      {tab('closet', word('tab.closet'), t('tab.closet'))}
      <Pressable onPress={() => router.push('/add')} accessibilityRole="button" accessibilityLabel={t('tab.add')} style={styles.tab}>
        <Icon name="plus" color={c.text} size={24} />
        <View style={styles.mark} />
      </Pressable>
      {tab('outfits', word('tab.outfits'), t('tab.outfits'))}
      {tab('settings', word('tab.settings'), t('tab.settings'))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', gap: 4 },
  mark: { width: 14, height: 1 },
});
