/**
 * Plays the real game in a real browser. Not part of `npm test`, because it needs a
 * browser and a web build. See "Testler" in README.md.
 */
module.exports = {
  preset: 'jest-expo',
  rootDir: '..',
  testMatch: ['<rootDir>/e2e/*.test.js'],
  testTimeout: 280_000,
  // All layouts of a file at once: most of the time is spent waiting for the next frame.
  maxConcurrency: 8,
};
