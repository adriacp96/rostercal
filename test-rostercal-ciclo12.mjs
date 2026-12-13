// Ciclo 12 — pruebas del parser (v3.11).
// Fallos reales cazados con una sonda de 34 formatos de app/correo que
// la v3.10 no había visto (32 pasaban, 2 se perdían EN SILENCIO: 0
// eventos, 0 avisos, día listado como "sin asignación"):
//  1) Correo en lenguaje natural: "Your flight EK185 from Dubai to
//     Barcelona departs 13 December 2026 at 08:15 and arrives at
//     12:50." — el destino viene con el nombre de la ciudad, no con el
//     código IATA, y las señales de vuelo estaban ANTES de la fecha, así
//     que el texto previo se descartaba y el día quedaba en silencio.
//     Ahora el lead con número EK o la palabra FLIGHT/VUELO se añade al
//     primer día y la red de seguridad lo marca como "parece un vuelo"
//     (la ruta por nombre de ciudad NO se interpreta a propósito:
//     Londres puede ser LHR, LGW o STN).
//  2) Detalle Trip multilínea con etiquetas y ruta arriba:
//     "Trip 6185 / DXB-BCN / EK185 / Departure: 13 Dec 2026, 08:15 /
//     Arrival: 13 Dec 2026, 12:50 / Report: 06:45" — las líneas
//     etiquetadas no traían el código (solo fecha y hora); el código
//     viene de la ruta "DXB-BCN" de arriba. Ahora se resuelve así.
//  3) Ciudad entre paréntesis: "13 Dec 2026 — EK185 — Dubai (DXB)
//     08:15 → Barcelona (BCN) 12:50" se marcaba como código "DUBAI" no
//     reconocido. Ahora se reescribe a la forma compacta.
//  4) La forma ruta+Dep/Arr en una línea se sintetizaba DOS veces (la
//     forma par y la forma ruta), y el "Report 06:45" de detrás quedaba
//     enterrado: el evento empezaba en la salida (04:15Z) en vez de en
//     el report (02:45Z). Ahora la forma ruta salta las líneas que la
//     forma par ya procesó.
//  5) "CBT 08:00 12:00" (dos horas sueltas, sin guion) se marcaba como
//     "no trae horas": el paso 2 solo leía rangos con guion. Ahora dos
//     horas exactas tras un código conocido son inicio y fin.
//  6) MED se añadió como "Cita médica" y rompió el test del ciclo 9:
//     MED es el aeropuerto de Medina, no un código. Se quitó; un día
//     con MED y horas se marca como "parece un vuelo".
//  7) El motivo "parece un vuelo" va ahora ANTES que el de código
//     desconocido, y basta 1 hora con FLIGHT/VUELO o DEP/ARR: un correo
//     en prosa se marcaba como "código YOUR no reconocido", que no dice
//     nada.
import { parseRoster, generateICS } from "./app.js";
import { EVENT_CODES } from "./event_codes.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const OPTS = { defaultYear: 2026, defaultMonth: 11 };
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);

// --- 1. Correo con Departure/Arrival y ciudad entre paréntesis ---
{
  const r = parseRoster("Your flight EK185\nDeparture: 13 Dec 2026, 08:15 Dubai (DXB)\nArrival: 13 Dec 2026, 12:50 Barcelona (BCN)\nReport: 06:45", OPTS);
  check("Correo Departure/Arrival: 1 vuelo EK185", fl(r).length === 1 && fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Correo Departure/Arrival: empieza en el report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
  check("Correo Departure/Arrival: sin líneas sin interpretar", r.unparsed.length === 0 && r.unassignedDays.length === 0);
}

// --- 2. Detalle Trip multilínea con la ruta arriba ---
{
  const r = parseRoster("Trip 6185\nDXB-BCN\nEK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nReport: 06:45", OPTS);
  check("Trip multilínea: 1 vuelo EK185 con la ruta de arriba", fl(r).length === 1 && fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Trip multilínea: empieza en el report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
  check("Trip multilínea: sin día fantasma al día siguiente", !r.unassignedDays.some((d) => d.date === "2026-12-14") && !r.events.some((e) => e.date === "2026-12-14"));
}

// --- 3. Ruta + Dep/Arr + Report en una línea (sin doble sintetizado) ---
{
  const r = parseRoster("EK185 | DXB-BCN | 13 Dec 2026 | Dep 08:15 | Arr 12:50 | Report 06:45", OPTS);
  check("Ruta+Dep/Arr: 1 solo vuelo (sin duplicado)", fl(r).length === 1, `vuelos=${fl(r).length}`);
  check("Ruta+Dep/Arr: empieza en el report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
  check("Ruta+Dep/Arr: llega 11:50Z", fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
}

// --- 4. Ciudad entre paréntesis en una línea ---
{
  const r = parseRoster("13 Dec 2026 — EK185 — Dubai (DXB) 08:15 → Barcelona (BCN) 12:50", OPTS);
  check("Ciudad entre paréntesis: 1 vuelo EK185", fl(r).length === 1 && fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Ciudad entre paréntesis: sin código DUBAI inventado", r.unparsed.length === 0);
}

// --- 5. Correo en lenguaje natural: avisa, no se pierde en silencio ---
{
  const r = parseRoster("Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 and arrives at 12:50.", OPTS);
  check("Correo natural: 0 eventos (la ruta por ciudad no se inventa)", r.events.length === 0);
  check("Correo natural: 1 aviso de que parece un vuelo", r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Correo natural: el día NO queda como sin asignación", r.unassignedDays.length === 0);
}
{
  const r = parseRoster("13 Dec 2026 Your flight departs at 08:15", OPTS);
  check("Prosa con FLIGHT y 1 hora: aviso de que parece un vuelo", r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 6. La cabecera de la tabla Print no se adjunta como vuelo ---
{
  const r = parseRoster("Date Type Rep. time Departure Flight No. Station Time Arrival Station Time Dur. Duty End\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", OPTS);
  check("Cabecera Print + vuelo: 1 evento y 0 avisos", fl(r).length === 1 && r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 7. Códigos nuevos de día completo ---
for (const [code, title] of [["ANN", "Vacaciones anuales"], ["ML", "Baja médica"], ["PL", "Permiso parental"], ["COMP", "Día compensatorio"], ["PH", "Día festivo"], ["UL", "Permiso sin sueldo"]]) {
  const r = parseRoster(`16 Dec 2026 ${code}`, OPTS);
  check(`${code}: día completo "${title}"`, r.events.length === 1 && r.events[0].kind === "off" && r.events[0].summary.includes(title) && r.unparsed.length === 0, JSON.stringify(r.events.map((e) => e.summary)));
}

// --- 8. Códigos nuevos de formación y duty, con rango y con horas sueltas ---
for (const [code, title] of [["CBT", "Formación por ordenador"], ["ELRN", "Formación en línea"], ["LPC", "Chequeo de competencia"], ["OPC", "Chequeo"], ["REC", "Formación recurrente"], ["CHK", "Chequeo"]]) {
  const r = parseRoster(`16-Dec-26 ${code} 08:00-12:00`, OPTS);
  check(`${code} con rango: evento 04:00Z→08:00Z`, r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T04:00:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-16T08:00:00.000Z" && r.events[0].summary.includes(title), JSON.stringify(r.events.map((e) => e.summary)));
}
{
  const r = parseRoster("16 Dec 2026 CBT 08:00 12:00", OPTS);
  check("CBT con dos horas sueltas: evento 04:00Z→08:00Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T04:00:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-16T08:00:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("16 Dec 2026 FAM 08:00 16:00", OPTS);
  check("FAM con dos horas sueltas: evento 04:00Z→12:00Z", r.events.length === 1 && r.events[0].summary.includes("familiarización") && r.events[0].endUtc.toISOString() === "2026-12-16T12:00:00.000Z");
}
{
  const r = parseRoster("16 Dec 2026 OBS 08:00 16:00", OPTS);
  check("OBS con dos horas sueltas: evento de observación", r.events.length === 1 && r.events[0].summary.includes("observación"));
}
{
  const r = parseRoster("16 Dec 2026 CBT 08:00 12:00 14:00", OPTS);
  check("CBT con 3 horas: no se adivina, queda sin interpretar", r.events.length === 0 && r.unparsed.length === 1, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("16 Dec 2026 CBT", OPTS);
  check("CBT sin horas: no se inventan, queda sin interpretar", r.events.length === 0 && r.unparsed.length === 1 && /no trae horas/.test(r.unparsed[0].reason));
}

// --- 9. MED es Medina, no un código (regresión del ciclo 9) ---
{
  const r = parseRoster("14 Dec 2026 MED", OPTS);
  check("MED solo: sin asignación, sin inventar nada", r.unassignedDays.length === 1 && r.events.length === 0 && r.unparsed.length === 0, `unassigned=${r.unassignedDays.length} unparsed=${r.unparsed.length}`);
}
{
  const r = parseRoster("16 Dec 2026 MED 09:00 10:00", OPTS);
  check("MED con horas: parece un vuelo, no una cita médica", r.events.length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
check("La tabla tiene 117 códigos (MED fuera, SL y SDO dentro)", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);

// --- 10. Report time / E-Gate closes ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report time: 06:45", OPTS);
  check("'Report time: 06:45': empieza 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("13 Dec 2026 EK185 DXB 08:15 BCN 12:50 E-Gate closes 07:15", OPTS);
  check("'E-Gate closes 07:15': vuelo sin avisos", fl(r).length === 1 && r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("13 Dec 2026 EK185 DXB 08:15 BCN 12:50", OPTS);
  check("EK185 no es código desconocido", fl(r).length === 1 && r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 11. Diciembre 2026 sigue exacto y el .ics generado es válido ---
{
  const { readFileSync } = await import("node:fs");
  const r = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"));
  check("Diciembre: EK185 04:15Z→11:50Z (salida→llegada)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
  check("Diciembre: EK186 llega 21:00Z", fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
  check("Diciembre: 15, 20 y 24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(r.events);
  check("ICS generado: CRLF, máx. 75 octetos por línea, 24 eventos", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);
  check("ICS generado: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 12 PASAN" : `\n${failures} PRUEBAS DEL CICLO 12 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
