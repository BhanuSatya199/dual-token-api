const jwt = require('jsonwebtoken');
const redisClient = require('../config/redis');
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Unauthorized' });

    const token = authHeader.split(' ')[1];
    const payload = jwt.verify(token, ACCESS_SECRET);

    // Check if token is blacklisted
    const blacklisted = await redisClient.exists(`bl_${payload.jti}`);
    if (blacklisted) return res.status(401).json({ error: 'Unauthorized' });

    req.user = { id: payload.sub };
    next();
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

module.exports = authMiddleware;