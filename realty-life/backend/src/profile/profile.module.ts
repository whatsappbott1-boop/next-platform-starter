import { Module } from '@nestjs/common';
import { CharacterCatalog } from './character-catalog.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  controllers: [ProfileController],
  providers: [ProfileService, CharacterCatalog],
  exports: [CharacterCatalog],
})
export class ProfileModule {}
