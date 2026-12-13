// Ciclo 44 — parser: fila Print con el report pelado entre el número y
// el origen ("EK185 06:45 DXB 08:15 BCN 12:50 07:35 13:20", también sin
// prefijo EK y con la ruta primero), que se perdía entera con aviso; las
// frases de permiso ("Paternity/Sick/Maternity/Unpaid/Study/
// Compassionate/Parental/Sabbatical Leave" → LV/SL); el código
// desconocido con rango o día solo y el aeropuerto suelto antes de la
// fecha ("ZZZ 06-11 Dec 2026", "BCN/DXB 13-Dec-26"), que desaparecían en
// silencio; "End of duty 13:20" tras el vuelo, que disparaba el aviso
// falso de código DUTY; la fecha de la segunda pata en paréntesis al
// final ("EK186 BCN 15:30 DXB 01:00 (14-Dec-26)"); la forma F de
// continuación tras otra línea (Layover, Hotel, nota), que antes quedaba
// bien pero sin aviso; y el número tras las líneas etiquetadas
// ("Date:/Departure:/Arrival:/Flight:/From:/To:"), limitación del ciclo
// 42 que ya se resuelve, con la ventana hacia adelante y las reescrituras
// From/To/Flight. Regresiones cazadas al probar: el salto de líneas de
// operación se comía las horas compactas ("1530 BCN DXB 0100") y el strip
// de etiquetas unía líneas por el salto sin comprobar el aeropuerto
// ("Hotel: Melia Sky\nDep 15:30" → "Sky 15:30"); la segunda pata no roba
// el report etiquetado de la primera. Controles: pegado vertical, briefing
// y report tras el vuelo, códigos tras el vuelo, segunda pata cancelada,
// duraciones de escala, líneas de operación, diciembre 2026, .ics v3.45.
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

// --- A: fila Print con report pelado entre número y origen (Fix A) ---
flight("A1 EK primero + 5 horas: report 02:45Z fin 12:20Z", "13-Dec-26 EK185 06:45 DXB 08:15 BCN 12:50 07:35 13:20", "02:45", "12:20", 0);
flight("A2 número pelado + 5 horas (fila Print real)", "13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20", "02:45", "12:20", 0);
flight("A3 EK primero + 4 horas: report 02:45Z fin 12:20Z", "13-Dec-26 EK185 06:45 DXB 08:15 BCN 12:50 13:20", "02:45", "12:20", 0);
flight("A4 número pelado + 4 horas", "13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 13:20", "02:45", "12:20", 0);
count("A5 EK primero + 3 horas: ambigua, avisa sin inventar", "13-Dec-26 EK185 06:45 DXB 08:15 BCN 12:50", 0, 0, 1);
flight("A6 ruta con guion + 5 horas: rep 02:45Z fin 12:20Z", "13-Dec-26 EK185 DXB-BCN 06:45 08:15 12:50 07:35 13:20", "02:45", "12:20", 0);
flight("A7 ruta con espacios + 5 horas", "13-Dec-26 EK185 DXB BCN 06:45 08:15 12:50 07:35 13:20", "02:45", "12:20", 0);
flight("A8 ruta con guion + 4 horas sin report", "13-Dec-26 EK185 DXB-BCN 08:15 12:50 07:35 13:20", "04:15", "12:20", 0);
flight("A9 ruta con guion + 3 horas, solo lectura rep", "13-Dec-26 EK185 DXB-BCN 06:45 08:15 12:50", "02:45", "11:50", 0);
flight("A10 ruta con guion + 2 horas (dep, arr)", "13-Dec-26 EK185 DXB-BCN 08:15 12:50", "04:15", "11:50", 0);
count("A11 fila con tabuladores SIN aeropuertos: no se inventa la ruta, avisa", "13-Dec-26\tEK185\t06:45\t08:15\t12:50\t07:35\t13:20", 0, 0, 1);
count("A12 fila con espacios SIN aeropuertos: no se inventa la ruta, avisa", "13-Dec-26 EK185 06:45 08:15 12:50 07:35 13:20", 0, 0, 1);
count("A13 fila sin report SIN aeropuertos: no se inventa la ruta, avisa", "13-Dec-26 EK185 08:15 12:50 07:35 13:20", 0, 0, 1);
flight("A14 fila con duración en paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (7h35m)", "04:15", "11:50", 0);

// --- B: frases de permiso (Fix B) ---
count("B1 Paternity Leave 06-11 Dec 2026: 6 días", "Paternity Leave 06-11 Dec 2026", 6, 0, 0);
count("B2 Sick Leave 06-11 Dec 2026: 6 días de baja", "Sick Leave 06-11 Dec 2026", 6, 0, 0);
count("B3 Maternity Leave 06-11 Dec 2026: 6 días", "Maternity Leave 06-11 Dec 2026", 6, 0, 0);
count("B4 Unpaid Leave 06-11 Dec 2026: 6 días", "Unpaid Leave 06-11 Dec 2026", 6, 0, 0);
count("B5 Study Leave 06-11 Dec 2026: 6 días", "Study Leave 06-11 Dec 2026", 6, 0, 0);
count("B6 Compassionate Leave 06-11 Dec 2026: 6 días", "Compassionate Leave 06-11 Dec 2026", 6, 0, 0);
count("B7 Parental Leave 06-11 Dec 2026: 6 días", "Parental Leave 06-11 Dec 2026", 6, 0, 0);
count("B8 Sabbatical Leave 06-11 Dec 2026: 6 días", "Sabbatical Leave 06-11 Dec 2026", 6, 0, 0);
count("B9 Leave pelado 06-11 Dec 2026: 6 días", "Leave 06-11 Dec 2026", 6, 0, 0);
count("B10 Sick Leave un día con horas: 1 evento", "13-Dec-26 Sick Leave 08:00-16:00", 1, 0, 0);
count("B11 Annual Leave un día: 1 evento", "Annual Leave 13-Dec-26", 1, 0, 0);

// --- C: código desconocido y aeropuerto suelto (Fix C) ---
count("C1 ZZZ rango: avisa, no desaparece", "ZZZ 06-11 Dec 2026", 0, 0, 1);
count("C2 HOL rango: avisa, no desaparece", "HOL 06-11 Dec 2026", 0, 0, 1);
count("C3 ZZZ/HOL rango: avisa el día 6", "ZZZ/HOL 06-11 Dec 2026", 0, 0, 1);
count("C4 ZZZ/HOL un día: avisa", "ZZZ/HOL 13-Dec-26", 0, 0, 1);
count("C5 rango con ZZZ detrás: avisa con el código", "06-Dec-26 - 11-Dec-26 ZZZ", 0, 0, 1);
count("C6 rango con HOL detrás: avisa con el código", "HOL 06-Dec-26 - 11-Dec-26", 0, 0, 1);
count("C7 aeropuertos sueltos antes de la fecha: avisan", "BCN/DXB 13-Dec-26", 0, 0, 1);
count("C8 HOL mes entero: avisa", "HOL 01-31 Dec 2026", 0, 0, 1);
count("C9 XX importa y ZZZ avisa en el mismo texto", "01-Dec-26 XX\n06-Dec-26 - 11-Dec-26 ZZZ", 1, 0, 1);
count("C10 cabecera de mes pelada: avisa 'no hay fechas' en sin interpretar", "01-Dec-26 to 31-Dec-26", 0, 0, 1);
{
  const r = parseRoster("01-Dec-26 to 31-Dec-26");
  check("C11 cabecera de mes pelada: el motivo dice 'no hay fechas'", r.unparsed.length === 1 && r.unparsed[0].reason.includes("No se encontró ninguna fecha"), r.unparsed.map((u) => u.reason).join("; "));
}
count("C12 prosa con ciudades: sigue en silencio (ciclo 20)", "Dubai to Barcelona 13-Dec-26", 0, 0, 0);
count("C13 cabecera 'My Roster': sigue en silencio", "My Roster\n13-Dec-26", 0, 0, 0);

// --- D: End of duty y debrief (Fix D) ---
flight("D1 End of duty 13:20 tras el vuelo: fin 12:20Z, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEnd of duty 13:20", "04:15", "12:20", 0);
flight("D2 End of duty con report: 02:45Z→12:20Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45\nEnd of duty 13:20", "02:45", "12:20", 0);
flight("D3 End of Duty con dos puntos: fin 12:20Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEnd of Duty: 13:20", "04:15", "12:20", 0);
flight("D4 Debrief 13:00: fin 12:00Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDebrief 13:00", "04:15", "12:00", 0);
flight("D5 Debriefing 13:00: fin 12:00Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDebriefing 13:00", "04:15", "12:00", 0);
flight("D6 Post-flight 13:00: fin 12:00Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPost-flight 13:00", "04:15", "12:00", 0);
flight("D7 Pre-flight briefing 06:45: report 02:45Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPre-flight briefing 06:45", "02:45", "11:50", 0);
flight("D8 Reporting 06:45: report 02:45Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReporting 06:45", "02:45", "11:50", 0);
flight("D9 Sign-in 06:45: report 02:45Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign-in 06:45", "02:45", "11:50", 0);
flight("D10 Check in time 06:45: report 02:45Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck in time 06:45", "02:45", "11:50", 0);

// --- E: fecha de la segunda pata en paréntesis (Fix E) ---
legs("E1 segunda pata con fecha en paréntesis al final", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00 (14-Dec-26)", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E2 segunda pata con fecha en línea nueva", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E3 segunda pata fecha día-primero entre número y ruta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 14-Dec-26 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E4 dos patas con fechas en la misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
legs("E5 segunda pata dos días después con fecha propia", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-15 14:30→21:00"], 0);
flight("E6 fecha con dos puntos", "13-Dec-26: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", 0);

// --- F: forma F tras otra línea (Fix F) ---
flight("F1 forma F tras Layover: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nDep 15:30 Arr 01:00 EK186", "04:15", "11:50", 1);
flight("F2 forma F tras hotel: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky\nDep 15:30 Arr 01:00 EK186", "04:15", "11:50", 1);
flight("F3 forma C tras Layover: 1 vuelo + aviso, la pata no se importa sin número", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nBCN 15:30 DXB 01:00", "04:15", "11:50", 1);
flight("F4 forma D tras Layover: 1 vuelo + aviso, la pata no se importa sin número", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\n15:30 BCN 01:00 DXB", "04:15", "11:50", 1);
flight("F5 forma E tras Layover: 1 vuelo + aviso, la pata no se importa sin número", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\n15:30 BCN DXB 01:00", "04:15", "11:50", 1);
legs("F6 pata numerada tras Layover: dos patas, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("F7 horas compactas tras Layover: no se las traga, avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\n1530 BCN DXB 0100", "04:15", "11:50", 1);
flight("F8 Report y Duty End en líneas propias: 02:45→12:20Z", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20", "02:45", "12:20", 0);
flight("F9 Layover solo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05", "04:15", "11:50", 0);
flight("F10 Arr en línea nueva (ciclo 28): sigue importando", "13-Dec-26 EK185 DXB 08:15 BCN\nArr 12:50", "04:15", "11:50", 0);

// --- G: número tras las líneas etiquetadas (Fix G) ---
flight("G1 Flight tras Dep/Arr + From/To: 04:15→11:50Z", "Date: 13-Dec-26\nDeparture: 08:15\nArrival: 12:50\nFlight: EK185\nFrom: DXB\nTo: BCN", "04:15", "11:50", 0);
flight("G2 From/To antes de Dep/Arr + Flight y Report después", "Date: 13-Dec-26\nFrom: DXB\nTo: BCN\nDeparture: 08:15\nArrival: 12:50\nFlight: EK185\nReport: 06:45", "02:45", "11:50", 0);
legs("G3 dos vuelos etiquetados seguidos, sin robo de ruta", "Date: 13-Dec-26\nDeparture: 08:15\nArrival: 12:50\nFlight: EK185\nFrom: DXB\nTo: BCN\nDate: 14-Dec-26\nDeparture: 15:30\nArrival: 01:00\nFlight: EK186\nFrom: BCN\nTo: DXB", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
count("G4 Flight seguido de Departure: no se atribuye, avisa", "Date: 13-Dec-26\nFlight: EK186\nDeparture: 08:15\nArrival: 12:50", 0, 0, 1);
flight("G5 una sola línea con comas: 04:15→11:50Z", "Date: 13-Dec-26, Departure: 08:15, Arrival: 12:50, Flight: EK185, From: DXB, To: BCN", "04:15", "11:50", 0);
flight("G6 From primero con horas y Flight al final", "Date: 13-Dec-26\nFrom: DXB 08:15\nTo: BCN 12:50\nFlight: EK185", "04:15", "11:50", 0);
flight("G7 Flight primero con From/To detrás", "Date: 13-Dec-26\nFlight: EK185\nFrom: DXB 08:15\nTo: BCN 12:50", "04:15", "11:50", 0);
legs("G8 dos vuelos From/To/Flight: 3 eventos, ambos correctos", "Date: 13-Dec-26\nFrom: DXB 08:15\nTo: BCN 12:50\nFlight: EK185\nDate: 14-Dec-26\nFrom: BCN 15:30\nTo: DXB 01:00\nFlight: EK186", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"], 0);
count("G9 From/To/Flight sin fecha: avisa 'no hay fechas' en sin interpretar", "From: DXB 08:15\nTo: BCN 12:50\nFlight: EK185", 0, 0, 1);
count("G10 From/To sin línea Flight: avisa 'parece un vuelo'", "Date: 13-Dec-26\nFrom: DXB 08:15\nTo: BCN 12:50", 0, 0, 1);
count("G11 aeropuerto desconocido XXX: avisa", "Date: 13-Dec-26\nFrom: XXX 08:15\nTo: BCN 12:50\nFlight: EK185", 0, 0, 1);

// --- H: pegado vertical, briefing/report y códigos tras el vuelo ---
flight("H1 vertical: fecha, EK, DXB hora, BCN hora", "13-Dec-26\nEK185\nDXB 08:15\nBCN 12:50", "04:15", "11:50", 0);
flight("H2 vertical: fecha, EK DXB, hora, BCN hora", "13-Dec-26\nEK185 DXB\n08:15\nBCN 12:50", "04:15", "11:50", 0);
flight("H3 vertical total: cada campo en su línea", "13-Dec-26\nEK185\nDXB\n08:15\nBCN\n12:50", "04:15", "11:50", 0);
flight("H4 vertical con report", "13-Dec-26\nEK185\nReport 06:45\nDXB 08:15\nBCN 12:50", "02:45", "11:50", 0);
legs("H5 vertical dos patas", "13-Dec-26\nEK185\nDXB 08:15\nBCN 12:50\nEK186\nBCN 15:30\nDXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
count("H6 Briefing 06:45 tras el vuelo: solo el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing 06:45", 1, 1, 0);
count("H7 Briefing rango tras el vuelo: solo el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing 06:00-06:45", 1, 1, 0);
count("H8 Briefing time 06:45 tras el vuelo: solo el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing time 06:45", 1, 1, 0);
count("H9 Reporting time 06:45 tras el vuelo: report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReporting time 06:45", 1, 1, 0);
count("H10 Sign in 06:45 tras el vuelo: report, sin evento extra", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign in 06:45", 1, 1, 0);
count("H11 Checkin 06:45 tras el vuelo: report, sin evento extra", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheckin 06:45", 1, 1, 0);
count("H12 Briefing rango antes del vuelo: 1 evento, el vuelo", "13-Dec-26 Briefing 06:00-06:45\nEK185 DXB 08:15 BCN 12:50", 1, 1, 0);
count("H13 Briefing 06:45 antes del vuelo: report, sin evento extra", "13-Dec-26 Briefing 06:45\nEK185 DXB 08:15 BCN 12:50", 1, 1, 0);
count("H14 OFF pelado tras el vuelo: vuelo + aviso, sin día libre", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOFF", 1, 1, 1);
count("H15 RDO tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRDO", 1, 1, 1);
count("H16 LV tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLV", 1, 1, 1);
count("H17 Office Duty con horas tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOffice Duty 08:00-16:00", 1, 1, 1);
count("H18 AJA1 con horas tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAJA1 06:45-15:30", 1, 1, 1);
count("H19 CBT con horas tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCBT 09:00-12:00", 1, 1, 1);
count("H20 SEP con horas tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSEP 08:00-12:00", 1, 1, 1);
count("H21 GS con horas tras el vuelo: vuelo + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGS 09:00-12:00", 1, 1, 1);
count("H22 Meeting con horas solo: avisa", "13-Dec-26 Meeting 09:00-12:00", 0, 0, 1);
count("H23 SBY una hora tras el vuelo: avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSBY 08:00", 1, 1, 1);
count("H24 Standby una hora tras el vuelo: avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 08:00", 1, 1, 1);
count("H25 On call con rango tras el vuelo: avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOn call 08:00-16:00", 1, 1, 1);

// --- I: segunda pata cancelada, escalas y líneas de operación ---
count("I1 segunda pata cancelada: 1 vuelo, 1 cancelado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00 CANCELLED", 1, 1, 0);
legs("I2 Layover 25h05 sin dos puntos: dos patas + escala", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25h05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("I3 Layover 2:40 tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 2:40", "04:15", "11:50", 0);
flight("I4 Turnaround 2:40 tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTurnaround 2:40", "04:15", "11:50", 0);
flight("I5 Ground time 2:40 tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGround time 2:40", "04:15", "11:50", 0);
flight("I6 Rest 25:05 tras el vuelo: es la duración del descanso, no el código REST (ciclo 46: sin aviso)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 25:05", "04:15", "11:50", 0);
flight("I7 report + duty end + E-Gate: 02:45→12:20 sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20\nE-Gate 06:15", "02:45", "12:20", 0);
flight("I8 Transfer 13:30 tras el vuelo: no es fin de servicio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransfer 13:30", "04:15", "11:50", 0);
flight("I9 Pick up 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick up 14:00", "04:15", "11:50", 0);
flight("I10 Bus 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus 14:00", "04:15", "11:50", 0);
flight("I11 Hotel pick up 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel pick up 14:00", "04:15", "11:50", 0);
flight("I12 Pick-up 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick-up 14:00", "04:15", "11:50", 0);
flight("I13 Pickup 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPickup 14:00", "04:15", "11:50", 0);
flight("I14 Ground transport 14:00 tras el vuelo: sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGround transport 14:00", "04:15", "11:50", 0);
count("I15 cabecera Trip SIN fecha: avisa sin fechas", "Trip 6215: EK185 DXB 08:15 BCN 12:50", 0, 0, 1);
flight("I16 cabecera Trip con fecha", "Trip 6215 13-Dec-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", 0);

// --- J: códigos con barra (Fix C, segunda parte) ---
// "ZZZ/HOL" se juntaba en "ZZZHOL" (6 letras) y desaparecía en silencio;
// "BCN/DXB" en "BCNDXB" y tampoco avisaba; "LV/SL" se avisaba como
// "LVSL". Ahora cada parte se mira por separado y se avisa el token
// entero, con su nombre literal.
count("J1 ZZZ/HOL en rango: avisa con el nombre literal", "ZZZ/HOL 06-11 Dec 2026", 0, 0, 1);
count("J2 ZZZ/HOL un día antes de la fecha: avisa", "ZZZ/HOL 13-Dec-26", 0, 0, 1);
count("J3 ZZZ/HOL un día después de la fecha: avisa", "13-Dec-26 ZZZ/HOL", 0, 0, 1);
count("J4 BCN/DXB antes de la fecha: avisa como aeropuerto suelto", "BCN/DXB 13-Dec-26", 0, 0, 1);
count("J5 DXB/BCN antes de la fecha: avisa como aeropuerto suelto", "DXB/BCN 13-Dec-26", 0, 0, 1);
count("J6 LV/SL después de la fecha: avisa 'LV/SL', no 'LVSL'", "13-Dec-26 LV/SL", 0, 0, 1);
count("J7 LV/SL antes de la fecha: avisa", "LV/SL 13-Dec-26", 0, 0, 1);
count("J8 LV/SL en rango: avisa el día 6", "LV/SL 06-11 Dec 2026", 0, 0, 1);
count("J9 LV/HOL un día: avisa", "LV/HOL 13-Dec-26", 0, 0, 1);
count("J10 OFF/XX un día: avisa 'OFF/XX'", "13-Dec-26 OFF/XX", 0, 0, 1);
count("J11 prosa con barra: sigue en silencio (ciclo 20)", "Dubai/Barcelona 13-Dec-26", 0, 0, 0);
count("J12 DUBAI/BCN después de la fecha: sigue el aviso de aeropuerto suelto", "13-Dec-26 DUBAI/BCN", 0, 0, 1);
{
  const r = parseRoster("13-Dec-26 LV/SL");
  check("J13 el motivo de LV/SL trae el nombre literal con barra", r.unparsed.length === 1 && r.unparsed[0].reason.includes('"LV/SL"'), r.unparsed.map((u) => u.reason).join("; "));
  const r2 = parseRoster("ZZZ/HOL 06-11 Dec 2026");
  check("J14 el motivo de ZZZ/HOL trae el nombre literal con barra", r2.unparsed.length === 1 && r2.unparsed[0].reason.includes('"ZZZ/HOL"'), r2.unparsed.map((u) => u.reason).join("; "));
}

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

console.log(failures === 0 ? "CICLO 44: TODAS LAS COMPROBACIONES PASAN" : `CICLO 44: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
