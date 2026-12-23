// A aba X1: um Pokémon do seu time contra a melhor montagem do ranking (data/ranking.json, feito em remnant-ranking/).
import { ROLES, NODES, NATURES, STATS } from "./engine.js?v=38";
import { battle, fighter, trial, pickMoves, rng } from "./battle.js?v=38";

let data = null, loading = null, X = null, ui = null, root = null;
let foeKey = sessionStorage.getItem("remnant-x1") || "", list = 0;
let seed = 7, duel = null;          // (duel: { seed, picks } da luta turno a turno)
const cache = new Map();
const KIND = { brn: "queimado", par: "paralisado", psn: "envenenado", tox: "muito envenenado", slp: "dormindo", frz: "congelado" };

// O jogo com as megas dentro, sem mexer no do resto do site (elas não entram na lista de escolher Pokémon)
function withMegas(G) {
    const species = { ...G.E.species };
    for (const [k, m] of Object.entries(data.megas)) species[k] = { ...species[m.base], stats: m.stats, types: m.types, abilities: m.abilities, mega: m.base };
    const g = Object.create(G);
    g.E = { ...G.E, species };
    return g;
}
const nameOf = (k) => {
    const sp = X.E.species[k];
    return !sp.mega ? sp.name : sp.name + (k.endsWith("_PRIMAL") ? " PRIMAL" : " MEGA" + (/_MEGA_([XYZ])$/.exec(k)?.[1] ? " " + k.slice(-1) : ""));
};

const defaultSex = (sp) => (sp.gender === 255 || sp.gender === 254 ? sp.gender : 0);

// O adversário com os pontos e as insígnias de quem joga: refaz a montagem do ranking até onde dá, e gasta o que sobrar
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

export function x1Panel(el, ctx) {
    ui = ctx;
    root = el;
    if (!data) {
        el.innerHTML = '<div class="panel"><p class="muted">Carregando o ranking…</p></div>';
        load().then(() => { if (root === el && ui.$("tab-x1").classList.contains("on")) draw(); },
            (err) => { el.innerHTML = `<p class="error pad">Não deu para carregar o ranking: ${ui.esc(err.message)}</p>`; });
        return;
    }
    draw();
}

function mine() {
    const { G, mon, state, mates } = ui;
    const sp = G.E.species[state.species], stats = G.stats(state, mon.nature), moves = pickMoves(G, state, stats, mon.moves);
    const F = fighter(X, mon.nick || sp.name, state, stats, moves, mon.ability, mon.item, mates, mon.gender);
    return { sp, stats, moves, state, F, filled: moves.filter((m) => !mon.moves.includes(m)) };
}

let last = "";
function draw() {
    const { $, esc, icon, typeChip, settings, mon } = ui;
    if (data.trees !== ui.G.R.trees) { root.innerHTML = '<div class="panel"><p>As árvores mudaram e o ranking ainda é o antigo. O X1 volta quando ele for refeito.</p></div>'; return; }
    const me = mine();
    if (!data.mons[foeKey]) foeKey = "";
    const foe = foeKey ? foeFor(X, data, foeKey, settings) : null;
    const now = JSON.stringify([me.state, me.stats, me.moves, me.F.ability, mon.item, me.F.name, me.F.mates, foeKey, settings]);
    if (now !== last) { last = now; duel = null; seed = 7; }
    const card = (name, sp, tag, state, ability, nature, stats, moves, extra) => `<div class="panel x1-card">
        <div class="x1-head">${icon(sp, 56)}<div><h3>${esc(name)} ${[...new Set(sp.types)].map(typeChip).join("")}</h3>${tag}</div></div>
        <p class="muted small">${state.role ? ROLES[state.role].key : "sem classe"} · ${esc(X.E.abilities[ability]?.name || "sem habilidade")} · ${NATURES[nature]}</p>
        <p class="muted small">${STATS.map((s, i) => `${s} <b>${stats[i]}</b>`).join(" · ")}</p>
        <ul class="x1-moves">${moves.map((m) => `<li title="${esc(X.E.moves[m].desc)}">${typeChip(X.E.moves[m].type)}<b>${esc(X.E.moves[m].name)}</b></li>`).join("")}</ul>${extra}</div>`;
    const left = card(me.F.name, me.sp, '<span class="x1-tag up">do seu time</span>', me.state, me.F.ability, mon.nature, me.stats, me.moves,
        `<p class="muted small">${me.filled.length ? `Completei os golpes que faltavam: ${me.filled.map((m) => esc(X.E.moves[m].name)).join(", ")}. ` : ""}Para trocar, escolha outro na lista do time.</p>`);
    if (!foe) {
        root.innerHTML = `<div class="x1-vs">${left}<div class="panel x1-mid"><p class="muted">contra</p></div><div class="panel x1-card x1-none"><p>Escolha o adversário. Ele vem com a melhor montagem do ranking.</p><button id="x1-pick">Escolher adversário</button></div></div>`;
        $("x1-pick").onclick = openRank;
        return;
    }
    const fsp = X.E.species[foe.species], foeName = nameOf(foe.species);
    const [pos, pct] = data.mons[foeKey].rank[0];
    const same = foeName === me.F.name;
    const F = fighter(X, same ? foeName + " (adv.)" : foeName, foe.state, foe.stats, foe.moves, foe.ability, "", 3, foe.gender ?? defaultSex(fsp));
    const right = card(foeName, fsp, `<span class="x1-tag down">${data.old ? "do ranking anterior" : `nº ${pos} do ranking com tudo · ${pct}%`}</span>`, foe.state, foe.ability, foe.nature, foe.stats, foe.moves,
        `${foe.there ? "" : `<p class="small">Com os pontos e as insígnias escolhidos, ${esc(nameOf(foeKey))} ainda não evoluiu até o fim.</p>`}
        <div class="x1-btns"><button id="x1-pick" class="ghost">Trocar adversário</button><button id="x1-copy" class="ghost">Copiar montagem</button></div>`);
    if (!cache.has(now)) {
        if (cache.size > 60) cache.clear();
        cache.set(now, trial(X, me.F, F, 600));
    }
    const r = cache.get(now), win = Math.round(r.win * 100), draws = Math.round(r.draw * 100);
    const a = me.stats[3], b = foe.stats[3];
    root.innerHTML = `<div class="x1-vs">${left}
        <div class="panel x1-mid"><p class="muted">você vence</p><div class="x1-big ${win >= 50 ? "up" : "down"}">${win}%</div>
            <p class="muted">${r.turns.toFixed(1).replace(".", ",")} turnos em média${draws ? `<br>${draws}% sem vencedor` : ""}<br>${a > b ? "você tem mais SPEED" : a < b ? "ele tem mais SPEED" : "mesmo SPEED"}</p>
            <button id="x1-duel">${duel ? "Recomeçar a luta" : "Lutar turno a turno"}</button></div>${right}</div>
        <div class="panel" id="x1-fight"></div>
        <p class="muted small">600 lutas de 1 contra 1, sem troca. O adversário não usa item e tem os mesmos pontos e insígnias que você escolheu no topo. ${data.old ? "A luta já usa as regras novas. As montagens dos adversários e a ordem da lista ainda são do ranking anterior, que está sendo refeito. " : "A posição e a % do ranking são com 8 insígnias e 12 pontos. "}É uma estimativa: nem todo efeito do jogo entra na conta.</p>`;
    $("x1-pick").onclick = openRank;
    $("x1-copy").onclick = () => {
        const e = data.mons[foeKey];
        ui.copy({ ...e, history: foe.history, moves: foe.moves, ability: foe.ability, name: X.E.species[foe.species].name });
    };
    $("x1-duel").onclick = () => { duel = { seed: Math.floor(Math.random() * 1e9), picks: [] }; draw(); $("x1-fight").scrollIntoView({ block: "nearest" }); };
    fight(me.F, F, me.sp, fsp);
}

function fight(A, B, asp, bsp) {
    const { $, esc, icon, typeChip } = ui, box = $("x1-fight"), log = [];
    if (!duel) {
        battle(X, A, B, rng(seed), log);
        box.innerHTML = `<div class="x1-bar"><h3>Uma luta para ler</h3><button id="x1-other" class="ghost">Ver outra luta</button></div><pre class="log">${log.map(esc).join("\n")}</pre>`;
        $("x1-other").onclick = () => { seed = Math.floor(Math.random() * 1e9); fight(A, B, asp, bsp); };
        return;
    }
    const r = battle(X, A, B, rng(duel.seed), log, duel.picks);
    const SHORT = ["", "ATK", "DEF", "SPE", "SPA", "SPD"];
    const hp = (f, s, sp) => {
        const pct = Math.max(s.hp > 0 ? 1 : 0, Math.round((100 * s.hp) / s.max));
        const notes = [KIND[s.status], s.conf && "confuso", s.seed && "semeado", s.sub && "com substituto", ...s.stage.map((n, i) => n && i && `${SHORT[i]} ${n > 0 ? "+" : "−"}${Math.abs(n)}`)].filter(Boolean);
        return `<div class="x1-hp">${icon(sp, 40)}<div><b>${esc(f.name)}</b> <small class="muted">${s.hp}/${s.max}</small><div class="fight-bar"><i style="width:${pct}%"></i></div><small class="muted">${notes.join(" · ") || "&nbsp;"}</small></div></div>`;
    };
    const end = r.pending ? "" : `<p class="headline ${r.won === 0 ? "up" : "down"}">${r.won === 0 ? "Você venceu!" : r.won === 1 ? "Você perdeu." : "Ninguém venceu."}</p>`;
    box.innerHTML = `<div class="x1-bar"><h3>${r.pending ? `Turno ${r.turn}: escolha o golpe` : "Fim da luta"}</h3></div>
        <div class="x1-sides">${hp(A, r.sides[0], asp)}${hp(B, r.sides[1], bsp)}</div>${end}
        ${r.pending ? `<div class="x1-picks">${r.options.map((o) => { const m = X.E.moves[o.k]; return `<button class="ghost" data-k="${o.k}" ${o.ok ? "" : "disabled"} title="${esc(m.desc)}">${typeChip(m.type)}<b>${esc(m.name)}</b><small>${m.cat === "X" ? "status" : o.share > 0 ? `tira cerca de ${Math.max(1, Math.round(o.share * 100))}%` : "não faz efeito"}</small></button>`; }).join("")}</div>` : ""}
        ${log.length ? `<pre class="log" id="x1-log">${log.map(esc).join("\n")}</pre>` : ""}`;
    const l = $("x1-log");
    if (l) l.scrollTop = l.scrollHeight;
    for (const btn of box.querySelectorAll("[data-k]")) btn.onclick = () => { duel.picks.push(btn.dataset.k); fight(A, B, asp, bsp); $("x1-fight").querySelector("[data-k]:not(:disabled)")?.focus({ preventScroll: true }); };
}

// A lista do ranking, da melhor para a pior
function openRank() {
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
    const out = Object.entries(data.mons).filter(([k, m]) => m.rank[list] && (!q || nameOf(k).includes(q) || X.E.species[k].types.includes(q))).sort((a, b) => (nameOf(b[0]) === q) - (nameOf(a[0]) === q) || a[1].rank[list][0] - b[1].rank[list][0]);
    $("x1-rank").innerHTML = out.map(([k, m]) => { const sp = X.E.species[k]; return `<button class="pick" data-k="${k}">${icon(sp).replace("<img ", '<img loading="lazy" ')}<span>${esc(nameOf(k))}${data.old ? "" : `<small class="later">nº ${m.rank[list][0]} · ${m.rank[list][1]}%</small>`}</span><div class="pick-types">${[...new Set(sp.types)].map(typeChip).join("")}</div></button>`; }).join("") || '<p class="muted pad">Nenhum Pokémon com esse nome.</p>';
    for (const b of $("x1-rank").querySelectorAll(".pick")) b.onclick = () => { foeKey = b.dataset.k; sessionStorage.setItem("remnant-x1", foeKey); $("x1-picker").close(); draw(); };
}
