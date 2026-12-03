/**
 * `expo.locales` writes the Arabic iOS strings (CFBundleDisplayName, NS*UsageDescription) into
 * Android's values-b+ar/strings.xml too. Android lint fails a release build when a translated string
 * has no default, so this adds the English defaults to values/strings.xml.
 */
const { withStringsXml, AndroidConfig } = require('expo/config-plugins');

module.exports = function withLocaleDefaults(config, defaults = {}) {
  return withStringsXml(config, (cfg) => {
    const values = { CFBundleDisplayName: cfg.name, ...defaults };
    const items = Object.entries(values)
      .filter(([, v]) => typeof v === 'string' && v.length)
      .map(([name, value]) => AndroidConfig.Resources.buildResourceItem({ name, value: value.replace(/'/g, "\\'") }));
    cfg.modResults = AndroidConfig.Strings.setStringItem(items, cfg.modResults);
    return cfg;
  });
};
