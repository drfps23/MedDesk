// ============================================================================
// MÓDULO 3 — mod_facturacion_caja.js (V1)
// Facturación, Caja, Tasa del Día, Copagos ARS y Recibo de Pago Oficial:
// - Nueva sección en el menú lateral: "💵 Facturación y Caja"
// - Tasa del día editable (RD$ / US$ / Bs.) + resumen rápido en Dashboard
// - Botón directo "💵 Cobrar" dentro del expediente de cada paciente
// - Plantilla oficial #16 "RECIBO DE PAGO" con logo, membrete y Firma/Sello
// - Cierre diario/mensual imprimible y exportación directa a Excel (.CSV)
// - Sincronización automática con Google Drive dentro de workspace.billing
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, Storage, Templates } = window.MedDeskApp;

  const CONCEPTS = [
    "Consulta Especializada",
    "Consulta de Control / Evolución",
    "Copago de Seguro / ARS",
    "Procedimiento / Infiltración",
    "Honorarios Quirúrgicos",
    "Informe / Certificado Médico"
  ];

  const METHODS = [
    "Efectivo",
    "Transferencia Bancaria",
    "Tarjeta (Débito / Crédito)",
    "Seguro / ARS",
    "Mixto"
  ];

  let activeReceiptTx = null;
  let billingFilters = {
    dateFrom: "",
    dateTo: "",
    status: "all",
    method: "all",
    query: ""
  };

  function ensureBillingData(ws) {
    if (!ws) return null;
    if (!ws.billing || typeof ws.billing !== "object") {
      ws.billing = {
        currency: "RD$",
        exchangeRate: 60.5,
        nextReceiptNo: 1,
        transactions: []
      };
    }
    if (!Array.isArray(ws.billing.transactions)) ws.billing.transactions = [];
    if (!ws.billing.currency) ws.billing.currency = "RD$";
    if (!ws.billing.exchangeRate || isNaN(ws.billing.exchangeRate)) ws.billing.exchangeRate = 60.5;
    if (!ws.billing.nextReceiptNo || ws.billing.nextReceiptNo < 1) {
      ws.billing.nextReceiptNo = ws.billing.transactions.length + 1;
    }
    return ws.billing;
  }

  function formatMoney(amount, currency) {
    const n = Number(amount) || 0;
    return `${currency || "RD$"} ${n.toLocaleString("es-DO", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function formatReceiptCode(num) {
    return "REC-" + String(num || 1).padStart(4, "0");
  }

  function getMonthRangeISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    return {
      first: `${y}-${m}-01`,
      last: `${y}-${m}-${String(lastDay).padStart(2, "0")}`
    };
  }

  function summarizeByCurrency(txList, fieldName) {
    const map = {};
    txList.forEach((tx) => {
      const cur = tx.currency || "RD$";
      const val = Number(tx[fieldName]) || 0;
      if (val > 0) map[cur] = (map[cur] || 0) + val;
    });
    const keys = Object.keys(map);
    if (!keys.length) {
      const ws = API.getWorkspace();
      const b = ensureBillingData(ws);
      return formatMoney(0, b ? b.currency : "RD$");
    }
    return keys.map((k) => formatMoney(map[k], k)).join(" • ");
  }

  // ==================== INYECCIÓN DE ESTILOS LIGEROS DEL MÓDULO ====================
  function injectBillingStyles() {
    if (document.getElementById("mod-billing-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-billing-styles";
    style.textContent = `
      .dash-finance-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
        background: #ffffff;
        border: 1px solid var(--border-color);
        border-left: 4px solid var(--doc-accent);
        border-radius: var(--radius-md);
        padding: 0.85rem 1.15rem;
        margin-bottom: 1.25rem;
        box-shadow: var(--shadow-sm);
      }
      .dash-finance-items {
        display: flex;
        align-items: center;
        gap: 1.35rem;
        flex-wrap: wrap;
        font-size: 0.85rem;
      }
      .dash-finance-metric span {
        display: block;
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--text-muted);
        font-weight: 600;
      }
      .dash-finance-metric strong {
        color: var(--doc-primary);
        font-size: 0.98rem;
      }
      .billing-rate-bar {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 0.9rem;
        flex-wrap: wrap;
        background: #ffffff;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 1rem 1.2rem;
        margin-bottom: 1.15rem;
      }
      .billing-rate-inputs {
        display: flex;
        align-items: flex-end;
        gap: 0.65rem;
        flex-wrap: wrap;
      }
      .billing-filter-bar {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 0.65rem;
        margin-bottom: 1rem;
      }
      .status-pill-paid {
        background: var(--success-bg);
        color: var(--success);
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.73rem;
        font-weight: 700;
        display: inline-block;
      }
      .status-pill-pending {
        background: var(--warning-bg);
        color: var(--warning);
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.73rem;
        font-weight: 700;
        display: inline-block;
      }
      .receipt-status-badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 99px;
        font-size: 0.76rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        border: 1.4px solid var(--doc-primary);
        color: var(--doc-primary);
      }
      @media (max-width: 960px) {
        .billing-filter-bar { grid-template-columns: repeat(2, 1fr); }
      }
      @media (max-width: 600px) {
        .billing-filter-bar { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== MODAL DE REGISTRO DE COBRO ====================
  function ensureBillingModal() {
    if (document.getElementById("modal-billing-tx")) return;
    const modal = document.createElement("div");
    modal.id = "modal-billing-tx";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <h4>💵 Registrar Cobro / Factura</h4>
          <button type="button" class="icon-btn" id="btn-close-billing-modal">&times;</button>
        </div>
        <form id="billing-tx-form" class="modal-body">
          <div class="form-row cols-2">
            <div class="form-group">
              <label for="tx-date">Fecha *</label>
              <input type="date" id="tx-date" required />
            </div>
            <div class="form-group">
              <label for="tx-receipt-no">Nº Recibo</label>
              <input type="text" id="tx-receipt-no" readonly style="background:#f1f5f9; font-weight:700;" />
            </div>
          </div>

          <div class="form-group">
            <label for="tx-patient-select">Paciente del expediente (opcional)</label>
            <select id="tx-patient-select">
              <option value="">— Escribir paciente manual —</option>
            </select>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="tx-patient-name">Nombre del paciente *</label>
              <input type="text" id="tx-patient-name" required placeholder="Nombre completo" />
            </div>
            <div class="form-group">
              <label for="tx-insurance">Seguro / ARS</label>
              <input type="text" id="tx-insurance" placeholder="Ej. Privado / ARS Humano / SENASA" />
            </div>
          </div>

          <div class="form-group">
            <label for="tx-concept">Concepto / Servicio *</label>
            <div class="quick-snippets" id="tx-concept-chips" style="margin-bottom:0.45rem;">
              ${CONCEPTS.map((c) => `<button type="button" class="snippet-chip" data-tx-concept="${c}">${c}</button>`).join("")}
            </div>
            <input type="text" id="tx-concept" required placeholder="Ej. Consulta Especializada" />
          </div>

          <div class="form-row cols-3">
            <div class="form-group">
              <label for="tx-currency">Moneda</label>
              <select id="tx-currency">
                <option value="RD$">RD$</option>
                <option value="US$">US$</option>
                <option value="Bs.">Bs.</option>
              </select>
            </div>
            <div class="form-group">
              <label for="tx-total">Monto Total *</label>
              <input type="number" step="0.01" min="0" id="tx-total" required placeholder="0.00" />
            </div>
            <div class="form-group">
              <label for="tx-ars-cover">Cubre Seguro / ARS</label>
              <input type="number" step="0.01" min="0" id="tx-ars-cover" value="0" placeholder="0.00" />
            </div>
          </div>

          <div class="form-row cols-3">
            <div class="form-group">
              <label for="tx-patient-paid">Paga Paciente (Copago)</label>
              <input type="number" step="0.01" min="0" id="tx-patient-paid" required placeholder="0.00" />
            </div>
            <div class="form-group">
              <label for="tx-method">Método de Pago</label>
              <select id="tx-method">
                ${METHODS.map((m) => `<option value="${m}">${m}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label for="tx-status">Estado</label>
              <select id="tx-status">
                <option value="Pagado">Pagado</option>
                <option value="Pendiente">Pendiente por cobrar</option>
              </select>
            </div>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="tx-ref">Nº Transferencia / Autorización ARS</label>
              <input type="text" id="tx-ref" placeholder="Opcional" />
            </div>
            <div class="form-group">
              <label for="tx-notes">Observación</label>
              <input type="text" id="tx-notes" placeholder="Opcional" />
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="btn-cancel-billing-modal">Cancelar</button>
            <button type="submit" data-after-tx="save" class="btn btn-primary">💾 Guardar Cobro</button>
            <button type="submit" data-after-tx="receipt" class="btn btn-accent">🖨️ Guardar e Imprimir Recibo</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    let txSubmitAction = "save";
    modal.querySelectorAll("button[type='submit']").forEach((b) => {
      b.addEventListener("click", () => { txSubmitAction = b.dataset.afterTx || "save"; });
    });

    const closeFn = () => API.closeModal("modal-billing-tx");
    document.getElementById("btn-close-billing-modal").addEventListener("click", closeFn);
    document.getElementById("btn-cancel-billing-modal").addEventListener("click", closeFn);

    modal.querySelectorAll("[data-tx-concept]").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.getElementById("tx-concept").value = chip.dataset.txConcept;
      });
    });

    // Cálculo automático de copago/monto que paga el paciente
    const recalcPatientPaid = () => {
      const tot = parseFloat(document.getElementById("tx-total").value) || 0;
      const ars = parseFloat(document.getElementById("tx-ars-cover").value) || 0;
      document.getElementById("tx-patient-paid").value = Math.max(0, tot - ars).toFixed(2);
    };
    document.getElementById("tx-total").addEventListener("input", recalcPatientPaid);
    document.getElementById("tx-ars-cover").addEventListener("input", recalcPatientPaid);

    document.getElementById("tx-patient-select").addEventListener("change", (e) => {
      const ws = API.getWorkspace();
      const pat = ws && ws.patients.find((p) => p.id === e.target.value);
      if (pat) {
        document.getElementById("tx-patient-name").value = pat.name || "";
        document.getElementById("tx-insurance").value = pat.insurance || "Privado";
      }
    });

    document.getElementById("billing-tx-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const ws = API.getWorkspace();
      const b = ensureBillingData(ws);
      const pid = document.getElementById("tx-patient-select").value || "";
      const pat = ws.patients.find((p) => p.id === pid) || null;

      const tx = {
        id: "tx_" + Date.now(),
        receiptNo: formatReceiptCode(b.nextReceiptNo),
        date: document.getElementById("tx-date").value || Storage.getTodayISO(),
        patientId: pid,
        patientName: document.getElementById("tx-patient-name").value.trim(),
        patientCedula: pat ? (pat.cedula || "") : "",
        insuranceName: document.getElementById("tx-insurance").value.trim() || "Privado",
        concept: document.getElementById("tx-concept").value.trim(),
        currency: document.getElementById("tx-currency").value || b.currency,
        rateUsed: Number(b.exchangeRate) || 60.5,
        totalAmount: parseFloat(document.getElementById("tx-total").value) || 0,
        insuranceCovered: parseFloat(document.getElementById("tx-ars-cover").value) || 0,
        patientPaid: parseFloat(document.getElementById("tx-patient-paid").value) || 0,
        method: document.getElementById("tx-method").value,
        status: document.getElementById("tx-status").value,
        reference: document.getElementById("tx-ref").value.trim(),
        notes: document.getElementById("tx-notes").value.trim(),
        createdAt: new Date().toISOString()
      };

      b.nextReceiptNo += 1;
      b.transactions.unshift(tx);
      API.saveAndRefresh();
      closeFn();
      refreshDashboardFinanceBar();

      const billingSec = document.getElementById("view-billing");
      if (billingSec && billingSec.classList.contains("active")) {
        renderBillingView(billingSec);
      }

      API.showToast(`Cobro ${tx.receiptNo} registrado (${formatMoney(tx.patientPaid, tx.currency)}).`);

      if (txSubmitAction === "receipt") {
        openOfficialReceipt(tx, true);
      }
    });
  }

  function openNewTxModal(prefillPatient) {
    ensureBillingModal();
    const ws = API.getWorkspace();
    const b = ensureBillingData(ws);
    if (!b) return;

    document.getElementById("billing-tx-form").reset();
    document.getElementById("tx-date").value = Storage.getTodayISO();
    document.getElementById("tx-receipt-no").value = formatReceiptCode(b.nextReceiptNo);
    document.getElementById("tx-currency").value = b.currency || "RD$";
    document.getElementById("tx-ars-cover").value = "0";
    document.getElementById("tx-concept").value = "Consulta Especializada";

    const sel = document.getElementById("tx-patient-select");
    sel.innerHTML = `<option value="">— Escribir paciente manual —</option>`;
    ws.patients.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.cedula || "Sin ID"})`;
      sel.appendChild(opt);
    });

    if (prefillPatient) {
      sel.value = prefillPatient.id;
      document.getElementById("tx-patient-name").value = prefillPatient.name || "";
      document.getElementById("tx-insurance").value = prefillPatient.insurance || "Privado";
    } else {
      document.getElementById("tx-insurance").value = "Privado";
    }

    API.openModal("modal-billing-tx");
  }

  // ==================== PLANTILLA #16: RECIBO DE PAGO OFICIAL ====================
  API.registerTemplate(
    "recibo_pago",
    {
      num: "16",
      shortLabel: "Recibo Pago",
      icon: "🧾",
      pillTitle: "RECIBO DE PAGO",
      secondField: "cedula",
      bodyLabel: "Notas o detalle adicional del recibo (opcional)",
      sectionHeading: "",
      isStructured: true,
      checks: null,
      extraRule: false,
      snippets: [
        { label: "Recibido conforme", text: "Recibido conforme por servicios médicos prestados. Gracias por su confianza." }
      ],
      customBodyRenderer(docData, profile, helpers) {
        const ws = API.getWorkspace();
        const b = ensureBillingData(ws);
        const tx = activeReceiptTx || {
          receiptNo: formatReceiptCode(b ? b.nextReceiptNo : 1),
          concept: "Consulta Médica Especializada",
          insuranceName: "Privado",
          currency: b ? b.currency : "RD$",
          totalAmount: 0,
          insuranceCovered: 0,
          patientPaid: 0,
          method: "Efectivo",
          status: "Pagado",
          reference: ""
        };

        const cur = tx.currency || "RD$";
        const arsRow =
          Number(tx.insuranceCovered) > 0
            ? `<tr><td>Cobertura Seguro / ARS (${helpers.escapeHtml(tx.insuranceName || "ARS")})</td><td class="num">- ${helpers.escapeHtml(formatMoney(tx.insuranceCovered, cur))}</td></tr>`
            : "";

        const refLine = tx.reference ? ` • <strong>Ref./Autorización:</strong> ${helpers.escapeHtml(tx.reference)}` : "";

        const block = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px; flex-wrap:wrap;">
            <div style="font-size:0.92rem;"><strong>Comprobante Nº:</strong> ${helpers.escapeHtml(tx.receiptNo)}</div>
            <span class="receipt-status-badge">${helpers.escapeHtml(tx.status || "Pagado")}</span>
          </div>

          <table class="sheet-budget-table">
            <thead>
              <tr>
                <th>Concepto / Servicio Médico</th>
                <th class="num">Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>${helpers.escapeHtml(tx.concept || "Servicios Médicos")}</strong>
                  <div style="font-size:0.8rem; color:#475569; margin-top:2px;">Seguro / Cobertura: ${helpers.escapeHtml(tx.insuranceName || "Privado")}</div>
                </td>
                <td class="num">${helpers.escapeHtml(formatMoney(tx.totalAmount, cur))}</td>
              </tr>
              ${arsRow}
              <tr class="total-row">
                <td>MONTO RECIBIDO DEL PACIENTE</td>
                <td class="num">${helpers.escapeHtml(formatMoney(tx.patientPaid, cur))}</td>
              </tr>
            </tbody>
          </table>

          <div style="font-size:0.86rem; color:#1e293b; margin-top:6px; line-height:1.6;">
            <strong>Método de pago:</strong> ${helpers.escapeHtml(tx.method || "Efectivo")}${refLine}
          </div>
        `;

        const extra = docData.body
          ? `<div style="margin-top:12px; font-size:0.86rem;">${helpers.formatBodyWithBoldHeadings(docData.body, true)}</div>`
          : "";

        return block + extra;
      }
    },
    function renderReceiptPanel(panel, ctx) {
      const ws = ctx.getWorkspace();
      const b = ensureBillingData(ws);
      const txs = b ? b.transactions.slice(0, 30) : [];
      panel.innerHTML = `
        <span class="rx-builder-title">🧾 Seleccionar Cobro Registrado para Recibo</span>
        <div class="form-group" style="margin-bottom:0.5rem;">
          <select id="mod-receipt-tx-select">
            <option value="">— Selecciona un cobro registrado —</option>
            ${txs
              .map(
                (t) =>
                  `<option value="${t.id}" ${activeReceiptTx && activeReceiptTx.id === t.id ? "selected" : ""}>${t.receiptNo} — ${API.escapeHtml(t.patientName)} (${formatMoney(t.patientPaid, t.currency)})</option>`
              )
              .join("")}
          </select>
        </div>
        <button type="button" id="mod-receipt-goto-billing" class="btn btn-sm btn-outline btn-block">💵 Ir a Facturación y Caja</button>
      `;

      document.getElementById("mod-receipt-tx-select").addEventListener("change", (e) => {
        const found = txs.find((t) => t.id === e.target.value);
        if (found) openOfficialReceipt(found, false);
      });
      document.getElementById("mod-receipt-goto-billing").addEventListener("click", () => API.navigateTo("billing"));
    }
  );

  function openOfficialReceipt(tx, autoPrint) {
    activeReceiptTx = tx;
    const ws = API.getWorkspace();
    const pat = tx.patientId ? ws.patients.find((p) => p.id === tx.patientId) : null;

    API.navigateTo("documents");
    const typeSel = document.getElementById("doc-type-select");
    typeSel.value = "recibo_pago";
    const tplBtn = document.querySelector('#template-selector-strip [data-select-tpl="recibo_pago"]');
    if (tplBtn) tplBtn.click();

    setTimeout(() => {
      if (pat) document.getElementById("doc-patient-select").value = pat.id;
      document.getElementById("doc-patient-name").value = tx.patientName || (pat ? pat.name : "");
      document.getElementById("doc-patient-id").value = tx.patientCedula || (pat ? pat.cedula : "");
      document.getElementById("doc-date").value = tx.date || Storage.getTodayISO();
      const age = pat ? API.calculateAge(pat.dob) : "";
      document.getElementById("doc-age").value = age !== "" ? `${age} años` : "";
      document.getElementById("doc-body-text").value = tx.notes || "Recibido conforme por servicios médicos prestados.";
      API.renderDocumentPreview();
      if (autoPrint) setTimeout(() => window.print(), 250);
    }, 30);
  }

  // ==================== EXPORTACIÓN EXCEL (.CSV) Y CIERRE IMPRIMIBLE ====================
  function getFilteredTransactions(billing) {
    const q = (billingFilters.query || "").trim().toLowerCase();
    return (billing.transactions || []).filter((tx) => {
      if (billingFilters.dateFrom && tx.date < billingFilters.dateFrom) return false;
      if (billingFilters.dateTo && tx.date > billingFilters.dateTo) return false;
      if (billingFilters.status !== "all" && tx.status !== billingFilters.status) return false;
      if (billingFilters.method !== "all" && tx.method !== billingFilters.method) return false;
      if (q) {
        const hay = `${tx.receiptNo} ${tx.patientName} ${tx.concept} ${tx.insuranceName} ${tx.reference}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function exportBillingCSV(txList) {
    if (!txList.length) {
      API.showToast("No hay movimientos en el filtro actual para exportar.");
      return;
    }
    const headers = [
      "Recibo", "Fecha", "Paciente", "Cedula", "Concepto", "Seguro_ARS",
      "Moneda", "Monto_Total", "Cobertura_ARS", "Pagado_Paciente",
      "Metodo_Pago", "Estado", "Referencia", "Observaciones"
    ];
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = txList.map((t) =>
      [
        t.receiptNo, t.date, t.patientName, t.patientCedula, t.concept, t.insuranceName,
        t.currency, t.totalAmount, t.insuranceCovered, t.patientPaid,
        t.method, t.status, t.reference, t.notes
      ].map(esc).join(",")
    );
    const csvContent = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MedDesk_Caja_${Storage.getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    API.showToast(`Excel (.CSV) exportado con ${txList.length} registro(s).`);
  }

  function printCashClosingReport(txList, billing, profile) {
    const win = window.open("", "_blank");
    if (!win) {
      API.showToast("Permite las ventanas emergentes para imprimir el cierre de caja.");
      return;
    }
    const paidList = txList.filter((t) => t.status === "Pagado");
    const pendList = txList.filter((t) => t.status === "Pendiente");
    const periodLabel =
      billingFilters.dateFrom || billingFilters.dateTo
        ? `${billingFilters.dateFrom ? Templates.formatDateDisplay(billingFilters.dateFrom) : "Inicio"} — ${billingFilters.dateTo ? Templates.formatDateDisplay(billingFilters.dateTo) : "Hoy"}`
        : "Todos los registros";

    const rowsHtml = txList
      .map(
        (t) => `
      <tr>
        <td>${API.escapeHtml(t.receiptNo)}</td>
        <td>${Templates.formatDateDisplay(t.date)}</td>
        <td>${API.escapeHtml(t.patientName)}</td>
        <td>${API.escapeHtml(t.concept)}</td>
        <td>${API.escapeHtml(t.insuranceName || "Privado")}</td>
        <td>${API.escapeHtml(t.method)}</td>
        <td>${API.escapeHtml(t.status)}</td>
        <td style="text-align:right;font-weight:700;">${API.escapeHtml(formatMoney(t.patientPaid, t.currency))}</td>
      </tr>`
      )
      .join("");

    win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
      <title>Cierre de Caja — ${API.escapeHtml(profile.doctorName)}</title>
      <style>
        body { font-family: Arial, sans-serif; color: #0f172a; padding: 24px; font-size: 12px; }
        .hdr { border-bottom: 3px solid ${profile.primaryColor || "#0c2951"}; padding-bottom: 10px; margin-bottom: 14px; display:flex; justify-content:space-between; align-items:center; }
        h2 { margin: 0; color: ${profile.primaryColor || "#0c2951"}; }
        .summary { display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; margin-bottom:14px; }
        .box { border:1px solid #cbd5e1; border-radius:6px; padding:10px; background:#f8fafc; }
        .box small { display:block; color:#64748b; text-transform:uppercase; font-size:10px; }
        .box strong { font-size:14px; color:${profile.primaryColor || "#0c2951"}; }
        table { width:100%; border-collapse:collapse; font-size:11px; }
        th { background:${profile.primaryColor || "#0c2951"}; color:#fff; padding:6px 8px; text-align:left; }
        td { padding:6px 8px; border-bottom:1px solid #e2e8f0; }
        @media print { .no-print { display:none; } }
      </style></head><body>
      <div class="no-print" style="margin-bottom:12px;text-align:right;">
        <button onclick="window.print()" style="padding:8px 16px;background:${profile.primaryColor || "#0c2951"};color:#fff;border:none;border-radius:5px;cursor:pointer;">🖨️ Imprimir / Guardar PDF</button>
      </div>
      <div class="hdr">
        <div>
          <h2>${API.escapeHtml(profile.doctorName)}</h2>
          <div>Cierre de Caja y Relación de Facturación • Período: ${API.escapeHtml(periodLabel)}</div>
        </div>
        <div style="text-align:right;font-size:11px;">
          <div>Emitido: ${Templates.formatDateDisplay(Storage.getTodayISO())}</div>
          <div>Tasa ref.: 1 US$ = ${billing.exchangeRate} ${API.escapeHtml(billing.currency)}</div>
        </div>
      </div>
      <div class="summary">
        <div class="box"><small>Cobrado (Pacientes)</small><strong>${API.escapeHtml(summarizeByCurrency(paidList, "patientPaid"))}</strong></div>
        <div class="box"><small>Facturado a Seguros / ARS</small><strong>${API.escapeHtml(summarizeByCurrency(txList, "insuranceCovered"))}</strong></div>
        <div class="box"><small>Pendiente por Cobrar</small><strong>${API.escapeHtml(summarizeByCurrency(pendList, "patientPaid"))}</strong></div>
      </div>
      <table>
        <thead><tr><th>Recibo</th><th>Fecha</th><th>Paciente</th><th>Concepto</th><th>ARS</th><th>Método</th><th>Estado</th><th style="text-align:right;">Pagado</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center;">Sin movimientos</td></tr>'}</tbody>
      </table>
    </body></html>`);
    win.document.close();
  }

  // ==================== VISTA PRINCIPAL: FACTURACIÓN Y CAJA ====================
  function renderBillingView(sectionEl) {
    const ws = API.getWorkspace();
    const b = ensureBillingData(ws);
    if (!b || !sectionEl) return;

    const today = Storage.getTodayISO();
    const month = getMonthRangeISO();

    const paidToday = b.transactions.filter((t) => t.date === today && t.status === "Pagado");
    const paidMonth = b.transactions.filter((t) => t.date >= month.first && t.date <= month.last && t.status === "Pagado");
    const arsMonth = b.transactions.filter((t) => t.date >= month.first && t.date <= month.last && Number(t.insuranceCovered) > 0);
    const pendingAll = b.transactions.filter((t) => t.status === "Pendiente");

    const filtered = getFilteredTransactions(b);

    sectionEl.innerHTML = `
      <div class="billing-rate-bar">
        <div class="billing-rate-inputs">
          <div>
            <label style="font-size:0.75rem;font-weight:600;display:block;margin-bottom:3px;">Moneda Principal</label>
            <select id="bill-main-currency" style="width:130px;">
              <option value="RD$" ${b.currency === "RD$" ? "selected" : ""}>RD$ (Pesos)</option>
              <option value="US$" ${b.currency === "US$" ? "selected" : ""}>US$ (Dólares)</option>
              <option value="Bs." ${b.currency === "Bs." ? "selected" : ""}>Bs. (Bolívares)</option>
            </select>
          </div>
          <div>
            <label style="font-size:0.75rem;font-weight:600;display:block;margin-bottom:3px;">Tasa del Día (1 US$ =)</label>
            <input type="number" step="0.01" min="0.01" id="bill-exchange-rate" value="${b.exchangeRate}" style="width:135px;" />
          </div>
          <button type="button" id="btn-save-rate" class="btn btn-outline btn-sm">💾 Actualizar Tasa</button>
        </div>

        <div class="toolbar-inline">
          <button type="button" id="btn-bill-export-csv" class="btn btn-outline btn-sm">📊 Exportar Excel (.CSV)</button>
          <button type="button" id="btn-bill-print-closing" class="btn btn-outline btn-sm">🖨️ Cierre de Caja</button>
          <button type="button" id="btn-bill-new-tx" class="btn btn-primary btn-sm">+ Registrar Cobro</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-teal">
          <div class="kpi-info">
            <span class="kpi-label">COBRADO HOY (${paidToday.length})</span>
            <strong class="kpi-value" style="font-size:1.3rem;">${API.escapeHtml(summarizeByCurrency(paidToday, "patientPaid"))}</strong>
            <span class="kpi-link">Ingresos efectivos del día</span>
          </div>
          <div class="kpi-icon">💵</div>
        </div>
        <div class="kpi-card kpi-primary">
          <div class="kpi-info">
            <span class="kpi-label">COBRADO ESTE MES (${paidMonth.length})</span>
            <strong class="kpi-value" style="font-size:1.3rem;">${API.escapeHtml(summarizeByCurrency(paidMonth, "patientPaid"))}</strong>
            <span class="kpi-link">Mes en curso</span>
          </div>
          <div class="kpi-icon">📈</div>
        </div>
        <div class="kpi-card kpi-gold">
          <div class="kpi-info">
            <span class="kpi-label">COBERTURA ARS DEL MES (${arsMonth.length})</span>
            <strong class="kpi-value" style="font-size:1.3rem;">${API.escapeHtml(summarizeByCurrency(arsMonth, "insuranceCovered"))}</strong>
            <span class="kpi-link">Facturado a aseguradoras</span>
          </div>
          <div class="kpi-icon">🏥</div>
        </div>
        <div class="kpi-card kpi-dark">
          <div class="kpi-info">
            <span class="kpi-label">PENDIENTES POR COBRAR (${pendingAll.length})</span>
            <strong class="kpi-value" style="font-size:1.3rem;">${API.escapeHtml(summarizeByCurrency(pendingAll, "patientPaid"))}</strong>
            <span class="kpi-link">Cuentas abiertas</span>
          </div>
          <div class="kpi-icon">⏳</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header wrap">
          <div>
            <h4>Movimientos de Caja y Facturación (${filtered.length})</h4>
            <p class="card-subtitle">Todos los pagos se sincronizan automáticamente en tu Google Drive.</p>
          </div>
          <div class="toolbar-inline">
            <button type="button" id="btn-bill-filter-today" class="btn btn-xs btn-outline">Hoy</button>
            <button type="button" id="btn-bill-filter-month" class="btn btn-xs btn-outline">Este Mes</button>
            <button type="button" id="btn-bill-filter-clear" class="btn btn-xs btn-outline">Ver Todo</button>
          </div>
        </div>

        <div class="billing-filter-bar">
          <input type="date" id="bf-from" value="${billingFilters.dateFrom}" title="Desde fecha" />
          <input type="date" id="bf-to" value="${billingFilters.dateTo}" title="Hasta fecha" />
          <select id="bf-status">
            <option value="all" ${billingFilters.status === "all" ? "selected" : ""}>Estado: Todos</option>
            <option value="Pagado" ${billingFilters.status === "Pagado" ? "selected" : ""}>Pagados</option>
            <option value="Pendiente" ${billingFilters.status === "Pendiente" ? "selected" : ""}>Pendientes</option>
          </select>
          <select id="bf-method">
            <option value="all" ${billingFilters.method === "all" ? "selected" : ""}>Método: Todos</option>
            ${METHODS.map((m) => `<option value="${m}" ${billingFilters.method === m ? "selected" : ""}>${m}</option>`).join("")}
          </select>
          <input type="text" id="bf-query" value="${API.escapeHtml(billingFilters.query)}" placeholder="Buscar paciente, recibo o concepto..." />
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Recibo</th>
                <th>Fecha</th>
                <th>Paciente</th>
                <th>Concepto / ARS</th>
                <th>Pagado / Total</th>
                <th>Método</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered
                      .map((tx) => {
                        const arsSub =
                          Number(tx.insuranceCovered) > 0
                            ? `<br><small style="color:var(--text-muted);">ARS: ${API.escapeHtml(formatMoney(tx.insuranceCovered, tx.currency))} • Total: ${API.escapeHtml(formatMoney(tx.totalAmount, tx.currency))}</small>`
                            : "";
                        return `
                          <tr>
                            <td><strong>${API.escapeHtml(tx.receiptNo)}</strong></td>
                            <td>${Templates.formatDateDisplay(tx.date)}</td>
                            <td><strong>${API.escapeHtml(tx.patientName)}</strong></td>
                            <td>${API.escapeHtml(tx.concept)}<br><small style="color:var(--text-muted);">${API.escapeHtml(tx.insuranceName || "Privado")}</small></td>
                            <td><strong>${API.escapeHtml(formatMoney(tx.patientPaid, tx.currency))}</strong>${arsSub}</td>
                            <td>${API.escapeHtml(tx.method)}</td>
                            <td><span class="${tx.status === "Pagado" ? "status-pill-paid" : "status-pill-pending"}">${API.escapeHtml(tx.status)}</span></td>
                            <td>
                              <div class="toolbar-inline">
                                ${tx.status === "Pendiente" ? `<button type="button" class="btn btn-xs btn-success" data-bill-mark-paid="${tx.id}">✓ Cobrar</button>` : ""}
                                <button type="button" class="btn btn-xs btn-primary" data-bill-receipt="${tx.id}">🖨️ Recibo</button>
                                <button type="button" class="btn btn-xs btn-danger-outline" data-bill-del="${tx.id}" title="Eliminar">✕</button>
                              </div>
                            </td>
                          </tr>`;
                      })
                      .join("")
                  : `<tr><td colspan="8" class="empty-state">Aún no hay cobros registrados en este filtro. Pulsa "+ Registrar Cobro" para crear el primero.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Eventos de la vista de Facturación
    document.getElementById("btn-save-rate").addEventListener("click", () => {
      b.currency = document.getElementById("bill-main-currency").value;
      b.exchangeRate = parseFloat(document.getElementById("bill-exchange-rate").value) || 60.5;
      API.saveAndRefresh();
      refreshDashboardFinanceBar();
      API.showToast(`Moneda (${b.currency}) y tasa del día (${b.exchangeRate}) actualizadas.`);
    });

    document.getElementById("btn-bill-new-tx").addEventListener("click", () => openNewTxModal(null));
    document.getElementById("btn-bill-export-csv").addEventListener("click", () => exportBillingCSV(filtered));
    document.getElementById("btn-bill-print-closing").addEventListener("click", () => printCashClosingReport(filtered, b, ws.profile));

    document.getElementById("btn-bill-filter-today").addEventListener("click", () => {
      billingFilters.dateFrom = today;
      billingFilters.dateTo = today;
      renderBillingView(sectionEl);
    });
    document.getElementById("btn-bill-filter-month").addEventListener("click", () => {
      billingFilters.dateFrom = month.first;
      billingFilters.dateTo = month.last;
      renderBillingView(sectionEl);
    });
    document.getElementById("btn-bill-filter-clear").addEventListener("click", () => {
      billingFilters = { dateFrom: "", dateTo: "", status: "all", method: "all", query: "" };
      renderBillingView(sectionEl);
    });

    const onFilterChange = () => {
      billingFilters.dateFrom = document.getElementById("bf-from").value;
      billingFilters.dateTo = document.getElementById("bf-to").value;
      billingFilters.status = document.getElementById("bf-status").value;
      billingFilters.method = document.getElementById("bf-method").value;
      billingFilters.query = document.getElementById("bf-query").value;
      renderBillingView(sectionEl);
    };
    ["bf-from", "bf-to", "bf-status", "bf-method"].forEach((id) => {
      document.getElementById(id).addEventListener("change", onFilterChange);
    });
    document.getElementById("bf-query").addEventListener("change", onFilterChange);

    sectionEl.querySelectorAll("[data-bill-mark-paid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tx = b.transactions.find((t) => t.id === btn.dataset.billMarkPaid);
        if (!tx) return;
        tx.status = "Pagado";
        API.saveAndRefresh();
        refreshDashboardFinanceBar();
        renderBillingView(sectionEl);
        API.showToast(`Recibo ${tx.receiptNo} marcado como Pagado.`);
      });
    });

    sectionEl.querySelectorAll("[data-bill-receipt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tx = b.transactions.find((t) => t.id === btn.dataset.billReceipt);
        if (tx) openOfficialReceipt(tx, false);
      });
    });

    sectionEl.querySelectorAll("[data-bill-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tx = b.transactions.find((t) => t.id === btn.dataset.billDel);
        if (!tx || !confirm(`¿Eliminar el registro ${tx.receiptNo} de ${tx.patientName}?`)) return;
        b.transactions = b.transactions.filter((t) => t.id !== tx.id);
        API.saveAndRefresh();
        refreshDashboardFinanceBar();
        renderBillingView(sectionEl);
        API.showToast("Movimiento eliminado de caja.");
      });
    });
  }

  // ==================== BARRA FINANCIERA EN DASHBOARD + BOTÓN EN EXPEDIENTE ====================
  function refreshDashboardFinanceBar() {
    const ws = API.getWorkspace();
    const b = ensureBillingData(ws);
    const dash = document.getElementById("view-dashboard");
    if (!b || !dash) return;

    let bar = document.getElementById("dash-finance-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "dash-finance-bar";
      bar.className = "dash-finance-bar";
      const kpiGrid = dash.querySelector(".kpi-grid");
      if (kpiGrid && kpiGrid.nextSibling) {
        dash.insertBefore(bar, kpiGrid.nextSibling);
      } else {
        dash.appendChild(bar);
      }
    }

    const today = Storage.getTodayISO();
    const paidToday = b.transactions.filter((t) => t.date === today && t.status === "Pagado");
    const pendingAll = b.transactions.filter((t) => t.status === "Pendiente");

    bar.innerHTML = `
      <div class="dash-finance-items">
        <div class="dash-finance-metric">
          <span>Caja de Hoy</span>
          <strong>${API.escapeHtml(summarizeByCurrency(paidToday, "patientPaid"))}</strong>
        </div>
        <div class="dash-finance-metric">
          <span>Pendientes</span>
          <strong>${pendingAll.length} (${API.escapeHtml(summarizeByCurrency(pendingAll, "patientPaid"))})</strong>
        </div>
        <div class="dash-finance-metric">
          <span>Tasa del Día</span>
          <strong>1 US$ = ${b.exchangeRate} ${API.escapeHtml(b.currency)}</strong>
        </div>
      </div>
      <div class="toolbar-inline">
        <button type="button" class="btn btn-sm btn-accent" id="btn-dash-quick-charge">+ Cobrar Consulta</button>
        <button type="button" class="btn btn-sm btn-outline" id="btn-dash-goto-billing">💵 Abrir Facturación →</button>
      </div>
    `;

    document.getElementById("btn-dash-quick-charge").addEventListener("click", () => openNewTxModal(null));
    document.getElementById("btn-dash-goto-billing").addEventListener("click", () => API.navigateTo("billing"));
  }

  // Botón directo "💵 Cobrar" en la cabecera del expediente de cada paciente
  API.onPatientChartOpen(function (pat) {
    const toolbar = document.querySelector("#patient-chart-panel .chart-topbar .toolbar-inline");
    if (!toolbar) return;
    let btn = document.getElementById("btn-chart-quick-charge");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-chart-quick-charge";
      btn.className = "btn btn-accent btn-sm";
      btn.textContent = "💵 Cobrar";
      toolbar.insertBefore(btn, toolbar.firstChild);
    }
    btn.onclick = () => openNewTxModal(pat);
  });

  // Registrar la vista en el Sidebar justo debajo de Inicio y Agenda (estilo VIP Médicos)
  API.registerView({
    id: "billing",
    navLabel: "Facturación y Caja",
    navIcon: "💵",
    title: "Facturación, Caja y Ventas",
    insertBefore: "patients",
    onRender: renderBillingView
  });

  API.onAppLaunch(function (ws) {
    injectBillingStyles();
    ensureBillingData(ws);
    refreshDashboardFinanceBar();
  });
})();
