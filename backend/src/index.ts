import 'dotenv/config'; // must be the first import so process.env is filled before anything reads it
import { env } from './config/env.js';
import app from './app.js';
import { connectDB } from './db/connect.js';

// IIFE: defined and called in one go, so no separate start() call is needed
(async () => {
  try {
    if (!env.MONGODB_URI) throw new Error('MONGODB_URI is missing in .env');

    await connectDB(env.MONGODB_URI); // DB first... (if this fails, we jump to catch)
    app.listen(env.PORT, () => {
      // ...then open the port
      console.log(`Server listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err instanceof Error ? err.message : err);
    process.exit(1); // no DB = no server
  }
})();
