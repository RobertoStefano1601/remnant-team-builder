// A aba Selvagens: em cada lugar do jogo, quem aparece no mato, no surf e na pesca. O texto exportado vai para o jogo.
// Os lugares vêm de data/wild.json (tools/wild.py); as vitórias, de data/ranking.json

import { getJson, winColor as color, exportDialog, importDialog, sheetOpen, sheetSave, sheetNote } from "./share.js?v=86";

const STORE = "remnant-wild-v1", STORE_PTS = "remnant-wild-points-v1", STORE_AUTO = "remnant-wild-auto-v1", STORE_WATER = "remnant-wild-water-v1", MAX_PTS = 9;
const HEAD = "REMNANT SELVAGENS v1";
const KINDS = { mato: "Mato", surf: "Surf", good: "Pesca · GOOD ROD", super: "Pesca · SUPER ROD" };
const SHORT = { mato: "mato", surf: "surf", good: "good rod", super: "super rod" };

let ready = false, W = null, wins = null, loading = null, ui = null;
let plan = {}, at = 0, kind = "", slot = -1;                          // plan[lugar][seção] = as vagas, na ordem das chances ("" = vazia)
let auto = {};                                                     // as vagas que o Sugerir preencheu e ninguém confirmou: "lugar:seção:vaga:espécie"
let pts = {};                                                      // pts[lugar] = [de, até]: os pontos de árvore, só onde mudou
let F = { q: "", type: "", gen: "", form: "", sort: "end", missing: false };
let parent, kids;

const key = (k) => k.replace(/^SPECIES_/, "");
const sp = (k) => ui.G.E.species[k];
const place = () => W.places[at];
const kindsOf = (p) => Object.keys(p.now);
const kindName = (p, k) => (k === "mato" && p.indoor ? "Chão" : k === "surf" && p.dive ? "Mergulho" : KINDS[k]);
const slotsOf = (id, k) => plan[id]?.[k] || W.rates[k].map(() => "");
const filled = (id, k) => (plan[id]?.[k] || []).filter(Boolean).length;
const pct = (k) => wins[k]?.rank?.[0]?.[1];
const save = () => { localStorage.setItem(STORE, JSON.stringify(plan)); localStorage.setItem(STORE_PTS, JSON.stringify(pts)); localStorage.setItem(STORE_AUTO, JSON.stringify(auto)); sheetSave("wild"); };
const autoKey = (id, k, i, s) => `${id}:${k}:${i}:${s}`;
const waterPoints = (p) => pointsOf(p).map((n) => Math.max(n, W.surfPoints));      // (na água nunca menos que os do ginásio do SURF)
const pointsOf = (p) => (pts[p.id]?.[0] >= p.least ? pts[p.id] : p.points);
function setPoints(p, a, b) {
    a = Math.max(a, p.least); b = Math.max(b, a);                  // (só água: nunca abaixo dos pontos do ginásio do SURF)
    if (a === p.points[0] && b === p.points[1]) delete pts[p.id];
    else pts[p.id] = [a, b];
}

// ---- as famílias
const barred = (k) => W.other[k] === "lendário" || W.other[k] === "inicial";      // nunca aparecem em rota
const isBaby = (k) => W.other[k] === "ovo";
function family(k) { const out = [k]; for (const f of out) out.push(...(kids[f] || []).filter((x) => !out.includes(x))); return out; }
const rootOf = (k) => { while (parent[k]) k = parent[k]; return k; };
// a primeira camada: quem não vem de ninguém, ou só vem de um bebê que veio depois (PIKACHU, CLEFAIRY…; TOGETIC e LUCARIO não)
const isFirst = (k) => !barred(k) && (!parent[k] || (isBaby(parent[k]) && sp(k).dex !== sp(parent[k]).dex + 1));
const stage = (k) => { let n = 0; while (!isFirst(k) && parent[k]) { k = parent[k]; n++; } return n; };
const ends = (k) => family(k).filter((f) => !(kids[f] || []).length);
const best = (k) => ends(k).filter((f) => f !== k).sort((a, b) => (pct(b) ?? 0) - (pct(a) ?? 0))[0];

function whereIs() {
    const out = {};
    for (const p of W.places) for (const k of kindsOf(p)) for (const s of slotsOf(p.id, k)) if (s) (out[s] ||= new Set()).add(p.name);
    return out;
}
// quem ainda não dá para conseguir: nem num lugar daqui, nem num ovo, fóssil ou presente (a família conta inteira)
function missingOnes(where) {
    const got = new Set([...Object.keys(where), ...Object.keys(W.other)].map(rootOf));
    return Object.keys(ui.G.E.species).filter((k) => isFirst(k) && !got.has(rootOf(k)));
}

// os iniciais que ficaram de antes saem das vagas
function noStarters() {
    let n = 0;
    for (const p of W.places) for (const k of kindsOf(p)) {
        const list = slotsOf(p.id, k);
        if (!list.some((s) => W.other[s] === "inicial")) continue;
        setSlots(p.id, k, list.map((s) => (W.other[s] === "inicial" ? (n++, "") : s)));
    }
    return n;
}

// ---- mexer
function edit(fn) { const before = JSON.stringify([plan, pts, auto]); fn(); save(); draw(); return () => { [plan, pts, auto] = JSON.parse(before); save(); draw(); }; }
function setSlots(id, k, list) {
    (plan[id] ||= {})[k] = list;
    if (!list.some(Boolean)) delete plan[id][k];
    if (!Object.keys(plan[id]).length) delete plan[id];
}
function put(species, k = kind, i = slot) {
    const list = [...slotsOf(place().id, k)];
    if (i < 0) i = list.indexOf("");
    if (i < 0) return ui.toast(`${kindName(place(), k)}: as ${list.length} vagas estão cheias. Clique numa vaga para trocar quem está nela.`);
    list[i] = species;
    slot = -1;
    edit(() => { delete auto[autoKey(place().id, k, i, species)]; setSlots(place().id, k, list); });
}

// ---- Sugerir: preenche só as vagas vazias (e troca as que ele mesmo pôs e ninguém confirmou). Só primeiras formas.
// Conta o tema do lugar (os tipos e os escolhidos à mão em tools/wild.py), a força da família conforme a altura do jogo,
// quem ainda não tem lugar nenhum e quem já está em muitos
const APART = "Cavernas dos lendários";
function suggest(p) {
    for (const k of kindsOf(p)) {
        const list = slotsOf(p.id, k).map((s, i) => (s && auto[autoKey(p.id, k, i, s)] ? (delete auto[autoKey(p.id, k, i, s)], "") : s));
        setSlots(p.id, k, list);
    }
    const strong = (k) => pct(best(k) || k) ?? 50;
    const pool = Object.keys(ui.G.E.species).filter((k) => isFirst(k) && !["lendário", "inicial", "fóssil", "presente"].includes(W.other[k]));
    const order = [...pool].sort((a, b) => strong(a) - strong(b)), rank = Object.fromEntries(order.map((k, i) => [k, i / (order.length - 1)]));
    const typesOf = Object.fromEntries(pool.map((k) => [k, new Set(family(k).flatMap((f) => sp(f).types))]));
    const story = W.places.filter((p) => p.area !== APART);
    const height = (p) => (p.area === APART ? 1 : story.indexOf(p) / (story.length - 1));
    const spots = kindsOf(p).map((k) => {
        const list = [...slotsOf(p.id, k)];
        return { p, k, list, here: new Set(list.filter(Boolean)), free: list.filter((s) => !s).length, chosen: [], theme: p.theme[k], at: height(p) };
    }).filter((s) => s.free);
    const uses = {};
    for (const p of W.places) for (const k of kindsOf(p)) for (const s of new Set(slotsOf(p.id, k))) if (s) uses[s] = (uses[s] || 0) + 1;
    const lost = new Set(missingOnes(whereIs()));
    const luck = {}, dice = (s, k) => (luck[`${s.p.id}${s.k}${k}`] ??= Math.random() * 10);
    const fits = (s, k) => {
        const own = s.theme.picks.includes(k), typed = s.theme.types.some((t) => sp(k).types.includes(t)), later = s.theme.types.some((t) => typesOf[k].has(t));
        if ((!own && !typed && !later) || s.here.has(k) || (k === "SPECIES_UNOWN" && !own)) return -Infinity;
        if (!own && W.other[k]) return -Infinity;                                       // (os de ovo só entram onde foram escolhidos)
        if (s.k !== "mato") { if (!own && !s.theme.also.includes(k)) return -Infinity; }          // (peixe de mar fica no mar)
        else if (!own && (kids[k]?.length > 3 || (sp(k).types.includes("WATER") && !s.theme.types.includes("WATER")))) return -Infinity;
        return (own ? 40 : 0) + (typed ? 22 : later ? 8 : 0) - Math.abs(rank[k] - s.at) * 30 + dice(s, k);
    };
    const take = (s, k) => { s.here.add(k); s.chosen.push(k); s.free--; uses[k] = (uses[k] || 0) + 1; };
    for (const s of spots) while (s.free) {
        let top = null, most = -Infinity;
        for (const k of pool) {
            const v = fits(s, k) + (lost.has(k) ? 14 : 0) - (uses[k] || 0) * (s.k === "mato" ? 9 : 2);
            if (v > most) { most = v; top = k; }
        }
        if (!top) {                                                                      // (acabou quem combina: repete)
            for (let i = 0; s.chosen.length && s.free; i++, s.free--) s.chosen.push(s.chosen[i]);
            break;
        }
        take(s, top);
        lost.delete(top);
    }
    // as vagas mais comuns ficam com os mais fracos, e o MAGIKARP é sempre comum
    let n = 0;
    for (const s of spots) {
        s.chosen.sort((a, b) => (b === "SPECIES_MAGIKARP") - (a === "SPECIES_MAGIKARP") || strong(a) - strong(b));
        s.list.forEach((x, i) => {
            if (x || !s.chosen.length) return;
            const k = s.chosen.shift();
            s.list[i] = k;
            auto[autoKey(s.p.id, s.k, i, k)] = 1;
            n++;
        });
        setSlots(s.p.id, s.k, s.list);
    }
    return n;
}
function doSuggest(p) {
    let n = 0;
    slot = -1;
    const undo = edit(() => { n = suggest(p); });
    ui.toast(n ? `${n} vagas sugeridas em ${p.name}.` : "Não há vaga vazia para sugerir.", "Desfazer", undo);
}

// ---- o texto que vai e volta
function toText(where) {
    const out = [HEAD, "# chance de cada vaga e quem aparece nela; \"-\" é uma vaga vazia", ""];
    for (const p of W.places) {
        const ks = kindsOf(p).filter((k) => filled(p.id, k));
        if (!ks.length && !pts[p.id]) continue;
        out.push(`${p.name}${p.note ? ` (${p.note})` : ""} [${p.id}]`);
        if (pts[p.id]) out.push(`  pontos: ${pts[p.id][0]} a ${pts[p.id][1]}`);
        for (const k of ks) out.push(`  ${SHORT[k]}: ` + slotsOf(p.id, k).map((s, i) => `${W.rates[k][i]}% ${s ? key(s) : "-"}`).join(", "));
        out.push("");
    }
    const miss = missingOnes(where);
    out.push(`# ainda sem lugar (${miss.length}): ${miss.map(key).join(", ") || "nenhum"}`);
    return out.join("\n");
}
function fromText(text) {
    if (!text.includes(HEAD)) throw new Error("não é um texto da aba Selvagens");
    const next = {}, points = {}, bad = [];
    let p = null;
    for (const line of text.split(/\r?\n/)) {
        if (/^\s*#/.test(line) || !line.trim() || line.includes(HEAD)) continue;
        const h = /\[(\w+)\]\s*$/.exec(line);
        if (h) { p = W.places.find((x) => x.id === h[1]); if (!p) bad.push(h[1]); continue; }
        const n = /^\s*pontos:\s*(\d+)\s*a\s*(\d+)\s*$/.exec(line);
        if (n) {
            const a = +n[1], b = +n[2];
            if (!p) continue;
            if (a > b || b > MAX_PTS) bad.push(line.trim());
            else if (a < p.least) bad.push(`${line.trim()} (${p.name}: só água, no mínimo ${p.least})`);
            else points[p.id] = [a, b];
            continue;
        }
        const m = /^\s*([\w ]+?):\s*(.*)$/.exec(line), k = m && Object.keys(SHORT).find((x) => SHORT[x] === m[1]);
        if (!p || !k || !kindsOf(p).includes(k)) continue;
        const names = m[2].split(",").map((s) => s.trim().replace(/^\d+%\s*/, ""));
        (next[p.id] ||= {})[k] = W.rates[k].map((_, i) => {
            const n = names[i];
            if (!n || n === "-") return "";
            if (W.other["SPECIES_" + n] === "inicial") { bad.push(`${n} (inicial não aparece em rota)`); return ""; }
            if (sp("SPECIES_" + n)) return "SPECIES_" + n;
            bad.push(n);
            return "";
        });
    }
    return { next: { plan: next, points }, bad };
}
const exportText = () => exportDialog(ui, "selvagens", toText(whereIs()));
const importText = () => importDialog(ui, "selvagens", fromText, (next) => edit(() => { plan = next.plan; pts = next.points; auto = {}; }));

// o que está na planilha dele, mato, água e pontos (data/agua.json, de tools/agua.py): no site público entra uma vez a cada versão, só nas partes vazias
// ou que ainda estão como alguma versão de antes (water.old) deixou.
// No computador eles já estão na planilha
function addWater(water) {
    if (["localhost", "127.0.0.1"].includes(location.hostname) && !new URLSearchParams(location.search).has("publico")) return;
    if (localStorage.getItem(STORE_WATER) === water.version) return;
    for (const p of W.places) for (const k of kindsOf(p)) if (water.plan[p.id]?.[k] && (!filled(p.id, k) || water.old.some((o) => slotsOf(p.id, k).join() === o[p.id]?.[k]?.join()))) setSlots(p.id, k, [...water.plan[p.id][k]]);
    for (const [id, v] of Object.entries(water.pts || {})) if (!pts[id] || pts[id].join() === water.oldPts?.[id]?.join()) pts[id] = [...v];
    localStorage.setItem(STORE_PTS, JSON.stringify(pts));
    localStorage.setItem(STORE_WATER, water.version);
    localStorage.setItem(STORE, JSON.stringify(plan));
}

// ---- a tela
function load() {
    return loading ||= Promise.all([getJson("wild.json"), getJson("ranking.json"), getJson("agua.json")]).then(([w, r, water]) => {
        W = w;
        wins = r.mons;
        parent = {}; kids = {};
        for (const e of ui.G.E.evolutions) {
            parent[e.to] = e.from;
            if (!(kids[e.from] ||= []).includes(e.to)) kids[e.from].push(e.to);
        }
        if (ui.locked) {                                              // (quem só olha vê o que está no jogo)
            plan = Object.fromEntries(W.places.map((p) => [p.id, p.now]));
            return;
        }
        try { plan = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { plan = {}; }
        try { pts = JSON.parse(localStorage.getItem(STORE_PTS)) || {}; } catch { pts = {}; }
        try { auto = JSON.parse(localStorage.getItem(STORE_AUTO)) || {}; } catch { auto = {}; }
        addWater(water);
        if (noStarters()) localStorage.setItem(STORE, JSON.stringify(plan));
        return sheetOpen("wild", ui, () => ({ plan, pts, auto }), (d) => { ({ plan, pts, auto } = d); noStarters(); save(); }, { on: () => ui.active() && !!ui.el.querySelector(".wild-points"), draw });
    }).catch((err) => { loading = null; throw err; });
}

export function wildPanel(el, ctx) {
    ui = ctx;
    ui.el = el;
    if (W && ready) return draw();
    el.innerHTML = '<p class="muted pad">Carregando os lugares…</p>';
    load().then(() => { ready = true; if (ui.active()) draw(); }, (err) => { el.innerHTML = `<p class="error pad">Não deu para carregar os lugares: ${ui.esc(err.message)}</p>`; });
}

const numbers = (on, least) => Array.from({ length: MAX_PTS + 1 }, (_, i) => (i < least ? "" : `<option ${i === on ? "selected" : ""}>${i}</option>`)).join("");
const badge = (k) => `<b class="wr" style="--w:${color(pct(k))}">${pct(k) ?? "?"}%</b>`;

// a foto do mapa: acesa só onde fica a parte marcada
let big = false;
// (o contorno: só os lados que dão para fora da área, para ela aparecer até na água marrom e nas cavernas escuras)
function outline(cells) {
    const on = new Set(cells.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => `${x + i},${y}`)));
    let d = "";
    for (const c of on) {
        const [x, y] = c.split(",").map(Number);
        if (!on.has(`${x},${y - 1}`)) d += `M${x} ${y}h1`;
        if (!on.has(`${x},${y + 1}`)) d += `M${x} ${y + 1}h1`;
        if (!on.has(`${x - 1},${y}`)) d += `M${x} ${y}v1`;
        if (!on.has(`${x + 1},${y}`)) d += `M${x + 1} ${y}v1`;
    }
    return d;
}
function photo(p) {
    const [w, h] = p.size, cells = p.where[kind], word = kindName(p, kind).split(" ")[0].toLowerCase();
    const holes = cells.map(([x, y, n]) => `M${x} ${y}h${n}v1h${-n}z`).join("");
    return `<figure class="wild-photo${big ? " big" : ""}"><button id="w-photo" aria-label="${big ? "Diminuir" : "Aumentar"} a foto do mapa" title="${big ? "Diminuir" : "Aumentar"}" style="--r:${w / h}">
        <img src="data/mapas/${p.id}.png?v=86" alt="Mapa de ${ui.esc(p.name)}" width="${w * 16}" height="${h * 16}">
        <svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path fill-rule="evenodd" d="M0 0h${w}v${h}h${-w}z${holes}"/><path class="edge" d="${outline(cells)}"/></svg></button>
      <figcaption class="muted small">Aceso: onde fica ${word === "chão" ? "o chão com selvagens" : word === "mato" ? "o mato" : p.dive ? "o fundo com selvagens" : "a água"}. Clique para ${big ? "diminuir" : "aumentar"}.${p.shallow ? " A água rasa fica apagada: dá para andar nela e não tem Pokémon." : ""}</figcaption></figure>`;
}

// quem não é o dono: só olhar. Cada Pokémon aparece uma vez, com a chance somada
function drawLocked() {
    const { el, esc, icon, $ } = ui, p = place(), ks = kindsOf(p);
    if (!ks.includes(kind)) kind = ks[0];
    const top = el.querySelector(".wild-places")?.scrollTop || 0;
    let area = "";
    const places = W.places.map((x, i) => `${x.area !== area ? `<h4>${esc(area = x.area)}</h4>` : ""}<button class="wild-place${i === at ? " on" : ""}" data-i="${i}"><span>${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ""}</span></button>`).join("");
    const span = ([a, b]) => (a === b ? `${a}` : `${a} a ${b}`), dry = ks.includes("mato"), wet = ks.some((k) => k !== "mato");
    const points = [dry && `${span(p.points)}${wet ? ` no ${p.indoor ? "chão" : "mato"}` : ""}`, wet && `${span(waterPoints(p))}${dry ? " na água" : ""}`].filter(Boolean).join(" · ");
    const sections = ks.map((k) => {
        const sum = {};
        p.now[k].forEach((s, i) => s && (sum[s] = (sum[s] || 0) + W.rates[k][i]));
        const list = Object.entries(sum).sort((a, b) => b[1] - a[1]);
        return `<section class="wild-sec${k === kind ? " on" : ""}" data-kind="${k}"><header><h3><button class="wild-show" aria-pressed="${k === kind}">${kindName(p, k)}</button></h3>${k === kind ? '<span class="muted small">aceso no mapa</span>' : '<span class="muted small">clique para ver no mapa</span>'}</header>
          <div class="wild-slots">${list.map(([s, n]) => `<div class="wild-slot"><i>${n}%</i>${sp(s) ? icon(sp(s)) : ""}<span>${esc(sp(s)?.name || key(s))}</span></div>`).join("") || '<span class="muted small">Não aparece ninguém.</span>'}</div></section>`;
    }).join("");
    el.innerHTML = `<div class="wild locked"><aside class="wild-places">${places}</aside><div class="wild-main">
        <div class="wild-head"><div><h2>${esc(p.name)}</h2><span class="muted">${esc(p.note)}</span></div></div>
        ${photo(p)}
        <p class="muted small wild-help">Quem aparece em cada lugar do jogo, e a chance de cada um. Pontos de árvore com que eles vêm: ${points}.</p>
        ${sections}</div></div>`;
    el.querySelector(".wild-places").scrollTop = top;
    for (const b of el.querySelectorAll(".wild-place")) b.onclick = () => { at = +b.dataset.i; kind = ""; drawLocked(); };
    for (const s of el.querySelectorAll(".wild-sec")) s.onclick = () => { if (kind !== s.dataset.kind) { kind = s.dataset.kind; drawLocked(); } };
    $("w-photo").onclick = () => { big = !big; drawLocked(); };
}

function draw() {
    if (ui.locked) return drawLocked();
    const { el, esc, icon } = ui, p = place(), ks = kindsOf(p);
    if (!ks.includes(kind)) { kind = ks[0]; slot = -1; }
    const keep = [".wild-places", ".wild-list"].map((s) => el.querySelector(s)?.scrollTop || 0);
    const where = whereIs(), miss = missingOnes(where);
    let area = "";
    const places = W.places.map((x, i) => {
        const n = kindsOf(x).reduce((s, k) => s + filled(x.id, k), 0), all = kindsOf(x).reduce((s, k) => s + W.rates[k].length, 0);
        const head = x.area !== area ? `<h4>${esc(area = x.area)}</h4>` : "";
        return `${head}<button class="wild-place${i === at ? " on" : ""}" data-i="${i}"><span>${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ""}</span><em class="${n === all ? "full" : n ? "some" : ""}">${n}/${all}</em></button>`;
    }).join("");
    const sections = ks.map((k) => {
        const list = slotsOf(p.id, k), n = filled(p.id, k), sum = {};
        list.forEach((s, i) => s && (sum[s] = (sum[s] || 0) + W.rates[k][i]));
        const now = [...new Set(p.now[k])];
        return `<section class="wild-sec${k === kind ? " on" : ""}" data-kind="${k}">
          <header><h3>${kindName(p, k)}</h3><span class="muted small">${n ? `${n} de ${list.length} vagas` : (p.now[k].some(Boolean) ? "vazio: fica como está no jogo" : "vazio: hoje não aparece ninguém")}</span>${n ? `<button class="ghost wild-clear">Limpar</button>` : ""}</header>
          <div class="wild-slots">${list.map((s, i) => `<div class="wild-slot${s ? "" : " empty"}${s && auto[autoKey(p.id, k, i, s)] ? " auto" : ""}${k === kind && i === slot ? " on" : ""}" data-n="${i}" ${s ? 'draggable="true"' : ""} role="button" tabindex="0" aria-label="Vaga de ${W.rates[k][i]}%${s ? ": " + esc(sp(s).name) : ", vazia"}">
              <i>${W.rates[k][i]}%</i>${s ? `${icon(sp(s))}<span>${esc(sp(s).name)}${sum[s] > W.rates[k][i] ? `<small>ao todo ${sum[s]}%</small>` : ""}</span>${auto[autoKey(p.id, k, i, s)] ? `<button class="wild-ok" title="Manter esta sugestão" aria-label="Manter ${esc(sp(s).name)}">✓</button>` : ""}<button class="wild-x" aria-label="Tirar ${esc(sp(s).name)}">✕</button>` : `<span class="muted">vazia</span>`}</div>`).join("")}</div>
          ${now.length ? `<div class="wild-now"><span class="muted small">Hoje no jogo</span>${now.map((s) => `<span title="${esc(sp(s)?.name || key(s))}">${sp(s) ? icon(sp(s), 24) : esc(key(s))}</span>`).join("")}<button class="ghost wild-use" title="Põe nas vagas os mesmos de hoje">Usar estes</button></div>` : ""}
        </section>`;
    }).join("");
    el.innerHTML = `<div class="wild">
      <aside class="wild-places">${places}</aside>
      <div class="wild-main">
        <div class="wild-head"><div><h2>${esc(p.name)}</h2><span class="muted">${esc(p.note)}</span></div>
          <div class="actions">${sheetNote()}<button id="w-suggest" class="ghost" title="Preenche as vagas vazias deste lugar">Sugerir</button><button id="w-export">Exportar</button><button id="w-import" class="ghost">Importar</button></div></div>
        ${photo(p)}
        <p class="muted small wild-help">Clique num Pokémon da lista para pôr na próxima vaga da parte marcada, ou arraste até a vaga. A mesma espécie pode ocupar várias. Vaga que sobrar vazia numa parte começada eu completo repetindo os que você pôs.</p>
        <p class="muted small wild-help"><strong>Sugerir</strong> preenche só as vagas vazias deste lugar, pelo tema e pela força. Marque ✓ nas sugestões que quer manter: clicar de novo troca as que ficaram sem ✓.</p>
        <div class="wild-points"><strong>Pontos de árvore</strong>
          <label>de <select id="w-from" aria-label="Mínimo de pontos">${numbers(pointsOf(p)[0], p.least)}</select></label>
          <label>a <select id="w-to" aria-label="Máximo de pontos">${numbers(pointsOf(p)[1], p.least)}</select></label>
          <span class="muted small">${pts[p.id] ? `${p.guess ? "sugestão" : "no jogo hoje"}: ${p.points[0]} a ${p.points[1]}` : p.guess ? "sugestão, igual ao lugar anterior" : "como está no jogo"}${pointsOf(p)[1] >= 8 ? " · aqui o selvagem pode vir com MASTERY" : ""}</span>${pts[p.id] ? `<button class="ghost" id="w-pts-back">${p.guess ? "Voltar à sugestão" : "Voltar ao do jogo"}</button>` : ""}${!p.least && ks.length > 1 && pointsOf(p)[0] < W.surfPoints ? `<span class="muted small wild-water">Só no ${p.indoor ? "chão" : "mato"}. Na água: ${waterPoints(p)[0]}${waterPoints(p)[1] > waterPoints(p)[0] ? ` a ${waterPoints(p)[1]}` : ""}, os pontos de quem já tem o SURF.</span>` : ""}</div>
        ${sections}
      </div>
      <aside class="wild-pick">
        <div class="wild-filters">
          <input id="w-q" placeholder="Procurar pelo nome ou número" value="${esc(F.q)}">
          <select id="w-type" aria-label="Tipo"><option value="">Todos os tipos</option>${ui.types.map((t) => `<option ${t === F.type ? "selected" : ""}>${t}</option>`).join("")}</select>
          <select id="w-gen" aria-label="Geração"><option value="">Todas as gerações</option>${[1, 2, 3, 4].map((g) => `<option value="${g}" ${+F.gen === g ? "selected" : ""}>Geração ${g}</option>`).join("")}</select>
          <select id="w-form" aria-label="Formas">${[["", "Todas as formas"], ["first", "Só a primeira forma"], ["evolved", "Só as evoluções"]].map(([v, t]) => `<option value="${v}" ${v === F.form ? "selected" : ""}>${t}</option>`).join("")}</select>
          <select id="w-sort" aria-label="Ordem">${[["end", "Vitórias da forma final"], ["own", "Vitórias dele mesmo"], ["weak", "Mais fracos primeiro"], ["dex", "Número"]].map(([v, t]) => `<option value="${v}" ${v === F.sort ? "selected" : ""}>${t}</option>`).join("")}</select>
          <label class="small"><input type="checkbox" id="w-missing" ${F.missing ? "checked" : ""}> Só os ${miss.length} ainda sem lugar</label>
        </div>
        <div class="wild-list"></div>
      </aside></div>`;
    drawList(where, miss);
    wire(where, miss);
    [".wild-places", ".wild-list"].forEach((s, i) => { el.querySelector(s).scrollTop = keep[i]; });
}

function drawList(where, miss) {
    const { el, esc, icon, typeChip, G } = ui, q = F.q.trim().toUpperCase(), lost = new Set(miss);
    const genOf = (d) => (d <= 151 ? 1 : d <= 251 ? 2 : d <= 386 ? 3 : 4);
    const end = (k) => pct(best(k) || k) ?? 0;
    // o nome acha a família inteira; o tipo é o do próprio Pokémon (ou, só com as primeiras formas na lista, o de quem ele vira)
    const named = (f) => !q || sp(f).name.toUpperCase().includes(q) || String(sp(f).dex) === q, typed = (f) => !F.type || sp(f).types.includes(F.type);
    const kin = (k) => family(rootOf(k));
    const lostRoots = new Set([...lost].map(rootOf));
    const list = Object.keys(G.E.species).filter((k) => !barred(k) && (!F.form || isFirst(k) === (F.form === "first")) && (!F.missing || lostRoots.has(rootOf(k)))
        && (!F.gen || genOf(sp(k).dex) === +F.gen) && kin(k).some(named) && (F.form === "first" ? family(k).some(typed) : typed(k)));
    // (empatados ficam por família, da primeira forma à última)
    const tie = (a, b) => sp(rootOf(a)).dex - sp(rootOf(b)).dex || stage(a) - stage(b) || sp(a).dex - sp(b).dex;
    const by = { end: (a, b) => end(b) - end(a), own: (a, b) => (pct(b) ?? 0) - (pct(a) ?? 0), weak: (a, b) => end(a) - end(b), dex: (a, b) => sp(a).dex - sp(b).dex }[F.sort];
    list.sort((a, b) => by(a, b) || tie(a, b));
    el.querySelector(".wild-list").innerHTML = list.map((k) => {
        const b = best(k), used = [...(where[k] || [])];
        const notes = [isFirst(k) ? "" : `evolui de ${sp(parent[k]).name}`, W.other[k] ? `já vem de ${W.other[k]}` : "", used.length ? `em ${used.slice(0, 3).join(", ")}${used.length > 3 ? ` e mais ${used.length - 3}` : ""}` : ""].filter(Boolean).join(" · ");
        return `<button class="wild-mon${used.length ? " used" : ""}" data-k="${k}" draggable="true">${icon(sp(k))}<span><strong>${esc(sp(k).name)}</strong> ${badge(k)}${b ? `<small>→ ${esc(sp(b).name)} ${badge(b)}</small>` : ""}${notes ? `<small class="muted">${esc(notes)}</small>` : ""}</span><div class="pick-types">${[...new Set(sp(k).types)].map(typeChip).join("")}</div></button>`;
    }).join("") || '<p class="muted pad">Nenhum Pokémon com esses filtros.</p>';
    for (const b of el.querySelectorAll(".wild-mon")) {
        b.onclick = () => put(b.dataset.k);
        b.ondragstart = (e) => e.dataTransfer.setData("text/plain", b.dataset.k);
    }
}

function wire(where, miss) {
    const { el, $, toast } = ui, id = place().id;
    for (const b of el.querySelectorAll(".wild-place")) b.onclick = () => { at = +b.dataset.i; kind = ""; slot = -1; draw(); };
    $("w-photo").onclick = () => { big = !big; draw(); };
    $("w-export").onclick = () => (Object.keys(plan).length || Object.keys(pts).length ? exportText() : toast("Ponha pelo menos um Pokémon num lugar, ou mude os pontos de um, antes de exportar."));
    $("w-import").onclick = importText;
    $("w-suggest").onclick = () => doSuggest(place());
    $("w-from").onchange = (e) => { const p = place(), a = +e.target.value; edit(() => setPoints(p, a, Math.max(a, pointsOf(p)[1]))); };
    $("w-to").onchange = (e) => { const p = place(), b = +e.target.value; edit(() => setPoints(p, Math.min(b, pointsOf(p)[0]), b)); };
    if ($("w-pts-back")) $("w-pts-back").onclick = () => edit(() => { delete pts[place().id]; });
    const filter = (i, ev, f, get) => { $(i)[ev] = (e) => { F[f] = get(e.target); drawList(where, miss); el.querySelector(".wild-list").scrollTop = 0; }; };
    filter("w-q", "oninput", "q", (t) => t.value);
    filter("w-type", "onchange", "type", (t) => t.value);
    filter("w-gen", "onchange", "gen", (t) => t.value);
    filter("w-form", "onchange", "form", (t) => t.value);
    filter("w-sort", "onchange", "sort", (t) => t.value);
    filter("w-missing", "onchange", "missing", (t) => t.checked);
    for (const sec of el.querySelectorAll(".wild-sec")) {
        const k = sec.dataset.kind;
        sec.onclick = () => { if (kind !== k) { kind = k; slot = -1; draw(); } };
        const clear = sec.querySelector(".wild-clear"), use = sec.querySelector(".wild-use");
        if (clear) clear.onclick = (e) => { e.stopPropagation(); slot = -1; toast(`${kindName(place(), k)} limpo.`, "Desfazer", edit(() => setSlots(id, k, []))); };
        if (use) use.onclick = (e) => {
            e.stopPropagation();
            kind = k; slot = -1;
            toast("Entraram os de hoje.", "Desfazer", edit(() => setSlots(id, k, place().now[k].map((s) => (sp(s) ? s : "")))));
        };
        for (const s of sec.querySelectorAll(".wild-slot")) {
            const i = +s.dataset.n;
            s.onclick = (e) => { e.stopPropagation(); slot = kind === k && slot === i ? -1 : i; kind = k; draw(); };
            s.onkeydown = (e) => { if (e.target === s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); s.click(); } };
            const x = s.querySelector(".wild-x"), ok = s.querySelector(".wild-ok");
            if (ok) ok.onclick = (e) => { e.stopPropagation(); edit(() => { delete auto[autoKey(id, k, i, slotsOf(id, k)[i])]; }); };
            if (x) x.onclick = (e) => { e.stopPropagation(); kind = k; slot = -1; const l = [...slotsOf(id, k)]; l[i] = ""; edit(() => setSlots(id, k, l)); };
            s.ondragstart = (e) => e.dataTransfer.setData("text/plain", `slot:${k}:${i}`);
            s.ondragover = (e) => { e.preventDefault(); s.classList.add("over"); };
            s.ondragleave = () => s.classList.remove("over");
            s.ondrop = (e) => {
                e.preventDefault();
                const d = e.dataTransfer.getData("text/plain"), m = /^slot:(\w+):(\d+)$/.exec(d);
                kind = k;
                if (!m) return sp(d) && put(d, k, i);
                if (m[1] === k) { const l = [...slotsOf(id, k)]; [l[i], l[m[2]]] = [l[m[2]], l[i]]; slot = -1; edit(() => setSlots(id, k, l)); }
                else put(slotsOf(id, m[1])[m[2]], k, i);
            };
        }
    }
}
