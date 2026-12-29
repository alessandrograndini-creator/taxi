// Calcoli puri: nessun accesso a schermo o archivio. Importi in centesimi.
const Core = (() => {
  const PAG = ['Carta', 'Contanti', 'Globix', 'Satispay', 'Buoni'];
  const STORE = ['corse', 'spese', 'altre', 'turni', 'tipi', 'fisse', 'conf'];
  const p2 = n => String(n).padStart(2, '0');
  const iso = x => `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
  const ora = x => `${p2(x.getHours())}:${p2(x.getMinutes())}`;
  const data = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g, 12); };
  const piu = (s, n) => { const x = data(s); x.setDate(x.getDate() + n); return iso(x); };
  const giorniMese = ym => { const [a, m] = ym.split('-').map(Number); return new Date(a, m, 0).getDate(); };
  // Prima data non passata, partendo da "base" e avanzando di "mesi" (es. 3 = trimestrale).
  const prossima = (base, mesi, oggi) => {
    const [a, m, g] = base.split('-').map(Number);
    for (let k = 0; ; k += mesi) {
      const u = new Date(a, m - 1 + k, 1, 12), ym = `${u.getFullYear()}-${p2(u.getMonth() + 1)}`, d = `${ym}-${p2(Math.min(g, giorniMese(ym)))}`;
      if (d >= oggi) return d;
    }
  };
  const eur = (c, d = 2) => { const [i, f] = (Math.abs(c) / 100).toFixed(d).split('.'); return (c < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+$)/g, '.') + (f ? ',' + f : '') + ' €'; };
  // "1.234,50", "12,5" e "12.50" sono tutti validi. Restituisce null se non valido.
  const cent = s => {
    s = String(s ?? '').trim().replace(/[€\s]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d+(\.\d{0,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
  };
  const somma = (l, f = x => x.a) => l.reduce((t, x) => t + f(x), 0);
  const vivi = l => l.filter(x => !x.del);
  const perGiorno = corse => { const o = {}; for (const c of corse) o[c.d] = (o[c.d] || 0) + c.a; return o; };
  // Corrispettivi: totale di tutte le corse del giorno, ogni metodo di pagamento compreso.
  const foglio = (corse, ym) => {
    const g = perGiorno(corse.filter(c => c.d.startsWith(ym))), n = giorniMese(ym);
    const v = Array.from({length: 31}, (_, i) => i < n ? g[`${ym}-${p2(i + 1)}`] || 0 : null);
    const sx = somma(v.slice(0, 15), x => x), dx = somma(v.slice(15), x => x || 0);
    return {v, sx, dx, tot: sx + dx, giorni: v.filter(x => x > 0).length};
  };
  const attiva = (f, ym) => f.da <= ym && (!f.fino || f.fino >= ym);
  // Spese fisse: "a" e' l'importo di ogni pagamento, "ogni" i mesi tra un pagamento e l'altro, "da" il mese del primo.
  const CADENZE = {1: 'Mensile', 2: 'Bimestrale', 3: 'Trimestrale', 4: 'Quadrimestrale', 6: 'Semestrale', 12: 'Annuale', 24: 'Biennale'};
  const nm = ym => +ym.slice(0, 4) * 12 + +ym.slice(5) - 1, mn = n => `${Math.floor(n / 12)}-${p2(n % 12 + 1)}`;
  const cade = (f, ym) => attiva(f, ym) && (nm(ym) - nm(f.da)) % (f.ogni || 1) === 0;
  const fisseMesi = (fisse, mesi) => somma(mesi, ym => somma(fisse.filter(f => cade(f, ym))));
  const quota = f => f.a / (f.ogni || 1);
  // Data del prossimo pagamento, '' se la spesa e' terminata.
  const pagamento = (f, oggi) => {
    const inizio = Math.max(nm(f.da), nm(oggi.slice(0, 7)));
    for (let n = inizio; n <= inizio + 2 * (f.ogni || 1); n++) { const ym = mn(n), d = `${ym}-${p2(Math.min(f.gg || 1, giorniMese(ym)))}`; if (cade(f, ym) && d >= oggi) return d; }
    return '';
  };
  const min = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  // Un turno: inizio = orario ufficiale, fine = ultima corsa con orario, esclusa la pausa ufficiale.
  // Vale da 1 ora prima dell'inizio a 3 ore dopo la fine, senza invadere il turno del giorno dopo.
  const turno = (t, corse, prossimo) => {
    const i = min(t.ini), f = min(t.fin) + (min(t.fin) <= i ? 1440 : 0), dopo = piu(t.d, 1), abs = s => min(s) + (min(s) < i ? 1440 : 0);
    const lim = Math.min(f + 180, i + 1379, prossimo ? 1440 + min(prossimo.ini) - 61 : Infinity);
    let ult = null, inc = 0, n = 0, senza = 0;
    for (const c of corse) {
      if (c.d !== t.d && c.d !== dopo) continue;
      if (!c.t) { if (c.d === t.d) { inc += c.a; n++; senza++; } continue; }
      const m = min(c.t) + (c.d === dopo ? 1440 : 0);
      if (m < i - 60 || m > lim) continue;
      inc += c.a; n++;
      if (ult === null || m > ult) ult = m;
    }
    let lav = ult === null ? 0 : ult - i;
    if (t.p1 && lav > 0) lav -= Math.max(0, Math.min(ult, abs(t.p2)) - abs(t.p1));
    return {ore: lav > 0 ? lav / 60 : null, fine: ult === null ? '' : `${p2(Math.floor(ult / 60) % 24)}:${p2(ult % 60)}`, inc, n, senza, km: t.km0 && t.km1 > t.km0 ? t.km1 - t.km0 : null};
  };
  // Km attuali: quelli della data piu' recente tra turni e tagliandi. Cosi' un errore si corregge dal giorno in cui e' stato scritto.
  const kmAttuali = (turni, spese) => {
    let d = '', km = 0;
    for (const x of [...turni.map(t => ({d: t.d, km: Math.max(t.km0, t.km1)})), ...spese.map(s => ({d: s.d, km: s.km || 0}))])
      if (x.km && (x.d > d || (x.d === d && x.km > km))) { d = x.d; km = x.km; }
    return {d, km};
  };
  // "programmato" contiene i km dell'ultimo tagliando: registrandone uno nuovo l'avviso si riattiva da solo.
  const tagliando = ({turni, spese, ultimo, ogni, avviso, programmato}) => {
    const base = Math.max(ultimo || 0, ...spese.filter(s => s.cat === 'Tagliando').map(s => s.km || 0)), {km} = kmAttuali(turni, spese);
    if (!base) return null;
    const pross = base + ogni, mancano = km ? pross - km : null, vicino = mancano !== null && mancano <= avviso;
    return {base, pross, km, mancano, vicino, prog: vicino && programmato === base, mostra: vicino && programmato !== base};
  };
  // Vince la modifica piu' recente. Le eliminazioni viaggiano come record con del=true.
  const unisci = (miei, altri) => { const m = new Map(miei.map(x => [x.id, x])); return altri.filter(x => !m.has(x.id) || x.upd > m.get(x.id).upd); };
  const D = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, H = /^([01]\d|2[0-3]):[0-5]\d$/, YM = /^\d{4}-(0[1-9]|1[0-2])$/;
  const int = n => Number.isInteger(n) && n >= 0, str = s => typeof s === 'string' && s.length < 2000;
  const pausa = x => (x.p1 === '' && x.p2 === '') || (H.test(x.p1) && H.test(x.p2));
  const REG = {
    // Importi negativi ammessi solo qui: lo storico contiene due rettifiche.
    corse: x => D.test(x.d) && (x.t === '' || H.test(x.t)) && Number.isInteger(x.a) && PAG.includes(x.p),
    spese: x => D.test(x.d) && int(x.a) && str(x.cat) && int(x.iva) && str(x.nota) && str(x.foto) && (x.km === undefined || int(x.km)),
    altre: x => D.test(x.d) && int(x.a) && str(x.orig) && str(x.nota),
    turni: x => D.test(x.d) && str(x.nome) && H.test(x.ini) && H.test(x.fin) && pausa(x) && int(x.km0) && int(x.km1),
    tipi: x => str(x.nome) && H.test(x.ini) && H.test(x.fin) && pausa(x),
    fisse: x => str(x.nome) && int(x.a) && YM.test(x.da) && (x.fino === '' || YM.test(x.fino)) && (x.ogni === undefined || x.ogni in CADENZE) && (x.gg === undefined || (int(x.gg) && x.gg >= 1 && x.gg <= 31)),
    conf: x => ['string', 'number'].includes(typeof x.v),
  };
  const valida = f => {
    if (!f || f.app !== 'taxi' || f.v !== 1 || !f.dati) return 'Il file non è una copia dell\'app Taxi';
    for (const s of STORE) {
      if (!Array.isArray(f.dati[s])) return `Nel file manca la parte "${s}"`;
      for (const x of f.dati[s]) if (!x || !str(x.id) || !Number.isFinite(x.upd) || !REG[s](x)) return `Il file contiene un dato non valido in "${s}"`;
    }
    if (!Array.isArray(f.dati.foto) || f.dati.foto.some(x => !x || !str(x.id) || typeof x.b64 !== 'string')) return 'Il file contiene foto non valide';
    return '';
  };
  const csv = righe => '\ufeff' + righe.map(r => r.map(x => { x = String(x ?? ''); if (/^[=+@-]/.test(x)) x = "'" + x; return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(';')).join('\r\n');
  return {PAG, STORE, D, H, p2, iso, ora, data, piu, giorniMese, prossima, eur, cent, somma, vivi, perGiorno, foglio, kmAttuali, tagliando, attiva, cade, quota, pagamento, CADENZE, nm, mn, fisseMesi, turno, unisci, valida, csv};
})();
