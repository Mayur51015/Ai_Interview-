/**
 * MaVi AI Interview — User Password Reset CLI
 * 
 * Usage:
 *   node backend/scripts/reset_user_password.js <email> [new_password]
 * 
 * Examples:
 *   node backend/scripts/reset_user_password.js mayur2006khandare@gmail.com NewPass123!
 *   node backend/scripts/reset_user_password.js mayur2006khandare@gmail.com
 */

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const supabaseService = require('../services/supabase.service');
const mysqlService = require('../services/mysql.service');

async function resetPassword() {
  const email = process.argv[2]?.trim()?.toLowerCase();
  const explicitPassword = process.argv[3]?.trim();

  if (!email) {
    console.error('\n✖ Error: Please provide an email address.');
    console.log('Usage: node backend/scripts/reset_user_password.js <email> [new_password]\n');
    process.exit(1);
  }

  console.log('\n==============================================================');
  console.log('   MAVI AI INTERVIEW — PASSWORD RESET UTILITY               ');
  console.log('==============================================================\n');
  console.log(`Target User: ${email}`);

  try {
    const supabaseAdmin = supabaseService.getClient();

    // Find user in Supabase
    const { data: supaUsers, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
    if (listErr) throw listErr;

    const user = supaUsers?.users?.find((u) => u.email?.toLowerCase() === email);
    if (!user) {
      throw new Error(`User with email "${email}" not found in Supabase Auth.`);
    }

    if (explicitPassword) {
      // Direct password update
      const { data: updated, error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
        user.id,
        { password: explicitPassword }
      );
      if (updateErr) throw updateErr;

      console.log('✔ SUCCESS: Password directly updated in Supabase Auth!');
      console.log(`Email:        ${email}`);
      console.log(`New Password: ${explicitPassword}`);
      console.log('\nYou can now log in immediately at http://localhost:5173/login\n');
    } else {
      // Generate secure one-click recovery link
      const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email,
        options: {
          redirectTo: 'http://localhost:5173/reset-password',
        },
      });
      if (linkErr) throw linkErr;

      console.log('✔ SUCCESS: Password recovery link generated!');
      console.log('\nClick or open this URL in your browser to set a new password:');
      console.log('--------------------------------------------------------------');
      console.log(linkData.properties.action_link);
      console.log('--------------------------------------------------------------\n');
    }

    process.exit(0);
  } catch (err) {
    console.error('\n✖ Failed to reset password:', err.message);
    process.exit(1);
  }
}

resetPassword();

