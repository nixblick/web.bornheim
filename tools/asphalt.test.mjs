// Die Flecken im Asphalt müssen sichtbar sein: Deckkraft deutlich über dem alten Wert 0.05 (#164).
import assert from 'node:assert/strict';
import { ASPHALT } from '../asphalt.js';

assert.ok(ASPHALT.hell >= 0.1, `helle Flecken ${ASPHALT.hell}, sichtbar erst ab 0.1`);
assert.ok(ASPHALT.dunkel >= 0.15, `dunkle Flecken ${ASPHALT.dunkel}, sichtbar erst ab 0.15`);
assert.ok(ASPHALT.dunkel <= 0.3 && ASPHALT.hell <= 0.2, 'Flecken dürfen den Grundton nicht kippen');
assert.ok(ASPHALT.spuren >= 2 && ASPHALT.spurDunkel >= 0.12, 'Spurbänder fehlen');
console.log('asphalt ok');
