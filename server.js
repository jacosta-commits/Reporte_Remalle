const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), override: true });

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const reportRoutes = require('./backend/routes/reportRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/report', reportRoutes);

// Temporary debug endpoint
const db = require('./backend/config/db');
app.get('/api/debug', async (req, res) => {
    try {
        const pool = await db.connect();
        const r1 = await pool.request().query("SELECT DB_NAME() AS db");
        const r2 = await pool.request().query("SELECT TOP 3 name FROM sys.tables WHERE name LIKE '%RCN_REM%'");
        res.json({ db: r1.recordset[0].db, tables: r2.recordset.map(x => x.name) });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});
