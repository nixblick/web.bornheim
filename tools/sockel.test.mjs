// Die Sockelkante muss über dem Gehweg sichtbar sein, nicht im Boden stecken (#164).
import assert from 'node:assert/strict';
import { SOCKEL } from '../sockel.js';

const { unten, oben, tief, hoehe } = SOCKEL;
const amGehweg = unten + (oben - unten) * tief / (tief + hoehe); // lineare Vertex-Farbe auf Gehweghöhe
assert.ok(amGehweg <= 0.55, `Helligkeit am Gehweg ${amGehweg.toFixed(2)}, sichtbar erst ab 0.55`);
console.log('sockel ok');
