class ApiClient {
    async fetchReport(filters) {
        const queryParams = new URLSearchParams();
        for (const [key, value] of Object.entries(filters)) {
            if (value) queryParams.append(key, value);
        }
        const response = await fetch(`/api/report?${queryParams.toString()}`);
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.message || 'Error de servidor');
        }
        return response.json();
    }
}

class ReportUI {
    constructor(apiClient) {
        this.api = apiClient;
        this.form = document.getElementById('filterForm');
        this.btnSubmit = document.getElementById('btnSubmit');
        this.spinner = document.getElementById('submitLoader');
        this.tableBody = document.getElementById('tableBody');
        this.tableHeadRow = document.getElementById('tableHeadRow');
        this.emptyState = document.getElementById('emptyState');
        this.tableContainer = document.getElementById('tableContainer');
        this.recordCount = document.getElementById('recordCount');
        this.summaryPanel = document.getElementById('summaryPanel');
        this.totalMallasVal = document.getElementById('totalMallasVal');
        this.totalYardasVal = document.getElementById('totalYardasVal');
        this.filtersPanel = document.getElementById('filtersPanel');
        this.toggleBtn = document.getElementById('toggleFilters');
        this.btnClear = document.getElementById('btnClear');

        this.loadFilters();
        this.initEvents();
    }

    /* ── Set default dates ─────────────────────────────── */
    setDefaultDates() {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');

        const todayStr = `${yyyy}-${mm}-${dd}`;
        const firstDayStr = `${yyyy}-${mm}-01`;

        document.getElementById('fechaDesde').value = firstDayStr;
        document.getElementById('fechaHasta').value = todayStr;
    }

    /* ── Events ────────────────────────────────────────── */
    initEvents() {
        this.form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleSearch();
        });

        this.form.addEventListener('change', () => {
            this.saveFilters();
        });

        this.btnClear.addEventListener('click', () => {
            sessionStorage.removeItem('reporte_remalle_filtros');
            this.form.reset();
            this.setDefaultDates();
            this.tableContainer.classList.add('hide');
            if (this.summaryPanel) this.summaryPanel.classList.add('hide');
            this.emptyState.classList.remove('hide');
            this.recordCount.textContent = '0 registros';
        });

        this.toggleBtn.addEventListener('click', () => {
            this.filtersPanel.classList.toggle('collapsed');
        });

        // Close on click outside (mobile)
        document.addEventListener('click', (e) => {
            if (window.innerWidth > 768) return;
            const isInsidePanel = this.filtersPanel.contains(e.target);
            const isToggleButton = this.toggleBtn.contains(e.target);

            if (!isInsidePanel && !isToggleButton && !this.filtersPanel.classList.contains('collapsed')) {
                this.filtersPanel.classList.add('collapsed');
            }
        });
    }

    /* ── State Persistence ─────────────────────────────── */
    saveFilters() {
        const filters = this.getFormData();
        sessionStorage.setItem('reporte_remalle_filtros', JSON.stringify(filters));
    }

    loadFilters() {
        try {
            const saved = sessionStorage.getItem('reporte_remalle_filtros');
            if (saved) {
                const filters = JSON.parse(saved);
                let hasData = false;
                for (const [key, val] of Object.entries(filters)) {
                    if (this.form.elements[key]) {
                        this.form.elements[key].value = val;
                        hasData = true;
                    }
                }
                if (hasData) {
                    this.handleSearch();
                    return;
                }
            }
        } catch (e) {
            console.error('Error loading filters from session:', e);
        }

        // Fallback to default
        this.setDefaultDates();
    }

    /* ── Form data ─────────────────────────────────────── */
    getFormData() {
        const fd = new FormData(this.form);
        const filters = {};
        fd.forEach((v, k) => { if (v.trim()) filters[k] = v.trim(); });
        return filters;
    }

    /* ── Loading state ─────────────────────────────────── */
    setLoading(on) {
        this.btnSubmit.disabled = on;
        this.spinner.classList.toggle('hide', !on);
        this.btnSubmit.querySelector('.btn__text').textContent = on ? 'Buscando…' : 'Generar Reporte';
    }

    /* ── Search handler ────────────────────────────────── */
    async handleSearch() {
        this.setLoading(true);
        this.saveFilters();
        try {
            const filters = this.getFormData();
            const result = await this.api.fetchReport(filters);

            if (result.success && result.data) {
                this.renderTable(result.data);
            } else {
                this.showError(result.message || 'Respuesta inválida');
            }
        } catch (err) {
            console.error(err);
            this.showError(err.message || 'Error de red');
        } finally {
            this.setLoading(false);
            // Auto collapse filters on mobile after search
            if (window.innerWidth <= 768) {
                this.filtersPanel.classList.add('collapsed');
            }
        }
    }

    /* ── Render table ──────────────────────────────────── */
    renderTable(data) {
        if (!data || data.length === 0) {
            this.tableContainer.classList.add('hide');
            this.emptyState.classList.remove('hide');
            this.emptyState.querySelector('p').textContent = 'No se encontraron registros para estos filtros.';
            this.recordCount.textContent = '0 registros';
            return;
        }

        this.tableContainer.classList.remove('hide');
        this.emptyState.classList.add('hide');
        this.recordCount.textContent = `${data.length} registros`;

        const cols = Object.keys(data[0]).filter(k => !k.startsWith('_'));

        // Head
        this.tableHeadRow.innerHTML = '';
        cols.forEach(col => {
            const th = document.createElement('th');
            th.textContent = col;
            this.tableHeadRow.appendChild(th);
        });

        // Body (use fragment for performance)
        const frag = document.createDocumentFragment();
        let sumMallas = 0;
        let sumYardas = 0;

        data.forEach(row => {
            const tr = document.createElement('tr');
            cols.forEach(col => {
                const td = document.createElement('td');
                const val = row[col];
                td.textContent = (val === null || val === undefined) ? '' : val;
                tr.appendChild(td);
            });
            frag.appendChild(tr);

            // Calculate totals using invisible _tipo fields
            let i = 1;
            while (row[`Cantidad Falla ${i}`] !== undefined) {
                const qty = parseFloat(row[`Cantidad Falla ${i}`]) || 0;
                const tipo = row[`_tipo_${i}`];
                if (tipo === 'MALLA') sumMallas += qty;
                else if (tipo === 'YARDA') sumYardas += qty;
                i++;
            }
        });
        this.tableBody.innerHTML = '';
        this.tableBody.appendChild(frag);

        // Update Summary if it exists
        if (this.summaryPanel) {
            this.summaryPanel.classList.remove('hide');
            this.totalMallasVal.textContent = sumMallas.toString();
            this.totalYardasVal.textContent = sumYardas.toFixed(2).replace(/\.00$/, '');
        }
    }

    /* ── Error display ─────────────────────────────────── */
    showError(msg) {
        this.tableContainer.classList.add('hide');
        if (this.summaryPanel) this.summaryPanel.classList.add('hide');
        this.emptyState.classList.remove('hide');
        this.emptyState.innerHTML = `
            <svg width="48" height="48" fill="none" stroke="#ef4444" stroke-width="1.5" viewBox="0 0 24 24">
                <path d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <p style="color:#ef4444">${msg}</p>`;
        this.recordCount.textContent = '0 registros';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const api = new ApiClient();
    new ReportUI(api);
});
