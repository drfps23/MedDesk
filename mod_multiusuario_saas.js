// ============================================================================
// MÓDULO 8 — mod_multiusuario_saas.js (V2.10 — Panel Admin Exclusivo + KPIs + PayPal / Tarjeta y Banreservas)
// - Múltiples Consultorios/Sedes + selector rápido en barra superior
// - Modo Recepción / Secretaria protegido por PIN del médico
// - Portero Central de Suscripciones conectado a Google Sheets + Apps Script:
//   • Registro automático de nuevos médicos (Prueba gratis o pago inmediato)
//   • Período de gracia automático (por defecto 2 días tras vencer)
//   • Suspensión automática al concluir la gracia (nunca borra Google Drive)
//   • Pantalla de Pago híbrida: Transferencia directa a Banreservas (copiar
//     cuenta + comprobante por WhatsApp) + botón opcional de Pago con Tarjeta
//   • Panel Admin SaaS en vivo (renovar +30d / +1 año, suspender y editar
//     datos de Banreservas, precios y días de gracia directo en Google Sheets)
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, CONFIG, Drive, Storage, Templates } = window.MedDeskApp;

  // --------------------------------------------------------------------------
  // PEGA AQUÍ LA URL DE TU APLICACIÓN WEB DE GOOGLE APPS SCRIPT CUANDO LA CREES
  // Ejemplo: "https://script.google.com/macros/s/AKfycbx.../exec"
  // --------------------------------------------------------------------------
  const SAAS_REGISTRY_URL = "https://script.google.com/macros/s/AKfycbxdu_6RFLBgmy9EAFZQx4UJifmRK0Hg30s6Xsvgy232q8N_uI61XMDileZE--zXij02/exec";

  const RECEPTION_SESSION_KEY = "meddesk_reception_mode_v1";
  const LICENSE_SALT = "MDK-SAAS-2026-DRFP-SIG";

  const DEFAULT_PAYMENT_CFG = {
    banco: "Banreservas",
    titular: "Dr. Fausto Paniagua",
    tipo_cuenta: "Cuenta de Ahorros",
    numero_cuenta: "Configura tu cuenta en Google Sheets (Config_Pagos)",
    cedula_rnc: "",
    whatsapp_soporte: "809-481-2570",
    dias_prueba_nuevos: "3",
    dias_gracia_defecto: "2",
    precio_mensual: "RD$ 1,500 / mes",
    precio_anual: "RD$ 12,500 / año",
    precio_clinica: "RD$ 3,000 / mes",
    link_pago_tarjeta_mensual: "",
    link_pago_tarjeta_anual: "",
    link_pago_tarjeta_clinica: "",
    paypal_plan_mensual: "",
    paypal_plan_anual: "",
    paypal_plan_clinica: ""
  };

  let activeMultiTab = "clinics";
  let editingClinicId = null;
  let editingClientId = null;

  let liveSubState = null;
  let livePaymentCfg = Object.assign({}, DEFAULT_PAYMENT_CFG);
  let liveAdminSheetUrl = "";
  let liveAdminSubscribers = null;
  let selectedPayPlan = "PRO_MENSUAL";
  let adminFilterStatus = "ALL";

  // ==================== 1. UTILIDADES ====================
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
    const [, planCode, dateStr] = parts;
    if (!/^\d{8}$/.test(dateStr)) return { valid: false, reason: "Fecha de vigencia inválida en la llave." };
    const isoDate = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
    if (generateLicenseKey(email, planCode, isoDate) !== parts.join("-")) {
      return { valid: false, reason: "La llave no corresponde a este correo electrónico." };
    }
    if (isoDate < Storage.getTodayISO()) {
      return { valid: false, expired: true, planCode, expiresAt: isoDate, reason: `Licencia vencida el ${Templates.formatDateDisplay(isoDate)}.` };
    }
    return { valid: true, planCode, expiresAt: isoDate };
  }

  function normalizeWaPhone(raw) {
    const d = String(raw || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.length === 10 && /^(809|829|849)/.test(d)) return "1" + d;
    if (d.length === 11 && d.startsWith("04")) return "58" + d.slice(1);
    return d;
  }

  function getShieldSrc() {
    const img = document.querySelector(".platform-badge img");
    return img ? img.src : "";
  }

  function canonicalEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    const parts = clean.split("@");
    if (parts.length !== 2) return clean;
    const domain = parts[1] === "googlemail.com" ? "gmail.com" : parts[1];
    const local = domain === "gmail.com" ? parts[0].replace(/\./g, "") : parts[0];
    return `${local}@${domain}`;
  }

  function isVerifiedOwner(ws) {
    if (!ws || !Drive || typeof Drive.hasSession !== "function" || !Drive.hasSession()) return false;
    const gUser = typeof Drive.getUser === "function" ? Drive.getUser() : null;
    const authEmail = (gUser && gUser.email) ? gUser.email : "";
    const ownerCanon = canonicalEmail(CONFIG.OWNER_EMAIL);
    if (canonicalEmail(authEmail) === ownerCanon) return true;
    if ((!authEmail || authEmail === "medico@gmail.com") && canonicalEmail(ws.accountEmail) === ownerCanon) return true;
    return false;
  }

  function isReceptionMode() {
    try { return sessionStorage.getItem(RECEPTION_SESSION_KEY) === "1"; } catch (e) { return false; }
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
        clinics: [{
          id: "cli_main",
          name: "Consultorio Principal",
          city: p.city || "",
          address: agAddr || (p.city ? `Consultorio — ${p.city}` : ""),
          phone: p.phone || "",
          hours: "Lun–Vie 9:00 AM – 5:00 PM",
          showInFooter: false
        }],
        doctorPinHash: "",
        secretaryName: "Recepción / Asistente",
        license: { plan: isVerifiedOwner(ws) ? "OWNER" : "TRIAL", key: "", expiresAt: "" },
        saasAdmin: { apiUrl: "", adminSecret: "" },
        saasClients: []
      };
    }

    const mc = ws.multiClinic;
    if (!Array.isArray(mc.clinics) || !mc.clinics.length) {
      mc.clinics = [{
        id: "cli_main", name: "Consultorio Principal",
        city: (ws.profile && ws.profile.city) || "", address: "",
        phone: (ws.profile && ws.profile.phone) || "", hours: "", showInFooter: false
      }];
    }
    if (!mc.activeClinicId || !mc.clinics.some((c) => c.id === mc.activeClinicId)) mc.activeClinicId = mc.clinics[0].id;
    if (!mc.license) mc.license = { plan: isVerifiedOwner(ws) ? "OWNER" : "TRIAL", key: "", expiresAt: "" };
    if (!mc.saasAdmin) mc.saasAdmin = { apiUrl: "", adminSecret: "" };
    if (!Array.isArray(mc.saasClients)) mc.saasClients = [];
    return mc;
  }

  function getActiveRegistryUrl(ws) {
    const mc = ws ? ensureMultiClinic(ws) : null;
    const saved = (mc && mc.saasAdmin && mc.saasAdmin.apiUrl) ? mc.saasAdmin.apiUrl.trim() : "";
    return (SAAS_REGISTRY_URL || saved || "").trim();
  }

  function getActiveClinic(ws) {
    const mc = ensureMultiClinic(ws);
    if (!mc) return null;
    return mc.clinics.find((c) => c.id === mc.activeClinicId) || mc.clinics[0] || null;
  }

  function applyActiveClinicToWorkspace(ws, silent) {
    const cli = getActiveClinic(ws);
    if (!cli || !ws) return;
    if (cli.city) ws.profile.city = cli.city;
    if (cli.phone) ws.profile.phone = cli.phone;
    if (ws.agendaConfig) ws.agendaConfig.clinicAddress = cli.address ? `${cli.name} — ${cli.address}` : cli.name;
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

  // ==================== 2. COMUNICACIÓN CON GOOGLE APPS SCRIPT ====================
  async function callRegistryGet(baseUrl, paramsObj) {
    const qs = new URLSearchParams();
    Object.keys(paramsObj || {}).forEach((k) => {
      if (paramsObj[k] != null && paramsObj[k] !== "") qs.set(k, String(paramsObj[k]));
    });
    const sep = baseUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${baseUrl}${sep}${qs.toString()}`, { method: "GET" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  async function callRegistryPost(baseUrl, payloadObj) {
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payloadObj || {})
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  // ==================== 3. ESTILOS Y PARCHE DE PIE DE PAPELERÍA ====================
  function injectMultiStyles() {
    if (document.getElementById("mod-multi-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-multi-styles";
    style.textContent = `
      .topbar-clinic-select { width:auto !important; max-width:195px; padding:0.34rem 0.65rem !important; font-size:0.76rem !important; font-weight:600; border-radius:99px !important; border:1px solid var(--border-color) !important; background:var(--bg-subtle) !important; color:var(--doc-primary) !important; cursor:pointer; }
      .reception-banner { background:linear-gradient(90deg,#92400e 0%,#b45309 100%); color:#fff; padding:0.55rem 1.25rem; display:flex; align-items:center; justify-content:space-between; gap:0.8rem; flex-wrap:wrap; font-size:0.82rem; font-weight:600; }
      .sub-alert-banner { padding:0.62rem 1.25rem; display:flex; align-items:center; justify-content:space-between; gap:0.8rem; flex-wrap:wrap; font-size:0.82rem; font-weight:600; }
      .sub-alert-banner.is-grace { background:linear-gradient(90deg,#b45309 0%,#d97706 100%); color:#fff; }
      .sub-alert-banner.is-soon { background:#eff6ff; color:#1e3a8a; border-bottom:1px solid #bfdbfe; }
      .clinic-cards-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:0.9rem; }
      .clinic-card { border:1.5px solid var(--border-color); border-radius:var(--radius-md); padding:1rem; background:#fff; display:flex; flex-direction:column; justify-content:space-between; gap:0.7rem; }
      .clinic-card.is-active { border-color:var(--doc-primary); box-shadow:0 4px 14px rgba(12,41,81,0.12); background:#fafcff; }
      .license-hero { border:1px solid var(--border-color); border-left:5px solid var(--doc-accent); border-radius:var(--radius-md); padding:1.15rem 1.25rem; background:#fff; display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin-bottom:1rem; }
      .license-key-code { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; background:#f1f5f9; border:1px solid #cbd5e1; padding:3px 8px; border-radius:5px; font-size:0.78rem; font-weight:700; color:var(--doc-primary); }
      .sheet-clinic-subfooter { background:rgba(12,41,81,0.92); color:rgba(255,255,255,0.92); text-align:center; font-size:0.76rem; padding:4px 24px 8px; letter-spacing:0.02em; }
      .paywall-overlay { position:fixed; inset:0; z-index:9999; background:radial-gradient(circle at top right,#1a3f73 0%,#0c2951 55%,#071b36 100%); overflow-y:auto; padding:1.5rem 1rem; display:flex; align-items:flex-start; justify-content:center; }
      .paywall-card { width:100%; max-width:780px; background:#fff; border-radius:16px; box-shadow:0 28px 70px rgba(0,0,0,0.42); overflow:hidden; margin:auto 0; }
      .paywall-top-navy { height:10px; background:#0c2951; }
      .paywall-top-gold { height:3px; background:#bb964f; margin-top:2px; }
      .paywall-header { padding:1.35rem 1.7rem 1.05rem; border-bottom:1px solid var(--border-color); display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; }
      .paywall-brand { display:flex; align-items:center; gap:0.85rem; }
      .paywall-shield { width:52px; height:52px; border-radius:12px; border:1px solid var(--border-color); padding:4px; background:#fff; flex-shrink:0; }
      .paywall-shield img { width:100%; height:100%; object-fit:contain; display:block; }
      .paywall-body { padding:1.3rem 1.7rem 1.6rem; }
      .paywall-status-alert { background:#fffbeb; border:1px solid #fcd34d; border-left:4px solid #d97706; border-radius:8px; padding:0.85rem 1rem; font-size:0.86rem; color:#78350f; margin-bottom:1.05rem; }
      .paywall-plans-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:0.7rem; margin-bottom:1.1rem; }
      .paywall-plan-opt { border:1.8px solid var(--border-color); border-radius:10px; padding:0.85rem; background:#fff; cursor:pointer; text-align:left; transition:all 0.14s; font-family:inherit; }
      .paywall-plan-opt:hover { border-color:#0c2951; }
      .paywall-plan-opt.active { border-color:#0c2951; background:#f0f5fb; box-shadow:0 0 0 2px rgba(12,41,81,0.12); }
      .paywall-plan-name { font-size:0.77rem; font-weight:700; color:#64748b; text-transform:uppercase; display:block; }
      .paywall-plan-price { font-size:1.04rem; font-weight:800; color:#0c2951; display:block; margin:3px 0 1px; }
      .paywall-plan-usd { font-size:0.76rem; font-weight:700; color:#0070ba; display:block; margin-bottom:3px; }
      .paywall-plan-sub { font-size:0.73rem; color:#475569; display:block; }
      .bank-box { border:1.5px solid #cbd5e1; border-left:5px solid #bb964f; border-radius:10px; padding:1rem 1.15rem; background:#fffdf9; margin-bottom:1rem; }
      .bank-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:0.5rem 1rem; margin:0.6rem 0 0.85rem; font-size:0.86rem; }
      .bank-account-copy { display:flex; align-items:center; justify-content:space-between; gap:0.6rem; background:#fff; border:1px dashed #bb964f; border-radius:8px; padding:0.55rem 0.8rem; margin-bottom:0.85rem; flex-wrap:wrap; }
      .bank-account-num { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:1.02rem; font-weight:800; color:#0c2951; letter-spacing:0.04em; }
      .paywall-safe-note { background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:0.68rem 0.95rem; font-size:0.8rem; color:#065f46; display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap; margin-bottom:1rem; }
      .status-pill-active { background:#ecfdf5; color:#047857; padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:700; }
      .status-pill-trial { background:#eff6ff; color:#1d4ed8; padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:700; }
      .status-pill-grace { background:#fffbeb; color:#b45309; padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:700; }
      .status-pill-expired { background:#fef2f2; color:#b91c1c; padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:700; }
      body.meddesk-reception-mode .nav-item[data-view="history-search"],
      body.meddesk-reception-mode .nav-item[data-view="documents"],
      body.meddesk-reception-mode .nav-item[data-view="protocols"],
      body.meddesk-reception-mode .nav-item[data-view="settings"],
      body.meddesk-reception-mode #btn-topbar-new-doc,
      body.meddesk-reception-mode .kpi-card[data-goto="history-search"],
      body.meddesk-reception-mode .kpi-card[data-goto="documents"],
      body.meddesk-reception-mode #template-selector-strip,
      body.meddesk-reception-mode #doc-import-history-box,
      body.meddesk-reception-mode #btn-dash-specialty-wizard,
      body.meddesk-reception-mode #patient-chart-panel { display:none !important; }
      .status-pill-verify { background:#f3e8ff; color:#6b21a8; padding:2px 8px; border-radius:99px; font-size:0.72rem; font-weight:700; }
      .pass24-box { background:#f0fdf4; border:1.5px solid #86efac; border-left:4px solid #16a34a; border-radius:10px; padding:0.9rem 1.05rem; margin-bottom:0.95rem; }
      .paypal-card-box { background:#eff6ff; border:1.5px solid #93c5fd; border-left:4px solid #0070ba; border-radius:10px; padding:0.9rem 1.05rem; margin-bottom:0.95rem; }
      .saas-kpi-grid { display:grid; grid-template-columns:repeat(5,1fr); gap:0.7rem; margin-bottom:1rem; }
      .saas-kpi-box { background:#fff; border:1px solid var(--border-color); border-top:3.5px solid var(--doc-primary); border-radius:10px; padding:0.75rem 0.9rem; }
      .saas-kpi-box.is-ok { border-top-color:#059669; }
      .saas-kpi-box.is-trial { border-top-color:#2563eb; }
      .saas-kpi-box.is-grace { border-top-color:#d97706; }
      .saas-kpi-box.is-exp { border-top-color:#dc2626; }
      .saas-kpi-box span { display:block; font-size:0.7rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); }
      .saas-kpi-box strong { display:block; font-size:1.45rem; color:var(--doc-primary); line-height:1.2; margin-top:2px; }
      .saas-filter-strip { display:flex; gap:0.4rem; flex-wrap:wrap; margin-bottom:0.8rem; }
      .saas-filter-pill { border:1px solid var(--border-color); background:#fff; color:var(--text-main); border-radius:99px; padding:0.26rem 0.72rem; font-size:0.76rem; font-weight:600; cursor:pointer; font-family:inherit; }
      .saas-filter-pill.active { background:var(--doc-primary); color:#fff; border-color:var(--doc-primary); }
      .nav-item.nav-admin-owner { background:rgba(187,150,79,0.12); color:var(--doc-primary); font-weight:700; border:1px solid rgba(187,150,79,0.4); }
      .nav-item.nav-admin-owner.active { background:var(--doc-primary); color:#fff; border-color:var(--doc-primary); }
      @media (max-width:960px) { .saas-kpi-grid { grid-template-columns:repeat(2,1fr); } }
      @media (max-width:700px) { .paywall-plans-grid,.bank-grid { grid-template-columns:1fr; } .paywall-header,.paywall-body { padding:1.1rem; } }
      @media print { .reception-banner,.sub-alert-banner,.paywall-overlay { display:none !important; } }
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
        html = html.replace("</footer>", `<div class="sheet-clinic-subfooter">📍 ${API.escapeHtml(line)}</div></footer>`);
      }
      return html;
    };
  }

  // ==================== 4. PORTERO CENTRAL Y PANTALLA DE PAGO BANRESERVAS ====================
  function removePaywallAndSubBanners() {
    const pw = document.getElementById("meddesk-paywall-overlay");
    if (pw) pw.remove();
    const bn = document.getElementById("meddesk-sub-alert-banner");
    if (bn) bn.remove();
  }

  function renderSubscriptionBanner(state) {
    const existing = document.getElementById("meddesk-sub-alert-banner");
    if (existing) existing.remove();
    if (!state || state.status === "OWNER") return;

    const showGrace = state.status === "GRACE";
    const showPendingVerify = state.status === "PENDING_VERIFY";
    const showSoon = (state.status === "ACTIVE" || state.status === "TRIAL") && typeof state.daysLeft === "number" && state.daysLeft <= 5;
    if (!showGrace && !showPendingVerify && !showSoon) return;

    const mainContent = document.querySelector(".main-content");
    if (!mainContent) return;

    const bar = document.createElement("div");
    bar.id = "meddesk-sub-alert-banner";
    bar.className = `sub-alert-banner no-print ${showGrace ? "is-grace" : "is-soon"}`;

    const expNice = Templates.formatDateDisplay(state.expiresAt);
    const graceNice = Templates.formatDateDisplay(state.graceUntil);
    const msg = showPendingVerify
      ? `⚡ Pase temporal 24h activo hasta el ${expNice} mientras validamos tu transferencia bancaria.`
      : showGrace
      ? `⚠️ Período de gracia activo: tu suscripción venció el ${expNice}. Tienes hasta el ${graceNice} para renovar antes de pausar el acceso.`
      : state.status === "TRIAL"
      ? `⏳ Tu prueba gratuita vence el ${expNice} (${state.daysLeft} día${state.daysLeft === 1 ? "" : "s"} restante${state.daysLeft === 1 ? "" : "s"}).`
      : `🔔 Tu suscripción vence el ${expNice} (${state.daysLeft} día${state.daysLeft === 1 ? "" : "s"} restante${state.daysLeft === 1 ? "" : "s"}).`;

    bar.innerHTML = `
      <span>${API.escapeHtml(msg)}</span>
      <button type="button" id="btn-sub-banner-pay" class="btn btn-sm ${showGrace ? "btn-outline" : "btn-primary"}" style="${showGrace ? "background:#fff;color:#b45309;border-color:#fff;" : ""}">💳 Renovar (Tarjeta / PayPal / Banreservas)</button>
    `;
    mainContent.insertBefore(bar, mainContent.firstChild);
    document.getElementById("btn-sub-banner-pay").addEventListener("click", () => openPaymentOverlay(false));
  }

  function openPaymentOverlay(isBlocking) {
    const ws = API.getWorkspace();
    if (!ws) return;
    const cfg = Object.assign({}, DEFAULT_PAYMENT_CFG, livePaymentCfg || {});
    const st = liveSubState || { status: "EXPIRED", expiresAt: "", graceUntil: "" };

    const existing = document.getElementById("meddesk-paywall-overlay");
    if (existing) existing.remove();

    const shieldSrc = getShieldSrc();
    const plans = [
      { id: "PRO_MENSUAL", name: "Plan PRO Mensual", price: cfg.precio_mensual || "RD$ 1,500 / mes", usd: "US$ 24.99 / mes", sub: "1 médico • Todos los módulos + Drive", cardLink: cfg.link_pago_tarjeta_mensual || "" },
      { id: "PRO_ANUAL", name: "Plan PRO Anual", price: cfg.precio_anual || "RD$ 12,500 / año", usd: "US$ 210 / año", sub: "Ahorra RD$ 5,500 al año • Prioridad soporte", cardLink: cfg.link_pago_tarjeta_anual || "" },
      { id: "CLINICA", name: "Plan Clínica / Multi-Sede", price: cfg.precio_clinica || "RD$ 3,000 / mes", usd: "US$ 49.99 / mes", sub: "Múltiples sedes + Modo Recepción", cardLink: cfg.link_pago_tarjeta_clinica || "" }
    ];

    const overlay = document.createElement("div");
    overlay.id = "meddesk-paywall-overlay";
    overlay.className = "paywall-overlay no-print";

    const drawOverlay = () => {
      const curPlan = plans.find((p) => p.id === selectedPayPlan) || plans[0];
      const titleText = isBlocking ? "Renovación de Suscripción Requerida" : "Suscripción y Renovación MedDesk";
      const statusReason =
        st.status === "SUSPENDED"
          ? "Tu cuenta se encuentra pausada o pendiente de activación inicial."
          : st.status === "EXPIRED"
          ? `Tu suscripción venció el ${Templates.formatDateDisplay(st.expiresAt)} y finalizó el período de gracia.`
          : st.status === "GRACE"
          ? `Estás en período de gracia hasta el ${Templates.formatDateDisplay(st.graceUntil)}. Renueva hoy para evitar interrupciones.`
          : "Elige tu plan y activa o extiende tu vigencia al instante con tarjeta o PayPal (en USD), o por transferencia directa a Banreservas (en RD$).";

      overlay.innerHTML = `
        <div class="paywall-card">
          <div class="paywall-top-navy"></div>
          <div class="paywall-top-gold"></div>
          <div class="paywall-header">
            <div class="paywall-brand">
              ${shieldSrc ? `<div class="paywall-shield"><img src="${shieldSrc}" alt="MedDesk" /></div>` : ""}
              <div>
                <h3 style="color:#0c2951; font-size:1.2rem; line-height:1.2;">${API.escapeHtml(titleText)}</h3>
                <p style="font-size:0.8rem; color:#64748b;">Cuenta: <strong>${API.escapeHtml(ws.accountEmail || "")}</strong></p>
              </div>
            </div>
            ${!isBlocking ? `<button type="button" id="btn-pw-close" class="btn btn-sm btn-outline">✕ Cerrar</button>` : `<button type="button" id="btn-pw-logout" class="btn btn-sm btn-danger-outline">🚪 Cerrar Sesión</button>`}
          </div>

          <div class="paywall-body">
            <div class="paywall-status-alert"><strong>Estado:</strong> ${API.escapeHtml(statusReason)}</div>

            <div class="paywall-safe-note">
              <span>🔒 <strong>Tus datos son 100% tuyos:</strong> Ningún expediente ni paciente se borra; todo permanece intacto en tu Google Drive.</span>
              ${Drive.hasSession() ? `<a href="${Drive.getRootFolderUrl()}" target="_blank" rel="noopener" class="btn btn-xs btn-outline" style="background:#fff;">📁 Ver mi Drive</a>` : ""}
            </div>

            <label style="font-size:0.8rem; font-weight:700; color:#0c2951; display:block; margin-bottom:0.45rem;">1. Selecciona tu plan:</label>
            <div class="paywall-plans-grid">
              ${plans.map((pl) => `
                <button type="button" class="paywall-plan-opt ${pl.id === selectedPayPlan ? "active" : ""}" data-pw-plan="${pl.id}">
                  <span class="paywall-plan-name">${API.escapeHtml(pl.name)}</span>
                  <span class="paywall-plan-price">${API.escapeHtml(pl.price)}</span>
                  ${pl.usd && !/US\$|USD/i.test(pl.price) ? `<span class="paywall-plan-usd">${API.escapeHtml(pl.usd)} (PayPal / Tarjeta)</span>` : ""}
                  <span class="paywall-plan-sub">${API.escapeHtml(pl.sub)}</span>
                </button>`).join("")}
            </div>

            ${
              curPlan.cardLink
                ? `<div class="paypal-card-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.45rem;">
                      <strong style="color:#003087; font-size:0.94rem;">⚡ Opción A — Pago Automático con Tarjeta o PayPal (Activación 24/7)</strong>
                      <span class="badge-pill badge-drive-sync">Activación automática</span>
                    </div>
                    <p style="font-size:0.79rem; color:#334155; margin-bottom:0.6rem;">
                      Paga con tarjeta de débito/crédito (Visa/Mastercard) o cuenta PayPal (cargo en USD: <strong>${API.escapeHtml(curPlan.usd)}</strong>). Usa tu mismo correo <strong>${API.escapeHtml(ws.accountEmail || "")}</strong> para que MedDesk se habilite automáticamente en segundos.
                    </p>
                    <a href="${API.escapeHtml(curPlan.cardLink)}" target="_blank" rel="noopener" class="btn btn-primary btn-block">💳 Pagar ${API.escapeHtml(curPlan.name)} (${API.escapeHtml(curPlan.usd)}) con Tarjeta / PayPal</a>
                  </div>`
                : ""
            }

            <div class="bank-box">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <strong style="color:#0c2951; font-size:0.94rem;">🏦 ${curPlan.cardLink ? "Opción B" : "2"}. Transferencia Directa — ${API.escapeHtml(cfg.banco || "Banreservas")}</strong>
                <span class="badge-pill badge-drive-ok">Sin comisiones</span>
              </div>
              <div class="bank-grid">
                <div><strong>Banco:</strong> ${API.escapeHtml(cfg.banco || "Banreservas")}</div>
                <div><strong>Tipo:</strong> ${API.escapeHtml(cfg.tipo_cuenta || "Cuenta de Ahorros")}</div>
                <div><strong>Titular:</strong> ${API.escapeHtml(cfg.titular || "Dr. Fausto Paniagua")}</div>
                ${cfg.cedula_rnc ? `<div><strong>Cédula / RNC:</strong> ${API.escapeHtml(cfg.cedula_rnc)}</div>` : `<div><strong>Plan:</strong> ${API.escapeHtml(curPlan.name)} (${API.escapeHtml(curPlan.price)})</div>`}
              </div>
              <div class="bank-account-copy">
                <div>
                  <div style="font-size:0.7rem; text-transform:uppercase; color:#64748b; font-weight:700;">Número de cuenta</div>
                  <div class="bank-account-num">${API.escapeHtml(cfg.numero_cuenta || "")}</div>
                </div>
                <button type="button" id="btn-pw-copy-acct" class="btn btn-sm btn-primary">📋 Copiar cuenta</button>
              </div>
              <div class="toolbar-inline" style="gap:0.6rem;">
                <button type="button" id="btn-pw-send-wa" class="btn btn-success" style="flex:1;">📲 Enviar comprobante por WhatsApp</button>
              </div>
            </div>

            <div class="pass24-box">
              <strong style="color:#065f46; font-size:0.86rem; display:block; margin-bottom:0.28rem;">⚡ ¿Acabas de transferir y necesitas entrar ya a consulta?</strong>
              <p style="font-size:0.77rem; color:#166534; margin-bottom:0.55rem;">
                Ingresa tu número de referencia bancaria y habilita tu consultorio <strong>al instante por 24 horas</strong> mientras confirmamos el depósito en banco.
              </p>
              <div class="form-row cols-3" style="gap:0.45rem; align-items:end;">
                <input type="text" id="pw-transfer-ref" placeholder="# Referencia / Comprobante" style="padding:0.45rem 0.6rem; font-size:0.8rem;" />
                <input type="text" id="pw-transfer-bank" placeholder="Banco origen (ej. Popular / BHD)" style="padding:0.45rem 0.6rem; font-size:0.8rem;" />
                <button type="button" id="btn-pw-pass24" class="btn btn-sm btn-success">⚡ Habilitar Acceso (24h)</button>
              </div>
            </div>

            <div class="toolbar-inline" style="justify-content:space-between; margin-top:0.85rem;">
              <button type="button" id="btn-pw-recheck" class="btn btn-primary">🔄 Ya me activaron — Verificar acceso ahora</button>
              <span style="font-size:0.77rem; color:#64748b;">Soporte WhatsApp: <strong>${API.escapeHtml(cfg.whatsapp_soporte || "809-481-2570")}</strong></span>
            </div>

            <details style="margin-top:0.95rem; background:#f8fafc; border:1px solid var(--border-color); border-radius:8px; padding:0.65rem 0.85rem;">
              <summary style="cursor:pointer; font-size:0.79rem; font-weight:600; color:#475569;">¿Tienes una llave de activación manual?</summary>
              <div class="form-row cols-2" style="margin-top:0.55rem; align-items:end;">
                <input type="text" id="pw-manual-key" placeholder="MDK-PRO-20271231-XXXXXX" />
                <button type="button" id="btn-pw-manual-activate" class="btn btn-sm btn-outline">🔑 Activar Llave Manual</button>
              </div>
            </details>
          </div>
        </div>
      `;

      overlay.querySelectorAll("[data-pw-plan]").forEach((b) => {
        b.addEventListener("click", () => { selectedPayPlan = b.dataset.pwPlan; drawOverlay(); });
      });

      const closeBtn = overlay.querySelector("#btn-pw-close");
      if (closeBtn) closeBtn.addEventListener("click", () => overlay.remove());

      const logoutBtn = overlay.querySelector("#btn-pw-logout");
      if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
          overlay.remove();
          const realLogout = document.getElementById("btn-logout");
          if (realLogout) realLogout.click();
        });
      }

      overlay.querySelector("#btn-pw-copy-acct").addEventListener("click", () => {
        const acct = cfg.numero_cuenta || "";
        if (navigator.clipboard) navigator.clipboard.writeText(acct).catch(() => {});
        API.showToast(`Cuenta copiada: ${acct}`);
      });

      overlay.querySelector("#btn-pw-send-wa").addEventListener("click", () => {
        const phone = normalizeWaPhone(cfg.whatsapp_soporte || "809-481-2570");
        const docName = (ws.profile && ws.profile.doctorName) || ws.accountEmail;
        const msg =
          `Hola, acabo de realizar la transferencia a *${cfg.banco || "Banreservas"}* para activar/renovar mi cuenta de *MedDesk*:\n\n` +
          `👨‍⚕️ Médico: ${docName}\n` +
          `📧 Correo Gmail: ${ws.accountEmail}\n` +
          `💎 Plan: ${curPlan.name} (${curPlan.price})\n\n` +
          `Adjunto mi comprobante de transferencia.`;
        window.open(phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
      });

      const pass24Btn = overlay.querySelector("#btn-pw-pass24");
      if (pass24Btn) {
        pass24Btn.addEventListener("click", async () => {
          const ref = (overlay.querySelector("#pw-transfer-ref").value || "").trim();
          const bankFrom = (overlay.querySelector("#pw-transfer-bank").value || "").trim() || "Banco local";
          if (ref.length < 4) {
            API.showToast("Ingresa el número de referencia o comprobante de tu transferencia.");
            return;
          }
          const regUrl = getActiveRegistryUrl(ws);
          if (!regUrl) {
            API.showToast("Registro central no configurado. Envía el comprobante por WhatsApp.");
            return;
          }
          pass24Btn.disabled = true;
          pass24Btn.textContent = "⏳ Habilitando...";
          try {
            const res = await callRegistryPost(regUrl, {
              action: "report_transfer",
              email: ws.accountEmail,
              name: (ws.profile && ws.profile.doctorName) || "",
              phone: (ws.profile && ws.profile.phone) || "",
              plan: curPlan.id,
              reference: ref,
              bankFrom
            });
            if (!res || !res.ok) throw new Error((res && res.error) || "No se pudo activar el pase temporal.");
            liveSubState = Object.assign({}, liveSubState || {}, res);
            overlay.remove();
            renderSubscriptionBanner(liveSubState);
            API.showToast("✅ ¡Pase temporal de 24 horas activado! Ya puedes atender tus pacientes.");
          } catch (err) {
            pass24Btn.disabled = false;
            pass24Btn.textContent = "⚡ Habilitar Acceso (24h)";
            API.showToast(err.message || "Error activando pase temporal.");
          }
        });
      }

      overlay.querySelector("#btn-pw-recheck").addEventListener("click", async () => {
        const btn = overlay.querySelector("#btn-pw-recheck");
        btn.disabled = true;
        btn.textContent = "⏳ Verificando en el registro central...";
        const result = await verifyCentralSubscription(ws, true);
        if (result && result.allowed) {
          overlay.remove();
          API.showToast("¡Suscripción confirmada! Acceso restaurado.");
        } else {
          btn.disabled = false;
          btn.textContent = "🔄 Ya me activaron — Verificar acceso ahora";
          API.showToast("Aún figura pendiente. Envía tu comprobante por WhatsApp para activación inmediata.");
        }
      });

      overlay.querySelector("#btn-pw-manual-activate").addEventListener("click", () => {
        const key = (overlay.querySelector("#pw-manual-key").value || "").trim();
        const res = validateLicenseKey(key, ws.accountEmail);
        if (!res.valid) { API.showToast(res.reason); return; }
        const mc = ensureMultiClinic(ws);
        mc.license.plan = res.planCode;
        mc.license.key = key.toUpperCase();
        mc.license.expiresAt = res.expiresAt;
        API.saveAndRefresh();
        overlay.remove();
        API.showToast(`¡Llave ${res.planCode} activada hasta ${Templates.formatDateDisplay(res.expiresAt)}!`);
      });
    };

    drawOverlay();
    document.body.appendChild(overlay);
  }

  async function verifyCentralSubscription(ws, forceToast) {
    if (!ws) return null;
    const mc = ensureMultiClinic(ws);

    if (isVerifiedOwner(ws)) {
      liveSubState = { ok: true, status: "OWNER", allowed: true, plan: "OWNER", daysLeft: 9999 };
      const urlOwner = getActiveRegistryUrl(ws);
      if (urlOwner && Drive.hasSession()) {
        callRegistryGet(urlOwner, { action: "check", email: ws.accountEmail })
          .then((d) => { if (d && d.paymentConfig) livePaymentCfg = Object.assign({}, DEFAULT_PAYMENT_CFG, d.paymentConfig); })
          .catch(() => {});
      }
      return liveSubState;
    }

    if (!Drive.hasSession()) {
      liveSubState = { ok: true, status: "DEMO", allowed: true, plan: "DEMO", daysLeft: 99 };
      return liveSubState;
    }

    const localKeyRes = mc.license && mc.license.key ? validateLicenseKey(mc.license.key, ws.accountEmail) : { valid: false };
    const regUrl = getActiveRegistryUrl(ws);
    if (!regUrl) {
      liveSubState = localKeyRes.valid
        ? { ok: true, status: "ACTIVE", allowed: true, plan: localKeyRes.planCode, expiresAt: localKeyRes.expiresAt, daysLeft: 30 }
        : { ok: true, status: "UNCONFIGURED", allowed: true, plan: "TRIAL", daysLeft: 30 };
      return liveSubState;
    }

    try {
      const data = await callRegistryGet(regUrl, {
        action: "check",
        email: ws.accountEmail,
        name: (ws.profile && ws.profile.doctorName) || "",
        specialty: (ws.profile && ws.profile.specLine1) || "",
        phone: (ws.profile && ws.profile.phone) || ""
      });

      if (data && data.ok) {
        liveSubState = data;
        if (data.paymentConfig) livePaymentCfg = Object.assign({}, DEFAULT_PAYMENT_CFG, data.paymentConfig);
        mc.license.plan = data.plan || mc.license.plan;
        mc.license.expiresAt = data.expiresAt || mc.license.expiresAt;
        Storage.saveLocal(ws);

        if (!data.allowed && !localKeyRes.valid) {
          renderSubscriptionBanner(null);
          openPaymentOverlay(true);
        } else {
          const pw = document.getElementById("meddesk-paywall-overlay");
          if (pw) pw.remove();
          renderSubscriptionBanner(data);
        }
        return data;
      }
    } catch (err) {
      console.warn("No se pudo contactar el registro central:", err);
      if (forceToast) API.showToast("No se pudo conectar con el servidor de licencias. Verifica tu internet.");
    }
    return liveSubState;
  }

  // ==================== 5. SELECTOR DE SEDE Y MODO RECEPCIÓN (PIN) ====================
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
      .map((c) => `<option value="${API.escapeHtml(c.id)}" ${c.id === mc.activeClinicId ? "selected" : ""}>🏥 ${API.escapeHtml(c.name)}</option>`)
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
          <span>👩‍💼 MODO RECEPCIÓN ACTIVO (${API.escapeHtml(secName)}) — Historias clínicas y recetas protegidas con PIN.</span>
          <button type="button" id="btn-unlock-doctor-mode" class="btn btn-sm btn-outline" style="background:#fff;color:#92400e;border-color:#fff;">🔓 Volver a Modo Médico (PIN)</button>
        `;
        document.getElementById("btn-unlock-doctor-mode").addEventListener("click", openPinUnlockModal);
      }
      const blockedViews = ["history-search", "documents", "protocols", "settings"];
      const activeSec = document.querySelector(".view-section.active");
      if (activeSec && blockedViews.includes(activeSec.id.replace("view-", ""))) API.navigateTo("dashboard");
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

    const tbody = document.getElementById("patients-table-body");
    if (tbody) {
      new MutationObserver(() => { if (isReceptionMode()) patchPatientsTableForReception(); }).observe(tbody, { childList: true });
    }

    document.addEventListener("click", (e) => {
      if (!isReceptionMode()) return;
      if (e.target.closest("[data-view-chart], [data-quick-evo], [data-open-pat], [data-ag-open-pat], [data-ag-attend], [data-s-open], [data-s-print]")) {
        e.preventDefault();
        e.stopPropagation();
        API.showToast("🔒 Acceso restringido: las historias clínicas están protegidas en Modo Recepción.");
      }
    }, true);

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn && !logoutBtn.dataset.saasLogoutHooked) {
      logoutBtn.dataset.saasLogoutHooked = "1";
      logoutBtn.addEventListener("click", () => {
        setReceptionModeFlag(false);
        applyReceptionModeUI();
        liveSubState = null;
        liveAdminSubscribers = null;
        adminFilterStatus = "ALL";
        activeMultiTab = "clinics";
        removePaywallAndSubBanners();
        syncOwnerSidebarShortcut(null);
      });
    }
  }

  // ==================== 6. MODALES (SEDE, PIN Y SUSCRIPTOR SAAS) ====================
  function ensureMultiModals() {
    if (!document.getElementById("modal-clinic-edit")) {
      const m1 = document.createElement("div");
      m1.id = "modal-clinic-edit";
      m1.className = "modal-backdrop hidden";
      m1.innerHTML = `
        <div class="modal-box">
          <div class="modal-header"><h4 id="modal-clinic-title">Nuevo Consultorio / Sede</h4><button type="button" class="icon-btn" id="btn-close-clinic-modal">&times;</button></div>
          <form id="clinic-edit-form" class="modal-body">
            <div class="form-group"><label for="cli-name">Nombre de la Sede / Centro Médico *</label><input type="text" id="cli-name" required placeholder="Ej. Clínica Privada / Hospital" /></div>
            <div class="form-row cols-2">
              <div class="form-group"><label for="cli-city">Ciudad *</label><input type="text" id="cli-city" required placeholder="Ej. Santiago / Moca" /></div>
              <div class="form-group"><label for="cli-phone">Teléfono de esta sede</label><input type="text" id="cli-phone" placeholder="Ej. 809-000-0000" /></div>
            </div>
            <div class="form-group"><label for="cli-address">Dirección / Consultorio</label><input type="text" id="cli-address" placeholder="Ej. Suite 304..." /></div>
            <div class="form-group"><label for="cli-hours">Horario (opcional)</label><input type="text" id="cli-hours" placeholder="Ej. Mar y Jue 2:00 PM – 6:00 PM" /></div>
            <div class="form-group"><label class="checkbox-inline"><input type="checkbox" id="cli-show-footer" /><span>Mostrar dirección de esta sede en el pie de papelería</span></label></div>
            <div class="modal-footer"><button type="button" class="btn btn-outline" id="btn-cancel-clinic-modal">Cancelar</button><button type="submit" class="btn btn-primary">💾 Guardar Sede</button></div>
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
          <div class="modal-header"><h4>🔓 Volver a Modo Médico</h4><button type="button" class="icon-btn" id="btn-close-pin-modal">&times;</button></div>
          <form id="pin-unlock-form" class="modal-body">
            <div class="form-group"><label for="pin-unlock-input">Ingresa tu PIN de Médico</label><input type="password" id="pin-unlock-input" inputmode="numeric" maxlength="8" required placeholder="••••" style="text-align:center;font-size:1.3rem;letter-spacing:0.35em;" /></div>
            <div class="modal-footer"><button type="button" class="btn btn-outline" id="btn-cancel-pin-modal">Cancelar</button><button type="submit" class="btn btn-primary">🔓 Desbloquear</button></div>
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
          API.showToast("Modo Médico restaurado.");
        } else {
          API.showToast("PIN incorrecto.");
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
          <div class="modal-header"><h4 id="modal-saas-title">Registrar Médico Suscriptor</h4><button type="button" class="icon-btn" id="btn-close-saas-modal">&times;</button></div>
          <form id="saas-client-form" class="modal-body">
            <div class="form-row cols-2">
              <div class="form-group"><label for="sc-name">Nombre del Médico *</label><input type="text" id="sc-name" required placeholder="Ej. Dra. Laura Gómez" /></div>
              <div class="form-group"><label for="sc-email">Correo Gmail de acceso *</label><input type="email" id="sc-email" required placeholder="medico@gmail.com" /></div>
            </div>
            <div class="form-row cols-2">
              <div class="form-group"><label for="sc-specialty">Especialidad</label><input type="text" id="sc-specialty" placeholder="Ej. Cardiología / Pediatría" /></div>
              <div class="form-group"><label for="sc-phone">WhatsApp</label><input type="text" id="sc-phone" placeholder="Ej. 809-555-0000" /></div>
            </div>
            <div class="form-row cols-3">
              <div class="form-group"><label for="sc-plan">Plan</label><select id="sc-plan"><option value="TRIAL">Prueba</option><option value="PRO" selected>PRO</option><option value="CLINICA">Clínica</option></select></div>
              <div class="form-group"><label for="sc-expiry">Vencimiento *</label><input type="date" id="sc-expiry" required /></div>
              <div class="form-group"><label for="sc-grace">Días Gracia</label><input type="number" id="sc-grace" min="0" max="15" value="2" /></div>
            </div>
            <div class="form-row cols-2">
              <div class="form-group"><label for="sc-status">Estado</label><select id="sc-status"><option value="Activa">Activa</option><option value="Prueba">Prueba</option><option value="Suspendida">Suspendida</option></select></div>
              <div class="form-group"><label for="sc-notes">Notas / Ref. Banreservas</label><input type="text" id="sc-notes" placeholder="Ej. Transf. Banreservas #1234" /></div>
            </div>
            <div class="modal-footer"><button type="button" class="btn btn-outline" id="btn-cancel-saas-modal">Cancelar</button><button type="submit" class="btn btn-primary">💾 Guardar Suscriptor</button></div>
          </form>
        </div>
      `;
      document.body.appendChild(m3);
      const closeM3 = () => API.closeModal("modal-saas-client");
      document.getElementById("btn-close-saas-modal").addEventListener("click", closeM3);
      document.getElementById("btn-cancel-saas-modal").addEventListener("click", closeM3);
      document.getElementById("saas-client-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const mc = ensureMultiClinic(ws);
        const email = document.getElementById("sc-email").value.trim().toLowerCase();
        const plan = document.getElementById("sc-plan").value;
        const expiresAt = document.getElementById("sc-expiry").value;
        const graceDays = Number(document.getElementById("sc-grace").value || 2);
        const manualStatus = document.getElementById("sc-status").value;
        const notes = document.getElementById("sc-notes").value.trim();
        const payload = {
          name: document.getElementById("sc-name").value.trim(),
          email,
          specialty: document.getElementById("sc-specialty").value.trim(),
          phone: document.getElementById("sc-phone").value.trim(),
          plan, expiresAt, graceDays, status: manualStatus, manualStatus, notes,
          licenseKey: generateLicenseKey(email, plan, expiresAt)
        };

        const regUrl = getActiveRegistryUrl(ws);
        const secret = (mc.saasAdmin && mc.saasAdmin.adminSecret) || "";
        if (regUrl && secret) {
          try {
            const res = await callRegistryPost(regUrl, Object.assign({ action: "admin_upsert", adminSecret: secret }, payload));
            if (!res || !res.ok) throw new Error((res && res.error) || "Error al guardar");
            API.showToast(`Guardado en Google Sheets: ${payload.name}`);
            closeM3();
            await loadAdminSubscribersFromSheet(ws, true);
            return;
          } catch (err) {
            API.showToast("Error guardando en Google Sheets: " + err.message);
            return;
          }
        }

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
        API.showToast("Suscriptor guardado localmente.");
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
      editingClientId = client.id || client.email;
      document.getElementById("modal-saas-title").textContent = "Editar Médico Suscriptor";
      document.getElementById("sc-name").value = client.name || "";
      document.getElementById("sc-email").value = client.email || "";
      document.getElementById("sc-specialty").value = client.specialty || "";
      document.getElementById("sc-phone").value = client.phone || "";
      document.getElementById("sc-plan").value = client.plan || "PRO";
      document.getElementById("sc-expiry").value = client.expiresAt || "";
      document.getElementById("sc-grace").value = client.graceDays != null ? client.graceDays : 2;
      document.getElementById("sc-status").value = client.manualStatus || client.status || "Activa";
      document.getElementById("sc-notes").value = client.notes || "";
    } else {
      editingClientId = null;
      document.getElementById("modal-saas-title").textContent = "Registrar Médico Suscriptor";
      const d = new Date();
      d.setDate(d.getDate() + 30);
      document.getElementById("sc-expiry").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      document.getElementById("sc-grace").value = Number(livePaymentCfg.dias_gracia_defecto || 2);
    }
    API.openModal("modal-saas-client");
  }

  async function loadAdminSubscribersFromSheet(ws, rerender) {
    const mc = ensureMultiClinic(ws);
    const regUrl = getActiveRegistryUrl(ws);
    const secret = (mc.saasAdmin && mc.saasAdmin.adminSecret) || "";
    if (!regUrl || !secret) return false;
    try {
      const res = await callRegistryGet(regUrl, { action: "admin_list", adminSecret: secret });
      if (!res || !res.ok) throw new Error((res && res.error) || "Clave o URL incorrecta.");
      liveAdminSubscribers = res.subscribers || [];
      liveAdminSheetUrl = res.sheetUrl || "";
      if (res.paymentConfig) livePaymentCfg = Object.assign({}, DEFAULT_PAYMENT_CFG, res.paymentConfig);
      if (rerender) {
        const sec = document.getElementById("view-multiusuario");
        if (sec && sec.classList.contains("active")) renderMultiView(sec);
        const secAdmin = document.getElementById("view-admin-saas");
        if (secAdmin && secAdmin.classList.contains("active")) renderOwnerAdminStandalone(secAdmin);
      }
      return true;
    } catch (err) {
      API.showToast("Error conectando con Google Sheets: " + err.message);
      return false;
    }
  }

  function exportSaasClientsCSV(clients) {
    if (!clients.length) { API.showToast("No hay suscriptores registrados todavía."); return; }
    const headers = ["Nombre", "Correo", "Especialidad", "Telefono", "Plan", "Vencimiento", "Estado", "Notas"];
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = clients.map((c) => [c.name, c.email, c.specialty, c.phone, c.plan, c.expiresAt, c.computedStatus || c.manualStatus || c.status, c.notes || ""].map(esc).join(","));
    const csv = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MedDesk_Suscriptores_${Storage.getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    API.showToast("Listado exportado a CSV.");
  }

  function statusPillHtml(st) {
    const s = String(st || "ACTIVE").toUpperCase();
    if (s === "ACTIVE" || s === "ACTIVA") return `<span class="status-pill-active">Activa</span>`;
    if (s === "TRIAL" || s === "PRUEBA") return `<span class="status-pill-trial">Prueba</span>`;
    if (s === "PENDING_VERIFY" || s === "VERIFICAR PAGO") return `<span class="status-pill-verify">⚡ Verificar Pago</span>`;
    if (s === "GRACE") return `<span class="status-pill-grace">En Gracia</span>`;
    if (s === "SUSPENDED" || s === "SUSPENDIDA") return `<span class="status-pill-expired">Suspendida</span>`;
    return `<span class="status-pill-expired">Vencida</span>`;
  }

  // ==================== 7. VISTA PRINCIPAL: SEDES, EQUIPO Y ADMIN SAAS ====================
  function renderMultiView(sectionEl) {
    try {
      renderMultiViewInner(sectionEl);
    } catch (err) {
      console.error("renderMultiView error:", err);
      if (sectionEl) {
        sectionEl.innerHTML = `<div class="card"><h4 style="color:#b91c1c;">Error al cargar la vista</h4><p class="card-subtitle">${API.escapeHtml(err && err.message ? err.message : String(err))}</p></div>`;
      }
    }
  }

  function renderMultiViewInner(sectionEl) {
    const ws = API.getWorkspace();
    const mc = ensureMultiClinic(ws);
    if (!ws || !sectionEl) return;

    const isOwner = isVerifiedOwner(ws);
    if (!isOwner && activeMultiTab === "admin") activeMultiTab = "clinics";
    if (isReceptionMode()) {
      const cli = getActiveClinic(ws);
      sectionEl.innerHTML = `
        <div class="card">
          <div class="card-header"><h4>👩‍💼 Sesión de Recepción / Asistente</h4></div>
          <p class="card-subtitle" style="margin-bottom:1rem;">Sede activa: <strong>${API.escapeHtml(cli ? cli.name : "Principal")}</strong>. Historias clínicas y recetas bloqueadas.</p>
          <button type="button" id="btn-view-unlock-pin" class="btn btn-primary">🔓 Ingresar PIN para volver a Modo Médico</button>
        </div>
      `;
      document.getElementById("btn-view-unlock-pin").addEventListener("click", openPinUnlockModal);
      return;
    }

    const lic = mc.license || {};
    const curState = liveSubState || { status: isOwner ? "OWNER" : "TRIAL", expiresAt: lic.expiresAt || "" };
    const planLabel = isOwner
      ? "Propietario / Administrador SaaS (Ilimitado)"
      : curState.status === "PENDING_VERIFY"
      ? "Pase Temporal 24h — Verificando Transferencia"
      : curState.status === "GRACE"
      ? "En Período de Gracia — Renovación Pendiente"
      : curState.status === "TRIAL"
      ? "Período de Prueba Activo"
      : curState.status === "SUSPENDED"
      ? "Suscripción Pausada / Suspendida"
      : curState.status === "EXPIRED"
      ? "Suscripción Vencida — Renovación Requerida"
      : `Plan ${lic.plan || "PRO"} Activo`;

    const isCloudAdminConnected = Array.isArray(liveAdminSubscribers);
    const displayedClients = isCloudAdminConnected ? liveAdminSubscribers : mc.saasClients;
    const cfg = Object.assign({}, DEFAULT_PAYMENT_CFG, livePaymentCfg || {});

    function normAdminStatus(c) {
      const s = String(c.computedStatus || c.manualStatus || c.status || "ACTIVE").toUpperCase();
      if (s === "ACTIVE" || s === "ACTIVA") return "ACTIVE";
      if (s === "TRIAL" || s === "PRUEBA") return "TRIAL";
      if (s === "PENDING_VERIFY" || s === "VERIFICAR PAGO") return "GRACE";
      if (s === "GRACE") return "GRACE";
      return "EXPIRED";
    }
    const adminStats = { total: displayedClients.length, active: 0, trial: 0, grace: 0, expired: 0 };
    const indexedClients = displayedClients.map((c, origIdx) => {
      const stKey = normAdminStatus(c);
      if (stKey === "ACTIVE") adminStats.active++;
      else if (stKey === "TRIAL") adminStats.trial++;
      else if (stKey === "GRACE") adminStats.grace++;
      else adminStats.expired++;
      return { client: c, origIdx, stKey };
    });
    const filteredAdminClients = adminFilterStatus === "ALL"
      ? indexedClients
      : indexedClients.filter((e) => e.stKey === adminFilterStatus);

    sectionEl.innerHTML = `
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${activeMultiTab === "clinics" ? "active" : ""}" data-mu-tab="clinics">🏥 Mis Consultorios (${mc.clinics.length})</button>
        <button type="button" class="tab-btn ${activeMultiTab === "reception" ? "active" : ""}" data-mu-tab="reception">👩‍💼 Modo Recepción</button>
        <button type="button" class="tab-btn ${activeMultiTab === "license" ? "active" : ""}" data-mu-tab="license">💎 Mi Suscripción</button>
        ${isOwner ? `<button type="button" class="tab-btn ${activeMultiTab === "admin" ? "active" : ""}" data-mu-tab="admin">🚀 Admin SaaS (${displayedClients.length})</button>` : ""}
      </div>

      ${
        activeMultiTab === "clinics"
          ? `
        <div class="card">
          <div class="card-header wrap">
            <div><h4>Mis Consultorios y Sedes Médicas</h4><p class="card-subtitle">Cambia de sede en 1 clic desde la barra superior para actualizar ciudad, teléfono, WhatsApp y papelería.</p></div>
            <button type="button" id="btn-mu-new-clinic" class="btn btn-primary btn-sm">+ Agregar Sede / Consultorio</button>
          </div>
          <div class="clinic-cards-grid">
            ${mc.clinics.map((c) => {
              const isAct = c.id === mc.activeClinicId;
              return `
                <div class="clinic-card ${isAct ? "is-active" : ""}">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.4rem;">
                      <strong style="color:var(--doc-primary);font-size:0.96rem;">🏥 ${API.escapeHtml(c.name)}</strong>
                      ${isAct ? `<span class="badge-pill badge-drive-ok">✓ Activa</span>` : ""}
                    </div>
                    <div style="font-size:0.82rem;line-height:1.55;">
                      ${c.city ? `<div>🌆 <strong>Ciudad:</strong> ${API.escapeHtml(c.city)}</div>` : ""}
                      ${c.address ? `<div>📍 <strong>Dirección:</strong> ${API.escapeHtml(c.address)}</div>` : ""}
                      ${c.phone ? `<div>📞 <strong>Teléfono:</strong> ${API.escapeHtml(c.phone)}</div>` : ""}
                      ${c.hours ? `<div>🕒 <strong>Horario:</strong> ${API.escapeHtml(c.hours)}</div>` : ""}
                    </div>
                  </div>
                  <div class="toolbar-inline">
                    ${!isAct ? `<button type="button" class="btn btn-xs btn-primary" data-cli-activate="${c.id}">Usar esta Sede</button>` : ""}
                    <button type="button" class="btn btn-xs btn-outline" data-cli-edit="${c.id}">✏️ Editar</button>
                    ${mc.clinics.length > 1 ? `<button type="button" class="btn btn-xs btn-danger-outline" data-cli-del="${c.id}">✕</button>` : ""}
                  </div>
                </div>`;
            }).join("")}
          </div>
        </div>`
          : activeMultiTab === "reception"
          ? `
        <div class="card">
          <div class="card-header"><div><h4>Modo Recepción / Secretaria (Protegido con PIN)</h4><p class="card-subtitle">Permite agendar citas, enviar WhatsApp, registrar pacientes y cobrar en caja bloqueando historias clínicas y recetas.</p></div></div>
          <div class="form-row cols-2" style="max-width:680px;">
            <div class="form-group"><label for="mu-sec-name">Nombre de la Asistente</label><input type="text" id="mu-sec-name" value="${API.escapeHtml(mc.secretaryName || "Recepción / Asistente")}" /></div>
            <div class="form-group"><label for="mu-doctor-pin">PIN de Médico (4–6 dígitos) ${mc.doctorPinHash ? "— Configurado" : "— Obligatorio"}</label><input type="password" id="mu-doctor-pin" inputmode="numeric" maxlength="8" placeholder="${mc.doctorPinHash ? "Dejar vacío para conservar" : "Ej. 1234"}" /></div>
          </div>
          <div class="toolbar-inline" style="margin-top:0.5rem;">
            <button type="button" id="btn-mu-save-pin" class="btn btn-outline">💾 Guardar PIN</button>
            <button type="button" id="btn-mu-enter-reception" class="btn btn-accent">👩‍💼 Activar Modo Recepción Ahora</button>
          </div>
        </div>`
          : activeMultiTab === "license"
          ? `
        <div class="license-hero">
          <div>
            <span class="badge-pill badge-drive-ok" style="margin-bottom:6px;display:inline-block;">${API.escapeHtml(planLabel)}</span>
            <h4 style="color:var(--doc-primary);">${API.escapeHtml(ws.accountEmail || "")}</h4>
            <p class="card-subtitle">Expedientes privados en tu Google Drive.${curState.expiresAt ? ` • Vigencia hasta: <strong>${Templates.formatDateDisplay(curState.expiresAt)}</strong>` : ""}</p>
          </div>
          <div class="toolbar-inline">
            <button type="button" id="btn-lic-open-pay" class="btn btn-accent btn-sm">💳 Renovar (Tarjeta / PayPal / Banreservas)</button>
            <button type="button" id="btn-lic-recheck" class="btn btn-outline btn-sm">🔄 Verificar Estado</button>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div><h4>Activar Llave Manual de Respaldo</h4></div></div>
          <div class="form-row cols-2" style="max-width:680px;align-items:end;">
            <div class="form-group" style="margin-bottom:0;"><label for="mu-license-input">Llave</label><input type="text" id="mu-license-input" placeholder="MDK-PRO-20271231-XXXXXX" value="${API.escapeHtml(lic.key || "")}" /></div>
            <button type="button" id="btn-mu-activate-key" class="btn btn-primary">🔑 Activar Llave</button>
          </div>
        </div>`
          : isOwner
          ? `
        <div class="card" style="margin-bottom:1rem;">
          <div class="card-header wrap">
            <div>
              <h4>🔌 Conexión con Registro Central (Google Sheets + Apps Script)</h4>
              <p class="card-subtitle">Controla altas, renovaciones (+30d / +1 año), 2 días de gracia y tus datos de Banreservas en vivo.</p>
            </div>
            <div class="toolbar-inline">
              ${liveAdminSheetUrl ? `<a href="${API.escapeHtml(liveAdminSheetUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline">📊 Abrir Google Sheet</a>` : ""}
              <button type="button" id="btn-admin-preview-paywall" class="btn btn-sm btn-accent">👁️ Probar Pantalla de Pago</button>
            </div>
          </div>
          <div class="form-row cols-2" style="margin-bottom:0.7rem;">
            <div class="form-group" style="margin-bottom:0;"><label for="admin-api-url">URL de la Aplicación Web (Apps Script)</label><input type="text" id="admin-api-url" placeholder="https://script.google.com/macros/s/.../exec" value="${API.escapeHtml(getActiveRegistryUrl(ws))}" /></div>
            <div class="form-group" style="margin-bottom:0;"><label for="admin-secret-input">Clave Secreta de Administrador (ADMIN_SECRET)</label><input type="password" id="admin-secret-input" placeholder="La misma clave de tu Apps Script" value="${API.escapeHtml(mc.saasAdmin.adminSecret || "")}" /></div>
          </div>
          <div class="toolbar-inline">
            <button type="button" id="btn-admin-connect-sheet" class="btn btn-sm btn-primary">🔄 Guardar y Conectar con Google Sheets</button>
            <span class="help-text" style="margin:0;">${isCloudAdminConnected ? "✅ Conectado en vivo con tu Google Sheet." : "ℹ️ Pega también la URL en SAAS_REGISTRY_URL (mod_multiusuario_saas.js) para activar el portero en todos los médicos."}</span>
          </div>
        </div>

        <div class="saas-kpi-grid">
          <div class="saas-kpi-box"><span>Total Suscritos</span><strong>${adminStats.total}</strong></div>
          <div class="saas-kpi-box is-ok"><span>Activos / Pagos</span><strong>${adminStats.active}</strong></div>
          <div class="saas-kpi-box is-trial"><span>En Prueba Gratis</span><strong>${adminStats.trial}</strong></div>
          <div class="saas-kpi-box is-grace"><span>En Gracia (2d)</span><strong>${adminStats.grace}</strong></div>
          <div class="saas-kpi-box is-exp"><span>Pendientes / Vencidos</span><strong>${adminStats.expired}</strong></div>
        </div>

        <div class="card" style="margin-bottom:1rem;">
          <div class="card-header wrap">
            <div><h4>🚀 Suscriptores MedDesk (${filteredAdminClients.length} de ${displayedClients.length}) ${isCloudAdminConnected ? "• En vivo" : "• Local"}</h4><p class="card-subtitle">Control exclusivo del administrador. Renueva en 1 clic al confirmar la transferencia en Banreservas.</p></div>
            <div class="toolbar-inline">
              ${isCloudAdminConnected ? `<button type="button" id="btn-saas-refresh-list" class="btn btn-sm btn-outline">🔄 Refrescar</button>` : ""}
              <button type="button" id="btn-saas-export-csv" class="btn btn-sm btn-outline">📊 CSV</button>
              <button type="button" id="btn-saas-new-client" class="btn btn-sm btn-primary">+ Nuevo Suscriptor</button>
            </div>
          </div>
          <div class="saas-filter-strip">
            <button type="button" class="saas-filter-pill ${adminFilterStatus === "ALL" ? "active" : ""}" data-saas-filter="ALL">Todos (${adminStats.total})</button>
            <button type="button" class="saas-filter-pill ${adminFilterStatus === "ACTIVE" ? "active" : ""}" data-saas-filter="ACTIVE">Activos (${adminStats.active})</button>
            <button type="button" class="saas-filter-pill ${adminFilterStatus === "TRIAL" ? "active" : ""}" data-saas-filter="TRIAL">Prueba (${adminStats.trial})</button>
            <button type="button" class="saas-filter-pill ${adminFilterStatus === "GRACE" ? "active" : ""}" data-saas-filter="GRACE">En Gracia (${adminStats.grace})</button>
            <button type="button" class="saas-filter-pill ${adminFilterStatus === "EXPIRED" ? "active" : ""}" data-saas-filter="EXPIRED">Pendientes / Vencidos (${adminStats.expired})</button>
          </div>
          <div class="table-responsive">
            <table class="data-table">
              <thead><tr><th>Médico / Especialidad</th><th>Correo Gmail</th><th>Plan / Vence</th><th>Estado</th><th>Acciones Rápidas</th></tr></thead>
              <tbody>
                ${filteredAdminClients.length ? filteredAdminClients.map((entry) => {
                  const c = entry.client;
                  const idx = entry.origIdx;
                  const stKey = entry.stKey;
                  const isSusp = String(c.manualStatus || c.status || "").toLowerCase() === "suspendida";
                  const renewPlan = String(c.plan || "").toUpperCase().includes("CLINICA") ? "CLINICA" : "PRO";
                  return `
                    <tr>
                      <td><strong>${API.escapeHtml(c.name || c.email)}</strong><br><small style="color:var(--text-muted);">${API.escapeHtml(c.specialty || "Médico")}${c.phone ? " • " + API.escapeHtml(c.phone) : ""}</small></td>
                      <td>${API.escapeHtml(c.email)}</td>
                      <td><strong>${API.escapeHtml(c.plan || "PRO")}</strong><br><small>Vence: ${Templates.formatDateDisplay(c.expiresAt)}</small>${c.notes ? `<br><small style="color:#6b21a8;font-weight:600;">${API.escapeHtml(c.notes.slice(0, 62))}</small>` : ""}</td>
                      <td>${statusPillHtml(c.computedStatus || c.manualStatus || stKey)}</td>
                      <td>
                        <div class="toolbar-inline">
                          ${isCloudAdminConnected ? `<button type="button" class="btn btn-xs btn-primary" data-sheet-renew="${API.escapeHtml(c.email)}|30|${renewPlan}">+30d</button>` : ""}
                          ${isCloudAdminConnected ? `<button type="button" class="btn btn-xs btn-accent" data-sheet-renew="${API.escapeHtml(c.email)}|365|${renewPlan}">+1 año</button>` : ""}
                          ${isCloudAdminConnected ? `<button type="button" class="btn btn-xs btn-outline" data-sheet-toggle="${API.escapeHtml(c.email)}|${isSusp ? "Activa" : "Suspendida"}" title="${isSusp ? "Reactivar" : "Suspender"}">${isSusp ? "▶️" : "⏸️"}</button>` : ""}
                          <button type="button" class="btn btn-xs btn-success" data-saas-wa-idx="${idx}">📲 WA</button>
                          <button type="button" class="btn btn-xs btn-outline" data-saas-edit-idx="${idx}">✏️</button>
                        </div>
                      </td>
                    </tr>`;
                }).join("") : `<tr><td colspan="5" class="empty-state">${displayedClients.length ? "No hay suscriptores en este filtro." : "Sin suscriptores todavía. Conecta tu Google Sheet arriba o agrega el primero."}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h4>🏦 Datos Banreservas, Precios y Reglas de Gracia</h4><p class="card-subtitle">Se guardan en <code>Config_Pagos</code> de tu Google Sheet y actualizan al instante la pantalla de pago de todos los médicos.</p></div></div>
          <div class="form-row cols-3">
            <div class="form-group"><label>Banco</label><input type="text" id="cfg-banco" value="${API.escapeHtml(cfg.banco)}" /></div>
            <div class="form-group"><label>Titular</label><input type="text" id="cfg-titular" value="${API.escapeHtml(cfg.titular)}" /></div>
            <div class="form-group"><label>Tipo de cuenta</label><input type="text" id="cfg-tipo" value="${API.escapeHtml(cfg.tipo_cuenta)}" /></div>
          </div>
          <div class="form-row cols-3">
            <div class="form-group"><label>Número de cuenta Banreservas *</label><input type="text" id="cfg-cuenta" value="${API.escapeHtml(cfg.numero_cuenta)}" /></div>
            <div class="form-group"><label>Cédula / RNC (opcional)</label><input type="text" id="cfg-rnc" value="${API.escapeHtml(cfg.cedula_rnc)}" /></div>
            <div class="form-group"><label>WhatsApp de comprobantes</label><input type="text" id="cfg-wa" value="${API.escapeHtml(cfg.whatsapp_soporte)}" /></div>
          </div>
          <div class="form-row cols-3">
            <div class="form-group"><label>Precio Mensual</label><input type="text" id="cfg-pmes" value="${API.escapeHtml(cfg.precio_mensual)}" /></div>
            <div class="form-group"><label>Precio Anual</label><input type="text" id="cfg-panio" value="${API.escapeHtml(cfg.precio_anual)}" /></div>
            <div class="form-group"><label>Precio Clínica</label><input type="text" id="cfg-pcli" value="${API.escapeHtml(cfg.precio_clinica)}" /></div>
          </div>
          <div class="form-row cols-2">
            <div class="form-group"><label>Días prueba nuevos médicos (0 = exige pago inmediato)</label><input type="number" min="0" max="60" id="cfg-trial" value="${API.escapeHtml(cfg.dias_prueba_nuevos)}" /></div>
            <div class="form-group"><label>Días de gracia tras vencer</label><input type="number" min="0" max="15" id="cfg-grace" value="${API.escapeHtml(cfg.dias_gracia_defecto)}" /></div>
          </div>
          <div class="form-row cols-3">
            <div class="form-group"><label>Link PayPal / Tarjeta Mensual</label><input type="text" id="cfg-link-mes" placeholder="https://www.paypal.com/webapps/billing/..." value="${API.escapeHtml(cfg.link_pago_tarjeta_mensual)}" /></div>
            <div class="form-group"><label>Link PayPal / Tarjeta Anual</label><input type="text" id="cfg-link-anio" placeholder="https://www.paypal.com/webapps/billing/..." value="${API.escapeHtml(cfg.link_pago_tarjeta_anual)}" /></div>
            <div class="form-group"><label>Link PayPal / Tarjeta Clínica</label><input type="text" id="cfg-link-cli" placeholder="https://www.paypal.com/webapps/billing/..." value="${API.escapeHtml(cfg.link_pago_tarjeta_clinica || "")}" /></div>
          </div>
          <div class="form-row cols-3">
            <div class="form-group"><label>PayPal Plan ID Mensual (opcional)</label><input type="text" id="cfg-pp-mes" placeholder="Ej. P-5ML4271244454362WXNWU5NQ" value="${API.escapeHtml(cfg.paypal_plan_mensual || "")}" /></div>
            <div class="form-group"><label>PayPal Plan ID Anual (opcional)</label><input type="text" id="cfg-pp-anio" placeholder="Ej. P-..." value="${API.escapeHtml(cfg.paypal_plan_anual || "")}" /></div>
            <div class="form-group"><label>PayPal Plan ID Clínica (opcional)</label><input type="text" id="cfg-pp-cli" placeholder="Ej. P-..." value="${API.escapeHtml(cfg.paypal_plan_clinica || "")}" /></div>
          </div>
          <div style="background:#f8fafc; border:1px dashed #94a3b8; border-radius:8px; padding:0.7rem 0.9rem; margin-bottom:0.9rem; font-size:0.78rem; color:#334155;">
            <strong>🔗 Tu URL de Webhook para PayPal Developer (Activación 100% Automática):</strong><br/>
            <code style="word-break:break-all; color:#0c2951; font-weight:700;">${API.escapeHtml(getActiveRegistryUrl(ws))}?webhook=paypal&amp;token=TU_WEBHOOK_SECRET</code>
          </div>
          <button type="button" id="btn-admin-save-paycfg" class="btn btn-primary">💾 Guardar Datos Banreservas, PayPal y Reglas en Google Sheets</button>
        </div>`
          : ""
      }
    `;

    sectionEl.querySelectorAll("[data-mu-tab]").forEach((b) => {
      b.addEventListener("click", () => { activeMultiTab = b.dataset.muTab; renderMultiView(sectionEl); });
    });

    if (activeMultiTab === "clinics") {
      document.getElementById("btn-mu-new-clinic").addEventListener("click", () => openClinicModal(null));
      sectionEl.querySelectorAll("[data-cli-activate]").forEach((b) => b.addEventListener("click", () => { mc.activeClinicId = b.dataset.cliActivate; applyActiveClinicToWorkspace(ws, false); renderMultiView(sectionEl); }));
      sectionEl.querySelectorAll("[data-cli-edit]").forEach((b) => b.addEventListener("click", () => { const c = mc.clinics.find((x) => x.id === b.dataset.cliEdit); if (c) openClinicModal(c); }));
      sectionEl.querySelectorAll("[data-cli-del]").forEach((b) => b.addEventListener("click", () => {
        const c = mc.clinics.find((x) => x.id === b.dataset.cliDel);
        if (!c || mc.clinics.length <= 1 || !confirm(`¿Eliminar la sede "${c.name}"?`)) return;
        mc.clinics = mc.clinics.filter((x) => x.id !== c.id);
        if (mc.activeClinicId === c.id) mc.activeClinicId = mc.clinics[0].id;
        applyActiveClinicToWorkspace(ws, false);
        renderMultiView(sectionEl);
      }));
    }

    if (activeMultiTab === "reception") {
      const savePinSettings = () => {
        mc.secretaryName = document.getElementById("mu-sec-name").value.trim() || "Recepción / Asistente";
        const newPin = document.getElementById("mu-doctor-pin").value.trim();
        if (newPin) {
          if (newPin.length < 4) { API.showToast("El PIN debe tener al menos 4 dígitos."); return false; }
          mc.doctorPinHash = hashPin(newPin);
        }
        API.saveAndRefresh();
        return true;
      };
      document.getElementById("btn-mu-save-pin").addEventListener("click", () => { if (savePinSettings()) { renderMultiView(sectionEl); API.showToast("PIN guardado."); } });
      document.getElementById("btn-mu-enter-reception").addEventListener("click", () => {
        if (!savePinSettings()) return;
        if (!mc.doctorPinHash) { API.showToast("Configura primero un PIN de Médico (mínimo 4 dígitos)."); return; }
        setReceptionModeFlag(true);
        applyReceptionModeUI();
        API.navigateTo("dashboard");
        API.showToast("Modo Recepción activado.");
      });
    }

    if (activeMultiTab === "license") {
      document.getElementById("btn-lic-open-pay").addEventListener("click", () => openPaymentOverlay(false));
      document.getElementById("btn-lic-recheck").addEventListener("click", async () => {
        await verifyCentralSubscription(ws, true);
        renderMultiView(sectionEl);
        API.showToast("Estado de suscripción actualizado.");
      });
      document.getElementById("btn-mu-activate-key").addEventListener("click", () => {
        const key = document.getElementById("mu-license-input").value.trim();
        const res = validateLicenseKey(key, ws.accountEmail);
        if (!res.valid) { API.showToast(res.reason); return; }
        mc.license.plan = res.planCode;
        mc.license.key = key.toUpperCase();
        mc.license.expiresAt = res.expiresAt;
        API.saveAndRefresh();
        renderMultiView(sectionEl);
        API.showToast(`¡Llave ${res.planCode} activada hasta ${Templates.formatDateDisplay(res.expiresAt)}!`);
      });
    }

    if (activeMultiTab === "admin" && isOwner) {
      sectionEl.querySelectorAll("[data-saas-filter]").forEach((fb) => {
        fb.addEventListener("click", () => {
          adminFilterStatus = fb.dataset.saasFilter;
          renderMultiView(sectionEl);
        });
      });
      document.getElementById("btn-admin-preview-paywall").addEventListener("click", () => openPaymentOverlay(false));
      document.getElementById("btn-saas-new-client").addEventListener("click", () => openSaasClientModal(null));
      document.getElementById("btn-saas-export-csv").addEventListener("click", () => exportSaasClientsCSV(displayedClients));
      const refreshBtn = document.getElementById("btn-saas-refresh-list");
      if (refreshBtn) refreshBtn.addEventListener("click", () => loadAdminSubscribersFromSheet(ws, true));

      document.getElementById("btn-admin-connect-sheet").addEventListener("click", async () => {
        mc.saasAdmin.apiUrl = document.getElementById("admin-api-url").value.trim();
        mc.saasAdmin.adminSecret = document.getElementById("admin-secret-input").value.trim();
        API.saveAndRefresh();
        const ok = await loadAdminSubscribersFromSheet(ws, true);
        if (ok) API.showToast("¡Conectado en vivo con tu Google Sheet de suscripciones!");
      });

      sectionEl.querySelectorAll("[data-sheet-renew]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [email, days, plan] = btn.dataset.sheetRenew.split("|");
          btn.disabled = true;
          try {
            const res = await callRegistryPost(getActiveRegistryUrl(ws), { action: "admin_renew", adminSecret: mc.saasAdmin.adminSecret, email, days: Number(days), plan });
            if (!res || !res.ok) throw new Error((res && res.error) || "Error");
            API.showToast(`Renovado ${email} hasta ${Templates.formatDateDisplay(res.expiresAt)}`);
            await loadAdminSubscribersFromSheet(ws, true);
          } catch (err) { API.showToast("Error renovando: " + err.message); btn.disabled = false; }
        });
      });

      sectionEl.querySelectorAll("[data-sheet-toggle]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const [email, nextSt] = btn.dataset.sheetToggle.split("|");
          btn.disabled = true;
          try {
            const res = await callRegistryPost(getActiveRegistryUrl(ws), { action: "admin_set_status", adminSecret: mc.saasAdmin.adminSecret, email, manualStatus: nextSt });
            if (!res || !res.ok) throw new Error((res && res.error) || "Error");
            API.showToast(`${email} → ${nextSt}`);
            await loadAdminSubscribersFromSheet(ws, true);
          } catch (err) { API.showToast("Error actualizando estado: " + err.message); btn.disabled = false; }
        });
      });

      sectionEl.querySelectorAll("[data-saas-wa-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = displayedClients[Number(btn.dataset.saasWaIdx)];
          if (!c) return;
          const phone = normalizeWaPhone(c.phone);
          const msg =
            `¡Hola ${c.name || "Colega"}! Te escribimos desde *${CONFIG.PLATFORM_NAME}*.\n\n` +
            `📧 Cuenta Gmail: ${c.email}\n💎 Plan: ${c.plan || "PRO"}\n📅 Vigencia hasta: ${Templates.formatDateDisplay(c.expiresAt)}\n🌐 Acceso web: ${window.location.origin}${window.location.pathname}`;
          window.open(phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
        });
      });

      sectionEl.querySelectorAll("[data-saas-edit-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const c = displayedClients[Number(btn.dataset.saasEditIdx)];
          if (c) openSaasClientModal(c);
        });
      });

      document.getElementById("btn-admin-save-paycfg").addEventListener("click", async () => {
        const newCfg = {
          banco: document.getElementById("cfg-banco").value.trim(),
          titular: document.getElementById("cfg-titular").value.trim(),
          tipo_cuenta: document.getElementById("cfg-tipo").value.trim(),
          numero_cuenta: document.getElementById("cfg-cuenta").value.trim(),
          cedula_rnc: document.getElementById("cfg-rnc").value.trim(),
          whatsapp_soporte: document.getElementById("cfg-wa").value.trim(),
          precio_mensual: document.getElementById("cfg-pmes").value.trim(),
          precio_anual: document.getElementById("cfg-panio").value.trim(),
          precio_clinica: document.getElementById("cfg-pcli").value.trim(),
          dias_prueba_nuevos: document.getElementById("cfg-trial").value.trim(),
          dias_gracia_defecto: document.getElementById("cfg-grace").value.trim(),
          link_pago_tarjeta_mensual: document.getElementById("cfg-link-mes").value.trim(),
          link_pago_tarjeta_anual: document.getElementById("cfg-link-anio").value.trim(),
          link_pago_tarjeta_clinica: document.getElementById("cfg-link-cli").value.trim(),
          paypal_plan_mensual: document.getElementById("cfg-pp-mes").value.trim(),
          paypal_plan_anual: document.getElementById("cfg-pp-anio").value.trim(),
          paypal_plan_clinica: document.getElementById("cfg-pp-cli").value.trim()
        };
        livePaymentCfg = Object.assign({}, DEFAULT_PAYMENT_CFG, newCfg);

        const regUrl = getActiveRegistryUrl(ws);
        const secret = (mc.saasAdmin && mc.saasAdmin.adminSecret) || "";
        if (regUrl && secret) {
          try {
            const res = await callRegistryPost(regUrl, { action: "admin_save_config", adminSecret: secret, config: newCfg });
            if (!res || !res.ok) throw new Error((res && res.error) || "Error");
            API.showToast("Datos de Banreservas, precios y reglas guardados en Google Sheets.");
          } catch (err) { API.showToast("Error guardando en Google Sheets: " + err.message); }
        } else {
          API.showToast("Datos cargados en vista previa. Conecta tu Google Sheet arriba para sincronizarlos.");
        }
      });
    }
  }

  // ==================== 8. REGISTRO Y ARRANCADO ====================
  patchSheetFooterForActiveClinic();

  API.registerView({
    id: "multiusuario",
    navLabel: "Sedes y Equipo",
    navIcon: "🏢",
    title: "Consultorios, Modo Recepción y Suscripciones SaaS",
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

  function syncOwnerSidebarShortcut(ws) {
    const nav = document.querySelector(".sidebar-nav");
    if (!nav) return;
    const existing = nav.querySelector("[data-owner-admin-shortcut='1']");
    const ownerOk = Boolean(ws && isVerifiedOwner(ws));
    if (!ownerOk) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-item nav-admin-owner";
      btn.dataset.ownerAdminShortcut = "1";
      btn.innerHTML = `<span class="nav-icon">🚀</span><span>Panel Admin SaaS</span>`;
      btn.addEventListener("click", () => {
        activeMultiTab = "admin";
        API.navigateTo("multiusuario");
      });
      const settingsBtn = nav.querySelector('[data-view="settings"]');
      if (settingsBtn) nav.insertBefore(btn, settingsBtn);
      else nav.appendChild(btn);
    }
  }

  function renderOwnerAdminStandalone() {
    const sec = document.getElementById("view-multiusuario");
    if (sec && sec.classList.contains("active")) renderMultiView(sec);
  }

  API.onAppLaunch(function (ws) {
    injectMultiStyles();
    ensureMultiClinic(ws);
    applyActiveClinicToWorkspace(ws, true);
    setupReceptionSecurityGuards();
    applyReceptionModeUI();
    syncOwnerSidebarShortcut(ws);
    verifyCentralSubscription(ws, false);
    if (isVerifiedOwner(ws) && getActiveRegistryUrl(ws) && ws.multiClinic.saasAdmin.adminSecret) {
      loadAdminSubscribersFromSheet(ws, true);
    }
  });

  if (document.readyState !== "loading") injectMultiStyles();
  else document.addEventListener("DOMContentLoaded", injectMultiStyles);
})();
