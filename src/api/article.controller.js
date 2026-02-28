const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/articles', authMiddleware, async (req, res) => {
  res.json([
    { id: 1, title: 'Article 1', content: 'This is the first article.' },
    { id: 2, title: 'Article 2', content: 'This is the second article.' }
  ]);
});

module.exports = router;