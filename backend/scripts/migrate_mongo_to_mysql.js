const crypto = require('crypto');
const mongodbService = require('../services/mongodb.service');
const mysqlService = require('../services/mysql.service');
const supabaseService = require('../services/supabase.service');
const MongoUser = require('../models/User');
const MongoProfile = require('../models/Profile');
const logger = require('../utils/logger');

async function migrateMongoToMySQL() {
  logger.info('=== Starting MongoDB to MySQL & Supabase Migration ===');

  await mongodbService.connect();
  await mysqlService.initialize();
  const supaClient = supabaseService.getClient();

  try {
    const mongoUsers = await MongoUser.find({});
    logger.info(`Found ${mongoUsers.length} MongoDB user(s) to inspect/migrate.`);

    for (const mUser of mongoUsers) {
      const email = mUser.email.toLowerCase();
      logger.info(`Processing user: ${email} (MongoDB _id: ${mUser._id})...`);

      // 1. Resolve or create Supabase Auth account
      let supabaseUuid = mUser.supabaseId;

      if (!supabaseUuid) {
        // Search in Supabase Auth
        const { data: listData, error: listError } = await supaClient.auth.admin.listUsers();
        if (listError) throw listError;

        const foundUser = listData.users.find((u) => u.email?.toLowerCase() === email);

        if (foundUser) {
          supabaseUuid = foundUser.id;
          logger.info(`Found existing Supabase Auth account: ${supabaseUuid}`);
        } else {
          // Provision in Supabase Auth
          const tempPassword = `Mavi_${crypto.randomBytes(6).toString('hex')}!`;
          const { data: newSupaUser, error: createError } = await supaClient.auth.admin.createUser({
            email,
            password: tempPassword,
            email_confirm: true,
            user_metadata: { name: mUser.name },
          });

          if (createError) throw createError;
          supabaseUuid = newSupaUser.user.id;
          logger.info(`Provisioned new Supabase Auth account: ${supabaseUuid}`);
        }

        // Link back to MongoDB
        mUser.supabaseId = supabaseUuid;
        await mUser.save();
        logger.info(`Updated MongoDB User with supabaseId: ${supabaseUuid}`);
      }

      // 2. Insert into MySQL
      const existingMySQL = await mysqlService.queryOne('SELECT * FROM users WHERE id = ?', [supabaseUuid]);

      if (!existingMySQL) {
        // Fetch MongoDB Profile if exists
        const mProfile = await MongoProfile.findOne({ userId: mUser._id });
        const nameParts = (mUser.name || 'Candidate').split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ') || '';

        await mysqlService.transaction(async (conn) => {
          // Insert users
          await conn.execute(
            `INSERT INTO users (id, email, mongo_user_id, status)
             VALUES (?, ?, ?, 'active')
             ON DUPLICATE KEY UPDATE mongo_user_id = VALUES(mongo_user_id)`,
            [supabaseUuid, email, mUser._id.toString()]
          );

          // Insert user_profiles
          const profileId = crypto.randomUUID();
          await conn.execute(
            `INSERT INTO user_profiles (id, user_id, first_name, last_name, headline, bio)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
            [
              profileId,
              supabaseUuid,
              firstName,
              lastName,
              mProfile?.headline || 'Software Engineer',
              mProfile?.bio || '',
            ]
          );

          // Insert user_preferences
          const prefId = crypto.randomUUID();
          await conn.execute(
            `INSERT INTO user_preferences (id, user_id, theme, email_notifications, sound_effects)
             VALUES (?, ?, 'dark', TRUE, TRUE)
             ON DUPLICATE KEY UPDATE theme = VALUES(theme)`,
            [prefId, supabaseUuid]
          );

          // Assign default Candidate role (or Admin if mUser.role === 'admin')
          const targetRoleName = mUser.role === 'admin' ? 'Admin' : 'Candidate';
          const [roleRows] = await conn.execute('SELECT id FROM roles WHERE name = ?', [targetRoleName]);
          if (roleRows.length > 0) {
            await conn.execute(
              'INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)',
              [supabaseUuid, roleRows[0].id]
            );
          }
        });

        logger.info(`Successfully migrated user ${email} to MySQL.`);
      } else {
        logger.info(`User ${email} already exists in MySQL.`);
      }
    }

    logger.info('=== Migration completed successfully! ===');
  } catch (error) {
    logger.error(`Migration script failed: ${error.message}`);
    throw error;
  } finally {
    await mysqlService.close();
    await mongodbService.close();
  }
}

if (require.main === module) {
  migrateMongoToMySQL()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = migrateMongoToMySQL;

