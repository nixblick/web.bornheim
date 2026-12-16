// Gezielte Probe im echten Spiel per Chrome DevTools Protocol, ohne Abhängigkeiten (Node 22).
//   node tools/probe.mjs <proben.json> <ausgabeordner> [chrome-pfad] [url]
// Fertiges Werkzeug für Nachtläufe (13.11.2026: eine Runde verbrachte die ganze Nacht mit dem Bau ihres eigenen
// Testskripts). Runden schreiben nur noch eine JSON-Datei mit Schritten, nicht das Werkzeug.
// Ohne url startet es selbst einen Webserver im Repo (freier Port) und beendet ihn am Ende.
// Harte Grenzen: 20 min gesamt, 60 s je Auswertung. Exit 0 = alles ok, 1 = Fehler/Erwartung verfehlt, 2 = Zeit um.
// Lokal NUR im Nachtfenster 22–06 Uhr (CLAUDE.md).
// Kompakt (#121): ergebnis.json = { passed, failed: [{ step, error, pos }], letzte } (letzte = die 10 Schritte vor dem
// ersten Fehler, nur bei Fehler) und am Ende eine Zeile ERGEBNIS. Bekannte harmlose Chrome-/WebGL-Meldungen siehe HARMLOS.
//
// Schritt (alle Felder optional außer n):
//   n      Name, zugleich Bildname
//   x, z   hinspringen (lädt Kacheln), y Höhe (sonst Gelände), hour Uhrzeit (13), tx/tz Blickziel, pitch
//   ride   [von, nach] Stations-IDs aus data/metro.json fahren; von "" = nächste Station zum Spieler
//   leave  true: Station verlassen (nach ride)
//   js     Ausdruck auswerten und ausgeben (Zugriff über window.G)
//   expect Ausdruck, muss wahr sein, sonst zählt die Probe als rot
//   wait   ms warten vor dem Bild (5000, mit bis: 0), shot false = kein Bild
//   bis    Ausdruck: nach x/ride/leave und vor wait/js warten, bis er wahr ist (alle 250 ms ausgewertet, darf ein
//          Versprechen sein). Obergrenze max ms (30000). Nicht erfüllt = rot, die übrigen Felder laufen trotzdem.
//          Mit bis entfallen die festen Pausen nach ride und leave.
//   Im Spiel stehen dazu bereit (auch nach einem Neuladen, #272): warteBis(() => bedingung, maxMs = 30000, alleMs = 100)
//          löst mit true auf, sobald die Bedingung wahr ist, oder mit false nach maxMs; warteBilder(n = 1, maxMs = 10000)
//          wartet auf n gezeichnete Bilder (Spielzeit läuft nur mit Bildern; SwiftShader braucht für eines über 1 s).
//          Feste Wartezeiten nur noch für „es passiert nichts“-Prüfungen und Einschwingzeit vor Bildern und Messungen.
//   geraet [breite, höhe]: Handy nachstellen (Touch, grober Zeiger, Handy-Kennung). Im ersten Schritt gilt es schon beim Laden
//          (dazu ein Bild 'start' vom Startbildschirm), in späteren Schritten dreht es nur das Gerät.
//   window.__probeZeiten = { ladeMs, spielMs }: ms vom Seitenaufruf bis „Frankfurt bereit“ bzw. bis das Spiel läuft (#277).
//   fenster [breite, höhe]: Desktop-Fenstergröße nachstellen (kein Touch), z. B. [1920, 1080]
import { spawn } from 'node:child_process'; import { writeFileSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { createServer } from 'node:net'; import { dirname, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const [STEPS, OUT, B = process.env.CHROME || 'chromium-browser', URL0] = process.argv.slice(2);
if (!STEPS || !OUT) { console.log('node tools/probe.mjs <proben.json> <ausgabeordner> [chrome] [url]'); process.exit(1); }
mkdirSync(OUT, { recursive: true }); const steps = JSON.parse(readFileSync(STEPS, 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = s => { const l = new Date().toTimeString().slice(0, 5) + ' ' + s; console.log(l); appendFileSync(`${OUT}/stand.txt`, l + '\n'); };
const freePort = () => new Promise(r => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const kids = []; let code = 0;
// Bekannte harmlose Meldungen von Headless-Chrome/SwiftShader/WebGL: zählen nicht als Fehler, landen nur gezählt in ergebnis.json.
const HARMLOS = [/GPU stall due to ReadPixels/i, /GL_CLOSE_PATH_NV/i, /WebGL: INVALID_ENUM: getParameter/i, /Automatic fallback to software WebGL/i,
  /WebGL: too many errors, no more errors will be reported/i, /THREE\.WebGLRenderer: .*extension not supported/i, /texImage2D: Tex(Sub)?Image.*(format|type)/i,
  /\[\.WebGL-[0-9a-fx]+\]/i, /favicon\.ico/i];
const harmlos = s => HARMLOS.some(re => re.test(s));
// Wartehilfen im Spiel (#272): Proben warten auf Ereignisse und Zustände statt auf feste Zeiten. Läuft in jedem neuen Dokument.
const HELFER = '(' + (() => {
  window.warteBis = (bed, maxMs = 30000, alleMs = 100) => new Promise(res => {
    const t0 = performance.now();
    const f = async () => { let ok = false; try { ok = !!(await bed()); } catch (e) { ok = false; }
      if (ok) res(true); else if (performance.now() - t0 >= maxMs) res(false); else setTimeout(f, alleMs); };
    f();
  });
  window.warteBilder = (n = 1, maxMs = 10000) => new Promise(res => {
    let i = 0; const to = setTimeout(() => res(false), maxMs);
    const f = () => { if (++i >= n) { clearTimeout(to); res(true); } else requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
}).toString() + ')()';
const ergebnis = { passed: [], failed: [], letzte: [], harmlos: 0 }; const verlauf = [];
const fail = (step, error, pos = null) => { if (!ergebnis.failed.length) ergebnis.letzte = verlauf.slice(-10); ergebnis.failed.push({ step, error, pos }); code = Math.max(code, 1); };
const bericht = () => { try { const e = { ...ergebnis, passed: ergebnis.passed.length, passedSteps: ergebnis.passed }; if (!e.failed.length) delete e.letzte;
  writeFileSync(`${OUT}/ergebnis.json`, JSON.stringify(e, null, 1));
  console.log(`ERGEBNIS: ${e.passed} ok, ${e.failed.length} rot${e.failed.length ? ' – ' + e.failed.slice(0, 3).map(f => `${f.step}: ${String(f.error).slice(0, 120)}`).join(' | ') : ''}`); } catch (x) { /* Bericht darf Exit-Code nicht ändern */ } };
const ende = c => { bericht(); for (const k of kids) try { k.kill(); } catch (e) { /* schon weg */ } process.exit(c); };
setTimeout(() => { log('ZEIT UM (20 min)'); fail('zeit', 'ZEIT UM (20 min)'); ende(2); }, 20 * 60 * 1000).unref();
let URL = URL0;
if (!URL) { const port = await freePort(); const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  kids.push(spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' })); URL = `http://127.0.0.1:${port}/play.html`; }
const dport = await freePort();
const ch = spawn(B, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', `--remote-debugging-port=${dport}`, `--user-data-dir=${OUT}/prof`, 'about:blank'], { stdio: 'ignore' }); kids.push(ch);
try {
  let tl = null; for (let i = 0; i < 40 && !tl; i++) { await sleep(1000); try { tl = await (await fetch(`http://127.0.0.1:${dport}/json`)).json(); } catch (e) { tl = null; } }
  if (!tl) throw new Error('Chrome nicht erreichbar');
  const ws = new WebSocket(tl.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value || a.description).join(' ')); };
  const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pend.has(i)) { pend.delete(i); r({ timeout: true }); } }, 60000); });
  const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    return r?.timeout ? 'TIMEOUT' : r?.exceptionDetails ? 'EXC ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) : r?.result?.value; };
  // warten, bis der Ausdruck wahr ist (alle 250 ms); gibt die Wartezeit in ms zurück, -1 = nach max ms nicht erfüllt
  const bis = async (x, max = 30000) => { const t0 = Date.now();
    for (;;) { if (await ev(`(async () => !!(await (${x})))()`) === true) return Date.now() - t0; if (Date.now() - t0 >= max) return -1; await sleep(250); } };
  const shot = async n => { const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); if (r?.data) writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(r.data, 'base64')); };
  const geraet = async g => { await cmd('Emulation.setDeviceMetricsOverride', { width: g[0], height: g[1], deviceScaleFactor: 2, mobile: true, screenOrientation: g[0] > g[1] ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }); };
  const G0 = steps[0] && steps[0].geraet;
  if (G0) { await geraet(G0); await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await cmd('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', platform: 'iPhone' }); }
  await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Page.addScriptToEvaluateOnNewDocument', { source: HELFER });
  const tNav = Date.now(); await cmd('Page.navigate', { url: `${URL}?r=${Date.now()}` });
  // Ladezeit (#277): bis „Frankfurt bereit“ (alle 250 ms geprüft) und bis das Spiel nach „Rein da“ läuft; steht den Proben als window.__probeZeiten bereit
  let ready = false; for (let i = 0; i < 600 && !ready; i++) { await sleep(250); ready = await ev("document.body.innerText.includes('Frankfurt bereit')") === true; }
  if (!ready) throw new Error('Stadt nach 150 s nicht geladen');
  const ladeMs = Date.now() - tNav;
  if (G0) await shot('start');
  // Start wie bisher: „Rein da“ zweimal (12 s, 5 s). Der zweite Klick löst den Start-Handler ein zweites Mal aus; ohne ihn
  // endeten in der CI alle Clip-Aufnahmen nach 0,7 s (#272, Läufe 48666592412 und 48670850569). Ursache noch offen, daher unverändert.
  for (let i = 0; i < 2; i++) { await ev("[...document.querySelectorAll('button')].find(b => /Rein da/.test(b.textContent))?.click()"); await sleep(i ? 5000 : 12000); }
  if (await ev('window.__started === true') !== true) throw new Error('Spiel nach „Rein da“ nicht gestartet');
  ergebnis.ladeMs = ladeMs; await ev(`window.__probeZeiten = { ladeMs: ${ladeMs}, spielMs: ${Date.now() - tNav} }`);
  log(`geladen: ${URL} (bereit nach ${ladeMs} ms)`);
  const pos = "(() => { const G = window.G, p = G.player.pos; return JSON.stringify({ x: Math.round(p.x), y: +p.y.toFixed(2), z: Math.round(p.z), drin: !!G.INTERIORS.inside }); })()";
  for (const s of steps) {
    if (s.geraet && s !== steps[0]) { await geraet(s.geraet); await sleep(1500); }
    if (s.fenster) { await cmd('Emulation.setDeviceMetricsOverride', { width: s.fenster[0], height: s.fenster[1], deviceScaleFactor: 1, mobile: false }); await sleep(1500); }
    if (s.x !== undefined) await ev(`(async () => { const G = window.G; G.world.hour = ${s.hour ?? 13}; if (G.INTERIORS.inside) G.INTERIORS.leave(); await G.streamInit(${s.x}, ${s.z}); const y = ${s.y ?? 'null'} ?? G.TH(${s.x}, ${s.z}); G.player.pos.set(${s.x}, y, ${s.z}); G.player.vy = 0; if (G.player.mesh) G.player.mesh.position.copy(G.player.pos); })()`);
    if (s.ride) await ev(`(() => { const I = window.G.INTERIORS, M = I.metro, to = I.ST.get(${JSON.stringify(s.ride[1])}); let f = ${JSON.stringify(s.ride[0])} ? I.ST.get(${JSON.stringify(s.ride[0])}) : null;
      if (!f) { let d = 1e12; for (const q of M.stations) { const k = Math.hypot(q.p[0] - window.G.player.pos.x, q.p[1] - window.G.player.pos.z); if (k < d && q.id !== to.id) { d = k; f = q; } } }
      const fa = window.__fahrt = { fertig: false }; Promise.resolve(I.ride(f, to)).then(() => { fa.fertig = true; }, e => { fa.fertig = true; fa.fehler = String(e); }); })()`);
    // Fahrt: auf das Ende von INTERIORS.ride() warten (vorher fest 15 s), danach kurz einschwingen
    if (s.ride && s.bis === undefined) { if (await bis('window.__fahrt && window.__fahrt.fertig', 90000) < 0) log(`${s.n}: Fahrt nach 90 s nicht fertig`); await sleep(1500); }
    if (s.leave) { await ev('window.G.INTERIORS.inside && window.G.INTERIORS.leave()'); if (s.bis === undefined) { await bis('!window.G.INTERIORS.inside', 10000); await sleep(1500); } }
    let rotBis = null;
    if (s.bis !== undefined) { const max = s.max ?? 30000, ms = await bis(s.bis, max); if (ms < 0) rotBis = `bis: ${s.bis} nach ${max} ms nicht erfüllt`; }
    await sleep(s.wait ?? (s.bis !== undefined ? 0 : 5000));
    if (s.tx !== undefined) await ev(`window.G.camYaw.v = Math.atan2(${s.tx} - window.G.player.pos.x, ${s.tz} - window.G.player.pos.z); window.G.camPitch.v = ${s.pitch ?? 0.2};`);
    const p = await ev(pos); let zeile = `${s.n}: ${p}`; let pj = null; try { pj = JSON.parse(p); } catch (x) { pj = p; }
    let rot = rotBis; if (rotBis) zeile += ` ROT (${rotBis})`;
    if (s.js) { const r = await ev(s.js); zeile += ` js=${JSON.stringify(r)}`; if (typeof r === 'string' && /^(EXC|TIMEOUT)/.test(r)) { zeile += ' ROT (Ausnahme)'; rot = rot ? `${rot}; ${r}` : r; } }
    if (s.expect) { const ok = await ev(`!!(${s.expect})`) === true; zeile += ok ? ' OK' : ` ROT (${s.expect})`; if (!ok) rot = rot ? `${rot}; expect: ${s.expect}` : `expect: ${s.expect}`; }
    if (s.shot !== false) await shot(s.n);
    log(zeile);
    if (rot) fail(s.n, rot, pj); else ergebnis.passed.push(s.n);
    verlauf.push(zeile);
  }
  const alle = [...new Set(errs)]; const e = alle.filter(x => !harmlos(String(x))); ergebnis.harmlos = alle.length - e.length;
  writeFileSync(`${OUT}/fehler.txt`, e.join('\n')); for (const x of e) fail('konsole', String(x).slice(0, 500));
  log(e.length ? `FEHLER (${e.length}):\n${e.slice(0, 10).join('\n')}` : 'keine Fehler'); ws.close();
} catch (e) { log('ABBRUCH: ' + e.message); fail('abbruch', e.message); }
ende(code);
