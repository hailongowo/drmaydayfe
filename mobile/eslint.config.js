const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['coverage/**', 'dist/**'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': ['error', { patterns: ['@/app/**', '**/test/**'] }],
    },
  },
  {
    files: ['src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: ['react-native', 'expo-router'],
        patterns: ['**/test/**', '**/app/**', '**/platform/**', '**/features/**', '**/navigation/**', '**/shared/ui/**'],
      }],
    },
  },
]);
