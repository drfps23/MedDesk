// ============================================================================
// MÓDULO 6 — mod_especialidades_escalas.js (V2)
// Escalas Clínicas Integradas desde el Inicio de la Historia + Fix Impresión:
// - Fix automático @media print: Marca de agua centrada visible en Chrome/Edge
//   y ajuste limpio a 1 página Carta (evita salto del pie azul a página 2)
// - Barra directa con TODAS las escalas de tu especialidad DENTRO del editor
//   al redactar una Historia Inicial o Hoja de Evolución (desde el inicio)
// - Vinculación automática por fecha: las escalas aplicadas el día de una
//   consulta aparecen automáticamente en la tarjeta de la Historia/Evolución
//   y en la hoja oficial impresa (Historia Médica, Evolución e Informe Médico)
// - Especialidades incluidas: Traumatología/Columna (EVA, Oswestry ODI, NDI
//   Cervical, Miotomas C5-T1/L2-S1), Cardio/Interna (PAM, NYHA, Wells TVP),
//   Ginecología/Obstetricia (FUM/FPP/GPCA) y Pediatría
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, Storage, Templates } = window.MedDeskApp;

  // ==================== 1. FIX DE IMPRESIÓN + ESTILOS DEL MÓDULO ====================
  function injectStylesAndPrintFix() {
    if (document.getElementById("mod-scales-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-scales-styles";
    style.textContent = `
      /* ---------- FIX IMPRESIÓN: MARCA DE AGUA VISIBLE Y AJUSTE 1 PÁGINA CARTA ---------- */
      @media print {
        .medical-sheet {
          width: 8.5in !important;
          min-height: 10.88in !important;
          height: auto !important;
          background: transparent !important;
          position: relative !important;
        }
        .sheet-top-navy { height: 18px !important; }
        .sheet-header { padding: 14px 42px 8px !important; gap: 16px !important; }
        .sheet-logo-area { width: 120px !important; height: 108px !important; }
        .sheet-doctor-name { font-size: 1.72rem !important; }
        .sheet-pill-row { padding: 4px 48px 10px !important; }
        .sheet-body { padding: 4px 50px 14px !important; background: transparent !important; }
        .sheet-meta-grid { gap: 9px 20px !important; margin-bottom: 10px !important; }
        .sheet-signature-zone { margin-top: 16px !important; padding-bottom: 2px !important; }
        .signature-space { height: 48px !important; }
        .sheet-footer-navy { padding: 10px 24px !important; }

        .sheet-watermark {
          position: fixed !important;
          top: 5.55in !important;
          left: 4.25in !important;
          transform: translate(-50%, -50%) !important;
          width: 4.15in !important;
          height: 4.15in !important;
          opacity: 0.14 !important;
          z-index: 1 !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          visibility: visible !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .sheet-watermark img {
          width: 100% !important;
          height: 100% !important;
          object-fit: contain !important;
          display: block !important;
        }
        .sheet-content-layer {
          position: relative !important;
          z-index: 3 !important;
          background: transparent !important;
        }
      }

      /* ---------- BARRA DE ESCALAS INTEGRADA EN EL EDITOR DE HISTORIA ---------- */
      .editor-scales-box {
        border: 1px solid #cbd5e1;
        border-left: 3.5px solid var(--doc-accent);
        background: #f8fafc;
        border-radius: var(--radius-sm);
        padding: 0.75rem 0.9rem;
        margin-bottom: 0.95rem;
      }
      .editor-scales-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.5rem;
      }
      .editor-scales-title {
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--doc-primary);
      }
      .editor-scales-btns {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
      }
      .editor-scale-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.32rem;
        padding: 0.32rem 0.68rem;
        border-radius: 99px;
        border: 1px solid var(--border-color);
        background: #ffffff;
        color: var(--doc-primary);
        font-size: 0.77rem;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.13s;
      }
      .editor-scale-btn:hover {
        background: var(--doc-primary);
        color: #ffffff;
        border-color: var(--doc-primary);
      }
      .editor-scales-today-list {
        margin-top: 0.55rem;
        padding-top: 0.5rem;
        border-top: 1px dashed #cbd5e1;
        display: flex;
        flex-direction: column;
        gap: 0.32rem;
        font-size: 0.79rem;
      }
      .editor-scale-applied-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
        background: #ffffff;
        border: 1px solid var(--border-color);
        border-radius: 5px;
        padding: 0.35rem 0.6rem;
      }

      /* ---------- BLOQUE DE ESCALAS DENTRO DE CADA TARJETA DE HISTORIA ---------- */
      .record-scales-block {
        background: #f0f9ff;
        border: 1px solid #bae6fd;
        border-left: 3.5px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.65rem 0.85rem;
        margin: 0.65rem 0;
        font-size: 0.84rem;
      }
      .record-scales-block-title {
        font-weight: 700;
        color: var(--doc-primary);
        margin-bottom: 0.35rem;
        font-size: 0.81rem;
      }
      .record-scale-line {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
        margin-top: 0.28rem;
      }

      /* ---------- ESTILOS DE PESTAÑA ESCALAS Y MODALES ---------- */
      .scales-launcher-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
        gap: 0.7rem;
        margin-bottom: 1.1rem;
      }
      .scale-launch-card {
        border: 1px solid var(--border-color);
        border-left: 3.5px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.8rem 0.9rem;
        background: #ffffff;
        cursor: pointer;
        text-align: left;
        transition: all 0.14s;
        font-family: inherit;
      }
      .scale-launch-card:hover {
        border-color: var(--doc-primary);
        background: var(--bg-subtle);
        transform: translateY(-1px);
      }
      .scale-launch-card.featured { border-left-color: var(--doc-accent); }
      .scale-launch-title { font-weight: 700; font-size: 0.86rem; color: var(--doc-primary); display: block; margin-bottom: 3px; }
      .scale-launch-desc { font-size: 0.75rem; color: var(--text-muted); display: block; line-height: 1.35; }
      .scale-history-card {
        border: 1px solid var(--border-color);
        border-left: 4px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.9rem 1rem;
        background: #ffffff;
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 0.8rem;
        flex-wrap: wrap;
      }
      .scale-score-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 2px 9px;
        border-radius: 99px;
        font-size: 0.74rem;
        font-weight: 700;
      }
      .scale-score-low { background: #dcfce7; color: #166534; }
      .scale-score-mid { background: #fef3c7; color: #92400e; }
      .scale-score-high { background: #fee2e2; color: #991b1b; }
      .scale-score-info { background: #e0f2fe; color: #075985; }

      .eva-slider-box {
        background: var(--bg-subtle);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-sm);
        padding: 0.85rem 1rem;
        margin-bottom: 0.85rem;
      }
      .eva-val-badge {
        display: inline-block;
        min-width: 44px;
        text-align: center;
        font-weight: 800;
        font-size: 1rem;
        padding: 2px 10px;
        border-radius: 99px;
      }
      .odi-item-row {
        display: grid;
        grid-template-columns: 185px 1fr;
        gap: 0.6rem;
        align-items: center;
        padding: 0.45rem 0;
        border-bottom: 1px solid var(--border-color);
        font-size: 0.82rem;
      }
      .odi-item-row:last-child { border-bottom: none; }
      .myotome-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.81rem;
        margin-bottom: 0.8rem;
      }
      .myotome-table th, .myotome-table td {
        border: 1px solid var(--border-color);
        padding: 0.38rem 0.5rem;
        text-align: center;
      }
      .myotome-table th { background: var(--bg-subtle); color: var(--doc-primary); font-size: 0.74rem; }
      .myotome-table select { padding: 0.25rem 0.35rem; font-size: 0.8rem; }
      .scale-result-banner {
        border-radius: var(--radius-sm);
        padding: 0.8rem 1rem;
        margin: 0.85rem 0;
        font-size: 0.86rem;
        border: 1px solid var(--border-color);
        background: var(--bg-subtle);
      }
      @media (max-width: 640px) {
        .odi-item-row { grid-template-columns: 1fr; gap: 0.25rem; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== 2. DEFINICIÓN DE ESCALAS POR ESPECIALIDAD ====================
  const ODI_SECTIONS = [
    {
      title: "1. Intensidad del dolor",
      opts: [
        "0 — Sin dolor en este momento",
        "1 — Dolor muy leve",
        "2 — Dolor moderado",
        "3 — Dolor bastante intenso",
        "4 — Dolor muy intenso",
        "5 — El peor dolor imaginable"
      ]
    },
    {
      title: "2. Cuidado personal (lavarse, vestirse)",
      opts: [
        "0 — Normal, sin aumentar dolor",
        "1 — Normal, pero aumenta el dolor",
        "2 — Lento y cuidadoso por dolor",
        "3 — Necesito algo de ayuda",
        "4 — Necesito ayuda diaria en casi todo",
        "5 — No puedo vestirme/lavarme, en cama"
      ]
    },
    {
      title: "3. Levantar peso",
      opts: [
        "0 — Objetos pesados sin dolor",
        "1 — Objetos pesados con dolor extra",
        "2 — Solo desde altura cómoda (mesa)",
        "3 — Solo objetos livianos/medianos",
        "4 — Solo objetos muy livianos",
        "5 — No puedo levantar nada"
      ]
    },
    {
      title: "4. Caminar",
      opts: [
        "0 — Sin límite por dolor",
        "1 — Hasta 1.5 km (~20 min)",
        "2 — Hasta 500 m (~10 min)",
        "3 — Hasta 100 m",
        "4 — Solo con bastón o muletas",
        "5 — Mayor parte del tiempo en cama"
      ]
    },
    {
      title: "5. Estar sentado",
      opts: [
        "0 — En cualquier silla, tiempo ilimitado",
        "1 — Solo en silla cómoda, tiempo ilimitado",
        "2 — No más de 1 hora",
        "3 — No más de 30 minutos",
        "4 — No más de 10 minutos",
        "5 — Imposible sentarse por dolor"
      ]
    },
    {
      title: "6. Estar de pie",
      opts: [
        "0 — Sin límite y sin dolor extra",
        "1 — Sin límite, pero aumenta dolor",
        "2 — No más de 1 hora",
        "3 — No más de 30 minutos",
        "4 — No más de 10 minutos",
        "5 — Imposible estar de pie"
      ]
    },
    {
      title: "7. Dormir",
      opts: [
        "0 — El sueño nunca se interrumpe",
        "1 — Ocasionalmente interrumpido",
        "2 — Menos de 6 horas por dolor",
        "3 — Menos de 4 horas por dolor",
        "4 — Menos de 2 horas por dolor",
        "5 — El dolor impide dormir"
      ]
    },
    {
      title: "8. Actividad sexual (opcional)",
      optional: true,
      opts: [
        "0 — Normal, sin dolor extra",
        "1 — Normal, con algo de dolor",
        "2 — Casi normal, pero dolorosa",
        "3 — Muy restringida por dolor",
        "4 — Casi ausente por dolor",
        "5 — Impedida por el dolor"
      ]
    },
    {
      title: "9. Vida social",
      opts: [
        "0 — Normal, sin dolor extra",
        "1 — Normal, pero aumenta el dolor",
        "2 — Limita actividades más activas",
        "3 — Restringida, salgo poco",
        "4 — Limitada al hogar",
        "5 — Sin vida social por dolor"
      ]
    },
    {
      title: "10. Viajar / Trasladarse",
      opts: [
        "0 — Viajo a cualquier lugar sin dolor",
        "1 — Viajo, pero aumenta dolor",
        "2 — Viajes mayores a 2 horas difíciles",
        "3 — Viajes cortos (< 1 hora)",
        "4 — Solo trayectos < 30 min",
        "5 — Solo para acudir al médico"
      ]
    }
  ];

  const NDI_SECTIONS = [
    "1. Intensidad del dolor cervical",
    "2. Cuidado personal",
    "3. Levantar peso",
    "4. Lectura / Pantallas",
    "5. Cefalea asociada",
    "6. Concentración",
    "7. Trabajo / Actividades habituales",
    "8. Conducir / Traslados",
    "9. Dormir",
    "10. Actividades recreativas"
  ];

  const NDI_LEVELS = [
    "0 — Sin limitación / Ninguno",
    "1 — Muy leve",
    "2 — Leve / Moderada",
    "3 — Moderada / Significativa",
    "4 — Severa",
    "5 — Incapacidad completa"
  ];

  const SCALES_CATALOG = [
    {
      id: "eva",
      icon: "🎯",
      shortTitle: "EVA Dolor",
      title: "Escala de Dolor EVA (0–10)",
      desc: "Dolor axial y radicular con registro de intensidad.",
      specs: ["traumatologia", "general", "interna", "cirugia", "otra"]
    },
    {
      id: "odi",
      icon: "🦴",
      shortTitle: "Oswestry (ODI)",
      title: "Índice de Oswestry (ODI)",
      desc: "Limitación funcional lumbar (0–100%).",
      specs: ["traumatologia"]
    },
    {
      id: "ndi",
      icon: "🧭",
      shortTitle: "NDI Cervical",
      title: "Índice Cervical (NDI)",
      desc: "Limitación funcional cervical (0–100%).",
      specs: ["traumatologia"]
    },
    {
      id: "neuro_spine",
      icon: "⚡",
      shortTitle: "Miotomas / Neuro",
      title: "Examen Neurológico / Miotomas",
      desc: "Fuerza C5–T1 y L2–S1 (0–5/5), ROT y maniobras.",
      specs: ["traumatologia"]
    },
    {
      id: "cardio_interna",
      icon: "❤️",
      shortTitle: "PAM / NYHA / Wells",
      title: "PAM, NYHA y Score Wells TVP",
      desc: "Presión arterial media, clase funcional y riesgo TVP.",
      specs: ["cardiologia", "interna", "general", "cirugia", "otra"]
    },
    {
      id: "obstetricia",
      icon: "🤰",
      shortTitle: "Obstetricia FUM/FPP",
      title: "Calculadora Obstétrica (FUM/FPP)",
      desc: "Edad gestacional exacta, FPP (Naegele) y GPCA.",
      specs: ["ginecologia", "general"]
    },
    {
      id: "pediatria",
      icon: "👶",
      shortTitle: "Control Pediátrico",
      title: "Ficha Pediátrica Rápida",
      desc: "Antropometría infantil (peso, talla, PC) y vacunas.",
      specs: ["pediatria", "general"]
    }
  ];

  let showAllSpecialtiesScales = false;
  let showAllEditorScales = false;
  let openedFromEditor = false;

  function ensurePatientScales(pat) {
    if (!pat) return [];
    if (!Array.isArray(pat.scales)) pat.scales = [];
    return pat.scales;
  }

  function findPatientForRecord(record) {
    const ws = API.getWorkspace();
    if (!ws || !record) return API.getActivePatient();
    if (record.id) {
      const found = (ws.patients || []).find(
        (p) => Array.isArray(p.records) && p.records.some((r) => r.id === record.id)
      );
      if (found) return found;
    }
    return API.getActivePatient();
  }

  // Devuelve las escalas registradas en la misma fecha de una consulta que no estén repetidas ya en el texto de rec.exam
  function getLinkedScalesForRecord(pat, rec) {
    if (!pat || !rec || !rec.date) return [];
    const examTxt = String(rec.exam || "");
    return ensurePatientScales(pat).filter((s) => {
      if (s.date !== rec.date) return false;
      if (s.summaryText && examTxt.includes(s.summaryText)) return false;
      return true;
    });
  }

  function insertIntoExamTextarea(summaryText, switchToEditorIfNeeded) {
    const area = document.getElementById("rec-exam");
    if (!area) return;

    if (!area.value.includes(summaryText)) {
      area.value = area.value.trim() ? `${area.value.trim()}\n${summaryText}` : summaryText;
      area.dispatchEvent(new Event("input", { bubbles: true }));
    }

    if (switchToEditorIfNeeded) {
      const edTab = document.getElementById("chart-tab-editor");
      if (edTab && !edTab.classList.contains("active")) {
        const edBtn = document.querySelector('[data-chart-tab="editor"]');
        if (edBtn) {
          document.querySelectorAll("[data-chart-tab]").forEach((b) => b.classList.toggle("active", b === edBtn));
          document.querySelectorAll(".chart-tab-content").forEach((c) => c.classList.toggle("active", c.id === "chart-tab-editor"));
        }
      }
    }
    area.focus();
  }

  function saveScaleRecord(pat, recordObj, alsoInsertToExam) {
    if (!pat) {
      API.showToast("Abre el expediente de un paciente para guardar la escala.");
      return;
    }

    // Si el editor está activo, usamos la fecha del formulario de consulta; si no, la fecha de hoy
    const edActive = document.getElementById("chart-tab-editor") && document.getElementById("chart-tab-editor").classList.contains("active");
    const formDate = edActive && document.getElementById("rec-date") ? document.getElementById("rec-date").value : "";
    const targetDate = formDate || Storage.getTodayISO();

    const list = ensurePatientScales(pat);
    list.unshift(
      Object.assign(
        {
          id: "scl_" + Date.now(),
          date: targetDate,
          createdAt: new Date().toISOString()
        },
        recordObj
      )
    );

    API.saveAndRefresh(pat);
    renderPatientScalesTab(pat);
    renderEditorScalesBar(pat);
    refreshTimelineScaleBlocks(pat);

    if (alsoInsertToExam && recordObj.summaryText) {
      insertIntoExamTextarea(recordObj.summaryText, openedFromEditor);
    }

    API.closeModal("modal-clinical-scale");

    const hasRecordThatDay = (pat.records || []).some((r) => r.date === targetDate);
    if (alsoInsertToExam) {
      API.showToast(`"${recordObj.scaleName}" guardada e integrada al Examen Físico de esta historia.`);
    } else if (hasRecordThatDay) {
      API.showToast(`"${recordObj.scaleName}" guardada y vinculada automáticamente a la Historia del ${Templates.formatDateDisplay(targetDate)}.`);
    } else {
      API.showToast(`"${recordObj.scaleName}" guardada. Se integrará automáticamente al guardar la historia de hoy.`);
    }
  }

  // ==================== 3. INTEGRACIÓN AUTOMÁTICA EN IMPRESIÓN Y LÍNEA DE TIEMPO ====================
  function patchTemplatesForAutomaticScales() {
    if (Templates._scalesPatched) return;
    Templates._scalesPatched = true;

    // 1. Incluir "Escalas y Evaluaciones:" automáticamente al generar Historia Médica, Evolución o Informe Médico
    const origBuildReport = Templates.buildReportTextFromRecord;
    Templates.buildReportTextFromRecord = function (record, profile) {
      let text = origBuildReport(record, profile);
      const pat = findPatientForRecord(record);
      const linked = getLinkedScalesForRecord(pat, record);
      if (linked.length) {
        const block =
          `\nEscalas y Evaluaciones:\n` +
          linked.map((s) => `- ${s.summaryText}`).join("\n") +
          `\n`;
        const marker = "\nImpresión Diagnóstica:";
        const idx = text.indexOf(marker);
        if (idx !== -1) {
          text = text.slice(0, idx) + block + text.slice(idx);
        } else {
          text = text + "\n" + block;
        }
      }
      return text;
    };

    // 2. Resaltar en negrita "Escalas y Evaluaciones:" en la vista previa e impresión
    const origRenderSheet = Templates.renderSheetHTML;
    Templates.renderSheetHTML = function (docData, profile) {
      let html = origRenderSheet(docData, profile);
      html = html.replace(/(^|\n|>)(Escalas y Evaluaciones:)/g, "$1<strong>$2</strong>");
      return html;
    };
  }

  // Renderiza las escalas vinculadas dentro de cada tarjeta de la línea de tiempo (Historia / Evolución)
  function injectScalesIntoTimeline(container, pat, records) {
    if (!container || !pat || !Array.isArray(records)) return;
    records.forEach((rec) => {
      const evoBtn = container.querySelector(`[data-evo-from="${rec.id}"]`);
      const card = evoBtn ? evoBtn.closest(".record-card") : null;
      if (!card) return;

      const oldBlock = card.querySelector(".record-scales-block");
      if (oldBlock) oldBlock.remove();

      const linked = getLinkedScalesForRecord(pat, rec);
      if (!linked.length) return;

      const block = document.createElement("div");
      block.className = "record-scales-block";
      block.innerHTML = `
        <div class="record-scales-block-title">📊 Escalas y Evaluaciones de esta consulta:</div>
        ${linked
          .map(
            (s) => `
          <div class="record-scale-line">
            <span class="scale-score-pill ${s.badgeClass || "scale-score-info"}">${API.escapeHtml(s.scaleName)}: ${API.escapeHtml(s.scoreLabel)}</span>
            <span>${API.escapeHtml(s.summaryText)}</span>
          </div>`
          )
          .join("")}
      `;

      // Insertar justo después de Examen físico (antes de Impresión Diagnóstica)
      const sections = Array.from(card.querySelectorAll(".record-section-block"));
      const dxSection = sections.find((el) => /Impresión Diagnóstica:/i.test(el.textContent || ""));
      if (dxSection) {
        card.insertBefore(block, dxSection);
      } else {
        card.appendChild(block);
      }
    });
  }

  function refreshTimelineScaleBlocks(pat) {
    const container = document.getElementById("patient-timeline-list");
    if (!container || !pat) return;
    const records = [...(pat.records || [])].sort((a, b) => {
      const cmp = (b.date || "").localeCompare(a.date || "");
      if (cmp !== 0) return cmp;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
    injectScalesIntoTimeline(container, pat, records);
  }

  // ==================== 4. BARRA DE ESCALAS DIRECTA DENTRO DEL EDITOR DE HISTORIA ====================
  function renderEditorScalesBar(pat) {
    const examArea = document.getElementById("rec-exam");
    const ws = API.getWorkspace();
    if (!examArea || !ws) return;

    const formGroup = examArea.closest(".form-group");
    if (!formGroup) return;

    let box = document.getElementById("mod-editor-scales-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "mod-editor-scales-box";
      box.className = "editor-scales-box";
      formGroup.parentNode.insertBefore(box, formGroup);
    }

    const specKey = (ws.profile && ws.profile.specialtyKey) || "general";
    const visible = showAllEditorScales
      ? SCALES_CATALOG
      : SCALES_CATALOG.filter((s) => s.specs.includes(specKey));

    const formDate = (document.getElementById("rec-date") && document.getElementById("rec-date").value) || Storage.getTodayISO();
    const todayScales = pat ? ensurePatientScales(pat).filter((s) => s.date === formDate) : [];

    box.innerHTML = `
      <div class="editor-scales-header">
        <span class="editor-scales-title">📊 Escalas Clínicas para esta Historia / Evolución (se insertan directo en el examen físico)</span>
        <button type="button" id="btn-editor-toggle-other-scales" class="btn btn-xs btn-outline">
          ${showAllEditorScales ? "🎯 Solo mi especialidad" : "🌐 Otras áreas"}
        </button>
      </div>
      <div class="editor-scales-btns">
        ${visible
          .map(
            (s) =>
              `<button type="button" class="editor-scale-btn" data-ed-scale="${s.id}">${s.icon} ${API.escapeHtml(s.shortTitle)}</button>`
          )
          .join("")}
      </div>
      ${
        todayScales.length
          ? `
        <div class="editor-scales-today-list">
          <div style="font-size:0.74rem; color:var(--text-muted); font-weight:600;">Evaluaciones ya registradas para esta fecha (${Templates.formatDateDisplay(formDate)}) — se incluirán automáticamente en la Historia:</div>
          ${todayScales
            .map(
              (s) => `
            <div class="editor-scale-applied-row">
              <div>
                <span class="scale-score-pill ${s.badgeClass || "scale-score-info"}">${API.escapeHtml(s.scaleName)}: ${API.escapeHtml(s.scoreLabel)}</span>
                <span style="margin-left:6px; color:var(--text-main);">${API.escapeHtml(s.summaryText)}</span>
              </div>
              <button type="button" class="btn btn-xs btn-outline" data-ed-paste-scale="${s.id}">➕ Pegar en Examen Físico</button>
            </div>`
            )
            .join("")}
        </div>`
          : ""
      }
    `;

    document.getElementById("btn-editor-toggle-other-scales").addEventListener("click", () => {
      showAllEditorScales = !showAllEditorScales;
      renderEditorScalesBar(API.getActivePatient());
    });

    box.querySelectorAll("[data-ed-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openedFromEditor = true;
        openScaleModal(btn.dataset.edScale, API.getActivePatient());
      });
    });

    box.querySelectorAll("[data-ed-paste-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const curPat = API.getActivePatient();
        const found = curPat && ensurePatientScales(curPat).find((x) => x.id === btn.dataset.edPasteScale);
        if (found) {
          insertIntoExamTextarea(found.summaryText, false);
          API.showToast("Escala pegada en Examen Físico.");
        }
      });
    });
  }

  // ==================== 5. MODAL INTERACTIVO DE ESCALAS ====================
  function ensureScaleModal() {
    if (document.getElementById("modal-clinical-scale")) return;
    const modal = document.createElement("div");
    modal.id = "modal-clinical-scale";
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-box modal-lg">
        <div class="modal-header">
          <h4 id="scale-modal-title">Escala Clínica</h4>
          <button type="button" class="icon-btn" id="btn-close-scale-modal">&times;</button>
        </div>
        <div id="scale-modal-body" class="modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById("btn-close-scale-modal").addEventListener("click", () => {
      API.closeModal("modal-clinical-scale");
    });
  }

  function evaSeverity(val) {
    const n = Number(val) || 0;
    if (n === 0) return { label: "Sin dolor", cls: "scale-score-low" };
    if (n <= 3) return { label: "Leve", cls: "scale-score-low" };
    if (n <= 6) return { label: "Moderado", cls: "scale-score-mid" };
    return { label: "Intenso / Severo", cls: "scale-score-high" };
  }

  function odiCategory(pct) {
    if (pct <= 20) return { label: "Limitación mínima (0–20%)", cls: "scale-score-low" };
    if (pct <= 40) return { label: "Limitación moderada (21–40%)", cls: "scale-score-mid" };
    if (pct <= 60) return { label: "Limitación intensa (41–60%)", cls: "scale-score-high" };
    if (pct <= 80) return { label: "Discapacidad severa (61–80%)", cls: "scale-score-high" };
    return { label: "Limitación máxima / Encamado (81–100%)", cls: "scale-score-high" };
  }

  function ndiCategory(pct) {
    if (pct <= 8) return { label: "Sin limitación (0–8%)", cls: "scale-score-low" };
    if (pct <= 28) return { label: "Limitación leve (10–28%)", cls: "scale-score-low" };
    if (pct <= 48) return { label: "Limitación moderada (30–48%)", cls: "scale-score-mid" };
    if (pct <= 68) return { label: "Limitación severa (50–68%)", cls: "scale-score-high" };
    return { label: "Limitación completa (>68%)", cls: "scale-score-high" };
  }

  function openScaleModal(scaleId, pat) {
    ensureScaleModal();
    const titleEl = document.getElementById("scale-modal-title");
    const bodyEl = document.getElementById("scale-modal-body");

    const buildFooter = () => `
      <div class="modal-footer" style="border-top:1px solid var(--border-color); padding-top:0.85rem;">
        <button type="button" class="btn btn-outline" id="btn-scale-cancel">Cancelar</button>
        ${
          openedFromEditor
            ? `<button type="button" class="btn btn-primary" id="btn-scale-save-insert">✅ Guardar y Agregar a esta Historia</button>`
            : `<button type="button" class="btn btn-primary" id="btn-scale-save-only">💾 Guardar y Vincular a Consulta de Hoy</button>
               <button type="button" class="btn btn-accent" id="btn-scale-save-insert">➕ Guardar e Insertar en Editor</button>`
        }
      </div>
    `;

    const bindFooterButtons = (getPayloadFn) => {
      document.getElementById("btn-scale-cancel").onclick = () => API.closeModal("modal-clinical-scale");
      const saveOnly = document.getElementById("btn-scale-save-only");
      if (saveOnly) {
        saveOnly.onclick = () => {
          const p = getPayloadFn();
          if (p) saveScaleRecord(pat, p, false);
        };
      }
      const saveIns = document.getElementById("btn-scale-save-insert");
      if (saveIns) {
        saveIns.onclick = () => {
          const p = getPayloadFn();
          if (p) saveScaleRecord(pat, p, true);
        };
      }
    };

    // ---------- A. EVA DOLOR ----------
    if (scaleId === "eva") {
      titleEl.textContent = "🎯 Escala Visual Analógica de Dolor (EVA 0–10)";
      bodyEl.innerHTML = `
        <div class="eva-slider-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <label style="font-weight:700;">Dolor Axial (Lumbar / Cervical / Local)</label>
            <span id="eva-axial-badge" class="eva-val-badge scale-score-mid">5 / 10</span>
          </div>
          <input type="range" id="eva-axial-range" min="0" max="10" value="5" style="width:100%;" />
          <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-muted); margin-top:2px;">
            <span>0 Sin dolor</span><span>5 Moderado</span><span>10 Máximo</span>
          </div>
        </div>

        <div class="eva-slider-box">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <label style="font-weight:700;">Dolor Radicular / Irradiado (Miembro Sup. o Inf.)</label>
            <span id="eva-rad-badge" class="eva-val-badge scale-score-low">0 / 10</span>
          </div>
          <input type="range" id="eva-rad-range" min="0" max="10" value="0" style="width:100%;" />
        </div>

        <div class="form-group">
          <label for="eva-loc">Localización / Irradiación (opcional)</label>
          <input type="text" id="eva-loc" placeholder="Ej. Lumbar baja irradiada a cara posterior de MID (dermatoma L5)" />
        </div>
        ${buildFooter()}
      `;

      const updateEvaUI = () => {
        const ax = Number(document.getElementById("eva-axial-range").value);
        const rad = Number(document.getElementById("eva-rad-range").value);
        const sAx = evaSeverity(ax);
        const sRad = evaSeverity(rad);
        const bAx = document.getElementById("eva-axial-badge");
        const bRad = document.getElementById("eva-rad-badge");
        bAx.textContent = `${ax} / 10 (${sAx.label})`;
        bAx.className = `eva-val-badge ${sAx.cls}`;
        bRad.textContent = `${rad} / 10 (${sRad.label})`;
        bRad.className = `eva-val-badge ${sRad.cls}`;
      };
      document.getElementById("eva-axial-range").addEventListener("input", updateEvaUI);
      document.getElementById("eva-rad-range").addEventListener("input", updateEvaUI);
      updateEvaUI();

      bindFooterButtons(() => {
        const ax = Number(document.getElementById("eva-axial-range").value);
        const rad = Number(document.getElementById("eva-rad-range").value);
        const loc = document.getElementById("eva-loc").value.trim();
        const maxV = Math.max(ax, rad);
        const sev = evaSeverity(maxV);
        return {
          scaleId: "eva",
          scaleName: "EVA Dolor (0–10)",
          numericValue: maxV,
          scoreLabel: `Axial ${ax}/10 • Radicular ${rad}/10`,
          categoryLabel: sev.label,
          badgeClass: sev.cls,
          summaryText: `Escala de Dolor (EVA): Axial ${ax}/10, Radicular ${rad}/10 (${sev.label})${loc ? ` — ${loc}.` : "."}`
        };
      });
    }

    // ---------- B. OSWESTRY (ODI) ----------
    else if (scaleId === "odi") {
      titleEl.textContent = "🦴 Índice de Discapacidad de Oswestry (ODI — Lumbar)";
      bodyEl.innerHTML = `
        <p class="card-subtitle" style="margin-bottom:0.7rem;">Selecciona la opción que mejor describe al paciente en cada dominio (0 a 5). Si omite la sección 8, el cálculo se ajusta automáticamente sobre 45 puntos.</p>
        <div>
          ${ODI_SECTIONS.map(
            (sec, idx) => `
            <div class="odi-item-row">
              <strong>${sec.title}</strong>
              <select data-odi-idx="${idx}">
                ${sec.optional ? `<option value="skip">— No aplica / Omitido —</option>` : ""}
                ${sec.opts.map((o, val) => `<option value="${val}">${o}</option>`).join("")}
              </select>
            </div>`
          ).join("")}
        </div>
        <div id="odi-result-banner" class="scale-result-banner"></div>
        ${buildFooter()}
      `;

      const computeOdi = () => {
        let sum = 0;
        let answered = 0;
        bodyEl.querySelectorAll("[data-odi-idx]").forEach((sel) => {
          if (sel.value !== "skip") { sum += Number(sel.value) || 0; answered += 1; }
        });
        const pct = answered > 0 ? Math.round((sum / (answered * 5)) * 100) : 0;
        const cat = odiCategory(pct);
        document.getElementById("odi-result-banner").innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <div><strong>Puntaje ODI:</strong> ${sum} / ${answered * 5} puntos (${answered}/10 secciones)</div>
            <span class="scale-score-pill ${cat.cls}">${pct}% — ${cat.label}</span>
          </div>
        `;
        return { sum, maxPts: answered * 5, pct, cat };
      };

      bodyEl.querySelectorAll("[data-odi-idx]").forEach((s) => s.addEventListener("change", computeOdi));
      computeOdi();

      bindFooterButtons(() => {
        const r = computeOdi();
        return {
          scaleId: "odi",
          scaleName: "Oswestry (ODI Lumbar)",
          numericValue: r.pct,
          scoreLabel: `${r.pct}% (${r.sum}/${r.maxPts})`,
          categoryLabel: r.cat.label,
          badgeClass: r.cat.cls,
          summaryText: `Índice de Discapacidad de Oswestry (ODI): ${r.pct}% (${r.sum}/${r.maxPts} pts) — ${r.cat.label}.`
        };
      });
    }

    // ---------- C. NDI CERVICAL ----------
    else if (scaleId === "ndi") {
      titleEl.textContent = "🧭 Índice de Discapacidad Cervical (NDI)";
      bodyEl.innerHTML = `
        <p class="card-subtitle" style="margin-bottom:0.7rem;">Evalúa la limitación funcional cervical en 10 dominios (0 a 5 puntos cada uno).</p>
        <div>
          ${NDI_SECTIONS.map(
            (lbl, idx) => `
            <div class="odi-item-row">
              <strong>${lbl}</strong>
              <select data-ndi-idx="${idx}">
                ${NDI_LEVELS.map((o, val) => `<option value="${val}">${o}</option>`).join("")}
              </select>
            </div>`
          ).join("")}
        </div>
        <div id="ndi-result-banner" class="scale-result-banner"></div>
        ${buildFooter()}
      `;

      const computeNdi = () => {
        let sum = 0;
        bodyEl.querySelectorAll("[data-ndi-idx]").forEach((sel) => { sum += Number(sel.value) || 0; });
        const pct = Math.round((sum / 50) * 100);
        const cat = ndiCategory(pct);
        document.getElementById("ndi-result-banner").innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <div><strong>Puntaje NDI:</strong> ${sum} / 50 puntos</div>
            <span class="scale-score-pill ${cat.cls}">${pct}% — ${cat.label}</span>
          </div>
        `;
        return { sum, pct, cat };
      };

      bodyEl.querySelectorAll("[data-ndi-idx]").forEach((s) => s.addEventListener("change", computeNdi));
      computeNdi();

      bindFooterButtons(() => {
        const r = computeNdi();
        return {
          scaleId: "ndi",
          scaleName: "NDI Cervical",
          numericValue: r.pct,
          scoreLabel: `${r.pct}% (${r.sum}/50)`,
          categoryLabel: r.cat.label,
          badgeClass: r.cat.cls,
          summaryText: `Índice de Discapacidad Cervical (NDI): ${r.pct}% (${r.sum}/50 pts) — ${r.cat.label}.`
        };
      });
    }

    // ---------- D. EXAMEN NEUROLÓGICO / MIOTOMAS ----------
    else if (scaleId === "neuro_spine") {
      titleEl.textContent = "⚡ Examen Neurológico Espinal (Miotomas MRC 0–5/5 + Maniobras)";
      const grades = ["5/5", "4/5", "3/5", "2/5", "1/5", "0/5"];
      const lumbarRows = [
        { lvl: "L2", muscle: "Psoas (Flexión cadera)" },
        { lvl: "L3", muscle: "Cuádriceps (Ext. rodilla)" },
        { lvl: "L4", muscle: "Tibial Ant. (Dorsiflexión)" },
        { lvl: "L5", muscle: "EHL (Ext. hallux)" },
        { lvl: "S1", muscle: "Tríceps sural (Flex. plantar)" }
      ];
      const cervRows = [
        { lvl: "C5", muscle: "Deltoides / Bíceps" },
        { lvl: "C6", muscle: "Extensores muñeca" },
        { lvl: "C7", muscle: "Tríceps (Ext. codo)" },
        { lvl: "C8", muscle: "Flexores dedos" },
        { lvl: "T1", muscle: "Intrínsecos mano" }
      ];

      const renderRows = (rows, prefix) =>
        rows
          .map(
            (r) => `
          <tr>
            <td><strong>${r.lvl}</strong></td>
            <td style="text-align:left;">${r.muscle}</td>
            <td><select data-myo="${prefix}_${r.lvl}_D">${grades.map((g) => `<option value="${g}">${g}</option>`).join("")}</select></td>
            <td><select data-myo="${prefix}_${r.lvl}_I">${grades.map((g) => `<option value="${g}">${g}</option>`).join("")}</select></td>
          </tr>`
          )
          .join("");

      bodyEl.innerHTML = `
        <div class="form-group">
          <label>Región a evaluar</label>
          <select id="neuro-region-sel">
            <option value="lumbar">Columna Lumbar (Miotomas L2–S1)</option>
            <option value="cervical">Columna Cervical (Miotomas C5–T1)</option>
            <option value="both">Completa (Cervical + Lumbar)</option>
          </select>
        </div>

        <div id="neuro-tbl-cerv" class="hidden">
          <strong style="font-size:0.8rem; color:var(--doc-primary);">Miotomas Miembros Superiores (C5–T1)</strong>
          <table class="myotome-table">
            <thead><tr><th>Raíz</th><th style="text-align:left;">Grupo Muscular</th><th>Derecho</th><th>Izquierdo</th></tr></thead>
            <tbody>${renderRows(cervRows, "C")}</tbody>
          </table>
        </div>

        <div id="neuro-tbl-lumb">
          <strong style="font-size:0.8rem; color:var(--doc-primary);">Miotomas Miembros Inferiores (L2–S1)</strong>
          <table class="myotome-table">
            <thead><tr><th>Raíz</th><th style="text-align:left;">Grupo Muscular</th><th>Derecho</th><th>Izquierdo</th></tr></thead>
            <tbody>${renderRows(lumbarRows, "L")}</tbody>
          </table>
        </div>

        <div class="form-row cols-3">
          <div class="form-group"><label>Sensibilidad</label><input type="text" id="neuro-sens" value="Conservada bilateral" /></div>
          <div class="form-group"><label>ROT (Reflejos)</label><input type="text" id="neuro-rot" value="Normorreflécticos (++/++++)" /></div>
          <div class="form-group"><label>Maniobras / Signos</label><input type="text" id="neuro-signs" value="Lasègue negativo bilateral" /></div>
        </div>
        ${buildFooter()}
      `;

      const regSel = document.getElementById("neuro-region-sel");
      regSel.addEventListener("change", () => {
        const v = regSel.value;
        document.getElementById("neuro-tbl-cerv").classList.toggle("hidden", v === "lumbar");
        document.getElementById("neuro-tbl-lumb").classList.toggle("hidden", v === "cervical");
        if (v === "cervical") document.getElementById("neuro-signs").value = "Spurling negativo, Hoffmann negativo";
        else if (v === "lumbar") document.getElementById("neuro-signs").value = "Lasègue negativo bilateral";
      });

      bindFooterButtons(() => {
        const v = regSel.value;
        const collect = (rows, prefix) => {
          const deficits = [];
          let all5 = true;
          rows.forEach((r) => {
            const d = bodyEl.querySelector(`[data-myo="${prefix}_${r.lvl}_D"]`).value;
            const i = bodyEl.querySelector(`[data-myo="${prefix}_${r.lvl}_I"]`).value;
            if (d !== "5/5" || i !== "5/5") { all5 = false; deficits.push(`${r.lvl} (D:${d}, I:${i})`); }
          });
          return { all5, deficits };
        };

        const parts = [];
        let hasDeficit = false;
        if (v === "cervical" || v === "both") {
          const c = collect(cervRows, "C");
          if (!c.all5) hasDeficit = true;
          parts.push(c.all5 ? "Fuerza MMSS (C5-T1): 5/5 bilateral" : `Fuerza MMSS (C5-T1): déficit en ${c.deficits.join(", ")} (resto 5/5)`);
        }
        if (v === "lumbar" || v === "both") {
          const l = collect(lumbarRows, "L");
          if (!l.all5) hasDeficit = true;
          parts.push(l.all5 ? "Fuerza MMII (L2-S1): 5/5 bilateral" : `Fuerza MMII (L2-S1): déficit en ${l.deficits.join(", ")} (resto 5/5)`);
        }

        const sens = document.getElementById("neuro-sens").value.trim();
        const rot = document.getElementById("neuro-rot").value.trim();
        const signs = document.getElementById("neuro-signs").value.trim();
        return {
          scaleId: "neuro_spine",
          scaleName: "Examen Neurológico (Miotomas)",
          numericValue: hasDeficit ? 1 : 0,
          scoreLabel: hasDeficit ? "Déficit motor focal" : "Fuerza 5/5 conservada",
          categoryLabel: signs,
          badgeClass: hasDeficit ? "scale-score-high" : "scale-score-low",
          summaryText: `Examen Neurológico Espinal: ${parts.join("; ")}. Sensibilidad: ${sens}. ROT: ${rot}. Maniobras: ${signs}.`
        };
      });
    }

    // ---------- E. CARDIO / MEDICINA INTERNA ----------
    else if (scaleId === "cardio_interna") {
      titleEl.textContent = "❤️ PAM, Clase Funcional NYHA y Score de Wells (TVP)";
      const wellsItems = [
        { lbl: "Cáncer activo (+1)", pts: 1 },
        { lbl: "Parálisis, paresia o inmovilización reciente de MMII (+1)", pts: 1 },
        { lbl: "Encamamiento > 3 días o cirugía mayor < 12 semanas (+1)", pts: 1 },
        { lbl: "Dolor localizado en trayecto venoso profundo (+1)", pts: 1 },
        { lbl: "Edema de toda la pierna (+1)", pts: 1 },
        { lbl: "Diferencia de pantorrilla > 3 cm respecto a lado sano (+1)", pts: 1 },
        { lbl: "Edema con fóvea en pierna sintomática (+1)", pts: 1 },
        { lbl: "Venas colaterales superficiales no varicosas (+1)", pts: 1 },
        { lbl: "Antecedente de TVP previa documentada (+1)", pts: 1 },
        { lbl: "Diagnóstico alternativo al menos igual de probable (-2)", pts: -2 }
      ];

      bodyEl.innerHTML = `
        <div class="form-row cols-3">
          <div class="form-group"><label>TAS — Sistólica (mmHg)</label><input type="number" id="ci-tas" value="120" /></div>
          <div class="form-group"><label>TAD — Diastólica (mmHg)</label><input type="number" id="ci-tad" value="80" /></div>
          <div class="form-group">
            <label>Clase Funcional NYHA</label>
            <select id="ci-nyha">
              <option value="NYHA I (Sin limitación física)">NYHA I</option>
              <option value="NYHA II (Limitación leve)">NYHA II</option>
              <option value="NYHA III (Limitación marcada)">NYHA III</option>
              <option value="NYHA IV (Síntomas en reposo)">NYHA IV</option>
            </select>
          </div>
        </div>
        <div style="margin-bottom:0.5rem;">
          <strong style="font-size:0.8rem; color:var(--doc-primary);">Criterios de Wells para TVP (marcar si aplica):</strong>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.35rem; margin-top:0.4rem;">
            ${wellsItems
              .map(
                (w, i) => `
              <label class="checkbox-inline" style="font-size:0.78rem !important;">
                <input type="checkbox" data-wells-pts="${w.pts}" value="${i}" />
                <span>${w.lbl}</span>
              </label>`
              )
              .join("")}
          </div>
        </div>
        <div id="ci-result-banner" class="scale-result-banner"></div>
        ${buildFooter()}
      `;

      const computeCi = () => {
        const tas = Number(document.getElementById("ci-tas").value) || 0;
        const tad = Number(document.getElementById("ci-tad").value) || 0;
        const pam = tas && tad ? Math.round((tas + 2 * tad) / 3) : 0;
        const nyha = document.getElementById("ci-nyha").value;
        let wells = 0;
        bodyEl.querySelectorAll("[data-wells-pts]:checked").forEach((c) => { wells += Number(c.dataset.wellsPts); });
        const wCat = wells <= 0 ? "Probabilidad baja" : wells <= 2 ? "Probabilidad moderada" : "Probabilidad alta";
        const wCls = wells <= 0 ? "scale-score-low" : wells <= 2 ? "scale-score-mid" : "scale-score-high";
        document.getElementById("ci-result-banner").innerHTML = `
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:0.5rem;">
            <div><strong>PAM:</strong> ${pam} mmHg • <strong>${nyha}</strong></div>
            <span class="scale-score-pill ${wCls}">Wells TVP: ${wells} pts (${wCat})</span>
          </div>
        `;
        return { tas, tad, pam, nyha, wells, wCat, wCls };
      };

      bodyEl.querySelectorAll("input, select").forEach((el) => {
        el.addEventListener("input", computeCi);
        el.addEventListener("change", computeCi);
      });
      computeCi();

      bindFooterButtons(() => {
        const r = computeCi();
        return {
          scaleId: "cardio_interna",
          scaleName: "Evaluación Cardiovascular / Wells",
          numericValue: r.wells,
          scoreLabel: `PAM ${r.pam} mmHg • Wells ${r.wells}`,
          categoryLabel: `${r.nyha} | TVP: ${r.wCat}`,
          badgeClass: r.wCls,
          summaryText: `Evaluación Cardiovascular: TA ${r.tas}/${r.tad} mmHg (PAM ${r.pam} mmHg), ${r.nyha}. Score Wells TVP: ${r.wells} pts (${r.wCat}).`
        };
      });
    }

    // ---------- F. OBSTETRICIA ----------
    else if (scaleId === "obstetricia") {
      titleEl.textContent = "🤰 Calculadora Obstétrica (FUM → FPP y Edad Gestacional)";
      bodyEl.innerHTML = `
        <div class="form-row cols-2">
          <div class="form-group"><label>Fecha de Última Menstruación (FUM)</label><input type="date" id="obs-fum" /></div>
          <div class="form-group"><label>Fórmula Obstétrica (G - P - C - A)</label><input type="text" id="obs-gpca" placeholder="Ej. G2 P1 C0 A0" /></div>
        </div>
        <div id="obs-result-banner" class="scale-result-banner">Selecciona la FUM para calcular semanas de gestación y FPP (Regla de Naegele).</div>
        ${buildFooter()}
      `;

      const computeObs = () => {
        const fum = document.getElementById("obs-fum").value;
        const gpca = document.getElementById("obs-gpca").value.trim();
        if (!fum) return null;
        const [y, m, d] = fum.split("-").map(Number);
        const fumDate = new Date(y, m - 1, d);
        const today = new Date();
        const diffDays = Math.max(0, Math.floor((today - fumDate) / 86400000));
        const weeks = Math.floor(diffDays / 7);
        const remDays = diffDays % 7;

        const fppDate = new Date(y, m - 1, d);
        fppDate.setDate(fppDate.getDate() + 280);
        const fppISO = `${fppDate.getFullYear()}-${String(fppDate.getMonth() + 1).padStart(2, "0")}-${String(fppDate.getDate()).padStart(2, "0")}`;
        const fppDisp = Templates.formatDateDisplay(fppISO);

        document.getElementById("obs-result-banner").innerHTML = `
          <div><strong>Edad Gestacional:</strong> ${weeks} semanas + ${remDays} días &nbsp;|&nbsp; <strong>FPP (Naegele):</strong> ${fppDisp}</div>
        `;
        return { fum, gpca, weeks, remDays, fppDisp };
      };

      document.getElementById("obs-fum").addEventListener("change", computeObs);
      document.getElementById("obs-gpca").addEventListener("input", computeObs);

      bindFooterButtons(() => {
        const r = computeObs();
        if (!r) { API.showToast("Ingresa la Fecha de Última Menstruación (FUM)."); return null; }
        return {
          scaleId: "obstetricia",
          scaleName: "Control Obstétrico (FUM/FPP)",
          numericValue: r.weeks,
          scoreLabel: `${r.weeks}+${r.remDays} sem • FPP ${r.fppDisp}`,
          categoryLabel: r.gpca || "Gestación en curso",
          badgeClass: "scale-score-info",
          summaryText: `Control Obstétrico: FUM ${Templates.formatDateDisplay(r.fum)}, Edad Gestacional ${r.weeks} sem + ${r.remDays} días, FPP ${r.fppDisp}${r.gpca ? `, Fórmula ${r.gpca}` : ""}.`
        };
      });
    }

    // ---------- G. PEDIATRÍA ----------
    else if (scaleId === "pediatria") {
      titleEl.textContent = "👶 Antropometría y Control Pediátrico";
      bodyEl.innerHTML = `
        <div class="form-row cols-3">
          <div class="form-group"><label>Peso (kg)</label><input type="number" step="0.01" id="ped-w" placeholder="Ej. 12.4" /></div>
          <div class="form-group"><label>Talla (cm)</label><input type="number" step="0.1" id="ped-h" placeholder="Ej. 88" /></div>
          <div class="form-group"><label>Perímetro Cefálico (cm)</label><input type="number" step="0.1" id="ped-pc" placeholder="Ej. 47" /></div>
        </div>
        <div class="form-row cols-2">
          <div class="form-group"><label>Esquema de Vacunación</label><input type="text" id="ped-vac" value="Al día para la edad" /></div>
          <div class="form-group"><label>Desarrollo Psicomotor</label><input type="text" id="ped-dev" value="Acorde a la edad" /></div>
        </div>
        ${buildFooter()}
      `;

      bindFooterButtons(() => {
        const w = document.getElementById("ped-w").value.trim();
        const h = document.getElementById("ped-h").value.trim();
        const pc = document.getElementById("ped-pc").value.trim();
        const vac = document.getElementById("ped-vac").value.trim();
        const dev = document.getElementById("ped-dev").value.trim();
        return {
          scaleId: "pediatria",
          scaleName: "Control Pediátrico",
          numericValue: parseFloat(w) || 0,
          scoreLabel: `Peso ${w || "—"} kg • Talla ${h || "—"} cm`,
          categoryLabel: `PC: ${pc || "—"} cm`,
          badgeClass: "scale-score-info",
          summaryText: `Control Pediátrico: Peso ${w || "—"} kg, Talla ${h || "—"} cm, PC ${pc || "—"} cm. Vacunación: ${vac}. Desarrollo: ${dev}.`
        };
      });
    }

    API.openModal("modal-clinical-scale");
  }

  // ==================== 6. PESTAÑA "📊 Escalas y Tests" EN EXPEDIENTE ====================
  function mountScalesTabInPatientChart() {
    const tabsBar = document.querySelector("#patient-chart-panel .tabs-bar");
    const attTabContent = document.getElementById("chart-tab-attachments");
    if (!tabsBar || !attTabContent) return;

    if (!tabsBar.querySelector('[data-chart-tab="scales"]')) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.dataset.chartTab = "scales";
      btn.textContent = "📊 Escalas y Tests";
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-chart-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".chart-tab-content").forEach((c) => c.classList.toggle("active", c.id === "chart-tab-scales"));
        const pat = API.getActivePatient();
        if (pat) renderPatientScalesTab(pat);
      });
      tabsBar.appendChild(btn);
    }

    if (!document.getElementById("chart-tab-scales")) {
      const sec = document.createElement("div");
      sec.id = "chart-tab-scales";
      sec.className = "chart-tab-content";
      attTabContent.parentNode.insertBefore(sec, attTabContent.nextSibling);
    }

    // Refrescar barra del editor al cambiar fecha de consulta o abrir pestaña del editor
    const recDate = document.getElementById("rec-date");
    if (recDate && !recDate.dataset.scalesDateHooked) {
      recDate.dataset.scalesDateHooked = "1";
      recDate.addEventListener("change", () => renderEditorScalesBar(API.getActivePatient()));
    }
    const edTabBtn = document.getElementById("tab-btn-editor");
    if (edTabBtn && !edTabBtn.dataset.scalesEdHooked) {
      edTabBtn.dataset.scalesEdHooked = "1";
      edTabBtn.addEventListener("click", () => setTimeout(() => renderEditorScalesBar(API.getActivePatient()), 20));
    }
    const newEvoBtn = document.getElementById("btn-new-initial-or-evo");
    if (newEvoBtn && !newEvoBtn.dataset.scalesEdHooked) {
      newEvoBtn.dataset.scalesEdHooked = "1";
      newEvoBtn.addEventListener("click", () => setTimeout(() => renderEditorScalesBar(API.getActivePatient()), 20));
    }
  }

  function renderPatientScalesTab(pat) {
    const container = document.getElementById("chart-tab-scales");
    const ws = API.getWorkspace();
    if (!container || !pat || !ws) return;

    const specKey = (ws.profile && ws.profile.specialtyKey) || "general";
    const visibleCatalog = showAllSpecialtiesScales
      ? SCALES_CATALOG
      : SCALES_CATALOG.filter((s) => s.specs.includes(specKey));

    const history = ensurePatientScales(pat);

    const getDeltaBadge = (item, idx) => {
      if (!["eva", "odi", "ndi"].includes(item.scaleId)) return "";
      const prevSame = history.slice(idx + 1).find((x) => x.scaleId === item.scaleId);
      if (!prevSame || typeof prevSame.numericValue !== "number") return "";
      const diff = item.numericValue - prevSame.numericValue;
      if (diff === 0) return `<span class="badge-pill badge-local">= Igual que previa</span>`;
      const unit = item.scaleId === "eva" ? " pts" : "%";
      if (diff < 0) return `<span class="badge-pill badge-drive-ok">↓ Mejoría (${diff}${unit})</span>`;
      return `<span class="badge-pill badge-drive-warn">↑ +${diff}${unit} vs previa</span>`;
    };

    container.innerHTML = `
      <div class="card" style="margin-bottom:1rem;">
        <div class="card-header wrap">
          <div>
            <h4>Evaluaciones y Escalas Clínicas</h4>
            <p class="card-subtitle">Las escalas que apliques aquí (o directo al redactar una historia) se vinculan automáticamente a la consulta de la misma fecha y salen al imprimir la Historia o Informe.</p>
          </div>
          <button type="button" id="btn-toggle-all-scales" class="btn btn-xs btn-outline">
            ${showAllSpecialtiesScales ? "🎯 Ver solo mi especialidad" : "🌐 Ver escalas de otras áreas"}
          </button>
        </div>

        <div class="scales-launcher-grid">
          ${visibleCatalog
            .map(
              (s) => `
            <button type="button" class="scale-launch-card ${s.specs[0] === specKey ? "featured" : ""}" data-launch-scale="${s.id}">
              <span class="scale-launch-title">${s.icon} ${API.escapeHtml(s.title)}</span>
              <span class="scale-launch-desc">${API.escapeHtml(s.desc)}</span>
            </button>`
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h4>Historial Longitudinal de Evaluaciones (${history.length})</h4>
        </div>
        <div class="docs-history-list">
          ${
            history.length
              ? history
                  .map(
                    (h, idx) => `
                <div class="scale-history-card">
                  <div style="flex:1; min-width:220px;">
                    <div class="toolbar-inline" style="margin-bottom:4px;">
                      <strong>${API.escapeHtml(h.scaleName)}</strong>
                      <span style="font-size:0.78rem; color:var(--text-muted);">${Templates.formatDateDisplay(h.date)}</span>
                      <span class="scale-score-pill ${h.badgeClass || "scale-score-info"}">${API.escapeHtml(h.scoreLabel)}</span>
                      ${getDeltaBadge(h, idx)}
                    </div>
                    <div style="font-size:0.82rem; color:var(--text-main);">${API.escapeHtml(h.summaryText)}</div>
                  </div>
                  <div class="toolbar-inline">
                    <button type="button" class="btn btn-xs btn-outline" data-copy-scale="${h.id}">➕ Pegar en Editor</button>
                    <button type="button" class="btn btn-xs btn-danger-outline" data-del-scale="${h.id}" title="Eliminar">✕</button>
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="empty-state">Aún no se han aplicado escalas o evaluaciones a este paciente.</div>`
          }
        </div>
      </div>
    `;

    document.getElementById("btn-toggle-all-scales").addEventListener("click", () => {
      showAllSpecialtiesScales = !showAllSpecialtiesScales;
      renderPatientScalesTab(pat);
    });

    container.querySelectorAll("[data-launch-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openedFromEditor = false;
        openScaleModal(btn.dataset.launchScale, pat);
      });
    });

    container.querySelectorAll("[data-copy-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = history.find((x) => x.id === btn.dataset.copyScale);
        if (item) {
          insertIntoExamTextarea(item.summaryText, true);
          API.showToast("Escala pegada en Examen Físico del editor.");
        }
      });
    });

    container.querySelectorAll("[data-del-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = history.find((x) => x.id === btn.dataset.delScale);
        if (!item || !confirm(`¿Eliminar esta evaluación (${item.scaleName})?`)) return;
        pat.scales = pat.scales.filter((x) => x.id !== item.id);
        API.saveAndRefresh(pat);
        renderPatientScalesTab(pat);
        renderEditorScalesBar(pat);
        refreshTimelineScaleBlocks(pat);
        API.showToast("Evaluación eliminada.");
      });
    });
  }

  // ==================== 7. HOOKS Y ARRANCADO ====================
  patchTemplatesForAutomaticScales();

  API.onTimelineRender(function (container, pat, records) {
    injectScalesIntoTimeline(container, pat, records);
  });

  API.onPatientChartOpen(function (pat) {
    mountScalesTabInPatientChart();
    renderEditorScalesBar(pat);
    renderPatientScalesTab(pat);
  });

  API.onAppLaunch(function () {
    injectStylesAndPrintFix();
    mountScalesTabInPatientChart();
  });

  if (document.readyState !== "loading") {
    injectStylesAndPrintFix();
  } else {
    document.addEventListener("DOMContentLoaded", injectStylesAndPrintFix);
  }
})();
