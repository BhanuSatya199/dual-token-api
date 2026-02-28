const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const AuthService = require('../services/auth.service');

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  const { email, password } = req.body;
  const hashed = await bcrypt.hash(password, 10);

  try {
    const result = await db.query(
      'INSERT INTO users (email, password) VALUES ($1,$2) RETURNING id,email',
      [email, hashed]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(422).json({ error: 'Email already in use' });
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const userRes = await db.query('SELECT * FROM users WHERE email=$1', [email]);

  if (!userRes.rows[0]) return res.status(401).json({ error: 'Invalid credentials' });
  const user = userRes.rows[0];

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const tokens = await AuthService.generateTokens(user.id);
  await AuthService.storeRefreshToken(user.id, tokens.refreshToken);

  res.json(tokens);
});

// Refresh
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  try {
    const tokens = await AuthService.refresh(refreshToken);
    res.json(tokens);
  } catch (err) {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

// Logout
router.post('/logout', async (req, res) => {
  const { refreshToken } = req.body;

  try {
    const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    // Remove refresh token
    await db.query('DELETE FROM refresh_tokens WHERE token=$1', [refreshToken]);

    // Blacklist access token (optional: client should send accessToken if needed)
    await AuthService.blacklistAccessToken(payload.jti, payload.exp);

    res.sendStatus(204);
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

module.exports = router;