// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['packages/shared/src/**/*.ts'],
    settings: {
      react: {
        version: '19.3',
      },
    },
  },
]);
