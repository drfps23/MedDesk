// ============================================================================
// MÓDULO 12 — mod_herramientas_premium.js (V1 — Fase 3)
// 1. ✍️ Firma Táctil del Paciente en Pantalla (Consentimiento Informado y
//    cualquier documento): Mouse, dedo (tablet/móvil) o Apple Pencil + Modo
//    Pantalla Completa para entregar la tablet al paciente + Impresión/PDF +
//    guardado y restauración en el expediente de Google Drive.
// 2. 📹 Modo Teleconsulta en la Agenda: Modalidad Presencial vs Teleconsulta,
//    creación rápida de sala Google Meet o WhatsApp Video, badge en agenda y
//    botón 1-clic para enviar el enlace de videollamada al paciente por WhatsApp.
// 3. 🧾 Comprobante Fiscal RD (RNC / NCF opcional): Datos fiscales en Perfil
//    (RNC, Razón Social, serie NCF B02/B01/B14/B15 con correlativo automático)
//    + Emisor/Impresor de Recibo con NCF/RNC para consultas privadas y copagos ARS.
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API || !window.MedDeskApp.Templates) return;

  const { API, Storage, Templates } = window.MedDeskApp;

  // Estado de la firma del paciente en el documento activo
  const patSigState = {
    enabled: false,
    dataUrl: "",
    signerName: "",
    signerId: "",
    signerRole: "Paciente",
    signedAt: ""
  };

  let lastSavedDocPatientId = null;

  // ==================== 1. ESTILOS CSS ====================
  function injectPremiumStyles() {
    if (document.getElementById("mod-hp-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-hp-styles";
    style.textContent = `
      /* ---------- FIRMA TÁCTIL DEL PACIENTE ---------- */
      .hp-sig-box {
        background: #f8fafc;
        border: 1.5px solid var(--border-color);
        border-left: 4px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.75rem;
        margin-bottom: 0.85rem;
      }
      .hp-sig-box.highlight-consent {
        border-color: var(--doc-accent);
        background: #fffdf8;
      }
      .hp-canvas-wrap {
        border: 1.5px dashed #94a3b8;
        border-radius: 8px;
        background: #ffffff;
        position: relative;
        overflow: hidden;
        margin: 0.5rem 0;
      }
      .hp-sig-canvas {
        display: block;
        width: 100%;
        height: 120px;
        touch-action: none;
        cursor: crosshair;
      }
      .hp-sig-canvas-fs {
        display: block;
        width: 100%;
        height: 260px;
        touch-action: none;
        cursor: crosshair;
      }
      .hp-canvas-hint {
        position: absolute;
        bottom: 6px;
        left: 10px;
        font-size: 0.68rem;
        color: #94a3b8;
        pointer-events: none;
      }

      /* Firma doble lado a lado en la hoja impresa / PDF */
      .sheet-signature-zone.hp-dual-sig-zone {
        justify-content: space-between !important;
        align-items: flex-end;
        gap: 28px;
      }
      .hp-pat-sig-block {
        width: 245px;
        text-align: center;
      }
      .hp-pat-sig-img {
        max-height: 70px;
        max-width: 225px;
        object-fit: contain;
        margin: 0 auto 3px;
        display: block;
      }
      .hp-pat-sig-meta {
        font-size: 0.74rem;
        color: #475569;
        margin-top: 2px;
        line-height: 1.3;
      }

      /* ---------- TELECONSULTA EN AGENDA ---------- */
      .hp-tele-box {
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        padding: 0.75rem;
        margin-bottom: 0.85rem;
      }
      .hp-tele-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.28rem;
        background: #dbeafe;
        color: #1d4ed8;
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.7rem;
        font-weight: 700;
        margin-left: 6px;
      }
      .hp-tele-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-top: 0.45rem;
      }

      /* ---------- RECIBO FISCAL NCF / RNC ---------- */
      .hp-fiscal-preview {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-top: 5px solid var(--doc-primary);
        border-radius: 8px;
        padding: 1.25rem;
        font-size: 0.85rem;
        color: #0f172a;
      }
      .hp-fiscal-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.45rem 1rem;
        margin: 0.8rem 0;
        padding: 0.7rem;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        font-size: 0.8rem;
      }
      @media (max-width: 640px) {
        .hp-fiscal-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 2. FIRMA TÁCTIL DEL PACIENTE (CANVAS + MODO TABLET) ====================
  function bindSignatureCanvas(canvas, initialDataUrl, onChange) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");

    function setupSize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(260, Math.round(rect.width || 320));
      const h = Math.max(110, Math.round(rect.height || 120));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
      if (initialDataUrl) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, w, h);
        img.src = initialDataUrl;
      }
    }

    setupSize();

    let drawing = false;
    let hasInk = Boolean(initialDataUrl);

    function getPos(ev) {
      const rect = canvas.getBoundingClientRect();
      const clientX = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
      const clientY = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    function onDown(ev) {
      ev.preventDefault();
      drawing = true;
      hasInk = true;
      const p = getPos(ev);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 0.1, p.y + 0.1);
      ctx.stroke();
    }

    function onMove(ev) {
      if (!drawing) return;
      ev.preventDefault();
      const p = getPos(ev);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    function onUp() {
      if (!drawing) return;
      drawing = false;
      ctx.closePath();
      if (typeof onChange === "function") onChange(hasInk ? canvas.toDataURL("image/png") : "");
    }

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    return {
      clear() {
        const rect = canvas.getBoundingClientRect();
        ctx.clearRect(0, 0, rect.width || 600, rect.height || 300);
        hasInk = false;
        if (typeof onChange === "function") onChange("");
      },
      toDataURL() {
        return hasInk ? canvas.toDataURL("image/png") : "";
      },
      destroy() {
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      }
    };
  }

  function openTabletSignatureModal() {
    let modal = document.getElementById("modal-hp-tablet-sig");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-hp-tablet-sig";
      modal.className = "modal-backdrop hidden";
      document.body.appendChild(modal);
    }

    const pName = patSigState.signerName || (document.getElementById("doc-patient-name") && document.getElementById("doc-patient-name").value.trim()) || "";
    const pId = patSigState.signerId || (document.getElementById("doc-patient-id") && document.getElementById("doc-patient-id").value.trim()) || "";
    const docBadge = (document.getElementById("preview-template-badge") && document.getElementById("preview-template-badge").textContent) || "DOCUMENTO MÉDICO";

    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4>✍️ Firma del Paciente — ${API.escapeHtml(docBadge)}</h4>
          <button type="button" class="icon-btn" id="btn-close-hp-tsig">&times;</button>
        </div>
        <div class="modal-body">
          <p class="card-subtitle" style="margin-bottom:0.75rem;">
            Entregue la pantalla al paciente o familiar responsable para que firme con el dedo o lápiz táctil.
          </p>
          <div class="form-row cols-3" style="margin-bottom:0.65rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="hp-fs-name">Nombre del firmante</label>
              <input type="text" id="hp-fs-name" value="${API.escapeHtml(pName)}" placeholder="Nombre completo" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="hp-fs-id">Cédula / ID</label>
              <input type="text" id="hp-fs-id" value="${API.escapeHtml(pId)}" placeholder="000-0000000-0" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="hp-fs-role">En calidad de</label>
              <select id="hp-fs-role">
                <option value="Paciente" ${patSigState.signerRole === "Paciente" ? "selected" : ""}>Paciente</option>
                <option value="Tutor / Familiar responsable" ${patSigState.signerRole !== "Paciente" ? "selected" : ""}>Tutor / Familiar responsable</option>
              </select>
            </div>
          </div>

          <div class="hp-canvas-wrap">
            <canvas id="hp-fs-canvas" class="hp-sig-canvas-fs"></canvas>
            <span class="hp-canvas-hint">Firme dentro del recuadro con dedo, stylus o mouse</span>
          </div>

          <div class="modal-footer" style="justify-content:space-between;">
            <button type="button" id="btn-hp-fs-clear" class="btn btn-outline">↺ Borrar Firma</button>
            <div class="toolbar-inline">
              <button type="button" id="btn-hp-fs-cancel" class="btn btn-outline">Cancelar</button>
              <button type="button" id="btn-hp-fs-apply" class="btn btn-primary">✅ Aplicar Firma al Documento</button>
            </div>
          </div>
        </div>
      </div>
    `;

    API.openModal("modal-hp-tablet-sig");

    let pad = null;
    setTimeout(() => {
      pad = bindSignatureCanvas(document.getElementById("hp-fs-canvas"), patSigState.dataUrl, null);
    }, 30);

    const closeMod = () => {
      if (pad) pad.destroy();
      API.closeModal("modal-hp-tablet-sig");
    };

    document.getElementById("btn-close-hp-tsig").addEventListener("click", closeMod);
    document.getElementById("btn-hp-fs-cancel").addEventListener("click", closeMod);
    document.getElementById("btn-hp-fs-clear").addEventListener("click", () => { if (pad) pad.clear(); });
    document.getElementById("btn-hp-fs-apply").addEventListener("click", () => {
      const url = pad ? pad.toDataURL() : "";
      patSigState.enabled = Boolean(url);
      patSigState.dataUrl = url;
      patSigState.signerName = document.getElementById("hp-fs-name").value.trim();
      patSigState.signerId = document.getElementById("hp-fs-id").value.trim();
      patSigState.signerRole = document.getElementById("hp-fs-role").value;
      patSigState.signedAt = url ? new Date().toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "";
      renderInlineSigControls();
      API.renderDocumentPreview();
      closeMod();
      if (url) API.showToast("Firma del paciente aplicada al documento.");
    });
  }

  let inlinePad = null;

  function renderInlineSigControls() {
    const actionsRow = document.querySelector("#view-documents .doc-action-buttons");
    if (!actionsRow) return;

    let box = document.getElementById("hp-patient-sig-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "hp-patient-sig-box";
      box.className = "hp-sig-box";
      actionsRow.parentElement.insertBefore(box, actionsRow);
    }

    const curType = (document.getElementById("doc-type-select") && document.getElementById("doc-type-select").value) || "";
    const isConsent = /consent/i.test(curType);
    box.classList.toggle("highlight-consent", isConsent);

    const pName = patSigState.signerName || (document.getElementById("doc-patient-name") && document.getElementById("doc-patient-name").value.trim()) || "";
    const pId = patSigState.signerId || (document.getElementById("doc-patient-id") && document.getElementById("doc-patient-id").value.trim()) || "";

    if (inlinePad) { inlinePad.destroy(); inlinePad = null; }

    box.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.45rem; flex-wrap:wrap;">
        <label class="checkbox-inline" style="font-weight:700 !important; color:var(--doc-primary);">
          <input type="checkbox" id="hp-sig-enable" ${patSigState.enabled ? "checked" : ""} />
          <span>✍️ Firma táctil del paciente ${isConsent ? "(Recomendado en Consentimiento)" : "(opcional)"}</span>
        </label>
        ${patSigState.dataUrl ? `<span class="badge-pill badge-drive-ok">✓ Firmado</span>` : ""}
      </div>

      <div id="hp-sig-body" class="${patSigState.enabled ? "" : "hidden"}" style="margin-top:0.55rem;">
        <div class="form-row cols-2" style="gap:0.45rem; margin-bottom:0.45rem;">
          <input type="text" id="hp-inline-name" value="${API.escapeHtml(pName)}" placeholder="Nombre del firmante" style="padding:0.38rem 0.55rem;font-size:0.78rem;" />
          <input type="text" id="hp-inline-id" value="${API.escapeHtml(pId)}" placeholder="Cédula / ID firmante" style="padding:0.38rem 0.55rem;font-size:0.78rem;" />
        </div>
        <div class="hp-canvas-wrap">
          <canvas id="hp-inline-canvas" class="hp-sig-canvas"></canvas>
          <span class="hp-canvas-hint">Firme aquí con dedo o mouse</span>
        </div>
        <div class="toolbar-inline" style="justify-content:space-between;">
          <button type="button" id="btn-hp-inline-clear" class="btn btn-xs btn-outline">↺ Limpiar</button>
          <button type="button" id="btn-hp-open-tablet" class="btn btn-xs btn-accent">📱 Modo Tablet (Pantalla Grande)</button>
        </div>
      </div>
    `;

    document.getElementById("hp-sig-enable").addEventListener("change", (e) => {
      patSigState.enabled = e.target.checked;
      if (!patSigState.signerName && document.getElementById("doc-patient-name")) {
        patSigState.signerName = document.getElementById("doc-patient-name").value.trim();
      }
      if (!patSigState.signerId && document.getElementById("doc-patient-id")) {
        patSigState.signerId = document.getElementById("doc-patient-id").value.trim();
      }
      renderInlineSigControls();
      API.renderDocumentPreview();
    });

    if (patSigState.enabled) {
      document.getElementById("hp-inline-name").addEventListener("input", (e) => {
        patSigState.signerName = e.target.value;
        API.renderDocumentPreview();
      });
      document.getElementById("hp-inline-id").addEventListener("input", (e) => {
        patSigState.signerId = e.target.value;
        API.renderDocumentPreview();
      });
      document.getElementById("btn-hp-open-tablet").addEventListener("click", openTabletSignatureModal);

      setTimeout(() => {
        const cvs = document.getElementById("hp-inline-canvas");
        if (!cvs) return;
        inlinePad = bindSignatureCanvas(cvs, patSigState.dataUrl, (url) => {
          patSigState.dataUrl = url;
          patSigState.signedAt = url ? new Date().toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "";
          API.renderDocumentPreview();
        });
      }, 25);

      document.getElementById("btn-hp-inline-clear").addEventListener("click", () => {
        if (inlinePad) inlinePad.clear();
        patSigState.dataUrl = "";
        patSigState.signedAt = "";
        API.renderDocumentPreview();
      });
    }
  }

  function patchSheetForPatientSignature() {
    if (Templates._hpPatSigPatched) return;
    Templates._hpPatSigPatched = true;

    const origRender = Templates.renderSheetHTML;
    Templates.renderSheetHTML = function (docData, profile) {
      let html = origRender(docData, profile);

      // Nunca inyectar firma del paciente en la vista previa en miniatura del diseñador de papelería
      if (docData && docData.isSamplePreview) return html;
      const sigSource = (docData && docData.patientSignature) ? docData.patientSignature : (patSigState.enabled && patSigState.dataUrl ? patSigState : null);
      if (!sigSource || !sigSource.dataUrl) return html;

      const sName = sigSource.signerName || (docData && docData.patientName) || "";
      const sId = sigSource.signerId || (docData && docData.patientId) || "";
      const sRole = sigSource.signerRole || "Paciente";
      const sTime = sigSource.signedAt || "";

      const patBlock = `
        <div class="hp-pat-sig-block">
          <img class="hp-pat-sig-img" src="${sigSource.dataUrl}" alt="Firma del paciente" />
          <div class="signature-line">Firma — ${API.escapeHtml(sRole)}</div>
          <div class="hp-pat-sig-meta">
            ${sName ? `<div>${API.escapeHtml(sName)}</div>` : ""}
            ${sId ? `<div>ID: ${API.escapeHtml(sId)}</div>` : ""}
            ${sTime ? `<div style="font-size:0.68rem;opacity:0.8;">Firmado: ${API.escapeHtml(sTime)}</div>` : ""}
          </div>
        </div>
      `;

      return html.replace(
        '<div class="sheet-signature-zone">',
        `<div class="sheet-signature-zone hp-dual-sig-zone">${patBlock}`
      );
    };
  }

  // ==================== 3. TELECONSULTA EN AGENDA ====================
  function mountTeleconsultInAppointmentModal() {
    const form = document.getElementById("appointment-form");
    const reasonEl = document.getElementById("appt-reason");
    if (!form || !reasonEl || document.getElementById("hp-tele-modal-box")) return;

    const box = document.createElement("div");
    box.id = "hp-tele-modal-box";
    box.className = "hp-tele-box";
    box.innerHTML = `
      <div class="form-row cols-2" style="margin-bottom:0.5rem;">
        <div class="form-group" style="margin-bottom:0;">
          <label for="hp-appt-modality">Modalidad de consulta</label>
          <select id="hp-appt-modality">
            <option value="presencial">🏥 Presencial en consultorio</option>
            <option value="teleconsulta">📹 Teleconsulta (Videollamada)</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;" id="hp-tele-platform-wrap">
          <label for="hp-appt-platform">Plataforma</label>
          <select id="hp-appt-platform">
            <option value="Google Meet">Google Meet</option>
            <option value="WhatsApp Video">WhatsApp Video</option>
            <option value="Zoom">Zoom</option>
          </select>
        </div>
      </div>
      <div id="hp-tele-link-row" class="hidden">
        <label for="hp-appt-link" style="font-size:0.78rem; font-weight:600; display:block; margin-bottom:0.25rem;">Enlace de videollamada (Meet / Zoom — opcional si es WhatsApp Video)</label>
        <div class="toolbar-inline">
          <input type="text" id="hp-appt-link" placeholder="https://meet.google.com/xxx-xxxx-xxx" style="flex:1;" />
          <button type="button" id="btn-hp-create-meet" class="btn btn-xs btn-primary" title="Abre una sala nueva de Google Meet para copiar su enlace">🔗 Crear Meet</button>
        </div>
      </div>
    `;

    reasonEl.parentElement.insertAdjacentElement("afterend", box);

    const modSel = document.getElementById("hp-appt-modality");
    const platWrap = document.getElementById("hp-tele-platform-wrap");
    const linkRow = document.getElementById("hp-tele-link-row");
    const syncTeleUI = () => {
      const isTele = modSel.value === "teleconsulta";
      platWrap.classList.toggle("hidden", !isTele);
      linkRow.classList.toggle("hidden", !isTele);
    };
    modSel.addEventListener("change", syncTeleUI);
    syncTeleUI();

    document.getElementById("btn-hp-create-meet").addEventListener("click", () => {
      window.open("https://meet.google.com/new", "_blank", "noopener");
      API.showToast("Sala de Google Meet abierta. Copia el enlace y pégalo aquí.");
    });

    // Adjuntar modalidad y enlace a la cita recién guardada
    form.addEventListener("submit", () => {
      const modality = modSel.value;
      const platform = document.getElementById("hp-appt-platform").value;
      const teleLink = document.getElementById("hp-appt-link").value.trim();
      setTimeout(() => {
        const ws = API.getWorkspace();
        if (!ws || !ws.appointments || !ws.appointments.length) return;
        const newest = ws.appointments[ws.appointments.length - 1];
        if (newest && modality === "teleconsulta") {
          newest.modality = "teleconsulta";
          newest.telePlatform = platform;
          newest.teleLink = teleLink;
          API.saveAndRefresh();
          enrichDayAppointmentsList();
        }
        modSel.value = "presencial";
        document.getElementById("hp-appt-link").value = "";
        syncTeleUI();
      }, 20);
    });
  }

  function enrichDayAppointmentsList() {
    const list = document.getElementById("day-appointments-list");
    const ws = API.getWorkspace();
    if (!list || !ws) return;

    list.querySelectorAll(".appt-item").forEach((itemEl) => {
      if (itemEl.dataset.hpTeleDone) return;
      const delBtn = itemEl.querySelector("[data-del-appt]");
      const apptId = delBtn ? delBtn.dataset.delAppt : "";
      const appt = (ws.appointments || []).find((a) => a.id === apptId);
      if (!appt || appt.modality !== "teleconsulta") return;
      itemEl.dataset.hpTeleDone = "1";

      const timeEl = itemEl.querySelector(".appt-time");
      if (timeEl) {
        const badge = document.createElement("span");
        badge.className = "hp-tele-badge";
        badge.textContent = `📹 Teleconsulta (${appt.telePlatform || "Video"})`;
        timeEl.appendChild(badge);
      }

      const leftCol = itemEl.firstElementChild;
      if (leftCol) {
        const bar = document.createElement("div");
        bar.className = "hp-tele-actions";
        const pat = appt.patientId ? (ws.patients || []).find((p) => p.id === appt.patientId) : null;
        const rawPhone = pat && pat.phone ? pat.phone.replace(/\D/g, "") : "";
        const phone = rawPhone.length === 10 ? `1${rawPhone}` : rawPhone;

        const joinBtn = document.createElement("button");
        joinBtn.type = "button";
        joinBtn.className = "btn btn-xs btn-primary";
        joinBtn.textContent = appt.teleLink ? "🎥 Entrar a sala" : "🎥 Abrir Meet";
        joinBtn.addEventListener("click", () => {
          window.open(appt.teleLink || "https://meet.google.com/new", "_blank", "noopener");
        });

        const waBtn = document.createElement("button");
        waBtn.type = "button";
        waBtn.className = "btn btn-xs btn-success";
        waBtn.textContent = "📲 Enviar enlace WhatsApp";
        waBtn.addEventListener("click", () => {
          const docName = (ws.profile && ws.profile.doctorName) || "su médico";
          const linkLine = appt.teleLink
            ? `\n🔗 Enlace de videollamada: ${appt.teleLink}`
            : `\n📲 Modalidad: Videollamada por ${appt.telePlatform || "WhatsApp Video"}`;
          const msg =
            `Hola ${appt.patientName}, le recordamos su *Teleconsulta* con *${docName}*:\n` +
            `📅 Fecha: ${Templates.formatDateDisplay(appt.date)}\n` +
            `🕒 Hora: ${appt.time || ""}${linkLine}\n\n` +
            `Por favor conéctese 5 minutos antes en un lugar con buena conexión.`;
          const url = phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
          window.open(url, "_blank", "noopener");
        });

        bar.appendChild(joinBtn);
        bar.appendChild(waBtn);
        leftCol.appendChild(bar);
      }
    });
  }

  function observeAppointmentsList() {
    const list = document.getElementById("day-appointments-list");
    if (!list || list.dataset.hpObserved) return;
    list.dataset.hpObserved = "1";
    const obs = new MutationObserver(() => enrichDayAppointmentsList());
    obs.observe(list, { childList: true });
    enrichDayAppointmentsList();
  }

  // ==================== 4. DATOS FISCALES RD (RNC / NCF OPCIONAL) Y RECIBO FISCAL ====================
  function ensureFiscalConfig(ws) {
    if (!ws) return null;
    if (!ws.fiscalRD || typeof ws.fiscalRD !== "object") {
      ws.fiscalRD = {
        enabled: false,
        rnc: "",
        businessName: "",
        defaultSeries: "B02",
        nextSeq: 1,
        autoIncrement: true,
        receipts: []
      };
    }
    const f = ws.fiscalRD;
    if (!Array.isArray(f.receipts)) f.receipts = [];
    if (isNaN(Number(f.nextSeq)) || Number(f.nextSeq) < 1) f.nextSeq = 1;
    return f;
  }

  function formatNCF(series, seq) {
    const s = String(series || "B02").toUpperCase();
    const num = String(Math.max(1, Number(seq || 1))).padStart(8, "0");
    return `${s}${num}`;
  }

  function renderFiscalSettingsCard() {
    const form = document.getElementById("settings-form");
    const ws = API.getWorkspace();
    if (!form || !ws) return;
    const f = ensureFiscalConfig(ws);

    let card = document.getElementById("hp-fiscal-settings-card");
    if (!card) {
      card = document.createElement("div");
      card.id = "hp-fiscal-settings-card";
      card.className = "card settings-full-width";
      form.appendChild(card);
    }

    card.innerHTML = `
      <div class="card-header wrap">
        <div>
          <h4>🧾 Comprobante Fiscal RD (RNC / NCF — Opcional)</h4>
          <p class="card-subtitle">Configura tu RNC y secuencia de NCF si emites recibos con comprobante fiscal en República Dominicana.</p>
        </div>
        <button type="button" id="btn-hp-open-fiscal-from-set" class="btn btn-sm btn-primary">🧾 Emitir Recibo con NCF</button>
      </div>

      <div class="form-row cols-3">
        <div class="form-group">
          <label for="hp-f-rnc">RNC / Cédula Fiscal del Médico o Centro</label>
          <input type="text" id="hp-f-rnc" value="${API.escapeHtml(f.rnc)}" placeholder="Ej. 1-31-12345-6 o 031-0000000-0" />
        </div>
        <div class="form-group">
          <label for="hp-f-bname">Razón Social (opcional)</label>
          <input type="text" id="hp-f-bname" value="${API.escapeHtml(f.businessName)}" placeholder="Si aplica nombre de SRL / Consultorio" />
        </div>
        <div class="form-group">
          <label for="hp-f-series">Tipo de NCF por defecto</label>
          <select id="hp-f-series">
            <option value="B02" ${f.defaultSeries === "B02" ? "selected" : ""}>B02 — Factura de Consumo</option>
            <option value="B01" ${f.defaultSeries === "B01" ? "selected" : ""}>B01 — Crédito Fiscal</option>
            <option value="B14" ${f.defaultSeries === "B14" ? "selected" : ""}>B14 — Regímenes Especiales</option>
            <option value="B15" ${f.defaultSeries === "B15" ? "selected" : ""}>B15 — Comprobante Gubernamental</option>
          </select>
        </div>
      </div>

      <div class="form-row cols-3" style="align-items:end;">
        <div class="form-group" style="margin-bottom:0;">
          <label for="hp-f-seq">Próximo correlativo NCF (vista: <strong id="hp-f-ncf-preview">${formatNCF(f.defaultSeries, f.nextSeq)}</strong>)</label>
          <input type="number" id="hp-f-seq" min="1" value="${Number(f.nextSeq || 1)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="checkbox-inline">
            <input type="checkbox" id="hp-f-autoinc" ${f.autoIncrement !== false ? "checked" : ""} />
            <span>Auto-incrementar NCF tras emitir recibo</span>
          </label>
        </div>
        <div style="text-align:right;">
          <button type="button" id="btn-hp-save-fiscal" class="btn btn-sm btn-accent">💾 Guardar Datos Fiscales</button>
        </div>
      </div>
    `;

    const updatePrev = () => {
      const ser = document.getElementById("hp-f-series").value;
      const sq = document.getElementById("hp-f-seq").value;
      document.getElementById("hp-f-ncf-preview").textContent = formatNCF(ser, sq);
    };
    document.getElementById("hp-f-series").addEventListener("change", updatePrev);
    document.getElementById("hp-f-seq").addEventListener("input", updatePrev);

    document.getElementById("btn-hp-save-fiscal").addEventListener("click", () => {
      f.rnc = document.getElementById("hp-f-rnc").value.trim();
      f.businessName = document.getElementById("hp-f-bname").value.trim();
      f.defaultSeries = document.getElementById("hp-f-series").value;
      f.nextSeq = Math.max(1, Number(document.getElementById("hp-f-seq").value || 1));
      f.autoIncrement = document.getElementById("hp-f-autoinc").checked;
      f.enabled = Boolean(f.rnc);
      API.saveAndRefresh();
      API.showToast("Datos fiscales (RNC / NCF) guardados y sincronizados.");
    });

    document.getElementById("btn-hp-open-fiscal-from-set").addEventListener("click", () => openFiscalReceiptModal(null));
  }

  function openFiscalReceiptModal(pat) {
    const ws = API.getWorkspace();
    if (!ws) return;
    const f = ensureFiscalConfig(ws);
    const activePat = pat || API.getActivePatient();

    let modal = document.getElementById("modal-hp-fiscal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-hp-fiscal";
      modal.className = "modal-backdrop hidden";
      document.body.appendChild(modal);
    }

    const defaultNcf = formatNCF(f.defaultSeries, f.nextSeq);
    const today = Storage.getTodayISO();

    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4>🧾 Emitir Recibo / Comprobante Fiscal (RNC / NCF)</h4>
          <button type="button" class="icon-btn" id="btn-close-hp-fiscal">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-row cols-3">
            <div class="form-group">
              <label for="hp-rc-ncf">NCF (Opcional)</label>
              <input type="text" id="hp-rc-ncf" value="${API.escapeHtml(defaultNcf)}" />
            </div>
            <div class="form-group">
              <label for="hp-rc-date">Fecha</label>
              <input type="date" id="hp-rc-date" value="${today}" />
            </div>
            <div class="form-group">
              <label for="hp-rc-currency">Moneda</label>
              <select id="hp-rc-currency">
                <option value="RD$">RD$ (Pesos)</option>
                <option value="US$">US$ (Dólares)</option>
              </select>
            </div>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="hp-rc-client">Paciente / Razón Social Cliente *</label>
              <input type="text" id="hp-rc-client" value="${API.escapeHtml(activePat ? activePat.name : "")}" placeholder="Nombre completo o empresa" />
            </div>
            <div class="form-group">
              <label for="hp-rc-client-rnc">Cédula / RNC del Cliente</label>
              <input type="text" id="hp-rc-client-rnc" value="${API.escapeHtml(activePat ? activePat.cedula || "" : "")}" placeholder="000-0000000-0" />
            </div>
          </div>

          <div class="form-row cols-3">
            <div class="form-group">
              <label for="hp-rc-concept">Concepto / Servicio *</label>
              <input type="text" id="hp-rc-concept" value="Consulta Médica Especializada" />
            </div>
            <div class="form-group">
              <label for="hp-rc-ars">Seguro / ARS (opcional)</label>
              <input type="text" id="hp-rc-ars" value="${API.escapeHtml(activePat ? activePat.insurance || "" : "")}" placeholder="Privado / ARS Humano..." />
            </div>
            <div class="form-group">
              <label for="hp-rc-method">Forma de Pago</label>
              <select id="hp-rc-method">
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Copago ARS">Copago ARS</option>
              </select>
            </div>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="hp-rc-amount">Monto Cobrado *</label>
              <input type="number" step="0.01" id="hp-rc-amount" placeholder="Ej. 2500" />
            </div>
            <div class="form-group">
              <label for="hp-rc-notes">Observación (Autorización ARS / Referencia)</label>
              <input type="text" id="hp-rc-notes" placeholder="Ej. Aut. ARS #123456" />
            </div>
          </div>

          <div id="hp-rc-live-preview" class="hp-fiscal-preview"></div>

          <div class="modal-footer">
            <button type="button" class="btn btn-outline" id="btn-cancel-hp-fiscal">Cerrar</button>
            <button type="button" class="btn btn-primary" id="btn-print-hp-fiscal">🖨️ Imprimir / Guardar PDF</button>
          </div>
        </div>
      </div>
    `;

    const buildReceiptHTML = () => {
      const ncf = document.getElementById("hp-rc-ncf").value.trim();
      const dt = Templates.formatDateDisplay(document.getElementById("hp-rc-date").value);
      const cur = document.getElementById("hp-rc-currency").value;
      const client = document.getElementById("hp-rc-client").value.trim() || "—";
      const clientRnc = document.getElementById("hp-rc-client-rnc").value.trim() || "—";
      const concept = document.getElementById("hp-rc-concept").value.trim() || "Consulta Médica";
      const ars = document.getElementById("hp-rc-ars").value.trim() || "Privado";
      const method = document.getElementById("hp-rc-method").value;
      const amt = Number(document.getElementById("hp-rc-amount").value || 0);
      const amtFmt = amt.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const notes = document.getElementById("hp-rc-notes").value.trim();

      const issuer = f.businessName || ws.profile.doctorName || "Consultorio Médico";
      return `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; flex-wrap:wrap; border-bottom:1.5px solid #e2e8f0; padding-bottom:0.7rem;">
          <div>
            <strong style="font-size:1.05rem; color:#0c2951;">${API.escapeHtml(issuer)}</strong>
            <div style="font-size:0.78rem; color:#475569;">${API.escapeHtml(ws.profile.specLine1 || "")} ${ws.profile.city ? `• ${API.escapeHtml(ws.profile.city)}` : ""}</div>
            ${f.rnc ? `<div style="font-size:0.8rem; font-weight:700; color:#0c2951;">RNC / Cédula: ${API.escapeHtml(f.rnc)}</div>` : ""}
            ${ws.profile.phone ? `<div style="font-size:0.76rem; color:#64748b;">Tel: ${API.escapeHtml(ws.profile.phone)}</div>` : ""}
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800; color:#0c2951; font-size:0.9rem;">RECIBO DE CONSULTA</div>
            ${ncf ? `<div style="font-size:0.82rem; font-weight:700; color:#bb964f;">NCF: ${API.escapeHtml(ncf)}</div>` : ""}
            <div style="font-size:0.78rem; color:#475569;">Fecha: ${API.escapeHtml(dt)}</div>
          </div>
        </div>

        <div class="hp-fiscal-grid">
          <div><strong>Cliente / Paciente:</strong> ${API.escapeHtml(client)}</div>
          <div><strong>Cédula / RNC:</strong> ${API.escapeHtml(clientRnc)}</div>
          <div><strong>Seguro / ARS:</strong> ${API.escapeHtml(ars)}</div>
          <div><strong>Forma de Pago:</strong> ${API.escapeHtml(method)}</div>
        </div>

        <table style="width:100%; border-collapse:collapse; margin-top:0.5rem; font-size:0.84rem;">
          <thead>
            <tr style="background:#0c2951; color:#ffffff;">
              <th style="text-align:left; padding:6px 9px;">Descripción del Servicio</th>
              <th style="text-align:right; padding:6px 9px;">Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:8px 9px; border-bottom:1px solid #e2e8f0;">${API.escapeHtml(concept)}${notes ? `<br/><small style="color:#64748b;">${API.escapeHtml(notes)}</small>` : ""}</td>
              <td style="padding:8px 9px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${API.escapeHtml(cur)} ${amtFmt}</td>
            </tr>
            <tr>
              <td style="padding:8px 9px; text-align:right; font-weight:800; color:#0c2951;">TOTAL PAGADO (Exento de ITBIS — Servicios de Salud):</td>
              <td style="padding:8px 9px; text-align:right; font-weight:800; font-size:1rem; color:#0c2951;">${API.escapeHtml(cur)} ${amtFmt}</td>
            </tr>
          </tbody>
        </table>
      `;
    };

    const refreshPrev = () => {
      document.getElementById("hp-rc-live-preview").innerHTML = buildReceiptHTML();
    };
    ["hp-rc-ncf", "hp-rc-date", "hp-rc-currency", "hp-rc-client", "hp-rc-client-rnc", "hp-rc-concept", "hp-rc-ars", "hp-rc-method", "hp-rc-amount", "hp-rc-notes"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", refreshPrev);
      if (el) el.addEventListener("change", refreshPrev);
    });
    refreshPrev();

    const closeIt = () => API.closeModal("modal-hp-fiscal");
    document.getElementById("btn-close-hp-fiscal").addEventListener("click", closeIt);
    document.getElementById("btn-cancel-hp-fiscal").addEventListener("click", closeIt);

    document.getElementById("btn-print-hp-fiscal").addEventListener("click", () => {
      const ncfUsed = document.getElementById("hp-rc-ncf").value.trim();
      const amt = Number(document.getElementById("hp-rc-amount").value || 0);
      if (!(amt > 0)) {
        API.showToast("Ingresa el monto cobrado para emitir el recibo.");
        return;
      }

      f.receipts.unshift({
        id: "frec_" + Date.now(),
        ncf: ncfUsed,
        date: document.getElementById("hp-rc-date").value,
        client: document.getElementById("hp-rc-client").value.trim(),
        clientRnc: document.getElementById("hp-rc-client-rnc").value.trim(),
        concept: document.getElementById("hp-rc-concept").value.trim(),
        currency: document.getElementById("hp-rc-currency").value,
        amount: amt,
        method: document.getElementById("hp-rc-method").value
      });

      if (f.autoIncrement !== false && ncfUsed === defaultNcf) {
        f.nextSeq = Number(f.nextSeq || 1) + 1;
      }
      API.saveAndRefresh();

      const htmlBody = buildReceiptHTML();
      const win = window.open("", "_blank", "width=820,height=650");
      if (win) {
        win.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Recibo ${API.escapeHtml(ncfUsed)}</title><style>body{font-family:Inter,Segoe UI,Arial,sans-serif;padding:28px;color:#0f172a;} .hp-fiscal-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 16px;margin:14px 0;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:13px;}</style></head><body>${htmlBody}<div style="margin-top:42px;display:flex;justify-content:space-between;font-size:12px;color:#475569;"><div style="width:210px;border-top:1px solid #334155;padding-top:4px;text-align:center;">Recibido conforme</div><div style="width:210px;border-top:1px solid #334155;padding-top:4px;text-align:center;">Firma y Sello</div></div></body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 220);
      } else {
        API.showToast("Permite ventanas emergentes para imprimir el recibo fiscal.");
      }

      closeIt();
      renderFiscalSettingsCard();
      API.showToast(`Recibo fiscal${ncfUsed ? ` (${ncfUsed})` : ""} registrado.`);
    });

    API.openModal("modal-hp-fiscal");
  }

  function mountPatientChartFiscalBtn() {
    const topbar = document.querySelector("#patient-chart-panel .chart-topbar .toolbar-inline");
    if (!topbar || document.getElementById("btn-hp-chart-fiscal")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btn-hp-chart-fiscal";
    btn.className = "btn btn-outline btn-sm";
    btn.textContent = "🧾 Recibo NCF";
    btn.addEventListener("click", () => openFiscalReceiptModal(API.getActivePatient()));
    topbar.insertBefore(btn, topbar.firstChild);
  }

  // ==================== 5. HOOKS DE DOCUMENTOS Y ARRANCADO ====================
  patchSheetForPatientSignature();

  if (typeof API.onDocumentSaved === "function") {
    API.onDocumentSaved((savedDoc, pat) => {
      if (savedDoc && patSigState.enabled && patSigState.dataUrl) {
        savedDoc.patientSignature = {
          dataUrl: patSigState.dataUrl,
          signerName: patSigState.signerName || (pat && pat.name) || "",
          signerId: patSigState.signerId || (pat && pat.cedula) || "",
          signerRole: patSigState.signerRole || "Paciente",
          signedAt: patSigState.signedAt || ""
        };
      }
    });
  }

  if (typeof API.onDocumentReopen === "function") {
    API.onDocumentReopen((doc) => {
      if (doc && doc.patientSignature && doc.patientSignature.dataUrl) {
        patSigState.enabled = true;
        patSigState.dataUrl = doc.patientSignature.dataUrl;
        patSigState.signerName = doc.patientSignature.signerName || "";
        patSigState.signerId = doc.patientSignature.signerId || "";
        patSigState.signerRole = doc.patientSignature.signerRole || "Paciente";
        patSigState.signedAt = doc.patientSignature.signedAt || "";
      } else {
        patSigState.enabled = false;
        patSigState.dataUrl = "";
        patSigState.signerName = "";
        patSigState.signerId = "";
        patSigState.signedAt = "";
      }
      renderInlineSigControls();
      API.renderDocumentPreview();
    });
  }

  API.onAppLaunch(function (ws) {
    injectPremiumStyles();
    ensureFiscalConfig(ws);
    renderInlineSigControls();
    mountTeleconsultInAppointmentModal();
    observeAppointmentsList();
    renderFiscalSettingsCard();
    mountPatientChartFiscalBtn();

    const resetPatSig = (enableForConsent) => {
      patSigState.enabled = Boolean(enableForConsent);
      patSigState.dataUrl = "";
      patSigState.signerName = (document.getElementById("doc-patient-name") && document.getElementById("doc-patient-name").value.trim()) || "";
      patSigState.signerId = (document.getElementById("doc-patient-id") && document.getElementById("doc-patient-id").value.trim()) || "";
      patSigState.signerRole = "Paciente";
      patSigState.signedAt = "";
      renderInlineSigControls();
    };

    // Actualizar y aislar firma cuando cambia la plantilla en Documentos
    const strip = document.getElementById("template-selector-strip");
    if (strip && !strip.dataset.hpSigHooked) {
      strip.dataset.hpSigHooked = "1";
      strip.addEventListener("click", (ev) => {
        if (!ev.target.closest("[data-select-tpl]")) return;
        setTimeout(() => {
          const curType = (document.getElementById("doc-type-select") && document.getElementById("doc-type-select").value) || "";
          const isConsent = /consent/i.test(curType);
          resetPatSig(isConsent);
          API.renderDocumentPreview();
        }, 25);
      });
    }

    // Al cambiar de paciente en el desplegable de Documentos, limpiar cualquier firma previa para evitar fugas entre pacientes
    const patSel = document.getElementById("doc-patient-select");
    if (patSel && !patSel.dataset.hpSigHooked) {
      patSel.dataset.hpSigHooked = "1";
      patSel.addEventListener("change", () => {
        const curType = (document.getElementById("doc-type-select") && document.getElementById("doc-type-select").value) || "";
        resetPatSig(/consent/i.test(curType));
        API.renderDocumentPreview();
      });
    }

    // Al abrir un documento directo desde la barra rápida del expediente del paciente
    if (!document.body.dataset.hpOrderEventHooked) {
      document.body.dataset.hpOrderEventHooked = "1";
      window.addEventListener("meddesk:order-opened", (e) => {
        const tplKey = (e && e.detail && e.detail.templateKey) || "";
        resetPatSig(/consent/i.test(tplKey));
        API.renderDocumentPreview();
      });
    }

    // Limpiar firma al cerrar sesión
    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn && !logoutBtn.dataset.hpSigHooked) {
      logoutBtn.dataset.hpSigHooked = "1";
      logoutBtn.addEventListener("click", () => {
        if (inlinePad) { inlinePad.destroy(); inlinePad = null; }
        patSigState.enabled = false;
        patSigState.dataUrl = "";
        patSigState.signerName = "";
        patSigState.signerId = "";
        patSigState.signedAt = "";
      });
    }

    const settingsNav = document.querySelector('.nav-item[data-view="settings"]');
    if (settingsNav && !settingsNav.dataset.hpFiscalHooked) {
      settingsNav.dataset.hpFiscalHooked = "1";
      settingsNav.addEventListener("click", () => setTimeout(renderFiscalSettingsCard, 30));
    }
  });

  window.MedDeskApp.PremiumTools = {
    openTabletSignatureModal,
    openFiscalReceiptModal
  };

  if (document.readyState !== "loading") injectPremiumStyles();
  else document.addEventListener("DOMContentLoaded", injectPremiumStyles);
})();
