// Portada (23/12/2026). Los efectos ligados al scroll (robot, hero, línea de
// experiencia, barra de progreso) son CSS puro en inicio.css; aquí solo queda el
// nombre que se escribe y la aparición de los bloques al llegar a ellos.
// El robot 3D va aparte, en robot.js.
document.addEventListener('DOMContentLoaded', function () {
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (sinMovimiento) return;

    // El nombre se escribe letra a letra. Las que faltan ya ocupan su sitio
    // (invisibles), así el título no cambia de tamaño ni mueve nada.
    const nombre = document.getElementById('name-span');
    if (nombre) {
        const texto = nombre.textContent.trim();
        nombre.setAttribute('aria-label', texto);
        const escrito = document.createElement('span');
        const resto = document.createElement('span');
        resto.style.visibility = 'hidden';
        resto.textContent = texto;
        nombre.replaceChildren(escrito, resto);
        let i = 0;
        const reloj = setInterval(() => {
            i++;
            escrito.textContent = texto.slice(0, i);
            resto.textContent = texto.slice(i);
            if (i >= texto.length) clearInterval(reloj);
        }, 70);
    }

    // Títulos de sección: cada letra en su caja para que suban una a una.
    document.querySelectorAll('.section-title.aparece').forEach((titulo) => {
        const texto = titulo.textContent.trim();
        titulo.setAttribute('aria-label', texto);
        let i = 0;
        titulo.replaceChildren(...texto.split(/(\s+)/).map((trozo) => {
            if (!trozo.trim()) return document.createTextNode(' ');
            const palabra = document.createElement('span');
            palabra.style.whiteSpace = 'nowrap';
            palabra.setAttribute('aria-hidden', 'true');
            Array.from(trozo).forEach((l) => {
                const letra = document.createElement('span');
                letra.className = 'letra';
                letra.style.setProperty('--i', i++);
                letra.textContent = l;
                palabra.append(letra);
            });
            return palabra;
        }));
    });

    // Texto que se enciende al leerlo: cada palabra en un <span>, respetando negritas.
    const parrafos = Array.from(document.querySelectorAll('[data-ilumina]'));
    const palabras = [];
    parrafos.forEach((p) => {
        const nodos = [];
        const recorrer = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        while (recorrer.nextNode()) nodos.push(recorrer.currentNode);
        nodos.forEach((nodo) => {
            nodo.replaceWith(...nodo.textContent.split(/(\s+)/).filter(Boolean).map((t) => {
                if (!t.trim()) return document.createTextNode(' ');
                const s = document.createElement('span');
                s.className = 'palabra';
                s.textContent = t;
                palabras.push(s);
                return s;
            }));
        });
    });
    const bandas = Array.from(document.querySelectorAll('[data-banda]')).map((el) => ({ el, sentido: Number(el.dataset.banda) }));
    const caja = document.querySelector('.banda');
    let bandaTop = 0, bandaAlto = 0, vh = 0, textoTop = 0, textoAlto = 1, encendidas = 0;

    // Las posiciones se miden una vez y al cambiar el alto de la página; al
    // deslizar solo se escribe, una vez por fotograma.
    function medir() {
        const y = window.scrollY;
        vh = window.innerHeight;
        if (parrafos.length) {
            textoTop = parrafos[0].getBoundingClientRect().top + y;
            textoAlto = parrafos[parrafos.length - 1].getBoundingClientRect().bottom + y - textoTop;
        }
        if (caja) { const r = caja.getBoundingClientRect(); bandaTop = r.top + y; bandaAlto = r.height; }
        pintar();
    }
    function pintar() {
        const y = window.scrollY;
        if (caja && y + vh > bandaTop && y < bandaTop + bandaAlto) {
            const avance = (y + vh - bandaTop) / (vh + bandaAlto);   // 0 al asomar, 1 al salir
            bandas.forEach(({ el, sentido }) => {
                const x = sentido < 0 ? -avance * 30 : -33.33 + avance * 30;
                el.style.transform = `translate3d(${x.toFixed(2)}%, 0, 0)`;
            });
        }
        // Todo el texto es una sola secuencia: la luz va a la altura del 72 % de la pantalla.
        const t = (y + vh * 0.72 - textoTop) / textoAlto;
        const n = Math.round(Math.min(1, Math.max(0, t)) * palabras.length);
        for (; encendidas < n; encendidas++) palabras[encendidas].classList.add('encendida');
        for (; encendidas > n; encendidas--) palabras[encendidas - 1].classList.remove('encendida');
    }
    let pedido = false;
    window.addEventListener('scroll', () => {
        if (pedido) return;
        pedido = true;
        requestAnimationFrame(() => { pedido = false; pintar(); });
    }, { passive: true });
    medir();
    if ('ResizeObserver' in window) new ResizeObserver(medir).observe(document.body);
    else window.addEventListener('resize', medir);

    // Aparición al hacer scroll. Solo se esconde lo que está por debajo de la
    // pantalla: lo que ya se ve al entrar nunca parpadea ni espera a este JS.
    if (!('IntersectionObserver' in window)) return;
    const observador = new IntersectionObserver((entradas) => {
        entradas.forEach((entrada) => {
            if (!entrada.isIntersecting) return;
            entrada.target.classList.remove('por-ver');
            observador.unobserve(entrada.target);
        });
    }, { rootMargin: '0px 0px -8% 0px' });

    const bloques = Array.from(document.querySelectorAll('.aparece'));
    const alto = window.innerHeight;
    // Primero se mide todo y luego se escribe, para no forzar varios layouts.
    const debajo = bloques.filter((el) => el.getBoundingClientRect().top > alto);
    debajo.forEach((el) => {
        el.classList.add('por-ver');
        observador.observe(el);
    });
});
