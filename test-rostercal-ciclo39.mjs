// Ciclo 39 — parser: segunda pata con número al final (formas B/C/D/E
// + EK<n>: "15:30 BCN 01:00 DXB EK186", "15:30 BCN DXB 01:00 EK186",
// "01:00 DXB 15:30 EK186") que ya se importa como vuelo propio en vez
// de avisar "sin número" (limitación del ciclo 38); guarda en el
// pre-paso multi-pata para la forma E desde otro aeropuerto ("15:30 JFK
// 01:00 DXB"), que creaba en silencio un vuelo falso BCN→JFK con el
// número anterior; segunda pata entre paréntesis, flechas dobles, horas
// primero con guion, comas, "Next:", hora antes del número, etiquetas
// primero con número y fecha al final, Report + Duty End juntos, OFF
// con horas, STD/STA sin paréntesis, horas con "h" y compactas.
// Controles: diciembre 2026, .ics v3.45.
import { parseRoster } from "./app.js";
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

// --- A: segunda pata con número al final (limitación del ciclo 38) ---
legs("A1 forma E + número al final (línea nueva)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A2 forma D + número al final (línea nueva)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A3 forma C + número al final (línea nueva)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBCN 15:30 DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A4 forma B + número al final (misma línea, escala >12 h)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 01:00 DXB 15:30 EK186", ["2026-12-13 04:15→11:50", "2026-12-14 00:00→11:30"], 0);
legs("A5 forma E + número, misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 BCN 01:00 DXB EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A6 forma D + número, misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 BCN DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A7 forma C + número, misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 BCN 15:30 DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A8 forma E + número con letra al final", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186A", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A9 forma E + número en minúsculas", "13-Dec-26 ek185 dxb 08:15 bcn 12:50\n15:30 bcn 01:00 dxb ek186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A10 forma E + número y report de la segunda pata detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186 Report 14:25", ["2026-12-13 04:15→11:50", "2026-12-13 13:25→21:00"], 0);
flight("A11 forma E + número desde otro aeropuerto: avisa, no importa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK 01:00 DXB EK186", "04:15", "11:50", undefined, 1);
legs("A12 tres patas: tercera forma E + número", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00\n06:00 DXB 12:00 MCO EK187", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"], 0);
legs("A13 forma E + número y Duty End tras la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186\nDuty End 01:30", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:30"], 0);

// --- B: otros formatos nuevos ---
legs("B1 segunda pata entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (EK186 BCN 15:30 DXB 01:00)", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("B2 flechas en ruta y en horas", "13-Dec-26 EK185 DXB→BCN 08:15→12:50", "04:15", "11:50");
flight("B3 horas primero con guion y número al final", "13-Dec-26 08:15 DXB - 12:50 BCN EK185", "04:15", "11:50");
flight("B4 comas entre campos", "13 Dec 2026, EK185, DXB 08:15, BCN 12:50", "04:15", "11:50");
legs("B5 Next: antes de la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext: EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("B6 hora antes del número", "13-Dec-26 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("B7 etiquetas primero, número y fecha al final", "Dep DXB 08:15 Arr BCN 12:50 EK185 13-Dec-26", "04:15", "11:50");
flight("B8 Report + Duty End juntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45 Duty End 13:20", "02:45", "12:20", undefined, 0);
flight("B9 Boarding closes tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBoarding closes 07:45", "04:15", "11:50", undefined, 0);
flight("B10 Gate closes tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate closes 07:45", "04:15", "11:50", undefined, 0);
count("B11 OFF con horas", "13-Dec-26 OFF 08:00-16:00", 1, 0, 0);
flight("B12 STD/STA sin paréntesis tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSTD 08:15 STA 12:50", "04:15", "11:50", undefined, 0);
flight("B13 horas con h", "13-Dec-26 EK185 DXB 08h15 BCN 12h50", "04:15", "11:50");
flight("B14 horas compactas", "13-Dec-26 EK185 DXB 0815 BCN 1250", "04:15", "11:50");
flight("B15 Per diem tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer diem: 45 USD", "04:15", "11:50", undefined, 0);
legs("B16 tres patas con número en medio (control ciclo 35)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00 EK187 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"], 0);
legs("B17 forma E + número de 4 cifras", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK1861", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B18 forma E + número de 2 cifras", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK18", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);


// --- Guarda reMulti: forma E desde otro aeropuerto ---
flight("R1 forma E desde otro aeropuerto sin número: avisa, sin vuelo falso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK 01:00 DXB", "04:15", "11:50", undefined, 1);
flight("R2 forma E desde otro aeropuerto sin número, misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 JFK 01:00 DXB", "04:15", "11:50", undefined, 1);
flight("R3 forma E desde otro aeropuerto con Duty End detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK 01:00 DXB\nDuty End 01:30", "04:15", "11:50", undefined, 1);
legs("R4 multi-pata real seguido de tercera pata sin número (control)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 DXB 01:00 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 1);

// --- Número al final: variantes ---
legs("R5 forma E + número cancelado: 1 vuelo, 1 cancelado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186 CANCELLED", ["2026-12-13 04:15→11:50"], 0, 1);
legs("R6 número que pertenece a la tercera pata: avisa la segunda", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186 BCN 17:00 DXB 21:00", ["2026-12-13 04:15→11:50", "2026-12-13 16:00→17:00"], 1);
legs("R7 tercera pata numerada tras la segunda con número", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186\nEK187 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"], 0);
legs("R8 tercera pata forma E + número encadenada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186\n16:00 DXB 22:00 JFK EK187", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 12:00→03:00"], 0);
legs("R9 primera pata con número al final + segunda forma E + número", "13-Dec-26 DXB 08:15 BCN 12:50 EK185\n15:30 BCN 01:00 DXB EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("R10 forma E + número con espacio (EK 186)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK 186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("R11 forma E + número con guion (EK-186)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK-186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("R12 forma E + número con salida antes de la llegada anterior (roll)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n10:30 BCN 14:00 DXB EK186", ["2026-12-13 04:15→11:50", "2026-12-14 09:30→10:00"], 0);
legs("R13 forma E + número con Report y Duty End detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186\nReport 14:25 Duty End 01:30", ["2026-12-13 04:15→11:50", "2026-12-13 13:25→21:30"], 0);
flight("R14 forma D + número desde otro aeropuerto: avisa, no importa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK DXB 01:00 EK186", "04:15", "11:50", undefined, 1);
legs("R15 forma B + número con escala corta (10 min)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 13:00 DXB 17:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 12:00→13:00"], 0);

// --- Línea de duración + número colgando al final (observación) ---
flight("R16 duración + número colgando: no inventa vuelo, fin de servicio sí", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n07:35 BCN 13:20 DXB EK186", "04:15", "12:20", undefined, 0);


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
  const { generateICS } = await import("./app.js");
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
  const ics = generateICS(r.events);
  check("ICS generado: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
}

console.log(failures === 0 ? "CICLO 39: TODAS LAS COMPROBACIONES PASAN" : `CICLO 39: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
