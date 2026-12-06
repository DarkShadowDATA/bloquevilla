// Pantalla de carga instantánea de index.html (#carga): logo, «Cargando…» en 3 idiomas y barra.
// Sale con el HTML; aquí la barra sigue el avance real de las imágenes y se quita cuando ya se ve el juego.
const el = () => document.getElementById('carga');

/** Avance real de 0 a 1 (la barra nunca retrocede). */
export function progresoCarga(p) {
  const c = el(); if (!c) return;
  const barra = c.querySelector('.carga-barra i'); if (!barra) return;
  const actual = parseFloat(getComputedStyle(barra).width) / (barra.parentNode.clientWidth || 1);
  c.classList.add('real');
  barra.style.width = Math.max(actual * 100, 10 + p * 90) + '%';
}

/** Llena la barra y la desvanece (0.35 s). */
export function quitarCarga() {
  const c = el(); if (!c) return;
  progresoCarga(1);
  setTimeout(() => { c.classList.add('fuera'); setTimeout(() => c.remove(), 400); }, 120);
}
