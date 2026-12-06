/** End-to-end tests run the real Nest app against a throwaway SQLite database (test/setup.global.js creates it). */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: 'test/.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: false }] },
  globalSetup: '<rootDir>/test/setup.global.js',
  setupFiles: ['<rootDir>/test/setup.env.js'],
  maxWorkers: 1,
  testTimeout: 30000,
};
