const mongoose = require("mongoose");

const { Schema } = mongoose;

const receiptSchema = new Schema({
    amount: {
        // Sử dụng Decimal128 cho số tiền để tránh lỗi làm tròn
        type: Schema.Types.Decimal128,
        required: true,
        min: 0
    },
    method: {
        type: String,
        required: true
        // e.g. card, cash, qr, nfc, visa, local_bank
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    // Optional: for payment gateway or audit
    transaction_id: { type: String, trim: true },
    provider: { type: String, trim: true }, // e.g. 'gateway', 'cash'
    gateway_transaction_id: { type: String, trim: true },
    gateway_status: { type: String, trim: true },
    /** How payment was confirmed: 'webhook' | 'cash_drawer' */
    confirmed_via: { type: String, enum: ['webhook', 'cash_drawer'], trim: true },
    /** Optional: for cash_drawer, who confirmed (operator id or drawer ref) */
    confirmed_by: { type: String, trim: true }
}, { _id: false });

const billSchema = new Schema({
    currency: {
        type: String,
        enum: ['VND', 'USD'],
        default: 'VND'
    },
    amount: {
        // Sử dụng Decimal128 cho số tiền để tránh lỗi làm tròn
        type: Schema.Types.Decimal128,
        default: 0,
        min: 0
    },
    status: {
        type: String,
        enum: ['unpaid', 'paid'],
        default: 'unpaid'
    },
    /** Snapshot of the rate used (if any) when the bill was calculated */
    rate_per_hour_used: {
        type: Number
    },
    /**
     * Where the amount came from:
     * - membership: covered by membership (amount should be 0)
     * - fixed: explicit amount provided by caller
     * - hourly: rate_per_hour provided by caller or env
     * - rate_card: resolved from GuestPayment rate card
     */
    amount_source: {
        type: String,
        trim: true
    },
    /** Optional: when this bill should be considered stale/expired */
    bill_expires_at: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    /** When bill was calculated (for unpaid timeout / stale detection) */
    calculated_at: { type: Date },
    receipt: {
        type: receiptSchema,
        required: false
    }
}, { _id: false });

const anprSchema = new Schema({
    plate: { type: String, uppercase: true, trim: true },
    confidence: { type: Number, min: 0, max: 1 },
    candidates: { type: [String], default: [] },
    crop_image: { type: String }
}, { _id: false });

const mediaSchema = new Schema({
    entry_image_url: { type: String },
    entry_image_hash: { type: String },
    entry_image_taken_at: { type: Date },
    // Array of entry images (e.g. 4 photos captured at gate)
    entry_images: { type: [String], default: [] },
    exit_image_url: { type: String },
    exit_image_hash: { type: String },
    exit_image_taken_at: { type: Date }
}, { _id: false });

const reviewSchema = new Schema({
    needs_review: { type: Boolean, default: false },
    reviewed: { type: Boolean, default: false },
    reviewer_admin_id: { type: String },
    reviewed_at: { type: Date },
    notes: { type: String }
}, { _id: false });

const sessionSchema = new Schema({
    RFID: {
        type: String,
        required: true,
        trim: true
    },
    session_id: {
        type: String,
        unique: true,
        index: true
    },
    user_id: {
        type: String,
        required: true
    },
    lot_id: {
        type: String,
        required: true
    },
    license_plate: {
        type: String,
        required: false,
        trim: true,
        uppercase: true,
        match: [/^[0-9]{2}[A-Z]{1,2}-?[0-9]{3,4}\.?[0-9]{2}$/, 'Invalid license plate format']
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
    bill: {
        type: billSchema,
        required: false
    },
    // ANPR recognition details
    anpr: { type: anprSchema },
    // Media captured at entry/exit
    media: { type: mediaSchema },
    // Human review state
    review: { type: reviewSchema },
    // Gate/device metadata
    gate_id: { type: String, trim: true },
    device_id: { type: String, trim: true },
    /** If true, billing uses membership status at entry (user-friendly); no charge even if membership expires while parked */
    membership_covered_at_entry: { type: Boolean, default: false },
    /** Idempotency keys for payment requests to avoid double charge on retry */
    payment_idempotency_keys: { type: [String], default: [] },
    /** Audit trail of session state changes */
    events: [{
        type: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        payload: { type: Schema.Types.Mixed }
    }]
}, {
    timestamps:  true 
});

// Ensure at most one ongoing session per user+lot+RFID while status is 'ongoing'.
// Uses a partial index so only documents with status 'ongoing' are constrained.
sessionSchema.index(
    { user_id: 1, lot_id: 1, RFID: 1, status: 1 },
    {
        unique: true,
        partialFilterExpression: { status: 'ongoing' }
    }
);

// Support history queries for a single user ordered by time/status.
// This helps /api/sessions (mobile history) which filters by user_id and often status,
// and sorts by createdAt/start_time.
sessionSchema.index({ user_id: 1, status: 1, start_time: -1, createdAt: -1 });

// Generate session_id like "SES" + compact unique suffix if not provided
sessionSchema.pre("save", function (next) {
    if (!this.session_id) {
        const suffix = this._id
            ? this._id.toString().slice(-8)
            : new mongoose.Types.ObjectId().toString().slice(-8);
        this.session_id = `SES${suffix}`;
    }

    if (this.end_time && this.end_time <= this.start_time) {
        return next(new Error('end_time must be after start_time'));
    }

    if (this.bill && this.bill.receipt && this.bill.status !== 'paid') {
        return next(new Error('Receipt only allowed for paid bills'));
    }
    
    next();
});

const Session = mongoose.model('Session', sessionSchema);

module.exports = Session;
