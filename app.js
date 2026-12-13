// RosterCal v3 — app.js
// Reescritura completa. Principios:
//  1. Privacidad real: CERO llamadas de red. Sin bases de datos externas,
//     sin CDN, sin analítica, sin subir el roster a ningún sitio. Todo
//     ocurre en el teléfono.
//  2. Nunca inventar horas. Si falta una hora de llegada, el tramo se marca
//     como no interpretado. Si un día no tiene código, es "sin asignación",
//     nunca un día libre. Si una formación no trae horas, no se le ponen
//     las 08:00-16:00.
//  3. Horas siempre en UTC en el .ics. Cada hora local se convierte con su
//     zona IANA real (Intl, con horario de verano). Salida en zona de origen,
//     llegada en zona de destino. La fecha de llegada se resuelve probando
//     +0/+1/+2 días y quedándose con la duración plausible (0,5-20 h).
//  4. Un evento por tramo. El evento del vuelo empieza a la hora de report
//     (si se conoce) y termina al fin de servicio (si se conoce) o a la
//     llegada. Nada de eventos de report duplicados solapados con el vuelo.
//  5. UID estable por vuelo+hora UTC, nombre de calendario fijo
//     ("Emirates Roster"): reimportar no duplica si antes se borra el
//     calendario del mes, y si no se borra, el UID igual ayuda a actualizar.
import { AIRPORTS, airport, airportCity, airportZone } from "./airports.js";
import { codeMetaFor } from "./event_codes.js";

export const HOME_BASE = "DXB";
export const HOME_ZONE = "Asia/Dubai";
export const CALENDAR_NAME = "Emirates Roster";
const MONTHS = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
  // Meses en español (la app es en español y el roster puede pegarse desde
  // un texto en español): ENE, ABR, AGO, DIC y los nombres completos
  // (se resuelven por sus 3 primeras letras, como los ingleses).
  ENE: 0, ABR: 3, AGO: 7, DIC: 11 };
const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = new Set(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);

// ---------- Zona horaria: hora local en zona IANA -> Date UTC ----------
export function tzOffsetMs(utcDate, ianaZone) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const map = {};
  for (const p of dtf.formatToParts(utcDate)) if (p.type !== "literal") map[p.type] = parseInt(p.value, 10);
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  return asUtc - (utcDate.getTime() - (utcDate.getTime() % 1000));
}

export function zonedToUTC(year, monthIndex, day, hour, minute, ianaZone) {
  const zone = ianaZone || HOME_ZONE;
  const guess = Date.UTC(year, monthIndex, day, hour, minute, 0);
  try {
    const off1 = tzOffsetMs(new Date(guess), zone);
    let utc = guess - off1;
    const off2 = tzOffsetMs(new Date(utc), zone);
    if (off2 !== off1) utc = guess - off2;
    return new Date(utc);
  } catch {
    // Sin Intl (no debería pasar en iPhone): no inventar, devolver null.
    return null;
  }
}

function parseHHMM(s) {
  if (!s) return null;
  // Acepta "08:15", "0815", "08.15" y "08:15:00" (con segundos, como
  // pega a veces una exportación): los segundos se ignoran, la hora es
  // la misma. Cazado en el ciclo 7.
  const m = String(s).trim().match(/^(\d{1,2})[:.]?(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return { h, mi };
}
// Horas en formato de 12 h ("08:15 PM", "8:15pm", "08:15 a. m.", "8 PM"):
// se convierten a 24 h al normalizar el texto, porque todo el parser
// solo entiende 24 h. Sin esto, el vuelo se perdía y el día quedaba
// como "parece un vuelo" sin importar nada (cazado en el ciclo 13: el
// propio motivo de "parece un vuelo" ya mencionaba AM/PM como posible
// causa). "DAY 1 (AM)" no se toca: no hay hora delante del AM/PM.
// "15:30 PM" tampoco se convierte: 15 no es una hora de 12 h, así que
// el sufijo se ignora y la hora se lee como 24 h. Y "12:00 AM" es
// medianoche (00:00) y "12:00 PM" es mediodía (12:00), como toca.
function normalizeAmPm(text) {
  // Devuelve la hora en 24 h, o la misma hora sin el sufijo si el
  // sufijo contradice la hora ("15:30 PM": 15 no es una hora de 12 h,
  // pero sí de 24 h, así que se lee 15:30 y el "PM" se quita; si no,
  // el "PM" quedaba entre la hora y el destino y el vuelo se perdía,
  // cazado al probar la sonda del ciclo 13). null solo si la hora no
  // es válida ni en 12 h ni en 24 h: entonces no se toca y el parser
  // la marcará como no interpretada, sin inventar nada.
  const conv = (h, mi, ap) => {
    const hh = +h;
    if (+mi > 59) return null;
    if (hh >= 1 && hh <= 12) {
      let h24 = hh % 12;
      if (/^p/i.test(ap.replace(/[^a-z]/gi, ""))) h24 += 12;
      return `${String(h24).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
    }
    if (hh >= 13 && hh <= 23) return `${String(hh).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
    return null;
  };
  // Con minutos: "08:15 PM", "8:15pm", "08:15 a. m.", "08:15:00 PM".
  // El carácter previo no puede ser dígito ni ":" (si no, "185 PM" se
  // leería como la hora "85 PM"). El final es (?![A-Za-z]) y no \b:
  // tras "a. m." viene un espacio y entre "." y " " no hay límite de
  // palabra, así que \b dejaba el punto final colgando ("08:15.").
  text = text.replace(/(^|[^\d:])(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(a\.?\s*m\.?|p\.?\s*m\.?)(?![A-Za-z])/gi,
    (m, pre, h, mi, ap) => { const c = conv(h, mi, ap); return c ? pre + c : m; });
  // Sin minutos: "8 PM", "8 p. m.". El prefijo solo puede ser inicio,
  // espacio, "(" o "-" (si no, "DAY 1 (AM)" o "185 PM" se colarían).
  text = text.replace(/(^|[\s(-])(\d{1,2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)(?![A-Za-z])/gi,
    (m, pre, h, ap) => { const c = conv(h, "00", ap); return c ? pre + c : m; });
  return text;
}
// Token de hora para los regex de report / fin de servicio / eGate:
// "08:15", "08.15", "08:15:00" o "0815" sin dos puntos (como pega a
// veces una extracción de PDF). parseHHMM ya acepta las cuatro formas,
// pero esos regex exigían los dos puntos: "Report 0645" se perdía en
// silencio y el evento empezaba en la salida en vez de en el report
// (cazado en el ciclo 8).
const TIME_RE = "\\d{1,2}[:.]\\d{2}(?::\\d{2})?|\\d{4}";
// Etiquetas con palabra extra ("Report time: 06:45", "E-Gate closes
// 07:15", "Duty End time: 13:20"), como escribe la app de Emirates o el
// correo de confirmación: sin aceptar esa palabra, el report y el eGate
// se perdían en silencio (cazado en el ciclo 12).
const REP_RE = `(?:REP(?:ORT)?|RPT)(?:\\s+(?:TIME|HORA))?\\s*[:.]?\\s*(${TIME_RE})`;
const DUTY_RE = `DUTY\\s*END(?:\\s+(?:TIME|HORA))?\\s*[:.]?\\s*(${TIME_RE})`;
// Rango "Duty HH:MM-HH:MM" (report y fin de servicio en una sola línea,
// como lo escribe la página Trip o un resumen pegado). "Duty End" no
// casa aquí (después de "Duty" viene "End", no una hora).
const DUTY_RANGE_RE = /\bDUTY\b\s*:?\s*(\d{1,2}[:.]?\d{2}(?::\d{2})?)\s*[-–—]\s*(\d{1,2}[:.]?\d{2}(?::\d{2})?)/i;
const GATE_RE = `E[-\\s]?GATE(?:\\s+(?:CLOSES?|CLOSE|CIERRA|TIME|HORA))?\\s*[:.]?\\s*(${TIME_RE})`;
// Etiquetas que NO son report ni fin de servicio: una hora con una de
// estas etiquetas delante es la hora del autobús, del hotel, del check-in
// del hotel, de una duración ("Time Away 02d 05h30", "Block Hours 07:35")...
// y nunca el report ni el fin de servicio. Cazado en el ciclo 18:
//  - "Bus 05:15", "Hotel 05:15", "Pickup 05:15", "Transfer 05:15" o
//    "Shuttle 05:15" detrás de un vuelo se leían como report y el evento
//    empezaba 3 h antes (01:15Z en vez de 04:15Z), con la alarma sonando
//    la noche anterior.
//  - "Time Away 02d 05h30" se leía como report (01:30Z) y "Time Away 03d
//    11h17" como fin de servicio (10:17Z en vez de la llegada, 09:00Z):
//    la "h" de "11h17" se normaliza a "11:17" antes de parsear, así que
//    la etiqueta es la única pista de que es una duración, no una hora.
//  - "Hotel Melia Sky Barcelona 15:00" y "Accommodation ... 15:00" se
//    leían como fin de servicio (14:00Z en vez de la llegada, 11:50Z).
// "Check-in" NO está en esta lista a propósito: en Emirates el check-in
// ES el report (la hora a la que la tripulación se presenta en el
// aeropuerto), así que "Check-in 06:45" antes del vuelo es el report
// (ciclo 14) y "Check-in 05:15" detrás del vuelo, 3 h antes de la salida,
// también es el report. Solo el check-in DESPUÉS de la llegada es el del
// hotel, y ese lo filtra dutyEndFromSegment por separado. Pero
// "Check-in closes 07:15" (cierre del check-in / de la puerta) NO es el
// report: es una hora límite, 1 h antes de la salida, y sin filtrarla el
// evento empezaba a las 07:15 en vez de a la salida (cazado en el ciclo
// 20). Lo mismo vale para "Boarding 07:35": el embarque no es el report.
// Por eso el "Check-in" de la lista exige el "closes/close/cierra" detrás.
const NON_DUTY_LABEL_RE = /(?:TIME\s+AWAY|BLOCK\s+HOURS?|BLOCK\s+TIME|DURATION|DURACI[OÓ]N|FLIGHT\s+TIME|TIEMPO\s+DE\s+VUELO|TIEMPO\s+TOTAL|TOTAL\s+TIME|BUS|HOTEL|ACCOMMODATION|ALOJAMIENTO|MOTEL|HOSTEL|HOLIDAY\s+INN|PICK[- ]?UP|TRANSPORT(?:E|ATION)?|TRANSFER|SHUTTLE|E[- ]?GATE|GATE|BOARDING|EMBARQUE|CHECK[-\s]?IN\s+(?:CLOSES?|CLOSE|CIERRA)|ETD|ETA|STD|STA)\b/i;
const PLACE_LABEL_RE = /(?:BUS|HOTEL|ACCOMMODATION|ALOJAMIENTO|MOTEL|HOSTEL|HOLIDAY\s+INN|PICK[- ]?UP|TRANSPORT(?:E|ATION)?|TRANSFER|SHUTTLE|E[- ]?GATE|GATE)\b/i;
// Etiqueta de transporte/puerta DESPUÉS de una hora ("15:00 Bus to
// hotel", "05:15 Bus to airport"): la hora es la del autobús, no del
// servicio. Es el espejo del caso de antes (etiqueta delante de la hora).
const AFTER_LABEL_RE = /\b(?:BUS|SHUTTLE|TRANSPORT(?:E|ATION)?|TRANSFER|PICK[- ]?UP|E[- ]?GATE|GATE|BOARDING|EMBARQUE)\b/i;
function timeHasNonDutyLabel(segment, timeIndex, prevTimeEnd, timeEnd) {
  if (NON_DUTY_LABEL_RE.test(segment.slice(prevTimeEnd, timeIndex))) return true;
  if (PLACE_LABEL_RE.test(segment.slice(Math.max(0, timeIndex - 48), timeIndex))) return true;
  // Etiqueta DESPUÉS de la hora ("15:00 Bus to hotel"): la hora es la
  // del autobús, no del servicio (cazado en el ciclo 25: el evento
  // terminaba a las 15:00 en vez de en la llegada, 2 h 10 min tarde).
  // Solo valen etiquetas de transporte/puerta: "Hotel" detrás de una
  // hora no descalifica (podría ser el fin de servicio seguido de la
  // línea del hotel, "13:20\nHotel: Melia Sky"), ni "Duty End" ni
  // "Arrival", que van detrás de su hora y sí cuentan. Y la etiqueta
  // pertenece a la hora SIGUIENTE si tras ella viene una hora ("13:20
  // Bus 15:00": el bus es el de las 15:00, no el de las 13:20 — ese
  // 13:20 sí es fin de servicio, ciclo 17).
  const end = timeEnd ?? timeIndex + (segment.slice(timeIndex).match(/^\d{1,2}[:.]\d{2}(?::\d{2})?/)?.[0].length || 0);
  const after = segment.slice(end, end + 40);
  const lm = after.match(AFTER_LABEL_RE);
  if (lm) {
    const rest = after.slice(lm.index + lm[0].length);
    if (!/^\s*\d{1,2}[:.]\d{2}/.test(rest)) return true;
  }
  // Hotel EN LA MISMA LÍNEA detrás de la hora ("15:00 Holiday Inn",
  // "15:00 Hotel Melia"): la hora es el check-in, no el fin de
  // servicio. Solo vale en la misma línea y antes de la siguiente hora:
  // un "13:20 Layover 25:05 Hotel Melia Sky" es el fin de servicio
  // 13:20 seguido de la duración del layover y su hotel, no el check-in
  // (cazado en el ciclo 26: el pin del ciclo 11 lo dejaba sin fin de
  // servicio). Y un "13:20" seguido de "Hotel Melia Sky" en la línea
  // SIGUIENTE es el fin de servicio real con el hotel de la escala
  // listado después, y no debe descalificarse.
  const sameLineAfter = segment.slice(end).split("\n")[0];
  const beforeNextTime = sameLineAfter.split(/\d{1,2}[:.]\d{2}/)[0];
  if (/\b(?:HOTEL|MOTEL|HOSTEL|HOLIDAY\s+INN|ACCOMMODATION|ALOJAMIENTO)\b/i.test(beforeNextTime)) return true;
  return false;
}
function hhmm(h, mi) { return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`; }
function dateKey(y, mo, d) { return `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
// Días que tiene un mes (con bisiestos): para no dejar que Date.UTC
// ruede en silencio una fecha imposible ("31-Apr-26" -> 1 de mayo,
// "29-Feb-27" -> 1 de marzo) y cree un evento en un día que no existe
// (cazado en el ciclo 9).
function daysInMonth(y, mo) { return new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(); }
function addDays(y, mo, d, n) {
  const dt = new Date(Date.UTC(y, mo, d + n));
  return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth(), d: dt.getUTCDate() };
}
function fmtUTC(dt) { return dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"); }
function fmtDubai(dt) {
  return new Intl.DateTimeFormat("es-ES", { timeZone: HOME_ZONE, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(dt);
}

// ---------- División del texto en bloques por día ----------
// Acepta: 13-Dec-26 · 13 Dec 2026 · 13/12/2026 · 2026-12-13 · Sun 13 Dec 26
//         13 Dec · 13-Dec (sin año: se hereda del contexto)
// Regla anti-falsos-positivos (cazada en pruebas): el separador NUNCA
// puede ser un salto de línea ni el espacio de una hora ("15:30 DXB 01:00"
// no es una fecha). Mes con nombre: separador "-" o un espacio simple.
// Mes numérico: separador "-" o "/" únicamente. Y nunca precedido por
// un dígito o ":" (eso es una hora, no una fecha).
const MONTH_NAME_RE = "JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT|SEP|OCT|NOV|DEC|ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE|ENE|ABR|AGO|DIC";

function findDateMarkers(text) {
  const markers = [];
  const push = (index, end, day, mo, year, raw) => {
    if (!day || day < 1 || day > 31) return;
    // mo === null es "día sin mes" (patrones G y H, ciclo 21): el mes
    // se hereda del contexto en splitDayBlocks. Antes esta guarda
    // rechazaba los días pelados en silencio y el roster entero caía
    // en "sin fechas" (cazado en el ciclo 21 al depurar).
    if (mo !== null && (mo < 0 || mo > 11)) return;
    const before = text[index - 1] || "";
    const after = text[end] || "";
    if (/[\d:]/.test(before) || after === ":") return;
    markers.push({ index, end, day, mo, year, raw });
  };

  // A) Día + mes con nombre: 13-Dec-26, 13 Dec 2026, Sun 13 Dec 26,
  //    13 December 2026, 13/Dec/26, 13th Dec 26, 13. Dec 26.
  //    El ordinal ("13th") y el punto tras el día ("13. Dec") se aceptan:
  //    sin ellos, "13th Dec 26" se leía como "Dec 26" (26 de diciembre)
  //    y el evento caía en un día equivocado en silencio (cazado en el
  //    ciclo 10). El año, si viene, es EXACTAMENTE 2 o 4 cifras y no puede
  //    ir seguido de otro dígito (cazado en el ciclo 3: "13 Dec 185 DXB..."
  //    se tragaba el número de vuelo 185 como si fuera el año 185, y el
  //    vuelo desaparecía del calendario sin avisar). Un año de 3 cifras
  //    no existe: si el grupo no cuadra, no hay año y se hereda del
  //    contexto. El mes puede venir completo ("December"): se toma por
  //    sus 3 primeras letras. Separador "de" aceptado ("13 de diciembre
  //    de 2026", ciclo 5). Y la coma tras el mes ("13 Dec, 2026", como
  //    lo escribe un correo en inglés): sin ella, el año se perdía y se
  //    heredaba en silencio — pegar en enero un roster de diciembre de
  //    2026 lo fechaba en diciembre de 2027 (cazado en el ciclo 18).
  const reA2 = new RegExp(`(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)?[ ]?(\\d{1,2})(?:st|nd|rd|th)?(?:[ \\-\\/]\\s*|,\\s*|\\.\\s*|\\s+de\\s+)(${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|,\\s*|\\.\\s*|\\s+de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?`, "gi");
  let m;
  while ((m = reA2.exec(text)) !== null) {
    const day = +m[1];
    const mo = MONTHS[m[2].toUpperCase().slice(0, 3)];
    let year = null;
    if (m[3]) { year = +m[3]; if (year < 100) year += 2000; }
    push(m.index + m[0].indexOf(m[1]), m.index + m[0].length, day, mo, year, m[0]);
  }
  // F) Rango corto con el mes una sola vez: "13-14 Dec 2026", "13–14
  //    Dec" (cabecera de un viaje: "Trip 6185 DXB-BCN 13-14 Dec 2026").
  //    Sin esto, solo se marcaba el 14 (el "13-" no casa con el patrón A
  //    porque tras el 13 viene el 14, no el mes) y el vuelo de salida
  //    del 13 caía en el 14 (cazado en el ciclo 20). El marcador cubre
  //    TODO el rango y su día es el PRIMERO: el filtro de solapes de
  //    abajo quita el "14 Dec 2026" que hay dentro, así que el vuelo
  //    que viene detrás cae en el día 13. Solo rangos de 1 a 7 días: un
  //    "01-31 Dec 2026" es el encabezado del mes, no un viaje, y sigue
  //    tratándose como antes. Si el rango trae un código detrás ("13-14
  //    Dec LV"), la expansión de splitDayBlocks lo convierte en un
  //    bloque por día y este marcador se quita con el resto del rango.
  const reF = new RegExp(`(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|,\\s*|\\.\\s*|\\s+de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?`, "gi");
  while ((m = reF.exec(text)) !== null) {
    const d1 = +m[1], d2 = +m[2];
    if (d2 - d1 < 1 || d2 - d1 > 7) continue;
    const mo = MONTHS[m[3].toUpperCase().slice(0, 3)];
    let year = null;
    if (m[4]) { year = +m[4]; if (year < 100) year += 2000; }
    push(m.index, m.index + m[0].length, d1, mo, year, m[0]);
  }
  // D) Sin separadores: 13DEC26, 13DEC (como pega a veces una extracción
  //    de PDF). El año, si viene, es exactamente 2 o 4 cifras y no puede
  //    ir seguido de otro dígito (igual que en A): "26DEC185" es el día
  //    26 de diciembre seguido del vuelo 185, no el año 185.
  const reD = new RegExp(`(\\d{1,2})(${MONTH_NAME_RE})(?:(\\d{2}|\\d{4})(?![\\d:]))?`, "gi");
  while ((m = reD.exec(text)) !== null) {
    const mo = MONTHS[m[2].toUpperCase().slice(0, 3)];
    let year = null;
    if (m[3]) { year = +m[3]; if (year < 100) year += 2000; }
    push(m.index, m.index + m[0].length, +m[1], mo, year, m[0]);
  }
  // B) Numérico: 13/12/2026, 13-12-26, 2026-12-13, 2026/12/13, 13.12.2026,
  //    2026.12.13 (ISO con puntos, como lo escribe a veces una exportación:
  //    sin el punto en el formato ISO, "2026.12.13" rechazaba el roster
  //    entero como si no trajera fechas, cazado en el ciclo 18).
  //    El punto como separador (ciclo 4: "13.12.2026" rechazaba el roster
  //    entero) y la barra en el formato ISO (2026/12/13).
  const reB = /(\d{4})[-/.](\d{2})[-/.](\d{2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?![\d:])/g;
  while ((m = reB.exec(text)) !== null) {
    if (m[1]) push(m.index, m.index + m[0].length, +m[3], +m[2] - 1, +m[1], m[0]);
    else {
      let year = +m[6]; if (year < 100) year += 2000;
      push(m.index, m.index + m[0].length, +m[4], +m[5] - 1, year, m[0]);
    }
  }
  // B2) Numérico sin año: 13/12, 13.12 (día/mes, formato europeo del
  //    roster). Sin esto, un pegado compacto ("13/12 EK185 DXB 08:15
  //    BCN 12:50") se rechazaba entero como "sin fechas" (cazado en el
  //    ciclo 16). El año se hereda del contexto (mes del roster).
  //    La barra nunca es separador de hora, así que "13/12" solo puede
  //    ser fecha. El punto SÍ es separador de hora ("08.15", "03.05"):
  //    con punto solo vale al principio de una línea, que es donde va
  //    la fecha de una fila ("13.12 EK185..."); una hora con punto en
  //    medio de la fila ("Duración 03.05") no crea un 3 de mayo fantasma.
  //    El lookahead (?![/\.]\d) evita que "13/12/2026" se lea también
  //    como 13/12 sin año (el patrón B con año ya lo cubre).
  const reB2 = /(\d{1,2})\/(\d{1,2})(?![\/\d:])/g;
  while ((m = reB2.exec(text)) !== null) {
    push(m.index, m.index + m[0].length, +m[1], +m[2] - 1, null, m[0]);
  }
  const reB2d = /(?:^|\n)\s*(\d{1,2})\.(\d{1,2})(?=\s|$)/gm;
  while ((m = reB2d.exec(text)) !== null) {
    // El índice del marcador es donde empiezan los dígitos, no el salto
    // de línea: si no, `push` miraría el último carácter de la línea
    // anterior como "antes" y rechazaría la fecha (igual que hace reA2).
    push(m.index + m[0].indexOf(m[1]), m.index + m[0].length, +m[1], +m[2] - 1, null, m[0]);
  }
  // E) Año primero con mes en letras: 2026-Dec-13, 2026/Dec/13,
  //    2026 December 13 (como lo escribe un correo de confirmación o
  //    una exportación: sin esto, "2026-Dec-13" rechazaba el roster
  //    entero como si no trajera fechas, cazado en el ciclo 19). El año
  //    es exactamente 4 cifras y el día 1-2 cifras sin dígito ni ":"
  //    detrás. El solape con el patrón C ("Dec 13" sin año dentro de la
  //    misma fecha) lo resuelve el filtro de solapes de abajo.
  const reE = new RegExp(`(\\d{4})[\\-/. ](${MONTH_NAME_RE})[\\-/. ]?(\\d{1,2})(?![\\d:])`, "gi");
  while ((m = reE.exec(text)) !== null) {
    const mo = MONTHS[m[2].toUpperCase().slice(0, 3)];
    push(m.index, m.index + m[0].length, +m[3], mo, +m[1], m[0]);
  }
  // C) Mes primero: Dec 13, 2026 · December 13 2026 · Dec 13 (sin año) ·
  //    Dec. 13, 2026 (punto tras la abreviatura, como lo pone un PDF:
  //    sin él, "Dec. 13, 2026" rechazaba el roster entero, ciclo 10).
  //    El día lleva (?!\d) para que "December 2026" (sin día) no cree un
  //    día 20 fantasma con el "20" de 2026.
  const reC = new RegExp(`(${MONTH_NAME_RE})\\.?(?:\\s+|,\\s*)(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?,?\\s*(?:de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?`, "gi");
  while ((m = reC.exec(text)) !== null) {
    const mo = MONTHS[m[1].toUpperCase().slice(0, 3)];
    let year = null;
    if (m[3]) { year = +m[3]; if (year < 100) year += 2000; }
    push(m.index, m.index + m[0].length, +m[2], mo, year, m[0]);
  }
  // G) Día de semana + día pelado, sin mes: "Sat 13 XX", "Sat 13 EK185
  //    DXB..." (como resume a veces la vista mensual). Sin esto, el texto
  //    entero se rechazaba como "sin fechas" (cazado en el ciclo 21).
  //    El mes y el año se heredan del contexto (cabecera del mes o mes
  //    del roster). La guarda tras el día evita comerse un "Sat 13 Dec":
  //    ahí manda el patrón A con su mes explícito.
  const reG = /(?:^|\n)\s*(?:MON|TUE|WED|THU|FRI|SAT|SUN)\s+(\d{1,2})(?![\d:])(?!\s+(?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT|SEP|OCT|NOV|DEC|ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE|ENE|ABR|AGO|DIC)\b)/gi;
  while ((m = reG.exec(text)) !== null) {
    // El marcador empieza en el día de semana (para que el bloque lo
    // incluya) y termina en los dígitos del día: si empezara en el salto
    // de línea, `push` miraría el último carácter de la línea anterior
    // como "antes" y rechazaría la fecha (igual que hace reB2d).
    const dayAt = m.index + m[0].indexOf(m[1]);
    const startAt = m.index + m[0].search(/[A-Za-z]/);
    push(startAt, dayAt + m[1].length, +m[1], null, null, m[0]);
  }
  // H) Día pelado al inicio de una línea, sin mes: "13 EK185 DXB...",
  //    "13 XX" (como resume la vista mensual bajo una cabecera "December
  //    2026"). Sin esto, el texto entero se rechazaba como "sin fechas"
  //    (cazado en el ciclo 21). El mes y el año se heredan del contexto.
  //    La guarda tras el día evita comerse un "13 Dec": ahí manda el
  //    patrón A con su mes explícito. Y el día tiene que ir seguido de
  //    una letra (un vuelo, un código...): "13:20" no es un día, ni
  //    "13 14" ni una hora suelta.
  const reH = /(?:^|\n)\s*(\d{1,2})(?![\d:])\s+(?!(?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT|SEP|OCT|NOV|DEC|ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE|ENE|ABR|AGO|DIC)\b)(?=[A-Za-z])/gi;
  while ((m = reH.exec(text)) !== null) {
    // Igual que en G: el marcador son solo los dígitos del día.
    const dayAt = m.index + m[0].indexOf(m[1]);
    push(dayAt, dayAt + m[1].length, +m[1], null, null, m[0]);
  }
  markers.sort((a, b) => a.index - b.index);
  // Quitar solapes (misma zona de texto marcada dos veces).
  return markers.filter((mk, i) => i === 0 || mk.index >= markers[i - 1].end);
}

// ---------- Normalizar vuelos con etiquetas (app / correo) ----------
// El texto de la app de Emirates o del correo de confirmación trae los
// vuelos con etiquetas y en varias líneas:
//   Flight EK185
//   Departure: 13 Dec 2026, 08:15 Dubai (DXB)
//   Arrival: 13 Dec 2026, 12:50 Barcelona (BCN)
//   Report time: 06:45
// o en una línea con ruta y etiquetas:
//   EK185 | DXB-BCN | 13 Dec 2026 | Dep 08:15 | Arr 12:50 | Report 06:45
// Sin normalizar, el vuelo se perdía en silencio y el día quedaba como
// "sin asignación" (cazado en el ciclo 12: 2 pérdidas silenciosas en la
// sonda). Se reescribe a la forma compacta que el parser ya entiende
// ("EK185 DXB 08:15 BCN 12:50") insertada tras la fecha de salida, y se
// quitan las horas de salida/llegada (y el nombre de la ciudad y, si la
// salida trae fecha, la fecha de llegada) de las líneas etiquetadas para
// que no se cuelen como fin de servicio ni como report, y para que la
// línea de llegada no cree un día fantasma al día siguiente. Las fechas
// de salida, el Report y el Duty End se conservan tal cual. Solo se
// normaliza si hay número de vuelo EK cerca, los dos aeropuertos están
// en la tabla y las dos horas son válidas; si no, el texto queda como
// está y la red de seguridad lo marca como no interpretado.
// STD/STA + ETD/ETA duplicados en la misma línea ("DXB STD 08:15 ETD
// 08:15 BCN STA 12:50 ETA 12:50", como resume a veces la app: la hora
// programada y la estimada juntas). Sin esto, el "ETD" se leía como
// aeropuerto de destino y el vuelo entero se perdía (cazado en el ciclo
// 21). Si la estimada coincide con la programada, se borra sin más (no
// aporta nada); si la de salida es posterior, se convierte en "DELAYED"
// para que el aviso de retraso del ciclo 16 avise en ámbar y se importen
// las horas del roster (la de salida es la que manda para presentarse);
// si es anterior, se borra (la programada es la del roster). La de
// llegada (ETA) se borra siempre que haya STA: la estimada de llegada no
// cambia el plan de la tripulación y la programada es la del roster.
// Solo actúa cuando la STD/STA está en la MISMA línea: un "ETD" a secas
// (sin STD) sigue resolviéndose como antes (ciclo 20).
function dedupEstimatedTimes(text) {
  return text.split("\n").map((ln) => {
    // "Scheduled HH:MM" / "Estimated HH:MM" (página de estado del vuelo):
    // son STD/ETD con otro nombre (cazado en el ciclo 26). Solo se
    // normalizan cuando la hora viene justo detrás de la etiqueta, así
    // que "Estimated time of arrival" no se toca.
    ln = ln.replace(/\bSCHEDULED\s*:?\s*(?=\d{1,2}[:.]\d{2})/gi, "STD ");
    ln = ln.replace(/\bESTIMATED\s*:?\s*(?=\d{1,2}[:.]\d{2})/gi, "ETD ");
    const stdTimes = [...ln.matchAll(/\bSTD\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\b/gi)].map((m) => ({ t: m[1], i: m.index }));
    const staTimes = [...ln.matchAll(/\bSTA\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\b/gi)].map((m) => ({ t: m[1], i: m.index }));
    if (stdTimes.length === 0 && staTimes.length === 0) return ln;
    const nearest = (list, idx) => {
      let best = null, bd = Infinity;
      for (const x of list) { const d = Math.abs(x.i - idx); if (d < bd) { bd = d; best = x; } }
      return best;
    };
    let delayed = false;
    ln = ln.replace(/\bETD\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\b/gi, (m, t, off) => {
      const s = nearest(stdTimes, off);
      if (!s) return m;
      const a = parseHHMM(t), b = parseHHMM(s.t);
      if (!a || !b) return m;
      if (a.h * 60 + a.mi === b.h * 60 + b.mi) return "";
      if (a.h * 60 + a.mi > b.h * 60 + b.mi) { delayed = true; return ""; }
      return "";
    });
    ln = ln.replace(/\bETA\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\b/gi, (m, t, off) => {
      const s = nearest(staTimes, off);
      if (!s) return m;
      return "";
    });
    return delayed ? `${ln} DELAYED` : ln;
  }).join("\n");
}

function normalizeLabelledFlights(clean) {
  // STD/STA + ETD/ETA duplicados (ver dedupEstimatedTimes, arriba).
  clean = dedupEstimatedTimes(clean);
  // Ciudad entre paréntesis DETRÁS del código IATA ("EK185 DXB (Dubai)
  // 08:15 BCN (Barcelona) 12:50", como resume a veces la app o el
  // correo): el paréntesis rompía el regex de vuelos, que exige el
  // aeropuerto y la hora juntos, y el día quedaba como "parece un
  // vuelo" (cazado en el ciclo 23). Se quita solo si el código está en
  // la tabla de aeropuertos; "Dubai (DXB)" (ciudad delante) lo sigue
  // resolviendo la forma par de abajo. "AJA1 (AM)" no se toca: tras
  // "AJA" viene un dígito, no un paréntesis. "TRG (…)" tampoco: TRG
  // no es un aeropuerto.
  clean = clean.replace(/\b([A-Z]{3})\s*\([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 .'\-]{1,30}\)/gi, (m, code) => (AIRPORTS[code.toUpperCase()] ? code.toUpperCase() : m));
  // Ruta con guion + etiquetas Dep/Arr: "EK185 DXB-BCN Dep 08:15 Arr
  // 12:50" (resumen de viaje: la ruta va con guion y las horas con
  // etiquetas). Sin reescribir, el vuelo se perdía entero: el strip de
  // etiquetas de abajo quitaba "Dep" pero dejaba "Arr 12:50" suelto y
  // el regex de vuelos no casaba (cazado en el ciclo 25). Van ANTES del
  // strip, para que no las rompa. Solo si los dos aeropuertos están en
  // la tabla y las dos horas son válidas.
  clean = clean.replace(/EK[-\s]*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s*-\s*([A-Z]{3})\s+(?:DEP\.?|DEPARTS?|DEPARTURE)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+(?:ARR\.?|ARRIVES?|ARRIVAL)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, num, o, d, dep, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Frase en prosa con from/to: "Flight EK185 from DXB to BCN departs
  // 08:15 arrives 12:50 on 13 Dec 2026" (correo de confirmación: la ruta
  // va en palabras y la fecha al final). Sin reescribir, el vuelo se
  // perdía entero (cazado en el ciclo 25). La fecha del final la sigue
  // resolviendo el parser como fecha al final. Exige el número EK y las
  // dos etiquetas, para no tocar prosa sin vuelo.
  clean = clean.replace(/EK[-\s]*(\d{1,4}[A-Z]?)\s+(?:FROM\s+)?([A-Z]{3})\s+TO\s+([A-Z]{3})\s+(?:DEPARTS?|DEPARTURE)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+(?:ARRIVES?|ARRIVAL)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, num, o, d, dep, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Frase from/to con fecha y dos horas peladas: "Flight EK185 from DXB
  // to BCN 13-Dec-26 08:15 12:50" (correo: la ruta va en palabras, la
  // fecha en medio y las horas sueltas detrás, sin etiquetas Dep/Arr).
  // Sin reescribir, el vuelo se perdía entero (cazado en el ciclo 27).
  // Las dos horas, en orden, son salida y llegada. La fecha puede ir
  // antes de las horas ("... 13-Dec-26 08:15 12:50") o después ("...
  // 08:15 12:50 on 13 Dec 2026"). Solo si los dos aeropuertos están en
  // la tabla y las dos horas son válidas.
  const FROM_TO_DATE = `(?:\\d{1,2}(?:[ \\-\\/]\\s*|,\\s*|\\.\\s*|\\s+de\\s+)(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|,\\s*|\\.\\s*|\\s+de\\s+)?(?:\\d{2}|\\d{4})(?![\\d:])|\\d{4}[-/.]\\d{2}[-/.]\\d{2}|\\d{1,2}[-/.]\\d{1,2}[-/.](?:\\d{2}|\\d{4}))`;
  clean = clean.replace(new RegExp(`EK[-\\s]*(\\d{1,4}[A-Z]?)\\s+(?:FROM\\s+)?([A-Z]{3})\\s+TO\\s+([A-Z]{3})\\s+(${FROM_TO_DATE})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)(?![\\d:])`, "gi"), (m, num, o, d, date, dep, arr) => {
    if (!AIRPORTS[o.toUpperCase()] || !AIRPORTS[d.toUpperCase()] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `${date} EK${n} ${o.toUpperCase()} ${dep} ${d.toUpperCase()} ${arr}`;
  });
  clean = clean.replace(new RegExp(`EK[-\\s]*(\\d{1,4}[A-Z]?)\\s+(?:FROM\\s+)?([A-Z]{3})\\s+TO\\s+([A-Z]{3})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)(?:\\s+ON)?\\s+(${FROM_TO_DATE})`, "gi"), (m, num, o, d, dep, arr, date) => {
    if (!AIRPORTS[o.toUpperCase()] || !AIRPORTS[d.toUpperCase()] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `${date} EK${n} ${o.toUpperCase()} ${dep} ${d.toUpperCase()} ${arr}`;
  });
  // Etiquetas con el destino al final: "EK185 DXB Dep 08:15 Arr 12:50
  // BCN" (columnas reordenadas: el destino viene tras la hora de
  // llegada). Sin reescribir, el vuelo se perdía entero (cazado en el
  // ciclo 25). No se come el caso normal ("DXB Dep 08:15 BCN Arr
  // 12:50", que ya resuelve el strip): ahí el destino va antes de Arr
  // y este patrón no casa.
  clean = clean.replace(/EK[-\s]*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s+(?:DEP\.?|DEPARTS?|DEPARTURE)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+(?:ARR\.?|ARRIVES?|ARRIVAL)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+([A-Z]{3})/gi, (m, num, o, dep, arr, d) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Etiquetas de salida/llegada entre el aeropuerto y la hora ("DXB
  // Departs 08:15 BCN Arrives 12:50", "DXB Dep. 08:15 BCN Arr. 12:50",
  // "DXB Departure 08:15", "DXB Salida 08:15"): el regex de vuelos
  // exige aeropuerto y hora juntos, así que la etiqueta rompía la ruta
  // y el día quedaba como "parece un vuelo" (cazado en el ciclo 14).
  // Solo se quita cuando va entre un código IATA y una hora; "Departure:
  // 13 Dec 2026, 08:15" (etiqueta primero, sin aeropuerto delante) no
  // se toca y lo sigue resolviendo la forma par de abajo.
  // "Departs at" / "Arrives at" (con "at" entre la etiqueta y la hora):
  // sin el "at" opcional, la etiqueta no se quitaba y el vuelo se
  // perdía entero (cazado en el ciclo 19).
  clean = clean.replace(/([A-Z]{3})\s+(?:DEPARTS?|DEPARTURE|DEP\.?|DEP|ARRIVES?|ARRIVAL|ARR\.?|ARR|STD|STA|ETD|ETA|SALIDA|LLEGADA)(?:\s+AT)?\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, "$1 $2");
  // Hora de salida con etiqueta DELANTE del número: "Dep 08:15 EK185
  // DXB BCN 12:50" (resumen en prosa: la etiqueta va antes del vuelo y
  // el origen no trae hora detrás). Sin reescribir, el vuelo se perdía
  // entero: el regex de vuelos exige la hora tras el origen (cazado en
  // el ciclo 27). "Dep" es la salida sin ambigüedad; si tras el origen
  // viniera otra hora, este patrón no casa (exige el destino tras el
  // origen) y el texto queda como está. El punto tras la hora ("Dep
  // 08:15.") también se acepta.
  clean = clean.replace(/\b(?:DEP\.?|DEPARTS?|DEPARTURE)\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\.?\s+EK[-\s]*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s+([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, dep, num, o, d, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Forma con nombres de ciudad entre paréntesis ("EK185 — Dubai (DXB)
  // 08:15 → Barcelona (BCN) 12:50", como resume la app): se reescribe
  // a la forma compacta directamente. Los guiones y flechas ya se
  // normalizaron a "-" antes de llamar aquí.
  clean = clean.replace(/EK[-\s]*(\d{1,4}[A-Z]?)\s*-?\s*[A-Za-zÀ-ÿ]+(?: [A-Za-zÀ-ÿ]+){0,2}\s*\(([A-Z]{3})\)\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-?\s*[A-Za-zÀ-ÿ]+(?: [A-Za-zÀ-ÿ]+){0,2}\s*\(([A-Z]{3})\)\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, num, o, dep, d, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Ruta primero: "DXB-BCN 08:15-12:50 EK185" (resumen de la página
  // Trip con el número al final). Sin reescribir, el vuelo se perdía
  // y el día quedaba como "parece un vuelo" (cazado en el ciclo 16).
  // Los guiones y flechas ya se normalizaron a "-" antes de llamar
  // aquí. Solo se reescribe si los dos aeropuertos están en la tabla
  // y las dos horas son válidas; si no, el texto queda como está y la
  // red de seguridad lo marca como no interpretado.
  clean = clean.replace(/([A-Z]{3})\s*-\s*([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+EK[-\s]*(\d{1,4}[A-Z]?)/gi, (m, o, d, dep, arr, num) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Rango de horas primero: "13 Dec 2026 08:15-12:50 DXB-BCN EK185"
  // (resumen con el rango antes de la ruta y el número al final). Sin
  // reescribir, el vuelo se perdía y el día quedaba como "parece un
  // vuelo" (cazado en el ciclo 21). Solo se reescribe si los dos
  // aeropuertos están en la tabla y las dos horas son válidas; si no, el
  // texto queda como está. Va después de la reescritura de ruta primero
  // y antes que la de horas antes que aeropuertos, para no romperlas.
  clean = clean.replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+([A-Z]{3})\s*-\s*([A-Z]{3})\s+EK[-\s]*(\d{1,4}[A-Z]?)/gi, (m, dep, arr, o, d, num) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Horas antes que aeropuertos: "08:15 DXB - 12:50 BCN EK185" (columnas
  // reordenadas al copiar de un PDF: la hora va antes que el aeropuerto
  // y el número al final). Sin reescribir, el vuelo se perdía y el día
  // quedaba como "parece un vuelo" (cazado en el ciclo 19). Solo se
  // reescribe si los dos aeropuertos están en la tabla y las dos horas
  // son válidas; si no, el texto queda como está. El guion entre el
  // origen y la hora de llegada es obligatorio: sin él, "06:45 DXB
  // 08:15 BCN EK185" sería el report (06:45) + la salida (08:15) y la
  // primera hora se leería mal como salida — mejor dejarlo como "parece
  // un vuelo" que importar un vuelo con la hora equivocada.
  clean = clean.replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+([A-Z]{3})\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+([A-Z]{3})\s+EK[-\s]*(\d{1,4}[A-Z]?)/gi, (m, dep, o, arr, d, num) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Fecha ISO con hora pegada: "2026-12-13T08:15 EK185 DXB BCN 12:50"
  // (como la escribe una exportación: la hora es la de salida, pero
  // viene antes del número de vuelo y el vuelo no trae hora de salida
  // tras el origen). Se reescribe a la forma compacta; sin esto el día
  // quedaba como "parece un vuelo" (cazado en el ciclo 19). El hueco
  // entre la fecha y la hora puede ser "T" o un espacio, pero la hora
  // tiene que ir seguida del número EK y el origen del destino (si tras
  // el origen viene otra hora, es el report y no se toca: el vuelo
  // normal ya lo lee).
  clean = clean.replace(/(\d{4}[-/.]\d{2}[-/.]\d{2})[Tt ](\d{1,2}[:.]\d{2}(?::\d{2})?)\s+EK[-\s]*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s*-?\s*([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, date, dep, num, o, d, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `${date} EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Número de vuelo ANTES de la fecha: "EK185 13 Dec 2026 DXB 08:15
  // BCN 12:50" (como escribe a veces un resumen o una extracción de
  // PDF: el número va primero y la fecha después). Sin reescribir, el
  // vuelo se importaba con el número EQUIVOCADO: el regex principal
  // no casa "EK185" (la fecha va en medio) y luego "2026 DXB 08:15
  // BCN 12:50" casa como vuelo "EK2026" (cazado en el ciclo 23: un
  // dato inventado en silencio, peor que perder el vuelo). Se mueve
  // la fecha delante del número y el resto ya lo lee el parser.
  // Solo si los dos aeropuertos están en la tabla y las dos horas
  // son válidas; si no, el texto queda como está y la guarda del año
  // pelado (ver extractFlights) evita el EK2026.
  // (sin llegada: solo se reescribe si hay destino; la llegada es
  // opcional: sin ella el tramo queda como incompleto con su número
  // real, no como EK2026 — ver el test de abajo).
  clean = clean.replace(new RegExp(`(EK[-\\s]*\\d{1,4}[A-Z]?)\\s+(\\d{1,2}[ \\-\\/](${MONTH_NAME_RE})[ \\-\\/]\\d{2,4})\\s+([A-Z]{3})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)\\s+([A-Z]{3})(?:\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?))?`, "gi"), (m, ek, date, _mo, o, dep, d, arr) => {
    if (!AIRPORTS[o.toUpperCase()] || !AIRPORTS[d.toUpperCase()] || !parseHHMM(dep) || (arr && !parseHHMM(arr))) return m;
    return arr ? `${date} ${ek} ${o.toUpperCase()} ${dep} ${d.toUpperCase()} ${arr}` : `${date} ${ek} ${o.toUpperCase()} ${dep} ${d.toUpperCase()}`;
  });
  // STD (o Departure) con fecha y ruta en la misma línea: "STD 13 Dec
  // 2026, 08:15 DXB BCN 12:50 EK185" (como resume a veces la app: la
  // hora de salida va tras la fecha, antes que los aeropuertos, y el
  // número al final). Sin reescribir, el vuelo se perdía entero: el
  // regex de vuelos exige la hora tras el origen (cazado en el ciclo
  // 23). Se reescribe a "13 Dec 2026 DXB 08:15 BCN 12:50 EK185" y la
  // reescritura del número al final (más abajo) completa el vuelo.
  // Solo si los dos aeropuertos están en la tabla y las dos horas son
  // válidas; si no, el texto queda como está. La forma par de abajo
  // sigue resolviendo "Departure: 13 Dec 2026, 08:15" sin ruta en la
  // misma línea. STA/ETA no se reescriben así: es la hora de llegada,
  // no la de salida.
  clean = clean.replace(new RegExp(`\\b(?:STD|DEP(?:ARTURE)?)\\s*:?\\s*(\\d{1,2}[ \\-\\/](${MONTH_NAME_RE})[ \\-\\/]\\d{2,4})\\s*,?\\s*(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)\\s+([A-Z]{3})\\s*-?\\s*([A-Z]{3})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)`, "gi"), (m, date, _mo, dep, o, d, arr) => {
    if (!AIRPORTS[o.toUpperCase()] || !AIRPORTS[d.toUpperCase()] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    return `${date} ${o.toUpperCase()} ${dep} ${d.toUpperCase()} ${arr}`;
  });
  // Fecha con mes en letras + hora pegada: "13 Dec 2026 08:15 EK185 DXB
  // BCN 12:50" (igual que la ISO con hora del ciclo 19, pero con el mes
  // en letras). Sin esto el vuelo se perdía entero (cazado en el ciclo
  // 20). La misma guarda que en la ISO: si tras el origen viene otra
  // hora, es el report y no se toca.
  clean = clean.replace(new RegExp(`(\\d{1,2}[ \\-\\/](${MONTH_NAME_RE})[ \\-\\/]\\d{2,4})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)\\s+EK[-\\s]*(\\d{1,4}[A-Z]?)\\s+([A-Z]{3})\\s*-?\\s*([A-Z]{3})\\s+(\\d{1,2}[:.]\\d{2}(?::\\d{2})?)`, "gi"), (m, date, _mo, dep, num, o, d, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `${date} EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // Fecha numérica + hora + EK + ruta con guion: "13/12/26 08:15 EK185
  // DXB-BCN 12:50" (exportación compacta: la hora de salida va pegada
  // a la fecha, antes del número, y la ruta con guion). Sin esto, la
  // reescritura ISO no casaba (el año no va primero) ni la de mes en
  // letras (no hay mes en letras), y el vuelo se leía al revés: la
  // 12:50 se tomaba como salida y la llegada quedaba como "falta"
  // (cazado en el ciclo 27). Misma guarda que las otras dos: si tras el
  // origen viniera otra hora, es el report y no se toca.
  clean = clean.replace(/(\d{1,2}[-/.]\d{1,2}[-/.](?:\d{2}|\d{4}))\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+EK[-\s]*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s*-?\s*([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, date, dep, num, o, d, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `${date} EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  // "Operated by Emirates" entre el número de vuelo y el origen
  // ("EK185 operated by Emirates DXB 08:15 BCN 12:50", como escribe un
  // correo de confirmación): sin quitarlo, el regex de vuelos exigía el
  // origen justo tras el número y el vuelo se perdía entero (cazado en
  // el ciclo 20). Solo se quita si detrás viene un aeropuerto de la
  // tabla seguido de una hora; si no, el texto queda como está.
  clean = clean.replace(/EK([-\s]*\d{1,4}[A-Z]?)\s+OPERATED\s+BY\s+[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+){0,2}?(?=\s+[A-Z]{3}\s+\d{1,2}[:.]\d{2})/gi, "EK$1 ");
  // Ida y vuelta en una línea: "EK185/186 DXB-BCN 08:15-12:50 /
  // 15:30-01:00" (resumen de la app). Sin reescribir, solo se leía la
  // primera pata y la vuelta se perdía en silencio (cazado en el ciclo
  // 20). La segunda pata sale del mismo día que la primera (llegada
  // 01:00 al día siguiente, como en el resto del parser); si la vuelta
  // fuera otro día, su fecha tiene que venir escrita.
  clean = clean.replace(/EK[-\s]*(\d{1,4}[A-Z]?)\s*\/\s*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s*-\s*([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*\/\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, n1, n2, o, d, dep1, arr1, dep2, arr2) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep1) || !parseHHMM(arr1) || !parseHHMM(dep2) || !parseHHMM(arr2)) return m;
    const a = String(+n1.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(n1) ? n1.slice(-1) : "");
    const b = String(+n2.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(n2) ? n2.slice(-1) : "");
    return `EK${a} ${o} ${dep1} ${d} ${arr1} EK${b} ${d} ${dep2} ${o} ${arr2}`;
  });
  // Horas detrás de los dos aeropuertos: "DXB to BCN, 08:15-12:50" o
  // "DXB-BCN 08:15-12:50" (resumen en prosa o ruta primero). Sin
  // reescribir, el regex de vuelos exigía aeropuerto-hora juntos y el
  // vuelo se perdía entero (cazado en el ciclo 20). Solo se reescribe
  // si los dos aeropuertos están en la tabla y las dos horas son
  // válidas. Va DESPUÉS de la reescritura EK185/186, para no romperla.
  clean = clean.replace(/([A-Z]{3})\s+(?:TO|-)\s+([A-Z]{3})\s*,?\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)/gi, (m, o, d, dep, arr) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    return `${o} ${dep} ${d} ${arr}`;
  });
  // Número de vuelo al final, sin guiones: "DXB 08:15 BCN 12:50 EK185"
  // (columnas reordenadas). Sin reescribir, el vuelo se perdía y el día
  // quedaba como "parece un vuelo" (cazado en el ciclo 20). Exige los
  // dos aeropuertos en la tabla y las dos horas válidas. No se come el
  // control del ciclo 19 ("06:45 DXB 08:15 BCN EK185" es report + salida
  // y sigue sin leerse): ese texto no trae hora tras el destino, así que
  // este patrón no casa. Y el EK del final tiene que ser DE ESTA ruta:
  // sin el lookahead, en "DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB
  // 01:00" (dos vuelos en una línea) el EK186 de la segunda pata se
  // comía la ruta de la primera y el EK185 se perdía entero (cazado en
  // el ciclo 20 al probar la sonda: la primera pata desaparecía). Si
  // tras el número viene otro aeropuerto con su hora, no se reescribe.
  clean = clean.replace(/([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+EK[-\s]*(\d{1,4}[A-Z]?)(?![0-9A-Z])(?!\s+[A-Z]{3}\s+\d{1,2}[:.]\d{2})/gi, (m, o, dep, d, arr, num) => {
    if (!AIRPORTS[o] || !AIRPORTS[d] || !parseHHMM(dep) || !parseHHMM(arr)) return m;
    const n = String(+num.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num) ? num.slice(-1) : "");
    return `EK${n} ${o} ${dep} ${d} ${arr}`;
  });
  const TIME = /(\d{1,2}[:.]\d{2}(?::\d{2})?)/;
  const edits = []; // {start, end, text} sobre `clean`, aplicados de atrás adelante
  const lines = clean.split("\n");
  const starts = [];
  { let pos = 0; for (const ln of lines) { starts.push(pos); pos += ln.length + 1; } }

  const findTimeIn = (s) => {
    const m = s.match(TIME);
    return m ? { raw: m[1], parsed: parseHHMM(m[1]), index: m.index } : null;
  };
  const findCodeIn = (s) => {
    const pm = s.match(/\(([A-Z]{3})\)/);
    if (pm && AIRPORTS[pm[1]]) return pm[1];
    for (const t of s.toUpperCase().split(/[^A-Z]+/).filter(Boolean)) if (AIRPORTS[t]) return t;
    return null;
  };
  // Todos los códigos IATA tras una etiqueta, en orden (para la
  // llegada, ver abajo: el primero no siempre es el destino).
  const findCodesIn = (s) => {
    const pm = s.match(/\(([A-Z]{3})\)/);
    const paren = pm && AIRPORTS[pm[1]] ? pm[1] : null;
    const tokens = s.toUpperCase().split(/[^A-Z]+/).filter(Boolean).filter((t) => AIRPORTS[t]);
    return { paren, tokens };
  };
  const normNum = (raw) => String(+raw.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(raw) ? raw.slice(-1) : "");
  // Extrae fecha/hora/código de una línea etiquetada (Departure/Arrival).
  const labelled = (ln, labelRe) => {
    const lm = ln.match(labelRe);
    if (!lm) return null;
    const labelEnd = lm.index + lm[0].length;
    const after = ln.slice(labelEnd);
    // La cabecera de la vista Print ("... Departure Flight No. ...
    // Arrival ...") no trae hora tras la etiqueta: no es una línea
    // etiquetada y no se toca.
    const time = findTimeIn(after);
    if (!time || !time.parsed) return null;
    // El código puede venir de la ruta ("DXB-BCN" en la línea de arriba,
    // página Trip): si falta aquí, se resuelve después (ciclo 12).
    const code = findCodeIn(after);
    const codes = findCodesIn(after);
    const dates = findDateMarkers(ln);
    return { time, code, codes, labelEnd, dateEnd: dates.length ? dates[0].end : null };
  };
  // Quita el nombre de la ciudad que va delante del código entre
  // paréntesis ("Dubai (DXB)" -> "(DXB)"): si no, la ciudad se marcaba
  // como código desconocido en el día de llegada.
  const stripCity = (line, code) => {
    const re = new RegExp(`[A-Za-zÀ-ÿ]+(?: [A-Za-zÀ-ÿ]+){0,2}\\s*\\(${code}\\)`);
    const m = line.match(re);
    if (!m) return null;
    return { index: m.index, drop: m[0].length - code.length - 2 };
  };

  const DEP_RE = /\b(?:DEP(?:ARTS?|ARTURE)?|STD|ETD|SALIDA)\b(?:\s+AT)?\s*:?\s*/i;
  const ARR_RE = /\b(?:ARR(?:IVES?|IVAL)?|STA|ETA|LLEGADA)\b(?:\s+AT)?\s*:?\s*/i;
  const deps = [], arrs = [];
  lines.forEach((ln, i) => {
    const d = labelled(ln, DEP_RE);
    if (d) deps.push({ ...d, lineIndex: i, abs: starts[i] + d.labelEnd, lineStart: starts[i], line: ln });
    const a = labelled(ln, ARR_RE);
    if (a) arrs.push({ ...a, lineIndex: i, abs: starts[i] + a.labelEnd, lineStart: starts[i], line: ln });
  });

  let prevArrAbs = 0;
  // Líneas que la forma par ya sintetizó: la forma ruta no las repite
  // (antes, una línea con ruta y Dep/Arr se sintetizaba dos veces y el
  // "Report 06:45" de detrás quedaba enterrado tras el duplicado: el
  // evento empezaba en la salida en vez de en el report, ciclo 12).
  const handledLines = new Set();
  for (const dep of deps) {
    const arr = arrs.find((a) => a.abs > dep.abs && a.abs - dep.abs < 1500 && !deps.some((d) => d.abs > dep.abs && d.abs < a.abs));
    if (!arr) continue;
    // Número de vuelo: el último "EK<n>" entre la llegada anterior y la
    // línea de salida (o dentro de las dos líneas etiquetadas).
    const from = Math.max(prevArrAbs, dep.lineStart - 300);
    const windowText = clean.slice(from, dep.lineStart) + "\n" + dep.line + "\n" + arr.line;
    const ekMatches = [...windowText.matchAll(/EK[-\s]*(\d{1,4}[A-Z]?)/gi)];
    if (ekMatches.length === 0) continue;
    // Si la línea etiquetada no trae el código (solo fecha y hora, como
    // en la página Trip: "Departure: 13 Dec 2026, 08:15"), el código
    // viene de la ruta que hay encima ("DXB-BCN"). Sin esto, el vuelo
    // se perdía y el día quedaba como no interpretado (cazado en el
    // ciclo 12: la página Trip multilínea).
    let depCode = dep.code, arrCode = arr.code;
    if (!depCode || !arrCode) {
      const routeM = windowText.match(/([A-Z]{3})\s*-\s*([A-Z]{3})/) || windowText.match(/([A-Z]{3})\s+to\s+([A-Z]{3})/i);
      if (routeM && AIRPORTS[routeM[1]] && AIRPORTS[routeM[2]]) {
        depCode = depCode || routeM[1];
        arrCode = arrCode || routeM[2];
      }
    }
    // La llegada es el PRIMER aeropuerto tras la etiqueta que NO es el
    // origen: en "Arr 12:50 EK185 DXB BCN" el primer token tras "Arr"
    // es DXB (el origen, que viene tras el número) y el destino es
    // BCN. Con el primer token, el vuelo salía DXB→DXB con la llegada
    // en hora de Dubái (cazado en el ciclo 28). El paréntesis manda si
    // existe ("Arrival 12:50 (BCN)"); si no hay otro token, se queda
    // el primero (la vuelta a DXB, destino = origen).
    if (arr.codes && !arr.codes.paren && depCode) {
      const other = arr.codes.tokens.find((c) => c !== depCode);
      if (other) arrCode = other;
    }
    if (!depCode || !arrCode) continue;
    const num = normNum(ekMatches[ekMatches.length - 1][1]);
    const synth = `EK${num} ${depCode} ${dep.time.raw} ${arrCode} ${arr.time.raw}`;
    const insertAt = dep.lineStart + (dep.dateEnd !== null ? dep.dateEnd : dep.labelEnd);
    edits.push({ start: insertAt, end: insertAt, text: ` ${synth}` });
    // Quitar las horas de salida/llegada de las líneas etiquetadas.
    edits.push({ start: dep.lineStart + dep.labelEnd + dep.time.index, end: dep.lineStart + dep.labelEnd + dep.time.index + dep.time.raw.length, text: "" });
    edits.push({ start: arr.lineStart + arr.labelEnd + arr.time.index, end: arr.lineStart + arr.labelEnd + arr.time.index + arr.time.raw.length, text: "" });
    // Quitar el nombre de la ciudad delante del código (solo si la línea
    // traía código; si vino de la ruta, no hay ciudad que quitar).
    const depCity = dep.code ? stripCity(dep.line, dep.code) : null;
    if (depCity) edits.push({ start: dep.lineStart + depCity.index, end: dep.lineStart + depCity.index + depCity.drop, text: "" });
    const arrCity = arrCode ? stripCity(arr.line, arrCode) : null;
    if (arrCity) edits.push({ start: arr.lineStart + arrCity.index, end: arr.lineStart + arrCity.index + arrCity.drop, text: "" });
    // Quitar la fecha de la línea de llegada si la salida ya trae fecha:
    // si no, la llegada crearía un día fantasma al día siguiente (un día
    // "sin asignación" que solo existe porque el correo trae la fecha de
    // llegada). La fecha de llegada no se necesita para el vuelo: el
    // cambio de fecha se resuelve por la duración. PERO solo si salida y
    // llegada van en líneas DISTINTAS: si las dos etiquetas están en la
    // misma línea ("DXB to BCN, EK185, departs 08:15, arrives 12:50,
    // 13-Dec-26"), esa fecha es la ÚNICA del vuelo y borrarla dejaba el
    // roster entero como "sin fechas" (cazado en el ciclo 27).
    if (dep.dateEnd !== null && arr.lineIndex !== dep.lineIndex) {
      const arrDates = findDateMarkers(arr.line);
      const arrDate = arrDates.find((mk) => mk.index >= arr.labelEnd);
      if (arrDate) edits.push({ start: arr.lineStart + arrDate.index, end: arr.lineStart + arrDate.end, text: "" });
    }
    prevArrAbs = arr.lineStart + arr.line.length;
    handledLines.add(dep.lineIndex);
    handledLines.add(arr.lineIndex);
  }

  // Forma de ruta en una línea: "EK185 | DXB-BCN | 13 Dec 2026 |
  // Dep 08:15 | Arr 12:50 | Report 06:45" (como resume la app).
  lines.forEach((ln, i) => {
    if (handledLines.has(i)) return;
    const routeM = ln.match(/([A-Z]{3})\s*-\s*([A-Z]{3})/);
    if (!routeM || !AIRPORTS[routeM[1]] || !AIRPORTS[routeM[2]]) return;
    const depM = ln.match(/\bDEP\b\s*:?\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)/i);
    const arrM = ln.match(/\bARR\b\s*:?\s*(\d{1,2}[:.]\d{2}(?::\d{2})?)/i);
    const ekM = ln.match(/EK[-\s]*(\d{1,4}[A-Z]?)/i);
    if (!depM || !arrM || !ekM) return;
    const depT = parseHHMM(depM[1]), arrT = parseHHMM(arrM[1]);
    if (!depT || !arrT) return;
    const num = normNum(ekM[1]);
    const synth = `EK${num} ${routeM[1]} ${depM[1]} ${routeM[2]} ${arrM[1]}`;
    const dates = findDateMarkers(ln);
    const insertAt = starts[i] + (dates.length ? dates[0].end : routeM.index + routeM[0].length);
    edits.push({ start: insertAt, end: insertAt, text: ` ${synth}` });
    edits.push({ start: starts[i] + depM.index + depM[0].indexOf(depM[1]), end: starts[i] + depM.index + depM[0].indexOf(depM[1]) + depM[1].length, text: "" });
    edits.push({ start: starts[i] + arrM.index + arrM[0].indexOf(arrM[1]), end: starts[i] + arrM.index + arrM[0].indexOf(arrM[1]) + arrM[1].length, text: "" });
  });

  if (edits.length === 0) return clean;
  edits.sort((a, b) => b.start - a.start);
  let out = clean;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

function splitDayBlocks(text, opts = {}) {
  // Normalizar separadores: un pegado en CSV o con pipes ("13-Dec-26,
  // 06:45,185,DXB,08:15,BCN,12:50" o con "|" o ";") se perdía entero en
  // silencio y el día quedaba como "sin asignación" (cazado en el ciclo
  // 7). Las comas también aparecen en "Dec 13, 2026": sustituirlas por
  // espacio no cambia nada ahí. Los ":" de las horas no se tocan.
  // Guiones largos de PDF (en dash, em dash, guion sin ruptura, signo
  // menos) -> "-": "13–Dec–26" rechazaba el roster entero porque la
  // fecha no se reconocía (cazado en el ciclo 9). La flecha "→" de la
  // página Trip -> "-": "DXB–BCN 08:15–12:50" queda como "DXB-BCN
  // 08:15-12:50" (ruta con guion) y "DXB 08:15 → BCN 12:50" como
  // "DXB 08:15 - BCN 12:50" (el regex de vuelos acepta ese guion).
  // Sufijo "hrs"/"hr"/"h" tras una hora ("08:15 hrs BCN", "08:15h"):
  // sin quitarlo, el vuelo se perdía entero y el día salía como código
  // "HRS" no reconocido (cazado en el ciclo 11). Solo se quita pegado a
  // una hora ("08:15 HKG" no se toca: tras la H no hay límite de palabra).
  // Horas con "h" como separador ("08h15", "12h50", como escribe a veces
  // una extracción de PDF o un correo en francés): sin convertirlas, el
  // vuelo se perdía y el día quedaba como "parece un vuelo" (cazado en
  // el ciclo 14). Solo horas de dos cifras con minutos válidos
  // ("08h15" -> "08:15"); "08:15 HKG" no se toca porque tras la H viene
  // una letra, no dos dígitos. "11h17" de "Time Away 03d 11h17" también
  // se convierte, pero es una duración, no una hora de vuelo: no la coge
  // ni el report (va detrás del vuelo) ni el fin de servicio (fuera de
  // su ventana de 3 h).
  // Caracteres invisibles (zero-width space U+200B, BOM U+FEFF, word
  // joiner U+2060): el copiar de una web los mete dentro de las palabras
  // y el vuelo se perdía entero sin aviso (cazado en el ciclo 25: un
  // U+200B entre la fecha y el EK185 dejaba 0 eventos). Se borran antes
  // que nada, porque rompen hasta los marcadores de fecha.
  let clean = String(text || "").replace(/[\u200B\u200C\u200D\uFEFF\u2060]/g, "").replace(/\u00a0/g, " ").replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-").replace(/[→⇒]/g, "-").replace(/\r\n?/g, "\n")
    // Fecha partida en dos líneas por una extracción de PDF ("13\nDec-26"):
    // el día queda solo en una línea y el mes en la siguiente, y sin
    // juntarlos el texto entero se rechazaba como si no trajera fechas
    // (cazado en el ciclo 15). Solo se junta si la línea siguiente
    // EMPIEZA por un mes y tras él viene un año o el final del texto:
    // "13\nDec 185 DXB..." también se junta (el 185 es el vuelo, no el
    // año: el año tiene que ser de 2 o 4 cifras), pero "13\nDecember
    // roster" no (tras "December" no viene un dígito ni el final).
    .replace(new RegExp(`(^|\\n)\\s*(\\d{1,2})\\n\\s*(${MONTH_NAME_RE})(?=[\\s\\-/.]*\\d|\\s*$)`, "gi"), "$1$2 $3")
    .replace(/[,;|]/g, " ").replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?|\d{4})\s*h(?:rs?)?\b/gi, "$1").replace(/(^|[^\d\w])(\d{2})h(\d{2})\b/g, "$1$2:$3")
    // Sufijos de zona tras una hora ("08:15 GST", "12:50 CET", "(GMT+1)",
    // "+04"): la zona real se saca del aeropuerto, así que el sufijo solo
    // rompía el regex de vuelos y el día quedaba como "parece un vuelo"
    // (cazado en el ciclo 16). Solo se quitan abreviaturas que NO son
    // aeropuertos de la tabla: "IST" es Estambul y "HKT" es Phuket, así
    // que no se tocan. El "+1"/"+2" de cambio de día NO se quita (es de
    // una sola cifra); solo los offsets de dos cifras ("+04", "-05").
    // Guiones sueltos como separadores ("13-Dec-26 - EK185 - DXB
    // 08:15"): sin quitarlos, el vuelo desaparecía (ciclo 16). Solo se
    // quitan el guion antes de "EK<n>" y el guion tras el número de
    // vuelo antes de un token corto: "DXB - BCN" y "08:15 - 12:50" se
    // conservan, porque la ruta con guion y el rango de horas los usan.
    // Hora zulú pegada ("08:15Z", "12:50Z"): la Z va pegada a la hora y
    // el regex de vuelos exige un espacio tras la hora, así que el vuelo
    // desaparecía entero y el día quedaba como "parece un vuelo"
    // (cazado en el ciclo 17). La Z solo se quita pegada a una hora
    // válida y no seguida de otra letra ("08:15 ZAR" no se toca).
    .replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)Z(?![A-Za-z])/gi, "$1")
    // Sufijo de zona con offset pegado ("08:15 GMT+4", "12:50 UTC+04:00"):
    // antes solo se quitaba la abreviatura y quedaba el "+4" suelto, que
    // rompía el regex de vuelos igual que la abreviatura sola (cazado
    // en el ciclo 17: "08:15 GMT+4" devolvía 0 eventos). El offset solo
    // se quita PEGADO a la abreviatura ("GMT+4"); con espacio ("GMT +1")
    // no se toca, porque ese "+1" es el cambio de día de la llegada y
    // el regex de vuelos lo usa como tal. "LT" (local time) se añade a
    // la lista: "08:15 LT" rompía el vuelo igual que "08:15 GST".
    .replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+(?:GST|CET|CEST|BST|GMT|UTC|EST|EDT|CST|CDT|PST|PDT|MST|MDT|JST|KST|AEDT|AEST|ACST|ACDT|NZDT|NZST|AST|EAT|SAST|WAT|CAT|MSK|PKT|WIB|WITA|WIT|LT)(?:[+-]\d{1,2}(?::\d{2})?)?\b/gi, "$1")
    .replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*\((?:GMT|UTC)\s*[+-]\d{1,2}(?::\d{2})?\)/gi, "$1")
    // "local" tras una hora ("08:15 local", "12:50 (local)", "08:15
    // local time": la vista Print dice "All times are in local" y
    // algunas extracciones pegan la palabra tras cada hora): sin
    // quitarla, el regex de vuelos exige aeropuerto y hora juntos y el
    // vuelo se perdía entero (cazado en el ciclo 27). Solo tras una hora
    // válida y con límite de palabra ("08:15 locality" no se toca; "All
    // times are in local" tampoco, porque ahí "local" no va tras una
    // hora). OJO: el espacio tras "local" NO se come (la primera versión
    // lo hacía y dejaba "08:15BCN", que rompía el vuelo igual): solo se
    // quitan " time" y el ")" de "(local)".
    .replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s*\(?\s*local\b(?:\s+time\b)?(?:\s*\))?/gi, "$1")
    .replace(/(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+[+-]\d{2}(?::?\d{2})?(?!\d)/g, "$1")
    .replace(/\s+-\s+(?=EK[-\s]*\d)/gi, " ")
    .replace(/(EK[-\s]*\d{1,4}[A-Z]?)\s+-\s+(?=[A-Z0-9]{3,4}\b)/gi, "$1 ");
  // Horas de 12 h (AM/PM) -> 24 h, antes de normalizar los vuelos con
  // etiquetas (ciclo 13): "Departure: 13 Dec 2026, 08:15 PM" ya llega
  // como 20:15 al resto del parser.
  clean = normalizeAmPm(clean);
  // Vuelos con etiquetas (app / correo): se reescriben a la forma
  // compacta antes de buscar las fechas (ciclo 12).
  clean = normalizeLabelledFlights(clean);
  // Cabecera de mes ("December 2026", "Dec 2026", "Diciembre 2026"):
  // una vista mensual trae el mes y el año solo en la cabecera y las
  // filas solo con el día ("13 EK185 DXB...", "13 XX"). Sin esto, el mes
  // de las filas peladas venía del campo de mes de la interfaz y un
  // roster de enero pegado en diciembre se fechaba en diciembre (cazado
  // en el ciclo 21). La cabecera, si existe, manda sobre el mes por
  // defecto; las fechas completas del texto siguen mandando siempre.
  // Solo se mira el principio del texto: una cabecera a mitad de un
  // pegado de dos meses se resuelve por el cambio de día (prevDay).
  const headerMonth = (() => {
    const hm = clean.slice(0, 500).match(new RegExp(`(?:^|\\n)\\s*(${MONTH_NAME_RE})\\s+(\\d{4})\\b`, "i"));
    if (!hm) return null;
    return { mo: MONTHS[hm[1].toUpperCase().slice(0, 3)], year: +hm[2] };
  })();
  const effOpts = headerMonth ? { ...opts, defaultYear: headerMonth.year, defaultMonth: headerMonth.mo } : opts;
  // Código ANTES del rango ("LV 06-Dec-26 – 11-Dec-26", "XX 06-11 Dec
  // 26", "SBY 06-Dec-26 to 11-Dec-26 08:00-16:00"): las expansiones de
  // abajo solo buscan el código en la COLA del rango; con el código
  // delante, los dos marcadores se quitaban como encabezado del mes y
  // el texto entero se rechazaba como "sin fechas" (cazado en el ciclo
  // 28: 6 días de vacaciones perdidos). Se mueve el código a la cola
  // del rango, con el separador normalizado a " - ", que es lo que
  // esperan rangeRe2/rangeSharedRe. Solo si el código es conocido
  // (codeMetaFor) y va al principio de la línea: "Trip 6185..." o
  // "EK185 13-14 Dec" no son códigos y no se tocan. El rango
  // mes-primero ("December 6 - 11, 2026") tampoco lo entendía ningún
  // regex: se pasa primero a día-primero ("06-Dec-2026 - 11-Dec-2026"),
  // con el año del final y el cruce de año ("December 28 - January 3,
  // 2027" resta un año al inicio), y solo para rangos de duty (código
  // delante o detrás): una cabecera de viaje mes-primero ("Dec 13 -
  // 14, 2026 EK185...") NO se reescribe, porque al convertirla el
  // rango pasaría por el filtro de encabezado y el vuelo perdería su
  // fecha.
  const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthFirstToDayFirst = (m1, d1, m2, d2, y) => {
    const mo1 = MONTHS[m1.toUpperCase().slice(0, 3)];
    const mo2 = m2 ? MONTHS[m2.toUpperCase().slice(0, 3)] : mo1;
    if (mo1 === undefined || mo2 === undefined) return null;
    let y2 = +y;
    if (y2 < 100) y2 += 2000;
    const y1 = (m2 && mo2 < mo1) ? y2 - 1 : y2;
    return `${d1}-${MONTH_ABBR[mo1]}-${y1} - ${d2}-${MONTH_ABBR[mo2]}-${y2}`;
  };
  const MONTH_FIRST_RANGE = `(?:${MONTH_NAME_RE})\\s+(\\d{1,2})\\s*(?:-\\s*|\\s+to\\s+)(?:(${MONTH_NAME_RE})\\s+)?(\\d{1,2})\\s*,?\\s*(\\d{4}|\\d{2})(?![\\d:])`;
  clean = clean.replace(new RegExp(`(^|\\n)\\s*([A-Za-z]{2,10}\\d{0,2})\\s+${MONTH_FIRST_RANGE}`, "gi"), (m, bol, code, d1, m2, d2, y) => {
    const c = code.toUpperCase();
    if (!codeMetaFor(c)) return m;
    const m1 = m.match(new RegExp(`(${MONTH_NAME_RE})`, "i"))[1];
    const conv = monthFirstToDayFirst(m1, d1, m2, d2, y);
    if (!conv) return m;
    return `${bol}${conv} ${c}`;
  });
  clean = clean.replace(new RegExp(`${MONTH_FIRST_RANGE}(?:\\s*,)?\\s+([A-Za-z]{2,10}\\d{0,2})\\b`, "gi"), (m, d1, m2, d2, y, code) => {
    const c = code.toUpperCase();
    if (!codeMetaFor(c)) return m;
    const m1 = m.match(new RegExp(`(${MONTH_NAME_RE})`, "i"))[1];
    const conv = monthFirstToDayFirst(m1, d1, m2, d2, y);
    if (!conv) return m;
    return `${conv} ${c}`;
  });
  const DATE_DMY = `(?:\\d{1,2}(?:[ \\-\\/]\\s*|\\.\\s*)?(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\.\\s*)?(?:\\d{4}|\\d{2})?)`;
  clean = clean.replace(new RegExp(`(^|\\n)\\s*([A-Za-z]{2,10}\\d{0,2})\\s+(${DATE_DMY})\\s*(?:-\\s*|\\s+to\\s+)(${DATE_DMY})`, "gi"), (m, bol, code, d1, d2) => {
    const c = code.toUpperCase();
    if (!codeMetaFor(c)) return m;
    return `${bol}${d1} - ${d2} ${c}`;
  });
  clean = clean.replace(new RegExp(`(^|\\n)\\s*([A-Za-z]{2,10}\\d{0,2})\\s+(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\s+de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?`, "gi"), (m, bol, code, d1, d2, mo, y) => {
    const c = code.toUpperCase();
    if (!codeMetaFor(c)) return m;
    return `${bol}${d1}-${d2} ${mo}${y ? ` ${y}` : ""} ${c}`;
  });
  let markers = findDateMarkers(clean);
  // Rangos con código ("06-Dec-26 to 11-Dec-26 LV", "28-Dec-26 to
  // 03-Jan-27 SBY 08:00-16:00"): se expanden a un bloque por día, con
  // el código (y las horas, si las trae) en cada día. Sin esto, el
  // rango entero desaparecía: sus marcadores se quitaban como si fuera
  // el encabezado del mes y ningún día se importaba (cazado en el
  // ciclo 9). El encabezado del mes ("01-Dec-26 to 31-Dec-26") no trae
  // código detrás, así que sigue quitándose como antes (ver abajo).
  // Primer código conocido en la cola de un rango ("... to 11-Dec-26 LV").
  // Se usa para distinguir un rango con código (se expande o se parsea
  // por días) del encabezado del mes (se quita). La cola puede traer la
  // fecha del día siguiente ("... to 11-Dec-26 15-Dec-26 XX"): ahí se
  // acaba el rango, el código de después ya no es de este rango.
  const firstCodeInTail = (tail) => {
    const tailTokens = String(tail || "").toUpperCase().split(/[\s,;\t]+/).filter(Boolean);
    for (const tok of tailTokens) {
      if (/^\d{1,2}[-/]/.test(tok) || MONTHS[tok] !== undefined || /^\d{4}[-/]/.test(tok)) break;
      const t = tok.replace(/[^A-Z0-9-]/g, "");
      if (codeMetaFor(t)) return t;
    }
    return null;
  };
  const extraBlocks = [];
  {
    // El separador del rango puede ser "to" o un guion ("06-Dec-26 -
    // 11-Dec-26 LV", como resume a veces la vista Print; el guion largo
    // de PDF ya se normalizó a "-" en la limpieza). Sin el guion, solo
    // el último día del rango se importaba y los demás se perdían en
    // silencio (cazado en el ciclo 10).
    const rangeRe2 = new RegExp(`(\\d{1,2}(?:[ \\-\\/]\\s*|\\.\\s*)?(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\.\\s*)?(?:\\d{4}|\\d{2})?)(?:\\s+to\\s+|\\s+-\\s+)(\\d{1,2}(?:[ \\-\\/]\\s*|\\.\\s*)?(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\.\\s*)?(?:\\d{4}|\\d{2})?)([^\\n]{0,80})`, "gi");
    let rm2;
    const toRemove = [];
    while ((rm2 = rangeRe2.exec(clean)) !== null) {
      const tail = rm2[3] || "";
      const codeTok = firstCodeInTail(tail);
      if (!codeTok) continue; // encabezado del mes: se quita como antes
      const sMarks = findDateMarkers(rm2[1]);
      const eMarks = findDateMarkers(rm2[2]);
      if (sMarks.length === 0 || eMarks.length === 0) continue;
      const s = sMarks[0], e = eMarks[0];
      const ctxYear = (markers.find((x) => x.year !== null) || {}).year;
      let sYear = s.year !== null ? s.year : (ctxYear ?? new Date().getUTCFullYear());
      let eYear = e.year !== null ? e.year : sYear;
      if (e.year === null && e.mo < s.mo) eYear = sYear + 1;
      const startDate = new Date(Date.UTC(sYear, s.mo, s.day));
      const endDate = new Date(Date.UTC(eYear, e.mo, e.day));
      const dayCount = Math.round((endDate - startDate) / 86400000) + 1;
      if (dayCount < 2 || dayCount > 62) continue;
      // Borrar el texto del rango para que no se cuele en el bloque del
      // día anterior (el "LV" del rango haría libre al día anterior).
      const rs = rm2.index, re2 = rm2.index + rm2[0].length;
      clean = clean.slice(0, rs) + " ".repeat(re2 - rs) + clean.slice(re2);
      toRemove.push([rs, re2]);
      const tailText = tail.trim().slice(0, 80);
      for (let d = 0; d < dayCount; d++) {
        const dt = new Date(startDate.getTime() + d * 86400000);
        const y = dt.getUTCFullYear(), mo = dt.getUTCMonth(), day = dt.getUTCDate();
        extraBlocks.push({ year: y, month: mo, day, text: `${dateKey(y, mo, day)} ${tailText}`.trim(), date: dateKey(y, mo, day) });
      }
    }
    // Rango corto "06 to 11 Dec 26 LV": los días 6..11 del mismo mes
    // (el mes y el año solo se escriben una vez, al final). Sin esto, el
    // rango entero desaparecía salvo el último día (cazado en el ciclo 10).
    const rangeShortRe = new RegExp(`(\\d{1,2})\\s+to\\s+(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:[ \\-\\/]|\\s+de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?([^\\n]{0,80})`, "gi");
    let rs2;
    while ((rs2 = rangeShortRe.exec(clean)) !== null) {
      const tail = rs2[5] || "";
      const codeTok = firstCodeInTail(tail);
      if (!codeTok) continue; // sin código no es un rango de duty: no se expande
      const endDay = +rs2[2];
      const endMo = MONTHS[rs2[3].toUpperCase().slice(0, 3)];
      const ctxYear2 = (markers.find((x) => x.year !== null) || {}).year;
      let endYear = rs2[4] ? +rs2[4] : (ctxYear2 ?? new Date().getUTCFullYear());
      if (rs2[4] && endYear < 100) endYear += 2000;
      let startDay = +rs2[1], startMo = endMo, startYear = endYear;
      if (endDay < startDay) { // cruza de mes: "28 to 02 Jan 27"
        startMo -= 1;
        if (startMo < 0) { startMo = 11; startYear -= 1; }
      }
      const startDate = new Date(Date.UTC(startYear, startMo, startDay));
      const endDate = new Date(Date.UTC(endYear, endMo, endDay));
      const dayCount = Math.round((endDate - startDate) / 86400000) + 1;
      if (dayCount < 2 || dayCount > 62) continue;
      const rs = rs2.index, re2 = rs2.index + rs2[0].length;
      clean = clean.slice(0, rs) + " ".repeat(re2 - rs) + clean.slice(re2);
      toRemove.push([rs, re2]);
      const tailText = tail.trim().slice(0, 80);
      for (let d = 0; d < dayCount; d++) {
        const dt = new Date(startDate.getTime() + d * 86400000);
        const y = dt.getUTCFullYear(), mo = dt.getUTCMonth(), day = dt.getUTCDate();
        extraBlocks.push({ year: y, month: mo, day, text: `${dateKey(y, mo, day)} ${tailText}`.trim(), date: dateKey(y, mo, day) });
      }
    }
    // Rango corto con el mes una sola vez y código detrás: "13-14 Dec LV",
    // "06-11 Dec 26 SBY 08:00-16:00" (como resume a veces la vista Print).
    // Sin esto, solo se importaba el último día del rango y los demás se
    // perdían en silencio (cazado en el ciclo 20: "13-14 Dec LV" solo
    // dejaba libre el 14). El marcador de findDateMarkers ya cubre el
    // rango entero con el primer día; aquí se expande a un bloque por
    // día y se borra el texto del rango, igual que los otros rangos.
    const rangeSharedRe = new RegExp(`(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:[ \\-\\/]|\\s+de\\s+)?(?:(\\d{2}|\\d{4})(?![\\d:]))?([^\\n]{0,80})`, "gi");
    let rs3;
    while ((rs3 = rangeSharedRe.exec(clean)) !== null) {
      const tail = rs3[5] || "";
      const codeTok = firstCodeInTail(tail);
      if (!codeTok) continue; // sin código es una cabecera de viaje: la deja el marcador de findDateMarkers
      const startDay = +rs3[1], endDay = +rs3[2];
      const mo = MONTHS[rs3[3].toUpperCase().slice(0, 3)];
      const ctxYear3 = (markers.find((x) => x.year !== null) || {}).year;
      let endYear = rs3[4] ? +rs3[4] : (ctxYear3 ?? new Date().getUTCFullYear());
      if (rs3[4] && endYear < 100) endYear += 2000;
      let startYear = endYear, startMo = mo;
      if (endDay < startDay) { // cruza de mes: "28-02 Jan 27"
        startMo -= 1;
        if (startMo < 0) { startMo = 11; startYear -= 1; }
      }
      const startDate = new Date(Date.UTC(startYear, startMo, startDay));
      const endDate = new Date(Date.UTC(endYear, mo, endDay));
      const dayCount = Math.round((endDate - startDate) / 86400000) + 1;
      if (dayCount < 2 || dayCount > 62) continue;
      const rs = rs3.index, re2 = rs3.index + rs3[0].length;
      clean = clean.slice(0, rs) + " ".repeat(re2 - rs) + clean.slice(re2);
      toRemove.push([rs, re2]);
      const tailText = tail.trim().slice(0, 80);
      for (let d = 0; d < dayCount; d++) {
        const dt = new Date(startDate.getTime() + d * 86400000);
        const y = dt.getUTCFullYear(), mo2 = dt.getUTCMonth(), day = dt.getUTCDate();
        extraBlocks.push({ year: y, month: mo2, day, text: `${dateKey(y, mo2, day)} ${tailText}`.trim(), date: dateKey(y, mo2, day) });
      }
    }
    for (const [s, e] of toRemove) markers = markers.filter((mk) => mk.index < s || mk.index >= e);
  }
  // Encabezado de rango ("01-Dec-26 to 31-Dec-26", también con guion
  // "01-Dec-26 - 31-Dec-26"): son los extremos del mes, no días reales.
  // Sin excluirlos, un pegado parcial los listaba como "sin asignación"
  // aunque el resto del mes no estuviera pegado (cazado en el ciclo 4:
  // el encabezado creaba el 01 y el 31 dic falsos; con guion, igual,
  // ciclo 10).
  const rangeRe = new RegExp(`(?:\\d{1,2}(?:[ \\-\\/]\\s*|\\.\\s*)?(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\.\\s*)?(?:\\d{4}|\\d{2})?)(?:\\s+to\\s+|\\s+-\\s+)(?:\\d{1,2}(?:[ \\-\\/]\\s*|\\.\\s*)?(?:${MONTH_NAME_RE})(?:[ \\-\\/]\\s*|\\.\\s*)?(?:\\d{4}|\\d{2})?)`, "gi");
  let rm;
  while ((rm = rangeRe.exec(clean)) !== null) {
    const s = rm.index, e = rm.index + rm[0].length;
    // Un rango con código ("... to 31-Mar-26 LV") NO es el encabezado
    // del mes: sus días se parsean (o se expanden) por su cuenta. Sin
    // esto, un rango de más de 62 días (que no se expande) perdía sus
    // dos marcadores aquí y el texto entero se rechazaba como si no
    // trajera fechas (cazado en el ciclo 9).
    const nl = clean.indexOf("\n", e);
    const tail = clean.slice(e, nl === -1 ? e + 80 : nl);
    if (firstCodeInTail(tail)) continue;
    markers = markers.filter((mk) => mk.index < s || mk.index >= e);
  }
  // Encabezado de rango con el mes una sola vez ("01-31 Dec 2026",
  // "01 to 31 Dec 2026"): son los extremos del mes, no días reales.
  // El regex de arriba exige el mes en los dos extremos, así que este
  // formato dejaba el día 31 como "sin asignación" fantasma (cazado en
  // el ciclo 20 al fijar la prueba: la sonda solo miraba los eventos).
  // Solo se quitan los marcadores si tras el rango no viene nada en la
  // línea: una cabecera de viaje con contenido ("Trip 6185 DXB-BCN
  // 13-14 Dec 2026 EK185...") conserva su marcador del primer día.
  // (El año va como \d{4}|\d{2} en ese orden: con \d{2} primero la
  // alternancia se quedaba con "20" de "2026" y la cola "26" parecía
  // contenido, así que no se quitaba nada.)
  const rangeSharedHeadRe = new RegExp(`(\\d{1,2})\\s*(?:-\\s*|\\s+to\\s+)(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:[ \\-\\/]\\s*(\\d{4}|\\d{2}))?`, "gi");
  let rsh;
  while ((rsh = rangeSharedHeadRe.exec(clean)) !== null) {
    const s = rsh.index, e = rsh.index + rsh[0].length;
    // Solo rangos de más de 7 días (el encabezado del mes): un rango
    // corto ("13-14 Dec 2026") ya lo cubre el marcador de
    // findDateMarkers con su primer día, y su bloque lo salta
    // isRangeHeader en parseRoster. Quitar sus marcadores aquí
    // dejaría huérfano el vuelo de una cabecera de viaje ("Trip 6185
    // DXB-BCN 13-14 Dec 2026\nEK185...").
    const sd = +rsh[1], ed = +rsh[2];
    let span = ed - sd + 1;
    if (span <= 0) span += 31; // cruza de mes ("28-02 Jan 27")
    if (span <= 7) continue;
    const nl = clean.indexOf("\n", e);
    const tail = clean.slice(e, nl === -1 ? e + 80 : nl);
    if (/[A-Za-z0-9]/.test(tail)) continue; // hay contenido: no es una cabecera sola
    markers = markers.filter((mk) => mk.index < s || mk.index >= e);
  }
  if (markers.length === 0) {
    // Fallback formato antiguo: "01 Mon", "13 Sun" ...
    const re = /(?:^|\n)\s*(0[1-9]|[12][0-9]|3[01])\s+(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/gi;
    let m;
    while ((m = re.exec(clean)) !== null) {
      markers.push({ index: m.index, end: m.index + m[0].length, day: +m[1], mo: null, year: null, raw: m[0] });
    }
  }
  if (markers.length === 0 && extraBlocks.length === 0) return { blocks: [], noDates: true };
  // El texto era solo un rango con código ("06-Dec-26 to 11-Dec-26 LV"):
  // no quedan marcadores, pero los bloques expandidos sí existen.
  if (markers.length === 0) return { blocks: extraBlocks, noDates: false };

  // Contexto año/mes: primer marcador con año/mes explícito; si el texto
  // no trae año, el mes por defecto que elige la usuaria en la interfaz
  // (cazado en el ciclo 6: el formato antiguo "01 Mon" no trae mes ni
  // año y antes se le ponía el mes ACTUAL en silencio, así que pegar un
  // roster de enero estando en diciembre creaba diciembre); si no hay
  // mes por defecto, hoy.
  const now = new Date();
  let runYear = Number.isInteger(effOpts.defaultYear) ? effOpts.defaultYear : now.getUTCFullYear();
  let runMonth = Number.isInteger(effOpts.defaultMonth) && effOpts.defaultMonth >= 0 && effOpts.defaultMonth <= 11 ? effOpts.defaultMonth : now.getUTCMonth();
  const firstFull = markers.find((x) => x.year !== null);
  if (firstFull) { runYear = firstFull.year; runMonth = firstFull.mo; }
  // OJO: aquí NO se pone runMonth = markers[0].mo (como hacía antes el
  // código): el bucle de abajo ya asigna runMonth en cada marcador con
  // mes, y si se preajustara a enero antes de empezar, la comprobación
  // del cambio de año ("runMonth === 11 && mk.mo === 0") nunca se
  // dispararía y un "01-Jan" sin año caería en 2026 en vez de en 2027
  // (cazado en el ciclo 16: "01/01 EK188..." salía 2026-01-01).

  let prevDay = 0;
  const blocks = markers.map((mk, i) => {
    if (mk.mo !== null) {
      // Cambio de año al cruzar diciembre -> enero sin año explícito:
      // solo se sube de año cuando el mes retrocede de 11 a 0.
      if (mk.year === null && runMonth === 11 && mk.mo === 0) runYear += 1;
      runMonth = mk.mo;
    }
    if (mk.year !== null) runYear = mk.year;
    if (mk.mo === null) {
      if (prevDay > 0 && mk.day < prevDay) {
        runMonth += 1;
        if (runMonth > 11) { runMonth = 0; runYear += 1; }
      }
    }
    prevDay = mk.day;
    const start = mk.index;
    const end = i + 1 < markers.length ? markers[i + 1].index : clean.length;
    // Fecha imposible ("31-Apr-26", "29-Feb-27"): se marca aquí y
    // parseRoster la deja como no interpretada, en vez de dejar que
    // Date.UTC la ruede al mes siguiente.
    const invalidDate = mk.day > daysInMonth(runYear, runMonth);
    return { year: runYear, month: runMonth, day: mk.day, text: clean.slice(start, end).trim(), date: dateKey(runYear, runMonth, mk.day), invalidDate, invalidReason: invalidDate ? `Fecha ${mk.day}-${MONTH_NAMES[runMonth]}-${runYear} no existe en el calendario (ese mes tiene ${daysInMonth(runYear, runMonth)} días).` : null };
  });
  // Fusionar fechas duplicadas (por fecha, no solo adyacentes): el
  // encabezado "01-Dec-26 to 31-Dec-26" crea marcadores para 01 y 31 dic
  // que luego vuelven a aparecer como filas reales del roster. Sin
  // fusionar, el 31 dic saldría dos veces (una vacía y una con el vuelo).
  const byDate = new Map();
  for (const b of blocks) {
    if (byDate.has(b.date)) {
      const prev = byDate.get(b.date);
      prev.text = `${prev.text}\n${b.text}`.trim();
      // Si una de las dos mitades trae una fecha imposible, el día
      // entero es imposible: no se importa nada de ese día.
      if (b.invalidDate) { prev.invalidDate = true; prev.invalidReason = b.invalidReason; }
    } else byDate.set(b.date, { ...b });
  }
  // Bloques de los rangos con código ("06-Dec-26 to 11-Dec-26 LV"):
  // un bloque por día, salvo que ese día ya tenga su propia fila real
  // en el pegado (entonces manda la fila, no el rango).
  const finalBlocks = [...byDate.values()];
  const have = new Set(finalBlocks.map((b) => b.date));
  for (const eb of extraBlocks) {
    if (!have.has(eb.date)) { finalBlocks.push(eb); have.add(eb.date); }
  }
  finalBlocks.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Texto antes del primer marcador de fecha (cazado en el ciclo 11):
  // en un pegado con las columnas reordenadas ("185 DXB 08:15 BCN 12:50
  // 13-Dec-26") el vuelo viene ANTES de su fecha y se perdía en silencio
  // porque ningún bloque lo contenía. Si ese texto trae pinta de vuelo
  // (aeropuerto + hora) o un código conocido, pertenece al primer día y
  // se le añade; si es solo cabecera ("My Roster", "Staff No. ..."), se
  // ignora como antes, para que "MY" no se marque como código desconocido.
  if (markers.length > 0 && finalBlocks.length > 0) {
    const leadRaw = clean.slice(0, markers[0].index).trim();
    const lead = leadRaw.split("\n").filter((ln) => !/my roster|staff no\.?|emirates|groupworld|crew portal/i.test(ln)).join("\n").trim();
    if (lead) {
      const leadUp = lead.toUpperCase();
      const hasFlightLike = /\b[A-Z]{3}\b/.test(leadUp) && /\d{1,2}[:.]\d{2}/.test(lead);
      // Un texto con pinta de vuelo sin horas en el propio lead ("Your
      // flight EK185 from Dubai to Barcelona departs 13 December 2026
      // at 08:15..."): las horas están DESPUÉS de la fecha, así que el
      // lead solo no parecía un vuelo y se descartaba; el día quedaba
      // como "sin asignación" en silencio (cazado en el ciclo 12). Con
      // número EK o la palabra FLIGHT/VUELO, el lead se añade al primer
      // día y la red de seguridad lo marca (la ruta por nombre de ciudad
      // no se inventa). La cabecera de la tabla ("... Departure Flight
      // No. Station Time ...") también trae FLIGHT: se excluye por
      // "STATION" y "FLIGHT NO".
      const isTableHeader = /\bSTATION\b/.test(leadUp) || /\bFLIGHT\s+NO\b/.test(leadUp);
      // Las etiquetas de vuelo (STD/STA/ETD/ETA/REPORT) antes de la
      // fecha también son señal de vuelo: "STD 13 Dec 2026, 08:15" se
      // perdía en silencio y el día caía como "sin asignación" aunque
      // trae una hora de salida (cazado en el ciclo 23). La cabecera
      // de la tabla no trae estas etiquetas, así que no se cuela.
      const hasFlightWords = !isTableHeader && (/\bEK\s*\d{1,4}\b/.test(leadUp) || /\b(FLIGHT|VUELO)\b/.test(leadUp) || /\b(STD|STA|ETD|ETA|REPORT)\b/.test(leadUp));
      const hasKnownCode = leadUp.split(/[\s,;\t]+/).some((tok) => codeMetaFor(tok.replace(/[^A-Z0-9-]/g, "")));
      // Un report suelto antes de la fecha ("06:45 13-Dec-26 EK185..."):
      // el lead solo trae la hora y se descartaba, así que el evento
      // empezaba en la salida y el report se perdía en silencio (cazado
      // en el ciclo 15). Si el lead trae una hora y el primer día trae
      // un vuelo EK, el lead pertenece a ese día: repFromBeforeFlight
      // aplica su ventana de 30 min–4 h, así que una hora que no sea el
      // report no se cuela.
      const hasReportLike = /\d{1,2}[:.]\d{2}/.test(lead) && /EK\s*\d{1,4}/.test((blocks[0]?.text || "").toUpperCase());
      if (hasFlightLike || hasFlightWords || hasKnownCode || hasReportLike) {
        const first = finalBlocks.find((b) => b.date === blocks[0].date) || finalBlocks[0];
        first.text = `${lead}\n${first.text}`.trim();
      }
    }
  }
  return { blocks: finalBlocks, noDates: false };
}

// Devuelve TODOS los vuelos incompletos de un bloque (número, origen,
// hora de salida y destino, sin hora de llegada después). El lookahead
// negativo descarta los tramos completos, que sí traen la llegada.
// Se usa tanto si el bloque no tiene vuelos completos como si conviven
// completos e incompletos en el mismo día (turnaround).
function findIncompleteFlights(upper, chunk) {
  const out = [];
  const seen = new Set();
  // El destino debe ser una palabra completa ((?![A-Z])) y el número no
  // puede ser parte de una hora: "08:15 BCN 12:50 DURATION 07:35" creaba
  // un vuelo fantasma "EK15 BCN → DUR" (Durban existe) con el "15" de
  // las 08:15 y el "DUR" de DURATION (cazado en el ciclo 4).
  const re = /(?:EK[-\s]*)?(\d{1,4}[A-Z]?)(?:\s+\(?(?:[AB]?\d{3}-\d{3,4}[A-Z]{0,2}|[AB]\d{2,3}[A-Z]?|\d{2,3}[A-Z])\)?)?\s+([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)\s+(?:-\s*)?([A-Z]{3})(?![A-Z])(?!\s+\d{1,2}[:.]\d{2})/g;
  let m;
  while ((m = re.exec(upper)) !== null) {
    const prev = upper[m.index - 1] || "";
    if (/[\d:\-]/.test(prev)) continue; // el número es parte de una hora, de un avión ("A350-1000") o de un número mayor
    // Año pelado como número de vuelo (ciclo 23): "2026 DXB 08:15 BCN"
    // no es un EK2026 incompleto.
    if (!/^EK/i.test(m[0]) && /^(19|20)\d\d[A-Z]?$/.test(m[1])) continue;
    const rawNum = m[1];
    const num = String(+rawNum.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(rawNum) ? rawNum.slice(-1) : "");
    const origin = m[2], depS = m[3], dest = m[4];
    if (!AIRPORTS[origin] || !AIRPORTS[dest]) continue; // aeropuerto desconocido: lo gestiona extractFlights
    const key = `${num}-${origin}-${dest}-${depS}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ num, origin, depS, dest, line: lineAround(chunk, m.index) });
  }
  // Ruta con guion sin llegada: "185 DXB-BCN 08:15" (sin "12:50" detrás).
  // También con avión entre el número y la ruta. La hora va DETRÁS del
  // destino, así que no se sabe si es la salida o la llegada (en
  // "DXB-BCN 12:50" la 12:50 es la llegada del EK185 real, y en
  // "DXB-BCN 08:15" sería la salida): se marca con singleTime y el
  // aviso dice "solo trae una hora", sin afirmar que es la salida
  // (cazado en el ciclo 27: antes se decía "falta la hora de llegada
  // (salida 12:50 DXB)" y la usuaria iba a buscar una llegada que ya
  // tenía). El vuelo NO se importa en ningún caso.
  const reH = /(?:EK[-\s]*)?(\d{1,4}[A-Z]?)(?:\s+\(?(?:[AB]?\d{3}-\d{3,4}[A-Z]{0,2}|[AB]\d{2,3}[A-Z]?|\d{2,3}[A-Z])\)?)?\s+([A-Z]{3})\s*-\s*([A-Z]{3})\s+(\d{1,2}[:.]\d{2}(?::\d{2})?)(?!\s*-\s*\d{1,2}[:.]\d{2})/g;
  while ((m = reH.exec(upper)) !== null) {
    const prev = upper[m.index - 1] || "";
    if (/[\d:\-]/.test(prev)) continue;
    // Año pelado como número de vuelo (ciclo 23).
    if (!/^EK/i.test(m[0]) && /^(19|20)\d\d[A-Z]?$/.test(m[1])) continue;
    const rawNum = m[1];
    const num = String(+rawNum.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(rawNum) ? rawNum.slice(-1) : "");
    const origin = m[2], dest = m[3], depS = m[4];
    if (!AIRPORTS[origin] || !AIRPORTS[dest]) continue;
    const key = `${num}-${origin}-${dest}-${depS}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ num, origin, depS, dest, singleTime: true, line: lineAround(chunk, m.index) });
  }
  return out;
}

// La línea de texto que contiene la posición `index` (para mostrar en
// "sin interpretar" solo esa línea, no todo el bloque del día).
function lineAround(text, index) {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  let end = text.indexOf("\n", index);
  if (end === -1) end = text.length;
  return text.slice(start, end).trim().slice(0, 160);
}

// ---------- Parser principal ----------
export function parseRoster(rawText, opts = {}) {
  const includeLayovers = opts.includeLayovers !== false;
  const events = [];
  const unparsed = [];   // líneas que NO se pudieron interpretar (nunca se inventan)
  const warnings = [];   // cosas que se interpretaron pero hay que revisar
  const unassignedDays = [];
  const cancelled = [];  // vuelos cancelados según el roster: NO se
  // importan, no bloquean el resto del mes y no se listan como "sin
  // asignación" (ciclo 16: se importaban como vuelos normales).
  const unknownAirports = new Set();

  const { blocks, noDates } = splitDayBlocks(rawText, opts);
  if (noDates || blocks.length === 0) {
    return { events, unparsed: [{ line: rawText.slice(0, 200), reason: "No se encontró ninguna fecha en el texto. Copia la vista Print/email completa, con las fechas de cada día." }], warnings, unassignedDays, cancelled, unknownAirports: [] };
  }

  const seenFlights = new Set();

  for (const block of blocks) {
    const chunk = block.text;
    const upper = chunk.toUpperCase();

    // Fecha imposible ("31-Apr-26", "29-Feb-27"): Date.UTC la rodaba en
    // silencio al mes siguiente y creaba un evento en un día que no
    // existe (cazado en el ciclo 9). Ahora el día queda como no
    // interpretado, con el motivo, y no se importa nada de él.
    if (block.invalidDate) {
      unparsed.push({ line: chunk.slice(0, 160), reason: `${block.invalidReason || `Fecha ${block.date} no existe en el calendario.`} Revisa la fecha en el roster oficial: el día no se importa para no crear un evento en un día equivocado.` });
      continue;
    }

    // --- 1. Vuelos del día ---
    // Si la extracción deja avisos (aeropuerto desconocido, llegada que no
    // cuadra...), el día tuvo contenido de vuelo: no es "sin asignación"
    // aunque no haya ningún evento. Sin esto, un vuelo a un aeropuerto no
    // tabulado quedaba además listado como día sin asignar (ciclo 4: SVO).
    const unparsedBeforeFlights = unparsed.length;
    const cancelledBefore = cancelled.length;
    const flights = extractFlights(block, chunk, upper, { unparsed, unknownAirports, warnings, cancelled });
    for (const f of flights) {
      const key = `${f.flightNum}-${f.origin}-${f.destination}-${fmtUTC(f.depUTC)}`;
      if (seenFlights.has(key)) continue;
      seenFlights.add(key);
      events.push(f.event);
    }

    // --- 1b. Vuelos incompletos: sale el número, origen, hora y destino,
    // pero NO la hora de llegada (p. ej. EK538 DXB 22:50 AMD). No se
    // inventa la llegada y el día NO se marca como "sin asignación":
    // es un día de vuelo que hay que completar desde la página Trip.
    // OJO: un mismo día puede traer VARIOS tramos (turnaround 566/567 en
    // la misma fila de la vista Print), y un tramo completo puede convivir
    // con otro incompleto. Por eso se buscan TODOS los incompletos del
    // bloque, uno por uno, y no solo el primero: si no, el segundo tramo
    // desaparecía de la vista previa sin avisar.
    const incomplete = findIncompleteFlights(upper, chunk);
    for (const inc of incomplete) {
      if (inc.singleTime) {
        // Una sola hora tras la ruta ("EK185 DXB-BCN 12:50"): no se sabe
        // si es la salida o la llegada, así que el aviso no afirma
        // ninguna de las dos (ver findIncompleteFlights, ciclo 27).
        unparsed.push({ line: inc.line, reason: `Vuelo EK${inc.num} ${inc.origin} → ${inc.dest} el ${block.date}: solo trae una hora (${inc.depS} ${inc.dest}). No se inventa la otra: complétala desde la página Trip del viaje.` });
      } else {
        unparsed.push({ line: inc.line, reason: `Vuelo EK${inc.num} ${inc.origin} → ${inc.dest} el ${block.date}: falta la hora de llegada (salida ${inc.depS} ${inc.origin}). No se inventa: complétala desde la página Trip del viaje.` });
      }
    }
    if (flights.length > 0 || incomplete.length > 0 || unparsed.length > unparsedBeforeFlights || cancelled.length > cancelledBefore) continue;

    // --- 2. Códigos de duty (XX, LV, AJA1, SBY...) ---
    const code = findCode(upper);
    if (code) {
      const meta = codeMetaFor(code);
      if (meta) {
        if (meta.category === "unassigned") {
          unassignedDays.push({ date: block.date, code, title: meta.title });
          continue;
        }
        if (meta.isAllDay || meta.category === "off") {
          events.push(makeAllDay(block, meta));
          continue;
        }
        // Con horas en el texto -> evento con horas en Dubái.
        const range = findTimeRange(chunk);
        if (range) {
          // Cazado en el ciclo 6: un standby con rango explícito
          // ("S12 08:00-16:00") salía como "Standby desde las 12:00"
          // aunque el evento fuera de 08:00 a 16:00: el título del
          // código trae una hora que el rango explícito desmiente. Con
          // rango, el título es genérico y las horas son las del texto.
          const titleOverride = meta.category === "standby" ? "Reserva standby" : null;
          events.push(makeTimedDuty(block, meta, range, titleOverride));
          continue;
        }
        // Dos horas sueltas tras el código ("CBT 08:00 12:00", como
        // puede reordenar las columnas una extracción de PDF): el rango
        // con guion no existe, pero las dos horas son el inicio y el fin
        // sin ambigüedad. Solo con exactamente dos horas con dos puntos
        // en el día; con más, no se adivina cuál es cuál (ciclo 12).
        const twoTimes = [...chunk.matchAll(/(\d{1,2}[:.]\d{2}(?::\d{2})?)/g)].map((x) => parseHHMM(x[1])).filter(Boolean);
        if (twoTimes.length === 2) {
          const titleOverride = meta.category === "standby" ? "Reserva standby" : null;
          events.push(makeTimedDuty(block, meta, { start: twoTimes[0], end: twoTimes[1] }, titleOverride));
          continue;
        }
        // Standby con hora de inicio en el código (S17, SQA0030...):
        // evento de día completo con la hora en el título/descripción,
        // nunca una hora de fin inventada.
        const startInCode = startHourFromCode(code);
        if (startInCode) {
          events.push(makeAllDay(block, meta, `Standby desde las ${startInCode}. Confirma la hora de fin en el roster oficial.`));
          continue;
        }
        // Standby genérico sin horas (SBY, SBY12, Reserve, RSV, STBY,
        // Standby): igual que un S17 sin horas (ciclo 1), es un día
        // completo de reserva, sin hora de fin inventada. Sin esto,
        // "13-Dec-26 SBY" quedaba como no interpretado aunque el día sí
        // es un standby (cazado en el ciclo 21). Solo los códigos de
        // reserva genérica: un SL21 (standby de alta calidad, ciclo 9)
        // o un SO21 sin horas siguen sin interpretarse, porque sus
        // dígitos no son una hora de inicio y no se sabe ni cuándo
        // empiezan. Las formaciones sin horas (AJA1, C511) igual.
        if (/^(SBY|ASBY|ESBY|HSBY)(-\d+|\d+)?$/.test(code) || /^(RESERVE|RSV|STBY|STANDBY)$/.test(code)) {
          events.push(makeAllDay(block, meta, "Reserva standby. Sin horas en el texto: confirma las horas en el roster oficial."));
          continue;
        }
        unparsed.push({ line: chunk.slice(0, 160), reason: `El código ${code} (${meta.title}) no trae horas en el texto. No se inventan horas: revisa el día ${block.date} en el roster.` });
        continue;
      }
    }

    // --- 3. Día en blanco o sin código: SIN ASIGNACIÓN, nunca libre ---
    // Pero si el día trae un rango de horas o un código que la app no
    // conoce, NO es un día en blanco: es un duty que no sabemos leer.
    // Cazado en el ciclo 3: "ZQ7 08:00-16:00" se tragaba como "sin
    // asignación" sin avisar. Ahora queda como no interpretado, con el
    // motivo, para que la usuaria lo revise en el roster.
    const unknownCode = unknownCodeToken(upper);
    // El motivo "parece un vuelo" va ANTES que el de código desconocido:
    // un correo en prosa ("Your flight EK185 from Dubai to Barcelona
    // departs ...") se marcaba como "código YOUR no reconocido", que no
    // dice nada; lo que hay que decir es que parece un vuelo (ciclo 12).
    const rangeHere = findTimeRange(chunk);
    // Red de seguridad: una línea con pinta de vuelo (aeropuerto conocido
    // + dos horas) que no se pudo leer no debe caer en "sin asignación"
    // en silencio (cazado en el ciclo 10: "185 DXB 08:15 Barcelona 12:50"
    // — destino con el nombre de la ciudad en vez del código IATA —
    // desaparecía y el día quedaba como sin asignación, sin ningún aviso).
    // Se marca como no interpretado, con el motivo, para revisarlo.
    // (No se añaden nombres de ciudad como destinos: "London" puede ser
    // LHR, LGW o STN y "New York" JFK o EWR, y elegir mal movería la
    // hora del vuelo. Mejor avisar que adivinar.)
    // Sin tildes: "Dubái" contiene "DUB" (Dublín) si se busca con
    // \b ASCII, porque la Á es un carácter no-palabra y crea un límite
    // de palabra falso (ciclo 22: el aviso decía "aeropuerto DUB" para
    // un vuelo Dubái-Barcelona). Con el texto sin tildes, "DUBAI" son
    // 5 letras y no casa como código de 3.
    const upperPlain = upper.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const airportHere = [...upperPlain.matchAll(/\b([A-Z]{3})\b/g)].find((x) => AIRPORTS[x[1]]);
    // Horas con dos puntos ("08:15") y horas peladas de 4 cifras ("0815",
    // como en "0815h"): sin estas últimas, "185 DXB 0815h BCN 1250h"
    // caía en "sin asignación" en silencio (cazado en el ciclo 10). El
    // año del roster ("2026") también son 4 cifras, así que no se cuenta
    // como hora: si no, cualquier día con el año escrito entero y una
    // sola hora más se marcaría como vuelo.
    const colonTimes = [...chunk.matchAll(/(\d{1,2}[:.]\d{2}(?::\d{2})?)/g)].length;
    const bareTimes = [...chunk.matchAll(/(?<![\d:])(\d{4})(?![\d:])/g)]
      .map((x) => x[1])
      .filter((t) => +t.slice(0, 2) <= 23 && +t.slice(2) <= 59 && +t !== block.year).length;
    const timesHere = colonTimes + bareTimes;
    if (airportHere && timesHere >= 2) {
      unparsed.push({ line: chunk.slice(0, 160), reason: `Día ${block.date}: parece un vuelo (aeropuerto ${airportHere[1]} y horas en el texto) pero no se pudo leer la ruta. Puede que el destino venga con el nombre de la ciudad en vez del código IATA, o que falte el número de vuelo. Revisa el día en el roster oficial.` });
      continue;
    }
    // Red de seguridad 2: un día con pinta de vuelo (número EK, o las
    // palabras FLIGHT/VUELO, o etiquetas Departure/Arrival con horas)
    // que no se pudo leer NO es un día sin asignar: es un vuelo que hay
    // que revisar. Cazado en el ciclo 12: el texto de un correo ("Your
    // flight EK185 from Dubai to Barcelona departs 13 December 2026 at
    // 08:15 and arrives at 12:50") caía en "sin asignación" en silencio
    // porque el destino viene con el nombre de la ciudad, no con el
    // código IATA — y los nombres de ciudad no se interpretan a propósito
    // (Londres puede ser LHR, LGW o STN). Mejor avisar que adivinar.
    // (La cabecera de la vista Print trae las palabras Departure y
    // Arrival, pero sin horas en la propia cabecera: no dispara esto.)
    // STD/STA/ETD/ETA y REPORT también son etiquetas de vuelo: una
    // línea con solo "STD 13 Dec 2026, 08:15" o "Report 06:45" caía
    // en "sin asignación" en silencio aunque el día trae una hora de
    // salida o de presentarse (cazado en el ciclo 23). Mejor avisar
    // que dejar el día como disponible.
    const flightLike =
      /\bEK\s*\d{1,4}/.test(upper) ||
      (/\b(FLIGHT|VUELO)\b/.test(upper) && timesHere >= 1) ||
      (/\b(?:DEP(?:ARTURE)?|ARR(?:IVAL)?|STD|STA|ETD|ETA|REPORT|SALIDA|LLEGADA)\b/.test(upper) && timesHere >= 1);
    if (flightLike) {
      unparsed.push({ line: chunk.slice(0, 160), reason: `Día ${block.date}: parece un vuelo (número de vuelo o etiquetas de salida/llegada/report en el texto) pero no se pudo leer la ruta ni las horas. Puede que el destino venga con el nombre de la ciudad en vez del código IATA. Revisa el día en el roster oficial: no se importa como libre ni se inventa la ruta.` });
      continue;
    }
    // Solo información del hotel (página Trip: "14-Dec-26 Hotel Melia
    // Sky Barcelona" en su propio día): no es un duty, ni un día libre,
    // ni "sin asignación": es texto informativo de un viaje. Sin esto,
    // el día se marcaba como código "HOTEL" no reconocido y asustaba a
    // la usuaria (cazado en el ciclo 15). Solo se salta si no trae rango
    // de horas: un hotel con horas detrás sí se revisa como duty.
    // Limitación conocida: si la línea del hotel trajera además un código
    // desconocido sin horas, también se saltaría; en la página Trip el
    // hotel va en su propia línea, sin códigos.
    if (unknownCode && /^(HOTEL|ACCOMMODATION|ALOJAMIENTO|MOTEL)$/.test(unknownCode) && !rangeHere) {
      continue;
    }
    if (unknownCode || rangeHere) {
      unparsed.push({ line: chunk.slice(0, 160), reason: `Día ${block.date}: código ${unknownCode ? `"${unknownCode}" ` : ""}no reconocido por RosterCal${rangeHere ? ` (horas ${hhmm(rangeHere.start.h, rangeHere.start.mi)}–${hhmm(rangeHere.end.h, rangeHere.end.mi)})` : ""}. No se importa como libre ni se inventan horas: revisa el día en el roster oficial.` });
      continue;
    }
    // Cabecera de viaje o de mes sin contenido ("Trip 6185 DXB-BCN
    // 13-14 Dec 2026" sola, o "01-31 Dec 2026"): no es un día sin
    // asignar, es solo la cabecera. Sin esto, el primer día del rango
    // se listaba como "sin asignación" y asustaba (cazado en el ciclo
    // 20). Un día en blanco de verdad ("15-Dec-26" solo) no trae rango
    // y sigue listándose como sin asignación, como antes.
    const isRangeHeader = new RegExp(`\\d{1,2}\\s*-\\s*\\d{1,2}\\s+(?:${MONTH_NAME_RE})`, "i").test(chunk);
    if (isRangeHeader) continue;
    unassignedDays.push({ date: block.date, code: "", title: "Sin asignación" });
  }

  events.sort((a, b) => (a.startUtc?.getTime() || 0) - (b.startUtc?.getTime() || 0));

  if (includeLayovers) addLayovers(events, warnings);

  // Un día "sin asignación" que cae dentro de un layover generado no es
  // un día sin asignar: es un día de descanso en la escala. Se quita de
  // la lista para no asustar a la usuaria (ej. 01-dic, en LAX entre el
  // EK215 y el EK216). Los días de escala de un viaje incompleto
  // (sin llegada verificada) sí se quedan, porque no se puede saber.
  const layovers = events.filter((e) => e.kind === "layover" || e.kind === "turnaround");
  if (layovers.length > 0) {
    const covered = new Set();
    for (const lay of layovers) {
      let cur = new Date(Date.UTC(lay.startUtc.getUTCFullYear(), lay.startUtc.getUTCMonth(), lay.startUtc.getUTCDate()));
      const end = new Date(Date.UTC(lay.endUtc.getUTCFullYear(), lay.endUtc.getUTCMonth(), lay.endUtc.getUTCDate()));
      while (cur <= end) {
        covered.add(cur.toISOString().slice(0, 10));
        cur = new Date(cur.getTime() + 86400000);
      }
    }
    const filtered = unassignedDays.filter((d) => !covered.has(d.date));
    unassignedDays.length = 0;
    unassignedDays.push(...filtered);
  }

  events.sort((a, b) => (a.startUtc?.getTime() || 0) - (b.startUtc?.getTime() || 0));
  assignIds(events);

  return { events, unparsed, warnings, unassignedDays, cancelled, unknownAirports: [...unknownAirports] };
}

function findCode(upper) {
  // Buscar un código conocido en los primeros tokens, ignorando fechas,
  // horas, aeropuertos y días de semana. Se miran 12 tokens (antes 8):
  // un encabezado largo ("Date Type Rep. time Departure...") empujaba el
  // código fuera de la ventana y el día caía como "sin asignación".
  const tokens = upper.split(/[\s,;\t]+/).filter(Boolean);
  for (let i = 0; i < tokens.length && i < 16; i++) {
    const tok = tokens[i];
    const t = tok.replace(/[^A-Z0-9-]/g, "");
    if (!t || WEEKDAYS.has(t) || MONTHS[t] !== undefined) continue;
    // Un número suelto de 3 cifras ("382", como el nº de viaje) no es
    // un código: sin esto, el patrón ^38\d de codeMetaFor lo leía como
    // formación y el día quedaba como no interpretado (cazado en el
    // ciclo 15). Ningún código real es solo 3 dígitos.
    if (/^\d{1,2}$/.test(t) || /^\d{3}$/.test(t) || /^\d{4}$/.test(t) || /^\d{2}:\d{2}$/.test(t)) continue;
    // Un código conocido gana al aeropuerto: "MED" es Medina en la tabla
    // de aeropuertos, pero también el código de cita médica. Sin esta
    // guarda, "MED 09:00-10:00" se saltaba como aeropuerto y el día
    // quedaba como no interpretado sin nombre de código (cazado en el
    // ciclo 12). Solo afecta a códigos que existen en event_codes.js;
    // en un día con vuelo, findCode ni siquiera se ejecuta.
    if (/^[A-Z]{3}$/.test(t) && AIRPORTS[t] && !codeMetaFor(t)) continue; // es un aeropuerto
    // Códigos de formación partidos por un espacio: "AJA 1", "AYA 2"
    // (como puede partirlos una extracción de PDF). Sin esto, "AJA"
    // quedaba como código no reconocido y el día se perdía aunque
    // trajera las horas (cazado en el ciclo 15). La unión se prueba
    // ANTES de aceptar el token solo, igual que con SQA/S/SO/SL.
    if ((t === "AJA" || t === "AYA") && i + 1 < tokens.length && /^\d$/.test(tokens[i + 1])) {
      const joined = t + tokens[i + 1];
      if (codeMetaFor(joined)) return joined;
    }
    // Códigos partidos por un espacio: "SQA 0030", "S 17", "SO 21",
    // "SL 21" (como pega a veces la vista Print). Sin esto, el día
    // caía como "sin asignación" en silencio (cazado en el ciclo 9).
    // La unión se prueba ANTES de aceptar el token solo: "SL" solo es
    // baja por enfermedad, pero "SL 21" es el SL21 partido (standby).
    // Sin este orden, al añadir "SL" a la tabla el "SL 21" se leía como
    // baja y el standby se perdía (cazado en el ciclo 14).
    if ((t === "SQA" || t === "S" || t === "SO" || t === "SL") && i + 1 < tokens.length) {
      // El token siguiente debe ser solo dígitos ("21", "0030"): "SL
      // 08:00" no es un SL0800, es una baja con una hora suelta. Antes
      // se quitaban los dos puntos y "08:00" colaba como "0800".
      const nx = tokens[i + 1];
      if (/^\d{2,4}$/.test(nx)) {
        const joined = t + nx;
        if (codeMetaFor(joined)) return joined;
      }
    }
    // "DUTY END" es la cabecera de la vista Print, no un duty: sin
    // esta guarda, un mes cuya primera fila fuera un día libre con la
    // cabecera pegada encima se leería como DUTY sin horas (ciclo 22).
    if (t === "DUTY") {
      const nx = (tokens[i + 1] || "").replace(/[^A-Z0-9-]/g, "");
      if (nx === "END") continue;
    }
    if (codeMetaFor(t)) return t;
    // Códigos con guion como AS-I, DG-I
    if (/^[A-Z]{2}-[A-Z]$/.test(t) && codeMetaFor(t)) return t;
  }
  return null;
}

function findTimeRange(chunk) {
  // Acepta "06:45-15:30" y también "0600-1800" (sin dos puntos, como
  // pega a veces la vista Print). Cazado en el ciclo 3: SBY 0600-1800
  // quedaba como no interpretado porque el regex exigía los dos puntos.
  const m = chunk.match(/(\d{1,2}[:.]\d{2}|\d{3,4})\s*[-–—]\s*(\d{1,2}[:.]\d{2}|\d{3,4})/);
  if (!m) return null;
  const a = parseHHMM(m[1]), b = parseHHMM(m[2]);
  if (!a || !b) return null;
  return { start: a, end: b };
}

// Token con pinta de código de duty que la app no conoce (p. ej. ZQ7,
// C511 sin registrar). No es un día de semana, ni un mes, ni un
// aeropuerto, ni una fecha, ni una hora, ni un código conocido.
// Palabras que aparecen en el roster pero NO son códigos de duty
// (cabeceras de la tabla, texto del portal): que no se marquen como
// código desconocido. Sin esta lista, un encabezado pegado con el día
// ("Date Type Rep time ...") se marcaría como no interpretado.
// Y un código de solo letras que la app no conoce (MAT, LO, MED, SB):
// antes se tragaba como "sin asignación" en silencio y una tripulante
// podía creer que estaba disponible en un día de duty (cazado en el
// ciclo 9). Ahora queda como no interpretado, con el motivo.
const NON_CODE_WORDS = new Set(["AM", "PM", "TO", "AT", "IN", "ON", "BY", "OF", "FOR", "AND", "THE", "NO", "DAY", "DATE", "TYPE", "REP", "TIME", "DUR", "DUTY", "END", "GATE", "EGATE", "BUS", "TIMINGS", "CREW", "TRIP", "FROM", "UNTIL", "NEXT", "VIEW", "OPEN", "CLOSE", "ART", "CLASS", "FIRST"]);
function unknownCodeToken(upper) {
  const tokens = upper.split(/[\s,;\t]+/).filter(Boolean);
  for (const tok of tokens.slice(0, 16)) {
    const t = tok.replace(/[^A-Z0-9-]/g, "");
    if (!t || WEEKDAYS.has(t) || MONTHS[t] !== undefined) continue;
    if (/^\d{1,2}$/.test(t) || /^\d{4}$/.test(t) || /^\d{2}:\d{2}$/.test(t)) continue;
    if (/^[A-Z]{3}$/.test(t) && AIRPORTS[t] && !codeMetaFor(t)) continue;
    if (codeMetaFor(t)) continue;
    // Un número de vuelo (EK185) no es un código de duty: sin esto, un
    // día en blanco al que le cuelga el número de vuelo del día siguiente
    // (por el orden de columnas de un pegado) se marcaba como no
    // interpretado con el código "EK185" (cazado en el ciclo 12).
    if (/^EK\d{1,4}[A-Z]?$/.test(t)) continue;
    if (/^[A-Z]{2,5}$/.test(t) && /[A-Z]/.test(t) && /\d/.test(t)) return t;
    if (/^[A-Z]{2}\d[A-Z0-9]{0,3}$/.test(t)) return t;
    if (/^[A-Z]{2,5}$/.test(t) && !NON_CODE_WORDS.has(t)) return t;
  }
  return null;
}

function startHourFromCode(code) {
  let m = code.match(/^SQA(\d{2})(\d{2})$/);
  if (m) return `${m[1]}:${m[2]}`;
  m = code.match(/^S(\d{2})$/);
  if (m) return `${m[1]}:00`;
  m = code.match(/^SO(\d{2})$/);
  if (m) return `${m[1]}:00`;
  return null;
}

const MONTH_ABBR = new Set(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", "ENE", "ABR", "AGO", "DIC"]);

function extractFlights(block, chunk, upper, ctx) {
  const out = [];
  // EK185 DXB 08:15 BCN 12:50 · 185 DXB 0815 BCN 1250 · EK 185 DXB 08:15 BCN 12:50
  // El avión puede venir entre el número y el origen ("EK185 B77W DXB
  // 08:15 BCN 12:50", "EK185 B777-300ER DXB...", como pega la página
  // Trip): sin ese token opcional el vuelo entero desaparecía y el día
  // salía como código "EK185" no reconocido (cazado en el ciclo 7).
  // También entre paréntesis ("EK185 (B77W) DXB...", cazado en el
  // ciclo 9) y con 4 cifras tras el guion ("A350-1000": antes se leía
  // como vuelo EK1000 porque el "1000" quedaba suelto tras el guion).
  // OJO: el token de avión NUNCA es un número pelado de 3 cifras: si lo
  // fuera, "26 185 DXB..." (año 26 + vuelo 185) se leería como vuelo 26
  // con avión "185" y se comería el vuelo real; igual con "45" de las
  // 06:45. Por eso exige letra (B77W, B777, A380) o guion (777-300ER),
  // o un número con letra al final ("77W", como escribe a veces la
  // página Trip: sin esa forma, el vuelo se perdía, ciclo 10).
  // Las horas aceptan segundos opcionales ("08:15:00").
  const ACFT = String.raw`(?:\s+\(?(?:[AB]?\d{3}-\d{3,4}[A-Z]{0,2}|[AB]\d{2,3}[A-Z]?|\d{2,3}[A-Z])\)?)?`;
  // "to" entre la hora de salida y el destino ("EK185 DXB 08:15 to BCN
  // 12:50", como lo escribe un correo en lenguaje natural): sin él, el
  // vuelo se perdía y el día quedaba como "parece un vuelo" (cazado en
  // el ciclo 19). Solo vale entre la hora y el aeropuerto de destino.
  const re = new RegExp(`(?:EK[-\\s]*)?(\\d{1,4}[A-Z]?)${ACFT}\\s+([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)\\s+(?:-\\s*|TO\\s+)?([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)(?:\\s*\\+(\\d))?`, "g");

  // --- Recogida de coincidencias, con guarda anti-falsos-positivos ---
  // Cazado en el ciclo 3: "13 DEC 185 DXB 08:15 BCN 12:50" coincidía como
  // vuelo 13 DEC→DXB (dep "185", hora inválida) y el `continue` de después
  // consumía TODA la fila: el vuelo real EK185 desaparecía sin avisar.
  // Por eso una coincidencia falsa NO se salta con `continue` sin más:
  // se rebobina el regex un carácter (lastIndex = index + 1) para que el
  // vuelo real que viene después siga encontrándose. Falsa es una
  // coincidencia cuyo origen es un mes (DEC, JAN...) o cuya hora de salida
  // o llegada no es una hora válida.
  const matches = [];
  let m;
  while ((m = re.exec(upper)) !== null) {
    // El número no puede ser parte de un token mayor: "A350-1000" se
    // leía como vuelo EK1000 porque el "1000" quedaba suelto tras el
    // guion (cazado en el ciclo 9). Si viene precedido de dígito, ":"
    // o "-", se rebobina el regex un carácter y se sigue buscando.
    const prevCh = upper[m.index - 1] || "";
    if (/[\d:\-]/.test(prevCh)) { re.lastIndex = m.index + 1; continue; }
    const dep0 = parseHHMM(m[3]), arr0 = parseHHMM(m[5]);
    if (MONTH_ABBR.has(m[2]) || !dep0 || !arr0) {
      re.lastIndex = m.index + 1;
      continue;
    }
    // Un año pelado de 4 cifras ("2026 DXB 08:15 BCN 12:50") no es un
    // número de vuelo: sin esto, "EK185 13 Dec 2026 DXB..." se
    // importaba como EK2026 (cazado en el ciclo 23). Los números EK de
    // 4 cifras con cero a la izquierda ("EK0185" -> EK185) sí llevan
    // el prefijo EK, así que solo se rechaza el número pelado. Se
    // rebobina como los falsos positivos de arriba, para que el vuelo
    // real que viene después siga encontrándose.
    if (!/^EK/i.test(m[0]) && /^(19|20)\d\d[A-Z]?$/.test(m[1])) {
      re.lastIndex = m.index + 1;
      continue;
    }
    matches.push(m);
  }
  // Ruta con guion: "EK185 DXB-BCN 08:15-12:50" (resumen de la página
  // Trip). Se reescribe en la forma del regex principal
  // [todo, número, origen, salida, destino, llegada] para que el resto
  // del bucle (report, fin de servicio, layover) funcione igual.
  // También admite el avión entre el número y la ruta, y segundos.
  const reH = new RegExp(`(?:EK[-\\s]*)?(\\d{1,4}[A-Z]?)${ACFT}\\s+([A-Z]{3})\\s*-\\s*([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)\\s*-\\s*(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)`, "g");
  while ((m = reH.exec(upper)) !== null) {
    const prevCh = upper[m.index - 1] || "";
    if (/[\d:\-]/.test(prevCh)) { reH.lastIndex = m.index + 1; continue; }
    const dep0 = parseHHMM(m[4]), arr0 = parseHHMM(m[5]);
    if (MONTH_ABBR.has(m[2]) || MONTH_ABBR.has(m[3]) || !dep0 || !arr0) continue;
    // Año pelado como número de vuelo (ciclo 23, igual que el regex
    // principal de arriba): "2026 DXB-BCN 08:15-12:50" no es un EK2026.
    if (!/^EK/i.test(m[0]) && /^(19|20)\d\d[A-Z]?$/.test(m[1])) continue;
    const fake = [m[0], m[1], m[2], m[4], m[3], m[5]];
    fake.index = m.index;
    matches.push(fake);
  }
  // Vuelo con escala intermedia en una línea: "EK001 DXB 08:00 LHR
  // 12:00 13:00 JFK 15:00" (la segunda pata trae su salida). La vista
  // Print y la página Trip listan las patas por separado, pero un resumen
  // puede juntarlas en una línea. Sin esto, la segunda pata se perdía y
  // su llegada se tomaba como fin de servicio de la primera (cazado en
  // el ciclo 8). La segunda pata se crea aquí como vuelo propio; la
  // primera la encuentra el regex principal y se deduplica por UID en
  // parseRoster. Guarda: la escala entre llegada y salida debe ser de
  // 20 min a 12 h; si no, no es una escala (es un fin de servicio
  // seguido de otro texto) y no se crea nada. Y si la segunda pata NO
  // trae su salida ("... LHR 12:00 JFK 15:00"), no entra aquí: la
  // detecta el bucle principal como continuación (ver abajo).
  const reMulti = new RegExp(`(?:EK[-\\s]*)?(\\d{1,4}[A-Z]?)${ACFT}\\s+([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)\\s+(?:TO\\s+)?([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)\\s+(?:TO\\s+)?([A-Z]{3})\\s+(\\d{1,2}[:.]?\\d{2}(?::\\d{2})?)`, "g");
  while ((m = reMulti.exec(upper)) !== null) {
    const prev = upper[m.index - 1] || "";
    if (/[\d:\-]/.test(prev)) continue;
    const [num2raw, o2, d1, mid, a1, d2, dest2, a2] = [m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]];
    // Año pelado como número de vuelo (ciclo 23, igual que el regex
    // principal de arriba).
    if (!/^EK/i.test(m[0]) && /^(19|20)\d\d[A-Z]?$/.test(num2raw)) continue;
    const num2 = String(+num2raw.replace(/[A-Z]$/, "")) + (/[A-Z]$/.test(num2raw) ? num2raw.slice(-1) : "");
    if (MONTH_ABBR.has(o2) || MONTH_ABBR.has(mid) || MONTH_ABBR.has(dest2)) continue;
    const t1 = parseHHMM(d1), tA1 = parseHHMM(a1), tD2 = parseHHMM(d2), tA2 = parseHHMM(a2);
    if (!t1 || !tA1 || !tD2 || !tA2) continue;
    if (!AIRPORTS[o2] || !AIRPORTS[mid] || !AIRPORTS[dest2]) continue;
    const gap = (tD2.h * 60 + tD2.mi) - (tA1.h * 60 + tA1.mi);
    const gapMin = gap >= 0 ? gap : gap + 1440;
    if (gapMin < 20 || gapMin > 720) continue;
    // Índice de la hora de salida de la segunda pata, buscando cada
    // token en orden dentro del texto (para que segBefore/segAfter del
    // bucle principal queden bien acotados).
    let pos = m.index;
    pos = upper.indexOf(num2, pos) + num2.length;
    pos = upper.indexOf(o2, pos) + o2.length;
    pos = upper.indexOf(d1, pos) + d1.length;
    pos = upper.indexOf(mid, pos) + mid.length;
    pos = upper.indexOf(a1, pos) + a1.length;
    const dep2Index = upper.indexOf(d2, pos);
    if (dep2Index === -1) continue;
    const end2 = upper.indexOf(a2, dep2Index + d2.length) + a2.length;
    const fake2 = [upper.slice(dep2Index, end2), String(+num2), mid, d2, dest2, a2];
    fake2.index = dep2Index;
    matches.push(fake2);
  }
  matches.sort((a, b) => a.index - b.index);

  for (let i = 0; i < matches.length; i++) {
    m = matches[i];
    const prevEnd = i === 0 ? 0 : matches[i - 1].index + matches[i - 1][0].length;
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : chunk.length;
    // Segmento ANTES del vuelo (desde el final del tramo anterior): ahí
    // vive la hora de report de ESTE tramo. Segmento DESPUÉS (hasta el
    // siguiente tramo): ahí vive su fin de servicio. Acotar así evita que
    // el report o el fin de servicio de un tramo se le pegue a otro.
    const segBefore = chunk.slice(prevEnd, m.index);
    const segAfter = chunk.slice(m.index + m[0].length, nextStart);
    const hasEk = /EK/.test(chunk.slice(Math.max(0, m.index - 4), m.index + 2).toUpperCase()) || upper.slice(Math.max(0, m.index - 3), m.index).includes("EK");
    // Normalizar el número: "EK0185" es el EK185 (cazado en el ciclo 5:
    // el cero a la izquierda dejaba el vuelo como "EK0185" y el resumen,
    // el UID y la vista previa no coincidían con el resto de la app).
    // Y "EK185A" es el EK185A (sección extra: la letra del final se
    // conserva, ciclo 10; sin ella, el vuelo se perdía y el día salía
    // como código "EK185A" no reconocido).
    const rawNum = m[1];
    const numSuffix = /[A-Z]$/.test(rawNum) ? rawNum.slice(-1) : "";
    const num = String(+rawNum.replace(/[A-Z]$/, "")) + numSuffix, origin = m[2], depS = m[3], dest = m[4], arrS = m[5], plus = m[6] ? +m[6] : 0;
    const dep = parseHHMM(depS), arr = parseHHMM(arrS);
    if (!dep || !arr) continue;
    // Vuelo cancelado: "CANCELLED", "CNX", "Cancelado". Un vuelo
    // cancelado NO se importa: importarlo haría creer a la usuaria que
    // vuela un día que no vuela (cazado en el ciclo 16: los tres
    // formatos se importaban como un vuelo normal, sin ningún aviso).
    // Se registra en ctx.cancelled, NO en unparsed: no bloquea la
    // importación del resto del mes y el día no se lista como "sin
    // asignación". El marcador se busca (a) pegado al número de ESTE
    // vuelo antes de él ("CANCELLED EK185...") y (b) justo detrás de
    // la llegada o del fin de servicio ("... BCN 12:50 CANCELLED"),
    // sin otro vuelo ni formación por en medio: un "Training
    // CANCELLED" al final del día no cancela el vuelo.
    const CXL_WORDS = String.raw`(?:CANCELLED|CANCELADO|CANCELADA|CANCELADOS|CANCELADAS|CNX|CNCL)`;
    const numInt = +num.replace(/[A-Z]$/, "");
    // OJO: segBefore termina justo ANTES del vuelo, así que nunca
    // contiene el "EK185": el marcador "CANCELLED EK185" cruza el
    // límite y hay que probar contra segBefore + el principio del
    // propio match (sin esto, "CANCELLED EK185..." se importaba como
    // un vuelo normal: el primer arreglo del ciclo 16 falló aquí y lo
    // cazó la sonda).
    const leadWindow = segBefore + m[0].slice(0, 20);
    const cxlLead = new RegExp(`\\b${CXL_WORDS}\\s+(?:EK[-\\s]*)?${numInt}[A-Z]?\\b`, "i").test(leadWindow);
    const afterHead = segAfter.slice(0, 60);
    const cxlAfter = new RegExp(`\\b${CXL_WORDS}\\b`, "i").test(afterHead) && !/EK\s*\d{1,4}/i.test(afterHead) && !/\b(?:TRG|CRM|AJA|AYA|TRAINING|REFRESHER)\b/i.test(afterHead);
    if (cxlLead || cxlAfter) {
      ctx.cancelled.push({ date: block.date, flightNum: `EK${num}`, origin, destination: dest, reason: `Vuelo EK${num} ${origin} → ${dest} el ${block.date}: cancelado según el roster. No se importa.` });
      continue;
    }
    // Evitar falsos positivos: un "vuelo" sin EK y sin aeropuertos conocidos
    // es casi seguro una fecha/hora suelta. Pero si UNO de los dos
    // aeropuertos sí se conoce, no se salta en silencio: el tramo va a la
    // rama de aeropuerto desconocido y avisa (cazado en el ciclo 4: un
    // vuelo a SVO sin "EK" desaparecía y el día quedaba como
    // "sin asignación", sin ningún aviso).
    const origKnown = !!AIRPORTS[origin], destKnown = !!AIRPORTS[dest];
    if (!hasEk && !origKnown && !destKnown) continue;
    if (!origKnown || !destKnown) {
      if (!origKnown) ctx.unknownAirports.add(origin);
      if (!destKnown) ctx.unknownAirports.add(dest);
      ctx.unparsed.push({ line: chunk.slice(0, 160), reason: `Vuelo EK${num} ${origin} → ${dest}: aeropuerto no está en la tabla (${!origKnown ? origin : dest}). No se asume Dubái: añade el aeropuerto o revisa el tramo.` });
      continue;
    }
    const depUTC = zonedToUTC(block.year, block.month, block.day, dep.h, dep.mi, airportZone(origin));
    if (!depUTC) continue;
    let arrUTC = null;
    const minAdd = plus || 0;
    for (let add = minAdd; add <= minAdd + 2; add++) {
      const cand = zonedToUTC(block.year, block.month, block.day + add, arr.h, arr.mi, airportZone(dest));
      if (!cand) continue;
      const durH = (cand - depUTC) / 3600000;
      if (durH >= 0.5 && durH <= 20) { arrUTC = cand; break; }
    }
    if (!arrUTC) {
      ctx.unparsed.push({ line: chunk.slice(0, 160), reason: `Vuelo EK${num} ${origin} → ${dest} el ${block.date}: no cuadra ninguna fecha de llegada con la duración (salida ${hhmm(dep.h, dep.mi)} ${origin}, llegada ${hhmm(arr.h, arr.mi)} ${dest}). Falta la fecha de llegada: complétala desde la página Trip.` });
      continue;
    }

    // Report / Duty End / eGate, SOLO dentro del segmento de este tramo.
    // Cazado en el ciclo 3: en un turnaround en una sola fila, el report
    // del segundo tramo se sacaba de la hora de fin de servicio del
    // primero (18:05), porque repFromBeforeFlight miraba todo el texto
    // anterior. Ahora el report "posicional" (sin etiqueta) solo vale para
    // el PRIMER tramo del día —la vista Print trae una sola columna Rep
    // por día—; los tramos siguientes solo aceptan un "Report" etiquetado
    // en su propio segmento (formato de la página Trip).
    // Cazado en el ciclo 5: en la página Trip el Report y el eGate vienen
    // DESPUÉS del vuelo ("EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End
    // 13:20") y el evento empezaba a la salida en vez de al report. Por
    // eso, si no hay report antes del vuelo, se busca también el etiquetado
    // en el segmento posterior. Es seguro aunque ese segmento traiga el
    // report del tramo siguiente (turnaround): la ventana de 30 min–4 h
    // antes de la salida lo rechaza, porque ese report cae muchas horas
    // después de esta salida (o 18 h antes, en el día anterior).
    // Escala en la misma línea SIN hora de salida de la segunda pata:
    // "EK001 DXB 08:00 LHR 12:00 JFK 15:00". Lo que viene detrás no es
    // el fin de servicio: es la llegada de la segunda pata, cuya salida
    // se desconoce. Sin esto, el 15:00 (hora local de JFK) se tomaba
    // como fin de servicio de la primera pata (cazado en el ciclo 8).
    // Si la segunda pata trae también su salida, ya la creó el pre-paso
    // multi-pata de arriba como vuelo propio y este segAfter ya no la
    // trae (termina en el índice de ese vuelo).
    let continuation = null;
    {
      const contM = segAfter.match(new RegExp(`^\\s*([A-Z]{3})\\s+(${TIME_RE})`));
      if (contM && AIRPORTS[contM[1]] && contM[1] !== dest && parseHHMM(contM[2])) {
        continuation = { dest: contM[1], arrS: contM[2] };
        ctx.unparsed.push({ line: lineAround(chunk, m.index), reason: `Vuelo EK${num} ${dest} → ${continuation.dest} el ${block.date}: falta la hora de salida (llegada ${continuation.arrS} ${continuation.dest}). No se inventa: complétala desde la página Trip del viaje.` });
      }
      // Forma B: la segunda pata trae su salida, pero la escala es de
      // más de 12 h y el pre-paso multi-pata no la creó como vuelo
      // propio ("... LHR 12:00 01:00 JFK 15:00"). Lo de detrás sigue sin
      // ser el fin de servicio: es la segunda pata. Discriminador: si la
      // primera hora es la duración del vuelo ("07:35 BCN 13:20"), NO es
      // una pata, es duración + destino + fin de servicio, y el fin de
      // servicio sí se aplica (cazado en el ciclo 8 al probar la forma A).
      if (!continuation) {
        const contB = segAfter.match(new RegExp(`^\\s*(${TIME_RE})\\s+([A-Z]{3})\\s+(${TIME_RE})`));
        if (contB && AIRPORTS[contB[2]] && contB[2] !== dest && parseHHMM(contB[1]) && parseHHMM(contB[3])) {
          const tFirst = parseHHMM(contB[1]);
          const durMin = Math.round((arrUTC - depUTC) / 60000);
          if (tFirst.h * 60 + tFirst.mi !== durMin) {
            continuation = { dest: contB[2], arrS: contB[3], depS: contB[1] };
            ctx.unparsed.push({ line: lineAround(chunk, m.index), reason: `Vuelo EK${num} ${dest} → ${continuation.dest} el ${block.date}: segunda pata con salida ${contB[1]} y llegada ${contB[3]} ${continuation.dest}, pero con una escala de más de 12 h. No se importa como parte del mismo vuelo: pega las patas por separado desde la página Trip.` });
          }
        }
      }
    }
    const repM = segBefore.match(new RegExp(REP_RE, "i"));
    let rep = repM ? parseHHMM(repM[1]) : null;
    if (!rep && i === 0) rep = repFromBeforeFlight(segBefore, dep);
    if (!rep && i > 0) rep = repFromRowAfterDate(segBefore, dep);
    if (!rep) {
      const repAfter = segAfter.match(new RegExp(REP_RE, "i"));
      if (repAfter) rep = parseHHMM(repAfter[1]);
    }
    const dutyM = segAfter.match(new RegExp(DUTY_RE, "i"));
    let duty = dutyM ? parseHHMM(dutyM[1]) : null;
    if (!duty && !continuation) duty = dutyEndFromSegment(segAfter, arrUTC, dest, depUTC);
    // Rango "Duty HH:MM-HH:MM" en el segmento de este tramo (antes o
    // después del vuelo): es el report y el fin de servicio. Las dos
    // horas de un rango se excluyen en dutyEndFromSegment y en
    // repFromBeforeFlight por diseño (un rango de formación no es fin de
    // servicio), así que sin esto el report y el fin de servicio se
    // perdían en silencio y el evento quedaba de salida a llegada
    // (cazado en el ciclo 26). Solo vale con la palabra "Duty" delante
    // (no "Duty End", que es una sola hora y ya se lee con DUTY_RE, ni
    // "Training"/"SBY", que son otra cosa), y cada hora tiene que caer
    // en su ventana (report 30 min–4 h antes de la salida en origen;
    // fin de servicio llegada..llegada+3 h en destino): si no encaja,
    // no se aplica nada, como con los valores etiquetados. Va antes del
    // aviso de "más horas de las esperadas": con el rango resuelto, esas
    // horas ya están explicadas.
    if ((!rep || !duty) && !continuation) {
      const drM = segAfter.match(DUTY_RANGE_RE) || segBefore.match(DUTY_RANGE_RE);
      if (drM) {
        const drStart = parseHHMM(drM[1]), drEnd = parseHHMM(drM[2]);
        if (drStart && drEnd) {
          if (!rep) {
            let rUTC = zonedToUTC(block.year, block.month, block.day, drStart.h, drStart.mi, airportZone(origin));
            if (rUTC && rUTC > depUTC) rUTC = zonedToUTC(block.year, block.month, block.day - 1, drStart.h, drStart.mi, airportZone(origin));
            if (rUTC && rUTC <= depUTC && depUTC - rUTC >= 30 * 60000 && depUTC - rUTC <= 4 * 3600000) rep = drStart;
          }
          if (!duty) {
            const localArr = localParts(arrUTC, airportZone(dest));
            let dUTC = zonedToUTC(localArr.y, localArr.mo, localArr.d, drEnd.h, drEnd.mi, airportZone(dest));
            if (dUTC && dUTC < arrUTC) dUTC = zonedToUTC(localArr.y, localArr.mo, localArr.d + 1, drEnd.h, drEnd.mi, airportZone(dest));
            if (dUTC && dUTC >= arrUTC && dUTC - arrUTC <= 3 * 3600000) duty = drEnd;
          }
        }
      }
    }
    if (!duty && !continuation) {
      // Si el segmento trae más horas que duración + fin de servicio y no
      // hay etiqueta "Duty End", no se adivina cuál es el fin de servicio:
      // el evento termina en la llegada y se avisa (ciclo 6).
      const extraTimes = [...segAfter.matchAll(new RegExp(`(${TIME_RE})`, "g"))].length;
      if (extraTimes > 2) ctx.warnings.push(`Vuelo EK${num} ${origin} → ${dest} el ${block.date}: no se pudo determinar el fin de servicio (hay más horas de las esperadas después de la llegada). El evento termina en la llegada; revisa el fin de servicio en el roster.`);
    }
    const gateM = segBefore.match(new RegExp(GATE_RE, "i"));
    let gate = gateM ? parseHHMM(gateM[1]) : null;
    if (!gate) {
      const gateAfter = segAfter.match(new RegExp(GATE_RE, "i"));
      if (gateAfter) gate = parseHHMM(gateAfter[1]);
    }
    // Report sin etiqueta DETRÁS del vuelo ("185 DXB 08:15 BCN 12:50
    // 06:45", como puede reordenar las columnas una extracción de PDF):
    // antes el evento empezaba en la salida y el report se perdía en
    // silencio (cazado en el ciclo 7). Solo vale si el segmento posterior
    // trae UNA sola hora, no es el fin de servicio (duty ya sería no
    // nulo) y cae 30 min–4 h antes de la salida en hora local de origen.
    // Y nunca si esa hora es la duración del vuelo ("07:35" tras el
    // EK185): la duración, leída como hora, también caería en la ventana
    // y se colaría como report falso. Tampoco si hay una continuación
    // (la hora de detrás es la llegada de la segunda pata, no un report).
    if (!rep && !continuation) {
      // Una hora suelta detrás del vuelo con etiqueta de puerta ("E-Gate
      // 06:15") no es el report (cazado en el ciclo 17: empezaba el evento
      // 30 min antes). Lo mismo vale para cualquier hora con etiqueta que
      // no sea report ("Check-in 05:15", "Bus 05:15", "Time Away 02d
      // 05h30"): sin filtrarlas, el evento empezaba 3 h antes (cazado en
      // el ciclo 18).
      const rawAfter = [...segAfter.matchAll(new RegExp(`(${TIME_RE})`, "g"))];
      const afterTimes = [];
      let prevEnd = 0;
      for (const x of rawAfter) {
        if (!timeHasNonDutyLabel(segAfter, x.index, prevEnd, x.index + x[0].length)) {
          const t = parseHHMM(x[1]);
          if (t) afterTimes.push(t);
        }
        prevEnd = x.index + x[0].length;
      }
      // Dos horas peladas tras el vuelo ("... BCN 12:50 06:45 13:20",
      // como puede reordenar las columnas una extracción de PDF): la
      // primera es el report y la segunda el fin de servicio. Antes solo
      // valía una hora suelta y el report se perdía en silencio (cazado
      // en el ciclo 18). Se quita de la lista la hora del fin de servicio
      // (si ya se determinó) y la de la duración: si queda exactamente
      // una hora 30 min–4 h antes de la salida, es el report. Nunca se
      // toca la hora de la duración ni la del eGate.
      const durMin = Math.round((arrUTC - depUTC) / 60000);
      const dutyMin = duty ? duty.h * 60 + duty.mi : null;
      const rest = afterTimes.filter((t) => t.h * 60 + t.mi !== dutyMin && t.h * 60 + t.mi !== durMin);
      if (rest.length === 1) {
        const cand = rest[0];
        const candUTC = zonedToUTC(block.year, block.month, block.day, cand.h, cand.mi, airportZone(origin));
        if (candUTC && candUTC <= depUTC && depUTC - candUTC >= 30 * 60000 && depUTC - candUTC <= 4 * 3600000) rep = cand;
      }
    }

    let startUTC = depUTC;
    let startLabel = `Salida ${hhmm(dep.h, dep.mi)} ${origin}`;
    if (rep) {
      const repUTC = zonedToUTC(block.year, block.month, block.day, rep.h, rep.mi, airportZone(origin));
      // El report es el mismo día, salvo que caiga después de la salida
      // (vuelo pasada la medianoche): entonces era el día anterior.
      if (repUTC && repUTC <= depUTC && depUTC - repUTC <= 4 * 3600000) {
        startUTC = repUTC;
        startLabel = `Report ${hhmm(rep.h, rep.mi)} ${origin}`;
      } else if (repUTC && repUTC > depUTC) {
        const prev = zonedToUTC(block.year, block.month, block.day - 1, rep.h, rep.mi, airportZone(origin));
        if (prev && prev <= depUTC && depUTC - prev <= 4 * 3600000) startUTC = prev;
      }
    }
    let endUTC = arrUTC;
    if (duty) {
      const localArr = localParts(arrUTC, airportZone(dest));
      let dutyUTC = zonedToUTC(localArr.y, localArr.mo, localArr.d, duty.h, duty.mi, airportZone(dest));
      if (dutyUTC && dutyUTC < arrUTC) dutyUTC = zonedToUTC(localArr.y, localArr.mo, localArr.d + 1, duty.h, duty.mi, airportZone(dest));
      if (dutyUTC && dutyUTC >= arrUTC && dutyUTC - arrUTC <= 3 * 3600000) endUTC = dutyUTC;
    }

    const flightNum = `EK${num}`;
    const durMin = Math.round((arrUTC - depUTC) / 60000);
    const durStr = `${Math.floor(durMin / 60)}:${String(durMin % 60).padStart(2, "0")}`;
    const descLines = [
      `Vuelo ${flightNum} ${origin} → ${dest}.`,
      `Salida ${hhmm(dep.h, dep.mi)} hora local de ${airportCity(origin)} (${origin}); llegada ${hhmm(arr.h, arr.mi)} hora local de ${airportCity(dest)} (${dest}).`,
      `Duración ${durStr}.`,
    ];
    if (rep) descLines.push(`Report ${hhmm(rep.h, rep.mi)} local ${origin}.`);
    if (gate) descLines.push(`eGate ${hhmm(gate.h, gate.mi)} local ${origin}.`);
    if (duty) descLines.push(`Fin de servicio ${hhmm(duty.h, duty.mi)} local ${dest}.`);
    descLines.push(`Verifica siempre la hora en el roster oficial de Emirates.`);

    out.push({
      flightNum, origin, destination: dest, depUTC, arrUTC,
      event: {
        kind: "flight", category: "flight", code: "FLT", flightNum,
        origin, destination: dest,
        date: block.date, day: block.day, month: block.month, year: block.year,
        summary: `✈️ ${flightNum} ${airportCity(origin)} (${origin}) → ${airportCity(dest)} (${dest})`,
        location: `${airportCity(origin)} (${origin}) → ${airportCity(dest)} (${dest})`,
        description: descLines.join("\n"),
        startUtc: startUTC, endUtc: endUTC, isAllDay: false,
        startLabel, depUTC, arrUTC,
        rep: rep ? hhmm(rep.h, rep.mi) : null,
        dutyEnd: duty ? hhmm(duty.h, duty.mi) : null,
      },
    });
    // Retraso: "DELAYED" / "RETRASADO" en el roster. Las horas que se
    // importan son las del roster (la hora nueva del retraso no se
    // conoce con seguridad), así que se avisa en ámbar sin bloquear la
    // importación (cazado en el ciclo 16: un "DELAYED 09:30" se
    // importaba con las horas viejas en silencio). Como con los
    // cancelados: el marcador va pegado al número de ESTE vuelo antes
    // de él ("DELAYED EK185...") o justo detrás de su llegada, sin
    // otro vuelo por en medio.
    const delayedLead = new RegExp(`\\b(?:DELAYED|RETRASAD[OA]S?)\\s+(?:EK[-\\s]*)?${numInt}[A-Z]?\\b`, "i").test(leadWindow);
    const delayedAfter = /\b(?:DELAYED|RETRASAD[OA]S?)\b/i.test(afterHead) && !/EK\s*\d{1,4}/i.test(afterHead);
    if (delayedLead || delayedAfter) {
      ctx.warnings.push(`Vuelo EK${num} ${origin} → ${dest} el ${block.date}: marca retraso (DELAYED) en el roster. Las horas importadas son las del roster; verifica la hora real de salida antes de ir al aeropuerto.`);
    }
  }
  return out;
}

// Fin de servicio posicional (sin etiqueta "Duty End"): en la vista Print
// las columnas son Llegada, Duración, Fin de servicio, así que la ÚLTIMA
// hora del segmento, interpretada en hora local de destino en la fecha de
// llegada, es el fin de servicio si cae entre la llegada y 3 h después.
// La duración, leída como hora, casi siempre cae ANTES de la llegada y la
// ventana la rechaza; y si solo viniera la duración, la última hora sería
// ella, pero entonces no estaría en la ventana. Cazado en el ciclo 3:
// la fila "… BCN 12:50 07:35 13:20" terminaba el evento en la llegada
// (11:50Z) en vez de en el fin de servicio (12:20Z).
function dutyEndFromSegment(segAfter, arrUTC, dest, depUTC) {
  // Las horas que forman parte de un rango ("Training 14:00-16:00")
  // NO son el fin de servicio: sin este filtro, el 14:00 de la
  // formación se leía como fin de servicio y el evento del vuelo
  // terminaba 1 h 10 min tarde (cazado en el ciclo 16). Un fin de
  // servicio es una hora suelta, nunca un rango.
  // Tampoco lo son las horas con etiqueta de autobús, hotel, check-in,
  // recogida o puerta ("Bus 15:00", "Hotel check-in 15:00", "Gate Close
  // 07:15"): sin este filtro, el 15:00 del autobús se leía como fin de
  // servicio y el evento terminaba 2 h 10 min tarde (cazado en el ciclo
  // 17). Ni la duración del vuelo leída como hora ("07:35"): sin
  // excluirla, "07:35 13:20 Bus 15:00" tenía 3 horas y el fin de
  // servicio se descartaba entero, terminando el evento en la llegada
  // (limitación documentada del ciclo 6, ahora corregida: la duración
  // se conoce por las horas de salida y llegada, así que se excluye
  // antes de contar). Ni las horas de una duración con etiqueta
  // ("Time Away 03d 11h17", "Block Hours 07:35"): la "h" se normaliza a
  // "11:17" antes de parsear y, sin el filtro por etiqueta, el 11:17
  // caía en la ventana de fin de servicio y el evento terminaba 1 h 17
  // min tarde (cazado en el ciclo 18). La etiqueta vale para la hora que
  // tiene justo detrás ("Duration 07:35 13:20" no borra el 13:20), y la
  // mirada atrás larga cubre nombres de hotel largos ("Hotel Melia Sky
  // Barcelona 15:00", "Accommodation ... 15:00"). Si el fin de servicio
  // coincidiera en reloj con la duración (p. ej. vuelo de 2 h y fin de
  // servicio a las 02:00), se pierde el fin de servicio y el evento
  // termina en la llegada: es el fallo seguro, sin inventar nada.
  const durMin = depUTC ? Math.round((arrUTC - depUTC) / 60000) : null;
  // Una hora igual al reloj de la llegada ("STA 12:50", "ETA 12:50" o
  // "Arr 12:50" repetidos en otra línea) es la llegada repetida, no el
  // fin de servicio: sin excluirla, el fin de servicio quedaba en la
  // llegada repetida y el 13:20 real se ignoraba ("12:50 13:20"
  // terminaba el evento en la llegada con "fin de servicio 12:50",
  // cazado en el ciclo 26). Se excluye antes del tope de 2 horas: la
  // llegada repetida no es una hora sin explicar. Si el fin de servicio
  // coincidiera de verdad con la llegada, el evento termina igual en la
  // llegada: no se pierde nada en el calendario, solo la etiqueta.
  const localArr = localParts(arrUTC, airportZone(dest));
  const rawTimes = [...segAfter.matchAll(new RegExp(`(${TIME_RE})`, "g"))];
  const times = [];
  let prevEnd = 0;
  for (const x of rawTimes) {
    const xEnd = x.index + x[0].length;
    const inRange = /^\s*[-–—]\s*\d{1,2}[:.]\d{2}/.test(segAfter.slice(xEnd)) || /\d{1,2}[:.]\d{2}\s*[-–—]\s*$/.test(segAfter.slice(0, x.index));
    // "Check-in" tras la llegada es el check-in del hotel, no el fin de
    // servicio ("Check-in 15:00" tras llegar a las 12:50 no alarga el
    // servicio hasta las 15:00). Un check-in ANTES de la salida, en
    // cambio, es el report y no llega aquí: la ventana de fin de servicio
    // (llegada a llegada+3 h) ya lo excluye, y el report lo recogen
    // repFromBeforeFlight y el report detrás del vuelo.
    const checkinAfter = /\bCHECK[- ]?IN\b/i.test(segAfter.slice(prevEnd, x.index)) || /\bCHECK[- ]?IN\b/i.test(segAfter.slice(Math.max(0, x.index - 48), x.index));
    if (!inRange && !checkinAfter && !timeHasNonDutyLabel(segAfter, x.index, prevEnd, xEnd)) {
      const t = parseHHMM(x[1]);
      if (t && (t.h !== localArr.h || t.mi !== localArr.mi) && (durMin === null || t.h * 60 + t.mi !== durMin)) times.push(t);
    }
    prevEnd = xEnd;
  }
  if (times.length === 0) return null;
  // Cazado en el ciclo 6: si el segmento trae MÁS horas que duración y
  // fin de servicio (p. ej. "… 07:35 13:20 Bus 15:00" pegado de la zona
  // de horarios del autobús), la ÚLTIMA hora ya no es el fin de servicio.
  // Con los filtros de arriba (duración y etiquetas) ese caso ya se
  // resuelve; el tope de 2 horas queda para lo que siga sin explicarse:
  // el evento termina en la llegada, que es lo seguro, y no se inventa
  // nada. El tope se aplica DESPUÉS de filtrar, no antes.
  if (times.length > 2) return null;
  // Cazado en el ciclo 14: con duración y fin de servicio en orden
  // inverso ("… BCN 12:50 13:20 07:35"), mirar solo la ÚLTIMA hora
  // (07:35) rechazaba el fin de servicio y el evento terminaba en la
  // llegada. Ahora se prueba cada hora del segmento y vale la PRIMERA
  // que cae en la ventana llegada..llegada+3 h: la duración, leída como
  // hora, casi siempre cae antes de la llegada y la ventana la rechaza.
  // Con una sola hora detrás, el comportamiento es el de siempre.
  for (const t of times) {
    let cand = zonedToUTC(localArr.y, localArr.mo, localArr.d, t.h, t.mi, airportZone(dest));
    if (cand && cand < arrUTC) cand = zonedToUTC(localArr.y, localArr.mo, localArr.d + 1, t.h, t.mi, airportZone(dest));
    if (cand && cand >= arrUTC && cand - arrUTC <= 3 * 3600000) return t;
  }
  return null;
}

// En la vista Print, la hora de report es la primera HHMM de la fila,
// antes del número de vuelo. Solo se acepta si está 30 min-3 h antes.
// Si la hora de report es mayor que la de salida (23:30 para un vuelo
// de las 00:30), es el report del día anterior: se acepta igual y el
// cálculo posterior lo baja un día.
// OJO: `segment` es solo el texto ANTES de este tramo (nunca el texto de
// un tramo anterior): si no, el fin de servicio del tramo anterior se
// colaba como report de este (cazado en el ciclo 3).
function repFromBeforeFlight(segment, dep) {
  // La hora del eGate ("E-Gate 06:15", "Gate Open 06:15") NO es el
  // report: sin este filtro, el evento empezaba a la hora del eGate
  // (06:15) en vez de a la del report (06:45) o a la salida (cazado en
  // el ciclo 17). Lo mismo vale para cualquier hora con etiqueta que no
  // sea report ("Bus 05:15", "Check-in 05:15", "Time Away 02d 05h30"):
  // sin filtrarlas, el evento empezaba 3 h antes (cazado en el ciclo 18).
  // Las horas con etiqueta se saltan aquí; el eGate etiquetado ya lo
  // recoge GATE_RE para la descripción.
  const rawTimes = [...segment.matchAll(new RegExp(`(${TIME_RE})`, "g"))];
  const times = [];
  let prevEnd = 0;
  for (const x of rawTimes) {
    if (!timeHasNonDutyLabel(segment, x.index, prevEnd, x.index + x[0].length)) {
      const t = parseHHMM(x[1]);
      if (t) times.push(t);
    }
    prevEnd = x.index + x[0].length;
  }
  if (times.length === 0) return null;
  const rep = times[times.length - 1];
  const depMin = dep.h * 60 + dep.mi;
  const repMin = rep.h * 60 + rep.mi;
  const diffMin = (depMin + (repMin > depMin ? 1440 : 0)) - repMin;
  // Ventana 30 min–4 h (cazado en el ciclo 6: antes eran 3 h y un report
  // a 3 h 30 min de la salida se descartaba, así que el evento empezaba
  // en la salida en vez de en el report; la ventana etiquetada ya era
  // de 4 h, así que ahora coinciden).
  if (diffMin >= 30 && diffMin <= 240) return rep;
  return null;
}

// Report posicional de una segunda fila del mismo día ("13-Dec-26 14:25
// 186 BCN 15:30 DXB 01:00", como pueden venir dos filas del mismo día
// al pegar desde las páginas Trip): la fila trae su propia fecha y su
// propio report, y sin esto el segundo vuelo empezaba en la salida en vez
// de en el report (cazado en el ciclo 18: el EK186 empezaba a las 14:30Z
// en vez de a las 13:25Z). Solo vale el texto DESPUÉS de la última fecha
// de ese segmento: si no, el fin de servicio del tramo anterior (13:20)
// se colaría como report de este. En un turnaround en una sola fila no
// hay segunda fecha, así que no cambia nada.
function repFromRowAfterDate(segment, dep) {
  const marks = findDateMarkers(segment);
  if (marks.length === 0) return null;
  const last = marks[marks.length - 1];
  return repFromBeforeFlight(segment.slice(last.end), dep);
}

function localParts(utcDate, zone) {
  const dtf = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const map = {};
  for (const p of dtf.formatToParts(utcDate)) if (p.type !== "literal") map[p.type] = +p.value;
  return { y: map.year, mo: map.month - 1, d: map.day, h: map.hour, mi: map.minute };
}

function makeAllDay(block, meta, note) {
  return {
    kind: meta.category, category: meta.category, code: meta.code,
    date: block.date, day: block.day, month: block.month, year: block.year,
    summary: `${meta.emoji} ${meta.title}`,
    // Un día de layover/descanso no está en Dubái: no poner "Dubái (DXB)"
    // como ubicación de un día que se pasa en la escala.
    location: meta.category === "layover" || meta.category === "turnaround" ? "" : "Dubái (DXB)",
    description: note || `${meta.title} (${meta.code}). Día completo, 00:01–00:00 según el roster.`,
    startUtc: new Date(Date.UTC(block.year, block.month, block.day, 0, 0, 0)),
    endUtc: new Date(Date.UTC(block.year, block.month, block.day, 23, 59, 59)),
    isAllDay: true,
  };
}

function makeTimedDuty(block, meta, range, titleOverride) {
  let startUTC = zonedToUTC(block.year, block.month, block.day, range.start.h, range.start.mi, HOME_ZONE);
  let endUTC = zonedToUTC(block.year, block.month, block.day, range.end.h, range.end.mi, HOME_ZONE);
  if (endUTC && startUTC && endUTC <= startUTC) {
    endUTC = zonedToUTC(block.year, block.month, block.day + 1, range.end.h, range.end.mi, HOME_ZONE);
  }
  const title = titleOverride || meta.title;
  return {
    kind: meta.category, category: meta.category, code: meta.code,
    date: block.date, day: block.day, month: block.month, year: block.year,
    summary: `${meta.emoji} ${title}`,
    location: "Dubái (DXB)",
    description: `${title} (${meta.code}). ${hhmm(range.start.h, range.start.mi)}–${hhmm(range.end.h, range.end.mi)} hora local de Dubái.`,
    startUtc: startUTC, endUtc: endUTC, isAllDay: false,
  };
}

function addLayovers(events, warnings) {
  const flights = events.filter((e) => e.kind === "flight").sort((a, b) => a.startUtc - b.startUtc);
  const layovers = [];
  for (let i = 0; i < flights.length - 1; i++) {
    const inbound = flights[i], outbound = flights[i + 1];
    if (inbound.destination === HOME_BASE) continue;
    if (inbound.destination !== outbound.origin) continue;
    const start = inbound.endUtc, end = outbound.startUtc;
    if (!start || !end || end <= start) continue;
    const diffMs = end - start;
    if (diffMs <= 0 || diffMs > 168 * 3600000) continue; // hasta 7 días: hay escalas largas (cazado en el ciclo 6: una escala de 5 días no generaba evento con el tope de 72 h). Más de 7 días ya no es una escala de un mismo viaje.
    const mins = Math.round(diffMs / 60000);
    const durStr = `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`;
    const isLayover = diffMs > 4 * 3600000;
    const station = inbound.destination;
    const local = localParts(start, airportZone(station));
    layovers.push({
      kind: isLayover ? "layover" : "turnaround",
      category: isLayover ? "layover" : "turnaround",
      code: isLayover ? "LAY" : "TURN",
      date: dateKey(local.y, local.mo, local.d), day: local.d, month: local.mo, year: local.y,
      summary: `${isLayover ? "🏨 Layover" : "🔄 Turnaround"} en ${airportCity(station)} (${station}) · ${durStr}`,
      location: `${airportCity(station)} (${station})`,
      description: `${isLayover ? "Layover" : "Turnaround"} en ${airportCity(station)} (${station}) tras ${inbound.flightNum}. Descanso ${durStr}, hasta el ${outbound.flightNum}.`,
      startUtc: start, endUtc: end, isAllDay: false,
      restDuration: durStr,
    });
  }
  events.push(...layovers);
}

function assignIds(events) {
  const seen = new Map();
  for (const e of events) {
    let base;
    if (e.kind === "flight") base = `ek-${e.flightNum.toLowerCase()}-${fmtUTC(e.depUTC || e.startUtc)}`;
    else if (e.kind === "layover" || e.kind === "turnaround") base = `ek-${e.kind}-${e.location?.match(/\(([A-Z]{3})\)/)?.[1]?.toLowerCase() || "xxx"}-${fmtUTC(e.startUtc)}`;
    else base = `ek-${(e.code || "duty").toLowerCase()}-${e.date}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    e.id = n === 1 ? base : `${base}-${n}`;
  }
}

// ---------- Generador .ics (RFC 5545) ----------
export function escapeICS(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

// Plegado por BYTES UTF-8: máx. 75 octetos por línea. La línea de
// continuación lleva un espacio inicial, así que solo caben 74 octetos.
export function foldLine(line) {
  const enc = new TextEncoder();
  const bytes = enc.encode(line);
  if (bytes.length <= 75) return line;
  const dec = new TextDecoder();
  let out = "", pos = 0, first = true;
  while (pos < bytes.length) {
    const limit = first ? 75 : 74;
    let cut = Math.min(limit, bytes.length - pos);
    while (cut > 0 && (bytes[pos + cut] & 0xc0) === 0x80) cut--;
    if (cut === 0) cut = 1;
    out += (first ? "" : "\r\n ") + dec.decode(bytes.slice(pos, pos + cut));
    pos += cut; first = false;
  }
  return out;
}

export function generateICS(events) {
  const enabled = events.filter((e) => e.enabled !== false);
  const stamp = fmtUTC(new Date());
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0",
    "PRODID:-//RosterCal v3.27//Emirates Crew Schedule//EN",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${CALENDAR_NAME}`,
    "X-WR-TIMEZONE:Asia/Dubai",
  ];
  for (const e of enabled) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${e.id}@rostercal.ek`);
    lines.push("SEQUENCE:1");
    lines.push(`DTSTAMP:${stamp}`);
    if (e.isAllDay) {
      const startOnly = e.date.replace(/-/g, "");
      const next = addDays(e.year, e.month, e.day, 1);
      lines.push(`DTSTART;VALUE=DATE:${startOnly}`);
      lines.push(`DTEND;VALUE=DATE:${dateKey(next.y, next.mo, next.d).replace(/-/g, "")}`);
    } else {
      lines.push(`DTSTART:${fmtUTC(e.startUtc)}`);
      lines.push(`DTEND:${fmtUTC(e.endUtc)}`);
    }
    lines.push(`SUMMARY:${escapeICS(e.summary)}`);
    if (e.location) lines.push(`LOCATION:${escapeICS(e.location)}`);
    lines.push(`DESCRIPTION:${escapeICS(e.description || "")}`);
    lines.push("STATUS:CONFIRMED");
    // Alarma SOLO en vuelos (3 h antes del report/salida). Nunca en días
    // libres, vacaciones o layovers: sonaría a las 22:00 del día anterior.
    if (e.kind === "flight") {
      lines.push("BEGIN:VALARM", "TRIGGER:-PT180M", "ACTION:DISPLAY", `DESCRIPTION:${escapeICS(e.summary)}`, "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function formatPreviewTime(dt, zone) {
  if (!dt) return "—";
  return new Intl.DateTimeFormat("es-ES", { timeZone: zone || HOME_ZONE, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(dt);
}
export { fmtUTC, fmtDubai, MONTH_NAMES };
