// Punto del mapa en grados decimales como subdocumento de Mongo (spec-28): una sola definición para la ubicación del
// negocio del prospecto, el centro de una zona de cobertura y la ubicación de un mensaje del chat. Solo el schema;
// no es un modelo ni tiene colección propia.
import mongoose from "mongoose";

/**
 * `{ lat, lng }` en grados decimales, los dos obligatorios y sin `_id`. Su forma en el lean es la de `GeoPoint`
 * (types/coverage.types.ts).
 */
export const GeoPointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  { _id: false }
);
