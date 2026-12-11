// Formatnummer des Spielstands (#274): notgta.save trägt sie als Feld v. Ändert sich, was im Stand steht, bekommt der Stand
// eine neue Nummer und hier eine Umrechnung vom alten auf das neue Format. Ein alter Stand wird umgerechnet, nie verworfen:
// Spieler verlieren durch ein Update weder Geld noch Fortschritt.
// - Fehlt die Nummer (oder ist sie unbrauchbar), gilt Format 1.
// - Ein Stand aus einem neueren Format (etwa nach einem Rückschritt auf eine ältere Version, #275) behält seine Nummer;
//   gelesen wird, was dieses Format kennt, unbekannte Felder bleiben unangetastet im Objekt stehen.
// Probe: tools/proben/spielstand-update.json mit dem Stand tools/proben/spielstand/format1.json.

/** Format, das saveGame heute schreibt. */
export const SPIELSTAND_FORMAT = 2;

/**
 * Umrechnungen: STUFEN[n] macht aus einem Stand im Format n einen im Format n + 1. Jede Stufe bekommt eine Kopie und darf
 * sie ändern. Neue Stufen nur anhängen, alte nie ändern: ein Stand aus Format 1 läuft immer durch alle Stufen.
 * @type {Record<number, (d: Record<string, any>) => Record<string, any>>}
 */
const STUFEN = {
  // 1 -> 2: Spieltag (tag) und Uhrzeit (hour) stehen immer im Stand. Stände vor dem Kalender kannten keinen Tag, sie beginnen
  // mit Tag 1; ohne Uhrzeit gilt der frühere Startwert 19:30.
  1: d => {
    if (!(Number.isFinite(+d.tag) && +d.tag >= 1)) d.tag = 1;
    if (d.hour === undefined || d.hour === null || d.hour === '' || !Number.isFinite(+d.hour)) d.hour = 19.5;
    return d;
  },
};

/**
 * Formatnummer eines gespeicherten Stands; fehlt sie, ist es Format 1.
 * @param {any} d
 */
export function formatVon(d) {
  const v = d && typeof d === 'object' ? Math.floor(+d.v) : NaN;
  return Number.isFinite(v) && v >= 1 ? v : 1;
}

/**
 * Stand auf das heutige Format bringen. Liefert eine Kopie (das Original bleibt, wie es ist); was kein Objekt ist, kommt
 * unverändert zurück (die Prüfung, ob der Stand brauchbar ist, macht saneSave in game.js).
 * @param {any} d
 */
export function umrechnen(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return d;
  let s = Object.assign({}, d), v = formatVon(d);
  for (; v < SPIELSTAND_FORMAT; v++) { const f = STUFEN[v]; if (f) s = f(s) || s; }
  s.v = v;
  return s;
}
