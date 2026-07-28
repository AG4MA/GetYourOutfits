const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// I modelli GLB sono asset binari: Metro deve copiarli nell'update EAS senza
// provare a interpretarli come JavaScript.
config.resolver.assetExts.push('glb');

module.exports = config;
