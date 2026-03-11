const db = require('./backend/config/db');

async function testAppSheet() {
    console.log("Testing APPSHEET001 connection...");
    try {
        const pool = await db.connectAppSheet();
        const request = pool.request();
        const result = await request.query(`
            SELECT TOP 5
                LTRIM(RTRIM(tracod)) AS tracod,
                LTRIM(RTRIM(CONCAT(trapat, ' ', tranom))) AS nombre_completo
            FROM dbo.VIEW_FISA_RRHH_TRABAJADOR
        `);
        console.log("Success! Found rows:", result.recordset.length);
        console.log(result.recordset);
        process.exit(0);
    } catch (err) {
        console.error("APPSHEET CONNECTION ERROR:");
        console.error(err);
        process.exit(1);
    }
}

testAppSheet();
