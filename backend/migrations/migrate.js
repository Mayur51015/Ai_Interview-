const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');
const logger = require('../utils/logger');

async function runMigrations() {
  logger.info(`Starting MySQL database migrations on ${env.MYSQL_DATABASE}...`);

  const connection = await mysql.createConnection({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
    multipleStatements: true,
  });

  try {
    // 1. Ensure migrations tracking table exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Fetch already executed migrations
    const [rows] = await connection.query('SELECT migration_name FROM schema_migrations');
    const executed = new Set(rows.map((r) => r.migration_name));

    // 3. Read migration files
    const migrationsDir = __dirname;
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (executed.has(file)) {
        logger.info(`Migration already executed: ${file} (skipped)`);
        continue;
      }

      logger.info(`Running migration: ${file}...`);
      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      // Execute statements
      await connection.query(sqlContent);

      // Record migration
      await connection.query('INSERT INTO schema_migrations (migration_name) VALUES (?)', [file]);
      logger.info(`Successfully completed migration: ${file}`);
    }

    logger.info('All MySQL migrations are up to date.');
  } catch (error) {
    logger.error(`Migration failure: ${error.message}`);
    throw error;
  } finally {
    await connection.end();
  }
}

// Allow CLI execution directly
if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = runMigrations;

