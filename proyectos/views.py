from django.views.generic import DetailView, ListView

from videojuegos.models import Videojuego

from .models import Proyecto


class ProyectoListView(ListView):
    """Proyectos con dos pestañas: plataformas web y videojuegos web.

    Las dos van en la misma página y cada una tiene su dirección; el cambio lo hace
    pestanas.js sin recargar y, sin JavaScript, funcionan como enlaces normales.
    """
    model = Proyecto
    template_name = 'proyectos/proyecto_list.html'
    context_object_name = 'proyectos'
    paginate_by = 12
    pestana = 'plataformas'

    def get_queryset(self):
        return Proyecto.objects.order_by('orden', '-fecha_creacion').prefetch_related('tecnologias')

    def get_context_data(self, **kwargs):
        contexto = super().get_context_data(**kwargs)
        juegos = Videojuego.objects.filter(publicado=True).prefetch_related('tecnologias')
        contexto.update(videojuegos=juegos, pestana=self.pestana if juegos else 'plataformas')
        return contexto


class ProyectoDetalleView(DetailView):
    model = Proyecto
    template_name = 'proyectos/proyecto_detalle.html'
    context_object_name = 'proyecto'
    slug_field = 'slug'
    slug_url_kwarg = 'pk'
