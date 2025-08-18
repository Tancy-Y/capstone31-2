import { jest } from '@jest/globals';

// Mock fetch API
global.fetch = jest.fn(() => Promise.resolve({
  json: () => Promise.resolve([]),
  ok: true
}));

// Mock Chrome extension APIs
global.chrome = {
  runtime: {
    onMessage: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    },
    sendMessage: jest.fn()
  },
  storage: {
    local: {
      get: jest.fn(() => Promise.resolve({})),
      set: jest.fn(() => Promise.resolve()),
      remove: jest.fn(() => Promise.resolve())
    }
  }
};