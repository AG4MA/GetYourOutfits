module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Il backend ha un runner Node/ESM separato (`npm run backend:test`).
  testPathIgnorePatterns: ['/node_modules/', '/prototype/', '/backend/'],
};
