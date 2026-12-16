// Versionsnummer des Spiels (#275). Im Repo steht 'dev': ein lokaler oder noch nicht ausgerollter Stand. Der Workflow
// „Seite veröffentlichen“ (.github/workflows/pages.yml) ersetzt die Zeile unten beim Ausrollen. Die Version heißt wie der
// Git-Tag dieser Veröffentlichung: v<Datum des Commits>-<Commit kurz>, z. B. v2026.12.10-60e5386.
// Angezeigt im Pausenmenü (Fußzeile und Hilfe), mitgeschickt mit jeder Rückmeldung (feedback.js).
// Zurück auf einen früheren Stand: README, Abschnitt „Zurück auf den letzten guten Stand“.
/** @type {string} */
export const VERSION = 'dev';

/** Für Menü und Rückmeldung: „v2026.12.10-60e5386“ oder „dev (nicht veröffentlicht)“. */
export const VERSION_TEXT = VERSION === 'dev' ? 'dev (nicht veröffentlicht)' : VERSION;
