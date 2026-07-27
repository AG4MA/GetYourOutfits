module.exports = function (api) {
  api.cache(true);
  return {
    // La build web di Expo è uno script classico: trasforma import.meta usato
    // dalle dipendenze ESM (es. Zustand) per evitare un crash al bootstrap.
    presets: [
      [
        'babel-preset-expo',
        { web: { unstable_transformImportMeta: true } },
      ],
    ],
    plugins: [
      // Alias @/* -> ./src/* (allineato ai paths di tsconfig.json).
      [
        'module-resolver',
        {
          root: ['./'],
          alias: { '@': './src' },
          extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
        },
      ],
    ],
  };
};
