// ============================================================================
// MÓDULO 1 — mod_documentos_clinicos.js (V1)
// Documentos Clínicos Oficiales con Membrete del Médico, Logo y Firma/Sello:
// - 09. Referencia Médica (Interconsulta a múltiples especialidades)
// - 10. Reposo Médico (cálculo automático de fechas + casillas)
// - 11. Historia Médica (impresión oficial directa)
// - 12. Hoja de Evolución (impresión oficial directa)
// - 13. Nota Operatoria / Procedimiento
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API, Templates, Storage } = window.MedDeskApp;

  const REF_SPECIALTIES = [
    "Cardiología (Evaluación Cardiovascular / Preoperatoria)",
    "Medicina Interna (Evaluación Preoperatoria / Integral)",
    "Anestesiología (Valoración Preanestésica)",
    "Fisiatría y Rehabilitación Física",
    "Neurocirugía",
    "Neurología",
    "Traumatología y Ortopedia",
    "Cirugía General",
    "Neumología",
    "Endocrinología / Metabolismo Óseo",
    "Reumatología",
    "Manejo del Dolor / Algología",
    "Pediatría",
    "Ginecología y Obstetricia",
    "Urología",
    "Otorrinolaringología",
    "Oftalmología",
    "Psicología / Psiquiatría",
    "Nutrición Clínica",
    "Medicina Ocupacional",
    "Odontología / Cirugía Maxilofacial",
    "Otra especialidad..."
  ];

  // Estado temporal de referencia para el banner superior
  let refSelectedSpecialty = REF_SPECIALTIES[0];
  let refCustomDoctor = "";

  function addDaysISO(isoDate, days) {
    if (!isoDate || !days) return "";
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Number(days));
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  }

  function buildReferralSummaryFromRecord(rec, pat, profile) {
    const diag = (rec && rec.diagnosis) ? rec.diagnosis : (document.getElementById("doc-diagnosis").value || "—");
    const motive = (rec && rec.motive) ? rec.motive : "Evaluación especializada";
    const illness = (rec && rec.illness) ? rec.illness : "";
    const antPat = (rec && rec.antPatologicos) ? rec.antPatologicos : "Negados.";
    const antAle = (rec && rec.antAlergicos) ? rec.antAlergicos : "Negados.";
    const antQui = (rec && rec.antQuirurgicos) ? rec.antQuirurgicos : "Negados.";

    const lines = [
      `Estimado(a) colega:`,
      ``,
      `Refiero a su consulta especializada al paciente para evaluación y manejo conjunto.`,
      ``,
      `Motivo de referencia:`,
      `Evaluación por ${refSelectedSpecialty} — ${motive}.`,
      ``,
      `Resumen clínico:`,
      illness || `Paciente evaluado(a) en nuestra consulta con impresión diagnóstica de ${diag}.`,
      ``,
      `Antecedentes:`,
      `A. Patológicos: ${antPat}`,
      `A. Alérgicos: ${antAle}`,
      `A. Quirúrgicos: ${antQui}`,
      ``,
      `Impresión Diagnóstica:`,
      diag,
      ``,
      `Agradeciendo de antemano su valiosa colaboración y concepto médico.`
    ];
    return lines.join("\n");
  }

  function buildOpNoteTemplate(rec, pat, profile) {
    const diag = (rec && rec.diagnosis) ? rec.diagnosis : "";
    const plan = (rec && rec.plan) ? rec.plan : "";
    const city = (rec && rec.city) ? rec.city : (profile.city || "");
    const dateStr = Templates.formatLongSpanishDate((rec && rec.date) || Storage.getTodayISO());
    const loc = city ? `${city}, ${dateStr}\n\n` : `${dateStr}\n\n`;

    return (
      loc +
      `Diagnóstico Preoperatorio:\n${diag || "—"}\n\n` +
      `Diagnóstico Postoperatorio:\n${diag || "—"}\n\n` +
      `Procedimiento Realizado:\n${(rec && rec.motive) || "—"}\n\n` +
      `Equipo Quirúrgico:\nCirujano: ${profile.doctorName || ""}\nAyudante(s): \nAnestesiólogo: \n\n` +
      `Anestesia:\nGeneral balanceada / Regional\n\n` +
      `Hallazgos:\n${(rec && rec.exam) || "—"}\n\n` +
      `Descripción Técnica:\n${(rec && rec.illness) || "Paciente en decúbito..., previa asepsia y antisepsia, colocación de campos estériles..."}\n\n` +
      `Complicaciones:\nNinguna.\n\n` +
      `Sangrado Estimado:\n___ mL.\n\n` +
      `Plan Postoperatorio:\n${plan || "- Cuidados postoperatorios habituales.\n- Analgesia y antibioticoterapia según indicaciones.\n- Control evolutivo."}`
    );
  }

  // ==================== 09. REFERENCIA MÉDICA ====================
  API.registerTemplate(
    "referencia",
    {
      num: "09",
      shortLabel: "Referencia",
      icon: "🔀",
      pillTitle: "REFERENCIA MÉDICA",
      secondField: "diagnosis",
      bodyLabel: "Motivo de referencia y resumen clínico",
      sectionHeading: "",
      isStructured: true,
      supportsHistoryImport: true,
      checks: {
        label: "Prioridad:",
        options: ["Rutina", "Preferente", "Urgente"]
      },
      extraRule: false,
      snippets: [
        {
          label: "Riesgo Preoperatorio",
          text: "Se solicita valoración preoperatoria integral y riesgo cardiovascular / anestésico para procedimiento quirúrgico programado."
        },
        {
          label: "Rehabilitación / Fisiatría",
          text: "Se refiere a Fisiatría y Rehabilitación Física para protocolo de fortalecimiento, control del dolor y reeducación postural."
        },
        {
          label: "Manejo Conjunto",
          text: "Se refiere para evaluación por su especialidad y recomendaciones terapéuticas conjuntas."
        }
      ],
      recordFormatter(rec, pat, profile) {
        return buildReferralSummaryFromRecord(rec, pat, profile);
      },
      customBodyRenderer(docData, profile, helpers) {
        const target = refSelectedSpecialty || "Especialidad Médica";
        const toDoc = refCustomDoctor ? ` • <strong>Dirigido a:</strong> ${helpers.escapeHtml(refCustomDoctor)}` : "";
        const banner = `<div class="sheet-ref-banner"><strong>Especialidad / Área referida:</strong> ${helpers.escapeHtml(target)}${toDoc}</div>`;
        return banner + helpers.formatBodyWithBoldHeadings(docData.body, true);
      }
    },
    function renderReferralPanel(panel, ctx) {
      panel.innerHTML = `
        <span class="rx-builder-title">🔀 Configurar Referencia / Interconsulta</span>
        <div class="form-group" style="margin-bottom:0.5rem;">
          <label for="mod-ref-spec" style="font-size:0.76rem;">Especialidad / Área destino</label>
          <select id="mod-ref-spec">
            ${REF_SPECIALTIES.map((s) => `<option value="${s}" ${s === refSelectedSpecialty ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="form-group hidden" id="mod-ref-custom-spec-wrap" style="margin-bottom:0.5rem;">
          <input type="text" id="mod-ref-custom-spec" placeholder="Escribe la especialidad destino..." />
        </div>
        <div class="form-group" style="margin-bottom:0.55rem;">
          <input type="text" id="mod-ref-doctor" placeholder="Nombre del médico destino (opcional, ej. Dr. Pérez)" value="${refCustomDoctor.replace(/"/g, "&quot;")}" />
        </div>
        <button type="button" id="mod-btn-fill-ref" class="btn btn-sm btn-accent btn-block">⚡ Auto-llenar resumen desde última historia</button>
      `;

      const sel = document.getElementById("mod-ref-spec");
      const customWrap = document.getElementById("mod-ref-custom-spec-wrap");
      const customInp = document.getElementById("mod-ref-custom-spec");
      const docInp = document.getElementById("mod-ref-doctor");

      const updateBanner = () => {
        if (sel.value === "Otra especialidad...") {
          customWrap.classList.remove("hidden");
          refSelectedSpecialty = customInp.value.trim() || "Especialidad Médica";
        } else {
          customWrap.classList.add("hidden");
          refSelectedSpecialty = sel.value;
        }
        refCustomDoctor = docInp.value.trim();
        ctx.renderDocumentPreview();
      };

      sel.addEventListener("change", updateBanner);
      customInp.addEventListener("input", updateBanner);
      docInp.addEventListener("input", updateBanner);

      document.getElementById("mod-btn-fill-ref").addEventListener("click", () => {
        const pat = ctx.getSelectedPatient();
        const rec = pat ? ctx.getLatestRecord(pat) : null;
        const ws = ctx.getWorkspace();
        document.getElementById("doc-body-text").value = buildReferralSummaryFromRecord(rec, pat, ws.profile);
        ctx.renderDocumentPreview();
        ctx.showToast("Resumen clínico cargado en la referencia médica.");
      });
    }
  );

  // ==================== 10. REPOSO MÉDICO ====================
  API.registerTemplate(
    "reposo",
    {
      num: "10",
      shortLabel: "Reposo",
      icon: "🛌",
      pillTitle: "REPOSO MÉDICO",
      secondField: "cedula",
      bodyLabel: "Detalle de la licencia / reposo médico",
      sectionHeading: "",
      isStructured: false,
      checks: {
        label: "Tipo de reposo:",
        options: ["Reposo Absoluto", "Reposo Relativo", "Uso de Faja / Inmovilizador"]
      },
      extraRule: false,
      snippets: [
        {
          label: "Evitar esfuerzos",
          text: "Restricción estricta de carga de peso (> 5 kg), flexión repetitiva de tronco y actividad física de impacto durante el período indicado."
        }
      ]
    },
    function renderReposoPanel(panel, ctx) {
      const today = document.getElementById("doc-date").value || Storage.getTodayISO();
      panel.innerHTML = `
        <span class="rx-builder-title">🛌 Generador Rápido de Reposo Médico</span>
        <div class="form-row cols-2" style="gap:0.5rem; margin-bottom:0.5rem;">
          <div>
            <label style="font-size:0.75rem;">Días de reposo</label>
            <input type="number" id="mod-rep-days" min="1" max="180" value="7" />
          </div>
          <div>
            <label style="font-size:0.75rem;">Desde la fecha</label>
            <input type="date" id="mod-rep-start" value="${today}" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0.55rem;">
          <input type="text" id="mod-rep-dx" placeholder="Motivo / Diagnóstico del reposo (opcional)" value="${(document.getElementById("doc-diagnosis").value || "").replace(/"/g, "&quot;")}" />
        </div>
        <button type="button" id="mod-btn-build-reposo" class="btn btn-sm btn-accent btn-block">⚡ Redactar Reposo con Fechas</button>
      `;

      document.getElementById("mod-btn-build-reposo").addEventListener("click", () => {
        const days = Math.max(1, Number(document.getElementById("mod-rep-days").value) || 1);
        const startISO = document.getElementById("mod-rep-start").value || Storage.getTodayISO();
        const endISO = addDaysISO(startISO, days - 1);
        const returnISO = addDaysISO(startISO, days);
        const dx = document.getElementById("mod-rep-dx").value.trim() || document.getElementById("doc-diagnosis").value.trim();

        const dxPhrase = dx ? `, presentando diagnóstico de ${dx},` : "";
        const text =
          `Por medio de la presente hago constar que el/la paciente arriba identificado(a) fue evaluado(a) en nuestra consulta médica especializada${dxPhrase} por lo cual amerita reposo médico por un período de ${days} día${days === 1 ? "" : "s"}:\n\n` +
          `• Inicio del reposo: ${Templates.formatDateDisplay(startISO)}\n` +
          `• Culminación del reposo: ${Templates.formatDateDisplay(endISO)}\n` +
          `• Reincorporación sugerida (previa reevaluación): ${Templates.formatDateDisplay(returnISO)}\n\n` +
          `Se expide el presente documento a solicitud de la parte interesada para los fines laborales, académicos o legales correspondientes.`;

        document.getElementById("doc-body-text").value = text;
        ctx.renderDocumentPreview();
        ctx.showToast(`Reposo médico redactado por ${days} día(s).`);
      });
    }
  );

  // ==================== 11. HISTORIA MÉDICA OFICIAL IMPRIMIBLE ====================
  API.registerTemplate("historia", {
    num: "11",
    shortLabel: "Historia Méd.",
    icon: "📖",
    pillTitle: "HISTORIA MÉDICA",
    secondField: "cedula",
    bodyLabel: "Contenido oficial de la Historia Médica",
    sectionHeading: "",
    isStructured: true,
    supportsHistoryImport: true,
    autoFillRecord: true,
    checks: null,
    extraRule: false,
    snippets: []
  });

  // ==================== 12. HOJA DE EVOLUCIÓN OFICIAL IMPRIMIBLE ====================
  API.registerTemplate("evolucion", {
    num: "12",
    shortLabel: "Evolución",
    icon: "📈",
    pillTitle: "HOJA DE EVOLUCIÓN",
    secondField: "cedula",
    bodyLabel: "Contenido oficial de la Hoja de Evolución",
    sectionHeading: "",
    isStructured: true,
    supportsHistoryImport: true,
    autoFillRecord: true,
    checks: null,
    extraRule: false,
    snippets: []
  });

  // ==================== 13. NOTA OPERATORIA / PROCEDIMIENTO ====================
  API.registerTemplate("nota_operatoria", {
    num: "13",
    shortLabel: "Nota Operat.",
    icon: "🔪",
    pillTitle: "NOTA OPERATORIA",
    secondField: "cedula",
    bodyLabel: "Descripción quirúrgica / procedimiento",
    sectionHeading: "",
    isStructured: true,
    supportsHistoryImport: true,
    autoFillRecord: true,
    checks: null,
    extraRule: false,
    snippets: [
      {
        label: "Plantilla Quirúrgica Completa",
        text: "Diagnóstico Preoperatorio:\n\nDiagnóstico Postoperatorio:\n\nProcedimiento Realizado:\n\nEquipo Quirúrgico:\n\nAnestesia:\nGeneral balanceada\n\nHallazgos:\n\nDescripción Técnica:\n\nComplicaciones:\nNinguna.\n\nSangrado Estimado:\n___ mL.\n\nPlan Postoperatorio:\n"
      }
    ],
    recordFormatter(rec, pat, profile) {
      return buildOpNoteTemplate(rec, pat, profile);
    },
    defaultBodyBuilder(pat, rec, profile) {
      return buildOpNoteTemplate(rec, pat, profile);
    }
  });

  // ==================== MEJORA EN LÍNEA DE TIEMPO DEL PACIENTE ====================
  // Cada Historia Inicial, Hoja de Evolución o Nota de Procedimiento ahora permite imprimirse
  // directamente con SU PROPIO MEMBRETE OFICIAL (logo, datos, marca de agua, firma y sello)
  API.onTimelineRender(function (container, pat, records) {
    container.querySelectorAll("[data-print-record]").forEach((informeBtn) => {
      const recId = informeBtn.dataset.printRecord;
      const rec = records.find((r) => r.id === recId);
      if (!rec) return;

      let tplKey = "historia";
      let btnLabel = "🖨️ Imprimir Historia";
      if (rec.type === "Hoja de Evolución") {
        tplKey = "evolucion";
        btnLabel = "🖨️ Imprimir Evolución";
      } else if (rec.type === "Nota de Procedimiento") {
        tplKey = "nota_operatoria";
        btnLabel = "🖨️ Imprimir Nota Op.";
      }

      informeBtn.textContent = "📋 Informe Médico";

      const directBtn = document.createElement("button");
      directBtn.type = "button";
      directBtn.className = "btn btn-sm btn-accent";
      directBtn.textContent = btnLabel;
      directBtn.addEventListener("click", () => {
        API.openRecordInDocumentGenerator(pat, rec, true, tplKey);
      });

      informeBtn.parentNode.insertBefore(directBtn, informeBtn);
    });
  });
})();
