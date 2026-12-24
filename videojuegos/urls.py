from django.urls import path
from django.views.generic import RedirectView

app_name = 'videojuegos'

# El listado es una pestaña de Proyectos desde el 24/12/2026; esto conserva la dirección antigua.
urlpatterns = [
    path('', RedirectView.as_view(pattern_name='proyectos:lista_videojuegos'), name='lista'),
]
