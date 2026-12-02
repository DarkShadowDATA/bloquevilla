// game_30s: una sola vez por visita, cuando la persona lleva 30 s jugando DE VERDAD:
// partida en curso (no terminada), pestaña visible y al menos un toque en esta visita (los robots abren y se van sin tocar).
// Va a la analítica del estudio (web_events) y a la propia (tiempo con tipo 'juego_30s').
import { dsTrack } from './dsev.js';
import { track } from './stats.js';

const META = 30;
let jugado = 0, enviado = false, toco = false;
try { window.addEventListener('pointerdown', () => { toco = true; }, { capture: true, passive: true }); } catch (e) { /* sin ventana */ }

/** Llamar en cada cuadro de la partida con el delta en ms y si la partida sigue en curso. */
export function contarJuego(deltaMs, enCurso) {
  if (enviado || !enCurso || !toco || deltaMs > 1000) return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  jugado += deltaMs / 1000;
  if (jugado < META) return;
  enviado = true;
  dsTrack('game_30s', 'bloquevilla');
  track('tiempo', { tipo: 'juego_30s', s: Math.round(jugado) });
}
