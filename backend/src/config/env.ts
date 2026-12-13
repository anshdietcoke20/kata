import { z } from 'zod';

// Validates process.env once, at startup. A missing secret stops the app with a clear message
// instead of failing later on the first login.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().optional(), // only index.ts / scripts need it; tests bring their own DB
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  // How many reverse proxies sit in front of the API (nginx on EC2 = 1).
  // Lets req.ip be the real client IP, so rate limiting is per user, not per proxy.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Secure cookies are only sent over HTTPS. Defaults to on in production; set COOKIE_SECURE=false
  // ONLY for a temporary demo on plain http://<ip> (otherwise every reload logs the user out).
  COOKIE_SECURE: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['true', 'false']).optional()),
  JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  COOKIE_SECURE: parsed.data.COOKIE_SECURE
    ? parsed.data.COOKIE_SECURE === 'true'
    : parsed.data.NODE_ENV === 'production',
};

if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
  console.warn('WARNING: COOKIE_SECURE=false in production. Use this only for a temporary demo without HTTPS.');
}
