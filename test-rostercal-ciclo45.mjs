// Ciclo 45 — parser: dos vuelos separados el mismo día sin roll
// ("EK187 DXB 14:20 BCN 18:55" tras el EK185 se rodaba al 14; el roll
// solo vale si la pata continúa desde donde llegó la anterior, y la
// clave de deduplicación incluye ahora la llegada); código con base
// delante del rango ("SBY DXB 06-11 Dec 2026" solo daba 1 día, y "SBY
// DXB 06-Dec-26 - 11-Dec-26" rechazaba el texto entero); rango corto
// con "to" y código delante ("SBY 06 to 11 Dec 2026" solo daba 1 día,
// no había reescritura); vuelo DXB→DXB (se importaba un vuelo falso,
// también con la ruta con guion); "Duty End 13:20" y "Debrief 13:00"
// solos, que caían en "sin asignación" en silencio; dos códigos
// distintos el mismo día en líneas distintas ("XX" y "LV", "AJA1" y
// "AJA2": se importaba solo el primero y el segundo se perdía en
// silencio). Controles: "Sign off" solo sigue sin avisar (pin ciclo 41
// B8) y "AJA" pelado sigue sin interpretarse (pin ciclo 15); diciembre
// 2026, .ics v3.45.
import { parseRoster, generateICS } from "./app.js";
import { readFileSync } from "node:fs";

// Sonda ciclo 45 — formatos plausibles aún no cubiertos contra la v3.45.

let failures = 0, total = 0;
function check(name, cond, extra = "") {
  total++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);
function flight(name, text, expStart, expEnd, expDate, expUnparsed) {
  if (typeof expDate === "number") { expUnparsed = expDate; expDate = undefined; }
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes, expUnparsed = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

// --- A: dos vuelos separados el mismo día (no es conexión) ---
legs("A1 dos vuelos DXB-BCN el mismo día: 2 vuelos, sin escala inventada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK187 DXB 14:20 BCN 18:55", ["2026-12-13 04:15→11:50", "2026-12-13 10:20→17:55"], 0);
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK187 DXB 14:20 BCN 18:55");
  const lay = r.events.filter((e) => e.kind === "layover" || e.kind === "turnaround");
  check("A2 dos vuelos DXB-BCN el mismo día: 0 escalas/turnarounds", lay.length === 0, `escalas=${lay.length} ${lay.map((x) => x.summary).join("; ")}`);
}
// --- B: mismo número en días distintos ---
legs("B1 EK185 el 13 y el 20: 2 vuelos distintos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n20-Dec-26 EK185 DXB 08:15 BCN 12:50", ["2026-12-13 04:15→11:50", "2026-12-20 04:15→11:50"], 0);
legs("B2 EK185 duplicado exacto el mismo día: 1 vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", ["2026-12-13 04:15→11:50"], 0);
legs("B3 EK185 dos veces el mismo día con horas distintas: 2 vuelos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK185 DXB 18:15 BCN 22:50", ["2026-12-13 04:15→11:50", "2026-12-13 14:15→21:50"], 0);

// --- C: standby y libre en rango ---
count("C1 SBY 06-11 Dec 2026: 6 días de standby", "SBY 06-11 Dec 2026", 6, 0, 0);
count("C2 Standby 06-11 Dec 2026: 6 días", "Standby 06-11 Dec 2026", 6, 0, 0);
count("C3 XX 06-11 Dec 2026: 6 días libres", "XX 06-11 Dec 2026", 6, 0, 0);
count("C4 SBY DXB 06-11 Dec 2026: 6 días", "SBY DXB 06-11 Dec 2026", 6, 0, 0);
count("C5 SBY 06-11 Dec 2026 con horas: 6 eventos con horas", "SBY 06-11 Dec 2026 08:00-16:00", 6, 0, 0);

// --- D: medianoche y horas de un dígito ---
flight("D1 llegada a las 00:00: rueda al día siguiente", "13-Dec-26 EK185 DXB 20:00 BCN 00:00", "16:00", "23:00", "2026-12-13", 0);
flight("D2 salida a las 00:05", "13-Dec-26 EK185 DXB 00:05 BCN 05:00", "20:05", "04:00", "2026-12-13", 0);
flight("D3 hora de un dígito 8:15", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50", 0);
flight("D4 duración 7h35 pelada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 7h35", "04:15", "11:50", 0);

// --- E: fila Print con número de viaje y tabuladores ---
flight("E1 fila con número de viaje delante", "6215\t13-Dec-26\tEK185\tDXB\t08:15\tBCN\t12:50", "04:15", "11:50", 0);
flight("E2 fila con día de semana y tabuladores", "13 Sun\tEK185\tDXB\t08:15\tBCN\t12:50", "04:15", "11:50", 0);
flight("E3 fila Print con guion en número de viaje", "Trip 6215 13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", 0);

// --- F: vuelo DXB→DXB (posicionamiento) y aeropuerto igual ---
count("F1 DXB→DXB: no crea vuelo falso, avisa", "13-Dec-26 EK185 DXB 08:15 DXB 12:50", 0, 0, 1);

// --- G: líneas sueltas sin vuelo ---
count("G1 Duty End solo: avisa, no crea nada", "13-Dec-26 Duty End 13:20", 0, 0, 1);
count("G2 Report solo: avisa, no crea nada", "13-Dec-26 Report 06:45", 0, 0, 1);
count("G3 LV con horas: 1 evento", "13-Dec-26 LV 08:00-16:00", 1, 0, 0);
count("G4 XX y LV el mismo día: 1 evento + 1 aviso", "13-Dec-26 XX\n13-Dec-26 LV", 1, 0, 1);

// --- H: mes en español con día pelado ---
flight("H1 Diciembre 2026 + día pelado + vuelo", "Diciembre 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13", 0);
flight("H2 December 2026 + día pelado + vuelo", "December 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13", 0);

// --- I: flechas dobles y rutas con flecha en horas ---
flight("I1 flecha en ruta y en horas", "13-Dec-26 EK185 DXB→BCN 08:15→12:50", "04:15", "11:50", 0);
flight("I2 ruta con flecha y horas con guion", "13-Dec-26 EK185 DXB→BCN 08:15-12:50", "04:15", "11:50", 0);

// --- J: códigos de formación pelados ---
// "AJA" pelado con horas SIGUE sin interpretarse: el ciclo 15 lo fijó
// así ("AJA solo sin dígito: sigue sin interpretarse (no se inventa)")
// porque sin el dígito no se sabe si es el día 1 o el 2 del curso.
// Se respeta el pin; la forma partida "AJA 1" sí se lee.
count("J1 AJA pelado con horas: avisa, no se inventa (pin ciclo 15)", "13-Dec-26 AJA 06:45-15:30", 0, 0, 1);
count("J2 AJA1 pelado sin horas: avisa", "13-Dec-26 AJA1", 0, 0, 1);

// --- C4 variantes: código + base + rango ---
count("C4a SBY 06 to 11 Dec 2026: 6 días", "SBY 06 to 11 Dec 2026", 6, 0, 0);
count("C4b LV 06 to 11 Dec 2026: 6 días", "LV 06 to 11 Dec 2026", 6, 0, 0);
count("C4c SBY DXB 06-Dec-26 - 11-Dec-26: 6 días", "SBY DXB 06-Dec-26 - 11-Dec-26", 6, 0, 0);
count("C4d SBY DXB December 6 - 11, 2026: 6 días", "SBY DXB December 6 - 11, 2026", 6, 0, 0);
count("C4e 06-11 Dec 2026 SBY DXB: 6 días (código detrás con base)", "06-11 Dec 2026 SBY DXB", 6, 0, 0);
count("C4f SBY DXB 06-11 Dec 2026 08:00-16:00: 6 eventos con horas", "SBY DXB 06-11 Dec 2026 08:00-16:00", 6, 0, 0);
count("C4g LV DXB 06-11 Dec 2026: 6 días (base irrelevante, no se pierde)", "LV DXB 06-11 Dec 2026", 6, 0, 0);

// --- A1 variantes: roll solo si continúa ---
legs("A1b B5 mismo número distinta llegada: 2 vuelos el 13", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK185 DXB 08:15 BCN 13:00", ["2026-12-13 04:15→11:50", "2026-12-13 04:15→12:00"], 0);
legs("A1c roll legítimo: EK187 sale de DXB tras llegar a DXB", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"], 0);

// --- F1 variantes ---
count("F1b ruta con guion DXB-DXB: avisa", "13-Dec-26 EK185 DXB-DXB 08:15-12:50", 0, 0, 1);

// --- G1 variantes: duty solo ---
count("G1b Sign off solo: sin aviso, día sin asignación (pin ciclo 41 B8)", "13-Dec-26 Sign off 13:20", 0, 0, 0);
{
  const r = parseRoster("13-Dec-26 Sign off 13:20");
  check("G1b2 Sign off solo: queda como sin asignación", r.unassignedDays.length === 1, `unassigned=${r.unassignedDays.length}`);
}
count("G1c Off duty solo: avisa", "13-Dec-26 Off duty 13:20", 0, 0, 1);
count("G1d Debrief solo: avisa", "13-Dec-26 Debrief 13:00", 0, 0, 1);
count("G1e End of duty solo: avisa", "13-Dec-26 End of duty 13:20", 0, 0, 1);
count("G1f FDP solo: avisa", "13-Dec-26 FDP 06:35", 0, 0, 1);
count("G1g cabecera Print sola: sigue sin avisar", "Date Type Rep. time Departure Arrival Duration Duty End\n13-Dec-26", 0, 0, 0);

// --- G4 variantes ---
count("G4b XX el 13 y LV el 14: 2 eventos, sin aviso", "13-Dec-26 XX\n14-Dec-26 LV", 2, 0, 0);
count("G4c LV primero y XX después el mismo día: 1 evento + 1 aviso", "13-Dec-26 LV\n13-Dec-26 XX", 1, 0, 1);
count("G4d AJA1 y AJA2 el mismo día: 1 evento + 1 aviso", "13-Dec-26 AJA1 06:45-15:30\nAJA2 07:00-15:30", 1, 0, 1);
count("G4e mismo código dos veces: 1 evento, sin aviso", "13-Dec-26 XX\n13-Dec-26 XX", 1, 0, 0);

// --- J1 variantes ---
// AJA pelado: pin del ciclo 15, sigue sin interpretarse.
count("J1b AJA con horas: avisa, no se inventa (pin ciclo 15)", "13-Dec-26 AJA 06:45-15:30", 0, 0, 1);
count("J1c AJA sin horas: avisa", "13-Dec-26 AJA", 0, 0, 1);
// --- Diciembre 2026 (regresión) + .ics ---
{
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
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

console.log(failures === 0 ? "CICLO 45: TODAS LAS COMPROBACIONES PASAN" : `CICLO 45: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
