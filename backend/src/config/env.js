const dotenv = require('dotenv');
const path = require('path');

// Runtime backend configuration lives in backend/.env.
dotenv.config({ path: path.join(__dirname, '../../.env') });

function firstDefined(...values) {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0);
}

function validateEnv() {
  const missing = [];
  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!env.SUPABASE_PUBLISHABLE_KEY) missing.push('SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY)');
  if (!env.SUPABASE_SECRET_KEY) missing.push('SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)');
  if (!env.MASTER_ENCRYPTION_KEY) missing.push('MASTER_ENCRYPTION_KEY (or ENCRYPTION_KEY)');

  if (missing.length > 0) {
    const message = `Missing required environment variables: ${missing.join(', ')}`;
    if (env.NODE_ENV === 'production') throw new Error(message);
    console.warn(`[CryptoHealth config] ${message}`);
  }

  if (env.NODE_ENV === 'production') {
    const httpsOrigin = value => {
      try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && u.pathname === '/'; }
      catch { return false; }
    };
    if (!httpsOrigin(env.SUPABASE_URL)) throw new Error('SUPABASE_URL must be an HTTPS origin');
    if (!env.STAGING_API_ONLY && (!process.env.CORS_ORIGINS || !env.FRONTEND_URL.length || env.FRONTEND_URL.some(origin => !httpsOrigin(origin) || new URL(origin).origin !== origin))) {
      throw new Error('Production CORS_ORIGINS must list exact HTTPS frontend origins');
    }
    if (!env.STAGING_API_ONLY) {
      let reset;
      try { reset = new URL(env.PASSWORD_RESET_REDIRECT_URL); } catch { throw new Error('Invalid password recovery redirect URL'); }
      if (!env.FRONTEND_URL.includes(reset.origin) || reset.pathname !== '/reset-password' || reset.username || reset.password || reset.search || reset.hash) {
        throw new Error('Password recovery redirect must use an allowed frontend /reset-password URL');
      }
    } else if (env.FRONTEND_URL.length !== 0 || env.PASSWORD_RESET_REDIRECT_URL) {
      throw new Error('API-only staging cannot allow a browser origin or reset redirect');
    }
    if (env.SUPABASE_SECRET_KEY === env.SUPABASE_PUBLISHABLE_KEY) throw new Error('Use separate Supabase publishable and secret keys');
    if (env.STORAGE_BUCKET !== 'medical-reports') throw new Error('Production storage must use the protected medical-reports bucket');
  }
  if (env.MASTER_ENCRYPTION_KEY && !/^[0-9a-f]{64}$/i.test(env.MASTER_ENCRYPTION_KEY)) {
    throw new Error('MASTER_ENCRYPTION_KEY must be a 64-character hex string (32 bytes).');
  }
}

const stagingApiOnly = process.env.STAGING_API_ONLY === 'true';
const corsOrigins = firstDefined(
  process.env.CORS_ORIGINS,
  process.env.FRONTEND_URL,
  'http://localhost:5173,http://localhost:3000',
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const env = {
  PORT: Number.parseInt(process.env.PORT || '5000', 10) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS === '1' ? 1 : 0,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: firstDefined(
    process.env.SUPABASE_PUBLISHABLE_KEY,
    process.env.SUPABASE_ANON_KEY,
  ),
  SUPABASE_SECRET_KEY: firstDefined(
    process.env.SUPABASE_SECRET_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ),
  JWT_SECRET: process.env.JWT_SECRET,
  STORAGE_BUCKET: firstDefined(
    process.env.STORAGE_BUCKET,
    process.env.SUPABASE_STORAGE_BUCKET,
    'medical-reports',
  ),
  // The cors package accepts an array of allowed origins.
  STAGING_API_ONLY: stagingApiOnly,
  FRONTEND_URL: stagingApiOnly ? [] : corsOrigins,
  MASTER_ENCRYPTION_KEY: firstDefined(
    process.env.MASTER_ENCRYPTION_KEY,
    process.env.ENCRYPTION_KEY,
  ),
  PASSWORD_RESET_REDIRECT_URL: stagingApiOnly ? undefined : firstDefined(
    process.env.PASSWORD_RESET_REDIRECT_URL,
    `${corsOrigins[0] || 'http://localhost:5173'}/reset-password`,
  ),
};

module.exports = { env, validateEnv };
