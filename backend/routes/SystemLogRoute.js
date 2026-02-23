const express = require('express');
const router = express.Router();
const SystemLogController = require('../controllers/SystemLogController');

router.post('/createSystemLog', SystemLogController.createSystemLog);

router.get('/getAllSystemLog', SystemLogController.getAllSystemLogs);

router.get('/getSystemLog/:id', SystemLogController.getSystemLogById);

router.put('/updateSystemLog', SystemLogController.updateSystemLog);

router.delete('/deleteSystemLog', SystemLogController.deleteSystemLog);


module.exports = router;