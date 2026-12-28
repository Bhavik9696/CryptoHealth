const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');

const defaults = {
  NODE_ENV: 'production',
  STAGING_API_ONLY: 'false',
  SUPABASE_URL: 'https://staging.example.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-not-a-secret',
  SUPABASE_SECRET_KEY: 'test-secret-not-a-secret',
  MASTER_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
  CORS_ORIGINS: 'https://frontend.example.invalid',
  PASSWORD_RESET_REDIRECT_URL: 'https://frontend.example.invalid/reset-password',
  STORAGE_BUCKET: 'medical-reports',
};
function validate(overrides = {}) {
  return spawnSync(process.execPath, ['-e', "require('./src/config/env').validateEnv()"], {
    cwd: path.join(__dirname, '../..'),
    env: {...process.env, ...defaults, ...overrides},
    encoding:'utf8',
  });
}
test('production config permits exact secure deployment origins',()=>assert.equal(validate().status,0));
test('production config rejects insecure API and wildcard frontend',()=>{
  assert.notEqual(validate({SUPABASE_URL:'http://staging.example.invalid'}).status,0);
  assert.notEqual(validate({CORS_ORIGINS:'*'}).status,0);
});
test('production config rejects external recovery and insecure storage bucket',()=>{
  assert.notEqual(validate({PASSWORD_RESET_REDIRECT_URL:'https://unrelated.example.invalid/reset-password'}).status,0);
  assert.notEqual(validate({STORAGE_BUCKET:'public'}).status,0);
});
test('production config rejects invalid or identical credentials',()=>{
  assert.notEqual(validate({MASTER_ENCRYPTION_KEY:'invalid'}).status,0);
  assert.notEqual(validate({SUPABASE_SECRET_KEY:defaults.SUPABASE_PUBLISHABLE_KEY}).status,0);
});

test('API-only staging disables browser origins and recovery during first deployment',()=>{
  assert.equal(validate({STAGING_API_ONLY:'true',CORS_ORIGINS:'',PASSWORD_RESET_REDIRECT_URL:''}).status,0);
});
