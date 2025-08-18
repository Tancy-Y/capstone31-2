export default {
    testEnvironment: 'jsdom',
    setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
    collectCoverage: true,
    coverageDirectory: 'coverage/client',
    collectCoverageFrom: ['content.js'],
    coverageReporters: ['html', 'text', 'lcov'],
    transform: {'^.+\\.[jt]sx?$': 'babel-jest',},
    moduleNameMapper: {
      '^(\\.{1,2}/.*)\\.js$': '$1'
    },
    globals: {
      fetch: true,
      chrome: true
    }
  };