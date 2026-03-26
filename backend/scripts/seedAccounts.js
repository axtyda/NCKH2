const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const connectDB = require('../mongodb');
const Admin = require('../models/Admin');

async function seed() {
  try {
    // Attempt connection
    await connectDB();

    // Admin account
    let admin = await Admin.findOne({ user_name: 'admin' });
    if (!admin) {
      admin = new Admin({
        user_name: 'admin',
        password: 'admin',
        super_admin: true,
        profile: {
          full_name: 'System Admin',
          phone: 123456789,
          email: 'admin@system.local',
          address: 'System',
          sex: 'male',
          date_of_birth: new Date('1990-01-01')
        }
      });
      await admin.save();
      console.log('Created admin account: user_name = "admin", password = "admin"');
    } else {
      admin.password = 'admin';
      await admin.save();
      console.log('Reset admin account password to "admin"');
    }

    // Staff account
    let staff = await Admin.findOne({ user_name: 'staff' });
    if (!staff) {
      staff = new Admin({
        user_name: 'staff',
        password: 'staff',
        super_admin: false,
        profile: {
          full_name: 'System Staff',
          phone: 987654321,
          email: 'staff@system.local',
          address: 'System',
          sex: 'male',
          date_of_birth: new Date('1995-01-01')
        }
      });
      await staff.save();
      console.log('Created staff account: user_name = "staff", password = "staff"');
    } else {
      staff.password = 'staff';
      await staff.save();
      console.log('Reset staff account password to "staff"');
    }

    console.log('Seeding complete. Use these accounts to login.');
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seed();
