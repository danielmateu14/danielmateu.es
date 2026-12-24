from django.contrib import admin

from .models import CapturaVideojuego, VideoVideojuego, Videojuego


class CapturaInline(admin.TabularInline):
    model = CapturaVideojuego
    extra = 1
    fields = ['imagen', 'titulo', 'orden']


class VideoInline(admin.TabularInline):
    model = VideoVideojuego
    extra = 0
    fields = ['titulo', 'descripcion', 'archivo', 'portada', 'orden']


@admin.register(Videojuego)
class VideojuegoAdmin(admin.ModelAdmin):
    list_display = ['titulo', 'publicado', 'orden', 'fecha_creacion']
    list_editable = ['publicado', 'orden']
    search_fields = ['titulo', 'resumen']
    prepopulated_fields = {'slug': ('titulo',)}
    filter_horizontal = ['tecnologias']
    inlines = [VideoInline, CapturaInline]
