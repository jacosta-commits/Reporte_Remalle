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
        this.filtersPanel = document.getElementById('filtersPanel');
        this.toggleBtn = document.getElementById('toggleFilters');
        this.btnClear = document.getElementById('btnClear');
        this.btnExport = document.getElementById('btnExportExcel');
        this.summaryPanel = document.getElementById('summaryPanel');
        this.totalMallasEl = document.getElementById('totalMallas');
        this.totalYardasEl = document.getElementById('totalYardas');

        this.initDatePickers();
        this.loadFilters();
        this.initEvents();
    }

    /* ── DatePickers Configuration ─────────────────────── */
    initDatePickers() {
        const fpConfig = {
            dateFormat: "Y-m-d", // Value sent to API
            altInput: true,
            altFormat: "d/m/Y", // Value shown to user
            locale: "es",
            allowInput: true,
            theme: "dark"
        };

        this.dpDesde = flatpickr("#fechaDesde", fpConfig);
        this.dpHasta = flatpickr("#fechaHasta", fpConfig);
    }

    /* ── Set default dates ─────────────────────────────── */
    setDefaultDates() {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');

        const todayStr = `${yyyy}-${mm}-${dd}`;

        this.dpDesde.setDate(todayStr);
        this.dpHasta.setDate(todayStr);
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
            this.btnExport.classList.add('hide');
            if (this.summaryPanel) this.summaryPanel.classList.add('hide');
            this.emptyState.classList.remove('hide');
            this.emptyState.innerHTML = `
                <svg width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                    <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <p>Aplica los filtros para generar el reporte.</p>`;
            this.recordCount.textContent = '0 registros';
        });

        this.btnExport.addEventListener('click', () => {
            this.exportToExcel();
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
                    // Make sure Flatpickr is synced with the loaded string values
                    if (filters.FecDesde) this.dpDesde.setDate(filters.FecDesde);
                    if (filters.FecHasta) this.dpHasta.setDate(filters.FecHasta);

                    this.handleSearch();
                    return;
                }
            }
        } catch (e) {
            console.error('Error loading filters from session:', e);
        }

        // Fallback to default
        this.setDefaultDates();
        this.handleSearch();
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
            this.btnExport.classList.add('hide');
            if (this.summaryPanel) this.summaryPanel.classList.add('hide');
            this.emptyState.classList.remove('hide');
            this.emptyState.innerHTML = `
                <svg width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
                    <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <p>No se encontraron registros para estos filtros.</p>`;
            this.recordCount.textContent = '0 registros';
            return;
        }

        this.tableContainer.classList.remove('hide');
        this.btnExport.classList.remove('hide');
        this.emptyState.classList.add('hide');
        this.recordCount.textContent = `${data.length} registros`;

        // Calculate global totals
        let sumMallas = 0;
        let sumYardas = 0;

        data.forEach(row => {
            sumMallas += Number(row['Suma Mallas']) || 0;
            sumYardas += Number(row['Suma Yardas']) || 0;
        });

        if (this.summaryPanel && this.totalMallasEl && this.totalYardasEl) {
            this.summaryPanel.classList.remove('hide');
            this.totalMallasEl.textContent = sumMallas;
            this.totalYardasEl.textContent = sumYardas;
        }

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

        data.forEach(row => {
            const tr = document.createElement('tr');
            cols.forEach(col => {
                const td = document.createElement('td');
                const val = row[col];
                td.textContent = (val === null || val === undefined) ? '' : val;
                tr.appendChild(td);
            });
            frag.appendChild(tr);
        });
        this.tableBody.innerHTML = '';
        this.tableBody.appendChild(frag);
    }

    /* ── Excel Export ──────────────────────────────────── */
    exportToExcel() {
        if (typeof XLSX === 'undefined') {
            alert("La librería de exportación aún no ha cargado. Por favor, intente de nuevo en unos segundos.");
            return;
        }

        try {
            const table = document.getElementById("resultsTable");
            const wb = XLSX.utils.table_to_book(table, { sheet: "Remalle" });
            XLSX.writeFile(wb, "Reporte_Remalle.xlsx");
        } catch (e) {
            console.error("Error exporting to Excel:", e);
            alert("Hubo un error al exportar a Excel.");
        }
    }

    /* ── Error display ─────────────────────────────────── */
    showError(msg) {
        this.tableContainer.classList.add('hide');
        this.btnExport.classList.add('hide');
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
