const mysql = require('mysql2/promise');
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/apiError');

class MySQLService {
  constructor() {
    this.pool = null;
    this.isConnected = false;
  }

  /**
   * Initialize MySQL connection pool
   */
  async initialize() {
    if (this.pool) return this.pool;

    try {
      this.pool = mysql.createPool({
        host: env.MYSQL_HOST,
        port: env.MYSQL_PORT,
        user: env.MYSQL_USER,
        password: env.MYSQL_PASSWORD,
        database: env.MYSQL_DATABASE,
        waitForConnections: true,
        connectionLimit: env.MYSQL_CONNECTION_LIMIT,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        timezone: 'Z',
      });

      // Test connection
      const connection = await this.pool.getConnection();
      await connection.ping();
      connection.release();

      this.isConnected = true;
      logger.info(`MySQL connected successfully: ${env.MYSQL_HOST}:${env.MYSQL_PORT}/${env.MYSQL_DATABASE}`);
      return this.pool;
    } catch (error) {
      this.isConnected = false;
      logger.error(`Failed to connect to MySQL: ${error.message}`);
      throw error;
    }
  }

  /**
   * Acquire a dedicated connection from the pool.
   * Caller MUST call connection.release() when finished.
   */
  async getConnection() {
    if (!this.pool) {
      await this.initialize();
    }
    return await this.pool.getConnection();
  }

  /**
   * Execute parameterized query
   * @param {string} sql
   * @param {Array} params
   */
  async query(sql, params = []) {
    if (!this.pool) {
      await this.initialize();
    }

    try {
      const [results] = await this.pool.execute(sql, params);
      return results;
    } catch (error) {
      logger.error(`MySQL query error [${error.code || 'UNKNOWN'}]: ${error.message}`, { sql, params });
      throw ApiError.internal(`Database query failed: ${error.message}`);
    }
  }

  /**
   * Execute a single-row query and return row or null
   */
  async queryOne(sql, params = []) {
    const rows = await this.query(sql, params);
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }

  /**
   * Execute operations within a database transaction
   * @param {Function} callback - async (connection) => { ... }
   */
  async transaction(callback) {
    if (!this.pool) {
      await this.initialize();
    }

    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      logger.error(`MySQL transaction rolled back: ${error.message}`);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Health check for monitoring and readiness probes
   */
  async healthCheck() {
    try {
      if (!this.pool) {
        await this.initialize();
      }
      const start = Date.now();
      const [rows] = await this.pool.query('SELECT 1 AS status');
      const responseTimeMs = Date.now() - start;
      return {
        status: rows && rows[0]?.status === 1 ? 'healthy' : 'degraded',
        responseTimeMs,
        database: env.MYSQL_DATABASE,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        database: env.MYSQL_DATABASE,
      };
    }
  }

  /**
   * Close pool on application shutdown
   */
  async close() {
    if (this.pool) {
      await this.pool.end();
      this.isConnected = false;
      logger.info('MySQL pool closed gracefully');
    }
  }
}

module.exports = new MySQLService();

