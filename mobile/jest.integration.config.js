module.exports = {
  ...require('./jest.config'),
  testPathIgnorePatterns: ['/node_modules/'],
  testMatch: ['<rootDir>/test/integration/**/*.test.ts?(x)'],
};
