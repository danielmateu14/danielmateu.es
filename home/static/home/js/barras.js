// ============================================================
// Fondo de la portada: barritas rojas y negras (sustituye al robot).
//
// Con ratón: las barritas cercanas crecen, giran alrededor del cursor, se
// encienden y se apagan despacio (dejan estela). En móvil: salen ondas de la
// foto cada pocos segundos y de donde se toca, y se inclinan al deslizar.
//
// Es un lienzo 2D con unas mil líneas agrupadas por color. En reposo va a media
// velocidad y fuera de la vista o en otra pestaña no se ejecuta nada.
// ============================================================
(function () {
    const hero = document.querySelector('.hero-section');
    const lienzo = document.querySelector('.hero-barras');
    const ctx = lienzo && lienzo.getContext('2d');
    if (!ctx) return;

    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tactil = window.matchMedia('(hover: none)').matches;
    const PASO = tactil ? 28 : 34;      // separación entre barritas
    const RADIO = tactil ? 110 : 190;   // hasta dónde llega el ratón o el dedo
    const TONOS = 14;
    // De casi negro a rojo
    const colores = Array.from({ length: TONOS }, (_, i) => {
        const t = i / (TONOS - 1);
        return `rgb(${Math.round(36 + 203 * t)},${Math.round(35 + 25 * t)},${Math.round(38 + 22 * t)})`;
    });
    const grupos = Array.from({ length: TONOS }, () => []);

    let ancho = 0, alto = 0, arriba = 0, total = 0;
    let X, Y, energia, giro;
    let puntero = null;                 // posición en la ventana, o null
    let ondas = [];
    let inclina = 0, scrollAntes = window.scrollY;
    let visible = true, pedido = 0, antes = 0, reloj = 0, ultimoToque = -9, proxima = 1.2;

    function medir() {
        const r = hero.getBoundingClientRect();
        arriba = r.top + window.scrollY;
        if (Math.round(r.width) === ancho && Math.round(r.height) === alto) return;
        ancho = Math.round(r.width);
        alto = Math.round(r.height);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        lienzo.width = Math.round(ancho * dpr);
        lienzo.height = Math.round(alto * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        const cols = Math.ceil(ancho / PASO) + 1, filas = Math.ceil(alto / PASO) + 1;
        total = cols * filas;
        X = new Float32Array(total);
        Y = new Float32Array(total);
        energia = new Float32Array(total);
        giro = new Float32Array(total);
        for (let i = 0; i < total; i++) {
            X[i] = (i % cols) * PASO + PASO / 4;
            Y[i] = Math.floor(i / cols) * PASO + PASO / 4;
        }
        dibujar(0);
    }

    function dibujar(dt) {
        const sube = 1 - Math.exp(-dt * 14), baja = 1 - Math.exp(-dt * 1.9);
        const px = puntero ? puntero.x : 0;
        const py = puntero ? puntero.y + window.scrollY - arriba : 0;
        grupos.forEach((g) => { g.length = 0; });

        for (let i = 0; i < total; i++) {
            const x = X[i], y = Y[i];
            // Oleaje de fondo: manchas que van y vienen
            const ola = Math.sin(x * 0.006 + reloj * 0.55) + Math.sin(y * 0.009 - reloj * 0.4 + x * 0.003);
            let quiere = 0, angulo = 0;
            if (puntero) {
                const dx = x - px, dy = y - py, d = Math.sqrt(dx * dx + dy * dy);
                if (d < RADIO) {
                    const f = 1 - d / RADIO;
                    quiere = f * f * (3 - 2 * f);
                    angulo = Math.atan2(dy, dx);
                }
            }
            for (let k = 0; k < ondas.length; k++) {
                const o = ondas[k], dx = x - o.x, dy = y - o.y;
                const f = (1 - Math.abs(Math.sqrt(dx * dx + dy * dy) - o.r) / 62) * o.fuerza;
                if (f > quiere) { quiere = f; angulo = Math.atan2(dy, dx); }
            }
            energia[i] += (quiere - energia[i]) * (quiere > energia[i] ? sube : baja);
            if (quiere > 0.02) {
                // Una barra girada 180° es la misma: se va por el camino corto
                let dif = (angulo - giro[i]) % Math.PI;
                if (dif > Math.PI / 2) dif -= Math.PI; else if (dif < -Math.PI / 2) dif += Math.PI;
                giro[i] += dif * sube * Math.min(1, quiere * 2);
            } else {
                giro[i] -= giro[i] * baja;
            }
            const e = energia[i];
            const a = giro[i] + ola * 0.16 + inclina;
            const medio = 4.5 + ola * 1.2 + e * 9;
            const s = Math.sin(a) * medio, c = Math.cos(a) * medio;
            const tono = Math.min(1, Math.max(0, ola - 0.7) * 0.34 + e);
            grupos[Math.round(tono * (TONOS - 1))].push(x - s, y - c, x + s, y + c);
        }

        ctx.clearRect(0, 0, ancho, alto);
        for (let g = 0; g < TONOS; g++) {
            const p = grupos[g];
            if (!p.length) continue;
            ctx.beginPath();
            for (let j = 0; j < p.length; j += 4) { ctx.moveTo(p[j], p[j + 1]); ctx.lineTo(p[j + 2], p[j + 3]); }
            ctx.strokeStyle = colores[g];
            ctx.lineWidth = 2.6 + g / TONOS * 1.8;
            ctx.stroke();
        }
    }

    function lanzarOnda(x, y, fuerza) {
        ondas.push({ x, y, r: 0, inicial: fuerza, fuerza });
        if (ondas.length > 4) ondas.shift();
    }

    function ondaDeLaFoto() {
        const foto = hero.querySelector('.image-container');
        if (!foto) return;
        const f = foto.getBoundingClientRect(), h = hero.getBoundingClientRect();
        lanzarOnda(f.left + f.width / 2 - h.left, f.top + f.height / 2 - h.top, 0.75);
    }

    function paso(ahora) {
        pedido = requestAnimationFrame(paso);
        const activo = ondas.length || Math.abs(inclina) > 0.02 || reloj - ultimoToque < 1.6;
        const pasado = ahora - antes;
        if (!activo && pasado < 30) return;     // en reposo, unos 30 por segundo
        antes = ahora;
        const dt = Math.min(0.05, Math.max(0, pasado / 1000));
        reloj += dt;
        if (tactil) {
            if (reloj > proxima) { ondaDeLaFoto(); proxima = reloj + 4.2; }
            const y = window.scrollY;
            const meta = Math.max(-1, Math.min(1, (y - scrollAntes) / 22));
            scrollAntes = y;
            inclina += (meta - inclina) * (1 - Math.exp(-dt * 7));
        }
        ondas.forEach((o) => { o.r += dt * 430; o.fuerza = o.inicial * (1 - o.r / 720); });
        ondas = ondas.filter((o) => o.fuerza > 0);
        dibujar(dt);
    }

    function arrancar() {
        const debe = visible && !document.hidden && !quieto;
        if (debe && !pedido) {
            antes = performance.now();
            scrollAntes = window.scrollY;
            pedido = requestAnimationFrame(paso);
        } else if (!debe && pedido) {
            cancelAnimationFrame(pedido);
            pedido = 0;
        }
    }

    medir();
    lienzo.classList.add('lista');
    if ('ResizeObserver' in window) new ResizeObserver(medir).observe(hero);
    else window.addEventListener('resize', medir);
    if (quieto) return;

    const mover = (x, y) => { puntero = { x, y }; ultimoToque = reloj; };
    const soltar = () => { puntero = null; };
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'touch') mover(e.clientX, e.clientY);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', soltar);
    hero.addEventListener('touchstart', (e) => {
        const t = e.touches[0];
        mover(t.clientX, t.clientY);
        lanzarOnda(t.clientX, t.clientY + window.scrollY - arriba, 1);
        proxima = reloj + 4.2;
    }, { passive: true });
    hero.addEventListener('touchmove', (e) => mover(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    hero.addEventListener('touchend', soltar, { passive: true });
    hero.addEventListener('touchcancel', soltar, { passive: true });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; arrancar(); }).observe(hero);
    }
    document.addEventListener('visibilitychange', arrancar);
    arrancar();
})();
