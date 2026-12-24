from django.urls import path

from videojuegos.views import VideojuegoDetalleView
from . import views

app_name = 'proyectos'

urlpatterns = [
    path('', views.ProyectoListView.as_view(), name='lista_proyectos'),
    path('videojuegos/', views.ProyectoListView.as_view(pestana='videojuegos'), name='lista_videojuegos'),
    path('videojuegos/<slug:slug>/', VideojuegoDetalleView.as_view(), name='detalle_videojuego'),
    path('<int:pk>/', views.ProyectoDetalleView.as_view(), name='detalle_proyecto'),
]
