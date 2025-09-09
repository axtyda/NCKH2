const mongoose = require("mongoose");

const { Schema } = mongoose;

const receiptSchema = new Schema({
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

const billSchema = new Schema({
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

const sessionSchema = new Schema({
    RFID: {
        type: String,
        required: true,
        unique: true
    },
    session_id: {
        type: String,
        unique: true,
        index: true
    },
    user_id: {
        type: String,
        required: true,
        ref: 'User'
    },
    lot_id: {
        type: String,
        required: true,
        ref: 'Lot'
    },
    license_plate: {
        type: String,
        required: true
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
}, {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" }
});

// Generate session_id like "SES" + compact unique suffix if not provided
sessionSchema.pre("save", function (next) {
    if (!this.session_id) {
        const suffix = this._id
            ? this._id.toString().slice(-8)
            : new mongoose.Types.ObjectId().toString().slice(-8);
        this.session_id = `SES${suffix}`;
    }
    next();
});

const Session = mongoose.model('Session', sessionSchema);

module.exports = Session;