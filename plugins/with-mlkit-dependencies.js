/**
 * expo-camera declares com.google.mlkit.vision.DEPENDENCIES = "barcode_ui" and Sara's vision module
 * needs "subject_segment". Two libraries can't both set one meta-data key, so the app manifest declares
 * the combined value and replaces the libraries' values.
 */
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const KEY = 'com.google.mlkit.vision.DEPENDENCIES';

module.exports = function withMlkitDependencies(config, { models = ['barcode_ui', 'subject_segment'] } = {}) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app['meta-data'] = (app['meta-data'] || []).filter((m) => m.$['android:name'] !== KEY);
    app['meta-data'].push({ $: { 'android:name': KEY, 'android:value': models.join(','), 'tools:replace': 'android:value' } });
    return cfg;
  });
};
