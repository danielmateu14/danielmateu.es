// ============================================================
// Robot 3D del hero (Spline), cargado sin molestar (23/12/2026).
//
// Al entrar se ve una imagen fija del propio robot. El motor 3D (2 MB de JS +
// 1,3 MB de escena) espera a que la página esté cargada y quieta, y cuando ya
// ha dibujado su primer fotograma sustituye a la imagen con un fundido.
//
// - El lienzo solo mide lo que ocupa el robot y su resolución tiene tope.
// - Se para fuera de pantalla, con la pestaña oculta y (táctil) al deslizar.
// - Si va lento baja la resolución; si aun así no llega, se queda la imagen.
// - Si la página se cayó arrancando el 3D, en esa sesión no se vuelve a intentar.
// ============================================================
(function () {
    const hero = document.querySelector('.hero-section');
    const robot = document.querySelector('.robot');
    const canvas = robot && robot.querySelector('canvas');
    if (!hero || !canvas || !('IntersectionObserver' in window)) return;

    const CLAVE = 'robot-3d';   // 'arrancando' | 'no'
    const memoria = {
        leer() { try { return sessionStorage.getItem(CLAVE); } catch (e) { return null; } },
        poner(v) { try { v ? sessionStorage.setItem(CLAVE, v) : sessionStorage.removeItem(CLAVE); } catch (e) { /* modo privado */ } },
    };
    const tactil = window.matchMedia('(pointer: coarse)').matches;

    function dispositivoApto() {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        const red = navigator.connection;
        if (red && (red.saveData || /2g|3g/.test(red.effectiveType || ''))) return false;
        if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
        if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) return false;
        // Quedó en 'arrancando': la vez anterior la página se cayó a medias.
        if (memoria.leer()) { memoria.poner('no'); return false; }
        // Sin tarjeta gráfica de verdad, el 3D iría a tirones.
        const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
        if (!gl) return false;
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
        const soltar = gl.getExtension('WEBGL_lose_context');
        if (soltar) soltar.loseContext();
        return !/swiftshader|llvmpipe|software|basic render/i.test(gpu);
    }

    let app = null;
    let listo = false;
    let heroVisible = true;
    let deslizando = false;
    let ultimoGesto = 0;
    let finScroll = 0;

    const fotograma = () => new Promise(requestAnimationFrame);
    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

    function actualizar() {
        if (!app || !listo) return;
        const correr = heroVisible && !deslizando && !document.hidden;
        if (correr && app.isStopped) {
            app._lastTime = 0;   // que no dé un salto por el rato parado
            app.play();
        } else if (!correr && !app.isStopped) {
            app.stop();
        }
    }

    function rendirse() {
        robot.classList.remove('robot-vivo');   // vuelve la imagen fija
        memoria.poner('no');
        listo = false;
        const vieja = app;
        app = null;
        if (vieja) {
            vieja.stop();
            setTimeout(() => { try { vieja.dispose(); } catch (e) { /* ya no pinta */ } }, 700);
        }
    }

    new IntersectionObserver((entradas) => {
        heroVisible = entradas[entradas.length - 1].isIntersecting;
        actualizar();
    }).observe(robot);

    document.addEventListener('visibilitychange', actualizar);

    window.addEventListener('scroll', () => {
        ultimoGesto = performance.now();
        if (!tactil || !app) return;
        if (!deslizando) { deslizando = true; actualizar(); }
        clearTimeout(finScroll);
        finScroll = setTimeout(() => { deslizando = false; actualizar(); }, 160);
    }, { passive: true });

    // El robot mira al ratón o al dedo en todo el hero. El lienzo no captura el
    // puntero: se le reenvía, como mucho una vez por fotograma. Siempre como
    // pointermove sin botón: un pointerdown metería a Spline en modo arrastre.
    let puntero = null;
    function mirar() {
        const e = puntero;
        puntero = null;
        if (!e || !app || app.isStopped) return;
        canvas.dispatchEvent(new PointerEvent('pointermove', {
            clientX: e.clientX, clientY: e.clientY,
            pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary,
            buttons: 0, bubbles: false, cancelable: false,
        }));
    }
    ['pointermove', 'pointerdown'].forEach((tipo) => {
        hero.addEventListener(tipo, (e) => {
            if (!puntero) requestAnimationFrame(mirar);
            puntero = e;
        }, { passive: true });
    });

    // Tiempo típico por fotograma (como mucho 1,5 s midiendo); null si por medio
    // se paró, que no es comparable.
    async function medir(n) {
        const tiempos = [];
        let antes = await fotograma();
        const tope = antes + 1500;
        while (tiempos.length < n && (antes < tope || tiempos.length < 3)) {
            const ahora = await fotograma();
            if (!app || app.isStopped) return null;
            tiempos.push(ahora - antes);
            antes = ahora;
        }
        tiempos.sort((a, b) => a - b);
        return tiempos[Math.floor(tiempos.length / 2)];
    }

    async function vigilar() {
        let bajadas = 0;
        for (let i = 0; i < 6 && app; i++) {
            await pausa(700);
            const ms = await medir(40);
            if (!app) return;
            if (ms === null || ms < 30) continue;
            if (bajadas++ >= 1) { rendirse(); return; }
            app._renderer.setPixelRatio(0.75);
            app._resize(true);
            app.requestRender();
        }
    }

    // La escena empieza con un zoom de ~1,5 s que acaba justo en la postura de la
    // imagen fija. Se deja pasar oculto y así el cambio no se nota. Solo cuenta el
    // tiempo en marcha: si se desliza por medio, el robot está parado.
    async function entradaTerminada() {
        let corrido = 0;
        let real = 0;
        let antes = await fotograma();
        while (app && corrido < 2000) {
            const ahora = await fotograma();
            if (app && !app.isStopped) {
                corrido += Math.min(ahora - antes, 100);
                real += ahora - antes;
                if (real > 5000) rendirse();   // no da para moverlo: mejor la imagen
            }
            antes = ahora;
        }
    }

    // Espera a que nadie esté deslizando y el navegador esté desocupado.
    async function momentoTranquilo() {
        while (!heroVisible || document.hidden || performance.now() - ultimoGesto < 400) await pausa(200);
        await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 100)));
    }

    async function arrancar() {
        await pausa(900);   // que terminen las entradas del texto y la foto
        await momentoTranquilo();
        if (!dispositivoApto()) return;

        try {
            // Primero se descarga todo; hasta aquí no se bloquea nada.
            const [modulo, escena] = await Promise.all([
                import(robot.dataset.motor),
                fetch(robot.dataset.escena).then((r) => {
                    if (!r.ok) throw new Error('escena ' + r.status);
                    return r.arrayBuffer();
                }),
            ]);
            await momentoTranquilo();

            memoria.poner('arrancando');
            canvas.__dpr = Math.min(window.devicePixelRatio || 1, tactil ? 1.5 : 1.25);
            canvas.addEventListener('webglcontextlost', () => { if (app) rendirse(); });
            app = new modulo.Application(canvas);
            await app.start(escena);
            await fotograma();
            await fotograma();   // el primero compila los materiales: que no se vea
            await fotograma();
            if (!app) return;
            listo = true;
            actualizar();
            await entradaTerminada();
            if (!app) return;
            robot.classList.add('robot-vivo');
            setTimeout(() => { if (app) memoria.poner(null); }, 4000);
            vigilar();
        } catch (e) {
            console.warn('Robot 3D no disponible, se queda la imagen:', e);
            rendirse();
        }
    }

    // Irse a otra página durante el arranque no es una caída.
    window.addEventListener('pagehide', () => { if (memoria.leer() === 'arrancando') memoria.poner(null); });

    if (document.readyState === 'complete') arrancar();
    else window.addEventListener('load', arrancar, { once: true });
})();
