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
  syncReviewEmpty();
  // La tarjeta Magic también se pone a cero (ver updateMagicStats).
  updateMagicStats();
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
  // La vista Magic es la principal: sus estadísticas y su botón de
  // exportar tienen que reflejar lo que se acaba de parsear, venga de
  // donde venga (ROSTER_DATA, pegado manual, ?roster= del Atajo de iOS
  // o "Generar calendario" en Revisar eventos). Antes solo se
  // actualizaban desde handleMagicData, así que con ?roster= la tarjeta
  // mostraba 0 eventos y el botón de importar seguía desactivado aunque
  // el mes ya estaba parseado (cazado en el ciclo 26). El cómo funciona
  // solo se oculta si hay eventos: con un pegado vacío o ilegible, las
  // instrucciones tienen que seguir ahí.
  updateMagicStats();
  if (events.length) hideMagicHowto();
  $("resultCard").hidden = false;
  syncReviewEmpty();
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
  // El botón de exportar de la tarjeta Magic también se apaga cuando
  // no queda ningún evento incluido: sin esto, tras desmarcar todos los
  // eventos en Revisar eventos, el botón seguía activado y compartía
  // un .ics vacío (solo cabeceras, sin eventos) — un archivo muerto
  // que el calendario aceptaba sin decir nada (cazado en el ciclo 29).
  const magicExp = $("magic-btn-export");
  if (magicExp) magicExp.disabled = enabled.length === 0;
  // Y las estadísticas de la tarjeta también se actualizan aquí: sin
  // esto, al desmarcar eventos en Revisar eventos el botón se apagaba
  // pero la tarjeta seguía diciendo "24 eventos" (cazado en el ciclo 30:
  // desmarcar una escala dejaba layovers=2 y eventos=24, y "Ninguno"
  // dejaba eventos=1). refreshICS() es el único sitio por el que pasan
  // todos los cambios de selección (casilla, Todos, Ninguno).
  updateMagicStats();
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
  if (!lastICS) return false;
  // Sin eventos incluidos (todos desmarcados en Revisar eventos), el
  // .ics existe pero está vacío: no se comparte nada y se avisa, en vez
  // de mandar al calendario un archivo sin eventos (ciclo 29).
  if (lastResult && !lastResult.events.some((e) => e.enabled !== false)) {
    showToast("No hay eventos incluidos para importar.", "err");
    return false;
  }
  try {
    const file = new File([lastICS], lastFileName, { type: "text/calendar" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Roster Emirates" });
      showToast("Compartido. Elige Calendario y pulsa Añadir todo.", "ok");
      return true;
    }
  } catch (err) {
    // Cancelar la hoja Compartir (AbortError) NO es un fallo: la usuaria
    // decidió no importar ahora. Antes se caía a la descarga igualmente
    // y el teléfono descargaba un archivo que nadie había pedido
    // (cazado en el ciclo 8). Solo se cae a descarga si compartir falló
    // de verdad (p. ej. NotAllowedError).
    if (err && err.name === "AbortError") { showToast("Importación cancelada.", "err"); return false; }
  }
  downloadICS();
  return true;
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

const BOOKMARKLET = "javascript:(async function(){try{await navigator.clipboard.writeText(document.body.innerText);alert('Roster copiado. Abre RosterCal y pégalo en la tarjeta, en «¿No llegó el roster? Pégalo a mano».');}catch(e){alert('No se pudo copiar: selecciona el texto a mano.');}})();";

async function copyBookmarklet() {
  try {
    await navigator.clipboard.writeText(BOOKMARKLET);
    $("bmStatus").textContent = "Copiado. Pégalo como dirección de un marcador en Safari.";
    showToast("Marcador copiado.", "ok");
  } catch {
    $("bmStatus").textContent = "No se pudo copiar. El código está en el archivo bookmarklet.js del repo.";
    showToast("No se pudo copiar el marcador.", "err");
  }
}

// Aviso de revisión vacía: solo se ve en Revisar eventos cuando aún no
// hay ningún resultado que revisar (ciclo 29: antes, entrar en revisión
// sin roster mostraba la web de pruebas entera — héroe, cuadro de
// pegado, explicaciones — porque era lo único visible).
function syncReviewEmpty() {
  const empty = $("review-empty");
  if (!empty) return;
  const std = $("standard-ui-view");
  const inReview = std ? !std.hidden : false;
  empty.hidden = !(inReview && !lastResult);
}

// Secciones de la vista estándar que eran la web de pruebas: en Revisar
// eventos solo se ve la vista previa (la tarjeta de resultado) y el
// aviso de vacío. El pegado manual vive en la tarjeta Magic; el mes y
// el interruptor de layovers siguen en el DOM (ocultos) porque
// convert() los lee de ahí.
const REVIEW_HIDDEN_SECTIONS = ["sec-hero", "sec-paste", "sec-howto", "sec-hours", "sec-privacy"];

// ---------- Modo Magic (bookmarklet de magicroster / rostercal.click) ----------
// La vista Magic ES la vista principal de la app, SIEMPRE: es lo que se
// abre al pulsar el bookmarklet y también al abrir la app directamente.
// La vista estándar de pegar el roster era la web de pruebas y se quedó
// como principal por accidente (ciclo 25): ahora solo es la pantalla de
// "Revisar eventos". El diseño es el de la v2 (tarjeta de cristal oscura,
// instrumento de vuelo animado, bento de estadísticas), adaptado al motor
// v3. El protocolo no cambia: ROSTERCAL_BOOTED / ROSTER_DATA /
// ROSTERCAL_MAGIC_READY / ROSTERCAL_CLOSE, ?magic=true.
const MAGIC_MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// Si el texto no llega, la tarjeta no puede quedarse invisible (opacity 0
// hasta MAGIC_READY): a los 2 s se muestra igual, con el plan B de pegar
// a mano. Sin esto, el fallback del bookmarklet (mostrar el iframe a los
// 1,8 s) revelaba una tarjeta invisible y la usuaria no podía hacer nada.
const MAGIC_READY_FALLBACK_MS = 2000;
const MAGIC_EXPORT_FEEDBACK_MS = 2400;
let isMagicMode = false; // ?magic=true (protocolo del bookmarklet)
let isMagicEmbedded = false;
let lastMagicPayload = null;
let magicReadySignaled = false;
let magicExportTimer = null;

function magicPost(msg) {
  // Solo hay padre que avisar dentro del iframe del bookmarklet; en
  // standalone (apertura directa) no hay a quién avisar.
  try { if (isMagicEmbedded && window.parent) window.parent.postMessage(msg, "*"); } catch { /* sin padre: no-op */ }
}

function markMagicReadyVisual() {
  $("magic-mode-view")?.classList.add("magic-ready");
}

function signalMagicReady() {
  if (magicReadySignaled) return;
  magicReadySignaled = true;
  const done = () => {
    magicPost({ type: "ROSTERCAL_MAGIC_READY" });
    markMagicReadyVisual();
  };
  // Doble rAF como en la v2 (la tarjeta ya está pintada cuando el padre
  // la muestra); sin rAF (tests) se avisa directamente.
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => requestAnimationFrame(done));
  } else done();
}

function hideMagicHowto() {
  const h = $("magic-howto");
  if (h) h.hidden = true;
}

// Estadísticas de la vista compacta: vuelos, horas de servicio, layovers,
// turnarounds (aparte, como en la v2), días libres, eventos y destinos
// (mismo contenido que la v2, adaptado a la forma de los eventos de la
// v3: kind flight/layover/turnaround y category off para los días libres
// de día completo).
function updateMagicStats() {
  // Sin resultado (tras Limpiar o con el cuadro vacío): las estadísticas
  // se ponen a cero en vez de quedarse con el roster anterior, y el
  // botón de importar se desactiva. Antes, tras Limpiar la tarjeta
  // seguía mostrando 24 eventos con Importar activado, pero al pulsarlo
  // no pasaba nada (importICS rechaza el .ics vacío en silencio): la
  // usuaria veía un botón muerto (cazado en el ciclo 27).
  // Los números cuentan solo los eventos INCLUIDOS: si la usuaria
  // desmarca eventos en Revisar eventos, la tarjeta y el botón de
  // exportar tienen que reflejar lo que se va a importar de verdad
  // (cazado en el ciclo 29: con todo desmarcado, la tarjeta seguía
  // diciendo "1 evento verificado" con Importar activado). El mes del
  // título, en cambio, se saca de TODOS los eventos del roster, para
  // que no vuelva a "Esperando tu roster…" solo por haber excluido
  // eventos.
  const all = lastResult ? lastResult.events : [];
  const events = all.filter((e) => e.enabled !== false);
  const flights = events.filter((e) => e.kind === "flight");
  const layovers = events.filter((e) => e.kind === "layover");
  const turnarounds = events.filter((e) => e.kind === "turnaround");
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
  for (const e of all) monthCounts[e.date.slice(0, 7)] = (monthCounts[e.date.slice(0, 7)] || 0) + 1;
  const top = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top) {
    const [y, mo] = top.split("-").map(Number);
    const name = MAGIC_MONTHS[mo - 1];
    setText("magic-month-title", `${name[0].toUpperCase() + name.slice(1)} ${y}`);
  } else {
    setText("magic-month-title", "Esperando tu roster…");
  }
  setText("stat-flights", String(flights.length));
  setText("stat-hours", `${hours}h`);
  setText("stat-layovers", String(layovers.length));
  setText("stat-turnarounds", String(turnarounds.length));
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
    setText("magic-route-summary", events.length ? `${events.length} duties verificados` : "Emirates Crew Roster");
    setText("magic-dest-code", "INTL");
    setText("magic-dest-city", "Global Network");
  }
  setText("magic-subtitle", all.length && events.length === 0
    ? "Has excluido todos los eventos: no se importará nada."
    : events.length
    ? `${events.length} evento${events.length === 1 ? "" : "s"} de calendario ${events.length === 1 ? "verificado" : "verificados"} con husos horarios reales.`
    : "No se detectó ningún evento en ese roster. Pulsa “Revisar eventos” para ver el texto y los avisos.");
  const exp = $("magic-btn-export");
  if (exp) exp.disabled = events.length === 0;
  updateMagicAlerts();
}

// Avisos en la propia tarjeta Magic: tramos sin interpretar, vuelos
// cancelados y avisos del parser (retrasos, fin de servicio no
// determinado...). Antes solo vivían en la vista de revisión: la
// usuaria, que solo ve la tarjeta Magic, podía pulsar "Importar" sin
// saber que 4 tramos de su mes no entraban (cazado en el ciclo 32 con
// diciembre 2026). La línea es un botón que abre Revisar eventos.
// No cambia con la selección de eventos: habla del parseo, no de lo
// que se va a importar.
function updateMagicAlerts() {
  const el = $("magic-alerts");
  if (!el) return;
  const r = lastResult;
  if (!r) { el.hidden = true; el.textContent = ""; return; }
  const parts = [];
  const nUnp = (r.unparsed || []).length;
  if (nUnp) parts.push(`${nUnp} tramo${nUnp === 1 ? "" : "s"} sin interpretar`);
  const nCxl = (r.cancelled || []).length;
  if (nCxl) parts.push(`${nCxl} vuelo${nCxl === 1 ? "" : "s"} cancelado${nCxl === 1 ? "" : "s"}`);
  const nWarn = (r.warnings || []).length;
  if (nWarn) parts.push(`${nWarn} aviso${nWarn === 1 ? "" : "s"}`);
  if (!parts.length) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.textContent = `⚠️ ${parts.join(" · ")} — Revisar eventos →`;
}

function handleMagicData(text) {
  // Vacío o repetido: se ignora sin avisar (la v2 hacía lo mismo; el
  // bookmarklet manda el texto una vez por BOOTED y otra por onload).
  if (!text || !String(text).trim() || text === lastMagicPayload) return;
  lastMagicPayload = text;
  const input = $("input");
  if (input) input.value = text;
  convert();
  hideMagicHowto();
  updateMagicStats();
  // Aunque el parseo falle (0 eventos), se avisa: si no, el padre se
  // queda en el cargador y la usuaria no ve ni el error.
  if (isMagicMode) signalMagicReady();
}

// Exportar desde Magic: mismo importICS de la vista estándar, con el
// feedback visual de la v2 (botón verde + "¡Exportado!" 2,4 s).
async function onMagicExport() {
  const ok = await importICS();
  if (!ok) return;
  const btn = $("magic-btn-export");
  const label = $("magic-export-label");
  const icon = $("magic-export-icon");
  if (btn) btn.classList.add("is-exported");
  if (label) label.textContent = "¡Exportado al calendario!";
  if (icon) icon.innerHTML = '<path d="M20 6 9 17l-5-5" />';
  clearTimeout(magicExportTimer);
  magicExportTimer = setTimeout(() => {
    if (btn) btn.classList.remove("is-exported");
    if (label) label.textContent = "Importar al calendario";
    if (icon) icon.innerHTML = '<path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M5 20h14" />';
  }, MAGIC_EXPORT_FEEDBACK_MS);
}

// "Revisar eventos": salir de la vista compacta a la vista estándar
// completa (con la vista previa y el .ics), sin salir del iframe.
// En revisión solo se ve la vista previa: las secciones de la web de
// pruebas (héroe, pegado, explicaciones) se ocultan — la usuaria solo
// debe ver la tarjeta Magic y, para revisar, su vista previa (ciclo 29).
// Si aún no hay resultado, se muestra el aviso de revisión vacía.
function enterMagicReview() {
  document.documentElement?.classList.remove("is-magic-mode", "magic-transparent");
  document.body?.classList.remove("magic-transparent");
  if (isMagicEmbedded) document.body?.classList.add("magic-review-embedded");
  const mv = $("magic-mode-view");
  if (mv) mv.hidden = true;
  const std = $("standard-ui-view");
  if (std) std.hidden = false;
  for (const id of REVIEW_HIDDEN_SECTIONS) { const s = $(id); if (s) s.hidden = true; }
  syncReviewEmpty();
  const back = $("btn-back-magic");
  if (back) back.hidden = false;
  const blur = $("magic-bg-blur");
  if (blur) blur.hidden = true;
}

function exitMagicReview() {
  document.documentElement?.classList.add("is-magic-mode", "magic-transparent");
  document.body?.classList.add("magic-transparent");
  document.body?.classList.remove("magic-review-embedded");
  const std = $("standard-ui-view");
  if (std) std.hidden = true;
  for (const id of REVIEW_HIDDEN_SECTIONS) { const s = $(id); if (s) s.hidden = false; }
  syncReviewEmpty();
  const mv = $("magic-mode-view");
  if (mv) { mv.hidden = false; mv.classList.add("magic-ready"); }
  const back = $("btn-back-magic");
  if (back) back.hidden = true;
  const blur = $("magic-bg-blur");
  if (blur) blur.hidden = isMagicEmbedded;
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

  // La vista Magic es la principal SIEMPRE (ciclo 25): se muestra al
  // abrir la app, con o sin ?magic=true. El parámetro solo sigue
  // mandando en el protocolo del bookmarklet (ROSTERCAL_BOOTED).
  let magicParam = false;
  try { magicParam = new URLSearchParams(location.search).get("magic") === "true"; } catch { /* ignorar */ }
  isMagicMode = magicParam;
  try { isMagicEmbedded = window.self !== window.top; } catch { isMagicEmbedded = false; }
  document.documentElement?.classList.add("is-magic-mode", "magic-transparent");
  document.body?.classList.add("magic-transparent");
  const std = $("standard-ui-view");
  if (std) std.hidden = true;
  const mv = $("magic-mode-view");
  if (mv) mv.hidden = false;
  const blur = $("magic-bg-blur");
  if (blur) blur.hidden = isMagicEmbedded;
  if (isMagicEmbedded) {
    // Embebido: el padre es el bookmarklet. Si el texto no llega, la
    // tarjeta se muestra igual a los 2 s (ver MAGIC_READY_FALLBACK_MS).
    setTimeout(() => { if (!magicReadySignaled) markMagicReadyVisual(); }, MAGIC_READY_FALLBACK_MS);
    if (isMagicMode) magicPost({ type: "ROSTERCAL_BOOTED" });
  } else {
    // Apertura directa: fondo blur propio, cómo funciona el flujo real
    // (no el pegado: eso era la web de pruebas) y vista lista.
    const howto = $("magic-howto");
    if (howto) howto.hidden = false;
    signalMagicReady();
  }
  if (isMagicEmbedded) {
    // Clic fuera de la tarjeta o Escape: cerrar el overlay (lo quita el
    // bookmarklet al recibir ROSTERCAL_CLOSE).
    if (mv) mv.addEventListener("click", (e) => { if (e.target === mv) magicPost({ type: "ROSTERCAL_CLOSE" }); });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") magicPost({ type: "ROSTERCAL_CLOSE" }); });
  }
  window.addEventListener("message", (event) => {
    if (event && event.data && event.data.type === "ROSTER_DATA") handleMagicData(event.data.text);
  });
  $("magic-btn-export")?.addEventListener("click", onMagicExport);
  $("magic-btn-review")?.addEventListener("click", enterMagicReview);
  $("magic-alerts")?.addEventListener("click", enterMagicReview);
  $("btn-back-magic")?.addEventListener("click", exitMagicReview);
  // Plan B si el bookmarklet no manda el texto (modal vacío, selector
  // cambiado, ROSTER_DATA perdido): pegar a mano dentro de la tarjeta
  // Magic, sin salir del iframe. Usa el mismo camino que ROSTER_DATA
  // (parseo + estadísticas + MAGIC_READY), así que el padre muestra la
  // tarjeta igual que con el flujo automático (cazado en el ciclo 25:
  // sin esto, si no llegaba el texto la usuaria se quedaba en "Leyendo
  // tu roster…" sin ninguna forma de continuar).
  $("magic-btn-manual")?.addEventListener("click", () => {
    const box = $("magic-manual-box");
    if (!box) return;
    box.hidden = !box.hidden;
    if (!box.hidden) $("magic-manual-input")?.focus();
  });
  $("magic-btn-manual-go")?.addEventListener("click", () => {
    const t = $("magic-manual-input")?.value || "";
    if (!t.trim()) {
      const st = $("magic-subtitle");
      if (st) st.textContent = "Pega primero el texto del roster.";
      return;
    }
    handleMagicData(t);
    const inputEl = $("magic-manual-input");
    if (inputEl) inputEl.value = "";
    const box = $("magic-manual-box");
    if (box) box.hidden = true;
  });
  // Pegar del portapapeles dentro de la tarjeta Magic: el mismo camino
  // que ROSTER_DATA (parseo + estadísticas + MAGIC_READY), sin salir
  // del iframe. Si el navegador no deja leer el portapapeles, se avisa
  // y se deja el cuadro abierto para pegar a mano (ciclo 29).
  $("magic-btn-manual-paste")?.addEventListener("click", async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) { showToast("El portapapeles está vacío. Copia primero el roster en SharePoint.", "err"); return; }
      handleMagicData(t);
      const inputEl = $("magic-manual-input");
      if (inputEl) inputEl.value = "";
      const box = $("magic-manual-box");
      if (box) box.hidden = true;
    } catch {
      showToast("El navegador no dejó leer el portapapeles. Pega el texto a mano en el cuadro.", "err");
      $("magic-manual-input")?.focus();
    }
  });
  // El marcador plan B también se copia desde la tarjeta Magic: antes
  // solo vivía en la sección de pruebas, que en revisión ya no se ve.
  $("magic-btn-bookmarklet")?.addEventListener("click", copyBookmarklet);
});
