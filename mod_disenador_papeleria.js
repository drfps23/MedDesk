// ============================================================================
// MÓDULO 9 — mod_disenador_papeleria.js (V2)
// 1. Exclusividad de Diseño Editorial del Propietario + Diseñador Visual +
//    Subida de Hoja Membretada Propia (General o Por Tipo de Documento)
// 2. Creador y Editor de Plantillas / Tipos de Indicaciones Personalizadas:
//    - Crear nuevos tipos de indicaciones desde cero (Ecografía, Fisioterapia,
//      Endoscopía, Plan Nutricional, Receta Oftalmológica, Postoperatorio, etc.)
//    - Editar cualquier plantilla integrada (título, casillas, texto base,
//      atajos rápidos) u ocultar las que no corresponden a su especialidad
//    - Guardar en 1 clic el texto que el médico está redactando como plantilla
//    - Variables inteligentes ({{paciente}}, {{edad}}, {{cedula}},
//      {{diagnostico}}, {{fecha}}, {{medico}})
//    - Sincronización automática en el Google Drive privado de cada médico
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

  const QUICK_ICONS = ["📄", "🩻", "🩺", "💊", "🧪", "🫀", "🧠", "👁️", "🦷", "🤰", "👶", "🦴", "🏃", "🥗", "💉", "📋", "📝", "🏥"];

  const STARTER_EXAMPLES = [
    {
      id: "ex_eco",
      name: "Indicación de Ecografía / Sonografía",
      shortLabel: "Ecografía",
      icon: "📡",
      pillTitle: "INDICACIÓN DE ECOGRAFÍA / SONOGRAFÍA",
      secondField: "diagnosis",
      sectionHeading: "Estudio ecográfico solicitado:",
      checksLabel: "Modalidad:",
      checksOptions: "Convencional, Doppler Color, Urgente",
      defaultText: "Se solicita estudio ecográfico para evaluación clínica:\n- Región / órgano: \n- Observaciones: ",
      snippetsText: "Abdominal completa | - Sonografía abdominal completa (hígado, vesícula, páncreas, bazo y riñones).\nPartes blandas | - Ecografía de partes blandas en región afectada con evaluación Doppler.\nObstétrica | - Ecografía obstétrica con biometría fetal y valoración de líquido amniótico.\nTiroidea | - Ecografía tiroidea y de cadenas ganglionares cervicales.",
      supportsHistoryImport: false,
      isStructured: false
    },
    {
      id: "ex_fisio",
      name: "Plan de Fisioterapia y Rehabilitación",
      shortLabel: "Fisioterapia",
      icon: "🏃",
      pillTitle: "INDICACIÓN DE FISIOTERAPIA Y REHABILITACIÓN",
      secondField: "diagnosis",
      sectionHeading: "Protocolo de rehabilitación indicado:",
      checksLabel: "Sesiones:",
      checksOptions: "10 sesiones, 15 sesiones, 20 sesiones",
      defaultText: "Paciente {{paciente}} con diagnóstico de {{diagnostico}}.\n\nSe indica plan de terapia física y rehabilitación:\n1. Medios físicos (termoterapia / crioterapia según tolerancia).\n2. Electroanalgesia (TENS) y ultrasonido terapéutico.\n3. Fortalecimiento muscular progresivo y reeducación postural.\n4. Reevaluación médica al completar el ciclo.",
      snippetsText: "Columna lumbar | - Ejercicios de estabilización lumbo-pélvica (core) y estiramiento de isquiotibiales.\nHombro | - Ejercicios pendulares de Codman y fortalecimiento progresivo de manguito rotador.\nRodilla | - Fortalecimiento isométrico de cuádriceps y propiocepción de rodilla.",
      supportsHistoryImport: false,
      isStructured: false
    },
    {
      id: "ex_postop",
      name: "Indicaciones Postoperatorias / Cuidados en Casa",
      shortLabel: "Postoperatorio",
      icon: "🩹",
      pillTitle: "INDICACIONES POSTOPERATORIAS",
      secondField: "diagnosis",
      sectionHeading: "Cuidados y recomendaciones en el hogar:",
      checksLabel: "Control:",
      checksOptions: "En 7 días, En 14 días, Retiro de puntos",
      defaultText: "Paciente: {{paciente}}\n\n1. Mantener herida quirúrgica limpia y seca; realizar curación según indicación médica.\n2. Cumplir estrictamente el esquema de analgésicos y antibióticos prescritos.\n3. Evitar esfuerzos físicos intensos o levantar peso hasta autorización en consulta.\n\nSignos de alarma (acudir de inmediato a emergencias o contactar): fiebre > 38°C, enrojecimiento progresivo, secreción purulenta, sangrado activo o dolor que no cede.",
      snippetsText: "Curación diaria | - Curación diaria con solución salina estéril y antiséptico local; cubrir con gasa estéril.\nHielo local | - Aplicar compresas frías locales por 15 minutos cada 6 horas durante las primeras 72 horas.",
      supportsHistoryImport: false,
      isStructured: true
    },
    {
      id: "ex_cardio",
      name: "Evaluación Preoperatoria / Cardiología",
      shortLabel: "Eval. Cardio",
      icon: "🫀",
      pillTitle: "SOLICITUD DE EVALUACIÓN CARDIOVASCULAR",
      secondField: "diagnosis",
      sectionHeading: "Estudios y valoración solicitados:",
      checksLabel: "Estudios:",
      checksOptions: "Electrocardiograma (EKG), Ecocardiograma, Riesgo Quirúrgico",
      defaultText: "Estimado colega:\n\nSolicito amablemente evaluación cardiovascular y determinación de riesgo quirúrgico para el/la paciente {{paciente}} ({{edad}}), con diagnóstico de {{diagnostico}}, programado(a) para procedimiento electivo.\n\nAgradeciendo de antemano su colaboración.",
      snippetsText: "Holter 24h | - Monitoreo Holter de ritmo cardíaco de 24 horas.\nMAPA 24h | - Monitoreo ambulatorio de presión arterial (MAPA 24 horas).\nPrueba esfuerzo | - Prueba de esfuerzo ergométrica.",
      supportsHistoryImport: false,
      isStructured: false
    },
    {
      id: "ex_nutri",
      name: "Plan Nutricional y Hábitos",
      shortLabel: "Nutrición",
      icon: "🥗",
      pillTitle: "PLAN NUTRICIONAL Y RECOMENDACIONES",
      secondField: "diagnosis",
      sectionHeading: "Pautas nutricionales indicadas:",
      checksLabel: "Enfoque:",
      checksOptions: "Control de peso, Hiposódica, Control glucémico",
      defaultText: "Recomendaciones generales:\n- Hidratación mínima de 2 litros de agua al día.\n- Priorizar proteínas magras, vegetales frescos y carbohidratos complejos.\n- Reducir azúcares refinados, bebidas azucaradas y ultraprocesados.\n- Actividad física moderada al menos 150 minutos por semana.",
      snippetsText: "Menú fraccionado | - Realizar 3 comidas principales y 2 meriendas saludables al día.\nRestricción sal | - Evitar sal añadida en mesa, embutidos y caldos artificiales.",
      supportsHistoryImport: false,
      isStructured: false
    },
    {
      id: "ex_oftalmo",
      name: "Indicación / Receta Oftalmológica",
      shortLabel: "Oftalmología",
      icon: "👁️",
      pillTitle: "INDICACIÓN OFTALMOLÓGICA",
      secondField: "diagnosis",
      sectionHeading: "Detalle óptico / terapéutico:",
      checksLabel: "Uso:",
      checksOptions: "Permanente, Lectura, Conducción / Pantallas",
      defaultText: "Ojo Derecho (OD): Esf ______  Cil ______  Eje ______\nOjo Izquierdo (OI): Esf ______  Cil ______  Eje ______\nAdición (ADD): ______  |  Distancia Pupilar (DP): ______ mm\n\nTratamiento / Observaciones:\n- ",
      snippetsText: "Filtro luz azul | - Lentes con tratamiento antirreflejo y filtro para pantallas.\nLubricante ocular | - Lágrimas artificiales sin conservantes: 1 gota en ambos ojos cada 6 horas.",
      supportsHistoryImport: false,
      isStructured: false
    }
  ];

  // Snapshot inmutable de las plantillas de fábrica (se captura al arrancar la app)
  let baseCaptured = false;
  let BASE_TEMPLATE_ORDER = [];
  let BASE_TEMPLATE_META = {};

  let activePreviewDocType = "medicamentos";
  let selectedPerDocType = "medicamentos";
  let editingTplMode = "new"; // "new" | "edit-custom" | "edit-builtin"
  let editingTplKey = null;
  let lastAutoFilledText = "";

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
    if (!owner) {
      if (!allowedPublic.includes(st.theme)) st.theme = "minimal";
    } else if (st.theme !== "owner_editorial" && !allowedPublic.includes(st.theme)) {
      st.theme = "owner_editorial";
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

  function ensureTemplatePrefs(ws) {
    if (!ws) return null;
    if (!ws.templatePrefs || typeof ws.templatePrefs !== "object") {
      ws.templatePrefs = {
        custom: [],      // Plantillas creadas desde cero por el médico
        overrides: {},   // Personalizaciones de plantillas integradas (por key)
        hidden: {}       // Plantillas integradas ocultadas por el médico ({ key: true })
      };
    }
    const tp = ws.templatePrefs;
    if (!Array.isArray(tp.custom)) tp.custom = [];
    if (!tp.overrides || typeof tp.overrides !== "object") tp.overrides = {};
    if (!tp.hidden || typeof tp.hidden !== "object") tp.hidden = {};
    return tp;
  }

  function cloneTemplateMeta(m) {
    if (!m) return {};
    const copy = Object.assign({}, m);
    if (m.checks) {
      copy.checks = {
        label: m.checks.label || "",
        options: Array.isArray(m.checks.options) ? [...m.checks.options] : []
      };
    }
    if (Array.isArray(m.snippets)) {
      copy.snippets = m.snippets.map((s) => ({ label: s.label || "", text: s.text || "" }));
    } else {
      copy.snippets = [];
    }
    return copy;
  }

  function captureBaseTemplatesOnce() {
    if (baseCaptured) return;
    baseCaptured = true;
    BASE_TEMPLATE_ORDER = [...Templates.TEMPLATE_ORDER];
    BASE_TEMPLATE_META = {};
    BASE_TEMPLATE_ORDER.forEach((k) => {
      if (Templates.TEMPLATE_META[k]) {
        BASE_TEMPLATE_META[k] = cloneTemplateMeta(Templates.TEMPLATE_META[k]);
      }
    });
  }

  function parseSnippetsLines(rawText) {
    const out = [];
    String(rawText || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const pipeIdx = line.indexOf("|");
        if (pipeIdx > 0) {
          const label = line.slice(0, pipeIdx).trim();
          const text = line.slice(pipeIdx + 1).trim();
          if (label && text) out.push({ label, text });
        } else {
          out.push({ label: line.slice(0, 26), text: line });
        }
      });
    return out;
  }

  function snippetsToLines(snippetsArr) {
    if (!Array.isArray(snippetsArr) || !snippetsArr.length) return "";
    return snippetsArr.map((s) => `${s.label} | ${String(s.text || "").replace(/\n/g, " ")}`).join("\n");
  }

  function expandTemplateVariables(rawText, pat, latestRec, profile) {
    const pName = (pat && pat.name) || (document.getElementById("doc-patient-name") && document.getElementById("doc-patient-name").value.trim()) || "__________________";
    const pId = (pat && pat.cedula) || (document.getElementById("doc-patient-id") && document.getElementById("doc-patient-id").value.trim()) || "____________";
    let pAge = "";
    if (pat && pat.dob) {
      const a = API.calculateAge(pat.dob);
      pAge = a !== "" ? `${a} años` : "";
    } else if (document.getElementById("doc-age")) {
      pAge = document.getElementById("doc-age").value.trim();
    }
    const pDx = (latestRec && latestRec.diagnosis) || (document.getElementById("doc-diagnosis") && document.getElementById("doc-diagnosis").value.trim()) || "__________________";
    const dISO = (document.getElementById("doc-date") && document.getElementById("doc-date").value) || Storage.getTodayISO();
    const pDate = Templates.formatDateDisplay(dISO);
    const docName = (profile && profile.doctorName) || "Dr.";

    return String(rawText || "")
      .replace(/\{\{\s*paciente\s*\}\}/gi, pName)
      .replace(/\{\{\s*edad\s*\}\}/gi, pAge || "____ años")
      .replace(/\{\{\s*cedula\s*\}\}/gi, pId)
      .replace(/\{\{\s*diagnostico\s*\}\}/gi, pDx)
      .replace(/\{\{\s*fecha\s*\}\}/gi, pDate)
      .replace(/\{\{\s*medico\s*\}\}/gi, docName);
  }

  function buildMetaFromRecord(rec, baseFallback, numLabel) {
    const base = baseFallback ? cloneTemplateMeta(baseFallback) : {};
    const checksOpts = Array.isArray(rec.checksOptions)
      ? rec.checksOptions.filter(Boolean)
      : String(rec.checksOptions || "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);

    const hasChecks = checksOpts.length > 0;
    const defaultText = String(rec.defaultText || "");

    const meta = Object.assign({}, base, {
      num: numLabel || base.num || "★",
      shortLabel: rec.shortLabel || base.shortLabel || "Plantilla",
      icon: rec.icon || base.icon || "📄",
      pillTitle: (rec.pillTitle || base.pillTitle || "INDICACIÓN MÉDICA").toUpperCase(),
      secondField: rec.secondField === "cedula" ? "cedula" : "diagnosis",
      bodyLabel: rec.bodyLabel || rec.sectionHeading || base.bodyLabel || "Contenido / Indicaciones",
      sectionHeading: rec.sectionHeading != null ? rec.sectionHeading : (base.sectionHeading || ""),
      checks: hasChecks ? { label: rec.checksLabel || "Opciones:", options: checksOpts } : null,
      snippets: Array.isArray(rec.snippets) ? rec.snippets : parseSnippetsLines(rec.snippetsText || ""),
      supportsHistoryImport: Boolean(rec.supportsHistoryImport),
      isStructured: Boolean(rec.isStructured),
      defaultText,
      isCustomTemplate: Boolean(rec.isCustom),
      isOverriddenBuiltin: Boolean(rec.isOverride)
    });

    if (defaultText.trim()) {
      meta.defaultBodyBuilder = function (pat, refRec, profile) {
        return expandTemplateVariables(defaultText, pat, refRec, profile);
      };
    } else if (!baseFallback) {
      meta.defaultBodyBuilder = null;
    }

    return meta;
  }

  function applyWorkspaceTemplates(ws) {
    captureBaseTemplatesOnce();

    // 1. Limpiar todas las plantillas previas (evita fugas entre cuentas o al cambiar de usuario)
    Object.keys(Templates.TEMPLATE_META).forEach((k) => delete Templates.TEMPLATE_META[k]);
    Templates.TEMPLATE_ORDER.length = 0;

    const tp = ws ? ensureTemplatePrefs(ws) : { custom: [], overrides: {}, hidden: {} };

    // 2. Restaurar plantillas de fábrica aplicando overrides y visibilidad
    BASE_TEMPLATE_ORDER.forEach((key) => {
      const base = BASE_TEMPLATE_META[key];
      if (!base) return;
      const ov = tp.overrides && tp.overrides[key];
      Templates.TEMPLATE_META[key] = ov
        ? buildMetaFromRecord(Object.assign({}, ov, { isOverride: true }), base, base.num)
        : cloneTemplateMeta(base);

      if (!(tp.hidden && tp.hidden[key])) {
        Templates.TEMPLATE_ORDER.push(key);
      }
    });

    // 3. Registrar plantillas personalizadas creadas por el médico
    let customSeq = BASE_TEMPLATE_ORDER.length + 1;
    (tp.custom || []).forEach((ct) => {
      if (!ct || !ct.id) return;
      const numStr = String(customSeq++).padStart(2, "0");
      Templates.TEMPLATE_META[ct.id] = buildMetaFromRecord(Object.assign({}, ct, { isCustom: true }), null, numStr);
      if (!(tp.hidden && tp.hidden[ct.id])) {
        Templates.TEMPLATE_ORDER.push(ct.id);
      }
    });

    // Garantizar al menos 1 plantilla visible
    if (!Templates.TEMPLATE_ORDER.length && BASE_TEMPLATE_ORDER.length) {
      Templates.TEMPLATE_ORDER.push(BASE_TEMPLATE_ORDER[0]);
    }

    // 4. Sincronizar UI visible en tiempo real
    syncDocumentsViewTemplates();
    syncPatientQuickOrdersBar();
  }

  function syncDocumentsViewTemplates() {
    const docSel = document.getElementById("doc-type-select");
    if (!docSel) return;
    if (!Templates.TEMPLATE_ORDER.includes(docSel.value)) {
      docSel.value = Templates.TEMPLATE_ORDER[0] || "rayosx";
    }
    const viewDocs = document.getElementById("view-documents");
    if (viewDocs && viewDocs.classList.contains("active")) {
      const prevBody = document.getElementById("doc-body-text") ? document.getElementById("doc-body-text").value : "";
      API.navigateTo("documents");
      if (document.getElementById("doc-body-text") && prevBody) {
        document.getElementById("doc-body-text").value = prevBody;
        API.renderDocumentPreview();
      }
    }
  }

  function syncPatientQuickOrdersBar() {
    const bar = document.getElementById("chart-quick-orders-bar");
    const pat = API.getActivePatient();
    if (!bar || !pat) return;
    bar.innerHTML = Templates.TEMPLATE_ORDER.map((key) => {
      const m = Templates.TEMPLATE_META[key];
      if (!m) return "";
      return `<button type="button" class="order-pill-btn" data-quick-order="${API.escapeHtml(key)}">${m.icon || "📄"} ${API.escapeHtml(m.shortLabel)}</button>`;
    }).join("");
    bar.querySelectorAll("[data-quick-order]").forEach((btn) => {
      btn.addEventListener("click", () => API.openPatientOrderShortcut(pat, btn.dataset.quickOrder, null));
    });
  }

  function optimizeLetterheadFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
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

  // ==================== 2. ESTILOS CSS ====================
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
      .medical-sheet.dp-theme-minimal { border-top: 5px solid var(--doc-primary); }
      .dp-min-header { padding: 34px 54px 18px; display: flex; align-items: center; gap: 20px; border-bottom: 1.5px solid #e2e8f0; position: relative; z-index: 2; }
      .dp-min-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-min-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-logo-wrap { width: 96px; height: 86px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .dp-logo-wrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
      .dp-monogram-sq { width: 72px; height: 72px; border-radius: 14px; background: var(--doc-primary); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 1.55rem; font-weight: 800; letter-spacing: 0.04em; }
      .dp-min-doc-info { flex: 1; }
      .dp-min-name { font-size: 1.52rem; font-weight: 800; color: var(--doc-primary); letter-spacing: -0.01em; line-height: 1.18; }
      .dp-min-spec { font-size: 0.84rem; font-weight: 600; color: var(--doc-accent); letter-spacing: 0.08em; text-transform: uppercase; margin-top: 3px; }
      .dp-min-subspec { font-size: 0.8rem; color: #475569; letter-spacing: 0.06em; text-transform: uppercase; margin-top: 2px; }
      .dp-min-title-bar { margin: 18px 54px 12px; padding: 7px 14px; border-left: 4px solid var(--doc-accent); background: #f8fafc; font-size: 0.94rem; font-weight: 700; letter-spacing: 0.05em; color: var(--doc-primary); text-transform: uppercase; position: relative; z-index: 2; }
      .dp-light-footer { flex-shrink: 0; border-top: 1.5px solid #e2e8f0; padding: 13px 44px; display: flex; align-items: center; justify-content: center; gap: 16px; flex-wrap: wrap; font-size: 0.82rem; color: #475569; background: #ffffff; position: relative; z-index: 2; }
      .dp-light-footer .sheet-footer-icon { color: var(--doc-primary); }
      .dp-light-footer .sheet-footer-sep { color: #cbd5e1; }

      /* ---------- DISEÑO 2: ACENTO LATERAL MODERNO ---------- */
      .medical-sheet.dp-theme-sidebar { padding-left: 22px; }
      .dp-side-stripe { position: absolute; top: 0; bottom: 0; left: 0; width: 18px; background: var(--doc-primary); border-right: 4px solid var(--doc-accent); z-index: 3; }
      .dp-side-header { padding: 32px 46px 16px 40px; display: flex; align-items: center; gap: 18px; position: relative; z-index: 2; }
      .dp-side-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-side-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-side-title-tag { margin: 4px 46px 14px 40px; display: flex; align-items: center; gap: 12px; position: relative; z-index: 2; }
      .dp-side-tag-badge { background: var(--doc-primary); color: #ffffff; padding: 5px 15px; border-radius: 5px; font-size: 0.84rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; white-space: nowrap; }
      .dp-side-tag-rule { flex: 1; height: 1.5px; background: #cbd5e1; }
      .dp-side-meta-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; }
      .dp-side-meta-card .sheet-meta-grid { margin-bottom: 0; }
      .medical-sheet.dp-theme-sidebar .sheet-body { padding: 6px 46px 24px 40px; }

      /* ---------- DISEÑO 3: CLÍNICO ENCUADRADO ---------- */
      .dp-box-header-wrap { padding: 28px 46px 10px; position: relative; z-index: 2; }
      .dp-box-header { background: #f8fafc; border: 1.5px solid #cbd5e1; border-top: 5px solid var(--doc-primary); border-radius: 10px; padding: 18px 24px; display: flex; align-items: center; gap: 18px; }
      .dp-box-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-box-header.dp-logo-center { flex-direction: column; text-align: center; gap: 10px; }
      .dp-box-title-strip { margin: 8px 46px 12px; padding: 7px 16px; border-radius: 6px; background: rgba(15, 23, 42, 0.05); border: 1px solid #cbd5e1; text-align: center; font-size: 0.92rem; font-weight: 700; color: var(--doc-primary); letter-spacing: 0.06em; text-transform: uppercase; position: relative; z-index: 2; }
      .dp-box-meta-frame { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-bottom: 15px; background: #ffffff; }
      .dp-box-meta-frame .sheet-meta-grid { margin-bottom: 0; }

      /* ---------- DISEÑO 4: CLÁSICO ACADÉMICO ---------- */
      .dp-acad-top-rule { margin: 26px 52px 0; border-top: 2px solid var(--doc-primary); border-bottom: 1px solid var(--doc-accent); height: 5px; position: relative; z-index: 2; }
      .dp-acad-header { padding: 18px 52px 14px; display: flex; align-items: center; gap: 18px; position: relative; z-index: 2; }
      .dp-acad-header.dp-logo-right { flex-direction: row-reverse; text-align: right; }
      .dp-acad-header.dp-logo-center { flex-direction: column; text-align: center; gap: 8px; }
      .dp-acad-name { font-family: 'Merriweather', Georgia, serif; font-size: 1.56rem; font-weight: 700; color: var(--doc-primary); line-height: 1.2; }
      .dp-acad-spec { font-family: 'Merriweather', Georgia, serif; font-size: 0.82rem; letter-spacing: 0.12em; text-transform: uppercase; color: #334155; margin-top: 5px; }
      .dp-acad-title { margin: 8px 52px 14px; padding-bottom: 6px; border-bottom: 1.5px solid var(--doc-primary); text-align: center; font-family: 'Merriweather', Georgia, serif; font-size: 0.96rem; font-weight: 700; letter-spacing: 0.08em; color: var(--doc-primary); text-transform: uppercase; position: relative; z-index: 2; }
      .dp-acad-footer { flex-shrink: 0; margin: 0 52px 24px; padding-top: 10px; border-top: 2px solid var(--doc-primary); display: flex; align-items: center; justify-content: center; gap: 14px; flex-wrap: wrap; font-size: 0.8rem; color: #334155; position: relative; z-index: 2; }
      .dp-acad-footer .sheet-footer-icon { color: var(--doc-primary); }

      /* ---------- HOJA MEMBRETADA PROPIA ---------- */
      .medical-sheet.dp-theme-custom-bg { background: #ffffff; position: relative; }
      .dp-custom-bg-img { position: absolute; top: 0; left: 0; width: 8.5in; height: 11in; object-fit: contain; object-position: top center; pointer-events: none; z-index: 0; }
      .dp-custom-overlay { position: relative; z-index: 2; flex: 1; display: flex; flex-direction: column; }
      .dp-custom-doc-title { font-size: 0.98rem; font-weight: 700; color: var(--doc-primary); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 12px; padding-bottom: 4px; border-bottom: 1.5px solid var(--doc-accent); }

      /* ---------- UI DISEÑADOR Y GESTOR DE PLANTILLAS ---------- */
      .dp-workspace { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 1.35rem; align-items: start; }
      .dp-themes-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.7rem; margin-bottom: 1rem; }
      .dp-theme-btn { border: 1.8px solid var(--border-color); border-radius: 10px; padding: 0.7rem; background: #ffffff; cursor: pointer; text-align: left; display: flex; align-items: flex-start; gap: 0.75rem; transition: all 0.14s ease; font-family: inherit; }
      .dp-theme-btn:hover { border-color: var(--doc-primary); background: var(--bg-subtle); }
      .dp-theme-btn.active { border-color: var(--doc-primary); background: #f0f5fb; box-shadow: 0 0 0 2px rgba(12, 41, 81, 0.14); }
      .dp-theme-thumb { width: 44px; height: 58px; border-radius: 5px; border: 1px solid #cbd5e1; background: #ffffff; position: relative; flex-shrink: 0; overflow: hidden; }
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
      .dp-custom-box { border: 1.5px solid var(--border-color); border-left: 4px solid var(--doc-accent); border-radius: 10px; padding: 1rem; background: #fffdf9; margin-top: 0.9rem; }
      .dp-perdoc-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.55rem; }
      .dp-perdoc-chip { display: inline-flex; align-items: center; gap: 0.35rem; padding: 3px 9px; border-radius: 99px; background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.73rem; font-weight: 600; }
      .dp-perdoc-chip button { background: transparent; border: none; color: #b91c1c; cursor: pointer; font-weight: 800; font-size: 0.78rem; }
      .dp-preview-stage { background: #dce3ec; border-radius: 12px; padding: 0.85rem; display: flex; flex-direction: column; align-items: center; }
      .dp-preview-viewport { width: 344px; height: 445px; overflow: hidden; background: #ffffff; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.2); border-radius: 4px; position: relative; }
      .dp-preview-scaler { width: 8.5in; min-height: 11in; transform: scale(0.4215); transform-origin: top left; pointer-events: none; }
      .dp-preview-scaler .medical-sheet { box-shadow: none; }

      .dp-docs-topbar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; flex-wrap: wrap; margin-bottom: 0.85rem; background: #ffffff; border: 1px solid var(--border-color); border-left: 4px solid var(--doc-accent); border-radius: 10px; padding: 0.65rem 0.95rem; }
      .dp-tpl-manager-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 0.75rem; }
      .dp-tpl-item { border: 1.5px solid var(--border-color); border-radius: 10px; padding: 0.85rem; background: #ffffff; display: flex; flex-direction: column; justify-content: space-between; gap: 0.6rem; }
      .dp-tpl-item.is-custom { border-color: rgba(187, 150, 79, 0.75); background: #fffdf9; }
      .dp-tpl-item.is-hidden-tpl { opacity: 0.6; background: #f8fafc; border-style: dashed; }
      .dp-icon-picker { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.35rem; }
      .dp-icon-opt { width: 32px; height: 32px; border: 1px solid var(--border-color); background: #fff; border-radius: 6px; cursor: pointer; font-size: 1rem; display: inline-flex; align-items: center; justify-content: center; }
      .dp-icon-opt:hover, .dp-icon-opt.active { border-color: var(--doc-primary); background: var(--doc-primary-soft); }
      .dp-var-chip { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; border-radius: 99px; padding: 2px 9px; font-size: 0.72rem; font-weight: 600; cursor: pointer; font-family: inherit; }
      .dp-var-chip:hover { background: #dbeafe; }

      @media (max-width: 1120px) { .dp-workspace { grid-template-columns: 1fr; } }
      @media (max-width: 640px) {
        .dp-themes-grid { grid-template-columns: 1fr; }
        .dp-preview-viewport { width: 290px; height: 375px; }
        .dp-preview-scaler { transform: scale(0.355); }
      }
      @media print {
        .dp-docs-topbar { display: none !important; }
        .dp-custom-bg-img { width: 8.5in !important; height: 11in !important; }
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
    const meta = Templates.TEMPLATE_META[docData.type] || Templates.TEMPLATE_META[Templates.TEMPLATE_ORDER[0]] || Templates.TEMPLATE_META.rayosx;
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
    if (meta.checks && Array.isArray(meta.checks.options) && meta.checks.options.length) {
      const selected = Array.isArray(docData.checks) ? docData.checks : [];
      const boxes = meta.checks.options
        .map((opt) => {
          const isChecked = selected.includes(opt);
          return `<span class="sheet-check-item"><span class="sheet-checkbox-box">${isChecked ? "✓" : ""}</span><span>${API.escapeHtml(opt)}</span></span>`;
        })
        .join("");
      checksHtml = `<div class="sheet-checks-row"><span>${API.escapeHtml(meta.checks.label || "Opciones:")}</span>${boxes}</div>`;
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
      meta, logoHtml, watermarkHtml, checksHtml, sectionHeadingHtml,
      isStructuredDoc, bodyFormatted, metaGridHtml, signatureBlockHtml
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
              ${p.metaGridHtml}${p.checksHtml}${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>
          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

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
              ${p.checksHtml}${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>
          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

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
              ${p.checksHtml}${p.sectionHeadingHtml}
              <div class="sheet-main-text ${p.isStructuredDoc ? "sheet-structured-report" : ""}">${p.bodyFormatted}</div>
              ${p.signatureBlockHtml}
            </div>
          </div>
          ${st.showFooter ? `<footer class="dp-light-footer">${contacts}</footer>` : ""}
        </article>`;
    }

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
            ${p.metaGridHtml}${p.checksHtml}${p.sectionHeadingHtml}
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

      if (st.useCustomLetterhead) {
        const perEntry = st.customPerDoc && st.customPerDoc[docData.type];
        const perBg = perEntry && perEntry.bg ? perEntry.bg : "";
        const activeBg = perBg || st.customGeneralBg || "";
        if (activeBg) {
          return renderCustomLetterheadSheet(docData, profile, st, activeBg, perBg ? perEntry : null);
        }
      }

      if (isVerifiedOwner(ws) && st.theme === "owner_editorial") {
        return origRenderSheet(docData, profile);
      }

      return renderBuiltInPublicSheet(docData, profile, st);
    };
  }

  // ==================== 4. MODAL CREADOR / EDITOR DE PLANTILLAS ====================
  function ensureTemplateEditorModal() {
    if (document.getElementById("modal-custom-template")) return;
    const modal = document.createElement("div");
    modal.id = "modal-custom-template";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4 id="dp-tpl-modal-title">➕ Crear Nueva Plantilla / Indicación</h4>
          <button type="button" class="icon-btn" id="btn-close-custom-tpl-modal">&times;</button>
        </div>
        <form id="dp-custom-tpl-form" class="modal-body">
          <div id="dp-starter-bar" class="form-group" style="background:#f8fafc; border:1px solid var(--border-color); border-radius:8px; padding:0.7rem;">
            <label for="dp-starter-select" style="font-size:0.76rem; color:var(--doc-primary);">✨ Opcional — Cargar plantilla de ejemplo por especialidad para editar:</label>
            <div class="toolbar-inline">
              <select id="dp-starter-select" style="flex:1;">
                <option value="">— Empezar desde cero —</option>
                ${STARTER_EXAMPLES.map((ex) => `<option value="${ex.id}">${ex.icon} ${API.escapeHtml(ex.name)}</option>`).join("")}
              </select>
              <button type="button" id="btn-dp-load-starter" class="btn btn-sm btn-outline">Cargar ejemplo</button>
            </div>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="dp-t-short">Nombre corto del botón *</label>
              <input type="text" id="dp-t-short" required maxlength="28" placeholder="Ej. Ecografía / Fisioterapia / Lentes" />
            </div>
            <div class="form-group">
              <label for="dp-t-icon">Ícono</label>
              <input type="text" id="dp-t-icon" maxlength="4" value="📄" placeholder="Ej. 🩺" />
              <div class="dp-icon-picker" id="dp-icon-picker">
                ${QUICK_ICONS.map((ic) => `<button type="button" class="dp-icon-opt" data-pick-icon="${ic}">${ic}</button>`).join("")}
              </div>
            </div>
          </div>

          <div class="form-row cols-2">
            <div class="form-group">
              <label for="dp-t-pill">Título oficial en la hoja *</label>
              <input type="text" id="dp-t-pill" required placeholder="Ej. INDICACIÓN DE ECOGRAFÍA" />
            </div>
            <div class="form-group">
              <label for="dp-t-second">Segundo campo de datos del paciente</label>
              <select id="dp-t-second">
                <option value="diagnosis">Diagnóstico</option>
                <option value="cedula">Cédula / Documento de Identidad</option>
              </select>
            </div>
          </div>

          <div class="form-row cols-3">
            <div class="form-group">
              <label for="dp-t-heading">Subtítulo del cuerpo (opcional)</label>
              <input type="text" id="dp-t-heading" placeholder="Ej. Estudios solicitados:" />
            </div>
            <div class="form-group">
              <label for="dp-t-chk-lbl">Etiqueta casillas (opcional)</label>
              <input type="text" id="dp-t-chk-lbl" placeholder="Ej. Modalidad: / Prioridad:" />
            </div>
            <div class="form-group">
              <label for="dp-t-chk-opts">Casillas separadas por coma</label>
              <input type="text" id="dp-t-chk-opts" placeholder="Ej. Normal, Urgente, Control" />
            </div>
          </div>

          <div class="form-group">
            <div class="label-with-tools">
              <label for="dp-t-default">Texto base / machote prellenado (se carga al abrir esta plantilla)</label>
              <div class="toolbar-inline" style="gap:0.3rem;">
                <button type="button" class="dp-var-chip" data-insert-var="{{paciente}}">+ Paciente</button>
                <button type="button" class="dp-var-chip" data-insert-var="{{edad}}">+ Edad</button>
                <button type="button" class="dp-var-chip" data-insert-var="{{cedula}}">+ Cédula</button>
                <button type="button" class="dp-var-chip" data-insert-var="{{diagnostico}}">+ Diagnóstico</button>
                <button type="button" class="dp-var-chip" data-insert-var="{{fecha}}">+ Fecha</button>
              </div>
            </div>
            <textarea id="dp-t-default" rows="5" placeholder="Escribe el machote que quieres que aparezca listo para editar cada vez que elijas esta plantilla..."></textarea>
          </div>

          <div class="form-group">
            <label for="dp-t-snippets">Atajos rápidos propios (opcional — 1 por línea: <code>Nombre del botón | Texto que inserta</code>)</label>
            <textarea id="dp-t-snippets" rows="3" placeholder="Ej.&#10;Control 15 días | Acudir a control en 15 días con resultados.&#10;Reposo relativo | Guardar reposo relativo por 7 días."></textarea>
          </div>

          <div class="toolbar-inline" style="gap:1rem; margin-bottom:0.5rem;">
            <label class="checkbox-inline">
              <input type="checkbox" id="dp-t-import-hist" />
              <span>Permitir importar Historia / Evolución del paciente</span>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="dp-t-structured" />
              <span>Estilo de informe estructurado (resalta subtítulos en negrita)</span>
            </label>
          </div>

          <div class="modal-footer" style="justify-content:space-between;">
            <div class="toolbar-inline">
              <button type="button" id="btn-dp-tpl-delete" class="btn btn-sm btn-danger-outline hidden">🗑️ Eliminar Plantilla</button>
              <button type="button" id="btn-dp-tpl-restore" class="btn btn-sm btn-outline hidden">↺ Restaurar Original</button>
            </div>
            <div class="toolbar-inline">
              <button type="button" class="btn btn-outline" id="btn-cancel-custom-tpl-modal">Cancelar</button>
              <button type="submit" class="btn btn-primary">💾 Guardar Plantilla</button>
            </div>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    const closeMod = () => API.closeModal("modal-custom-template");
    document.getElementById("btn-close-custom-tpl-modal").addEventListener("click", closeMod);
    document.getElementById("btn-cancel-custom-tpl-modal").addEventListener("click", closeMod);

    modal.querySelectorAll("[data-pick-icon]").forEach((b) => {
      b.addEventListener("click", () => {
        document.getElementById("dp-t-icon").value = b.dataset.pickIcon;
      });
    });

    modal.querySelectorAll("[data-insert-var]").forEach((b) => {
      b.addEventListener("click", () => {
        const area = document.getElementById("dp-t-default");
        const val = b.dataset.insertVar;
        const start = area.selectionStart != null ? area.selectionStart : area.value.length;
        const end = area.selectionEnd != null ? area.selectionEnd : area.value.length;
        area.value = area.value.slice(0, start) + val + area.value.slice(end);
        area.focus();
      });
    });

    document.getElementById("btn-dp-load-starter").addEventListener("click", () => {
      const id = document.getElementById("dp-starter-select").value;
      const ex = STARTER_EXAMPLES.find((x) => x.id === id);
      if (!ex) return;
      document.getElementById("dp-t-short").value = ex.shortLabel;
      document.getElementById("dp-t-icon").value = ex.icon;
      document.getElementById("dp-t-pill").value = ex.pillTitle;
      document.getElementById("dp-t-second").value = ex.secondField;
      document.getElementById("dp-t-heading").value = ex.sectionHeading;
      document.getElementById("dp-t-chk-lbl").value = ex.checksLabel;
      document.getElementById("dp-t-chk-opts").value = ex.checksOptions;
      document.getElementById("dp-t-default").value = ex.defaultText;
      document.getElementById("dp-t-snippets").value = ex.snippetsText;
      document.getElementById("dp-t-import-hist").checked = Boolean(ex.supportsHistoryImport);
      document.getElementById("dp-t-structured").checked = Boolean(ex.isStructured);
      API.showToast(`Ejemplo "${ex.shortLabel}" cargado. Personalízalo y guarda.`);
    });

    document.getElementById("btn-dp-tpl-delete").addEventListener("click", () => {
      const ws = API.getWorkspace();
      const tp = ensureTemplatePrefs(ws);
      if (!editingTplKey || editingTplMode !== "edit-custom") return;
      const target = tp.custom.find((c) => c.id === editingTplKey);
      if (!target || !confirm(`¿Eliminar la plantilla personalizada "${target.shortLabel}"?`)) return;
      tp.custom = tp.custom.filter((c) => c.id !== editingTplKey);
      delete tp.hidden[editingTplKey];
      applyWorkspaceTemplates(ws);
      API.saveAndRefresh();
      closeMod();
      renderDesignerCard();
      renderTemplateManagerCard();
      API.showToast("Plantilla personalizada eliminada.");
    });

    document.getElementById("btn-dp-tpl-restore").addEventListener("click", () => {
      const ws = API.getWorkspace();
      const tp = ensureTemplatePrefs(ws);
      if (!editingTplKey || editingTplMode !== "edit-builtin") return;
      delete tp.overrides[editingTplKey];
      applyWorkspaceTemplates(ws);
      API.saveAndRefresh();
      closeMod();
      renderDesignerCard();
      renderTemplateManagerCard();
      API.showToast("Plantilla restaurada a su configuración original.");
    });

    document.getElementById("dp-custom-tpl-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const ws = API.getWorkspace();
      const tp = ensureTemplatePrefs(ws);

      const shortLabel = document.getElementById("dp-t-short").value.trim();
      const icon = document.getElementById("dp-t-icon").value.trim() || "📄";
      const pillTitle = document.getElementById("dp-t-pill").value.trim().toUpperCase();
      const secondField = document.getElementById("dp-t-second").value;
      const sectionHeading = document.getElementById("dp-t-heading").value.trim();
      const checksLabel = document.getElementById("dp-t-chk-lbl").value.trim();
      const checksOptions = document.getElementById("dp-t-chk-opts").value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const defaultText = document.getElementById("dp-t-default").value;
      const snippets = parseSnippetsLines(document.getElementById("dp-t-snippets").value);
      const supportsHistoryImport = document.getElementById("dp-t-import-hist").checked;
      const isStructured = document.getElementById("dp-t-structured").checked;

      if (!shortLabel || !pillTitle) {
        API.showToast("Completa el nombre corto y el título de la hoja.");
        return;
      }

      const payload = {
        shortLabel,
        icon,
        pillTitle,
        secondField,
        sectionHeading,
        bodyLabel: sectionHeading || "Contenido / Indicaciones",
        checksLabel: checksLabel || "Opciones:",
        checksOptions,
        defaultText,
        snippets,
        supportsHistoryImport,
        isStructured
      };

      let savedKey = editingTplKey;
      if (editingTplMode === "new") {
        savedKey = "custom_tpl_" + Date.now();
        tp.custom.push(Object.assign({ id: savedKey, createdAt: new Date().toISOString() }, payload));
      } else if (editingTplMode === "edit-custom") {
        const existing = tp.custom.find((c) => c.id === editingTplKey);
        if (existing) Object.assign(existing, payload);
      } else if (editingTplMode === "edit-builtin") {
        tp.overrides[editingTplKey] = payload;
      }

      applyWorkspaceTemplates(ws);
      API.saveAndRefresh();
      closeMod();
      renderDesignerCard();
      renderTemplateManagerCard();

      // Si estamos en Plantillas e Indicaciones, abrir inmediatamente la plantilla recién guardada
      const viewDocs = document.getElementById("view-documents");
      if (viewDocs && viewDocs.classList.contains("active") && savedKey && Templates.TEMPLATE_ORDER.includes(savedKey)) {
        document.getElementById("doc-type-select").value = savedKey;
        API.navigateTo("documents");
        if (payload.defaultText.trim()) {
          const pat = ws.patients.find((p) => p.id === (document.getElementById("doc-patient-select").value || "")) || null;
          const expanded = expandTemplateVariables(payload.defaultText, pat, pat ? API.getLatestRecord(pat) : null, ws.profile);
          document.getElementById("doc-body-text").value = expanded;
          lastAutoFilledText = expanded;
          API.renderDocumentPreview();
        }
      }

      API.showToast(`Plantilla "${shortLabel}" guardada y sincronizada.`);
    });
  }

  function openTemplateEditorModal(mode, key, prefillBodyText) {
    ensureTemplateEditorModal();
    const ws = API.getWorkspace();
    const tp = ensureTemplatePrefs(ws);
    editingTplMode = mode;
    editingTplKey = key || null;

    document.getElementById("dp-custom-tpl-form").reset();
    const starterBar = document.getElementById("dp-starter-bar");
    const delBtn = document.getElementById("btn-dp-tpl-delete");
    const resBtn = document.getElementById("btn-dp-tpl-restore");

    if (mode === "new") {
      document.getElementById("dp-tpl-modal-title").textContent = "➕ Crear Nueva Plantilla / Indicación";
      starterBar.classList.remove("hidden");
      delBtn.classList.add("hidden");
      resBtn.classList.add("hidden");
      document.getElementById("dp-t-icon").value = "📄";
      if (prefillBodyText) document.getElementById("dp-t-default").value = prefillBodyText;
    } else {
      starterBar.classList.add("hidden");
      const meta = Templates.TEMPLATE_META[key] || BASE_TEMPLATE_META[key];
      if (!meta) return;

      document.getElementById("dp-tpl-modal-title").textContent =
        mode === "edit-custom" ? `✏️ Editar Plantilla Propia: ${meta.shortLabel}` : `✏️ Personalizar Plantilla: ${meta.shortLabel}`;
      delBtn.classList.toggle("hidden", mode !== "edit-custom");
      resBtn.classList.toggle("hidden", !(mode === "edit-builtin" && tp.overrides && tp.overrides[key]));

      document.getElementById("dp-t-short").value = meta.shortLabel || "";
      document.getElementById("dp-t-icon").value = meta.icon || "📄";
      document.getElementById("dp-t-pill").value = meta.pillTitle || "";
      document.getElementById("dp-t-second").value = meta.secondField === "cedula" ? "cedula" : "diagnosis";
      document.getElementById("dp-t-heading").value = meta.sectionHeading || "";
      document.getElementById("dp-t-chk-lbl").value = (meta.checks && meta.checks.label) || "";
      document.getElementById("dp-t-chk-opts").value = (meta.checks && Array.isArray(meta.checks.options)) ? meta.checks.options.join(", ") : "";
      document.getElementById("dp-t-default").value = meta.defaultText || "";
      document.getElementById("dp-t-snippets").value = snippetsToLines(meta.snippets || []);
      document.getElementById("dp-t-import-hist").checked = Boolean(meta.supportsHistoryImport);
      document.getElementById("dp-t-structured").checked = Boolean(meta.isStructured);
    }

    API.openModal("modal-custom-template");
  }

  // ==================== 5. GESTOR DE PLANTILLAS EN "MI PERFIL Y DISEÑO" ====================
  function renderTemplateManagerCard() {
    const form = document.getElementById("settings-form");
    const ws = API.getWorkspace();
    if (!form || !ws) return;

    captureBaseTemplatesOnce();
    const tp = ensureTemplatePrefs(ws);

    let card = document.getElementById("dp-template-manager-card");
    if (!card) {
      card = document.createElement("div");
      card.id = "dp-template-manager-card";
      card.className = "card settings-full-width";
      const designerCard = document.getElementById("dp-stationery-card");
      if (designerCard && designerCard.nextSibling) form.insertBefore(card, designerCard.nextSibling);
      else form.appendChild(card);
    }

    const customList = tp.custom || [];
    const builtinList = BASE_TEMPLATE_ORDER.map((k) => ({
      key: k,
      meta: Templates.TEMPLATE_META[k] || BASE_TEMPLATE_META[k],
      hidden: Boolean(tp.hidden && tp.hidden[k]),
      edited: Boolean(tp.overrides && tp.overrides[k])
    }));

    card.innerHTML = `
      <div class="card-header wrap">
        <div>
          <h4>📝 Mis Plantillas e Indicaciones Personalizadas</h4>
          <p class="card-subtitle">Crea tus propios tipos de indicaciones según tu especialidad (Ecografía, Fisioterapia, Nutrición, Oftalmología, etc.), personaliza las existentes u oculta las que no utilices.</p>
        </div>
        <button type="button" id="btn-dp-new-custom-tpl" class="btn btn-primary btn-sm">➕ Crear Nueva Plantilla desde Cero</button>
      </div>

      <div style="margin-bottom:1.1rem;">
        <strong style="font-size:0.82rem; color:var(--doc-primary); display:block; margin-bottom:0.5rem;">⭐ Plantillas creadas por ti (${customList.length})</strong>
        ${
          customList.length
            ? `<div class="dp-tpl-manager-grid">
                ${customList
                  .map((ct) => {
                    const isHid = Boolean(tp.hidden && tp.hidden[ct.id]);
                    return `
                      <div class="dp-tpl-item is-custom ${isHid ? "is-hidden-tpl" : ""}">
                        <div>
                          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
                            <strong style="font-size:0.9rem; color:var(--doc-primary);">${ct.icon || "📄"} ${API.escapeHtml(ct.shortLabel)}</strong>
                            <span class="badge-pill ${isHid ? "badge-drive-warn" : "badge-drive-ok"}">${isHid ? "Oculta" : "Propia"}</span>
                          </div>
                          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:3px;">${API.escapeHtml(ct.pillTitle)}</div>
                          ${ct.defaultText ? `<div style="font-size:0.73rem; color:#475569; margin-top:4px;">✓ Con texto base prellenado</div>` : ""}
                        </div>
                        <div class="toolbar-inline">
                          <button type="button" class="btn btn-xs btn-primary" data-dp-use-tpl="${API.escapeHtml(ct.id)}">Usar</button>
                          <button type="button" class="btn btn-xs btn-outline" data-dp-edit-custom="${API.escapeHtml(ct.id)}">✏️ Editar</button>
                          <button type="button" class="btn btn-xs btn-outline" data-dp-toggle-hide="${API.escapeHtml(ct.id)}">${isHid ? "👁️ Mostrar" : "🙈 Ocultar"}</button>
                        </div>
                      </div>`;
                  })
                  .join("")}
              </div>`
            : `<div style="background:var(--bg-subtle); border:1px dashed var(--border-color); border-radius:8px; padding:1rem; font-size:0.83rem; color:var(--text-muted);">
                Aún no has creado plantillas propias. Pulsa <strong>"➕ Crear Nueva Plantilla desde Cero"</strong> para diseñar cualquier tipo de indicación, receta o constancia de tu especialidad.
              </div>`
        }
      </div>

      <details>
        <summary style="cursor:pointer; font-size:0.83rem; font-weight:700; color:var(--doc-primary); padding:0.4rem 0;">
          ⚙️ Personalizar u ocultar plantillas integradas (${builtinList.length})
        </summary>
        <div class="dp-tpl-manager-grid" style="margin-top:0.7rem;">
          ${builtinList
            .map(
              (item) => `
            <div class="dp-tpl-item ${item.hidden ? "is-hidden-tpl" : ""}">
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
                  <strong style="font-size:0.85rem; color:var(--doc-primary);">${item.meta.icon || "📄"} ${API.escapeHtml(item.meta.shortLabel)}</strong>
                  ${item.edited ? `<span class="badge-pill badge-local">Editada</span>` : item.hidden ? `<span class="badge-pill badge-drive-warn">Oculta</span>` : ""}
                </div>
                <div style="font-size:0.73rem; color:var(--text-muted); margin-top:2px;">${API.escapeHtml(item.meta.pillTitle)}</div>
              </div>
              <div class="toolbar-inline">
                <button type="button" class="btn btn-xs btn-outline" data-dp-edit-builtin="${API.escapeHtml(item.key)}">✏️ Editar</button>
                <button type="button" class="btn btn-xs btn-outline" data-dp-toggle-hide="${API.escapeHtml(item.key)}">${item.hidden ? "👁️ Mostrar" : "🙈 Ocultar"}</button>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </details>
    `;

    document.getElementById("btn-dp-new-custom-tpl").addEventListener("click", () => openTemplateEditorModal("new", null, ""));

    card.querySelectorAll("[data-dp-use-tpl]").forEach((b) => {
      b.addEventListener("click", () => {
        const k = b.dataset.dpUseTpl;
        if (tp.hidden[k]) {
          delete tp.hidden[k];
          applyWorkspaceTemplates(ws);
          API.saveAndRefresh();
        }
        document.getElementById("doc-type-select").value = k;
        API.navigateTo("documents");
        applyDefaultTextIfSafe(k, true);
      });
    });

    card.querySelectorAll("[data-dp-edit-custom]").forEach((b) => {
      b.addEventListener("click", () => openTemplateEditorModal("edit-custom", b.dataset.dpEditCustom, ""));
    });

    card.querySelectorAll("[data-dp-edit-builtin]").forEach((b) => {
      b.addEventListener("click", () => openTemplateEditorModal("edit-builtin", b.dataset.dpEditBuiltin, ""));
    });

    card.querySelectorAll("[data-dp-toggle-hide]").forEach((b) => {
      b.addEventListener("click", () => {
        const k = b.dataset.dpToggleHide;
        if (tp.hidden[k]) delete tp.hidden[k];
        else tp.hidden[k] = true;
        applyWorkspaceTemplates(ws);
        API.saveAndRefresh();
        renderTemplateManagerCard();
        renderDesignerCard();
      });
    });
  }

  // ==================== 6. TARJETA DEL DISEÑADOR DE PAPELERÍA EN "MI PERFIL Y DISEÑO" ====================
  function getSampleDocData(docType) {
    const meta = Templates.TEMPLATE_META[docType] || Templates.TEMPLATE_META[Templates.TEMPLATE_ORDER[0]] || Templates.TEMPLATE_META.medicamentos;
    const ws = API.getWorkspace();
    let sampleBody =
      meta && meta.defaultText
        ? expandTemplateVariables(meta.defaultText, { name: "Ana María Rodríguez", cedula: "001-1234567-8", dob: "1988-05-10" }, { diagnosis: "Control clínico" }, ws ? ws.profile : {})
        : docType === "medicamentos"
        ? "1. Paracetamol 500 mg: 1 tableta cada 8 horas por 5 días.\n2. Omeprazol 20 mg: 1 cápsula en ayunas por 14 días.\n\nRecomendaciones: Hidratación adecuada y acudir a consulta de control."
        : "Indicación de ejemplo generada automáticamente para visualizar márgenes, encabezado, tipografía y bloque de firma en tu papelería médica.";

    return {
      isSamplePreview: true,
      type: docType,
      patientName: "Ana María Rodríguez",
      patientId: "001-1234567-8",
      date: Storage.getTodayISO(),
      diagnosis: "Control clínico de especialidad",
      age: "38 años",
      checks: meta && meta.checks && meta.checks.options ? [meta.checks.options[0]] : [],
      body: sampleBody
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

    if (!allTemplates.some((t) => t.key === selectedPerDocType) && allTemplates.length) selectedPerDocType = allTemplates[0].key;
    if (!allTemplates.some((t) => t.key === activePreviewDocType) && allTemplates.length) activePreviewDocType = allTemplates[0].key;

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
            <label class="checkbox-inline"><input type="checkbox" id="dp-show-watermark" ${st.showWatermark ? "checked" : ""} /><span>Marca de agua con mi logo</span></label>
            <label class="checkbox-inline"><input type="checkbox" id="dp-show-footer" ${st.showFooter ? "checked" : ""} /><span>Mostrar pie de página de contacto</span></label>
          </div>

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

              <div class="form-group" style="background:#ffffff; border:1px solid var(--border-color); border-radius:8px; padding:0.7rem;">
                <label>A. Hoja membretada GENERAL (aplica a todas tus plantillas)</label>
                <div class="toolbar-inline">
                  <input type="file" id="dp-general-bg-file" accept="image/png,image/jpeg,image/webp" style="max-width:270px;" />
                  ${st.customGeneralBg ? `<span class="badge-pill badge-drive-ok">✓ Hoja general cargada</span><button type="button" id="btn-dp-remove-general-bg" class="btn btn-xs btn-danger-outline">Quitar</button>` : `<span class="help-text" style="margin:0;">Sin hoja general</span>`}
                </div>
              </div>

              <div class="form-group" style="background:#ffffff; border:1px solid var(--border-color); border-radius:8px; padding:0.7rem;">
                <label>B. Opcional — Hoja distinta por tipo de documento (incluye tus plantillas propias)</label>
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
                        <div><label style="font-size:0.72rem;">Margen sup. propio (mm)</label><input type="number" id="dp-perdoc-top" min="5" max="130" placeholder="Global (${st.marginTopMm})" value="${currentPerEntry.marginTopMm != null ? currentPerEntry.marginTopMm : ""}" /></div>
                        <div><label style="font-size:0.72rem;">Margen inf. propio (mm)</label><input type="number" id="dp-perdoc-bottom" min="5" max="100" placeholder="Global (${st.marginBottomMm})" value="${currentPerEntry.marginBottomMm != null ? currentPerEntry.marginBottomMm : ""}" /></div>
                        <div style="display:flex; align-items:end;"><label class="checkbox-inline" style="font-size:0.75rem !important;"><input type="checkbox" id="dp-perdoc-title" ${currentPerEntry.showTitle !== false ? "checked" : ""} /><span>Título aquí</span></label></div>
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

              <div class="form-row cols-3" style="margin-bottom:0.65rem;">
                <div class="form-group" style="margin-bottom:0;"><label for="dp-margin-top">Margen Superior: <strong id="dp-val-top">${st.marginTopMm} mm</strong></label><input type="range" id="dp-margin-top" min="10" max="115" value="${st.marginTopMm}" /></div>
                <div class="form-group" style="margin-bottom:0;"><label for="dp-margin-bottom">Margen Inferior: <strong id="dp-val-bottom">${st.marginBottomMm} mm</strong></label><input type="range" id="dp-margin-bottom" min="10" max="90" value="${st.marginBottomMm}" /></div>
                <div class="form-group" style="margin-bottom:0;"><label for="dp-margin-side">Laterales: <strong id="dp-val-side">${st.marginSideMm} mm</strong></label><input type="range" id="dp-margin-side" min="8" max="35" value="${st.marginSideMm}" /></div>
              </div>

              <div class="toolbar-inline" style="gap:0.9rem;">
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-title" ${st.customShowTitle ? "checked" : ""} /><span>Mostrar título</span></label>
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-meta" ${st.customShowPatientMeta ? "checked" : ""} /><span>Mostrar datos paciente</span></label>
                <label class="checkbox-inline"><input type="checkbox" id="dp-custom-sig" ${st.customShowSignature ? "checked" : ""} /><span>Mostrar firma y sello</span></label>
              </div>
            </div>
          </div>
        </div>

        <div class="dp-preview-stage">
          <div style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:0.5rem; margin-bottom:0.6rem; flex-wrap:wrap;">
            <strong style="font-size:0.8rem; color:#334155;">Vista Previa en Vivo (Carta)</strong>
            <select id="dp-preview-type-select" style="width:auto; padding:0.24rem 0.55rem; font-size:0.75rem;">
              ${allTemplates
                .map((t) => `<option value="${API.escapeHtml(t.key)}" ${t.key === activePreviewDocType ? "selected" : ""}>${t.meta.icon || "📄"} ${API.escapeHtml(t.meta.shortLabel)}</option>`)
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

    document.getElementById("btn-dp-open-docs").addEventListener("click", () => API.navigateTo("documents"));

    card.querySelectorAll("[data-dp-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.dpTheme;
        if (chosen === "owner_editorial" && !isVerifiedOwner(ws)) return;
        st.theme = chosen;
        st.useCustomLetterhead = false;
        API.saveAndRefresh();
        renderDesignerCard();
        API.showToast("Diseño de papelería actualizado.");
      });
    });

    document.getElementById("dp-logo-pos").addEventListener("change", (e) => { st.logoPos = e.target.value; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    document.getElementById("dp-font-style").addEventListener("change", (e) => { st.fontStyle = e.target.value; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    document.getElementById("dp-show-watermark").addEventListener("change", (e) => { st.showWatermark = e.target.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    document.getElementById("dp-show-footer").addEventListener("change", (e) => { st.showFooter = e.target.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    document.getElementById("dp-use-custom-lh").addEventListener("change", (e) => { st.useCustomLetterhead = e.target.checked; API.saveAndRefresh(); renderDesignerCard(); });
    document.getElementById("dp-preview-type-select").addEventListener("change", (e) => { activePreviewDocType = e.target.value; updateDesignerMiniPreview(); });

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
          API.showToast(`Hoja membretada general cargada (${kb} KB).`);
        });
      });
    }

    const delGenBtn = document.getElementById("btn-dp-remove-general-bg");
    if (delGenBtn) delGenBtn.addEventListener("click", () => { st.customGeneralBg = ""; API.saveAndRefresh(); renderDesignerCard(); API.showToast("Hoja general eliminada."); });

    const perSel = document.getElementById("dp-perdoc-select");
    if (perSel) perSel.addEventListener("change", (e) => { selectedPerDocType = e.target.value; activePreviewDocType = selectedPerDocType; renderDesignerCard(); });

    const perFile = document.getElementById("dp-perdoc-bg-file");
    if (perFile) {
      perFile.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        optimizeLetterheadFile(file, (err, dataUrl, kb) => {
          if (err) { API.showToast(err.message); return; }
          st.customPerDoc[selectedPerDocType] = Object.assign({}, st.customPerDoc[selectedPerDocType] || {}, { bg: dataUrl, showTitle: st.customShowTitle });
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
    if (perTop) perTop.addEventListener("input", () => { if (st.customPerDoc[selectedPerDocType]) { st.customPerDoc[selectedPerDocType].marginTopMm = perTop.value === "" ? null : Number(perTop.value); API.saveAndRefresh(); updateDesignerMiniPreview(); } });
    const perBot = document.getElementById("dp-perdoc-bottom");
    if (perBot) perBot.addEventListener("input", () => { if (st.customPerDoc[selectedPerDocType]) { st.customPerDoc[selectedPerDocType].marginBottomMm = perBot.value === "" ? null : Number(perBot.value); API.saveAndRefresh(); updateDesignerMiniPreview(); } });
    const perTitle = document.getElementById("dp-perdoc-title");
    if (perTitle) perTitle.addEventListener("change", () => { if (st.customPerDoc[selectedPerDocType]) { st.customPerDoc[selectedPerDocType].showTitle = perTitle.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); } });

    card.querySelectorAll("[data-dp-del-perdoc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.dpDelPerdoc;
        if (st.customPerDoc && st.customPerDoc[k]) delete st.customPerDoc[k];
        API.saveAndRefresh();
        renderDesignerCard();
        API.showToast("Hoja específica eliminada.");
      });
    });

    const sTop = document.getElementById("dp-margin-top");
    const sBot = document.getElementById("dp-margin-bottom");
    const sSide = document.getElementById("dp-margin-side");
    if (sTop) { sTop.addEventListener("input", () => { st.marginTopMm = Number(sTop.value); document.getElementById("dp-val-top").textContent = `${st.marginTopMm} mm`; updateDesignerMiniPreview(); }); sTop.addEventListener("change", () => API.saveAndRefresh()); }
    if (sBot) { sBot.addEventListener("input", () => { st.marginBottomMm = Number(sBot.value); document.getElementById("dp-val-bottom").textContent = `${st.marginBottomMm} mm`; updateDesignerMiniPreview(); }); sBot.addEventListener("change", () => API.saveAndRefresh()); }
    if (sSide) { sSide.addEventListener("input", () => { st.marginSideMm = Number(sSide.value); document.getElementById("dp-val-side").textContent = `${st.marginSideMm} mm`; updateDesignerMiniPreview(); }); sSide.addEventListener("change", () => API.saveAndRefresh()); }

    const cTitle = document.getElementById("dp-custom-title");
    const cMeta = document.getElementById("dp-custom-meta");
    const cSig = document.getElementById("dp-custom-sig");
    if (cTitle) cTitle.addEventListener("change", () => { st.customShowTitle = cTitle.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    if (cMeta) cMeta.addEventListener("change", () => { st.customShowPatientMeta = cMeta.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });
    if (cSig) cSig.addEventListener("change", () => { st.customShowSignature = cSig.checked; API.saveAndRefresh(); updateDesignerMiniPreview(); });

    updateDesignerMiniPreview();
  }

  // ==================== 7. BARRA RÁPIDA EN "PLANTILLAS E INDICACIONES" Y AUTO-LLENADO ====================
  function applyDefaultTextIfSafe(tplKey, forceOverwrite) {
    const ws = API.getWorkspace();
    const area = document.getElementById("doc-body-text");
    const meta = Templates.TEMPLATE_META[tplKey];
    if (!ws || !area || !meta) return;

    const currentText = area.value.trim();
    const shouldFill = forceOverwrite || !currentText || (lastAutoFilledText && currentText === lastAutoFilledText.trim());
    if (!meta.defaultText || !meta.defaultText.trim()) {
      if (lastAutoFilledText && currentText === lastAutoFilledText.trim()) {
        area.value = "";
        lastAutoFilledText = "";
        API.renderDocumentPreview();
      }
      return;
    }

    if (shouldFill) {
      const pid = document.getElementById("doc-patient-select") ? document.getElementById("doc-patient-select").value : "";
      const pat = ws.patients.find((p) => p.id === pid) || null;
      const expanded = expandTemplateVariables(meta.defaultText, pat, pat ? API.getLatestRecord(pat) : null, ws.profile);
      area.value = expanded;
      lastAutoFilledText = expanded;
      API.renderDocumentPreview();
    }
  }

  function mountDocumentsShortcuts() {
    const viewDocs = document.getElementById("view-documents");
    const strip = document.getElementById("template-selector-strip");
    if (viewDocs && strip && !document.getElementById("dp-docs-topbar")) {
      const bar = document.createElement("div");
      bar.id = "dp-docs-topbar";
      bar.className = "dp-docs-topbar no-print";
      bar.innerHTML = `
        <div style="font-size:0.82rem; color:var(--doc-primary);">
          <strong>✨ Plantillas adaptables a tu especialidad</strong>
          <span style="color:var(--text-muted); margin-left:4px;">Crea indicaciones nuevas, edita las actuales o diseña tu papelería.</span>
        </div>
        <div class="toolbar-inline">
          <button type="button" id="btn-dp-bar-new-tpl" class="btn btn-xs btn-primary">➕ Nueva Plantilla</button>
          <button type="button" id="btn-dp-bar-edit-current" class="btn btn-xs btn-outline">✏️ Editar Actual</button>
          <button type="button" id="btn-dp-bar-save-text" class="btn btn-xs btn-accent">💾 Guardar texto como plantilla</button>
          <button type="button" id="btn-dp-bar-manage-all" class="btn btn-xs btn-outline">🛠️ Gestionar Todas</button>
        </div>
      `;
      viewDocs.insertBefore(bar, strip);

      document.getElementById("btn-dp-bar-new-tpl").addEventListener("click", () => openTemplateEditorModal("new", null, ""));

      document.getElementById("btn-dp-bar-edit-current").addEventListener("click", () => {
        const curKey = document.getElementById("doc-type-select").value;
        const meta = Templates.TEMPLATE_META[curKey];
        if (!meta) return;
        openTemplateEditorModal(meta.isCustomTemplate ? "edit-custom" : "edit-builtin", curKey, "");
      });

      document.getElementById("btn-dp-bar-save-text").addEventListener("click", () => {
        const txt = (document.getElementById("doc-body-text") && document.getElementById("doc-body-text").value.trim()) || "";
        if (!txt) {
          API.showToast("Escribe primero el texto en el cuadro de contenido o usa '➕ Nueva Plantilla'.");
          return;
        }
        openTemplateEditorModal("new", null, txt);
      });

      document.getElementById("btn-dp-bar-manage-all").addEventListener("click", () => {
        API.navigateTo("settings");
        renderDesignerCard();
        renderTemplateManagerCard();
        setTimeout(() => {
          const el = document.getElementById("dp-template-manager-card");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      });
    }

    // Botón rápido para cargar texto base junto a "Limpiar texto"
    const clearBtn = document.getElementById("btn-clear-doc-body");
    if (clearBtn && !document.getElementById("btn-dp-load-base-text")) {
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.id = "btn-dp-load-base-text";
      loadBtn.className = "btn btn-xs btn-outline";
      loadBtn.title = "Insertar el texto base guardado en esta plantilla";
      loadBtn.textContent = "📋 Texto base";
      loadBtn.addEventListener("click", () => {
        const curKey = document.getElementById("doc-type-select").value;
        const meta = Templates.TEMPLATE_META[curKey];
        if (!meta || !meta.defaultText || !meta.defaultText.trim()) {
          API.showToast("Esta plantilla no tiene texto base aún. Pulsa '✏️ Editar Actual' arriba para agregarle uno.");
          return;
        }
        applyDefaultTextIfSafe(curKey, true);
        API.showToast("Texto base cargado.");
      });
      clearBtn.parentElement.insertBefore(loadBtn, clearBtn);
    }

    // Botón rápido de Diseño / Hoja en la barra de vista previa
    const toolbar = document.querySelector("#view-documents .preview-toolbar");
    if (toolbar && !document.getElementById("btn-dp-quick-customize")) {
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
        renderTemplateManagerCard();
        setTimeout(() => {
          const el = document.getElementById("dp-stationery-card");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      });
      toolbar.appendChild(btn);
    }
  }

  function bindGlobalHooks() {
    if (document.body.dataset.dpHooksReady) return;
    document.body.dataset.dpHooksReady = "1";

    // Detectar clic en cualquier tarjeta de plantilla para auto-llenar texto base si la caja está vacía
    const strip = document.getElementById("template-selector-strip");
    if (strip) {
      strip.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-select-tpl]");
        if (!btn) return;
        const key = btn.dataset.selectTpl;
        setTimeout(() => applyDefaultTextIfSafe(key, false), 15);
      });
    }

    const settingsNav = document.querySelector('.nav-item[data-view="settings"]');
    if (settingsNav) {
      settingsNav.addEventListener("click", () => {
        setTimeout(() => {
          renderDesignerCard();
          renderTemplateManagerCard();
        }, 20);
      });
    }

    const settingsForm = document.getElementById("settings-form");
    if (settingsForm) {
      settingsForm.addEventListener("submit", () => setTimeout(updateDesignerMiniPreview, 30));
    }

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        lastAutoFilledText = "";
        applyWorkspaceTemplates(null);
      });
    }
  }

  // ==================== 8. ARRANCADO ====================
  patchRenderSheetForStationery();

  window.MedDeskApp.Designer = {
    refresh(ws) {
      const targetWs = ws || API.getWorkspace();
      if (!targetWs) return;
      ensureStationery(targetWs);
      applyWorkspaceTemplates(targetWs);
      renderDesignerCard();
      renderTemplateManagerCard();
    },
    getBaseTemplateOrder: () => {
      captureBaseTemplatesOnce();
      return [...BASE_TEMPLATE_ORDER];
    },
    getBaseTemplateMeta: (k) => {
      captureBaseTemplatesOnce();
      return BASE_TEMPLATE_META[k] ? cloneTemplateMeta(BASE_TEMPLATE_META[k]) : null;
    },
    openTemplateEditorModal
  };

  API.onAppLaunch(function (ws) {
    injectDesignerStyles();
    ensureStationery(ws);
    applyWorkspaceTemplates(ws);
    mountDocumentsShortcuts();
    bindGlobalHooks();
    renderDesignerCard();
    renderTemplateManagerCard();
  });

  if (document.readyState !== "loading") injectDesignerStyles();
  else document.addEventListener("DOMContentLoaded", injectDesignerStyles);
})();
