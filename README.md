# lautaroferrandi.com

Portfolio de Lautaro Ferrandi. Sitio estático hecho con [Astro](https://astro.build), publicado en GitHub Pages con GitHub Actions.

## Trabajar en local

```bash
npm install
npm run dev       # http://localhost:4321 con recarga en vivo
npm run build     # genera dist/ (lo mismo que hace GitHub Actions)
npm run preview   # sirve dist/ para revisarlo antes de publicar
```

## Agregar un proyecto

1. Crea la carpeta `src/assets/projects/<slug>/` con la portada y las imágenes (JPG o PNG, máx. ~2400 px; Astro genera WebP/AVIF solo).
2. Crea `src/content/projects/<slug>.md`. El nombre del archivo es la URL: `control.md` → `/work/control/`.
3. Frontmatter (los campos con `?` son opcionales):

```md
---
title: Nombre del proyecto
summary: Una línea que explique qué es.
category: Documentary
year?: 2025
client?: Marca
role?: Dirección, edición
tools?: [Premiere Pro, After Effects]
order: 1                       # menor = aparece antes
cover: ../../assets/projects/mi-proyecto/cover.jpg
coverAlt: Descripción de la imagen
loop?: /video/mi-proyecto-loop.mp4    # 4–6 s, sin audio, < 2 MB, en public/video/ (se reproduce al pasar el mouse en la grilla)
video?: https://vimeo.com/123456789   # video principal, arriba de todo (Vimeo, YouTube, Behance/Adobe o Sketchfab)
videoRatio?: 9/16              # 16/9 por defecto; 9/16, 1/1, 3/4, 4/5 para verticales/cuadrados
blocks?:                       # el cuerpo del caso, en orden, después del texto principal
  - type: image
    src: ../../assets/projects/mi-proyecto/01.jpg
    alt: Frame del proceso
    wide?: true                # a todo el ancho
    caption?: Un pie de foto
  - type: images               # 2 o 3 imágenes lado a lado
    items:
      - src: ../../assets/projects/mi-proyecto/02.jpg
        alt: Antes
      - src: ../../assets/projects/mi-proyecto/03.jpg
        alt: Después
  - type: video
    url: https://www.youtube.com/watch?v=xxxx
    ratio?: 16/9
  - type: text
    body: Un párrafo entre imágenes.
draft?: true                   # lo oculta sin borrarlo
---

Texto principal del proyecto en Markdown: contexto → enfoque → resultado. Puedes usar `## Subtítulos`.
```

4. `git add`, commit, push a `main` → se publica solo en ~1 minuto.

**Loops para la grilla:** `ffmpeg -i pieza.mov -t 5 -vf scale=720:-2 -an -c:v libx264 -crf 24 -preset veryfast -movflags +faststart public/video/slug-loop.mp4`

**Videos largos:** no van al repo (GitHub bloquea archivos de más de 100 MB). Súbelos a Vimeo/YouTube y pon el link en `video`.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Textos de About, experiencia, capabilities, redes, link al CV y al reel | `src/data/site.ts` |
| Proyectos | `src/content/projects/*.md` |
| Estilos (colores, tipografías, layout) | `src/styles/global.css` |
| Hero (texto) | `src/components/Hero.astro` y `hero` en `src/data/site.ts` / `site.es.ts` |
| Hero (robot en WebGL) | `src/scripts/robot-hero.ts` |
| Página de proyecto | `src/pages/work/[slug].astro` |
| Favicons, imagen para compartir (`og-image.jpg`) | `public/` |
| Robot del hero (foto 2400/1280 px y mapa de profundidad) | `public/hero/` |

Para el reel: pega el link en `reel` dentro de `src/data/site.ts` y aparece el botón "Watch reel" en el hero.

### Bloques extra para casos de estudio

- `gallery` en el frontmatter: lista de imágenes `{ src, alt }` (2 o más). Reemplaza la primera sección por un carrusel 3D en loop con flechas. Es parte de la plantilla de caso de estudio.
- `heading`: título de sección dentro del proyecto (`label`, `title`, `text`).
- `nodes`: diagrama tipo tablero de nodos (columnas de izquierda a derecha, cada una con miniaturas). Ver `eight.md`.
- `caseStudy` en el frontmatter: `kind` (client / spec / pitch / concept), `brief`, `challenge`, `idea`, `process`, `deliverables`, `results`, `credits`. Ejemplo completo en `_case-study-example.md`.

## El hero (robot)

- Foto de frente del robot (Magnific, creation `P3jhfPN42C`) y su mapa de profundidad, en `public/hero/`.
  `robot-depth.png` lleva tres canales: R = profundidad suavizada, G = máscara del robot, B = máscara muy desenfocada (sirve como distancia al borde).
- `robot-hero.ts` (WebGL2): parallax con la profundidad que sigue al mouse, brillo que sigue al cursor, humo que sale de los bordes del busto (buffer de feedback), recuadros de tracking con coordenadas, y el robot se deshace al hacer scroll.
- Los recuadros están en `FEATURES` (coordenadas 0–1 sobre la foto). Si cambia la foto, hay que moverlos.
- Sin WebGL2, con "reducir movimiento" o con ahorro de datos se ve la foto fija.
- Croscat studio aparece en About y en el footer: `studio` en `src/data/site.ts` / `site.es.ts`.

## Español (/es/)

- La versión principal es en inglés (`/`); la española vive en `/es/`. El interruptor EN/ES del header lleva a la misma página en el otro idioma.
- Textos de la home en español: `src/data/site.es.ts` (misma forma que `site.ts`). Textos de interfaz (botones, títulos de sección): `src/i18n.ts`.
- Proyectos: `src/content/projects-es/<mismo-nombre>.md`. Solo texto: `summary`, `category`, `role`, `client`, `coverAlt`, `caseStudy`, y `blocks` / `gallery` en el mismo orden que el original (solo los campos de texto: `alt`, `caption`, `title`, `text`, `label`). El cuerpo del .md es la descripción. Lo que falte se muestra en inglés.

## Detalles automáticos (no hace falta tocar nada)

- **Lightbox:** cualquier imagen de los bloques `image` / `images` se puede abrir grande (flechas, swipe, Esc).
- **Barra de progreso** de lectura en las páginas de proyecto.
- **SEO:** `sitemap.xml` con las dos versiones de cada página, `robots.txt`, datos estructurados (Person en la home, CreativeWork en cada proyecto) e imagen para compartir de cada proyecto (sale de su portada).
- **Transiciones** suaves entre páginas en navegadores que las soportan (Chrome, Safari 18+).
