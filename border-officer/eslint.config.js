const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores(['dist/*', 'dist-*/*', 'android/*', 'ios/*', '.expo/*', 'expo-env.d.ts']),
  expoConfig,
  {
    files: ['src/engine/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^(?!\\./)', message: 'The engine is plain TypeScript and knows nothing outside src/engine.' }] },
      ],
    },
  },
  {
    files: ['src/content/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^(?!\\.|@/engine$)', message: 'Content is data. It may only use the engine and other content.' }] },
      ],
    },
  },
  {
    files: ['e2e/*.js', 'store/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: Object.fromEntries(
        ['__dirname', 'require', 'module', 'expect', 'test', 'beforeAll', 'afterAll', 'window', 'document', 'localStorage', 'requestAnimationFrame', 'getComputedStyle'].map(
          (name) => [name, 'readonly'],
        ),
      ),
    },
  },
]);
