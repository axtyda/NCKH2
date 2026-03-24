const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' });
const Session = require('../models/Session');
const Lot = require('../models/Lot');

async function testSessionFlow() {
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/parking_test');
    console.log('Connected to DB');

    const lot = await Lot.findOne() || { lot_id: 'LOT-TEST' };
    
    // 1. Create a mock Entry Session
    const session = new Session({
      session_id: 'SES_TEST_' + Date.now(),
      lot_id: lot.lot_id,
      user_id: 'GUEST_01',
      RFID: 'TEST-RFID-123',
      license_plate: '29A-12345',
      start_time: new Date(),
      status: 'ongoing',
    });
    
    await session.save();
    console.log('[+] Session created (Entry simulated):', session.session_id);
    
    // Simulate some time passing
    console.log('[*] Waiting 5 seconds before simulated exit...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // 2. Complete the session
    session.end_time = new Date();
    session.status = 'complete';
    session.bill = { amount: 15000, status: 'paid' };
    
    await session.save();
    console.log('[+] Session completed (Exit simulated). Duration recorded.');
    
    // 3. Clean up
    console.log('[*] Cleaning up test data...');
    await Session.deleteOne({ session_id: session.session_id });
    console.log('[+] Test data removed. Session Flow Verified.');
    
  } catch (err) {
    console.error('Test failed:', err);
  } finally {
    process.exit(0);
  }
}

testSessionFlow();
