const Lot = require('../models/Lot');
const mongoose = require('mongoose');
const { parseLimit, parsePage } = require('../lib/pagination');
const auditLog = require('../lib/auditLog');

/** Allowed sort fields for getAllLots (user-controlled sort_by is validated against this). */
const ALLOWED_SORT_FIELDS = ['created_at', 'updated_at', 'lotName', 'lot_id', 'address', 'capacity', 'ongoing_count', 'status'];
const CREATE_LOT_ALLOWED_FIELDS = ['lot_id', 'lotName', 'address', 'capacity'];
const UPDATE_LOT_ALLOWED_FIELDS = ['lotName', 'address', 'capacity'];
const CREATE_LOT_DISALLOWED_FIELDS = ['status', 'ongoing_count', 'archived_at', 'zones'];

function pickAllowedFields(source, allowedFields) {
    const body = source || {};
    const picked = {};
    allowedFields.forEach((key) => {
        if (body[key] !== undefined) picked[key] = body[key];
    });
    return picked;
}

function getPresentDisallowedFields(source, disallowedFields) {
    const body = source || {};
    return disallowedFields.filter((key) => body[key] !== undefined);
}

function isDuplicateLotIdError(error) {
    return error && error.code === 11000 && error.keyPattern && error.keyPattern.lot_id;
}

function isValidationLikeError(error) {
    return error && (error.name === 'ValidationError' || error.name === 'CastError');
}

// Create Lot
const createLot = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const body = req.body || {};
        const disallowedFields = getPresentDisallowedFields(body, CREATE_LOT_DISALLOWED_FIELDS);
        if (disallowedFields.length > 0) {
            return res.status(400).json({
                message: `These fields cannot be set when creating a lot: ${disallowedFields.join(', ')}`
            });
        }
        const lotData = pickAllowedFields(body, CREATE_LOT_ALLOWED_FIELDS);
        
        const lot = new Lot(lotData);
        
        // Generate lot_id like "LOT" + compact unique suffix if not provided
        if (!lot.lot_id) {
            const suffix = lot._id.toString().slice(-8);
            lot.lot_id = `LOT${suffix}`;
        }
        
        const newLot = await lot.save();
        const newPlain = newLot && typeof newLot.toObject === 'function' ? newLot.toObject() : { ...newLot };
        await auditLog.record(req, 'create', 'lot', null, newPlain);
        res.status(201).json({
            message: 'Lot created successfully',
            data: newLot
        });
    } catch (error) {
        console.error('Create lot error:', error);
        if (isDuplicateLotIdError(error)) {
            return res.status(409).json({
                message: 'Lot ID already exists'
            });
        }
        if (isValidationLikeError(error)) {
            return res.status(400).json({
                message: 'Invalid lot data',
                error: error.message
            });
        }
        res.status(500).json({
            message: 'Error creating lot',
            error: error.message
        });
    }
};

// Get All Lots
const getAllLots = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const { 
            page = 1, 
            limit = 10,
            sort_by: rawSortBy = 'created_at',
            sort_order = 'desc',
            status: statusFilter
        } = req.query;
        
        // Restrict sort field to allowlist to avoid sorting by arbitrary/unintended fields
        const sort_by = typeof rawSortBy === 'string' && ALLOWED_SORT_FIELDS.includes(rawSortBy)
            ? rawSortBy
            : 'created_at';
        const sortOrder = sort_order === 'asc' ? 1 : -1;
        const sort = { [sort_by]: sortOrder };

        // Pagination (cap limit via PAGINATION_MAX_LIMIT to prevent DoS)
        const pageNum = parsePage(page, 1);
        const { limit: limitNum } = parseLimit(limit, 10);
        const skip = (pageNum - 1) * limitNum;
        
        const query = {};
        // By default, only return active lots; callers can opt-in to archived or all via status query.
        if (statusFilter === 'archived') {
            query.status = 'archived';
        } else if (statusFilter === 'all') {
            // no status filter
        } else {
            query.status = 'active';
        }

        const [lots, total] = await Promise.all([
            Lot.find(query)
                .sort(sort)
                .skip(skip)
                .limit(limitNum),
            Lot.countDocuments(query)
        ]);
        
        res.status(200).json({
            message: 'Lots retrieved successfully',
            data: lots,
            pagination: {
                current_page: pageNum,
                total_pages: Math.ceil(total / limitNum),
                total_items: total,
                items_per_page: limitNum
            }
        });
    } catch (error) {
        console.error('Get all lots error:', error);
        res.status(500).json({
            message: 'Error retrieving lots',
            error: error.message
        });
    }
};

// Get Lot By Lot ID
const getLotByLotId = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const { lot_id } = req.params;
        
        const lot = await Lot.findOne({ lot_id });
        
        if (!lot) {
            return res.status(404).json({
                message: 'Lot not found'
            });
        }
        
        res.status(200).json({
            message: 'Lot retrieved successfully',
            data: lot
        });
    } catch (error) {
        console.error('Get lot by lot_id error:', error);
        res.status(500).json({
            message: 'Error retrieving lot',
            error: error.message
        });
    }
};

// Update Lot
const updateLot = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const { lot_id } = req.params;
        const body = req.body || {};
        const updateData = pickAllowedFields(body, UPDATE_LOT_ALLOWED_FIELDS);

        // Check if lot exists
        const existingLot = await Lot.findOne({ lot_id });
        if (!existingLot) {
            return res.status(404).json({
                message: 'Lot not found'
            });
        }
        if (existingLot.status === 'archived') {
            return res.status(409).json({
                message: 'Lot is archived and cannot be modified'
            });
        }
        const oldPlain = existingLot && typeof existingLot.toObject === 'function' ? existingLot.toObject() : { ...existingLot };

        const lot = await Lot.findOneAndUpdate(
            { lot_id },
            updateData,
            { new: true, runValidators: true }
        );
        const newPlain = lot && typeof lot.toObject === 'function' ? lot.toObject() : { ...lot };
        await auditLog.record(req, 'update', 'lot', oldPlain, newPlain);

        res.status(200).json({
            message: 'Lot updated successfully',
            data: lot
        });
    } catch (error) {
        console.error('Update lot error:', error);
        if (isValidationLikeError(error)) {
            return res.status(400).json({
                message: 'Invalid lot data',
                error: error.message
            });
        }
        res.status(400).json({
            message: 'Error updating lot',
            error: error.message
        });
    }
};

// Delete Lot
const deleteLot = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const { lot_id } = req.params;
        
        const lot = await Lot.findOne({ lot_id });
        
        if (!lot) {
            return res.status(404).json({
                message: 'Lot not found'
            });
        }

        // If already archived, treat as idempotent archive operation
        if (lot.status === 'archived') {
            return res.status(200).json({
                message: 'Lot already archived',
                data: { lot_id: lot.lot_id, status: lot.status, archived_at: lot.archived_at }
            });
        }
        const deletedPlain = lot && typeof lot.toObject === 'function' ? lot.toObject() : { ...lot };

        lot.status = 'archived';
        lot.archived_at = new Date();
        await lot.save();

        await auditLog.record(req, 'delete', 'lot', deletedPlain, null);

        res.status(200).json({
            message: 'Lot archived successfully',
            data: {
                lot_id: lot.lot_id,
                status: lot.status,
                archived_at: lot.archived_at
            }
        });
    } catch (error) {
        console.error('Delete lot error:', error);
        res.status(500).json({
            message: 'Error deleting lot',
            error: error.message
        });
    }
};

module.exports = {
    createLot,
    getAllLots,
    getLotByLotId,
    updateLot,
    deleteLot
};
