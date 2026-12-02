import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env, getIntegrationStatus } from './config/env.js';
import { logger } from './utils/logger.js';

mongoose.set('bufferCommands', false);

async function bootstrap() {
  await connectDatabase();
  const integrationStatus = getIntegrationStatus();
  logger.info('Integration readiness checked', {
    mongodbConfigured: integrationStatus.mongodb.configured,
    aiProvider: integrationStatus.ai.provider,
    aiConfigured: integrationStatus.ai.configured,
    searchProvider: integrationStatus.search.provider,
    searchConfigured: integrationStatus.search.configured,
  });

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Backend API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    logger.info('Shutting down backend server...');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
