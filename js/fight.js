// A aba Batalha: o seu time contra outro, jogado pela IA dos treinadores do jogo.
// As regras não estão aqui: quem luta é o motor do próprio jogo (data/battle.bin), dentro do fight-worker.js
import { STATS, NATURES, ROLES } from "./engine.js?v=44";
import { ready, nameOf, pickOne, foeSpec } from "./x1.js?v=44";
import { info, byId, back, loadInfo, openWorker, itemKey, specOf, pack, measure, readFight, sentences, logHtml } from "./arena.js?v=44";

const STORE = "remnant-battle-foe";
const TYPES = ["", "NORMAL", "FIGHTING", "FLYING", "POISON", "GROUND", "ROCK", "BUG", "GHOST", "STEEL", "MYSTERY", "FIRE", "WATER", "GRASS", "ELECTRIC", "PSYCHIC", "ICE", "DRAGON", "DARK", "FAIRY"];
const STAGE = ["ATK", "DEF", "SPA", "SPD", "SPE", "precisão", "evasão"];
let ui = null, root = null, pool = null, loading = null;
let foe = null, look = 0;                  // (o adversário da aba Batalha; look: qual dos seis dele a ficha mostra)
let tab = "team";                          // (a aba à mostra: "team" = Batalha, "duel" = X1)
let rival = sessionStorage.getItem("remnant-x1") || "";
// (cada aba tem a sua luta e o seu motor: sair de uma não derruba a outra)
const fights = { team: null, duel: null }, workers = {}, errors = { team: "", duel: "" };

// ---------------------------------------------------------------- os dados

function load() {
    return loading ||= Promise.all([ready(ui), loadInfo()]).then(([x]) => {
        pool = x;
        try { foe = JSON.parse(localStorage.getItem(STORE)); } catch { foe = null; }
        if (!foe?.keys?.every((k) => pool.data.mons[k]) && !foe?.paste) draft(ui.team.mons.length || 6);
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
function theirs() {
    if (foe.paste) return foe.paste.mons.map((m) => specOf(ui.G, m, foe.paste.settings, itemKey(m.item)));
    const used = new Set();
    return foe.keys.map((key) => foeSpec(key, ui.team.settings, used));
}

// ---------------------------------------------------------------- a luta

function start(teams, label) {
    const at = tab, f = fights[at] = { teams, foe: label, log: [], turnNo: 0, on: { hp: [null, null], names: ["", ""] }, state: null, ask: null, over: false, busy: true, mega: false };
    const go = (w) => { if (fights[at] === f) w.postMessage({ type: "start", teams: pack(teams), seed: Math.floor(Math.random() * 0x7fffffff) }); };
    const fail = (text) => { workers[at]?.then((w) => w.terminate(), () => {}); delete workers[at]; fights[at] = null; errors[at] = text; draw(); };
    f.again = () => start(teams, label);
    (workers[at] ||= openWorker((d) => (d.type === "error" ? fail(d.text) : turn(at, d)))).then(go, (err) => fail(err.message));
    draw();
}

function answer(value) {
    const f = fights[tab], at = tab;
    if (!f || f.busy) return;
    f.busy = true;
    f.mega = false;
    workers[at].then((w) => w.postMessage({ type: "answer", value: (0x80000000 | value) >>> 0 }));
    draw();
}

function turn(at, d) {
    const f = fights[at];
    if (!f) return;                            // (desistiu no meio)
    f.log.push(...sentences(d.events.filter((e) => e.turn === undefined), (id) => speciesOf(id).name, "", f.on));
    if (d.over === "crash" && !d.state) { fights[at] = null; errors[at] = "o motor não conseguiu começar esta luta. Mude os times e tente de novo."; return draw(); }
    if (d.state) {
        f.state = d.state;
        d.state.on.forEach((b, i) => { if (b.species) { f.on.hp[i] = b.hp; f.on.names[i] = speciesOf(b.species).name; } });
    }
    f.ask = d.ask;
    f.over = d.over;
    f.busy = false;
    if (d.ask?.kind === 0 && !d.over) { f.turnNo = d.state.turn + 1; f.log.push({ head: `Turno ${f.turnNo}` }); }
    if (at === tab) draw();
}

// ---------------------------------------------------------------- a tela

function open(el, ctx, name) {
    ui = ctx;
    root = el;
    tab = name;
    if (pool) return draw();
    el.innerHTML = '<div class="panel"><p class="muted">Carregando…</p></div>';
    load().then(() => { if (root === el) draw(); }, (err) => { if (root === el && on()) el.innerHTML = `<p class="error pad">Não deu para abrir: ${ui.esc(err.message)}</p>`; });
}
export const battlePanel = (el, ctx) => open(el, ctx, "team");
export const x1Panel = (el, ctx) => open(el, ctx, "duel");
const on = () => ui.$(tab === "team" ? "tab-battle" : "tab-x1").classList.contains("on");

function draw() {
    if (!on()) return;
    if (errors[tab]) { root.innerHTML = `<p class="error pad">A luta parou: ${ui.esc(errors[tab])}</p>`; errors[tab] = ""; return; }
    if (fights[tab]) drawFight(); else if (tab === "team") drawSetup(); else drawDuel();
}

const foeLabel = () => (foe.paste ? foe.paste.name || "time colado" : "adversário");

// A mesma ficha da aba X1
function card(p, tag, extra) {
    const { esc, icon, typeChip } = ui, E = pool.X.E;
    return `<div class="panel x1-card"><div class="x1-head">${p.icon ? icon(p.icon, 56) : ""}<div><h3>${esc(p.name)} ${p.types.map(typeChip).join("")}</h3>${tag}</div></div>
        <p class="muted small">${p.state.role ? ROLES[p.state.role].key : "sem classe"} · ${esc(E.abilities[p.ability]?.name || "sem habilidade")} · ${NATURES[p.nature]} · ${esc(p.item || "sem item")}</p>
        <p class="muted small">${STATS.map((n, i) => `${n} <b>${p.stats[i]}</b>`).join(" · ")}</p>
        <ul class="x1-moves">${p.moves.map((m) => `<li title="${esc(E.moves[m].desc)}">${typeChip(E.moves[m].type)}<b>${esc(E.moves[m].name)}</b></li>`).join("")}</ul>${extra}</div>`;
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
        `${strip(them, look)}<div class="x1-btns">${foe.keys ? '<button id="bt-swap" class="ghost">Trocar este</button>' : ""}<button id="bt-draft" class="ghost">Sortear outros</button></div>`);
    root.innerHTML = `<div class="x1-vs">${left}
        <div class="panel x1-mid"><p class="muted">time contra time</p><div class="x1-big">${me.length} × ${them.length}</div><p class="muted">Quantos sortear contra você</p><div class="bt-count">${[1, 2, 3, 4, 5, 6].map((n) => `<button class="ghost${foe.keys && n === them.length ? " on" : ""}" data-n="${n}">${n}</button>`).join("")}</div><button id="bt-paste" class="ghost">Importar time para a IA</button><button id="bt-go">Começar a batalha</button></div>${right}</div>
        <p class="muted small">As contas são feitas pelo motor do próprio jogo: golpes, habilidades, itens, MASTERY e MEGA. ${foe.paste ? "O time colado usa os pontos e as insígnias que vieram no código." : "O adversário vem com montagens prontas e os mesmos pontos e insígnias que você escolheu no topo."} Quando um Pokémon cai, o outro lado não troca de graça.</p>`;
    $("bt-draft").onclick = () => { draft(them.length); draw(); };
    for (const b of root.querySelectorAll("[data-n]")) b.onclick = () => { draft(+b.dataset.n); draw(); };
    $("bt-paste").onclick = () => ui.paste((t) => { foe = { paste: t }; look = 0; keep(); draw(); });
    $("bt-go").onclick = () => start([mine(), theirs()], foeLabel());
    if ($("bt-swap")) $("bt-swap").onclick = () => pickOne(ui, (k) => { foe.keys[look] = k; keep(); draw(); });
    for (const b of root.querySelectorAll("[data-i]")) b.onclick = () => { look = +b.dataset.i; draw(); };
}

// ---------------------------------------------------------------- a aba X1: um contra um

const RUNS = 100, known = new Map();       // (known: as lutas já medidas, pela montagem dos dois lados)
let job = null, sample = null;
const keyOf = (a, b) => pack([[a], [b]]).join();

function drawDuel() {
    const { $, esc, team, mon, copy } = ui;
    if (pool.data.trees !== ui.G.R.trees) { root.innerHTML = '<div class="panel"><p>As árvores mudaram e as montagens dos adversários ainda são as antigas. O X1 volta quando elas forem refeitas.</p></div>'; return; }
    const me = specOf(ui.G, mon, team.settings, itemKey(mon.item)), lost = mon.item && !me.item;
    if (!pool.data.mons[rival]) rival = "";
    const choose = () => pickOne(ui, (k) => { rival = k; sessionStorage.setItem("remnant-x1", k); draw(); });
    const left = card(sheet(me), '<span class="x1-tag up">do seu time</span>', `<p class="muted small">${me.filled ? "Completei os golpes que faltavam. " : ""}${lost ? `O item ${esc(mon.item)} não existe no jogo, então ele fica sem. ` : ""}Para trocar, escolha outro na lista do time.</p>`);
    if (!rival) {
        root.innerHTML = `<div class="x1-vs">${left}<div class="panel x1-mid"><p class="muted">contra</p></div><div class="panel x1-card x1-none"><p>Escolha o adversário. Ele vem com uma montagem pronta.</p><button id="x1-pick">Escolher adversário</button></div></div>`;
        $("x1-pick").onclick = choose;
        return;
    }
    const him = foeSpec(rival, team.settings, new Set()), key = keyOf(me, him), a = me.stats[3], b = him.stats[3];
    const right = card(sheet(him), '<span class="x1-tag down">adversário</span>', `${him.from.there ? "" : `<p class="small">Com os pontos e as insígnias escolhidos, ${esc(nameOf(rival))} ainda não evoluiu até o fim.</p>`}
        <div class="x1-btns"><button id="x1-pick" class="ghost">Trocar adversário</button><button id="x1-copy" class="ghost">Copiar montagem</button></div>`);
    root.innerHTML = `<div class="x1-vs">${left}
        <div class="panel x1-mid"><p class="muted">você vence</p><div class="x1-big" id="x1-win"></div><p class="muted" id="x1-info"></p><button id="x1-duel">Lutar turno a turno</button></div>${right}</div>
        <div class="panel"><div class="x1-bar"><h3>Uma luta para ler</h3><button id="x1-other" class="ghost">Ver outra luta</button></div><div class="log" id="x1-log"></div></div>
        <p class="muted small">${RUNS} lutas de um contra um no motor do próprio jogo, com a IA dos treinadores jogando dos dois lados: golpes, habilidades, itens, MASTERY e MEGA valem como na ROM. O adversário tem os mesmos pontos e insígnias que você escolheu no topo.</p>`;
    $("x1-pick").onclick = choose;
    $("x1-copy").onclick = () => copy({ ...pool.data.mons[rival], history: him.from.history, moves: him.moves, ability: him.ability, name: pool.X.E.species[him.species].name });
    $("x1-duel").onclick = () => start([[me], [him]], "adversário");
    const speed = a > b ? "você tem mais SPEED" : a < b ? "ele tem mais SPEED" : "mesmo SPEED";
    const show = (r) => {
        if (root.querySelector("#x1-win") === null || job.key !== key) return;
        const win = r ? Math.round(r.win * 100) : null, draws = r ? Math.round(r.draw * 100) : 0;
        $("x1-win").className = "x1-big " + (win === null ? "" : win >= 50 ? "up" : "down");
        $("x1-win").textContent = win === null ? "…" : win + "%";
        $("x1-info").innerHTML = `${r ? `${r.turns.toFixed(1).replace(".", ",")} turnos em média${draws ? `<br>${draws}% sem vencedor` : ""}<br>` : ""}${speed}${r?.n === RUNS ? "" : `<br>lutando: ${r?.n || 0} de ${RUNS}`}`;
    };
    if (job?.key !== key) {
        job?.run?.drop();
        job = { key, part: null };
        sample = null;
        if (!known.has(key)) {
            const mineJob = job;
            job.run = measure(me, him, RUNS, (r) => { mineJob.part = r; show(r); }, true);
            job.run.done.then((r) => { known.set(key, r); show(r); }, (err) => { job = null; if ($("x1-info")) $("x1-info").textContent = "Não deu para lutar: " + err.message; });
        }
    }
    show(known.get(key) || job.part);
    const read = (again) => {
        if (again) sample = null;
        sample ||= { key, wait: readFight(me, him) };
        const s = sample;
        $("x1-log").innerHTML = s.log ? logHtml(s.log, esc) : '<p class="muted">Lutando…</p>';
        s.wait.then((log) => { s.log = log; if (sample === s && tab === "duel" && $("x1-log")) $("x1-log").innerHTML = logHtml(log, esc); }, () => {});
    };
    $("x1-other").onclick = () => read(true);
    read(false);
}

function statusOf(s) {
    return s & 7 ? "dormindo" : s & 8 ? "envenenado" : s & 16 ? "queimado" : s & 32 ? "congelado" : s & 64 ? "paralisado" : s & 128 ? "muito envenenado" : s & 4096 ? "com frostbite" : "";
}

function drawFight() {
    const { $, esc, icon, typeChip } = ui, f = fights[tab], s = f.state, E = pool.X.E;
    if (!s) { root.innerHTML = '<div class="panel"><p class="muted">Preparando a luta (na primeira vez baixa 3 MB)…</p></div>'; return; }
    const up = (side) => s.party[side].filter((p) => p.hp > 0).length;
    // (quem está em campo, com o tipo, a habilidade e o item de agora; em MEGA, os números da MEGA)
    const active = (side) => {
        const b = s.on[side], p = f.teams[side][b.idx], { key, name, sp } = speciesOf(b.species);
        return { ...p, name, icon: sp || p.icon, types: [...new Set(b.types)].map((t) => TYPES[t]).filter((t) => t && t !== "MYSTERY"), ability: b.ability ? byId.ABILITY[b.ability] : p.ability,
            item: b.item ? back[b.item] || "item" : "", stats: sp && (key === p.species || sp.mega === p.species) ? pool.X.stats({ ...p.state, species: key }, p.nature) : p.stats };
    };
    const hp = (side) => {
        const b = s.on[side], { name, sp } = speciesOf(b.species), pct = b.hp > 0 ? Math.max(1, Math.round((100 * b.hp) / b.max)) : 0;
        const notes = [statusOf(b.status), ...b.stage.map((n, i) => n && `${STAGE[i]} ${n > 0 ? "+" : "−"}${Math.abs(n)}`)].filter(Boolean);
        return `<div class="x1-hp">${sp ? icon(sp, 40) : ""}<div><b>${esc(name)}</b> <small class="muted">${b.hp}/${b.max}</small><div class="fight-bar${pct <= 20 ? " low" : pct <= 50 ? " mid" : ""}"><i style="width:${pct}%"></i></div><small class="muted">${notes.join(" · ") || "&nbsp;"}</small></div></div>`;
    };
    const b = s.on[0], a = f.ask, who = esc(speciesOf(b.species).name), wait = f.busy ? "disabled" : "";
    let title = "Fim da luta", act = "", end = "";
    if (f.over) {
        const word = { win: "Você venceu!", lose: "Você perdeu.", draw: "Ninguém venceu.", crash: "A luta travou aqui. Desculpe, comece outra." }[f.over];
        end = `<p class="headline ${f.over === "win" ? "up" : "down"}">${word}</p>`;
    } else if (a) {
        title = a.kind === 0 ? `Turno ${f.turnNo}: escolha o golpe de ${who}` : a.kind === 1 ? "Quem entra agora?" : "Quem volta à luta?";
        const moves = b.moves.map((m, i) => {
            const k = byId.MOVE[m.id], mv = E.moves[k];
            if (!m.id) return "";
            const name = mv ? mv.name : (k || "").slice(5).replace(/_/g, " ");
            return `<button class="ghost" data-m="${i}" ${a.moves >> i & 1 && !f.busy ? "" : "disabled"} title="${esc(mv?.desc || "")}">${mv ? typeChip(mv.type) : ""}<b>${esc(name)}</b><small>${mv?.power > 1 ? `força ${mv.power} · ` : ""}PP ${m.pp}</small></button>`;
        }).join("");
        const bench = s.party[0].map((p, i) => {
            if (i === b.idx && a.kind === 0) return "";
            const { name, sp } = speciesOf(p.species);
            return `<button class="ghost" data-p="${i}" ${a.party >> i & 1 && !f.busy ? "" : "disabled"}>${sp ? icon(sp, 32) : ""}<span><b>${esc(name)}</b><small>${p.hp > 0 ? `${p.hp}/${p.max}${statusOf(p.status) ? " · " + statusOf(p.status) : ""}` : "caiu"}</small></span></button>`;
        }).join("");
        act = `${a.kind === 0 ? `${a.moves & 15 ? `<div class="x1-picks">${moves}</div>` : `<button id="bt-struggle" ${wait}>Sem golpes: lutar com STRUGGLE</button>`}
                ${a.mega ? `<label class="bt-mega"><input type="checkbox" id="bt-mega" ${f.mega ? "checked" : ""} ${wait}>Virar MEGA neste turno</label>` : ""}` : ""}
            ${bench ? `${a.kind === 0 ? `<p class="muted small bt-sub">Ou troque de Pokémon${a.trapped ? " (preso, não pode sair)" : ""}</p>` : ""}<div class="bt-bench">${bench}</div>` : ""}`;
    }
    const side = (i, who) => card(active(i), who, f.teams[0].length + f.teams[1].length === 2 ? "" : strip(f.teams[i], s.on[i].idx, s.party[i]));
    root.innerHTML = `<div class="bt-on"><div class="x1-vs">${side(0, '<span class="x1-tag up">do seu time</span>')}
        <div class="panel x1-mid"><p class="muted">de pé</p><div class="x1-big">${up(0)} × ${up(1)}</div><p class="muted">${f.turnNo ? `turno ${f.turnNo}` : ""}</p>
            ${f.over ? `<button id="bt-again">Lutar de novo</button>${tab === "team" && !foe.paste ? '<button id="bt-next" class="ghost">Sortear outro time e lutar</button>' : ""}<button id="bt-out" class="ghost">${tab === "team" ? "Mudar os times" : "Voltar"}</button>` : '<button id="bt-quit" class="ghost">Desistir</button>'}</div>${side(1, `<span class="x1-tag down">${esc(f.foe)}</span>`)}</div>
        <div class="panel" id="bt-fight"><div class="x1-bar"><h3>${title}</h3></div>
            <div class="x1-sides">${hp(0)}${hp(1)}</div>${end}${act}
            <div class="log" id="bt-log" aria-live="polite">${logHtml(f.log, esc)}</div></div></div>`;
    const log = $("bt-log");
    log.scrollTop = log.scrollHeight;
    for (const x of root.querySelectorAll("[data-m]")) x.onclick = () => answer(+x.dataset.m + (f.mega ? 4096 : 0));
    for (const x of root.querySelectorAll("[data-p]")) x.onclick = () => answer(+x.dataset.p + (a.kind === 0 ? 256 : 0));
    const bind = (id, fn) => { const x = $(id); if (x) x.onclick = fn; };
    bind("bt-struggle", () => answer(0));
    bind("bt-again", f.again);
    bind("bt-next", () => { draft(foe.keys.length); start([mine(), theirs()], foeLabel()); });
    bind("bt-out", () => { fights[tab] = null; draw(); });
    bind("bt-quit", () => { if (confirm("Desistir desta luta?")) { fights[tab] = null; draw(); } });
    if ($("bt-mega")) $("bt-mega").onchange = (e) => { f.mega = e.target.checked; };
}
