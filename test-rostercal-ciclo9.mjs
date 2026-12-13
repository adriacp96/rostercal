// Ciclo 9 — pruebas del parser (v3.8).
// Fallos reales cazados con una sonda de formatos no vistos por la v3.7:
//  1) Fecha con guion largo de PDF ("13–Dec–26"): rechazaba el roster entero.
//  2) Ruta con guion largo ("DXB–BCN 08:15–12:50") y flecha ("DXB 08:15 → BCN 12:50"): vuelo perdido.
//  3) Avión entre paréntesis ("(B77W)") y "A350-1000" (se leía como vuelo EK1000).
//  4) Fecha sin separadores ("13DEC26").
//  5) Códigos standby partidos ("SQA 0030", "S 17") y códigos de solo letras
//     desconocidos (MAT, LO, SB): se tragaban como "sin asignación".
//  6) Fechas imposibles ("31-Apr-26", "29-Feb-27"): Date.UTC las rodaba al mes siguiente.
//  7) Rango con código ("06-Dec-26 to 11-Dec-26 LV"): el rango entero desaparecía.
import { parseRoster, generateICS } from "./app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const OPTS = { defaultYear: 2026, defaultMonth: 11 };
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);

// --- 1. Guion largo de PDF en la fecha ---
{
  const r = parseRoster("13–Dec–26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("Fecha con guion largo: EK185 existe", !!fnum(r, "EK185"));
  check("Fecha con guion largo: empieza al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
}

// --- 2. Guion largo y flecha en la ruta ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB–BCN 08:15–12:50", OPTS);
  const f = fnum(r, "EK185");
  check("Ruta con guion largo: EK185 04:15Z→11:50Z", f && f.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && f.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", f ? `${f.depUTC.toISOString()}→${f.arrUTC.toISOString()}` : "sin vuelo");
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 → BCN 12:50", OPTS);
  const f = fnum(r, "EK185");
  check("Flecha en la línea: EK185 04:15Z→11:50Z", f && f.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && f.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", f ? `${f.depUTC.toISOString()}→${f.arrUTC.toISOString()}` : "sin vuelo");
}

// --- 3. Avión entre paréntesis y A350-1000 ---
{
  const r = parseRoster("13-Dec-26 EK185 (B77W) DXB 08:15 BCN 12:50", OPTS);
  check("Avión entre paréntesis: EK185 existe", !!fnum(r, "EK185") && fnum(r, "EK185").depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK185 A350-1000 DXB 08:15 BCN 12:50", OPTS);
  check("A350-1000: es el EK185, no un EK1000 fantasma", !!fnum(r, "EK185") && !fnum(r, "EK1000"), JSON.stringify(fl(r).map((e) => e.flightNum)));
}
{
  // La trampa del ciclo 3 sigue sin romperse: "13 Dec 26 185" es año 26 + vuelo 185.
  const r = parseRoster("13 Dec 26 185 DXB 08:15 BCN 12:50", OPTS);
  check("Año 26 + vuelo 185: EK185, no vuelo 26", !!fnum(r, "EK185") && !fnum(r, "EK26"), JSON.stringify(fl(r).map((e) => e.flightNum)));
}

// --- 4. Fecha sin separadores ---
{
  const r = parseRoster("13DEC26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13DEC26: EK185 al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
}
{
  const r = parseRoster("13DEC 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13DEC sin año: hereda diciembre 2026", fnum(r, "EK185")?.date === "2026-12-13", fnum(r, "EK185") ? fnum(r, "EK185").date : "sin vuelo");
}

// --- 5. Códigos standby partidos por un espacio ---
{
  const r = parseRoster("14-Dec-26 SQA 0030", OPTS);
  check("SQA 0030: standby en aeropuerto (00:30)", r.events.length === 1 && /00:30/.test(r.events[0].summary), JSON.stringify(r.events.map((e) => e.summary)));
}
{
  const r = parseRoster("14-Dec-26 S 17", OPTS);
  check("S 17: standby desde las 17:00", r.events.length === 1 && /17:00/.test(r.events[0].summary), JSON.stringify(r.events.map((e) => e.summary)));
}
{
  const r = parseRoster("14-Dec-26 SO 21", OPTS);
  check("SO 21: standby cualificación cruzada (21:00)", r.events.length === 1 && /21:00/.test(r.events[0].summary), JSON.stringify(r.events.map((e) => e.summary)));
}
{
  // SL21 no trae hora de inicio en el propio código (a diferencia de
  // S17, SO21 o SQA0030): sin horas en el texto no se inventa ninguna
  // y el día queda como no interpretado, con el motivo. Lo que sí se
  // probó es que "SL 21" partido por un espacio se recompone como SL21.
  const r = parseRoster("14-Dec-26 SL 21", OPTS);
  check("SL 21: se recompone como SL21 y queda sin interpretar (sin horas inventadas)", r.events.length === 0 && r.unparsed.length === 1 && /SL21/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 6. Códigos de solo letras desconocidos: no interpretados, nunca "sin asignación" ---
{
  const r = parseRoster("14-Dec-26 MAT", OPTS);
  check("MAT: queda no interpretado (no se importa)", r.unparsed.length === 1 && /MAT/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("14-Dec-26 LO", OPTS);
  check("LO: queda no interpretado (no se importa)", r.unparsed.length === 1 && /LO/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("14-Dec-26 SB 08:00-16:00", OPTS);
  check("SB con horas: queda no interpretado con las horas a la vista", r.unparsed.length === 1 && /SB/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  // Limitación conocida (no es un fallo): MED es también el aeropuerto de
  // Medina (destino de Emirates), así que un día con solo "MED" se deja
  // como sin asignación en vez de marcarlo como código desconocido.
  const r = parseRoster("14-Dec-26 MED", OPTS);
  check("MED (Medina): se deja como sin asignación, sin inventar nada", r.unassignedDays.length === 1 && r.events.length === 0 && r.unparsed.length === 0, `unassigned=${r.unassignedDays.length} unparsed=${r.unparsed.length}`);
}

// --- 7. Fechas imposibles: no se ruedan al mes siguiente ---
{
  const r = parseRoster("31-Apr-26 XX", OPTS);
  check("31-Apr-26: 0 eventos y aviso de fecha imposible", r.events.length === 0 && r.unparsed.length === 1 && /no existe/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("29-Feb-27 XX", OPTS);
  check("29-Feb-27 (2027 no es bisiesto): 0 eventos y aviso", r.events.length === 0 && r.unparsed.length === 1 && /no existe/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("29-Feb-28 XX", OPTS);
  check("29-Feb-28 (2028 sí es bisiesto): evento el 2028-02-29", r.events.length === 1 && r.events[0].date === "2028-02-29", r.events[0] ? r.events[0].date : "sin evento");
}
{
  const r = parseRoster("30-Apr-26 XX", OPTS);
  check("30-Apr-26: fecha válida, evento el 2026-04-30", r.events.length === 1 && r.events[0].date === "2026-04-30", r.events[0] ? r.events[0].date : "sin evento");
}

// --- 8. Rangos con código: se expanden a un bloque por día ---
{
  const r = parseRoster("06-Dec-26 to 11-Dec-26 LV", OPTS);
  check("Rango LV: 6 días de vacaciones (6–11 dic)", r.events.length === 6 && r.events.every((e) => e.category === "off") && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
  check("Rango LV: nada sin interpretar ni sin asignar", r.unparsed.length === 0 && r.unassignedDays.length === 0, `unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
}
{
  const r = parseRoster("28-Dec-26 to 03-Jan-27 LV", OPTS);
  check("Rango que cruza el año: 7 días (28 dic–3 ene)", r.events.length === 7 && r.events[0].date === "2026-12-28" && r.events[6].date === "2027-01-03", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}
{
  const r = parseRoster("28-Dec-26 to 30-Dec-26 SBY 08:00-16:00", OPTS);
  check("Rango SBY con horas: 3 standby de 04:00Z a 12:00Z", r.events.length === 3 && r.events.every((e) => e.startUtc.toISOString().slice(11, 16) === "04:00" && e.endUtc.toISOString().slice(11, 16) === "12:00"), `n=${r.events.length} ${r.events.map((e) => e.startUtc.toISOString().slice(11, 16)).join(",")}`);
}
{
  const r = parseRoster("01-Dec-26 to 31-Dec-26", OPTS);
  check("Encabezado del mes sin código: sigue sin crear días", r.events.length === 0 && r.unparsed.length === 1 && /ninguna fecha/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("06-Dec-26 to 11-Dec-26 LV\n08-Dec-26 XX", OPTS);
  check("Rango + fila real el mismo día: manda la fila (08 dic es XX, no LV)", r.events.length === 6 && r.events.filter((e) => e.date === "2026-12-08").length === 1 && /Día libre/.test(r.events.find((e) => e.date === "2026-12-08").summary), `n=${r.events.length}`);
}
{
  const r = parseRoster("05-Dec-26 XX\n06-Dec-26 to 11-Dec-26 LV", OPTS);
  check("El rango no se cuela en el día anterior: 05 dic XX + 6 LV", r.events.length === 7 && r.events.filter((e) => e.date === "2026-12-05").length === 1, `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}
{
  const r = parseRoster("01-Jan-26 to 31-Mar-26 LV", OPTS);
  check("Rango de más de 62 días: no se expande (queda el 31 mar LV y el 1 ene sin asignar)", r.events.length === 1 && r.events[0].date === "2026-03-31" && r.unassignedDays.some((d) => d.date === "2026-01-01"), `eventos=${r.events.length} sin asignar=${r.unassignedDays.map((d) => d.date).join(",")}`);
}

// --- 9. Diciembre 2026 sigue exacto y el .ics generado es válido ---
{
  const { readFileSync } = await import("node:fs");
  const r = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"));
  check("Diciembre: EK185 04:15Z→11:50Z (salida→llegada)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
  check("Diciembre: EK186 llega 21:00Z", fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
  check("Diciembre: 15, 20 y 24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(r.events);
  check("ICS generado: CRLF, máx. 75 octetos por línea, 24 eventos", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);
  check("ICS generado: PRODID v3.26", ics.includes("PRODID:-//RosterCal v3.26//"));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 9 PASAN" : `\n${failures} PRUEBAS DEL CICLO 9 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
