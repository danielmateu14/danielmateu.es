from django.views.generic import DetailView

from .models import Videojuego


class VideojuegoDetalleView(DetailView):
    template_name = 'videojuegos/detalle.html'
    context_object_name = 'juego'

    def get_queryset(self):
        # Sin publicar = 404: el juego sigue en su enlace, pero no tiene ficha.
        return Videojuego.objects.filter(publicado=True).prefetch_related('tecnologias', 'capturas')

    def get_context_data(self, **kwargs):
        contexto = super().get_context_data(**kwargs)
        capturas = list(self.object.capturas.all())
        entrada, *apartados = self.object.bloques
        contexto.update(
            entrada=entrada,
            apartados=apartados,
            apaisadas=[c for c in capturas if not c.vertical],
            verticales=[c for c in capturas if c.vertical],
            videos=self.object.videos.all(),
            otros=self.get_queryset().exclude(pk=self.object.pk),
        )
        return contexto
