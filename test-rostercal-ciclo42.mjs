// Ciclo 42 — parser: aeropuerto entre paréntesis ("EK185 (DXB) 08:15
// (BCN) 12:50", también en minúsculas y con report); etiquetas con dos
// puntos ("STD: 08:15", "STA: 12:50", "Dep:", "Arr:", "ETD:/ETA:");
// "Planned departure/arrival" como STD/STA; fecha numérica con espacios
// ("13 12 26", "13 12 2026", "2026 12 13"); "ON CALL"/"ON-CALL"/"ONCALL"
// como standby (sin horas avisa, no inventa); etiqueta suelta entre el
// número y la ruta ("EK185 Dep 08:15 DXB BCN 12:50") y tras la salida
// canónica ("EK185 DXB 08:15 Arr 12:50 BCN", también STA/ETA/Llegada).
// Decisiones documentadas: "Debrief 13:00" tras el vuelo ES fin de
// servicio (12:00Z, regla posicional del ciclo 3); "UNPAID LEAVE" y
// "MATERNITY LEAVE" son vacaciones (LEAVE); "(IST)"/"(HKT)" no se tocan
// (aeropuerto y zona a la vez: ambiguo, avisa); el EK tras las líneas
// etiquetadas ("Flight EK185" después de Departure/Arrival) no se
// resuelve (limitación: el EK tiene que ir antes, como en la página
// Trip fijada en el ciclo 12). Controles: diciembre 2026, .ics v3.45.
import { parseRoster, generateICS } from "./app.js";
import { EVENT_CODES } from "./event_codes.js";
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
function duties(name, text, expTimes, expUnparsed = null) {
  const r = parseRoster(text);
  const got = r.events.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = r.events.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed);
  check(name, ok, `eventos=${r.events.length} [${got.join(" | ")}] unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function cancelled(name, text, nCancelled = 1) {
  const r = parseRoster(text);
  const ok = fl(r).length === 0 && r.cancelled.length === nCancelled;
  check(name, ok, `vuelos=${fl(r).length} cancelados=${r.cancelled.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function warned(name, text, nWarn) {
  const r = parseRoster(text);
  check(name, r.warnings.length === nWarn, `warnings=${r.warnings.length} ${r.warnings.join("; ")}`);
}

// --- A: nuevos formatos de vuelo ---
flight("A1 verbo antes del aeropuerto", "13-Dec-26 Departing DXB 08:15 Arriving BCN 12:50 EK185", "04:15", "11:50");
flight("A2 horas primero, número al final con flecha", "13-Dec-26 08:15 DXB → 12:50 BCN EK185", "04:15", "11:50");
flight("A3 número al final sin flecha", "13-Dec-26 DXB 08:15 BCN 12:50 EK185", "04:15", "11:50");
flight("A4 hora primero, número, aeropuertos", "13-Dec-26 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("A5 aeropuertos entre paréntesis", "13-Dec-26 EK185 (DXB) 08:15 (BCN) 12:50", "04:15", "11:50");
flight("A6 ruta primero, número, horas peladas", "13-Dec-26 DXB-BCN EK185 08:15 12:50", "04:15", "11:50");
flight("A7 duración entre paréntesis tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7h 35m)", "04:15", "11:50");
flight("A8 duración HH:MM entre paréntesis tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7:35)", "04:15", "11:50");
flight("A9 report antes del número", "13-Dec-26 Report 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("A10 duty range tras el vuelo sin dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty 06:45-13:20", "02:45", "12:20");
flight("A11 landing tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Landing 12:45", "04:15", "11:50");
flight("A12 touchdown tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Touchdown 12:45", "04:15", "11:50");
flight("A13 duration con etiqueta tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duration: 7h 35m", "04:15", "11:50");
flight("A14 block con etiqueta tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Block: 07:35", "04:15", "11:50");
flight("A15 cabin tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Cabin: Business", "04:15", "11:50");
flight("A16 class tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Class: Economy", "04:15", "11:50");
flight("A17 status tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Status: Confirmed", "04:15", "11:50");
flight("A18 booking ref tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Booking ref: ABC123", "04:15", "11:50");
flight("A19 PNR tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 PNR: ABCDEF", "04:15", "11:50");
flight("A20 STD/STA entre aeropuertos", "13-Dec-26 EK185 DXB STD 08:15 BCN STA 12:50", "04:15", "11:50");
flight("A21 STD/STA con dos puntos", "13-Dec-26 EK185 DXB STD: 08:15 BCN STA: 12:50", "04:15", "11:50");
flight("A22 ETD/ETA como únicas horas", "13-Dec-26 EK185 DXB ETD 09:00 BCN ETA 13:30", "05:00", "12:30");
flight("A23 scheduled antes de la salida", "13-Dec-26 EK185 DXB Scheduled 08:15 BCN 12:50", "04:15", "11:50");
flight("A24 planned departure", "13-Dec-26 EK185 DXB Planned departure 08:15 BCN 12:50", "04:15", "11:50");
flight("A25 codeshare tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Codeshare", "04:15", "11:50");
flight("A26 fecha compacta", "13Dec26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A27 fecha numérica con guiones", "13-12-2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A28 fecha con espacios", "13 12 26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A29 todo en minúsculas", "13-dec-26 ek185 dxb 08:15 bcn 12:50", "04:15", "11:50");
flight("A30 mayúsculas mixtas", "13-Dec-26 Ek185 Dxb 08:15 Bcn 12:50", "04:15", "11:50");
legs("A31 segunda pata numerada en línea nueva", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A32 layover entre patas en línea propia", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("A33 segunda pata con fecha propia al día siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
flight("A34 cena tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Dinner 19:00", "04:15", "11:50");
flight("A35 debrief tras el vuelo: fin de servicio 13:00", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDebrief 13:00", "04:15", "12:00");

// --- B: códigos de standby y permisos ---
count("B1 STBY con horas", "13-Dec-26 STBY 08:00-16:00", 1, 0, 0);
count("B2 ON CALL con horas", "13-Dec-26 ON CALL 08:00-16:00", 1, 0, 0);
count("B3 HOME STANDBY con horas", "13-Dec-26 HOME STANDBY 08:00-16:00", 1, 0, 0);
count("B4 AIRPORT STANDBY con horas", "13-Dec-26 AIRPORT STANDBY 08:00-16:00", 1, 0, 0);
count("B5 RECURRENT con horas", "13-Dec-26 RECURRENT 08:00-16:00", 1, 0, 0);
count("B6 SICK LEAVE deletreado", "13-Dec-26 SICK LEAVE", 1, 0, 0);
count("B7 REST DAY deletreado", "13-Dec-26 REST DAY", 1, 0, 0);
count("B8 MEDICAL con horas: control, avisa", "13-Dec-26 MEDICAL 09:00-12:00", 0, 0, 1);
count("B9 UNPAID LEAVE: es vacaciones", "13-Dec-26 UNPAID LEAVE", 1, 0, 0);
count("B10 MATERNITY LEAVE: es vacaciones", "13-Dec-26 MATERNITY LEAVE", 1, 0, 0);

// --- C: controles ---
flight("C1 básico", "13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
{
  const txt = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const r = parseRoster(txt);
  check("C2 diciembre 2026 intacto", r.events.length === 24 && fl(r).length === 6 && r.unparsed.length === 4, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length}`);
}


// --- A5: aeropuerto entre paréntesis, variantes y guardas ---
flight("A5a paréntesis en minúsculas", "13-Dec-26 EK185 (dxb) 08:15 (bcn) 12:50", "04:15", "11:50");
flight("A5b solo el origen entre paréntesis", "13-Dec-26 EK185 (DXB) 08:15 BCN 12:50", "04:15", "11:50");
flight("A5c solo el destino entre paréntesis", "13-Dec-26 EK185 DXB 08:15 (BCN) 12:50", "04:15", "11:50");
flight("A5d paréntesis + report", "13-Dec-26 EK185 (DXB) 08:15 (BCN) 12:50 Report 06:45", "02:45", "11:50");
legs("A5e paréntesis en las dos patas", "13-Dec-26 EK185 (DXB) 08:15 (BCN) 12:50 EK186 (BCN) 15:30 (DXB) 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("A5f zona entre paréntesis tras la hora (control)", "13-Dec-26 EK185 DXB 08:15 (GST) BCN 12:50", "04:15", "11:50");
count("A5g (IST) no se toca: ambiguo, avisa", "13-Dec-26 EK185 DXB 08:15 (IST) BCN 12:50", 0, 0, 1);
flight("A5h ciudad entre paréntesis (control: sigue)", "13-Dec-26 EK185 — Dubai (DXB) 08:15 → Barcelona (BCN) 12:50", "04:15", "11:50");
flight("A5i llegada con etiqueta y destino entre paréntesis", "13-Dec-26 EK185 DXB 08:15 Arrival 12:50 (BCN)", "04:15", "11:50");
count("A5j paréntesis en duty con base", "13-Dec-26 SBY (DXB) 08:00-16:00", 1, 0, 0);
flight("A5k EK tras las líneas etiquetadas: ya se resuelve (ciclo 44)", "Departure: 13 Dec 2026, 08:15 Dubai (DXB)\nArrival: 13 Dec 2026, 12:50 Barcelona (BCN)\nFlight EK185", "04:15", "11:50");

// --- M: etiqueta suelta entre número y ruta / tras la salida canónica ---
flight("M1a Dep entre número y ruta", "13-Dec-26 EK185 Dep 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M1b Departure entre número y ruta", "13-Dec-26 EK185 Departure 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M1c Departing entre número y ruta", "13-Dec-26 EK185 Departing 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M1d STD entre número y ruta", "13-Dec-26 EK185 STD 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M1e ETD entre número y ruta", "13-Dec-26 EK185 ETD 09:00 DXB BCN 12:50", "05:00", "11:50");
flight("M1f Dep: con dos puntos entre número y ruta", "13-Dec-26 EK185 Dep: 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M1g Salida entre número y ruta", "13-Dec-26 EK185 Salida 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("M2a Arr tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 Arr 12:50 BCN", "04:15", "11:50");
flight("M2b Arrival tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 Arrival 12:50 BCN", "04:15", "11:50");
flight("M2c Arrival: con dos puntos tras la salida", "13-Dec-26 EK185 DXB 08:15 Arrival: 12:50 BCN", "04:15", "11:50");
flight("M2d STA tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 STA 12:50 BCN", "04:15", "11:50");
flight("M2e ETA tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 ETA 13:30 BCN", "04:15", "12:30");
flight("M2f Arriving tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 Arriving 12:50 BCN", "04:15", "11:50");
flight("M2g Llegada tras la salida canónica", "13-Dec-26 EK185 DXB 08:15 Llegada 12:50 BCN", "04:15", "11:50");
legs("M2h Arr tras la salida + segunda pata numerada", "13-Dec-26 EK185 DXB 08:15 Arr 12:50 BCN EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);

// --- A21: etiquetas con dos puntos, variantes ---
flight("A21a Dep:/Arr: con dos puntos", "13-Dec-26 EK185 DXB Dep: 08:15 BCN Arr: 12:50", "04:15", "11:50");
flight("A21b ETD:/ETA: como únicas horas", "13-Dec-26 EK185 DXB ETD: 09:00 BCN ETA: 13:30", "05:00", "12:30");
flight("A21c STD:/ETD: duplicados con dos puntos", "13-Dec-26 EK185 DXB STD: 08:15 ETD: 08:15 BCN STA: 12:50 ETA: 12:50", "04:15", "11:50");
flight("A21d STD: con retraso estimado", "13-Dec-26 EK185 DXB STD: 08:15 ETD: 09:00 BCN STA: 12:50 ETA: 13:30", "04:15", "11:50");

// --- A24: planned departure/arrival, variantes ---
flight("A24a planned departure con dos puntos", "13-Dec-26 EK185 DXB Planned departure: 08:15 BCN 12:50", "04:15", "11:50");
flight("A24b planned arrival tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN Planned arrival 12:50", "04:15", "11:50");
flight("A24c planned arrival con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN Planned arrival: 12:50", "04:15", "11:50");
flight("A24d planned departure minúsculas", "13-Dec-26 EK185 DXB planned departure 08:15 BCN 12:50", "04:15", "11:50");

// --- A28: fecha numérica con espacios, variantes y guardas ---
flight("A28a fecha con espacios y año de 4 cifras", "13 12 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A28b fecha ISO con espacios", "2026 12 13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
legs("A28c dos días con fecha de espacios", "13 12 26 EK185 DXB 08:15 BCN 12:50\n14 12 26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
count("A28d mes inválido: no crea fecha", "13 25 26 EK185 DXB 08:15 BCN 12:50", 0, 0, 1);
count("A28e día inválido: no crea fecha", "45 12 26 EK185 DXB 08:15 BCN 12:50", 0, 0, 1);
count("A28f fecha con espacios + vacaciones", "06 12 26 LV", 1, 0, 0);

// --- B2: ON CALL, variantes ---
count("B2a ON-CALL con guion", "13-Dec-26 ON-CALL 08:00-16:00", 1, 0, 0);
count("B2b On Call con mayúsculas mixtas", "13-Dec-26 On Call 08:00-16:00", 1, 0, 0);
count("B2c ON CALL con una hora", "13-Dec-26 ON CALL 08:00", 1, 0, 0);
count("B2d ON CALL solo: avisa, no inventa", "13-Dec-26 ON CALL", 0, 0, 1);
count("B2e ON CALL tras vuelo: avisa STANDBY", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nON CALL 08:00-16:00", 1, 1, 1);
count("B2f ONCALL pegado: también es standby", "13-Dec-26 ONCALL 08:00-16:00", 1, 0, 0);

// --- Controles ---
{
  const txt = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const r = parseRoster(txt);
  check("C1 diciembre 2026 intacto", r.events.length === 24 && fl(r).length === 6 && r.unparsed.length === 4, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length}`);
}
flight("C2 básico", "13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");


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

console.log(failures === 0 ? "CICLO 42: TODAS LAS COMPROBACIONES PASAN" : `CICLO 42: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
