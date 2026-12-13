// Ciclo 8 — pruebas del parser (v3.7).
// Fallos reales cazados con una sonda de formatos no vistos por la v3.6:
//  1) Report / fin de servicio / eGate sin dos puntos ("Report 0645",
//     "Duty End 1320", "E-Gate 0615", columna Rep "0645"): se perdían
//     en silencio y el evento empezaba en la salida / terminaba en la
//     llegada.
//  2) Vuelo con escala intermedia en una línea ("EK001 DXB 08:00 LHR
//     12:00 JFK 15:00"): la llegada de JFK se tomaba como fin de
//     servicio de la primera pata (terminaba 15:00Z en vez de 12:00Z).
//  3) Segunda pata con salida pero escala de más de 12 h: el pre-paso
//     no la crea y la llegada volvía a colarse como fin de servicio.
import { parseRoster, generateICS } from "./app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);

// --- 1. Horas sin dos puntos ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 0645 Duty End 1320 E-Gate 0615");
  const f = fnum(r, "EK185");
  check("Report 0645 se recoge (empieza 02:45Z)", f && f.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", f ? f.startUtc.toISOString() : "sin vuelo");
  check("Duty End 1320 se recoge (termina 12:20Z)", f && f.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", f ? f.endUtc.toISOString() : "");
  check("eGate 0615 sale en la descripción", f && /eGate 06:15/.test(f.description), f ? f.description : "");
}
{
  const r = parseRoster("13-Dec-26 0645 185 DXB 08:15 BCN 12:50");
  check("Report posicional 0645 (columna Rep) se recoge", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 0645");
  check("Report 0645 detrás del vuelo (Trip) se recoge", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
}
{
  // Report etiquetado sin dos puntos en el segundo tramo de un turnaround.
  const r = parseRoster("21-Dec-26 12:05 566 DXB 13:35 BLR 17:35 18:05 567 BLR 20:20 DXB 23:00 Report 1930");
  check("Report 1930 del EK567 se recoge (14:00Z)", fnum(r, "EK567")?.startUtc.toISOString() === "2026-12-21T14:00:00.000Z", fnum(r, "EK567") ? fnum(r, "EK567").startUtc.toISOString() : "sin EK567");
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06.45");
  check("Report con punto 06.45 se recoge", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
}

// --- 2. Escala intermedia en una línea ---
{
  // Forma A: segunda pata sin hora de salida.
  const r = parseRoster("13-Dec-26 EK001 DXB 08:00 LHR 12:00 JFK 15:00");
  const f = fnum(r, "EK1");
  check("Forma A: primera pata DXB→LHR existe", !!f && f.origin === "DXB" && f.destination === "LHR");
  check("Forma A: primera pata termina en la llegada (12:00Z), no en la hora de JFK", f && f.endUtc.toISOString() === "2026-12-13T12:00:00.000Z", f ? f.endUtc.toISOString() : "");
  check("Forma A: segunda pata queda no interpretada (falta la salida)", r.unparsed.some((u) => /LHR → JFK/.test(u.reason) && /falta la hora de salida/.test(u.reason)), JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Forma A: no se inventa ningún vuelo LHR→JFK", !fl(r).some((e) => e.origin === "LHR" && e.destination === "JFK"));
}
{
  // Forma B: segunda pata con su salida (escala de 1 h).
  const r = parseRoster("13-Dec-26 EK001 DXB 08:00 LHR 12:00 13:00 JFK 15:00");
  const fs = fl(r);
  check("Forma B: hay 2 vuelos (las 2 patas)", fs.length === 2, `n=${fs.length}`);
  check("Forma B: pata 1 DXB→LHR 04:00Z→12:00Z", fs.some((e) => e.origin === "DXB" && e.destination === "LHR" && e.startUtc.toISOString() === "2026-12-13T04:00:00.000Z" && e.endUtc.toISOString() === "2026-12-13T12:00:00.000Z"));
  check("Forma B: pata 2 LHR→JFK 13:00Z→20:00Z", fs.some((e) => e.origin === "LHR" && e.destination === "JFK" && e.startUtc.toISOString() === "2026-12-13T13:00:00.000Z" && e.endUtc.toISOString() === "2026-12-13T20:00:00.000Z"), JSON.stringify(fs.map((e) => `${e.origin}->${e.destination} ${e.startUtc.toISOString()}->${e.endUtc.toISOString()}`)));
  check("Forma B: ningún tramo sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  // Forma B con escala de más de 12 h: no es el mismo vuelo directo.
  const r = parseRoster("13-Dec-26 EK001 DXB 08:00 LHR 12:00 01:00 JFK 15:00");
  const f = fnum(r, "EK1");
  check("Escala >12h: primera pata termina en la llegada (12:00Z)", f && f.endUtc.toISOString() === "2026-12-13T12:00:00.000Z", f ? f.endUtc.toISOString() : "");
  check("Escala >12h: segunda pata queda no interpretada (escala larga)", r.unparsed.some((u) => /más de 12 h/.test(u.reason)), JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("Escala >12h: no se inventa vuelo LHR→JFK", !fl(r).some((e) => e.origin === "LHR" && e.destination === "JFK"));
}
{
  // Discriminador: "07:35 BCN 13:20" detrás del vuelo es duración +
  // destino + fin de servicio, NO una segunda pata.
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 BCN 13:20");
  const f = fnum(r, "EK185");
  check("Duración+destino+fin de servicio: termina 12:20Z", f && f.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", f ? f.endUtc.toISOString() : "");
  check("Duración+destino+fin de servicio: sin tramos no interpretados", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 3. Otros formatos de la sonda ---
{
  const r = parseRoster("13-Dec-26\n06:45 185 DXB\n08:15 BCN 12:50\n14-Dec-26\n14:25 186 BCN\n15:30 DXB 01:00");
  check("Fila partida por saltos de línea: EK185 al report 02:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z");
  check("Fila partida: EK186 llega 21:00Z", fnum(r, "EK186")?.endUtc.toISOString() === "2026-12-14T21:00:00.000Z");
}
{
  const r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 +1");
  check("Marcador +1: llegada 21:00Z 14 dic", fnum(r, "EK186")?.endUtc.toISOString() === "2026-12-14T21:00:00.000Z");
}
{
  const r = parseRoster("05-Jan-27 SBY 22:00-06:00");
  const e = r.events[0];
  check("SBY nocturno 22:00-06:00 cruza medianoche", e && e.startUtc.toISOString() === "2027-01-05T18:00:00.000Z" && e.endUtc.toISOString() === "2027-01-06T02:00:00.000Z");
}
{
  const r = parseRoster("21-Dec-26 12:05 566 DXB 13:35 BLR 17:35 18:05 567 BLR 20:20 DXB 23:00");
  check("Turnaround sin EK en el 2º tramo: 2 vuelos", fl(r).length === 2, `n=${fl(r).length}`);
}

// --- 4. Diciembre 2026 sigue exacto y el .ics generado es válido ---
{
  const { readFileSync } = await import("node:fs");
  const r = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"));
  check("Diciembre: EK185 04:15Z→11:50Z (salida→llegada)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
  check("Diciembre: EK186 llega 21:00Z", fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
  check("Diciembre: 15, 20 y 24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(r.events);
  check("ICS generado: CRLF, máx. 75 octetos por línea, 24 eventos", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);
  check("ICS generado: PRODID v3.25", ics.includes("PRODID:-//RosterCal v3.25//"));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 8 PASAN" : `\n${failures} PRUEBAS DEL CICLO 8 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
