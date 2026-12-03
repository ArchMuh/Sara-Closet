/** Unit tests for pure logic (src/core, src/services/*.pure.ts) and the lookup backend. */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/backend'],
  testMatch: ['**/__tests__/**/*.test.ts', '<rootDir>/backend/__tests__/**/*.test.js'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { strict: true, esModuleInterop: true, module: 'commonjs', target: 'es2020', isolatedModules: true, rootDir: '.', types: ['jest', 'node'] }, diagnostics: { warnOnly: false } }] },
};
