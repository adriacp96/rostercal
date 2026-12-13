// Ciclo 34 — parser: frase from/to con horas peladas sin fecha, ruta con
// barra, líneas de escala (Layover/Turnaround) tras el vuelo que ya no se
// marcan como código, aeropuerto suelto que avisa (MED a secas sigue como
// sin asignación, ciclos 9 y 12), fecha española con "de", mes entero sin
// coma, puntos con año entero, día de semana en español, EK con espacio,
// Flight/Outbound/Leg 1/Return, Dep. con punto, hrs, hora con h, AM/PM con
// espacio, guion y barra en la ruta, duración entre paréntesis, hora antes
// del número, líneas entre patas (layover/hotel/crew rest/gate/pick up/
// report/duty end), misma fecha repetida, fechas tras cada pata, vuelo + LV
// + XX, layover duplicado o tras la última pata, tres LV, cuatro patas (el
// hueco en DXB es tiempo en casa, no escala), cruce de año + XX, SBY a
// secas, XX con horas, AJA sin dígito, vuelo sin horas, DELAYED con
// duración o en la línea siguiente; segunda vuelta: STANDBY/SBY/OFF/RDO,
// AJA1 AJA2, dos DUTY, standby/XX entre patas, patas canceladas, E-Gate +
// report, report + duty end + layover, LAYOVER/TURNAROUND a secas,
// layover + tercera pata, duty end tras la segunda pata, From/To y barra
// en dos patas, aeropuerto suelto otro día, día en blanco, cabecera de
// viaje con aeropuertos, cuatro patas + XX, layover con destino o con
// días, standby cruzando medianoche, hotel con dirección (Pere IV ya no
// dispara el código IV), bus/transfer al hotel entre patas. Controles:
// RDO es día libre conocido; el hueco en la base (DXB) no genera evento
// de escala; MED a secas sigue como sin asignación por ambigüedad.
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
function flight(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd;
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function duty(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const e = r.events;
  const ok = e.length === 1 && iso(e[0].startUtc) === expStart && iso(e[0].endUtc) === expEnd;
  check(name, ok, `eventos=${e.length} ${e.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null, nUnassigned = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed) && (nUnassigned === null || r.unassignedDays.length === nUnassigned);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length}`);
}

// Fechas con palabras y con "de"
flight("S1 fecha española con de", "13 de diciembre de 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S2 mes entero sin coma", "13 December 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S3 puntos con año entero", "13.12.2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S4 día de semana en español", "dom 13 dic 26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// Número y etiquetas
flight("S5 EK con espacio", "13-Dec-26 EK 185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S6 Flight antes del número", "13-Dec-26 Flight EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S7 Dep. con punto", "13-Dec-26 EK185 DXB Dep. 08:15 BCN Arr. 12:50", "04:15", "11:50");
flight("S8 From/To", "13-Dec-26 EK185 From DXB 08:15 To BCN 12:50", "04:15", "11:50");
flight("S9 Outbound", "13-Dec-26 Outbound EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S10 Leg 1", "13-Dec-26 Leg 1: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S11 Return", "14-Dec-26 Return: EK186 BCN 15:30 DXB 01:00", "14:30", "21:00");
// Horas
flight("S12 hrs tras la hora", "13-Dec-26 EK185 DXB 08:15 hrs BCN 12:50 hrs", "04:15", "11:50");
flight("S13 hora con h", "13-Dec-26 EK185 DXB 08h15 BCN 12h50", "04:15", "11:50");
flight("S14 AM/PM con espacio", "13-Dec-26 EK185 DXB 8:15 AM BCN 12:50 PM", "04:15", "11:50");
flight("S15 guion entre origen y destino", "13-Dec-26 EK185 DXB 08:15 - BCN 12:50", "04:15", "11:50");
flight("S16 ruta con barra", "13-Dec-26 EK185 DXB/BCN 08:15 12:50", "04:15", "11:50");
flight("S17 duración entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7h35m)", "04:15", "11:50");
flight("S18 hora antes del número", "13-Dec-26 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
// Layover / hotel / líneas entre patas
count("S19 Layover con destino", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover BCN 25h05", 1, 1, 0);
count("S20 Turnaround con destino", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTurnaround BCN 45 min", 1, 1, 0);
count("S21 layover entre patas (2 vuelos + 1 layover)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S22 hotel entre patas (2 vuelos + 1 layover)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S23 crew rest entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 22:00-06:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S24 gate entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate A12\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S25 hotel con hora entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky 15:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S26 pick up entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick up 14:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S27 report entre patas no rompe la segunda", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S28 mismo día con fecha repetida (2 vuelos + 1 turn)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S29 coma + fecha entre patas en una línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, 14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S30 fechas tras cada pata sin fecha inicial", "EK185 DXB 08:15 BCN 12:50 13-Dec-26 EK186 BCN 15:30 DXB 01:00 14-Dec-26", 3, 2, 0);
count("S31 segunda pata con fecha tras ella", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00 14-Dec-26", 3, 2, 0);
count("S32 vuelo + LV dos días después", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15-Dec-26 LV", 2, 1, 0);
count("S33 viaje completo + XX (2 vuelos + layover + XX)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 XX", 4, 2, 0);
count("S34 duty end + layover entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20\nLayover 25:05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("S35 layover duplicado no duplica eventos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nLayover 25:05", 1, 1, 0);
count("S36 layover tras la última pata se ignora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 08:00", 1, 1, 0);
count("S37 tres LV seguidos", "06-Dec-26 LV\n07-Dec-26 LV\n08-Dec-26 LV", 3, 0, 0);
count("S38 cuatro patas (4 vuelos + 2 layovers; el hueco en DXB es tiempo en casa, no escala)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 EK187 DXB 14:20 BCN 18:55\n16-Dec-26 EK188 BCN 20:40 DXB 06:10", 6, 4, 0);
count("S39 cruce de año + XX", "31-Dec-26 EK187 DXB 14:20 BCN 18:55\n01-Jan-27 EK188 BCN 20:40 DXB 06:10\n02-Jan-27 XX", 4, 2, 0);
// Códigos y controles de silencio
count("S40 SBY a secas (¿se traga en silencio?)", "13-Dec-26 SBY", 1, 0, 0);
count("S41 XX con horas de día completo", "13-Dec-26 XX 00:01-00:00", 1, 0, 0);
count("S42 AJA sin dígito (no interpretado)", "13-Dec-26 AJA", 0, 0, 1);
count("S43 BCN a secas (aeropuerto sin vuelo: no interpretado, no libre)", "13-Dec-26 BCN", 0, 0, 1);
count("S44 vuelo sin horas (no se inventa nada)", "13-Dec-26 EK185 DXB-BCN\nReport 06:45\nDuty End 13:20", 0, 0, 1);
count("S45 DELAYED con duración avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED 45 min", 1, 1, 0);
count("S46 DELAYED en la línea siguiente avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDELAYED", 1, 1, 0);

duty("B1 STANDBY con rango", "13-Dec-26 STANDBY 08:00-16:00", "04:00", "12:00");
count("B2 SBY con base sin horas (reserva día completo)", "13-Dec-26 SBY DXB", 1, 0, 0);
count("B3 OFF con horas (libre de día completo)", "13-Dec-26 OFF 08:00-16:00", 1, 0, 0);
count("B4 RDO es día libre conocido (no un fallo)", "13-Dec-26 RDO", 1, 0, 0);
count("B5 AJA1 AJA2 mismo día (no se inventa nada)", "13-Dec-26 AJA1 AJA2", 0, 0, 1);
count("B6 dos DUTY seguidos", "13-Dec-26 DUTY 06:45-13:20\n14-Dec-26 DUTY 07:00-14:00", 2, 0, 0);
count("B7 standby entre patas (2 vuelos + layover + 1 sin interpretar)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 08:00-16:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 1);
count("B8 XX entre patas (2 vuelos + layover + 1 sin interpretar)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nXX\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 1);
count("B9 primera pata cancelada, las dos siguientes vuelan", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 EK187 DXB 14:20 BCN 18:55", 2, 2, 0);
count("B10 segunda pata cancelada (1 vuelo, sin layover)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 CANCELLED", 1, 1, 0);
flight("B11 E-Gate + report tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate 06:15\nReport 06:45", "02:45", "11:50");
flight("B12 report + duty end + layover en una pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20\nLayover 25:05", "02:45", "12:20");
count("B13 layover + hotel tras el vuelo (sin avisos)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nHotel Melia Sky", 1, 1, 0);
count("B14 turnaround tras el vuelo (sin avisos)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTurnaround 45 min", 1, 1, 0);
count("B15 LAYOVER a secas (día de escala completo)", "13-Dec-26 LAYOVER", 1, 0, 0);
count("B16 TURNAROUND a secas (día de servicio completo, como LAYOVER)", "13-Dec-26 TURNAROUND", 1, 0, 0);
count("B17 layover entre patas + tercera pata (3 vuelos + 1 layover)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 EK187 DXB 14:20 BCN 18:55", 4, 3, 0);
count("B18 duty end tras la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\nDuty End 01:30", 3, 2, 0);
count("B19 From/To en dos patas", "13-Dec-26 EK185 From DXB 08:15 To BCN 12:50\n14-Dec-26 EK186 From BCN 15:30 To DXB 01:00", 3, 2, 0);
count("B20 rutas con barra en dos patas", "13-Dec-26 EK185 DXB/BCN 08:15 12:50\n14-Dec-26 EK186 BCN/DXB 15:30 01:00", 3, 2, 0);
count("B21 aeropuerto suelto otro día (1 vuelo + 1 sin interpretar, 0 sin asignar)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 DXB", 1, 1, 1, 0);
count("B22 día en blanco sigue siendo sin asignación", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15-Dec-26", 1, 1, 0, 1);
count("B23 cabecera de viaje con aeropuertos no avisa", "Trip 6215 DXB-BCN 13-14 Dec 2026", 0, 0, 0, 0);
count("B24 cuatro patas + XX", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 EK187 DXB 14:20 BCN 18:55\n16-Dec-26 EK188 BCN 20:40 DXB 06:10\n17-Dec-26 XX", 7, 4, 0);
count("B25 layover con destino entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover BCN 25h05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("B26 standby cruzando medianoche + XX", "13-Dec-26 SBY 20:00-08:00\n14-Dec-26 XX", 2, 0, 0);
flight("B27 report + duty end en líneas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20", "02:45", "12:20");
count("B28 primera pata con retraso, segunda vuela", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("B29 layover con días entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 1d 01:05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("B30 hotel con dirección entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky, Carrer de Pere IV 272\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("B31 MED a secas sigue como sin asignación (ciclos 9 y 12: ambiguo con código médico)", "13-Dec-26 MED", 0, 0, 0, 1);
count("B32 bus al hotel entre patas (sin avisos)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus to hotel 15:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);
count("B33 transfer al hotel entre patas (sin avisos)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransfer to hotel 15:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 0);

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

console.log(failures === 0 ? "CICLO 34: TODAS LAS COMPROBACIONES PASAN" : `CICLO 34: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
