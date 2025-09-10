const mongoose = require('mongoose');

const receiptSchema = new mongoose.Schema({
    amount: {
        type: Number,
        required: true
    },
    method: {
        type: String,
        enum: ['card', 'cash', 'qr'],
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: false });

const billSchema = new mongoose.Schema({
    currency: {
        type: String,
        enum: ['VND', 'USD'],
        default: 'VND'
    },
    amount: {
        type: Number,
        default: 0
    },
    status: {
        type: String,
        enum: ['unpaid', 'paid'],
        default: 'unpaid'
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    receipt: receiptSchema
}, { _id: false });

const sessionSchema = new mongoose.Schema({
    RFID: {
        type: String,
        required: true
    },
    session_id: {
        type: String,
        required: true,
        unique: true
    },
    user_id: {
        type: String,
        required: true,
        refPath: 'User.user_id'
    },
    lot_id: {
        type: String,
        required: true,
        refPath: 'Lot.lot_id'
    },
    license_plate: {
        type: String,
        required: true,
        match: [/^[0-9]{2}[A-Z]-[0-9]{3}\.[0-9]{2}$/, 'Invalid license plate format']
    },
    status: {
        type: String,
        enum: ['ongoing', 'complete'],
        default: 'ongoing'
    },
    start_time: {
        type: Date,
        default: Date.now
    },
    end_time: {
        type: Date,
        default: null
    },
    bill: billSchema
});

const Session = mongoose.model('Session', sessionSchema);

module.exports = Session;