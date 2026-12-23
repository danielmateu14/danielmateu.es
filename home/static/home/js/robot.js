// ============================================================
// Robot del hero, SIN motor 3D en el navegador (23/12/2026).
//
// El motor de Spline bloqueaba la página al compilar la escena. Ahora el robot es
// el mismo modelo ya renderizado mirando en 85 direcciones (17 × 5): aquí solo se
// elige y se funde la imagen que toca. Las imágenes se decodifican fuera del hilo
// principal y, si el robot está quieto, no se ejecuta nada.
// Las láminas se generan con deploy/robot/ (ver LEEME.md).
// ============================================================
(function () {
    const robot = document.querySelector('.robot');
    const canvas = robot && robot.querySelector('canvas');
    if (!canvas || !window.createImageBitmap || !window.fetch) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (navigator.connection && navigator.connection.saveData) return;

    const movil = window.innerWidth < 768;
    const laminas = robot.dataset[movil ? 'movil' : 'pc'].split(' ');
    // En vertical nunca se mira tan de lado: menos columnas, menos memoria.
    const COLS = movil ? 11 : 17;
    const FILAS = 5;
    const POR_FILA = movil ? 4 : 6;           // casillas por línea en cada lámina
    const PASO = 7.2 * Math.PI / 180;         // ángulo entre columnas
    const ALTURAS = [-0.05, 0.2, 0.42, 0.7, 1]; // altura mirada en cada fila (0 = arriba)
    const CENTRO = { c: (COLS - 1) / 2, f: 2 };

    const ctx = canvas.getContext('2d');
    const casillas = Array.from({ length: FILAS }, () => null);
    const pos = { c: CENTRO.c, f: CENTRO.f };
    const meta = { c: CENTRO.c, f: CENTRO.f };
    let visible = true;
    let activo = false;
    let corriendo = false;
    let antes = 0;
    let ultimoPuntero = -1e9;

    const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

    // La fila cargada más cercana (mientras llegan las demás).
    function fila(f) {
        for (let d = 0; d < FILAS; d++) {
            if (casillas[f - d]) return casillas[f - d];
            if (casillas[f + d]) return casillas[f + d];
        }
        return null;
    }

    function dibujar() {
        const c0 = Math.floor(pos.c), f0 = Math.floor(pos.f);
        const dc = pos.c - c0, df = pos.f - f0;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'lighter';
        [[f0, c0, (1 - df) * (1 - dc)], [f0, c0 + 1, (1 - df) * dc],
         [f0 + 1, c0, df * (1 - dc)], [f0 + 1, c0 + 1, df * dc]].forEach(([f, c, peso]) => {
            if (peso < 0.004) return;
            const img = fila(Math.min(f, FILAS - 1))[Math.min(c, COLS - 1)];
            ctx.globalAlpha = peso;
            ctx.drawImage(img, 0, 0);
        });
    }

    function fotograma(ahora) {
        const dt = limitar(ahora - antes, 0, 50);   // el primer fotograma puede venir con hora anterior
        antes = ahora;
        const k = 1 - Math.exp(-dt / 130);
        pos.c += (meta.c - pos.c) * k;
        pos.f += (meta.f - pos.f) * k;
        const quieto = Math.abs(meta.c - pos.c) < 0.01 && Math.abs(meta.f - pos.f) < 0.01;
        if (quieto) { pos.c = meta.c; pos.f = meta.f; }
        dibujar();
        corriendo = !quieto && visible;
        if (corriendo) requestAnimationFrame(fotograma);
    }

    function mover() {
        if (corriendo || !activo || !visible) return;
        corriendo = true;
        antes = performance.now();
        requestAnimationFrame(fotograma);
    }

    // Se redondea al fotograma más cercano: en reposo siempre hay una imagen
    // limpia; la mezcla de varias solo existe durante el movimiento.
    function mirarA(col, fil) {
        meta.c = Math.round(limitar(col, 0, COLS - 1));
        meta.f = Math.round(limitar(fil, 0, FILAS - 1));
        mover();
    }

    function mirarPunto(x, y) {
        const r = robot.getBoundingClientRect();
        const u = (x - (r.left + r.width / 2)) / r.height;
        const v = (y - r.top) / r.height;
        let f = 0;
        while (f < FILAS - 2 && v > ALTURAS[f + 1]) f++;
        f += limitar((v - ALTURAS[f]) / (ALTURAS[f + 1] - ALTURAS[f]), 0, 1);
        mirarA(CENTRO.c + Math.atan(u / 0.42) / PASO, f);
    }

    ['pointermove', 'pointerdown'].forEach((tipo) => {
        window.addEventListener(tipo, (e) => {
            ultimoPuntero = performance.now();
            if (activo && visible) mirarPunto(e.clientX, e.clientY);
        }, { passive: true });
    });

    // Al deslizar, baja la mirada hacia lo que viene.
    window.addEventListener('scroll', () => {
        if (!activo || !visible || performance.now() - ultimoPuntero < 700) return;
        const avance = limitar(window.scrollY / (window.innerHeight * 0.6), 0, 1);
        mirarA(meta.c, CENTRO.f + avance * 2);
    }, { passive: true });

    // Si nadie toca nada, de vez en cuando echa un vistazo.
    setInterval(() => {
        if (!activo || !visible || document.hidden || window.scrollY > 40) return;
        if (performance.now() - ultimoPuntero < 6000) return;
        const alCentro = Math.random() < 0.4;
        mirarA(alCentro ? CENTRO.c : CENTRO.c + (Math.random() * 2 - 1) * 4, alCentro ? 2 : 1 + Math.random() * 2.4);
    }, 3200);

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((e) => {
            visible = e[e.length - 1].isIntersecting;
            if (visible) mover();
        }).observe(robot);
    }

    async function cargarFila(f) {
        const blob = await fetch(laminas[f]).then((r) => {
            if (!r.ok) throw new Error('lámina ' + r.status);
            return r.blob();
        });
        const lamina = await createImageBitmap(blob);
        const w = lamina.width / POR_FILA;
        const h = lamina.height / Math.ceil(COLS / POR_FILA);
        const lista = await Promise.all(Array.from({ length: COLS }, (_, c) =>
            createImageBitmap(lamina, (c % POR_FILA) * w, Math.floor(c / POR_FILA) * h, w, h)));
        lamina.close();
        casillas[f] = lista;
        return { w, h };
    }

    async function cargar() {
        try {
            const { w, h } = await cargarFila(2);   // la mirada al frente, primero
            canvas.width = w;
            canvas.height = h;
            dibujar();
            robot.classList.add('robot-vivo');
            activo = true;
            for (const f of [3, 1, 4, 0]) await cargarFila(f);
        } catch (e) {
            console.warn('Robot fijo:', e);         // se queda la imagen inicial
        }
    }

    const luego = () => (window.requestIdleCallback ? requestIdleCallback(cargar, { timeout: 1200 }) : setTimeout(cargar, 200));
    if (document.readyState === 'complete') luego();
    else window.addEventListener('load', luego, { once: true });
})();
