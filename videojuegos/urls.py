from django.urls import path

from . import views

app_name = 'videojuegos'

urlpatterns = [
    path('', views.VideojuegoListView.as_view(), name='lista'),
]
