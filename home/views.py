from django.shortcuts import render
from proyectos.models import Proyecto
from videojuegos.models import Videojuego

def inicio(request):
    proyectos_destacados = Proyecto.objects.order_by('orden', '-fecha_creacion')[:3]
    juegos = Videojuego.objects.filter(publicado=True)
    return render(request, 'home/inicio.html', {
        'proyectos_destacados': proyectos_destacados,
        'videojuegos_destacados': juegos.prefetch_related('tecnologias')[:3],
        'total_videojuegos': juegos.count(),
    })

def inic():
    return