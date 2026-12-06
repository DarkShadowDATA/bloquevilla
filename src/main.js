import './modoprueba.js';   // primero: ?test=1 se recuerda (eventos como prueba) antes de que arranque la analítica
import Phaser from 'phaser';
import { cargarComunidad } from './comunidad.js';
import './i18n.js';   // traduce los textos si el juego está en inglés
import { W, H, CRAZY } from './config.js';
import Boot from './scenes/Boot.js';
import Menu from './scenes/Menu.js';
import Game from './scenes/Game.js';
import Village from './scenes/Village.js';
import Shop from './scenes/Shop.js';
import Ranking from './scenes/Ranking.js';
import Logros from './scenes/Logros.js';
import Coleccion from './scenes/Coleccion.js';
import Estadisticas from './scenes/Estadisticas.js';
import { musica } from './musica.js';
import { mostrarGuia } from './guia.js';
import Aventura from './scenes/Aventura.js';
import Pozo from './scenes/Pozo.js';
import Carga from './scenes/Carga.js';
import Fondo from './scenes/Fondo.js';
import { cargaLista } from './carga.js';
import { startNube, onNube } from './nube.js';
import { sfx } from './sfx.js';

// Modo captura (?capture): el juego avanza cuadro por cuadro para grabar videos.
const CAPTURE = location.search.includes('capture');

function setupCapture(game) {
  window.__capture = true;
  window.__capTime = 0;
  window.__sfxLog = [];
  const begin = () => {
    game.loop.sleep();
    window.__capReady = true;
  };
  if (game.isBooted) begin(); else game.events.once('ready', begin);
  // Avanza n cuadros de dt milisegundos
  window.__step = (n = 1, dt = 1000 / 30) => {
    for (let i = 0; i < n; i++) {
      window.__capTime += dt;
      window.__stepping = true;
      game.step(window.__capTime + 1000, dt);
      window.__stepping = false;
    }
    return window.__capTime;
  };
  window.__frame = (q = 0.92) => game.canvas.toDataURL('image/jpeg', q);
}

async function start() {
  // Espera la fuente (máximo 1.5 s) para que el texto no cambie de golpe
  // (la hoja de Google Fonts ya no frena el primer dibujo del HTML: se espera aquí a que llegue y luego a la letra)
  const hoja = () => new Promise((r) => {
    const l = document.querySelector('link[href*="fonts.googleapis"]');
    if (!l || l.media === 'all' || l.sheet) return r();
    l.addEventListener('load', r); l.addEventListener('error', r);
  });
  try {
    await Promise.race([
      hoja().then(() => Promise.all([document.fonts.load('800 40px Poppins'), document.fonts.load('700 40px Poppins')])),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch (e) { /* sin fuentes web: usa la del sistema */ }

  const game = new Phaser.Game({
    type: location.search.includes('canvas') ? Phaser.CANVAS : Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#161c4e',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 1 },
    scene: [Boot, Menu, Game, Village, Shop, Ranking, Aventura, Logros, Coleccion, Estadisticas, Pozo, Carga, Fondo],
    render: { preserveDrawingBuffer: CAPTURE },
  });
  if (CAPTURE) setupCapture(game);
  // links de «Únete a la comunidad» (comunidad.json del estudio): después de arrancar, para no frenar la entrada a jugar
  if (!CAPTURE && !CRAZY) setTimeout(() => cargarComunidad(), 2500);
  window.addEventListener('pointerdown', () => { sfx.unlock(); musica.desbloquear(); }, { once: true });
  // Música según la pantalla: partidas (o jefe) y lo demás (pueblo)
  game.events.once('ready', () => game.scene.scenes.forEach((s) => s.events.on('create', () => {
    const k = s.scene.key;
    if (k === 'Boot') return;
    musica.modo(k === 'Game' ? (s.av && s.av.def && s.av.def.t === 'jefe' ? 'jefe' : 'juego') : 'pueblo');
  })));
  window.__game = game;
  if (CAPTURE) window.__guia = (s, id) => mostrarGuia(s, id);   // pruebas y videos
}

start();

// Cuenta DarkShadow (opcional): guardado en la nube y Tienda Shadow. Si cambia el guardado, el menú se vuelve a pintar.
if (!CRAZY && (!CAPTURE || location.search.includes('devapi'))) {   // en videos solo con el servidor local de prueba
  onNube(() => { const g = window.__game; if (g && g.scene.isActive('Menu')) g.scene.getScene('Menu').scene.restart(); });
  startNube();
}

// Jugar sin internet: guarda el juego en el celular (se instala con «Agregar a pantalla de inicio»)
if (!CRAZY && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window.self) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Las pantallas que no son la partida esperan a la segunda tanda de imágenes (escena Carga), si todavía no termina
{
  const start = Phaser.Scenes.ScenePlugin.prototype.start;
  Phaser.Scenes.ScenePlugin.prototype.start = function (key, data) {
    if (!cargaLista() && !CAPTURE && key !== 'Game' && key !== 'Carga' && key !== 'Boot' && key !== 'Fondo') return start.call(this, 'Carga', { next: key, data });
    return start.call(this, key, data);
  };
}
