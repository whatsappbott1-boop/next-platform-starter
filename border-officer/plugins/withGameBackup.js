const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

/**
 * Lets Android back up the saved game, and only the saved game: the player keeps it on a new
 * phone. Everything else, such as the answer to Google's consent form, belongs to one device.
 * AsyncStorage keeps its data in this SQLite database; the other files are its journals.
 */
const DATABASE = ['RKStorage', 'RKStorage-journal', 'RKStorage-wal', 'RKStorage-shm'];

const include = (indent) => DATABASE.map((path) => `${indent}<include domain="database" path="${path}"/>`).join('\n');

/** Up to Android 11. */
const OLD_RULES = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${include('  ')}
</full-backup-content>
`;

/** From Android 12 on: backup to the player's Google account, and the move from phone to phone. */
const RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${include('    ')}
  </cloud-backup>
  <device-transfer>
${include('    ')}
  </device-transfer>
</data-extraction-rules>
`;

const withRuleFiles = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, 'game_backup_old.xml'), OLD_RULES);
      writeFileSync(join(folder, 'game_backup.xml'), RULES);
      return mod;
    },
  ]);

module.exports = (config) =>
  withAndroidManifest(withRuleFiles(config), (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:allowBackup'] = 'true';
    application.$['android:fullBackupContent'] = '@xml/game_backup_old';
    application.$['android:dataExtractionRules'] = '@xml/game_backup';
    return mod;
  });
