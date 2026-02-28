const express = require('express');
require('dotenv').config();

const authRoutes = require('./api/auth.controller');
const articleRoutes = require('./api/article.controller');

const app = express();
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/', articleRoutes);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.API_PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));