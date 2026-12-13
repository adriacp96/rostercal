// Ciclo 31 — parser: report con etiqueta entre el número y el origen
// (Report/Sign-on/Show, con hora de 4 dígitos), fecha detrás de cada
// pata, fecha mes-primero con hora pegada, terminal T3, horas entre
// paréntesis, punto medio como separador, slash entre horas, horas
// primero con flecha, "Annual Leave" y "Ground Duties" deletreados, y la
// segunda pata sin número que ya no se traga en silencio (ni su salida
// como fin de servicio). Controles: la fecha detrás no cruza de línea
// (regresión de diciembre 2026: EK220 el 27, XX el 29 y 30), el report
// con etiqueta en la segunda pata, la fecha duplicada, y el report
// etiquetado detrás (ciclo 5).
import { parseRoster } from "./app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const ev = (r) => r.events;
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);

function flight(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd;
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function duty(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const e = ev(r);
  const ok = e.length === 1 && iso(e[0].startUtc) === expStart && iso(e[0].endUtc) === expEnd;
  check(name, ok, `eventos=${e.length} ${e.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length}`);
}
function count(name, text, nEvents, nFlights = null) {
  const r = parseRoster(text);
  const ok = ev(r).length === nEvents && (nFlights === null || fl(r).length === nFlights);
  check(name, ok, `eventos=${ev(r).length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function legs(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${ev(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

function noNumber(name, text) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === "04:15" && iso(f[0].endUtc) === "11:50" && r.unparsed.length === 1 && /sin número de vuelo/.test(r.unparsed[0].reason);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
flight("S1 EK con espacio", "13-Dec-26 EK 185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S2 hora con segundos", "13-Dec-26 EK185 DXB 08:15:00 BCN 12:50:00", "04:15", "11:50");
flight("S3 horas de 4 dígitos", "13-Dec-26 EK185 DXB 0815 BCN 1250", "04:15", "11:50");
flight("S4 report de 4 dígitos", "13-Dec-26 EK185 Report 0645 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("S5 dos puntos tras la fecha", "13-Dec-26: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S6 fecha compacta 13DEC26", "13DEC26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S7 fecha 13 Dec 26", "13 Dec 26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S8 weekday + año de 2 cifras", "Sat 13 Dec 26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S9 fecha ISO primero", "2026-12-13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S10 fecha numérica año 4 cifras", "13/12/2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S11 mes primero + hora + número", "December 13 2026 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("S12 hora de 1 dígito", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50");

// --- Etiquetas y texto alrededor ---
flight("S13 Sign-on como report", "13-Dec-26 EK185 Sign-on 06:45 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("S14 Show como report", "13-Dec-26 EK185 Show 06:45 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("S15 Duty End explícito", "13-Dec-26 EK185 Report 06:45 DXB 08:15 BCN 12:50 Duty End 13:20", "02:45", "12:20");
flight("S16 Block 07:35 no cambia nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Block 07:35", "04:15", "11:50");
flight("S17 Flight No. delante", "13-Dec-26 Flight No. EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S18 terminal T3 tras origen", "13-Dec-26 EK185 DXB T3 08:15 BCN 12:50", "04:15", "11:50");
flight("S19 horas entre paréntesis", "13-Dec-26 EK185 DXB (08:15) - BCN (12:50)", "04:15", "11:50");
flight("S20 puntos medios como separador", "13-Dec-26 EK185 · DXB 08:15 · BCN 12:50", "04:15", "11:50");
flight("S21 slash entre horas", "13-Dec-26 EK185 DXB-BCN 08:15/12:50", "04:15", "11:50");
flight("S22 guion largo entre destino y hora", "13-Dec-26 EK185 DXB 08:15 – BCN 12:50", "04:15", "11:50");
flight("S23 fecha al final tras guion", "EK185 DXB 08:15 BCN 12:50 — 13-Dec-26", "04:15", "11:50");
flight("S24 avión en paréntesis tras llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B777-300ER)", "04:15", "11:50");
flight("S25 avión antes de la ruta", "13-Dec-26 EK185 B777-300ER DXB 08:15 BCN 12:50", "04:15", "11:50");

// --- Varias patas y hotel ---
legs("S26 dos patas con pipe", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
count("S27 dos patas con pipe: 2 vuelos + turnaround", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | EK186 BCN 15:30 DXB 01:00", 3, 2);
legs("S28 dos días con hotel en medio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("S29 fecha tras cada pata", "EK185 DXB 08:15 BCN 12:50 13-Dec-26\nEK186 BCN 15:30 DXB 01:00 14-Dec-26", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
flight("S30 horas primero con flecha", "13-Dec-26 EK185 08:15 DXB → 12:50 BCN", "04:15", "11:50");
flight("S31 origen hora flecha destino hora", "13-Dec-26 EK185 DXB 08:15 → BCN 12:50", "04:15", "11:50");

// --- Palabras sueltas: días libres y deberes ---
count("S32 Annual Leave deletreado", "Annual Leave 06-11 Dec 2026", 6, 0);
count("S33 Sick leave deletreado", "Sick leave 13-Dec-26", 1, 0);
count("S34 Day off deletreado", "Day off 13-Dec-26", 1, 0);
count("S35 Standby deletreado con horas", "Standby 13-Dec-26 08:00-16:00", 1, 0);
count("S36 Ground Duties deletreado", "13-Dec-26 Ground Duties 08:00-16:00", 1, 0);
count("S37 Office solo (código desde el ciclo 41)", "13-Dec-26 Office 08:00-16:00", 1, 0);
count("S38 Briefing con rango (código desde el ciclo 41)", "13-Dec-26 Briefing 06:45-07:15", 1, 0);
count("S39 OFF", "13-Dec-26 OFF", 1, 0);
count("S40 RDO", "13-Dec-26 RDO", 1, 0);
count("S41 SBY con horas", "13-Dec-26 SBY 08:00-16:00", 1, 0);
count("S42 DUTY con horas", "13-Dec-26 DUTY 08:00-16:00", 1, 0);
count("S43 AJA1 con horas", "13-Dec-26 AJA1 06:45-15:30", 1, 0);
count("S44 cancelado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED", 0, 0);
count("S45 retraso con horas del roster", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED 09:30", 1, 1);
count("S46 sin fecha no hay evento", "EK185 DXB 08:15 BCN 12:50", 0, 0);
count("S47 falta la llegada", "13-Dec-26 EK185 DXB 08:15 BCN", 0, 0);
count("S48 hora mal formada, control", "13-Dec-26 EK185 DXB 08:15 BCN 12:5", 0, 0);
count("S49 XX", "13-Dec-26 XX", 1, 0);
noNumber("S50 dos patas mismo día sin número en la segunda", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 BCN 15:30 DXB 01:00");

// --- Trip y cabeceras ---
flight("S51 Trip 6185 + pata", "Trip 6185\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S52 cabecera de mes + fila", "December 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
count("S54 rango SBY 13-14 Dec: 2 días", "SBY 13-14 Dec 2026", 2, 0);
flight("S55 Crew meal tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Crew meal 13:30", "04:15", "11:50");

legs("R1 report con etiqueta en la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 Report 14:25 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 13:25→21:00"]);
flight("R2 Duty End explícito sigue funcionando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End 13:20", "04:15", "12:20");
flight("R3 fecha duplicada delante y detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
flight("R4 terminal tras destino también", "13-Dec-26 EK185 DXB T3 08:15 BCN T3 12:50", "04:15", "11:50");
flight("R5 Terminal 3 deletreado", "13-Dec-26 EK185 DXB Terminal 3 08:15 BCN 12:50", "04:15", "11:50");
flight("R6 T3 suelto al final no rompe", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 T3", "04:15", "11:50");
count("R7 SBY con rango entre paréntesis", "13-Dec-26 SBY (08:00-16:00)", 1, 0);
flight("R10 mes primero año 2 cifras", "December 13 26 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("R11 Show time con palabra extra", "13-Dec-26 EK185 Show time 06:45 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("R12 Sign on con espacio", "13-Dec-26 EK185 Sign on 06:45 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("R14 guion antes de la fecha detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 - 13-Dec-26", "04:15", "11:50");
count("R16 Ground Duty en singular", "13-Dec-26 Ground Duty 08:00-16:00", 1, 0);
flight("R18 flecha -> con horas primero", "13-Dec-26 EK185 08:15 DXB -> 12:50 BCN", "04:15", "11:50");
flight("R19 slash + fecha detrás", "EK185 DXB-BCN 08:15/12:50 13-Dec-26", "04:15", "11:50");
flight("R20 report etiquetado detrás (control ciclo 5)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45", "02:45", "11:50");

// --- Regresiones cazadas por la batería completa al cerrar el ciclo ---
// P13: dos vuelos con coma y fecha cada uno; la coma se convierte en
// espacio en la limpieza y la reescritura de "fecha detrás" robaba la
// fecha del segundo vuelo para el primero (ciclo 30). S57: la fecha
// detrás con otro vuelo detrás sin coma es del primer vuelo y el
// segundo hereda el mismo día. Q9b: "Normal annual leave 00:01-00:00"
// sigue siendo LEAVE de día completo, no LV (ciclo 3). S59: "Annual
// Leave" con el mes completo ("December 6 - 11, 2026") también expande
// el rango (la primera guarda solo aceptaba el mes abreviado). S60:
// "Ground Duties" a secas no inventa nada.
legs("S56 P13 dos vuelos con coma y fecha cada uno", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, 14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("S57 fecha detrás y otro vuelo detrás sin coma", "EK185 DXB 08:15 BCN 12:50 13-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
{
  const q9b = parseRoster("04-Dec-26 Normal annual leave 00:01-00:00");
  check("S58 'Normal annual leave' con horas sigue siendo LEAVE", q9b.events.some((e) => e.code === "LEAVE" && e.isAllDay) && q9b.unparsed.length === 0, `eventos=${q9b.events.length} unparsed=${q9b.unparsed.length}`);
}
count("S59 Annual Leave mes-primero con rango", "Annual Leave December 6 - 11, 2026", 6, 0);
count("S59b Annual Leave día-primero mes completo", "Annual Leave 06-11 December 2026", 6, 0);
count("S59c Annual Leave mes abreviado con rango", "Annual Leave Dec 6 - 11, 2026", 6, 0);
{
  const gd = parseRoster("13-Dec-26 Ground Duties");
  check("S60 'Ground Duties' a secas no inventa nada", gd.events.length === 0 && gd.unparsed.length === 0, `eventos=${gd.events.length} unparsed=${gd.unparsed.length}`);
}

// --- Diciembre 2026 y .ics v3.45 (regresión anclada cada ciclo) ---
{
  const ROSTER = readFileSync("./test-roster-dic2026.txt", "utf8");
  const r = parseRoster(ROSTER);
  const f = fl(r);
  check("Diciembre 2026: 24 eventos, 6 vuelos", ev(r).length === 24 && f.length === 6, `eventos=${ev(r).length} vuelos=${f.length} unparsed=${r.unparsed.length}`);
  const e185 = f.find((x) => x.flightNum === "EK185");
  check("Diciembre 2026: EK185 02:45Z→12:20Z", !!e185 && iso(e185.startUtc) === "02:45" && iso(e185.endUtc) === "12:20", e185 ? `${iso(e185.startUtc)}→${iso(e185.endUtc)}` : "sin EK185");
  const e220 = f.find((x) => x.flightNum === "EK220");
  check("Diciembre 2026: EK220 el 27 (no el 29)", !!e220 && e220.date === "2026-12-27", e220 ? e220.date : "sin EK220");
  check("Diciembre 2026: 4 sin interpretar, 15/20/24 sin evento", r.unparsed.length === 4, `unparsed=${r.unparsed.length}`);
  const ICS = readFileSync("./roster-ejemplo-dic2026.ics", "utf8");
  check(".ics de ejemplo con PRODID v3.45", ICS.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
}

console.log(failures === 0 ? "CICLO 31 (PARSER): TODAS LAS COMPROBACIONES PASAN" : `CICLO 31 (PARSER): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
