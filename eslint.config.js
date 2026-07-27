const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  globalIgnores([
    '.expo/**',
    '.expo-export-check/**',
    'dist/**',
    'node_modules/**',
    'prototype/**',
  ]),
]);
