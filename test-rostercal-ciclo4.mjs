// Ciclo 4 — pruebas nuevas para la v3.3.
// Fallos reales cazados probando formatos de pegado que la v3.2 no había
// visto (todos reproducidos con texto de ejemplo antes de arreglarlos):
//  1) "13.12.2026", "Dec 13, 2026" y "2026/12/13" rechazaban el roster
//     entero: 0 eventos, sin avisar de qué formato fallaba.
//  2) El año se comía una hora: "31-Dec 12:50 187..." tomaba el "12" de
//     las 12:50 como año 12 y descartaba la fecha entera (el marcador
//     quedaba seguido de ":").
//  3) "08:15 BCN 12:50 DURATION 07:35" creaba un vuelo fantasma "EK15
//     BCN → DUR" (Durban existe) con el "15" de las 08:15.
//  4) Un vuelo sin "EK" a un aeropuerto desconocido (SVO) desaparecía en
//     silencio y el día quedaba como "sin asignación", sin ningún aviso.
//  5) El encabezado "01-Dec-26 to 31-Dec-26" creaba los días 01 y 31 dic
//     como "sin asignación" en pegados parciales.
//  6) "EK185 DXB-BCN 08:15-12:50" (ruta con guion, resumen Trip) no se
//     leía: quedaba como código desconocido.
//  7) La palabra "Standby" sola ("Standby 0600-1800") no se reconocía.
//  8) Aeropuertos de Emirates que faltaban: CTU, TFU, SZX, RGN, SCL,
//     YVR, HGH, XIY, KMG, SKG (183 en total en la v3.3; 197 en la v3.4; 201 en la v3.5).
// Además: casillas para incluir/excluir eventos, botón "Copiar .ics"
// (probados en test-rostercal-ciclo4-ui.mjs) y modo claro.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
function iso(d) { return d ? d.toISOString() : "null"; }
const flights = (r) => {
  const m = {};
  for (const e of r.events) if (e.flightNum) m[e.flightNum] = e;
  return m;
};
const DIR = "/home/hatch/workspace/rostercal-mejorado";

// --- 1) Formatos de fecha nuevos ---
const a = parseRoster("13.12.2026 06:45 185 DXB 08:15 BCN 12:50");
check("A '13.12.2026' con puntos se lee", iso(flights(a)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(a)["EK185"]?.arrUTC) === "2026-12-13T11:50:00.000Z");
const a2 = parseRoster("13.12.26 06:45 185 DXB 08:15 BCN 12:50");
check("A2 '13.12.26' año de 2 cifras con puntos", flights(a2)["EK185"]?.date === "2026-12-13");
const b = parseRoster("Dec 13, 2026 06:45 185 DXB 08:15 BCN 12:50");
check("B 'Dec 13, 2026' mes primero se lee", iso(flights(b)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z");
const b2 = parseRoster("December 13 2026 06:45 185 DXB 08:15 BCN 12:50");
check("B2 'December 13 2026' mes completo primero", flights(b2)["EK185"]?.date === "2026-12-13");
const b3 = parseRoster("Dec 13 185 DXB 08:15 BCN 12:50");
check("B3 'Dec 13' sin año hereda 2026", flights(b3)["EK185"]?.date === "2026-12-13", flights(b3)["EK185"]?.date);
const b4 = parseRoster("Roster December 2026\n13-Dec-26 06:45 185 DXB 08:15 BCN 12:50");
check("B4 'December 2026' solo no crea un día 20 fantasma", !b4.events.some((e) => e.date === "2026-12-20") && flights(b4)["EK185"]?.date === "2026-12-13");
const c = parseRoster("2026/12/13 06:45 185 DXB 08:15 BCN 12:50");
check("C '2026/12/13' ISO con barras se lee", iso(flights(c)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z");

// --- 2) El año ya no se come una hora ---
const j = parseRoster("31-Dec 12:50 187 DXB 14:20 BCN 19:20\n01-Jan 20:40 188 BCN 20:40 DXB 06:10");
check("J '31-Dec 12:50' no se traga el 12 como año", flights(j)["EK187"]?.date === "2026-12-31", flights(j)["EK187"]?.date);
check("J EK187 sale 10:20Z y llega 18:20Z", iso(flights(j)["EK187"]?.depUTC) === "2026-12-31T10:20:00.000Z" && iso(flights(j)["EK187"]?.arrUTC) === "2026-12-31T18:20:00.000Z");
check("J EK188 cruza a 2027 (dep 19:40Z 1 ene, arr 02:10Z 2 ene)", flights(j)["EK188"]?.date === "2027-01-01" && iso(flights(j)["EK188"]?.depUTC) === "2027-01-01T19:40:00.000Z" && iso(flights(j)["EK188"]?.arrUTC) === "2027-01-02T02:10:00.000Z");
check("J hay layover entre el 187 y el 188", j.events.some((e) => e.kind === "layover"));
const j2 = parseRoster("31-Dec-26 12:50 187 DXB 14:20 BCN 19:20");
check("J2 '31-Dec-26 12:50' con año tampoco se rompe", iso(flights(j2)["EK187"]?.depUTC) === "2026-12-31T10:20:00.000Z");

// --- 3) El vuelo fantasma de DURATION ya no existe ---
const q = parseRoster("13-Dec-26 Report 06:45 EK185 DXB 08:15 BCN 12:50 Duration 07:35 Duty End 13:20");
check("Q formato Trip: solo 1 vuelo, sin fantasma EK15", Object.keys(flights(q)).length === 1 && !flights(q)["EK15"] && q.unparsed.length === 0, `vuelos=${Object.keys(flights(q))} unparsed=${q.unparsed.length}`);

// --- 4) Aeropuerto desconocido: avisa y no es "sin asignación" ---
// (Antes era SVO; en el ciclo 5 SVO entró en la tabla, así que el caso
//  de aeropuerto desconocido pasó a SSH; en el ciclo 16 SSH entró en la
//  tabla, así que ahora es ZZZ, que no es ningún aeropuerto.)
const ssh = parseRoster("15-Jan-27 123 DXB 09:00 ZZZ 13:30");
check("ZZZ avisa del aeropuerto desconocido", ssh.unparsed.some((u) => /ZZZ/.test(u.reason)) && ssh.unknownAirports.includes("ZZZ"));
check("ZZZ el día NO queda como 'sin asignación'", ssh.events.length === 0 && !ssh.unassignedDays.some((d) => d.date === "2027-01-15"), `unassigned=${JSON.stringify(ssh.unassignedDays)}`);

// --- 5) Encabezado de rango: no crea días falsos ---
const g = parseRoster("My Roster\n01-Dec-26 to 31-Dec-26\nDate Type Rep. time Departure Flight Station Time Arrival Station Time Dur. Duty End\n13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20");
check("G el encabezado no crea el 01 ni el 31 dic como sin asignación", g.unassignedDays.length === 0 && flights(g)["EK185"]?.date === "2026-12-13", `unassigned=${JSON.stringify(g.unassignedDays)}`);

// --- 6) Ruta con guion ---
const h = parseRoster("13-Dec-26 EK185 DXB-BCN 08:15-12:50");
check("H 'EK185 DXB-BCN 08:15-12:50' se lee", iso(flights(h)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(h)["EK185"]?.arrUTC) === "2026-12-13T11:50:00.000Z");
const h2 = parseRoster("13-Dec-26 185 DXB-BCN 08:15");
check("H2 ruta con guion sin llegada queda no interpretada, no libre", flights(h2)["EK185"] === undefined && h2.unparsed.some((u) => /EK185/.test(u.reason)) && h2.unassignedDays.length === 0, `unparsed=${h2.unparsed.length}`);

// --- 7) La palabra "Standby" sola ---
const k = parseRoster("08-Jan-27 Standby 0600-1800");
check("K 'Standby 0600-1800' es standby 02:00Z-14:00Z", k.events.some((e) => e.code === "STANDBY" && iso(e.startUtc) === "2027-01-08T02:00:00.000Z" && iso(e.endUtc) === "2027-01-08T14:00:00.000Z") && k.unparsed.length === 0);

// --- 8) Aeropuertos nuevos de Emirates ---
const newAirports = [
  ["CTU", "20:30", "2027-01-15T12:30:00.000Z"], ["TFU", "20:30", "2027-01-15T12:30:00.000Z"],
  ["SZX", "20:30", "2027-01-15T12:30:00.000Z"], ["HGH", "20:30", "2027-01-15T12:30:00.000Z"],
  ["XIY", "20:30", "2027-01-15T12:30:00.000Z"], ["KMG", "20:30", "2027-01-15T12:30:00.000Z"],
  ["RGN", "15:30", "2027-01-15T09:00:00.000Z"], ["SKG", "13:30", "2027-01-15T11:30:00.000Z"],
];
for (const [code, arrLocal, arrUTC] of newAirports) {
  const r = parseRoster(`15-Jan-27 123 DXB 09:00 ${code} ${arrLocal}`);
  check(`${code} en la tabla (llegada ${arrUTC})`, iso(flights(r)["EK123"]?.arrUTC) === arrUTC, iso(flights(r)["EK123"]?.arrUTC));
}
const scl = parseRoster("15-Jan-27 123 DXB 09:00 SCL 20:30");
check("SCL Santiago en enero (DST -3): llegada 23:30Z", iso(flights(scl)["EK123"]?.arrUTC) === "2027-01-15T23:30:00.000Z", iso(flights(scl)["EK123"]?.arrUTC));
// Vancouver: la base IANA vigente dice que BC queda en horario de verano
// permanente (-7) desde 2027, mientras Los Ángeles sigue a -8 en invierno.
// En 2026 Vancouver aún era -8. La app usa la base del propio teléfono,
// así que sigue la regla vigente sin offsets fijos: por eso se prueban
// los dos años (verificado contra zoneinfo e Intl, que coinciden).
const yvr27 = parseRoster("15-Jan-27 123 DXB 09:00 YVR 13:30");
check("YVR Vancouver en enero de 2027 (-7, DST permanente): llegada 20:30Z", iso(flights(yvr27)["EK123"]?.arrUTC) === "2027-01-15T20:30:00.000Z", iso(flights(yvr27)["EK123"]?.arrUTC));
const yvr26 = parseRoster("15-Jan-26 123 DXB 09:00 YVR 13:30");
check("YVR Vancouver en enero de 2026 (-8, PST): llegada 21:30Z", iso(flights(yvr26)["EK123"]?.arrUTC) === "2026-01-15T21:30:00.000Z", iso(flights(yvr26)["EK123"]?.arrUTC));
const lax27 = parseRoster("15-Jan-27 123 DXB 09:00 LAX 13:30");
check("LAX Los Ángeles en enero de 2027 sigue a -8: llegada 21:30Z", iso(flights(lax27)["EK123"]?.arrUTC) === "2027-01-15T21:30:00.000Z", iso(flights(lax27)["EK123"]?.arrUTC));
check("Tabla de aeropuertos: 237 destinos", Object.keys(AIRPORTS).length === 237, `n=${Object.keys(AIRPORTS).length}`);

// --- 9) La interfaz v3.3: toggles, copiar .ics, modo claro, versión ---
const html = readFileSync(`${DIR}/index.html`, "utf8");
const ui = readFileSync(`${DIR}/ui.js`, "utf8");
const css = readFileSync(`${DIR}/styles.css`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html tiene columna 'Incluir' en la vista previa", html.includes('scope="col">Incluir</th>'));
check("index.html tiene botón 'Copiar .ics'", html.includes('id="btn-copy-ics"'));
check("index.html pie v3.24", html.includes("RosterCal v3.24"));
check("ui.js regenera el .ics al marcar/desmarcar (refreshICS)", ui.includes("function refreshICS()") && ui.includes("e.enabled = cb.checked"));
check("ui.js tiene copiar .ics al portapapeles", ui.includes("function copyICS()") && ui.includes("navigator.clipboard.writeText(lastICS)"));
check("ui.js ya no construye las filas con innerHTML (sin inyección)", !/tr\.innerHTML/.test(ui));
check("styles.css tiene modo claro (prefers-color-scheme: light)", css.includes("@media (prefers-color-scheme: light)") && css.includes("--bg: #eef2f8"));
check("sw.js versión de caché v3.24", sw.includes("rostercal-v3.24"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}

// --- 10) El .ics de ejemplo se regeneró con la v3.3 ---
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.24", ics.includes("PRODID:-//RosterCal v3.24//"));
check("ICS de ejemplo: EK185 termina 12:20Z (fin de servicio)", /DTSTART:20261213T024500Z\r\nDTEND:20261213T122000Z/.test(ics));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);
// Excluir un evento del .ics (lo que hacen las casillas de la interfaz).
// OJO: el layover menciona el EK185 en su descripción ("tras EK185"), así
// que el check es que no quede ningún EVENTO de vuelo EK185 (ni su UID),
// no que la cadena no aparezca en todo el archivo.
const dec = parseRoster(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
const ek185 = dec.events.find((e) => e.flightNum === "EK185");
ek185.enabled = false;
const icsSin185 = generateICS(dec.events);
check("Excluir EK185: no queda ningún evento de vuelo EK185", !/SUMMARY:✈️ EK185/.test(icsSin185) && !/UID:ek-ek185-/.test(icsSin185) && (icsSin185.match(/BEGIN:VEVENT/g) || []).length === 23);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 4 PASAN" : `\n${failures} PRUEBAS DEL CICLO 4 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
