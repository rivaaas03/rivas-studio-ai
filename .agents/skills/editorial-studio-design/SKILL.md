---
name: editorial-studio-design
description: Sistema de diseño editorial extraído de rivaaas03/nocturne-parfum (Obsidian, Bone Alabaster, Champagne, Anton, Noto Serif Display Italic, curvas expo.out) fusionado con la precisión técnica de Capture One para Rivas Studio AI. Usar al diseñar o refinar la pantalla de inicio, tipografía, tokens CSS, micro-interacciones y controles del estudio.
---

# Editorial Studio Design — Rivas Studio AI

Esta skill consolida el sistema de diseño real extraído de `rivaaas03/nocturne-parfum` (`styles/tokens.css`, `styles/base.css` y `styles/components.css`) y lo adapta a la precisión sobria de **Capture One** para la pantalla de inicio y la interfaz del editor fotográfico no destructivo.

## 1. Paleta y Superficies
Usar superficies oscuras mate con matiz carbón/obsidiana y acento único **Champagne** (evitar púrpuras, gradientes de texto llamativos o bordes neón):

- **Obsidian Deep (lienzo/tira superior)**: `#050506` / `#0A0A0B`
- **Obsidian Elevated (paneles del estudio)**: `#141416`
- **Surface Control (botones, inputs, capas)**: `#1B1B1F`
- **Hairline Borders**: `rgba(239, 236, 230, 0.14)` (`--obsidian-line`), fuerte `rgba(239, 236, 230, 0.30)` (`--obsidian-line-strong`)
- **Bone Alabaster (tinta principal)**: `#EFECE6`
- **Bone Muted / Dim (secundarios ≥4.5:1)**: `#A6A299` / `#8E8B84`
- **Champagne Accent**: `#C6A87C` (hover `#D6BE99`, tinta en fondo claro `#8E6E3F`, tint `rgba(198, 168, 124, 0.14)`, border `rgba(198, 168, 124, 0.45)`)
- **Mask Quick-Preview**: `#E03E3E` (rojo rubí técnico, solo para overlay de máscaras y borrador)
- **Estado guardado / éxito**: `#3FA174` (esmeralda discreto)

## 2. Tipografía y Jerarquía
- **Display (Pantalla de inicio / marca)**: `Anton`, mayúsculas compactas, `line-height: 0.96–0.99`, `letter-spacing: -0.01em`, acompañada de un punto final Champagne (`.accent-dot`).
- **Editorial Accent**: `Noto Serif Display` *Italic* (`font-weight: 500`), reservada para subtítulos/kickers cortos de autor en la pantalla de inicio.
- **UI Técnica**: `Inter`, limpia y compacta (`11px–13px` dentro del editor).
- **Valores Numéricos**: `JetBrains Mono` con `font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1;` **obligatorio** en sliders, zoom, histograma, dimensiones, porcentajes y contadores de sesión.

## 3. Movimiento y Micro-interacciones (curvas `expo.out`)
Tomado directamente de Nocturne Parfum (`styles/tokens.css`):
- `--ease-expo-out: cubic-bezier(0.16, 1, 0.3, 1)`
- `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`
- Tiempos asimétricos:
  - Press / `:active`: `130ms` con `transform: scale(0.97)`
  - Hover / estados rápidos: `180ms`
  - Transiciones de panel / vista: `280ms`
  - Entrada de modales/drawers: `360ms` (salida `220ms`)
- Respetar siempre `@media (prefers-reduced-motion: reduce)`.

## 4. Primitivas de Pantalla de Inicio vs. Estudio
- **Pantalla de inicio (Home Editorial)**:
  - Fondo `#0A0A0B` con líneas hairline arquitectónicas y grano sutil de laboratorio.
  - Botones primarios estilo pill (`border-radius: 999px`, `min-height: 46px–52px`, `Anton` uppercase o `Inter` semibold tracked) en Champagne (`#C6A87C` con texto `#0A0A0B`) y contorno fino Alabaster.
  - Revelado editorial discreto y galería preview con los retratos de la sesión.
- **Espacio de trabajo del Estudio (ADN Capture One)**:
  - Mantener densidad profesional y radios contenidos (`2px–4px`) para paneles, tarjetas de capa, controles de fusión y modales.
  - Todo el espacio visual prioriza la fotografía; cero adornos innecesarios sobre el lienzo.
  - Estados `:focus-visible` con anillo `2px solid #C6A87C` y `::selection` en Champagne/Obsidian.

## 5. Checklist de Calidad Visual
- Contraste mínimo `4.5:1` en textos legibles sobre obsidiana.
- Todos los controles interactivos tienen feedback táctil (`hover`, `focus-visible`, `active:scale-[0.97]`).
- Valores numéricos siempre alineados en `tabular-nums`.
- Transición fluida entre la **Pantalla de inicio** y el **Estudio** (clic en el logo de la cabecera).
