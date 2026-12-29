/** Not a test: draws the pictures for the store pages with the real game. See "Mağaza sayfası" in README.md. */
module.exports = {
  preset: 'jest-expo',
  rootDir: '..',
  testMatch: ['<rootDir>/store/capture.js', '<rootDir>/store/video.js'],
  testTimeout: 280_000,
  maxConcurrency: 4,
};
