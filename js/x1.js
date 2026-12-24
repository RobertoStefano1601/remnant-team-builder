// Os adversários prontos das abas X1 e Batalha (data/ranking.json, feito em remnant-ranking/) e a lista para escolher um. As lutas são do motor do jogo (arena.js)
import { NODES } from "./engine.js?v=43";
import { pickMoves } from "./battle.js?v=43";
import { itemFor } from "./arena.js?v=43";

let data = null, loading = null, X = null, ui = null, list = 0;

// O jogo com as megas dentro, sem mexer no do resto do site (elas não entram na lista de escolher Pokémon)
function withMegas(G) {
    const species = { ...G.E.species };
    for (const [k, m] of Object.entries(data.megas)) species[k] = { ...species[m.base], stats: m.stats, types: m.types, abilities: m.abilities, mega: m.base };
    const g = Object.create(G);
    g.E = { ...G.E, species };
    return g;
}
export const nameOf = (k) => {
    const sp = X.E.species[k];
    return !sp.mega ? sp.name : sp.name + (k.endsWith("_PRIMAL") ? " PRIMAL" : " MEGA" + (/_MEGA_([XYZ])$/.exec(k)?.[1] ? " " + k.slice(-1) : ""));
};

// O adversário com os pontos e as insígnias de quem joga: refaz a montagem pronta até onde dá, e gasta o que sobrar
export function foeFor(g, d, key, settings) {
    const e = d.mons[key], real = g.E.species[key].mega || key;
    const r = g.replay(e.start, settings, e.gender, e.history, e.nature);
    let state = r.state;
    const history = [...r.kept];
    for (let guard = 0; guard < 40 && g.points(state, settings) > 0; guard++) {
        const layout = g.treeOf(state.species).layout;
        let best = null, bestSum = -1;
        for (let id = 0; id < NODES; id++) {
            const kind = layout.nodes[id].kind;
            if (["MASTERY", "SWAP", "EVOLVE", "ROLE"].includes(kind) || !g.isReachable(state, settings, id, e.gender)) continue;
            for (const choice of [0, 1]) {
                const next = g.apply(state, settings, e.gender, { id, choice });
                const sum = next ? g.stats(next, e.nature).reduce((a, b) => a + b) : -1;
                if (sum > bestSum) { best = { action: { id, choice }, next }; bestSum = sum; }
            }
        }
        if (!best) break;
        state = best.next;
        history.push(best.action);
    }
    const there = state.species === real;
    const species = there ? key : state.species, sp = g.E.species[species];
    state = { ...state, species };
    const stats = g.stats(state, e.nature);
    const known = [...g.treeMoves(state), ...sp.tms];
    const moves = pickMoves(g, state, stats, e.moves.filter((m) => known.includes(m)));
    const ability = sp.abilities.includes(e.ability) ? e.ability : sp.abilities[0] || "";
    return { key, species, state, stats, moves, ability, history, start: e.start, nature: e.nature, gender: e.gender, there };
}

function load() {
    return loading ||= fetch("data/ranking.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("ranking.json " + r.status); return r.json(); })
        .then((d) => { data = d; X = withMegas(ui.G); }).catch((err) => { loading = null; throw err; });
}

// Para a aba Batalha: os mesmos adversários, e a mesma lista para escolher um
export function ready(ctx) { ui = ctx; return load().then(() => ({ data, X })); }
let onPick = null;
export function pickOne(ctx, fn) { ui = ctx; openRank(fn); }

// O adversário pronto, como o motor precisa dele: a mega entra na forma normal, com a pedra
export function foeSpec(key, settings, used) {
    const f = foeFor(X, data, key, settings), E = X.E, real = E.species[f.species].mega || f.species;
    const spec = { species: real, icon: E.species[f.species], name: nameOf(f.species), state: { ...f.state, species: real }, stats: f.stats, moves: f.moves, nature: f.nature, gender: f.gender, from: f };
    const own = E.species[real].abilities;
    spec.ability = own.includes(f.ability) ? f.ability : own[0] || "";
    spec.item = itemFor(E, f.species, spec, used);
    used.add(spec.item);
    return spec;
}

// A lista de adversários, na ordem da Pokédex
function openRank(fn) {
    onPick = fn;
    const { $ } = ui;
    $("x1-search").value = "";
    $("x1-list").value = String(list);
    $("x1-search").oninput = rows;
    $("x1-search").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("x1-rank").querySelector(".pick")?.click(); } };
    $("x1-list").onchange = () => { list = +$("x1-list").value; rows(); };
    rows();
    $("x1-picker").showModal();
    $("x1-search").focus();
}
function rows() {
    const { $, esc, icon, typeChip } = ui, q = $("x1-search").value.trim().toUpperCase();
    const out = Object.entries(data.mons).filter(([k, m]) => m.rank[list] && (!q || nameOf(k).includes(q) || X.E.species[k].types.includes(q))).sort((a, b) => (nameOf(b[0]) === q) - (nameOf(a[0]) === q) || X.E.species[a[0]].dex - X.E.species[b[0]].dex || a[0].length - b[0].length);
    $("x1-rank").innerHTML = out.map(([k]) => { const sp = X.E.species[k]; return `<button class="pick" data-k="${k}">${icon(sp).replace("<img ", '<img loading="lazy" ')}<span>${esc(nameOf(k))}</span><div class="pick-types">${[...new Set(sp.types)].map(typeChip).join("")}</div></button>`; }).join("") || '<p class="muted pad">Nenhum Pokémon com esse nome.</p>';
    for (const b of $("x1-rank").querySelectorAll(".pick")) b.onclick = () => { $("x1-picker").close(); onPick(b.dataset.k); };
}
