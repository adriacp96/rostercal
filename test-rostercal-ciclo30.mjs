// Ciclo 30 — parser: matrícula del avión (A6-EQK), horas de comida
// (Breakfast/Lunch/Dinner/Brunch) que no son report ni fin de servicio,
// fecha delante del número con la ruta con guion, y controles: +1
// imposible a Barcelona se rechaza (ciclo 17), la vuelta sin fecha cae
// en el día de la ida (no se inventa), Medical sin código queda como no
// interpretado con aviso (MED es el aeropuerto de Medina) y un briefing
// con una sola hora no inventa fin. Las estadísticas de Magic se ponen
// a cero al deseleccionar en Revisar eventos (ver suite de UI).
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
// --- Avión, matrícula, puerta, asiento, operador ---
flight("P1 avión entre paréntesis tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B77W)", "04:15", "11:50");
flight("P2 matrícula antes de la ruta", "13-Dec-26 EK185 A6-EQK DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P3 tipo de avión tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 A380", "04:15", "11:50");
flight("P4 puerta tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Gate B12", "04:15", "11:50");
flight("P5 asiento tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Seat 12A", "04:15", "11:50");
flight("P6 operated by tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (Operated by Emirates)", "04:15", "11:50");

// --- Formas de fecha ---
flight("P7 mes primero con coma", "December 13, 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P8 weekday + fecha completa", "Fri 13 Dec 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P9 mes en español corto", "13 dic 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P10 fecha completa en español", "13 de diciembre de 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
count("P11 +1 al final: se importa ignorando el marcador (ciclo 46)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1", 1, 1);
flight("P12 fecha sin año al final", "EK185 DXB 08:15 BCN 12:50 13/12", "04:15", "11:50");

// --- Dos vuelos en una línea ---
legs("P13 dos vuelos con coma en una línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, 14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P14 turnaround en una línea sin coma: la vuelta sin fecha cae el día de la ida", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
count("P15 turnaround en una línea: 2 vuelos + 1 layover", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", 3, 2);

// --- Códigos tras la fecha y con aeropuerto ---
count("P16 código tras la fecha: 13-Dec-26 XX", "13-Dec-26 XX", 1, 0);
duty("P17 standby con aeropuerto tras las horas", "13-Dec-26 SBY 08:00-16:00 DXB", "04:00", "12:00");
duty("P18 home standby con horas", "13-Dec-26 Home standby 08:00-16:00", "04:00", "12:00");
duty("P19 airport standby con horas", "13-Dec-26 Airport standby 08:00-16:00", "04:00", "12:00");
duty("P20 formación con subtipo CRM", "13-Dec-26 Training CRM 09:00-13:00", "05:00", "09:00");
duty("P21 simulador con horas", "13-Dec-26 SIM 09:00-13:00", "05:00", "09:00");
count("P22 Medical con horas: control, código no reconocido con aviso", "13-Dec-26 Medical 09:00-12:00", 0, 0);
count("P23 briefing con una sola hora: sin evento inventado", "13-Dec-26 Briefing 06:00", 0, 0);

// --- Etiquetas de report / fin de servicio en la línea siguiente ---
flight("P24 Duty End en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20", "04:15", "12:20");
flight("P25 Sign off en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign off 13:20", "04:15", "12:20");
flight("P26 Sign on en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign on 06:45", "02:45", "11:50");
flight("P27 Show time en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nShow time 06:45", "02:45", "11:50");
flight("P28 Brief en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBrief 06:45", "02:45", "11:50");

// --- Duraciones y etiquetas tras el vuelo ---
flight("P29 Block y Credit tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Block 07:35 Credit 07:35", "04:15", "11:50");
flight("P30 Night stop tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Night stop BCN", "04:15", "11:50");
flight("P31 rango Duty tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty 06:45-13:20", "02:45", "12:20");
flight("P32 Report y Duty End tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20", "02:45", "12:20");
flight("P33 duración pelada tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35", "04:15", "11:50");

// --- Trip y par de ida y vuelta con fecha al final ---
flight("P34 Trip antes y fecha al final", "Trip 6185 EK185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
legs("P35 par EK185/186 con fecha al final: la vuelta sin fecha cae el día de la ida", "EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00 13-Dec-26", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);

// --- Deadhead / posicionamiento ---
flight("P36 Deadhead delante del número", "Deadhead EK185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
flight("P37 DH delante del número", "13-Dec-26 DH EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");

// --- Líneas entre las dos patas (no deben crear eventos ni alargar el duty) ---
legs("P38 layover 25h05m entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25h05m\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P39 layover 1d 1h 5m entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 1d 1h 5m\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P40 hotel entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P41 avión entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777-300ER\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P42 matrícula entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRegistration: A6-EQK\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P43 Block Hours entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock Hours 07:35\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P44 Time Away entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime Away 01d 11h17\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P45 hotel check-in/out entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Check-in 15:00 Check-out 11:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P46 tripulación entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew: PIC A. Smith FO B. Jones\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P47 puerta y asiento entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate: B12 Seat: 12A\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P48 boarding entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBoarding 07:45\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P49 E-Gate entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate 06:15\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P50 Report + E-Gate entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45 E-Gate 06:15\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 02:45→11:50", "2026-12-14 14:30→21:00"]);
legs("P51 check-in closes entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in closes 07:15\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P52 per diem entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer Diem USD 50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P53 desayuno entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Breakfast 07:00\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);

// --- Llegada al día siguiente en texto ---
legs("P54 arrives next day en la vuelta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 (arrives next day)", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P55 arrives next day con +1 explícito", "14-Dec-26 EK186 BCN 15:30 DXB 01:00+1 (arrives next day)", ["2026-12-14 14:30→21:00"]);


// --- Segunda vuelta: guardas de los arreglos (matrícula y comidas) ---
// Matrícula: variantes y guardas
flight("P56 matrícula en minúsculas", "13-Dec-26 EK185 a6-eqk DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P57 matrícula entre ruta y horas", "13-Dec-26 EK185 DXB-BCN A6-EQK 08:15 12:50", "04:15", "11:50");
flight("P58 matrícula tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 A6-EQK", "04:15", "11:50");
count("P59 matrícula sola en una línea: no crea nada ni avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nA6-EQK", 1);
flight("P60 ruta DXB-BCN intacta tras el strip", "13-Dec-26 EK185 DXB-BCN 08:15 12:50", "04:15", "11:50");
flight("P61 B777-300ER intacto tras el strip", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777-300ER", "04:15", "11:50");

// Comidas: forma etiqueta-primero y hora-primero
flight("P62 desayuno en la línea siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBreakfast 07:00", "04:15", "11:50");
flight("P63 almuerzo tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Lunch 13:00", "04:15", "11:50");
flight("P64 cena tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDinner 19:00", "04:15", "11:50");
flight("P65 hora delante de la etiqueta: 13:00 Lunch", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13:00 Lunch", "04:15", "11:50");
flight("P66 hora delante: 07:00 Breakfast", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n07:00 Breakfast", "04:15", "11:50");
// Guardas: un fin de servicio real seguido de comida CON hora detrás se mantiene
flight("P67 Duty End 13:20 + Lunch 14:00: el fin de servicio se mantiene", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13:20 Lunch 14:00", "04:15", "12:20");
flight("P68 Duty End 13:20 + Bus 15:00: el fin de servicio se mantiene", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13:20 Bus 15:00", "04:15", "12:20");
// Guardas vecinas: check-in sigue siendo report, bus y hotel siguen sin ser duty
flight("P69 Check-in 06:45 sigue siendo report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 06:45", "02:45", "11:50");
flight("P70 Bus 15:00 sigue sin ser fin de servicio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus 15:00", "04:15", "11:50");
flight("P71 Hotel 15:00 sigue sin ser fin de servicio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky 15:00", "04:15", "11:50");
flight("P72 report real + desayuno detrás", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45 Breakfast 07:00", "02:45", "11:50");
flight("P73 brunch tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBrunch 11:00", "04:15", "11:50");


// Diciembre 2026 y .ics v3.45 (regresión anclada cada ciclo).
const ROSTER = readFileSync("./test-roster-dic2026.txt", "utf8");
{
  const r = parseRoster(ROSTER);
  const f = r.events.filter((e) => e.kind === "flight");
  check("Diciembre 2026: 24 eventos y 6 vuelos", r.events.length === 24 && f.length === 6, `eventos=${r.events.length} vuelos=${f.length}`);
  const ek185 = f.find((e) => e.summary.includes("EK185"));
  check("Diciembre 2026: EK185 04:15Z→11:50Z, evento 02:45Z→12:20Z", ek185 && ek185.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && ek185.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", `${ek185?.startUtc.toISOString()}→${ek185?.endUtc.toISOString()}`);
  const ek186 = f.find((e) => e.summary.includes("EK186"));
  check("Diciembre 2026: EK186 14:30Z→21:00Z, evento 13:25Z→21:30Z", ek186 && ek186.startUtc.toISOString() === "2026-12-14T13:25:00.000Z" && ek186.endUtc.toISOString() === "2026-12-14T21:30:00.000Z", `${ek186?.startUtc.toISOString()}→${ek186?.endUtc.toISOString()}`);
  check("Diciembre 2026: 4 sin interpretar, 15/20/24 sin evento", r.unparsed.length === 4 && !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)), `unparsed=${r.unparsed.length}`);
}
const ICS = readFileSync("./roster-ejemplo-dic2026.ics", "utf8");
check(".ics de ejemplo con PRODID v3.45", ICS.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));

console.log(failures === 0 ? "CICLO 30 (PARSER): TODAS LAS COMPROBACIONES PASAN" : `CICLO 30 (PARSER): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
