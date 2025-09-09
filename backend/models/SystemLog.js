const mongoose = require('mongoose');
const { Schema } = mongoose;

const SystemLogSchema = new Schema({
    admin_id: { type: String },
    ip: { type: String },
    action: {
        type: {
            type: String, // create, update, delete
            enum: ['create', 'update', 'delete']
        },
        target: { type: String }, // target collection e.g., 'user', 'lot'
        oldValue: { type: Schema.Types.Mixed }, // previous state
        newValue: { type: Schema.Types.Mixed } // new state
    },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('SystemLog', SystemLogSchema);