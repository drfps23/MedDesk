// ============================================================================
// MEDDESK — PORTERO CENTRAL DE SUSCRIPCIONES (Google Sheets + Apps Script)
// 1. Crea una hoja nueva en Google Sheets llamada "MedDesk_Suscripciones".
// 2. Ve a Extensiones -> Apps Script, borra el código inicial y pega todo esto.
// 3. Cambia ADMIN_SECRET abajo por una clave secreta tuya (ej. "MedDesk2026#FP").
// 4. Ejecuta una vez "inicializarHojasMedDesk" para crear las 2 pestañas.
// 5. Pulsa Implementar -> Nueva implementación -> Aplicación web:
//    - Ejecutar como: "Yo"
//    - Quién tiene acceso: "Cualquier persona"
// 6. Copia la URL de la aplicación web y pégala en SAAS_REGISTRY_URL dentro de
//    mod_multiusuario_saas.js.
// ============================================================================

const OWNER_EMAIL  = "dr.fps23@gmail.com";
const ADMIN_SECRET = "CAMBIA-ESTA-CLAVE-SECRETA-2026"; // <-- Cámbiala antes de implementar

const SHEET_SUBS = "Suscriptores";
const SHEET_CFG  = "Config_Pagos";
const TIMEZONE   = "America/Santo_Domingo";

const SUBS_HEADERS = [
  "Correo_Gmail",
  "Nombre_Medico",
  "Especialidad",
  "Telefono",
  "Plan",
  "Fecha_Registro",
  "Fecha_Vencimiento",
  "Dias_Gracia",
  "Estado",
  "Ultimo_Pago",
  "Notas"
];

const DEFAULT_CONFIG_ROWS = [
  ["banco", "Banreservas", "Nombre del banco para transferencia directa"],
  ["titular", "Dr. Fausto Paniagua", "Titular de la cuenta bancaria"],
  ["tipo_cuenta", "Cuenta de Ahorros", "Tipo de cuenta (Ahorros o Corriente)"],
  ["numero_cuenta", "COLOCA-AQUI-TU-CUENTA-BANRESERVAS", "Número de cuenta Banreservas"],
  ["cedula_rnc", "", "Cédula o RNC del titular (opcional)"],
  ["whatsapp_soporte", "809-481-2570", "WhatsApp donde recibes los comprobantes de pago"],
  ["dias_prueba_nuevos", "7", "Días de prueba gratis al registrarse (0 = exige pago inmediato)"],
  ["dias_gracia_defecto", "2", "Días de gracia después de vencer antes de pausar el acceso"],
  ["precio_mensual", "RD$ 1,500 / mes", "Precio mostrado para Plan PRO Mensual"],
  ["precio_anual", "RD$ 15,000 / año", "Precio mostrado para Plan PRO Anual (2 meses gratis)"],
  ["precio_clinica", "RD$ 2,800 / mes", "Precio mostrado para Plan Clínica Multi-Sede"],
  ["link_pago_tarjeta_mensual", "", "Opcional: Link de pago con tarjeta (CardNET/Azul/Tilopay/PayPal)"],
  ["link_pago_tarjeta_anual", "", "Opcional: Link de pago anual con tarjeta"]
];

function inicializarHojasMedDesk() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let shSubs = ss.getSheetByName(SHEET_SUBS) || ss.insertSheet(SHEET_SUBS);
  if (shSubs.getLastRow() === 0) {
    shSubs.appendRow(SUBS_HEADERS);
    shSubs.getRange(1, 1, 1, SUBS_HEADERS.length).setBackground("#0c2951").setFontColor("#ffffff").setFontWeight("bold");
    shSubs.setFrozenRows(1);
    shSubs.autoResizeColumns(1, SUBS_HEADERS.length);
  }

  let shCfg = ss.getSheetByName(SHEET_CFG) || ss.insertSheet(SHEET_CFG);
  if (shCfg.getLastRow() === 0) {
    shCfg.appendRow(["Clave", "Valor", "Descripcion"]);
    shCfg.getRange(1, 1, 1, 3).setBackground("#0c2951").setFontColor("#ffffff").setFontWeight("bold");
    DEFAULT_CONFIG_ROWS.forEach((row) => shCfg.appendRow(row));
    shCfg.setFrozenRows(1);
    shCfg.autoResizeColumns(1, 3);
  }

  return { shSubs, shCfg };
}

function todayISO() {
  return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd");
}

function normalizeDateCell(val) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, "yyyy-MM-dd");
  }
  const m = String(val).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : String(val).trim();
}

function addDaysToISO(iso, days) {
  const parts = String(iso || todayISO()).split("-").map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + Number(days || 0));
  return Utilities.formatDate(dt, TIMEZONE, "yyyy-MM-dd");
}

function diffDaysISO(fromISO, toISO) {
  if (!fromISO || !toISO) return -999;
  const a = fromISO.split("-").map(Number);
  const b = toISO.split("-").map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

function readConfigMap(shCfg) {
  const map = {};
  DEFAULT_CONFIG_ROWS.forEach((r) => { map[r[0]] = r[1]; });
  const lastRow = shCfg.getLastRow();
  if (lastRow >= 2) {
    shCfg.getRange(2, 1, lastRow - 1, 2).getValues().forEach((r) => {
      const k = String(r[0] || "").trim();
      if (k) map[k] = String(r[1] == null ? "" : r[1]).trim();
    });
  }
  return map;
}

function saveConfigMap(shCfg, updates) {
  const lastRow = shCfg.getLastRow();
  const existingKeys = {};
  if (lastRow >= 2) {
    shCfg.getRange(2, 1, lastRow - 1, 1).getValues().forEach((r, idx) => {
      const k = String(r[0] || "").trim();
      if (k) existingKeys[k] = idx + 2;
    });
  }
  Object.keys(updates || {}).forEach((k) => {
    const val = String(updates[k] == null ? "" : updates[k]).trim();
    if (existingKeys[k]) shCfg.getRange(existingKeys[k], 2).setValue(val);
    else shCfg.appendRow([k, val, "Configurado desde MedDesk"]);
  });
}

function readSubscribers(shSubs) {
  const lastRow = shSubs.getLastRow();
  if (lastRow < 2) return [];
  return shSubs.getRange(2, 1, lastRow - 1, SUBS_HEADERS.length).getValues()
    .map((r, idx) => ({
      rowIndex: idx + 2,
      email: String(r[0] || "").trim().toLowerCase(),
      name: String(r[1] || "").trim(),
      specialty: String(r[2] || "").trim(),
      phone: String(r[3] || "").trim(),
      plan: String(r[4] || "PRO").trim().toUpperCase(),
      registeredAt: normalizeDateCell(r[5]),
      expiresAt: normalizeDateCell(r[6]),
      graceDays: r[7] === "" || r[7] == null ? null : Number(r[7]),
      manualStatus: String(r[8] || "Activa").trim(),
      lastPaymentAt: normalizeDateCell(r[9]),
      notes: String(r[10] || "").trim()
    }))
    .filter((u) => u.email);
}

function computeAccessState(sub, cfg) {
  const today = todayISO();
  const graceDays = sub.graceDays != null && !isNaN(sub.graceDays)
    ? Math.max(0, sub.graceDays)
    : Math.max(0, Number(cfg.dias_gracia_defecto || 2));

  const manualLow = String(sub.manualStatus || "").toLowerCase();
  if (manualLow === "suspendida" || manualLow === "bloqueada" || manualLow === "cancelada") {
    return {
      status: "SUSPENDED",
      allowed: false,
      daysLeft: 0,
      graceDaysLeft: 0,
      expiresAt: sub.expiresAt,
      graceUntil: sub.expiresAt,
      message: "Tu suscripción se encuentra pausada. Realiza el pago o contáctanos por WhatsApp para reactivarla."
    };
  }

  const daysLeft = diffDaysISO(today, sub.expiresAt);
  const graceUntil = addDaysToISO(sub.expiresAt, graceDays);

  if (daysLeft >= 0) {
    const isTrial = sub.plan === "TRIAL" || manualLow === "prueba";
    return {
      status: isTrial ? "TRIAL" : "ACTIVE",
      allowed: true,
      daysLeft,
      graceDaysLeft: graceDays,
      expiresAt: sub.expiresAt,
      graceUntil,
      message: isTrial ? `Prueba gratuita activa (${daysLeft} días restantes).` : `Suscripción activa (${daysLeft} días restantes).`
    };
  }

  const daysPastExpiry = Math.abs(daysLeft);
  if (daysPastExpiry <= graceDays) {
    return {
      status: "GRACE",
      allowed: true,
      daysLeft,
      graceDaysLeft: graceDays - daysPastExpiry,
      expiresAt: sub.expiresAt,
      graceUntil,
      message: `Tu suscripción venció el ${sub.expiresAt}. Período de gracia hasta el ${graceUntil}.`
    };
  }

  return {
    status: "EXPIRED",
    allowed: false,
    daysLeft,
    graceDaysLeft: 0,
    expiresAt: sub.expiresAt,
    graceUntil,
    message: `Tu suscripción venció el ${sub.expiresAt} y concluyó el período de gracia de ${graceDays} día(s).`
  };
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return handleRequest((e && e.parameter) || {});
}

function doPost(e) {
  let payload = {};
  try {
    if (e && e.postData && e.postData.contents) payload = JSON.parse(e.postData.contents);
  } catch (err) {
    payload = (e && e.parameter) || {};
  }
  return handleRequest(payload);
}

function handleRequest(params) {
  try {
    const { shSubs, shCfg } = inicializarHojasMedDesk();
    const cfg = readConfigMap(shCfg);
    const action = String(params.action || "check").trim();

    if (action === "check") {
      const email = String(params.email || "").trim().toLowerCase();
      const name = String(params.name || "").trim();
      const specialty = String(params.specialty || "").trim();
      const phone = String(params.phone || "").trim();
      if (!email) return jsonOut({ ok: false, error: "Falta correo electrónico." });

      if (email === OWNER_EMAIL.toLowerCase()) {
        return jsonOut({
          ok: true, status: "OWNER", allowed: true, plan: "OWNER",
          expiresAt: "", daysLeft: 9999, graceDaysLeft: 0, paymentConfig: cfg
        });
      }

      const subs = readSubscribers(shSubs);
      let sub = subs.find((s) => s.email === email);

      if (!sub) {
        const trialDays = Math.max(0, Number(cfg.dias_prueba_nuevos || 0));
        const defaultGrace = Math.max(0, Number(cfg.dias_gracia_defecto || 2));
        const regISO = todayISO();
        const expISO = trialDays > 0 ? addDaysToISO(regISO, trialDays) : addDaysToISO(regISO, -1);
        const plan = trialDays > 0 ? "TRIAL" : "PENDIENTE";
        const manualStatus = trialDays > 0 ? "Prueba" : "Suspendida";
        const notes = trialDays > 0 ? `Registro automático (${trialDays}d prueba)` : "Registro automático — pendiente primer pago";

        shSubs.appendRow([email, name || email.split("@")[0], specialty, phone, plan, regISO, expISO, defaultGrace, manualStatus, "", notes]);
        sub = { email, name: name || email.split("@")[0], specialty, phone, plan, registeredAt: regISO, expiresAt: expISO, graceDays: defaultGrace, manualStatus, lastPaymentAt: "", notes };
      }

      const computed = computeAccessState(sub, cfg);
      return jsonOut({
        ok: true, email: sub.email, name: sub.name, plan: sub.plan,
        status: computed.status, allowed: computed.allowed,
        expiresAt: computed.expiresAt, graceUntil: computed.graceUntil,
        daysLeft: computed.daysLeft, graceDaysLeft: computed.graceDaysLeft,
        message: computed.message, paymentConfig: cfg
      });
    }

    const providedSecret = String(params.adminSecret || "").trim();
    if (!providedSecret || providedSecret !== ADMIN_SECRET) {
      return jsonOut({ ok: false, error: "Clave de administrador inválida." });
    }

    if (action === "admin_list") {
      const subs = readSubscribers(shSubs).map((s) => {
        const st = computeAccessState(s, cfg);
        return Object.assign({}, s, { computedStatus: st.status, allowed: st.allowed, daysLeft: st.daysLeft, graceUntil: st.graceUntil });
      });
      return jsonOut({ ok: true, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(), subscribers: subs, paymentConfig: cfg });
    }

    if (action === "admin_upsert") {
      const email = String(params.email || "").trim().toLowerCase();
      if (!email) return jsonOut({ ok: false, error: "Correo requerido." });
      const subs = readSubscribers(shSubs);
      const existing = subs.find((s) => s.email === email);
      const today = todayISO();
      const rowValues = [
        email,
        String(params.name || (existing ? existing.name : "")).trim(),
        String(params.specialty || (existing ? existing.specialty : "")).trim(),
        String(params.phone || (existing ? existing.phone : "")).trim(),
        String(params.plan || (existing ? existing.plan : "PRO")).trim().toUpperCase(),
        existing && existing.registeredAt ? existing.registeredAt : today,
        normalizeDateCell(params.expiresAt || (existing ? existing.expiresAt : addDaysToISO(today, 30))),
        params.graceDays != null && params.graceDays !== "" ? Number(params.graceDays) : Number(cfg.dias_gracia_defecto || 2),
        String(params.manualStatus || (existing ? existing.manualStatus : "Activa")).trim(),
        normalizeDateCell(params.lastPaymentAt || (existing ? existing.lastPaymentAt : today)),
        String(params.notes != null ? params.notes : (existing ? existing.notes : "")).trim()
      ];
      if (existing) shSubs.getRange(existing.rowIndex, 1, 1, SUBS_HEADERS.length).setValues([rowValues]);
      else shSubs.appendRow(rowValues);
      return jsonOut({ ok: true, saved: email });
    }

    if (action === "admin_renew") {
      const email = String(params.email || "").trim().toLowerCase();
      const addDays = Math.max(1, Number(params.days || 30));
      const newPlan = String(params.plan || "PRO").trim().toUpperCase();
      const existing = readSubscribers(shSubs).find((s) => s.email === email);
      if (!existing) return jsonOut({ ok: false, error: "Suscriptor no encontrado." });

      const today = todayISO();
      const baseDate = existing.expiresAt && existing.expiresAt >= today ? existing.expiresAt : today;
      const newExpiry = addDaysToISO(baseDate, addDays);

      shSubs.getRange(existing.rowIndex, 5).setValue(newPlan);
      shSubs.getRange(existing.rowIndex, 7).setValue(newExpiry);
      shSubs.getRange(existing.rowIndex, 9).setValue("Activa");
      shSubs.getRange(existing.rowIndex, 10).setValue(today);
      return jsonOut({ ok: true, email, expiresAt: newExpiry, plan: newPlan });
    }

    if (action === "admin_set_status") {
      const email = String(params.email || "").trim().toLowerCase();
      const newStatus = String(params.manualStatus || "Activa").trim();
      const existing = readSubscribers(shSubs).find((s) => s.email === email);
      if (!existing) return jsonOut({ ok: false, error: "Suscriptor no encontrado." });
      shSubs.getRange(existing.rowIndex, 9).setValue(newStatus);
      return jsonOut({ ok: true, email, manualStatus: newStatus });
    }

    if (action === "admin_save_config") {
      const updates = params.config && typeof params.config === "object" ? params.config : {};
      saveConfigMap(shCfg, updates);
      return jsonOut({ ok: true, paymentConfig: readConfigMap(shCfg) });
    }

    return jsonOut({ ok: false, error: "Acción no reconocida: " + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
