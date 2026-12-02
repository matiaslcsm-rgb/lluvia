# Lluvia — un shooter en San Miguel

Shooter visto desde arriba que se juega en las calles de verdad de **San Miguel (Buenos Aires)**, con todo a
escala. El sol empezó a brillar amarillo y la gente mutó. Estás solo, tenés una Glock y aguantás todo lo que
puedas.

## Cómo jugar
Abrí `index.html` en el navegador de la PC. No hace falta instalar nada ni tener internet.

- **WASD** o flechas: moverte
- **Mouse**: apuntar; **mantené el clic** para disparar
- **R**: recargar
- **Esc**: pausa

## Qué hay
- El partido de San Miguel entero (San Miguel, Bella Vista, Muñiz, Santa María y parte de Campo de Mayo), con el
  mapa real y su borde de verdad: sus 118.532 edificios y casas tal como están, calles con
  su ancho de verdad, veredas, sendas peatonales, plazas, el tren, árboles, autos estacionados y el relieve del
  terreno.
- Zombis de distintos tipos y jefes que se enfurecen a mitad de vida.
- Cofres con ítems, mejoras al subir de nivel y un minimapa con el nombre de la calle donde estás.

La idea y las capas que vienen están en [`docs/SHOOTER.md`](docs/SHOOTER.md); el diario de trabajo, en
[`docs/PLAN.md`](docs/PLAN.md). El juego anterior (la lluvia, 8 jugadores con duelos y apuestas) quedó guardado en
la marca `lluvia-clasico`.

## Para desarrollar
- Pruebas: `node tests/run.js` (unos 30 segundos; `ONLY=texto` corre solo algunas). Usan un mapa de prueba chico,
  un recorte de San Miguel (`tests/fixtures/map-prueba.js`, se rehace con `node tools/make-test-map.js`); con
  `REAL=1` usan el partido entero. Las del juego viejo están en `tests/clasico/` y se corren con `CLASICO=1`.
- Cuánto aguanta un bot en el modo solo: `node tools/solo.js [partidas] [minutos]`.
- Hornear otra ciudad desde OpenStreetMap: `node tools/bake-city.js` (las instrucciones están en el archivo).

## El mapa
El visor del mapa está en `mapa/index.html` (en la web: `/lluvia/mapa/`). Sirve para recorrer San Miguel con sus
118.532 edificios, el terreno y los lugares, y para ver cada edificio piso por piso. Cómo se arma está en
[`docs/MAPA.md`](docs/MAPA.md).

## Plano de Club Planeta (cena navideña)
Aparte del juego, en `planeta/index.html` hay un plano para armar la cena navideña del 19 de diciembre en Club Planeta: 2D y 3D a la vez, con
cámara libre, para mover y editar mesas, escenario, barras, parrilla y todo lo demás. Arranca con el croquis de este año
(cinco columnas de tablones de 2,44 × 1,22 m, de a 6 tablones, un corte y 6 más, con 8 personas por tablón). Se puede cargar una captura
satelital del predio de fondo y ponerla a escala. Se abre con doble clic en `planeta/index.html` (no hace falta instalar
nada ni tener internet). Lo que se cambia queda guardado en el navegador; para pasarlo a otro se usa Archivo → Guardar archivo.

## Datos del mapa
- Calles, plazas y edificios: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).
- Edificios, lugares, uso del suelo y agua: [Overture Maps Foundation](https://overturemaps.org) (ODbL). Los
  contornos vienen de Google Open Buildings (CC BY 4.0) y de Microsoft ML Building Footprints (ODbL).
- Altura del terreno: SRTM (NASA), a través de [OpenTopoData](https://www.opentopodata.org).
