// ============================================================================
// MÓDULO 9 — mod_disenador_papeleria.js (V1)
// Exclusividad de Diseño Editorial del Propietario + Diseñador Visual +
// Subida de Hoja Membretada Propia (General o Por Tipo de Documento):
// - El diseño editorial original (Franja azul marino + rombo dorado + píldora
//   + pie azul marino) queda reservado EXCLUSIVAMENTE para la cuenta propietaria
//   autenticada con Google (CONFIG.OWNER_EMAIL).
// - Todos los demás médicos (y el Modo Demostración) disponen de 4 diseños
//   profesionales propios e independientes:
//     1. Minimalista Clínico (por defecto)
//     2. Acento Lateral Moderno
//     3. Clínico Encuadrado (Centro / Hospital)
//     4. Clásico Académico (Serif)
// - Además, cada médico puede subir su propia hoja membretada (PNG/JPG carta),
//   ya sea una hoja general para todos sus documentos o una hoja distinta por
//   cada tipo de indicación (Medicamentos, Rayos X, RMN, Informe, Recibo, etc.),
//   con control en vivo de márgenes (superior, inferior, laterales) y visibilidad
//   de título, datos del paciente y bloque de firma.
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API || !window.MedDeskApp.Templates) return;

  const { API, CONFIG, Drive, Storage, Templates } = window.MedDeskApp;

  const PUBLIC_THEMES = [
    {
      id: "minimal",
      name: "Minimalista Clínico",
      desc: "Línea superior fina, encabezado limpio y pie discreto sobre blanco.",
      thumbClass: "dp-thumb-minimal"
    },
    {
      id: "sidebar",
      name: "Acento Lateral Moderno",
      desc: "Franja vertical izquierda elegante con bloque de paciente destacado.",
      thumbClass: "dp-thumb-sidebar"
    },
    {
      id: "boxed",
      name: "Clínico Encuadrado",
      desc: "Encabezado en tarjeta estructurada estilo centro médico / hospital.",
      thumbClass: "dp-thumb-boxed"
    },
    {
      id: "academic",
      name: "Clásico Académico",
      desc: "Tipografía serif tradicional con filetes dobles sobrios.",
      thumbClass: "dp-thumb-academic"
    }
  ];

  const OWNER_THEME = {
    id: "owner_editorial",
    name: "Editorial Oficial (Exclusivo)",
    desc: "Tu diseño privado original (azul marino, rombo dorado y píldora). Solo visible en tu cuenta.",
    thumbClass: "dp-thumb-owner"
  };

  let activePreviewDocType = "medicamentos";
  let selectedPerDocType = "medicamentos";

  // ==================== 1. SEGURIDAD PROPIETARIO Y ESTADO ====================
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

  function ensureStationery(ws) {
    if (!ws) return null;
    const owner = isVerifiedOwner(ws);
    if (!ws.stationery || typeof ws.stationery !== "object") {
      ws.stationery = {
        theme: owner ? "owner_editorial" : "minimal",
        logoPos: "left",
        fontStyle: "sans",
        showWatermark: true,
        showFooter: true,
        useCustomLetterhead: false,
        customGeneralBg: "",
        customPerDoc: {},
        marginTopMm: 50,
        marginBottomMm: 26,
        marginSideMm: 18,
        customShowTitle: true,
        customShowPatientMeta: true,
        customShowSignature: true
      };
    }

    const st = ws.stationery;
    const allowedPublic = PUBLIC_THEMES.map((t) => t.id);

    // Blindaje estricto: ningún usuario no propietario puede usar owner_editorial
    if (!owner) {
      if (!allowedPublic.includes(st.theme)) st.theme = "minimal";
    } else {
      if (st.theme !== "owner_editorial" && !allowedPublic.includes(st.theme)) {
        st.theme = "owner_editorial";
      }
    }

    if (!["left", "center", "right"].includes(st.logoPos)) st.logoPos = "left";
    if (!["sans", "serif", "classic"].includes(st.fontStyle)) st.fontStyle = "sans";
    if (typeof st.showWatermark !== "boolean") st.showWatermark = true;
    if (typeof st.showFooter !== "boolean") st.showFooter = true;
    if (typeof st.useCustomLetterhead !== "boolean") st.useCustomLetterhead = false;
    if (typeof st.customGeneralBg !== "string") st.customGeneralBg = "";
    if (!st.customPerDoc || typeof st.customPerDoc !== "object") st.customPerDoc = {};
    if (isNaN(Number(st.marginTopMm))) st.marginTopMm = 50;
    if (isNaN(Number(st.marginBottomMm))) st.marginBottomMm = 26;
    if (isNaN(Number(st.marginSideMm))) st.marginSideMm = 18;
    if (typeof st.customShowTitle !== "boolean") st.customShowTitle = true;
    if (typeof st.customShowPatientMeta !== "boolean") st.customShowPatientMeta = true;
    if (typeof st.customShowSignature !== "boolean") st.customShowSignature = true;

    return st;
  }

  function optimizeLetterheadFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // Optimización a calidad de impresión limpia (~1400px alto máximo) manteniendo peso ligero en Drive/navegador
        const maxH = 1400;
        const maxW = 1100;
        let w = img.width;
        let h = img.height;
        const scale = Math.min(1, maxW / w, maxH / h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        const kb = Math.round((dataUrl.length * 3) / 4 / 1024);
        callback(null, dataUrl, kb);
      };
      img.onerror = () => callback(new Error("No se pudo leer la imagen seleccionada."));
      img.src = ev.target.result;
    };
    reader.onerror = () => callback(new Error("Error leyendo el archivo."));
    reader.readAsDataURL(file);
  }

  // ==================== 2. ESTILOS CSS (4 DISEÑOS + HOJA PROPIA + UI DISEÑADOR) ====================
  function injectDesignerStyles() {
    if (document.getElementById("mod-designer-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-designer-styles";
    style.textContent = `
      /* ---------- FUENTES OPCIONALES EN PAPELERÍA ---------- */
      .medical-sheet.dp-font-sans { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; }
      .medical-sheet.dp-font-serif { font-family: 'Merriweather', Georgia, 'Times New Roman', serif; }
      .medical-sheet.dp-font-classic { font-family: Georgia, 'Times New Roman', serif; }

      /* ---------- DISEÑO 1: MINIMALISTA CLÍNICO ---------- */
      .medical-sheet.dp-theme-minimal {
        border-top: 5px solid var(--doc-primary);
      }
      .dp-min-header {
        padding: 34px 54px 18px;
        display: flex;
        align-items: center;
        gap: 20px;
        border-bottom: 1.5px solid #e2e8f0;
        position: relative;
        z-index: 2;
      }
      .dp-min-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-min-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-logo-wrap {
        width: 96px;
        height: 86px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .dp-logo-wrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
      .dp-monogram-sq {
        width: 72px;
        height: 72px;
        border-radius: 14px;
        background: var(--doc-primary);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.55rem;
        font-weight: 800;
        letter-spacing: 0.04em;
      }
      .dp-min-doc-info { flex: 1; }
      .dp-min-name {
        font-size: 1.52rem;
        font-weight: 800;
        color: var(--doc-primary);
        letter-spacing: -0.01em;
        line-height: 1.18;
      }
      .dp-min-spec {
        font-size: 0.84rem;
        font-weight: 600;
        color: var(--doc-accent);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        margin-top: 3px;
      }
      .dp-min-subspec {
        font-size: 0.8rem;
        color: #475569;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        margin-top: 2px;
      }
      .dp-min-title-bar {
        margin: 18px 54px 12px;
        padding: 7px 14px;
        border-left: 4px solid var(--doc-accent);
        background: #f8fafc;
        font-size: 0.94rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: var(--doc-primary);
        text-transform: uppercase;
        position: relative;
        z-index: 2;
      }
      .dp-light-footer {
        flex-shrink: 0;
        border-top: 1.5px solid #e2e8f0;
        padding: 13px 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 16px;
        flex-wrap: wrap;
        font-size: 0.82rem;
        color: #475569;
        background: #ffffff;
        position: relative;
        z-index: 2;
      }
      .dp-light-footer .sheet-footer-icon { color: var(--doc-primary); }
      .dp-light-footer .sheet-footer-sep { color: #cbd5e1; }

      /* ---------- DISEÑO 2: ACENTO LATERAL MODERNO ---------- */
      .medical-sheet.dp-theme-sidebar {
        padding-left: 22px;
      }
      .dp-side-stripe {
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        width: 18px;
        background: var(--doc-primary);
        border-right: 4px solid var(--doc-accent);
        z-index: 3;
      }
      .dp-side-header {
        padding: 32px 46px 16px 40px;
        display: flex;
        align-items: center;
        gap: 18px;
        position: relative;
        z-index: 2;
      }
      .dp-side-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-side-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-side-title-tag {
        margin: 4px 46px 14px 40px;
        display: flex;
        align-items: center;
        gap: 12px;
        position: relative;
        z-index: 2;
      }
      .dp-side-tag-badge {
        background: var(--doc-primary);
        color: #ffffff;
        padding: 5px 15px;
        border-radius: 5px;
        font-size: 0.84rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .dp-side-tag-rule {
        flex: 1;
        height: 1.5px;
        background: #cbd5e1;
      }
      .dp-side-meta-card {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 16px;
      }
      .dp-side-meta-card .sheet-meta-grid { margin-bottom: 0; }
      .medical-sheet.dp-theme-sidebar .sheet-body {
        padding: 6px 46px 24px 40px;
      }

      /* ---------- DISEÑO 3: CLÍNICO ENCUADRADO (HOSPITAL / CENTRO) ---------- */
      .dp-box-header-wrap {
        padding: 28px 46px 10px;
        position: relative;
        z-index: 2;
      }
      .dp-box-header {
        background: #f8fafc;
        border: 1.5px solid #cbd5e1;
        border-top: 5px solid var(--doc-primary);
        border-radius: 10px;
        padding: 18px 24px;
        display: flex;
        align-items: center;
        gap: 18px;
      }
      .dp-box-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-box-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-box-title-strip {
        margin: 8px 46px 12px;
        padding: 7px 16px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.05);
        border: 1px solid #cbd5e1;
        text-align: center;
        font-size: 0.92rem;
        font-weight: 700;
        color: var(--doc-primary);
        letter-spacing: 0.06em;
        text-transform: uppercase;
        position: relative;
        z-index: 2;
      }
      .dp-box-meta-frame {
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 15px;
        background: #ffffff;
      }
      .dp-box-meta-frame .sheet-meta-grid { margin-bottom: 0; }

      /* ---------- DISEÑO 4: CLÁSICO ACADÉMICO (SERIF) ---------- */
      .dp-acad-top-rule {
        margin: 26px 52px 0;
        border-top: 2px solid var(--doc-primary);
        border-bottom: 1px solid var(--doc-accent);
        height: 5px;
        position: relative;
        z-index: 2;
      }
      .dp-acad-header {
        padding: 18px 52px 14px;
        display: flex;
        align-items: center;
        gap: 18px;
        position: relative;
        z-index: 2;
      }
      .dp-acad-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-acad-header.dp-logo-center { flex-direction: column; text-align: center; gap: 8px; }
      .dp-acad-name {
        font-family: 'Merriweather', Georgia, serif;
        font-size: 1.56rem;
        font-weight: 700;
        color: var(--doc-primary);
        line-height: 1.2;
      }
      .dp-acad-spec {
        font-family: 'Merriweather', Georgia, serif;
        font-size: 0.82rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #334155;
        margin-top: 5px;
      }
      .dp-acad-title {
        margin: 8px 52px 14px;
        padding-bottom: 6px;
        border-bottom: 1.5px solid var(--doc-primary);
        text-align: center;
        font-family: 'Merriweather', Georgia, serif;
        font-size: 0.96rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: var(--doc-primary);
        text-transform: uppercase;
        position: relative;
        z-index: 2;
      }
      .dp-acad-footer {
        flex-shrink: 0;
        margin: 0 52px 24px;
        padding-top: 10px;
        border-top: 2px solid var(--doc-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 14px;
        flex-wrap: wrap;
        font-size: 0.8rem;
        color: #334155;
        position: relative;
        z-index: 2;
      }
      .dp-acad-footer .sheet-footer-icon { color: var(--doc-primary); }

      /* ---------- HOJA MEMBRETADA PROPIA SUBIDA POR EL MÉDICO ---------- */
      .medical-sheet.dp-theme-custom-bg {
        background: #ffffff;
        position: relative;
      }
      .dp-custom-bg-img {
        position: absolute;
        top: 0;
        left: 0;
        width: 8.5in;
        height: 11in;
        object-fit: contain;
        object-position: top center;
        pointer-events: none;
        z-index: 0;
      }
      .dp-custom-overlay {
        position: relative;
        z-index: 2;
        flex: 1;
        display: flex;
        flex-direction: column;
      }
      .dp-custom-doc-title {
        font-size: 0.98rem;
        font-weight: 700;
        color: var(--doc-primary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 12px;
        padding-bottom: 4px;
        border-bottom: 1.5px solid var(--doc-accent);
      }

      /* ---------- UI DEL DISEÑADOR EN MI PERFIL Y DISEÑO ---------- */
      .dp-workspace {
        display: grid;
        grid-template-columns: 1.15fr 0.85fr;
        gap: 1.35rem;
        align-items: start;
      }
      .dp-themes-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 0.7rem;
        margin-bottom: 1rem;
      }
      .dp-theme-btn {
        border: 1.8px solid var(--border-color);
        border-radius: 10px;
        padding: 0.7rem;
        background: #ffffff;
        cursor: pointer;
        text-align: left;
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        transition: all 0.14s ease;
        font-family: inherit;
      }
      .dp-theme-btn:hover { border-color: var(--doc-primary); background: var(--bg-subtle); }
      .dp-theme-btn.active {
        border-color: var(--doc-primary);
        background: #f0f5fb;
        box-shadow: 0 0 0 2px rgba(12, 41, 81, 0.14);
      }
      .dp-theme-thumb {
        width: 44px;
        height: 58px;
        border-radius: 5px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        position: relative;
        flex-shrink: 0;
        overflow: hidden;
      }
      .dp-thumb-owner::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 7px; background: var(--doc-primary); border-bottom: 2px solid var(--doc-accent); }
      .dp-thumb-owner::after { content: ""; position: absolute; bottom: 0; left: 0; right: 0; height: 6px; background: var(--doc-primary); border-top: 2px solid var(--doc-accent); }
      .dp-thumb-minimal::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--doc-primary); }
      .dp-thumb-minimal::after { content: ""; position: absolute; top: 15px; left: 6px; right: 6px; height: 1px; background: #cbd5e1; }
      .dp-thumb-sidebar::before { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 7px; background: var(--doc-primary); border-right: 2px solid var(--doc-accent); }
      .dp-thumb-boxed::before { content: ""; position: absolute; top: 6px; left: 5px; right: 5px; height: 14px; background: #eef2f6; border-top: 3px solid var(--doc-primary); border-radius: 2px; }
      .dp-thumb-academic::before { content: ""; position: absolute; top: 6px; left: 6px; right: 6px; height: 3px; border-top: 2px solid var(--doc-primary); border-bottom: 1px solid var(--doc-accent); }
      .dp-thumb-academic::after { content: ""; position: absolute; bottom: 6px; left: 6px; right: 6px; height: 2px; background: var(--doc-primary); }
      .dp-theme-meta strong { display: block; font-size: 0.84rem; color: var(--doc-primary); line-height: 1.25; }
      .dp-theme-meta span { display: block; font-size: 0.73rem; color: var(--text-muted); margin-top: 2px; line-height: 1.35; }
      .dp-custom-box {
        border: 1.5px solid var(--border-color);
        border-left: 4px solid var(--doc-accent);
        border-radius: 10px;
        padding: 1rem;
        background: #fffdf9;
        margin-top: 0.9rem;
      }
      .dp-perdoc-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-top: 0.55rem;
      }
      .dp-perdoc-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 3px 9px;
        border-radius: 99px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        font-size: 0.73rem;
        font-weight: 600;
      }
      .dp-perdoc-chip button {
        background: transparent;
        border: none;
        color: #b91c1c;
        cursor: pointer;
        font-weight: 800;
        font-size: 0.78rem;
      }
      .dp-preview-stage {
        background: #dce3ec;
        border-radius: 12px;
        padding: 0.85rem;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .dp-preview-viewport {
        width: 344px;
        height: 445px;
        overflow: hidden;
        background: #ffffff;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.2);
        border-radius: 4px;
        position: relative;
      }
      .dp-preview-scaler {
        width: 8.5in;
        min-height: 11in;
        transform: scale(0.4215);
        transform-origin: top left;
        pointer-events: none;
      }
      .dp-preview-scaler .medical-sheet { box-shadow: none; }

      @media (max-width: 1120px) {
        .dp-workspace { grid-template-columns: 1fr; }
      }
      @media (max-width: 640px) {
        .dp-themes-grid { grid-template-columns: 1fr; }
        .dp-preview-viewport { width: 290px; height: 375px; }
        .dp-preview-scaler { transform: scale(0.355); }
      }
      @media print {
        .dp-custom-bg-img {
          width: 8.5in !important;
          height: 11in !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 3. RENDERIZADO DE LOS 4 DISEÑOS Y HOJA PROPIA ====================
  const FOOTER_SVGS = {
    phone: `<svg class="sheet-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    mail: `<svg class="sheet-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
    instagram: `<svg class="sheet-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`
  };

  function buildFooterContacts(profile) {
    const items = [];
    if (profile.phone) items.push(`<span class="sheet-footer-item">${FOOTER_SVGS.phone}<span>${API.escapeHtml(profile.phone)}</span></span>`);
    if (profile.email) items.push(`<span class="sheet-footer-item">${FOOTER_SVGS.mail}<span>${API.escapeHtml(profile.email)}</span></span>`);
    if (profile.social) items.push(`<span class="sheet-footer-item">${FOOTER_SVGS.instagram}<span>${API.escapeHtml(profile.social)}</span></span>`);
    if (!items.length) return `<span class="sheet-footer-item">${API.escapeHtml(profile.doctorName || "")}</span>`;
    return items.join(`<span class="sheet-footer-sep">|</span>`);
  }

  function buildCommonParts(docData, profile) {
    const meta = Templates.TEMPLATE_META[docData.type] || Templates.TEMPLATE_META.rayosx;
    const initials = Templates.getInitials(profile.doctorName);
    const logoHtml = profile.logoDataUrl
      ? `<img src="${profile.logoDataUrl}" alt="Logo" />`
      : `<div class="dp-monogram-sq">${API.escapeHtml(initials)}</div>`;

    const watermarkHtml = profile.logoDataUrl
      ? `<img src="${profile.logoDataUrl}" alt="" />`
      : `<span class="sheet-watermark-text">${API.escapeHtml(initials)}</span>`;

    const secondLabel = meta.secondField === "cedula" ? "Cédula / ID:" : "Diagnóstico:";
    const secondValue = meta.secondField === "cedula" ? docData.patientId : docData.diagnosis;

    let checksHtml = "";
    if (meta.checks) {
      const selected = Array.isArray(docData.checks) ? docData.checks : [];
      const boxes = meta.checks.options
        .map((opt) => {
          const isChecked = selected.includes(opt);
          return `<span class="sheet-check-item"><span class="sheet-checkbox-box">${isChecked ? "✓" : ""}</span><span>${API.escapeHtml(opt)}</span></span>`;
        })
        .join("");
      checksHtml = `<div class="sheet-checks-row"><span>${API.escapeHtml(meta.checks.label)}</span>${boxes}</div>`;
    }

    const sectionHeadingHtml = meta.sectionHeading
      ? `<div class="sheet-section-heading">${API.escapeHtml(meta.sectionHeading)}</div>`
      : "";

    const signatureVisual =
      profile.useDigitalStamp && profile.stampDataUrl
        ? `<img class="signature-stamp-img" src="${profile.stampDataUrl}" alt="Firma y sello" />`
        : `<div class="signature-space"></div>`;

    const licenseHtml = profile.license
      ? `<div class="signature-license">${API.escapeHtml(profile.license)}</div>`
      : "";

    const isStructuredDoc = Boolean(docData.type === "informe" || meta.isStructured);
    const bodyFormatted = typeof meta.customBodyRenderer === "function"
      ? meta.customBodyRenderer(docData, profile, {
          escapeHtml: API.escapeHtml,
          formatBodyWithBoldHeadings: Templates.formatBodyWithBoldHeadings,
          formatDateDisplay: Templates.formatDateDisplay
        })
      : Templates.formatBodyWithBoldHeadings(docData.body, isStructuredDoc);

    const metaGridHtml = `
      <div class="sheet-meta-grid">
        <div class="sheet-field">
          <span class="sheet-field-label">Nombre del paciente:</span>
          <span class="sheet-field-value">${API.escapeHtml(docData.patientName)}</span>
        </div>
        <div class="sheet-field">
          <span class="sheet-field-label">Fecha:</span>
          <span class="sheet-field-value">${API.escapeHtml(Templates.formatDateDisplay(docData.date))}</span>
        </div>
        <div class="sheet-field">
          <span class="sheet-field-label">${secondLabel}</span>
          <span class="sheet-field-value">${API.escapeHtml(secondValue)}</span>
        </div>
        <div class="sheet-field">
          <span class="sheet-field-label">Edad:</span>
          <span class="sheet-field-value">${API.escapeHtml(docData.age)}</span>
        </div>
      </div>`;

    const signatureBlockHtml = `
      <div class="sheet-signature-zone">
        <div class="signature-block">
          ${signatureVisual}
          <div class="signature-line">Firma y sello</div>
          ${licenseHtml}
        </div>
      </div>`;

    return {
      meta,
      logoHtml,
      watermarkHtml,
      checksHtml,
      sectionHeadingHtml,
      isStructuredDoc,
      bodyFormatted,
      metaGridHtml,
      signatureBlockHtml
    };
  }

  function renderCustomLetterheadSheet(docData, profile, st, bgDataUrl, perOverride) {
    const p = buildCommonParts(docData, profile);
    const topMm = perOverride && perOverride.marginTopMm != null && perOverride.marginTopMm !== ""
      ? Number(perOverride.marginTopMm)
      : Number(st.marginTopMm || 50);
    const bottomMm = perOverride && perOverride.marginBottomMm != null && perOverride.marginBottomMm !== ""
      ? Number(perOverride.marginBottomMm)
      : Number(st.marginBottomMm || 26);
    const sideMm = Number(st.marginSideMm || 18);

    const showTitle = perOverride && typeof perOverride.showTitle === "boolean"
      ? perOverride.showTitle
      : st.customShowTitle;

    return `
      <article class="medical-sheet dp-theme-custom-bg dp-font-${API.escapeHtml(st.fontStyle)}">
        <img class="dp-custom-bg-img" src="${bgDataUrl}" alt="Hoja membretada" />
        <div class="dp-custom-overlay" style="padding:${topMm}mm ${sideMm}mm ${bottomMm}mm ${sideMm}mm;">
          ${showTitle ? `<div class="dp-custom-doc-title">${API.escapeHtml(p.meta.pillTitle)}</div>` : ""}
          ${st.customShowPatientMeta ? p.metaGridHtml : ""}
          ${p.checksHtml}
          ${p.sectionHeadingHtml}
          <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
          ${st.customShowSignature ? p.signatureBlockHtml : ""}
        </div>
      </article>
    `;
  }

  function renderBuiltInPublicSheet(docData, profile, st) {
    const p = buildCommonParts(docData, profile);
    const fontCls = `dp-font-${API.escapeHtml(st.fontStyle)}`;
    const logoPosCls = `dp-logo-${API.escapeHtml(st.logoPos)}`;
    const wmHtml = st.showWatermark ? `<div class="sheet-watermark">${p.watermarkHtml}</div>` : "";
    const contacts = buildFooterContacts(profile);

    // 1. MINIMALISTA CLÍNICO
    if (st.theme === "minimal") {
      return `
        <article class="medical-sheet dp-theme-minimal ${fontCls}">
          <header class="dp-min-header ${logoPosCls}">
            <div class="dp-logo-wrap">${p.logoHtml}</div>
            <div class="dp-min-doc-info">
              <div class="dp-min-name">${API.escapeHtml(profile.doctorName || "DR. NOMBRE DEL MÉDICO")}</div>
              ${profile.specLine1 ? `<div class="dp-min-spec">${API.escapeHtml(profile.specLine1)}</div>` : ""}
              ${profile.specLine2 ? `<div class="dp-min-subspec">${API.escapeHtml(profile.specLine2)}</div>` : ""}
            </div>
          </header>

          <div class="dp-min-title-bar">${API.escapeHtml(p.meta.pillTitle)}</div>

          <div class="sheet-body">
            ${wmHtml}
            <div class="sheet-content-layer">
              ${p.metaGridHtml}
              ${p.checksHtml}
              ${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>

          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

    // 2. ACENTO LATERAL MODERNO
    if (st.theme === "sidebar") {
      return `
        <article class="medical-sheet dp-theme-sidebar ${fontCls}">
          <div class="dp-side-stripe"></div>
          <header class="dp-side-header ${logoPosCls}">
            <div class="dp-logo-wrap">${p.logoHtml}</div>
            <div class="dp-min-doc-info">
              <div class="dp-min-name">${API.escapeHtml(profile.doctorName || "DR. NOMBRE DEL MÉDICO")}</div>
              ${profile.specLine1 ? `<div class="dp-min-spec">${API.escapeHtml(profile.specLine1)}</div>` : ""}
              ${profile.specLine2 ? `<div class="dp-min-subspec">${API.escapeHtml(profile.specLine2)}</div>` : ""}
            </div>
          </header>

          <div class="dp-side-title-tag">
            <span class="dp-side-tag-badge">${API.escapeHtml(p.meta.pillTitle)}</span>
            <span class="dp-side-tag-rule"></span>
          </div>

          <div class="sheet-body">
            ${wmHtml}
            <div class="sheet-content-layer">
              <div class="dp-side-meta-card">${p.metaGridHtml}</div>
              ${p.checksHtml}
              ${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>

          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

    // 3. CLÍNICO ENCUADRADO (HOSPITAL / CENTRO)
    if (st.theme === "boxed") {
      return `
        <article class="medical-sheet dp-theme-boxed ${fontCls}">
          <div class="dp-box-header-wrap">
            <header class="dp-box-header ${logoPosCls}">
              <div class="dp-logo-wrap">${p.logoHtml}</div>
              <div class="dp-min-doc-info">
                <div class="dp-min-name">${API.escapeHtml(profile.doctorName || "DR. NOMBRE DEL MÉDICO")}</div>
                ${profile.specLine1 ? `<div class="dp-min-spec">${API.escapeHtml(profile.specLine1)}</div>` : ""}
                ${profile.specLine2 ? `<div class="dp-min-subspec">${API.escapeHtml(profile.specLine2)}</div>` : ""}
              </div>
            </header>
          </div>

          <div class="dp-box-title-strip">${API.escapeHtml(p.meta.pillTitle)}</div>

          <div class="sheet-body">
            ${wmHtml}
            <div class="sheet-content-layer">
              <div class="dp-box-meta-frame">${p.metaGridHtml}</div>
              ${p.checksHtml}
              ${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>

          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

    // 4. CLÁSICO ACADÉMICO (SERIF)
    return `
      <article class="medical-sheet dp-theme-academic ${fontCls}">
        <div class="dp-acad-top-rule"></div>
        <header class="dp-acad-header ${logoPosCls}">
          <div class="dp-logo-wrap">${p.logoHtml}</div>
          <div class="dp-min-doc-info">
            <div class="dp-acad-name">${API.escapeHtml(profile.doctorName || "DR. NOMBRE DEL MÉDICO")}</div>
            ${profile.specLine1 ? `<div class="dp-acad-spec">${API.escapeHtml(profile.specLine1)}</div>` : ""}
            ${profile.specLine2 ? `<div class="dp-acad-spec" style="opacity:0.8;">${API.escapeHtml(profile.specLine2)}</div>` : ""}
          </div>
        </header>

        <div class="dp-acad-title">${API.escapeHtml(p.meta.pillTitle)}</div>

        <div class="sheet-body">
          ${wmHtml}
          <div class="sheet-content-layer">
            ${p.metaGridHtml}
            ${p.checksHtml}
            ${p.sectionHeadingHtml}
            <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
            ${p.signatureBlockHtml}
          </div>
        </div>

        ${st.showFooter ? `<footer class="dp-acad-footer">${contacts}</footer>` : ""}
      </article>`;
  }

  function patchRenderSheetForStationery() {
    if (Templates._stationeryDesignerPatched) return;
    Templates._stationeryDesignerPatched = true;

    const origRenderSheet = Templates.renderSheetHTML;
    Templates.renderSheetHTML = function (docData, profile) {
      const ws = API.getWorkspace();
      const st = ensureStationery(ws);
      if (!st) return origRenderSheet(docData, profile);

      // 1. Si el médico activó Hoja Membretada Propia, verificar si tiene hoja específica para este documento o general
      if (st.useCustomLetterhead) {
        const perEntry = st.customPerDoc && st.customPerDoc[docData.type];
        const perBg = perEntry && perEntry.bg ? perEntry.bg : "";
        const activeBg = perBg || st.customGeneralBg || "";
        if (activeBg) {
          return renderCustomLetterheadSheet(docData, profile, st, activeBg, perBg ? perEntry : null);
        }
      }

      // 2. Diseño editorial original EXCLUSIVO solo para la cuenta propietaria verificada
      if (isVerifiedOwner(ws) && st.theme === "owner_editorial") {
        return origRenderSheet(docData, profile);
      }

      // 3. Cualquiera de los 4 diseños propios para los demás médicos
      return renderBuiltInPublicSheet(docData, profile, st);
    };
  }

  // ==================== 4. TARJETA INTERACTIVA EN "MI PERFIL Y DISEÑO" ====================
  function getSampleDocData(docType) {
    const meta = Templates.TEMPLATE_META[docType] || Templates.TEMPLATE_META.medicamentos;
    return {
      type: docType,
      patientName: "Ana María Rodríguez",
      patientId: "001-1234567-8",
      date: Storage.getTodayISO(),
      diagnosis: "Control clínico de especialidad",
      age: "38 años",
      checks: meta && meta.checks && meta.checks.options ? [meta.checks.options[0]] : [],
      body:
        docType === "medicamentos"
          ? "1. Paracetamol 500 mg: 1 tableta cada 8 horas por 5 días.\n2. Omeprazol 20 mg: 1 cápsula en ayunas por 14 días.\n\nRecomendaciones: Hidratación adecuada y acudir a consulta de control."
          : "Indicación de ejemplo generada automáticamente para visualizar márgenes, encabezado, tipografía y bloque de firma en tu papelería médica."
    };
  }

  function updateDesignerMiniPreview() {
    const stage = document.getElementById("dp-live-mini-sheet");
    const ws = API.getWorkspace();
    if (!stage || !ws) return;
    const sample = getSampleDocData(activePreviewDocType);
    stage.innerHTML = Templates.renderSheetHTML(sample, ws.profile);
    if (document.getElementById("view-documents") && document.getElementById("view-documents").classList.contains("active")) {
      API.renderDocumentPreview();
    }
  }

  function renderDesignerCard() {
    const form = document.getElementById("settings-form");
    const ws = API.getWorkspace();
    if (!form || !ws) return;

    const st = ensureStationery(ws);
    const owner = isVerifiedOwner(ws);

    let card = document.getElementById("dp-stationery-card");
    if (!card) {
      card = document.createElement("div");
      card.id = "dp-stationery-card";
      card.className = "card settings-full-width";
      const driveCard = form.querySelector(".settings-full-width");
      if (driveCard) form.insertBefore(card, driveCard);
      else form.appendChild(card);
    }

    const availableThemes = owner ? [OWNER_THEME, ...PUBLIC_THEMES] : PUBLIC_THEMES;
    const allTemplates = Templates.TEMPLATE_ORDER.map((k) => ({
      key: k,
      meta: Templates.TEMPLATE_META[k] || { num: "", shortLabel: k, icon: "📄", pillTitle: k }
    }));

    if (!allTemplates.some((t) => t.key === selectedPerDocType) && allTemplates.length) {
      selectedPerDocType = allTemplates[0].key;
    }

    const perDocKeys = Object.keys(st.customPerDoc || {}).filter((k) => st.customPerDoc[k] && st.customPerDoc[k].bg);
    const currentPerEntry = (st.customPerDoc && st.customPerDoc[selectedPerDocType]) || {};

    card.innerHTML = `
      <div class="card-header wrap">
        <div>
          <h4>🎨 Diseñador de Papelería y Hoja Membretada Propia</h4>
          <p class="card-subtitle">Elige uno de los diseños incluidos para tus indicaciones o sube tu propia hoja membretada (PNG/JPG tamaño carta) general o por tipo de documento.</p>
        </div>
        <button type="button" id="btn-dp-open-docs" class="btn btn-sm btn-outline">📄 Ver en Plantillas e Indicaciones</button>
      </div>

      <div class="dp-workspace">
        <div>
          <label style="font-size:0.8rem; font-weight:700; color:var(--doc-primary); display:block; margin-bottom:0.45rem;">1. Elige el diseño base de tus documentos:</label>
          <div class="dp-themes-grid">
            ${availableThemes
              .map(
                (t) => `
              <button type="button" class="dp-theme-btn ${st.theme === t.id && !st.useCustomLetterhead ? "active" : ""}" data-dp-theme="${t.id}">
                <div class="dp-theme-thumb ${t.thumbClass}"></div>
                <div class="dp-theme-meta">
                  <strong>${API.escapeHtml(t.name)}</strong>
                  <span>${API.escapeHtml(t.desc)}</span>
                </div>
              </button>`
              )
              .join("")}
          </div>

          <div class="form-row cols-2" style="margin-bottom:0.75rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="dp-logo-pos">Posición del logotipo</label>
              <select id="dp-logo-pos" ${owner && st.theme === "owner_editorial" && !st.useCustomLetterhead ? "disabled" : ""}>
                <option value="left" ${st.logoPos === "left" ? "selected" : ""}>Izquierda</option>
                <option value="center" ${st.logoPos === "center" ? "selected" : ""}>Centrado arriba</option>
                <option value="right" ${st.logoPos === "right" ? "selected" : ""}>Derecha</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="dp-font-style">Estilo de tipografía</label>
              <select id="dp-font-style">
                <option value="sans" ${st.fontStyle === "sans" ? "selected" : ""}>Moderna Limpia (Sans-Serif)</option>
                <option value="serif" ${st.fontStyle === "serif" ? "selected" : ""}>Editorial (Merriweather Serif)</option>
                <option value="classic" ${st.fontStyle === "classic" ? "selected" : ""}>Clásica (Georgia)</option>
              </select>
            </div>
          </div>

          <div class="toolbar-inline" style="gap:1rem; margin-bottom:0.5rem;">
            <label class="checkbox-inline">
              <input type="checkbox" id="dp-show-watermark" ${st.showWatermark ? "checked" : ""} />
              <span>Marca de agua con mi logo</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="dp-show-footer" ${st.showFooter ? "checked" : ""} />
              <span>Mostrar pie de página de contacto</span>
            </label>
          </div>

          <!-- SECCIÓN 2: SUBIR HOJA MEMBRETADA PROPIA -->
          <div class="dp-custom-box">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.65rem;">
              <label class="checkbox-inline" style="font-weight:700 !important; color:var(--doc-primary);">
                <input type="checkbox" id="dp-use-custom-lh" ${st.useCustomLetterhead ? "checked" : ""} />
                <span>🖼️ Usar mi propia hoja membretada subida (PNG / JPG tamaño carta)</span>
              </label>
              ${st.useCustomLetterhead ? `<span class="badge-pill badge-drive-ok">Activo</span>` : ""}
            </div>

            <div id="dp-custom-lh-controls" class="${st.useCustomLetterhead ? "" : "hidden"}">
              <p class="card-subtitle" style="margin-bottom:0.75rem;">
                Sube el diseño en blanco de tu papelería (tamaño carta 8.5" × 11"). MedDesk escribirá encima los datos del paciente, indicaciones y firma respetando tus márgenes.
              </p>

              <!-- A. Hoja general -->
              <div class="form-group" style="background:#ffffff; border:1px solid var(--border-color); border-radius:8px; padding:0.7rem;">
                <label>A. Hoja membretada GENERAL (aplica a todas tus plantillas)</label>
                <div class="toolbar-inline">
                  <input type="file" id="dp-general-bg-file" accept="image/png,image/jpeg,image/webp" style="max-width:270px;" />
                  ${st.customGeneralBg ? `<span class="badge-pill badge-drive-ok">✓ Hoja general cargada</span><button type="button" id="btn-dp-remove-general-bg" class="btn btn-xs btn-danger-outline">Quitar</button>` : `<span class="help-text" style="margin:0;">Sin hoja general</span>`}
                </div>
              </div>

              <!-- B. Hoja específica por tipo de documento -->
              <div class="form-group" style="background:#ffffff; border:1px solid var(--border-color); border-radius:8px; padding:0.7rem;">
                <label>B. Opcional — Hoja distinta por tipo de documento (ej. solo para Medicamentos o Rayos X)</label>
                <div class="form-row cols-2" style="align-items:end; margin-bottom:0.5rem;">
                  <div>
                    <label for="dp-perdoc-select" style="font-size:0.74rem; color:var(--text-muted);">Tipo de documento</label>
                    <select id="dp-perdoc-select">
                      ${allTemplates
                        .map(
                          (t) =>
                            `<option value="${API.escapeHtml(t.key)}" ${t.key === selectedPerDocType ? "selected" : ""}>${t.meta.icon || "📄"} ${API.escapeHtml(t.meta.shortLabel)}${st.customPerDoc[t.key] && st.customPerDoc[t.key].bg ? " (✓ propia)" : ""}</option>`
                        )
                        .join("")}
                    </select>
                  </div>
                  <div>
                    <label for="dp-perdoc-bg-file" style="font-size:0.74rem; color:var(--text-muted);">Subir hoja para este documento</label>
                    <input type="file" id="dp-perdoc-bg-file" accept="image/png,image/jpeg,image/webp" />
                  </div>
                </div>

                ${
                  currentPerEntry && currentPerEntry.bg
                    ? `<div class="form-row cols-3" style="margin-top:0.45rem; padding-top:0.45rem; border-top:1px dashed var(--border-color);">
                        <div>
                          <label style="font-size:0.72rem;">Margen sup. propio (mm)</label>
                          <input type="number" id="dp-perdoc-top" min="5" max="130" placeholder="Global (${st.marginTopMm})" value="${currentPerEntry.marginTopMm != null ? currentPerEntry.marginTopMm : ""}" />
                        </div>
                        <div>
                          <label style="font-size:0.72rem;">Margen inf. propio (mm)</label>
                          <input type="number" id="dp-perdoc-bottom" min="5" max="100" placeholder="Global (${st.marginBottomMm})" value="${currentPerEntry.marginBottomMm != null ? currentPerEntry.marginBottomMm : ""}" />
                        </div>
                        <div style="display:flex; align-items:end;">
                          <label class="checkbox-inline" style="font-size:0.75rem !important;">
                            <input type="checkbox" id="dp-perdoc-title" ${currentPerEntry.showTitle !== false ? "checked" : ""} />
                            <span>Título aquí</span>
                          </label>
                        </div>
                      </div>`
                    : ""
                }

                ${
                  perDocKeys.length
                    ? `<div class="dp-perdoc-chips">
                        ${perDocKeys
                          .map((k) => {
                            const lbl = (Templates.TEMPLATE_META[k] && Templates.TEMPLATE_META[k].shortLabel) || k;
                            return `<span class="dp-perdoc-chip">✓ ${API.escapeHtml(lbl)} <button type="button" data-dp-del-perdoc="${API.escapeHtml(k)}" title="Quitar hoja propia">×</button></span>`;
                          })
                          .join("")}
                      </div>`
                    : ""
                }
              </div>

              <!-- C. Ajuste de márgenes globales y elementos visibles -->
              <div class="form-row cols-3" style="margin-bottom:0.65rem;">
                <div class="form-group" style="margin-bottom:0;">
                  <label for="dp-margin-top">Margen Superior: <strong id="dp-val-top">${st.marginTopMm} mm</strong></label>
                  <input type="range" id="dp-margin-top" min="10" max="115" value="${st.marginTopMm}" />
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label for="dp-margin-bottom">Margen Inferior: <strong id="dp-val-bottom">${st.marginBottomMm} mm</strong></label>
                  <input type="range" id="dp-margin-bottom" min="10" max="90" value="${st.marginBottomMm}" />
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label for="dp-margin-side">Laterales: <strong id="dp-val-side">${st.marginSideMm} mm</strong></label>
                  <input type="range" id="dp-margin-side" min="8" max="35" value="${st.marginSideMm}" />
                </div>
              </div>

              <div class="toolbar-inline" style="gap:0.9rem;">
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-title" ${st.customShowTitle ? "checked" : ""} /><span>Mostrar título</span></label>
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-meta" ${st.customShowPatientMeta ? "checked" : ""} /><span>Mostrar datos paciente</span></label>
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-sig" ${st.customShowSignature ? "checked" : ""} /><span>Mostrar firma y sello</span></label>
              </div>
            </div>
          </div>
        </div>

        <!-- VISTA PREVIA EN VIVO DEL DISEÑO -->
        <div class="dp-preview-stage">
          <div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:0.5rem; margin-bottom:0.6rem; flex-wrap:wrap;">
            <strong style="font-size:0.8rem; color:#334155;">Vista Previa en Vivo (Carta)</strong>
            <select id="dp-preview-type-select" style="width:auto; padding:0.24rem 0.55rem; font-size:0.75rem;">
              ${allTemplates
                .map(
                  (t) => `<option value="${API.escapeHtml(t.key)}" ${t.key === activePreviewDocType ? "selected" : ""}>${t.meta.icon || "📄"} ${API.escapeHtml(t.meta.shortLabel)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="dp-preview-viewport">
            <div class="dp-preview-scaler" id="dp-live-mini-sheet"></div>
          </div>
          <span class="help-text" style="margin-top:0.55rem; text-align:center;">Todos los cambios se guardan y sincronizan automáticamente con tu Google Drive.</span>
        </div>
      </div>
    `;

    // Eventos del diseñador
    document.getElementById("btn-dp-open-docs").addEventListener("click", () => API.navigateTo("documents"));

    card.querySelectorAll("[data-dp-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.dpTheme;
        if (chosen === "owner_editorial" && !isVerifiedOwner(ws)) return;
        st.theme = chosen;
        st.useCustomLetterhead = false;
        API.saveAndRefresh();
        renderDesignerCard();
        API.showToast(`Diseño de papelería actualizado.`);
      });
    });

    document.getElementById("dp-logo-pos").addEventListener("change", (e) => {
      st.logoPos = e.target.value;
      API.saveAndRefresh();
      updateDesignerMiniPreview();
    });

    document.getElementById("dp-font-style").addEventListener("change", (e) => {
      st.fontStyle = e.target.value;
      API.saveAndRefresh();
      updateDesignerMiniPreview();
    });

    document.getElementById("dp-show-watermark").addEventListener("change", (e) => {
      st.showWatermark = e.target.checked;
      API.saveAndRefresh();
      updateDesignerMiniPreview();
    });

    document.getElementById("dp-show-footer").addEventListener("change", (e) => {
      st.showFooter = e.target.checked;
      API.saveAndRefresh();
      updateDesignerMiniPreview();
    });

    document.getElementById("dp-use-custom-lh").addEventListener("change", (e) => {
      st.useCustomLetterhead = e.target.checked;
      API.saveAndRefresh();
      renderDesignerCard();
    });

    document.getElementById("dp-preview-type-select").addEventListener("change", (e) => {
      activePreviewDocType = e.target.value;
      updateDesignerMiniPreview();
    });

    // Subida de Hoja General
    const genFile = document.getElementById("dp-general-bg-file");
    if (genFile) {
      genFile.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        optimizeLetterheadFile(file, (err, dataUrl, kb) => {
          if (err) { API.showToast(err.message); return; }
          st.customGeneralBg = dataUrl;
          st.useCustomLetterhead = true;
          API.saveAndRefresh();
          renderDesignerCard();
          API.showToast(`Hoja membretada general cargada (${kb} KB). Ajusta los márgenes si es necesario.`);
        });
      });
    }

    const delGenBtn = document.getElementById("btn-dp-remove-general-bg");
    if (delGenBtn) {
      delGenBtn.addEventListener("click", () => {
        st.customGeneralBg = "";
        API.saveAndRefresh();
        renderDesignerCard();
        API.showToast("Hoja membretada general eliminada.");
      });
    }

    // Selector y subida por tipo de documento
    const perSel = document.getElementById("dp-perdoc-select");
    if (perSel) {
      perSel.addEventListener("change", (e) => {
        selectedPerDocType = e.target.value;
        activePreviewDocType = selectedPerDocType;
        renderDesignerCard();
      });
    }

    const perFile = document.getElementById("dp-perdoc-bg-file");
    if (perFile) {
      perFile.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        optimizeLetterheadFile(file, (err, dataUrl, kb) => {
          if (err) { API.showToast(err.message); return; }
          st.customPerDoc[selectedPerDocType] = Object.assign({}, st.customPerDoc[selectedPerDocType] || {}, {
            bg: dataUrl,
            showTitle: st.customShowTitle
          });
          st.useCustomLetterhead = true;
          activePreviewDocType = selectedPerDocType;
          API.saveAndRefresh();
          renderDesignerCard();
          const lbl = (Templates.TEMPLATE_META[selectedPerDocType] && Templates.TEMPLATE_META[selectedPerDocType].shortLabel) || selectedPerDocType;
          API.showToast(`Hoja propia cargada para "${lbl}" (${kb} KB).`);
        });
      });
    }

    const perTop = document.getElementById("dp-perdoc-top");
    if (perTop) {
      perTop.addEventListener("input", () => {
        if (!st.customPerDoc[selectedPerDocType]) return;
        st.customPerDoc[selectedPerDocType].marginTopMm = perTop.value === "" ? null : Number(perTop.value);
        API.saveAndRefresh();
        updateDesignerMiniPreview();
      });
    }
    const perBot = document.getElementById("dp-perdoc-bottom");
    if (perBot) {
      perBot.addEventListener("input", () => {
        if (!st.customPerDoc[selectedPerDocType]) return;
        st.customPerDoc[selectedPerDocType].marginBottomMm = perBot.value === "" ? null : Number(perBot.value);
        API.saveAndRefresh();
        updateDesignerMiniPreview();
      });
    }
    const perTitle = document.getElementById("dp-perdoc-title");
    if (perTitle) {
      perTitle.addEventListener("change", () => {
        if (!st.customPerDoc[selectedPerDocType]) return;
        st.customPerDoc[selectedPerDocType].showTitle = perTitle.checked;
        API.saveAndRefresh();
        updateDesignerMiniPreview();
      });
    }

    card.querySelectorAll("[data-dp-del-perdoc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.dpDelPerdoc;
        if (st.customPerDoc && st.customPerDoc[k]) delete st.customPerDoc[k];
        API.saveAndRefresh();
        renderDesignerCard();
        API.showToast("Hoja específica eliminada.");
      });
    });

    // Sliders de márgenes globales
    const sTop = document.getElementById("dp-margin-top");
    const sBot = document.getElementById("dp-margin-bottom");
    const sSide = document.getElementById("dp-margin-side");
    if (sTop) {
      sTop.addEventListener("input", () => {
        st.marginTopMm = Number(sTop.value);
        document.getElementById("dp-val-top").textContent = `${st.marginTopMm} mm`;
        updateDesignerMiniPreview();
      });
      sTop.addEventListener("change", () => API.saveAndRefresh());
    }
    if (sBot) {
      sBot.addEventListener("input", () => {
        st.marginBottomMm = Number(sBot.value);
        document.getElementById("dp-val-bottom").textContent = `${st.marginBottomMm} mm`;
        updateDesignerMiniPreview();
      });
      sBot.addEventListener("change", () => API.saveAndRefresh());
    }
    if (sSide) {
      sSide.addEventListener("input", () => {
        st.marginSideMm = Number(sSide.value);
        document.getElementById("dp-val-side").textContent = `${st.marginSideMm} mm`;
        updateDesignerMiniPreview();
      });
      sSide.addEventListener("change", () => API.saveAndRefresh());
    }

    const cTitle = document.getElementById("dp-custom-title");
    const cMeta = document.getElementById("dp-custom-meta");
    const cSig = document.getElementById("dp-custom-sig");
    if (cTitle) cTitle.addEventListener("change", () => { st.customShowTitle = cTitle.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    if (cMeta) cMeta.addEventListener("change", () => { st.customShowPatientMeta = cMeta.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    if (cSig) cSig.addEventListener("change", () => { st.customShowSignature = cSig.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });

    updateDesignerMiniPreview();
  }

  // ==================== 5. ACCESO DIRECTO EN VISTA DE PLANTILLAS Y HOOKS ====================
  function mountDocumentsShortcut() {
    const toolbar = document.querySelector("#view-documents .preview-toolbar");
    if (!toolbar || document.getElementById("btn-dp-quick-customize")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btn-dp-quick-customize";
    btn.className = "btn btn-xs btn-outline";
    btn.textContent = "🎨 Cambiar Diseño / Subir Hoja";
    btn.addEventListener("click", () => {
      const curDoc = document.getElementById("doc-type-select");
      if (curDoc && curDoc.value) {
        activePreviewDocType = curDoc.value;
        selectedPerDocType = curDoc.value;
      }
      API.navigateTo("settings");
      renderDesignerCard();
      setTimeout(() => {
        const el = document.getElementById("dp-stationery-card");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    });
    toolbar.appendChild(btn);
  }

  function bindSettingsRefreshHooks() {
    if (document.body.dataset.dpHooksReady) return;
    document.body.dataset.dpHooksReady = "1";

    const settingsNav = document.querySelector('.nav-item[data-view="settings"]');
    if (settingsNav) {
      settingsNav.addEventListener("click", () => setTimeout(renderDesignerCard, 20));
    }

    const settingsForm = document.getElementById("settings-form");
    if (settingsForm) {
      settingsForm.addEventListener("submit", () => setTimeout(updateDesignerMiniPreview, 30));
    }
  }

  // ==================== 6. ARRANCADO ====================
  patchRenderSheetForStationery();

  API.onAppLaunch(function (ws) {
    injectDesignerStyles();
    ensureStationery(ws);
    mountDocumentsShortcut();
    bindSettingsRefreshHooks();
    renderDesignerCard();
  });

  if (document.readyState !== "loading") {
    injectDesignerStyles();
  } else {
    document.addEventListener("DOMContentLoaded", injectDesignerStyles);
  }
})();
