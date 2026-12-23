// ============================================================
// Empezar arriba del todo, no donde lo dejaste la ultima vez.
//
// Por defecto el navegador usa history.scrollRestoration = 'auto' y, al volver
// a la web, te devuelve a la posicion de tu visita anterior. En movil eso
// dejaba la home a la altura de la foto de perfil, con la cabecera fuera de
// pantalla.
//
// Solo se fuerza al entrar o recargar. Si vienes con el boton "atras" se
// respeta la posicion, que es lo que uno espera al retroceder.
//
// Va fuera del DOMContentLoaded: cuanto antes se declare, menos posibilidad
// tiene el navegador de restaurar el scroll antes de que lo desactivemos.
// ============================================================
if ('scrollRestoration' in history) {
    const nav = performance.getEntriesByType('navigation')[0];
    const volviendo = nav && nav.type === 'back_forward';

    if (!volviendo && !window.location.hash) {
        history.scrollRestoration = 'manual';
        window.addEventListener('load', function () {
            window.scrollTo(0, 0);
        });
    }
}

document.addEventListener('DOMContentLoaded', function() {

    const navbar = document.querySelector('.navbar');
    const navbarToggler = document.querySelector('.navbar-toggler');
    const navbarCollapse = document.querySelector('.navbar-collapse');

    // Navbar según el scroll. Solo toca las clases cuando cambia de estado.
    let bajado = null;
    function pintarNavbar() {
        const ahora = window.scrollY > 50;
        if (ahora === bajado) return;
        bajado = ahora;
        navbar.classList.toggle('navbar-scrolled', ahora);
        navbar.classList.toggle('navbar-top', !ahora);
    }
    pintarNavbar();
    
    // Control del estado del menú móvil
    if (navbarToggler && navbarCollapse) {
        navbarToggler.addEventListener('click', function() {
            // Detectar si el menú se va a abrir o cerrar
            const isExpanded = navbarToggler.getAttribute('aria-expanded') === 'true';
            
            if (isExpanded) {
                // El menú se va a cerrar
                navbar.classList.remove('menu-open');
            } else {
                // El menú se va a abrir
                navbar.classList.add('menu-open');
            }
        });
        
        // Bootstrap quita .show en cuanto empieza a cerrar, asi que la animacion
        // de salida del panel no se puede colgar de ese selector. Marcamos el
        // navbar mientras dura el cierre (ver .menu-closing en base.css).
        navbarCollapse.addEventListener('hide.bs.collapse', function() {
            navbar.classList.add('menu-closing');
        });

        // Detectar cuando Bootstrap termina la animación
        navbarCollapse.addEventListener('hidden.bs.collapse', function() {
            navbar.classList.remove('menu-open');
            navbar.classList.remove('menu-closing');
        });

        navbarCollapse.addEventListener('shown.bs.collapse', function() {
            navbar.classList.add('menu-open');
        });

        navbarCollapse.addEventListener('show.bs.collapse', function() {
            // Por si se vuelve a abrir antes de que termine de cerrarse.
            navbar.classList.remove('menu-closing');
        });
    }
    
    // Smooth scroll para enlaces internos
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            
            if (target) {
                const isMobile = window.innerWidth <= 768;
                const offset = isMobile ? 100 : 80;
                const targetPosition = target.offsetTop - offset;
                
                window.scrollTo({
                    top: Math.max(0, targetPosition),
                    behavior: 'smooth'
                });
            }
        });
    });
    
    // Animación de entrada para elementos
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };
    
    const observer = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, observerOptions);
    
    // Observar elementos con clase 'animate-on-scroll'
    document.querySelectorAll('.animate-on-scroll').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'all 0.6s ease';
        observer.observe(el);
    });
    
    // Animación para timeline items (si existen)
    const timelineItems = document.querySelectorAll('.timeline-item');
    timelineItems.forEach((item, index) => {
        item.style.opacity = '0';
        item.style.transform = 'translateX(-30px)';
        item.style.transition = `all 0.6s ease ${index * 0.2}s`;
        observer.observe(item);
    });
    
    // Cerrar navbar en móvil al hacer click en un enlace
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            if (navbarCollapse && navbarCollapse.classList.contains('show')) {
                navbarToggler.click();
            }
        });
    });
    
    // Destacar enlace activo del navbar según la sección visible. Las posiciones
    // se miden al cargar y cuando cambia el alto de la página, no en cada scroll.
    const navLinks = Array.from(document.querySelectorAll('.nav-link'));
    const secciones = Array.from(document.querySelectorAll('section[id]'));
    let medidas = [];
    let altoPagina = 0;
    let activa = null;

    function medirSecciones() {
        medidas = secciones.map(s => ({ id: s.id, top: s.offsetTop - 120, alto: s.offsetHeight }));
        altoPagina = document.body.offsetHeight;
        updateActiveNavLink();
    }

    function updateActiveNavLink() {
        const y = window.scrollY;
        let current = '';
        if (window.innerHeight + y >= altoPagina - 200) {
            current = 'contacto';
        } else {
            medidas.forEach(m => { if (y >= m.top && y < m.top + m.alto) current = m.id; });
        }
        if (current === activa) return;
        activa = current;
        navLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === '#' + current));
    }

    medirSecciones();
    if ('ResizeObserver' in window) new ResizeObserver(medirSecciones).observe(document.body);
    else window.addEventListener('resize', medirSecciones);

    let pendiente = false;
    window.addEventListener('scroll', function() {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(function() {
            pendiente = false;
            pintarNavbar();
            updateActiveNavLink();
        });
    }, { passive: true });
    
    // Funciones auxiliares disponibles globalmente
    window.DanielPortfolio = {
        // Función para mostrar alertas personalizadas
        showAlert: function(message, type = 'success') {
            const alertDiv = document.createElement('div');
            alertDiv.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
            alertDiv.style.top = '110px';
            alertDiv.style.right = '20px';
            alertDiv.style.zIndex = '9999';
            alertDiv.innerHTML = `
                ${message}
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            `;
            
            document.body.appendChild(alertDiv);
            
            setTimeout(() => {
                if (alertDiv.parentNode) {
                    alertDiv.remove();
                }
            }, 5000);
        },
        
        // Función para validar formularios
        validateForm: function(form) {
            const inputs = form.querySelectorAll('input[required], textarea[required]');
            let isValid = true;
            
            inputs.forEach(input => {
                if (!input.value.trim()) {
                    input.classList.add('is-invalid');
                    isValid = false;
                } else {
                    input.classList.remove('is-invalid');
                    input.classList.add('is-valid');
                }
            });
            
            return isValid;
        },
        
        // Función para mostrar loading
        showLoading: function(element) {
            const originalContent = element.innerHTML;
            element.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Cargando...';
            element.disabled = true;
            
            return function hideLoading() {
                element.innerHTML = originalContent;
                element.disabled = false;
            };
        }
    };
    
    // Preloader
    const preloader = document.querySelector('.preloader');
    if (preloader) {
        window.addEventListener('load', () => {
            preloader.style.opacity = '0';
            setTimeout(() => {
                preloader.remove();
            }, 500);
        });
    }
});

// Descripciones de las tarjetas de proyecto ([data-fill-clamp]). El CSS les
// da todo el hueco libre de la tarjeta; aquí se cuenta cuántas líneas caben
// enteras y se corta con "…" en la última, así nunca queda media línea.
(function () {
    function fillClamp() {
        const els = document.querySelectorAll('[data-fill-clamp]');
        // Primero se sueltan todas (para medir el hueco real tras un resize)…
        els.forEach(el => { el.style.maxHeight = ''; el.style.webkitLineClamp = el.style.lineClamp = ''; });
        els.forEach(el => {
            const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
            const lines = Math.max(1, Math.floor((el.clientHeight + 1) / lh));
            el.style.webkitLineClamp = el.style.lineClamp = String(lines);
            // …y la caja se ajusta a esas líneas: si no, la siguiente asoma
            // por debajo del "…" en el sobrante del hueco.
            el.style.maxHeight = (lines * lh) + 'px';
        });
    }
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(fillClamp, 120); };
    document.addEventListener('DOMContentLoaded', fillClamp);
    window.addEventListener('load', fillClamp);
    window.addEventListener('resize', later);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fillClamp);
})();