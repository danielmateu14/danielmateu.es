// Pestañas «Plataformas web» y «Videojuegos web»: cambian sin recargar la página.
// Sin JavaScript son enlaces normales: cada pestaña tiene su propia dirección.
(function () {
    const pestanas = document.querySelectorAll('.pestanas a');
    if (!pestanas.length) return;

    const titulos = {};
    function mostrar(nombre) {
        pestanas.forEach(function (a) {
            const activa = a.dataset.panel === nombre;
            if (activa) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
            document.getElementById('panel-' + a.dataset.panel).hidden = !activa;
        });
        document.title = titulos[nombre];
        // El recorte del texto de las tarjetas (base.js) no puede medir un panel oculto: que mida ahora.
        window.dispatchEvent(new Event('resize'));
    }

    const inicial = document.querySelector('.pestanas a[aria-current]').dataset.panel;
    titulos.plataformas = 'Mis Proyectos - Daniel Mateu';
    titulos.videojuegos = 'Videojuegos web - Daniel Mateu';
    history.replaceState({ panel: inicial }, '');

    pestanas.forEach(function (a) {
        a.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;   // abrir en otra pestaña del navegador
            e.preventDefault();
            if (a.hasAttribute('aria-current')) return;
            mostrar(a.dataset.panel);
            history.pushState({ panel: a.dataset.panel }, '', a.href);
        });
    });
    window.addEventListener('popstate', function (e) {
        mostrar((e.state && e.state.panel) || inicial);
    });
})();
