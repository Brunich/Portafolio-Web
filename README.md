# Bruno Salas · Portafolio

[![CI](https://github.com/Brunich/Portafolio-Web/actions/workflows/ci.yml/badge.svg)](https://github.com/Brunich/Portafolio-Web/actions/workflows/ci.yml)

**En vivo: https://bruno-portfolio-azure.vercel.app**

Vercel publica el proyecto `bruno-portfolio` al recibir cambios en `main` de `Brunich/Portafolio-Web`.

Estudio Ingeniería en Software en la UANL (2023–2028). Hice la página y el portal de una residencia en Celaya y les doy soporte. En la universidad di tutorías de programación y bases de datos.

Los CV en español e inglés de `public/cv` mantienen una página. Se verificó que los cambios de La Casa del Ángel y Null Rogue se limitan al bloque de proyectos.

La portada abre en inglés y recuerda el idioma elegido. Los títulos llevan a las fichas y las imágenes se amplían al tocarlas. El botón «Otros proyectos» abre las carpetas y conserva la última foto vista en cada una hasta cerrar el visor. Desde cada ficha se pueden ampliar las capturas y abrir la prueba o el sitio del cliente.

![Portada del portafolio](public/og.png)

## Trabajos para clientes

| Proyecto | Qué es | Enlaces |
|---|---|---|
| **La Casa del Ángel** | Residencia para adultos mayores en Celaya: su página, un portal de cuidados para el personal y las familias, y app para Android. La diseñé, la publiqué y le doy soporte. | [Sitio](https://la-casa-del-angel.vercel.app) · [App Android](https://la-casa-del-angel.vercel.app/instalar) · [Ficha](https://bruno-portfolio-azure.vercel.app/proyectos/la-casa-del-angel) |

## Herramientas para planta y negocio

Cada una se llama igual en la portada, en su ficha y en su app.

| App | Qué hace | Pruébala | Código |
|---|---|---|---|
| **Reportes de producción** · reportes de turno y OEE | Junta los reportes de producción, calidad y detenciones del turno, cruza los lotes, marca lo que no cuadra y calcula el OEE de cada línea. Saca el reporte en Excel. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/planta/app) | [Reportes-De-Produccion-OEE](https://github.com/Brunich/Reportes-De-Produccion-OEE) |
| **Incidencias por turno** · incidencias de calidad entre turnos | Cada incidencia queda con línea, lote, severidad y responsable; sólo se cierra con foto. Al final del turno sale el resumen de lo pendiente. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/entrega-de-turno/app) | [Tablero-De-Incidencias-De-Datos-Para-Empresas](https://github.com/Brunich/Tablero-De-Incidencias-De-Datos-Para-Empresas) |
| **Gráficas de control** · gráficas de control (SPC) | Gráfica X̄-R o I-MR con las reglas 1–4 de Western Electric y la tendencia de 6 puntos (Nelson). Calcula Cp y Cpk. También hay app de escritorio para Windows en Python. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/graficas-de-control/app) · [Windows](https://github.com/Brunich/Graficas-De-Control/releases/latest) | [Graficas-De-Control](https://github.com/Brunich/Graficas-De-Control) |
| **Inventario móvil** · inventario con la cámara del celular | Almacén de consumibles: escaneas con el celular, registras entradas, salidas y conteos, y arma la lista para el proveedor. Funciona sin señal. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/inventario/app) | [Inventario-QR-Con-Camara](https://github.com/Brunich/Inventario-QR-Con-Camara) |
| **Revisión de CSV y Excel** · revisión de CSV y Excel | Encuentra duplicados, fechas mezcladas, valores mal escritos y reglas rotas; corrige lo mecánico con un botón. Grafica y acepta SQL. El archivo no sale del navegador. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/analizador-csv/app) | [Analizador-CSV](https://github.com/Brunich/Analizador-CSV) |
| **Tarjeta de sellos** · NFC y QR | El enlace registra la visita una vez al día por navegador. El negocio configura el programa y confirma canjes por folio. El APK anterior funciona por separado. | [Vista del cliente](https://bruno-portfolio-azure.vercel.app/proyectos/club-nfc/app) | [Panel del negocio](https://bruno-portfolio-azure.vercel.app/nfc) |

Reportes de producción, Incidencias por turno, Gráficas de control, Inventario móvil y Revisión de CSV y Excel usan los mismos datos de ejemplo de una planta ficticia.

## Otros

| Proyecto | Qué es | Enlace |
|---|---|---|
| **VibeMap** | Hackathon, equipo de 3: un proyecto de código como mapa de qué archivo usa a cuál. | [En vivo](https://vibemap-brunich.vercel.app) · [Código](https://github.com/Brunich/VibeMap) |
| **Punto U** | Favores entre estudiantes de la UANL en un mapa del campus. La demo permite publicar con Ana, aceptar con Luis y probar el chat, los puntos y las reseñas en el mismo navegador. | [Abrir prueba](https://punto-u-app.vercel.app) · [Código](https://github.com/Brunich/Punto-U-App) |
| **Null Rogue** | Roguelike 3D en Godot; en el portafolio, el comparador de estilos y la galería. | [Game dev](https://bruno-portfolio-azure.vercel.app/#graphics) |
| **Asistente de IA local** | Atendería clientes y consultaría la base interna con un modelo abierto instalado en el negocio. En diseño, sin prueba pública. | — |

Android: La Casa del Ángel, Punto U y Tarjeta de sellos ya tienen app (Capacitor; Tarjeta de sellos graba y lee los chips con un plugin propio). Inventario móvil e Incidencias por turno todavía no.

## Correr y probar

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run test:unit    # lógica de cada proyecto (node:test)
npm test             # recorridos y accesibilidad con Playwright + axe
```

Los datos de ejemplo son inventados y de empresas ficticias. La procedencia de cada imagen está en [`public/media/SOURCES.md`](public/media/SOURCES.md).

## In English

Portfolio of Bruno Salas, Software Engineering student at UANL (Monterrey, Mexico). It includes client work (La Casa del Ángel, the website and care portal of a senior residence, with an Android app) and web tools for factories and small businesses: Production reports (shift reports and OEE), Shift incidents (quality incidents across shifts), Control charts (SPC control charts), Mobile inventory (phone-camera inventory), CSV and Excel review (CSV and Excel checker) and Loyalty card (NFC stamp card and menu). The project pages include screenshots and links to the available demos.

## Actualización del 14 de diciembre de 2026

La portada reúne siete aplicaciones. Reportes de producción y Gráficas de control conservan sus fichas y pruebas en el apartado de desarrollo después de Contacto, junto al asistente de IA. Las diez carpetas reúnen 65 imágenes. En producción se verificaron la apertura directa y las proporciones de las 65 fotos a 360, 390, 820 y 1440 px en Edge. En celular, un toque alterna los controles y dos toques amplían desde el punto elegido. El visor permite ampliar hasta 6× con dos dedos, arrastrar la imagen y deslizar para cambiar de foto al volver a la escala inicial. En horizontal, los controles se agrupan a la derecha. Se probó el gesto con entrada multitáctil emulada en Edge. El modelo 3D de Null Rogue se carga automáticamente al acercarse a la sección, tanto en móvil como en escritorio. Las pruebas de Edge cubren los gestos, la rotación y la carga diferida. Queda verificar en iOS y Android físicos y capturar el registro de cuidados en vertical desde una sesión autorizada de demostración. El portafolio incluye las compilaciones de VibeMap y Monitor de planta en `public/vibemap` y `public/monitor`. La ficha de producción reproduce intervalos de CSV o de la hoja de Excel seleccionada. El monitor suma las líneas activas e identifica registros con más rechazos que piezas. Al cargar otro archivo se limpia el resultado anterior. VibeMap muestra qué funciones y archivos se conectan y desglosa bucles y condiciones mediante análisis estático. Inventario conserva el modo de color elegido y exige cantidades enteras. Para dejar el saldo en cero se debe escribir un cero en el conteo. El configurador NFC permite simular las visitas antes de guardar. CSV exporta la selección y el inventario calcula pedidos para dos niveles de reposición. Producción permite seleccionar hojas de Excel y distingue rechazos faltantes de un cero. Producción e incidencias filtran y exportan pendientes. Control estadístico identifica y ordena las lecturas fuera de tolerancia.

El panel de negocio en `/nfc` guarda una clave privada en el navegador del dueño. Respaldarla con «Acceso privado del negocio». El enlace del chip contiene únicamente el ID público del programa. Los chips anteriores requieren grabar el enlace nuevo una vez. El API en `api/loyalty.js` usa Vercel Blob privado. Los folios por navegador se registran una vez por día de Ciudad de México. Se conservan los saldos de hasta 3000 tarjetas por programa y los últimos 5000 movimientos. Un enlace estático se puede compartir y no verifica presencia física. No usar para recompensas de alto valor.

Pruebas en Edge con sesiones independientes de negocio y clientes, visitas, duplicados, cambio de reglas sin regrabar, canje y persistencia. Pendientes de etiqueta física, sesión de Prácticas Bot para La Casa del Ángel y sincronización con Git. Punto U conserva datos locales.
