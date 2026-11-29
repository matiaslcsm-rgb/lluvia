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

## Fotos de referencia (Wikimedia Commons)
Para modelar el centro (`tools/models/centro.py`) se miraron estas fotos libres, bajadas con
`tools/fetch/commons.py`. No van al juego; se anotan sus autores y licencias.

- [Av santafe en sanmiguel ba.jpg](https://commons.wikimedia.org/wiki/File:Av_santafe_en_sanmiguel_ba.jpg): Unknown authorUnknown author (CC BY 4.0)
- [Banco Nación, San Miguel.JPG](https://commons.wikimedia.org/wiki/File:Banco_Naci%C3%B3n,_San_Miguel.JPG): Mister Roboto (CC0)
- [Catedral San Miguel.jpg](https://commons.wikimedia.org/wiki/File:Catedral_San_Miguel.jpg): www.msm.com.ar (CC BY-SA 4.0)
- [Escuela N.º 1 "Domingo Faustino Sarmiento" 6.JPG](https://commons.wikimedia.org/wiki/File:Escuela_N.%C2%BA_1_%22Domingo_Faustino_Sarmiento%22_6.JPG): Mister Roboto (CC BY-SA 3.0)
- [Est San Miguel Andenes 2.jpg](https://commons.wikimedia.org/wiki/File:Est_San_Miguel_Andenes_2.jpg): Leonardo Meza (CC BY-SA 3.0)
- [Est san Miguel Andenes 1.jpg](https://commons.wikimedia.org/wiki/File:Est_san_Miguel_Andenes_1.jpg): Leonardo Meza (CC BY-SA 3.0)
- [Estacion San Miguel.jpg](https://commons.wikimedia.org/wiki/File:Estacion_San_Miguel.jpg): Leonardo Meza (CC BY-SA 3.0)
- [Estacion San Miguel Andenes.jpg](https://commons.wikimedia.org/wiki/File:Estacion_San_Miguel_Andenes.jpg): Leonardo Meza (CC BY-SA 3.0)
- [Estación Muniz.jpg](https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_Muniz.jpg): Arqmartinpg (CC BY-SA 4.0)
- [Estación de Bomberos San Miguel.JPG](https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_de_Bomberos_San_Miguel.JPG): Mister Roboto (CC0)
- [Interior Parroquia Catedral San Miguel Arcángel.JPG](https://commons.wikimedia.org/wiki/File:Interior_Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel.JPG): Mister Roboto (CC0)
- [Interior Parroquia Catedral San Miguel Arcángel 2.JPG](https://commons.wikimedia.org/wiki/File:Interior_Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel_2.JPG): Mister Roboto (CC0)
- [MADRUGADA EN SAN MIGUEL.jpg](https://commons.wikimedia.org/wiki/File:MADRUGADA_EN_SAN_MIGUEL.jpg): Paula Vallejos (CC BY-SA 4.0)
- [Parroquia Catedral San Miguel Arcángel.JPG](https://commons.wikimedia.org/wiki/File:Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel.JPG): Mister Roboto (CC0)
- [Parroquia Catedral San Miguel Arcángel 2.JPG](https://commons.wikimedia.org/wiki/File:Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel_2.JPG): Mister Roboto (CC0)
- [Parroquia Catedral San Miguel Arcángel 3.JPG](https://commons.wikimedia.org/wiki/File:Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel_3.JPG): Mister Roboto (CC0)
- [Parroquia Catedral San Miguel Arcángel 4.JPG](https://commons.wikimedia.org/wiki/File:Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel_4.JPG): Mister Roboto (CC0)
- [Parroquia Catedral San Miguel Arcángel 5.JPG](https://commons.wikimedia.org/wiki/File:Parroquia_Catedral_San_Miguel_Arc%C3%A1ngel_5.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 2.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_2.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 3.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_3.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 4.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_4.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 5.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_5.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 6.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_6.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 7.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_7.JPG): Mister Roboto (CC0)
- [Plaza San Miguel, Buenos Aires 8.JPG](https://commons.wikimedia.org/wiki/File:Plaza_San_Miguel,_Buenos_Aires_8.JPG): Mister Roboto (CC0)
- [SMiguelBUE.PNG](https://commons.wikimedia.org/wiki/File:SMiguelBUE.PNG): Claudio Elias (Public domain)
- [Salón Municipal de Exposiciones San Miguel.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel.JPG): Mister Roboto (CC0)
- [Salón Municipal de Exposiciones San Miguel 2.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel_2.JPG): Mister Roboto (CC0)
- [Salón Municipal de Exposiciones San Miguel 3.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel_3.JPG): Mister Roboto (CC0)
- [Salón Municipal de Exposiciones San Miguel 4.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel_4.JPG): Mister Roboto (CC0)
- [Salón Municipal de Exposiciones San Miguel 5.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel_5.JPG): Mister Roboto (CC0)
- [Salón Municipal de Exposiciones San Miguel 6.JPG](https://commons.wikimedia.org/wiki/File:Sal%C3%B3n_Municipal_de_Exposiciones_San_Miguel_6.JPG): Mister Roboto (CC0)
- [San Miguel, la Cabaña Santa Brígida, el tren Decauville de 60 centímetros de trocha.jpg](https://commons.wikimedia.org/wiki/File:San_Miguel,_la_Caba%C3%B1a_Santa_Br%C3%ADgida,_el_tren_Decauville_de_60_cent%C3%ADmetros_de_trocha.jpg): Unknown photographer (Public domain)
