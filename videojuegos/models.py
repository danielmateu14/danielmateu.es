from django.db import models
from django.urls import reverse


class Videojuego(models.Model):
    """Ficha de un videojuego web en la sección «Videojuegos» del portfolio.

    El juego en sí no lo sirve Django: es una web estática que nginx sirve desde
    /var/www/videojuegos/<slug>/current (ver deploy/videojuegos/).
    """
    titulo = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, help_text='Carpeta del juego en el servidor: /videojuegos/<slug>/')
    resumen = models.TextField(help_text='Texto de la tarjeta: dos o tres frases.')
    descripcion = models.TextField('Descripción completa', blank=True, help_text=(
        'Página del juego. Párrafos separados por una línea en blanco. Un bloque que empieza por un título '
        'en MAYÚSCULAS sale como apartado; las líneas con «•» salen como lista.'))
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

    def get_absolute_url(self):
        # /videojuegos/<slug>/ es el propio juego (lo sirve nginx): la ficha cuelga de /proyectos/.
        return reverse('proyectos:detalle_videojuego', args=[self.slug])

    @property
    def bloques(self):
        """La descripción troceada: [{'titulo', 'parrafos', 'puntos'}]. El primero, sin título, es la entrada."""
        bloques = [{'titulo': '', 'parrafos': [], 'puntos': []}]
        for trozo in self.descripcion.replace('\r\n', '\n').strip().split('\n\n'):
            lineas = [linea.strip() for linea in trozo.split('\n') if linea.strip()]
            if not lineas:
                continue
            if lineas[0].isupper() and len(lineas[0]) < 80:
                bloques.append({'titulo': lineas.pop(0).capitalize(), 'parrafos': [], 'puntos': []})
            for linea in lineas:
                if linea.startswith('•'):
                    bloques[-1]['puntos'].append(linea.lstrip('• '))
                else:
                    bloques[-1]['parrafos'].append(linea)
        return bloques


class CapturaVideojuego(models.Model):
    """Captura de la galería de un juego. Las verticales (móvil) se agrupan aparte."""
    videojuego = models.ForeignKey(Videojuego, related_name='capturas', on_delete=models.CASCADE)
    imagen = models.ImageField(upload_to='videojuegos/capturas/', width_field='ancho', height_field='alto')
    ancho = models.PositiveIntegerField(default=0, editable=False)
    alto = models.PositiveIntegerField(default=0, editable=False)
    titulo = models.CharField(max_length=120, help_text='Pie de la captura.')
    orden = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['orden', 'id']
        verbose_name = 'Captura'
        verbose_name_plural = 'Capturas'

    def __str__(self):
        return f'{self.videojuego.titulo} · {self.titulo}'

    @property
    def vertical(self):
        return self.alto > self.ancho


class VideoVideojuego(models.Model):
    """Vídeo de la página de un juego (MP4 H.264/AAC). No se descarga hasta que se le da a reproducir."""
    videojuego = models.ForeignKey(Videojuego, related_name='videos', on_delete=models.CASCADE)
    titulo = models.CharField('Título', max_length=120)
    descripcion = models.CharField('Descripción accesible', max_length=200,
                                   help_text='La leen los lectores de pantalla, p. ej. «Tráiler de Duelo de magos».')
    archivo = models.FileField(upload_to='videojuegos/', help_text='MP4 vertical (9:16).')
    portada = models.ImageField(upload_to='videojuegos/', width_field='ancho', height_field='alto',
                                help_text='Imagen de antes de reproducir, del mismo tamaño que el vídeo.')
    ancho = models.PositiveIntegerField(default=0, editable=False)
    alto = models.PositiveIntegerField(default=0, editable=False)
    orden = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['orden', 'id']
        verbose_name = 'Vídeo'
        verbose_name_plural = 'Vídeos'

    def __str__(self):
        return f'{self.videojuego.titulo} · {self.titulo}'
