const reportService = require('../services/ReportService');

class ReportController {
    async getReport(req, res) {
        try {
            const filters = {
                FecDesde: req.query.FecDesde || null,
                FecHasta: req.query.FecHasta || null,
                Turno: req.query.Turno || null,
                TrabajadorCod: req.query.TrabajadorCod || null,
                OT: req.query.OT || null,
                Lote: req.query.Lote || null,
                Rol: req.query.Rol || null,
            };

            const data = await reportService.getReportData(filters);
            res.json({
                success: true,
                data: data
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                message: 'Error generating report',
                error: error.message
            });
        }
    }
}

module.exports = new ReportController();
