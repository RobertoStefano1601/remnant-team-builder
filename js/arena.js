// O motor de batalha do jogo para o site inteiro: prepara os Pokémon, joga lutas e mede vitórias (a luta em si está no fight-worker.js)
import { pickMoves } from "./battle.js?v=43";
import { translate } from "./fight-text.js?v=43";

export let info = null, byId = null, back = null;      // (data/battle.json; os números do jogo e o nome de cada coisa)
let loading = null;

export function loadInfo() {
    return loading ||= fetch("data/battle.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("battle.json " + r.status); return r.json(); }).then((d) => {
        info = d;
        byId = { SPECIES: {}, MOVE: {}, ABILITY: {} };
        for (const [k, id] of Object.entries(d.ids)) byId[k.split("_")[0]][id] ??= k;
        back = Object.fromEntries(Object.entries(d.items).map(([n, id]) => [id, n]));
        info.lower = Object.fromEntries(Object.keys(d.items).map((n) => [n.toLowerCase(), n]));
    }).catch((err) => { loading = null; throw err; });
}

export const itemKey = (text) => info.lower[(text || "").trim().toLowerCase()] || "";

// Um motor pronto para receber lutas
export function openWorker(onData) {
    return loadInfo().then(() => new Promise((ok, no) => {
        const w = new Worker(new URL("./fight-worker.js?v=43", import.meta.url), { type: "module" });
        w.onerror = (e) => { no(new Error(e.message || "o motor não abriu")); onData({ type: "error", text: e.message || "o motor não abriu" }); };
        w.onmessage = ({ data }) => {
            if (data.type === "ready") return ok(w);
            if (data.type === "error") no(new Error(data.text));
            onData(data);
        };
        w.postMessage({ type: "load", url: new URL("../data/battle.bin?v=43", import.meta.url).href, info: { sym: info.sym, chars: info.chars } });
    }));
}

// ---------------------------------------------------------------- os Pokémon

// (um Pokémon do time, como o motor precisa dele)
export function specOf(G, mon, settings, item) {
    const { state } = G.replay(mon.start, settings, mon.gender === 255 ? undefined : mon.gender, mon.history, mon.nature);
    const sp = G.E.species[state.species], stats = G.stats(state, mon.nature), moves = pickMoves(G, state, stats, mon.moves);
    return { species: state.species, icon: sp, name: sp.name, state, stats, moves, ability: sp.abilities.includes(mon.ability) ? mon.ability : sp.abilities[0] || "", nature: mon.nature, gender: mon.gender, item, filled: moves.filter((m) => !mon.moves.includes(m)).length };
}

// Um item que combina com a montagem, sem repetir no time
export function itemFor(E, key, spec, used) {
    if (info.stones[key]) return info.stones[key];
    const hits = spec.moves.filter((m) => E.moves[m].power), special = hits.filter((m) => E.moves[m].cat === "S").length * 2 > hits.length;
    const s = spec.stats, bulk = s[0] + s[2] + s[5], fast = s[3] >= 120;
    const list = bulk >= 420 ? ["Leftovers", "Sitrus Berry", "Lum Berry", "Rocky Helmet"] : hits.length === 4 ? [special ? "Choice Specs" : "Choice Band", fast ? "Life Orb" : "Choice Scarf", "Expert Belt"] : fast ? ["Focus Sash", "Life Orb", "Expert Belt"] : ["Life Orb", "Lum Berry", "Sitrus Berry"];
    return [...list, special ? "Wise Glasses" : "Muscle Band", "Leftovers", "Sitrus Berry", "Lum Berry", "Life Orb", "Expert Belt", "Shell Bell", "Scope Lens"].find((n) => info.items[n] && !used.has(n)) || "";
}

// (sem sexo, só fêmea ou só macho: o da espécie; um sexo impossível prenderia o motor)
function sexOf(p) {
    const g = p.icon.gender;
    return g === 255 || g === 254 || g === 0 ? g : p.gender === 254 ? 254 : p.gender === 0 ? 0 : 255;
}

const SIZE = 2 * 6 * 36;
export function pack(teams) {
    const out = new Uint8Array(SIZE), dv = new DataView(out.buffer), id = (k) => info.ids[k] || 0;
    teams.forEach((team, side) => team.slice(0, 6).forEach((p, i) => {
        const o = (side * 6 + i) * 36, s = p.state;
        dv.setUint16(o, id(p.species), true); dv.setUint16(o + 2, id(p.ability), true);
        for (let j = 0; j < 4; j++) dv.setUint16(o + 4 + j * 2, id(p.moves[j]), true);
        dv.setUint32(o + 12, s.nodes, true); dv.setUint32(o + 16, s.choices, true); dv.setUint32(o + 20, s.special || 0, true);
        out.set([s.swaps, s.role, s.lean, +(s.guard === 2), +(s.power === 2), p.nature, sexOf(p), ((p.friend ?? 255) + 1) & 255], o + 24);
        dv.setUint16(o + 32, info.items[p.item] || 0, true);
    }));
    return out;
}

// ---------------------------------------------------------------- medir: a IA do jogo nos dois lados, muitas vezes

const cores = navigator.hardwareConcurrency || 2, CREW = Math.min(cores >= 8 ? 3 : cores >= 4 ? 2 : 1, matchMedia("(max-width: 900px)").matches ? 2 : 3);
const crew = [], queue = [], CHUNK = 10;

function next(c) {
    while (queue.length && queue[0].job.dropped) queue.shift();
    c.task = queue.shift() || null;
    if (c.task) c.w.postMessage({ type: "sim", teams: c.task.teams, n: c.task.n, seed: Math.floor(Math.random() * 0x7fffffff), log: !!c.task.log });
}
function hire() {
    if (crew.length >= CREW || crew.length >= queue.length) return;
    const c = { w: null, task: null };
    crew.push(c);
    const gone = (err) => { crew.splice(crew.indexOf(c), 1); c.w?.terminate(); c.task?.job.fail(err); if (!crew.length) for (const t of queue.splice(0)) t.job.fail(err); };
    openWorker((data) => {
        if (data.type === "error") return gone(new Error(data.text));
        const t = c.task;
        next(c);
        t.job.got(data);
    }).then((w) => { c.w = w; next(c); }, gone);
}
// (first: o que está na tela passa na frente da análise do time)
function add(tasks, first) {
    if (first) queue.unshift(...tasks); else queue.push(...tasks);
    for (const c of crew) if (c.w && !c.task) next(c);
    for (let i = 0; i < CREW; i++) hire();
}

// n lutas de a contra b: { win, draw, turns, n }. onStep recebe a parcial; drop() desiste
export function measure(a, b, n, onStep, first = false) {
    const teams = pack([[a], [b]]), sum = { win: 0, draw: 0, turns: 0, n: 0 }, job = { dropped: false };
    const out = () => ({ win: sum.win / sum.n, draw: sum.draw / sum.n, turns: sum.turns / sum.n, n: sum.n });
    const done = new Promise((ok, no) => {
        job.fail = no;
        job.got = (r) => { sum.win += r.win; sum.draw += r.draw; sum.turns += r.turns; sum.n += r.n; if (job.dropped) return; if (sum.n >= n) ok(out()); else onStep?.(out()); };
    });
    const tasks = [];
    for (let left = n; left > 0; left -= CHUNK) tasks.push({ job, teams, n: Math.min(CHUNK, left) });
    add(tasks, first);
    return { done, drop() { job.dropped = true; } };
}

// Uma luta inteira para ler, já em português
export function readFight(a, b) {
    return loadInfo().then(() => new Promise((ok, no) => add([{ job: { got: (r) => ok(sentences(r.events, [a, b], r.over, { hp: [null, null], names: [a.name, b.name] })), fail: no }, teams: pack([[a], [b]]), n: 1, log: true }], true)));
}

// O que o motor contou, em frases: { text, side? } e { head }
export function sentences(events, names, over, state = { hp: [null, null], names: ["", ""] }) {
    const log = [];
    for (const e of events) {
        if (e.turn !== undefined) log.push({ head: `Turno ${e.turn}` });
        else if (e.text !== undefined) {
            const { text } = translate(e.text);
            if (text) log.push({ text });
        } else if (e.into !== undefined) {
            state.hp[e.who] = e.hp;
            state.names[e.who] = typeof names === "function" ? names(e.species) : names[e.who].name;
        } else {
            const was = state.hp[e.who];
            if (was !== null && was !== e.hp) {
                const pc = Math.round((100 * Math.abs(was - e.hp)) / e.max);
                log.push({ side: e.who, text: `${state.names[e.who]} ${e.hp < was ? "perdeu" : "recuperou"} ${pc || "menos de 1"}% do HP${e.who === 0 ? ` (${e.hp}/${e.max})` : ""}` });
            }
            state.hp[e.who] = e.hp;
        }
    }
    if (over) log.push({ head: over === "win" ? "Você venceu" : over === "lose" ? "Você perdeu" : "Ninguém venceu" });
    return log;
}
export const logHtml = (log, esc) => log.map((l) => (l.head ? `<h4>${l.head}</h4>` : `<p${l.side !== undefined ? ' class="muted"' : ""}>${esc(l.text)}</p>`)).join("");
