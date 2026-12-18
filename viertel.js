import { starteViertel } from './viertel_kern.js';
import { baueFassaden } from './viertel_fassaden.js';
import { baueLaeden } from './viertel_laeden.js';
import { bauePlatz } from './viertel_platz.js';
import { baueMarkt } from './viertel_markt.js';
import { initBerger } from './viertel_berger.js';
// Vorzeigeviertel am Uhrtürmchen: Liste der Teile in Baureihenfolge, Gerüst und Werkzeug in viertel_kern.js
/** @param {import('./types').Ctx} X */
// Dazu die Berger Straße bis zum Merianplatz in Paketen um die Figur (viertel_berger.js, #315), im selben Takt.
export const initViertel = X => {
  const V = starteViertel(X, [['platz', bauePlatz], ['laeden', baueLaeden], ['fassaden', baueFassaden], ['markt', baueMarkt]]), B = initBerger(X), u = V.update;
  return Object.assign(V, { update: dt => { u(dt); B.update(dt); }, berger: B });
};
