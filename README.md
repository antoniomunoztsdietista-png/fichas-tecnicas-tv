# Fichas técnicas en TV

Abre una única dirección para ver la ficha de cocina programada. El reproductor ocupa el espacio de la pantalla, mantiene la proporción del vídeo y reproduce en silencio y en bucle.

## Horario de Madrid

| Hora local | Ficha |
|---|---|
| 00:00–06:59 | Comida de hoy, que empezó la tarde anterior |
| 07:00–14:00 | Cena de hoy |
| 14:01–23:59 | Comida de mañana |

El ciclo cambia cada lunes según **el día al que corresponde la ficha**. Por eso el domingo a las 14:01 ya se muestra la comida del lunes de la otra semana. A las 22:00 continúa el mismo vídeo. El reproductor calcula el calendario desde la hora actual, incluidos los cambios de hora en España. El reloj del dispositivo debe estar sincronizado.

El sábado 5 de diciembre de 2026 pertenece a la semana 1. La referencia incluida es el lunes 30 de noviembre de 2026. Puedes cambiarla en `config.json`. Si eliges un miércoles, el lunes de esa misma semana marca el inicio del bloque.

## Publicar en GitHub Pages

1. Extrae el ZIP. En GitHub, con la cuenta **antoniomunoztsdietista-png**, crea un repositorio público llamado **fichas-tecnicas-tv**. Empieza con el repositorio vacío.
2. En la carpeta extraída **fichas-tecnicas-tv**, donde está `index.html`, abre PowerShell con Git para Windows instalado y ejecuta:

   ```powershell
   git init -b main
   git add .
   git commit -m "Añadir reproductor de fichas técnicas"
   git remote add origin https://github.com/antoniomunoztsdietista-png/fichas-tecnicas-tv.git
   git push -u origin main
   ```

   Si Git pide nombre y correo para el primer commit, configúralos y repite desde `git commit`. Si GitHub solicita acceso, inicia sesión con la cuenta indicada. Puedes usar GitHub Desktop para publicar la misma carpeta como alternativa.
3. En el repositorio, ve a **Settings → Pages → Build and deployment → Source → GitHub Actions**. La carpeta `.github` del ZIP contiene el flujo de publicación. Si la primera ejecución falló antes de activar Pages, entra en **Actions → Publicar reproductor de cocina → Run workflow → main**.
4. Abre **Settings → Pages** cuando la ejecución esté en verde y copia la dirección que muestra GitHub. Con el usuario y el nombre anteriores será `https://antoniomunoztsdietista-png.github.io/fichas-tecnicas-tv/`.
5. En la TV, abre el navegador y visita esa dirección. Guárdala en favoritos. Si aparece «Iniciar reproducción», pulsa OK. Si el navegador muestra su barra incluso con el vídeo en marcha, pulsa OK o usa su opción de pantalla completa, si existe.

GitHub Pages gratuito requiere aquí un repositorio público. Los archivos del repositorio y los vídeos publicados quedan accesibles públicamente. Si las fichas deben ser internas, usa la misma web desde un equipo de la cocina o un servidor de la red local. El flujo publica los MP4 en la web y conserva los PPTX dentro del repositorio. Mantén el sitio publicado por debajo de 1 GB. [GitHub Pages](https://docs.github.com/es/pages/getting-started-with-github-pages/github-pages-limits)

## Panel web de administración

La página /admin/ muestra ambas temporadas, semanas, días, PowerPoint y vista previa del MP4. El editor permite preparar dos páginas con texto, fotos y tiempo por página. Se pueden guardar borradores en el navegador o descargar el PPTX y el MP4. Con el enlace de edición se puede publicar una ficha, sustituir el vídeo o el PowerPoint, retirar un vídeo y activar Invierno o Verano. Después, GitHub Pages publica el cambio. El panel admite hasta 20 MB por archivo. El reproductor mantiene la misma dirección.

### Habilitar el enlace de edición

El propietario instala el código de worker/gestor.mjs como un Worker en Cloudflare y configura dos secretos del Worker:

- GITHUB_TOKEN: token granular del propietario, limitado al repositorio fichas-tecnicas-tv y con Contents en lectura y escritura. El token se guarda únicamente en el Worker.
- PANEL_KEY: valor aleatorio independiente de 32 a 128 caracteres hexadecimales en minúsculas.

Comparte la URL del panel seguida del fragmento #servicio=URL_DEL_WORKER&enlace=VALOR_DE_PANEL_KEY. Usa la URL HTTPS workers.dev del Worker. Con ese enlace se puede editar sin iniciar sesión. Mantén el enlace dentro del equipo. Si se comparte por error, cambia PANEL_KEY y distribuye el enlace nuevo. El Worker solo admite actualizar fichas o seleccionar la temporada. La vista pública sin fragmento permite crear y descargar fichas. Para cambiar el contenido publicado hace falta el enlace de edición. Generar el MP4 requiere un navegador con MediaRecorder para MP4 y mantener la pestaña abierta durante la grabación. El editor crea fichas sencillas nuevas y puede reabrir las que se hayan publicado desde el propio panel. Los PowerPoint externos se pueden descargar y sustituir.

## Cambiar entre Invierno y Verano

Desde el móvil o el ordenador, [edita config.json en GitHub](https://github.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/edit/main/config.json). Cambia al principio el valor de "menuActivo" a "verano" o "invierno". Pulsa **Commit changes** y guarda directamente en main.

Cuando GitHub Pages termine de publicar, la televisión abierta comprobará el menú activo en el siguiente control periódico. Continúan la misma fecha de referencia, el ciclo de dos semanas y el horario de Madrid.

## Sustituir fichas

Cada carpeta de toma, por ejemplo `presentaciones/invierno/primera-semana/lunes/comida` o `presentaciones/verano/segunda-semana/domingo/cena`, contiene `presentacion.pptx` y `presentacion.mp4`. Ambos menús arrancan con los mismos 28 ejemplos de dos páginas de 60 segundos generados para probar el reproductor. Los PowerPoint de ejemplo son los mismos que se prepararon para Drive.

1. Sustituye el `presentacion.pptx` de la toma. En PowerPoint de escritorio, comprueba los tiempos y configura para inicio automático las animaciones o vídeos que requieran clic. Si hacen falta clics para avanzar, graba sus tiempos y revisa el resultado. Incrusta los vídeos que necesites exportar y comprueba su aparición en el MP4.
2. Usa **Archivo → Exportar → Crear un vídeo → Usar narraciones e intervalos grabados** y guarda `presentacion.mp4` en la misma carpeta. Para empezar, usa 720p. Para ejecutar la exportación desde Windows con PowerPoint instalado, por ejemplo:

   ```powershell
   powershell -NoProfile -File .\scripts\Exportar-PowerPoint.ps1 -Ficha "semana-1/lunes-cena"
   ```

   Omite `-Ficha` para exportar las 28. Usa `-SoloModificados` para saltar los MP4 que tengan una fecha de modificación igual o posterior a la del PPTX.
3. Revisa el vídeo, especialmente las transiciones, los intervalos y los vídeos insertados. Si la TV no admite la codificación del MP4 exportado, conviértelo a H.264 con píxel yuv420p y audio AAC si lo lleva.
4. Sube el PPTX y el MP4 en el mismo commit a `main`. El despliegue calcula una versión con el contenido de cada vídeo. Tras publicarse, la TV detecta los cambios en la siguiente comprobación disponible, sin cambiar la URL ni el JavaScript. Subir solo el PPTX deja el vídeo anterior: GitHub Pages no ejecuta PowerPoint.

## Ajustes

| Campo de config.json | Valor inicial |
|---|---|
| fechaReferencia | 2026-11-30 |
| semanaInicial | 1 |
| horario.inicioCena | 07:00 |
| horario.inicioComidaSiguiente | 14:01 |
| comprobarActualizacionesSegundos | 60 |
| menuActivo | invierno |
| menus | Rutas PPTX y MP4 de las 28 tomas de cada menú |

La web verifica la toma cada segundo y consulta la configuración y versiones según el intervalo. Si no puede descargar una ficha, muestra un aviso discreto y reintenta. Si falla la red, una pestaña abierta conserva su última programación válida en memoria. Tras recargar necesita conexión para leerla de nuevo. El despliegue admite cambios de rutas MP4 dentro de `presentaciones`, con nombres en minúsculas, guiones, números o subrayados.

## Fidelidad y funcionamiento continuo

PowerPoint de escritorio exporta la secuencia visual a MP4. El vídeo conserva los tiempos, textos, transiciones, animaciones y medios que el motor de exportación efectivamente renderiza. Los efectos interactivos pasan a una secuencia lineal y los vínculos o recursos online pueden quedar fuera. La reproducción web está silenciada de forma predeterminada. Se eligió MP4 H.264 como formato de partida por el soporte documentado en televisores Samsung y LG. El modelo concreto determina el comportamiento del navegador y la reproducción automática. [PowerPoint](https://support.microsoft.com/en-gb/powerpoint/turn-your-presentation-into-a-video) · [Samsung](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2026-tv-video-specifications.html) · [LG](https://webostv.developer.lge.com/develop/specifications/video-audio-45)

Si el navegador de la TV se suspende, bloquea el vídeo o no permite ocultar sus barras, usa un mini PC por HDMI con Edge o Chromium en modo quiosco y arranque automático, y configura el equipo y la TV para que no se suspendan durante el servicio. Por ejemplo, en Windows desde Ejecutar, para probar Edge:

```text
msedge.exe --kiosk https://antoniomunoztsdietista-png.github.io/fichas-tecnicas-tv/ --edge-kiosk-type=fullscreen
```

Si una ficha exige elementos interactivos que no se exportan, requiere PowerPoint de escritorio en ese equipo. El reproductor web está pensado para presentaciones lineales y temporizadas.

## Comprobar el proyecto

Con Node.js instalado, ejecuta `node --test` en la carpeta del proyecto para probar los límites del horario, el cambio de día, el ciclo completo y los cambios de hora. Para una prueba local, sirve la carpeta por HTTP. Por ejemplo, si tienes Python, `python -m http.server 8000`, y abre `http://localhost:8000/`. Abrir `index.html` como archivo local puede bloquear la lectura de la configuración. Tras cambiar un vídeo en una instalación local ejecuta `node scripts/versiones.mjs` para actualizar el manifiesto.
