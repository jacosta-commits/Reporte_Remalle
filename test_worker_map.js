const db = require('./backend/config/db');

async function checkPivoting() {
    try {
        const pool = await db.connectAppSheet();
        const req = pool.request();

        const result = await req.query(`
            SELECT
                LTRIM(RTRIM(tracod)) AS tracod,
                TRY_CONVERT(bigint, LTRIM(RTRIM(tracod))) AS tracod_big,
                LTRIM(RTRIM(CONCAT(trapat, ' ', tranom))) AS nombre_completo
            FROM dbo.VIEW_FISA_RRHH_TRABAJADOR
        `);

        const byString = new Map();
        const byBigint = new Map();

        for (const w of result.recordset) {
            if (w.tracod) byString.set(w.tracod, w.nombre_completo);
            if (w.tracod_big) byBigint.set(String(w.tracod_big), w.nombre_completo);
        }

        const testCodes = ['84162', '83755', '83772'];
        for (const code of testCodes) {
            const clean = code.trim();
            let name = byString.get(clean);
            if (!name) {
                const bigVal = parseInt(clean, 10);
                if (!isNaN(bigVal)) name = byBigint.get(String(bigVal));
            }
            console.log(`Code ${code} -> ${name || 'NOT FOUND'}`);
        }
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}
checkPivoting();
