from .models import Videojuego


def hay_videojuegos(request):
    """El enlace «Videojuegos» del menú solo sale si hay alguno publicado."""
    return {'hay_videojuegos': Videojuego.objects.filter(publicado=True).exists()}
