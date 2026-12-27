// ============================================================================
// MÓDULO 11 — mod_historia_especialidades.js (V1 — Fase 2)
// Historia Clínica Adaptativa por Especialidad + Signos Vitales Ampliados +
// Antecedentes Ampliados + Dictado por Voz en Español (Web Speech API):
// - Signos vitales opcionales ampliados: Temp (°C), FR (rpm), SatO2 (%),
//   Glucemia (mg/dL) y Dolor EVA (0–10).
// - Antecedentes heredables ampliados: Heredofamiliares y Medicación habitual / Hábitos.
// - Bloques clínicos específicos según la especialidad del médico (19 áreas),
//   incluyendo cálculo automático de FPP y Edad Gestacional desde FUM en Obstetricia.
// - Todo se guarda en el expediente, se hereda en evoluciones cuando aplica,
//   se visualiza en la línea de tiempo y aparece en el Informe Médico impreso
//   únicamente si el médico llena el campo (cero campos vacíos en el PDF).
// - Botón de dictado por voz en español (🎙️ Dictar) en Historia/Evolución y
//   en el generador de Plantillas e Indicaciones.
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API || !window.MedDeskApp.Templates) return;

  const { API, Templates } = window.MedDeskApp;

  // ==================== 1. BLOQUES CLÍNICOS POR ESPECIALIDAD ====================
  const SPECIALTY_FIELDS = {
    traumatologia: {
      title: "Evaluación Traumatológica / Columna",
      fields: [
        { id: "region", label: "Región / Nivel afectado", placeholder: "Ej. Columna lumbar L4-L5 / Rodilla der." },
        { id: "lat", label: "Lateralidad", placeholder: "Derecha / Izquierda / Bilateral / Central" },
        { id: "fuerza", label: "Fuerza muscular (0–5)", placeholder: "Ej. 5/5 global / L5 4/5" },
        { id: "nv", label: "Estado neurovascular distal", placeholder: "Ej. Pulsos presentes, sensibilidad conservada" },
        { id: "maniobras", label: "Maniobras especiales", placeholder: "Ej. Lasègue, Spurling, Lachman, Phalen...", full: true }
      ]
    },
    pediatria: {
      title: "Evaluación Pediátrica",
      fields: [
        { id: "pc", label: "Perímetro cefálico (cm)", placeholder: "Ej. 46.5 cm" },
        { id: "vacunas", label: "Esquema de vacunación", placeholder: "Ej. Al día según edad", inherit: true },
        { id: "alim", label: "Alimentación / Lactancia", placeholder: "Ej. Lactancia materna exclusiva / Dieta familiar", inherit: true },
        { id: "desarrollo", label: "Desarrollo psicomotor", placeholder: "Ej. Acorde a edad cronológica" }
      ]
    },
    ginecologia: {
      title: "Evaluación Gineco-Obstétrica",
      isObstetric: true,
      fields: [
        { id: "fum", label: "FUM (Fecha Última Menstruación)", type: "date", inherit: true },
        { id: "eg_fpp", label: "Edad Gestacional / FPP (Auto)", placeholder: "Calculado al ingresar FUM", readonly: true },
        { id: "gpac", label: "Fórmula Obstétrica (G-P-A-C)", placeholder: "Ej. G2 P1 A0 C1", inherit: true },
        { id: "au_fcf", label: "Altura Uterina / FCF", placeholder: "Ej. AU 26 cm | FCF 144 lpm" },
        { id: "pap_mac", label: "Último PAP / Método anticonceptivo", placeholder: "Ej. PAP 2026 normal / DIU / Ninguno", full: true, inherit: true }
      ]
    },
    oftalmologia: {
      title: "Evaluación Oftalmológica",
      fields: [
        { id: "av_od", label: "Agudeza Visual OD (sc / cc)", placeholder: "Ej. sc 20/40 | cc 20/20" },
        { id: "av_oi", label: "Agudeza Visual OI (sc / cc)", placeholder: "Ej. sc 20/30 | cc 20/20" },
        { id: "pio", label: "PIO (mmHg) OD / OI", placeholder: "Ej. OD 14 mmHg | OI 15 mmHg" },
        { id: "pupilas_fo", label: "Biomicroscopía / Fondo de ojo", placeholder: "Ej. Medios claros, retina aplicada, exc. 0.3" }
      ]
    },
    dermatologia: {
      title: "Evaluación Dermatológica",
      fields: [
        { id: "fototipo", label: "Fototipo Fitzpatrick", placeholder: "I / II / III / IV / V / VI", inherit: true },
        { id: "loc", label: "Localización anatómica", placeholder: "Ej. Región malar bilateral / Antebrazos" },
        { id: "morf", label: "Morfología de lesión elemental", placeholder: "Ej. Pápulas eritematosas, comedones, placas..." },
        { id: "dermato", label: "Dermatoscopía", placeholder: "Ej. Patrón reticular regular sin atipias" }
      ]
    },
    cardiologia: {
      title: "Evaluación Cardiovascular",
      fields: [
        { id: "nyha", label: "Clase funcional NYHA", placeholder: "NYHA I / II / III / IV" },
        { id: "ekg", label: "Ritmo / EKG en consulta", placeholder: "Ej. Ritmo sinusal 72 lpm, sin cambios ST-T" },
        { id: "mmii", label: "Edema MMII / Pulsos", placeholder: "Ej. Sin edema, pulsos simétricos" },
        { id: "adherencia", label: "Adherencia y control PA en casa", placeholder: "Ej. PA domiciliaria 125/78 mmHg, buena adherencia" }
      ]
    },
    interna: {
      title: "Evaluación Clínica de Medicina Interna",
      fields: [
        { id: "comorb", label: "Control crónico en casa (PA / Glucemia)", placeholder: "Ej. PA 130/80 mmHg | Gluc ayunas 112 mg/dL" },
        { id: "riesgo", label: "Órgano blanco / Edemas", placeholder: "Ej. Sin edemas, sin signos de congestión" },
        { id: "adherencia", label: "Adherencia terapéutica", placeholder: "Ej. Cumple esquema diario sin efectos adversos" },
        { id: "notas_int", label: "Estudios recientes relevantes", placeholder: "Ej. HbA1c 6.7%, Creatinina 0.9 mg/dL" }
      ]
    },
    cirugia: {
      title: "Evaluación Quirúrgica",
      fields: [
        { id: "herida", label: "Región / Herida quirúrgica", placeholder: "Ej. Limpia, seca, bordes afrontados" },
        { id: "perit", label: "Signos abdominales", placeholder: "Ej. Murphy (-), Blumberg (-), sin masas" },
        { id: "drenaje", label: "Drenajes / Suturas", placeholder: "Ej. Retiro de puntos en 7 días / Sin drenaje" },
        { id: "biopsia", label: "Plan quirúrgico / Biopsia", placeholder: "Ej. Pendiente resultado anatomía patológica" }
      ]
    },
    otorrino: {
      title: "Evaluación ORL",
      fields: [
        { id: "oto", label: "Otoscopía (OD / OI)", placeholder: "Ej. Membranas timpánicas íntegras bilaterales" },
        { id: "rino", label: "Rinoscopía anterior", placeholder: "Ej. Tabique central, cornetes eutróficos" },
        { id: "faringe", label: "Orofaringe y Cuello", placeholder: "Ej. Sin exudados, amígdalas grado I, sin adenopatías" },
        { id: "vertigo", label: "Audición / Equilibrio", placeholder: "Ej. Sin hipoacusia subjetiva, Dix-Hallpike (-)" }
      ]
    },
    urologia: {
      title: "Evaluación Urológica",
      fields: [
        { id: "sint", label: "Síntomas urinarios (chorro / nicturia)", placeholder: "Ej. Chorro conservado, nicturia 1x, sin disuria" },
        { id: "puno", label: "Puñopercusión lumbar / Globo vesical", placeholder: "Ej. Negativa bilateral, sin globo vesical" },
        { id: "prostata", label: "Examen urológico / Próstata", placeholder: "Ej. Próstata fibroelástica, sin nódulos" },
        { id: "psa", label: "PSA / Estudios recientes", placeholder: "Ej. PSA total 1.4 ng/mL (2026)" }
      ]
    },
    gastro: {
      title: "Evaluación Gastroenterológica",
      fields: [
        { id: "bristol", label: "Hábito evacuatorio (Bristol)", placeholder: "Ej. Diario, Bristol 4, sin sangre ni moco" },
        { id: "alarma", label: "Síntomas digestivos / Alarma", placeholder: "Ej. Pirosis postprandial; niega disfagia o pérdida de peso" },
        { id: "endo", label: "Endoscopía / H. pylori previo", placeholder: "Ej. EDA 2025 gastritis leve, H. pylori (-)", inherit: true },
        { id: "dieta", label: "Tolerancia alimentaria", placeholder: "Ej. Intolerancia a grasas y lácteos" }
      ]
    },
    endocrino: {
      title: "Evaluación Endocrinológica",
      fields: [
        { id: "hba1c", label: "Última HbA1c / Glucemias", placeholder: "Ej. HbA1c 6.8% | Ayunas 105–120 mg/dL" },
        { id: "tiroides", label: "Palpación tiroidea / TSH", placeholder: "Ej. Tiroides grado 0 sin nódulos | TSH 2.1" },
        { id: "pie", label: "Evaluación de pie diabético", placeholder: "Ej. Monofilamento conservado, pulsos presentes" },
        { id: "adher", label: "Cumplimiento terapéutico", placeholder: "Ej. Levotiroxina en ayunas correctas" }
      ]
    },
    neumologia: {
      title: "Evaluación Respiratoria",
      fields: [
        { id: "mmrc", label: "Disnea (escala mMRC 0–4)", placeholder: "Ej. mMRC 1" },
        { id: "inhal", label: "Uso y técnica de inhaladores", placeholder: "Ej. Técnica verificada correcta con espaciador" },
        { id: "tabaco", label: "Tabaquismo / Exposiciones", placeholder: "Ej. Exfumador (10 paq/año) / Negado", inherit: true },
        { id: "espiro", label: "Espirometría / Pico flujo", placeholder: "Ej. FEV1 84%, FEV1/FVC 0.78" }
      ]
    },
    neurologia: {
      title: "Evaluación Neurológica",
      fields: [
        { id: "glasgow", label: "Conciencia / Glasgow", placeholder: "Ej. Vigil, orientado, Glasgow 15/15" },
        { id: "pares", label: "Pares craneales", placeholder: "Ej. II–XII íntegros y simétricos" },
        { id: "motor", label: "Motor / Lateralidad / Sensibilidad", placeholder: "Ej. Fuerza 5/5 sin déficit focal ni asimetría" },
        { id: "marcha", label: "ROT / Coordinación y Marcha", placeholder: "Ej. ROT 2+/4, dedo-nariz normal, Romberg (-)" }
      ]
    },
    psiquiatria: {
      title: "Evaluación de Salud Mental",
      fields: [
        { id: "animo", label: "Estado de ánimo / Afecto", placeholder: "Ej. Eutímico / Ansioso congruente" },
        { id: "sueno", label: "Sueño y Apetito", placeholder: "Ej. Insomnio de conciliación / Apetito conservado" },
        { id: "riesgo", label: "Evaluación de riesgo", placeholder: "Ej. Niega ideación autolítica o heterolítica" },
        { id: "apoyo", label: "Red de apoyo / Psicoterapia", placeholder: "Ej. Buena red familiar, asiste a terapia semanal", inherit: true }
      ]
    },
    fisiatria: {
      title: "Evaluación Funcional y Rehabilitación",
      fields: [
        { id: "rom", label: "Arcos de movilidad (ROM)", placeholder: "Ej. Flexión hombro 160°, abducción 150°" },
        { id: "func", label: "Nivel funcional / Marcha", placeholder: "Ej. Independiente en AVD, marcha sin ayudas" },
        { id: "sesiones", label: "Sesiones completadas / Tolerancia", placeholder: "Ej. 10/15 sesiones con mejoría progresiva" },
        { id: "ortesis", label: "Órtesis / Ayudas técnicas", placeholder: "Ej. Ninguna / Plantillas / Faja lumbar" }
      ]
    },
    nutricion: {
      title: "Evaluación Nutricional y Composición Corporal",
      fields: [
        { id: "cintura", label: "Circunferencia abdominal (cm)", placeholder: "Ej. 88 cm" },
        { id: "grasa", label: "% Grasa / Masa muscular", placeholder: "Ej. 26% grasa | 31 kg masa muscular" },
        { id: "agua", label: "Ingesta hídrica diaria", placeholder: "Ej. 2.0 L/día" },
        { id: "actfis", label: "Actividad física semanal", placeholder: "Ej. Caminata 4x/semana (40 min)" }
      ]
    },
    general: {
      title: "Revisión Clínica Complementaria",
      fields: [
        { id: "sistemas", label: "Revisión por aparatos y sistemas", placeholder: "Ej. Niega fiebre, disnea, dolor torácico o síntomas urinarios" },
        { id: "preventivo", label: "Tamizaje / Vacunas / Prevención", placeholder: "Ej. Vacunas al día, último chequeo anual normal", inherit: true }
      ]
    },
    otra: {
      title: "Evaluación de Especialidad",
      fields: [
        { id: "espec1", label: "Hallazgos específicos del área", placeholder: "Datos objetivos relevantes de tu especialidad..." },
        { id: "espec2", label: "Parámetros de seguimiento", placeholder: "Mediciones o controles previos..." }
      ]
    }
  };

  function getActiveSpecKey(ws) {
    const k = (ws && ws.profile && ws.profile.specialtyKey) || "general";
    return SPECIALTY_FIELDS[k] ? k : "general";
  }

  // ==================== 2. ESTILOS CSS ====================
  function injectPhase2Styles() {
    if (document.getElementById("mod-he-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-he-styles";
    style.textContent = `
      .he-spec-fieldset {
        border: 1px solid #cbd5e1;
        border-left: 4px solid var(--doc-primary);
        background: #f8fafc;
        border-radius: var(--radius-sm);
        padding: 0.9rem 1rem 0.3rem;
        margin-bottom: 1rem;
      }
      .he-spec-fieldset legend {
        font-size: 0.81rem;
        font-weight: 700;
        color: var(--doc-primary);
        padding: 0 0.5rem;
      }
      .he-field-full { grid-column: 1 / -1; }
      .he-timeline-spec-box {
        background: #f0f5fb;
        border: 1px solid #d5e2f2;
        border-left: 3.5px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.65rem 0.85rem;
        margin: 0.65rem 0;
        font-size: 0.84rem;
      }
      .he-timeline-spec-title {
        font-size: 0.76rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: var(--doc-primary);
        margin-bottom: 4px;
      }
      .he-voice-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.18rem 0.55rem;
        border-radius: 99px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: var(--doc-primary);
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.14s ease;
      }
      .he-voice-btn:hover { border-color: var(--doc-primary); background: var(--doc-primary-soft); }
      .he-voice-btn.is-listening {
        background: #dc2626;
        border-color: #dc2626;
        color: #ffffff;
        animation: hePulseMic 1.2s infinite;
      }
      @keyframes hePulseMic {
        0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.45); }
        50% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0); }
      }
      .he-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.32rem;
      }
      .he-label-row label { margin-bottom: 0 !important; }
    `;
    document.head.appendChild(style);
  }

  // ==================== 3. INYECCIÓN DE CAMPOS AMPLIADOS EN HISTORIA ====================
  function mountExtendedVitalsAndAntecedents() {
    const vitalsFs = document.querySelector("#clinical-record-form .vitals-fieldset");
    if (vitalsFs && !document.getElementById("he-vitals-row-2")) {
      const row2 = document.createElement("div");
      row2.id = "he-vitals-row-2";
      row2.className = "form-row cols-5";
      row2.innerHTML = `
        <div class="form-group">
          <label for="rec-temp">Temp (°C)</label>
          <input type="number" step="0.1" id="rec-temp" placeholder="36.6" />
        </div>
        <div class="form-group">
          <label for="rec-fr">FR (rpm)</label>
          <input type="number" id="rec-fr" placeholder="16" />
        </div>
        <div class="form-group">
          <label for="rec-spo2">SatO₂ (%)</label>
          <input type="number" min="50" max="100" id="rec-spo2" placeholder="98" />
        </div>
        <div class="form-group">
          <label for="rec-gluc">Glucemia (mg/dL)</label>
          <input type="number" id="rec-gluc" placeholder="95" />
        </div>
        <div class="form-group">
          <label for="rec-eva">Dolor EVA (0–10)</label>
          <input type="number" min="0" max="10" id="rec-eva" placeholder="0–10" />
        </div>
      `;
      vitalsFs.appendChild(row2);
    }

    const antFs = document.querySelector("#clinical-record-form .antecedentes-fieldset");
    if (antFs && !document.getElementById("he-ant-extra-wrap")) {
      const extraWrap = document.createElement("div");
      extraWrap.id = "he-ant-extra-wrap";
      extraWrap.className = "form-row cols-2";
      extraWrap.innerHTML = `
        <div class="form-group" style="margin-bottom:0.2rem;">
          <label for="rec-ant-fam">A. Heredofamiliares (opcional):</label>
          <textarea id="rec-ant-fam" rows="2" placeholder="Ej. HTA materna, DM2 paterna / Negados."></textarea>
        </div>
        <div class="form-group" style="margin-bottom:0.2rem;">
          <label for="rec-ant-hab">Medicación Habitual y Hábitos (opcional):</label>
          <textarea id="rec-ant-hab" rows="2" placeholder="Ej. Losartán 50 mg/d. No tabaquismo."></textarea>
        </div>
      `;
      antFs.appendChild(extraWrap);
    }
  }

  function calcObstetricFromFUM(fumISO) {
    if (!fumISO || !/^\d{4}-\d{2}-\d{2}$/.test(fumISO)) return "";
    const parts = fumISO.split("-").map(Number);
    const fumDate = new Date(parts[0], parts[1] - 1, parts[2]);
    if (isNaN(fumDate.getTime())) return "";
    const refDateStr = (document.getElementById("rec-date") && document.getElementById("rec-date").value) || "";
    const refDate = refDateStr && /^\d{4}-\d{2}-\d{2}$/.test(refDateStr)
      ? new Date(Number(refDateStr.slice(0, 4)), Number(refDateStr.slice(5, 7)) - 1, Number(refDateStr.slice(8, 10)))
      : new Date();

    const diffDays = Math.floor((refDate - fumDate) / 86400000);
    if (diffDays < 0 || diffDays > 315) return "";
    const weeks = Math.floor(diffDays / 7);
    const days = diffDays % 7;

    const fpp = new Date(fumDate.getTime() + 280 * 86400000);
    const fppISO = `${fpp.getFullYear()}-${String(fpp.getMonth() + 1).padStart(2, "0")}-${String(fpp.getDate()).padStart(2, "0")}`;
    return `${weeks} sem + ${days} d | FPP: ${Templates.formatDateDisplay(fppISO)}`;
  }

  function renderSpecialtyClinicalBlock(ws, prevRec) {
    const form = document.getElementById("clinical-record-form");
    const antFs = form && form.querySelector(".antecedentes-fieldset");
    if (!form || !antFs || !ws) return;

    const specKey = getActiveSpecKey(ws);
    const def = SPECIALTY_FIELDS[specKey] || SPECIALTY_FIELDS.general;

    let fs = document.getElementById("he-specialty-fieldset");
    if (!fs) {
      fs = document.createElement("fieldset");
      fs.id = "he-specialty-fieldset";
      fs.className = "he-spec-fieldset";
      antFs.parentElement.insertBefore(fs, antFs.nextSibling);
    }

    fs.dataset.specKey = specKey;
    fs.innerHTML = `
      <legend>🩺 ${API.escapeHtml(def.title)} (opcional — solo aparece en el informe lo que llenes)</legend>
      <div class="form-row cols-2">
        ${def.fields
          .map((f) => {
            const inputId = `he-sf-${f.id}`;
            const typeAttr = f.type === "date" ? "date" : "text";
            const roAttr = f.readonly ? 'readonly style="background:#eef2f6;font-weight:600;color:var(--doc-primary);"' : "";
            return `
              <div class="form-group ${f.full ? "he-field-full" : ""}">
                <label for="${inputId}">${API.escapeHtml(f.label)}</label>
                <input type="${typeAttr}" id="${inputId}" data-he-field="${API.escapeHtml(f.id)}" placeholder="${API.escapeHtml(f.placeholder || "")}" ${roAttr} />
              </div>`;
          })
          .join("")}
      </div>
    `;

    // Heredar campos persistentes de la consulta anterior si corresponde
    if (prevRec && prevRec.specialtyClinical && prevRec.specialtyClinical.specKey === specKey) {
      const prevVals = prevRec.specialtyClinical.values || {};
      def.fields.forEach((f) => {
        if (f.inherit && prevVals[f.id]) {
          const el = document.getElementById(`he-sf-${f.id}`);
          if (el) el.value = prevVals[f.id];
        }
      });
    }

    // Cálculo automático de Edad Gestacional + FPP en Gineco-Obstetricia
    if (def.isObstetric) {
      const fumEl = document.getElementById("he-sf-fum");
      const outEl = document.getElementById("he-sf-eg_fpp");
      const recDateEl = document.getElementById("rec-date");
      const recalc = () => {
        if (fumEl && outEl) outEl.value = calcObstetricFromFUM(fumEl.value);
      };
      if (fumEl) fumEl.addEventListener("input", recalc);
      if (fumEl) fumEl.addEventListener("change", recalc);
      if (recDateEl && !recDateEl.dataset.heObHooked) {
        recDateEl.dataset.heObHooked = "1";
        recDateEl.addEventListener("change", () => {
          const f2 = document.getElementById("he-sf-fum");
          const o2 = document.getElementById("he-sf-eg_fpp");
          if (f2 && o2) o2.value = calcObstetricFromFUM(f2.value);
        });
      }
      recalc();
    }
  }

  // ==================== 4. HOOKS DE EDITOR, GUARDADO, TIMELINE E INFORME ====================
  function handleEditorOpen(prevRec) {
    const ws = API.getWorkspace();
    mountExtendedVitalsAndAntecedents();
    renderSpecialtyClinicalBlock(ws, prevRec);

    ["rec-temp", "rec-fr", "rec-spo2", "rec-gluc", "rec-eva"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });

    const famEl = document.getElementById("rec-ant-fam");
    const habEl = document.getElementById("rec-ant-hab");
    if (famEl) famEl.value = prevRec && prevRec.antFamiliares ? prevRec.antFamiliares : "";
    if (habEl) habEl.value = prevRec && prevRec.antHabitos ? prevRec.antHabitos : "";

    // Ampliar el botón "Traer datos de consulta anterior para editar" para clonar también los campos extendidos y de especialidad
    const cloneBtn = document.getElementById("btn-clone-prev-full");
    if (cloneBtn && prevRec) {
      const origOnClick = cloneBtn.onclick;
      cloneBtn.onclick = () => {
        if (typeof origOnClick === "function") origOnClick();
        const pv = prevRec.vitals || {};
        const setVal = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.value = v; };
        setVal("rec-ta", pv.ta || "");
        setVal("rec-fc", pv.fc || "");
        setVal("rec-weight", pv.weight || "");
        setVal("rec-height", pv.height || "");
        setVal("rec-imc", pv.imc || "");
        setVal("rec-temp", pv.temp || "");
        setVal("rec-fr", pv.fr || "");
        setVal("rec-spo2", pv.spo2 || "");
        setVal("rec-gluc", pv.gluc || "");
        setVal("rec-eva", pv.eva || "");
        setVal("rec-ant-fam", prevRec.antFamiliares || "");
        setVal("rec-ant-hab", prevRec.antHabitos || "");
        if (prevRec.specialtyClinical && prevRec.specialtyClinical.values) {
          Object.entries(prevRec.specialtyClinical.values).forEach(([fid, fval]) => {
            setVal(`he-sf-${fid}`, fval);
          });
          const fumEl = document.getElementById("he-sf-fum");
          const outEl = document.getElementById("he-sf-eg_fpp");
          if (fumEl && outEl && fumEl.value) outEl.value = calcObstetricFromFUM(fumEl.value);
        }
      };
    }
  }

  function handleBeforeSave(newRecord) {
    const ws = API.getWorkspace();
    if (!newRecord) return;
    newRecord.vitals = newRecord.vitals || {};
    const valOf = (id) => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : "";
    };

    newRecord.vitals.temp = valOf("rec-temp");
    newRecord.vitals.fr = valOf("rec-fr");
    newRecord.vitals.spo2 = valOf("rec-spo2");
    newRecord.vitals.gluc = valOf("rec-gluc");
    newRecord.vitals.eva = valOf("rec-eva");

    const antFam = valOf("rec-ant-fam");
    const antHab = valOf("rec-ant-hab");
    if (antFam) newRecord.antFamiliares = antFam;
    if (antHab) newRecord.antHabitos = antHab;

    const specKey = getActiveSpecKey(ws);
    const def = SPECIALTY_FIELDS[specKey];
    if (def) {
      const filledFields = [];
      const valuesMap = {};
      def.fields.forEach((f) => {
        const v = valOf(`he-sf-${f.id}`);
        if (v) {
          valuesMap[f.id] = v;
          const displayVal = f.type === "date" ? Templates.formatDateDisplay(v) : v;
          filledFields.push({ label: f.label, value: displayVal });
        }
      });
      if (filledFields.length) {
        newRecord.specialtyClinical = {
          specKey,
          title: def.title,
          fields: filledFields,
          values: valuesMap
        };
      }
    }
  }

  function patchReportAndSheetForExtendedFields() {
    if (Templates._phase2ReportPatched) return;
    Templates._phase2ReportPatched = true;

    const origBuild = Templates.buildReportTextFromRecord;
    Templates.buildReportTextFromRecord = function (record, profile) {
      let text = origBuild(record, profile);
      if (!record) return text;

      // 1. Insertar antecedentes ampliados dentro de Antecedentes
      const extraAntLines = [];
      if (record.antFamiliares) extraAntLines.push(`A. Heredofamiliares: ${record.antFamiliares}`);
      if (record.antHabitos) extraAntLines.push(`Medicación habitual / Hábitos: ${record.antHabitos}`);
      if (extraAntLines.length) {
        text = text.replace(
          /(A\. Quirúrgicos:[^\n]*)/,
          `$1\n${extraAntLines.join("\n")}`
        );
      }

      // 2. Insertar signos vitales ampliados
      const v = record.vitals || {};
      const extraV = [];
      if (v.temp) extraV.push(`Temp: ${v.temp} °C`);
      if (v.fr) extraV.push(`FR: ${v.fr} rpm`);
      if (v.spo2) extraV.push(`SatO₂: ${v.spo2}%`);
      if (v.gluc) extraV.push(`Glucemia: ${v.gluc} mg/dL`);
      if (v.eva !== "" && v.eva != null) extraV.push(`Dolor EVA: ${v.eva}/10`);

      if (extraV.length) {
        if (text.includes("\nSignos vitales:\n")) {
          text = text.replace(/(\nSignos vitales:\n[^\n]*)/, `$1 | ${extraV.join(" | ")}`);
        } else {
          text = text.replace(/\nExamen físico:/, `\nSignos vitales:\n${extraV.join(" | ")}\n\nExamen físico:`);
        }
      }

      // 3. Insertar bloque clínico de la especialidad antes de Examen físico
      const sc = record.specialtyClinical;
      if (sc && Array.isArray(sc.fields) && sc.fields.length) {
        const scLines = sc.fields.map((f) => `- ${f.label}: ${f.value}`).join("\n");
        const scBlock = `\n${sc.title}:\n${scLines}\n`;
        text = text.replace(/\nExamen físico:/, `${scBlock}\nExamen físico:`);
      }

      return text;
    };

    // Resaltar los nuevos encabezados en negrita al imprimir / previsualizar
    const origRenderSheet = Templates.renderSheetHTML;
    Templates.renderSheetHTML = function (docData, profile) {
      let html = origRenderSheet(docData, profile);
      const extraHeadings = [
        "A. Heredofamiliares:",
        "Medicación habitual / Hábitos:",
        ...Object.values(SPECIALTY_FIELDS).map((d) => `${d.title}:`)
      ];
      extraHeadings.forEach((h) => {
        const esc = h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        html = html.replace(new RegExp(`(^|\\n|>)(${esc})`, "g"), "$1<strong>$2</strong>");
      });
      return html;
    };
  }

  function enrichTimelineCards(container, pat, records) {
    if (!container || !Array.isArray(records)) return;
    records.forEach((rec) => {
      const btn = container.querySelector(`[data-evo-from="${rec.id}"]`);
      const card = btn ? btn.closest(".record-card") : null;
      if (!card) return;

      // 1. Signos vitales ampliados en la tarjeta
      const v = rec.vitals || {};
      const extraVHtml = [];
      if (v.temp) extraVHtml.push(`<strong>Temp:</strong> ${API.escapeHtml(v.temp)} °C`);
      if (v.fr) extraVHtml.push(`<strong>FR:</strong> ${API.escapeHtml(v.fr)} rpm`);
      if (v.spo2) extraVHtml.push(`<strong>SatO₂:</strong> ${API.escapeHtml(v.spo2)}%`);
      if (v.gluc) extraVHtml.push(`<strong>Gluc:</strong> ${API.escapeHtml(v.gluc)} mg/dL`);
      if (v.eva !== "" && v.eva != null) extraVHtml.push(`<strong>EVA:</strong> ${API.escapeHtml(v.eva)}/10`);

      if (extraVHtml.length) {
        let vBar = card.querySelector(".record-vitals-bar");
        if (!vBar) {
          vBar = document.createElement("div");
          vBar.className = "record-vitals-bar";
          const hdr = card.querySelector(".record-card-header");
          if (hdr && hdr.nextSibling) card.insertBefore(vBar, hdr.nextSibling);
          else card.appendChild(vBar);
          vBar.innerHTML = extraVHtml.join("<span>•</span>");
        } else if (!vBar.dataset.heEnriched) {
          vBar.dataset.heEnriched = "1";
          vBar.innerHTML += "<span>•</span>" + extraVHtml.join("<span>•</span>");
        }
      }

      // 2. Antecedentes ampliados
      const antBox = card.querySelector(".record-antecedentes-grid");
      if (antBox && !antBox.dataset.heEnriched) {
        antBox.dataset.heEnriched = "1";
        if (rec.antFamiliares) {
          const d1 = document.createElement("div");
          d1.innerHTML = `<strong>A. Heredofamiliares:</strong> ${API.escapeHtml(rec.antFamiliares)}`;
          antBox.appendChild(d1);
        }
        if (rec.antHabitos) {
          const d2 = document.createElement("div");
          d2.innerHTML = `<strong>Medicación / Hábitos:</strong> ${API.escapeHtml(rec.antHabitos)}`;
          antBox.appendChild(d2);
        }
      }

      // 3. Bloque clínico de especialidad
      const sc = rec.specialtyClinical;
      if (sc && Array.isArray(sc.fields) && sc.fields.length && !card.querySelector(".he-timeline-spec-box")) {
        const box = document.createElement("div");
        box.className = "he-timeline-spec-box";
        box.innerHTML = `
          <div class="he-timeline-spec-title">🩺 ${API.escapeHtml(sc.title || "Evaluación de Especialidad")}</div>
          ${sc.fields.map((f) => `<div><strong>${API.escapeHtml(f.label)}:</strong> ${API.escapeHtml(f.value)}</div>`).join("")}
        `;
        if (antBox && antBox.nextSibling) card.insertBefore(box, antBox.nextSibling);
        else card.appendChild(box);
      }
    });
  }

  // ==================== 5. DICTADO POR VOZ EN ESPAÑOL (WEB SPEECH API) ====================
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let activeRecognition = null;
  let activeVoiceBtn = null;

  function stopVoiceDictation() {
    if (activeRecognition) {
      try { activeRecognition.stop(); } catch (e) {}
      activeRecognition = null;
    }
    if (activeVoiceBtn) {
      activeVoiceBtn.classList.remove("is-listening");
      activeVoiceBtn.textContent = "🎙️ Dictar";
      activeVoiceBtn = null;
    }
  }

  function startVoiceDictationFor(targetId, btnEl) {
    if (!SpeechRec) {
      API.showToast("Tu navegador no soporta dictado por voz nativo. Usa Google Chrome o Microsoft Edge.");
      return;
    }
    if (activeVoiceBtn === btnEl) {
      stopVoiceDictation();
      return;
    }
    stopVoiceDictation();

    const target = document.getElementById(targetId);
    if (!target) return;

    const rec = new SpeechRec();
    rec.lang = "es-DO";
    rec.continuous = true;
    rec.interimResults = false;

    activeRecognition = rec;
    activeVoiceBtn = btnEl;
    btnEl.classList.add("is-listening");
    btnEl.textContent = "⏹️ Detener";

    rec.onresult = (event) => {
      let spoken = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal && event.results[i][0]) {
          spoken += event.results[i][0].transcript;
        }
      }
      const clean = spoken.trim();
      if (!clean) return;
      const sep = target.value.trim() ? (target.tagName === "TEXTAREA" ? " " : " ") : "";
      target.value = target.value.trim() ? `${target.value.trim()}${sep}${clean}` : clean;
      target.dispatchEvent(new Event("input", { bubbles: true }));
    };

    rec.onerror = (ev) => {
      if (ev.error === "not-allowed") {
        API.showToast("Permiso de micrófono denegado. Habilítalo en la barra del navegador.");
      } else if (ev.error !== "aborted" && ev.error !== "no-speech") {
        API.showToast("Dictado finalizado (" + ev.error + ").");
      }
      stopVoiceDictation();
    };

    rec.onend = () => {
      if (activeVoiceBtn === btnEl) stopVoiceDictation();
    };

    try {
      rec.start();
      API.showToast("🎙️ Escuchando en español... Habla con claridad y pulsa Detener al terminar.");
    } catch (e) {
      stopVoiceDictation();
      API.showToast("No se pudo iniciar el micrófono.");
    }
  }

  function attachVoiceButtonToField(fieldId) {
    const field = document.getElementById(fieldId);
    if (!field || field.dataset.heVoiceReady) return;
    field.dataset.heVoiceReady = "1";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "he-voice-btn";
    btn.title = "Dictar por voz en español";
    btn.textContent = "🎙️ Dictar";
    btn.addEventListener("click", () => startVoiceDictationFor(fieldId, btn));

    const parent = field.parentElement;
    if (!parent) return;

    const existingTools = parent.querySelector(".label-with-tools");
    if (existingTools) {
      existingTools.appendChild(btn);
      return;
    }

    const lbl = parent.querySelector(`label[for="${fieldId}"]`);
    if (lbl) {
      const row = document.createElement("div");
      row.className = "he-label-row";
      parent.insertBefore(row, lbl);
      row.appendChild(lbl);
      row.appendChild(btn);
    }
  }

  function mountAllVoiceButtons() {
    ["rec-motive", "rec-illness", "rec-exam", "rec-diagnosis", "rec-plan", "doc-body-text"].forEach(attachVoiceButtonToField);
  }

  // ==================== 6. ARRANCADO ====================
  patchReportAndSheetForExtendedFields();

  if (typeof API.onRecordEditorOpen === "function") {
    API.onRecordEditorOpen(handleEditorOpen);
  }
  if (typeof API.onRecordBeforeSave === "function") {
    API.onRecordBeforeSave(handleBeforeSave);
  }
  API.onTimelineRender(enrichTimelineCards);

  API.onAppLaunch(function (ws) {
    injectPhase2Styles();
    mountExtendedVitalsAndAntecedents();
    renderSpecialtyClinicalBlock(ws, null);
    mountAllVoiceButtons();

    // Si el médico cambia de especialidad en Mi Perfil o Onboarding, actualizar el bloque clínico en caliente
    const settingsForm = document.getElementById("settings-form");
    if (settingsForm && !settingsForm.dataset.heSpecHooked) {
      settingsForm.dataset.heSpecHooked = "1";
      settingsForm.addEventListener("submit", () => {
        setTimeout(() => renderSpecialtyClinicalBlock(API.getWorkspace(), null), 50);
      });
    }

    if (!document.body.dataset.heGlobalHooked) {
      document.body.dataset.heGlobalHooked = "1";
      window.addEventListener("meddesk:specialty-changed", () => {
        renderSpecialtyClinicalBlock(API.getWorkspace(), null);
      });
      document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
        btn.addEventListener("click", stopVoiceDictation);
      });
      const logoutBtn = document.getElementById("btn-logout");
      if (logoutBtn) logoutBtn.addEventListener("click", stopVoiceDictation);
    }
  });

  if (document.readyState !== "loading") injectPhase2Styles();
  else document.addEventListener("DOMContentLoaded", injectPhase2Styles);
})();
