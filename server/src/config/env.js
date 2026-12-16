const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

const JWT_SECRET = process.env.JWT_SECRET || 'dev_only_insecure_secret_change_me';

const env = {
  PORT: num(process.env.PORT, 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  SERVER_URL: process.env.SERVER_URL || `http://localhost:${num(process.env.PORT, 5000)}`,
  MONGO_URI: process.env.MONGO_URI || '',
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  // 32-byte key for AES-256-GCM. Derived from JWT secret when not provided (dev convenience).
  TOKEN_ENC_KEY: process.env.TOKEN_ENC_KEY
    ? Buffer.from(process.env.TOKEN_ENC_KEY, 'hex')
    : crypto.createHash('sha256').update(JWT_SECRET).digest(),
  GITHUB_APP_TOKEN: process.env.GITHUB_APP_TOKEN || '',
  GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || '',
  GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || '',
  GITHUB_API_BASE: process.env.GITHUB_API_BASE || 'https://api.github.com',
  GITHUB_WEB_BASE: process.env.GITHUB_WEB_BASE || 'https://github.com',
  // Optional GitHub App (read-only Metadata) for the "include private repos" mode
  GHAPP_SLUG: process.env.GHAPP_SLUG || '',
  GHAPP_CLIENT_ID: process.env.GHAPP_CLIENT_ID || '',
  GHAPP_CLIENT_SECRET: process.env.GHAPP_CLIENT_SECRET || '',
  // Public URL of THIS API that a phone can reach (tunnel or deployed). Enables scan-only QR (no code to type).
  PRIVATE_PUBLIC_URL: (process.env.PRIVATE_PUBLIC_URL || '').replace(/\/+$/, ''),
  // App identity (optional): lets the server read repos through the user's installation (one tap, then zero)
  GHAPP_ID: process.env.GHAPP_ID || '',
  GHAPP_PRIVATE_KEY_PATH: process.env.GHAPP_PRIVATE_KEY_PATH || '',
  GHAPP_PRIVATE_KEY: (process.env.GHAPP_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  PRIVATE_TIMEOUT_MS: num(process.env.PRIVATE_TIMEOUT_MS, 10000),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  GROQ_API_KEY: process.env.GROQ_API_KEY || '',
  GROQ_MODEL: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  AI_TIMEOUT_MS: num(process.env.AI_TIMEOUT_MS, 15000),
  SNAPSHOT_TTL_HOURS: num(process.env.SNAPSHOT_TTL_HOURS, 24),
  SYNC_COOLDOWN_MINUTES: num(process.env.SYNC_COOLDOWN_MINUTES, 10),
  PREVIEW_LIMIT_PER_HOUR: num(process.env.PREVIEW_LIMIT_PER_HOUR, 3),
  VIEW_HASH_SALT: process.env.VIEW_HASH_SALT || 'folioforge',
};

module.exports = env;
