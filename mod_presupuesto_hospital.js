// ============================================================================
// MÓDULO 2 — mod_presupuesto_hospital.js (V1)
// Módulos Hospitalarios y Comerciales con Membrete Oficial del Médico:
// - 14. Orden de Hospitalización / Ingreso
// - 15. Presupuesto Médico / Quirúrgico (Tabla detallada, moneda y totales)
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API } = window.MedDeskApp;

  // Estado del constructor interactivo de presupuesto
  const budgetState = {
    currency: "RD$",
    validityDays: 15,
    items: [
      { desc: "Honorarios Médicos — Cirujano Principal", amount: 0 },
      { desc: "Honorarios — Ayudantía Quirúrgica", amount: 0 },
      { desc: "Honorarios — Anestesiología", amount: 0 }
    ]
  };

  function formatMoney(num, currency) {
    const n = Number(num) || 0;
    return `${currency} ${n.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  // ==================== 14. ORDEN DE HOSPITALIZACIÓN ====================
  API.registerTemplate("hospitalizacion", {
    num: "14",
    shortLabel: "Hospitalización",
    icon: "🏥",
    pillTitle: "ORDEN DE HOSPITALIZACIÓN",
    secondField: "diagnosis",
    bodyLabel: "Indicaciones médicas de ingreso hospitalario",
    sectionHeading: "Indicaciones de Ingreso:",
    isStructured: true,
    checks: {
      label: "Modalidad:",
      options: ["Ingreso Programado", "Urgencia", "Cirugía Ambulatoria"]
    },
    extraRule: false,
    snippets: [
      {
        label: "Protocolo Ingreso Quirúrgico",
        text: "1. Ingresar a cargo del servicio tratante.\n2. Dieta: Nada por vía oral (NPO) desde 8 horas antes del procedimiento.\n3. Hidratación parenteral: Solución Salina 0.9% 1000 mL EV a pasar en 8 horas.\n4. Profilaxis antibiótica preoperatoria según protocolo institucional (30 min previos a incisión).\n5. Verificación de consentimiento informado, laboratorios preoperatorios, reserva sanguínea y evaluación preanestésica.\n6. Control de signos vitales por turno y avisar eventualidades."
      },
      {
        label: "Control Dolor / Observación",
        text: "1. Ingresar a sala de hospitalización general.\n2. Dieta corriente según tolerancia.\n3. Acceso venoso periférico permeable.\n4. Analgesia endovenosa según esquema médico.\n5. Monitorización de signos vitales y estado neurovascular cada 4 horas."
      }
    ]
  });

  // ==================== 15. PRESUPUESTO MÉDICO / QUIRÚRGICO ====================
  API.registerTemplate(
    "presupuesto",
    {
      num: "15",
      shortLabel: "Presupuesto",
      icon: "💼",
      pillTitle: "PRESUPUESTO MÉDICO",
      secondField: "diagnosis",
      bodyLabel: "Observaciones / Condiciones adicionales (opcional)",
      sectionHeading: "",
      isStructured: true,
      checks: null,
      extraRule: false,
      snippets: [
        {
          label: "Nota estándar ARS / Privado",
          text: "Observaciones / Condiciones:\n- Los montos indicados corresponden exclusivamente a los conceptos detallados.\n- No incluye gastos de clínica, días adicionales de hospitalización ni estudios no especificados, salvo que se indiquen en la tabla.\n- Sujeto a confirmación de cobertura de seguro médico (ARS) si aplica."
        }
      ],
      customBodyRenderer(docData, profile, helpers) {
        const cur = budgetState.currency || "RD$";
        const rows = budgetState.items.filter((it) => (it.desc || "").trim() || Number(it.amount) > 0);
        let total = 0;

        const rowsHtml = rows.length
          ? rows
              .map((it, idx) => {
                const amt = Number(it.amount) || 0;
                total += amt;
                return `
                  <tr>
                    <td>${idx + 1}. ${helpers.escapeHtml(it.desc || "Concepto médico")}</td>
                    <td class="num">${helpers.escapeHtml(formatMoney(amt, cur))}</td>
                  </tr>`;
              })
              .join("")
          : `<tr><td colspan="2" style="text-align:center;color:#64748b;">Agrega conceptos en el panel izquierdo para construir el presupuesto.</td></tr>`;

        const tableHtml = `
          <table class="sheet-budget-table">
            <thead>
              <tr>
                <th>Concepto / Procedimiento</th>
                <th class="num">Monto Estimado</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="total-row">
                <td>TOTAL ESTIMADO</td>
                <td class="num">${helpers.escapeHtml(formatMoney(total, cur))}</td>
              </tr>
            </tbody>
          </table>
          <div style="font-size:0.8rem; color:#475569; margin-bottom:10px;">
            <strong>Vigencia de este presupuesto:</strong> ${budgetState.validityDays} días calendario a partir de la fecha de emisión.
          </div>
        `;

        const extraNotes = docData.body
          ? `<div style="margin-top:6px;">${helpers.formatBodyWithBoldHeadings(docData.body, true)}</div>`
          : "";

        return tableHtml + extraNotes;
      }
    },
    function renderBudgetPanel(panel, ctx) {
      function draw() {
        const presets = [
          { lbl: "+ Cirujano", desc: "Honorarios Médicos — Cirujano Principal" },
          { lbl: "+ Ayudante", desc: "Honorarios — Primer Ayudante Quirúrgico" },
          { lbl: "+ Anestesia", desc: "Honorarios — Anestesiología" },
          { lbl: "+ Implantes", desc: "Material de Osteosíntesis / Implantes" },
          { lbl: "+ Neuromonitoreo", desc: "Neuromonitoreo Intraoperatorio (IONM)" },
          { lbl: "+ Consulta", desc: "Consulta Médica Especializada" }
        ];

        panel.innerHTML = `
          <span class="rx-builder-title">💼 Constructor de Presupuesto Médico / Quirúrgico</span>
          <div class="form-row cols-2" style="gap:0.5rem; margin-bottom:0.55rem;">
            <div>
              <label style="font-size:0.74rem;">Moneda</label>
              <select id="mod-bud-currency">
                <option value="RD$" ${budgetState.currency === "RD$" ? "selected" : ""}>RD$ (Pesos Dom.)</option>
                <option value="US$" ${budgetState.currency === "US$" ? "selected" : ""}>US$ (Dólares)</option>
                <option value="Bs." ${budgetState.currency === "Bs." ? "selected" : ""}>Bs. (Bolívares)</option>
              </select>
            </div>
            <div>
              <label style="font-size:0.74rem;">Vigencia (días)</label>
              <input type="number" id="mod-bud-validity" min="1" max="180" value="${budgetState.validityDays}" />
            </div>
          </div>

          <div class="doc-snippets-bar" style="margin-bottom:0.55rem;">
            ${presets.map((p, i) => `<button type="button" class="snippet-chip" data-bud-preset="${i}">${p.lbl}</button>`).join("")}
          </div>

          <div id="mod-bud-rows" style="display:flex; flex-direction:column; gap:0.4rem; margin-bottom:0.55rem;">
            ${budgetState.items
              .map(
                (it, i) => `
              <div style="display:grid; grid-template-columns: 1fr 105px 28px; gap:0.35rem; align-items:center;">
                <input type="text" data-bud-desc="${i}" placeholder="Concepto..." value="${String(it.desc || "").replace(/"/g, "&quot;")}" style="padding:0.42rem 0.55rem; font-size:0.8rem;" />
                <input type="number" step="0.01" data-bud-amt="${i}" placeholder="0.00" value="${it.amount || ""}" style="padding:0.42rem 0.5rem; font-size:0.8rem;" />
                <button type="button" class="btn btn-xs btn-danger-outline" data-bud-del="${i}" title="Quitar">✕</button>
              </div>`
              )
              .join("")}
          </div>

          <button type="button" id="mod-bud-add-row" class="btn btn-sm btn-outline btn-block">+ Agregar línea en blanco</button>
        `;

        document.getElementById("mod-bud-currency").addEventListener("change", (e) => {
          budgetState.currency = e.target.value;
          ctx.renderDocumentPreview();
        });

        document.getElementById("mod-bud-validity").addEventListener("input", (e) => {
          budgetState.validityDays = Math.max(1, Number(e.target.value) || 15);
          ctx.renderDocumentPreview();
        });

        panel.querySelectorAll("[data-bud-preset]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const p = presets[Number(btn.dataset.budPreset)];
            budgetState.items.push({ desc: p.desc, amount: 0 });
            draw();
            ctx.renderDocumentPreview();
          });
        });

        panel.querySelectorAll("[data-bud-desc]").forEach((inp) => {
          inp.addEventListener("input", () => {
            budgetState.items[Number(inp.dataset.budDesc)].desc = inp.value;
            ctx.renderDocumentPreview();
          });
        });

        panel.querySelectorAll("[data-bud-amt]").forEach((inp) => {
          inp.addEventListener("input", () => {
            budgetState.items[Number(inp.dataset.budAmt)].amount = parseFloat(inp.value) || 0;
            ctx.renderDocumentPreview();
          });
        });

        panel.querySelectorAll("[data-bud-del]").forEach((btn) => {
          btn.addEventListener("click", () => {
            budgetState.items.splice(Number(btn.dataset.budDel), 1);
            draw();
            ctx.renderDocumentPreview();
          });
        });

        document.getElementById("mod-bud-add-row").addEventListener("click", () => {
          budgetState.items.push({ desc: "", amount: 0 });
          draw();
          ctx.renderDocumentPreview();
        });
      }

      draw();
    }
  );
})();
