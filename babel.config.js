module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo (SDK 57) include già il plugin di Reanimated/Worklets.
    presets: ['babel-preset-expo'],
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
