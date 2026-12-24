from django.urls import path
from django.views.generic import RedirectView

from videojuegos.views import VideojuegoDetalleView
from . import views

app_name = 'proyectos'

urlpatterns = [
    path('', views.ProyectoListView.as_view(), name='lista_proyectos'),
    path('videojuegos/', views.ProyectoListView.as_view(pestana='videojuegos'), name='lista_videojuegos'),
    # Nombre anterior de Last of the Wizards (24/12/2026).
    path('videojuegos/duelo-magos/', RedirectView.as_view(
        url='/proyectos/videojuegos/last-of-the-wizards/', permanent=True, query_string=True)),
    path('videojuegos/<slug:slug>/', VideojuegoDetalleView.as_view(), name='detalle_videojuego'),
    path('<int:pk>/', views.ProyectoDetalleView.as_view(), name='detalle_proyecto'),
]
