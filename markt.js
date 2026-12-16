// Wochenmarkt spielbar (#317, André 14.12.2026): an den Ständen des Vorzeigeviertels (viertel_markt.js) mit F einkaufen,
// am Obststand drei Minuten aushelfen (Wechselgeld herausgeben) und die Aufgabe „Sieben Kräuter“ (Grüne Soße) lösen.
// Die Stände kommen aus viertel_markt.js (group.userData.staende, erst nach dem letzten Bauschritt). Ohne Vorzeigeviertel
// (Grafikstufe unter Hoch, Sparmodus) stehen keine Stände; dann gibt es hier nichts zu tun, die Café-Terrasse aus sitzen.js bleibt.
// Markt wie im Bild 7 bis 18 Uhr. Preise wie auf den Schildern am Stand. Nur HTML, keine Figuren (Budget des Viertels).
// Die Kräuter der Frankfurter Grünen Soße sind die sieben üblichen; welcher Stand welches Kraut hat, legt die Reihenfolge der Stände fest.

/** @param {import('./types').Ctx} X */
export function initMarkt(X) {
  const A = /** @type {any} */ (X);
  const { player, showMsg, keys } = A;
  const REICH = 2.0, VOR = 1.9, AUF = 7, ZU = 18, JOB_DAUER = 180, KUNDE_GEDULD = 25;
  /** Ware: Name, Preis (wie auf dem Schild), Leben */
  /** @type {Record<string, [string, number, number][]>} */
  const WAREN = {
    obst: [['Äpfel Boskoop, 1 kg', 2.8, 8], ['Orangen, 1 kg', 3.2, 8], ['Birnen, 1 kg', 3.5, 8], ['Trauben, 1 kg', 4.9, 8]],
    gemuese: [['Tomaten, 1 kg', 4.5, 6], ['Möhren, 1 kg', 1.8, 5], ['Salat', 1.2, 4], ['Kürbis, 1 kg', 1.9, 6]],
    kaese: [['Handkäs mit Musik', 2, 10], ['Bergkäse, 100 g', 2.1, 8]],
    brot: [['Bauernbrot', 4.2, 15]],
    wurst: [['Bratwurst', 4, 20]],
    wein: [['Riesling, Schoppen', 3.5, 0]],
    kraeuter: [['Kräuter für Grüne Soße', 3, 0]],
    blumen: [['Strauß Freiland-Rosen', 5, 0], ['Tulpen, 10 Stück', 6.5, 0]],
    apfelwein: [['Bembel', 14, 0]],
  };
  const NAME = { obst: 'Obststand', gemuese: 'Gemüsestand', kaese: 'Käsestand', brot: 'Brotstand', wurst: 'Wurststand', wein: 'Weinstand', kraeuter: 'Kräuterstand', blumen: 'Blumenstand', apfelwein: 'Apfelweinstand' };
  const KRAEUTER = ['Borretsch', 'Kerbel', 'Kresse', 'Petersilie', 'Pimpinelle', 'Sauerampfer', 'Schnittlauch'], KRAUT_PREIS = 0.6, KRAUT_LOHN = 15;
  const W = /** @type {any} */ (window), LEER = [];
  const cent = v => Math.round(v * 100) / 100, eur = v => cent(v).toFixed(2).replace('.', ',') + ' €';
  const stats = { gekauft: 0, ausgegeben: 0, kunden: 0, richtig: 0, falsch: 0, schichten: 0, kraeuter: 0, sossen: 0 };
  let quelle = null, lesT = 0, seitT = 0, staende = [], offen = null, ui = null, wasLocked = false, job = null;
  let soss = null; try { soss = JSON.parse(localStorage.getItem('marktKraeuter') || 'null'); } catch (e) { soss = null; }
  const sossSichern = () => { try { localStorage.setItem('marktKraeuter', JSON.stringify(soss)); } catch (e) { /* privat */ } };

  const stunde = () => (A.world && Number.isFinite(A.world.hour) ? A.world.hour : 12);
  const marktZeit = () => stunde() >= AUF && stunde() < ZU;
  const blocked = () => player.car || player.dead || (player.wanted || 0) > 0 || (A.creative && A.creative.on) || (A.shopOpen && !offen) || (W.SITZEN && W.SITZEN.sitzt);
  /** Stände aus dem Vorzeigeviertel: Kundenpunkt VOR m vor der Front, Kraut je Stand reihum */
  function lesen() {
    const g = A.marktGruppe, L = (g && g.parent && g.userData.staende) || LEER; // kein getObjectByName: die Szene hat Tausende Objekte
    if (L === quelle) return; quelle = L;
    staende = L.map((s, i) => ({ art: s.art, name: NAME[s.art] || 'Marktstand', x: s.x + s.nx * VOR, z: s.z + s.nz * VOR, sx: s.x, sz: s.z, i, kraut: [] }));
    KRAEUTER.forEach((k, i) => { if (staende.length) staende[i % staende.length].kraut.push(k); });
    if (!staende.length && offen) schliessen('abgebaut');
  }
  function naechster(r = REICH) {
    if (!marktZeit()) return null; let best = null, bd = r * r;
    for (const s of staende) { const d = (s.x - player.pos.x) ** 2 + (s.z - player.pos.z) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  // ---------- Anzeige (klickbar, Tasten 1 bis 9, F oder Esc schließt) ----------
  function buildUi() {
    const st = document.createElement('style'); st.textContent = `#markt{position:fixed;left:50%;bottom:12vh;transform:translateX(-50%);display:none;z-index:41;font-family:system-ui,sans-serif;background:#16181de8;color:#eee;border:1px solid #444;border-radius:12px;padding:12px 14px;width:min(460px,94vw);max-height:70vh;overflow:auto}
#markt h3{margin:0 0 4px;font-size:18px}#markt .sub{color:#aaa;font-size:13px;margin-bottom:8px}#markt button{display:flex;width:100%;justify-content:space-between;gap:10px;background:#2a2d35;color:#eee;border:1px solid #444;border-radius:8px;padding:8px 10px;margin:4px 0;font:14px system-ui;cursor:pointer;text-align:left}
#markt button b{color:#ffd84a;white-space:nowrap}#markt button.no{opacity:.45}#markt .gross{font-size:22px;margin:6px 0}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'markt';
    for (const ev of ['mousedown', 'pointerdown', 'touchstart', 'touchend', 'click', 'wheel']) el.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('click', e => { const b = /** @type {any} */ (e.target).closest('button'); if (b) waehle(+b.dataset.i); });
    document.body.appendChild(el); return el;
  }
  const knopf = (i, t, p, no) => `<button data-i="${i}"${no ? ' class="no"' : ''}><span>${i + 1} · ${t}</span>${p ? `<b>${p}</b>` : ''}</button>`;
  /** Zeilen des offenen Stands: [Text, Preisanzeige, Aktion, gesperrt] */
  function zeilen(s) {
    /** @type {any[]} */ const z = [];
    for (const [n, p, hp] of WAREN[s.art] || []) z.push([n + (hp ? ` (+${hp} Leben)` : ''), eur(p), () => kaufen(n, p, hp), (player.money || 0) < p]);
    if (soss && !soss.fertig) for (const k of s.kraut) if (!soss.hat.includes(k)) z.push([`${k} für die Grüne Soße`, eur(KRAUT_PREIS), () => krautKaufen(k), (player.money || 0) < KRAUT_PREIS]);
    if (s.art === 'kraeuter' && (!soss || soss.fertig)) z.push(['Aufgabe: Sieben Kräuter sammeln', '', () => sossStarten(), false]);
    if (s.art === 'obst' && !job) z.push([`Am Stand aushelfen (${JOB_DAUER / 60} Minuten, Wechselgeld)`, '', () => jobStarten(s), false]);
    z.push(['Fertig', '', () => schliessen(), false]);
    return z;
  }
  function zeigen() {
    if (!offen) return; ui = ui || buildUi();
    if (job) {
      const k = job.kunde, rest = Math.max(0, Math.ceil(job.rest));
      ui.innerHTML = `<h3>Am Stand aushelfen</h3><div class="sub">Noch ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')} · ${job.richtig} richtig, ${job.falsch} falsch · Trinkgeld ${eur(job.trinkgeld)}</div>` +
        (k ? `<div class="gross">${k.ware}: ${eur(k.betrag)}</div><div class="sub">Die Kundin zahlt mit ${eur(k.gibt)}. Wie viel Wechselgeld?</div>` + k.wahl.map((w, i) => knopf(i, eur(w), '', false)).join('') : '') +
        knopf(3, 'Schicht beenden', '', false);
    } else {
      const z = zeilen(offen);
      ui.innerHTML = `<h3>${offen.name}</h3><div class="sub">Du hast ${eur(player.money || 0)}${soss && !soss.fertig ? ` · Kräuter ${soss.hat.length} von 7` : ''}</div>` + z.map(([t, p, , no], i) => knopf(i, t, p, no)).join('');
    }
    ui.style.display = 'block';
  }
  function oeffnen(s) {
    if (!s || offen || blocked()) return false;
    offen = s; seitT = performance.now(); A.shopOpen = true; W.__noAutoMenu = true; wasLocked = !!document.pointerLockElement; if (wasLocked) try { document.exitPointerLock(); } catch (e) { /* ohne Maussperre */ }
    for (const k in keys) keys[k] = false;
    zeigen(); return true;
  }
  function schliessen(grund = 'knopf') {
    if (!offen) return false; stats.zu = grund;
    if (job) jobEnde();
    offen = null; A.shopOpen = false; W.__noAutoMenu = false; if (ui) ui.style.display = 'none';
    if (wasLocked) { wasLocked = false; try { A.renderer.domElement.requestPointerLock(); } catch (e) { /* ohne Maussperre */ } }
    return true;
  }
  function waehle(i) {
    if (!offen) return false;
    if (job) { if (i === 3) { schliessen('feierabend'); return true; } return antworten(i); } // schliessen beendet die Schicht; die Karte „Feierabend“ bleibt frei
    const z = zeilen(offen)[i]; if (!z) return false;
    if (z[3]) { showMsg('ZU WENIG GELD', 1200); return false; }
    z[2](); if (offen) zeigen(); return true;
  }
  const zahlen = p => { if ((player.money || 0) < p) { showMsg('ZU WENIG GELD', 1200); return false; } player.money = cent(player.money - p); stats.ausgegeben = cent(stats.ausgegeben + p); return true; };

  // ---------- Einkaufen ----------
  function kaufen(n, p, hp) {
    if (!zahlen(p)) return false;
    stats.gekauft++; if (hp) player.hp = Math.min(100, (player.hp || 0) + hp);
    if (A.emit) A.emit('bought', player.pos, { id: 'markt', price: p });
    showMsg(`${n.toUpperCase()} · ${eur(p)}`, 1400); return true;
  }

  // ---------- Aufgabe „Sieben Kräuter“ ----------
  function sossStarten() {
    if (staende.length < 2) { showMsg('ZU WENIG STÄNDE HEUTE', 1400); return false; }
    soss = { hat: [], fertig: false }; sossSichern();
    if (A.card) A.card('SIEBEN KRÄUTER', 'Borretsch, Kerbel, Kresse, Petersilie, Pimpinelle, Sauerampfer, Schnittlauch: jedes Kraut gibt es an einem anderen Stand.');
    else showMsg('SIEBEN KRÄUTER: AN DEN STÄNDEN SUCHEN', 2200);
    return true;
  }
  function krautKaufen(k) {
    if (!soss || soss.fertig || soss.hat.includes(k) || !offen || !offen.kraut.includes(k)) return false;
    if (!zahlen(KRAUT_PREIS)) return false;
    soss.hat.push(k); stats.kraeuter++;
    if (soss.hat.length >= KRAEUTER.length) {
      soss.fertig = true; stats.sossen++; player.money = cent((player.money || 0) + KRAUT_LOHN);
      if (A.PROGRESS_GAIN) A.PROGRESS_GAIN(40, 'Grüne Soße');
      if (A.card) A.card('GRÜNE SOSSE', `Alle sieben Kräuter beisammen. Die Kräuterfrau zahlt ${eur(KRAUT_LOHN)} für die Mühe.`); else showMsg('GRÜNE SOSSE KOMPLETT', 2200);
    } else showMsg(`${k.toUpperCase()} · ${soss.hat.length} VON 7`, 1400);
    sossSichern(); return true;
  }

  // ---------- Nebenjob „Am Stand aushelfen“: Kunden bedienen, Wechselgeld wählen; Zeit in Spielzeit ----------
  const SCHEINE = [5, 10, 20, 50];
  function neuerKunde() {
    const L = WAREN.obst, [ware, preis] = L[Math.floor(Math.random() * L.length)], kg = 1 + Math.floor(Math.random() * 3), betrag = cent(preis * kg);
    const gibt = SCHEINE.find(s => s > betrag) || 100, richtig = cent(gibt - betrag);
    const falsch = [cent(richtig + (Math.random() < 0.5 ? 1 : 0.5)), cent(Math.max(0, richtig - (Math.random() < 0.5 ? 1 : 0.1)))].filter(v => v !== richtig);
    while (falsch.length < 2) falsch.push(cent(richtig + 2 + falsch.length));
    const wahl = [richtig, falsch[0], falsch[1]].sort((a, b) => a - b);
    job.kunde = { ware: `${kg} kg ${ware.split(',')[0]}`, betrag, gibt, richtig, wahl, warte: 0 };
  }
  function jobStarten(s) {
    if (job || blocked() && !offen) return false;
    job = { stand: s, rest: JOB_DAUER, richtig: 0, falsch: 0, trinkgeld: 0, kunde: null }; stats.schichten++;
    neuerKunde(); if (!offen) oeffnen(s); zeigen(); return true;
  }
  function antworten(i) {
    if (!job || !job.kunde || !(i in job.kunde.wahl)) return false;
    const k = job.kunde, ok = k.wahl[i] === k.richtig; stats.kunden++;
    if (ok) { job.richtig++; stats.richtig++; job.trinkgeld = cent(job.trinkgeld + 0.5); showMsg('STIMMT · DANKE!', 900); }
    else { job.falsch++; stats.falsch++; showMsg(`FALSCH · RICHTIG WAR ${eur(k.richtig)}`, 1400); }
    neuerKunde(); zeigen(); return ok;
  }
  function jobEnde() {
    if (!job) return; const j = job; job = null;
    const lohn = cent(Math.max(0, j.richtig * 1.5 - j.falsch * 1) + j.trinkgeld);
    if (j.richtig + j.falsch > 0) { player.money = cent((player.money || 0) + lohn); if (A.PROGRESS_GAIN && j.richtig) A.PROGRESS_GAIN(5 * j.richtig, 'Am Stand aushelfen'); if (A.emit) A.emit('schicht', player.pos, { job: 'markt', n: j.richtig }); }
    stats.lohn = lohn;
    if (A.card) A.card('FEIERABEND AM STAND', `${j.richtig} Kunden richtig, ${j.falsch} falsch. Lohn und Trinkgeld: ${eur(lohn)}.`); else showMsg(`FEIERABEND · ${eur(lohn)}`, 2000);
  }

  // ---------- Tasten und F ----------
  A.fHooks = A.fHooks || [];
  A.fHooks.push(() => { if (offen || blocked()) return null; const s = naechster(); return s ? { label: `F · ${s.name}: einkaufen`, act: () => oeffnen(s) } : null; });
  addEventListener('keydown', e => {
    if (!offen || e.repeat || e.code === 'KeyF' && performance.now() - seitT < 300) return; // dasselbe F, das geöffnet hat, kommt danach hier an (Hörer am window in Anmeldereihenfolge, wie sitzen.js)
    const d = /^Digit([1-9])$/.exec(e.code);
    if (d) waehle(+d[1] - 1); else if (e.code === 'Escape' || e.code === 'KeyF') schliessen(e.code); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  /** je Bild aus game.js update() */
  A.markt = dt => {
    lesT -= dt; if (lesT <= 0) { lesT = 1; lesen(); }
    if (!offen) return;
    const weg = Math.hypot(player.pos.x - offen.x, player.pos.z - offen.z) > REICH * 2;
    if (weg || player.dead || player.car || (player.wanted || 0) > 0 || !marktZeit() && !job) { schliessen(weg ? 'weg' : player.dead ? 'tot' : player.car ? 'auto' : player.wanted > 0 ? 'fahndung' : 'zeit'); return; }
    if (job) {
      job.rest -= dt; if (job.kunde) { job.kunde.warte += dt; if (job.kunde.warte > KUNDE_GEDULD) { job.falsch++; stats.falsch++; showMsg('DIE KUNDIN GEHT WEITER', 1200); neuerKunde(); } }
      if (job.rest <= 0) { schliessen('feierabend'); return; }
      job.zeigT = (job.zeigT || 0) - dt; if (job.zeigT <= 0) { job.zeigT = 1; zeigen(); }
    }
  };

  /** @type {any} */ const api = { naechster, oeffnen, schliessen, waehle, antworten, stats, KRAEUTER,
    get staende() { return staende.map(s => ({ art: s.art, x: s.x, z: s.z, kraut: s.kraut.slice() })); }, get offen() { return offen ? offen.art : null; },
    get job() { return job ? { rest: job.rest, richtig: job.richtig, falsch: job.falsch, kunde: job.kunde && { betrag: job.kunde.betrag, gibt: job.kunde.gibt, richtig: job.kunde.richtig, wahl: job.kunde.wahl.slice() } } : null; },
    set jobRest(v) { if (job) job.rest = v; }, get soss() { return soss ? { hat: soss.hat.slice(), fertig: soss.fertig } : null; }, marktZeit };
  W.MARKT = api;
  return api;
}
