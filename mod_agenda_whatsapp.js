// ============================================================================
// MÓDULO 7 — mod_agenda_whatsapp.js (V1)
// Agenda Semanal, Sala de Espera, Estados de Cita y Recordatorios WhatsApp:
// - Nueva sección en el menú lateral: "📅 Agenda y WhatsApp"
// - Estados de cita con colores: Programada, Confirmada, En sala, Atendida,
//   No asistió y Cancelada (en Dashboard y en Vista Semanal)
// - Vista Semanal Lunes–Domingo por horarios + botón "+ Cita" por día
// - Sala de Espera de Hoy con flujo clínico en 1 clic (Confirmar -> En sala ->
//   Atender y abrir expediente -> Atendida)
// - Recordatorios y seguimiento por WhatsApp con plantillas editables y
//   variables automáticas ({paciente}, {fecha}, {hora}, {medico}, {consultorio})
// - Sincronización automática con Google Drive dentro de workspace.agendaConfig
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, Storage, Templates } = window.MedDeskApp;

  const APPT_STATUSES = [
    { key: "Programada", label: "Programada", icon: "🗓️", color: "#1d4ed8", bg: "#eff6ff", border: "#93c5fd" },
    { key: "Confirmada", label: "Confirmada", icon: "✅", color: "#047857", bg: "#ecfdf5", border: "#6ee7b7" },
    { key: "En sala", label: "En sala", icon: "🛋️", color: "#b45309", bg: "#fffbeb", border: "#fcd34d" },
    { key: "Atendida", label: "Atendida", icon: "🩺", color: "#475569", bg: "#f1f5f9", border: "#cbd5e1" },
    { key: "No asistió", label: "No asistió", icon: "⚠️", color: "#b91c1c", bg: "#fef2f2", border: "#fca5a5" },
    { key: "Cancelada", label: "Cancelada", icon: "✖️", color: "#64748b", bg: "#f8fafc", border: "#cbd5e1" }
  ];

  const DEFAULT_WA_TEMPLATES = [
    {
      id: "wa_reminder",
      name: "Recordatorio de Cita (24h)",
      text:
        "Hola {paciente}, le saludamos del consultorio de {medico}.\n\n" +
        "Le recordamos su cita médica programada para:\n" +
        "📅 Fecha: {fecha}\n" +
        "🕒 Hora: {hora}\n" +
        "📍 Lugar: {consultorio}\n\n" +
        "Por favor responda CONFIRMAR para mantener su turno o avísenos si necesita reprogramar. ¡Le esperamos!"
    },
    {
      id: "wa_studies",
      name: "Recordatorio + Llevar Estudios",
      text:
        "Hola {paciente}, le recordamos su cita con {medico} el día {fecha} a las {hora} ({consultorio}).\n\n" +
        "🩻 Importante: Por favor recuerde traer sus estudios previos (Radiografías, Resonancia, Tomografía o Laboratorios) y su documento de identidad / seguro médico."
    },
    {
      id: "wa_confirm",
      name: "Confirmación de Cita Agendada",
      text:
        "Hola {paciente}, su cita con {medico} ha quedado agendada correctamente:\n\n" +
        "📅 {fecha} a las {hora}\n" +
        "📋 Motivo: {motivo}\n" +
        "📍 {consultorio}\n\n" +
        "Ante cualquier novedad puede escribirnos por esta vía."
    },
    {
      id: "wa_followup",
      name: "Seguimiento Post-Consulta / Control",
      text:
        "Hola {paciente}, le escribimos del consultorio de {medico} para saber cómo ha evolucionado tras su última consulta y si ha seguido bien las indicaciones.\n\n" +
        "Quedamos a su orden para coordinar su próxima cita de control."
    }
  ];

  let activeAgendaTab = "week"; // "week" | "today" | "templates"
  let weekAnchorDate = new Date();
  let waModalContext = { appt: null, patient: null };

  function ensureAgendaConfig(ws) {
    if (!ws) return null;
    if (!ws.agendaConfig || typeof ws.agendaConfig !== "object") {
      ws.agendaConfig = {
        clinicAddress: (ws.profile && ws.profile.city) ? `Consultorio — ${ws.profile.city}` : "Consultorio Médico",
        defaultDuration: 30,
        templates: DEFAULT_WA_TEMPLATES.map((t) => Object.assign({}, t))
      };
    }
    if (!Array.isArray(ws.agendaConfig.templates) || !ws.agendaConfig.templates.length) {
      ws.agendaConfig.templates = DEFAULT_WA_TEMPLATES.map((t) => Object.assign({}, t));
    }
    // Normalizar citas existentes sin estado
    (ws.appointments || []).forEach((a) => {
      if (!a.status) a.status = "Programada";
    });
    return ws.agendaConfig;
  }

  function getStatusMeta(statusKey) {
    return APPT_STATUSES.find((s) => s.key === statusKey) || APPT_STATUSES[0];
  }

  function normalizeWhatsAppPhone(rawPhone) {
    const digits = String(rawPhone || "").replace(/\D/g, "");
    if (!digits) return "";
    // República Dominicana / NANP (10 dígitos comenzando en 809, 829, 849)
    if (digits.length === 10 && /^(809|829|849)/.test(digits)) {
      return "1" + digits;
    }
    // Venezuela móvil local (0412, 0414, 0416, 0424, 0426)
    if (digits.length === 11 && digits.startsWith("04")) {
      return "58" + digits.slice(1);
    }
    return digits;
  }

  function getPhoneForAppointment(appt, ws) {
    if (appt && appt.phone) return appt.phone;
    if (appt && appt.patientId && ws && Array.isArray(ws.patients)) {
      const pat = ws.patients.find((p) => p.id === appt.patientId);
      if (pat && pat.phone) return pat.phone;
    }
    return "";
  }

  function formatTemplateText(tplText, { patientName, dateISO, time, reason }, ws) {
    const cfg = ensureAgendaConfig(ws);
    const docName = (ws && ws.profile && ws.profile.doctorName) ? ws.profile.doctorName : "su médico";
    const clinic = (cfg && cfg.clinicAddress) ? cfg.clinicAddress : ((ws && ws.profile && ws.profile.city) || "Consultorio Médico");
    const dateNice = dateISO ? Templates.formatLongSpanishDate(dateISO) : "próxima fecha";
    const timeNice = time || "hora acordada";

    return String(tplText || "")
      .replace(/\{paciente\}/gi, patientName || "Paciente")
      .replace(/\{medico\}/gi, docName)
      .replace(/\{fecha\}/gi, dateNice)
      .replace(/\{hora\}/gi, timeNice)
      .replace(/\{consultorio\}/gi, clinic)
      .replace(/\{motivo\}/gi, reason || "Consulta médica");
  }

  function getMondayOfWeek(refDate) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const day = d.getDay(); // 0 Dom .. 6 Sab
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function dateToISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  // ==================== 1. ESTILOS LIGEROS ====================
  function injectAgendaStyles() {
    if (document.getElementById("mod-agenda-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-agenda-styles";
    style.textContent = `
      .appt-status-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.71rem;
        font-weight: 700;
        border: 1px solid transparent;
        white-space: nowrap;
      }
      .appt-status-select {
        width: auto !important;
        padding: 0.25rem 0.45rem !important;
        font-size: 0.75rem !important;
        font-weight: 600;
        border-radius: 6px;
        cursor: pointer;
      }
      .appt-wa-sent {
        font-size: 0.7rem;
        color: #15803d;
        font-weight: 600;
        margin-left: 4px;
      }
      .week-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
        margin-bottom: 1rem;
      }
      .week-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(150px, 1fr));
        gap: 0.65rem;
        overflow-x: auto;
        padding-bottom: 0.4rem;
      }
      .week-col {
        background: #ffffff;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-sm);
        display: flex;
        flex-direction: column;
        min-height: 320px;
      }
      .week-col.is-today {
        border-color: var(--doc-accent);
        box-shadow: 0 0 0 1px var(--doc-accent);
      }
      .week-col-header {
        padding: 0.55rem 0.65rem;
        border-bottom: 1px solid var(--border-color);
        background: var(--bg-subtle);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.3rem;
      }
      .week-col.is-today .week-col-header {
        background: var(--doc-accent-soft);
      }
      .week-col-dayname {
        font-size: 0.74rem;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--doc-primary);
      }
      .week-col-date {
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .week-col-body {
        padding: 0.5rem;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .week-appt-card {
        border: 1px solid var(--border-color);
        border-left: 4px solid var(--doc-primary);
        border-radius: 6px;
        padding: 0.52rem 0.58rem;
        background: #ffffff;
        font-size: 0.78rem;
        box-shadow: var(--shadow-sm);
      }
      .week-appt-time {
        font-weight: 700;
        color: var(--doc-primary);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .week-appt-name {
        font-weight: 600;
        color: var(--text-main);
        margin: 2px 0;
        word-break: break-word;
      }
      .week-appt-reason {
        font-size: 0.72rem;
        color: var(--text-muted);
        margin-bottom: 0.42rem;
      }
      .week-appt-actions {
        display: flex;
        align-items: center;
        gap: 0.28rem;
        flex-wrap: wrap;
        margin-top: 0.35rem;
      }
      .waiting-card {
        border: 1px solid var(--border-color);
        border-left: 5px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.9rem 1rem;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.85rem;
        flex-wrap: wrap;
      }
      .wa-tpl-card {
        border: 1px solid var(--border-color);
        border-radius: var(--radius-sm);
        padding: 0.9rem;
        background: var(--bg-subtle);
        margin-bottom: 0.85rem;
      }
      @media (max-width: 1180px) {
        .week-grid { grid-template-columns: repeat(3, minmax(210px, 1fr)); }
      }
      @media (max-width: 700px) {
        .week-grid { grid-template-columns: 1fr; }
        .week-col { min-height: auto; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 2. MODAL DE RECORDATORIO WHATSAPP ====================
  function ensureWhatsAppModal() {
    if (document.getElementById("modal-wa-reminder")) return;
    const modal = document.createElement("div");
    modal.id = "modal-wa-reminder";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-box">
        <div class="modal-header">
          <h4>📲 Enviar Mensaje / Recordatorio por WhatsApp</h4>
          <button type="button" class="icon-btn" id="btn-close-wa-modal">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-row cols-2">
            <div class="form-group">
              <label for="wa-modal-phone">Teléfono WhatsApp del paciente *</label>
              <input type="text" id="wa-modal-phone" placeholder="Ej. 809-555-0192" />
            </div>
            <div class="form-group">
              <label for="wa-modal-tpl">Plantilla de mensaje</label>
              <select id="wa-modal-tpl"></select>
            </div>
          </div>
          <div class="form-group">
            <label for="wa-modal-msg">Mensaje a enviar (editable)</label>
            <textarea id="wa-modal-msg" rows="8"></textarea>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="btn-cancel-wa-modal">Cancelar</button>
            <button type="button" class="btn btn-success" id="btn-send-wa-confirm">📲 Abrir WhatsApp y Enviar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeWa = () => API.closeModal("modal-wa-reminder");
    document.getElementById("btn-close-wa-modal").addEventListener("click", closeWa);
    document.getElementById("btn-cancel-wa-modal").addEventListener("click", closeWa);

    document.getElementById("wa-modal-tpl").addEventListener("change", () => {
      const ws = API.getWorkspace();
      const cfg = ensureAgendaConfig(ws);
      const selId = document.getElementById("wa-modal-tpl").value;
      const tpl = cfg.templates.find((t) => t.id === selId) || cfg.templates[0];
      const ctx = waModalContext;
      const payload = ctx.appt
        ? { patientName: ctx.appt.patientName, dateISO: ctx.appt.date, time: ctx.appt.time, reason: ctx.appt.reason }
        : { patientName: ctx.patient ? ctx.patient.name : "", dateISO: Storage.getTodayISO(), time: "", reason: "Seguimiento médico" };
      document.getElementById("wa-modal-msg").value = formatTemplateText(tpl.text, payload, ws);
    });

    document.getElementById("btn-send-wa-confirm").addEventListener("click", () => {
      const ws = API.getWorkspace();
      const rawPhone = document.getElementById("wa-modal-phone").value.trim();
      const msg = document.getElementById("wa-modal-msg").value.trim();
      if (!msg) {
        API.showToast("Escribe un mensaje antes de abrir WhatsApp.");
        return;
      }

      const normPhone = normalizeWhatsAppPhone(rawPhone);
      if (waModalContext.appt) {
        if (rawPhone && !waModalContext.appt.phone) waModalContext.appt.phone = rawPhone;
        waModalContext.appt.waSentAt = new Date().toISOString();
        API.saveAndRefresh();
        refreshAllAgendaSurfaces();
      } else if (waModalContext.patient && rawPhone && !waModalContext.patient.phone) {
        waModalContext.patient.phone = rawPhone;
        API.saveAndRefresh(waModalContext.patient);
      }

      const url = normPhone
        ? `https://wa.me/${normPhone}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, "_blank", "noopener");
      closeWa();
      API.showToast("WhatsApp abierto y recordatorio registrado.");
    });
  }

  function openWhatsAppModalForAppt(appt) {
    ensureWhatsAppModal();
    const ws = API.getWorkspace();
    const cfg = ensureAgendaConfig(ws);
    waModalContext = { appt, patient: null };

    const tplSel = document.getElementById("wa-modal-tpl");
    tplSel.innerHTML = cfg.templates
      .map((t) => `<option value="${API.escapeHtml(t.id)}">${API.escapeHtml(t.name)}</option>`)
      .join("");
    tplSel.value = cfg.templates[0].id;

    document.getElementById("wa-modal-phone").value = getPhoneForAppointment(appt, ws);
    document.getElementById("wa-modal-msg").value = formatTemplateText(
      cfg.templates[0].text,
      { patientName: appt.patientName, dateISO: appt.date, time: appt.time, reason: appt.reason },
      ws
    );

    API.openModal("modal-wa-reminder");
  }

  function openWhatsAppModalForPatient(pat) {
    ensureWhatsAppModal();
    const ws = API.getWorkspace();
    const cfg = ensureAgendaConfig(ws);
    waModalContext = { appt: null, patient: pat };

    const tplSel = document.getElementById("wa-modal-tpl");
    tplSel.innerHTML = cfg.templates
      .map((t) => `<option value="${API.escapeHtml(t.id)}">${API.escapeHtml(t.name)}</option>`)
      .join("");
    const followTpl = cfg.templates.find((t) => t.id === "wa_followup") || cfg.templates[0];
    tplSel.value = followTpl.id;

    document.getElementById("wa-modal-phone").value = (pat && pat.phone) || "";
    document.getElementById("wa-modal-msg").value = formatTemplateText(
      followTpl.text,
      { patientName: pat ? pat.name : "", dateISO: Storage.getTodayISO(), time: "", reason: "Control médico" },
      ws
    );

    API.openModal("modal-wa-reminder");
  }

  // ==================== 3. MEJORA DEL MODAL DE NUEVA CITA Y DASHBOARD ====================
  function enhanceAppointmentModal() {
    const form = document.getElementById("appointment-form");
    if (!form || document.getElementById("appt-phone-extra")) return;

    const footer = form.querySelector(".modal-footer");
    if (!footer) return;

    const extraRow = document.createElement("div");
    extraRow.className = "form-row cols-2";
    extraRow.innerHTML = `
      <div class="form-group">
        <label for="appt-phone-extra">Teléfono / WhatsApp (opcional)</label>
        <input type="text" id="appt-phone-extra" placeholder="Ej. 809-555-0192" />
      </div>
      <div class="form-group">
        <label for="appt-status-extra">Estado inicial</label>
        <select id="appt-status-extra">
          ${APPT_STATUSES.slice(0, 3).map((s) => `<option value="${s.key}">${s.icon} ${s.label}</option>`).join("")}
        </select>
      </div>
    `;
    form.insertBefore(extraRow, footer);

    // Auto-llenar teléfono al elegir un paciente registrado
    const patSel = document.getElementById("appt-patient-select");
    if (patSel) {
      patSel.addEventListener("change", () => {
        const ws = API.getWorkspace();
        const pat = ws && ws.patients.find((p) => p.id === patSel.value);
        if (pat && pat.phone) {
          document.getElementById("appt-phone-extra").value = pat.phone;
        }
      });
    }

    // Después de que index.html agregue la nueva cita, le adjuntamos teléfono y estado
    form.addEventListener("submit", () => {
      const phoneVal = document.getElementById("appt-phone-extra").value.trim();
      const statusVal = document.getElementById("appt-status-extra").value || "Programada";
      setTimeout(() => {
        const ws = API.getWorkspace();
        if (!ws || !ws.appointments || !ws.appointments.length) return;
        const last = ws.appointments[ws.appointments.length - 1];
        if (last) {
          last.status = statusVal;
          if (phoneVal) last.phone = phoneVal;
          API.saveAndRefresh();
          refreshAllAgendaSurfaces();
        }
      }, 20);
    });
  }

  function openNewAppointmentForDate(isoDate) {
    enhanceAppointmentModal();
    const ws = API.getWorkspace();
    const form = document.getElementById("appointment-form");
    if (!form || !ws) return;
    form.reset();
    document.getElementById("appt-date").value = isoDate || Storage.getTodayISO();
    document.getElementById("appt-time").value = "09:00";
    const statusSel = document.getElementById("appt-status-extra");
    if (statusSel) statusSel.value = "Programada";

    const sel = document.getElementById("appt-patient-select");
    sel.innerHTML = `<option value="">— Escribir nombre manual —</option>`;
    ws.patients.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      sel.appendChild(opt);
    });
    API.openModal("modal-appointment");
  }

  // Mejora automática en vivo de la lista de citas del Dashboard (#day-appointments-list)
  function enhanceDashboardAppointmentCards() {
    const list = document.getElementById("day-appointments-list");
    const ws = API.getWorkspace();
    if (!list || !ws) return;

    list.querySelectorAll(".appt-item").forEach((item) => {
      if (item.dataset.waEnhanced === "1") return;
      const delBtn = item.querySelector("[data-del-appt]");
      if (!delBtn) return;
      const apptId = delBtn.dataset.delAppt;
      const appt = (ws.appointments || []).find((a) => a.id === apptId);
      if (!appt) return;

      item.dataset.waEnhanced = "1";
      const meta = getStatusMeta(appt.status || "Programada");
      item.style.borderLeftColor = meta.color;

      const infoCol = item.firstElementChild;
      if (infoCol) {
        const badgeRow = document.createElement("div");
        badgeRow.style.marginTop = "4px";
        badgeRow.innerHTML = `
          <span class="appt-status-badge" style="color:${meta.color}; background:${meta.bg}; border-color:${meta.border};">
            ${meta.icon} ${API.escapeHtml(meta.label)}
          </span>
          ${appt.waSentAt ? `<span class="appt-wa-sent">✓ WA enviado</span>` : ""}
        `;
        infoCol.appendChild(badgeRow);
      }

      const actions = item.querySelector(".toolbar-inline");
      if (actions) {
        const statusSel = document.createElement("select");
        statusSel.className = "appt-status-select";
        statusSel.title = "Cambiar estado de la cita";
        statusSel.innerHTML = APPT_STATUSES.map(
          (s) => `<option value="${s.key}" ${s.key === (appt.status || "Programada") ? "selected" : ""}>${s.icon} ${s.label}</option>`
        ).join("");
        statusSel.addEventListener("change", () => {
          appt.status = statusSel.value;
          API.saveAndRefresh();
          item.dataset.waEnhanced = "0";
          const m2 = getStatusMeta(appt.status);
          item.style.borderLeftColor = m2.color;
          const badge = item.querySelector(".appt-status-badge");
          if (badge) {
            badge.style.color = m2.color;
            badge.style.background = m2.bg;
            badge.style.borderColor = m2.border;
            badge.textContent = `${m2.icon} ${m2.label}`;
          }
          API.showToast(`Cita de ${appt.patientName}: ${appt.status}`);
        });

        const waBtn = document.createElement("button");
        waBtn.type = "button";
        waBtn.className = "btn btn-sm btn-success";
        waBtn.title = "Enviar recordatorio por WhatsApp";
        waBtn.textContent = "📲 WA";
        waBtn.addEventListener("click", () => openWhatsAppModalForAppt(appt));

        actions.insertBefore(waBtn, actions.firstChild);
        actions.insertBefore(statusSel, actions.firstChild);
      }
    });
  }

  function observeDashboardAppointments() {
    const list = document.getElementById("day-appointments-list");
    if (!list || list.dataset.waObserved) return;
    list.dataset.waObserved = "1";
    const obs = new MutationObserver(() => enhanceDashboardAppointmentCards());
    obs.observe(list, { childList: true });
    enhanceDashboardAppointmentCards();
  }

  function refreshAllAgendaSurfaces() {
    const list = document.getElementById("day-appointments-list");
    if (list) {
      list.querySelectorAll(".appt-item").forEach((el) => {
        el.dataset.waEnhanced = "0";
        const oldBadge = el.querySelector(".appt-status-badge");
        if (oldBadge && oldBadge.parentElement) oldBadge.parentElement.remove();
        const oldSel = el.querySelector(".appt-status-select");
        if (oldSel) oldSel.remove();
        const oldWa = el.querySelector(".btn-success");
        if (oldWa && oldWa.textContent.includes("WA")) oldWa.remove();
      });
      enhanceDashboardAppointmentCards();
    }

    const sec = document.getElementById("view-agenda");
    if (sec && sec.classList.contains("active")) {
      renderAgendaView(sec);
    }
  }

  function openPatientFromAgenda(patientId) {
    if (!patientId) return;
    API.navigateTo("patients");
    setTimeout(() => {
      const btn = document.querySelector(`[data-view-chart="${patientId}"]`);
      if (btn) btn.click();
    }, 30);
  }

  // ==================== 4. VISTA PRINCIPAL: AGENDA SEMANAL Y WHATSAPP ====================
  function renderAgendaView(sectionEl) {
    const ws = API.getWorkspace();
    const cfg = ensureAgendaConfig(ws);
    if (!ws || !sectionEl) return;

    const todayISO = Storage.getTodayISO();
    const allAppts = ws.appointments || [];
    const todayAppts = allAppts
      .filter((a) => a.date === todayISO)
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

    const countConfirmed = todayAppts.filter((a) => a.status === "Confirmada").length;
    const countWaiting = todayAppts.filter((a) => a.status === "En sala").length;
    const countAttended = todayAppts.filter((a) => a.status === "Atendida").length;

    const monday = getMondayOfWeek(weekAnchorDate);
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      weekDays.push({
        iso: dateToISO(d),
        dayName: d.toLocaleDateString("es-ES", { weekday: "short" }),
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString("es-ES", { month: "short" })
      });
    }
    const weekRangeLabel = `${Templates.formatDateDisplay(weekDays[0].iso)} — ${Templates.formatDateDisplay(weekDays[6].iso)}`;

    sectionEl.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card kpi-primary">
          <div class="kpi-info">
            <span class="kpi-label">CITAS DE HOY</span>
            <strong class="kpi-value">${todayAppts.length}</strong>
            <span class="kpi-link">${Templates.formatDateDisplay(todayISO)}</span>
          </div>
          <div class="kpi-icon">📅</div>
        </div>
        <div class="kpi-card kpi-teal">
          <div class="kpi-info">
            <span class="kpi-label">CONFIRMADAS HOY</span>
            <strong class="kpi-value">${countConfirmed}</strong>
            <span class="kpi-link">Listas para acudir</span>
          </div>
          <div class="kpi-icon">✅</div>
        </div>
        <div class="kpi-card kpi-gold">
          <div class="kpi-info">
            <span class="kpi-label">EN SALA DE ESPERA</span>
            <strong class="kpi-value">${countWaiting}</strong>
            <span class="kpi-link">Esperando atención</span>
          </div>
          <div class="kpi-icon">🛋️</div>
        </div>
        <div class="kpi-card kpi-dark">
          <div class="kpi-info">
            <span class="kpi-label">ATENDIDAS HOY</span>
            <strong class="kpi-value">${countAttended}</strong>
            <span class="kpi-link">Consultas completadas</span>
          </div>
          <div class="kpi-icon">🩺</div>
        </div>
      </div>

      <div class="tabs-bar">
        <button type="button" class="tab-btn ${activeAgendaTab === "week" ? "active" : ""}" data-ag-tab="week">📆 Vista Semanal (Horarios)</button>
        <button type="button" class="tab-btn ${activeAgendaTab === "today" ? "active" : ""}" data-ag-tab="today">🛋️ Sala de Espera de Hoy (${todayAppts.length})</button>
        <button type="button" class="tab-btn ${activeAgendaTab === "templates" ? "active" : ""}" data-ag-tab="templates">📲 Plantillas de WhatsApp y Consultorio</button>
      </div>

      ${
        activeAgendaTab === "week"
          ? `
        <div class="card">
          <div class="week-toolbar">
            <div>
              <h4 style="color:var(--doc-primary);">Agenda Semanal: ${weekRangeLabel}</h4>
              <p class="card-subtitle">Cambia el estado de cada cita o envía recordatorios de WhatsApp en 1 clic.</p>
            </div>
            <div class="toolbar-inline">
              <button type="button" class="btn btn-sm btn-outline" id="btn-ag-prev-week">◀ Semana ant.</button>
              <button type="button" class="btn btn-sm btn-outline" id="btn-ag-this-week">Esta semana</button>
              <button type="button" class="btn btn-sm btn-outline" id="btn-ag-next-week">Semana sig. ▶</button>
              <button type="button" class="btn btn-sm btn-primary" id="btn-ag-new-appt">+ Agendar Cita</button>
            </div>
          </div>

          <div class="week-grid">
            ${weekDays
              .map((wd) => {
                const dayAppts = allAppts
                  .filter((a) => a.date === wd.iso)
                  .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
                return `
                  <div class="week-col ${wd.iso === todayISO ? "is-today" : ""}">
                    <div class="week-col-header">
                      <div>
                        <div class="week-col-dayname">${API.escapeHtml(wd.dayName)}</div>
                        <div class="week-col-date">${wd.dayNum} ${API.escapeHtml(wd.monthShort)}</div>
                      </div>
                      <button type="button" class="btn btn-xs btn-outline" data-ag-add-day="${wd.iso}" title="Agendar cita este día">+ Cita</button>
                    </div>
                    <div class="week-col-body">
                      ${
                        dayAppts.length
                          ? dayAppts
                              .map((a) => {
                                const m = getStatusMeta(a.status);
                                return `
                                  <div class="week-appt-card" style="border-left-color:${m.color};">
                                    <div class="week-appt-time">
                                      <span>🕒 ${API.escapeHtml(a.time || "—")}</span>
                                      <span class="appt-status-badge" style="color:${m.color};background:${m.bg};border-color:${m.border};font-size:0.66rem;">${m.icon} ${API.escapeHtml(m.label)}</span>
                                    </div>
                                    <div class="week-appt-name">${API.escapeHtml(a.patientName)}</div>
                                    <div class="week-appt-reason">${API.escapeHtml(a.reason || "Consulta médica")}${a.waSentAt ? ` <span class="appt-wa-sent">✓ WA</span>` : ""}</div>
                                    <select class="appt-status-select" data-ag-status="${a.id}" style="width:100% !important; margin-bottom:4px;">
                                      ${APPT_STATUSES.map((s) => `<option value="${s.key}" ${s.key === a.status ? "selected" : ""}>${s.icon} ${s.label}</option>`).join("")}
                                    </select>
                                    <div class="week-appt-actions">
                                      <button type="button" class="btn btn-xs btn-success" data-ag-wa="${a.id}">📲 WA</button>
                                      ${a.patientId ? `<button type="button" class="btn btn-xs btn-primary" data-ag-open-pat="${a.patientId}">Ficha</button>` : ""}
                                      <button type="button" class="btn btn-xs btn-danger-outline" data-ag-del="${a.id}" title="Eliminar">✕</button>
                                    </div>
                                  </div>`;
                              })
                              .join("")
                          : `<div style="font-size:0.75rem;color:var(--text-muted);text-align:center;padding:1.2rem 0.3rem;">Disponible</div>`
                      }
                    </div>
                  </div>`;
              })
              .join("")}
          </div>
        </div>`
          : activeAgendaTab === "today"
          ? `
        <div class="card">
          <div class="card-header wrap">
            <div>
              <h4>Sala de Espera y Flujo Clínico — ${Templates.formatLongSpanishDate(todayISO)}</h4>
              <p class="card-subtitle">Avanza el estado de cada paciente con un clic conforme llega al consultorio.</p>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="btn-ag-today-add">+ Nueva Cita Hoy</button>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.75rem;">
            ${
              todayAppts.length
                ? todayAppts
                    .map((a) => {
                      const m = getStatusMeta(a.status);
                      const phone = getPhoneForAppointment(a, ws);
                      return `
                        <div class="waiting-card" style="border-left-color:${m.color};">
                          <div>
                            <div class="toolbar-inline" style="margin-bottom:3px;">
                              <strong style="color:var(--doc-primary);">🕒 ${API.escapeHtml(a.time || "—")}</strong>
                              <span class="appt-status-badge" style="color:${m.color};background:${m.bg};border-color:${m.border};">${m.icon} ${API.escapeHtml(m.label)}</span>
                              ${a.waSentAt ? `<span class="appt-wa-sent">✓ Recordatorio enviado</span>` : ""}
                            </div>
                            <div style="font-weight:700; font-size:0.96rem;">${API.escapeHtml(a.patientName)}</div>
                            <div style="font-size:0.8rem; color:var(--text-muted);">
                              ${API.escapeHtml(a.reason || "Consulta médica")} ${phone ? `• 📞 ${API.escapeHtml(phone)}` : ""}
                            </div>
                          </div>
                          <div class="toolbar-inline">
                            <button type="button" class="btn btn-xs btn-success" data-ag-wa="${a.id}">📲 Recordar WA</button>
                            ${a.status === "Programada" ? `<button type="button" class="btn btn-xs btn-outline" data-ag-quick-st="${a.id}|Confirmada">✅ Confirmar</button>` : ""}
                            ${a.status === "Programada" || a.status === "Confirmada" ? `<button type="button" class="btn btn-xs btn-accent" data-ag-quick-st="${a.id}|En sala">🛋️ Pasar a Sala</button>` : ""}
                            ${a.status !== "Atendida" ? `<button type="button" class="btn btn-xs btn-primary" data-ag-attend="${a.id}">🩺 Atender</button>` : ""}
                            ${a.patientId ? `<button type="button" class="btn btn-xs btn-outline" data-ag-open-pat="${a.patientId}">Expediente</button>` : ""}
                          </div>
                        </div>`;
                    })
                    .join("")
                : `<div class="empty-state">No hay citas agendadas para hoy. Pulsa "+ Nueva Cita Hoy" para registrar la primera.</div>`
            }
          </div>
        </div>`
          : `
        <div class="card">
          <div class="card-header">
            <div>
              <h4>Configuración de Consultorio y Plantillas de WhatsApp</h4>
              <p class="card-subtitle">Variables automáticas disponibles: <code>{paciente}</code>, <code>{medico}</code>, <code>{fecha}</code>, <code>{hora}</code>, <code>{consultorio}</code>, <code>{motivo}</code>.</p>
            </div>
          </div>

          <div class="form-group">
            <label for="ag-clinic-address">Nombre / Dirección del Consultorio (aparece en los recordatorios de WhatsApp)</label>
            <input type="text" id="ag-clinic-address" value="${API.escapeHtml(cfg.clinicAddress || "")}" placeholder="Ej. Clínica Altagracia / Consultorio 304, Santiago" />
          </div>

          <div id="ag-templates-editor">
            ${cfg.templates
              .map(
                (t, idx) => `
              <div class="wa-tpl-card">
                <div class="form-group" style="margin-bottom:0.5rem;">
                  <label style="font-size:0.78rem;">Nombre de Plantilla #${idx + 1}</label>
                  <input type="text" data-wa-tpl-name="${idx}" value="${API.escapeHtml(t.name)}" />
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label style="font-size:0.78rem;">Mensaje</label>
                  <textarea rows="4" data-wa-tpl-text="${idx}">${API.escapeHtml(t.text)}</textarea>
                </div>
              </div>`
              )
              .join("")}
          </div>

          <button type="button" id="btn-save-ag-templates" class="btn btn-primary">💾 Guardar Configuración y Plantillas en Drive</button>
        </div>`
      }
    `;

    // Tabs
    sectionEl.querySelectorAll("[data-ag-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeAgendaTab = btn.dataset.agTab;
        renderAgendaView(sectionEl);
      });
    });

    // Eventos Semana
    if (activeAgendaTab === "week") {
      document.getElementById("btn-ag-prev-week").addEventListener("click", () => {
        weekAnchorDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), weekAnchorDate.getDate() - 7);
        renderAgendaView(sectionEl);
      });
      document.getElementById("btn-ag-this-week").addEventListener("click", () => {
        weekAnchorDate = new Date();
        renderAgendaView(sectionEl);
      });
      document.getElementById("btn-ag-next-week").addEventListener("click", () => {
        weekAnchorDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), weekAnchorDate.getDate() + 7);
        renderAgendaView(sectionEl);
      });
      document.getElementById("btn-ag-new-appt").addEventListener("click", () => openNewAppointmentForDate(todayISO));

      sectionEl.querySelectorAll("[data-ag-add-day]").forEach((btn) => {
        btn.addEventListener("click", () => openNewAppointmentForDate(btn.dataset.agAddDay));
      });

      sectionEl.querySelectorAll("[data-ag-status]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const appt = allAppts.find((a) => a.id === sel.dataset.agStatus);
          if (!appt) return;
          appt.status = sel.value;
          API.saveAndRefresh();
          renderAgendaView(sectionEl);
          API.showToast(`Cita de ${appt.patientName}: ${appt.status}`);
        });
      });

      sectionEl.querySelectorAll("[data-ag-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const appt = allAppts.find((a) => a.id === btn.dataset.agDel);
          if (!appt || !confirm(`¿Eliminar la cita de ${appt.patientName}?`)) return;
          ws.appointments = allAppts.filter((a) => a.id !== appt.id);
          API.saveAndRefresh();
          renderAgendaView(sectionEl);
          API.showToast("Cita eliminada.");
        });
      });
    }

    // Eventos Sala de Espera Hoy
    if (activeAgendaTab === "today") {
      document.getElementById("btn-ag-today-add").addEventListener("click", () => openNewAppointmentForDate(todayISO));

      sectionEl.querySelectorAll("[data-ag-quick-st]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [id, st] = btn.dataset.agQuickSt.split("|");
          const appt = allAppts.find((a) => a.id === id);
          if (!appt) return;
          appt.status = st;
          API.saveAndRefresh();
          renderAgendaView(sectionEl);
          API.showToast(`${appt.patientName} → ${st}`);
        });
      });

      sectionEl.querySelectorAll("[data-ag-attend]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const appt = allAppts.find((a) => a.id === btn.dataset.agAttend);
          if (!appt) return;
          appt.status = "Atendida";
          API.saveAndRefresh();
          if (appt.patientId) {
            API.showToast(`Atendiendo a ${appt.patientName}...`);
            openPatientFromAgenda(appt.patientId);
          } else {
            renderAgendaView(sectionEl);
            API.showToast(`Cita de ${appt.patientName} marcada como Atendida.`);
          }
        });
      });
    }

    // Eventos compartidos (WA y abrir expediente)
    sectionEl.querySelectorAll("[data-ag-wa]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const appt = allAppts.find((a) => a.id === btn.dataset.agWa);
        if (appt) openWhatsAppModalForAppt(appt);
      });
    });

    sectionEl.querySelectorAll("[data-ag-open-pat]").forEach((btn) => {
      btn.addEventListener("click", () => openPatientFromAgenda(btn.dataset.agOpenPat));
    });

    // Eventos Plantillas WhatsApp
    if (activeAgendaTab === "templates") {
      document.getElementById("btn-save-ag-templates").addEventListener("click", () => {
        cfg.clinicAddress = document.getElementById("ag-clinic-address").value.trim();
        cfg.templates.forEach((t, idx) => {
          const n = sectionEl.querySelector(`[data-wa-tpl-name="${idx}"]`);
          const tx = sectionEl.querySelector(`[data-wa-tpl-text="${idx}"]`);
          if (n) t.name = n.value.trim() || t.name;
          if (tx) t.text = tx.value.trim() || t.text;
        });
        API.saveAndRefresh();
        API.showToast("Dirección del consultorio y plantillas de WhatsApp guardadas en Drive.");
      });
    }
  }

  // ==================== 5. BOTÓN SEGUIMIENTO WHATSAPP EN EXPEDIENTE ====================
  API.onPatientChartOpen(function (pat) {
    const toolbar = document.querySelector("#patient-chart-panel .chart-topbar .toolbar-inline");
    if (!toolbar) return;
    let btn = document.getElementById("btn-chart-wa-followup");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-chart-wa-followup";
      btn.className = "btn btn-success btn-sm";
      btn.textContent = "📲 WhatsApp";
      toolbar.insertBefore(btn, toolbar.firstChild);
    }
    btn.onclick = () => openWhatsAppModalForPatient(pat);
  });

  // ==================== 6. REGISTRO DE VISTA Y ARRANCADO ====================
  API.registerView({
    id: "agenda",
    navLabel: "Agenda y WhatsApp",
    navIcon: "📅",
    title: "Agenda Semanal, Sala de Espera y WhatsApp",
    insertBefore: "patients",
    onRender: renderAgendaView
  });

  API.onAppLaunch(function (ws) {
    injectAgendaStyles();
    ensureAgendaConfig(ws);
    enhanceAppointmentModal();
    observeDashboardAppointments();
  });

  if (document.readyState !== "loading") {
    injectAgendaStyles();
    enhanceAppointmentModal();
    observeDashboardAppointments();
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      injectAgendaStyles();
      enhanceAppointmentModal();
      observeDashboardAppointments();
    });
  }
})();
