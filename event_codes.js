// RosterCal v3 — event_codes.js
// Código -> qué es y cómo se convierte en evento.
// category: flight | training | standby | off | layover | general | unassigned
//   - "off": día libre / vacaciones. Evento de día completo.
//   - "unassigned": NO es un día libre. No genera evento de libre.
//     Se muestra en la vista previa como "sin asignación" para que la
//     usuaria lo vea, pero nunca se importa como libre.
//   - "general": duty con horas en el texto. Sin horas -> no se inventan:
//     se marca como no interpretado.
// isAllDay: true solo cuando el roster lo dice (00:01-00:00) o el código
//   es por definición de día completo.
export const EVENT_CODES = {
  // --- Días libres y vacaciones (día completo) ---
  XX:  { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  XXC: { title: "Día libre (compañía)", emoji: "🏠", category: "off", isAllDay: true },
  XXH: { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  XXP: { title: "Día libre (planificación)", emoji: "🏠", category: "off", isAllDay: true },
  XXR: { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  XXV: { title: "Día libre (visado)", emoji: "🏠", category: "off", isAllDay: true },
  DO:  { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  OFF: { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  ROF: { title: "Día libre solicitado", emoji: "🏠", category: "off", isAllDay: true },
  FP:  { title: "Día libre solicitado", emoji: "🏠", category: "off", isAllDay: true },
  RDO: { title: "Día libre de roster", emoji: "🏠", category: "off", isAllDay: true },
  // SDO (Scheduled Day Off, día libre programado): código estándar de
  // roster, como RDO/DO/GDO, que quedaba como no reconocido y el día no
  // se importaba (cazado en el ciclo 17). No choca con ningún aeropuerto
  // de la tabla.
  SDO: { title: "Día libre programado", emoji: "🏠", category: "off", isAllDay: true },
  GDO: { title: "Día libre garantizado", emoji: "🏠", category: "off", isAllDay: true },
  LIBRE: { title: "Día libre", emoji: "🏠", category: "off", isAllDay: true },
  VACACIONES: { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  PSB: { title: "Día libre (peer support)", emoji: "🏠", category: "off", isAllDay: true },
  LV:  { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  LLV: { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  AL:  { title: "Vacaciones anuales", emoji: "🏖️", category: "off", isAllDay: true },
  ANL: { title: "Vacaciones anuales", emoji: "🏖️", category: "off", isAllDay: true },
  VAC: { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  VA:  { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  LEAVE: { title: "Vacaciones", emoji: "🏖️", category: "off", isAllDay: true },
  EL:  { title: "Permiso de emergencia", emoji: "🏖️", category: "off", isAllDay: true },
  FI:  { title: "Permiso de emergencia", emoji: "🏖️", category: "off", isAllDay: true },
  SK:  { title: "Baja por enfermedad", emoji: "🏥", category: "off", isAllDay: true },
  SIC: { title: "Baja por enfermedad", emoji: "🏥", category: "off", isAllDay: true },
  SICK: { title: "Baja por enfermedad", emoji: "🏥", category: "off", isAllDay: true },
  // SL solo es baja por enfermedad (cazado en el ciclo 14: quedaba como
  // código no reconocido y el día no se importaba). No choca con SL21
  // (standby, que es su propio código en la tabla) ni con el patrón
  // ^SL\d de codeMetaFor, que exige un dígito detrás.
  SL:  { title: "Baja por enfermedad", emoji: "🏥", category: "off", isAllDay: true },
  ML:  { title: "Baja médica", emoji: "🏥", category: "off", isAllDay: true },
  ANN: { title: "Vacaciones anuales", emoji: "🏖️", category: "off", isAllDay: true },
  PL:  { title: "Permiso parental", emoji: "🏖️", category: "off", isAllDay: true },
  COMP: { title: "Día compensatorio", emoji: "🏠", category: "off", isAllDay: true },
  TOIL: { title: "Tiempo libre compensatorio (TOIL)", emoji: "🏠", category: "off", isAllDay: true },
  PH:  { title: "Día festivo", emoji: "🏠", category: "off", isAllDay: true },
  UL:  { title: "Permiso sin sueldo", emoji: "🏖️", category: "off", isAllDay: true },

  // --- SIN ASIGNACIÓN: no es libre, no genera evento de libre ---
  // (Antes NPA se trataba como día libre. Eso era peligroso: una
  //  tripulante podía creer que libraba un día en el que en realidad
  //  estaba disponible para que le asignaran un vuelo.)
  NPA: { title: "Sin asignación", emoji: "⚪", category: "unassigned", isAllDay: false },
  AVD: { title: "Día disponible", emoji: "📌", category: "unassigned", isAllDay: false },

  // --- Vuelta al trabajo: tampoco es un día libre ---
  RW:  { title: "Vuelta al trabajo", emoji: "📌", category: "general", isAllDay: false },
  RWS: { title: "Vuelta al trabajo", emoji: "📌", category: "general", isAllDay: false },

  // --- Formación: Art of Service (faltaban AJA1/AJA2 en v2) ---
  AJA1: { title: "Art of Service — Business, día 1", emoji: "📚", category: "training", isAllDay: false },
  AJA2: { title: "Art of Service — Business, día 2", emoji: "📚", category: "training", isAllDay: false },
  AYA1: { title: "Art of Service — Economy, día 1", emoji: "📚", category: "training", isAllDay: false },
  AYA2: { title: "Art of Service — Economy, día 2", emoji: "📚", category: "training", isAllDay: false },
  AJ:   { title: "Art of Service — Business", emoji: "📚", category: "training", isAllDay: false },

  // --- Formación genérica (cazado en el ciclo 7: "TRG 08:00-16:00" y
  // "CRM 09:00-13:00" quedaban como no interpretados aunque trajeran
  // horas; "SEP" se añadió en el ciclo 41 con una guarda en findCode:
  // es también la abreviatura de septiembre, así que solo vale como
  // código cuando detrás trae una hora y delante no viene un día
  // pelado — "13 SEP 08:00" sigue siendo el 13 de septiembre) ---
  TRG: { title: "Formación", emoji: "📚", category: "training", isAllDay: false },
  TRAINING: { title: "Formación", emoji: "📚", category: "training", isAllDay: false },
  CRM: { title: "CRM — gestión de recursos de cabina", emoji: "📚", category: "training", isAllDay: false },
  REFRESHER: { title: "Formación de refresco", emoji: "📚", category: "training", isAllDay: false },
  CBT: { title: "Formación por ordenador (CBT)", emoji: "📚", category: "training", isAllDay: false },
  ELRN: { title: "Formación en línea", emoji: "📚", category: "training", isAllDay: false },
  LPC: { title: "Chequeo de competencia (LPC)", emoji: "📚", category: "training", isAllDay: false },
  OPC: { title: "Chequeo de operador (OPC)", emoji: "📚", category: "training", isAllDay: false },
  REC: { title: "Formación recurrente", emoji: "📚", category: "training", isAllDay: false },
  // RECURRENT (la palabra completa, como la escribe a veces el roster:
  // "RECURRENT 08:00-16:00" quedaba como código no reconocido aunque
  // REC y TRAINING sí estaban en la tabla, cazado en el ciclo 23).
  RECURRENT: { title: "Formación recurrente", emoji: "📚", category: "training", isAllDay: false },
  CHK: { title: "Chequeo", emoji: "📚", category: "training", isAllDay: false },

  // --- Formación SEP / simulador / refrescos (patrón, ver codeMetaFor) ---
  // SEP es la formación de Safety and Emergency Procedures (ciclo 41:
  // "16-Dec-26 SEP 08:00-12:00" se perdía como código no reconocido;
  // la guarda de findCode evita que el mes de septiembre se lea como
  // código). GS es la Ground School, deletreada o con el código.
  SEP:  { title: "Formación SEP", emoji: "📚", category: "training", isAllDay: false },
  GS:   { title: "Ground School (formación)", emoji: "📚", category: "training", isAllDay: false },
  SIM:   { title: "Simulador", emoji: "📚", category: "training", isAllDay: false },
  SIMUL: { title: "Simulador", emoji: "📚", category: "training", isAllDay: false },
  "3877A": { title: "A380 y B777 — cualificación cruzada (AM)", emoji: "📚", category: "training", isAllDay: false },
  "38HW":  { title: "A380 High Density Workshop", emoji: "📚", category: "training", isAllDay: false },
  "38SRP": { title: "JCL Service Refresher A380 (PM)", emoji: "📚", category: "training", isAllDay: false },
  ACV:  { title: "Visita a aeronave", emoji: "📚", category: "training", isAllDay: false },
  ACVA: { title: "Visita A350", emoji: "📚", category: "training", isAllDay: false },
  "AS-I": { title: "Seguridad aérea — inicial", emoji: "📚", category: "training", isAllDay: false },
  CCI:  { title: "CRM inicial cabina", emoji: "📚", category: "training", isAllDay: false },
  CSRA: { title: "CSV Refresher (AM)", emoji: "📚", category: "training", isAllDay: false },
  CSTA: { title: "Cabin Supervisor Trainee (AM)", emoji: "📚", category: "training", isAllDay: false },
  CSTP: { title: "Cabin Supervisor Trainee", emoji: "📚", category: "training", isAllDay: false },
  "DG-I": { title: "Mercancías peligrosas — inicial", emoji: "📚", category: "training", isAllDay: false },
  FCP1:  { title: "First Class Plating (AM)", emoji: "📚", category: "training", isAllDay: false },
  FCP1A: { title: "First Class Plating (AM 2)", emoji: "📚", category: "training", isAllDay: false },
  FCP2A: { title: "First Class Plating (mediodía 2)", emoji: "📚", category: "training", isAllDay: false },
  FG:    { title: "Airwing SEP", emoji: "📚", category: "training", isAllDay: false },
  JP:    { title: "Business Class Upgrade — PM", emoji: "📚", category: "training", isAllDay: false },
  JP1:   { title: "Business Class Upgrade — PM día 1", emoji: "📚", category: "training", isAllDay: false },
  MFP:   { title: "My Flight Performance", emoji: "📚", category: "training", isAllDay: false },
  PSR:   { title: "Peer Support Refresher", emoji: "📚", category: "training", isAllDay: false },
  SRM:   { title: "Service Refresher (mediodía)", emoji: "📚", category: "training", isAllDay: false },
  SRFF:  { title: "Security Referral", emoji: "📚", category: "training", isAllDay: false },
  SYAB:  { title: "Ab-Initio Supy Crew", emoji: "📚", category: "training", isAllDay: false },
  YSR:   { title: "YC Service Refresher", emoji: "📚", category: "training", isAllDay: false },

  // --- Standby / reserva ---
  RSV:    { title: "Reserva standby", emoji: "⏳", category: "standby", isAllDay: false },
  // RESERVE (reserva, como lo escribe el roster en inglés: "Reserve
  // 08:00-16:00" quedaba como no interpretado y el día no se importaba,
  // cazado en el ciclo 20). Es el mismo duty que SBY/RSV/STBY.
  RESERVE: { title: "Reserva standby", emoji: "⏳", category: "standby", isAllDay: false },
  STBY:   { title: "Reserva standby", emoji: "⏳", category: "standby", isAllDay: false },
  SBY:    { title: "Reserva standby", emoji: "⏳", category: "standby", isAllDay: false },
  STANDBY: { title: "Reserva standby", emoji: "⏳", category: "standby", isAllDay: false },
  S12:    { title: "Standby desde las 12:00", emoji: "⏳", category: "standby", isAllDay: false },
  S17:    { title: "Standby desde las 17:00", emoji: "⏳", category: "standby", isAllDay: false },
  S21:    { title: "Standby desde las 21:00", emoji: "⏳", category: "standby", isAllDay: false },
  SD:     { title: "Stand Down (reserva)", emoji: "🛋️", category: "standby", isAllDay: false },
  SL21:   { title: "Standby de alta calidad (SL21)", emoji: "⏳", category: "standby", isAllDay: false },
  SO08:   { title: "Standby cualificación cruzada (08:00)", emoji: "⏳", category: "standby", isAllDay: false },
  SO21:   { title: "Standby cualificación cruzada (21:00)", emoji: "⏳", category: "standby", isAllDay: false },
  SAB700: { title: "Standby en aeropuerto (07:00)", emoji: "🛃", category: "standby", isAllDay: false },
  SQA0030: { title: "Standby en aeropuerto (00:30)", emoji: "🛃", category: "standby", isAllDay: false },
  SQA12:  { title: "Standby en aeropuerto (12:00)", emoji: "🛃", category: "standby", isAllDay: false },
  SQA2330: { title: "Standby en aeropuerto (23:30)", emoji: "🛃", category: "standby", isAllDay: false },

  // --- Otros duties ---
  // DUTY solo es un duty de tierra genérico (cazado en el ciclo 22:
  // "DUTY" solo o "DUTY 08:00" se tragaba como "sin asignación" en
  // silencio — la palabra está en NON_CODE_WORDS por la cabecera
  // "Duty End" — y "DUTY 08:00-16:00" quedaba como código no
  // reconocido). Con horas -> evento con horas en Dubái; sin horas ->
  // no se inventan, queda como no interpretado como el resto de duties
  // generales. La guarda de findCode evita que "Duty End" de la
  // cabecera Print se lea como un duty.
  DUTY: { title: "Duty (servicio de tierra)", emoji: "🏢", category: "general", isAllDay: false },
  // OFFICE (duty en oficina, como lo escribe el roster: "Office
  // 09:00-17:00" quedaba como código no reconocido; "Office duty" ya
  // salía por la DUTY de detrás, cazado en el ciclo 41).
  OFFICE: { title: "Duty en oficina", emoji: "🏢", category: "general", isAllDay: false },
  // SPLIT (duty partido: dos bloques con descanso entre medias,
  // "Split duty 08:00-12:00 14:00-18:00"; el §2 del parser crea los
  // dos eventos, cazado en el ciclo 41).
  SPLIT: { title: "Duty partido", emoji: "🏢", category: "general", isAllDay: false },
  // BRIEFING (el briefing previo al vuelo: con horas crea el evento;
  // sin horas queda como no interpretado en vez de "sin asignación",
  // que haría creer que el día está libre. En un día CON vuelo la
  // línea se filtra en el §1c, cazado en el ciclo 41).
  BRIEFING: { title: "Briefing", emoji: "📋", category: "general", isAllDay: false },
  IV:   { title: "Entrevista en oficina", emoji: "👔", category: "general", isAllDay: false },
  FAM:  { title: "Vuelo de familiarización", emoji: "🛫", category: "general", isAllDay: false },
  OBS:  { title: "Vuelo de observación", emoji: "🛫", category: "general", isAllDay: false },
  // MED NO es un código: es el aeropuerto de Medina (Asia/Riyadh). Se
  // añadió como "Cita médica" en el ciclo 12 y rompió el test del ciclo 9
  // ("MED (Medina): se deja como sin asignación"). Un día con MED y horas
  // se marca como "parece un vuelo" por la red de seguridad; nunca se
  // inventa una cita médica.
  O:    { title: "Duty en oficina", emoji: "🏢", category: "general", isAllDay: false },
  UIV:  { title: "Entrevista visado EE. UU.", emoji: "🛂", category: "general", isAllDay: false },
  UIV1: { title: "Entrevista visado EE. UU. (AM)", emoji: "🛂", category: "general", isAllDay: false },
  YSA:  { title: "Evaluación de servicio", emoji: "📋", category: "general", isAllDay: false },
  LAY:  { title: "Layover", emoji: "🏨", category: "layover", isAllDay: true },
  LAYOVER: { title: "Layover", emoji: "🏨", category: "layover", isAllDay: true },
  REST: { title: "Descanso en estación", emoji: "🏨", category: "layover", isAllDay: true },
  TURN: { title: "Turnaround", emoji: "🔄", category: "turnaround", isAllDay: false },
  // TURNAROUND a secas (ciclo 34): un día que solo dice "Turnaround"
  // es un día de servicio, no un día en blanco: sin este código caía
  // en "sin asignación" en silencio. Como LAYOVER, es un evento de
  // día completo sin horas inventadas. En un día CON vuelo, la línea
  // "Turnaround 45 min" es una nota de la operación y no se cuenta
  // dos veces: la revisión de códigos de un día con vuelo la filtra
  // (ver parseRoster §1c).
  TURNAROUND: { title: "Turnaround", emoji: "🔄", category: "turnaround", isAllDay: true },

  // --- Deadhead: traslado como pasajero. Sin vuelo ni horas no se
  // inventa nada: queda como no interpretado con el motivo. Con horas,
  // es un duty con horas (en Dubái, como el resto de duties de tierra). ---
  DH:  { title: "Deadhead (traslado como pasajero)", emoji: "🛫", category: "general", isAllDay: false },
  DHD: { title: "Deadhead (traslado como pasajero)", emoji: "🛫", category: "general", isAllDay: false },
};

// Patrones para códigos de formación que cambian cada año (C511, ER311,
// RCY71, 38xx, FAxx...). No se inventa la hora: si el texto trae horas,
// se usan; si no, el evento queda como no interpretado.
export function codeMetaFor(code) {
  if (!code) return null;
  const c = String(code).toUpperCase().trim();
  if (EVENT_CODES[c]) return { ...EVENT_CODES[c], code: c };
  if (/^AJA\d$/.test(c)) return { title: `Art of Service — Business, día ${c.slice(3)}`, emoji: "📚", category: "training", isAllDay: false, code: c };
  if (/^AYA\d$/.test(c)) return { title: `Art of Service — Economy, día ${c.slice(3)}`, emoji: "📚", category: "training", isAllDay: false, code: c };
  if (/^SQA\d{4}$/.test(c)) return { title: `Standby en aeropuerto (${c.slice(3, 5)}:${c.slice(5)})`, emoji: "🛃", category: "standby", isAllDay: false, code: c };
  if (/^S\d{2}$/.test(c)) return { title: `Standby desde las ${c.slice(1)}:00`, emoji: "⏳", category: "standby", isAllDay: false, code: c };
  if (/^(C5|C8|ER|FR|RCY|38|FA|FG|JP|SR|RMTA|ER5|ER8|ER9)\d/.test(c) || /^(C5|ER|RCY)\d/.test(c)) {
    return { title: `Formación SEP / aeronave (${c})`, emoji: "📚", category: "training", isAllDay: false, code: c };
  }
  if (/^SL\d/.test(c)) return { title: `Standby de alta calidad (${c})`, emoji: "⏳", category: "standby", isAllDay: false, code: c };
  if (/^SO\d/.test(c)) return { title: `Standby cualificación cruzada (${c})`, emoji: "⏳", category: "standby", isAllDay: false, code: c };
  // Los prefijos de abajo llevaban ANTES el patrón abierto (/^(AL|LV)/,
  // /^(SBY|...)/, /^XX/): cualquier palabra que empezara por AL se
  // convertía en vacaciones — "ALOJAMIENTO" (la línea del hotel de la
  // página Trip), "ALWAYS" o "LVIV" creaban un falso día libre en el
  // calendario (cazado en el ciclo 15). Ahora exigen solo dígitos
  // detrás (AL1, LV2, SBY12) o, en XX, un solo dígito (XX1):
  // los códigos exactos (AL, LV, XX, SBY...) ya los cubre la tabla.
  // El patrón de XX NO acepta letra detrás: "XXX" es el marcador de
  // aeropuerto desconocido en aviación y se leía como día libre
  // (cazado en el ciclo 23: una línea de vuelo a aeropuertos
  // desconocidos, "STD 13 Dec 2026, 08:15 XXX YYY 12:50 EK185",
  // creaba un "Día libre (XXX)"). Las variantes de XX con letra
  // (XXC, XXH, XXP, XXR, XXV) están todas en la tabla.
  if (/^(SBY|ASBY|ESBY|HSBY)(-\d+|\d+)?$/.test(c)) return { title: `Reserva standby (${c})`, emoji: "⏳", category: "standby", isAllDay: false, code: c };
  if (/^(AL|LV)\d+$/.test(c)) return { title: `Vacaciones (${c})`, emoji: "🏖️", category: "off", isAllDay: true, code: c };
  if (/^XX\d$/.test(c)) return { title: `Día libre (${c})`, emoji: "🏠", category: "off", isAllDay: true, code: c };
  return null;
}
