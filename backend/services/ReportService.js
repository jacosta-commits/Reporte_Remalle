const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const sql = require('mssql');

class ReportService {
    constructor() {
        this.sqlFilePath = path.join(__dirname, '../simplified_query.sql');
    }

    async getReportData(filters) {
        const script = fs.readFileSync(this.sqlFilePath, 'utf8');

        try {
            /* ── 1) Query main data from ZENTRIK ──────────────── */
            const pool = await db.connect();
            const request = pool.request();

            // Date handling: FecHasta + 1 day (exclusive upper bound)
            let fecDesde = filters.FecDesde || null;
            let fecHasta = null;
            if (filters.FecHasta) {
                const d = new Date(filters.FecHasta);
                d.setDate(d.getDate() + 1);
                fecHasta = d.toISOString().slice(0, 10);
            }

            request.input('FecDesde', fecDesde);
            request.input('FecHasta', fecHasta);
            request.input('Turno', filters.Turno ? parseInt(filters.Turno) : null);
            request.input('TrabajadorCod', filters.TrabajadorCod ? String(filters.TrabajadorCod).trim() : null);
            request.input('Lote', sql.VarChar, filters.Lote || null);
            request.input('OT', sql.VarChar, filters.OT || null);
            request.input('Rol', sql.Char(2), filters.Rol || null);

            const result = await request.query(script);
            const rows = result.recordset || [];

            /* ── 2) Fetch worker names from APPSHEET001 ──────── */
            const workerMap = await this.fetchWorkerNames(rows);

            /* ── 3) Pivot and merge ───────────────────────────── */
            return this.pivotData(rows, workerMap);
        } catch (error) {
            console.error('Error executing report query:', error.message);
            throw error;
        }
    }

    /**
     * Fetch worker names from APPSHEET001 for all unique tracod in the result set.
     * Returns a Map: tracod → "APELLIDO NOMBRE"
     */
    async fetchWorkerNames(rows) {
        const workerMap = new Map();
        const uniqueCodes = [...new Set(rows.map(r => r.tracod_clean).filter(Boolean))];

        if (uniqueCodes.length === 0) return workerMap;

        try {
            const appPool = await db.connectAppSheet();
            const req = appPool.request();

            // Build a query to fetch all needed workers at once
            const result = await req.query(`
                SELECT
                    LTRIM(RTRIM(tracod)) AS tracod,
                    TRY_CONVERT(bigint, LTRIM(RTRIM(tracod))) AS tracod_big,
                    LTRIM(RTRIM(CONCAT(trapat, ' ', tranom))) AS nombre_completo
                FROM dbo.VIEW_FISA_RRHH_TRABAJADOR
            `);

            // Build lookup by both string and bigint
            const byString = new Map();
            const byBigint = new Map();
            for (const w of result.recordset) {
                if (w.tracod) byString.set(w.tracod, w.nombre_completo);
                if (w.tracod_big) byBigint.set(String(w.tracod_big), w.nombre_completo);
            }

            // Match each unique code
            for (const code of uniqueCodes) {
                const clean = String(code).trim();
                let name = byString.get(clean);
                if (!name) {
                    const bigVal = parseInt(clean, 10);
                    if (!isNaN(bigVal)) name = byBigint.get(String(bigVal));
                }
                workerMap.set(clean, name || 'NOT FOUND');
                console.log(`[WorkerMap Debug] Code: '${clean}' -> Matches: '${name || 'NOT FOUND'}'`);
            }
        } catch (error) {
            console.error('⚠ Could not fetch worker names from APPSHEET001:', error.message);
            // Fallback: all workers show as "NOT FOUND"
            for (const code of uniqueCodes) {
                workerMap.set(code, 'NOT FOUND');
            }
        }

        return workerMap;
    }

    /**
     * Pivot flat rows into one row per PARTE (partecod),
     * with Nombre_Falla_1, Cantidad_Falla_1, Nombre_Falla_2, ...
     * Dates/times come pre-formatted from SQL CONVERT (no JS timezone issues).
     */
    pivotData(rows, workerMap) {
        const map = new Map();
        let maxFallas = 1;

        for (const row of rows) {
            const key = row.partecod;
            let record = map.get(key);

            if (!record) {
                record = {
                    'Código Trabajador': row.tracod_clean,
                    'Trabajador': workerMap.get(row.tracod_clean) || 'NOT FOUND',
                    'OT': row.otcod,
                    'N° Lote': row.lotcod,
                    'Turno': row.turnum,
                    'Fecha Registro': row.fecha_registro,   // Pre-formatted dd/mm/yyyy from SQL
                    'Hora Registro': row.hora_registro,     // Pre-formatted HH:mm:ss from SQL
                    _fallas: []
                };
                map.set(key, record);
            }

            if (row.nombre_falla) {
                record._fallas.push({ name: row.nombre_falla, qty: row.cantidad_falla, tipo: row.tipfal });
                if (record._fallas.length > maxFallas) maxFallas = record._fallas.length;
            }
        }

        // Build final output with dynamic falla columns
        if (maxFallas < 1) maxFallas = 1;
        const output = [];
        for (const rec of map.values()) {
            const finalRec = { ...rec };
            delete finalRec._fallas;

            let sumMallas = 0;
            let sumYardas = 0;
            rec._fallas.forEach(f => {
                if (f.tipo === 'MALLA') sumMallas += parseFloat(f.qty) || 0;
                else if (f.tipo === 'YARDA') sumYardas += parseFloat(f.qty) || 0;
            });

            finalRec['Suma Mallas'] = sumMallas;
            finalRec['Suma Yardas'] = sumYardas.toFixed(2).replace(/\.00$/, '');

            for (let i = 0; i < maxFallas; i++) {
                const falla = rec._fallas[i];
                finalRec[`Nombre Falla ${i + 1}`] = falla ? falla.name : null;
                finalRec[`Cantidad Falla ${i + 1}`] = falla ? falla.qty : null;
                finalRec[`_tipo_${i + 1}`] = falla ? falla.tipo : null;
            }
            output.push(finalRec);
        }

        return output;
    }
}

module.exports = new ReportService();
