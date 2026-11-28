# Modelos 3D (Blender)

Los modelos del modo 3D los hace Claude con scripts de Blender: no se dibujan a mano. Cada modelo es un archivo en
`tools/models/` que arma la figura, le pone esqueleto y animaciones, la exporta a `models/<nombre>.glb` (lo que
carga el juego) y saca fotos para revisarla.

## Cómo se hace uno
- Blender portátil: `D:\MattBox\Herramientas\blender\blender-4.5.17-windows-x64\blender.exe` (4.5 LTS, de blender.org).
- Correr: `blender.exe -b -P tools/models/zombi.py` (sin abrir la ventana).
- Las fotos quedan en `tools/models/previews/` (no se suben): se miran y se corrige el script hasta que quede bien.

## Estilo de la casa
- **Low poly y colores lisos**, sin texturas. Cajas, cilindros y esferas de pocas caras.
- **Medidas en metros**: una persona mide unos 1,75 m; los pies en 0.
- **Mira hacia -Y en Blender** (en el juego, hacia +Z, como las figuras).
- **Una sola malla por figura**, y cada parte sigue a un solo hueso (sin deformar).
- **Huesos de las personas**: hips, spine, head, arm_upper.L/R, arm_lower.L/R, leg_upper.L/R, leg_lower.L/R
  (`humanoid_bones` en `tools/models/common.py`).
- **Animaciones**, en bucle: `quieto`, `caminar`, `golpe`. Los giros se escriben en los ejes del cuerpo: inclinarse
  hacia adelante es X+, un brazo o una pierna adelante es X-, la rodilla se dobla con X+.
- **Colores** apagados, como el resto del juego (ver `data/look.js`).

## En el juego
- `js/view/world3d.js` carga cada `.glb` una vez (three.js con `lib/GLTFLoader.js` y `lib/SkeletonUtils.js`,
  versión r147, la última que trae esas piezas como scripts clásicos) y hace una copia por figura, con su propio
  reproductor de animaciones: camina si se mueve, queda quieta si no, y golpea si te está tocando.
- Mientras un modelo carga (o si falta) se ven las figuras de cajas.

## Hechos
- `zombi` (2026-11-28): camisa manchada, cara verdosa, encorvado con los brazos adelante.
