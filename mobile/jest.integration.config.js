module.exports = {
  // Keep Expo's TypeScript transform but use Node fetch without RN's test XHR.
  testEnvironment: 'node',
  transform: require('jest-expo/jest-preset').transform,
  transformIgnorePatterns: require('jest-expo/jest-preset').transformIgnorePatterns,
  moduleNameMapper: require('./jest.config').moduleNameMapper,
  testPathIgnorePatterns: ['/node_modules/'],
  testMatch: ['<rootDir>/test/integration/**/*.test.ts?(x)'],
};
