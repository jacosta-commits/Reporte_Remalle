const express = require('express');
const router = express.Router();
const reportController = require('../controllers/ReportController');

router.get('/', (req, res) => reportController.getReport(req, res));

module.exports = router;
