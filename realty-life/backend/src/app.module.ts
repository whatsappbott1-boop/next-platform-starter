import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { ProfileModule } from './profile/profile.module.js';
import { RateLimitModule } from './rate-limit/rate-limit.module.js';
import { RedisModule } from './redis/redis.module.js';

@Module({
  // RateLimitModule comes before AuthModule so that its guard also covers requests with bad tokens.
  imports: [ConfigModule, DatabaseModule, RedisModule, RateLimitModule, AuthModule, ProfileModule],
  controllers: [HealthController],
})
export class AppModule {}
