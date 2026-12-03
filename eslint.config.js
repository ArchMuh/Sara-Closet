// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', 'tools/*'],
  },
  {
    files: ['backend/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
  },
]);
