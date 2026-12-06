#!/usr/bin/env node
// Sube el servidor de partidas online de SAN PALMERAS (carpeta server/) al servidor del portfolio.
//
// Copia de /var/www/danielmateu.es/deploy/videojuegos/deploy-salas-desde-pc.mjs (servidor del portfolio).
// Va en la carpeta del juego como tools/deploy-salas.mjs y se lanza con `npm run deploy:salas`:
//
//   "deploy:salas":          "node tools/deploy-salas.mjs",
//   "deploy:salas:anterior": "ssh Portfolio publicar-salas --anterior",
//   "deploy:salas:estado":   "ssh Portfolio publicar-salas --estado"
//
// Empaqueta server/ (sin node_modules) -> scp -> publicar-salas, que instala las dependencias,
// reinicia el servicio san-palmeras-salas y, si /salud no responde, vuelve sola a la versión anterior.
// Las salas guardadas (/var/lib/san-palmeras/salas) no se tocan.

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, statSync } from 'node:fs';

const host = process.env.JUEGOS_HOST || 'Portfolio';
const carpeta = process.argv[2] || 'server';

function paso(titulo, cmd, args) {
  console.log(`\n> ${titulo}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.error || r.status !== 0) {
    console.error(`\nFalló: ${cmd} ${args.join(' ')}${r.error ? ` (${r.error.message})` : ''}`);
    process.exit(1);
  }
}

if (!existsSync(`${carpeta}/package.json`)) {
  console.error(`No hay ${carpeta}/package.json: lánzalo desde la carpeta del juego.`);
  process.exit(1);
}

// Nombre relativo, sin «C:\»: el tar de Git interpretaría «C:» como un servidor remoto.
const paquete = 'san-palmeras-salas.tgz';
const remoto = `/tmp/san-palmeras-salas-${Date.now()}.tgz`;
try {
  paso(`Empaquetando ${carpeta}/`, 'tar', ['-czf', paquete, '--exclude=node_modules', '--exclude=.env', '-C', carpeta, '.']);
  console.log(`  ${(statSync(paquete).size / 1024).toFixed(0)} KB`);
  paso(`Subiendo a ${host}`, 'scp', ['-q', paquete, `${host}:${remoto}`]);
  paso('Instalando y reiniciando en el servidor', 'ssh', [host, 'publicar-salas', remoto]);
} finally {
  rmSync(paquete, { force: true });
}
console.log('\nPara volver a la versión anterior: npm run deploy:salas:anterior');
