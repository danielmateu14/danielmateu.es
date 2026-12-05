from django.views.generic import ListView

from .models import Videojuego


class VideojuegoListView(ListView):
    template_name = 'videojuegos/lista.html'
    context_object_name = 'videojuegos'

    def get_queryset(self):
        return Videojuego.objects.filter(publicado=True).prefetch_related('tecnologias')
