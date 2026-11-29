// The places people recognize, modeled in Blender on their real footprints (tools/models/landmarks.js and
// tools/models/lugares.py write this): the model in models/<model>.glb goes at `anchor` (map meters) and replaces
// the plain block of `building` (-1: none) and of the buildings in `also` in the 3D view.
(function (L) {
  'use strict';
  L.data = L.data || {};
  L.data.landmarks = [{"id":"catedral","name":"Catedral de San Miguel","model":"catedral","anchor":[6194.86,4731.36],"building":85291,"park":-1,"also":[85290]},{"id":"municipalidad","name":"Municipalidad de San Miguel","model":"municipalidad","anchor":[6041.81,4769],"building":84754,"park":-1,"also":[]},{"id":"plaza","name":"Plaza de San Miguel","model":"plaza","anchor":[6110.07,4704],"building":-1,"park":186,"also":[]},{"id":"estacion","name":"Estación San Miguel","model":"estacion","anchor":[5958.87,4809.48],"building":-1,"park":-1,"also":[]}];
})(this.Lluvia = this.Lluvia || {});
