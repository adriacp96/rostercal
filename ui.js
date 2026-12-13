// RosterCal v3 — ui.js (interfaz, sin lógica de parseo: esa vive en app.js)
import { parseRoster, generateICS, formatPreviewTime, CALENDAR_NAME } from "./app.js";

const $ = (id) => document.getElementById(id);
let lastICS = "";
let lastFileName = "Emirates-Roster.ics";
let lastResult = null;
let lastCheckboxes = []; // { cb, event } de la vista previa, para "Seleccionar todos / Ninguno"

const EXAMPLE = `30-Nov-26 07:00 215 DXB 08:45 LAX 14:14
02-Dec-26 14:35 216 LAX 16:03 DXB 20:02
04-Dec-26 XX Day Off 00:01-00:00
06-Dec-26 LV Normal annual leave 00:01-00:00
12-Dec-26 XX Day Off 00:01-00:00
13-Dec-26 06:45 185 DXB 08:15 BCN 12:50
14-Dec-26 14:25 186 BCN 15:30 DXB 01:00
16-Dec-26 AJA1 ART OF SERVICE - BUSINESS CLASS DAY 1 (AM) 06:45-15:30
17-Dec-26 AJA2 ART OF SERVICE - BUSINESS CLASS DAY 2 (AM) 07:00-15:30
27-Dec-26 EK220 MCO 20:20 DXB 19:10`;

function showToast(msg, kind = "ok") {
  const el = $("toast");
  el.textContent = msg;
  el.className = `toast show ${kind}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 3500);
}

function resetResult() {
  // Descarta el resultado anterior: sin esto, tras limpiar el cuadro el
  // .ics viejo seguía en el textarea y el botón Importar activado
  // (cazado en el ciclo 5: "Limpiar" solo vaciaba el cuadro de texto).
  lastICS = "";
  lastResult = null;
  lastCheckboxes = [];
  $("icsOut").value = "";
  $("resultCard").hidden = true;
  $("btn-import").disabled = true;
}

function convert() {
  const text = $("input").value;
  if (!text.trim()) {
    // No dejar un .ics viejo listo para importar: con el cuadro vacío,
    // el botón de importar se desactiva y el archivo anterior se descarta.
    resetResult();
    showToast("Pega primero el texto del roster.", "err");
    $("input").focus();
    return;
  }
  const includeLayovers = $("opt-layover").checked;
  // Mes por defecto (solo se usa si el texto no trae mes ni año, como el
  // formato antiguo "01 Mon"): lo elige la usuaria en el campo de mes.
  const opts = { includeLayovers };
  const mv = $("month")?.value || "";
  const mm = mv.match(/^(\d{4})-(\d{2})$/);
  if (mm) { opts.defaultYear = +mm[1]; opts.defaultMonth = +mm[2] - 1; }
  let result;
  try {
    result = parseRoster(text, opts);
  } catch (err) {
    resetResult();
    showToast("No se pudo leer el roster. Revisa el texto pegado.", "err");
    return;
  }
  lastResult = result;
  const { events, unparsed, unassignedDays, unknownAirports, warnings, cancelled = [] } = result;
  // Nombre de archivo con el mes que más eventos tiene (el roster puede
  // empezar el 30 del mes anterior, como el viaje 6215).
  const monthCounts = {};
  for (const e of events) monthCounts[e.date.slice(0, 7)] = (monthCounts[e.date.slice(0, 7)] || 0) + 1;
  const month = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || new Date().toISOString().slice(0, 7);
  lastFileName = `Emirates-Roster-${month}.ics`;

  const tb = document.querySelector("#preview tbody");
  tb.innerHTML = "";
  lastCheckboxes = [];
  for (const e of events) {
    const tr = document.createElement("tr");
    // Casilla "incluir": quitar un evento del calendario sin tener que
    // editar el texto del roster. Al cambiar, se regenera el .ics.
    const tdCheck = document.createElement("td");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = e.enabled !== false;
    cb.setAttribute("aria-label", `Incluir ${e.summary} en el calendario`);
    cb.addEventListener("change", () => { e.enabled = cb.checked; refreshICS(); });
    lastCheckboxes.push({ cb, event: e });
    tdCheck.appendChild(cb);
    tr.appendChild(tdCheck);
    const tdDate = document.createElement("td");
    tdDate.textContent = e.date;
    tr.appendChild(tdDate);
    const tdSum = document.createElement("td");
    tdSum.textContent = e.summary;
    tr.appendChild(tdSum);
    const tdStart = document.createElement("td");
    tdStart.innerHTML = e.isAllDay ? "Día completo" : `${formatPreviewTime(e.startUtc, "Asia/Dubai")} Dubái<br><span class="muted">${e.startUtc.toISOString().slice(11, 16)} UTC</span>`;
    tr.appendChild(tdStart);
    const tdEnd = document.createElement("td");
    tdEnd.innerHTML = e.isAllDay ? "" : `${formatPreviewTime(e.endUtc, "Asia/Dubai")} Dubái<br><span class="muted">${e.endUtc.toISOString().slice(11, 16)} UTC</span>`;
    tr.appendChild(tdEnd);
    tb.appendChild(tr);
  }

  const warn = [];
  if (unparsed.length) {
    warn.push(`<div class="alert err"><strong>Sin interpretar (${unparsed.length}) — no se importan. Complétalos en el roster y vuelve a pegar:</strong><ul>${unparsed.map((u) => `<li><code>${escapeHtml(u.line)}</code><br>${escapeHtml(u.reason)}</li>`).join("")}</ul></div>`);
  }
  // Vuelos cancelados: no son un error de lectura, así que van en su
  // propia caja gris, no en "sin interpretar", y no bloquean la
  // importación del resto del mes (ciclo 16: antes se importaban como
  // si volaran, sin ningún aviso).
  if (cancelled.length) {
    warn.push(`<div class="alert info"><strong>Vuelos cancelados (${cancelled.length}) — no se importan:</strong><ul>${cancelled.map((c) => `<li>${escapeHtml(c.flightNum)} ${escapeHtml(c.origin)} → ${escapeHtml(c.destination)} · ${escapeHtml(c.date)}</li>`).join("")}</ul></div>`);
  }
  if (unassignedDays.length) {
    warn.push(`<div class="alert info"><strong>Días sin asignación (${unassignedDays.length}):</strong> ${unassignedDays.map((d) => d.date).join(", ")}. No son días libres: no generan evento. Si alguno es un día de escala, es porque falta la llegada de su vuelo (ver arriba).</div>`);
  }
  // Los avisos del parser (p. ej. fin de servicio no determinado) antes
  // no se mostraban en ningún sitio: se generaban y se perdían. Ahora
  // salen aquí, en ámbar, para que la usuaria los revise antes de importar.
  if (warnings.length) {
    warn.push(`<div class="alert warn"><strong>Avisos (${warnings.length}):</strong><ul>${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul></div>`);
  }
  if (!unparsed.length && !unassignedDays.length) {
    warn.push(`<div class="alert ok">Sin líneas sin interpretar. Aun así, comprueba el primer y el último vuelo contra el roster oficial antes de volar.</div>`);
  }
  $("warnings").innerHTML = warn.join("");
  refreshICS();
  $("resultCard").hidden = false;
  $("resultCard").scrollIntoView({ behavior: "smooth", block: "start" });
  if (events.length === 0) showToast("No se encontró ningún evento. Revisa el texto.", "err");
  else showToast(`${events.length} eventos listos. Revisa la vista previa.`, "ok");
}

// Regenera el .ics y el resumen desde lastResult. Se llama al convertir y
// cada vez que se marca o desmarca un evento en la vista previa: los
// eventos excluidos no entran en el .ics, así que se puede importar el
// mes sin un evento que salió mal, sin editar el texto del roster.
function refreshICS() {
  if (!lastResult) return;
  const { events, unparsed, unknownAirports } = lastResult;
  lastICS = generateICS(events);
  const enabled = events.filter((e) => e.enabled !== false);
  const flights = enabled.filter((e) => e.kind === "flight").length;
  const off = enabled.filter((e) => e.category === "off").length;
  const training = enabled.filter((e) => e.category === "training").length;
  const layovers = enabled.filter((e) => e.kind === "layover" || e.kind === "turnaround").length;
  // Cazado en el ciclo 6: el resumen no contaba los standby ni los
  // duties generales (entrevistas, oficina...), así que las partes no
  // sumaban el total y un mes con standby parecía tener eventos perdidos.
  const standby = enabled.filter((e) => e.category === "standby").length;
  const other = enabled.filter((e) => e.category === "general").length;
  $("summary").innerHTML =
    `<strong>${enabled.length} de ${events.length} eventos incluidos</strong> · ${flights} vuelos · ${off} días libres/vacaciones · ${training} formación · ${layovers} layovers/turnarounds` +
    (standby ? ` · ${standby} standby` : "") +
    (other ? ` · ${other} otros duties` : "") +
    (unparsed.length ? `<br><strong>⚠️ ${unparsed.length} tramo(s) sin interpretar</strong> — no se inventó ninguna hora. Revisa la lista de abajo.` : "") +
    (unknownAirports.length ? `<br>⚠️ Aeropuerto(s) no en la tabla: ${unknownAirports.join(", ")}. Esos tramos no se importaron.` : "");
  $("icsOut").value = lastICS;
  $("btn-import").disabled = enabled.length === 0;
}

// "Seleccionar todos / Ninguno" en la vista previa (ciclo 7): marcar
// o desmarcar las casillas una a una era un engorro con un mes entero.
// Se pone el estado en el evento y en la casilla, y se regenera el .ics.
function setAllIncluded(included) {
  for (const { cb, event } of lastCheckboxes) { cb.checked = included; event.enabled = included; }
  refreshICS();
}

async function copyICS() {
  if (!lastICS) { showToast("Genera primero el calendario.", "err"); return; }
  try {
    await navigator.clipboard.writeText(lastICS);
    showToast("Archivo .ics copiado. Pégalo donde quieras.", "ok");
  } catch {
    $("icsOut").focus();
    $("icsOut").select();
    showToast("No se pudo copiar. Selecciona el texto del .ics a mano.", "err");
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function pasteAndConvert() {
  try {
    const t = await navigator.clipboard.readText();
    if (!t || !t.trim()) { showToast("El portapapeles está vacío. Copia primero el roster en SharePoint.", "err"); return; }
    $("input").value = t;
    convert();
  } catch {
    showToast("El navegador no dejó leer el portapapeles. Pega el texto a mano abajo.", "err");
    $("input").focus();
  }
}

async function importICS() {
  if (!lastICS) return;
  try {
    const file = new File([lastICS], lastFileName, { type: "text/calendar" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Roster Emirates" });
      showToast("Compartido. Elige Calendario y pulsa Añadir todo.", "ok");
      return;
    }
  } catch (err) {
    // Cancelar la hoja Compartir (AbortError) NO es un fallo: la usuaria
    // decidió no importar ahora. Antes se caía a la descarga igualmente
    // y el teléfono descargaba un archivo que nadie había pedido
    // (cazado en el ciclo 8). Solo se cae a descarga si compartir falló
    // de verdad (p. ej. NotAllowedError).
    if (err && err.name === "AbortError") { showToast("Importación cancelada.", "err"); return; }
  }
  downloadICS();
}

function downloadICS() {
  if (!lastICS) return;
  const blob = new Blob([lastICS], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = lastFileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  showToast("Archivo descargado. Ábrelo en Archivos → Añadir todo.", "ok");
}

const BOOKMARKLET = "javascript:(async function(){try{await navigator.clipboard.writeText(document.body.innerText);alert('Roster copiado. Abre RosterCal y pulsa Pegar roster y generar.');}catch(e){alert('No se pudo copiar: selecciona el texto a mano.');}})();";

async function copyBookmarklet() {
  try {
    await navigator.clipboard.writeText(BOOKMARKLET);
    $("bmStatus").textContent = "Copiado. Pégalo como dirección de un marcador en Safari.";
  } catch {
    $("bmStatus").textContent = "No se pudo copiar. El código está en el archivo bookmarklet.js del repo.";
  }
}

// ---------- Modo Magic (bookmarklet de magicroster / rostercal.click) ----------
// Protocolo exacto de la v2, que es lo que espera el bookmarklet:
//  ?magic=true en la URL → la app avisa ROSTERCAL_BOOTED al padre,
//  recibe {type:'ROSTER_DATA', text} con el texto del roster, lo parsea,
//  muestra la vista compacta y avisa ROSTERCAL_MAGIC_READY. Escape o
//  clic fuera de la tarjeta → ROSTERCAL_CLOSE al padre. La v3.22 lo
//  perdió entero (ciclo 24: el iframe quedaba vacío y el texto se perdía).
const MAGIC_MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
let isMagicMode = false;
let isMagicEmbedded = false;
let lastMagicPayload = null;
let magicReadySignaled = false;

function magicPost(msg) {
  // Solo hay padre que avisar dentro del iframe del bookmarklet; en
  // standalone (?magic=true abierto directo) no hay a quién avisar.
  try { if (isMagicEmbedded && window.parent) window.parent.postMessage(msg, "*"); } catch { /* sin padre: no-op */ }
}

function signalMagicReady() {
  if (magicReadySignaled) return;
  magicReadySignaled = true;
  const done = () => {
    magicPost({ type: "ROSTERCAL_MAGIC_READY" });
    $("magic-view")?.classList.add("magic-ready");
  };
  // Doble rAF como en la v2 (la tarjeta ya está pintada cuando el padre
  // la muestra); sin rAF (tests) se avisa directamente.
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => requestAnimationFrame(done));
  } else done();
}

// Estadísticas de la vista compacta: vuelos, horas de servicio, layovers,
// días libres, eventos y destinos (mismo contenido que la v2, adaptado a
// la forma de los eventos de la v3: kind flight/layover/turnaround y
// category off para los días libres de día completo).
function updateMagicStats() {
  if (!lastResult) return;
  const { events } = lastResult;
  const flights = events.filter((e) => e.kind === "flight");
  const layovers = events.filter((e) => e.kind === "layover" || e.kind === "turnaround");
  const off = events.filter((e) => e.category === "off" && e.isAllDay);
  let ms = 0;
  for (const f of flights) if (f.startUtc && f.endUtc) ms += f.endUtc - f.startUtc;
  const hours = Math.floor(ms / 3600000);
  const dests = [];
  for (const f of flights) {
    if (f.destination && f.destination !== "DXB" && !dests.includes(f.destination)) dests.push(f.destination);
  }
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  // Mes con más eventos (el roster puede empezar el 30 del mes anterior).
  const monthCounts = {};
  for (const e of events) monthCounts[e.date.slice(0, 7)] = (monthCounts[e.date.slice(0, 7)] || 0) + 1;
  const top = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top) {
    const [y, mo] = top.split("-").map(Number);
    const name = MAGIC_MONTHS[mo - 1];
    setText("magic-month-title", `${name[0].toUpperCase() + name.slice(1)} ${y}`);
  }
  setText("stat-flights", String(flights.length));
  setText("stat-hours", `${hours}h`);
  setText("stat-layovers", String(layovers.length));
  setText("stat-off", String(off.length));
  setText("stat-events", String(events.length));
  if (dests.length) {
    // Ciudad del primer destino, sacada de la ubicación del vuelo
    // ("Dubái (DXB) → Barcelona (BCN)"), sin exportar nada nuevo de app.js.
    const primary = flights.find((f) => f.destination === dests[0]);
    const loc = (primary?.location || "").split("→").pop()?.trim() || dests[0];
    const m = loc.match(/^(.*) \(([A-Z]{3})\)$/);
    setText("magic-dest-code", m ? m[2] : dests[0]);
    setText("magic-dest-city", m ? m[1] : "");
    setText("magic-route-summary", dests.length === 1 ? `1 destino · ${dests[0]}` : `${dests.length} destinos · ${dests.slice(0, 3).join(" · ")}`);
  } else {
    setText("magic-route-summary", events.length ? `${events.length} duties verificados` : "Sin duties detectados");
    setText("magic-dest-code", "");
    setText("magic-dest-city", "");
  }
  setText("magic-subtitle", events.length ? `${events.length} eventos de calendario verificados con husos horarios reales.` : "");
  setText("magic-status", events.length
    ? `${events.length} eventos listos. Pulsa “Importar al calendario” o “Revisar eventos” para verlos uno a uno.`
    : "No se detectó ningún evento en ese roster. Pulsa “Revisar eventos” para ver el texto y los avisos.");
  const exp = $("magic-btn-export");
  if (exp) exp.disabled = events.length === 0;
}

function handleMagicData(text) {
  // Vacío o repetido: se ignora sin avisar (la v2 hacía lo mismo; el
  // bookmarklet manda el texto una vez por BOOTED y otra por onload).
  if (!text || !String(text).trim() || text === lastMagicPayload) return;
  lastMagicPayload = text;
  const input = $("input");
  if (input) input.value = text;
  convert();
  if (isMagicMode) {
    updateMagicStats();
    // Aunque el parseo falle (0 eventos), se avisa: si no, el padre se
    // queda en el cargador y la usuaria no ve ni el error.
    signalMagicReady();
  }
}

// "Revisar eventos": salir de la vista compacta a la vista estándar
// completa (con la vista previa y el .ics), sin salir del iframe.
function enterMagicReview() {
  document.documentElement?.classList.remove("is-magic-mode", "magic-transparent");
  document.body?.classList.remove("magic-transparent");
  if (isMagicEmbedded) document.body?.classList.add("magic-review-embedded");
  const mv = $("magic-view");
  if (mv) { mv.hidden = true; mv.classList.remove("flex"); }
  const std = $("standard-ui-view");
  if (std) std.hidden = false;
  const back = $("btn-back-magic");
  if (back) back.hidden = false;
}

function exitMagicReview() {
  document.documentElement?.classList.add("is-magic-mode", "magic-transparent");
  document.body?.classList.add("magic-transparent");
  document.body?.classList.remove("magic-review-embedded");
  const std = $("standard-ui-view");
  if (std) std.hidden = true;
  const mv = $("magic-view");
  if (mv) { mv.hidden = false; mv.classList.add("flex", "magic-ready"); }
  const back = $("btn-back-magic");
  if (back) back.hidden = true;
}

document.addEventListener("DOMContentLoaded", () => {
  $("btn-paste").addEventListener("click", pasteAndConvert);
  $("btn-convert").addEventListener("click", convert);
  $("btn-example").addEventListener("click", () => { $("input").value = EXAMPLE; convert(); });
  $("btn-clear").addEventListener("click", () => { $("input").value = ""; resetResult(); $("input").focus(); });
  $("btn-import").addEventListener("click", importICS);
  $("btn-download").addEventListener("click", downloadICS);
  $("btn-copy-ics").addEventListener("click", copyICS);
  $("btn-select-all").addEventListener("click", () => setAllIncluded(true));
  $("btn-select-none").addEventListener("click", () => setAllIncluded(false));
  $("btn-bookmarklet").addEventListener("click", copyBookmarklet);
  $("input").addEventListener("paste", () => setTimeout(convert, 150));
  // Mes por defecto: el mes actual (local). Solo se usa si el texto
  // pegado no trae mes ni año (formato antiguo "01 Mon"); si el texto
  // trae fechas completas, el mes del texto manda siempre.
  const mEl = $("month");
  if (mEl && !mEl.value) {
    const n = new Date();
    mEl.value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  }
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
  // ?roster=... : lo usa un Atajo de iOS para abrir la app con el texto ya dentro.
  try {
    const q = new URLSearchParams(location.search).get("roster");
    if (q) { $("input").value = q; setTimeout(convert, 300); }
  } catch { /* ignorar */ }

  // ?magic=true : vista compacta para el iframe del bookmarklet
  // (magicroster / rostercal.click). Mismo protocolo que la v2.
  let magicParam = false;
  try { magicParam = new URLSearchParams(location.search).get("magic") === "true"; } catch { /* ignorar */ }
  isMagicMode = magicParam;
  try { isMagicEmbedded = window.self !== window.top; } catch { isMagicEmbedded = false; }
  if (isMagicMode) {
    document.documentElement?.classList.add("is-magic-mode", "magic-transparent");
    document.body?.classList.add("magic-transparent");
    const std = $("standard-ui-view");
    if (std) std.hidden = true;
    const mv = $("magic-view");
    if (mv) { mv.hidden = false; mv.classList.add("flex"); }
    // En standalone (sin iframe) no hay padre que avise: se marca lista
    // directamente, como hacía la v2 con su fondo blur interno.
    if (isMagicEmbedded) magicPost({ type: "ROSTERCAL_BOOTED" });
    else signalMagicReady();
  }
  if (isMagicMode && isMagicEmbedded) {
    // Clic fuera de la tarjeta o Escape: cerrar el overlay (lo quita el
    // bookmarklet al recibir ROSTERCAL_CLOSE).
    const mv = $("magic-view");
    if (mv) mv.addEventListener("click", (e) => { if (e.target === mv) magicPost({ type: "ROSTERCAL_CLOSE" }); });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") magicPost({ type: "ROSTERCAL_CLOSE" }); });
  }
  window.addEventListener("message", (event) => {
    if (event && event.data && event.data.type === "ROSTER_DATA") handleMagicData(event.data.text);
  });
  $("magic-btn-export")?.addEventListener("click", importICS);
  $("magic-btn-review")?.addEventListener("click", enterMagicReview);
  $("btn-back-magic")?.addEventListener("click", exitMagicReview);
});
