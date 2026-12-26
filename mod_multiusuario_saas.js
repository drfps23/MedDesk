// ============================================================================
// MÓDULO 8 — mod_multiusuario_saas.js (V1)
// Múltiples Consultorios/Sedes, Modo Recepción (PIN) y Panel Comercial SaaS:
// - Nueva sección en el menú lateral: "🏢 Sedes y Equipo"
// - Múltiples Consultorios/Sedes: selector rápido en la barra superior que
//   actualiza automáticamente ciudad, teléfono, dirección de WhatsApp y pie
//   de página de toda tu papelería médica en 1 clic
// - Modo Recepción / Secretaria protegido por PIN del médico: permite gestionar
//   Agenda, WhatsApp, Facturación/Caja y registro de pacientes bloqueando el
//   acceso a Historias Clínicas, Evoluciones, Recetas y Configuración
// - Base Comercial SaaS y Licencias: verificación de llaves por correo/fecha,
//   soporte opcional de validación remota y Panel de Administrador (exclusivo
//   para la cuenta propietaria) con generador de licencias y exportación CSV
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, CONFIG, Storage, Templates } = window.MedDeskApp;

  const RECEPTION_SESSION_KEY = "meddesk_reception_mode_v1";
  const LICENSE_SALT = "MDK-SAAS-2026-DRFP-SIG";

  let activeMultiTab = "clinics"; // "clinics" | "reception" | "license" | "admin"
  let editingClinicId = null;
  let editingClientId = null;

  // ==================== 1. ESTADO Y UTILIDADES ====================
  function simpleHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).toUpperCase();
  }

  function hashPin(pin) {
    return simpleHash("PIN::" + String(pin || "").trim() + "::" + LICENSE_SALT);
  }

  function generateLicenseKey(email, planCode, expiryISO) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPlan = String(planCode || "PRO").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const cleanDate = String(expiryISO || "2027-12-31").replace(/-/g, "");
    const sig = simpleHash(`${cleanEmail}|${cleanPlan}|${cleanDate}|${LICENSE_SALT}`).slice(0, 6);
    return `MDK-${cleanPlan}-${cleanDate}-${sig}`;
  }

  function validateLicenseKey(key, email) {
    const parts = String(key || "").trim().toUpperCase().split("-");
    if (parts.length !== 4 || parts[0] !== "MDK") return { valid: false, reason: "Formato de llave inválido." };
    const [, planCode, dateStr, sig] = parts;
    if (!/^\d{8}$/.test(dateStr)) return { valid: false, reason: "Fecha de vigencia inválida en la llave." };

    const isoDate = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
    const expected = generateLicenseKey(email, planCode, isoDate);
    if (expected !== parts.join("-")) {
      return { valid: false, reason: "La llave no corresponde a este correo electrónico." };
    }
    const today = Storage.getTodayISO();
    if (isoDate < today) {
      return { valid: false, expired: true, planCode, expiresAt: isoDate, reason: `Licencia vencida el ${Templates.formatDateDisplay(isoDate)}.` };
    }
    return { valid: true, planCode, expiresAt: isoDate };
  }

  function isReceptionMode() {
    try {
      return sessionStorage.getItem(RECEPTION_SESSION_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function setReceptionModeFlag(enabled) {
    try {
      if (enabled) sessionStorage.setItem(RECEPTION_SESSION_KEY, "1");
      else sessionStorage.removeItem(RECEPTION_SESSION_KEY);
    } catch (e) {}
  }

  function ensureMultiClinic(ws) {
    if (!ws) return null;
    if (!ws.multiClinic || typeof ws.multiClinic !== "object") {
      const p = ws.profile || {};
      const agAddr = (ws.agendaConfig && ws.agendaConfig.clinicAddress) || "";
      ws.multiClinic = {
        activeClinicId: "cli_main",
        clinics: [
          {
            id: "cli_main",
            name: "Consultorio Principal",
            city: p.city || "",
            address: agAddr || (p.city ? `Consultorio — ${p.city}` : ""),
            phone: p.phone || "",
            hours: "Lun–Vie 9:00 AM – 5:00 PM",
            showInFooter: false
          }
        ],
        doctorPinHash: "",
        secretaryName: "Recepción / Asistente",
        license: {
          plan: Storage.isOwnerAccount(ws.accountEmail) ? "OWNER" : "TRIAL",
          key: "",
          expiresAt: "",
          remoteCheckUrl: ""
        },
        saasClients: []
      };
    }

    const mc = ws.multiClinic;
    if (!Array.isArray(mc.clinics) || !mc.clinics.length) {
      mc.clinics = [
        {
          id: "cli_main",
          name: "Consultorio Principal",
          city: (ws.profile && ws.profile.city) || "",
          address: "",
          phone: (ws.profile && ws.profile.phone) || "",
          hours: "",
          showInFooter: false
        }
      ];
    }
    if (!mc.activeClinicId || !mc.clinics.some((c) => c.id === mc.activeClinicId)) {
      mc.activeClinicId = mc.clinics[0].id;
    }
    if (!mc.license) {
      mc.license = {
        plan: Storage.isOwnerAccount(ws.accountEmail) ? "OWNER" : "TRIAL",
        key: "",
        expiresAt: "",
        remoteCheckUrl: ""
      };
    }
    if (!Array.isArray(mc.saasClients)) mc.saasClients = [];
    return mc;
  }

  function getActiveClinic(ws) {
    const mc = ensureMultiClinic(ws);
    if (!mc) return null;
    return mc.clinics.find((c) => c.id === mc.activeClinicId) || mc.clinics[0] || null;
  }

  // Aplica los datos de la sede activa al perfil, agenda y papelería
  function applyActiveClinicToWorkspace(ws, silent) {
    const cli = getActiveClinic(ws);
    if (!cli || !ws) return;

    if (cli.city) ws.profile.city = cli.city;
    if (cli.phone) ws.profile.phone = cli.phone;

    if (ws.agendaConfig) {
      ws.agendaConfig.clinicAddress = cli.address ? `${cli.name} — ${cli.address}` : cli.name;
    }

    const recCity = document.getElementById("rec-city");
    if (recCity && cli.city) recCity.value = cli.city;

    renderTopbarClinicSelector();
    if (document.getElementById("view-documents") && document.getElementById("view-documents").classList.contains("active")) {
      API.renderDocumentPreview();
    }
    if (!silent) {
      API.saveAndRefresh();
      API.showToast(`Sede activa: ${cli.name}${cli.city ? " (" + cli.city + ")" : ""}`);
    }
  }

  // ==================== 2. ESTILOS Y PARCHE DE PIE DE PAPELERÍA POR SEDE ====================
  function injectMultiStyles() {
    if (document.getElementById("mod-multi-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-multi-styles";
    style.textContent = `
      .topbar-clinic-select {
        width: auto !important;
        max-width: 195px;
        padding: 0.34rem 0.65rem !important;
        font-size: 0.76rem !important;
        font-weight: 600;
        border-radius: 99px !important;
        border: 1px solid var(--border-color) !important;
        background: var(--bg-subtle) !important;
        color: var(--doc-primary) !important;
        cursor: pointer;
      }
      .reception-banner {
        background: linear-gradient(90deg, #92400e 0%, #b45309 100%);
        color: #ffffff;
        padding: 0.55rem 1.25rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.8rem;
        flex-wrap: wrap;
        font-size: 0.82rem;
        font-weight: 600;
      }
      .clinic-cards-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 0.9rem;
      }
      .clinic-card {
        border: 1.5px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 1rem;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 0.7rem;
      }
      .clinic-card.is-active {
        border-color: var(--doc-primary);
        box-shadow: 0 4px 14px rgba(12, 41, 81, 0.12);
        background: #fafcff;
      }
      .license-hero {
        border: 1px solid var(--border-color);
        border-left: 5px solid var(--doc-accent);
        border-radius: var(--radius-md);
        padding: 1.15rem 1.25rem;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
        margin-bottom: 1rem;
      }
      .license-key-code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        padding: 3px 8px;
        border-radius: 5px;
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--doc-primary);
      }
      .sheet-clinic-subfooter {
        background: rgba(12, 41, 81, 0.92);
        color: rgba(255, 255, 255, 0.92);
        text-align: center;
        font-size: 0.76rem;
        padding: 4px 24px 8px;
        letter-spacing: 0.02em;
      }

      /* ---------- RESTRICCIONES VISUALES EN MODO RECEPCIÓN / SECRETARIA ---------- */
      body.meddesk-reception-mode .nav-item[data-view="history-search"],
      body.meddesk-reception-mode .nav-item[data-view="documents"],
      body.meddesk-reception-mode .nav-item[data-view="protocols"],
      body.meddesk-reception-mode .nav-item[data-view="settings"],
      body.meddesk-reception-mode #btn-topbar-new-doc,
      body.meddesk-reception-mode .kpi-card[data-goto="history-search"],
      body.meddesk-reception-mode .kpi-card[data-goto="documents"],
      body.meddesk-reception-mode #template-selector-strip,
      body.meddesk-reception-mode #doc-import-history-box,
      body.meddesk-reception-mode #patient-chart-panel {
        display: none !important;
      }

      @media print {
        .reception-banner { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function patchSheetFooterForActiveClinic() {
    if (Templates._multiClinicFooterPatched) return;
    Templates._multiClinicFooterPatched = true;

    const origRenderSheet = Templates.renderSheetHTML;
    Templates.renderSheetHTML = function (docData, profile) {
      let html = origRenderSheet(docData, profile);
      const ws = API.getWorkspace();
      const cli = getActiveClinic(ws);
      if (cli && cli.showInFooter && (cli.name || cli.address)) {
        const line = [cli.name, cli.address, cli.hours].filter(Boolean).join(" • ");
        const subHtml = `<div class="sheet-clinic-subfooter">📍 ${API.escapeHtml(line)}</div>`;
        html = html.replace("</footer>", `${subHtml}</footer>`);
      }
      return html;
    };
  }

  // ==================== 3. SELECTOR DE SEDE EN TOPBAR Y BARRA MODO RECEPCIÓN ====================
  function renderTopbarClinicSelector() {
    const ws = API.getWorkspace();
    const actions = document.querySelector(".topbar-actions");
    if (!ws || !actions) return;

    const mc = ensureMultiClinic(ws);
    let sel = document.getElementById("topbar-clinic-selector");
    if (!sel) {
      sel = document.createElement("select");
      sel.id = "topbar-clinic-selector";
      sel.className = "topbar-clinic-select";
      sel.title = "Cambiar consultorio / sede activa";
      sel.addEventListener("change", () => {
        const curWs = API.getWorkspace();
        const curMc = ensureMultiClinic(curWs);
        curMc.activeClinicId = sel.value;
        applyActiveClinicToWorkspace(curWs, false);
        const sec = document.getElementById("view-multiusuario");
        if (sec && sec.classList.contains("active")) renderMultiView(sec);
      });
      actions.insertBefore(sel, actions.firstChild);
    }

    sel.innerHTML = mc.clinics
      .map(
        (c) =>
          `<option value="${API.escapeHtml(c.id)}" ${c.id === mc.activeClinicId ? "selected" : ""}>🏥 ${API.escapeHtml(c.name)}</option>`
      )
      .join("");
  }

  function applyReceptionModeUI() {
    const active = isReceptionMode();
    document.body.classList.toggle("meddesk-reception-mode", active);

    const mainContent = document.querySelector(".main-content");
    let banner = document.getElementById("meddesk-reception-banner");

    if (active) {
      const ws = API.getWorkspace();
      const mc = ensureMultiClinic(ws);
      const secName = (mc && mc.secretaryName) || "Recepción / Asistente";

      if (!banner && mainContent) {
        banner = document.createElement("div");
        banner.id = "meddesk-reception-banner";
        banner.className = "reception-banner no-print";
        mainContent.insertBefore(banner, mainContent.firstChild);
      }
      if (banner) {
        banner.innerHTML = `
          <span>👩‍💼 MODO RECEPCIÓN ACTIVO (${API.escapeHtml(secName)}) — Historias clínicas, evoluciones y recetas protegidas con PIN.</span>
          <button type="button" id="btn-unlock-doctor-mode" class="btn btn-sm btn-outline" style="background:#ffffff; color:#92400e; border-color:#ffffff;">🔓 Volver a Modo Médico (PIN)</button>
        `;
        document.getElementById("btn-unlock-doctor-mode").addEventListener("click", openPinUnlockModal);
      }

      // Si estaba en una vista clínica restringida, redirigir a Dashboard
      const blockedViews = ["history-search", "protocols", "settings"];
      const activeSec = document.querySelector(".view-section.active");
      if (activeSec) {
        const vid = activeSec.id.replace("view-", "");
        if (blockedViews.includes(vid)) API.navigateTo("dashboard");
      }
      // Si tenía abierto un expediente clínico, volver al listado de pacientes
      const chartPanel = document.getElementById("patient-chart-panel");
      const listPanel = document.getElementById("patients-list-panel");
      if (chartPanel && !chartPanel.classList.contains("hidden")) {
        chartPanel.classList.add("hidden");
        if (listPanel) listPanel.classList.remove("hidden");
      }

      patchPatientsTableForReception();
    } else {
      if (banner) banner.remove();
      restorePatientsTableFromReception();
    }
  }

  function patchPatientsTableForReception() {
    const tbody = document.getElementById("patients-table-body");
    if (!tbody || !isReceptionMode()) return;

    tbody.querySelectorAll("tr").forEach((tr) => {
      const openBtn = tr.querySelector("[data-view-chart]");
      const evoBtn = tr.querySelector("[data-quick-evo]");
      if (!openBtn) return;

      const patId = openBtn.dataset.viewChart;
      openBtn.classList.add("hidden");
      if (evoBtn) evoBtn.classList.add("hidden");

      const bar = openBtn.parentElement;
      if (bar && !bar.querySelector("[data-rec-edit]")) {
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-sm btn-outline";
        editBtn.dataset.recEdit = patId;
        editBtn.textContent = "✏️ Editar Ficha";
        editBtn.addEventListener("click", () => {
          const ws = API.getWorkspace();
          const pat = ws && ws.patients.find((p) => p.id === patId);
          if (!pat) return;
          document.getElementById("modal-patient-title").textContent = "Editar Datos del Paciente (Recepción)";
          document.getElementById("pat-id-hidden").value = pat.id;
          document.getElementById("pat-name").value = pat.name || "";
          document.getElementById("pat-cedula").value = pat.cedula || "";
          document.getElementById("pat-dob").value = pat.dob || "";
          document.getElementById("pat-sex").value = pat.sex || "Femenino";
          document.getElementById("pat-phone").value = pat.phone || "";
          document.getElementById("pat-insurance").value = pat.insurance || "";
          document.getElementById("pat-occupation").value = pat.occupation || "";
          document.getElementById("pat-address").value = pat.address || "";
          document.getElementById("pat-emergency").value = pat.emergencyContact || "";
          document.getElementById("pat-email").value = pat.email || "";
          API.openModal("modal-patient");
        });

        const lockTag = document.createElement("span");
        lockTag.className = "badge-pill badge-drive-warn";
        lockTag.dataset.recLock = "1";
        lockTag.textContent = "🔒 Historia privada";

        bar.appendChild(editBtn);
        bar.appendChild(lockTag);
      }
    });
  }

  function restorePatientsTableFromReception() {
    const tbody = document.getElementById("patients-table-body");
    if (!tbody) return;
    tbody.querySelectorAll("[data-rec-edit], [data-rec-lock]").forEach((el) => el.remove());
    tbody.querySelectorAll("[data-view-chart], [data-quick-evo]").forEach((el) => el.classList.remove("hidden"));
  }

  function setupReceptionSecurityGuards() {
    if (document.body.dataset.receptionGuardReady) return;
    document.body.dataset.receptionGuardReady = "1";

    // Observar cambios en la tabla de pacientes para ocultar botones clínicos si está en Modo Recepción
    const tbody = document.getElementById("patients-table-body");
    if (tbody) {
      const obs = new MutationObserver(() => {
        if (isReceptionMode()) patchPatientsTableForReception();
      });
      obs.observe(tbody, { childList: true });
    }

    // Interceptar cualquier clic que intente abrir expedientes clínicos desde Agenda o Dashboard en Modo Recepción
    document.addEventListener(
      "click",
      (e) => {
        if (!isReceptionMode()) return;
        const blockedBtn = e.target.closest(
          "[data-view-chart], [data-quick-evo], [data-open-pat], [data-ag-open-pat], [data-ag-attend], [data-s-open], [data-s-print]"
        );
        if (blockedBtn) {
          e.preventDefault();
          e.stopPropagation();
          API.showToast("🔒 Acceso restringido: las historias clínicas están protegidas en Modo Recepción.");
        }
      },
      true
    );
  }

  // ==================== 4. MODALES (SEDE, PIN Y CLIENTE SAAS) ====================
  function ensureMultiModals() {
    if (!document.getElementById("modal-clinic-edit")) {
      const m1 = document.createElement("div");
      m1.id = "modal-clinic-edit";
      m1.className = "modal-backdrop hidden";
      m1.innerHTML = `
        <div class="modal-box">
          <div class="modal-header">
            <h4 id="modal-clinic-title">Nuevo Consultorio / Sede</h4>
            <button type="button" class="icon-btn" id="btn-close-clinic-modal">&times;</button>
          </div>
          <form id="clinic-edit-form" class="modal-body">
            <div class="form-group">
              <label for="cli-name">Nombre de la Sede / Centro Médico *</label>
              <input type="text" id="cli-name" required placeholder="Ej. Clínica Privada / Hospital" />
            </div>
            <div class="form-row cols-2">
              <div class="form-group">
                <label for="cli-city">Ciudad *</label>
                <input type="text" id="cli-city" required placeholder="Ej. Santiago / Moca" />
              </div>
              <div class="form-group">
                <label for="cli-phone">Teléfono de esta sede</label>
                <input type="text" id="cli-phone" placeholder="Ej. 809-000-0000" />
              </div>
            </div>
            <div class="form-group">
              <label for="cli-address">Dirección / Consultorio</label>
              <input type="text" id="cli-address" placeholder="Ej. Suite 304, Edificio Profesional..." />
            </div>
            <div class="form-group">
              <label for="cli-hours">Horario de consulta (opcional)</label>
              <input type="text" id="cli-hours" placeholder="Ej. Mar y Jue 2:00 PM – 6:00 PM" />
            </div>
            <div class="form-group">
              <label class="checkbox-inline">
                <input type="checkbox" id="cli-show-footer" />
                <span>Mostrar nombre y dirección de esta sede en el pie de página al imprimir documentos</span>
              </label>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" id="btn-cancel-clinic-modal">Cancelar</button>
              <button type="submit" class="btn btn-primary">💾 Guardar Sede</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(m1);

      const closeM1 = () => API.closeModal("modal-clinic-edit");
      document.getElementById("btn-close-clinic-modal").addEventListener("click", closeM1);
      document.getElementById("btn-cancel-clinic-modal").addEventListener("click", closeM1);

      document.getElementById("clinic-edit-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const mc = ensureMultiClinic(ws);
        const payload = {
          name: document.getElementById("cli-name").value.trim(),
          city: document.getElementById("cli-city").value.trim(),
          phone: document.getElementById("cli-phone").value.trim(),
          address: document.getElementById("cli-address").value.trim(),
          hours: document.getElementById("cli-hours").value.trim(),
          showInFooter: document.getElementById("cli-show-footer").checked
        };

        if (editingClinicId) {
          const c = mc.clinics.find((x) => x.id === editingClinicId);
          if (c) Object.assign(c, payload);
        } else {
          const newCli = { id: "cli_" + Date.now(), ...payload };
          mc.clinics.push(newCli);
          mc.activeClinicId = newCli.id;
        }
        editingClinicId = null;
        applyActiveClinicToWorkspace(ws, false);
        closeM1();
        const sec = document.getElementById("view-multiusuario");
        if (sec && sec.classList.contains("active")) renderMultiView(sec);
      });
    }

    if (!document.getElementById("modal-pin-unlock")) {
      const m2 = document.createElement("div");
      m2.id = "modal-pin-unlock";
      m2.className = "modal-backdrop hidden";
      m2.innerHTML = `
        <div class="modal-box" style="max-width:400px;">
          <div class="modal-header">
            <h4>🔓 Volver a Modo Médico</h4>
            <button type="button" class="icon-btn" id="btn-close-pin-modal">&times;</button>
          </div>
          <form id="pin-unlock-form" class="modal-body">
            <div class="form-group">
              <label for="pin-unlock-input">Ingresa tu PIN de Médico</label>
              <input type="password" id="pin-unlock-input" inputmode="numeric" maxlength="8" required placeholder="••••" style="text-align:center; font-size:1.3rem; letter-spacing:0.35em;" />
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" id="btn-cancel-pin-modal">Cancelar</button>
              <button type="submit" class="btn btn-primary">🔓 Desbloquear</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(m2);

      const closeM2 = () => API.closeModal("modal-pin-unlock");
      document.getElementById("btn-close-pin-modal").addEventListener("click", closeM2);
      document.getElementById("btn-cancel-pin-modal").addEventListener("click", closeM2);

      document.getElementById("pin-unlock-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const mc = ensureMultiClinic(ws);
        const entered = document.getElementById("pin-unlock-input").value.trim();
        if (!mc.doctorPinHash || hashPin(entered) === mc.doctorPinHash) {
          setReceptionModeFlag(false);
          closeM2();
          applyReceptionModeUI();
          const sec = document.getElementById("view-multiusuario");
          if (sec && sec.classList.contains("active")) renderMultiView(sec);
          API.showToast("Modo Médico restaurado. Acceso clínico completo.");
        } else {
          API.showToast("PIN incorrecto. Intenta nuevamente.");
          document.getElementById("pin-unlock-input").value = "";
          document.getElementById("pin-unlock-input").focus();
        }
      });
    }

    if (!document.getElementById("modal-saas-client")) {
      const m3 = document.createElement("div");
      m3.id = "modal-saas-client";
      m3.className = "modal-backdrop hidden";
      m3.innerHTML = `
        <div class="modal-box">
          <div class="modal-header">
            <h4 id="modal-saas-title">Registrar Médico Licenciado (SaaS)</h4>
            <button type="button" class="icon-btn" id="btn-close-saas-modal">&times;</button>
          </div>
          <form id="saas-client-form" class="modal-body">
            <div class="form-row cols-2">
              <div class="form-group">
                <label for="sc-name">Nombre del Médico *</label>
                <input type="text" id="sc-name" required placeholder="Ej. Dra. Laura Gómez" />
              </div>
              <div class="form-group">
                <label for="sc-email">Correo Gmail de acceso *</label>
                <input type="email" id="sc-email" required placeholder="medico@gmail.com" />
              </div>
            </div>
            <div class="form-row cols-2">
              <div class="form-group">
                <label for="sc-specialty">Especialidad</label>
                <input type="text" id="sc-specialty" placeholder="Ej. Cardiología / Pediatría" />
              </div>
              <div class="form-group">
                <label for="sc-phone">WhatsApp del Médico</label>
                <input type="text" id="sc-phone" placeholder="Ej. 809-555-0000" />
              </div>
            </div>
            <div class="form-row cols-3">
              <div class="form-group">
                <label for="sc-plan">Plan</label>
                <select id="sc-plan">
                  <option value="TRIAL">Prueba (15 días)</option>
                  <option value="PRO" selected>PRO Mensual / Anual</option>
                  <option value="CLINICA">Clínica / Multi-Sede</option>
                </select>
              </div>
              <div class="form-group">
                <label for="sc-expiry">Vencimiento *</label>
                <input type="date" id="sc-expiry" required />
              </div>
              <div class="form-group">
                <label for="sc-status">Estado</label>
                <select id="sc-status">
                  <option value="Activa">Activa</option>
                  <option value="Suspendida">Suspendida</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" id="btn-cancel-saas-modal">Cancelar</button>
              <button type="submit" class="btn btn-primary">🔑 Guardar y Generar Llave</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(m3);

      const closeM3 = () => API.closeModal("modal-saas-client");
      document.getElementById("btn-close-saas-modal").addEventListener("click", closeM3);
      document.getElementById("btn-cancel-saas-modal").addEventListener("click", closeM3);

      document.getElementById("saas-client-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const mc = ensureMultiClinic(ws);

        const email = document.getElementById("sc-email").value.trim().toLowerCase();
        const plan = document.getElementById("sc-plan").value;
        const expiresAt = document.getElementById("sc-expiry").value;
        const licenseKey = generateLicenseKey(email, plan, expiresAt);

        const payload = {
          name: document.getElementById("sc-name").value.trim(),
          email,
          specialty: document.getElementById("sc-specialty").value.trim(),
          phone: document.getElementById("sc-phone").value.trim(),
          plan,
          expiresAt,
          status: document.getElementById("sc-status").value,
          licenseKey
        };

        if (editingClientId) {
          const item = mc.saasClients.find((c) => c.id === editingClientId);
          if (item) Object.assign(item, payload);
        } else {
          mc.saasClients.unshift({ id: "cli_saas_" + Date.now(), createdAt: new Date().toISOString(), ...payload });
        }

        editingClientId = null;
        API.saveAndRefresh();
        closeM3();
        const sec = document.getElementById("view-multiusuario");
        if (sec && sec.classList.contains("active")) renderMultiView(sec);
        API.showToast(`Licencia generada para ${payload.name}: ${licenseKey}`);
      });
    }
  }

  function openClinicModal(clinic) {
    ensureMultiModals();
    document.getElementById("clinic-edit-form").reset();
    if (clinic) {
      editingClinicId = clinic.id;
      document.getElementById("modal-clinic-title").textContent = "Editar Consultorio / Sede";
      document.getElementById("cli-name").value = clinic.name || "";
      document.getElementById("cli-city").value = clinic.city || "";
      document.getElementById("cli-phone").value = clinic.phone || "";
      document.getElementById("cli-address").value = clinic.address || "";
      document.getElementById("cli-hours").value = clinic.hours || "";
      document.getElementById("cli-show-footer").checked = Boolean(clinic.showInFooter);
    } else {
      editingClinicId = null;
      document.getElementById("modal-clinic-title").textContent = "Nuevo Consultorio / Sede";
    }
    API.openModal("modal-clinic-edit");
  }

  function openPinUnlockModal() {
    ensureMultiModals();
    document.getElementById("pin-unlock-input").value = "";
    API.openModal("modal-pin-unlock");
    setTimeout(() => document.getElementById("pin-unlock-input").focus(), 60);
  }

  function openSaasClientModal(client) {
    ensureMultiModals();
    document.getElementById("saas-client-form").reset();
    if (client) {
      editingClientId = client.id;
      document.getElementById("modal-saas-title").textContent = "Editar Médico Licenciado";
      document.getElementById("sc-name").value = client.name || "";
      document.getElementById("sc-email").value = client.email || "";
      document.getElementById("sc-specialty").value = client.specialty || "";
      document.getElementById("sc-phone").value = client.phone || "";
      document.getElementById("sc-plan").value = client.plan || "PRO";
      document.getElementById("sc-expiry").value = client.expiresAt || "";
      document.getElementById("sc-status").value = client.status || "Activa";
    } else {
      editingClientId = null;
      document.getElementById("modal-saas-title").textContent = "Registrar Médico Licenciado (SaaS)";
      const d = new Date();
      d.setMonth(d.getMonth() + 1);
      document.getElementById("sc-expiry").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    API.openModal("modal-saas-client");
  }

  function exportSaasClientsCSV(clients) {
    if (!clients.length) {
      API.showToast("No hay clientes SaaS registrados todavía.");
      return;
    }
    const headers = ["Nombre", "Correo", "Especialidad", "Telefono", "Plan", "Vencimiento", "Estado", "Llave_Licencia"];
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = clients.map((c) => [c.name, c.email, c.specialty, c.phone, c.plan, c.expiresAt, c.status, c.licenseKey].map(esc).join(","));
    const csv = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MedDesk_Clientes_SaaS_${Storage.getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    API.showToast("Listado de clientes SaaS exportado a CSV.");
  }

  // ==================== 5. VISTA PRINCIPAL: SEDES, EQUIPO Y PLAN SAAS ====================
  function renderMultiView(sectionEl) {
    const ws = API.getWorkspace();
    const mc = ensureMultiClinic(ws);
    if (!ws || !sectionEl) return;

    const isOwner = Storage.isOwnerAccount(ws.accountEmail);
    const inReception = isReceptionMode();

    // En Modo Recepción, mostrar vista limpia solo con sede activa + botón desbloquear
    if (inReception) {
      const cli = getActiveClinic(ws);
      sectionEl.innerHTML = `
        <div class="card">
          <div class="card-header">
            <h4>👩‍💼 Sesión de Recepción / Asistente</h4>
          </div>
          <p class="card-subtitle" style="margin-bottom:1rem;">
            Sede activa actual: <strong>${API.escapeHtml(cli ? cli.name : "Principal")}</strong>${cli && cli.city ? ` (${API.escapeHtml(cli.city)})` : ""}.
            Las historias clínicas, evoluciones, recetas y configuración permanecen bloqueadas.
          </p>
          <button type="button" id="btn-view-unlock-pin" class="btn btn-primary">🔓 Ingresar PIN para volver a Modo Médico</button>
        </div>
      `;
      document.getElementById("btn-view-unlock-pin").addEventListener("click", openPinUnlockModal);
      return;
    }

    const lic = mc.license || {};
    const planLabel = isOwner
      ? "Propietario / Administrador SaaS (Ilimitado)"
      : lic.plan === "PRO"
      ? "Plan PRO Activo"
      : lic.plan === "CLINICA"
      ? "Plan Clínica Multi-Sede Activo"
      : "Plan de Evaluación / Demo";

    sectionEl.innerHTML = `
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${activeMultiTab === "clinics" ? "active" : ""}" data-mu-tab="clinics">🏥 Mis Consultorios (${mc.clinics.length})</button>
        <button type="button" class="tab-btn ${activeMultiTab === "reception" ? "active" : ""}" data-mu-tab="reception">👩‍💼 Modo Recepción / Secretaria</button>
        <button type="button" class="tab-btn ${activeMultiTab === "license" ? "active" : ""}" data-mu-tab="license">💎 Mi Licencia y Plan</button>
        ${isOwner ? `<button type="button" class="tab-btn ${activeMultiTab === "admin" ? "active" : ""}" data-mu-tab="admin">🚀 Admin SaaS (${mc.saasClients.length})</button>` : ""}
      </div>

      ${
        activeMultiTab === "clinics"
          ? `
        <div class="card">
          <div class="card-header wrap">
            <div>
              <h4>Mis Consultorios y Sedes Médicas</h4>
              <p class="card-subtitle">Si atiendes en más de un centro (ej. clínica privada y hospital), cambia de sede en 1 clic desde la barra superior para actualizar ciudad, teléfono, WhatsApp y papelería.</p>
            </div>
            <button type="button" id="btn-mu-new-clinic" class="btn btn-primary btn-sm">+ Agregar Sede / Consultorio</button>
          </div>

          <div class="clinic-cards-grid">
            ${mc.clinics
              .map((c) => {
                const isAct = c.id === mc.activeClinicId;
                return `
                  <div class="clinic-card ${isAct ? "is-active" : ""}">
                    <div>
                      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.4rem;">
                        <strong style="color:var(--doc-primary); font-size:0.96rem;">🏥 ${API.escapeHtml(c.name)}</strong>
                        ${isAct ? `<span class="badge-pill badge-drive-ok">✓ Activa</span>` : ""}
                      </div>
                      <div style="font-size:0.82rem; color:var(--text-main); line-height:1.55;">
                        ${c.city ? `<div>🌆 <strong>Ciudad:</strong> ${API.escapeHtml(c.city)}</div>` : ""}
                        ${c.address ? `<div>📍 <strong>Dirección:</strong> ${API.escapeHtml(c.address)}</div>` : ""}
                        ${c.phone ? `<div>📞 <strong>Teléfono:</strong> ${API.escapeHtml(c.phone)}</div>` : ""}
                        ${c.hours ? `<div>🕒 <strong>Horario:</strong> ${API.escapeHtml(c.hours)}</div>` : ""}
                        <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">
                          ${c.showInFooter ? "✓ Se imprime dirección en pie de papelería" : "Pie de papelería estándar (teléfono/correo/IG)"}
                        </div>
                      </div>
                    </div>
                    <div class="toolbar-inline">
                      ${!isAct ? `<button type="button" class="btn btn-xs btn-primary" data-cli-activate="${c.id}">Usar esta Sede</button>` : ""}
                      <button type="button" class="btn btn-xs btn-outline" data-cli-edit="${c.id}">✏️ Editar</button>
                      ${mc.clinics.length > 1 ? `<button type="button" class="btn btn-xs btn-danger-outline" data-cli-del="${c.id}">✕</button>` : ""}
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>`
          : activeMultiTab === "reception"
          ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h4>Modo Recepción / Secretaria (Protegido con PIN del Médico)</h4>
              <p class="card-subtitle">Ideal cuando tu secretaria o asistente usa la computadora del consultorio para agendar citas, enviar WhatsApp, registrar datos de pacientes y cobrar en caja — sin poder ver ni modificar historias clínicas ni recetas.</p>
            </div>
          </div>

          <div class="form-row cols-2" style="max-width:680px;">
            <div class="form-group">
              <label for="mu-sec-name">Nombre de la Asistente / Recepción</label>
              <input type="text" id="mu-sec-name" value="${API.escapeHtml(mc.secretaryName || "Recepción / Asistente")}" />
            </div>
            <div class="form-group">
              <label for="mu-doctor-pin">PIN de Médico (4 a 6 dígitos) ${mc.doctorPinHash ? "— Ya configurado" : "— Obligatorio"}</label>
              <input type="password" id="mu-doctor-pin" inputmode="numeric" maxlength="8" placeholder="${mc.doctorPinHash ? "Dejar vacío para conservar actual" : "Ej. 1234"}" />
            </div>
          </div>

          <div class="toolbar-inline" style="margin-top:0.5rem;">
            <button type="button" id="btn-mu-save-pin" class="btn btn-outline">💾 Guardar PIN y Nombre</button>
            <button type="button" id="btn-mu-enter-reception" class="btn btn-accent">👩‍💼 Activar Modo Recepción Ahora</button>
          </div>

          <div style="margin-top:1.25rem; padding:0.9rem 1rem; background:var(--bg-subtle); border:1px solid var(--border-color); border-radius:8px; font-size:0.82rem;">
            <strong>Permisos activos en Modo Recepción:</strong>
            <div style="margin-top:0.4rem; display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
              <div>✅ Ver Inicio, Calendario y Agenda Semanal<br/>✅ Confirmar citas, Sala de Espera y WhatsApp<br/>✅ Registrar / editar ficha básica de pacientes<br/>✅ Registrar pagos en Caja e imprimir Recibos</div>
              <div>🔒 Bloqueado: Historias Clínicas y Evoluciones<br/>🔒 Bloqueado: Buscador Clínico y Escalas<br/>🔒 Bloqueado: Recetario, Protocolos y Plantillas<br/>🔒 Bloqueado: Configuración y Respaldos</div>
            </div>
          </div>
        </div>`
          : activeMultiTab === "license"
          ? `
        <div class="license-hero">
          <div>
            <span class="badge-pill badge-drive-ok" style="margin-bottom:6px; display:inline-block;">${API.escapeHtml(planLabel)}</span>
            <h4 style="color:var(--doc-primary);">${API.escapeHtml(ws.accountEmail || "")}</h4>
            <p class="card-subtitle">
              Almacenamiento clínico privado en tu propio Google Drive (<code>MedDesk_Consultorio/</code>).
              ${lic.expiresAt ? ` • Vigencia hasta: <strong>${Templates.formatDateDisplay(lic.expiresAt)}</strong>` : ""}
            </p>
          </div>
          ${lic.key ? `<span class="license-key-code">${API.escapeHtml(lic.key)}</span>` : ""}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h4>Activar o Renovar Llave de Licencia</h4>
              <p class="card-subtitle">Si adquiriste una suscripción de ${CONFIG.PLATFORM_NAME}, pega aquí la llave de activación asociada a tu correo Gmail.</p>
            </div>
          </div>
          <div class="form-row cols-2" style="max-width:680px; align-items:end;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="mu-license-input">Llave de Activación</label>
              <input type="text" id="mu-license-input" placeholder="MDK-PRO-20271231-XXXXXX" value="${API.escapeHtml(lic.key || "")}" />
            </div>
            <button type="button" id="btn-mu-activate-key" class="btn btn-primary">🔑 Validar y Activar Licencia</button>
          </div>
        </div>`
          : `
        <div class="card" style="margin-bottom:1.1rem;">
          <div class="card-header wrap">
            <div>
              <h4>🚀 Panel Comercial SaaS — Médicos Licenciados (${mc.saasClients.length})</h4>
              <p class="card-subtitle">Exclusivo de tu cuenta propietaria. Crea licencias vinculadas al correo de cada médico comprador y envíalas por WhatsApp en 1 clic.</p>
            </div>
            <div class="toolbar-inline">
              <button type="button" id="btn-saas-export-csv" class="btn btn-sm btn-outline">📊 Exportar Clientes (.CSV)</button>
              <button type="button" id="btn-saas-new-client" class="btn btn-sm btn-primary">+ Nuevo Médico Cliente</button>
            </div>
          </div>

          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Médico / Especialidad</th>
                  <th>Correo Gmail</th>
                  <th>Plan / Vence</th>
                  <th>Llave de Licencia</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${
                  mc.saasClients.length
                    ? mc.saasClients
                        .map(
                          (c) => `
                        <tr>
                          <td><strong>${API.escapeHtml(c.name)}</strong><br><small style="color:var(--text-muted);">${API.escapeHtml(c.specialty || "Médico")}</small></td>
                          <td>${API.escapeHtml(c.email)}</td>
                          <td><strong>${API.escapeHtml(c.plan)}</strong><br><small>${Templates.formatDateDisplay(c.expiresAt)}</small></td>
                          <td><span class="license-key-code">${API.escapeHtml(c.licenseKey)}</span></td>
                          <td><span class="badge-pill ${c.status === "Activa" ? "badge-drive-ok" : "badge-drive-warn"}">${API.escapeHtml(c.status)}</span></td>
                          <td>
                            <div class="toolbar-inline">
                              <button type="button" class="btn btn-xs btn-outline" data-saas-copy="${c.id}">📋 Copiar</button>
                              <button type="button" class="btn btn-xs btn-success" data-saas-wa="${c.id}">📲 WA</button>
                              <button type="button" class="btn btn-xs btn-outline" data-saas-edit="${c.id}">✏️</button>
                              <button type="button" class="btn btn-xs btn-danger-outline" data-saas-del="${c.id}">✕</button>
                            </div>
                          </td>
                        </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="6" class="empty-state">Aún no has registrado médicos clientes. Pulsa "+ Nuevo Médico Cliente" para generar tu primera licencia comercial.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h4>📋 Checklist para Lanzamiento Comercial de ${CONFIG.PLATFORM_NAME}</h4>
          </div>
          <div style="font-size:0.83rem; line-height:1.7; color:var(--text-main);">
            <div>1. <strong>Dominio propio (opcional):</strong> Conecta tu dominio comercial en GitHub Pages (<em>Settings → Pages → Custom domain</em>) y agrégalo en Google Cloud → Orígenes JS autorizados.</div>
            <div>2. <strong>Publicar Google OAuth a Producción:</strong> En Google Cloud → <em>Google Auth Platform → Público</em>, cambia de <em>Prueba</em> a <em>En producción</em>. Como solo usamos el permiso no-restringido <code>drive.file</code> (privado por app), la verificación de Google es rápida y sin auditoría costosa.</div>
            <div>3. <strong>Entregar acceso a cada colega:</strong> Registra al médico en la tabla de arriba, envíale el enlace web + su llave por WhatsApp y en 2 minutos entra con su propio Gmail, sube su logo y guarda sus expedientes en su propio Google Drive (costo de servidor $0 para ti).</div>
          </div>
        </div>`
      }
    `;

    // Tabs
    sectionEl.querySelectorAll("[data-mu-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMultiTab = btn.dataset.muTab;
        renderMultiView(sectionEl);
      });
    });

    // Eventos Tab Consultorios
    if (activeMultiTab === "clinics") {
      document.getElementById("btn-mu-new-clinic").addEventListener("click", () => openClinicModal(null));
      sectionEl.querySelectorAll("[data-cli-activate]").forEach((btn) => {
        btn.addEventListener("click", () => {
          mc.activeClinicId = btn.dataset.cliActivate;
          applyActiveClinicToWorkspace(ws, false);
          renderMultiView(sectionEl);
        });
      });
      sectionEl.querySelectorAll("[data-cli-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.clinics.find((x) => x.id === btn.dataset.cliEdit);
          if (c) openClinicModal(c);
        });
      });
      sectionEl.querySelectorAll("[data-cli-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.clinics.find((x) => x.id === btn.dataset.cliDel);
          if (!c || mc.clinics.length <= 1 || !confirm(`¿Eliminar la sede "${c.name}"?`)) return;
          mc.clinics = mc.clinics.filter((x) => x.id !== c.id);
          if (mc.activeClinicId === c.id) mc.activeClinicId = mc.clinics[0].id;
          applyActiveClinicToWorkspace(ws, false);
          renderMultiView(sectionEl);
        });
      });
    }

    // Eventos Tab Recepción
    if (activeMultiTab === "reception") {
      const savePinSettings = () => {
        mc.secretaryName = document.getElementById("mu-sec-name").value.trim() || "Recepción / Asistente";
        const newPin = document.getElementById("mu-doctor-pin").value.trim();
        if (newPin) {
          if (newPin.length < 4) {
            API.showToast("El PIN del médico debe tener al menos 4 dígitos.");
            return false;
          }
          mc.doctorPinHash = hashPin(newPin);
        }
        API.saveAndRefresh();
        return true;
      };

      document.getElementById("btn-mu-save-pin").addEventListener("click", () => {
        if (savePinSettings()) {
          renderMultiView(sectionEl);
          API.showToast("Configuración de Modo Recepción guardada.");
        }
      });

      document.getElementById("btn-mu-enter-reception").addEventListener("click", () => {
        if (!savePinSettings()) return;
        if (!mc.doctorPinHash) {
          API.showToast("Configura primero un PIN de Médico (mínimo 4 dígitos) para poder desbloquear después.");
          document.getElementById("mu-doctor-pin").focus();
          return;
        }
        setReceptionModeFlag(true);
        applyReceptionModeUI();
        API.navigateTo("dashboard");
        API.showToast("Modo Recepción activado. Historias clínicas bloqueadas con PIN.");
      });
    }

    // Eventos Tab Licencia
    if (activeMultiTab === "license") {
      document.getElementById("btn-mu-activate-key").addEventListener("click", () => {
        const key = document.getElementById("mu-license-input").value.trim();
        const res = validateLicenseKey(key, ws.accountEmail);
        if (!res.valid) {
          API.showToast(res.reason);
          return;
        }
        mc.license.plan = res.planCode;
        mc.license.key = key.toUpperCase();
        mc.license.expiresAt = res.expiresAt;
        API.saveAndRefresh();
        renderMultiView(sectionEl);
        API.showToast(`¡Licencia ${res.planCode} activada hasta ${Templates.formatDateDisplay(res.expiresAt)}!`);
      });
    }

    // Eventos Tab Admin SaaS
    if (activeMultiTab === "admin" && isOwner) {
      document.getElementById("btn-saas-new-client").addEventListener("click", () => openSaasClientModal(null));
      document.getElementById("btn-saas-export-csv").addEventListener("click", () => exportSaasClientsCSV(mc.saasClients));

      sectionEl.querySelectorAll("[data-saas-copy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.saasClients.find((x) => x.id === btn.dataset.saasCopy);
          if (!c) return;
          if (navigator.clipboard) navigator.clipboard.writeText(c.licenseKey).catch(() => {});
          API.showToast(`Llave copiada: ${c.licenseKey}`);
        });
      });

      sectionEl.querySelectorAll("[data-saas-wa]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.saasClients.find((x) => x.id === btn.dataset.saasWa);
          if (!c) return;
          const digits = String(c.phone || "").replace(/\D/g, "");
          const phone = digits.length === 10 && /^(809|829|849)/.test(digits) ? "1" + digits : digits;
          const msg =
            `¡Hola ${c.name}! Bienvenido(a) a *${CONFIG.PLATFORM_NAME}*.\n\n` +
            `Tu licencia *${c.plan}* está lista:\n` +
            `🌐 Enlace web: ${window.location.origin}${window.location.pathname}\n` +
            `📧 Cuenta Gmail: ${c.email}\n` +
            `🔑 Llave de activación: *${c.licenseKey}*\n` +
            `📅 Vigencia hasta: ${Templates.formatDateDisplay(c.expiresAt)}\n\n` +
            `Al entrar con tu Gmail, ve a *Sedes y Equipo → Mi Licencia* y pega tu llave. Tus expedientes se guardarán de forma privada en tu propio Google Drive.`;
          const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
          window.open(url, "_blank", "noopener");
        });
      });

      sectionEl.querySelectorAll("[data-saas-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.saasClients.find((x) => x.id === btn.dataset.saasEdit);
          if (c) openSaasClientModal(c);
        });
      });

      sectionEl.querySelectorAll("[data-saas-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = mc.saasClients.find((x) => x.id === btn.dataset.saasDel);
          if (!c || !confirm(`¿Eliminar a ${c.name} del registro de clientes?`)) return;
          mc.saasClients = mc.saasClients.filter((x) => x.id !== c.id);
          API.saveAndRefresh();
          renderMultiView(sectionEl);
          API.showToast("Cliente eliminado del registro.");
        });
      });
    }
  }

  // ==================== 6. REGISTRO Y ARRANCADO ====================
  patchSheetFooterForActiveClinic();

  API.registerView({
    id: "multiusuario",
    navLabel: "Sedes y Equipo",
    navIcon: "🏢",
    title: "Consultorios, Modo Recepción y Plan SaaS",
    insertBefore: "settings",
    onRender: renderMultiView
  });

  API.onPatientChartOpen(function () {
    if (!isReceptionMode()) return;
    const chartPanel = document.getElementById("patient-chart-panel");
    const listPanel = document.getElementById("patients-list-panel");
    if (chartPanel) chartPanel.classList.add("hidden");
    if (listPanel) listPanel.classList.remove("hidden");
    setTimeout(patchPatientsTableForReception, 15);
  });

  API.onAppLaunch(function (ws) {
    injectMultiStyles();
    ensureMultiClinic(ws);
    applyActiveClinicToWorkspace(ws, true);
    setupReceptionSecurityGuards();
    applyReceptionModeUI();
  });

  if (document.readyState !== "loading") {
    injectMultiStyles();
  } else {
    document.addEventListener("DOMContentLoaded", injectMultiStyles);
  }
})();
