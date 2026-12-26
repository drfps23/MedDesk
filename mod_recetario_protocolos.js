// ============================================================================
// MÓDULO 4 — mod_recetario_protocolos.js (V1)
// Vademécum Personal, Medicamentos Favoritos y Paquetes de Consulta (Packs):
// - Nueva sección en menú lateral: "💊 Recetario y Protocolos"
// - Catálogo personal de medicamentos frecuentes (nombre, dosis, vía, pauta)
// - Paquetes reutilizables (Packs) para Medicamentos, Estudios y Plan Clínico
// - Inserción en 1 clic dentro de "Plantillas e Indicaciones" y en "Plan" de la Historia
// - Botón "⭐ Guardar en Favoritos" directo en el constructor de recetas
// - Sincronización automática con Google Drive dentro de workspace.formulary
// ============================================================================
(function () {
  if (!window.MedDeskApp || !window.MedDeskApp.API) return;

  const { API } = window.MedDeskApp;

  const MED_CATEGORIES = [
    "Analgésicos / AINEs",
    "Neuromoduladores",
    "Relajantes Musculares",
    "Corticoides",
    "Antibióticos",
    "Gastroprotectores",
    "Hueso / Suplementos",
    "Cardiometabólico",
    "Otros"
  ];

  const PACK_TARGETS = {
    medicamentos: "💊 Indicación de Medicamentos",
    rayosx: "🩻 Indicación de Rayos X",
    resonancia: "🧲 Indicación de Resonancia",
    tomografia: "🖥️ Indicación de Tomografía",
    laboratorio: "🧪 Indicación de Laboratorios",
    plan: "📋 Plan en Historia / Evolución"
  };

  let activeFormularyTab = "meds";
  let medSearchQuery = "";
  let medCategoryFilter = "all";
  let packTargetFilter = "all";
  let editingMedId = null;
  let editingPackId = null;

  function buildStarterFormulary(specialtyKey) {
    const isTrauma = specialtyKey === "traumatologia";

    const meds = isTrauma
      ? [
          {
            id: "med_s1",
            name: "Etoricoxib 90 mg (Comprimidos)",
            category: "Analgésicos / AINEs",
            dose: "Tomar 1 comprimido vía oral cada 24 horas después de comida",
            duration: "por 7 días",
            notes: ""
          },
          {
            id: "med_s2",
            name: "Pregabalina 75 mg (Cápsulas)",
            category: "Neuromoduladores",
            dose: "Tomar 1 cápsula vía oral en la noche (o c/12h según tolerancia)",
            duration: "por 30 días",
            notes: "Puede producir somnolencia leve inicial"
          },
          {
            id: "med_s3",
            name: "Ciclobenzaprina 10 mg (Comprimidos)",
            category: "Relajantes Musculares",
            dose: "Tomar 1 comprimido vía oral al acostarse",
            duration: "por 7 días",
            notes: ""
          },
          {
            id: "med_s4",
            name: "Paracetamol 500 mg + Tramadol 37.5 mg",
            category: "Analgésicos / AINEs",
            dose: "Tomar 1 comprimido vía oral cada 8 horas si dolor moderado/intenso",
            duration: "por 5 días",
            notes: ""
          },
          {
            id: "med_s5",
            name: "Esomeprazol 40 mg (Cápsulas)",
            category: "Gastroprotectores",
            dose: "Tomar 1 cápsula vía oral en ayunas (30 min antes del desayuno)",
            duration: "por 14 días",
            notes: "Protección gástrica"
          },
          {
            id: "med_s6",
            name: "Complejo B + Vitamina B12 (Comprimidos)",
            category: "Hueso / Suplementos",
            dose: "Tomar 1 comprimido vía oral cada 24 horas",
            duration: "por 30 días",
            notes: ""
          },
          {
            id: "med_s7",
            name: "Vitamina D3 2000 UI + Citrato de Calcio",
            category: "Hueso / Suplementos",
            dose: "Tomar 1 tableta vía oral con el almuerzo",
            duration: "por 3 meses",
            notes: ""
          },
          {
            id: "med_s8",
            name: "Cefadroxilo 500 mg (Cápsulas)",
            category: "Antibióticos",
            dose: "Tomar 1 cápsula vía oral cada 12 horas",
            duration: "por 7 días",
            notes: "Verificar alergias previas"
          }
        ]
      : [
          {
            id: "med_g1",
            name: "Paracetamol 500 mg (Comprimidos)",
            category: "Analgésicos / AINEs",
            dose: "Tomar 1 comprimido vía oral cada 6-8 horas si dolor o fiebre",
            duration: "por 5 días",
            notes: ""
          },
          {
            id: "med_g2",
            name: "Ibuprofeno 400 mg (Comprimidos)",
            category: "Analgésicos / AINEs",
            dose: "Tomar 1 comprimido vía oral cada 8 horas con alimentos",
            duration: "por 5 días",
            notes: ""
          },
          {
            id: "med_g3",
            name: "Omeprazol 20 mg (Cápsulas)",
            category: "Gastroprotectores",
            dose: "Tomar 1 cápsula vía oral en ayunas",
            duration: "por 14 días",
            notes: ""
          },
          {
            id: "med_g4",
            name: "Amoxicilina / Ác. Clavulánico 875/125 mg",
            category: "Antibióticos",
            dose: "Tomar 1 comprimido vía oral cada 12 horas",
            duration: "por 7 días",
            notes: "Verificar alergia a penicilinas"
          }
        ];

    const packs = isTrauma
      ? [
          {
            id: "pack_s1",
            name: "Pack Lumbalgia Mecánica Aguda",
            target: "medicamentos",
            content:
              "1. Etoricoxib 90 mg: Tomar 1 comprimido vía oral cada 24 horas después de comida — por 7 días.\n" +
              "2. Ciclobenzaprina 10 mg: Tomar 1 comprimido vía oral al acostarse — por 7 días.\n" +
              "3. Esomeprazol 40 mg: Tomar 1 cápsula vía oral en ayunas — por 10 días.\n\n" +
              "Medidas generales: Calor local 15 min c/12h, evitar cargas pesadas y mantener higiene postural."
          },
          {
            id: "pack_s2",
            name: "Pack Lumbociatalgia / Radiculopatía",
            target: "medicamentos",
            content:
              "1. Pregabalina 75 mg: Tomar 1 cápsula vía oral en la noche (luego c/12h según tolerancia) — por 30 días.\n" +
              "2. Etoricoxib 90 mg: Tomar 1 comprimido vía oral cada 24 horas después de comida — por 7 días.\n" +
              "3. Complejo B + Vitamina B12: Tomar 1 comprimido vía oral cada 24 horas — por 30 días.\n" +
              "4. Esomeprazol 40 mg: Tomar 1 cápsula vía oral en ayunas — por 14 días."
          },
          {
            id: "pack_s3",
            name: "Pack Postoperatorio Columna (Alta)",
            target: "medicamentos",
            content:
              "1. Paracetamol 500 mg + Tramadol 37.5 mg: Tomar 1 comprimido vía oral cada 8 horas — por 7 días.\n" +
              "2. Cefadroxilo 500 mg: Tomar 1 cápsula vía oral cada 12 horas — por 7 días.\n" +
              "3. Esomeprazol 40 mg: Tomar 1 cápsula vía oral en ayunas — por 14 días.\n\n" +
              "Cuidados de herida: Mantener limpia y seca, cura según indicación. Acudir a urgencias ante fiebre, secreción o pérdida de fuerza."
          },
          {
            id: "pack_s4",
            name: "Estudio Completo Deformidad / Escoliosis",
            target: "rayosx",
            content:
              "- Espinograma panorámico de columna vertebral completa (AP y Lateral) en bipedestación con inclusión de cabezas femorales y columna cervical.\n" +
              "- Radiografías dinámicas en inclinación lateral (Bending derecho e izquierdo) en decúbito supino."
          },
          {
            id: "pack_s5",
            name: "Protocolo Plan Preoperatorio Columna",
            target: "plan",
            content:
              "- Indicación de estudios de imágenes (Espinograma AP/Lat + RMN de columna).\n" +
              "- Laboratorios preoperatorios completos y tipificación sanguínea.\n" +
              "- Referencia a Cardiología / Medicina Interna y Anestesiología para evaluación preoperatoria.\n" +
              "- Reevaluación en consulta con resultados para programación quirúrgica."
          }
        ]
      : [
          {
            id: "pack_g1",
            name: "Pack Analgesia y Control Sintomático",
            target: "medicamentos",
            content:
              "1. Paracetamol 500 mg: Tomar 1 comprimido vía oral cada 8 horas si dolor o fiebre — por 5 días.\n" +
              "2. Hidratación oral abundante y reposo relativo."
          },
          {
            id: "pack_g2",
            name: "Perfil Control General Anual",
            target: "laboratorio",
            content:
              "- Hemograma completo\n- Glicemia en ayunas y HbA1c\n- Perfil lipídico completo\n- Urea, Creatinina y Ácido úrico\n- Transaminasas (TGO, TGP)\n- TSH\n- Examen general de orina"
          }
        ];

    return { meds, packs };
  }

  function ensureFormulary(ws) {
    if (!ws) return null;
    if (!ws.formulary || typeof ws.formulary !== "object") {
      const spec = (ws.profile && ws.profile.specialtyKey) || "general";
      ws.formulary = buildStarterFormulary(spec);
    }
    if (!Array.isArray(ws.formulary.meds)) ws.formulary.meds = [];
    if (!Array.isArray(ws.formulary.packs)) ws.formulary.packs = [];
    return ws.formulary;
  }

  function formatMedLine(med, nextNumber) {
    const details = [med.dose, med.duration].filter(Boolean).join(" — ");
    const notePart = med.notes ? ` (${med.notes})` : "";
    return `${nextNumber}. ${med.name}: ${details || "Según indicación médica"}.${notePart}`;
  }

  function insertTextIntoArea(textareaEl, textToInsert, replaceMode) {
    if (!textareaEl) return;
    if (replaceMode || !textareaEl.value.trim()) {
      textareaEl.value = textToInsert;
    } else {
      textareaEl.value = `${textareaEl.value.trim()}\n${textToInsert}`;
    }
    textareaEl.dispatchEvent(new Event("input", { bubbles: true }));
    textareaEl.focus();
  }

  function appendMedToDocBody(med) {
    const area = document.getElementById("doc-body-text");
    if (!area) return;
    const lines = area.value.trim() ? area.value.trim().split("\n") : [];
    const nextNum = lines.filter((l) => /^\d+\./.test(l.trim())).length + 1;
    insertTextIntoArea(area, formatMedLine(med, nextNum), false);
    API.showToast(`Agregado: ${med.name}`);
  }

  // ==================== ESTILOS LIGEROS DEL MÓDULO ====================
  function injectFormularyStyles() {
    if (document.getElementById("mod-formulary-styles")) return;
    const style = document.createElement("style");
    style.id = "mod-formulary-styles";
    style.textContent = `
      .rx-favs-widget {
        margin-top: 0.7rem;
        padding-top: 0.65rem;
        border-top: 1px dashed #cbd5e1;
      }
      .rx-favs-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
        margin-bottom: 0.45rem;
        flex-wrap: wrap;
      }
      .rx-favs-title {
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--doc-primary);
      }
      .rx-favs-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        max-height: 118px;
        overflow-y: auto;
        padding: 2px 0;
      }
      .pack-chip {
        background: var(--doc-accent-soft);
        color: var(--doc-primary);
        border: 1px solid var(--doc-accent);
        border-radius: 99px;
        padding: 0.22rem 0.65rem;
        font-size: 0.73rem;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
      }
      .pack-chip:hover {
        background: var(--doc-accent);
        color: #ffffff;
      }
      .formulary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 0.9rem;
      }
      .formulary-item-card {
        border: 1px solid var(--border-color);
        border-left: 3.5px solid var(--doc-primary);
        border-radius: var(--radius-sm);
        padding: 0.9rem;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 0.6rem;
      }
      .formulary-item-card.is-pack {
        border-left-color: var(--doc-accent);
      }
      .formulary-cat-tag {
        display: inline-block;
        font-size: 0.69rem;
        font-weight: 600;
        background: var(--bg-subtle);
        border: 1px solid var(--border-color);
        color: var(--text-muted);
        padding: 1px 7px;
        border-radius: 99px;
        margin-bottom: 4px;
      }
      .formulary-preview-pre {
        font-size: 0.79rem;
        color: var(--text-muted);
        background: var(--bg-subtle);
        border-radius: 5px;
        padding: 0.5rem 0.65rem;
        white-space: pre-line;
        max-height: 120px;
        overflow-y: auto;
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== MODALES CRUD (MEDICAMENTO Y PACK) ====================
  function ensureFormularyModals() {
    if (!document.getElementById("modal-med-fav")) {
      const m1 = document.createElement("div");
      m1.id = "modal-med-fav";
      m1.className = "modal-backdrop hidden";
      m1.innerHTML = `
        <div class="modal-box">
          <div class="modal-header">
            <h4 id="modal-med-fav-title">Nuevo Medicamento Favorito</h4>
            <button type="button" class="icon-btn" id="btn-close-med-fav">&times;</button>
          </div>
          <form id="med-fav-form" class="modal-body">
            <div class="form-group">
              <label for="mf-name">Medicamento, concentración y presentación *</label>
              <input type="text" id="mf-name" required placeholder="Ej. Pregabalina 75 mg (Cápsulas)" />
            </div>
            <div class="form-group">
              <label for="mf-category">Categoría</label>
              <select id="mf-category">
                ${MED_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
              </select>
            </div>
            <div class="form-row cols-2">
              <div class="form-group">
                <label for="mf-dose">Posología / Frecuencia *</label>
                <input type="text" id="mf-dose" required placeholder="Ej. Tomar 1 cáp vía oral c/12h" />
              </div>
              <div class="form-group">
                <label for="mf-duration">Duración</label>
                <input type="text" id="mf-duration" placeholder="Ej. por 15 días" />
              </div>
            </div>
            <div class="form-group">
              <label for="mf-notes">Nota o precaución (opcional)</label>
              <input type="text" id="mf-notes" placeholder="Ej. Tomar después de las comidas" />
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" id="btn-cancel-med-fav">Cancelar</button>
              <button type="submit" class="btn btn-primary">💾 Guardar Medicamento</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(m1);

      const closeM1 = () => API.closeModal("modal-med-fav");
      document.getElementById("btn-close-med-fav").addEventListener("click", closeM1);
      document.getElementById("btn-cancel-med-fav").addEventListener("click", closeM1);

      document.getElementById("med-fav-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const f = ensureFormulary(ws);
        const payload = {
          name: document.getElementById("mf-name").value.trim(),
          category: document.getElementById("mf-category").value,
          dose: document.getElementById("mf-dose").value.trim(),
          duration: document.getElementById("mf-duration").value.trim(),
          notes: document.getElementById("mf-notes").value.trim()
        };

        if (editingMedId) {
          const item = f.meds.find((x) => x.id === editingMedId);
          if (item) Object.assign(item, payload);
          API.showToast("Medicamento actualizado en tu vademécum.");
        } else {
          f.meds.unshift({ id: "med_" + Date.now(), ...payload });
          API.showToast("Medicamento guardado en tus favoritos.");
        }

        editingMedId = null;
        API.saveAndRefresh();
        closeM1();
        refreshAllInlineWidgets();
        const sec = document.getElementById("view-protocols");
        if (sec && sec.classList.contains("active")) renderProtocolsView(sec);
      });
    }

    if (!document.getElementById("modal-pack-fav")) {
      const m2 = document.createElement("div");
      m2.id = "modal-pack-fav";
      m2.className = "modal-backdrop hidden";
      m2.innerHTML = `
        <div class="modal-box">
          <div class="modal-header">
            <h4 id="modal-pack-fav-title">Nuevo Paquete de Consulta (Pack)</h4>
            <button type="button" class="icon-btn" id="btn-close-pack-fav">&times;</button>
          </div>
          <form id="pack-fav-form" class="modal-body">
            <div class="form-row cols-2">
              <div class="form-group">
                <label for="pf-name">Nombre del Paquete *</label>
                <input type="text" id="pf-name" required placeholder="Ej. Pack Lumbalgia Aguda" />
              </div>
              <div class="form-group">
                <label for="pf-target">Dónde se usará este Pack *</label>
                <select id="pf-target">
                  ${Object.entries(PACK_TARGETS)
                    .map(([k, lbl]) => `<option value="${k}">${lbl}</option>`)
                    .join("")}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label for="pf-content">Texto completo que se insertará en 1 clic *</label>
              <textarea id="pf-content" rows="8" required placeholder="1. Medicamento / estudio...&#10;2. ..."></textarea>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" id="btn-cancel-pack-fav">Cancelar</button>
              <button type="submit" class="btn btn-primary">💾 Guardar Paquete</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(m2);

      const closeM2 = () => API.closeModal("modal-pack-fav");
      document.getElementById("btn-close-pack-fav").addEventListener("click", closeM2);
      document.getElementById("btn-cancel-pack-fav").addEventListener("click", closeM2);

      document.getElementById("pack-fav-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const ws = API.getWorkspace();
        const f = ensureFormulary(ws);
        const payload = {
          name: document.getElementById("pf-name").value.trim(),
          target: document.getElementById("pf-target").value,
          content: document.getElementById("pf-content").value.trim()
        };

        if (editingPackId) {
          const item = f.packs.find((x) => x.id === editingPackId);
          if (item) Object.assign(item, payload);
          API.showToast("Paquete actualizado.");
        } else {
          f.packs.unshift({ id: "pack_" + Date.now(), ...payload });
          API.showToast("Paquete guardado en tus protocolos.");
        }

        editingPackId = null;
        API.saveAndRefresh();
        closeM2();
        refreshAllInlineWidgets();
        const sec = document.getElementById("view-protocols");
        if (sec && sec.classList.contains("active")) renderProtocolsView(sec);
      });
    }
  }

  function openMedModal(med) {
    ensureFormularyModals();
    document.getElementById("med-fav-form").reset();
    if (med) {
      editingMedId = med.id;
      document.getElementById("modal-med-fav-title").textContent = "Editar Medicamento Favorito";
      document.getElementById("mf-name").value = med.name || "";
      document.getElementById("mf-category").value = med.category || "Otros";
      document.getElementById("mf-dose").value = med.dose || "";
      document.getElementById("mf-duration").value = med.duration || "";
      document.getElementById("mf-notes").value = med.notes || "";
    } else {
      editingMedId = null;
      document.getElementById("modal-med-fav-title").textContent = "Nuevo Medicamento Favorito";
    }
    API.openModal("modal-med-fav");
  }

  function openPackModal(pack, defaultTarget) {
    ensureFormularyModals();
    document.getElementById("pack-fav-form").reset();
    if (pack) {
      editingPackId = pack.id;
      document.getElementById("modal-pack-fav-title").textContent = "Editar Paquete de Consulta";
      document.getElementById("pf-name").value = pack.name || "";
      document.getElementById("pf-target").value = pack.target || "medicamentos";
      document.getElementById("pf-content").value = pack.content || "";
    } else {
      editingPackId = null;
      document.getElementById("modal-pack-fav-title").textContent = "Nuevo Paquete de Consulta (Pack)";
      if (defaultTarget) document.getElementById("pf-target").value = defaultTarget;
    }
    API.openModal("modal-pack-fav");
  }

  // ==================== WIDGETS EN PLANTILLAS E HISTORIA CLÍNICA ====================
  function mountRxFavoritesWidget() {
    const rxBox = document.getElementById("rx-builder-box");
    const addBtn = document.getElementById("btn-add-rx-line");
    if (!rxBox || !addBtn) return;

    // Botón "⭐ Guardar en Favoritos" junto a "+ Añadir línea a la receta"
    if (!document.getElementById("btn-save-rx-to-favs")) {
      const saveFavBtn = document.createElement("button");
      saveFavBtn.type = "button";
      saveFavBtn.id = "btn-save-rx-to-favs";
      saveFavBtn.className = "btn btn-sm btn-outline btn-block";
      saveFavBtn.style.marginTop = "0.4rem";
      saveFavBtn.textContent = "⭐ Guardar este medicamento en mis Favoritos";
      saveFavBtn.addEventListener("click", () => {
        const name = (document.getElementById("rx-drug-name").value || "").trim();
        const dose = (document.getElementById("rx-drug-freq").value || "").trim();
        const duration = (document.getElementById("rx-drug-days").value || "").trim();
        if (!name) {
          API.showToast("Escribe primero el nombre del medicamento para guardarlo en favoritos.");
          return;
        }
        const ws = API.getWorkspace();
        const f = ensureFormulary(ws);
        f.meds.unshift({
          id: "med_" + Date.now(),
          name,
          category: "Otros",
          dose: dose || "Según indicación médica",
          duration,
          notes: ""
        });
        API.saveAndRefresh();
        refreshRxFavoritesWidget();
        API.showToast(`"${name}" agregado a tus Medicamentos Favoritos.`);
      });
      addBtn.parentNode.insertBefore(saveFavBtn, addBtn.nextSibling);
    }

    if (!document.getElementById("mod-rx-favs-widget")) {
      const w = document.createElement("div");
      w.id = "mod-rx-favs-widget";
      w.className = "rx-favs-widget";
      rxBox.appendChild(w);
    }
    refreshRxFavoritesWidget();
  }

  function refreshRxFavoritesWidget() {
    const w = document.getElementById("mod-rx-favs-widget");
    const ws = API.getWorkspace();
    if (!w || !ws) return;
    const f = ensureFormulary(ws);

    const prevQ = document.getElementById("mod-rx-quick-search")
      ? document.getElementById("mod-rx-quick-search").value
      : "";

    w.innerHTML = `
      <div class="rx-favs-header">
        <span class="rx-favs-title">⭐ Mis Medicamentos Favoritos (${f.meds.length})</span>
        <button type="button" id="btn-rx-manage-favs" class="btn btn-xs btn-outline">⚙️ Gestionar</button>
      </div>
      <input type="text" id="mod-rx-quick-search" placeholder="Filtrar favorito..." value="${API.escapeHtml(prevQ)}" style="padding:0.38rem 0.6rem; font-size:0.79rem; margin-bottom:0.45rem;" />
      <div id="mod-rx-favs-chips" class="rx-favs-list"></div>
    `;

    const drawChips = () => {
      const q = (document.getElementById("mod-rx-quick-search").value || "").trim().toLowerCase();
      const box = document.getElementById("mod-rx-favs-chips");
      const list = f.meds.filter((m) => !q || (m.name + " " + m.category).toLowerCase().includes(q));
      if (!list.length) {
        box.innerHTML = `<span class="help-text" style="margin:0;">Sin coincidencias.</span>`;
        return;
      }
      box.innerHTML = list
        .map(
          (m) =>
            `<button type="button" class="snippet-chip" data-pick-med="${m.id}" title="${API.escapeHtml(m.dose)} ${API.escapeHtml(m.duration)}">+ ${API.escapeHtml(m.name)}</button>`
        )
        .join("");

      box.querySelectorAll("[data-pick-med]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const med = f.meds.find((x) => x.id === btn.dataset.pickMed);
          if (med) appendMedToDocBody(med);
        });
      });
    };

    drawChips();
    document.getElementById("mod-rx-quick-search").addEventListener("input", drawChips);
    document.getElementById("btn-rx-manage-favs").addEventListener("click", () => API.navigateTo("protocols"));
  }

  // Widget de Paquetes (Packs) contextual en Plantillas e Indicaciones (aplica a Medicamentos, Rx, RMN, TAC, Labs)
  function refreshDocPacksWidget() {
    const ws = API.getWorkspace();
    const typeEl = document.getElementById("doc-type-select");
    const snippetsWrap = document.getElementById("doc-snippets-wrap");
    if (!ws || !typeEl || !snippetsWrap) return;

    const f = ensureFormulary(ws);
    const activeType = typeEl.value || "rayosx";

    let box = document.getElementById("mod-doc-packs-wrap");
    if (!box) {
      box = document.createElement("div");
      box.id = "mod-doc-packs-wrap";
      box.style.marginBottom = "0.7rem";
      snippetsWrap.parentNode.insertBefore(box, snippetsWrap);
    }

    const matchingPacks = f.packs.filter((p) => p.target === activeType);
    if (!matchingPacks.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    box.classList.remove("hidden");
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem;">
        <label style="font-size:0.76rem; font-weight:700; color:var(--doc-primary); margin:0;">📦 Mis Paquetes (1 clic):</label>
        <button type="button" id="btn-packs-quick-add" class="btn btn-xs btn-outline">+ Nuevo Pack</button>
      </div>
      <div class="doc-snippets-bar" style="margin-bottom:0;">
        ${matchingPacks.map((p) => `<button type="button" class="pack-chip" data-apply-pack="${p.id}">⚡ ${API.escapeHtml(p.name)}</button>`).join("")}
      </div>
    `;

    document.getElementById("btn-packs-quick-add").addEventListener("click", () => openPackModal(null, activeType));
    box.querySelectorAll("[data-apply-pack]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pack = matchingPacks.find((p) => p.id === btn.dataset.applyPack);
        if (!pack) return;
        const area = document.getElementById("doc-body-text");
        insertTextIntoArea(area, pack.content, false);
        API.showToast(`Paquete "${pack.name}" aplicado.`);
      });
    });
  }

  // Widget de Paquetes de Plan dentro del editor de Historia / Evolución
  function refreshPlanPacksWidget() {
    const ws = API.getWorkspace();
    const planArea = document.getElementById("rec-plan");
    if (!ws || !planArea) return;
    const f = ensureFormulary(ws);

    const planPacks = f.packs.filter((p) => p.target === "plan");
    let bar = document.getElementById("mod-plan-packs-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "mod-plan-packs-bar";
      bar.className = "quick-snippets";
      bar.style.marginBottom = "0.45rem";
      planArea.parentNode.insertBefore(bar, planArea);
    }

    if (!planPacks.length) {
      bar.innerHTML = "";
      return;
    }

    bar.innerHTML = planPacks
      .map((p) => `<button type="button" class="pack-chip" data-plan-pack="${p.id}">⚡ ${API.escapeHtml(p.name)}</button>`)
      .join("");

    bar.querySelectorAll("[data-plan-pack]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pack = planPacks.find((p) => p.id === btn.dataset.planPack);
        if (!pack) return;
        insertTextIntoArea(planArea, pack.content, false);
        API.showToast(`Protocolo "${pack.name}" insertado en el Plan.`);
      });
    });
  }

  function refreshAllInlineWidgets() {
    mountRxFavoritesWidget();
    refreshDocPacksWidget();
    refreshPlanPacksWidget();
  }

  // ==================== VISTA PRINCIPAL: RECETARIO Y PROTOCOLOS ====================
  function renderProtocolsView(sectionEl) {
    const ws = API.getWorkspace();
    const f = ensureFormulary(ws);
    if (!f || !sectionEl) return;

    const filteredMeds = f.meds.filter((m) => {
      if (medCategoryFilter !== "all" && m.category !== medCategoryFilter) return false;
      if (medSearchQuery) {
        const hay = `${m.name} ${m.category} ${m.dose} ${m.duration} ${m.notes}`.toLowerCase();
        if (!hay.includes(medSearchQuery.toLowerCase())) return false;
      }
      return true;
    });

    const filteredPacks = f.packs.filter((p) => packTargetFilter === "all" || p.target === packTargetFilter);

    sectionEl.innerHTML = `
      <div class="tabs-bar">
        <button type="button" class="tab-btn ${activeFormularyTab === "meds" ? "active" : ""}" data-form-tab="meds">
          💊 Mis Medicamentos Favoritos (${f.meds.length})
        </button>
        <button type="button" class="tab-btn ${activeFormularyTab === "packs" ? "active" : ""}" data-form-tab="packs">
          📦 Paquetes de Consulta / Packs (${f.packs.length})
        </button>
      </div>

      ${
        activeFormularyTab === "meds"
          ? `
        <div class="card">
          <div class="card-header wrap">
            <div>
              <h4>Vademécum Personal del Médico</h4>
              <p class="card-subtitle">Guarda tus medicamentos y dosis habituales para insertarlos en 1 clic al emitir recetas.</p>
            </div>
            <div class="toolbar-inline">
              <input type="text" id="prot-med-search" class="input-search" placeholder="Buscar medicamento..." value="${API.escapeHtml(medSearchQuery)}" />
              <select id="prot-med-cat" style="width:190px;">
                <option value="all" ${medCategoryFilter === "all" ? "selected" : ""}>Todas las categorías</option>
                ${MED_CATEGORIES.map((c) => `<option value="${c}" ${medCategoryFilter === c ? "selected" : ""}>${c}</option>`).join("")}
              </select>
              <button type="button" id="btn-prot-new-med" class="btn btn-primary btn-sm">+ Nuevo Medicamento</button>
            </div>
          </div>

          <div id="prot-meds-grid" class="formulary-grid"></div>
        </div>`
          : `
        <div class="card">
          <div class="card-header wrap">
            <div>
              <h4>Paquetes de Consulta y Protocolos (1 Clic)</h4>
              <p class="card-subtitle">Crea esquemas completos (ej. Lumbalgia, Preoperatorio, Postoperatorio) para aplicarlos sin reescribir.</p>
            </div>
            <div class="toolbar-inline">
              <select id="prot-pack-filter" style="width:225px;">
                <option value="all" ${packTargetFilter === "all" ? "selected" : ""}>Todos los destinos</option>
                ${Object.entries(PACK_TARGETS)
                  .map(([k, lbl]) => `<option value="${k}" ${packTargetFilter === k ? "selected" : ""}>${lbl}</option>`)
                  .join("")}
              </select>
              <button type="button" id="btn-prot-new-pack" class="btn btn-primary btn-sm">+ Nuevo Paquete</button>
            </div>
          </div>

          <div class="formulary-grid">
            ${
              filteredPacks.length
                ? filteredPacks
                    .map(
                      (p) => `
                  <div class="formulary-item-card is-pack">
                    <div>
                      <span class="formulary-cat-tag">${API.escapeHtml(PACK_TARGETS[p.target] || p.target)}</span>
                      <div style="font-weight:700; color:var(--doc-primary); font-size:0.93rem; margin-bottom:6px;">${API.escapeHtml(p.name)}</div>
                      <div class="formulary-preview-pre">${API.escapeHtml(p.content)}</div>
                    </div>
                    <div class="toolbar-inline">
                      ${p.target !== "plan" ? `<button type="button" class="btn btn-xs btn-accent" data-use-pack="${p.id}">⚡ Abrir en Plantilla</button>` : ""}
                      <button type="button" class="btn btn-xs btn-outline" data-edit-pack="${p.id}">✏️ Editar</button>
                      <button type="button" class="btn btn-xs btn-danger-outline" data-del-pack="${p.id}">✕</button>
                    </div>
                  </div>`
                    )
                    .join("")
                : `<div class="empty-state" style="grid-column:1/-1;">No hay paquetes en este filtro. Pulsa "+ Nuevo Paquete" para crear uno.</div>`
            }
          </div>
        </div>`
      }
    `;

    // Tabs
    sectionEl.querySelectorAll("[data-form-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFormularyTab = btn.dataset.formTab;
        renderProtocolsView(sectionEl);
      });
    });

    if (activeFormularyTab === "meds") {
      const renderMedsGrid = () => {
        const grid = document.getElementById("prot-meds-grid");
        if (!grid) return;
        const list = f.meds.filter((m) => {
          if (medCategoryFilter !== "all" && m.category !== medCategoryFilter) return false;
          if (medSearchQuery) {
            const hay = `${m.name} ${m.category} ${m.dose} ${m.duration} ${m.notes}`.toLowerCase();
            if (!hay.includes(medSearchQuery.toLowerCase())) return false;
          }
          return true;
        });

        grid.innerHTML = list.length
          ? list
              .map(
                (m) => `
              <div class="formulary-item-card">
                <div>
                  <span class="formulary-cat-tag">${API.escapeHtml(m.category || "Otros")}</span>
                  <div style="font-weight:700; color:var(--doc-primary); font-size:0.92rem;">${API.escapeHtml(m.name)}</div>
                  <div style="font-size:0.82rem; margin-top:4px;">${API.escapeHtml(m.dose)} ${m.duration ? `<strong>— ${API.escapeHtml(m.duration)}</strong>` : ""}</div>
                  ${m.notes ? `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:3px;">Nota: ${API.escapeHtml(m.notes)}</div>` : ""}
                </div>
                <div class="toolbar-inline">
                  <button type="button" class="btn btn-xs btn-primary" data-use-med="${m.id}">📄 Usar en Receta</button>
                  <button type="button" class="btn btn-xs btn-outline" data-edit-med="${m.id}">✏️ Editar</button>
                  <button type="button" class="btn btn-xs btn-danger-outline" data-del-med="${m.id}">✕</button>
                </div>
              </div>`
              )
              .join("")
          : `<div class="empty-state" style="grid-column:1/-1;">No hay medicamentos en este filtro. Pulsa "+ Nuevo Medicamento" para añadir uno.</div>`;

        grid.querySelectorAll("[data-use-med]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const med = f.meds.find((x) => x.id === btn.dataset.useMed);
            if (!med) return;
            API.navigateTo("documents");
            const tplBtn = document.querySelector('#template-selector-strip [data-select-tpl="medicamentos"]');
            if (tplBtn) tplBtn.click();
            setTimeout(() => appendMedToDocBody(med), 40);
          });
        });

        grid.querySelectorAll("[data-edit-med]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const med = f.meds.find((x) => x.id === btn.dataset.editMed);
            if (med) openMedModal(med);
          });
        });

        grid.querySelectorAll("[data-del-med]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const med = f.meds.find((x) => x.id === btn.dataset.delMed);
            if (!med || !confirm(`¿Eliminar "${med.name}" de tus favoritos?`)) return;
            f.meds = f.meds.filter((x) => x.id !== med.id);
            API.saveAndRefresh();
            refreshAllInlineWidgets();
            renderProtocolsView(sectionEl);
            API.showToast("Medicamento eliminado.");
          });
        });
      };

      renderMedsGrid();
      document.getElementById("prot-med-search").addEventListener("input", (e) => {
        medSearchQuery = e.target.value;
        renderMedsGrid();
      });
      document.getElementById("prot-med-cat").addEventListener("change", (e) => {
        medCategoryFilter = e.target.value;
        renderMedsGrid();
      });
      document.getElementById("btn-prot-new-med").addEventListener("click", () => openMedModal(null));
    } else {
      document.getElementById("prot-pack-filter").addEventListener("change", (e) => {
        packTargetFilter = e.target.value;
        renderProtocolsView(sectionEl);
      });
      document.getElementById("btn-prot-new-pack").addEventListener("click", () => openPackModal(null, null));

      sectionEl.querySelectorAll("[data-use-pack]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pack = f.packs.find((x) => x.id === btn.dataset.usePack);
          if (!pack) return;
          API.navigateTo("documents");
          const tplBtn = document.querySelector(`#template-selector-strip [data-select-tpl="${pack.target}"]`);
          if (tplBtn) tplBtn.click();
          setTimeout(() => {
            const area = document.getElementById("doc-body-text");
            insertTextIntoArea(area, pack.content, false);
            API.showToast(`Paquete "${pack.name}" aplicado.`);
          }, 40);
        });
      });

      sectionEl.querySelectorAll("[data-edit-pack]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pack = f.packs.find((x) => x.id === btn.dataset.editPack);
          if (pack) openPackModal(pack, null);
        });
      });

      sectionEl.querySelectorAll("[data-del-pack]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pack = f.packs.find((x) => x.id === btn.dataset.delPack);
          if (!pack || !confirm(`¿Eliminar el paquete "${pack.name}"?`)) return;
          f.packs = f.packs.filter((x) => x.id !== pack.id);
          API.saveAndRefresh();
          refreshAllInlineWidgets();
          renderProtocolsView(sectionEl);
          API.showToast("Paquete eliminado.");
        });
      });
    }
  }

  // ==================== REGISTRO DE VISTA Y CONEXIÓN AUTOMÁTICA ====================
  API.registerView({
    id: "protocols",
    navLabel: "Recetario y Protocolos",
    navIcon: "💊",
    title: "Mi Vademécum Personal y Paquetes de Consulta",
    insertBefore: "settings",
    onRender: renderProtocolsView
  });

  API.onPatientChartOpen(function () {
    refreshPlanPacksWidget();
  });

  API.onAppLaunch(function (ws) {
    injectFormularyStyles();
    ensureFormulary(ws);
    refreshAllInlineWidgets();

    // Escuchar cambios de plantilla para refrescar los packs contextuales y favoritos
    const strip = document.getElementById("template-selector-strip");
    if (strip && !strip.dataset.rxHooked) {
      strip.dataset.rxHooked = "1";
      strip.addEventListener("click", (e) => {
        if (e.target.closest("[data-select-tpl]")) {
          setTimeout(() => {
            mountRxFavoritesWidget();
            refreshDocPacksWidget();
          }, 20);
        }
      });
    }

    document.querySelectorAll('[data-view="documents"], #btn-topbar-new-doc').forEach((el) => {
      if (!el.dataset.rxNavHooked) {
        el.dataset.rxNavHooked = "1";
        el.addEventListener("click", () => setTimeout(refreshAllInlineWidgets, 25));
      }
    });

    if (!document.body.dataset.rxQuickOrderHooked) {
      document.body.dataset.rxQuickOrderHooked = "1";
      document.addEventListener("click", (e) => {
        if (e.target.closest("[data-quick-order]")) {
          setTimeout(() => {
            mountRxFavoritesWidget();
            refreshDocPacksWidget();
          }, 30);
        }
      });
    }
  });
})();
