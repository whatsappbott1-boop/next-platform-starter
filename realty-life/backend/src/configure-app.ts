import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiErrorFilter } from './common/api-error.filter.js';
import { ENV, type Env } from './config/env.js';

/** HTTP settings shared by the real server and the integration tests. */
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '32kb' });
  app.useGlobalFilters(new ApiErrorFilter());
  app.enableShutdownHooks();
}
