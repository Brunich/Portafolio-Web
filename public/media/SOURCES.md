# Original project media

- aqua.mp4 / aqua.webp: Bruno's Asset_AquaStylized_3D/videos/aqua_stylized_showcase.mp4. WebP is a frame extracted at 2 seconds, no visual alteration.
- cel.mp4 / cel.webp: Bruno's Asset_Faceted_Cel_Lighting_3D/videos/faceted_cel_showcase.mp4. WebP is a frame extracted at 2 seconds, no visual alteration.
- punto-u.webp: screenshot of https://punto-u-app.vercel.app taken 2026-09-26 via browser, without creating an account or entering data.
- CV PDFs: originals from Bruno's UANL folder, dated 2026-09-09.
- Shader laboratory: original browser adaptation made for this portfolio, clearly labeled separately from project captures.
- bruno.jpg: retrato proporcionado explícitamente por Bruno, copia sin edición de Downloads/Screenshot_2026-04-24-10-23-24-225_com.instagram.android~2.jpg.
- vibemap.webp: captura de la aplicación original ejecutada localmente desde VibeMap_Hackathon/client/dist. Proyecto de equipo; repositorio CharlsMex24/VibeMap_Hackathon.
- pixel-coarse.webp / pixel-fine.webp / pixel-raw.webp: capturas reales IA Rogue DEFINITIVE/screenshots/pixel_styles, optimizadas para web.
- forest.webp: compuesto de IA Rogue DEFINITIVE/tmp/bosque_ref_antes_ahora.png. La galería muestra únicamente el panel inferior del proyecto propio mediante encuadre CSS; el panel superior de referencia NO se presenta como trabajo de Bruno.

- rogue-forest-overview.webp: captura de Bruno de 2026-09-26 18:24:20, Windows Screenshots. Se conserva solo el primer monitor (2560×1600) y se reduce a 1600×1000. No se retoca la escena.
- rogue-forest-first-person.webp: captura de Bruno de 2026-09-26 18:27:06, mismo procedimiento. El segundo monitor y su contenido privado no se incluyen.
- La escena aislada de roca/agua fue rechazada por Bruno y sus renders se retiraron de public/media. No usar como comparación del juego.
- shader-original/forest_0.webp, forest_1.webp y forest_3.webp: capturas 1600×900 del bosque_definitive_jugable.tscn con MainRenderer original, cámara fija y presets 0/1/3 de DisplayResolution. Sol y ambiente originales, tiempo de escena fijado; exportación WebP calidad 95. Capturador temporal tmp/portfolio_real_capture.gd; sin cambios a escenas ni shaders. No representan un interruptor de iluminación.

## Reencuadre 2026-09-26
- rogue-forest-overview.webp y rogue-forest-first-person.webp: recortadas de nuevo desde las mismas capturas (primer monitor) para dejar fuera el HUD de depuración (FPS/FOV, minimapa y barra de vida). Recorte 1928×1205 → 1600×1000, sin retoque. La mira central de primera persona sigue visible.
- bruno-face.jpg: recorte cuadrado de bruno.jpg centrado en la cara; excluye a la persona del borde izquierdo. Sin edición.
- punto-u.webp: nueva captura de https://punto-u-app.vercel.app a 390×1000 px (escala 2), sin crear cuenta ni escribir datos. Con 844 px de alto la propia app corta su logo; con 1000 px sale entero.

## Panorámicas (2026-09-26)
Recortes 21:9 sin retoque de capturas existentes en IA Rogue DEFINITIVE/screenshots (no se lanzó el juego):
- templo-portico.webp: antorchas_SINESFERA_a/patio/02_escalera.png
- costa-atardecer.webp: arrival_fall/02_t4.2s.png
- ciudad-noche.webp: lejania/orto_zoom_b_con.png
- costa-facetada.webp: facetado_entorno/costa_a_sin.png
- isla-ciudad.webp: audit_levels/generated_cyber_square.png
Descartadas: reference_video_analysis/* (vídeo de referencia, no es trabajo de Bruno) y las que llevan texto de depuración encima.
La tarjeta de VibeMap usa un esquema dibujado (VibeSketch.tsx), rotulado «Esquema del resultado»: la app real sólo tiene tema claro.

## Cascada arreglada (2026-09-27)
- costa-atardecer.webp: nueva captura `IA Rogue DEFINITIVE/tmp/cascada_portafolio/costa_atardecer.png` (2560×1440, sin HUD, por la ruta real del juego) tras el arreglo de la cascada (commit b2464478 en Antigravity_Version: cara del acantilado recta detrás de la cortina y sin los cilindros de arriba). Recorte 21:9 desde y=40, escalado a 1600×686, sin retoque.
- 2026-09-27 (tarde): costa-atardecer.webp se sustituye por `tmp/cascada_portafolio/cascada_diagonal_h048.png` tras rehacer la cascada (commit 4088c89f en IA Rogue): recorte 21:9 desde y=190, escalado a 1600×686, sin retoque.
- punto-u-mapa.webp: captura de Punto U corriendo en local (127.0.0.1) con un perfil de prueba y las misiones de demostración; 390×1000 a escala 2, sin datos reales.
- bruno-retrato.jpg: recorte 4:5 de bruno.jpg (x 44–424, y 0–475), sin la persona del borde; saturación 0,92, sin otra edición.

## Escenas por cámara (2026-09-27)
Capturas de la sesión de IA Rogue con `tools/capture_portafolio_v2.gd` (ruta real main_renderer, sin HUD, 2560×1440), en `IA Rogue DEFINITIVE/tmp/portafolio_v2/`:
- escenas/templo-noche-{pixel,suave}.webp: cámara 1 de frente, misma toma e instante en la pareja; recorte 1600×900 desde (480,0) a tamaño nativo, para dejar fuera el aviso «[E] Open system board» que sale al pie. Desde el 29-11-2026 la parada «Pixel art» ya no los usa (siguen en la carpeta).
- escenas/pilares-{pixel,suave}.webp (01-12-2026, más cerca): la sala «OCHO PILARES» (`pixel_art_calibration.tscn`) con `tools/capture_portafolio_v4.gd` (toma=pilares), cámara 1 a rumbo 0 y dos muescas de la rueda del propio juego (`_aplicar_paso_zoom`: caja ortográfica 18,29 a 13,05, ×0,71), cuadro completo de 2560×1440 sin recorte ni HUD. Las dos salen del mismo cuadro con el juego en pausa y sólo cambia el estilo de render, en memoria y sin guardar ajustes. «Con pixel» es DEFINITIVE pixel semifino (búfer interno 1280×720 ampliado ×2); «sin pixel» es «SIN PIXEL ART · 3D crudo» (FULL_RES_NO_PIXEL_ART), que el juego dibuja a 2560×1440 sin búfer reducido ni reescalado (impreso en la toma: buffer=(2560, 1440), ventana=(2560, 1440), sin material de pasada). El estilo con pixel lleva además la LUT «unificar» (0,35), que viraba el verde ~1,5/255: en la pareja se pone a cero en memoria. Comprobación: control A/A pixel frente a pixel repetido, diferencia 0,000; pixel frente a suave, diferencia media de canal -0,03/0,00/-0,03 sobre 255, sin desplazamiento más allá de 1 px de la celda del búfer; la diferencia está en bordes y rejilla. Las dos se guardan sin pérdida (WebP lossless; 404 y 833 KB), con versión de 1280 px (`-1280`) para pantallas pequeñas. La página sólo cambia el `src` entre las dos, sin filtros ni `image-rendering`.
Descartadas: bosque_camara_3 (planos de luz translúcidos cruzan la toma) y agua_desde_arriba_espuma (no muestra líneas de espuma).
- 2026-09-27 (noche): bruno-retrato.jpg es un recorte 4:5 de medio cuerpo (x 55–571, y 0–645 del original, escalado a 640×800) para la tarjeta de Perfil.

## Sobre mí (`about/`)
Videos y fotos personales de Bruno (WhatsApp, 28-09-2026). `bohemian-rhapsody.mp4` une dos grabaciones del mismo número con un fundido de 0,6 s. Fotos reducidas a 1200 px en WebP.

## La Casa del Ángel
La portada actual muestra las capturas de Dirección y su menú sobre `casa-terraza.webp`, la fotografía pública `images/terraza-retocada-1024.webp` de La Casa del Ángel.

Capturas anteriores de la página pública https://la-casa-del-angel.vercel.app en su modo oscuro (se activa con su botón «Modo oscuro»; solo lectura, sin enviar formularios; 01-12-2026), WebP calidad 88 con Edge. `casa-hero-1280/2048.webp`: ventana de 1024 px a escala 2, recorte 1024×750 (cabecera, titular y terraza, sin la franja verde de abajo). `casa-hero-movil-780/1170.webp`: 390 px a escala 3, recorte 390×293 desde y=156 (titular, texto y botón). `casa-hero-movil-foto-780/1170.webp`: mismo ancho, recorte desde y=630 (la terraza). La barra fija de llamar/WhatsApp se oculta sólo para fotografiar. Sustituyen a las `casa-angel-*-portada`.

## IA Rogue, ficha propia (`rogue/`, 13-11-2026)
Capturas reales del juego en `IA Rogue DEFINITIVE/tmp/portafolio_v3/` (2560×1440 PNG, sin HUD ni retoque). Sólo se escalan a 1600×900 y 800×450 (Lanczos, sin recorte: se conserva el 16:9) y se guardan en WebP (calidad 84 y 80) y AVIF (calidad 62) con Pillow. No se tocó nada dentro de la carpeta del juego.
- templo-tarde-alto: templo_tarde_alto.png (portada de la ficha y de la portada)
- templo-tarde-agua-baja: templo_tarde_agua_baja.png
- pueblo-dia-calle-r4: pueblo_dia_calle_r4.png
- cementerio-tarde-oeste-bajo: cementerio_tarde_oeste_bajo.png
- costa-tarde-mirador: costa_tarde_mirador.png
- portal-cerca-tarde: portal_transitdoorreturn_cerca_tarde.png
- agua-tarde-cascada-horizonte / agua-tarde-cascada-epica / agua-dia-templo-hombro: las tres cámaras sobre la misma agua.
Quedan fuera las demás de la carpeta (variantes de día, `descartes_*` y `contacto.png`).
- 14-11-2026: costa-tarde-mirador, agua-tarde-cascada-horizonte y agua-tarde-cascada-epica se rehacen con los mismos encuadres y el mismo método. La costa sale con el pecio nuevo del juego (commit a2615670 en IA Rogue); en las dos tomas de agua el capturador oculta en memoria los mapaches y los recortes de ver a través, sin cambiar escenas.
- costa-tarde-alto: costa_tarde_alto.png (misma pasada; cámara alta sobre el pecio).
- 29-11-2026, sección «Desde la cámara 1»: `tools/capture_portafolio_v4.gd` (toma=fotos), cámara 1 ortográfica (cabeceo −33°), 2560×1440 sin HUD, en `tmp/portafolio_v4/`. Mismo método de exportación. c1-costa-tarde-acantilado ← c1_costa_tarde_r90.png.
- 01-12-2026, misma sección, con tres tamaños de caja ortográfica por lugar (×1,7 general, ×1 medio, ×0,6 cerrado; toma=zooms y toma=pueblo): c1-pueblo-noche-general ← z_pueblo_noche_r45_general.png; c1-pueblo-tarde-general ← z_pueblo_tarde_r45_general.png; c1-pueblo-tarde-cerca ← z_pueblo_tarde_r0_cerrado.png; c1-lago-tarde-portal ← z_lago_tarde_r0_medio.png; c1-pilares-general ← z_pilares_r45_general.png; c1-pilares-cerca ← z_pilares_r45_cerrado.png. En las del pueblo se ve el hueco con que el juego deja ver a Null a través de tejados y copas.
- 01-12-2026, `bodycam-cabezas` y `bodycam-pantalla`: fotogramas fijos de `apertura_es.avi` (41,5 s y 19,5 s), la misma grabación de los vídeos de la apertura, escalados sin recorte.
- 01-12-2026, vídeo `cementerio-noche` (20 s, .mp4 H.264+AAC 6,8 MB, .webm VP9+Opus 6,4 MB, póster .jpg del último segundo): el pueblo a medianoche (reloj parado en 0,75) grabado con el Movie Maker a 1920×1080 y 60 fps, con la música y el ambiente del juego. 0–11 s cámara 1 girando 28° sobre las tumbas, la reja y la farola; 11–20 s la horizonte sube hasta la luna. Dos cosas se pusieron sólo en memoria para la toma: la luna, girada a 8° sobre el horizonte en la dirección del plano, y la niebla baja del juego (`niebla_baja.gd`) sobre el rectángulo del cementerio, porque el pueblo todavía no la trae. Fundido de sonido de 0,4 s al entrar y 0,8 s al salir; imagen sin retoque.
- 01-12-2026, nitidez y retirada: se quitan de la ficha c1-portal-tarde-medio, c1-templo-tarde-general y c1-templo-tarde-muelle (archivos borrados). Causa de lo borroso: el juego dibuja el pixel art a 1280×720 y lo amplía x2 (los PNG de 2560×1440 son bloques de 2×2, comprobado por fase), y la ficha los servía reducidos a 1600 y 800 px (x0,625 y x0,31, no enteros), con AVIF calidad 62, y a 1240 px CSS con DPR 2 (2480 px) pedía el de 1600 ampliado x1,55. Ahora cada foto sale en tres anchos: 2560 (el PNG tal cual, WebP q90 y AVIF q78 4:4:4), 1280 (el búfer real del juego: una muestra por bloque 2×2 alineada a la fase de la rejilla, sin remuestrear) y 640 (Lanczos desde el búfer), con sizes calculados contra el diseño. Scripts de exportación en la sesión, no en el repo.
- 01-12-2026, c1-excalibur-tarde-general ← exc_h34_r340_z12.png (`tools/capture_portafolio_v4.gd`, toma=excalibur): cámara 1 con la caja ×1,25, rumbo 340°, hora 0,34 (luz de atardecer con rayos sobre el agua), el juego corriendo (antorchas, partículas, cubos y agua vivos, sin pausa). Sustituye a c1-excalibur-tarde-medio (era un plano medio muy cerrado).
- 29-11-2026, vídeos `apertura-cabezas` y `apertura-pantalla` (.mp4 H.264+AAC, .webm VP9+Opus, póster .jpg): el inicio del juego (`diagnostico_inicial.gd`) grabado con el Movie Maker de Godot a 1920×1080 y 60 fps, con el sonido del juego. Cortes de 12 s de la grabación (37–49 s, la ola de cabezas; 16–28 s, la pantalla de alta con NULL 0217, MIEDO y el error de registro), sin montaje ni texto añadido. La caja de diálogo sale en inglés.

## Retrato
12-10-2026: en bruno-retrato se reconstruyó con Codex sólo el fondo izquierdo (la mancha donde se difuminó a otra persona). La cara, los lentes y la ropa quedaron idénticos al recorte anterior (comparado píxel a píxel). Se sirve en AVIF y WebP, con JPG de respaldo.

## VibeMap, mapa (`vibemap-mapa.webp`, 29-11-2026)
Recapturado a escala 2 (2420×700) desde la aplicación real, construida de VibeMap/client/dist y servida en local, soltando una copia de solo lectura de src/ y tests/ de este portafolio. El mapa se muestra con el mismo encuadre que antes (grupo izquierdo en el centro); como el portafolio ya tiene más archivos (104, 11,061 líneas), las cifras difieren de la captura de 1× anterior (66 archivos).

## Reel (`reel.mp4`, `reel-poster.jpg`, `reel-portada.jpg`, 29-11-2026)
Renderizado de nuevo desde motion/reel.html con motion/render.mjs. Sin cierre de texto: termina en el plano de proyectos y una pantalla con sólo la dirección del sitio. Se retira la escena «Útiles para el mercado» y la frase «Hago aplicaciones que puedes probar…» de la apertura.

## Galerías y reel del 14 de diciembre de 2026

Las nueve fichas reúnen 41 capturas WebP en `android/`. Hay 36 vistas móviles, dos vistas de escritorio de VibeMap y tres vistas de las guías de enfermería de La Casa del Ángel con residentes ficticios. Se renovaron inventario, Punto U, las seis vistas de VibeMap y las pantallas de configuración, tarjeta y clientes del programa NFC. Las fotos de este programa corresponden a visitas de prueba del negocio ficticio Café Aurora en la versión web. El ejemplo de portada usa la tarjeta de El Cerro. Punto U usa su modalidad de prueba local e incluye ahora perfil, detalle de misión y acceso. La vista de bucles de VibeMap analiza csv-engine.ts. Inventario muestra el modo oscuro y un pedido. Producción incluye el resumen, las excepciones y los paros. La animación NFC combina capturas reales de la tarjeta antes y después del sexto sello con una notificación simulada. Las 21 imágenes de Null Rogue incluyen la vista de los pilares en pixel art.

El reel se genera con `node motion/render.mjs` a partir de `motion/reel.html`. Dura 44,2 segundos y presenta las fichas y sus nombres actualizados. La portada corresponde a La Casa del Ángel.

La interpretación de Bruno en `about/bohemian-rhapsody.mp4` conserva los primeros 120 segundos, con un fundido de audio de 650 ms al final.

### Capturas verticales para celular

- `android/mobile/vibe-explorador.webp` y `android/mobile/vibe-red.webp` proceden de la demostración integrada de VibeMap en Edge con Pixel 7 emulado a doble densidad.
- `casa-direccion.webp` y `casa-menu-direccion.webp` muestran el inicio y el menú del portal móvil de Dirección antes del ajuste de color. Se excluyeron las pantallas con información de personal y residentes.
- Las capturas públicas de acceso, servicios, espacios, presentación del portal e instalación proceden de las versiones 0.3.130 y 0.3.131 a 390 × 844 con doble densidad. Las capturas de enfermería y cuidados usan los datos ficticios del proyecto.
