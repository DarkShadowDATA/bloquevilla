import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

// Desde 2.6 el juego ya no va en un solo archivo: dist/index.html carga el código y las imágenes van aparte en dist/assets
// (con nombre que cambia en cada versión y caché larga), para que en el celular empiece a jugar sin bajar todo el juego.
// itch.io abre la versión en línea (itch/bloquevilla_itch.html), así que no necesita el archivo único.
//
// Versión CrazyGames (`npm run build:crazy` → dist-crazy/ y bloquevilla-crazygames.zip): rutas relativas, sin nada de
// darkshadow-studios.com ni de Google (la letra va dentro), sin tarjeta para compartir ni service worker. Cloudflare
// solo publica dist/, así que esta versión nunca sale en la página del estudio. En el código: CRAZY de src/config.js.
const sinEstudio = () => ({
  name: 'html-crazygames',
  transformIndexHtml(html) {
    return html
      .replace(/^\s*<!-- Ventana «Comprar Shadow».*\n/m, '')
      .replace(/^\s*<script src="https:\/\/darkshadow-studios\.com[^\n]*\n/m, '')
      .replace(/^\s*<link rel="(preconnect|manifest|canonical|apple-touch-icon)"[^\n]*\n/gm, '')
      .replace(/^\s*<link href="https:\/\/fonts\.googleapis[^\n]*\n/m, '')
      .replace(/^\s*<!-- Tarjeta al compartir[^\n]*\n/m, '')
      .replace(/^\s*<meta (property="og:|name="twitter:|name="apple-|name="mobile-web)[^\n]*\n/gm, '')
      .replace(/<title>[^<]*<\/title>/, '<title>Bloquevilla</title>')
      .replace('<link rel="icon" href="/icon-192.png" />', '<link rel="icon" href="./icon-192.png" />')
      .replace('<style>', `<style>
    @font-face { font-family: 'Poppins'; font-weight: 500; font-display: swap; src: url(./fonts/poppins-500.woff2) format('woff2'); }
    @font-face { font-family: 'Poppins'; font-weight: 700; font-display: swap; src: url(./fonts/poppins-700.woff2) format('woff2'); }
    @font-face { font-family: 'Poppins'; font-weight: 800; font-display: swap; src: url(./fonts/poppins-800.woff2) format('woff2'); }`);
  },
});

// En la versión CrazyGames, src/dsev.js (analítica del estudio, no se toca) se cambia por crazy/dsev.js, que no manda nada.
const sinAnalitica = () => ({
  name: 'dsev-crazygames',
  enforce: 'pre',
  async resolveId(source, importer, opts) {
    if (!/(^|\/)dsev\.js$/.test(source)) return null;
    const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
    return r && /src[\\/]dsev\.js$/.test(r.id) ? fileURLToPath(new URL('./crazy/dsev.js', import.meta.url)) : null;
  },
});

// Logo de la pantalla de carga de index.html, metido dentro del HTML (carga/logo.webp, 560 px) para que salga sin esperar nada.
const logoCarga = () => ({
  name: 'logo-carga',
  transformIndexHtml(html) {
    const b64 = readFileSync(fileURLToPath(new URL('./carga/logo.webp', import.meta.url))).toString('base64');
    return html.replace('__LOGO_CARGA__', 'data:image/webp;base64,' + b64);
  },
});

export default defineConfig(({ mode }) => {
  const crazy = mode === 'crazy';
  return {
    base: crazy ? './' : '/',
    publicDir: crazy ? 'crazy/public' : 'public',
    plugins: crazy ? [logoCarga(), sinEstudio(), sinAnalitica()] : [logoCarga()],
    build: { target: 'es2019', chunkSizeWarningLimit: 4000, assetsInlineLimit: 2048, outDir: crazy ? 'dist-crazy' : 'dist' },
  };
});
