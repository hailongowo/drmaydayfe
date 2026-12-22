module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  moduleNameMapper: {
    '^expo-asset$': require.resolve('expo-asset', { paths: [require.resolve('expo')] }),
    '^react-native-reanimated/mock$': '<rootDir>/test/reanimatedMock.js',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/test/integration/'],
};
