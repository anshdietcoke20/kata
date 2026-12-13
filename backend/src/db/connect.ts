import mongoose from 'mongoose';

export async function connectDB(uri: string): Promise<void> {
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

// Serverless (Vercel) has no startup step: connect on the first request and share that one
// connection with every later request in the same instance. Concurrent first requests wait on
// the same promise instead of opening several connections.
let pending: Promise<void> | null = null;

export function ensureDB(uri: string): Promise<void> {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  pending ??= connectDB(uri).catch((err) => {
    pending = null; // let the next request retry
    throw err;
  });
  return pending;
}
