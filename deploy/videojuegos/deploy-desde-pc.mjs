#!/usr/bin/env node
// Publica un videojuego web (Vite) en danielmateu.es/videojuegos/<juego>/ desde el PC.
//
// Copia de /var/www/danielmateu.es/deploy/videojuegos/deploy-desde-pc.mjs (servidor del portfolio).
// Va en la carpeta del juego como tools/deploy.mjs y se lanza con `npm run deploy`:
//
//   "deploy":          "node tools/deploy.mjs palmerales",
//   "deploy:lista":    "ssh Portfolio publicar-juego palmerales --lista",
//   "deploy:anterior": "ssh Portfolio publicar-juego palmerales --anterior"
//
// Pasos: npm run build -> empaqueta dist/ (sin .map) -> scp al servidor -> publicar-juego,
// que lo deja en releases/<fecha>, cambia el enlace "current" y guarda las 3 últimas.
// Necesita el host "Portfolio" en ~/.ssh/config (o JUEGOS_HOST=otro) y tar/scp/ssh,
// que vienen con Windows 10/11.

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, statSync } from 'node:fs';

const juego = process.argv[2];
const sinBuild = process.argv.includes('--sin-build');
const host = process.env.JUEGOS_HOST || 'Portfolio';

if (!juego || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(juego)) {
  console.error('Uso: node tools/deploy.mjs <juego> [--sin-build]   (p. ej. palmerales)');
  process.exit(2);
}

function paso(titulo, cmd, args, opciones = {}) {
  console.log(`\n> ${titulo}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opciones });
  if (r.error || r.status !== 0) {
    console.error(`\nFalló: ${cmd} ${args.join(' ')}${r.error ? ` (${r.error.message})` : ''}`);
    process.exit(1);
  }
}

if (!sinBuild) {
  // shell: true para que Windows encuentre npm.cmd
  paso('Compilando (npm run build)', 'npm', ['run', 'build'], { shell: true });
}
if (!existsSync('dist/index.html')) {
  console.error('No hay dist/index.html: ¿ha fallado el build o no estás en la carpeta del juego?');
  process.exit(1);
}

// Nombre relativo, sin «C:\»: el tar de Git interpretaría «C:» como un servidor remoto.
const sello = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const paquete = `${juego}-${sello}.tgz`;
const remoto = `/tmp/${paquete}`;

try {
  paso('Empaquetando dist/', 'tar', ['-czf', paquete, '--exclude=*.map', '-C', 'dist', '.']);
  console.log(`  ${(statSync(paquete).size / 1048576).toFixed(1)} MB`);
  paso(`Subiendo a ${host}`, 'scp', ['-q', paquete, `${host}:${remoto}`]);
  paso('Publicando en el servidor', 'ssh', [host, 'publicar-juego', juego, remoto]);
} finally {
  rmSync(paquete, { force: true });
}

const url = `https://danielmateu.es/videojuegos/${juego}/`;
try {
  const r = await fetch(url, { cache: 'no-store' });
  console.log(`\nComprobación: ${url} -> ${r.status} ${r.ok ? 'OK' : 'REVISAR'}`);
} catch (e) {
  console.log(`\nNo he podido abrir ${url} para comprobarlo (${e.message}); míralo en el navegador.`);
}
console.log('Para volver a la versión anterior: npm run deploy:anterior');
