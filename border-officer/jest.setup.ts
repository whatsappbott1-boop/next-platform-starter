/* eslint-disable @typescript-eslint/no-require-imports -- mock factories run before imports */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
