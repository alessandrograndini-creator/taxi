'use strict';
const {PAG, STORE, p2, iso, ora, data, piu, eur, cent, somma, vivi, attiva, fisseMesi} = Core;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MESI = 'Gennaio Febbraio Marzo Aprile Maggio Giugno Luglio Agosto Settembre Ottobre Novembre Dicembre'.split(' ');
const GIO = 'Lun Mar Mer Gio Ven Sab Dom'.split(' '), COL = PAG.map((_, i) => `--c${i + 1}`);
const CAT = ['Carburante', 'Tagliando', 'Manutenzione auto', 'Lavaggio', 'Commissioni POS', 'Pedaggi', 'Assicurazione', 'Bollo', 'Revisione', 'Tassametro', 'Canone radiotaxi', 'Mutuo licenza', 'Rata auto', 'INPS e INAIL', 'Tasse', 'Altro'];
const ORIG = ['Rimborso', 'Regalo', 'Vendita usato', 'Prelievo personale', 'Altro lavoro', 'Altro'];
const SCAD = ['Bollo', 'Revisione', 'Assicurazione', 'INPS e INAIL', 'Tassametro'];
// Prelievo automatico trimestrale: 16 febbraio, maggio, agosto, novembre. Avanza da solo dopo ogni data.
const TRIM = {'INPS e INAIL': '2027-02-16'};
const TAB = ['Oggi', 'Turno', 'Spese', 'Analisi', 'Archivio'];
const oggi = () => iso(new Date()), dIt = s => s.split('-').reverse().join('/'), mIt = ym => `${MESI[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const opz = (l, v) => l.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');

/* Archivio sul dispositivo (IndexedDB) */
let db; const R = {};
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const apri = () => new Promise((ok, no) => { const r = indexedDB.open('taxi', 1); r.onupgradeneeded = () => [...STORE, 'foto'].forEach(s => r.result.createObjectStore(s, {keyPath: 'id'})); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const scrivi = m => new Promise((ok, no) => { const t = db.transaction(Object.keys(m), 'readwrite'); for (const s in m) for (const x of m[s]) t.objectStore(s).put(x); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
async function carica() { for (const s of STORE) R[s] = new Map((await req(db.transaction(s).objectStore(s).getAll())).map(x => [x.id, x])); }
async function salva(s, x) { x = {...x, upd: Date.now()}; await scrivi({[s]: [x]}); R[s].set(x.id, x); localStorage.modificato = Date.now(); return x; }
const L = s => vivi([...R[s].values()]);
const conf = (k, v) => R.conf.get(k)?.v ?? v;
const goal = () => conf('goal', 20000), ferie = () => conf('ferie', 100);

const S = {tab: 'Oggi', buf: '', day: oggi(), visto: oggi(), sez: 'Spese', vista: 'Anno', anno: oggi().slice(0, 4), mese: oggi().slice(0, 7), fm: oggi().slice(0, 7), da: oggi().slice(0, 7) + '-01', a: oggi(), pag: 'Tutti'};

function toast(t, undo) { const o = $('#toast'); o.textContent = ''; const s = document.createElement('span'); s.textContent = t; o.append(s); if (undo) { const b = document.createElement('button'); b.textContent = 'Annulla'; b.onclick = async e => { e.stopPropagation(); o.style.display = 'none'; await undo(); draw(); }; o.append(b); } o.style.display = 'flex'; clearTimeout(toast.t); toast.t = setTimeout(() => o.style.display = 'none', 4500); }

/* Tagliando */
const kmf = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.') + ' km';
const kmn = v => { v = v.trim().replace(/[.\s]/g, ''); return v === '' ? 0 : /^\d{1,7}$/.test(v) ? +v : NaN; };
const tagl = () => Core.tagliando({turni: L('turni'), spese: L('spese'), ultimo: conf('tag:ultimo', 0), ogni: conf('tag:ogni', 15000), avviso: conf('tag:avviso', 1500), programmato: conf('tag:prog', 0)});
const tagTesto = g => g.mancano > 0 ? `mancano ${kmf(g.mancano)}` : g.mancano === 0 ? 'da fare ora' : `superato di ${kmf(-g.mancano)}`;
function avvisoTagliando() { const g = tagl(), o = $('#avv'); o.hidden = !g?.mostra; o.innerHTML = g?.mostra ? `<span><b>⚠ Tagliando: ${tagTesto(g)}</b><br>Previsto a ${kmf(g.pross)}. Prenotalo.</span><button id="prog">Programmato</button>` : ''; }

// Totale e numero di corse per metodo. I quattro dei pulsanti ci sono sempre, gli altri solo se usati.
const riepilogo = l => l.length ? `<div class="met">${PAG.map((p, i) => { const c = l.filter(x => x.p === p); return i < 4 || c.length ? `<div${c.length ? '' : ' class="mut"'}><span><i style="background:var(${COL[i]})"></i>${p}</span><b>${eur(somma(c))}</b><small>${c.length} ${c.length === 1 ? 'corsa' : 'corse'}</small></div>` : ''; }).join('')}</div>` : '';

/* Schermate */
const rigaCorsa = (c, g) => `<button class="row" data-edit="corse:${esc(c.id)}"><span>${g ? dIt(c.d) + ' ' : ''}${c.t || (g ? '' : 'Senza ora')} <span class="mut">${c.p}</span></span><b>${eur(c.a)}</b></button>`;
const ordina = l => l.sort((a, b) => (b.d + (b.t || '')).localeCompare(a.d + (a.t || '')) || b.upd - a.upd);
const scad = n => { const v = conf('scad:' + n, TRIM[n] || ''); return v && TRIM[n] ? Core.prossima(v, 3, oggi()) : v; };
// Spesa fissa non mensile con questo nome: la sua data sostituisce la scadenza in Impostazioni.
const periodica = n => L('fisse').find(f => f.nome === n && f.ogni > 1 && Core.pagamento(f, oggi()));
function avvisi() {
  const o = [], h = oggi();
  for (const f of L('fisse')) { const v = f.ogni > 1 && Core.pagamento(f, h); if (v && v <= piu(h, 30)) o.push(`<button class="note" data-t="Spese">${esc(f.nome)}: ${eur(f.a)} da pagare ${v === h ? 'oggi' : 'il ' + dIt(v)}</button>`); }
  for (const n of SCAD) { if (periodica(n)) continue; const v = scad(n); if (v && v <= piu(h, 30) && TRIM[n]) { const f = somma(L('fisse').filter(x => x.nome === n && attiva(x, h.slice(0, 7)))) * 3; o.push(`<button class="note" data-t="Impostazioni">Prelievo ${n} ${v === h ? 'oggi' : 'il ' + dIt(v)}${f ? `. Tieni sul conto circa ${eur(f, 0)}` : ''}</button>`); }
    else if (v && v <= piu(h, 30)) o.push(`<button class="note" data-t="Impostazioni">${v < h ? 'Scaduto' : 'In scadenza'}: ${n}, ${dIt(v)}</button>`); }
  const m = +localStorage.modificato || 0, c = +localStorage.copia || 0;
  if (R.corse.size && m > c && Date.now() - c > 7 * 864e5) o.push(`<button class="note" data-t="Archivio">${c ? `Ultima copia: ${dIt(iso(new Date(c)))}` : 'Nessuna copia di sicurezza'}. Salvala ora.</button>`);
  return o.join('');
}
const giorno = () => `<div class="day"><button class="sec" data-sp="-1" aria-label="Giorno prima">‹</button><input type="date" id="gg" value="${S.day}" max="${oggi()}" aria-label="Giorno"><button class="sec" data-sp="1" aria-label="Giorno dopo" ${S.day >= oggi() ? 'disabled' : ''}>›</button></div>`;
const V = {
  Oggi() {
    const l = ordina(L('corse').filter(c => c.d === S.day)), t = somma(l), g = goal(), T = turnoDi(S.day), k = T && calc(T);
    return `<div class="col">${avvisi()}${giorno()}<p class="mut">Incasso ${S.day === oggi() ? 'di oggi' : 'del ' + dIt(S.day)}</p><div class="big">${eur(t)}</div><div class="bar"><i style="width:${Math.min(100, g ? t / g * 100 : 0)}%"></i></div><p class="mut">${l.length} corse. ${t >= g ? 'Obiettivo raggiunto' : `Mancano ${eur(g - t)} a ${eur(g, 0)}`}</p>${riepilogo(l)}
<button class="row" data-t="Turno"><span>Turno ${T ? esc(T.nome) : ''}</span><b>${T ? `${T.ini} - ${k.fine || '…'}` : 'Scegli'}</b></button>
<div class="amt" id="amt">${S.buf || '0'} €</div><div class="pay">${PAG.slice(0, 4).map(p => `<button data-pay="${p}">${p}</button>`).join('')}</div><div class="keys">${[...'123456789,0⌫'].map(x => `<button data-k="${x}" ${x === '⌫' ? 'aria-label="Cancella"' : ''}>${x}</button>`).join('')}</div>
<h2>Corse</h2><p class="mut">Tocca una corsa per correggerla o eliminarla.</p>${l.map(c => rigaCorsa(c)).join('') || '<p class="mut">Nessuna corsa in questo giorno.</p>'}</div>`;
  },
  Turno() {
    const T = turnoDi(S.day), tipi = L('tipi').sort((a, b) => a.nome.localeCompare(b.nome, 'it', {numeric: true})), k = T && calc(T);
    const usati = L('turni').sort((a, b) => b.d.localeCompare(a.d)), ult = usati.filter(x => x.d < S.day).slice(0, 14);
    const pref = tipi.filter(x => rapidi().includes(x.id) || (T && T.nome === x.nome));
    const gr = {}; for (const x of tipi) (gr[/^[A-D]\d+$/.test(x.nome) ? {A: 'A: continuativi', B: 'B: pausa 1 ora', C: 'C: pausa 3 ore', D: 'D: pausa 4 ore o più'}[x.nome[0]] : 'Altri'] ??= []).push(x);
    return `<div class="col">${giorno()}<h2>Turno del giorno</h2><div class="chips">${pref.map(x => { const si = !!T && T.nome === x.nome; return `<span class="chip"><button data-tipo="${esc(x.id)}" aria-pressed="${si}"><b>${esc(x.nome)}</b>${x.ini} - ${x.fin}</button>${si ? '' : `<button class="via" data-via="${esc(x.id)}" aria-label="Togli ${esc(x.nome)}">×</button>`}</span>`; }).join('')}</div>
<label>Tutti i turni<select id="tt"><option value="">Scegli un altro turno</option>${Object.keys(gr).sort().map(g => `<optgroup label="${g}">${gr[g].map(x => `<option value="${esc(x.id)}">${esc(x.nome)}, ${orario(x)}</option>`).join('')}</optgroup>`).join('')}</select></label>
${T ? `<div class="kpi"><div><span class="mut">Inizio ufficiale</span><strong>${T.ini}</strong></div><div><span class="mut">Ultima corsa</span><strong>${k.fine || 'Nessuna'}</strong></div><div><span class="mut">Ore effettive</span><strong>${ore(k.ore)}</strong></div><div><span class="mut">Fine ufficiale</span><strong>${T.fin}</strong></div><div><span class="mut">Incasso all'ora</span><strong>${k.ore ? eur(k.inc / k.ore) : 'n.d.'}</strong></div><div><span class="mut">Incasso al km</span><strong>${k.km ? eur(k.inc / k.km) : 'n.d.'}</strong></div></div>${T.p1 ? `<p class="mut">Pausa ufficiale ${T.p1} - ${T.p2}, non contata nelle ore.</p>` : ''}${k.senza ? `<p class="mut">${k.senza} corse senza ora: non contano per la fine del turno.</p>` : ''}
<h2>Km (facoltativi)</h2><div class="two"><label>Inizio<input id="km0" inputmode="numeric" value="${T.km0 || ''}"></label><label>Fine<input id="km1" inputmode="numeric" value="${T.km1 || ''}"></label></div><button class="main" id="kmok">Salva km</button>${rigaTag()}<button class="sec wide" id="noturno">Togli il turno da questo giorno</button>` : '<p class="mut" style="margin-top:12px">L\'inizio è quello ufficiale, la fine è l\'ora dell\'ultima corsa.</p>'}
<h2>Turni precedenti</h2>${ult.map(x => { const q = calc(x); return `<button class="row" data-vai="${x.d}"><span>${dIt(x.d)} <span class="mut">${esc(x.nome)}, ${x.ini} - ${q.fine || '…'}</span></span><b>${ore(q.ore)}</b></button>`; }).join('') || '<p class="mut">Ancora nessuno.</p>'}
<h2>Modifica gli orari ufficiali</h2><p class="mut">Un nuovo orario vale per i giorni scelti da ora in poi. I giorni passati restano com'erano.</p><button class="sec wide" data-edit="tipi:">Aggiungi turno</button><details><summary>Elenco completo (${tipi.length})</summary>${tipi.map(x => `<button class="row" data-edit="tipi:${esc(x.id)}"><span>${esc(x.nome)}</span><span class="mut">${orario(x)}</span></button>`).join('')}</details></div>`;
  },
  Spese() {
    const sp = S.sez === 'Spese', l = ordina(L(sp ? 'spese' : 'altre')).slice(0, 40), ym = oggi().slice(0, 7), f = L('fisse').filter(x => !x.fino || x.fino >= ym).sort((a, b) => a.nome.localeCompare(b.nome) || a.da.localeCompare(b.da)), ora = f.filter(x => attiva(x, ym));
    return `<div class="col"><div class="seg">${['Spese', 'Altre entrate'].map(x => `<button data-sez="${x}" aria-pressed="${x === S.sez}">${x}</button>`).join('')}</div>${sp ? '' : '<p class="mut">Soldi che non vengono dal taxi. Restano fuori da corrispettivi e medie. Gli incassi delle corse vanno in Oggi.</p>'}<button class="main" data-edit="${sp ? 'spese' : 'altre'}:">${sp ? 'Nuova spesa' : 'Nuova entrata'}</button><h2>Ultime registrazioni</h2>${l.map(x => rigaMov(x, sp)).join('') || '<p class="mut">Ancora nessuna.</p>'}${sp ? `<h2>Spese fisse</h2><p class="mut">Contate in automatico per intero nel mese in cui le paghi. Tocca una voce per cambiare importo e cadenza.</p>${f.map(x => { const o = x.ogni || 1, pg = o > 1 && Core.pagamento(x, oggi()); return `<button class="row" data-edit="fisse:${esc(x.id)}"><span>${esc(x.nome)}<br><span class="mut">${Core.CADENZE[o]}${pg ? `, prossimo ${dIt(pg)}` : ''}${o === 1 && x.da > ym ? `, da ${mIt(x.da)}` : ''}${x.fino ? `, fino a ${mIt(x.fino)}` : ''}</span></span><b>${eur(x.a)}</b></button>`; }).join('')}<div class="row"><span>Da pagare questo mese</span><b>${eur(fisseMesi(f, [ym]))}</b></div><div class="row"><b>Media al mese</b><b>${eur(somma(ora, Core.quota))}</b></div><button class="sec wide" data-edit="fisse:">Aggiungi spesa fissa</button>` : ''}</div>`;
  },
  Analisi() {
    const seg = `<div class="seg">${['Mese', 'Anno', 'Confronto'].map(v => `<button data-v="${v}" aria-pressed="${S.vista === v}">${v}</button>`).join('')}</div>`;
    const C = L('corse'); if (!C.length) return seg + '<p class="mut">Nessuna corsa da analizzare.</p>';
    const ys = [...new Set(C.map(c => c.d.slice(0, 4)))].sort(), g = goal();
    if (S.vista === 'Confronto') {
      const md = oggi().slice(5), q = ys.map(y => { const l = C.filter(c => c.d.startsWith(y)), n = new Set(l.map(c => c.d)).size, t = somma(l); return {y, t, n, m: t / n, alla: somma(l.filter(c => c.d.slice(5) <= md)), ct: somma(l.filter(c => c.p === 'Contanti')) / t}; });
      return seg + `<div class="grid"><section><h2>Incasso per anno</h2>${barre(q.map(x => [x.y, x.t]))}</section><section><h2>Media per giorno lavorato</h2>${barre(q.map(x => [x.y, x.m]), g)}</section></div><h2>Tabella</h2><table class="tab"><tr><th>Anno</th><th>Incasso</th><th>Fino al ${md.slice(3)}/${md.slice(0, 2)}</th><th>Giorni</th><th>Contanti</th></tr>${q.map(x => `<tr><td>${x.y}</td><td>${eur(x.t, 0)}</td><td>${eur(x.alla, 0)}</td><td>${x.n}</td><td>${Math.round(x.ct * 100)}%</td></tr>`).join('')}</table>`;
    }
    const an = S.vista === 'Anno', per = an ? S.anno : S.mese, l = C.filter(c => c.d.startsWith(per)), G = Core.perGiorno(l), gg = Object.keys(G), t = somma(l), n = gg.length, ym = oggi().slice(0, 7);
    const mesi = (an ? MESI.map((_, i) => `${per}-${p2(i + 1)}`) : [per]).filter(m => m <= ym), sp = L('spese').filter(x => x.d.startsWith(per)), fx = fisseMesi(L('fisse'), mesi), sv = somma(sp);
    const tu = L('turni').filter(x => x.d.startsWith(per)).map(calc), to = tu.filter(x => x.ore), tk = tu.filter(x => x.km), ho = somma(to, x => x.ore), kk = somma(tk, x => x.km);
    const K = (a, b) => `<div><span class="mut">${a}</span><strong>${b}</strong></div>`;
    const sel = an ? `<label style="margin:0 0 16px">Anno<select id="an">${opz([...new Set([...ys, S.anno])].sort().reverse(), S.anno)}</select></label>` : `<label style="margin:0 0 16px">Mese<input type="month" id="me" value="${S.mese}"></label>`;
    let prev = '';
    if (an && per === ym.slice(0, 4) && n) { const rest = Math.round((data(per + '-12-31') - data(oggi())) / 864e5), r = Math.min(rest, Math.max(0, 365 - ferie() - n)); prev = K('Previsione annuale', eur(t + t / n * r, 0)); }
    const lab = an ? MESI.map(m => m.slice(0, 3)) : Array.from({length: Core.giorniMese(per)}, (_, i) => String(i + 1)), ser = PAG.map(() => lab.map(() => 0));
    for (const c of l) ser[PAG.indexOf(c.p)][an ? +c.d.slice(5, 7) - 1 : +c.d.slice(8) - 1] += c.a;
    const us = PAG.map((p, i) => [p, somma(ser[i], x => x), i]).filter(x => x[1]);
    const w = GIO.map(() => [0, 0]); for (const d of gg) { const i = (data(d).getDay() + 6) % 7; w[i][0] += G[d]; w[i][1]++; }
    const hh = {}; for (const c of l) if (c.t) hh[c.t.slice(0, 2)] = (hh[c.t.slice(0, 2)] || 0) + c.a;
    return `${seg}<div class="col">${sel}</div><p class="mut">Incasso ${an ? per : mIt(per)}</p><div class="big">${eur(t)}</div><div class="kpi">${K('Giorni lavorati', n)}${K('Media al giorno', n ? eur(t / n, 0) : 'n.d.')}${K('Corse', l.length)}${K('Media a corsa', l.length ? eur(t / l.length) : 'n.d.')}${K('Spese registrate', eur(sv, 0))}${fx ? K('Spese fisse', eur(fx, 0)) : ''}${K(fx ? 'Netto stimato' : 'Meno spese registrate', eur(t - sv - fx, 0))}${prev}${ho ? K('Incasso all\'ora', eur(somma(to, x => x.inc) / ho)) + K('Ore effettive', ore(ho)) : ''}${kk ? K('Incasso al km', eur(somma(tk, x => x.inc) / kk)) : ''}</div>
<div class="grid"><section><h2>Incasso per ${an ? 'mese' : 'giorno'}</h2>${colonne(lab, ser)}<div class="leg">${us.map(x => `<span><i class="dot" style="background:var(${COL[x[2]]})"></i>${x[0]}</span>`).join('')}</div></section>
<section><h2>Metodi di pagamento</h2>${us.map(x => `<div class="row"><span><i class="dot" style="background:var(${COL[x[2]]})"></i>${x[0]}</span><span><span class="mut">${(x[1] / t * 100).toFixed(1).replace('.', ',')}%</span> <b>${eur(x[1])}</b></span></div>`).join('')}</section>
<section><h2>Media per giorno della settimana</h2>${barre(GIO.map((x, i) => [x, w[i][1] ? w[i][0] / w[i][1] : 0]), g)}</section>
${Object.keys(hh).length ? `<section><h2>Incasso per ora del giorno</h2>${barre(Object.keys(hh).sort().map(h => [h + ':00', hh[h]]))}</section>` : ''}
<section><h2>Giornate migliori</h2>${[300, 350, 400, 500, 600].map(x => `<div class="row"><span>Oltre ${x} €</span><b>${gg.filter(d => G[d] > x * 100).length} giorni</b></div>`).join('')}</section></div>
<details><summary>Tabella ${an ? 'mensile' : 'giornaliera'}</summary><table class="tab"><tr><th>${an ? 'Mese' : 'Giorno'}</th><th>Incasso</th>${us.map(x => `<th>${x[0]}</th>`).join('')}</tr>${lab.map((x, i) => `<tr><td>${x}</td><td>${eur(somma(ser, s => s[i]))}</td>${us.map(u => `<td>${eur(ser[u[2]][i])}</td>`).join('')}</tr>`).join('')}</table></details>`;
  },
  Archivio() {
    const C = L('corse'), al = L('altre').filter(x => x.d.startsWith(S.fm)), l = ordina(C.filter(c => c.d >= S.da && c.d <= S.a && (S.pag === 'Tutti' || c.p === S.pag)));
    return `<div class="grid" style="margin-top:0"><section><h2>Corrispettivi del mese</h2><input type="month" id="fm" value="${S.fm}" aria-label="Mese" style="margin-bottom:10px">${tabFoglio()}<p class="mut" style="margin-top:8px">Totale di tutte le corse, ogni pagamento compreso.${al.length ? ` Altre entrate del mese, non incluse: ${eur(somma(al))}.` : ''}</p><button class="main" id="stampaf">Stampa o salva PDF</button><button class="sec wide" id="csvf">Esporta per Excel o Numbers</button></section>
<section><h2>Copia e passaggio dati</h2><p class="mut">I dati restano su questo dispositivo. Il file serve da copia di sicurezza e per aggiornare l'altro: aprilo lì con "Unisci". Per ogni dato vale la modifica più recente.</p><button class="main" id="copia">Salva o invia copia</button><label>Unisci un file di copia<input type="file" id="imp" accept=".json,application/json"></label>
<h2>Esporta spese</h2><button class="sec wide" id="csvs">Spese ${S.fm.slice(0, 4)} per Excel o Numbers</button>
<h2>Cerca corse</h2><div class="two"><label>Dal<input type="date" id="da" value="${S.da}"></label><label>Al<input type="date" id="al" value="${S.a}"></label></div><label>Pagamento<select id="pg">${opz(['Tutti', ...PAG], S.pag)}</select></label><p class="mut" style="margin:12px 0">${l.length} corse, ${eur(somma(l))}</p>${l.slice(0, 150).map(c => rigaCorsa(c, 1)).join('')}${l.length > 150 ? '<p class="mut">Mostrate le 150 più recenti. Restringi le date per vedere le altre.</p>' : ''}</section></div>`;
  },
  Impostazioni() {
    return `<div class="col"><label style="margin-top:0">Obiettivo al giorno (€)<input id="go" inputmode="decimal" value="${String(goal() / 100).replace('.', ',')}"></label><label>Giorni di ferie all'anno<input id="fe" inputmode="numeric" value="${ferie()}"></label><h2>Tagliando auto</h2><label>Ogni quanti km<input id="tg1" inputmode="numeric" value="${conf('tag:ogni', 15000)}"></label><label>Ultimo tagliando fatto a km<input id="tg2" inputmode="numeric" value="${tagl()?.base || ''}"></label><label>Avvisami quando mancano km<input id="tg3" inputmode="numeric" value="${conf('tag:avviso', 1500)}"></label><button class="main" id="sg">Salva</button><p class="mut" style="margin-top:12px">Con questi valori: ${365 - ferie()} giorni di lavoro, ${eur((365 - ferie()) * goal(), 0)} all'anno.</p><h2>Scadenze</h2><p class="mut">Avviso nella schermata Oggi da 30 giorni prima.</p>${SCAD.map(n => periodica(n) ? `<div class="row"><span>${n}<br><span class="mut">Dalle spese fisse</span></span><b>${dIt(Core.pagamento(periodica(n), oggi()))}</b></div>` : `<label>${n}${TRIM[n] ? ' (ogni 3 mesi, prelievo automatico)' : ''}<input type="date" data-scad="${n}" value="${scad(n)}"></label>`).join('')}</div>`;
  }
};
const turnoDi = d => L('turni').find(x => x.d === d), calc = t => Core.turno(t, L('corse'), turnoDi(piu(t.d, 1)));
const orario = x => x.p1 ? `${x.ini} - ${x.p1}, ${x.p2} - ${x.fin}` : `${x.ini} - ${x.fin}`;
// Turni mostrati come pulsanti. Finche' l'utente non li cambia: quelli usati di recente, piu' A2 e A3.
const rapidi = () => { const v = conf('rapidi', null); return v !== null ? v.split('|') : [...new Set([...L('turni').sort((a, b) => b.d.localeCompare(a.d)).map(x => x.nome), 'A2', 'A3'])].slice(0, 6).map(n => L('tipi').find(x => x.nome === n)?.id).filter(Boolean); };
const salvaRapidi = l => salva('conf', {id: 'rapidi', v: l.filter(Boolean).join('|')});
const scegli = async id => { const t = R.tipi.get(id), r = rapidi(); if (!r.includes(id)) await salvaRapidi([...r, id]); return salva('turni', {km0: 0, km1: 0, ...turnoDi(S.day), id: 't-' + S.day, d: S.day, nome: t.nome, ini: t.ini, fin: t.fin, p1: t.p1, p2: t.p2}); };
const ore = h => { if (!h) return 'n.d.'; const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${p2(m % 60)}`; };
const rigaTag = () => { const g = tagl(); return `<button class="row" data-t="Impostazioni"><span>Prossimo tagliando${g ? `<br><span class="mut">${g.mancano === null ? 'Inserisci i km per il conteggio' : tagTesto(g)}${g.prog ? ', programmato' : ''}</span>` : ''}</span><b>${g ? kmf(g.pross) : 'Imposta'}</b></button>`; };
const rigaMov = (x, sp) => `<button class="row" data-edit="${sp ? 'spese' : 'altre'}:${esc(x.id)}"><span>${esc(sp ? x.cat : x.orig)}<br><span class="mut">${dIt(x.d)}${sp && x.km ? ', a ' + kmf(x.km) : ''}${sp && x.ded ? ', deducibile' : ''}${x.foto ? ', con foto' : ''}${x.nota ? ', ' + esc(x.nota) : ''}</span></span><b>${eur(x.a)}</b></button>`;
function tabFoglio() {
  const f = Core.foglio(L('corse'), S.fm), c = d => d > 31 || d < 1 ? '<td class="g"></td><td class="v"></td>' : `<td class="g${f.v[d - 1] ? '' : ' z'}">${d}</td><td class="v${f.v[d - 1] ? '' : ' z'}">${f.v[d - 1] === null ? '' : eur(f.v[d - 1])}</td>`;
  return `<table class="foglio">${Array.from({length: 16}, (_, i) => `<tr>${c(i < 15 ? i + 1 : 0)}${c(i + 16)}</tr>`).join('')}<tr class="s"><td></td><td>${eur(f.sx)}</td><td></td><td>${eur(f.dx)}</td></tr><tr class="t"><td colspan="3">Giorni lavorati</td><td>${f.giorni}</td></tr><tr class="t"><td colspan="3">Totale incassi</td><td>${eur(f.tot)}</td></tr></table>`;
}

/* Grafici */
function barre(r, ref) {
  const mx = Math.max(...r.map(x => x[1]), ref || 0, 1) * 1.02, h = 30, W = 350, x0 = 44, w = W - x0 - 66, H = r.length * h + (ref ? 18 : 0);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${r.map(x => x[0] + ' ' + eur(x[1], 0)).join(', ')}">${r.map((x, i) => { const l = x[1] / mx * w, y = i * h + 6; return `<g data-tip="${x[0]}: ${eur(x[1])}"><rect class="hit" y="${i * h}" width="${W}" height="${h}"/><text y="${y + 13}">${x[0]}</text>${l > 4 ? `<path fill="var(--c1)" d="M${x0} ${y}h${l - 4}q4 0 4 4v10q0 4 -4 4h${4 - l}z"/>` : ''}<text x="${x0 + w + 8}" y="${y + 13}">${eur(x[1], 0)}</text></g>`; }).join('')}${ref ? `<line x1="${x0 + ref / mx * w}" x2="${x0 + ref / mx * w}" y1="0" y2="${H - 16}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${x0 + ref / mx * w}" y="${H - 3}" text-anchor="middle">Obiettivo ${eur(ref, 0)}</text>` : ''}</svg>`;
}
function colonne(lab, ser) {
  const W = 350, H = 190, x0 = 38, p = 160, b = (W - x0) / lab.length, bw = Math.min(16, b - 2), M = Math.max(...lab.map((_, i) => somma(ser, s => s[i])), 100) / 100;
  const e = 10 ** Math.floor(Math.log10(M / 4)), st = [1, 2, 2.5, 5, 10].map(k => k * e).find(s => s * 4 >= M), mx = st * 400, y = v => 10 + p - v / mx * p;
  let o = '';
  for (let k = 0; k <= 4; k++) o += `<line x1="${x0}" x2="${W}" y1="${y(k * st * 100)}" y2="${y(k * st * 100)}" stroke="var(--${k ? 'grid' : 'base'})"/><text x="${x0 - 5}" y="${y(k * st * 100) + 4}" text-anchor="end">${(k * st).toString().replace('.', ',').replace(/\B(?=(\d{3})+$)/g, '.')}</text>`;
  lab.forEach((m, i) => {
    const vs = ser.map(s => s[i]), x = x0 + i * b + (b - bw) / 2; let a = 0, last = -1; vs.forEach((v, j) => { if (v / mx * p > 1) last = j; });
    o += `<g data-tip="${m}: ${eur(somma(vs, z => z))}${vs.map((v, j) => v ? `\n${PAG[j]} ${eur(v)}` : '').join('')}">`;
    vs.forEach((v, j) => { const h = v / mx * p; if (h > 1) { const t = y(a + v), hh = Math.max(1, h - (a ? 2 : 0)), r = j === last ? Math.min(4, hh, bw / 2) : 0; o += `<path fill="var(${COL[j]})" d="M${x} ${t + hh}v${r - hh}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${hh - r}z"/>`; } a += v; });
    o += `${lab.length < 13 || i % 5 === 4 || !i ? `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle">${m}</text>` : ''}<rect class="hit" x="${x0 + i * b}" y="10" width="${b}" height="${p}"/></g>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Incasso per periodo e pagamento. I valori sono nella tabella in fondo.">${o}</svg>`;
}

/* Finestre di modifica */
const inp = (n, l, v, x = '') => `<label>${l}<input name="${n}" value="${esc(v)}" ${x}></label>`, soldi = v => v ? (v / 100).toFixed(2).replace('.', ',') : '';
const sel = (n, l, o, v) => `<label>${l}<select name="${n}">${opz(o.includes(v) || !v ? o : [...o, v], v)}</select></label>`, D0 = 'type="date" required', IM = 'inputmode="decimal" placeholder="0,00"';
const FORM = {
  corse: {n: 'Corsa', v: () => ({d: S.day, t: '', a: 0, p: 'Carta'}), h: x => inp('a', 'Importo', soldi(x.a), IM) + sel('p', 'Pagamento', PAG, x.p) + `<div class="two">${inp('d', 'Data', x.d, D0)}${inp('t', 'Ora', x.t, 'type="time"')}</div>`, r: g => ({d: g('d'), t: g('t').slice(0, 5), a: cent(g('a')), p: g('p')})},
  spese: {n: 'Spesa', v: () => ({d: oggi(), a: 0, cat: 'Carburante', iva: 0, ded: true, nota: '', foto: '', km: 0}), h: x => inp('a', 'Importo', soldi(x.a), IM) + sel('cat', 'Categoria', CAT, x.cat) + `<label id="kml" ${x.cat === 'Tagliando' ? '' : 'hidden'}>Km dell'auto al tagliando<input name="km" inputmode="numeric" value="${x.km || ''}" placeholder="Es. 290000"></label>` + inp('d', 'Data', x.d, D0) + inp('iva', 'IVA in fattura (facoltativa)', soldi(x.iva), IM) + inp('nota', 'Nota', x.nota, 'maxlength="200"') + `<label class="chk"><span>Pagata con carta, deducibile</span><input type="checkbox" name="ded" ${x.ded ? 'checked' : ''}></label><label>Foto dello scontrino<input type="file" name="foto" accept="image/*"></label><div id="fotov"></div>`, r: g => ({d: g('d'), a: cent(g('a')), cat: g('cat'), iva: g('iva') ? cent(g('iva')) : 0, ded: $('#dlg [name=ded]').checked, nota: g('nota'), km: g('cat') === 'Tagliando' ? kmn(g('km')) : 0})},
  altre: {n: 'Altra entrata', v: () => ({d: oggi(), a: 0, orig: 'Rimborso', nota: ''}), h: x => inp('a', 'Importo', soldi(x.a), IM) + sel('orig', 'Origine', ORIG, x.orig) + inp('d', 'Data', x.d, D0) + inp('nota', 'Nota', x.nota, 'maxlength="200"'), r: g => ({d: g('d'), a: cent(g('a')), orig: g('orig'), nota: g('nota')})},
  tipi: {n: 'Turno del Comune', v: () => ({nome: '', ini: '06:00', fin: '16:00', p1: '', p2: ''}), h: x => inp('nome', 'Nome', x.nome, 'maxlength="20" placeholder="Es. A2"') + `<div class="two">${inp('ini', 'Inizio', x.ini, 'type="time"')}${inp('fin', 'Fine', x.fin, 'type="time"')}</div><div class="two">${inp('p1', 'Inizio pausa', x.p1, 'type="time"')}${inp('p2', 'Fine pausa', x.p2, 'type="time"')}</div>`, r: g => ({nome: g('nome').trim(), ini: g('ini').slice(0, 5), fin: g('fin').slice(0, 5), p1: g('p1').slice(0, 5), p2: g('p2').slice(0, 5)})},
  fisse: {n: 'Spesa fissa', v: () => ({nome: '', a: 0, da: oggi().slice(0, 7), fino: '', ogni: 1, gg: 1}), h: (x, nuovo) => inp('nome', 'Nome', x.nome, 'maxlength="60"') + `<label>Ogni quanto la paghi<select name="ogni">${Object.entries(Core.CADENZE).map(([k, v]) => `<option value="${k}" ${+k === (x.ogni || 1) ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` + inp('a', 'Importo di ogni pagamento', soldi(x.a), IM) + inp('data', nuovo ? 'Data di un pagamento' : 'Vale dal pagamento del', nuovo ? oggi() : conGiorno(dalMese(x), x), D0) + (nuovo ? '' : '<label class="chk"><span>Correggi anche i mesi passati</span><input type="checkbox" name="corr"></label>') + '<p class="mut">Es. bollo: annuale, importo intero, data del pagamento di febbraio.</p>', r: g => ({nome: g('nome').trim(), a: cent(g('a')), da: g('data').slice(0, 7), ogni: +g('ogni'), gg: ED.nuovo || $('#dlg [name=data]').dataset.scelto ? +g('data').slice(8) : ED.x.gg || 1})}
};
const dalMese = x => (x.ogni > 1 && Core.pagamento(x, oggi()).slice(0, 7)) || (x.da > oggi().slice(0, 7) ? x.da : oggi().slice(0, 7));
const conGiorno = (ym, x) => `${ym}-${p2(Math.min(x.gg || 1, Core.giorniMese(ym)))}`;
let ED = null;
async function modifica(s, id) {
  const F = FORM[s], nuovo = !id, x = nuovo ? F.v() : R[s].get(id); if (!x) return; ED = {s, x, nuovo};
  $('#dlg').innerHTML = `<h2>${nuovo ? 'Aggiungi' : 'Modifica'}: ${F.n.toLowerCase()}</h2>${F.h(x, nuovo)}<p class="mut" id="err" role="alert" style="margin-top:10px"></p><button class="main" id="dok">Salva</button>${nuovo ? '' : `${s === 'fisse' ? '<button class="sec wide" id="dfine">Termina da questo mese</button>' : ''}<button class="sec wide" id="ddel">${s === 'fisse' ? 'Elimina, anche dai mesi passati' : 'Elimina'}</button>`}<button class="sec wide" id="dno">Chiudi</button>`;
  $('#dlg').showModal();
  if (x.foto) { const f = await req(db.transaction('foto').objectStore('foto').get(x.foto)); if (f && $('#fotov')) { const i = new Image(); i.alt = 'Scontrino'; i.src = URL.createObjectURL(f.blob); i.onload = () => URL.revokeObjectURL(i.src); $('#fotov').append(i); } }
}
async function riduci(file) { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 1600 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('foto')), 'image/jpeg', .75)); } finally { URL.revokeObjectURL(u); } }
async function confermaEd() {
  const {s, x, nuovo} = ED, g = n => $(`#dlg [name=${n}]`).value, y = FORM[s].r(g), er = t => { $('#err').textContent = t; };
  if (s === 'corse' && x.a < 0 && g('a') === soldi(x.a)) y.a = x.a; // rettifica storica lasciata invariata
  if ('a' in y && !y.a) return er('Scrivi un importo valido, per esempio 12,50.');
  if (y.cat === 'Tagliando' && !y.km) return er('Scrivi i km dell\'auto al tagliando, solo numeri.');
  if (y.iva === null || y.iva > y.a) return er('Controlla l\'IVA.');
  if ('d' in y && (!Core.D.test(y.d) || y.d > oggi())) return er('Controlla la data: non può essere futura.');
  if ('nome' in y && !y.nome) return er('Scrivi un nome.');
  if (s === 'tipi') { if (!Core.H.test(y.ini) || !Core.H.test(y.fin) || y.ini === y.fin) return er('Controlla gli orari.'); if (!y.p1 !== !y.p2) return er('Compila inizio e fine pausa, o lasciali vuoti.'); if (L('tipi').some(t => t.id !== x.id && t.nome.toLowerCase() === y.nome.toLowerCase())) return er('Esiste già un turno con questo nome.'); }
  const fx = s === 'spese' && (nuovo || y.cat !== x.cat) && L('fisse').find(f => f.nome === (y.cat === 'Tagliando' ? 'Manutenzione auto' : y.cat) && attiva(f, y.d.slice(0, 7)));
  if (fx && !confirm(`"${fx.nome}" è già tra le spese fisse: questa spesa verrebbe contata due volte nel netto. Salvare comunque?`)) return;
  if (s === 'fisse' && !Core.D.test(g('data'))) return er('Controlla la data del pagamento.');
  const corr = s === 'fisse' && !nuovo && $('#dlg [name=corr]').checked;
  if (corr && x.fino && x.fino < y.da) return er(`Questa voce è terminata a ${mIt(x.fino)}.`);
  if (s === 'fisse' && !nuovo && !corr) {
    if (y.da < x.da) return er(`La data precede ${mIt(x.da)}, inizio di questa voce. Per cambiarlo spunta "Correggi anche i mesi passati".`);
    if (y.da > x.da) { await salva('fisse', {...x, fino: iso(new Date(+y.da.slice(0, 4), +y.da.slice(5) - 2, 1, 12)).slice(0, 7)}); await salva('fisse', {...y, id: nid(), fino: ''}); return chiudi('Salvata'); }
  }
  const z = {fino: '', ...x, ...y, id: x.id || nid()}; if (s !== 'fisse') delete z.fino;
  const f = s === 'spese' && $('#dlg [name=foto]').files[0];
  if (f) try { const k = nid(); await scrivi({foto: [{id: k, blob: await riduci(f)}]}); z.foto = k; } catch { return er('Foto non leggibile. Provane un\'altra.'); }
  await salva(s, z); const tg = z.cat === 'Tagliando' && tagl(); chiudi(tg ? `Salvato. Prossimo tagliando a ${kmf(tg.pross)}` : 'Salvato');
}
function chiudi(t) { $('#dlg').close(); ED = null; draw(); if (t) toast(t); }

/* File */
async function invia(nome, tipo, testo, condividi) {
  const f = new File([testo], nome, {type: tipo});
  if (condividi && matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [f]})) try { await navigator.share({files: [f]}); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
async function creaCopia() { const dati = {}; for (const s of STORE) dati[s] = [...R[s].values()]; dati.foto = []; for (const f of await req(db.transaction('foto').objectStore('foto').getAll())) dati.foto.push({id: f.id, b64: await b64(f.blob)}); return JSON.stringify({app: 'taxi', v: 1, creato: oggi(), dati}); }
async function unisciFile(testo) {
  let f; try { f = JSON.parse(testo); } catch { throw Error('Il file non è leggibile'); }
  const e = Core.valida(f); if (e) throw Error(e);
  const m = {}; let n = 0; for (const s of STORE) { m[s] = Core.unisci([...R[s].values()], f.dati[s]); n += m[s].length; }
  m.foto = f.dati.foto.map(x => ({id: x.id, blob: new Blob([Uint8Array.from(atob(x.b64), c => c.charCodeAt(0))], {type: 'image/jpeg'})}));
  await scrivi(m); await carica(); if (n) localStorage.modificato = Date.now(); return n;
}

/* Eventi */
async function aggiungi(p) {
  const a = cent(S.buf); if (!a) return toast('Scrivi prima l\'importo');
  const og = S.day === oggi(), x = await salva('corse', {id: nid(), d: S.day, t: og ? ora(new Date()) : '', a, p}); S.buf = ''; draw();
  toast(`${eur(a)} ${p}, salvata${og ? '' : ' senza ora'}`, () => salva('corse', {...x, del: true}));
}
function tasto(k) { if (k === '⌫') S.buf = S.buf.slice(0, -1); else if (k === ',') { if (!S.buf.includes(',')) S.buf = (S.buf || '0') + ','; } else if (!/,\d\d$/.test(S.buf) && S.buf.length < 7) S.buf = (S.buf === '0' ? '' : S.buf) + k; $('#amt').textContent = (S.buf || '0') + ' €'; }
async function clic(b) {
  const d = b.dataset;
  if (d.k) return tasto(d.k);
  if (d.pay) return aggiungi(d.pay);
  if (d.edit) { const i = d.edit.indexOf(':'); return modifica(d.edit.slice(0, i), d.edit.slice(i + 1)); }
  if (d.t) S.tab = d.t; else if (d.v) S.vista = d.v; else if (d.sez) S.sez = d.sez; else if (d.vai) S.day = d.vai;
  else if (d.sp) { const n = piu(S.day, +d.sp); if (n <= oggi()) S.day = n; }
  else if (d.tipo) await scegli(d.tipo);
  else if (d.via) { const r = rapidi(), T = turnoDi(S.day), del = T && L('tipi').find(x => x.nome === T.nome)?.id; await salvaRapidi([...r.filter(x => x !== d.via), del && !r.includes(del) ? del : '']); toast(`${R.tipi.get(d.via).nome} tolto dai pulsanti`, () => salvaRapidi(r)); }
  else switch (b.id) {
    case 'dok': return confermaEd();
    case 'dno': return chiudi();
    case 'ddel': { const {s, x} = ED; await salva(s, {...x, del: true}); chiudi(); return toast(s === 'tipi' ? 'Eliminato' : 'Eliminata', () => salva(s, x)); }
    case 'dfine': { const {x} = ED, m = oggi().slice(0, 7); await salva('fisse', m <= x.da ? {...x, del: true} : {...x, fino: Core.mn(Core.nm(m) - 1)}); chiudi(); return toast('Terminata, i mesi passati restano', () => salva('fisse', x)); }
    case 'kmok': { const a = kmn($('#km0').value), z = kmn($('#km1').value), pr = Core.kmAttuali(L('turni').filter(x => x.d < S.day), L('spese').filter(x => x.d < S.day)).km; if (isNaN(a) || isNaN(z)) return toast('Scrivi i km solo con numeri'); if (z && z <= a) return toast('I km finali devono superare quelli iniziali'); if (pr && [a, z].some(k => k && (k < pr || k > pr + 5000)) && !confirm(`L'ultimo dato era ${kmf(pr)}. I km scritti sono giusti?`)) return; await salva('turni', {...turnoDi(S.day), km0: a, km1: z}); toast('Km salvati'); break; }
    case 'noturno': { const x = turnoDi(S.day); await salva('turni', {...x, del: true}); toast('Turno tolto', () => salva('turni', x)); break; }
    case 'prog': { const g = tagl(), p = conf('tag:prog', 0); await salva('conf', {id: 'tag:prog', v: g.base}); toast('Tagliando programmato', () => salva('conf', {id: 'tag:prog', v: p})); break; }
    case 'sg': { const t1 = kmn($('#tg1').value), t2 = kmn($('#tg2').value), t3 = kmn($('#tg3').value), g = cent($('#go').value), f = +$('#fe').value; if (!g || !Number.isInteger(f) || f < 0 || f > 364 || !t1 || isNaN(t2) || isNaN(t3) || t3 >= t1) return toast('Controlla i valori'); const rt = Math.max(0, ...L('spese').filter(x => x.cat === 'Tagliando').map(x => x.km || 0)); if (t2 < rt) return toast(`In Spese c'è un tagliando a ${kmf(rt)}: correggilo lì`); await salva('conf', {id: 'tag:ogni', v: t1}); if (t2 !== (tagl()?.base || 0)) await salva('conf', {id: 'tag:ultimo', v: t2}); await salva('conf', {id: 'tag:avviso', v: t3}); await salva('conf', {id: 'goal', v: g}); await salva('conf', {id: 'ferie', v: f}); toast('Salvato'); break; }
    case 'stampaf': { $('#stampa').innerHTML = `<h1>${mIt(S.fm)}</h1>${tabFoglio()}`; const t = document.title; document.title = `Corrispettivi ${mIt(S.fm)}`; window.print(); setTimeout(() => document.title = t, 1000); return; }
    case 'csvf': { const f = Core.foglio(L('corse'), S.fm), n = c => soldi(c) || '0,00'; await invia(`corrispettivi-${S.fm}.csv`, 'text/csv', Core.csv([['Giorno', 'Totale incassi'], ...f.v.map((v, i) => [i + 1, v]).filter(x => x[1] !== null).map(x => [x[0], n(x[1])]), ['Giorni lavorati', f.giorni], ['Totale', n(f.tot)]]), true); return; }
    case 'csvs': { const y = S.fm.slice(0, 4); await invia(`spese-${y}.csv`, 'text/csv', Core.csv([['Data', 'Categoria', 'Importo', 'IVA', 'Deducibile', 'Km', 'Nota'], ...ordina(L('spese').filter(x => x.d.startsWith(y))).reverse().map(x => [dIt(x.d), x.cat, soldi(x.a), soldi(x.iva) || '0,00', x.ded ? 'Sì' : 'No', x.km || '', x.nota])]), true); return; }
    case 'copia': if (await invia(`taxi-copia-${oggi()}.json`, 'application/json', await creaCopia(), true)) { localStorage.copia = Date.now(); toast('Copia creata'); } return;
    default: return;
  }
  draw();
}
const errore = e => { console.error(e); toast(e.name === 'QuotaExceededError' ? 'Spazio esaurito: dato non salvato' : 'Errore: ' + (e.message || 'operazione non riuscita')); };
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) clic(b).catch(errore); });
document.addEventListener('change', e => {
  const t = e.target, v = t.value; if (t.closest('dialog')) { if (t.name === 'cat') $('#kml').hidden = v !== 'Tagliando';
    if (t.name === 'data') t.dataset.scelto = 1;
    const c = $('#dlg [name=corr]'), m = $('#dlg [name=data]'); // una nuova cadenza di solito corregge la stima precedente
    if (c && t.name === 'ogni') c.checked = +v !== (ED.x.ogni || 1);
    if (c && (t === c || t.name === 'ogni') && !m.dataset.scelto) m.value = conGiorno(c.checked ? ED.x.da : dalMese(ED.x), ED.x);
    return; }
  (async () => {
    if (t.id === 'imp') { if (!t.files[0]) return; const n = await unisciFile(await t.files[0].text()); draw(); return toast(n ? `Uniti ${n} dati nuovi o aggiornati` : 'Era già tutto aggiornato'); }
    if (t.dataset.scad) { await salva('conf', {id: 'scad:' + t.dataset.scad, v}); return toast('Scadenza salvata'); }
    if (t.id === 'tt') { if (!v) return; await scegli(v); } else if (t.id === 'an') S.anno = v; else if (t.id === 'pg') S.pag = v;
    else if (v && t.id === 'gg') S.day = v > oggi() ? oggi() : v; else if (v && t.id === 'me') S.mese = v; else if (v && t.id === 'fm') S.fm = v; else if (v && t.id === 'da') S.da = v; else if (v && t.id === 'al') S.a = v; else return;
    draw();
  })().catch(errore);
});
document.addEventListener('keydown', e => {
  if ($('#dlg').open) { if (e.key === 'Enter' && e.target.matches('input:not([type=file])')) { e.preventDefault(); confermaEd().catch(errore); } return; }
  if (S.tab !== 'Oggi' || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select')) return;
  const k = e.key === '.' ? ',' : e.key === 'Backspace' ? '⌫' : e.key; if (/^[\d,⌫]$/.test(k)) { e.preventDefault(); tasto(k); }
});
document.addEventListener('pointermove', e => { const g = e.target.closest?.('[data-tip]'), t = $('#tip'); if (!g) return t.style.display = 'none'; t.textContent = g.dataset.tip; t.style.display = 'block'; t.style.left = Math.min(e.clientX + 12, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = Math.max(8, e.clientY - t.offsetHeight - 10) + 'px'; });
document.addEventListener('visibilitychange', () => { if (document.hidden || !db || $('#dlg').open) return; carica().then(() => { if (S.visto !== oggi()) { if (S.day === S.visto) S.day = oggi(); S.visto = oggi(); } if (S.tab === 'Oggi') draw(); else avvisoTagliando(); }).catch(errore); });
function draw() {
  const m = $('#m'), y = m.dataset.t === S.tab ? m.scrollTop : 0;
  avvisoTagliando(); $('#ti').textContent = S.tab; m.innerHTML = V[S.tab](); m.dataset.t = S.tab; m.scrollTop = y;
  $('#n').innerHTML = TAB.map(t => `<button data-t="${t}" ${t === S.tab ? 'aria-current="page"' : ''}>${t}</button>`).join('');
}
(async () => {
  try {
    db = await apri(); await carica();
    const nuovi = TURNI_COMUNE.filter(t => !R.tipi.has('tipo-' + t[0])).map(([nome, ini, fin, p1, p2]) => ({id: 'tipo-' + nome, nome, ini, fin, p1, p2, upd: 1}));
    if (nuovi.length) { await scrivi({tipi: nuovi}); await carica(); }
    draw(); navigator.storage?.persist?.();
    if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Uso offline non attivo', e));
  } catch (e) { console.error(e); $('#m').innerHTML = '<p>Impossibile aprire l\'archivio sul dispositivo. Chiudi la navigazione privata e riprova.</p>'; }
})();
