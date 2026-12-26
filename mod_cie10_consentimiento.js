// ============================================================================
// MÓDULO 5 — mod_cie10_consentimiento.js (V1)
// Codificación CIE-10, Consentimiento Informado y Archivo PDF Directo en Drive:
// - Buscador rápido de códigos CIE-10 junto a Impresión Diagnóstica y Plantillas
//   (catálogo multi-especialidad + códigos personalizados guardados en Drive)
// - Plantilla oficial #17 "CONSENTIMIENTO INFORMADO" con presets por área y
//   bloque de doble firma (Paciente/Representante + Testigo) + Firma/Sello médico
// - Motor PDF 1.4 nativo (sin dependencias externas) para archivar copia PDF
//   real en la carpeta del paciente en Google Drive (y descarga local en Demo)
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, Drive, Storage, Templates } = window.MedDeskApp;

  // ==================== 1. CATÁLOGO CIE-10 MULTI-ESPECIALIDAD ====================
  const BUILTIN_CIE10 = [
    // Columna y Ortopedia
    { code: "M54.5", desc: "Lumbago no especificado (Lumbalgia mecánica)", cat: "Columna y Ortopedia" },
    { code: "M54.4", desc: "Lumbago con ciática (Lumbociatalgia)", cat: "Columna y Ortopedia" },
    { code: "M54.2", desc: "Cervicalgia", cat: "Columna y Ortopedia" },
    { code: "M54.6", desc: "Dolor en la columna dorsal (Dorsalgia)", cat: "Columna y Ortopedia" },
    { code: "M51.1", desc: "Trastorno de disco lumbar con radiculopatía (Hernia discal lumbar)", cat: "Columna y Ortopedia" },
    { code: "M51.2", desc: "Otros desplazamientos especificados de disco intervertebral", cat: "Columna y Ortopedia" },
    { code: "M51.3", desc: "Otra degeneración especificada de disco intervertebral", cat: "Columna y Ortopedia" },
    { code: "M50.0", desc: "Trastorno de disco cervical con mielopatía", cat: "Columna y Ortopedia" },
    { code: "M50.1", desc: "Trastorno de disco cervical con radiculopatía", cat: "Columna y Ortopedia" },
    { code: "M48.0", desc: "Estenosis espinal (Canal lumbar / cervical estrecho)", cat: "Columna y Ortopedia" },
    { code: "M43.1", desc: "Espondilolistesis", cat: "Columna y Ortopedia" },
    { code: "M43.0", desc: "Espondilólisis", cat: "Columna y Ortopedia" },
    { code: "M47.8", desc: "Otras espondilosis (Espondiloartrosis)", cat: "Columna y Ortopedia" },
    { code: "M41.1", desc: "Escoliosis idiopática juvenil y del adolescente", cat: "Columna y Ortopedia" },
    { code: "M41.4", desc: "Escoliosis neuromuscular", cat: "Columna y Ortopedia" },
    { code: "M41.5", desc: "Otras escoliosis secundarias / degenerativas del adulto", cat: "Columna y Ortopedia" },
    { code: "M40.2", desc: "Otras cifosis y las no especificadas (Hipercifosis)", cat: "Columna y Ortopedia" },
    { code: "M42.0", desc: "Osteocondrosis juvenil de la columna vertebral (Enf. de Scheuermann)", cat: "Columna y Ortopedia" },
    { code: "M81.0", desc: "Osteoporosis postmenopáusica sin fractura patológica", cat: "Columna y Ortopedia" },
    { code: "M80.0", desc: "Osteoporosis postmenopáusica con fractura patológica", cat: "Columna y Ortopedia" },
    { code: "M17.9", desc: "Gonartrosis, no especificada (Artrosis de rodilla)", cat: "Columna y Ortopedia" },
    { code: "M16.9", desc: "Coxartrosis, no especificada (Artrosis de cadera)", cat: "Columna y Ortopedia" },
    { code: "M75.1", desc: "Síndrome del manguito rotador", cat: "Columna y Ortopedia" },
    { code: "G56.0", desc: "Síndrome del túnel carpiano", cat: "Columna y Ortopedia" },
    { code: "M72.2", desc: "Fibromatosis de la fascia plantar (Fascitis plantar)", cat: "Columna y Ortopedia" },
    { code: "M46.4", desc: "Discitis, no especificada / Espondilodiscitis", cat: "Columna y Ortopedia" },
    // Trauma y Fracturas
    { code: "S12.9", desc: "Fractura del cuello (columna cervical), parte no especificada", cat: "Trauma y Fracturas" },
    { code: "S22.0", desc: "Fractura de vértebra torácica", cat: "Trauma y Fracturas" },
    { code: "S32.0", desc: "Fractura de vértebra lumbar", cat: "Trauma y Fracturas" },
    { code: "S32.1", desc: "Fractura del sacro", cat: "Trauma y Fracturas" },
    { code: "S42.0", desc: "Fractura de la clavícula", cat: "Trauma y Fracturas" },
    { code: "S42.2", desc: "Fractura de la epífisis superior del húmero", cat: "Trauma y Fracturas" },
    { code: "S52.5", desc: "Fractura de la epífisis inferior del radio", cat: "Trauma y Fracturas" },
    { code: "S72.0", desc: "Fractura del cuello del fémur (Cadera)", cat: "Trauma y Fracturas" },
    { code: "S82.2", desc: "Fractura de la diáfisis de la tibia", cat: "Trauma y Fracturas" },
    { code: "S83.2", desc: "Desgarro de meniscos, presente", cat: "Trauma y Fracturas" },
    { code: "S83.5", desc: "Esguince y torcedura que compromete el ligamento cruzado (LCA/LCP)", cat: "Trauma y Fracturas" },
    { code: "S93.4", desc: "Esguince y torcedura del tobillo", cat: "Trauma y Fracturas" },
    { code: "T84.0", desc: "Complicación mecánica de prótesis / material de osteosíntesis", cat: "Trauma y Fracturas" },
    // Medicina General e Interna
    { code: "I10", desc: "Hipertensión esencial (primaria)", cat: "Medicina Interna y General" },
    { code: "E11.9", desc: "Diabetes mellitus tipo 2, sin mención de complicación", cat: "Medicina Interna y General" },
    { code: "E78.5", desc: "Hiperlipidemia no especificada (Dislipidemia)", cat: "Medicina Interna y General" },
    { code: "E66.9", desc: "Obesidad, no especificada", cat: "Medicina Interna y General" },
    { code: "E03.9", desc: "Hipotiroidismo, no especificado", cat: "Medicina Interna y General" },
    { code: "K21.9", desc: "Enfermedad del reflujo gastroesofágico sin esofagitis", cat: "Medicina Interna y General" },
    { code: "K29.7", desc: "Gastritis, no especificada", cat: "Medicina Interna y General" },
    { code: "N39.0", desc: "Infección de vías urinarias, sitio no especificado", cat: "Medicina Interna y General" },
    { code: "D50.9", desc: "Anemia por deficiencia de hierro, sin otra especificación", cat: "Medicina Interna y General" },
    { code: "R51", desc: "Cefalea", cat: "Medicina Interna y General" },
    { code: "G43.9", desc: "Migraña, no especificada", cat: "Medicina Interna y General" },
    { code: "F41.9", desc: "Trastorno de ansiedad, no especificado", cat: "Medicina Interna y General" },
    { code: "Z01.8", desc: "Examen preoperatorio / evaluación médica general", cat: "Medicina Interna y General" },
    // Cardio y Respiratorio
    { code: "I25.1", desc: "Enfermedad isquémica crónica del corazón", cat: "Cardio y Respiratorio" },
    { code: "I48.9", desc: "Fibrilación y aleteo auricular, no especificado", cat: "Cardio y Respiratorio" },
    { code: "I50.9", desc: "Insuficiencia cardíaca, no especificada", cat: "Cardio y Respiratorio" },
    { code: "J00", desc: "Rinofaringitis aguda (Resfriado común)", cat: "Cardio y Respiratorio" },
    { code: "J03.9", desc: "Amigdalitis aguda, no especificada", cat: "Cardio y Respiratorio" },
    { code: "J06.9", desc: "Infección aguda de las vías respiratorias superiores", cat: "Cardio y Respiratorio" },
    { code: "J18.9", desc: "Neumonía, no especificada", cat: "Cardio y Respiratorio" },
    { code: "J45.9", desc: "Asma, no especificada", cat: "Cardio y Respiratorio" },
    // Pediatría, Gineco y Cirugía General
    { code: "Z00.1", desc: "Control de salud de rutina del niño", cat: "Pediatría, Gineco y Cirugía" },
    { code: "A09", desc: "Diarrea y gastroenteritis de presunto origen infeccioso", cat: "Pediatría, Gineco y Cirugía" },
    { code: "H66.9", desc: "Otitis media, no especificada", cat: "Pediatría, Gineco y Cirugía" },
    { code: "Z34.9", desc: "Supervisión de embarazo normal, no especificado", cat: "Pediatría, Gineco y Cirugía" },
    { code: "N92.0", desc: "Menstruación excesiva y frecuente con ciclo regular", cat: "Pediatría, Gineco y Cirugía" },
    { code: "E28.2", desc: "Síndrome de ovario poliquístico", cat: "Pediatría, Gineco y Cirugía" },
    { code: "K80.2", desc: "Cálculo de la vesícula biliar sin colecistitis (Colelitiasis)", cat: "Pediatría, Gineco y Cirugía" },
    { code: "K40.9", desc: "Hernia inguinal unilateral o no especificada, sin obstrucción", cat: "Pediatría, Gineco y Cirugía" },
    { code: "K35.8", desc: "Apendicitis aguda, otras y las no especificadas", cat: "Pediatría, Gineco y Cirugía" }
  ];

  const CIE_CATS = [
    "Todos",
    "Columna y Ortopedia",
    "Trauma y Fracturas",
    "Medicina Interna y General",
    "Cardio y Respiratorio",
    "Pediatría, Gineco y Cirugía",
    "Mis Códigos"
  ];

  let cieTargetInputId = "rec-diagnosis";
  let cieSelectedCat = "Todos";
  let cieSearchQuery = "";

  // Estado para Consentimiento Informado
  const consentState = {
    procedure: "",
    witnessName: "",
    witnessId: "",
    presetKey: "columna"
  };

  const CONSENT_PRESETS = {
    columna: {
      label: "Cirugía de Columna / Instrumentación",
      defaultProc: "Cirugía de columna vertebral (descompresión / corrección y artrodesis instrumentada)",
      risks:
        "infección superficial o profunda del sitio quirúrgico, sangrado con eventual necesidad de transfusión, lesión dural con fuga de líquido cefalorraquídeo, lesión neurológica transitoria o permanente, aflojamiento o rotura de material de osteosíntesis, pseudoartrosis (falta de fusión), trombosis venosa profunda, reacciones anestésicas o persistencia parcial de síntomas previos."
    },
    ortopedia: {
      label: "Cirugía Ortopédica / Osteosíntesis",
      defaultProc: "Reducción quirúrgica y osteosíntesis / procedimiento ortopédico",
      risks:
        "infección, sangrado o hematoma, retardo de consolidación o pseudoartrosis, rigidez articular, lesión vasculonerviosa, intolerancia o fallo del material de implante, trombosis venosa profunda y complicaciones propias de la anestesia."
    },
    infiltracion: {
      label: "Infiltración / Bloqueo / Mínimamente Invasivo",
      defaultProc: "Infiltración / bloqueo analgésico guiado",
      risks:
        "dolor transitorio o hematoma en el sitio de punción, reacción vasovagal, reacción alérgica a medicamentos o contraste, infección local, elevación transitoria de la glicemia o presión arterial, y respuesta analgésica parcial o temporal."
    },
    general: {
      label: "Procedimiento Médico / Quirúrgico General",
      defaultProc: "Procedimiento médico / quirúrgico indicado",
      risks:
        "sangrado, infección, reacciones adversas a medicamentos o anestésicos, dolor postprocedimiento, cicatrización anómala y complicaciones imprevistas inherentes a todo acto médico o quirúrgico."
    }
  };

  function ensureCustomCie10(ws) {
    if (!ws) return [];
    if (!Array.isArray(ws.customCie10)) ws.customCie10 = [];
    return ws.customCie10;
  }

  function getAllCie10() {
    const ws = API.getWorkspace();
    const custom = ensureCustomCie10(ws).map((c) => Object.assign({}, c, { cat: "Mis Códigos", isCustom: true }));
    return [...custom, ...BUILTIN_CIE10];
  }

  // ==================== 2. ESTILOS LIGEROS DEL MÓDULO ====================
  function injectCieStyles() {
    if (document.getElementById("mod-cie-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-cie-styles";
    style.textContent = `
      .cie-trigger-btn {
        background: var(--doc-primary-soft);
        color: var(--doc-primary);
        border: 1px solid rgba(12, 41, 81, 0.25);
        border-radius: 99px;
        padding: 0.16rem 0.58rem;
        font-size: 0.72rem;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.14s;
      }
      .cie-trigger-btn:hover {
        background: var(--doc-primary);
        color: #ffffff;
      }
      .cie-list-box {
        max-height: 310px;
        overflow-y: auto;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-sm);
        margin-top: 0.65rem;
      }
      .cie-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.65rem;
        padding: 0.58rem 0.78rem;
        border-bottom: 1px solid var(--border-color);
        cursor: pointer;
        transition: background 0.12s;
      }
      .cie-row:last-child { border-bottom: none; }
      .cie-row:hover { background: var(--bg-subtle); }
      .cie-code-badge {
        background: var(--doc-primary);
        color: #ffffff;
        font-weight: 700;
        font-size: 0.75rem;
        padding: 2px 7px;
        border-radius: 4px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .cie-desc-text {
        font-size: 0.83rem;
        color: var(--text-main);
        flex: 1;
      }
      .cie-cat-mini {
        font-size: 0.69rem;
        color: var(--text-muted);
        white-space: nowrap;
      }
      .consent-sig-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 28px;
        margin-top: 26px;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .consent-sig-col {
        text-align: center;
        font-size: 0.84rem;
        color: #1e293b;
      }
      .consent-sig-line {
        border-top: 1.35px solid #334155;
        margin-top: 42px;
        padding-top: 5px;
        font-weight: 600;
      }
      .consent-sig-sub {
        font-size: 0.76rem;
        color: #475569;
        margin-top: 2px;
      }
      .btn-drive-pdf {
        background: #0f766e;
        color: #ffffff;
        border-color: #0f766e;
      }
      .btn-drive-pdf:hover {
        background: #115e59;
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 3. MODAL BUSCADOR CIE-10 ====================
  function ensureCieModal() {
    if (document.getElementById("modal-cie10-picker")) return;
    const modal = document.createElement("div");
    modal.id = "modal-cie10-picker";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4>🔎 Buscador de Códigos Diagnósticos CIE-10</h4>
          <button type="button" class="icon-btn" id="btn-close-cie-modal">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-row cols-2" style="margin-bottom:0.55rem;">
            <input type="text" id="cie-search-input" placeholder="Buscar por código (M54.5, I10) o patología (escoliosis, hernia...)" />
            <select id="cie-cat-select">
              ${CIE_CATS.map((c) => `<option value="${c}">${c}</option>`).join("")}
            </select>
          </div>

          <div id="cie-results-list" class="cie-list-box"></div>

          <details style="margin-top:0.85rem; background:var(--bg-subtle); border:1px solid var(--border-color); border-radius:6px; padding:0.65rem 0.85rem;">
            <summary style="cursor:pointer; font-size:0.8rem; font-weight:700; color:var(--doc-primary);">+ Agregar código CIE-10 personalizado a mi catálogo</summary>
            <div class="form-row cols-3" style="margin-top:0.6rem; gap:0.5rem;">
              <input type="text" id="cie-new-code" placeholder="Código (Ej. M51.9)" />
              <input type="text" id="cie-new-desc" placeholder="Descripción diagnóstica..." style="grid-column: span 2;" />
            </div>
            <button type="button" id="btn-cie-add-custom" class="btn btn-sm btn-primary" style="margin-top:0.5rem;">💾 Guardar e Insertar</button>
          </details>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeCie = () => API.closeModal("modal-cie10-picker");
    document.getElementById("btn-close-cie-modal").addEventListener("click", closeCie);

    const insertCodeToTarget = (code, desc) => {
      const target = document.getElementById(cieTargetInputId);
      if (!target) return;
      const formatted = `[${code}] ${desc}`;
      if (target.tagName === "TEXTAREA") {
        target.value = target.value.trim() ? `${target.value.trim()}\n${formatted}` : formatted;
      } else {
        target.value = target.value.trim() ? `${target.value.trim()}; ${formatted}` : formatted;
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
      closeCie();
      API.showToast(`Diagnóstico CIE-10 agregado: ${code}`);
    };

    const drawCieList = () => {
      const box = document.getElementById("cie-results-list");
      const q = (cieSearchQuery || "").trim().toLowerCase();
      const all = getAllCie10();
      const filtered = all.filter((item) => {
        if (cieSelectedCat !== "Todos" && item.cat !== cieSelectedCat) return false;
        if (q) {
          const hay = `${item.code} ${item.desc} ${item.cat}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (!filtered.length) {
        box.innerHTML = `<div class="empty-state" style="padding:1.25rem;">Sin resultados para "${API.escapeHtml(q)}". Puedes añadirlo abajo como código personalizado.</div>`;
        return;
      }

      box.innerHTML = filtered
        .map(
          (it) => `
        <div class="cie-row" data-pick-code="${API.escapeHtml(it.code)}" data-pick-desc="${API.escapeHtml(it.desc)}">
          <span class="cie-code-badge">${API.escapeHtml(it.code)}</span>
          <span class="cie-desc-text">${API.escapeHtml(it.desc)}</span>
          <span class="cie-cat-mini">${API.escapeHtml(it.cat)}</span>
        </div>`
        )
        .join("");

      box.querySelectorAll(".cie-row").forEach((row) => {
        row.addEventListener("click", () => insertCodeToTarget(row.dataset.pickCode, row.dataset.pickDesc));
      });
    };

    document.getElementById("cie-search-input").addEventListener("input", (e) => {
      cieSearchQuery = e.target.value;
      drawCieList();
    });
    document.getElementById("cie-cat-select").addEventListener("change", (e) => {
      cieSelectedCat = e.target.value;
      drawCieList();
    });

    document.getElementById("btn-cie-add-custom").addEventListener("click", () => {
      const code = (document.getElementById("cie-new-code").value || "").trim().toUpperCase();
      const desc = (document.getElementById("cie-new-desc").value || "").trim();
      if (!code || !desc) {
        API.showToast("Completa tanto el código CIE-10 como la descripción.");
        return;
      }
      const ws = API.getWorkspace();
      const custom = ensureCustomCie10(ws);
      custom.unshift({ code, desc });
      API.saveAndRefresh();
      document.getElementById("cie-new-code").value = "";
      document.getElementById("cie-new-desc").value = "";
      insertCodeToTarget(code, desc);
    });

    modal._refreshList = drawCieList;
  }

  function openCiePicker(targetInputId) {
    ensureCieModal();
    cieTargetInputId = targetInputId;
    cieSearchQuery = "";
    cieSelectedCat = "Todos";
    const inp = document.getElementById("cie-search-input");
    const sel = document.getElementById("cie-cat-select");
    if (inp) inp.value = "";
    if (sel) sel.value = "Todos";
    const modal = document.getElementById("modal-cie10-picker");
    if (modal && typeof modal._refreshList === "function") modal._refreshList();
    API.openModal("modal-cie10-picker");
    setTimeout(() => { if (inp) inp.focus(); }, 60);
  }

  function mountCieTriggerButtons() {
    // 1. En Impresión Diagnóstica de la Historia / Evolución
    const recDiag = document.getElementById("rec-diagnosis");
    if (recDiag && !document.getElementById("btn-cie-rec-diag")) {
      const lbl = document.querySelector('label[for="rec-diagnosis"]');
      if (lbl) {
        const wrap = document.createElement("div");
        wrap.className = "label-with-tools";
        lbl.parentNode.insertBefore(wrap, lbl);
        wrap.appendChild(lbl);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "btn-cie-rec-diag";
        btn.className = "cie-trigger-btn";
        btn.textContent = "🔎 Buscar CIE-10";
        btn.addEventListener("click", () => openCiePicker("rec-diagnosis"));
        wrap.appendChild(btn);
      }
    }

    // 2. En Diagnóstico del Generador de Plantillas e Indicaciones
    const docDiag = document.getElementById("doc-diagnosis");
    if (docDiag && !document.getElementById("btn-cie-doc-diag")) {
      const lbl = document.querySelector('label[for="doc-diagnosis"]');
      if (lbl) {
        const wrap = document.createElement("div");
        wrap.className = "label-with-tools";
        wrap.style.marginBottom = "0.28rem";
        lbl.style.marginBottom = "0";
        lbl.parentNode.insertBefore(wrap, lbl);
        wrap.appendChild(lbl);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "btn-cie-doc-diag";
        btn.className = "cie-trigger-btn";
        btn.textContent = "🔎 CIE-10";
        btn.addEventListener("click", () => openCiePicker("doc-diagnosis"));
        wrap.appendChild(btn);
      }
    }
  }

  // ==================== 4. PLANTILLA #17: CONSENTIMIENTO INFORMADO ====================
  function buildConsentText(profile) {
    const preset = CONSENT_PRESETS[consentState.presetKey] || CONSENT_PRESETS.columna;
    const proc = consentState.procedure.trim() || preset.defaultProc;
    const patName = (document.getElementById("doc-patient-name").value || "").trim() || "___________________________";
    const patId = (document.getElementById("doc-patient-id").value || "").trim() || "__________________";
    const docName = (profile && profile.doctorName) ? profile.doctorName : "el médico tratante";

    return (
      `Yo, ${patName}, portador(a) de la Cédula / ID Nº ${patId}, actuando en mi propio nombre (o como representante legal autorizado del paciente), DECLARO libre y voluntariamente que:\n\n` +
      `Procedimiento Realizado:\n${proc}.\n\n` +
      `1. INFORMACIÓN RECIBIDA: He sido informado(a) de manera clara, comprensible y suficiente por ${docName} sobre la naturaleza de mi condición médica, los objetivos y beneficios esperados del procedimiento propuesto, así como las alternativas terapéuticas disponibles (incluyendo el manejo conservador o no realizar el procedimiento).\n\n` +
      `2. RIESGOS Y EVENTUALES COMPLICACIONES: Comprendo que ningún acto médico o quirúrgico garantiza un resultado absoluto y que, aun aplicando la mejor técnica profesional, pueden presentarse riesgos generales y específicos tales como: ${preset.risks}\n\n` +
      `3. ANESTESIA Y EVENTUALIDADES INTRAOPERATORIAS: Autorizo la administración de la anestesia recomendada por el equipo de anestesiología y faculto al equipo médico a realizar medidas adicionales que resulten estrictamente necesarias ante hallazgos imprevistos durante el procedimiento para salvaguardar mi salud y mi vida.\n\n` +
      `4. VOLUNTARIEDAD Y REVOCACIÓN: He tenido la oportunidad de formular todas mis preguntas y han sido respondidas satisfactoriamente. Comprendo que puedo revocar este consentimiento en cualquier momento previo a la realización del procedimiento.`
    );
  }

  API.registerTemplate(
    "consentimiento",
    {
      num: "17",
      shortLabel: "Consentim.",
      icon: "✍️",
      pillTitle: "CONSENTIMIENTO INFORMADO",
      secondField: "cedula",
      bodyLabel: "Texto del Consentimiento Informado (editable)",
      sectionHeading: "",
      isStructured: true,
      supportsHistoryImport: false,
      checks: null,
      extraRule: false,
      snippets: [],
      defaultBodyBuilder(pat, rec, profile) {
        return buildConsentText(profile);
      },
      customBodyRenderer(docData, profile, helpers) {
        const bodyHtml = helpers.formatBodyWithBoldHeadings(docData.body, true);
        const patName = docData.patientName || "Paciente / Representante Legal";
        const patId = docData.patientId ? `ID: ${docData.patientId}` : "Cédula / ID: __________________";
        const witName = consentState.witnessName.trim() || "Testigo / Familiar Responsable";
        const witId = consentState.witnessId.trim() ? `ID: ${consentState.witnessId.trim()}` : "Cédula / ID: __________________";

        const sigBlock = `
          <div class="consent-sig-grid">
            <div class="consent-sig-col">
              <div class="consent-sig-line">Firma del Paciente / Representante</div>
              <div class="consent-sig-sub">${helpers.escapeHtml(patName)}</div>
              <div class="consent-sig-sub">${helpers.escapeHtml(patId)}</div>
            </div>
            <div class="consent-sig-col">
              <div class="consent-sig-line">Firma del Testigo / Familiar</div>
              <div class="consent-sig-sub">${helpers.escapeHtml(witName)}</div>
              <div class="consent-sig-sub">${helpers.escapeHtml(witId)}</div>
            </div>
          </div>
        `;
        return bodyHtml + sigBlock;
      }
    },
    function renderConsentPanel(panel, ctx) {
      panel.innerHTML = `
        <span class="rx-builder-title">✍️ Configurar Consentimiento Informado</span>
        <div class="form-group" style="margin-bottom:0.5rem;">
          <label style="font-size:0.75rem;">Plantilla por tipo de procedimiento</label>
          <select id="mod-cons-preset">
            ${Object.entries(CONSENT_PRESETS)
              .map(([k, v]) => `<option value="${k}" ${consentState.presetKey === k ? "selected" : ""}>${v.label}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0.5rem;">
          <input type="text" id="mod-cons-proc" placeholder="Nombre exacto del procedimiento propuesto..." value="${API.escapeHtml(consentState.procedure)}" />
        </div>
        <div class="form-row cols-2" style="gap:0.5rem; margin-bottom:0.55rem;">
          <input type="text" id="mod-cons-wit-name" placeholder="Testigo / Familiar (opcional)" value="${API.escapeHtml(consentState.witnessName)}" />
          <input type="text" id="mod-cons-wit-id" placeholder="Cédula testigo (opcional)" value="${API.escapeHtml(consentState.witnessId)}" />
        </div>
        <button type="button" id="btn-build-consent" class="btn btn-sm btn-accent btn-block">⚡ Generar Texto de Consentimiento</button>
      `;

      const presetSel = document.getElementById("mod-cons-preset");
      const procInp = document.getElementById("mod-cons-proc");
      const witNameInp = document.getElementById("mod-cons-wit-name");
      const witIdInp = document.getElementById("mod-cons-wit-id");

      presetSel.addEventListener("change", () => {
        consentState.presetKey = presetSel.value;
      });
      procInp.addEventListener("input", () => {
        consentState.procedure = procInp.value;
      });
      witNameInp.addEventListener("input", () => {
        consentState.witnessName = witNameInp.value;
        ctx.renderDocumentPreview();
      });
      witIdInp.addEventListener("input", () => {
        consentState.witnessId = witIdInp.value;
        ctx.renderDocumentPreview();
      });

      document.getElementById("btn-build-consent").addEventListener("click", () => {
        consentState.presetKey = presetSel.value;
        consentState.procedure = procInp.value.trim();
        const ws = ctx.getWorkspace();
        const area = document.getElementById("doc-body-text");
        area.value = buildConsentText(ws.profile);
        area.dispatchEvent(new Event("input", { bubbles: true }));
        ctx.renderDocumentPreview();
        ctx.showToast("Consentimiento Informado redactado con doble firma.");
      });
    }
  );

  // ==================== 5. GENERADOR PDF 1.4 NATIVO (CERO DEPENDENCIAS) ====================
  function hexToRgb01(hex) {
    const clean = String(hex || "#0c2951").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
    const n = parseInt(full, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function rgbStr(hex) {
    const [r, g, b] = hexToRgb01(hex);
    return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
  }

  // Convierte cadena UTF-16 a literal PDF WinAnsiEncoding (escapando con octal para caracteres latinos)
  function pdfWinAnsiStr(text) {
    const mapSpecial = {
      0x2022: 0x95, // •
      0x2013: 0x96, // –
      0x2014: 0x97, // —
      0x2018: 0x91, // ‘
      0x2019: 0x92, // ’
      0x201c: 0x93, // “
      0x201d: 0x94, // ”
      0x20ac: 0x80, // €
      0x2713: 0x58  // ✓ -> X fallback
    };
    let out = "(";
    const str = String(text || "");
    for (let i = 0; i < str.length; i++) {
      let code = str.charCodeAt(i);
      if (mapSpecial[code]) code = mapSpecial[code];
      if (code === 0x5c) out += "\\\\";
      else if (code === 0x28) out += "\\(";
      else if (code === 0x29) out += "\\)";
      else if (code >= 32 && code <= 126) out += String.fromCharCode(code);
      else if (code >= 128 && code <= 255) out += "\\" + code.toString(8).padStart(3, "0");
      else out += " ";
    }
    return out + ")";
  }

  function asciiToUint8(str) {
    const arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i) & 0xff;
    return arr;
  }

  function concatUint8(chunks) {
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((c) => { out.set(c, offset); offset += c.length; });
    return out;
  }

  function dataUrlToJpegInfo(dataUrl, maxDim, opacityOnWhite) {
    return new Promise((resolve) => {
      if (!dataUrl) { resolve(null); return; }
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) { resolve(null); return; }
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = opacityOnWhite;
          ctx.drawImage(img, 0, 0, w, h);
          const jpgUrl = canvas.toDataURL("image/jpeg", 0.9);
          const b64 = jpgUrl.split(",")[1];
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve({ bytes, width: w, height: h });
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  function wrapLines(text, maxChars) {
    const result = [];
    const paragraphs = String(text || "").split(/\r?\n/);
    paragraphs.forEach((para) => {
      if (!para.trim()) {
        result.push("");
        return;
      }
      const words = para.split(/\s+/);
      let cur = "";
      words.forEach((w) => {
        if (!cur) cur = w;
        else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
        else {
          result.push(cur);
          cur = w;
        }
      });
      if (cur) result.push(cur);
    });
    return result;
  }

  function isClinicalHeadingLine(line) {
    return /^(Motivo de consulta:|Enfermedad actual:|Antecedentes:|A\. Patológicos:|A\. Alérgicos:|A\. Quirúrgicos:|Signos vitales:|Examen físico:|Impresión Diagnóstica:|Plan:|Se indica:|Especialidad \/ Área referida:|Motivo de referencia:|Resumen clínico:|Diagnóstico Preoperatorio:|Diagnóstico Postoperatorio:|Procedimiento Realizado:|Equipo Quirúrgico:|Anestesia:|Hallazgos:|Descripción Técnica:|Complicaciones:|Sangrado Estimado:|Plan Postoperatorio:|Indicaciones de Ingreso:|Observaciones \/ Condiciones:)/i.test(line.trim());
  }

  // Extrae el texto plano limpio de la vista previa (incluyendo tablas de Presupuesto / Recibo o Banner de Referencia)
  function extractPrintablePlainBody(docData, meta) {
    const raw = (docData.body || "").trim();
    if (docData.type === "presupuesto" || docData.type === "recibo_pago" || docData.type === "referencia") {
      const sheetMain = document.querySelector("#print-sheet-container .sheet-main-text");
      if (sheetMain) {
        const clone = sheetMain.cloneNode(true);
        // Convertir filas de tabla a líneas legibles con separación clara
        clone.querySelectorAll("tr").forEach((tr) => {
          const cells = Array.from(tr.querySelectorAll("th, td")).map((td) => td.innerText.replace(/\s+/g, " ").trim());
          tr.replaceWith(document.createTextNode(cells.join("   |   ") + "\n"));
        });
        clone.querySelectorAll(".consent-sig-grid").forEach((el) => el.remove());
        return clone.innerText.replace(/\n{3,}/g, "\n\n").trim();
      }
    }
    return raw;
  }

  async function buildOfficialPdfBlob(docData, profile) {
    const meta = Templates.TEMPLATE_META[docData.type] || Templates.TEMPLATE_META.rayosx;
    const W = 612, H = 792;
    const y = (top) => (H - top).toFixed(2);
    const prim = rgbStr(profile.primaryColor || "#0c2951");
    const acc = rgbStr(profile.accentColor || "#bb964f");

    const logoJpg = await dataUrlToJpegInfo(profile.logoDataUrl, 340, 1.0);
    const wmJpg = await dataUrlToJpegInfo(profile.logoDataUrl, 380, 0.1);
    const stampJpg = (profile.useDigitalStamp && profile.stampDataUrl)
      ? await dataUrlToJpegInfo(profile.stampDataUrl, 300, 1.0)
      : null;

    const drawPageChrome = (cmds, isFirstPage) => {
      // Fondo blanco
      cmds.push(`1 1 1 rg 0 0 ${W} ${H} re f`);
      // Franja superior: azul marino + espacio blanco + línea dorada
      cmds.push(`${prim} rg 0 ${y(18)} ${W} 18 re f`);
      cmds.push(`${acc} rg 0 ${y(23)} ${W} 2 re f`);

      // Marca de agua centrada detrás del contenido
      if (wmJpg) {
        const wmMax = 270;
        const scale = Math.min(wmMax / wmJpg.width, wmMax / wmJpg.height);
        const ww = wmJpg.width * scale;
        const wh = wmJpg.height * scale;
        const wx = (W - ww) / 2;
        const wy = H - 455 - wh / 2;
        cmds.push(`q ${ww.toFixed(2)} 0 0 ${wh.toFixed(2)} ${wx.toFixed(2)} ${wy.toFixed(2)} cm /ImWM Do Q`);
      }

      // Encabezado oficial (completo en pág 1, compacto en pág 2+)
      if (isFirstPage) {
        if (logoJpg) {
          const maxL = 88;
          const sc = Math.min(maxL / logoJpg.width, maxL / logoJpg.height);
          const lw = logoJpg.width * sc;
          const lh = logoJpg.height * sc;
          const lx = 42 + (maxL - lw) / 2;
          const ly = H - 30 - lh - (maxL - lh) / 2;
          cmds.push(`q ${lw.toFixed(2)} 0 0 ${lh.toFixed(2)} ${lx.toFixed(2)} ${ly.toFixed(2)} cm /ImLogo Do Q`);
        }

        const docName = (profile.doctorName || "DR. NOMBRE DEL MÉDICO").toUpperCase();
        const centerX = 352;
        const approxNameW = docName.length * 9.8;
        cmds.push(`${prim} rg BT /F4 16 Tf ${(centerX - approxNameW / 2).toFixed(2)} ${y(60)} Td ${pdfWinAnsiStr(docName)} Tj ET`);

        // Línea dorada con rombo central
        cmds.push(`${acc} RG 1.2 w 175 ${y(71)} m 344 ${y(71)} l S 360 ${y(71)} m 530 ${y(71)} l S`);
        cmds.push(`${acc} rg 352 ${y(67)} m 356 ${y(71)} l 352 ${y(75)} l 348 ${y(71)} l f`);

        if (profile.specLine1) {
          const s1 = profile.specLine1.toUpperCase();
          const w1 = s1.length * 5.2;
          cmds.push(`0.18 0.22 0.28 rg BT /F1 8.5 Tf ${(centerX - w1 / 2).toFixed(2)} ${y(87)} Td ${pdfWinAnsiStr(s1)} Tj ET`);
        }
        if (profile.specLine2) {
          const s2 = profile.specLine2.toUpperCase();
          const w2 = s2.length * 5.0;
          cmds.push(`0.25 0.30 0.36 rg BT /F1 8.2 Tf ${(centerX - w2 / 2).toFixed(2)} ${y(100)} Td ${pdfWinAnsiStr(s2)} Tj ET`);
        }

        // Regla extra superior para Densitometría
        let pillTop = 136;
        if (meta.extraRule) {
          cmds.push(`${acc} RG 1.1 w 44 ${y(122)} m 568 ${y(122)} l S`);
          pillTop = 144;
        }

        // Píldora de título
        const pillTitle = meta.pillTitle || "DOCUMENTO MÉDICO";
        const pillW = Math.max(175, Math.min(340, pillTitle.length * 6.8 + 38));
        const pillX = (W - pillW) / 2;
        const pillH = 22;
        const pillMidY = pillTop;
        cmds.push(`${acc} RG 1.2 w 44 ${y(pillMidY)} m ${pillX.toFixed(2)} ${y(pillMidY)} l S ${(pillX + pillW).toFixed(2)} ${y(pillMidY)} m 568 ${y(pillMidY)} l S`);
        cmds.push(`1 1 1 rg ${acc} RG 1.2 w ${pillX.toFixed(2)} ${y(pillMidY + pillH / 2)} ${pillW.toFixed(2)} ${pillH} re B`);
        const tW = pillTitle.length * 5.9;
        cmds.push(`${prim} rg BT /F2 9.8 Tf ${(W / 2 - tW / 2).toFixed(2)} ${y(pillMidY + 3.5)} Td ${pdfWinAnsiStr(pillTitle)} Tj ET`);
      } else {
        // Encabezado compacto en página 2+
        const hdr = `${profile.doctorName || ""} — ${meta.pillTitle || ""} (Continuación)`;
        cmds.push(`${prim} rg BT /F2 9 Tf 46 ${y(42)} Td ${pdfWinAnsiStr(hdr)} Tj ET`);
        cmds.push(`${acc} RG 0.9 w 46 ${y(49)} m 566 ${y(49)} l S`);
      }

      // Pie de página: línea dorada + espacio blanco + barra azul marino
      cmds.push(`${acc} rg 0 ${y(757)} ${W} 2 re f`);
      cmds.push(`${prim} rg 0 0 ${W} 31 re f`);

      const footerParts = [];
      if (profile.phone) footerParts.push(`Tel: ${profile.phone}`);
      if (profile.email) footerParts.push(profile.email);
      if (profile.social) footerParts.push(profile.social);
      const footerLine = footerParts.join("   |   ") || (profile.doctorName || "MedDesk");
      const fW = footerLine.length * 4.55;
      cmds.push(`1 1 1 rg BT /F1 8.6 Tf ${(W / 2 - fW / 2).toFixed(2)} 12 Td ${pdfWinAnsiStr(footerLine)} Tj ET`);
    };

    const pages = [];
    let cmds = [];
    drawPageChrome(cmds, true);

    let cursorTop = meta.extraRule ? 174 : 166;

    // Datos del paciente
    const secondLabel = meta.secondField === "cedula" ? "Cédula / ID:" : "Diagnóstico:";
    const secondValue = meta.secondField === "cedula" ? (docData.patientId || "") : (docData.diagnosis || "");
    const dateDisp = Templates.formatDateDisplay(docData.date);

    const drawField = (x, topY, label, val, endX) => {
      cmds.push(`0.15 0.18 0.24 rg BT /F1 9.5 Tf ${x} ${y(topY)} Td ${pdfWinAnsiStr(label)} Tj ET`);
      const valX = x + label.length * 5.0 + 6;
      cmds.push(`0.06 0.09 0.16 rg BT /F2 9.5 Tf ${valX.toFixed(1)} ${y(topY)} Td ${pdfWinAnsiStr(val.slice(0, 52))} Tj ET`);
      cmds.push(`0.8 0.84 0.88 RG 0.7 w ${valX.toFixed(1)} ${y(topY + 3)} m ${endX} ${y(topY + 3)} l S`);
    };

    drawField(46, cursorTop, "Nombre del paciente:", docData.patientName || "", 396);
    drawField(412, cursorTop, "Fecha:", dateDisp, 566);
    cursorTop += 22;
    drawField(46, cursorTop, secondLabel, secondValue, 396);
    drawField(412, cursorTop, "Edad:", docData.age || "", 566);
    cursorTop += 20;

    // Casillas de verificación vectoriales
    if (meta.checks && Array.isArray(meta.checks.options)) {
      const selected = Array.isArray(docData.checks) ? docData.checks : [];
      cmds.push(`0.15 0.18 0.24 rg BT /F1 9.4 Tf 46 ${y(cursorTop)} Td ${pdfWinAnsiStr(meta.checks.label)} Tj ET`);
      let cx = 46 + meta.checks.label.length * 5.4 + 14;
      meta.checks.options.forEach((opt) => {
        const isChk = selected.includes(opt);
        cmds.push(`0.2 0.25 0.33 RG 1 w ${cx} ${y(cursorTop + 1)} 10 10 re S`);
        if (isChk) {
          cmds.push(`${prim} RG 1.4 w ${(cx + 2).toFixed(1)} ${y(cursorTop - 3.5)} m ${(cx + 4.3).toFixed(1)} ${y(cursorTop - 0.8)} l ${(cx + 8.5).toFixed(1)} ${y(cursorTop - 7.5)} l S`);
        }
        cmds.push(`0.12 0.15 0.20 rg BT /F1 9.2 Tf ${(cx + 15).toFixed(1)} ${y(cursorTop)} Td ${pdfWinAnsiStr(opt)} Tj ET`);
        cx += 28 + opt.length * 5.3;
      });
      cursorTop += 22;
    }

    // Subtítulo de sección (ej. Proyecciones y región solicitada:)
    if (meta.sectionHeading) {
      cmds.push(`0.06 0.09 0.16 rg BT /F2 9.6 Tf 46 ${y(cursorTop)} Td ${pdfWinAnsiStr(meta.sectionHeading)} Tj ET`);
      cursorTop += 18;
    } else {
      cursorTop += 6;
    }

    // Cuerpo del texto con paginación automática
    const bodyText = extractPrintablePlainBody(docData, meta);
    const isStructured = Boolean(docData.type === "informe" || meta.isStructured);
    const bodyFont = isStructured ? "/F3" : "/F1";
    const boldFont = isStructured ? "/F4" : "/F2";
    const fontSize = isStructured ? 9.6 : 10.2;
    const lineHeight = isStructured ? 14.5 : 15.8;
    const maxChars = isStructured ? 92 : 86;
    const bodyLines = wrapLines(bodyText, maxChars);

    const maxBodyBottom = 698;
    bodyLines.forEach((line) => {
      if (cursorTop > maxBodyBottom) {
        pages.push(cmds.join("\n"));
        cmds = [];
        drawPageChrome(cmds, false);
        cursorTop = 72;
      }
      if (!line) {
        cursorTop += lineHeight * 0.65;
        return;
      }
      const useBold = isStructured && isClinicalHeadingLine(line);
      cmds.push(`0.10 0.13 0.18 rg BT ${useBold ? boldFont : bodyFont} ${fontSize} Tf 48 ${y(cursorTop)} Td ${pdfWinAnsiStr(line)} Tj ET`);
      cursorTop += lineHeight;
    });

    // Doble firma adicional para Consentimiento Informado
    if (docData.type === "consentimiento") {
      if (cursorTop > 565) {
        pages.push(cmds.join("\n"));
        cmds = [];
        drawPageChrome(cmds, false);
        cursorTop = 80;
      }
      cursorTop += 34;
      cmds.push(`0.2 0.25 0.33 RG 1 w 56 ${y(cursorTop)} m 275 ${y(cursorTop)} l S 335 ${y(cursorTop)} m 554 ${y(cursorTop)} l S`);
      cmds.push(`0.12 0.16 0.22 rg BT /F2 8.5 Tf 86 ${y(cursorTop + 12)} Td ${pdfWinAnsiStr("Firma del Paciente / Representante")} Tj ET`);
      cmds.push(`0.12 0.16 0.22 rg BT /F2 8.5 Tf 378 ${y(cursorTop + 12)} Td ${pdfWinAnsiStr("Firma del Testigo / Familiar")} Tj ET`);
      const pSub = `${docData.patientName || ""} ${docData.patientId ? "(" + docData.patientId + ")" : ""}`.trim();
      const wSub = `${consentState.witnessName || ""} ${consentState.witnessId ? "(" + consentState.witnessId + ")" : ""}`.trim();
      if (pSub) cmds.push(`0.35 0.40 0.48 rg BT /F1 7.8 Tf 66 ${y(cursorTop + 23)} Td ${pdfWinAnsiStr(pSub.slice(0, 42))} Tj ET`);
      if (wSub) cmds.push(`0.35 0.40 0.48 rg BT /F1 7.8 Tf 345 ${y(cursorTop + 23)} Td ${pdfWinAnsiStr(wSub.slice(0, 42))} Tj ET`);
      cursorTop += 42;
    }

    // Zona de Firma y Sello del Médico
    if (cursorTop > 650) {
      pages.push(cmds.join("\n"));
      cmds = [];
      drawPageChrome(cmds, false);
    }

    const sigLineTop = 716;
    if (stampJpg) {
      const sMaxW = 140, sMaxH = 54;
      const sc = Math.min(sMaxW / stampJpg.width, sMaxH / stampJpg.height);
      const sw = stampJpg.width * sc, sh = stampJpg.height * sc;
      const sx = 472 - sw / 2;
      const sy = H - (sigLineTop - 4) + 2;
      cmds.push(`q ${sw.toFixed(2)} 0 0 ${sh.toFixed(2)} ${sx.toFixed(2)} ${sy.toFixed(2)} cm /ImStamp Do Q`);
    }
    cmds.push(`0.12 0.16 0.22 RG 1.1 w 390 ${y(sigLineTop)} m 556 ${y(sigLineTop)} l S`);
    cmds.push(`0.12 0.16 0.22 rg BT /F1 9 Tf 446 ${y(sigLineTop + 13)} Td ${pdfWinAnsiStr("Firma y sello")} Tj ET`);
    if (profile.license) {
      const lw = profile.license.length * 4.0;
      cmds.push(`0.35 0.40 0.48 rg BT /F1 7.5 Tf ${(473 - lw / 2).toFixed(1)} ${y(sigLineTop + 24)} Td ${pdfWinAnsiStr(profile.license)} Tj ET`);
    }

    pages.push(cmds.join("\n"));

    // ==================== ENSAMBLAJE BINARIO PDF 1.4 ====================
    const objects = [];
    const addObj = (contentUint8) => {
      objects.push(contentUint8);
      return objects.length; // 1-based PDF object number
    };

    // 1: Catalog (placeholder), 2: Pages (placeholder)
    addObj(asciiToUint8(""));
    addObj(asciiToUint8(""));

    // Fuentes estándar con WinAnsiEncoding (soporte completo de español)
    const f1Id = addObj(asciiToUint8("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
    const f2Id = addObj(asciiToUint8("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
    const f3Id = addObj(asciiToUint8("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>"));
    const f4Id = addObj(asciiToUint8("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>"));

    const addJpegObj = (jpg) => {
      if (!jpg) return null;
      const hdr = asciiToUint8(
        `<< /Type /XObject /Subtype /Image /Width ${jpg.width} /Height ${jpg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.bytes.length} >>\nstream\n`
      );
      const ftr = asciiToUint8("\nendstream");
      return addObj(concatUint8([hdr, jpg.bytes, ftr]));
    };

    const logoObjId = addJpegObj(logoJpg);
    const wmObjId = addJpegObj(wmJpg);
    const stampObjId = addJpegObj(stampJpg);

    const xobjs = [];
    if (logoObjId) xobjs.push(`/ImLogo ${logoObjId} 0 R`);
    if (wmObjId) xobjs.push(`/ImWM ${wmObjId} 0 R`);
    if (stampObjId) xobjs.push(`/ImStamp ${stampObjId} 0 R`);
    const xobjDict = xobjs.length ? ` /XObject << ${xobjs.join(" ")} >>` : "";
    const resources = `<< /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R /F4 ${f4Id} 0 R >>${xobjDict} >>`;

    const pageObjIds = [];
    pages.forEach((streamStr) => {
      const streamBytes = asciiToUint8(streamStr);
      const contentObjId = addObj(
        concatUint8([
          asciiToUint8(`<< /Length ${streamBytes.length} >>\nstream\n`),
          streamBytes,
          asciiToUint8("\nendstream")
        ])
      );
      const pageObjId = addObj(
        asciiToUint8(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${resources} /Contents ${contentObjId} 0 R >>`)
      );
      pageObjIds.push(pageObjId);
    });

    objects[0] = asciiToUint8("<< /Type /Catalog /Pages 2 0 R >>");
    objects[1] = asciiToUint8(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`);

    const chunks = [asciiToUint8("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
    let byteOffset = chunks[0].length;
    const offsets = [0];

    objects.forEach((objBytes, idx) => {
      offsets.push(byteOffset);
      const head = asciiToUint8(`${idx + 1} 0 obj\n`);
      const tail = asciiToUint8("\nendobj\n");
      chunks.push(head, objBytes, tail);
      byteOffset += head.length + objBytes.length + tail.length;
    });

    const xrefStart = byteOffset;
    let xrefStr = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xrefStr += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    xrefStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
    chunks.push(asciiToUint8(xrefStr));

    return new Blob([concatUint8(chunks)], { type: "application/pdf" });
  }

  function sanitizeFilenamePart(str) {
    return String(str || "Documento")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 42) || "Documento";
  }

  function mountArchivePdfButton() {
    const waBtn = document.getElementById("btn-whatsapp-doc");
    if (!waBtn || document.getElementById("btn-archive-pdf-drive")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btn-archive-pdf-drive";
    btn.className = "btn btn-drive-pdf btn-block";
    btn.style.marginTop = "0.55rem";
    btn.textContent = "☁️ Archivar PDF en Carpeta Drive del Paciente";

    btn.addEventListener("click", async () => {
      const ws = API.getWorkspace();
      if (!ws) return;
      const type = document.getElementById("doc-type-select").value || "rayosx";
      const meta = Templates.TEMPLATE_META[type] || Templates.TEMPLATE_META.rayosx;
      const pid = document.getElementById("doc-patient-select").value;
      const pat = ws.patients.find((p) => p.id === pid) || null;

      const checks = Array.from(document.querySelectorAll("#doc-dynamic-checks input[type='checkbox']:checked")).map((c) => c.value);
      const docData = {
        type,
        patientName: document.getElementById("doc-patient-name").value,
        patientId: document.getElementById("doc-patient-id").value,
        date: document.getElementById("doc-date").value || Storage.getTodayISO(),
        diagnosis: document.getElementById("doc-diagnosis").value,
        age: document.getElementById("doc-age").value,
        checks,
        body: document.getElementById("doc-body-text").value
      };

      const fileName = `${sanitizeFilenamePart(meta.shortLabel)}_${sanitizeFilenamePart(docData.patientName || "Paciente")}_${docData.date}.pdf`;

      btn.disabled = true;
      const origTxt = btn.textContent;
      btn.textContent = "⏳ Generando PDF oficial...";

      try {
        const pdfBlob = await buildOfficialPdfBlob(docData, ws.profile);

        // Si Drive está conectado y hay paciente vinculado -> subir a Google Drive + archivar en expediente
        if (pat && Drive.isConnected()) {
          btn.textContent = "☁️ Subiendo PDF a Google Drive...";
          const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });
          const note = `${meta.pillTitle} (${Templates.formatDateDisplay(docData.date)})`;
          const uploaded = await Drive.uploadPatientAttachment(pat, pdfFile, note);

          pat.attachments = pat.attachments || [];
          pat.attachments.push({
            id: "att_" + Date.now(),
            driveFileId: uploaded.id,
            name: uploaded.name || fileName,
            mimeType: "application/pdf",
            size: uploaded.size || pdfBlob.size,
            webViewLink: uploaded.webViewLink || "",
            note,
            uploadedAt: new Date().toISOString()
          });

          pat.documents = pat.documents || [];
          pat.documents.push({
            id: "doc_" + Date.now(),
            type,
            title: meta.pillTitle,
            date: docData.date,
            diagnosis: docData.diagnosis,
            checks,
            body: docData.body,
            driveFileId: uploaded.id,
            createdAt: new Date().toISOString()
          });

          API.saveAndRefresh(pat);
          API.showToast(`PDF "${fileName}" archivado en la carpeta Drive de ${pat.name}.`);
        } else {
          // Descarga directa si está en Modo Demo o sin paciente vinculado
          const url = URL.createObjectURL(pdfBlob);
          const a = document.createElement("a");
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          API.showToast(
            !Drive.isConnected()
              ? `PDF "${fileName}" descargado (conecta Google Drive para archivarlo automático en la nube).`
              : `PDF "${fileName}" descargado (vincula un paciente para subirlo a su carpeta Drive).`
          );
        }
      } catch (err) {
        console.error("Error generando/subiendo PDF:", err);
        API.showToast("Error al archivar PDF. Puedes usar 'Imprimir / PDF' mientras tanto.");
      } finally {
        btn.disabled = false;
        btn.textContent = origTxt;
      }
    });

    waBtn.parentNode.insertBefore(btn, waBtn);
  }

  // ==================== INICIALIZACIÓN DEL MÓDULO ====================
  API.onAppLaunch(function (ws) {
    injectCieStyles();
    ensureCustomCie10(ws);
    mountCieTriggerButtons();
    mountArchivePdfButton();
  });

  API.onPatientChartOpen(function () {
    mountCieTriggerButtons();
  });

  if (document.readyState !== "loading") {
    injectCieStyles();
    mountCieTriggerButtons();
    mountArchivePdfButton();
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      injectCieStyles();
      mountCieTriggerButtons();
      mountArchivePdfButton();
    });
  }
})();
