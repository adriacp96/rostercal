// Ciclo 43 — parser: "FDP 06:35" (duración del servicio) ya no se lee
// como report (el evento empezaba 1 h 40 min antes); segunda pata con
// etiquetas Dep/Arr pero sin aeropuertos ("Dep 15:30 Arr 01:00 EK186")
// que se perdía en silencio y alargaba el evento 2 h 40 min como fin de
// servicio falso: ahora es la forma F de continuación (avisa, el evento
// termina en la llegada, no se inventa la ruta); rango de horas primero
// con el número en medio ("08:15-12:50 EK185 DXB-BCN"); y la ventana de
// duty propia ("Duty 06:45-13:20", "Flight Duty Period 06:35") que ya no
// dispara el aviso falso de código DUTY en un día con vuelo.
// Regresiones cazadas por la batería antigua al probar el primer
// arreglo y corregidas: "Dep"/"Arr" NO van en NON_DUTY_LABEL_RE (la
// cabecera de la vista Print trae "Departure"/"Arrival" y filtraba el
// report del EK215; y el pin del ciclo 27 fija que "Dep 08:15" antes del
// vuelo ES el report) — la guarda vive solo en dutyEndFromSegment; y el
// pin P29 del ciclo 36 ("FDP 13:20" como fin de servicio) se actualiza:
// FDP es una duración, nunca una hora de reloj.
// Decisiones documentadas: SL es código real (baja por enfermedad); el
// número tras las líneas etiquetadas ya se resuelve (ciclo 44: ventana
// hacia adelante + reescrituras From/To/Flight); la forma F ya avisa también tras otra línea
// (ciclo 44: Layover, Hotel, nota); la vuelta sin fecha propia cae en
// el día de la ida (ciclo 28); no hay escala inventada entre una llegada
// a BCN y una salida de DXB. Controles: diciembre 2026, .ics v3.45.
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
function warned(name, text, nWarn) {
  const r = parseRoster(text);
  check(name, r.warnings.length === nWarn, `warnings=${r.warnings.length} ${r.warnings.join("; ")}`);
}

// --- A: report / fin de servicio en líneas sueltas tras el vuelo ---
flight("A1 report con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport: 06:45", "02:45", "11:50");
flight("A2 duty end con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End: 13:20", "04:15", "12:20");
flight("A3 sign-on con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign-on: 06:45", "02:45", "11:50");
flight("A4 briefing con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing: 06:45", "02:45", "11:50");
flight("A5 check-in con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in: 06:45", "02:45", "11:50");
flight("A6 report y duty end en líneas sueltas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20", "02:45", "12:20");
flight("A7 duty con espacios alrededor del guion", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty 06:45 - 13:20", "02:45", "12:20");
flight("A8 duty con dos puntos y espacios", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45 - 13:20", "02:45", "12:20");
flight("A9 FDP con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP: 06:35", "04:15", "11:50");
flight("A10 block time con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock time: 07:35", "04:15", "11:50");

// --- B: líneas de operación entre patas ---
legs("B1 hotel entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky, Carrer de Pere IV 272\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B2 transfer entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransfer: Bus to hotel\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B3 crew rest entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 25:05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B4 return como segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReturn: EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B5 fecha repetida en cada pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B6 patas separadas por coma en una línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B7 patas separadas por doble barra", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 // EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B8 línea en blanco entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("B9 segunda pata con Dep/Arr y número al final", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 15:30 Arr 01:00 EK186", ["2026-12-13 04:15→11:50"], 1);
legs("B10 continuación forma A con número al final", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBCN 15:30 DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("B11 tercera pata tras dos numeradas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 08:00 LAX 14:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 04:00→22:00"], 0);
legs("B12 tercera pata 02:00 tras llegada 01:00", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 02:00 LAX 08:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-13 22:00→16:00"], 0);
legs("B13 tercera pata 00:30 rueda al día siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 00:30 LAX 06:30", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 20:30→14:30"], 0);

// --- C: sin fecha, fecha al final, cabecera de mes ---
count("C1 dos patas sin fecha no inventan nada", "EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", 0, 0);
flight("C2 fecha al final del bloque", "EK185 DXB 08:15 BCN 12:50\n13-Dec-26", "04:15", "11:50");
legs("C3 cabecera de mes + día pelado", "December 2026\n13 EK185 DXB 08:15 BCN 12:50", ["2026-12-13 04:15→11:50"], 0);
legs("C4 cabecera de mes + dos días pelados", "December 2026\n13 EK185 DXB 08:15 BCN 12:50\n14 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);

// --- D: pegado tabular (Print) ---
flight("D1 tabulado con tabuladores", "13-Dec-26\tEK185\tDXB\t08:15\tBCN\t12:50", "04:15", "11:50");
flight("D2 tabulado con espacios múltiples", "13-Dec-26   EK185   DXB   08:15   BCN   12:50", "04:15", "11:50");

// --- E: español ---
flight("E1 etiquetas en español", "Fecha: 13-dic-26 Vuelo: EK185 Salida: DXB 08:15 Llegada: BCN 12:50", "04:15", "11:50");
flight("E2 salida/llegada en español sueltas", "13-dic-26 EK185 DXB Salida 08:15 BCN Llegada 12:50", "04:15", "11:50");

// --- F: horas primero / número tras líneas etiquetadas ---
flight("F1 horas primero con rango y ruta con guion", "13-Dec-26 08:15-12:50 EK185 DXB-BCN", "04:15", "11:50");
flight("F2 número tras líneas etiquetadas: ya se resuelve (ciclo 44)", "13-Dec-26\nDeparture: DXB 08:15\nArrival: BCN 12:50\nFlight: EK185", "04:15", "11:50");
flight("F3 número antes de las líneas etiquetadas", "13-Dec-26 EK185\nDeparture: DXB 08:15\nArrival: BCN 12:50", "04:15", "11:50");

// --- G: avión / matrícula tras el vuelo ---
flight("G1 aircraft con modelo deletreado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: Boeing 777-300ER", "04:15", "11:50");
flight("G2 aircraft B777 pelado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777", "04:15", "11:50");
flight("G3 registration con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRegistration: A6-EQK", "04:15", "11:50");
flight("G4 layover con dos puntos tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover: 25:05", "04:15", "11:50");

// --- H: códigos y rangos ---
count("H1 RECURRENT con rango", "13-Dec-26 RECURRENT 08:00-12:00", 1, 0);
count("H2 SL es código real (baja por enfermedad)", "13-Dec-26 SL 08:00-12:00", 1, 0, 0);
count("H3 ON CALL con una sola hora", "13-Dec-26 ON CALL 08:00", 1, 0);
count("H4 standby con fecha y rango", "13-Dec-26 SBY 08:00-16:00", 1, 0);

// --- A: FDP como duración, nunca report ni fin de servicio ---
flight("A1 FDP rango no es report ni fin", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 06:35-13:20", "04:15", "11:50");
flight("A2 Flight Duty Period pelado no avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFlight Duty Period 06:35", "04:15", "11:50", 0);
flight("A3 FDP 13:20 tras la llegada no es fin", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 13:20", "04:15", "11:50");
flight("A4 FDP con report etiquetado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45\nFDP 06:35", "02:45", "11:50");
flight("A5 FDP antes del vuelo no es report", "13-Dec-26 FDP 06:35 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("A6 Duty rango propio no avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty 06:45-13:20", "02:45", "12:20", 0);
flight("A7 Duty rango distinto sí avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDUTY 08:00-16:00", "04:15", "11:50", 1);
flight("A8 Duty con dos puntos propio no avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45-13:20", "02:45", "12:20", 0);

// --- B: forma F, variantes ---
flight("B1 STD/STA sin aeropuertos avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSTD 15:30 STA 01:00 EK186", "04:15", "11:50", 1);
flight("B2 Dep/Arr sin número avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 15:30 Arr 01:00", "04:15", "11:50", 1);
flight("B3 Departure/Arrival deletreados", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDeparture 15:30 Arrival 01:00 EK186", "04:15", "11:50", 1);
flight("B4 Dep:/Arr: con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep: 15:30 Arr: 01:00 EK186", "04:15", "11:50", 1);
flight("B5 Dep/Arr repetidos del propio vuelo no avisan", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 08:15 Arr 12:50", "04:15", "11:50", 0);
flight("B6 Arr repetida no avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nArr 12:50", "04:15", "11:50", 0);
flight("B7 forma F en minúsculas", "13-dec-26 ek185 dxb 08:15 bcn 12:50\ndep 15:30 arr 01:00 ek186", "04:15", "11:50", 1);
flight("B8 forma F tras layover: ya avisa (ciclo 44)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nDep 15:30 Arr 01:00 EK186", "04:15", "11:50", 1);

// --- C: F1, variantes ---
flight("C1 rango con barra", "13-Dec-26 08:15/12:50 EK185 DXB-BCN", "04:15", "11:50");
flight("C2 ruta con barra", "13-Dec-26 08:15-12:50 EK185 DXB/BCN", "04:15", "11:50");
flight("C3 rango con espacios alrededor del guion", "13-Dec-26 08:15 - 12:50 EK185 DXB-BCN", "04:15", "11:50");
flight("C4 minúsculas", "13-dec-26 08:15-12:50 ek185 dxb-bcn", "04:15", "11:50");
flight("C5 letra al final del número", "13-Dec-26 08:15-12:50 EK185A DXB-BCN", "04:15", "11:50");
count("C6 una sola hora no inventa la llegada", "13-Dec-26 08:15 EK185 DXB-BCN", 0, 0, 1);
count("C7 report + salida con espacio no se lee como rango", "13-Dec-26 06:45 08:15 EK185 DXB-BCN", 0, 0, 1);

// --- D: regresiones de las etiquetas Dep/Arr en la lista no-duty ---
flight("D1 M1 ciclo 42 sigue", "13-Dec-26 EK185 Dep 08:15 DXB BCN 12:50", "04:15", "11:50");
flight("D2 M2 ciclo 42 sigue", "13-Dec-26 EK185 DXB 08:15 Arr 12:50 BCN", "04:15", "11:50");
flight("D3 report antes del número sigue", "13-Dec-26 Report 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("D4 duty end tras el vuelo sigue", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20", "04:15", "12:20");
warned("D5 ETA revisada sigue avisando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nETA 13:30", 1);
flight("D6 STD/STA propias no son fin", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSTD 08:15 STA 12:50", "04:15", "11:50", 0);

// --- E: forma F seguida de pata numerada ---
count("E1 pata numerada tras la forma F (sin escala inventada BCN→DXB)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 15:30 Arr 01:00 EK186\nEK187 DXB 08:00 LAX 14:00", 2, 2, 1);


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

console.log(failures === 0 ? "CICLO 43: TODAS LAS COMPROBACIONES PASAN" : `CICLO 43: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
