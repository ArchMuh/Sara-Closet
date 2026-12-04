/**
 * Extends app.json with over-the-air (OTA) update settings.
 *
 * OTA updates are served by EAS Update. They need your Expo project ID, which `npx eas-cli init`
 * writes into app.json (expo.extra.eas.projectId). CI builds can also pass it as EAS_PROJECT_ID.
 * Without a project ID, builds still work — they just don't check for updates.
 *
 * runtimeVersion follows the app version: an OTA update reaches every installed build with the same
 * `version`. Change `version` in app.json whenever native code/plugins change, then make a new build.
 */
module.exports = ({ config }) => {
  const projectId = process.env.EAS_PROJECT_ID || config.extra?.eas?.projectId || null;
  const channel = process.env.UPDATES_CHANNEL || 'preview';
  return {
    ...config,
    runtimeVersion: { policy: 'appVersion' },
    updates: {
      enabled: !!projectId,
      url: projectId ? `https://u.expo.dev/${projectId}` : undefined,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
      // Builds made outside EAS Build (e.g. the unsigned CI IPA) choose their update channel here.
      requestHeaders: { 'expo-channel-name': channel },
    },
    extra: { ...config.extra, eas: { ...config.extra?.eas, ...(projectId ? { projectId } : {}) } },
    plugins: [...(config.plugins ?? []), 'expo-updates', 'expo-iap', './plugins/with-mlkit-dependencies',
      [
        './plugins/with-locale-defaults',
        {
          NSCameraUsageDescription: 'Sara uses the camera to photograph your clothes and, if you choose, a barcode or price tag. Photos stay on your device.',
          NSPhotoLibraryUsageDescription: 'Sara lets you choose a photo of a piece of clothing from your library. Photos stay on your device.',
        },
      ],
    ],
  };
};
