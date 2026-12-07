import Phaser from 'phaser';
import {
  W, H, N, CELL, BX, BY, TRAY_Y, SLOTS, TRAY_CELL, COLORS, HEX, SCORE, BRICKS, NOMBRE_TEMA,
  COMBO_GRACE, LINES_PER_OFFER, conArt, BUILDINGS, TEMAS_IMG, TIEMPO, ORO, PELIGRO, CRAZY,
} from '../config.js';
import { size, canPlace, anyFit, makeTray, makeTrayChica, findLines, rotate } from '../pieces.js';
import { save, persist, isBuilt, today, ayer } from '../save.js';
import { generarReto, RETO_PREMIO } from '../reto.js';
import { generarAcertijo, ACERTIJO_PREMIO } from '../acertijo.js';
import { EVENTO, eventoActivo, sumarFlores, temaBloques } from '../evento.js';
import { sfx, vibe } from '../sfx.js';
import { POWERS, RARITY, rollOffer } from '../powers.js';
import { txt, background, icon, button, toast, floatText, chip, confetti, marco, backBtn } from '../ui.js';
import { botonMasJuegos } from '../masjuegos.js';
import { contarJuego } from '../juego30.js';
import { track, trackPrimeraPieza, entraDirecto } from '../stats.js';
import { dsTrack } from '../dsev.js';
import { rngDe, barajar } from '../rng.js';
import { compartirReto, pedirApodo } from '../share.js';
import { enviarPuntaje } from '../ranking.js';
import { extraLadrillos, oroChance, turnosBomba, maxPoderes, oroLadrillos, martilloGratis } from '../bonos.js';
import { avanzar, textoMision } from '../misiones.js';
import { contar } from '../logros.js';
import { medalla } from './Logros.js';
import { empezarPrueba, terminarPrueba, precioTema } from '../prueba.js';
import { pozoNew, pozoPlay } from '../pozo-core.js';
import { terminarPozo } from '../pozo.js';
import { mostrarGuia, guiaVista } from '../guia.js';
import { NIVELES, JEFES, AVISO_NUEVO, textoObjetivo, iconoObjetivo, calcularEstrellas, guardarResultado, PISTA_COMBO, EXTRAS, PREMIO_EXTRA, extraDe, extraHecho, cobrarExtra } from '../aventura.js';

export default class Game extends Phaser.Scene {
  constructor() { super('Game'); }

  create(data) {
    dsTrack('game_started', 'bloquevilla');   // analítica anónima del estudio: empezó una partida (cualquier modo)
    this.reto = data && data.reto === true ? generarReto(today()) : data && data.acertijo === true ? generarAcertijo(today()) : null;   // Reto o Acertijo del día
    this.acertijo = !!(this.reto && this.reto.tipo === 'acertijo');
    this.vs = !this.reto && data && data.vs ? data.vs : null;   // reto de un amigo: {s, p, n, m}
    this.nivel = !this.reto && !this.vs && data && Number.isInteger(data.nivel) ? data.nivel : null;   // Modo Aventura
    this.pozo = !this.reto && !this.vs && this.nivel == null && data && data.pozo ? data.pozo : null;   // Reto semanal (antes Pozo): {attemptId, seed}
    this.pz = null; this.pzMoves = [];
    this.av = null;
    this.tiempo = !this.reto && !this.pozo && !!data && (data.modo === 'tiempo' || (this.vs && this.vs.m === 't'));
    this.semilla = this.vs ? this.vs.s : this.nivel != null ? 7000 + this.nivel * 131 + (data.intento || 0) : Math.floor(Math.random() * 1e9);
    this.trayN = 0;
    this.ofertaN = 0;
    this.superado = false;
    this.tiempoRest = TIEMPO.dur;
    this.tiempoOn = false;
    this.tiempoTick = null;
    this.atorado = false;
    this.summaryShown = false;
    this.bombas = {};          // casilla (r*N+c) -> jugadas que le quedan
    this.bombaTxt = {};
    this.bombasNuevas = new Set();
    this.tickPendiente = false;
    this.bombasDesactivadas = 0;
    this.causa = '';
    this.t0 = this.time.now;
    this.hintTiempo = null;
    this.timerBar = null;
    this.timerText = null;
    // La escena se reutiliza entre partidas: borra referencias a objetos de la partida anterior
    this.comboText = null;
    this.comboFrame = null;
    this.tema = null;
    this.stuckHint = null;
    this.endBtn = null;
    this.modeHint = null;
    this.retoText = null;
    this.florChip = null;
    this.board = Array.from({ length: N }, () => Array(N).fill(null));
    this.sprites = Array.from({ length: N }, () => Array(N).fill(null));
    this.score = 0;
    this.runBricks = 0;
    this.combo = 0;
    this.miss = 0;
    this.linesTotal = 0;
    this.nextOffer = LINES_PER_OFFER;
    this.offerPending = false;
    this.powers = [];
    this.doubleBricks = false;
    this.undoSnap = null;
    this.busy = false;
    this.over = false;
    this.mode = null;
    this.drag = null;
    this.pieces = [];

    background(this, 'bg_game', 'grad_game');
    this.evento = eventoActivo();
    if (this.evento) {
      // papel picado arriba del tablero
      [W * 0.25, W * 0.75].forEach((x, i) => {
        const pp = this.add.image(x, 0, 'deco_papel_picado').setOrigin(0.5, 0).setAlpha(0.8);
        pp.setDisplaySize(W / 2 + 20, (W / 2 + 20) * (pp.height / pp.width));
        this.tweens.add({ targets: pp, angle: { from: -1, to: 1 }, duration: 1700 + i * 250, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      });
    }
    this.buildHud();
    this.buildBoard();
    this.buildTray();
    if (!this.reto && !this.tiempo && !this.pozo) this.buildPowersBar();
    else this.powerSlots = [];

    this.fx = {};
    COLORS.forEach((c) => {
      this.fx[c] = this.add.particles(0, 0, 'fx_square', {
        lifespan: 750, speed: { min: 250, max: 780 }, angle: { min: 0, max: 360 },
        scale: { start: 1.1, end: 0 }, gravityY: 1500, rotate: { min: 0, max: 360 },
        tint: [HEX[c], 0xffffff], emitting: false,
      }).setDepth(30);
    });
    this.petalos = this.add.particles(0, 0, 'fx_dot', {
      lifespan: 1400, speed: { min: 120, max: 520 }, angle: { min: 200, max: 340 }, gravityY: 520,
      scale: { start: 0.9, end: 0.3 }, tint: [0xff9a0f, 0xffc21f, 0xff6a00, 0xff5fa8], emitting: false,
    }).setDepth(32);
    this.sparks = this.add.particles(0, 0, 'fx_star', {
      lifespan: 700, speed: { min: 80, max: 360 }, scale: { start: 1.2, end: 0 },
      tint: [0xffe680, 0xffffff], emitting: false,
    }).setDepth(31);

    // Combos que escalan: fuego desde x4, arcoíris desde x6
    const edge = new Phaser.Geom.Rectangle(BX - 22, BY - 22, N * CELL + 44, N * CELL + 44);
    const flame = (tint) => this.add.particles(0, 0, 'fx_dot', {
      emitZone: { type: 'edge', source: edge, quantity: 140 },
      lifespan: { min: 450, max: 950 }, speedY: { min: -380, max: -120 }, speedX: { min: -60, max: 60 },
      scale: { start: 1.3, end: 0.1 }, alpha: { start: 0.55, end: 0 }, tint, blendMode: 'ADD',
      frequency: 8, quantity: 1, emitting: false,   // más suave (foro de itch: distraía)
    }).setDepth(3);
    this.fire = flame([0xff4e1f, 0xff9a2e, 0xffd84a]);
    this.rainbow = flame([0xff5a5f, 0xffa62b, 0xffd93d, 0x6bcb77, 0x4d96ff, 0x9b5de5, 0xf15bb5]);
    this.comboFrame = this.add.graphics().setDepth(4);
    this.time.addEvent({ delay: 600, loop: true, callback: () => this.brilloOro() });

    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);

    // Guarda la partida al salir (celular suspendido, cambio de app, pestaña cerrada o ir al menú)
    const guardar = () => this.guardarPartida();
    const alOcultar = () => { if (document.visibilityState === 'hidden') guardar(); };
    document.addEventListener('visibilitychange', alOcultar);
    window.addEventListener('pagehide', guardar);
    this.events.once('shutdown', () => {
      guardar();
      document.removeEventListener('visibilitychange', alOcultar);
      window.removeEventListener('pagehide', guardar);
    });

    // ¿Hay una partida a medias? Se retoma tal cual
    const p = save.partida;
    if (!this.reto && !this.tiempo && !this.vs && this.nivel == null && !this.pozo && !window.__capture && p && p.v === 1 && !(data && data.nueva)) {
      this.pruebaTema = empezarPrueba(false, true);
      this.reanudar(p);
      return;
    }
    if (!this.reto && !this.tiempo && !this.vs && this.nivel == null && !this.pozo && save.partida) { save.partida = null; persist(); }
    // Tema del día (prestado por una partida): normal, Contrarreloj y retos de amigos
    this.pruebaTema = empezarPrueba(!this.reto && this.nivel == null && !this.pozo, false);
    if (this.pruebaTema) track('prueba', { tema: this.pruebaTema });

    if (save.pendingPower && !this.reto && !this.tiempo && !this.vs && this.nivel == null && !this.pozo) {
      this.powers.push(save.pendingPower);
      save.pendingPower = null;
      persist();
    }
    // Poderes comprados en la tienda para esta partida
    if (!this.reto && !this.tiempo && !this.vs && this.nivel == null && !this.pozo && save.proximos.length) {
      const n0 = this.powers.length;
      while (this.powers.length < maxPoderes() && save.proximos.length) this.powers.push(save.proximos.shift());
      persist();
      if (this.powers.length > n0) this.time.delayedCall(500, () => toast(this, `Traes ${this.powers.length - n0 === 1 ? 'un poder' : 'dos poderes'} de la tienda`, 352, 2200));
    }
    // Biblioteca (zona 3): un Martillo gratis en cada partida normal, si queda espacio
    if (!this.reto && !this.tiempo && !this.vs && this.nivel == null && !this.pozo && martilloGratis() && this.powers.length < maxPoderes()) this.powers.push('martillo');
    if (this.reto) {
      this.iniciarReto();
      return;
    }
    if (this.nivel != null) this.iniciarAventura(data);
    if (this.pozo) {
      // Reto semanal: las piezas y los puntos salen de pozo-core.js (lo mismo que el servidor usa para validar)
      this.pz = pozoNew(this.pozo.seed);
      this.nextOffer = Infinity;
      this.recordText.setText('🏆 Reto semanal · sin poderes').setColor('#ffd93d');
    }
    this.renderPowers();
    this.newTray(true);
    if (this.pozo) return;
    if (this.tiempo) { this.iniciarTiempo(); return; }
    if (this.nivel != null) return;
    this.guardarPartida();

    if (save.games === 0) {
      // Quien llega de un anuncio o de una red juega sin ventanas: solo el aviso y una manita que señala qué arrastrar
      if (!window.__capture && !guiaVista('basico') && !entraDirecto()) this.time.delayedCall(400, () => mostrarGuia(this, 'basico', { auto: true }));
      else {
        this.time.delayedCall(500, () => toast(this, 'Arrastra una pieza al tablero', 352, 2600));
        if (!window.__capture) this.manita();
      }
    }
  }

  // Manita que va de la bandeja al tablero hasta que pone la primera pieza
  manita() {
    const p = this.pieces && this.pieces[1];
    if (!p) return;
    // «dedo» dibujado (círculo blanco con aro), no depende de que el celular tenga emojis
    const x0 = SLOTS[1] + 30, y0 = TRAY_Y + 40;
    const m = this.add.container(x0, y0).setDepth(250);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25); g.fillCircle(4, 6, 38);
    g.fillStyle(0xffffff, 0.95); g.fillCircle(0, 0, 38);
    g.lineStyle(8, 0x6a4be0, 1); g.strokeCircle(0, 0, 38);
    m.add(g);
    this.tweens.add({ targets: m, x: W / 2 + 30, y: 860, duration: 1100, ease: 'Sine.InOut', yoyo: false, repeat: -1, repeatDelay: 450, hold: 250,
      onRepeat: () => m.setPosition(x0, y0) });
    this.manitaObj = m;
  }

  pintarRecord() {
    const rec = this.tiempo ? save.tiempo.record : save.record;
    if (this.score > rec) {
      this.recordText.setText(`¡Nuevo récord! ${this.score.toLocaleString('es-MX')}`).setColor('#ffd93d');
      if (!this.recordRoto && !this.over) {
        this.recordRoto = true;
        this.time.delayedCall(450, () => {
          if (this.over) return;
          floatText(this, W / 2, BY - 30, '¡NUEVO RÉCORD!', 76, '#ffd93d', '#6a3a08');
          confetti(this, W / 2, 420, 50);
          sfx.build();
        });
      }
    } else {
      this.recordText.setText(`${this.tiempo ? `Récord 60 s: ${rec.toLocaleString('es-MX')}` : `Récord ${rec.toLocaleString('es-MX')}`} · faltan ${(rec - this.score).toLocaleString('es-MX')}`);
    }
  }

  // ---------- Construcción de la pantalla ----------
  buildHud() {
    backBtn(this, () => this.scene.start(this.nivel != null ? 'Aventura' : 'Menu'), 92, 215);
    this.scoreText = txt(this, W / 2, 205, '0', 88, '#ffffff', { stroke: '#141432', strokeW: 10 });
    this.recordText = txt(this, W / 2, 285, this.tiempo ? `Récord 60 s: ${save.tiempo.record.toLocaleString('es-MX')}` : `Récord ${save.record.toLocaleString('es-MX')}`, 28, '#b8b8e0', { weight: '700' });
    if (this.vs) this.recordText.setText(`Reto de ${this.vs.n}: ${this.vs.p.toLocaleString('es-MX')}`).setColor('#ffd93d');
    this.brickChip = chip(this, 905, 215, 230, 'ui_ladrillo', save.bricks);
    if (this.evento) {
      this.florChip = chip(this, 905, 305, 230, 'ui_flor', save.muertos.tema ? save.muertos.flores : `${save.muertos.flores}/${EVENTO.meta}`);
      this.florChip.setScale(0.8);
    }
  }

  buildBoard() {
    const g = this.add.graphics();
    g.fillStyle(0x0e1238, 0.9);
    g.fillRoundedRect(BX - 22, BY - 22, N * CELL + 44, N * CELL + 44, 34);
    g.fillStyle(0x262c66, 1);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) g.fillRoundedRect(BX + c * CELL + 5, BY + r * CELL + 5, CELL - 10, CELL - 10, 14);
    this.modeFrame = this.add.graphics().setDepth(4);
    this.ghost = this.add.graphics().setDepth(6);
    // Poderes de casilla: al pasar el ratón (o al dejar el dedo y moverlo) se marca el área; se usa al soltar sobre el tablero
    this.areaG = this.add.graphics().setDepth(12);
    this.add.zone(BX, BY, N * CELL, N * CELL).setOrigin(0).setInteractive().on('pointerdown', (p) => {
      if (!this.mode || this.mode.target !== 'cell' || this.busy) return;
      this.apuntando = true;
      this.apuntar(p);
    });
  }

  buildTray() {
    const g = this.add.graphics();
    g.fillStyle(0x0e1238, 0.7);
    g.fillRoundedRect(60, 1320, 960, 300, 36);
  }

  buildPowersBar() {
    txt(this, W / 2, 1655, 'PODERES · duran esta partida', 26, '#a8a8d8', { weight: '700' });
    this.powerSlots = (maxPoderes() > 2 ? [320, 540, 760] : [430, 650]).map((x, i) => {
      const c = this.add.container(x, 1785);
      c.setInteractive(new Phaser.Geom.Rectangle(-90, -90, 180, 180), Phaser.Geom.Rectangle.Contains);
      c.on('pointerdown', () => this.activatePower(i));
      return c;
    });
  }

  renderPowers() {
    this.powerSlots.forEach((c, i) => {
      c.removeAll(true);
      const id = this.powers[i];
      const g = this.add.graphics();
      if (!id) {
        g.lineStyle(4, 0x5a5e9a, 1);
        g.strokeRoundedRect(-80, -80, 160, 160, 28);
        c.add(g);
        c.add(txt(this, 0, 0, '+', 60, '#5a5e9a'));
        return;
      }
      const rar = RARITY[POWERS[id].rarity];
      const active = this.mode && this.mode.index === i;
      g.fillStyle(active ? 0xfff2b0 : 0x1a1e4e, 1);
      g.fillRoundedRect(-80, -80, 160, 160, 28);
      g.lineStyle(active ? 10 : 6, active ? 0xffd23f : rar.color, 1);
      g.strokeRoundedRect(-80, -80, 160, 160, 28);
      c.add(g);
      c.add(icon(this, 0, -14, 'pw_' + id, 104));
      c.add(txt(this, 0, 56, POWERS[id].name, POWERS[id].name.length > 10 ? 18 : 24, active ? '#3c2a00' : '#ffffff', { weight: '700' }));
      if (active) this.tweens.add({ targets: c, scale: 1.06, duration: 300, yoyo: true, repeat: -1 });
      else { this.tweens.killTweensOf(c); c.setScale(1); }
    });
  }

  blockTex(color) {
    if (color === 'gold') return 'block_gold';
    if (['hielo', 'hielo2', 'bomba', 'hueco', 'cadv', 'cadh', 'tierra'].includes(color)) return 'blk_' + color;
    const tema = this.tema || (this.tema = this.pruebaTema || temaBloques(isBuilt('pozo')));
    if (tema === 'agua') return 'water_' + ((COLORS.indexOf(color) % 3) + 1);
    if (tema === 'muertos') return 'muertos_' + ((COLORS.indexOf(color) % 4) + 1);
    if (TEMAS_IMG.includes(tema)) return tema + '_' + color;
    return 'block_' + color;
  }

  cellXY(r, c) {
    return { x: BX + c * CELL + CELL / 2, y: BY + r * CELL + CELL / 2 };
  }

  addBlock(r, c, color, pop) {
    const { x, y } = this.cellXY(r, c);
    const im = this.add.image(x, y, this.blockTex(color)).setDisplaySize(CELL, CELL).setDepth(10);
    const s = im.scaleX;
    if (pop) {
      im.setScale(s * 0.7);
      this.tweens.add({ targets: im, scaleX: s, scaleY: s, duration: 220, ease: 'Back.Out' });
    }
    this.sprites[r][c] = im;
    if (color === 'bomba') this.dibujarBomba(r, c);
  }

  // ---------- Piezas ----------
  makePiece(def, slot, animate) {
    const { rows, cols } = size(def.cells);
    const c = this.add.container(SLOTS[slot], TRAY_Y).setDepth(20);
    def.cells.forEach(([r, cc], k) => {
      const im = this.add.image((cc - (cols - 1) / 2) * TRAY_CELL, (r - (rows - 1) / 2) * TRAY_CELL, this.blockTex(k === def.gold ? 'gold' : def.color));
      im.setDisplaySize(TRAY_CELL, TRAY_CELL);
      c.add(im);
    });
    const piece = { cells: def.cells, color: def.color, gold: def.gold, rows, cols, c, slot, used: false };
    c.setInteractive(new Phaser.Geom.Rectangle(-150, -105, 300, 210), Phaser.Geom.Rectangle.Contains);
    c.on('pointerdown', (p) => this.startDrag(piece, p));
    if (animate) {
      c.x += 900;
      this.tweens.add({ targets: c, x: SLOTS[slot], duration: 380, delay: slot * 70, ease: 'Back.Out' });
    }
    return piece;
  }

  newTray(animate) {
    if (this.pozo) {
      this.pieces.forEach((p) => p.c && p.c.destroy());
      this.pieces = this.pz.tray.map((d, i) => this.makePiece({ cells: d.cells.map((x) => [...x]), color: d.color }, i, animate));
      return;
    }
    if (this.reto) {
      if (this.pieces.length && this.pieces.every((p) => p.used)) this.time.delayedCall(700, () => this.finReto());
      return;
    }
    this.pieces.forEach((p) => p.c && p.c.destroy());
    // Cada tanda sale de la semilla de la partida: un amigo con el mismo link recibe las mismas piezas
    const rnd = rngDe(`${this.semilla}:t${this.trayN++}`);
    this.spawnPeligros(rnd);
    // Ayuda al novato: en sus 3 primeras partidas clásicas, la primera bandeja trae solo piezas chicas (1 a 3 cuadritos)
    const novato = this.trayN === 1 && save.games < 3 && !this.tiempo && !this.vs && !this.av;
    if (novato) this.avisoFila = true;
    const defs = novato ? makeTrayChica(rnd) : makeTray(this.board, rnd, !!(this.av && this.av.def.raras), this.av ? this.av.base : null);
    if (rnd() < (this.av && this.av.def.oro != null ? this.av.def.oro : oroChance())) {
      const d = defs[Math.floor(rnd() * defs.length)];
      d.gold = Math.floor(rnd() * d.cells.length);
      if (!save.oroVisto && !window.__capture) {
        save.oroVisto = true;
        persist();
        this.time.delayedCall(2800, () => toast(this, '¡Bloque DORADO! Limpia su línea para ganar ladrillos extra', this.tiempo ? 1655 : 352, 2800));
      }
    }
    this.pieces = defs.map((d, i) => this.makePiece(d, i, animate));
  }

  // Brillos de vez en cuando sobre los bloques dorados del tablero
  brilloOro() {
    const list = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (this.board[r][c] === 'gold') list.push([r, c]);
    if (!list.length || !this.sparks) return;
    const [r, c] = list[Math.floor(Math.random() * list.length)];
    const { x, y } = this.cellXY(r, c);
    this.sparks.explode(2, x + Phaser.Math.Between(-30, 30), y + Phaser.Math.Between(-30, 30));
  }

  premioOro(oros) {
    const n = oros.length;
    oros.forEach(([r, c], i) => {
      const { x, y } = this.cellXY(r, c);
      this.time.delayedCall(i * 90, () => {
        this.sparks.explode(16, x, y);
        this.fx.yellow.explode(10, x, y);
      });
    });
    const { x, y } = this.cellXY(oros[0][0], oros[0][1]);
    this.addScore(ORO.puntos * n);
    this.addBricks(oroLadrillos() * n, x, y);
    this.time.delayedCall(260, () => {
      floatText(this, W / 2, BY + 120, `¡ORO! +${oroLadrillos() * n}`, 90, '#ffe14a', '#7a3d00');
      this.cameras.main.flash(140, 255, 220, 90);
      sfx.coin();
      this.time.delayedCall(120, () => sfx.coin());
    });
  }

  startDrag(piece, p) {
    if (this.busy || this.over || piece.used) return;
    if (this.tiempo && !this.tiempoOn) this.arrancarTiempo();
    if (this.mode) {
      if (this.mode.id === 'girar') this.applyGirar(piece);
      return;
    }
    // Con el dedo la pieza va arriba del dedo (si no, el dedo la tapa); con el ratón, centrada en el cursor (foro de itch, 6 dic)
    this.drag = { piece, offY: p.wasTouch ? (piece.rows * CELL) / 2 + 110 : 0 };
    piece.c.setDepth(40);
    this.tweens.killTweensOf(piece.c);
    this.tweens.add({ targets: piece.c, scale: CELL / TRAY_CELL, duration: 120, ease: 'Back.Out' });
    sfx.pick();
    this.onMove(p);
  }

  targetFor(piece) {
    const fx = (piece.c.x - (piece.cols * CELL) / 2 - BX) / CELL;
    const fy = (piece.c.y - (piece.rows * CELL) / 2 - BY) / CELL;
    const r0 = Math.round(fy), c0 = Math.round(fx);
    if (canPlace(this.board, piece.cells, r0, c0)) return { r: r0, c: c0 };
    // Imán: si en la casilla más cercana no cabe pero en una vecina sí (a menos de IMAN casillas), cae ahí.
    // Solo perdona la puntería: el tablero y las piezas son los mismos.
    const IMAN = 0.9;
    let best = null, bd = 9;
    for (const r of [Math.floor(fy), Math.ceil(fy)]) for (const c of [Math.floor(fx), Math.ceil(fx)]) {
      const dr = Math.abs(r - fy), dc = Math.abs(c - fx);
      if ((r === r0 && c === c0) || dr > IMAN || dc > IMAN || !canPlace(this.board, piece.cells, r, c)) continue;
      if (dr + dc < bd) { bd = dr + dc; best = { r, c }; }
    }
    return best;
  }

  onMove(p) {
    if (!this.drag) { this.apuntar(p); return; }
    const pc = this.drag.piece;
    pc.c.x = p.x;
    pc.c.y = p.y - this.drag.offY;
    const t = this.targetFor(pc);
    this.ghost.clear();
    if (!t) return;
    // sombra de la pieza
    this.ghost.fillStyle(HEX[pc.color], 0.55);
    this.ghost.lineStyle(5, 0xffffff, 0.9);
    pc.cells.forEach(([dr, dc]) => {
      this.ghost.fillRoundedRect(BX + (t.c + dc) * CELL + 5, BY + (t.r + dr) * CELL + 5, CELL - 10, CELL - 10, 14);
      this.ghost.strokeRoundedRect(BX + (t.c + dc) * CELL + 5, BY + (t.r + dr) * CELL + 5, CELL - 10, CELL - 10, 14);
    });
    // líneas que se limpiarían
    const sim = this.board.map((row) => [...row]);
    pc.cells.forEach(([dr, dc]) => { sim[t.r + dr][t.c + dc] = pc.color; });
    const { rows, cols } = findLines(sim);
    this.ghost.fillStyle(0xffffff, 0.32);
    rows.forEach((r) => this.ghost.fillRoundedRect(BX, BY + r * CELL, N * CELL, CELL, 16));
    cols.forEach((c) => this.ghost.fillRoundedRect(BX + c * CELL, BY, CELL, N * CELL, 16));
  }

  onUp(p) {
    if (!this.drag) { this.soltarPoder(p); return; }
    const pc = this.drag.piece;
    this.drag = null;
    this.ghost.clear();
    const t = this.over ? null : this.targetFor(pc);
    if (t) {
      this.place(pc, t.r, t.c);
    } else {
      sfx.back();
      pc.c.setDepth(20);
      this.tweens.add({ targets: pc.c, x: SLOTS[pc.slot], y: TRAY_Y, scale: 1, duration: 220, ease: 'Cubic.Out' });
    }
  }

  // ---------- Jugada ----------
  snapshot() {
    this.undoSnap = {
      board: this.board.map((r) => [...r]),
      pieces: this.pieces.map((p) => ({ cells: (p.cells || []).map((x) => [...x]), color: p.color, gold: p.gold, used: p.used })),
      score: this.score, runBricks: this.runBricks, combo: this.combo, miss: this.miss,
      linesTotal: this.linesTotal, nextOffer: this.nextOffer, bombas: { ...this.bombas },
      av: this.av ? { progreso: this.av.progreso, usadas: this.av.usadas } : null,
    };
  }

  place(pc, r, c) {
    if (this.pozo) {
      const slot = this.pieces.indexOf(pc);
      if (!pozoPlay(this.pz, slot, r, c)) return;   // no debería pasar: el tablero y las piezas son los mismos
      this.pzMoves.push([slot, r, c]);
    }
    this.snapshot();
    this.tickPendiente = true;
    if (this.av) this.av.usadas += 1;
    if (save.stats) save.stats.piezas = (save.stats.piezas || 0) + 1;
    pc.used = true;
    this.atorado = false;
    pc.c.destroy();
    pc.c = null;
    pc.cells.forEach(([dr, dc], k) => {
      const col = k === pc.gold ? 'gold' : pc.color;
      this.board[r + dr][c + dc] = col;
      this.addBlock(r + dr, c + dc, col, true);
    });
    this.addScore(pc.cells.length * SCORE.perCell);
    if (this.manitaObj) { this.manitaObj.destroy(); this.manitaObj = null; }
    trackPrimeraPieza({ modo: this.nivel != null ? 'aventura' : this.tiempo ? 'tiempo' : this.reto ? 'reto' : this.vs ? 'vs' : 'normal' });
    if (this.avisoFila) {
      this.avisoFila = false;
      if (!window.__capture) this.time.delayedCall(300, () => toast(this, 'Llena una fila o columna completa para borrarla', 352, 3000));
    }
    sfx.place();
    vibe(12);

    const { rows, cols } = findLines(this.board);
    const n = rows.length + cols.length;
    if (n > 0) {
      this.combo += 1;
      this.miss = 0;
    } else {
      this.miss += 1;
      const tenia = this.combo;
      if (this.miss >= COMBO_GRACE) this.combo = 0;
      // en niveles de combo se avisa antes y cuando se pierde (foro de itch: no se entendía cómo subirlo)
      if (this.av && this.av.def.t === 'combo' && !this.av.fin && tenia >= 1) {
        if (this.combo === 0) floatText(this, W / 2, BY + 120, 'Se perdió el combo: vuelve a x0', 52, '#ff9a7a', '#3a0a0a');
        else if (this.miss === COMBO_GRACE - 1) toast(this, '¡Limpia una línea con la próxima pieza o pierdes el combo!', 1655, 2200);
      }
    }
    this.updateComboText();

    const allUsed = this.pieces.every((p) => p.used);
    if (n > 0) {
      this.busy = true;
      const wait = this.resolveLines(rows, cols, n);
      if (allUsed) this.time.delayedCall(200, () => this.newTray(true));
      this.time.delayedCall(wait, () => this.afterMove());
    } else {
      if (allUsed) this.newTray(true);
      this.afterMove();
    }
  }

  resolveLines(rows, cols, n) {
    const map = new Map();
    rows.forEach((r) => { for (let c = 0; c < N; c++) map.set(r * N + c, [r, c]); });
    cols.forEach((c) => { for (let r = 0; r < N; r++) map.set(r * N + c, [r, c]); });
    const cells = [...map.values()];

    const base = SCORE.lines[Math.min(n, 3)] + Math.max(0, n - 3) * SCORE.extraLine;
    const pts = base * Math.max(1, this.combo);
    const bricks = BRICKS.lines[Math.min(n, 3)]; // los combos multiplican puntos, no ladrillos

    // centro de lo que se limpia, para los textos
    const cx = cells.reduce((a, [, c]) => a + c, 0) / cells.length;
    const cy = cells.reduce((a, [r]) => a + r, 0) / cells.length;
    const { x, y } = this.cellXY(cy, cx);

    const oros = cells.filter(([r, c]) => this.board[r][c] === 'gold');
    this.clearCells(cells, 14, true, { rows, cols });
    this.addScore(pts);
    if (this.av && this.av.def.t === 'jefe') this.golpeJefe(n + (this.combo >= 2 ? this.combo - 1 : 0), x, y);
    if (oros.length) this.premioOro(oros);
    if (this.av) { this.avSumar('oro', oros.length); this.avSumar('lineas', n); if (this.combo >= 2) this.avMax('combo', this.combo); }
    if (this.av) { if (n >= 2) this.marcarExtra('doble'); if (n >= 3) this.marcarExtra('triple'); if (this.combo >= 3) this.marcarExtra('combo3'); if (oros.length) this.marcarExtra('oro'); }
    this.mision('lineas', n); this.mision('oro', oros.length); if (this.combo >= 2) this.mision('combo', this.combo);
    this.addBricks(bricks, x, y);
    sfx.clear(this.combo);
    vibe(n > 1 ? 40 : 20);

    const label = n >= 3 ? `¡x${n} LÍNEAS!` : n === 2 ? '¡DOBLE!' : '¡Línea!';
    floatText(this, Phaser.Math.Clamp(x, 220, 860), y - 40, label, n >= 2 ? 84 : 70, '#ffffff');
    floatText(this, Phaser.Math.Clamp(x + 180, 300, 960), y + 50, `+${pts}`, 56, '#ffd93d', '#4a2008');

    if (this.combo >= 2) {
      this.cameras.main.shake(200, 0.004 * Math.min(this.combo, 5));
      this.comboBanner(this.combo);
      sfx.combo(this.combo);
    } else if (n >= 2) {
      this.cameras.main.shake(150, 0.004);
    }
    // combos grandes (x4 en adelante) o 3+ líneas a la vez: explosión más vistosa (foro de itch, 7 dic)
    if (this.combo >= 4 || n >= 3) this.explosionGrande(x, y, Math.max(this.combo, n + 1));

    this.linesTotal += n;
    if (this.tiempo && this.tiempoOn) this.sumarTiempo(n * TIEMPO.porLinea, x, y);
    if (this.evento) this.ganarFlores(n, x, y);
    if (this.reto && this.retoText && !this.acertijo) this.retoText.setText(`Líneas: ${Math.min(this.linesTotal, this.reto.meta)} / ${this.reto.meta}`);
    while (this.linesTotal >= this.nextOffer) {
      this.offerPending = true;
      this.nextOffer += LINES_PER_OFFER;
    }

    if (this.board.every((row) => row.every((v) => !v || v === 'hueco'))) {
      if (this.av) this.marcarExtra('limpio');
      this.time.delayedCall(350, () => {
        floatText(this, W / 2, 860, '¡TABLERO LIMPIO!', 90, '#7ef0ff');
        this.cameras.main.flash(220, 200, 255, 255);
        this.cameras.main.shake(300, 0.01);
        const ring = this.add.circle(W / 2, BY + (N * CELL) / 2, 40).setStrokeStyle(16, 0x7ef0ff).setDepth(170);
        this.tweens.add({ targets: ring, scale: 14, alpha: 0, duration: 700, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
        this.sparks.explode(40, W / 2, BY + (N * CELL) / 2);
        sfx.build();
        this.addScore(SCORE.empty);
        this.addBricks(BRICKS.empty, W / 2, 860);
        confetti(this, W / 2, 900, 70);
      });
    }
    return 430;
  }

  // lin = { rows, cols } de las líneas que se limpian (para los bloques encadenados)
  clearCells(cells, stagger = 14, porLinea = false, lin = null) {
    const desactivadas = [];
    cells.forEach(([r, c], i) => {
      const color = this.board[r][c];
      const im = this.sprites[r][c];
      if (color === 'hueco') return;   // los huecos del tablero no se quitan con nada
      // Bloque encadenado: ↕ solo se rompe al completar su columna y ↔ solo al completar su fila (los poderes sí lo rompen)
      if (porLinea && lin && ((color === 'cadv' && !lin.cols.includes(c)) || (color === 'cadh' && !lin.rows.includes(r)))) {
        if (im) this.tweens.add({ targets: im, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: 2, delay: 80 + i * stagger, onComplete: () => im.setAngle(0) });
        return;
      }
      if (color === 'cadv' || color === 'cadh') { if (this.av) this.avSumar('cadenas', 1); sfx.crack(); }
      // El hielo entero solo se agrieta con una línea; los poderes lo rompen de una vez
      if (porLinea && color === 'hielo') {
        this.board[r][c] = 'hielo2';
        if (this.av) this.avSumar('hielo', 0);
        if (im) {
          this.time.delayedCall(80 + i * stagger, () => {
            im.setTexture(this.blockTex('hielo2')).setDisplaySize(CELL, CELL);
            this.fx.blue.explode(10, im.x, im.y);
            sfx.crack();
          });
        }
        return;
      }
      if (color === 'bomba') {
        const k = r * N + c;
        delete this.bombas[k];
        if (this.bombaTxt[k]) { this.bombaTxt[k].destroy(); delete this.bombaTxt[k]; }
        desactivadas.push([r, c]);
      }
      if (this.av && (color === 'hielo' || color === 'hielo2')) this.avSumar('hielo', 1);
      if (color === 'hielo' || color === 'hielo2') this.mision('hielo', 1);
      this.board[r][c] = null;
      this.sprites[r][c] = null;
      if (!im) return;
      im.setTintFill(0xffffff);
      im.setDepth(12);
      this.tweens.add({
        targets: im, scaleX: 0, scaleY: 0, angle: 25, delay: 80 + i * stagger, duration: 220, ease: 'Back.In',
        onStart: () => { const fc = { gold: 'yellow', hielo: 'blue', hielo2: 'blue', bomba: 'red', cadv: 'purple', cadh: 'purple', tierra: 'orange' }[color] || color; if (fc && this.fx[fc]) this.fx[fc].explode(9, im.x, im.y); },
        onComplete: () => im.destroy(),
      });
    });
    desactivadas.forEach(([r, c]) => this.desactivarBomba(r, c));
  }

  comboBanner(n) {
    let label = `¡COMBO x${n}!`, color = '#ffd93d', stroke = '#781e3c', size = 128;
    if (n >= 6) { label = `¡IMPARABLE x${n}!`; color = '#ffffff'; stroke = '#6a1fc4'; size = 104; }
    else if (n >= 4) { label = `¡EN LLAMAS x${n}!`; color = '#ffd23f'; stroke = '#b3260f'; size = 108; }
    if (n === 4 || n === 6) {
      this.cameras.main.flash(160, 255, n === 6 ? 255 : 200, n === 6 ? 255 : 120);
      sfx.power();
    }
    const t = txt(this, W / 2, 860, label, size, color, { stroke, strokeW: 14 }).setDepth(160).setScale(0.2);
    this.tweens.add({ targets: t, scale: 1, duration: 320, ease: 'Back.Out' });
    this.tweens.add({ targets: t, alpha: 0, scale: 1.15, delay: 900, duration: 400, onComplete: () => t.destroy() });
    this.sparks.explode(18, W / 2, 860);
  }

  // Explosión de los combos grandes: anillos de color, destello y bloquecitos que salen volando (todo dura < 1 s)
  explosionGrande(x, y, nivel) {
    if (window.__capture && !this.sparks) return;
    const cx = Phaser.Math.Clamp(x, BX + 90, BX + N * CELL - 90), cy = Phaser.Math.Clamp(y, BY + 90, BY + N * CELL - 90);
    const arco = nivel >= 6, anillos = arco ? 3 : 2;
    for (let k = 0; k < anillos; k++) {
      const col = arco ? Phaser.Display.Color.HSVToRGB(k / anillos, 0.75, 1).color : (k ? 0xff6a2b : 0xffc23d);
      const ring = this.add.circle(cx, cy, 30).setStrokeStyle(14 - k * 3, col, 0.95).setDepth(165);
      this.tweens.add({ targets: ring, scale: 8 + Math.min(nivel, 8), alpha: 0, delay: k * 90, duration: 540, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
    }
    const fl = this.add.circle(cx, cy, 70, 0xffffff, 0.85).setDepth(164).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: fl, scale: 3, alpha: 0, duration: 280, onComplete: () => fl.destroy() });
    this.sparks.explode(14 + Math.min(nivel, 8) * 3, cx, cy);
    const TEXS = ['block_red', 'block_orange', 'block_yellow', 'block_green', 'block_blue', 'block_purple'].filter((k) => this.textures.exists(k));
    const cuantos = Math.min(6 + nivel * 2, 22);
    for (let i = 0; i < cuantos && TEXS.length; i++) {
      const a = (i / cuantos) * Math.PI * 2 + Math.random() * 0.3, d = 230 + Math.random() * 170 + Math.min(nivel, 8) * 18;
      const b = this.add.image(cx, cy, TEXS[i % TEXS.length]).setDisplaySize(46, 46).setDepth(166);
      this.tweens.add({ targets: b, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, angle: Phaser.Math.Between(-360, 360), alpha: 0, scaleX: b.scaleX * 0.4, scaleY: b.scaleY * 0.4, duration: 650 + Math.random() * 220, ease: 'Cubic.Out', onComplete: () => b.destroy() });
    }
    if (nivel >= 6) this.cameras.main.shake(260, 0.012);
  }

  updateComboText() {
    if (this.av && this.av.def.t === 'combo') this.avPintar();
    if (!this.comboText) this.comboText = txt(this, W / 2, this.tiempo ? 1790 : 345, '', 30, '#ffd93d', { weight: '800' }).setDepth(50);
    this.comboText.setText(this.combo >= 2 && !this.reto && !this.av ? `Combo x${this.combo} activo` : '');
    if (this.fire) {
      this.fire.emitting = this.combo >= 4 && this.combo < 6;
      this.rainbow.emitting = this.combo >= 6;
    }
  }

  update(time, delta) {
    // En modo grabación el reloj solo avanza con los cuadros grabados
    if (this.tiempo && (!window.__capture || window.__stepping)) this.updateTiempo(delta);
    if (!this.over && save.stats && delta < 1000) save.stats.seg = (save.stats.seg || 0) + delta / 1000;   // tiempo jugando
    if (!window.__capture) contarJuego(delta, !this.over);   // game_30s (una vez por visita)
    if (!this.comboFrame) return;
    this.comboFrame.clear();
    if (this.combo >= 4 && !this.over) {
      const col = this.combo >= 6 ? Phaser.Display.Color.HSVToRGB((time / 900) % 1, 0.75, 1).color : 0xff8a2b;
      const a = 0.7 + 0.3 * Math.sin(time / 90);
      this.comboFrame.lineStyle(10, col, a);
      this.comboFrame.strokeRoundedRect(BX - 28, BY - 28, N * CELL + 56, N * CELL + 56, 38);
    }
  }

  ganarFlores(n, x, y) {
    const nuevo = sumarFlores(n);
    this.petalos.explode(14 + n * 8, x, y);
    for (let i = 0; i < Math.min(n, 4); i++) {
      const f = icon(this, x, y, 'ui_flor', 56).setDepth(171);
      this.tweens.add({
        targets: f, x: 830, y: 305, angle: 360, delay: 120 + i * 70, duration: 650, ease: 'Cubic.In',
        onComplete: () => {
          f.destroy();
          if (i === 0 && this.florChip) this.florChip.setValue(save.muertos.tema ? save.muertos.flores : `${Math.min(save.muertos.flores, EVENTO.meta)}/${EVENTO.meta}`);
        },
      });
    }
    if (nuevo) {
      this.time.delayedCall(900, () => {
        sfx.build();
        confetti(this, W / 2, 700, 90);
        this.petalos.explode(60, W / 2, 500);
        toast(this, '¡Desbloqueaste el tema Día de Muertos para siempre!', 352, 3200);
      });
    }
  }

  addScore(n) {
    this.score += n;
    this.scoreText.setText(this.score.toLocaleString('es-MX'));
    // Modo normal y Contrarreloj: el récord se ve como meta («faltan …») y avisa al superarlo (foro de itch, 7 dic)
    if (this.persigue === undefined) this.persigue = !this.vs && !this.reto && !this.av && !this.pozo && this.nivel == null && (this.tiempo ? save.tiempo.record : save.record) > 0;
    if (this.persigue) this.pintarRecord();
    if (this.av && this.av.def.t === 'puntos') this.avPintar();
    if (this.vs && !this.superado && this.score > this.vs.p) {
      this.superado = true;
      this.recordText.setText(`¡Superaste a ${this.vs.n}!`).setColor('#7ef0a0');
      this.time.delayedCall(250, () => {
        floatText(this, W / 2, BY - 40, `¡YA SUPERASTE A ${this.vs.n.toUpperCase()}!`, 64, '#7ef0a0', '#0e3a1e');
        confetti(this, W / 2, 500, 60);
        sfx.build();
      });
    }
    if (n > 20) this.tweens.add({ targets: this.scoreText, scale: 1.12, duration: 100, yoyo: true });
  }

  addBricks(n, x, y, premio = false) {
    if (n <= 0) return;
    if (this.reto && !premio) return; // en el reto solo se gana el premio final
    if (this.doubleBricks) n *= 2;
    this.runBricks += n;
    save.bricks += n;
    persist();
    // ladrillos que vuelan al contador
    for (let i = 0; i < Math.min(n, 6); i++) {
      const b = icon(this, x ?? W / 2, y ?? H / 2, 'ui_ladrillo', 54).setDepth(170);
      this.tweens.add({
        targets: b, x: 840, y: 215, delay: i * 60, duration: 600, ease: 'Cubic.In',
        onComplete: () => { b.destroy(); if (i === 0) { this.brickChip.setValue(save.bricks); sfx.coin(); } },
      });
    }
  }

  afterMove() {
    this.busy = false;
    if (this.acertijo && !this.over) {
      const q = this.bloquesEnTablero();
      if (this.retoText) this.retoText.setText(q === 1 ? 'Queda 1 bloque' : `Quedan ${q} bloques`);
      if (q === 0) { this.time.delayedCall(500, () => this.finReto()); return; }
    }
    if (this.tickPendiente) {
      this.tickPendiente = false;
      if (this.tickBombas()) return;
    }
    if (this.av && this.avRevisar()) return;
    if (this.av && this.av.def.t === 'jefe') this.ataqueJefe();
    this.guardarPartida();
    if (this.offerPending) {
      this.offerPending = false;
      if (this.powers.length < maxPoderes()) {
        this.showOffer();
        return;
      }
      this.addBricks(2, W / 2, 1785);
      toast(this, 'Poderes llenos: +2 ladrillos');
    }
    this.checkStuck();
  }

  checkStuck() {
    if (this.over) return;
    const rem = this.pieces.filter((p) => !p.used);
    if (!rem.length) return;
    if (rem.some((p) => anyFit(this.board, p.cells))) {
      if (this.stuckHint) { this.stuckHint.destroy(); this.stuckHint = null; }
      if (this.endBtn) { this.endBtn.destroy(); this.endBtn = null; }
      return;
    }
    if (this.reto) { this.finReto(); return; }
    if (this.av) { this.finAventura(false, '¡Sin espacio!'); return; }
    if (this.tiempo) {
      // En contrarreloj no se pierde por trabarse: piezas nuevas a cambio de tiempo
      if (this.atorado) { this.gameOver('¡Sin espacio!'); return; }
      this.atorado = true;
      this.sumarTiempo(-TIEMPO.castigo, W / 2, TRAY_Y - 120);
      this.newTray(true);
      toast(this, `¡Piezas nuevas! -${TIEMPO.castigo / 1000} s`, 1655, 1400);
      sfx.error();
      this.time.delayedCall(450, () => this.checkStuck());
      return;
    }
    // ¿Algún poder guardado puede sacarte de aquí?
    const ayuda = this.powers.some((id) => {
      if (id === 'doble') return false;
      if (id === 'girar') return rem.some((p) => [1, 2, 3].some((k) => {
        let c = p.cells; for (let i = 0; i < k; i++) c = rotate(c);
        return anyFit(this.board, c);
      }));
      return true;
    });
    if (ayuda) {
      if (!this.stuckHint) this.stuckHint = toast(this, '¡Sin espacio! Usa un poder', 352, 0);
      this.powerSlots.forEach((s) => this.tweens.add({ targets: s, angle: 6, duration: 80, yoyo: true, repeat: 3 }));
      if (!this.endBtn) this.endBtn = button(this, 900, 1785, 220, 90, 'Terminar', 0x8a5a6a, () => { this.endBtn.destroy(); this.endBtn = null; this.gameOver(); }, { size: 32 });
      return;
    }
    this.gameOver();
  }

  // ---------- Poderes ----------
  showOffer() {
    this.busy = true;
    this.offerOpen = true;
    this.guardarPartida();
    // window.__forceOffer solo se usa al grabar videos
    const ids = (window.__capture && window.__forceOffer) || rollOffer(rngDe(`${this.semilla}:o${this.ofertaN++}`));
    const layer = this.add.container(0, 0).setDepth(300);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7).setInteractive();
    layer.add(dim);
    const title = txt(this, W / 2, 560, '¡Elige un poder!', 86, '#ffffff', { stroke: '#46146e', strokeW: 10 }).setScale(0.2);
    layer.add(title);
    this.tweens.add({ targets: title, scale: 1, duration: 320, ease: 'Back.Out' });
    layer.add(txt(this, W / 2, 650, 'Dura solo esta partida', 34, '#d0c0f0', { weight: '700' }));
    sfx.power();
    let chosen = false;
    const cards = ids.map((id, i) => {
      const card = this.makeCard(id);
      card.setPosition(220 + i * 320, H + 320);
      card.scaleX = 0.01;
      layer.add(card);
      this.tweens.add({ targets: card, y: 980, duration: 420, delay: i * 120, ease: 'Back.Out' });
      this.tweens.add({ targets: card, scaleX: 1, duration: 260, delay: 260 + i * 120 });
      card.on('pointerdown', () => {
        if (chosen) return;
        chosen = true;
        sfx.power();
        vibe(30);
        this.sparks.explode(20, card.x, card.y);
        this.tweens.add({ targets: card, scale: 1.12, duration: 200, ease: 'Back.Out' });
        cards.forEach((o) => { if (o !== card) this.tweens.add({ targets: o, alpha: 0.25, duration: 200 }); });
        this.time.delayedCall(650, () => {
          layer.destroy();
          this.powers.push(id);
          this.offerOpen = false;
          this.renderPowers();
          this.busy = false;
          this.checkStuck();
        });
      });
      return card;
    });
    this._offerCards = cards;
  }

  makeCard(id) {
    const def = POWERS[id];
    const rar = RARITY[def.rarity];
    const c = this.add.container(0, 0);
    const bg = this.add.image(0, 0, 'card_' + def.rarity).setDisplaySize(290, 416);
    c.add(bg);
    const pill = this.add.graphics();
    pill.fillStyle(rar.color, 1);
    pill.fillRoundedRect(-70, -170, 140, 40, 20);
    c.add(pill);
    c.add(txt(this, 0, -150, rar.name, 24, '#ffffff'));
    c.add(icon(this, 0, -50, 'pw_' + id, 140));
    c.add(txt(this, 0, 62, def.name, def.name.length > 12 ? 28 : 34, '#3c1e50', { wrap: 210 }));
    c.add(txt(this, 0, 132, def.desc, 22, '#6e5a78', { weight: '500', wrap: 200 }));
    c.setInteractive(new Phaser.Geom.Rectangle(-145, -208, 290, 416), Phaser.Geom.Rectangle.Contains);
    return c;
  }

  activatePower(i) {
    if (this.busy || this.over || this.drag) return;
    const id = this.powers[i];
    if (!id) return;
    if (this.mode) {
      const same = this.mode.index === i;
      this.cancelMode();
      if (same) return;
    }
    const def = POWERS[id];
    if (def.target === 'none') {
      if (this.applyInstant(id) !== false) this.consume(i);
      return;
    }
    this.mode = { id, index: i, target: def.target };
    sfx.click();
    if (this.stuckHint) { this.stuckHint.destroy(); this.stuckHint = null; }
    this.modeHint = toast(this, def.hint, 352, 0);
    this.modeFrame.clear();
    if (def.target === 'cell') {
      this.modeFrame.lineStyle(8, 0xffd23f, 1);
      this.modeFrame.strokeRoundedRect(BX - 22, BY - 22, N * CELL + 44, N * CELL + 44, 34);
    }
    if (id === 'girar') this.flechasGirar();
    this.renderPowers();
  }

  // Girar: una flecha ↻ (a la derecha) sobre cada pieza; con el ratón, al pasar encima se ve cómo quedará
  flechasGirar() {
    this.quitarFlechas();
    this.flechas = this.pieces.filter((pc) => !pc.used && pc.c).map((pc) => {
      const x = SLOTS[pc.slot], y = TRAY_Y - 118;
      const g = this.add.graphics().setDepth(45);
      g.fillStyle(0xffd23f, 1); g.fillCircle(x, y, 40);
      g.lineStyle(5, 0x3a2400, 1); g.strokeCircle(x, y, 40);
      // flecha en sentido de las manecillas: arco de -150° a 120° y la punta al final, apuntando hacia donde gira
      g.lineStyle(9, 0x3a2400, 1); g.beginPath(); g.arc(x, y, 20, Phaser.Math.DegToRad(-150), Phaser.Math.DegToRad(120)); g.strokePath();
      const a = Phaser.Math.DegToRad(120), px = x + 20 * Math.cos(a), py = y + 20 * Math.sin(a);
      const tx = -Math.sin(a), ty = Math.cos(a);   // tangente en el sentido del giro
      g.fillStyle(0x3a2400, 1);
      g.fillTriangle(px + tx * 14, py + ty * 14, px - ty * 12 - tx * 4, py + tx * 12 - ty * 4, px + ty * 12 - tx * 4, py - tx * 12 - ty * 4);
      const over = () => { if (this.mode && this.mode.id === 'girar' && pc.c) { this.tweens.killTweensOf(pc.c); this.tweens.add({ targets: pc.c, angle: 90, alpha: 0.8, duration: 160 }); } };
      const out = () => { if (pc.c) { this.tweens.killTweensOf(pc.c); this.tweens.add({ targets: pc.c, angle: 0, alpha: 1, duration: 140 }); } };
      pc.c.on('pointerover', over); pc.c.on('pointerout', out);
      this.tweens.add({ targets: g, alpha: 0.55, duration: 500, yoyo: true, repeat: -1 });
      return { g, pc, over, out };
    });
  }

  quitarFlechas() {
    (this.flechas || []).forEach(({ g, pc, over, out }) => {
      g.destroy();
      if (pc.c) { pc.c.off('pointerover', over); pc.c.off('pointerout', out); this.tweens.killTweensOf(pc.c); pc.c.setAngle(0).setAlpha(1); }
    });
    this.flechas = null;
  }

  // Casillas que toca un poder (aunque estén vacías), para marcar el área antes de usarlo
  areaPoder(id, r, c) {
    const out = [];
    if (id === 'martillo') out.push([r, c]);
    else if (id === 'bomba') { for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 1; cc++) if (rr >= 0 && cc >= 0 && rr < N && cc < N) out.push([rr, cc]); }
    else if (id === 'rayo') { for (let k = 0; k < N; k++) { out.push([r, k]); if (k !== r) out.push([k, c]); } }
    return out;
  }

  celdaBajo(p) {
    const c = Math.floor((p.x - BX) / CELL), r = Math.floor((p.y - BY) / CELL);
    return r < 0 || c < 0 || r >= N || c >= N ? null : { r, c };
  }

  apuntar(p) {
    if (!this.areaG) return;
    this.areaG.clear();
    if (!this.mode || this.mode.target !== 'cell' || this.busy) return;
    if (p.wasTouch && !this.apuntando) return;   // con el dedo solo mientras lo deja puesto
    const t = this.celdaBajo(p);
    if (!t) return;
    const malo = this.mode.id === 'martillo' && !this.board[t.r][t.c];
    this.areaPoder(this.mode.id, t.r, t.c).forEach(([r, c]) => {
      const lleno = !!this.board[r][c];
      // los bloques que se rompen, en blanco con borde dorado; las casillas vacías del área, solo con borde
      this.areaG.fillStyle(malo ? 0x888888 : 0xffffff, lleno ? 0.5 : 0.1);
      this.areaG.fillRoundedRect(BX + c * CELL + 4, BY + r * CELL + 4, CELL - 8, CELL - 8, 14);
      this.areaG.lineStyle(lleno ? 6 : 4, malo ? 0xcccccc : 0xffd23f, lleno ? 1 : 0.55);
      this.areaG.strokeRoundedRect(BX + c * CELL + 4, BY + r * CELL + 4, CELL - 8, CELL - 8, 14);
    });
  }

  soltarPoder(p) {
    if (!this.apuntando) return;
    this.apuntando = false;
    if (this.areaG) this.areaG.clear();
    if (p && this.celdaBajo(p)) this.onBoardTap(p);
  }

  cancelMode() {
    this.mode = null;
    this.apuntando = false;
    if (this.areaG) this.areaG.clear();
    this.quitarFlechas();
    this.modeFrame.clear();
    if (this.modeHint) { this.modeHint.destroy(); this.modeHint = null; }
    this.renderPowers();
  }

  consume(i) {
    if (this.av) this.av.poderUsado = true;
    this.time.delayedCall(350, () => this.guardarPartida());
    this.powers.splice(i, 1);
    if (this.mode) this.cancelMode();
    this.renderPowers();
    sfx.power();
    this.time.delayedCall(300, () => this.checkStuck());
  }

  replaceTray(defs) {
    this.pieces.forEach((p) => p.c && p.c.destroy());
    this.pieces = defs.map((d, i) => this.makePiece(d, i, true));
  }

  applyInstant(id) {
    if (id === 'cambio') {
      this.newTray(true);
      toast(this, '¡Piezas nuevas!');
    } else if (id === 'comodin') {
      this.replaceTray([0, 1, 2].map(() => ({ cells: [[0, 0]], color: COLORS[Math.floor(Math.random() * COLORS.length)] })));
      toast(this, '¡3 bloques sueltos!');
    } else if (id === 'deshacer') {
      if (!this.undoSnap) { toast(this, 'No hay jugada que deshacer'); sfx.error(); return false; }
      this.restore(this.undoSnap);
      this.undoSnap = null;
      toast(this, 'Jugada deshecha');
    } else if (id === 'doble') {
      if (this.doubleBricks) { toast(this, 'Ya está activo'); return false; }
      this.doubleBricks = true;
      this.brickChip.list[0].clear().fillStyle(0xb47814, 0.9).fillRoundedRect(-115, -40, 230, 80, 40);
      toast(this, '¡x2 ladrillos el resto de la partida!');
    } else if (id === 'segunda') {
      const rows = [...Array(N).keys()]
        .map((r) => ({ r, n: this.board[r].filter((v) => v).length }))
        .filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
      if (!rows.length) { toast(this, 'El tablero ya está vacío'); return false; }
      const cells = [];
      rows.forEach(({ r }) => { for (let c = 0; c < N; c++) if (this.board[r][c]) cells.push([r, c]); });
      this.clearCells(cells, 10);
      this.cameras.main.shake(250, 0.006);
      confetti(this, W / 2, 900, 50);
      toast(this, '¡Segunda oportunidad!');
    }
    return true;
  }

  applyGirar(piece) {
    const i = this.mode.index;
    const defs = { cells: rotate(piece.cells), color: piece.color };
    this.quitarFlechas();
    piece.c.destroy();
    piece.c = null;
    const np = this.makePiece(defs, piece.slot, false);
    np.c.angle = -90;
    this.tweens.add({ targets: np.c, angle: 0, duration: 260, ease: 'Back.Out' });
    this.pieces[this.pieces.indexOf(piece)] = np;
    this.consume(i);
  }

  onBoardTap(p) {
    if (!this.mode || this.mode.target !== 'cell' || this.busy) return;
    const c = Math.floor((p.x - BX) / CELL);
    const r = Math.floor((p.y - BY) / CELL);
    if (r < 0 || c < 0 || r >= N || c >= N) return;
    const { id, index } = this.mode;
    let cells = [];
    if (id === 'martillo') {
      if (!this.board[r][c]) { toast(this, 'Toca un bloque, no un espacio vacío'); sfx.error(); return; }
      cells = [[r, c]];
      this.cameras.main.shake(120, 0.004);
    } else if (id === 'bomba') {
      for (let rr = r - 1; rr <= r + 1; rr++) for (let cc = c - 1; cc <= c + 1; cc++) {
        if (rr >= 0 && cc >= 0 && rr < N && cc < N && this.board[rr][cc]) cells.push([rr, cc]);
      }
      sfx.boom();
      this.cameras.main.shake(300, 0.012);
      const { x, y } = this.cellXY(r, c);
      this.sparks.explode(26, x, y);
    } else if (id === 'rayo') {
      for (let k = 0; k < N; k++) {
        if (this.board[r][k]) cells.push([r, k]);
        if (k !== r && this.board[k][c]) cells.push([k, c]);
      }
      sfx.boom();
      this.cameras.main.flash(180, 255, 240, 160);
      this.cameras.main.shake(220, 0.008);
    }
    this.clearCells(cells, 8);
    this.addScore(cells.length * 10);
    vibe(40);
    this.consume(index);
  }

  restore(s) {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (this.sprites[r][c]) this.sprites[r][c].destroy();
      this.sprites[r][c] = null;
    }
    Object.values(this.bombaTxt).forEach((t) => t.destroy());
    this.bombaTxt = {};
    this.bombas = { ...(s.bombas || {}) };
    this.board = s.board.map((r) => [...r]);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (this.board[r][c]) this.addBlock(r, c, this.board[r][c], false);
    this.pieces.forEach((p) => p.c && p.c.destroy());
    this.pieces = s.pieces.map((d, i) => (d.used ? { used: true, c: null } : this.makePiece(d, i, false)));
    const diff = this.runBricks - s.runBricks;
    save.bricks -= diff;
    persist();
    this.brickChip.setValue(save.bricks);
    this.runBricks = s.runBricks;
    this.score = s.score;
    this.addScore(0);
    this.combo = s.combo;
    this.miss = s.miss;
    this.linesTotal = s.linesTotal;
    this.nextOffer = s.nextOffer;
    if (this.av && s.av) { this.av.progreso = s.av.progreso; this.av.usadas = s.av.usadas; this.avPintar(); }
    this.updateComboText();
  }

  // ---------- Bloques peligrosos ----------
  dibujarBomba(r, c) {
    const k = r * N + c;
    if (this.bombas[k] == null) this.bombas[k] = turnosBomba();
    if (this.bombaTxt[k]) this.bombaTxt[k].destroy();
    const { x, y } = this.cellXY(r, c);
    const t = txt(this, x + 22, y + 24, String(this.bombas[k]), 46, '#ffffff', { stroke: '#3a0614', strokeW: 9 }).setDepth(14);
    this.bombaTxt[k] = t;
    this.pintarBomba(k);
  }

  pintarBomba(k) {
    const t = this.bombaTxt[k];
    if (!t) return;
    const n = this.bombas[k];
    t.setText(String(n));
    this.tweens.killTweensOf(t);
    t.setScale(1);
    if (n <= 2) {
      t.setColor('#ff5a5a');
      this.tweens.add({ targets: t, scale: 1.35, duration: 260, yoyo: true, repeat: -1 });
    } else t.setColor('#ffffff');
  }

  spawnPeligros(rnd = Math.random) {
    if (this.reto || this.tiempo || this.over || this.linesTotal < PELIGRO.desdeLineas) return;
    if (this.av && !['bombas', 'hielo'].includes(this.av.def.t)) return;   // en aventura solo salen si el objetivo los pide
    const libres = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (this.board[r][c]) continue;
      const enFila = this.board[r].filter(Boolean).length;
      const enCol = this.board.filter((row) => row[c]).length;
      if (enFila < N - 2 && enCol < N - 2) libres.push([r, c]);
    }
    barajar(libres, rnd);
    let aviso = null;
    const conBomba = !this.av || this.av.def.t === 'bombas';
    const conHielo = !this.av || this.av.def.t === 'hielo';
    if (conBomba && !Object.keys(this.bombas).length && libres.length && rnd() < PELIGRO.bomba.chance) {
      const [r, c] = libres.pop();
      const k = r * N + c;
      this.board[r][c] = 'bomba';
      this.bombas[k] = this.av ? PELIGRO.bomba.turnos : turnosBomba();
      this.bombasNuevas.add(k);
      this.addBlock(r, c, 'bomba', true);
      this.cameras.main.shake(120, 0.003);
      sfx.alarma();
      if (!save.peligros.bomba) aviso = ['bomba', '¡BOMBA! Limpia su línea antes del 0'];
    }
    const hielos = this.board.flat().filter((v) => v === 'hielo' || v === 'hielo2').length;
    if (conHielo && hielos < PELIGRO.hielo.max && libres.length && rnd() < PELIGRO.hielo.chance) {
      const n = Math.min(libres.length, rnd() < 0.5 ? 1 : 2);
      for (let i = 0; i < n; i++) {
        const [r, c] = libres.pop();
        this.board[r][c] = 'hielo';
        this.addBlock(r, c, 'hielo', true);
      }
      sfx.crack();
      if (!aviso && !save.peligros.hielo) aviso = ['hielo', 'HIELO: se rompe con 2 líneas'];
    }
    if (aviso && !window.__capture) {
      save.peligros[aviso[0]] = true;
      persist();
      this.time.delayedCall(450, () => { if (!this.over) mostrarGuia(this, aviso[0], { auto: true }); });
    }
  }

  // Cada pieza colocada acerca las bombas a 0. Devuelve true si una explotó.
  tickBombas() {
    let boom = null;
    Object.keys(this.bombas).forEach((key) => {
      const k = Number(key);
      if (this.bombasNuevas.has(k)) return;
      this.bombas[k] -= 1;
      this.pintarBomba(k);
      if (this.bombas[k] <= 2 && this.bombas[k] > 0) { sfx.alarma(); vibe(30); }
      if (this.bombas[k] <= 0 && !boom) boom = k;
    });
    this.bombasNuevas.clear();
    if (boom == null) return false;
    this.explotar(Math.floor(boom / N), boom % N);
    return true;
  }

  explotar(r, c) {
    this.busy = true;
    this.causa = 'bomba';
    const { x, y } = this.cellXY(r, c);
    sfx.boom();
    vibe(200);
    this.cameras.main.flash(260, 255, 80, 60);
    this.cameras.main.shake(600, 0.025);
    this.fx.red.explode(40, x, y);
    this.fx.orange.explode(40, x, y);
    this.sparks.explode(40, x, y);
    const ring = this.add.circle(x, y, 40).setStrokeStyle(20, 0xff7a2b).setDepth(170);
    this.tweens.add({ targets: ring, scale: 12, alpha: 0, duration: 650, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
    floatText(this, W / 2, 860, '¡BOOM!', 150, '#ffd23f', '#7a1206');
    this.time.delayedCall(900, () => this.gameOver('¡Explotó la bomba!'));
  }

  desactivarBomba(r, c) {
    if (this.av) this.avSumar('bombas', 1);
    this.mision('bombas', 1);
    const { x, y } = this.cellXY(r, c);
    this.bombasDesactivadas += 1;
    this.addScore(PELIGRO.bomba.puntos);
    this.addBricks(PELIGRO.bomba.ladrillos, x, y);
    this.time.delayedCall(200, () => {
      this.sparks.explode(30, x, y);
      confetti(this, x, y, 30);
      floatText(this, W / 2, BY + 230, `¡DESACTIVADA! +${PELIGRO.bomba.ladrillos}`, 80, '#7ef0a0', '#0e3a1e');
      sfx.coin();
      this.time.delayedCall(120, () => sfx.build());
    });
  }

  // ---------- Modo Aventura ----------
  iniciarAventura() {
    const def = NIVELES[this.nivel];
    this.av = { def, progreso: 0, usadas: 0, fin: false, extra: extraDe(this.nivel), extraOk: false, poderUsado: false };
    this.linesTotal = ['bombas', 'hielo'].includes(def.t) ? PELIGRO.desdeLineas : 0;
    this.nextOffer = this.linesTotal + 6;
    // tablero inicial del nivel
    const COL = { r: 'red', o: 'orange', y: 'yellow', g: 'green', b: 'blue', p: 'purple', k: 'pink', B: 'bomba', I: 'hielo', G: 'gold', '#': 'hueco', V: 'cadv', H: 'cadh', T: 'tierra' };
    // las bombas del nivel tienen cuentas escalonadas por fila, para desactivarlas una tras otra
    const filasBomba = (def.plantilla || []).map((row, r) => (row.includes('B') ? r : -1)).filter((r) => r >= 0);
    (def.plantilla || []).forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      if (ch === 'B') this.bombas[r * N + c] = PELIGRO.bomba.turnos + 2 + 3 * filasBomba.indexOf(r);
      this.board[r][c] = COL[ch];
      this.addBlock(r, c, COL[ch], false);
      if (ch === 'B') this.pintarBomba(r * N + c);
    }));
    // tablero solo con los huecos, para no dar piezas que nunca caben en este nivel
    this.av.base = this.board.some((row) => row.includes('hueco')) ? this.board.map((row) => row.map((v) => (v === 'hueco' ? v : null))) : null;
    this.recordText.setText(`AVENTURA · NIVEL ${this.nivel + 1}`).setColor('#ffd93d');
    // barra del objetivo
    const y = 362;
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0x0c0f30, 0.85); g.fillRoundedRect(BX - 22, y - 28, N * CELL + 44, 56, 28);
    this.avIcon = icon(this, BX + 18, y, iconoObjetivo(def, this), 44).setDepth(6);
    this.avTxt = txt(this, BX + 52, y, '', 30, '#ffffff', { weight: '800', ox: 0 }).setDepth(6);
    this.avPiezas = txt(this, BX + N * CELL + 6, y, '', 30, '#ffd93d', { ox: 1 }).setDepth(6);
    this.avPintar();
    this.time.delayedCall(350, () => toast(this, `${def.nombre}: ${textoObjetivo(def)}`, 1655, 2600));
    // pista de cómo se hace el combo (siempre en los niveles de combo) y el reto extra del nivel
    if (def.t === 'combo') this.time.delayedCall(3050, () => { if (!this.av.fin) toast(this, PISTA_COMBO, 1655, 4200); });
    if (!extraHecho(this.nivel)) this.time.delayedCall(def.t === 'combo' ? 7400 : 3050, () => { if (!this.av.fin) toast(this, `⭐ Extra: ${EXTRAS[this.av.extra]} (+${PREMIO_EXTRA} ladrillos)`, 1655, 2600); });
    const tieneB = (ch) => (def.plantilla || []).some((row) => row.includes(ch));
    const peligro = !window.__capture && ((tieneB('B') && !save.peligros.bomba && 'bomba') || (tieneB('I') && !save.peligros.hielo && 'hielo'));
    if (peligro) { save.peligros[peligro] = true; persist(); this.time.delayedCall(900, () => mostrarGuia(this, peligro, { auto: true })); }
    const aviso = !peligro && AVISO_NUEVO.find(([k, cond]) => cond(def) && !(save.aventura.vistos || {})[k]);
    if (aviso && !window.__capture) {
      (save.aventura.vistos || (save.aventura.vistos = {}))[aviso[0]] = true;
      persist();
      this.time.delayedCall(aviso[0] === 'jefe' ? 1600 : 900, () => { if (!this.av.fin) mostrarGuia(this, aviso[0], { auto: true }); });
    }
    if (def.t === 'jefe') this.time.delayedCall(500, () => this.jefeAparece(0.9));
  }

  // ---------- Jefes de la Aventura ----------
  // El jefe sale grande sobre el tablero un momento (al empezar, al atacar y al caer) y se va
  jefeAparece(seg) {
    const J = JEFES[this.av.def.jefe.id];
    const key = this.textures.exists('jefe_' + this.av.def.jefe.id) ? 'jefe_' + this.av.def.jefe.id : 'jefe_generico';
    const im = this.add.image(W / 2, BY + 250, key).setDepth(180);
    im.setScale(Math.min(430 / im.width, 430 / im.height));
    const s = im.scaleX;
    im.setScale(0);
    this.tweens.add({ targets: im, scaleX: s, scaleY: s, duration: 260, ease: 'Back.Out' });
    this.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 110, yoyo: true, repeat: -1 });
    const nom = txt(this, W / 2, BY + 500, J.nombre, 54, '#ffffff', { stroke: '#3a0a50', strokeW: 12 }).setDepth(181);
    this.time.delayedCall(seg * 1000, () => {
      nom.destroy();
      this.tweens.add({ targets: im, y: BY - 200, alpha: 0, duration: 260 });
      this.time.delayedCall(280, () => im.destroy());
    });
    return im;
  }

  golpeJefe(d, x, y) {
    if (this.av.fin || d <= 0) return;
    this.avSumar('jefe', d);
    floatText(this, Phaser.Math.Clamp(x, 220, 860), y - 130, `-${d} ❤`, 72, '#ff6a7a', '#4a0a14');
    if (this.avIcon) this.tweens.add({ targets: this.avIcon, angle: { from: -25, to: 25 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => this.avIcon.setAngle(0) });
  }

  // Cada «cada» piezas el jefe lanza bloques al tablero
  ataqueJefe() {
    const { def, usadas } = this.av;
    const J = def.jefe;
    if (this.av.fin || this.over || !usadas || usadas % J.cada !== 0 || this.av.ultAtaque === usadas) return;
    this.av.ultAtaque = usadas;
    this.av.ataques = (this.av.ataques || 0) + 1;
    const rnd = rngDe(`${this.semilla}:jefe${this.av.ataques}`);
    const libres = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (this.board[r][c]) continue;
      const enFila = this.board[r].filter(Boolean).length;
      const enCol = this.board.filter((row) => row[c]).length;
      if (enFila < N - 2 && enCol < N - 2) libres.push([r, c]);
    }
    barajar(libres, rnd);
    // qué lanza: tierra, cadenas, hielo o (dragón) una bomba si no hay otra en el tablero
    let tipo = JEFES[J.id].lanza, cant = J.cant;
    if (tipo === 'fuego') {
      if (!Object.keys(this.bombas).length && this.av.ataques % 3 === 0) { tipo = 'bomba'; cant = 1; } else tipo = 'tierra';
    }
    const celdas = libres.slice(0, cant);
    if (!celdas.length) return;
    this.busy = true;
    this.jefeAparece(0.75);
    sfx.alarma();
    this.cameras.main.shake(260, 0.006);
    this.time.delayedCall(420, () => {
      celdas.forEach(([r, c], i) => {
        const color = tipo === 'cadena' ? (rnd() < 0.5 ? 'cadv' : 'cadh') : tipo;
        const { x, y } = this.cellXY(r, c);
        const vuela = this.add.image(W / 2, BY + 250, this.blockTex(color)).setDisplaySize(CELL, CELL).setDepth(185);
        this.tweens.add({ targets: vuela, x, y, duration: 300, delay: i * 90, ease: 'Cubic.In' });
        // el bloque cae con el reloj de la partida (no depende de la animación)
        this.time.delayedCall(310 + i * 90, () => {
          vuela.destroy();
          if (this.board[r][c] || this.over) return;
          this.board[r][c] = color;
          this.addBlock(r, c, color, true);
          if (color === 'bomba') { this.bombas[r * N + c] = PELIGRO.bomba.turnos + 3; this.bombasNuevas.add(r * N + c); this.pintarBomba(r * N + c); }
          sfx.place();
        });
      });
      this.time.delayedCall(420 + celdas.length * 90, () => {
        this.busy = false;
        // si con lo que lanzó ya no cabe ninguna pieza, la partida termina como siempre
        this.checkStuck();
      });
    });
  }

  avPintar() {
    if (!this.avTxt) return;
    const { def, progreso, usadas } = this.av;
    const val = def.t === 'puntos' ? this.score : progreso;
    const meta = def.t === 'puntos' ? def.n.toLocaleString('es-MX') : def.n;
    const ahora = def.t === 'puntos' ? Math.min(val, def.n).toLocaleString('es-MX') : Math.min(val, def.n);
    this.avTxt.setText(def.t === 'jefe' ? `${JEFES[def.jefe.id].nombre}  ❤ ${Math.max(0, def.n - progreso)}/${def.n}`
      : def.t === 'combo' ? `${textoObjetivo(def)} · ahora x${this.combo || 0}` : `${textoObjetivo(def)}  ${ahora}/${meta}`);
    const quedan = def.p - usadas;
    this.avPiezas.setText(`${quedan} piezas`).setColor(quedan <= 3 ? '#ff7a7a' : '#ffd93d');
  }

  // Misiones diarias: suma progreso y avisa cuando se cumple una
  mision(tipo, v) {
    if (!v || this.capturaSinMisiones) return;
    // Logros: mismos contadores (el aviso sale al final de la partida para no tapar el tablero)
    contar(tipo, v).forEach((x, k) => this.time.delayedCall(1200 + k * 1900, () => {
      if (!this.sys.isActive()) return;
      toast(this, `🏅 Logro: ${x.L.nombre} · ${['Bronce', 'Plata', 'Oro'][x.medalla]}`, 268, 1800);
      // la medalla aparece grande sobre el tablero y se va flotando
      const md = medalla(this, W / 2, H * 0.46, x.medalla, 420).setDepth(190);
      const sx = md.scaleX, sy = md.scaleY;
      md.setScale(0);
      this.tweens.add({ targets: md, scaleX: sx, scaleY: sy, duration: 380, ease: 'Back.Out' });
      this.time.delayedCall(1500, () => this.tweens.add({ targets: md, y: H * 0.36, alpha: 0, duration: 400, onComplete: () => md.destroy() }));
      sfx.build();
    }));
    avanzar(tipo, v).forEach((m, k) => this.time.delayedCall(300 + k * 1900, () => {
      if (!this.sys.isActive()) return;
      toast(this, `✔ Misión cumplida: ${textoMision(m)}`, 268, 1800);
      sfx.build();
    }));
  }

  // Reto extra del nivel: se marca al cumplirlo y se cobra al ganar
  marcarExtra(tipo) {
    if (!this.av || this.av.fin || this.av.extraOk || this.av.extra !== tipo) return;
    this.av.extraOk = true;
    this.time.delayedCall(500, () => { if (!this.over) floatText(this, W / 2, BY + 60, `⭐ ¡Reto extra! ${EXTRAS[tipo]}`, 46, '#ffd93d', '#4a2a08'); });
    sfx.coin();
  }

  avSumar(tipo, n) {
    if (!this.av || this.av.def.t !== tipo || this.av.fin) return;
    this.av.progreso += n;
    if (n > 0) this.tweens.add({ targets: this.avTxt, scale: 1.08, duration: 110, yoyo: true });
    this.avPintar();
  }

  avMax(tipo, v) {
    if (!this.av || this.av.def.t !== tipo) return;
    if (v > this.av.progreso) { this.av.progreso = v; this.avPintar(); }
  }

  // true si el nivel terminó (ganado o sin piezas)
  avRevisar() {
    const { def, progreso, usadas } = this.av;
    this.avPintar();
    const val = def.t === 'puntos' ? this.score : progreso;
    if (val >= def.n) { this.finAventura(true); return true; }
    if (usadas >= def.p) { this.finAventura(false, '¡Sin piezas!'); return true; }
    return false;
  }

  finAventura(gano, titulo) {
    if (this.over) return;
    this.over = true;
    this.busy = true;
    this.cancelDrag();
    const { def, usadas } = this.av;
    this.av.fin = true;
    const estrellas = gano ? calcularEstrellas(usadas, def.p, def.t) : 0;
    if (gano && this.av.extra === 'sinpoder' && !this.av.poderUsado) this.av.extraOk = true;
    this.av.premioExtra = gano && this.av.extraOk ? cobrarExtra(this.nivel) : 0;
    const antes = (save.aventura.estrellas || [])[this.nivel] || 0;
    const premio = gano ? guardarResultado(this.nivel, estrellas) : 0;
    this.mision('estrellas', Math.max(0, estrellas - antes)); this.mision('partidas', 1); this.mision('puntos', this.score);
    if (premio || this.av.premioExtra) { this.brickChip.setValue(save.bricks); }
    track('aventura', { nivel: this.nivel + 1, gano, estrellas, piezas: usadas, puntos: this.score, extra: this.av.extra, extraOk: this.av.extraOk });
    if (gano) { sfx.build(); confetti(this, W / 2, 600, 100); this.cameras.main.flash(200, 255, 240, 160); }
    else { sfx.over(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (this.sprites[r][c]) this.sprites[r][c].setTint(0x777788); }
    this.time.delayedCall(gano ? 900 : 700, () => this.resumenAventura(gano, estrellas, premio, titulo));
  }

  resumenAventura(gano, estrellas, premio, titulo) {
    const layer = this.add.container(0, 0).setDepth(300);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());
    const panel = this.add.container(W / 2, 900).setScale(0.3);
    layer.add(panel);
    const g = this.add.graphics();
    marco(g, -420, -440, 840, 940, gano ? 0x2a7a3a : 0xaa5a1e);
    panel.add(g);
    panel.add(txt(this, 0, -360, gano ? `¡Nivel ${this.nivel + 1} superado!` : titulo, 62, '#46286e'));
    panel.add(txt(this, 0, -290, NIVELES[this.nivel].nombre, 34, '#8c7aa0', { weight: '700' }));
    // estrellas
    [-170, 0, 170].forEach((x, i) => {
      const on = i < estrellas;
      const st = icon(this, x, -165 + (i === 1 ? -20 : 0), 'ui_estrella', i === 1 ? 170 : 140);
      if (!on) st.setTint(0x777788).setAlpha(0.45);
      panel.add(st);
      if (on) {
        st.setScale(0.01);
        this.tweens.add({ targets: st, scale: (i === 1 ? 170 : 140) / st.width, delay: 450 + i * 300, duration: 380, ease: 'Back.Out', onStart: () => sfx.coin() });
      }
    });
    if (gano) {
      panel.add(txt(this, 0, -30, `Te sobraron ${NIVELES[this.nivel].p - this.av.usadas} piezas`, 34, '#2a9a4a', { weight: '700' }));
      if (premio) {
        const bt = txt(this, 45, 50, `+${premio} ladrillos`, 50, '#c8502a');
        panel.add(bt);
        panel.add(icon(this, 45 - bt.width / 2 - 55, 50, 'ui_ladrillo', 80));
      } else panel.add(txt(this, 0, 50, estrellas < 3 ? 'Sobran más piezas = más estrellas' : '¡Ya tenías las 3 estrellas!', 30, '#8c7aa0', { weight: '700' }));
    } else {
      panel.add(txt(this, 0, -10, textoObjetivo(NIVELES[this.nivel]), 38, '#c84a4a', { weight: '700' }));
      panel.add(txt(this, 0, 50, '¡Inténtalo de nuevo!', 32, '#8c7aa0', { weight: '700' }));
    }
    // reto extra del nivel
    const ex = this.av.extra, exOk = extraHecho(this.nivel);
    panel.add(txt(this, 0, 120, `${exOk ? '⭐' : '☆'} Extra: ${EXTRAS[ex]}${this.av.premioExtra ? ` · +${this.av.premioExtra} ladrillos` : exOk ? ' · ✔' : ''}`, 30, exOk ? '#c8902a' : '#8c7aa0', { weight: '800' }));
    const siguiente = this.nivel + 1 < NIVELES.length;
    if (gano && siguiente) {
      panel.add(button(this, 0, 225, 600, 120, `Nivel ${this.nivel + 2}`, 0x5ac85a, () => this.scene.restart({ reto: false, nivel: this.nivel + 1 })));
    } else {
      panel.add(button(this, 0, 225, 600, 120, 'Reintentar', 0x5ac85a, () => this.scene.restart({ reto: false, nivel: this.nivel, intento: Math.floor(Math.random() * 1000) })));
    }
    panel.add(button(this, 0, 365, 600, 110, 'Mapa de niveles', 0x6a3ab8, () => this.scene.start('Aventura'), { size: 42 }));
    // debajo de la ventana, sin tapar «Nivel siguiente» ni «Reintentar»
    const mj = botonMasJuegos(this, 0, 600, 520, 80, 30);
    if (mj) panel.add(mj);
    this.tweens.add({ targets: panel, scale: 1, duration: 380, ease: 'Back.Out' });
  }

  // ---------- Partida guardada ----------
  guardarPartida() {
    if (this.pozo) return;
    if (this.reto || this.tiempo || this.vs || this.nivel != null || this.over || window.__capture || !this.pieces.length) return;
    save.partida = {
      v: 1,
      semilla: this.semilla,
      trayN: this.trayN,
      ofertaN: this.ofertaN,
      at: Date.now(),
      board: this.board.map((r) => [...r]),
      pieces: this.pieces.map((p) => (p.used ? { used: true } : { cells: p.cells, color: p.color, gold: p.gold, used: false })),
      score: this.score,
      runBricks: this.runBricks,
      combo: this.combo,
      miss: this.miss,
      linesTotal: this.linesTotal,
      nextOffer: this.nextOffer,
      powers: this.powers.slice(),
      doubleBricks: this.doubleBricks,
      offerPending: this.offerPending || !!this.offerOpen,
      bombas: { ...this.bombas },
    };
    persist();
  }

  reanudar(p) {
    if (p.semilla != null) { this.semilla = p.semilla; this.trayN = p.trayN || 0; this.ofertaN = p.ofertaN || 0; }
    this.bombas = { ...(p.bombas || {}) };
    p.board.forEach((row, r) => row.forEach((col, c) => {
      if (col) { this.board[r][c] = col; this.addBlock(r, c, col, false); }
    }));
    this.score = p.score || 0;
    this.addScore(0);
    this.runBricks = p.runBricks || 0;
    this.combo = p.combo || 0;
    this.miss = p.miss || 0;
    this.linesTotal = p.linesTotal || 0;
    this.nextOffer = p.nextOffer || LINES_PER_OFFER;
    this.powers = (p.powers || []).slice(0, maxPoderes());
    if (p.doubleBricks) {
      this.doubleBricks = true;
      this.brickChip.list[0].clear().fillStyle(0xb47814, 0.9).fillRoundedRect(-115, -40, 230, 80, 40);
    }
    this.renderPowers();
    this.updateComboText();
    if (!p.pieces || p.pieces.every((d) => d.used)) this.newTray(true);
    else this.pieces = p.pieces.map((d, i) => (d.used ? { used: true, c: null } : this.makePiece({ cells: d.cells, color: d.color, gold: d.gold }, i, true)));
    this.offerPending = !!p.offerPending;
    this.time.delayedCall(350, () => toast(this, '¡Partida recuperada! Sigue donde te quedaste', 352, 2200));
    this.time.delayedCall(700, () => this.afterMove());
  }

  // ---------- Contrarreloj ----------
  iniciarTiempo() {
    this.nextOffer = 99999;
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0x0c0f30, 0.8);
    g.fillRoundedRect(BX - 22, 352, N * CELL + 44, 30, 15);
    this.timerBar = this.add.graphics().setDepth(6);
    this.timerText = txt(this, W / 2, 345, '', 40, '#ffffff', { stroke: '#141432', strokeW: 8 }).setDepth(7);
    this.drawTimer();
    txt(this, W / 2, 1720, 'Cada línea suma +1 s · Si te trabas: piezas nuevas -3 s', 28, '#b8b8e0', { weight: '700' });
    this.hintTiempo = txt(this, W / 2, 1790, 'El reloj arranca al mover la primera pieza', 32, '#ffd93d', { weight: '800' });
    this.tweens.add({ targets: this.hintTiempo, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });
    this.time.delayedCall(400, () => toast(this, '¡Haz todos los puntos que puedas en 60 s!', 1655, 2600));
  }

  arrancarTiempo() {
    this.tiempoOn = true;
    if (this.hintTiempo) { this.hintTiempo.destroy(); this.hintTiempo = null; }
  }

  sumarTiempo(ms, x, y) {
    this.tiempoRest = Math.max(0, this.tiempoRest + ms);
    const s = Math.round(ms / 1000);
    floatText(this, Phaser.Math.Clamp(x - 200, 200, 880), y + 10, `${s > 0 ? '+' : ''}${s} s`, 60, s > 0 ? '#7ef0a0' : '#ff7a7a', '#14321e');
    if (this.timerText) this.tweens.add({ targets: this.timerText, scale: 1.35, duration: 120, yoyo: true });
    this.drawTimer();
  }

  updateTiempo(delta) {
    if (!this.tiempoOn || this.over) return;
    this.tiempoRest -= delta;
    const seg = Math.ceil(this.tiempoRest / 1000);
    if (this.tiempoRest <= TIEMPO.alerta && seg !== this.tiempoTick && seg > 0) {
      this.tiempoTick = seg;
      sfx.tick();
      this.tweens.add({ targets: this.timerText, scale: 1.3, duration: 110, yoyo: true });
    }
    if (this.tiempoRest <= 0) {
      this.tiempoRest = 0;
      this.drawTimer();
      this.cameras.main.flash(200, 255, 120, 120);
      floatText(this, W / 2, 860, '¡TIEMPO!', 130, '#ffffff', '#b3260f');
      this.gameOver('¡Se acabó el tiempo!');
      return;
    }
    this.drawTimer();
  }

  drawTimer() {
    if (!this.timerBar) return;
    const k = Phaser.Math.Clamp(this.tiempoRest / TIEMPO.dur, 0, 1);
    const alerta = this.tiempoRest <= TIEMPO.alerta;
    this.timerBar.clear();
    this.timerBar.fillStyle(alerta ? 0xff4e4e : k < 0.5 ? 0xffc23d : 0x5ad86a, 1);
    const w = (N * CELL + 36) * k;
    if (w > 4) this.timerBar.fillRoundedRect(BX - 18, 356, w, 22, 11);
    const s = Math.ceil(this.tiempoRest / 1000);
    this.timerText.setText(`${s} s`).setColor(alerta ? '#ff7a7a' : '#ffffff');
  }

  cancelDrag() {
    if (!this.drag) return;
    const pc = this.drag.piece;
    this.drag = null;
    this.ghost.clear();
    if (pc.c) {
      pc.c.setDepth(20);
      this.tweens.add({ targets: pc.c, x: SLOTS[pc.slot], y: TRAY_Y, scale: 1, duration: 220, ease: 'Cubic.Out' });
    }
  }

  // ---------- Reto del día ----------
  iniciarReto() {
    const R = this.reto;
    this.nextOffer = 9999;
    if (this.acertijo) { this.iniciarAcertijo(); return; }
    this.recordText.setText(`RETO DEL DÍA #${R.numero}`).setColor('#ffd93d');
    this.retoText = txt(this, W / 2, 345, `Líneas: 0 / ${R.meta}`, 34, '#ffffff', { weight: '800' }).setDepth(50);
    R.board.forEach((row, r) => row.forEach((col, c) => {
      if (col) { this.board[r][c] = col; this.addBlock(r, c, col, false); }
    }));
    this.pieces = R.piezas.map((d, i) => this.makePiece({ cells: d.cells.map((x) => [...x]), color: d.color }, i, true));
    txt(this, W / 2, 1690, `Limpia ${R.meta} líneas usando estas 3 piezas`, 38, '#ffffff', { weight: '800' });
    txt(this, W / 2, 1750, 'Las piezas no se repiten: piensa bien dónde va cada una', 28, '#b8b8e0', { weight: '600' });
    const hecho = save.reto.last === today();
    txt(this, W / 2, 1820, hecho ? 'Ya ganaste el premio de hoy: juega por diversión' : `Premio: ${RETO_PREMIO} ladrillos`, 30, hecho ? '#9ad09a' : '#ffd93d', { weight: '700' });
    this.time.delayedCall(450, () => toast(this, `Reto #${R.numero}: limpia ${R.meta} líneas con 3 piezas`, 352, 2400));
  }

  // ---------- Acertijo del día: deja el tablero vacío con 3 piezas (el orden importa) ----------
  bloquesEnTablero() {
    let n = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (this.board[r][c]) n++;
    return n;
  }

  iniciarAcertijo() {
    const R = this.reto;
    this.recordText.setText(`ACERTIJO DEL DÍA #${R.numero}`).setColor('#ffd93d');
    R.board.forEach((row, r) => row.forEach((col, c) => {
      if (col) { this.board[r][c] = col; this.addBlock(r, c, col, false); }
    }));
    this.retoText = txt(this, W / 2, 345, `Quedan ${this.bloquesEnTablero()} bloques`, 34, '#ffffff', { weight: '800' }).setDepth(50);
    this.pieces = R.piezas.map((d, i) => this.makePiece({ cells: d.cells.map((x) => [...x]), color: d.color }, i, true));
    txt(this, W / 2, 1690, 'Deja el tablero VACÍO con estas 3 piezas', 38, '#ffffff', { weight: '800' });
    txt(this, W / 2, 1750, 'El orden importa: piensa cuál va primero', 28, '#b8b8e0', { weight: '600' });
    const hecho = save.acertijo.last === today();
    txt(this, W / 2, 1820, hecho ? 'Ya ganaste el premio de hoy: juega por diversión' : `Premio: ${ACERTIJO_PREMIO} ladrillos`, 30, hecho ? '#9ad09a' : '#ffd93d', { weight: '700' });
    this.time.delayedCall(450, () => toast(this, `Acertijo #${R.numero}: deja el tablero vacío`, 352, 2400));
  }

  finAcertijo() {
    const R = this.reto;
    const quedan = this.bloquesEnTablero();
    const ok = quedan === 0;
    this.mision('partidas', 1); this.mision('puntos', this.score);
    let premio = 0;
    if (ok && save.acertijo.last !== today()) {
      save.acertijo.racha = save.acertijo.last === ayer() ? save.acertijo.racha + 1 : 1;
      save.acertijo.last = today();
      premio = ACERTIJO_PREMIO;
      persist();
      this.addBricks(premio, W / 2, 900, true);
    }
    track('reto', { tipo: 'acertijo', numero: R.numero, ok, quedan, premio: premio > 0 });   // la tabla solo acepta ciertos eventos: va como reto con tipo
    if (ok) { sfx.build(); confetti(this, W / 2, 600, 90); } else sfx.over();
    this.time.delayedCall(ok ? 900 : 600, () => this.resumenAcertijo(ok, premio, quedan));
  }

  resumenAcertijo(ok, premio, quedan) {
    const R = this.reto;
    const layer = this.add.container(0, 0).setDepth(300);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());
    const panel = this.add.container(W / 2, 930).setScale(0.3);
    layer.add(panel);
    const g = this.add.graphics();
    marco(g, -420, -410, 840, 810, 0x6a3ab8);
    panel.add(g);
    panel.add(txt(this, 0, -330, ok ? `¡Acertijo #${R.numero} resuelto!` : '¡Casi!', 58, '#46286e'));
    panel.add(txt(this, 0, -235, ok ? 'Dejaste el tablero vacío' : (quedan === 1 ? 'Quedó 1 bloque' : `Quedaron ${quedan} bloques`), 40, ok ? '#2a9a4a' : '#c84a4a'));
    if (premio) {
      const bt = txt(this, 45, -140, `+${premio} ladrillos`, 50, '#c8502a');
      panel.add(bt);
      panel.add(icon(this, 45 - bt.width / 2 - 55, -140, 'ui_ladrillo', 80));
      panel.add(txt(this, 0, -55, `Racha: ${save.acertijo.racha} ${save.acertijo.racha === 1 ? 'día' : 'días'} seguidos`, 38, '#e0901a'));
    } else if (ok) {
      panel.add(txt(this, 0, -120, 'Ya habías ganado el premio de hoy', 34, '#8c7aa0', { weight: '700' }));
    } else {
      panel.add(txt(this, 0, -120, 'Sí se puede: prueba otro orden', 32, '#8c7aa0', { weight: '700', wrap: 700 }));
    }
    panel.add(txt(this, 0, 30, 'Mañana hay otro acertijo', 32, '#8c7aa0', { weight: '600' }));
    if (ok) {
      panel.add(button(this, 0, 170, 600, 120, 'Jugar partida', 0x5ac85a, () => this.scene.start('Game', { reto: false, modo: null })));
    } else {
      panel.add(button(this, 0, 170, 600, 120, 'Reintentar', 0x5ac85a, () => this.scene.restart({ acertijo: true })));
    }
    panel.add(button(this, 0, 310, 600, 110, 'Menú', 0x6a3ab8, () => this.scene.start('Menu'), { size: 42 }));
    this.tweens.add({ targets: panel, scale: 1, duration: 380, ease: 'Back.Out' });
  }

  finReto() {
    if (this.over) return;
    this.over = true;
    this.busy = true;
    if (this.acertijo) { this.finAcertijo(); return; }
    const R = this.reto;
    const ok = this.linesTotal >= R.meta;
    this.mision('partidas', 1); this.mision('puntos', this.score);
    let premio = 0;
    if (ok && save.reto.last !== today()) {
      save.reto.racha = save.reto.last === ayer() ? save.reto.racha + 1 : 1;
      save.reto.last = today();
      premio = RETO_PREMIO;
      persist();
      this.mision('reto', 1);
      this.addBricks(premio, W / 2, 900, true);
    }
    track('reto', { numero: R.numero, ok, lineas: this.linesTotal, premio: premio > 0 });
    if (ok) { sfx.build(); confetti(this, W / 2, 600, 90); } else sfx.over();
    this.time.delayedCall(ok ? 900 : 600, () => this.resumenReto(ok, premio));
  }

  resumenReto(ok, premio) {
    const R = this.reto;
    const layer = this.add.container(0, 0).setDepth(300);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());
    const panel = this.add.container(W / 2, 930).setScale(0.3);
    layer.add(panel);
    const g = this.add.graphics();
    marco(g, -420, -410, 840, 810, 0x6a3ab8);
    panel.add(g);
    panel.add(txt(this, 0, -330, ok ? `¡Reto #${R.numero} superado!` : '¡Casi!', 62, '#46286e'));
    panel.add(txt(this, 0, -235, `Limpiaste ${Math.min(this.linesTotal, R.meta)} de ${R.meta} líneas`, 40, ok ? '#2a9a4a' : '#c84a4a'));
    if (premio) {
      const bt = txt(this, 45, -140, `+${premio} ladrillos`, 50, '#c8502a');
      panel.add(bt);
      panel.add(icon(this, 45 - bt.width / 2 - 55, -140, 'ui_ladrillo', 80));
      panel.add(txt(this, 0, -55, `Racha: ${save.reto.racha} ${save.reto.racha === 1 ? 'día' : 'días'} seguidos`, 38, '#e0901a'));
    } else if (ok) {
      panel.add(txt(this, 0, -120, 'Ya habías ganado el premio de hoy', 34, '#8c7aa0', { weight: '700' }));
    } else {
      panel.add(txt(this, 0, -120, 'Hay una forma de lograrlo. ¡Inténtalo otra vez!', 32, '#8c7aa0', { weight: '700', wrap: 700 }));
    }
    panel.add(txt(this, 0, 30, 'Mañana hay un reto nuevo', 32, '#8c7aa0', { weight: '600' }));
    if (ok) {
      panel.add(button(this, 0, 170, 600, 120, 'Jugar partida', 0x5ac85a, () => this.scene.start('Game', { reto: false, modo: null })));
    } else {
      panel.add(button(this, 0, 170, 600, 120, 'Reintentar', 0x5ac85a, () => this.scene.restart({ reto: true })));
    }
    panel.add(button(this, 0, 310, 600, 110, 'Menú', 0x6a3ab8, () => this.scene.start('Menu'), { size: 42 }));
    this.tweens.add({ targets: panel, scale: 1, duration: 380, ease: 'Back.Out' });
  }

  // ---------- Fin de partida ----------
  // Fin del Reto semanal: el servidor vuelve a jugar la partida y da el puntaje oficial
  async finPozo() {
    if (this.over) return;
    this.over = true; this.busy = true; this.cancelDrag();
    const veil = this.add.rectangle(W / 2, H / 2, W, H, 0x0c0a24, 0.82).setDepth(300).setInteractive();
    const t = txt(this, W / 2, 760, 'Revisando tu partida…', 54, '#ffffff', { stroke: '#141432', strokeW: 8 }).setDepth(301);
    let r;
    try { r = await terminarPozo(this.pozo.attemptId, this.pzMoves, save.apodo || undefined); }
    catch (e) { r = { ok: false, error: e.message }; }
    if (!this.sys.isActive()) return;
    if (r.ok) {
      t.setText(r.record ? '¡Nuevo récord en el Reto semanal!' : 'Partida registrada');
      txt(this, W / 2, 880, Number(r.score).toLocaleString('es-MX'), 110, '#ffd93d', { stroke: '#3a1250', strokeW: 12 }).setDepth(301);
      txt(this, W / 2, 990, r.rank ? `Vas #${r.rank} esta semana` : '', 44, '#ffffff', { weight: '700' }).setDepth(301);
      if (r.record) { confetti(this, W / 2, 700, 80); sfx.build(); }
    } else {
      t.setText(r.error || 'No se pudo registrar la partida');
      t.setFontSize(40);
    }
    button(this, W / 2, 1250, 600, 130, 'Ver el Reto semanal', 0xd8a020, () => this.scene.start('Pozo'), { size: 46 }).setDepth(301);
    button(this, W / 2, 1410, 600, 110, 'Menú', 0x2c3070, () => this.scene.start('Menu'), { size: 40 }).setDepth(301);
    veil.setDepth(300);
  }

  gameOver(titulo) {
    if (this.pozo) { this.finPozo(); return; }
    if (this.av && !this.av.fin) { this.finAventura(false, titulo || '¡Sin espacio!'); return; }
    if (this.over && this.summaryShown) return;
    this.over = true;
    this.summaryShown = true;
    this.cancelDrag();
    this.combo = 0;
    this.updateComboText();
    this.busy = true;
    let endBricks = Math.floor(this.score / (this.evento ? EVENTO.divisorBono : BRICKS.endPer));
    endBricks += Math.ceil((this.runBricks + endBricks) * extraLadrillos());   // bono del Muelle
    if (endBricks > 0) this.addBricks(endBricks, W / 2, 900);
    const recordPrev = this.tiempo ? save.tiempo.record : save.record;
    const newRecord = this.score > recordPrev;
    track('partida', { modo: this.vs ? (this.tiempo ? 'vs-tiempo' : 'vs') : this.tiempo ? 'tiempo' : 'normal', puntos: this.score, lineas: this.linesTotal, ladrillos: this.runBricks, record: newRecord, segundos: Math.round((this.time.now - this.t0) / 1000), tema: this.tema || '', causa: this.causa || 'espacio', bombas: this.bombasDesactivadas });
    if (this.tiempo) {
      if (newRecord) save.tiempo.record = this.score;
      save.tiempo.partidas += 1;
    } else if (newRecord) save.record = this.score;
    // las 5 mejores partidas del modo normal (para «tu 2.ª mejor partida»)
    this.puestoTop = null;
    if (!this.tiempo && !this.vs && this.score > 0) {
      const top = (save.topClasico && save.topClasico.length) ? save.topClasico : (recordPrev > 0 ? [recordPrev] : []);
      const puesto = top.filter((v) => v > this.score).length + 1;
      if (puesto <= 5) this.puestoTop = puesto;
      save.topClasico = [...top, this.score].sort((a, b) => b - a).slice(0, 5);
    }
    save.games += 1;
    save.partida = null;
    terminarPrueba();
    this.mision('partidas', 1); this.mision('puntos', this.score); if (this.tiempo) this.mision('tiempo', 1);
    persist();
    sfx.over();
    for (let r = 0; r < N; r++) {
      this.time.delayedCall(r * 70, () => {
        for (let c = 0; c < N; c++) if (this.sprites[r][c]) this.sprites[r][c].setTint(0x777788);
      });
    }
    this.time.delayedCall(900, () => this.showSummary(newRecord, titulo || '¡Sin espacio!'));
    if (this.tiempo && !this.vs && !CRAZY) this.subirRanking();
  }

  async subirRanking() {
    if (window.__capture || this.score <= 0) return;
    if (!save.apodo) {
      await new Promise((r) => this.time.delayedCall(1300, r));
      const a = await pedirApodo('¡Entra al ranking!', 'Elige tu apodo para el top semanal');
      if (!a) return;
    }
    try {
      const res = await enviarPuntaje(this.score);
      if (res && this.rankTxt) this.rankTxt.setText(`Ranking semanal: lugar #${res.lugar}`).setColor(res.lugar <= 3 ? '#e0901a' : '#6a3ab8');
    } catch (e) {
      if (!this.rankTxt) return;
      if (/espera/.test(e.message)) this.rankTxt.setText('Ranking: se guardará tu mejor puntaje');
      else this.rankTxt.setText('Ranking: sin conexión');
    }
  }

  showSummary(newRecord, titulo) {
    const layer = this.add.container(0, 0).setDepth(300);
    layer.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive());
    const panel = this.add.container(W / 2, 900).setScale(0.3);
    layer.add(panel);
    const g = this.add.graphics();
    marco(g, -420, -440, 840, CRAZY && !this.vs ? 880 : 1000, 0xaa5a1e);
    panel.add(g);
    const vs = this.vs;
    const gano = vs && this.score > vs.p;
    if (vs) titulo = gano ? `¡Le ganaste a ${vs.n}!` : `¡Casi! ${vs.n} ganó`;
    panel.add(txt(this, 0, -360, titulo, titulo.length > 16 ? 58 : 70, '#46286e'));
    panel.add(txt(this, 0, -270, 'Puntos', 34, '#8c7aa0', { weight: '700' }));
    panel.add(txt(this, 0, -190, this.score.toLocaleString('es-MX'), 110, '#46286e'));
    if (vs) {
      const dif = Math.abs(this.score - vs.p).toLocaleString('es-MX');
      panel.add(txt(this, 0, -90, gano ? `${vs.n} hizo ${vs.p.toLocaleString('es-MX')} · le ganaste por ${dif}` : `${vs.n} hizo ${vs.p.toLocaleString('es-MX')} · te faltaron ${dif}`, 32, gano ? '#2a9a4a' : '#c84a4a', { weight: '700' }));
    } else if (newRecord) {
      const rec = txt(this, 0, -90, '¡NUEVO RÉCORD!', 46, '#e0901a', { stroke: '#ffffff', strokeW: 6 });
      panel.add(rec);
      this.tweens.add({ targets: rec, scale: 1.1, duration: 400, yoyo: true, repeat: -1 });
    } else if (this.puestoTop && this.puestoTop > 1) {
      panel.add(txt(this, 0, -90, `¡Tu ${this.puestoTop}.ª mejor partida! · Récord: ${save.record.toLocaleString('es-MX')}`, 34, '#2a9a4a', { weight: '800' }));
    } else {
      panel.add(txt(this, 0, -90, `Récord${this.tiempo ? ' 60 s' : ''}: ${(this.tiempo ? save.tiempo.record : save.record).toLocaleString('es-MX')}`, 36, '#8c7aa0', { weight: '700' }));
    }
    const bt = txt(this, 45, 10, `+${this.runBricks} ladrillos`, 50, '#c8502a');
    panel.add(bt);
    panel.add(icon(this, 45 - bt.width / 2 - 55, 10, 'ui_ladrillo', 80));
    const next = BUILDINGS.find((b) => !isBuilt(b.id));
    if (next && !vs && !this.tiempo) {
      const ok = save.bricks >= next.cost;
      panel.add(txt(this, 0, 95, ok ? `¡Ya te alcanza para ${conArt(next)}!` : `Te faltan ${next.cost - save.bricks} para ${conArt(next)}`, 32, ok ? '#2a9a4a' : '#8c7aa0', { weight: '700' }));
    }
    if (vs) panel.add(txt(this, 0, 95, 'Mismas piezas para los dos', 30, '#8c7aa0', { weight: '700' }));
    this.rankTxt = null;
    if (this.tiempo && !vs && !CRAZY) { this.rankTxt = txt(this, 0, 95, 'Enviando al ranking…', 32, '#6a3ab8', { weight: '700' }); panel.add(this.rankTxt); }
    // Retar: el amigo juega con las mismas piezas que salieron en esta partida
    // (en CrazyGames no: el link del reto lleva a la versión web)
    if (!CRAZY || vs) {
      const retar = button(this, 0, 205, 600, 120, vs ? (gano ? 'Regresarle el reto' : 'Retar a otro amigo') : 'Retar a un amigo', 0x7a4ad8,
        () => compartirReto(this, this.semilla, this.score, this.tiempo, gano), { size: 44 });
      panel.add(retar);
      this.tweens.add({ targets: retar, scale: 1.04, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    if (vs) {
      panel.add(button(this, -155, 340, 290, 110, 'Revancha', 0x5ac85a, () => this.scene.restart({ reto: false, vs }), { size: 40 }));
      panel.add(button(this, 155, 340, 290, 110, 'Jugar normal', 0xff8c2b, () => this.scene.restart({ reto: false, modo: null }), { size: 36 }));
    } else {
      const yo = CRAZY ? 230 : 340;   // sin «Retar a un amigo», los botones suben
      panel.add(button(this, 0, yo, 600, CRAZY ? 120 : 110, this.tiempo ? 'Otra vez (60 s)' : 'Otra partida', 0x5ac85a, () => this.scene.restart({ reto: false, modo: this.tiempo ? 'tiempo' : null }), { size: 44 }));
      panel.add(button(this, 0, yo + 125, 600, 100, 'Ir al pueblo', 0xff8c2b, () => this.scene.start('Village'), { size: 38 }));
    }
    if (vs) panel.add(button(this, 0, 465, 600, 100, 'Ir al pueblo', 0x8a6a3a, () => this.scene.start('Village'), { size: 38 }));
    // Más juegos de DarkShadow: debajo de la ventana (y debajo de la oferta del tema del día, si la hay)
    const mj = botonMasJuegos(this, 0, this.pruebaTema ? 830 : 650, 520, 80, 30);
    if (mj) panel.add(mj);
    // Jugó con el tema del día (prestado): se ofrece quedárselo, sin insistir
    if (this.pruebaTema) {
      const t = this.pruebaTema;
      panel.add(txt(this, 0, 640, `¿Te gustó el tema ${NOMBRE_TEMA[t]}?`, 30, '#ffffff', { weight: '700', stroke: '#2a1450', strokeW: 6 }));
      panel.add(button(this, 0, 716, 480, 80, `Quedármelo · ${precioTema(t)}`, 0x4a2a8a, () => {
        track('prueba_oferta', { tema: t });
        this.scene.start('Shop', { tab: 'shadow' });
      }, { size: 32, iconKey: 'ui_shadow' }));
    }
    this.tweens.add({ targets: panel, scale: 1, duration: 380, ease: 'Back.Out' });
    if (newRecord || gano) confetti(this, W / 2, 600, 80);
  }
}
