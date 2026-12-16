import { starteViertel } from './viertel_kern.js';
import { baueFassaden } from './viertel_fassaden.js';
import { baueLaeden } from './viertel_laeden.js';
import { bauePlatz } from './viertel_platz.js';
import { baueMarkt } from './viertel_markt.js';
// Vorzeigeviertel am Uhrtürmchen: Liste der Teile in Baureihenfolge, Gerüst und Werkzeug in viertel_kern.js
/** @param {import('./types').Ctx} X */
export const initViertel = X => starteViertel(X, [['platz', bauePlatz], ['laeden', baueLaeden], ['fassaden', baueFassaden], ['markt', baueMarkt]]);
