import { Body, Controller, Get, Patch } from '@nestjs/common';
import type { AccessTokenClaims } from '../auth/access-token.service.js';
import { CurrentAuth, Public } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { CharacterCatalog } from './character-catalog.js';
import { updateProfileSchema, type UpdateProfileInput } from './profile.schemas.js';
import { ProfileService, type Profile } from './profile.service.js';

@Controller('v1')
export class ProfileController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly catalog: CharacterCatalog,
  ) {}

  @Get('profile')
  get(@CurrentAuth() auth: AccessTokenClaims): Promise<Profile> {
    return this.profiles.get(auth.userId);
  }

  @Patch('profile')
  update(
    @CurrentAuth() auth: AccessTokenClaims,
    @Body(new ZodPipe(updateProfileSchema)) body: UpdateProfileInput,
  ): Promise<Profile> {
    return this.profiles.update(auth.userId, body);
  }

  @Public()
  @Get('character-catalog')
  characterCatalog(): CharacterCatalog['slots'] {
    return this.catalog.slots;
  }
}
