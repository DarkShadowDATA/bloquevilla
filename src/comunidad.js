// Misión de una sola vez «Únete a la comunidad»: un botón por red del estudio (Discord, Telegram, WhatsApp).
// Cada botón abre su link en pestaña nueva y da su premio la PRIMERA vez que se toca (es por confianza: no se puede
// comprobar que se unió). Los links salen de https://darkshadow-studios.com/comunidad.json
// ({"discord":"…","telegram":"…","whatsapp":"…"}). Si el archivo no carga: Discord y Telegram de respaldo; WhatsApp solo si el archivo lo marca activo.
// Premio chico del juego (ladrillos); nunca Shadow ni nada que dé ventaja en ranking, reto o Pozo.
import { save, persist } from './save.js';
import { track } from './stats.js';

export const URL_COMUNIDAD = 'https://darkshadow-studios.com/comunidad.json';
// Links de respaldo (si el archivo no carga o trae la red vacía). WhatsApp NO tiene respaldo: queda APAGADO hasta que
// Alejandro confirme (la comunidad está a su número personal) y solo sale si comunidad.json lo marca activo explícitamente.
export const RESPALDO = { discord: 'https://discord.gg/7pUXuTXvxk', telegram: 'https://t.me/darkshadowstudios' };
export const DISCORD_FIJO = RESPALDO.discord;
export const PREMIO_COMUNIDAD = 25;   // ladrillos por red (lo de una misión media)
export const REDES = {
  discord: { nombre: 'Discord', color: 0x5865f2 },
  telegram: { nombre: 'Telegram', color: 0x2aa3df },
  whatsapp: { nombre: 'WhatsApp', color: 0x25b863 },
};
const ORDEN = ['discord', 'telegram', 'whatsapp'];
// solo links con forma de cada red (como Piñatazo); cualquier otro se ignora
const FORMA = {
  discord: /^https:\/\/(discord\.gg|(www\.)?discord\.com\/invite)\/[\w-]+\/?$/i,
  telegram: /^https:\/\/t\.me\/[\w+/-]+\/?$/i,
  whatsapp: /^https:\/\/(chat\.whatsapp\.com\/[\w-]+|wa\.me\/[\w+-]+|(www\.)?whatsapp\.com\/channel\/[\w-]+)\/?$/i,
};

let links = { ...RESPALDO };   // mientras carga (o si falla): los de respaldo
let pedido = null;

/** Lee una red del archivo. Acepta "red": "url", "red": {"url", "activo"}, "red_activo": bool, "activo": {"red": bool}
 *  y, solo para WhatsApp, "activo": false a secas. Devuelve { url, activo } (activo: true / false / undefined = no dice). */
export function leerRed(j, k) {
  let url = j && j[k], activo;
  if (url && typeof url === 'object') { activo = url.activo ?? url.active; url = url.url || url.link; }
  if (typeof j[k + '_activo'] === 'boolean') activo = j[k + '_activo'];
  if (j.activo && typeof j.activo === 'object' && typeof j.activo[k] === 'boolean') activo = j.activo[k];
  if (k === 'whatsapp' && j.activo === false) activo = false;
  url = typeof url === 'string' ? url.trim() : '';
  return { url: FORMA[k].test(url) ? url : '', activo };
}

/** Qué redes se muestran según el archivo (puro, para probarlo). */
export function redesDe(j) {
  const n = {};
  for (const k of ORDEN) {
    const { url, activo } = leerRed(j || {}, k);
    if (activo === false) continue;                          // apagada en el archivo
    if (k === 'whatsapp') { if (url && activo === true) n[k] = url; continue; }   // WhatsApp: solo si dice activo
    n[k] = url || RESPALDO[k];
  }
  return n;
}

/** Pide los links una vez por sesión (máx. 4 s). Nunca falla: si no hay archivo, quedan los de respaldo. */
export function cargarComunidad() {
  if (pedido) return pedido;
  pedido = (async () => {
    try {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tm = setTimeout(() => ctl && ctl.abort(), 4000);
      const r = await fetch(URL_COMUNIDAD, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined });
      clearTimeout(tm);
      if (!r.ok) throw new Error('sin archivo');
      links = redesDe(await r.json());
    } catch (e) { /* se quedan los de respaldo */ }
    return links;
  })();
  return pedido;
}

/** Redes que se muestran (con link), en orden. */
export const redesVisibles = () => ORDEN.filter((k) => links[k]).map((k) => ({ id: k, url: links[k], ...REDES[k], hecha: !!(save.comunidad && save.comunidad[k]) }));
/** ¿Hay alguna red sin tocar que todavía no haya visto en Misiones? (aviso «NUEVO» discreto en el menú) */
export const comunidadPendiente = () => redesVisibles().some((r) => !r.hecha && !(save.comunidadVista || []).includes(r.id));

/** Abre la red en pestaña nueva y, si es la primera vez, da el premio. Devuelve los ladrillos dados (0 si ya estaba). */
export function unirse(id) {
  const url = links[id];
  if (!url) return 0;
  let w = null;
  try { w = window.open(url, '_blank'); if (w) w.opener = null; } catch (e) { /* bloqueado */ }
  let enMarco = true;
  try { enMarco = window.top !== window.self; } catch (e) { /* itch */ }
  if (!w && !enMarco) { setTimeout(() => { location.href = url; }, 50); }
  if (!save.comunidad) save.comunidad = {};
  const primera = !save.comunidad[id];
  track('compartir', { tipo: 'comunidad', red: id, primera });
  if (!primera) return 0;
  save.comunidad[id] = true;
  save.bricks += PREMIO_COMUNIDAD;
  persist();
  return PREMIO_COMUNIDAD;
}
