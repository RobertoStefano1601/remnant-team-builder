// A aba Batalha: o seu time contra outro, jogado pela IA dos treinadores do jogo.
// As regras não estão aqui: quem luta é o motor do próprio jogo (data/battle.bin), dentro do fight-worker.js
import { STATS, NATURES, ROLES, NODES, has as open } from "./engine.js?v=84";
import { pickMoves } from "./battle.js?v=84";
import { ready, nameOf, pickOne, foeSpec } from "./x1.js?v=84";
import { info, byId, back, loadInfo, openWorker, itemKey, specOf, pack, sentences, logHtml } from "./arena.js?v=84";

const STORE = "remnant-battle-foe";
const TYPES = ["", "NORMAL", "FIGHTING", "FLYING", "POISON", "GROUND", "ROCK", "BUG", "GHOST", "STEEL", "MYSTERY", "FIRE", "WATER", "GRASS", "ELECTRIC", "PSYCHIC", "ICE", "DRAGON", "DARK", "FAIRY"];
const STAGE = ["ATK", "DEF", "SPA", "SPD", "SPE", "precisão", "evasão"];
let ui = null, root = null, pool = null, loading = null;
let foe = null, look = 0;                  // (o adversário da aba Batalha: { keys } sorteado, { paste } importado, { gym } um líder do jogo ou { trainer } vindo da aba Treinadores; look: qual dos seis dele a ficha mostra)
let leaders = [];                          // (data/leaders.json: os 8 líderes, como estão no jogo)
let fight = null, worker = null, error = "";

// ---------------------------------------------------------------- os dados

function load() {
    const gyms = fetch("data/leaders.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("leaders.json " + r.status); return r.json(); });
    return loading ||= Promise.all([ready(ui), gyms, loadInfo()]).then(([x, l]) => {
        pool = x;
        leaders = l;
        try { foe = JSON.parse(localStorage.getItem(STORE)); } catch { foe = null; }
        knowLeader();
        if (!foe?.keys?.every((k) => pool.data.mons[k]) && !foe?.paste && !foe?.trainer && !leaderOf(foe)) draft(ui.team.mons.length || 6);
    }).catch((err) => { loading = null; throw err; });
}

const speciesOf = (id) => {
    const k = byId.SPECIES[id], sp = pool.X.E.species[k];
    return { key: k, name: sp ? nameOf(k) : (k || "").slice(8).replace(/_/g, " "), sp };
};

// ---------------------------------------------------------------- o adversário

const pickRandom = (l) => l[Math.floor(Math.random() * l.length)];
// (n Pokémon ao acaso, sem repetir, com montagem que ganha pelo menos metade das lutas; no máximo uma MEGA)
function draft(n) {
    const E = pool.X.E.species, all = Object.entries(pool.data.mons).filter(([k, m]) => m.rank[0]?.[1] >= 50 && (!E[k].mega || info.stones[k])).map(([k]) => k);
    const keys = [], dex = new Set();
    while (keys.length < n) {
        const k = pickRandom(all), real = E[k].mega || k;
        if (dex.has(E[real].dex) || (E[k].mega && keys.some((x) => E[x].mega))) continue;
        dex.add(E[real].dex);
        keys.push(k);
    }
    foe = { keys: keys.sort((a, b) => !!E[a].mega - !!E[b].mega) };
    look = 0;
    keep();
}
const keep = () => localStorage.setItem(STORE, JSON.stringify(foe));

const mine = () => ui.team.mons.map((m) => ({ ...specOf(ui.G, m, ui.team.settings, itemKey(m.item)), lost: m.item && !itemKey(m.item) ? m.item : "" }));
const leaderOf = (f) => leaders.find((l) => l.gym === f?.gym);
// (um líder: os números da árvore vêm prontos do jogo. picked: em cada nó vale o ataque ou a defesa que o jogo escreveu)
function leaderSpec(m) {
    const sp = pool.X.E.species[m.species], state = { species: m.species, ...m.tree, picked: 0xffffffff };
    return { species: m.species, icon: sp, name: nameOf(m.species), state, stats: pool.X.stats(state, m.nature), moves: m.moves, ability: m.ability, nature: m.nature, gender: 255, friend: 0, item: m.item };
}
// (um treinador: a árvore vem do jogo só com os nós; a IA cresce o ataque e a defesa mais altos, como TreeKeepsBetter no jogo)
function trainerSpec(m) {
    const G = ui.G, sp = G.E.species[m.sp], [nodes, choices, swaps, role] = m.tree || [1, 0, 0, 0], s = [...sp.stats];
    for (const p of [swaps & 15, swaps >> 4]) if (p) { const [a, b] = G.swapPair(p); [s[a], s[b]] = [s[b], s[a]]; }
    const spd = s[5] > s[2], spa = s[4] > s[1];
    let special = 0, lean = 0;
    G.treeOf(m.sp).layout.nodes.forEach((n, i) => {
        if (!open(nodes, i)) return;
        if ((n.kind === "HP" && spd) || (n.kind === "ATK" && spa)) special |= 1 << i;
        if ((n.kind === "ATK" && !open(choices, i)) || n.kind === "TANK" || n.kind === "ASSASSIN") lean = spa ? 2 : 1;
    });
    const state = { species: m.sp, nodes: (nodes | 1) >>> 0, choices, swaps, role, lean, special: special >>> 0, guard: spd ? 2 : 1, power: spa ? 2 : 1, picked: 0xffffffff };
    const nature = Math.max(0, NATURES.indexOf(m.nature)), stats = G.stats(state, nature), moves = (m.moves || []).filter(Boolean);
    return { species: m.sp, icon: sp, name: sp.name, state, stats, moves: moves.length ? moves : pickMoves(G, state, stats, []), ability: sp.abilities.find((k) => G.E.abilities[k]?.name === m.ability) || sp.abilities[0] || "", nature, gender: 255, friend: 0, item: itemKey(m.item) };
}
// (um líder que não foi mudado na aba Treinadores é o mesmo dos botões de cima)
function knowLeader() {
    const l = foe?.trainer?.leader && leaders.find((x) => x.name === foe.trainer.leader);
    if (l) foe = { gym: l.gym };
}
// O botão "Batalhar contra" da aba Treinadores. Devolve false se a pessoa não quis largar a luta de agora
export function challenge(trainer) {
    if (fight && !fight.over && !confirm("Você está no meio de uma luta. Desistir dela?")) return false;
    fight = null;
    foe = { trainer };
    look = 0;
    if (pool) knowLeader();
    keep();
    return true;
}
function theirs() {
    if (foe.trainer) return foe.trainer.mons.map(trainerSpec);
    if (foe.gym) return leaderOf(foe).mons.map(leaderSpec);
    if (foe.paste) return foe.paste.mons.map((m) => specOf(ui.G, m, foe.paste.settings, itemKey(m.item)));
    const used = new Set();
    return foe.keys.map((key) => foeSpec(key, ui.team.settings, used));
}

// ---------------------------------------------------------------- a luta

function start(teams, label) {
    const f = fight = { teams, foe: label, log: [], turnNo: 0, on: { hp: [null, null], names: ["", ""] }, state: null, ask: null, over: false, busy: true, mega: false };
    const go = (w) => { if (fight === f) w.postMessage({ type: "start", teams: pack(teams), seed: Math.floor(Math.random() * 0x7fffffff) }); };
    const fail = (text) => { worker?.then((w) => w.terminate(), () => {}); worker = null; fight = null; error = text; draw(); };
    f.again = () => start(teams, label);
    (worker ||= openWorker((d) => (d.type === "error" ? fail(d.text) : turn(d)))).then(go, (err) => fail(err.message));
    draw();
}

function answer(value) {
    const f = fight;
    if (!f || f.busy) return;
    f.busy = true;
    f.mega = false;
    worker.then((w) => w.postMessage({ type: "answer", value: (0x80000000 | value) >>> 0 }));
    draw();
}

function turn(d) {
    const f = fight;
    if (!f) return;                            // (desistiu no meio)
    f.log.push(...sentences(d.events.filter((e) => e.turn === undefined), (id) => speciesOf(id).name, "", f.on));
    if (d.over === "crash" && !d.state) { fight = null; error = "o motor não conseguiu começar esta luta. Mude os times e tente de novo."; return draw(); }
    if (d.state) {
        f.state = d.state;
        d.state.on.forEach((b, i) => { if (b.species) { f.on.hp[i] = b.hp; f.on.names[i] = speciesOf(b.species).name; } });
    }
    f.ask = d.ask;
    f.over = d.over;
    f.busy = false;
    if (d.ask?.kind === 0 && !d.over) { f.turnNo = d.state.turn + 1; f.log.push({ head: `Turno ${f.turnNo}` }); }
    draw();
}

// ---------------------------------------------------------------- a tela

export function battlePanel(el, ctx) {
    ui = ctx;
    root = el;
    if (pool) return draw();
    el.innerHTML = '<div class="panel"><p class="muted">Carregando…</p></div>';
    load().then(() => { if (root === el) draw(); }, (err) => { if (root === el && on()) el.innerHTML = `<p class="error pad">Não deu para abrir: ${ui.esc(err.message)}</p>`; });
}
const on = () => ui.$("tab-battle").classList.contains("on");

function draw() {
    if (!on()) return;
    if (error) { root.innerHTML = `<p class="error pad">A luta parou: ${ui.esc(error)}</p>`; error = ""; return; }
    if (fight) drawFight(); else drawSetup();
}

const foeLabel = () => (foe.trainer ? foe.trainer.label : foe.gym ? `${leaderOf(foe).name}, líder do ginásio ${foe.gym}` : foe.paste ? foe.paste.name || "time colado" : "adversário");

// A mesma ficha dos dois lados (live: na luta, o HP e os golpes para clicar)
function card(p, tag, extra, live = {}) {
    const { esc, icon, typeChip } = ui, E = pool.X.E;
    return `<div class="panel x1-card ${live.cls || ""}"><div class="x1-head">${p.icon ? icon(p.icon, 56) : ""}<div><h3>${esc(p.name)} ${p.types.map(typeChip).join("")}</h3>${tag}</div></div>${live.hp || ""}
        <p class="muted small">${p.state.role ? ROLES[p.state.role].key : "sem classe"} · ${esc(E.abilities[p.ability]?.name || "sem habilidade")} · ${NATURES[p.nature]} · ${esc(p.item || "sem item")}</p>
        <p class="muted small x1-stats">${STATS.map((n, i) => `${n} <b>${p.stats[i]}</b>`).join(" · ")}</p>
        ${live.moves || `<ul class="x1-moves">${p.moves.map((m) => `<li title="${esc(E.moves[m].desc)}">${typeChip(E.moves[m].type)}<b>${esc(E.moves[m].name)}</b></li>`).join("")}</ul>`}${extra}</div>`;
}
const sheet = (p) => ({ ...p, types: [...new Set(p.icon.types)] });
// (os seis em miniatura: quem está na ficha e quem já caiu)
const strip = (team, now, party) => `<div class="bt-strip">${team.map((p, i) => `<button class="ghost${i === now ? " on" : ""}${party && !(party[i]?.hp > 0) ? " out" : ""}" data-i="${i}" ${party ? "disabled" : ""} title="${ui.esc(p.name)}">${ui.icon(p.icon, 32)}</button>`).join("")}</div>`;

function drawSetup() {
    const { $, esc } = ui, me = mine(), them = theirs();
    const at = Math.max(0, ui.team.mons.indexOf(ui.mon)), p = me[at];
    look = Math.min(look, them.length - 1);
    const filled = me.filter((q) => q.filled), lost = me.filter((q) => q.lost);
    const left = card(sheet(p), '<span class="x1-tag up">do seu time</span>',
        `<p class="muted small">Para ver outro, escolha na lista do time. O primeiro da lista começa a luta.${filled.length ? ` Completei os golpes que faltavam de ${filled.map((q) => esc(q.name)).join(", ")}.` : ""}${lost.length ? ` Item que não existe no jogo, fica sem: ${lost.map((q) => esc(q.lost)).join(", ")}.` : ""}</p>`);
    const right = card(sheet(them[look]), `<span class="x1-tag down">${esc(foeLabel())}</span>`,
        `${strip(them, look)}<div class="x1-btns">${foe.keys ? '<button id="bt-swap" class="ghost">Trocar este</button>' : ""}<button id="bt-draft" class="ghost">Sortear outros</button>${foe.keys ? '<button id="bt-copy" class="ghost">Copiar montagem</button>' : ""}</div>`);
    // (os líderes, na ordem dos ginásios, e com quantas insígnias se chega no escolhido)
    const boss = leaderOf(foe), s = ui.team.settings, came = boss && boss.gym - 1, has = (n) => (n ? `com ${n} insígnia${n === 1 ? "" : "s"}` : "sem insígnias");
    const notes = [];
    if (boss) {
        if (!boss.done) notes.push(`O time de ${boss.name} ainda está sem pontos de árvore no jogo.`);
        if (s.leader) notes.push("O seu time está montado como time de líder. Você muda isso no topo.");
        else if (s.league || s.badges !== came) notes.push(`Quem desafia ${boss.name} chega ${has(came)}, e o seu time está ${s.league ? "com a Liga vencida" : has(s.badges)}. Você muda isso no topo.`);
        else notes.push(`O seu time está ${has(came)}, como quem chega neste ginásio.`);
        notes.push("No jogo, os líderes também usam poções. Aqui, não.");
    }
    const tr = foe.trainer, said = [];
    if (tr) {
        if (tr.edited) said.push("É o time com as suas mudanças da aba Treinadores, não o que está no jogo.");
        if (tr.mons.some((m) => !m.tree)) said.push("Quem ainda não tem pontos de árvore no jogo luta sem eles, e quem não tem golpes escritos usa os melhores ataques que já tem.");
        if (tr.badges !== undefined) said.push(s.leader ? "O seu time está montado como time de líder. Você muda isso no topo." : s.league || s.badges !== tr.badges ? `Quem chega nele está ${has(tr.badges)}, e o seu time está ${s.league ? "com a Liga vencida" : has(s.badges)}. Você muda isso no topo.` : `O seu time está ${has(tr.badges)}, como quem chega nele.`);
        if (tr.double) said.push("No jogo são dois Pokémon de cada lado. Aqui é um contra um.");
    }
    const about = tr ? `<div class="panel bt-gyms"><p><b>Contra ${esc(tr.label)}</b> ${ui.trainers ? '<button id="bt-trainers" class="ghost">Escolher outro treinador</button>' : ""}</p><p class="muted small">${esc(said.join(" "))}</p></div>` : "";
    const gyms = `${about}<div class="panel bt-gyms"><p><b>Líderes de ginásio</b> <span class="muted small">Escolha um para lutar contra o time que está no jogo.</span></p>
        <div class="bt-leaders">${leaders.map((l) => `<button class="ghost${l === boss ? " on" : ""}" data-gym="${l.gym}" aria-pressed="${l === boss}"><b>${l.gym}. ${esc(l.name)}</b><small>${esc(l.town)}</small></button>`).join("")}</div>
        ${boss ? `<p class="muted small">${esc(notes.join(" "))}</p>` : ""}</div>`;
    root.innerHTML = `${gyms}<div class="x1-vs">${left}
        <div class="panel x1-mid"><p class="muted">time contra time</p><div class="x1-big">${me.length} × ${them.length}</div><p class="muted">Quantos sortear contra você</p><div class="bt-count">${[1, 2, 3, 4, 5, 6].map((n) => `<button class="ghost${foe.keys && n === them.length ? " on" : ""}" data-n="${n}">${n}</button>`).join("")}</div><button id="bt-paste" class="ghost">Importar time para a IA</button><button id="bt-go">Começar a batalha</button></div>${right}</div>
        <p class="muted small">As contas são feitas pelo motor do próprio jogo: golpes, habilidades, itens, MASTERY e MEGA. ${tr ? "O treinador vem com os Pokémon, golpes, itens e pontos de árvore da aba Treinadores." : boss ? "O líder vem com os Pokémon, golpes, itens e pontos de árvore que tem no jogo." : foe.paste ? "O time colado usa os pontos e as insígnias que vieram no código." : "O adversário vem com montagens prontas e os mesmos pontos e insígnias que você escolheu no topo."} Quando um Pokémon cai, o outro lado não troca de graça.</p>`;
    for (const b of root.querySelectorAll("[data-gym]")) b.onclick = () => { foe = { gym: +b.dataset.gym }; look = 0; keep(); draw(); };
    if ($("bt-trainers")) $("bt-trainers").onclick = ui.trainers;
    $("bt-draft").onclick = () => { draft(them.length); draw(); };
    for (const b of root.querySelectorAll("[data-n]")) b.onclick = () => { draft(+b.dataset.n); draw(); };
    $("bt-paste").onclick = () => ui.paste((t) => { foe = { paste: t }; look = 0; keep(); draw(); });
    $("bt-go").onclick = () => start([mine(), theirs()], foeLabel());
    if ($("bt-copy")) $("bt-copy").onclick = () => { const p = them[look]; ui.copy({ start: p.from.start, nature: p.nature, gender: p.gender, history: p.from.history, moves: p.moves, ability: p.ability, name: p.name }); };
    if ($("bt-swap")) $("bt-swap").onclick = () => pickOne(ui, (k) => { foe.keys[look] = k; keep(); draw(); });
    for (const b of root.querySelectorAll("[data-i]")) b.onclick = () => { look = +b.dataset.i; draw(); };
}

function statusOf(s) {
    return s & 7 ? "dormindo" : s & 8 ? "envenenado" : s & 16 ? "queimado" : s & 32 ? "congelado" : s & 64 ? "paralisado" : s & 128 ? "muito envenenado" : s & 4096 ? "com frostbite" : "";
}

function drawFight() {
    const { $, esc, icon, typeChip } = ui, f = fight, s = f.state, E = pool.X.E;
    if (!s) { root.innerHTML = '<div class="panel"><p class="muted">Preparando a luta (na primeira vez baixa 3 MB)…</p></div>'; return; }
    const up = (side) => s.party[side].filter((p) => p.hp > 0).length;
    // (quem está em campo, com o tipo, a habilidade e o item de agora; em MEGA, os números da MEGA)
    const active = (side) => {
        const b = s.on[side], p = f.teams[side][b.idx], { key, name, sp } = speciesOf(b.species);
        return { ...p, name, icon: sp || p.icon, types: [...new Set(b.types)].map((t) => TYPES[t]).filter((t) => t && t !== "MYSTERY"), ability: b.ability ? byId.ABILITY[b.ability] : p.ability,
            item: b.item ? back[b.item] || "item" : "", stats: sp && (key === p.species || sp.mega === p.species) ? pool.X.stats({ ...p.state, species: key }, p.nature) : p.stats };
    };
    const hp = (side) => {
        const b = s.on[side], pct = b.hp > 0 ? Math.max(1, Math.round((100 * b.hp) / b.max)) : 0;
        const notes = [statusOf(b.status), ...b.stage.map((n, i) => n && `${STAGE[i]} ${n > 0 ? "+" : "−"}${Math.abs(n)}`)].filter(Boolean);
        return `<div class="bt-hp"><div class="fight-bar${pct <= 20 ? " low" : pct <= 50 ? " mid" : ""}"><i style="width:${pct}%"></i></div><b>${b.hp}/${b.max}</b><small class="muted">${notes.join(" · ") || "&nbsp;"}</small></div>`;
    };
    const b = s.on[0], a = f.ask, who = esc(speciesOf(b.species).name), wait = f.busy ? "disabled" : "";
    // (os golpes e a troca ficam na sua ficha; embaixo, só o texto)
    const can = (bits, i) => (a && !f.over && !f.busy && bits >> i & 1 ? "" : "disabled");
    const moves = `<div class="x1-moves">${a?.kind === 0 && !(a.moves & 15) && !f.over ? `<button id="bt-struggle" ${wait}>Sem golpes: lutar com STRUGGLE</button>` : b.moves.map((m, i) => {
        const k = byId.MOVE[m.id], mv = E.moves[k];
        if (!m.id) return "";
        const name = mv ? mv.name : (k || "").slice(5).replace(/_/g, " ");
        return `<button class="ghost" data-m="${i}" ${can(a?.kind === 0 ? a.moves : 0, i)} title="${esc(mv?.desc || "")}">${mv ? typeChip(mv.type) : ""}<b>${esc(name)}</b><small>${mv?.power > 1 ? `força ${mv.power} · ` : ""}PP ${m.pp}</small></button>`;
    }).join("")}</div>${a?.kind === 0 && a.mega && !f.over ? `<label class="bt-mega"><input type="checkbox" id="bt-mega" ${f.mega ? "checked" : ""} ${wait}>Virar MEGA neste turno</label>` : ""}`;
    const bench = s.party[0].length < 2 ? "" : `<p class="muted small bt-sub">${a?.trapped ? "Preso: não pode trocar" : "Trocar de Pokémon"}</p><div class="bt-bench">${s.party[0].map((p, i) => {
        const { name, sp } = speciesOf(p.species), here = i === b.idx && p.hp > 0;
        return `<button class="ghost${here ? " on" : ""}${p.hp > 0 ? "" : " out"}" data-p="${i}" title="${esc(name)}" ${here ? "disabled" : can(a?.party || 0, i)}>${sp ? icon(sp, 24) : ""}<span><b>${esc(name)}</b><small>${here ? "em campo" : p.hp > 0 ? `${p.hp}/${p.max}${statusOf(p.status) ? " · " + statusOf(p.status) : ""}` : "caiu"}</small></span></button>`;
    }).join("")}</div>`;
    const word = f.over && { win: "Você venceu!", lose: "Você perdeu.", draw: "Ninguém venceu.", crash: "A luta travou aqui. Desculpe, comece outra." }[f.over];
    const say = word ? `<p class="headline ${f.over === "win" ? "up" : "down"}">${word}</p>` : `<p class="bt-say">${!a || f.busy ? "…" : a.kind === 0 ? `Escolha o golpe de ${who}` : a.kind === 1 ? "Quem entra agora?" : "Quem volta à luta?"}</p>`;
    root.innerHTML = `<div class="bt-on"><div class="x1-vs">${card(active(0), '<span class="x1-tag up">do seu time</span>', bench, { hp: hp(0), moves, cls: "bt-me" })}
        <div class="panel x1-mid"><p class="muted">de pé</p><div class="x1-big">${up(0)} × ${up(1)}</div><p class="muted">${f.turnNo ? `turno ${f.turnNo}` : ""}</p>${say}
            ${f.over ? `<button id="bt-again">Lutar de novo</button>${foe.keys ? '<button id="bt-next" class="ghost">Sortear outro time e lutar</button>' : ""}<button id="bt-out" class="ghost">Mudar os times</button>` : '<button id="bt-quit" class="ghost">Desistir</button>'}</div>${card(active(1), `<span class="x1-tag down">${esc(f.foe)}</span>`, s.party[1].length < 2 ? "" : strip(f.teams[1], s.on[1].idx, s.party[1]), { hp: hp(1), cls: "bt-foe" })}</div>
        <div class="panel" id="bt-fight"><div class="log" id="bt-log" aria-live="polite">${logHtml(f.log, esc)}</div></div></div>`;
    const log = $("bt-log");
    log.scrollTop = log.scrollHeight;
    for (const x of root.querySelectorAll("[data-m]")) x.onclick = () => answer(+x.dataset.m + (f.mega ? 4096 : 0));
    for (const x of root.querySelectorAll("[data-p]")) x.onclick = () => answer(+x.dataset.p + (a.kind === 0 ? 256 : 0));
    const bind = (id, fn) => { const x = $(id); if (x) x.onclick = fn; };
    bind("bt-struggle", () => answer(0));
    bind("bt-again", f.again);
    bind("bt-next", () => { draft(foe.keys.length); start([mine(), theirs()], foeLabel()); });
    bind("bt-out", () => { fight = null; draw(); });
    bind("bt-quit", () => { if (confirm("Desistir desta luta?")) { fight = null; draw(); } });
    if ($("bt-mega")) $("bt-mega").onchange = (e) => { f.mega = e.target.checked; };
}
