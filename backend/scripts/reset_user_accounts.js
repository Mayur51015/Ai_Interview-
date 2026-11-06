const mongoose = require('mongoose');
const env = require('../config/env');
const mysqlService = require('../services/mysql.service');
const deletionService = require('../services/deletion.service');
const MongoUser = require('../models/User');

async function main() {
  console.log('====================================================');
  console.log('   MAVI AI INTERVIEW — DATABASE ACCOUNT RESET       ');
  console.log('====================================================');

  try {
    // 1. Connect MongoDB
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
      console.log('✔ Connected to MongoDB');
    }

    // 2. Fetch Super Admin User
    const superAdminEmail = (env.SUPER_ADMIN_EMAIL || 'nodemoon1718@gmail.com').trim().toLowerCase();
    const superAdminRow = await mysqlService.queryOne(
      'SELECT id, email, status FROM users WHERE email = ?',
      [superAdminEmail]
    );

    if (!superAdminRow) {
      throw new Error(`Super Admin account (${superAdminEmail}) not found in MySQL database.`);
    }

    console.log(`✔ Found Protected Super Admin: ${superAdminRow.email} (UUID: ${superAdminRow.id})`);

    const superAdminContext = {
      id: superAdminRow.id,
      email: superAdminRow.email,
      roles: ['Super Admin', 'Admin'],
    };

    // 3. Generate Platform Reset Preview
    console.log('\n--- Calculating Deletion Scope ---');
    const preview = await deletionService.getPlatformResetPreview(superAdminContext);
    console.log('MySQL Users to delete:', preview.deletionScope.mysql.usersToDelete);
    console.log('MongoDB Users to delete:', preview.deletionScope.mongodb.usersToDelete);
    console.log('Supabase Auth Users to delete:', preview.deletionScope.supabaseAuthUsersToDelete);
    console.log('Storage Files to delete:', preview.deletionScope.storageFiles);

    // 4. Execute Platform Reset
    console.log('\n--- Executing Platform Reset ---');
    const result = await deletionService.executePlatformReset(superAdminContext, {
      confirmationPhrase: 'RESET MAVI PLATFORM',
      confirmEmail: superAdminEmail,
      backupReference: preview.backupReference,
      ipAddress: '127.0.0.1',
    });

    console.log('\n✔ Platform Reset Execution Result:');
    console.log('  Message:', result.message);
    console.log('  Deleted MySQL Users:', result.stats.mysqlUsersDeleted);
    console.log('  Deleted MongoDB Docs:', result.stats.mongodbDocsDeleted);
    console.log('  Deleted Supabase Auth Users:', result.stats.supabaseAuthUsersDeleted);
    console.log('  Deleted Storage Files:', result.stats.storageFilesDeleted);
    console.log('  Stages:', result.stages);

    // 5. Verification
    console.log('\n--- Post-Reset Verification ---');
    const remainingMySQL = await mysqlService.query('SELECT id, email FROM users');
    console.log('Remaining MySQL Users:', remainingMySQL);

    const remainingMongo = await MongoUser.find({}, 'email name role').lean();
    console.log('Remaining MongoDB Users:', remainingMongo);

    console.log('\n====================================================');
    console.log('🎉 SUCCESS: DATABASE HAS BEEN FRESHLY RESET!');
    console.log('   Only the protected Super Admin (nodemoon1718@gmail.com) is preserved.');
    console.log('====================================================\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Platform reset failed:', error.message);
    if (error.stack) console.error(error.stack);
    process.exit(1);
  }
}

main();

