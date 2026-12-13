// Ciclo 37 — parser: número de vuelo entre paréntesis ("DXB 08:15 BCN
// 12:50 (EK185)", "(EK186) BCN 15:30 DXB 01:00"), ruta primero con el
// número en medio ("DXB-BCN EK185 08:15-12:50"), segunda pata sin número
// con las horas primero ("15:30 BCN DXB 01:00", forma D) que ya no se lee
// como fin de servicio, pata desde otro aeropuerto que también avisa, y
// reescrituras y continuaciones insensibles a mayúsculas. Controles:
// diciembre 2026, .ics v3.45.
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
function flight(name, text, expStart, expEnd, expDate, expUnparsed) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function flightOpts(name, text, opts, expStart, expEnd, expDate, expUnparsed) {
  const r = parseRoster(text, opts);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

flight("P1 pipes entre campos", "13-Dec-26 EK185 | DXB 08:15 | BCN 12:50", "04:15", "11:50");
flight("P2 número al final entre paréntesis", "13-Dec-26 DXB 08:15 - BCN 12:50 (EK185)", "04:15", "11:50");
flight("P3 guiones largos como separadores", "13 Dec 26 — EK185 — DXB 08:15 — BCN 12:50", "04:15", "11:50");
flight("P4 ruta con guion + Dep/Arr", "13-Dec-26 EK185 DXB-BCN Dep 08:15 Arr 12:50", "04:15", "11:50");
flight("P5 rango de horas antes del destino", "13-Dec-26 EK185 DXB 08:15 - 12:50 BCN", "04:15", "11:50");
flight("P6 fecha en su propia línea", "13-Dec-26\nEK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P7 cabecera de mes + número de día", "December 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P8 duración entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (2h 35m)", "04:15", "11:50");
flight("P9 línea completa con puntos medios", "13-Dec-26 Report 06:45 · EK185 · DXB 08:15 · BCN 12:50 · Duty end 13:20", "02:45", "12:20");
flight("P10 CSV con comas", "13 Dec 2026, EK185, DXB, 08:15, BCN, 12:50", "04:15", "11:50");
flight("P11 hora de un dígito pelada", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50");
flight("P12 fecha al final tras guion", "EK185 DXB 08:15 BCN 12:50 — 13 Dec 2026", "04:15", "11:50", "2026-12-13");
flight("P13 lenguaje natural departs/arrives", "13-Dec-26 Departs 08:15 from DXB, arrives 12:50 at BCN — EK185", "04:15", "11:50");
flight("P14 horas primero con guion", "13-Dec-26 08:15 DXB - 12:50 BCN EK185", "04:15", "11:50");
flight("P15 cada tramo en su línea", "13-Dec-26 EK185\nDXB 08:15\nBCN 12:50", "04:15", "11:50");
flight("P16 fecha numérica + hora primero", "13/12/2026 08:15 EK185 DXB-BCN 12:50", "04:15", "11:50");
flight("P17 etiqueta Flight No", "13-Dec-26 Flight No: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
legs("P18 dos patas separadas por coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("P19 ruta con flecha primero", "13-Dec-26 DXB→BCN EK185 08:15-12:50", "04:15", "11:50");
flight("P20 segunda pata horas primero sin número: avisa, no inventa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00", "04:15", "11:50", undefined, 1);
legs("C1 dos líneas fechadas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("C2 segunda pata sin fecha", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("P21 fecha compacta al final", "EK185 DXB 08:15 BCN 12:50 13DEC26", "04:15", "11:50", "2026-12-13");
flight("P22 fecha compacta al principio", "13DEC26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
count("C3 sin fecha no inventa nada", "EK185 DXB 08:15 BCN 12:50", 0, 0, 1);
flightOpts("P23 solo número de día: usa el mes elegido (diseño ciclo 6)", "13 EK185 DXB 08:15 BCN 12:50", { defaultMonth: 11, defaultYear: 2026 }, "04:15", "11:50", "2026-12-13");
flight("P24 avión con etiqueta y dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777-300ER", "04:15", "11:50", undefined, 0);
flight("P25 duración con etiqueta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration: 7h 35m", "04:15", "11:50", undefined, 0);
flight("P26 tiempo fuera de base", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime Away From Base: 25:05", "04:15", "11:50", undefined, 0);
count("C4 SBY sin horas es standby de día completo (ciclo 21)", "SBY 13-Dec-26", 1, 0, 0);
count("C5 standby en día con vuelo avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSBY 08:00-16:00", 1, 1, 1);
count("C6 XX en día con vuelo avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nXX", 1, 1, 1);
count("P27 RDO en día con vuelo avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRDO", 1, 1, 1);
flight("P28 ETD/ETA iguales no avisan", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 ETD 08:15 ETA 12:50", "04:15", "11:50", undefined, 0);
flight("P29 STD/STA redundantes tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 STD 08:15 STA 12:50", "04:15", "11:50", undefined, 0);
flight("P30 línea de transfer", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransfer: Bus 13:00", "04:15", "11:50", undefined, 0);
flight("P31 pick up no es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick up: 06:00", "04:15", "11:50", undefined, 0);
flight("P32 crew rest tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 24h", "04:15", "11:50", undefined, 0);
flight("P33 FDP tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 07:35", "04:15", "11:50", undefined, 0);
flight("P34 block time tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock time 15:29", "04:15", "11:50", undefined, 0);
flight("P35 hotel con dirección", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky, Carrer de Pere IV 272, 08005 Barcelona", "04:15", "11:50", undefined, 0);
flight("P36 cena tras el vuelo no es fin de servicio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Dinner 20:00", "04:15", "11:50", undefined, 0);
flight("P37 per diem tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer diem 45 USD", "04:15", "11:50", undefined, 0);
flight("C7 operated by flydubai", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOperated by flydubai", "04:15", "11:50", undefined, 0);
legs("P38 fecha en cabecera y dos patas", "13-Dec-26\nEK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P39 dos patas en una línea sin separador", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("P40 fecha con puntos y año completo", "13.12.2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("C8 check-in tras el vuelo es report (fin: llegada)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 06:45", "02:45", "11:50", undefined, 0);
flight("C9 gate closes tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate closes 07:45", "04:15", "11:50", undefined, 0);
flight("C10 takeoff tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTakeoff 08:15", "04:15", "11:50", undefined, 0);
flight("P41 duty tras el vuelo es report y fin", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45-13:20", "02:45", "12:20", undefined, 0);
flight("P42 report tras el vuelo (fin: llegada)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45", "02:45", "11:50", undefined, 0);
flight("C11 off blocks tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOff blocks 08:15", "04:15", "11:50", undefined, 0);
flight("C12 on blocks tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOn blocks 12:50", "04:15", "11:50", undefined, 0);

// ---- Segunda vuelta ----
flight("B1 paréntesis sin guion", "13-Dec-26 DXB 08:15 BCN 12:50 (EK185)", "04:15", "11:50");
flight("B2 paréntesis con ruta con guion", "13-Dec-26 DXB-BCN 08:15-12:50 (EK185)", "04:15", "11:50");
flight("B3 paréntesis en minúsculas", "13-dec-26 dxb 08:15 bcn 12:50 (ek185)", "04:15", "11:50");
legs("B4 paréntesis + segunda pata con número", "13-Dec-26 DXB 08:15 BCN 12:50 (EK185) EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("B5 paréntesis de la pata siguiente no se roba", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (EK186) BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("B6 ruta con barra + número en medio", "13-Dec-26 DXB/BCN EK185 08:15-12:50", "04:15", "11:50");
flight("B7 ruta con guion + horas con espacio", "13-Dec-26 DXB-BCN EK185 08:15 12:50", "04:15", "11:50");
flight("B8 ruta con guion + horas con barra", "13-Dec-26 DXB-BCN EK185 08:15/12:50", "04:15", "11:50");
flight("B9 todo en minúsculas", "13-dec-26 dxb-bcn ek185 08:15-12:50", "04:15", "11:50");
flight("B10 con report delante", "13-Dec-26 Report 06:45 DXB-BCN EK185 08:15-12:50", "02:45", "11:50");
count("B11 sin fecha no inventa nada", "DXB-BCN EK185 08:15-12:50", 0, 0, 1);
count("B12 con una sola hora no inventa la llegada", "13-Dec-26 DXB-BCN EK185 08:15", 0, 0, 1);
flight("B13 minúsculas: avisa igual", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 bcn dxb 01:00", "04:15", "11:50", undefined, 1);
legs("B14 segunda pata CON número sí se importa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("B15 primera hora igual a la duración: sigue siendo pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n07:35 BCN DXB 13:20", "04:15", "11:50", undefined, 1);
flight("B16 horas compactas en la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n1530 BCN DXB 0100", "04:15", "11:50", undefined, 1);
flight("B17 segunda pata desde otro aeropuerto no es continuación", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK DXB 01:00", "04:15", "11:50", undefined, 1);
count("B18 tres patas: 2 vuelos + 1 turnaround + 1 aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\n06:00 DXB MCO 12:00", 3, 2, 1);
flight("B19 forma C sigue avisando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 BCN 15:30 DXB 01:00", "04:15", "11:50", undefined, 1);
flight("B20 duración + destino + fin de servicio no es pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n07:35 BCN 13:20", "04:15", "12:20", undefined, 0);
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

console.log(failures === 0 ? "CICLO 37: TODAS LAS COMPROBACIONES PASAN" : `CICLO 37: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
