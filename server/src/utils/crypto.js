const crypto = require('crypto');
const env = require('../config/env');

/** AES-256-GCM encrypt -> "iv:tag:ciphertext" (hex). Used for GitHub OAuth tokens at rest. */
function encrypt(plain) {
  if (!plain) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.TOKEN_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
}

function decrypt(payload) {
  if (!payload) return null;
  const [ivHex, tagHex, dataHex] = payload.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.TOKEN_ENC_KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

/** Privacy-preserving visitor id: sha256(ip + ua + day + salt). Raw IP is never stored. */
function visitorHash(ip, ua, day) {
  return crypto.createHash('sha256').update(`${ip}|${ua}|${day}|${env.VIEW_HASH_SALT}`).digest('hex');
}

module.exports = { encrypt, decrypt, visitorHash };
