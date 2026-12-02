// Catalog of the things you can place on the plan of Club Planeta.
// Sizes in meters: w = width (along x), d = depth (along y), h = height. `shape` tells the 2D and 3D views how
// to draw each one; `layer` sets the drawing order (ground first, furniture on top). Interface text is Spanish.
(function (root) {
  'use strict';
  const P = root.Planeta = root.Planeta || {};

  // Layers: 0 the land, 1 floors outside (patios, paths, pool, field), 2 buildings and roofs,
  // 2.5 floors inside (dance floor, carpet), 3 furniture and things, 4 free text.
  P.categories = [
    ['lugar', 'El predio'],
    ['mesas', 'Mesas y sillas'],
    ['show', 'Escenario y sonido'],
    ['servicio', 'Comida y servicio'],
    ['navidad', 'Navidad'],
    ['otros', 'Otros'],
  ];

  P.catalog = [
    // The place
    { id: 'terreno', name: 'Terreno', cat: 'lugar', shape: 'zone', w: 60, d: 40, h: 0, color: '#9cc47a', layer: 0 },
    { id: 'cesped', name: 'Césped', cat: 'lugar', shape: 'zone', w: 10, d: 10, h: 0, color: '#7fb35f', layer: 1 },
    { id: 'patio', name: 'Patio / piso', cat: 'lugar', shape: 'zone', w: 10, d: 8, h: 0, color: '#d8cdb8', layer: 1 },
    { id: 'camino', name: 'Camino', cat: 'lugar', shape: 'zone', w: 20, d: 3, h: 0, color: '#c9bba0', layer: 1 },
    { id: 'estacionamiento', name: 'Estacionamiento', cat: 'lugar', shape: 'parking', w: 30, d: 20, h: 0, color: '#9a9a9a', layer: 1 },
    { id: 'cancha', name: 'Cancha de fútbol 5', cat: 'lugar', shape: 'field', w: 32, d: 20, h: 0, color: '#4f9a45', layer: 1 },
    { id: 'pileta', name: 'Pileta', cat: 'lugar', shape: 'pool', w: 16, d: 8, h: 0.2, color: '#3fa7d6', layer: 1 },
    { id: 'salon', name: 'Salón', cat: 'lugar', shape: 'building', w: 24, d: 14, h: 4.5, color: '#efe6d6', layer: 2 },
    { id: 'quincho', name: 'Quincho', cat: 'lugar', shape: 'roof', w: 12, d: 8, h: 3.2, color: '#b5651d', layer: 2 },
    { id: 'banos', name: 'Baños', cat: 'lugar', shape: 'building', w: 6, d: 5, h: 3, color: '#dfe7ea', layer: 2 },
    { id: 'galpon', name: 'Galpón / depósito', cat: 'lugar', shape: 'building', w: 10, d: 8, h: 4, color: '#c9ccd1', layer: 2 },
    { id: 'pared', name: 'Pared / cerco', cat: 'lugar', shape: 'wall', w: 10, d: 0.25, h: 2, color: '#8b7d6b', layer: 2 },
    { id: 'porton', name: 'Entrada / portón', cat: 'lugar', shape: 'gate', w: 5, d: 0.4, h: 2.2, color: '#5b4636', layer: 2 },
    { id: 'arbol', name: 'Árbol', cat: 'lugar', shape: 'tree', w: 5, d: 5, h: 7, color: '#3f7f3a', layer: 3 },
    { id: 'cantero', name: 'Cantero / plantas', cat: 'lugar', shape: 'planter', w: 3, d: 1, h: 0.5, color: '#5d8f3e', layer: 3 },

    // Tables and chairs. The "columna" is a row of tablones laid end to end in stretches (tramos) with a cut
    // between them; its length and seats follow from those numbers.
    // Tablones sit on trestles (caballetes); the chairs are black plastic patio chairs.
    { id: 'columna', name: 'Columna de tablones', cat: 'mesas', shape: 'tableRow', w: 30.78, d: 1.22, h: 0.75, color: '#c9a26b', layer: 3, seats: 96, table: true, row: true, trestle: true },
    { id: 'tablon', name: 'Tablón (8)', cat: 'mesas', shape: 'rectTable', w: 2.44, d: 1.22, h: 0.75, color: '#c9a26b', layer: 3, seats: 8, table: true, noNumber: true, trestle: true },
    { id: 'armado', name: 'Mesa de armado', cat: 'servicio', shape: 'rectTable', w: 2.44, d: 1.22, h: 0.75, color: '#c9a26b', layer: 3, seats: 0, table: true, noNumber: true, trestle: true },
    { id: 'mesa10', name: 'Mesa redonda (10)', cat: 'mesas', shape: 'roundTable', w: 1.6, d: 1.6, h: 0.75, color: '#ffffff', layer: 3, seats: 10, table: true },
    { id: 'mesa8', name: 'Mesa redonda (8)', cat: 'mesas', shape: 'roundTable', w: 1.4, d: 1.4, h: 0.75, color: '#ffffff', layer: 3, seats: 8, table: true },
    { id: 'mesalarga', name: 'Mesa larga (8)', cat: 'mesas', shape: 'rectTable', w: 2.4, d: 0.9, h: 0.75, color: '#ffffff', layer: 3, seats: 8, table: true },
    { id: 'imperial', name: 'Mesa imperial (20)', cat: 'mesas', shape: 'rectTable', w: 6, d: 1.2, h: 0.75, color: '#ffffff', layer: 3, seats: 20, table: true },
    { id: 'principal', name: 'Mesa principal', cat: 'mesas', shape: 'rectTable', w: 4.8, d: 0.9, h: 0.75, color: '#fff4d6', layer: 3, seats: 6, oneSide: true, table: true },
    { id: 'silla', name: 'Silla suelta', cat: 'mesas', shape: 'chair', w: 0.45, d: 0.45, h: 0.9, color: '#1e1e1e', layer: 3, seats: 1 },
    { id: 'living', name: 'Living / sillones', cat: 'mesas', shape: 'lounge', w: 3, d: 2.4, h: 0.8, color: '#e9e2d0', layer: 3 },

    // Stage and sound
    { id: 'escenario', name: 'Escenario', cat: 'show', shape: 'stage', w: 6, d: 4, h: 0.6, color: '#3b3b48', layer: 3 },
    { id: 'pista', name: 'Pista de baile', cat: 'show', shape: 'dance', w: 8, d: 6, h: 0, color: '#2f2f3a', layer: 2.5 },
    { id: 'dj', name: 'Cabina de DJ', cat: 'show', shape: 'box', w: 2, d: 1, h: 1.1, color: '#20202a', layer: 3 },
    { id: 'parlante', name: 'Parlante', cat: 'show', shape: 'speaker', w: 0.6, d: 0.5, h: 1.6, color: '#151518', layer: 3 },
    { id: 'pantalla', name: 'Pantalla / proyector', cat: 'show', shape: 'screen', w: 3.5, d: 0.3, h: 3.2, color: '#1d2a3a', layer: 3 },
    { id: 'luces', name: 'Guirnalda de luces', cat: 'show', shape: 'lights', w: 12, d: 0.2, h: 3.5, color: '#ffd76a', layer: 3 },

    // Food and service
    { id: 'barra', name: 'Barra de tragos', cat: 'servicio', shape: 'box', w: 4, d: 0.8, h: 1.1, color: '#6b3f22', layer: 3 },
    { id: 'buffet', name: 'Mesa de buffet', cat: 'servicio', shape: 'box', w: 4, d: 0.9, h: 0.8, color: '#f2efe8', layer: 3 },
    { id: 'postres', name: 'Mesa de postres', cat: 'servicio', shape: 'box', w: 2.4, d: 0.8, h: 0.8, color: '#f7d6e0', layer: 3 },
    { id: 'parrilla', name: 'Parrilla', cat: 'servicio', shape: 'grill', w: 3, d: 1, h: 1, color: '#4a4a4a', layer: 3 },
    { id: 'cocina', name: 'Cocina / catering', cat: 'servicio', shape: 'box', w: 4, d: 3, h: 1, color: '#c7cdd3', layer: 3 },
    { id: 'heladera', name: 'Heladera / freezer', cat: 'servicio', shape: 'box', w: 1.2, d: 0.8, h: 1.9, color: '#e6eef2', layer: 3 },
    { id: 'tacho', name: 'Tacho de basura', cat: 'servicio', shape: 'bin', w: 0.6, d: 0.6, h: 0.9, color: '#2e6b3a', layer: 3 },

    // Christmas
    { id: 'arbolnavidad', name: 'Árbol de Navidad', cat: 'navidad', shape: 'xmas', w: 1.8, d: 1.8, h: 3, color: '#1f6b3a', layer: 3 },
    { id: 'pesebre', name: 'Pesebre', cat: 'navidad', shape: 'box', w: 2, d: 1.2, h: 1, color: '#a0754a', layer: 3 },
    { id: 'regalos', name: 'Mesa de regalos', cat: 'navidad', shape: 'gifts', w: 2, d: 0.8, h: 0.8, color: '#c0392b', layer: 3 },
    { id: 'sillon', name: 'Sillón de Papá Noel', cat: 'navidad', shape: 'box', w: 1.2, d: 1, h: 1.4, color: '#b3202a', layer: 3 },

    // Others
    // Green gazebos are 3 x 3 m; a longer one is a row of them side by side (one roof every 3 m).
    { id: 'gazebo', name: 'Gazebo verde (fila)', cat: 'otros', shape: 'tent', w: 3, d: 3, h: 3.2, color: '#2f8f46', layer: 2, modular: true },
    { id: 'carpa', name: 'Carpa / gazebo', cat: 'otros', shape: 'tent', w: 3, d: 3, h: 2.8, color: '#f4f4f0', layer: 2 },
    { id: 'carpagrande', name: 'Carpa grande', cat: 'otros', shape: 'tent', w: 20, d: 10, h: 4, color: '#f4f4f0', layer: 2 },
    { id: 'quimico', name: 'Baño químico', cat: 'otros', shape: 'box', w: 1.2, d: 1.2, h: 2.3, color: '#2f7fc1', layer: 3 },
    { id: 'generador', name: 'Generador', cat: 'otros', shape: 'box', w: 2, d: 1, h: 1.2, color: '#d9a400', layer: 3 },
    { id: 'matafuego', name: 'Matafuego', cat: 'otros', shape: 'bin', w: 0.3, d: 0.3, h: 0.7, color: '#d22b2b', layer: 3 },
    { id: 'auto', name: 'Auto', cat: 'otros', shape: 'car', w: 4.3, d: 1.8, h: 1.5, color: '#5a7fa8', layer: 3 },
    { id: 'texto', name: 'Texto / cartel', cat: 'otros', shape: 'text', w: 6, d: 1.2, h: 0, color: '#2b2b2b', layer: 4, text: true },
  ];

  P.catalogById = {};
  for (const t of P.catalog) P.catalogById[t.id] = t;
})(typeof window !== 'undefined' ? window : globalThis);
