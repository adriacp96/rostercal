// Ciclo 40 — parser: zona horaria entre paréntesis ("DXB 08:15 (GST) BCN
// 12:50 (CET)"), barras como separadores de campo ("EK185 / DXB-BCN /
// 08:15-12:50"), fecha mes-primero entre el número y la ruta de la segunda
// pata ("EK186 Dec 14, 2026 BCN 15:30 DXB 01:00"), rangos con fechas pegadas
// y código ("Annual Leave 06Dec26-11Dec26" -> 6 eventos, "06-11Dec26 LV"
// -> 6) y Ground Duties con rango (sin horas inventadas, 0 eventos y 6
// avisos); regresiones: ruta entre paréntesis con barra y espacios
// ("(DXB / BCN)", ciclo 35) y "16-Dec-26 SEP 08:00-12:00" (ciclo 7), que
// el guion pelado en rangos leía como rango y borraba el marcador; horas
// con guion o barra tras ruta con guion y fecha entre número y ruta
// ("EK186 14-Dec-26 BCN-DXB 15:30-01:00").
// Controles: diciembre 2026, .ics v3.45.
import { parseRoster, generateICS } from "./app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);
function flight(name, text, expStart, expEnd, expDate, expUnparsed, expCancelled = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed) && (expCancelled === null || r.cancelled.length === expCancelled);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} cancelados=${r.cancelled.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes, expUnparsed = null, expCancelled = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed) && (expCancelled === null || r.cancelled.length === expCancelled);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} cancelados=${r.cancelled.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function cancelled(name, text, nCancelled = 1) {
  const r = parseRoster(text);
  const ok = fl(r).length === 0 && r.cancelled.length === nCancelled;
  check(name, ok, `vuelos=${fl(r).length} cancelados=${r.cancelled.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

// --- A: etiquetas y variantes de fecha/hora ---
flight("A1 Flight No. EK185", "13-Dec-26 Flight No. EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A2 fecha con día de semana y coma", "Sun, 13 Dec 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A3 fecha ISO con barras", "2026/12/13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A4 fecha con puntos", "13.12.2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A5 año corto con espacios", "13 Dec 26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A6 hora de una cifra", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50");
flight("A7 sufijo de zona GST/CET", "13-Dec-26 EK185 DXB 08:15 GST BCN 12:50 CET", "04:15", "11:50");
flight("A8 zona entre paréntesis", "13-Dec-26 EK185 DXB 08:15 (GST) BCN 12:50 (CET)", "04:15", "11:50");
flight("A9 duración entre paréntesis tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7h 35m)", "04:15", "11:50", undefined, 0);
flight("A10 avión antes del número", "13-Dec-26 B777 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A11 barras entre campos", "13-Dec-26 EK185 / DXB-BCN / 08:15-12:50", "04:15", "11:50");
flight("A12 número de viaje antes del vuelo", "13-Dec-26 6215 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A13 cabecera Trip No.", "Trip No. 6215\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A14 Departure con dos puntos y hora primero", "13-Dec-26 EK185 Departure: 08:15 DXB Arrival: 12:50 BCN", "04:15", "11:50");
flight("A15 Outbound/Inbound", "13-Dec-26 Outbound EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A16 Sector 1:", "13-Dec-26 Sector 1: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A17 Leg 1:", "13-Dec-26 Leg 1: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A18 report antes del número", "13-Dec-26 Report 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("A19 Duty rango tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty 06:45-13:20", "02:45", "12:20");
flight("A20 llegada con (+1 day)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (+1 day)", "04:15", "11:50");
flight("A21 Aircraft: tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: Boeing 777-300ER", "04:15", "11:50", undefined, 0);
flight("A22 mes primero con día de semana", "Sunday, Dec 13, 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");

// --- B: segunda pata con fecha propia y separadores ---
legs("B1 segunda pata con fecha propia (día siguiente)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 14-Dec-26 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("B2 segunda pata con fecha propia en línea nueva", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("B3 doble barra entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 // EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B4 patas con punto y coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50; EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B5 segunda pata con fecha mes-primero", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 Dec 14, 2026 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("B6 tres patas con fecha en la tercera", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00 EK187 15-Dec-26 DXB 03:05 MCO 10:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 23:05→15:00"], 0);
legs("B7 vuelta con su fecha y su report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 Report 14:25", ["2026-12-13 04:15→11:50", "2026-12-14 13:25→21:00"], 0);

// --- C: códigos y duties ---
count("C1 SBY con rango de fechas", "SBY 13-14 Dec 2026", 2, 0, 0);
count("C2 Ground Duty con fecha y rango", "Ground Duty 13-Dec-26 08:00-16:00", 1, 0, 0);
count("C3 duty con fecha delante", "13-Dec-26 DUTY 08:00-16:00", 1, 0, 0);
count("C4 Annual Leave con fecha pegada", "Annual Leave 06Dec26-11Dec26", 6, 0, 0);
count("C5 XX con fecha", "13-Dec-26 XX", 1, 0, 0);
count("C6 LV con rango y año corto", "LV 06-Dec-26 - 11-Dec-26", 6, 0, 0);
count("C7 standby con horas y base", "SBY DXB 13-Dec-26 06:00-18:00", 1, 0, 0);
count("C8 AJA con horas y fecha", "AJA1 16-Dec-26 06:45-15:30", 1, 0, 0);

// --- D: líneas de operación y cancelados ---
flight("D1 Layover con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover: BCN 25h 05m", "04:15", "11:50", undefined, 0);
cancelled("D2 cancelado tras el vuelo en línea nueva", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCancelled");
cancelled("D3 CNX tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CNX");
flight("D4 retraso con nueva hora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDelayed to 09:15", "04:15", "11:50", undefined, 0);
flight("D5 hora estimada tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nETA 13:10", "04:15", "11:50", undefined, 0);
flight("D6 vuelo con escala intermedia (via)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 via DOH", "04:15", "11:50", undefined, 0);
flight("D7 crew rest tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 24h", "04:15", "11:50", undefined, 0);
legs("D8 hotel con dirección entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky, Carrer de Pere IV 272\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
// --- A8: zona entre paréntesis ---
flight("P1 zona solo tras la salida", "13-Dec-26 EK185 DXB 08:15 (GST) BCN 12:50", "04:15", "11:50");
flight("P2 zona solo tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (CET)", "04:15", "11:50");
flight("P3 zonas en minúsculas", "13-Dec-26 EK185 DXB 08:15 (gst) BCN 12:50 (cet)", "04:15", "11:50");
flight("P4 zona pelada en minúsculas", "13-Dec-26 EK185 DXB 08:15 gst BCN 12:50 cet", "04:15", "11:50");
flight("P5 zona con UTC", "13-Dec-26 EK185 DXB 08:15 UTC+4 BCN 12:50 UTC+1", "04:15", "11:50");
flight("P6 zona entre paréntesis con guion", "13-Dec-26 EK185 DXB 08:15 (UTC+4) BCN 12:50 (UTC+1)", "04:15", "11:50");

// --- A11: barras entre campos ---
flight("P7 barras con espacios y guiones", "13-Dec-26 EK185 / DXB - BCN / 08:15 - 12:50", "04:15", "11:50");
flight("P8 barras sin espacios", "13-Dec-26 EK185/DXB-BCN/08:15-12:50", "04:15", "11:50");
flight("P9 barra entre número y ruta", "13-Dec-26 EK185 / DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P10 barra entre horas", "13-Dec-26 EK185 DXB 08:15 / 12:50 BCN", "04:15", "11:50");
flight("P11 barra entre ruta y horas", "13-Dec-26 EK185 DXB-BCN / 08:15 12:50", "04:15", "11:50");

// --- B5: fecha mes-primero en la segunda pata ---
legs("P12 fecha mes-primero en línea nueva", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDec 14, 2026 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("P13 fecha mes-primero sin coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 Dec 14 2026 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("P14 mes entero en la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 December 14, 2026 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("P15 fecha con año de 4 cifras en la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 14-Dec-2026 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("P16 primera pata mes-primero, segunda día-primero", "Dec 13, 2026 EK185 DXB 08:15 BCN 12:50 EK186 14-Dec-26 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);

// --- C4: fechas pegadas en rangos ---
count("P17 LV con fechas pegadas", "LV 06Dec26-11Dec26", 6, 0, 0);
count("P18 XX con fecha pegada", "XX 06Dec26", 1, 0, 0);
count("P19 rango pegado con código detrás", "06Dec26-11Dec26 LV", 6, 0, 0);
count("P20 Annual Leave con espacios y año corto", "Annual Leave 06 Dec 26 - 11 Dec 26", 6, 0, 0);
count("P21 SBY con rango pegado", "SBY 13Dec26-14Dec26", 2, 0, 0);
count("P22 rango día-primero con guion pegado", "LV 06-11Dec26", 6, 0, 0);

// --- varios ---
flight("P23 duración compacta entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7h35)", "04:15", "11:50", undefined, 0);
flight("P24 Duty End con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End: 13:20", "04:15", "12:20");
flight("P25 Report con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport: 06:45", "02:45", "11:50");
flight("P26 E-Gate con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate: 06:15", "04:15", "11:50", undefined, 0);
legs("P27 Next leg sin dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext leg EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("P28 layover con '1 day'", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover BCN 1 day 01:05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
count("P29 SBY con rango y espacios", "SBY 13 Dec - 14 Dec 2026", 2, 0, 0);
count("P30 LV con rango día solo", "LV 06 - 11 Dec 2026", 6, 0, 0);
flight("P31 em dash tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 — Layover 25:05", "04:15", "11:50", undefined, 0);
legs("P32 pipe entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
// ---- Controles extra del ciclo 40: rangos pegados y Ground Duties ----
count("E1 Ground Duties con rango compacto: 0 eventos, 6 avisos", "Ground Duties 06Dec26-11Dec26", 0, 0, 6);
count("E2 Ground Duties con rango espaciado: 0 eventos, 6 avisos", "Ground Duties 06-11 Dec 2026", 0, 0, 6);
count("E3 Ground Duties un día sin horas: 0 eventos, 1 aviso", "Ground Duties 06Dec26", 0, 0, 1);
count("E4 Ground Duties con rango mes-primero: 0 eventos, 6 avisos", "Ground Duties December 6 - 11, 2026", 0, 0, 6);
count("E5 Annual Leave con rango mes-primero: 6 eventos", "Annual Leave December 6 - 11, 2026", 6, 0, 0);
count("E6 cabecera con rango compacto: 0 eventos, 1 aviso de fecha", "01Dec26-31Dec26", 0, 0, 1);
count("E7 rango compacto sin código: 0 eventos, 1 aviso de fecha", "06Dec26-11Dec26", 0, 0, 1);
legs("E8 pata2 con guion + fecha mes-primero", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 Dec 14, 2026 BCN-DXB 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E9 pata2 con guion + fecha día-primero", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 14-Dec-26 BCN-DXB 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E10 fecha mes-primero delante del número + ruta con guion", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Dec 14, 2026 EK186 BCN-DXB 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
flight("E11 fecha mes-primero al final de la fila", "EK185 DXB 08:15 BCN 12:50 Dec 14, 2026", "04:15", "11:50", "2026-12-14", 0);
flight("E12 origen y destino juntos y horas detrás", "13-Dec-26 EK185 DXB BCN 08:15 12:50", "04:15", "11:50", undefined, 0);
count("E13 SEP con horas (regresión ciclo 7, ahora formación: ciclo 41)", "16-Dec-26 SEP 08:00-12:00", 1, 0, 0);
flight("E14 ruta entre paréntesis con barra y espacios (regresión ciclo 35)", "13-Dec-26 EK185 (DXB / BCN) 08:15 12:50", "04:15", "11:50", undefined, 0);
legs("E15 barra entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 / EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);


// ---- Regresión diciembre 2026 + .ics ----
{
  const text = readFileSync("./test-roster-dic2026.txt", "utf8");
  const r = parseRoster(text);
  const f = fl(r);
  check("DICIEMBRE 2026: 24 eventos, 6 vuelos, 4 sin interpretar", r.events.length === 24 && f.length === 6 && r.unparsed.length === 4, `eventos=${r.events.length} vuelos=${f.length} unparsed=${r.unparsed.length}`);
  const e185 = f.find((x) => x.flightNum === "EK185");
  check("DICIEMBRE 2026: EK185 02:45Z→12:20Z", e185 && iso(e185.startUtc) === "02:45" && iso(e185.endUtc) === "12:20", e185 ? `${iso(e185.startUtc)}→${iso(e185.endUtc)}` : "sin EK185");
  const e186 = f.find((x) => x.flightNum === "EK186");
  check("DICIEMBRE 2026: EK186 13:25Z→21:30Z", e186 && iso(e186.startUtc) === "13:25" && iso(e186.endUtc) === "21:30", e186 ? `${iso(e186.startUtc)}→${iso(e186.endUtc)}` : "sin EK186");
}
{
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
  const ics = generateICS(r.events);
  check("ICS generado: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
}

console.log(failures === 0 ? "CICLO 40: TODAS LAS COMPROBACIONES PASAN" : `CICLO 40: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
