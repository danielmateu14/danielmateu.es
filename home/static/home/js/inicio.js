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
