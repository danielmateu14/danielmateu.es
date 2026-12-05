from django.db import models


class Videojuego(models.Model):
    """Ficha de un videojuego web en la sección «Videojuegos» del portfolio.

    El juego en sí no lo sirve Django: es una web estática que nginx sirve desde
    /var/www/videojuegos/<slug>/current (ver deploy/videojuegos/).
    """
    titulo = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, help_text='Carpeta del juego en el servidor: /videojuegos/<slug>/')
    resumen = models.TextField(help_text='Texto de la tarjeta: dos o tres frases.')
    imagen = models.ImageField(upload_to='videojuegos/', blank=True, null=True,
                               help_text='Captura del juego, apaisada (16:9).')
    url_juego = models.CharField('Enlace para jugar', max_length=300, blank=True,
                                 help_text='Vacío = /videojuegos/<slug>/')
    plataforma = models.CharField(max_length=120, blank=True,
                                  default='Navegador · teclado y ratón o mando')
    aviso = models.CharField(max_length=120, blank=True,
                             help_text='Opcional, p. ej. «Contenido violento».')
    tecnologias = models.ManyToManyField('proyectos.Tecnologia', blank=True)
    publicado = models.BooleanField(default=True,
                                    help_text='Si no, no sale en el portfolio (el juego sigue en su enlace).')
    orden = models.PositiveIntegerField(default=0, help_text='Menor = antes. La portada muestra los tres primeros.')
    fecha_creacion = models.DateField(auto_now_add=True)

    class Meta:
        ordering = ['orden', '-fecha_creacion']

    def __str__(self):
        return self.titulo

    @property
    def enlace(self):
        return self.url_juego or f'/videojuegos/{self.slug}/'
