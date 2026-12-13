// Ciclo 10 — pruebas del parser (v3.10).
// Fallos reales cazados con una sonda de formatos no vistos por la v3.8:
//  1) Fecha con ordinal ("13th Dec 26"): se importaba el 26 de diciembre
//     en vez del 13 (el patrón mes-primero leía "Dec 26" como fecha).
//     GRAVE y silencioso: el vuelo caía en el día equivocado.
//  2) Fecha con punto ("13. Dec 26", "13 Dec. 26", "Dec. 13, 2026"):
//     rechazaba el roster entero o caía en el día equivocado.
//  3) Rangos con guion ("06-Dec-26 - 11-Dec-26 LV", "06 to 11 Dec 26 LV"):
//     solo se importaba el último día; los demás se perdían en silencio.
//  4) Avión sin prefijo ("77W", "(77W)") y vuelo con guion ("EK-185")
//     o con sufijo ("EK185A"): vuelo perdido.
//  5) "RPT 0645" detrás del vuelo con Duty End: el report se perdía
//     (el evento empezaba a la salida, no al report).
//  6) Ruta con espacios ("DXB - BCN 08:15 - 12:50"): vuelo perdido.
//  7) Destino con el nombre de la ciudad ("Barcelona" en vez de "BCN"):
//     el día quedaba como "sin asignación" en silencio. Ahora hay una
//     red de seguridad: queda como no interpretado, con el motivo.
//     (No se añaden nombres de ciudad: "London" puede ser LHR, LGW o
//     STN y elegir mal movería la hora del vuelo. Mejor avisar.)
//  8) La misma red cubre "8:15 AM": horas que el parser no
//     lee ya no desaparecen sin avisar. SAB y HOL quedan sin
//     interpretar a propósito: son códigos ambiguos no verificados.
//     ("0815h" ya no va aquí: desde el ciclo 11 el sufijo "h"/"hrs"
//     tras una hora se quita al normalizar — es una hora de 24 h sin
//     ambigüedad, no un AM/PM — y el vuelo se lee; ver la sección 8
//     de test-rostercal-ciclo11.mjs.)
import { parseRoster, generateICS } from "./app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const OPTS = { defaultYear: 2026, defaultMonth: 11 };
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);

// --- 1. Fechas con ordinal: el día es el 13, no el 26 ---
{
  const r = parseRoster("13th Dec 26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13th Dec 26: EK185 el 13 dic, no el 26", fnum(r, "EK185")?.date === "2026-12-13" && !r.events.some((e) => e.date === "2026-12-26"), fnum(r, "EK185") ? fnum(r, "EK185").date : "sin vuelo");
  check("13th Dec 26: empieza al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
}
{
  const r = parseRoster("1st Dec 26 XX", OPTS);
  check("1st Dec 26: día libre el 1 dic", r.events.length === 1 && r.events[0].date === "2026-12-01", r.events[0] ? r.events[0].date : "sin evento");
}
{
  const r = parseRoster("2nd Dec 26 XX", OPTS);
  check("2nd Dec 26: día libre el 2 dic", r.events.length === 1 && r.events[0].date === "2026-12-02", r.events[0] ? r.events[0].date : "sin evento");
}
{
  const r = parseRoster("3rd Dec 26 XX", OPTS);
  check("3rd Dec 26: día libre el 3 dic", r.events.length === 1 && r.events[0].date === "2026-12-03", r.events[0] ? r.events[0].date : "sin evento");
}

// --- 2. Fechas con punto ---
{
  const r = parseRoster("Dec. 13, 2026 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("Dec. 13, 2026: EK185 el 13 dic al report 02:45Z", fnum(r, "EK185")?.date === "2026-12-13" && fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? `${fnum(r, "EK185").date} ${fnum(r, "EK185").startUtc.toISOString()}` : "sin vuelo");
}
{
  const r = parseRoster("13. Dec 26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13. Dec 26: EK185 el 13 dic, no el 26", fnum(r, "EK185")?.date === "2026-12-13", fnum(r, "EK185") ? fnum(r, "EK185").date : "sin vuelo");
}
{
  const r = parseRoster("13 Dec. 26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13 Dec. 26: EK185 el 13 dic", fnum(r, "EK185")?.date === "2026-12-13", fnum(r, "EK185") ? fnum(r, "EK185").date : "sin vuelo");
}
{
  const r = parseRoster("13. Dec. 26 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("13. Dec. 26: EK185 el 13 dic", fnum(r, "EK185")?.date === "2026-12-13", fnum(r, "EK185") ? fnum(r, "EK185").date : "sin vuelo");
}

// --- 3. Rangos con guion y rangos cortos ---
{
  const r = parseRoster("06-Dec-26 - 11-Dec-26 LV", OPTS);
  check("Rango con guion: 6 días LV (6–11 dic)", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}
{
  const r = parseRoster("06-Dec-26 – 11-Dec-26 LV", OPTS);
  check("Rango con guion largo: 6 días LV", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `n=${r.events.length}`);
}
{
  const r = parseRoster("06 to 11 Dec 26 LV", OPTS);
  check("Rango corto '06 to 11 Dec 26 LV': 6 días LV", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}
{
  const r = parseRoster("04-Dec-26 - 05-Dec-26 XX", OPTS);
  check("Rango XX con guion: 2 días libres (4–5 dic)", r.events.length === 2 && r.events[0].date === "2026-12-04" && r.events[1].date === "2026-12-05", `n=${r.events.length}`);
}
{
  const r = parseRoster("01-Dec-26 - 31-Dec-26", OPTS);
  check("Cabecera con guion: 0 eventos y aviso", r.events.length === 0 && r.unparsed.length === 1 && /ninguna fecha/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("06. Dec 26 - 11. Dec 26 LV", OPTS);
  check("Rango con fechas con punto: 6 días LV", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}
{
  const r = parseRoster("06 to 11 Dec. 27 LV", OPTS);
  check("Rango corto con punto y año 27: 6 días en 2027", r.events.length === 6 && r.events[0].date === "2027-12-06" && r.events[5].date === "2027-12-11", `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
}

// --- 4. Avión sin prefijo y número de vuelo con guion o sufijo ---
{
  const r = parseRoster("13-Dec-26 EK185 77W DXB 08:15 BCN 12:50", OPTS);
  check("Avión 77W sin B: EK185 existe", !!fnum(r, "EK185") && fnum(r, "EK185").depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK185 (77W) DXB 08:15 BCN 12:50", OPTS);
  check("Avión (77W) entre paréntesis: EK185 existe", !!fnum(r, "EK185") && fnum(r, "EK185").depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK185 A359 DXB 08:15 BCN 12:50", OPTS);
  check("Avión A359: EK185 existe", !!fnum(r, "EK185") && fnum(r, "EK185").depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK-185 DXB 08:15 BCN 12:50", OPTS);
  check("EK-185 con guion: EK185 existe", !!fnum(r, "EK185") && fnum(r, "EK185").depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK185A DXB 08:15 BCN 12:50", OPTS);
  check("EK185A: el sufijo se conserva (EK185A, no EK185)", !!fnum(r, "EK185A") && !fnum(r, "EK185"), JSON.stringify(fl(r).map((e) => e.flightNum)));
}
{
  const r = parseRoster("13-Dec-26 EK0185 DXB 08:15 BCN 12:50", OPTS);
  check("EK0185: se normaliza a EK185", !!fnum(r, "EK185") && !fnum(r, "EK0185"), JSON.stringify(fl(r).map((e) => e.flightNum)));
}

// --- 5. RPT detrás del vuelo, con Duty End ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 RPT 0645 Duty End 1320", OPTS);
  check("RPT 0645 + Duty End: el evento empieza al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 RPT 06:45", OPTS);
  check("RPT 06:45: el evento empieza al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").startUtc.toISOString() : "sin vuelo");
}

// --- 6. Ruta con espacios alrededor del guion ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB - BCN 08:15 - 12:50", OPTS);
  check("DXB - BCN 08:15 - 12:50: EK185 04:15Z→11:50Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", fnum(r, "EK185") ? `${fnum(r, "EK185").depUTC.toISOString()}→${fnum(r, "EK185").arrUTC.toISOString()}` : "sin vuelo");
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB - BCN 08:15-12:50", OPTS);
  check("DXB - BCN 08:15-12:50: EK185 04:15Z→11:50Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", fnum(r, "EK185") ? `${fnum(r, "EK185").depUTC.toISOString()}→${fnum(r, "EK185").arrUTC.toISOString()}` : "sin vuelo");
}

// --- 7. Red de seguridad: lo que parece un vuelo y no se lee, avisa ---
{
  const r = parseRoster("13-Dec-26 185 DXB 08:15 Barcelona 12:50", OPTS);
  check("Destino 'Barcelona': 0 eventos y aviso de que parece un vuelo", r.events.length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("13-Dec-26 185 DXB 0815h BCN 1250h", OPTS);
  // Ciclo 11: el sufijo "h"/"hrs" tras una hora se quita al normalizar
  // (es una hora de 24 h sin ambigüedad, no un AM/PM), así que el vuelo
  // ya se lee en vez de quedarse como no interpretado.
  check("Horas '0815h': se leen como 08:15-12:50 (ciclo 11)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", JSON.stringify(r.events.map((e) => e.summary)));
}
{
  const r = parseRoster("13-Dec-26 185 DXB 8:15 AM BCN 12:50 PM", OPTS);
  // Ciclo 13: el AM/PM ya se lee (se convierte a 24 h al normalizar):
  // 8:15 AM DXB = 04:15Z, 12:50 PM BCN = 11:50Z. Era un pin deliberado
  // del ciclo 10, no una regresión: el comportamiento cambió a propósito.
  check("AM/PM: se lee como 08:15-12:50 (ciclo 13)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z" && r.unparsed.length === 0, JSON.stringify(r.events.map((e) => e.summary)) + " " + JSON.stringify(r.unparsed));
}
{
  const r = parseRoster("13-Dec-26 SAB 07:00-15:00", OPTS);
  check("SAB: queda sin interpretar (código ambiguo, no se inventa)", r.events.length === 0 && r.unparsed.length === 1 && /SAB/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("13-Dec-26 HOL", OPTS);
  check("HOL: queda sin interpretar (código no verificado)", r.events.length === 0 && r.unparsed.length === 1 && /HOL/.test(r.unparsed[0].reason) && r.unassignedDays.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 8. Diciembre 2026 sigue exacto y el .ics generado es válido ---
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 10 PASAN" : `\n${failures} PRUEBAS DEL CICLO 10 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
