from django.views.generic import ListView

from .models import Videojuego


class VideojuegoListView(ListView):
    template_name = 'videojuegos/lista.html'
    context_object_name = 'videojuegos'
    # Sin juegos publicados, /videojuegos/ da 404: la sección no existe para nadie
    # (06/12/2026: PALMERALES va oculto, solo se llega con su enlace directo).
    allow_empty = False

    def get_queryset(self):
        return Videojuego.objects.filter(publicado=True).prefetch_related('tecnologias')
