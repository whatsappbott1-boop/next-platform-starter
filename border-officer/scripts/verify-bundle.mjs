// Builds the production JavaScript for Android and proves that the pretend store is not in it.
// Usage: npm run verify:bundle
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = mkdtempSync(join(tmpdir(), 'border-officer-'));
try {
  // Plain JavaScript instead of Hermes bytecode, so that it can be searched.
  execFileSync('npx', ['expo', 'export', '--platform', 'android', '--no-bytecode', '--output-dir', folder], {
    stdio: ['ignore', 'ignore', 'inherit'],
    shell: process.platform === 'win32',
  });
  const code = readdirSync(folder, { recursive: true })
    .filter((name) => /\.(js|hbc|bundle)$/.test(name))
    .map((name) => readFileSync(join(folder, name), 'utf8'))
    .join('\n');
  const checks = [
    ['contains the game', code.includes('border-officer/save')],
    ['contains the AdMob ad unit from src/config/ads.ts', /ca-app-pub-\d+\/\d+/.test(code)],
    ['contains the adapter for the real store', code.includes('border-officer/remove-ads')],
    ['does not contain the pretend store', !code.includes('FAKE_PURCHASES_DEVELOPMENT_ONLY')],
  ];
  for (const [what, ok] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} production bundle ${what}`);
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
