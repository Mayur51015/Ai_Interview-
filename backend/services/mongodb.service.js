const mongoose = require('mongoose');
const logger = require('../utils/logger');
const env = require('../config/env');

class MongoDBService {
  constructor() {
    this.isConnected = false;
  }

  /**
   * Connect to MongoDB with retry logic and lifecycle monitoring.
   */
  async connect() {
    if (mongoose.connection.readyState === 1) {
      this.isConnected = true;
      return mongoose.connection;
    }

    try {
      const conn = await mongoose.connect(env.MONGODB_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });

      this.isConnected = true;
      logger.info(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);

      mongoose.connection.on('error', (err) => {
        logger.error(`MongoDB connection error: ${err.message}`);
      });

      mongoose.connection.on('disconnected', () => {
        this.isConnected = false;
        logger.warn('MongoDB disconnected');
      });

      mongoose.connection.on('reconnected', () => {
        this.isConnected = true;
        logger.info('MongoDB reconnected');
      });

      return conn.connection;
    } catch (error) {
      this.isConnected = false;
      logger.error(`MongoDB initial connection failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Health check for MongoDB connection and ping
   */
  async healthCheck() {
    try {
      const state = mongoose.connection.readyState;
      const stateNames = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

      if (state !== 1) {
        return {
          status: 'unhealthy',
          state: stateNames[state] || 'unknown',
        };
      }

      const start = Date.now();
      await mongoose.connection.db.admin().ping();
      const responseTimeMs = Date.now() - start;

      return {
        status: 'healthy',
        responseTimeMs,
        database: mongoose.connection.name,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
      };
    }
  }

  /**
   * Graceful disconnect
   */
  async close() {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      this.isConnected = false;
      logger.info('MongoDB connection closed gracefully');
    }
  }
}

const mongoDBService = new MongoDBService();
module.exports = mongoDBService;

