# Robot de la portada

La web NO lleva motor 3D: enseña láminas de imágenes (`static/imagenes/robot/`) sacadas de la escena de
Spline con el robot mirando a 85 sitios (17 columnas × 5 filas). Solo hay que repetir esto si cambia el robot:

    cd deploy/robot && python3 -m http.server 8799 --bind 127.0.0.1 &
    # Playwright está en el venv de escucha; ~8 s por fotograma, siempre con límite de memoria
    systemd-run --scope -p MemoryMax=1700M /var/www/proyectos/escucha/venv/bin/python fotogramas.py 1200 /tmp/robot 220 2-18
    /var/www/proyectos/holgura/venv/bin/python laminas.py /tmp/robot

- `escena.html` usa un reloj virtual: deja acabar el zoom de entrada y congela los brazos (van en bucle por tiempo).
- Ángulos y alturas de `fotogramas.py` (U, V) deben coincidir con PASO y ALTURAS de `home/static/home/js/robot.js`.
