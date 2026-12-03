import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { t } from '../i18n';
import { startNewDraft } from '../state/addflow';
import { pickPhotoFromLibrary } from '../state/pick';

export function useChoosePhoto() {
  const [busy, setBusy] = useState(false);
  const choose = async () => {
    try {
      const uri = await pickPhotoFromLibrary();
      if (!uri) return;
      setBusy(true);
      await startNewDraft(uri);
      router.push('/add/photo');
    } catch {
      Alert.alert(t('photo.importFailed'));
    } finally {
      setBusy(false);
    }
  };
  return { busy, choose };
}
