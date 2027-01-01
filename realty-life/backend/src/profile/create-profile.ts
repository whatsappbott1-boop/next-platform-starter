import type { Db } from '../database/database.module.js';
import type { CharacterAppearance } from './character-catalog.js';

export async function createProfile(
  tx: Db,
  userId: string,
  displayName: string,
  appearance: CharacterAppearance,
): Promise<void> {
  await tx.insertInto('player_profiles').values({ user_id: userId, display_name: displayName }).execute();
  await tx
    .insertInto('characters')
    .values({
      user_id: userId,
      body_type: appearance.bodyType,
      skin_tone: appearance.skinTone,
      hair_style: appearance.hairStyle,
      outfit: appearance.outfit,
    })
    .execute();
}
