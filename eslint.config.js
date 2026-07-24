// ESLint 9 "flat config". Estende la preset ufficiale di Expo.
// Lo scope dei file e gli ignore stanno qui (nel flat config non si usa più --ext).
const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  {
    ignores: ['node_modules/**', 'dist/**', '.expo/**', 'web-build/**', 'prototype/**'],
  },
  {
    rules: {
      // Hint di performance, non correttezza: alcuni setState in effect qui sono
      // legittimi (es. flag di idratazione da zustand/persist). Warning, non error.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
];
