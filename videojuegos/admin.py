from django.contrib import admin

from .models import Videojuego


@admin.register(Videojuego)
class VideojuegoAdmin(admin.ModelAdmin):
    list_display = ['titulo', 'publicado', 'orden', 'fecha_creacion']
    list_editable = ['publicado', 'orden']
    search_fields = ['titulo', 'resumen']
    prepopulated_fields = {'slug': ('titulo',)}
    filter_horizontal = ['tecnologias']
