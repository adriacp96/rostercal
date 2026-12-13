// RosterCal v3 — bookmarklet "Roster → Calendario"
// Para usar DENTRO de la vista Print/email del portal, con la sesión ya iniciada.
// Copia el texto del roster al portapapeles. Después abre RosterCal y pégalo
// en la tarjeta Magic, en "¿No llegó el roster? Pégalo a mano". No pide login,
// no sube nada a ningún servidor. (El flujo de 1 toque es el marcador
// "🪄 Magic Roster" de rostercal.click; este es el plan B si no lo tienes.)
//
// Instalación en Safari (iPhone):
//   1. Crea un marcador de cualquier página.
//   2. Edítalo, borra su dirección y pega el código de abajo.
//   3. Ponle el nombre "Roster → Calendario".
// Uso: en la vista Print del roster, abre el marcador desde Marcadores.
javascript:(async function(){try{await navigator.clipboard.writeText(document.body.innerText);alert('Roster copiado. Abre RosterCal y pégalo en la tarjeta, en «¿No llegó el roster? Pégalo a mano».');}catch(e){alert('No se pudo copiar: selecciona el texto a mano.');}})();
