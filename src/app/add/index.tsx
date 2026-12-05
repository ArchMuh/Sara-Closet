import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { t } from '@/i18n';
import { useColors } from '@/state/app';
import { setConsiderIntent } from '@/state/draft';
import { Button, Header, Numbered, Screen, Txt } from '@/ui/components';
import { space } from '@/ui/theme';
import { useChoosePhoto } from '@/ui/useChoosePhoto';

export default function AddPiece() {
  const c = useColors();
  const { busy, choose } = useChoosePhoto();
  // "Should I buy this?" uses the same capture steps; the piece is checked before it is saved.
  const consider = useLocalSearchParams<{ consider?: string }>().consider === '1';
  useEffect(() => {
    setConsiderIntent(consider);
  }, [consider]);
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={consider ? t('consider.title') : t('add.title')} onBack={() => router.back()} backIcon="close" />
      <View style={{ flex: 1, padding: space.md, gap: space.lg }}>
        <View style={{ gap: space.md, flex: 1 }}>
          {consider ? (
            <>
              <Txt variant="body">{t('consider.intro')}</Txt>
              <Numbered n={1} label={t('consider.tip1')} />
              <Numbered n={2} label={t('consider.tip2')} />
              <Txt variant="body" muted style={{ marginTop: space.md }}>
                {t('consider.private')}
              </Txt>
            </>
          ) : (
            <>
              <Numbered n={1} label={t('add.tip1')} />
              <Numbered n={2} label={t('add.tip2')} />
              <Numbered n={3} label={t('add.tip3')} />
              <Txt variant="body" muted style={{ marginTop: space.md }}>
                {t('add.noTags')}
              </Txt>
            </>
          )}
        </View>
        <View style={{ gap: space.sm }}>
          <Button label={t('today.takePhoto')} variant="primary" icon="camera" onPress={() => router.replace('/add/camera')} style={{ minHeight: 64 }} />
          <Button label={t('today.choosePhoto')} icon="image" onPress={choose} busy={busy} />
          <Button label={t('add.fromTag')} icon="barcode" variant="outline" onPress={() => router.replace({ pathname: '/add/scan', params: { standalone: '1' } })} />
        </View>
        <View style={{ height: 1, backgroundColor: c.bg }} />
      </View>
    </Screen>
  );
}
