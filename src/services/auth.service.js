const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/db'); // Postgres client
const redisClient = require('../config/redis');

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
const ACCESS_EXP = process.env.JWT_ACCESS_EXPIRATION || '15m';
const REFRESH_EXP = process.env.JWT_REFRESH_EXPIRATION || '7d';
const SESSION_LIMIT = parseInt(process.env.SESSION_LIMIT) || 5;

class AuthService {
  static async generateTokens(userId) {
    const accessToken = jwt.sign(
      { sub: userId },
      ACCESS_SECRET,
      { expiresIn: ACCESS_EXP, jwtid: crypto.randomUUID() }
    );

    const refreshToken = jwt.sign(
      { sub: userId },
      REFRESH_SECRET,
      { expiresIn: REFRESH_EXP, jwtid: crypto.randomUUID() }
    );

    return { accessToken, refreshToken };
  }

  static async storeRefreshToken(userId, token) {
    // enforce session limit
    const tokens = await db.query(
      'SELECT * FROM refresh_tokens WHERE user_id=$1 ORDER BY created_at ASC',
      [userId]
    );

    if (tokens.rows.length >= SESSION_LIMIT) {
      // remove oldest session
      await db.query('DELETE FROM refresh_tokens WHERE id=$1', [tokens.rows[0].id]);
    }

    const expiresAt = new Date(Date.now() + parseDuration(REFRESH_EXP));
    await db.query(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [userId, token, expiresAt]
    );
  }

  static async refresh(oldToken) {
    try {
      const payload = jwt.verify(oldToken, REFRESH_SECRET);

      // Check token exists in DB
      const res = await db.query('SELECT * FROM refresh_tokens WHERE token=$1', [oldToken]);
      if (!res.rows[0]) throw new Error('Invalid refresh token');

      // Remove old token (rotation)
      await db.query('DELETE FROM refresh_tokens WHERE token=$1', [oldToken]);

      // Generate new tokens
      const tokens = await this.generateTokens(payload.sub);
      await this.storeRefreshToken(payload.sub, tokens.refreshToken);
      return tokens;
    } catch (err) {
      throw new Error('Invalid refresh token');
    }
  }

  static async blacklistAccessToken(jti, exp) {
    const ttl = Math.floor((new Date(exp * 1000) - Date.now()) / 1000);
    await redisClient.setEx(`bl_${jti}`, ttl, '1');
  }

  static async isBlacklisted(jti) {
    const exists = await redisClient.exists(`bl_${jti}`);
    return exists === 1;
  }
}

function parseDuration(duration) {
  const num = parseInt(duration);
  if (duration.endsWith('s')) return num * 1000;
  if (duration.endsWith('m')) return num * 60 * 1000;
  if (duration.endsWith('h')) return num * 60 * 60 * 1000;
  if (duration.endsWith('d')) return num * 24 * 60 * 60 * 1000;
  return num;
}

module.exports = AuthService;