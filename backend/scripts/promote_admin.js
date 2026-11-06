/**
 * MaVi AI Interview — Admin Account Provisioning Script
 * 
 * Usage:
 *   node backend/scripts/promote_admin.js <email> [optional_password_if_new]
 * 
 * Example:
 *   node backend/scripts/promote_admin.js mayur2006khandare@gmail.com
 *   node backend/scripts/promote_admin.js admin@mavi.ai MySecurePass123!
 */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

const mysqlService = require('../services/mysql.service');
const supabaseService = require('../services/supabase.service');
const mongodbService = require('../services/mongodb.service');
const MongoUser = require('../models/User');

async function promoteOrProvisionAdmin() {
  const targetEmail = process.argv[2]?.trim()?.toLowerCase();
  const initialPassword = process.argv[3]?.trim() || 'AdminSecurePass2026!';

  if (!targetEmail) {
    console.error('\n✖ Error: Please provide an email address.');
    console.log('Usage: node backend/scripts/promote_admin.js <email> [password_if_creating_new]\n');
    process.exit(1);
  }

  console.log('\n==============================================================');
  console.log('   MAVI AI INTERVIEW — ADMIN ACCOUNT PROVISIONER             ');
  console.log('==============================================================\n');
  console.log(`Target Email: ${targetEmail}`);

  try {
    await mongodbService.connect();
    const supabaseAdmin = supabaseService.getClient();

    // 1. Check if user exists in MySQL
    let userRow = await mysqlService.queryOne(
      'SELECT id, email, status FROM users WHERE email = ?',
      [targetEmail]
    );

    let userId = userRow?.id;

    // 2. If user does NOT exist in MySQL, check/create in Supabase
    if (!userId) {
      console.log(`[INFO] User ${targetEmail} not found in MySQL. Checking Supabase Auth...`);
      
      // Look up in Supabase
      const { data: supaUsers, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
      const existingSupaUser = supaUsers?.users?.find(u => u.email?.toLowerCase() === targetEmail);

      if (existingSupaUser) {
        userId = existingSupaUser.id;
        console.log(`[INFO] Found existing Supabase identity: ${userId}`);
      } else {
        console.log(`[INFO] Creating new Supabase identity for ${targetEmail}...`);
        const { data: newSupaUser, error: createErr } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: initialPassword,
          email_confirm: true,
          user_metadata: { full_name: 'Platform Administrator' }
        });

        if (createErr) {
          throw new Error(`Failed to create Supabase identity: ${createErr.message}`);
        }
        userId = newSupaUser.user.id;
        console.log(`[OK] Created Supabase Auth user (${userId}) with password: ${initialPassword}`);
      }

      // Insert into MySQL users table
      await mysqlService.query(
        `INSERT INTO users (id, email, status) VALUES (?, ?, 'active')
         ON DUPLICATE KEY UPDATE status = 'active'`,
        [userId, targetEmail]
      );
      console.log('[OK] Inserted/verified MySQL user record.');
    }

    // 3. Find Admin & Super Admin role IDs in MySQL
    const adminRoles = await mysqlService.query(
      "SELECT id, name FROM roles WHERE name IN ('Admin', 'Super Admin')"
    );

    if (!adminRoles.length) {
      throw new Error("Neither 'Admin' nor 'Super Admin' role found in MySQL roles table.");
    }

    // 4. Assign Admin and Super Admin roles in user_roles
    for (const role of adminRoles) {
      await mysqlService.query(
        `INSERT INTO user_roles (user_id, role_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE role_id = VALUES(role_id)`,
        [userId, role.id]
      );
      console.log(`[OK] Assigned MySQL role: ${role.name}`);
    }

    // 5. Ensure user status is active
    await mysqlService.query("UPDATE users SET status = 'active' WHERE id = ?", [userId]);

    // 6. Sync into MongoDB User collection for backward-compatibility
    try {
      await MongoUser.findOneAndUpdate(
        { email: targetEmail },
        { 
          $set: { 
            role: 'admin',
            accountStatus: 'active',
            emailVerified: true
          }
        },
        { upsert: true }
      );
      console.log('[OK] Synchronized role in MongoDB.');
    } catch (mongoErr) {
      console.warn(`[WARN] MongoDB sync note: ${mongoErr.message}`);
    }

    console.log('\n==============================================================');
    console.log('✔ SUCCESS: Admin privileges successfully granted!');
    console.log('==============================================================');
    console.log(`Email:      ${targetEmail}`);
    console.log(`User ID:    ${userId}`);
    console.log(`Assigned:   ${adminRoles.map(r => r.name).join(', ')}`);
    console.log('Destination: /admin/dashboard');
    console.log('\nYou can now log in at http://localhost:5173/login');
    console.log('The server will automatically redirect you to the Admin Dashboard.\n');

    process.exit(0);
  } catch (err) {
    console.error('\n✖ Provisioning failed:', err.message);
    process.exit(1);
  }
}

promoteOrProvisionAdmin();
