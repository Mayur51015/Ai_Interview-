const cors = require('cors');
const env = require('./env');

/**
 * CORS configuration.
 * In development: allows the Vite dev server origin.
 * In production: restricts to the deployed frontend URL.
 */
const corsOptions = {
  origin: env.NODE_ENV === 'production'
    ? env.CLIENT_URL
    : [env.CLIENT_URL, 'http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

module.exports = cors(corsOptions);
