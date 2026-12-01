# Bruno Salas · Portafolio

[![CI](https://github.com/Brunich/Portafolio-Web/actions/workflows/ci.yml/badge.svg)](https://github.com/Brunich/Portafolio-Web/actions/workflows/ci.yml)

**En vivo: https://bruno-portfolio-azure.vercel.app**

Estudio Ingeniería en Software en la UANL (2023–2028). Hice la página y el portal de una residencia en Celaya y les doy soporte. En la universidad di tutorías de programación y bases de datos.

Cada proyecto tiene su ficha y su app, que se abre aparte con datos de ejemplo.

![Portada del portafolio](public/og.png)

## Trabajos para clientes

| Proyecto | Qué es | Enlaces |
|---|---|---|
| **La Casa del Ángel** | Residencia para adultos mayores en Celaya: su página, un portal de cuidados para el personal y las familias, y app para Android. La diseñé, la publiqué y le doy soporte. | [Sitio](https://la-casa-del-angel.vercel.app) · [App Android](https://la-casa-del-angel.vercel.app/instalar) · [Ficha](https://bruno-portfolio-azure.vercel.app/proyectos/la-casa-del-angel) |

## Herramientas para planta y negocio

Cada una se llama igual en la portada, en su ficha y en su app.

| App | Qué hace | Pruébala | Código |
|---|---|---|---|
| **Línea** · reportes de turno y OEE | Junta los reportes de producción, calidad y detenciones del turno, cruza los lotes, marca lo que no cuadra y calcula el OEE de cada línea. Saca el reporte en Excel. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/planta/app) | [Reportes-De-Produccion-OEE](https://github.com/Brunich/Reportes-De-Produccion-OEE) |
| **Relevo** · incidencias de calidad entre turnos | Cada incidencia queda con línea, lote, severidad y responsable; sólo se cierra con foto. Al final del turno sale el resumen de lo pendiente. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/entrega-de-turno/app) | [Tablero-De-Incidencias-De-Datos-Para-Empresas](https://github.com/Brunich/Tablero-De-Incidencias-De-Datos-Para-Empresas) |
| **Tolerancia** · gráficas de control (SPC) | Gráfica X̄-R o I-MR con las reglas 1–4 de Western Electric y la tendencia de 6 puntos (Nelson). Calcula Cp y Cpk. También hay app de escritorio para Windows en Python. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/graficas-de-control/app) · [Windows](https://github.com/Brunich/Graficas-De-Control/releases/latest) | [Graficas-De-Control](https://github.com/Brunich/Graficas-De-Control) |
| **Estante** · inventario con la cámara del celular | Almacén de consumibles: escaneas con el celular, registras entradas, salidas y conteos, y arma la lista para el proveedor. Funciona sin señal. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/inventario/app) | [Inventario-QR-Con-Camara](https://github.com/Brunich/Inventario-QR-Con-Camara) |
| **Cuadro** · revisión de CSV y Excel | Encuentra duplicados, fechas mezcladas, valores mal escritos y reglas rotas; corrige lo mecánico con un botón. Grafica y acepta SQL. El archivo no sale del navegador. | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/analizador-csv/app) | [Analizador-CSV](https://github.com/Brunich/Analizador-CSV) |
| **Sellito** · tarjeta de sellos y menú con NFC | El cliente acerca el celular a un chip y suma un sello. Sin servidor: los sellos viven en el celular del cliente, así que no evita trampas de alguien que sepa editar su navegador. [APK](https://github.com/Brunich/Chip-NFC-Para-Empresas-Y-Negocios/releases/latest/download/nfc-negocios.apk) | [Abrir](https://bruno-portfolio-azure.vercel.app/proyectos/club-nfc/app) | [Chip-NFC-Para-Empresas-Y-Negocios](https://github.com/Brunich/Chip-NFC-Para-Empresas-Y-Negocios) |

Línea, Relevo, Tolerancia, Estante y Cuadro usan los mismos datos de ejemplo de una planta ficticia.

## Otros

| Proyecto | Qué es | Enlace |
|---|---|---|
| **VibeMap** | Hackathon, equipo de 3: un proyecto de código como mapa de qué archivo usa a cuál. | [En vivo](https://vibemap-brunich.vercel.app) · [Código](https://github.com/Brunich/VibeMap) |
| **Punto U** | Favores entre estudiantes de la UANL en un mapa del campus. Web y Android. | [En vivo](https://punto-u-app.vercel.app) · [Código](https://github.com/Brunich/Punto-U-App) |
| **IA Rogue** | Roguelike 3D en Godot; en el portafolio, el comparador de estilos y la galería. | [Game dev](https://bruno-portfolio-azure.vercel.app/#graphics) |
| **Asistente de IA local** | Atendería clientes y consultaría la base interna con un modelo abierto instalado en el negocio. En desarrollo; la demo del portafolio usa reglas que simulan al modelo y no está abierta. | — |

Android: La Casa del Ángel, Punto U y Sellito ya tienen app (Capacitor; Sellito graba y lee los chips con un plugin propio). Estante y Relevo todavía no.

## Correr y probar

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run test:unit    # lógica de cada proyecto (node:test)
npm test             # recorridos y accesibilidad con Playwright + axe
```

Los datos de ejemplo son inventados y de empresas ficticias. La procedencia de cada imagen está en [`public/media/SOURCES.md`](public/media/SOURCES.md).

## In English

Portfolio of Bruno Salas, Software Engineering student at UANL (Monterrey, Mexico). It includes client work (La Casa del Ángel, the website and care portal of a senior residence, with an Android app) and web tools for factories and small businesses: Línea (shift reports and OEE), Relevo (quality incidents across shifts), Tolerancia (SPC control charts), Estante (phone-camera inventory), Cuadro (CSV and Excel checker) and Sellito (NFC stamp card and menu). Each one opens with sample data.
