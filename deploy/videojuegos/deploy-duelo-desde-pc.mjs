#!/usr/bin/env node
// Publica LAST OF THE WIZARDS en https://danielmateu.es/videojuegos/last-of-the-wizards/ desde el PC.
//
// Copia de /var/www/danielmateu.es/deploy/videojuegos/deploy-duelo-desde-pc.mjs (servidor del portfolio).
// Va en la carpeta del juego como tools/deploy.mjs y se lanza con `npm run deploy`:
//
//   "deploy":          "node tools/deploy.mjs",
//   "deploy:lista":    "ssh Portfolio publicar-duelo --lista",
//   "deploy:estado":   "ssh Portfolio publicar-duelo --estado",
//   "deploy:anterior": "ssh Portfolio publicar-duelo --anterior"
//
// Pasos: npm run build -> junta dist/, servidor/ y un package.json mínimo en una carpeta temporal
// (el del proyecto no se toca) -> .tgz -> scp -> publicar-duelo, que instala dependencias, copia la
// base, reinicia y, si /api/salud no responde bien, vuelve sola a la versión anterior.
// Necesita el host "Portfolio" en ~/.ssh/config (o JUEGOS_HOST=otro) y tar/scp/ssh (vienen con Windows 10/11).

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_PUBLICA = 'https://danielmateu.es/videojuegos/last-of-the-wizards/';
const DEPENDENCIAS = ['ws', 'nodemailer'];
const host = process.env.JUEGOS_HOST || 'Portfolio';
const sinBuild = process.argv.includes('--sin-build');
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const enRaiz = (...p) => join(raiz, ...p);

class Fallo extends Error {}

function paso(titulo, cmd, args, opciones = {}) {
  console.log(`\n> ${titulo}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: raiz, ...opciones });
  if (r.error || r.status !== 0) {
    throw new Fallo(`Falló: ${titulo}${r.error ? ` (${r.error.message})` : ''}`);
  }
}

// Lo que nunca sale del PC, esté donde esté dentro de dist/ o servidor/.
function permitido(ruta) {
  const nombre = basename(ruta).toLowerCase();
  if (nombre.startsWith('.env') || nombre === 'node_modules' || nombre === 'certs') return false;
  if (/\.(map|log|pem|key|db|db-wal|db-shm|db-journal)$/.test(nombre)) return false;
  const partes = relative(raiz, ruta).split(sep);
  return !(partes[0] === 'servidor' && partes[1] === 'datos');
}

function paqueteMinimo() {
  const pkg = JSON.parse(readFileSync(enRaiz('package.json'), 'utf8'));
  const dependencies = {};
  for (const d of DEPENDENCIAS) {
    // La versión exacta que tienes instalada y probada; si no está, la del package.json.
    const instalada = enRaiz('node_modules', d, 'package.json');
    const version = existsSync(instalada)
      ? JSON.parse(readFileSync(instalada, 'utf8')).version
      : pkg.dependencies?.[d] ?? pkg.devDependencies?.[d];
    if (!version) throw new Fallo(`No encuentro la versión de ${d}: lanza antes npm install.`);
    dependencies[d] = version;
  }
  return {
    name: 'duelo-magos',
    version: pkg.version ?? '0.0.0',
    private: true,
    ...(pkg.type ? { type: pkg.type } : {}),
    dependencies,
  };
}

async function comprobar() {
  console.log(`\n> Comprobando ${URL_PUBLICA}`);
  const web = await fetch(URL_PUBLICA, { cache: 'no-store' });
  const salud = await fetch(`${URL_PUBLICA}api/salud`, { cache: 'no-store' });
  const datos = await salud.json().catch(() => ({}));
  const bien = {
    [`web -> ${web.status}`]: web.ok,
    [`api/salud -> ${salud.status} ${JSON.stringify(datos).slice(0, 200)}`]:
      salud.ok && datos.juego === 'duelo' && datos.confirmar === true,
    'cabecera Content-Security-Policy': web.headers.has('content-security-policy'),
    'cabecera Permissions-Policy': web.headers.has('permissions-policy'),
  };
  for (const [que, ok] of Object.entries(bien)) console.log(`  ${ok ? 'OK     ' : 'REVISAR'} ${que}`);
  return Object.values(bien).every(Boolean);
}

const trabajo = mkdtempSync(join(tmpdir(), 'duelo-magos-'));
const paquete = `duelo-magos-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}.tgz`;
const remoto = `/tmp/${paquete}`;
let subiendo = false;

try {
  // shell: true para que Windows encuentre npm.cmd
  if (!sinBuild) paso('Compilando (npm run build)', 'npm run build', [], { shell: true });
  for (const f of ['dist/index.html', 'servidor/index.mjs', 'servidor/copia.mjs']) {
    if (!existsSync(enRaiz(f))) throw new Fallo(`No encuentro ${f}`);
  }

  const contenido = join(trabajo, 'contenido');
  mkdirSync(contenido);
  for (const c of ['dist', 'servidor']) {
    cpSync(enRaiz(c), join(contenido, c), { recursive: true, filter: permitido });
  }
  writeFileSync(join(contenido, 'package.json'), `${JSON.stringify(paqueteMinimo(), null, 2)}\n`);

  // Rutas relativas, sin «C:\»: el tar de Git y scp tomarían «C:» por un servidor remoto.
  paso('Empaquetando dist/, servidor/ y package.json', 'tar',
    ['-czf', paquete, '-C', 'contenido', 'dist', 'servidor', 'package.json'], { cwd: trabajo });
  console.log(`  ${(statSync(join(trabajo, paquete)).size / 1048576).toFixed(1)} MB`);

  subiendo = true;
  paso(`Subiendo a ${host}`, 'scp', ['-q', paquete, `${host}:${remoto}`], { cwd: trabajo });
  paso('Publicando en el servidor', 'ssh', [host, 'publicar-duelo', remoto]);
  subiendo = false;

  if (!(await comprobar())) throw new Fallo('Publicado, pero la dirección pública no responde como debería.');
  console.log(`\nPublicado: ${URL_PUBLICA}`);
  console.log('Para volver a la versión anterior: npm run deploy:anterior');
} catch (e) {
  console.error(`\n${e instanceof Fallo ? e.message : e.stack}`);
  // Si la subida se cortó, que no quede el paquete a medias en el servidor.
  if (subiendo) spawnSync('ssh', [host, 'rm', '-f', remoto], { stdio: 'ignore' });
  process.exitCode = 1;
} finally {
  rmSync(trabajo, { recursive: true, force: true });
}
