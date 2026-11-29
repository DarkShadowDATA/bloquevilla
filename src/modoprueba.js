// Modo prueba que se recuerda (para que las visitas de Alejandro y de la mente maestra no cuenten).
// ?test=1 → guarda ds_test=1 en este navegador y desde ahí todo evento sale como prueba; ?test=0 lo quita.
// Se carga ANTES que todo (primer import de main.js) para que la analítica del estudio (src/dsev.js, que no se toca)
// ya lo vea al arrancar: usa su marca de siempre, ds_yo («este navegador no cuenta»).
const Q = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(); } })();
try {
  if (Q.get('test') === '1') { localStorage.setItem('ds_test', '1'); localStorage.setItem('ds_yo', '1'); }
  else if (Q.get('test') === '0') { localStorage.removeItem('ds_test'); localStorage.removeItem('ds_yo'); }
} catch (e) { /* sin almacenamiento: solo cuenta el ?test de esta visita */ }

/** ¿Este navegador está en modo prueba? (?test=1 recordado, ?yo=1 o ?test en esta visita) */
export const esPrueba = () => {
  if (Q.get('test') === '0') return false;
  try { if (localStorage.getItem('ds_test') === '1' || localStorage.getItem('ds_yo') === '1') return true; } catch (e) { /* nada */ }
  return Q.get('test') === '1' || Q.has('yo');
};
