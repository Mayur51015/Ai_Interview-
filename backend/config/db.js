const mongodbService = require('../services/mongodb.service');

/**
 * Connect to MongoDB using centralized mongodbService.
 * Preserves backwards compatibility for existing imports in server.js.
 */
const connectDB = async () => {
  return mongodbService.connect();
};

module.exports = connectDB;
