const Lot = require('../models/Lot');
const mongoose = require('mongoose');

// Create Lot
const createLot = async (req, res) => {
    try {
        console.log(`${req.method} ${req.originalUrl}`);
        const lotData = req.body;
        
        const lot = new Lot(lotData);
        
        // Generate lot_id like "LOT" + compact unique suffix if not provided
        if (!lot.lot_id) {
            const suffix = lot._id.toString().slice(-8);
            lot.lot_id = `LOT${suffix}`;
        }
        
        const newLot = await lot.save();
        
        res.status(201).json({
            message: 'Lot created successfully',
            data: newLot
        });
    } catch (error) {
        console.error('Create lot error:', error);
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
            sort_by = 'created_at',
            sort_order = 'desc'
        } = req.query;
        
        // Build sort
        const sortOrder = sort_order === 'asc' ? 1 : -1;
        const sort = { [sort_by]: sortOrder };
        
        // Pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const limitNum = parseInt(limit);
        
        const [lots, total] = await Promise.all([
            Lot.find({})
                .sort(sort)
                .skip(skip)
                .limit(limitNum),
            Lot.countDocuments({})
        ]);
        
        res.status(200).json({
            message: 'Lots retrieved successfully',
            data: lots,
            pagination: {
                current_page: parseInt(page),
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
        const updateData = req.body;
        
        // Check if lot exists
        const existingLot = await Lot.findOne({ lot_id });
        if (!existingLot) {
            return res.status(404).json({
                message: 'Lot not found'
            });
        }
        
        const lot = await Lot.findOneAndUpdate(
            { lot_id },
            updateData,
            { new: true, runValidators: true }
        );
        
        res.status(200).json({
            message: 'Lot updated successfully',
            data: lot
        });
    } catch (error) {
        console.error('Update lot error:', error);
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
        
        await Lot.deleteOne({ lot_id });
        
        res.status(200).json({
            message: 'Lot deleted successfully'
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