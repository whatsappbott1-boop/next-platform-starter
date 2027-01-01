import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { DB, isUniqueViolation, type Db } from '../database/database.module.js';
import { CharacterCatalog, type CharacterAppearance } from './character-catalog.js';
import type { UpdateProfileInput } from './profile.schemas.js';

export interface Profile {
  userId: string;
  version: number;
  displayName: string;
  settings: { cameraSensitivity: number; cameraInvertY: boolean };
  character: CharacterAppearance;
}

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly catalog: CharacterCatalog,
  ) {}

  get(userId: string): Promise<Profile> {
    return loadProfile(this.db, userId);
  }

  async update(userId: string, input: UpdateProfileInput): Promise<Profile> {
    const { version, displayName, settings, character } = input;
    const invalidSlots = this.catalog.invalidSlots(character ?? {});
    if (invalidSlots.length > 0) {
      throw new ApiError(
        422,
        'VALIDATION_FAILED',
        'Some fields are invalid.',
        invalidSlots.map((slot) => ({ field: `character.${slot}`, message: 'Unknown option.' })),
      );
    }

    try {
      return await this.db.transaction().execute(async (tx) => {
        // Undefined values are left out of the UPDATE. The version check also locks the row, which
        // serialises concurrent updates of the same profile.
        const { numUpdatedRows } = await tx
          .updateTable('player_profiles')
          .set((eb) => ({
            display_name: displayName,
            camera_sensitivity: settings?.cameraSensitivity,
            camera_invert_y: settings?.cameraInvertY,
            version: eb('version', '+', 1),
            updated_at: new Date(),
          }))
          .where('user_id', '=', userId)
          .where('version', '=', version)
          .executeTakeFirstOrThrow();
        if (numUpdatedRows === 0n) {
          throw new ApiError(
            409,
            'PROFILE_VERSION_CONFLICT',
            'Your profile was changed on another device.',
            await loadProfile(tx, userId),
          );
        }

        if (character && Object.values(character).some((choice) => choice !== undefined)) {
          await tx
            .updateTable('characters')
            .set({
              body_type: character.bodyType,
              skin_tone: character.skinTone,
              hair_style: character.hairStyle,
              outfit: character.outfit,
            })
            .where('user_id', '=', userId)
            .execute();
        }
        return loadProfile(tx, userId);
      });
    } catch (error) {
      if (isUniqueViolation(error, 'player_profiles_display_name_key')) {
        throw new ApiError(409, 'DISPLAY_NAME_TAKEN', 'This display name is taken.');
      }
      throw error;
    }
  }
}

async function loadProfile(db: Db, userId: string): Promise<Profile> {
  const row = await db
    .selectFrom('player_profiles as p')
    .innerJoin('characters as c', 'c.user_id', 'p.user_id')
    .select([
      'p.user_id',
      'p.version',
      'p.display_name',
      'p.camera_sensitivity',
      'p.camera_invert_y',
      'c.body_type',
      'c.skin_tone',
      'c.hair_style',
      'c.outfit',
    ])
    .where('p.user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return {
    userId: row.user_id,
    version: row.version,
    displayName: row.display_name,
    settings: { cameraSensitivity: row.camera_sensitivity, cameraInvertY: row.camera_invert_y },
    character: {
      bodyType: row.body_type,
      skinTone: row.skin_tone,
      hairStyle: row.hair_style,
      outfit: row.outfit,
    },
  };
}
