// Capturas: se amplían en la propia página. Sin JavaScript, el enlace abre la imagen.
(function () {
    const visor = document.querySelector('.juego-visor');
    if (!visor || !visor.showModal) return;
    const img = visor.querySelector('img');
    const pie = visor.querySelector('p');
    document.querySelectorAll('.capturas figure a').forEach(function (a) {
        a.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            img.src = a.href;
            img.alt = pie.textContent = a.querySelector('img').alt;
            visor.showModal();
        });
    });
    visor.addEventListener('click', function (e) {
        if (e.target !== img) visor.close();
    });
})();

// Vídeos: al reproducir uno se para el otro.
(function () {
    const videos = document.querySelectorAll('.juego-videos video');
    videos.forEach(function (video) {
        video.addEventListener('play', function () {
            videos.forEach(function (otro) { if (otro !== video) otro.pause(); });
        });
    });
})();
