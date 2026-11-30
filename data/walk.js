// The walk ("Recorrer San Miguel", js/walk.js): the map alone, to look around, with no game in it (the user: "vendelo
// como un mapa en 3D escala 1 a 1"). The places you can jump to: where you stand and what you look at, in meters
// from the map's "Plaza de San Miguel" point (so they work on any cut of the map, like the test map).
(function (L) {
  'use strict';
  L.data = L.data || {};
  L.data.walk = {
    from: 'Plaza de San Miguel',
    hour: 13,               // always midday: the city in full light
    places: [
      { id: 'plaza', name: 'Plaza San Miguel', at: [16.5, 12.2], look: [3.5, 6.2] },
      { id: 'catedral', name: 'Catedral', at: [60.4, 31.4], look: [71, 40.7] },
      { id: 'esquina', name: 'Belgrano y Perón', at: [92, 2], look: [102, 21] },
      { id: 'estacion', name: 'Estación San Miguel', at: [-106.6, 141.8], look: [-139.1, 118.5] }, // on the tracks, along the platforms
      { id: 'municipalidad', name: 'Municipalidad', at: [-27.4, 50.4], look: [-56.2, 78] }
    ]
  };
})(this.Lluvia = this.Lluvia || {});
