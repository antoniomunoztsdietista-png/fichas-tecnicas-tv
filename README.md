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

En /admin/ elige una temporada, semana, día y toma. Descarga el archivo con **Descargar PowerPoint** o sube una actualización con **Reemplazar PowerPoint** y pulsa **Publicar cambios**. El límite de subida es de 30 MB. GitHub Actions convierte cada diapositiva a WebP y la TV las muestra durante un minuto en bucle.

Las tomas cuyo MP4 se cambió después del PPTX conservan el vídeo publicado hasta que se suba el PowerPoint correspondiente. Los originales se conservan en el repositorio. La conversión de presentaciones es estática y puede sustituir fuentes que no estén disponibles en el servidor.

### Habilitar la edición

En GitHub crea un token granular mediante Settings → Developer settings → Personal access tokens → Fine-grained tokens. Selecciona solo fichas-tecnicas-tv y da a Contents permiso de lectura y escritura. Introduce el token en el panel /admin/. La clave se conserva en memoria mientras está abierta la página, y sale del panel al desconectar o recargar. Las peticiones de edición van directamente a api.github.com. Si el token expira, genera uno nuevo.

## Cambiar entre Invierno y Verano

Desde el móvil o el ordenador, [edita config.json en GitHub](https://github.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/edit/main/config.json). Cambia al principio el valor de "menuActivo" a "verano" o "invierno". Pulsa **Commit changes** y guarda directamente en main.

Cuando GitHub Pages termine de publicar, la televisión abierta comprobará el menú activo en el siguiente control periódico. Continúan la misma fecha de referencia, el ciclo de dos semanas y el horario de Madrid.

## Sustituir fichas

Cada toma contiene presentacion.pptx y puede tener un MP4 anterior. Para actualizar la ficha, usa el panel y elige **Reemplazar PowerPoint**. Tras el despliegue, la TV detecta los cambios en su siguiente comprobación. Puedes seguir seleccionando Invierno o Verano desde el panel.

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
