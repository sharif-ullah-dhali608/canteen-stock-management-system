import { createApp } from './app';
import { env } from './config/env';
import { bootstrapDatabase } from './database/bootstrap';
import { connectDatabase } from './database/connection';

async function startServer() {
  try {
    await connectDatabase();
    await bootstrapDatabase();

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`Canteen Stock API running on port ${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
