import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { startNewDraft, startReplacePhoto } from '@/state/addflow';
import { useApp } from '@/state/app';
import { Banner, Button, IconButton, Loading, Screen, Spinner, Txt } from '@/ui/components';
import { space } from '@/ui/theme';
import { useChoosePhoto } from '@/ui/useChoosePhoto';

export default function CameraScreen() {
  const app = useApp();
  const { replace } = useLocalSearchParams<{ replace?: string }>();
  const [perm, request] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const insets = useSafeAreaInsets();
  const { choose } = useChoosePhoto();

  if (!perm) return <Screen><Loading /></Screen>;

  if (!perm.granted) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={{ flex: 1, padding: space.md, gap: space.md, justifyContent: 'center' }}>
          <Txt variant="displaySm">{t('camera.denied')}</Txt>
          <Txt variant="body" muted>
            {t('camera.deniedBody')}
          </Txt>
          {perm.canAskAgain ? (
            <Button label={t('camera.allow')} variant="primary" onPress={request} />
          ) : (
            <Button label={t('camera.openSettings')} variant="primary" onPress={() => Linking.openSettings()} />
          )}
          {!replace ? <Button label={t('today.choosePhoto')} icon="image" onPress={() => { router.back(); setTimeout(choose, 350); }} /> : null}
          <Button label={t('common.cancel')} variant="text" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const shoot = async () => {
    if (!cam.current || busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      const pic = await cam.current.takePictureAsync({ quality: 0.92, skipProcessing: false });
      const existing = replace ? app.findGarment(replace) : undefined;
      if (existing) await startReplacePhoto(existing, pic.uri, app.settings);
      else await startNewDraft(pic.uri, app.settings);
      router.replace('/add/photo');
    } catch {
      setError(t('camera.failed'));
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing={facing} onCameraReady={() => setReady(true)} onMountError={() => setError(t('camera.failed'))} />
      {/* framing guide */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <View style={{ width: '78%', aspectRatio: 0.8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' }} />
      </View>
      <View style={{ position: 'absolute', top: insets.top, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm }}>
        <IconButton name="close" label={t('common.close')} color="#FFF" onPress={() => router.back()} />
        <Txt variant="small" color="#FFF" style={{ flex: 1, textAlign: 'center' }}>
          {t('camera.guide')}
        </Txt>
        <IconButton name="refresh" label={t('camera.flip')} color="#FFF" onPress={() => setFacing(facing === 'back' ? 'front' : 'back')} />
      </View>
      <View style={{ position: 'absolute', bottom: insets.bottom + space.lg, left: 0, right: 0, alignItems: 'center', gap: space.md }}>
        {error ? <View style={{ paddingHorizontal: space.md, alignSelf: 'stretch' }}><Banner tone="error" text={error} /></View> : null}
        <Pressable
          onPress={shoot}
          disabled={busy || !ready}
          accessibilityRole="button"
          accessibilityLabel={t('camera.shutter')}
          style={({ pressed }) => ({ width: 78, height: 78, borderRadius: 39, borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center', opacity: pressed || !ready ? 0.6 : 1 })}
        >
          {busy ? <Spinner color="#FFF" size={26} /> : <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFF' }} />}
        </Pressable>
      </View>
    </View>
  );
}
