// (o mesmo ?v do index.html, nos três arquivos: sem ele o navegador guarda um engine.js antigo ao lado do engine.json novo)
import { Game, NATURES, ROLES, STATS, NODES, has, onBar } from "./engine.js?v=125";
import { FOES, buildFoe, pickMoves, effect } from "./battle.js?v=125";
import { loadInfo, itemKey, specOf, measure, readFight, logHtml } from "./arena.js?v=125";
import { battlePanel, challenge } from "./fight.js?v=125";
import { wildPanel } from "./wild.js?v=125";
import { itemsPanel } from "./items.js?v=125";
import { trainersPanel } from "./trainers.js?v=125";
import { musicPanel, stopMusic } from "./musicas.js?v=125";

// As abas de montar o jogo: só para quem entra com a senha do dono. Quem já entrou com a outra pode trocar abrindo o site com ?jogo
const MAKER = { wild: wildPanel, items: itemsPanel, trainers: trainersPanel, music: musicPanel };
localStorage.removeItem("remnant-maker");                          // (o jeito antigo, sem senha)
let maker = false;
const canOpen = (v) => maker || v === "trainers" || v === "wild";    // (Treinadores e Selvagens todo mundo vê; só o dono muda)

// As senhas só escondem a tela: o site é público, e o código e os dados também (GitHub Pages)
let ITEMS = {};
const PASS = "ec2c5736";        // hash curto da senha (FNV-1a)
const OWNER = "c57ae641";       // o da senha do dono: abre também Selvagens, Itens e TMs e Treinadores
const STORE = "remnant-team-v1";
const CODE = "RMN1.";

const TYPE_COLORS = {
    NORMAL: "#a8a77a", FIRE: "#ee8130", WATER: "#6390f0", ELECTRIC: "#f7d02c", GRASS: "#7ac74c", ICE: "#96d9d6",
    FIGHTING: "#c22e28", POISON: "#a33ea1", GROUND: "#e2bf65", FLYING: "#a98ff3", PSYCHIC: "#f95587", BUG: "#a6b91a",
    ROCK: "#b6a136", GHOST: "#735797", DRAGON: "#6f35fc", DARK: "#705746", STEEL: "#b7b7ce", FAIRY: "#d685ad", MYSTERY: "#68a090",
};
const KIND_LABEL = { ROOT: "ROOT", ATTACK: "ATK", DEFENSE: "DEF", SUPPORT: "SUP", SWAP: "SWAP", MASTERY: "MASTERY", ROLE: "ROLE",
    HP: "VG", REFLEX: "RF", DEF: "GD", ATK: "PW", SPD: "PC", TANK: "TK", ASSASSIN: "AS" };
const KIND_NAME = { ROOT: "ROOT", ATTACK: "ATTACK", DEFENSE: "DEFENSE", SUPPORT: "SUPPORT", SWAP: "SWAP", MASTERY: "MASTERY", ROLE: "ROLE",
    EVOLVE: "EVOLUTION", HP: "VIGOR", REFLEX: "REFLEX", DEF: "GUARD", ATK: "POWER", SPD: "PACE", TANK: "TANK", ASSASSIN: "ASSASSIN" };
const SMALL = new Set(["HP", "REFLEX", "DEF", "ATK", "SPD", "TANK", "ASSASSIN"]);
const CAT = { P: "Físico", S: "Especial", X: "Status" };
const ITEM_NAMES = (k) => (k ? k.replace(/^ITEM_/, "").replace(/_/g, " ") : "");

let G, team, selected = 0, selectedNode = 0, pending = null, popNode = -1;
let view = (sessionStorage.getItem("remnant-view") || "build").replace("x1", "battle"), fichaOpen = false;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------- entrar

function shortHash(s) {
    let h = 0x811c9dc5;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, "0");
}

function enter(as) {
    maker = as === "dono";
    if (MAKER[view] && !canOpen(view)) view = "build";
    boot();
}

function gate() {
    const ok = sessionStorage.getItem("remnant-ok");
    if (ok === "dono" || (ok === "1" && !new URLSearchParams(location.search).has("jogo"))) return enter(ok);
    $("login-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const as = { [PASS]: "1", [OWNER]: "dono" }[shortHash($("login-pass").value)];
        if (as) {
            sessionStorage.setItem("remnant-ok", as);
            enter(as);
        } else {
            $("login-error").hidden = false;
            $("login-pass").select();
        }
    });
}

// ---------------------------------------------------------------- os dados

async function boot() {
    $("login").hidden = true;
    $("app").hidden = false;
    $("editor").innerHTML = '<p class="muted pad">Carregando as árvores…</p>';
    try {
        const [engine, sheet] = await Promise.all([
            fetch("data/engine.json", { cache: "no-cache" }).then((r) => r.json()),
            fetch("data/arvores.xlsx", { cache: "no-cache" }).then((r) => r.arrayBuffer()),
            // (a lista de itens do jogo)
            fetch("data/items.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => { ITEMS = d; }).catch(() => {}),
        ]);
        G = new Game(engine, readSheet(sheet));
    } catch (err) {
        $("editor").innerHTML = `<p class="error pad">Não deu para carregar os dados: ${esc(err.message)}</p>`;
        return;
    }
    if (G.problems.length) {
        $("problems").hidden = false;
        $("problems").innerHTML = `<strong>A planilha tem ${G.problems.length} problema(s):</strong> ` +
            G.problems.slice(0, 12).map(esc).join(" · ") + (G.problems.length > 12 ? " …" : "");
    }
    load();
    setupHeader();
    render();
}

function readSheet(buffer) {
    const wb = XLSX.read(buffer, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    const head = rows.findIndex((r) => String(r[0]).trim() === "LINE");
    if (head < 0) throw new Error("a planilha não tem a coluna LINE");
    const names = rows[head].map((c) => String(c).trim());
    return rows.slice(head + 1).filter((r) => String(r[0]).trim()).map((r) => Object.fromEntries(names.map((n, i) => [n, String(r[i] ?? "").trim()])));
}

// ---------------------------------------------------------------- o time

function emptyTeam() {
    return { name: "", trees: G.R.trees, settings: { badges: 8, league: false, steps: G.R.maxSteps, leader: 0 }, mons: [] };
}

function load() {
    try { team = JSON.parse(localStorage.getItem(STORE)) || emptyTeam(); } catch { team = emptyTeam(); }
    team.mons = (team.mons || []).filter((m) => G.E.species[m.start]).slice(0, 6);
    team.settings = { ...emptyTeam().settings, ...team.settings };
    team.settings.steps = Math.min(team.settings.steps, G.R.maxSteps);      // (as lutas já deram até 5)
    if (renew(team)) { save(); setTimeout(() => toast("As árvores mudaram: os nós fecharam e os pontos voltaram para você distribuir de novo."), 600); }
    selected = Math.min(selected, Math.max(0, team.mons.length - 1));
}

function save() { localStorage.setItem(STORE, JSON.stringify(team)); }

// Um time montado no desenho antigo das árvores: os nós ficavam em outro lugar, então as árvores voltam ao começo
// (como no jogo) e os pontos voltam. Diz se mexeu em alguma coisa
function renew(t) {
    if (t.trees === G.R.trees) return false;
    const had = (t.mons || []).some((m) => (m.history || []).length);
    for (const m of t.mons || []) { m.history = []; m.moves = []; }
    t.trees = G.R.trees;
    if (t.settings) t.settings.steps = Math.min(t.settings.steps ?? G.R.maxSteps, G.R.maxSteps);
    return had;
}

function newMon(species) {
    const sp = G.E.species[species];
    return { start: species, nick: "", gender: defaultGender(sp), nature: 0, ability: sp.abilities[0] || "", item: "", moves: [], history: [] };
}

function defaultGender(sp) { return sp.gender === 255 ? 255 : sp.gender === 254 ? 254 : 0; }

// O estado de um Pokémon, refeito do começo com as insígnias de agora
function stateOf(mon) {
    const r = G.replay(mon.start, team.settings, mon.gender === 255 ? undefined : mon.gender, mon.history, mon.nature);
    return r;
}

function settle(mon) {
    const r = stateOf(mon);
    const lost = r.dropped.length;
    mon.history = r.kept;
    const moves = G.treeMoves(r.state).concat(G.E.species[r.state.species].tms);
    mon.moves = mon.moves.filter((m) => moves.includes(m));
    const sp = G.E.species[r.state.species];
    if (!sp.abilities.includes(mon.ability)) mon.ability = sp.abilities[0] || "";
    return lost;
}

// ---------------------------------------------------------------- o topo

// (mudar as insígnias não apaga nada: o que não cabe fica guardado e volta se elas voltarem, até a próxima edição)
function syncSettings() {
    const lost = team.mons.reduce((n, m) => n + stateOf(m).dropped.length, 0);
    save();
    render();
    if (lost) toast(`${lost} nó(s) ficam fechados com isso. Voltam se você voltar as insígnias antes de mexer na árvore.`);
}

function setupHeader() {
    const hidePop = () => { if (popNode >= 0) { popNode = -1; $("node-pop").hidden = true; } };
    document.addEventListener("click", hidePop);
    // (os menus de ajustes e de mais ações fecham ao clicar fora)
    document.addEventListener("click", (e) => {
        for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.open = false;
    });
    document.addEventListener("keydown", (e) => e.key === "Escape" && hidePop());
    document.addEventListener("scroll", (e) => performance.now() > (render.quiet || 0) && !$("node-pop").contains(e.target) && hidePop(), true);
    $("tab-build").onclick = () => setView("build");
    $("tab-analyze").onclick = () => setView("analyze");
    $("tab-battle").onclick = () => setView("battle");
    for (const v in MAKER) { $("tab-" + v).hidden = !canOpen(v); $("tab-" + v).onclick = () => setView(v); }
    $("team-name").oninput = (e) => { team.name = e.target.value; save(); };
    $("btn-export").onclick = () => exportDialog(team, "time");
    $("btn-import").onclick = importDialog;
    $("btn-new").onclick = () => {
        if (team.mons.length && !confirm("Começar um time novo? O atual sai deste navegador (exporte antes, se quiser guardar).")) return;
        team = emptyTeam();
        selected = 0;
        save();
        render();
    };
    $("picker-search").oninput = renderPicker;
    $("picker-gen").onchange = renderPicker;
    $("picker-type").innerHTML = `<option value="">Todos os tipos</option>` +
        Object.keys(TYPE_COLORS).filter((t) => t !== "MYSTERY").map((t) => `<option value="${t}">${t}</option>`).join("");
    $("picker-type").onchange = renderPicker;
}

function setView(v) {
    if (v !== "music") stopMusic();
    view = v;
    sessionStorage.setItem("remnant-view", v);
    popNode = -1;
    $("node-pop").hidden = true;
    render();
    scrollTo(0, 0);
}

function renderHeader() {
    renderMoment();
    $("tab-build").classList.toggle("on", view === "build");
    $("tab-analyze").classList.toggle("on", view === "analyze");
    $("tab-build").setAttribute("aria-selected", view === "build");
    $("tab-analyze").setAttribute("aria-selected", view === "analyze");
    $("tab-battle").classList.toggle("on", view === "battle");
    $("tab-battle").setAttribute("aria-selected", view === "battle");
    for (const v in MAKER) { $("tab-" + v).classList.toggle("on", view === v); $("tab-" + v).setAttribute("aria-selected", view === v); }
    $("app").classList.toggle("is-wild", !!MAKER[view]);
    $("team-name").value = team.name || "";
}

// As insígnias do jogo, na ordem dos ginásios (a cor é só para o site)
const BADGES = [["YIELD", "#e2b33c"], ["GRIT", "#b9875c"], ["CLEAR", "#53b3e6"], ["CIRCUIT", "#d8d23c"],
    ["RUSH", "#e06aa0"], ["MINT", "#5fd3a0"], ["ANCHOR", "#7090e6"], ["STILL", "#c4b3ee"]];

const ELITE4 = 9;                                                  // (settings.leader: 1 a 8 são os ginásios)
const leaderName = (n) => (n === ELITE4 ? "Elite Four" : `Líder do ginásio ${n}`);

// O momento do jogo: de quem é o time, as insígnias (clicáveis) e o que isso dá
function renderMoment() {
    const s = team.settings, lead = !!s.leader, b = G.badges(s), total = G.total(s);
    const lit = (k) => (lead ? k === s.leader : s.league || k <= s.badges);
    const medals = BADGES.map(([name, col], i) => {
        const k = i + 1;
        const title = lead ? `Líder do ginásio ${k} (${name})` : `${k}ª insígnia: ${name}` + (lit(k) && !s.league && k === s.badges ? " · clique de novo para tirar" : "");
        return `<button class="badge${lit(k) ? " on" : ""}" data-b="${k}" style="--c:${col}" title="${title}" aria-pressed="${lit(k)}"><span>${k}</span></button>`;
    }).join("");
    const league = lead ? `<button class="badge league${s.leader === ELITE4 ? " on" : ""}" data-b="${ELITE4}" title="Membro da Elite Four" aria-pressed="${s.leader === ELITE4}">Elite Four</button>`
        : `<button class="badge league${s.league ? " on" : ""}" data-b="league" title="Liga vencida: abre o topo das árvores e dá ${G.R.league} pontos a mais" aria-pressed="${!!s.league}">Liga</button>`;
    const pts = `<b class="pts">${total}</b> pontos por Pokémon`;
    const line = lead
        ? `<span title="O líder tem 1 ponto a mais do que quem chega sem grind">${s.leader === ELITE4 ? "Elite Four" : `Ginásio ${s.leader} (${BADGES[s.leader - 1][0]})`}: ${pts}, abre até ${b} insígnia${b === 1 ? "" : "s"}.</span>`
        : s.league ? `Liga vencida: ${pts}, com o topo das árvores aberto.`
        : s.badges ? `Com ${s.badges} insígnia${s.badges === 1 ? "" : "s"}: ${pts}.`
        : `No começo, sem insígnias: ${pts}.`;
    const grind = lead ? ""
        : G.R.maxSteps === 1
        ? `<label class="grind" title="1 ponto extra depois de vencer 10 treinadores ou 20 selvagens"><input type="checkbox" id="m-steps" ${s.steps ? "checked" : ""}>+1 ponto das lutas (grind)</label>`
        : `<label class="grind" title="Pontos extras por lutar">Pontos das lutas <select id="m-steps">${[...Array(G.R.maxSteps + 1).keys()].map((v) => `<option value="${v}" ${v === s.steps ? "selected" : ""}>${v}</option>`).join("")}</select></label>`;
    $("moment").innerHTML = `
      <div class="seg" role="group" aria-label="De quem é o time">
        <button data-who="player" class="${lead ? "" : "on"}">Meu time</button><button data-who="leader" class="${lead ? "on" : ""}">Time de líder</button>
      </div>
      <div class="moment-main">
        <div class="badges"><span class="badges-label">${lead ? "Qual líder?" : "Suas insígnias"}</span>${medals}${league}</div>
        <div class="moment-line"><span>${line}</span>${grind}</div>
      </div>`;
    for (const btn of $("moment").querySelectorAll(".seg button")) btn.onclick = () => {
        if (btn.dataset.who === "leader") { if (!s.leader) s.leader = s.league ? ELITE4 : Math.min(8, Math.max(1, s.badges)); }
        else s.leader = 0;
        syncSettings();
    };
    for (const btn of $("moment").querySelectorAll(".badge")) btn.onclick = () => {
        const v = btn.dataset.b;
        if (s.leader) s.leader = +v;
        else if (v === "league") { s.league = !s.league; s.badges = 8; }
        else {
            const k = +v;
            s.badges = !s.league && s.badges === k ? k - 1 : k;     // (clicar na última acesa tira ela)
            s.league = false;
        }
        syncSettings();
    };
    const steps = $("m-steps");
    if (steps) steps.onchange = () => { s.steps = steps.type === "checkbox" ? (steps.checked ? 1 : 0) : +steps.value; syncSettings(); };
}

// ---------------------------------------------------------------- a lista do time

let dragFrom = -1;
function renderTeam() {
    const list = $("team-list");
    list.innerHTML = "";
    $("team-count").textContent = `${team.mons.length}/6`;
    $("team-list").nextElementSibling.hidden = team.mons.length < 2;
    for (let i = 0; i < 6; i++) {
        const mon = team.mons[i];
        const li = document.createElement("li");
        if (!mon) {
            li.className = "slot add" + (i > team.mons.length ? " free" : "");
            li.innerHTML = `<span class="plus">+</span><div class="slot-txt"><b>${i === team.mons.length ? "Adicionar Pokémon" : "Vaga livre"}</b><small>vaga ${i + 1}</small></div>`;
            li.onclick = () => openPicker();
            li.ondragover = (e) => { if (dragFrom < 0) return; e.preventDefault(); li.classList.add("drop"); };
            li.ondragleave = () => li.classList.remove("drop");
            li.ondrop = (e) => { e.preventDefault(); moveMon(dragFrom, team.mons.length - 1); };
            list.appendChild(li);
            continue;
        }
        const { state } = stateOf(mon);
        const sp = G.E.species[state.species];
        li.className = "slot" + (i === selected ? " on" : "");
        li.draggable = true;
        li.innerHTML = `<span class="grip" aria-hidden="true"></span>${icon(sp)}<div class="slot-txt"><b>${esc(mon.nick || sp.name)}</b><small>${G.spent(state)}/${G.total(team.settings)} pontos${state.role ? " · " + ROLES[state.role].key : ""}</small></div>
            <span class="slot-btns"><button class="slot-btn" data-act="swap" title="Trocar por outro Pokémon" aria-label="Trocar por outro Pokémon">⇄</button><button class="slot-btn x" data-act="remove" title="Tirar do time" aria-label="Tirar do time">✕</button></span>`;
        li.onclick = (e) => {
            const act = e.target.closest("[data-act]")?.dataset.act;
            if (act === "remove") return removeMon(i);
            if (act === "swap") return openPicker(i);
            selected = i; selectedNode = 0; pending = null; popNode = -1; render();
        };
        li.ondragstart = (e) => { dragFrom = i; li.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); };
        li.ondragend = () => { dragFrom = -1; li.classList.remove("dragging"); list.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop")); };
        li.ondragover = (e) => { if (dragFrom < 0 || dragFrom === i) return; e.preventDefault(); li.classList.add("drop"); };
        li.ondragleave = () => li.classList.remove("drop");
        li.ondrop = (e) => { e.preventDefault(); moveMon(dragFrom, i); };
        list.appendChild(li);
    }
}

function moveMon(from, to) {
    if (from < 0 || from === to) return;
    const cur = team.mons[selected];
    const [m] = team.mons.splice(from, 1);
    team.mons.splice(to, 0, m);
    selected = Math.max(0, team.mons.indexOf(cur));
    save();
    render();
}

// Tira na hora; o aviso embaixo tem "Desfazer"
function removeMon(i) {
    const cur = team.mons[selected];
    const [gone] = team.mons.splice(i, 1);
    selected = cur === gone ? Math.min(i, Math.max(0, team.mons.length - 1)) : team.mons.indexOf(cur);
    selectedNode = 0; pending = null; popNode = -1;
    save();
    render();
    toast(`${gone.nick || G.E.species[gone.start].name} saiu do time.`, "Desfazer", () => {
        if (team.mons.length >= 6) return toast("O time já está cheio.");
        team.mons.splice(Math.min(i, team.mons.length), 0, gone);
        selected = team.mons.indexOf(gone);
        save();
        render();
    });
}

function icon(sp, size = 32) {
    return sp.icon ? `<img class="icon" width="${size}" height="${size}" src="icons/${sp.icon}" alt="">` : `<span class="icon" style="width:${size}px;height:${size}px"></span>`;
}

function typeChip(t) { return `<span class="type" style="background:${TYPE_COLORS[t] || "#777"}">${t}</span>`; }

// ---------------------------------------------------------------- escolher a espécie

let pickerFor = null;
function openPicker(replace = null) {
    pickerFor = replace;
    $("picker-search").value = "";
    renderPicker();
    $("picker").showModal();
    $("picker-search").focus();
}

// (de onde um Pokémon vem, e tudo o que a primeira forma pode virar)
function parentOf(species) { return G.E.evolutions.find((e) => e.to === species)?.from; }
function baseOf(species) { for (let p; (p = parentOf(species)); ) species = p; return species; }
function formsOf(species) {
    const out = [species];
    for (const f of out) for (const e of G.E.evolutions) if (e.from === f && !out.includes(e.to)) out.push(e.to);
    return out;
}

// Sem procurar, só as primeiras formas. Procurar GENGAR acha o GASTLY e o GENGAR já evoluído, que chega com as evoluções
// pagas, como quem é pego assim no jogo (ele acha certo, 2026-12-22)
function renderPicker() {
    const q = $("picker-search").value.trim().toUpperCase();
    const gen = +$("picker-gen").value, type = $("picker-type").value;
    const genOf = (dex) => (dex <= 151 ? 1 : dex <= 251 ? 2 : dex <= 386 ? 3 : 4);
    const out = [];
    const inTeam = new Set(team.mons.map((m) => baseOf(m.start)));
    const fits = (sp) => (!q || sp.name.includes(q) || sp.types.includes(q) || String(sp.dex) === q) && (!gen || genOf(sp.dex) === gen) && (!type || sp.types.includes(type));
    for (const [k, sp] of Object.entries(G.E.species)) {
        const evolved = !!parentOf(k), forms = formsOf(k).map((f) => G.E.species[f]);
        if (evolved ? !(q && (sp.name.includes(q) || String(sp.dex) === q) && fits(sp)) : !forms.some(fits)) continue;
        const later = forms.slice(1).map((f) => f.name).join(", ");
        out.push(`<button class="pick" data-k="${k}">${icon(sp)}<span>#${sp.dex} ${esc(sp.name)}${inTeam.has(k) ? ' <small class="in-team">no time</small>' : ""}${evolved ? `<small class="later">já evoluído, ${sp.stage} ponto${sp.stage === 1 ? "" : "s"} gasto${sp.stage === 1 ? "" : "s"}</small>` : ""}${later ? `<small class="later">vira ${esc(later)}</small>` : ""}</span><div class="pick-types">${[...new Set(sp.types)].map(typeChip).join("")}</div></button>`);
    }
    $("picker-list").innerHTML = out.join("") || '<p class="muted pad">Nenhum Pokémon com esses filtros.</p>';
    for (const b of $("picker-list").querySelectorAll(".pick")) b.onclick = () => choose(b.dataset.k);
}

function choose(species) {
    $("picker").close();
    const mon = newMon(species);
    if (pickerFor !== null) {
        team.mons[pickerFor] = mon;
        selected = pickerFor;
    } else {
        team.mons.push(mon);
        selected = team.mons.length - 1;
    }
    selectedNode = 0;
    pending = null;
    save();
    render();
}

// A montagem de um adversário sorteado, copiada para o time (a mega vem como a forma normal)
function copyBuild(b) {
    if (team.mons.length >= 6) return toast("O time está cheio: tire um Pokémon para copiar este.");
    const mon = { ...newMon(b.start), nature: b.nature, ability: b.ability, moves: [...b.moves], history: b.history.map((h) => ({ ...h })) };
    if (b.gender !== undefined) mon.gender = b.gender;
    settle(mon);
    team.mons.push(mon);
    save();
    render();
    toast(`${b.name} entrou no seu time.`);
}

// ---------------------------------------------------------------- o editor

function render() {
    // (refaz a tela sem pular: guarda onde a árvore e a página estavam)
    const keepTree = $("tree-scroll")?.scrollTop, keepPage = scrollY;
    renderHeader();
    renderTeam();
    const ed = $("editor");
    if (MAKER[view]) {
        const mine = view;
        MAKER[view](ed, { G, $, esc, icon, typeChip, toast, copyText: copy, types: Object.keys(TYPE_COLORS).filter((t) => t !== "MYSTERY"), active: () => view === mine, locked: !maker,
            against: (t) => (team.mons.length ? challenge(t) && setView("battle") : toast("Monte o seu time primeiro, na aba Montar.")) });
        return;
    }
    const mon = team.mons[selected];
    if (!mon) {
        ed.innerHTML = `<div class="empty"><h2>Monte o seu time</h2><p class="muted">Escolha até 6 Pokémon, distribua os pontos nas árvores e exporte para mandar.</p>
            <button id="first-add">Adicionar Pokémon</button></div>`;
        $("first-add").onclick = () => openPicker();
        return;
    }
    const { state } = stateOf(mon);
    const sp = G.E.species[state.species];
    const tree = G.treeOf(state.species);
    const gender = mon.gender === 255 ? undefined : mon.gender;
    const points = G.points(state, team.settings);
    const head = `
      <div class="mon-head">
        ${icon(sp, 64)}
        <div class="mon-title">
          <h2>${esc(mon.nick || sp.name)} ${[...new Set(sp.types)].map(typeChip).join("")}</h2>
          <div class="muted">${esc(tree.key.replace(/ > /g, " → "))}</div>
        </div>
        <details class="menu mon-menu">
          <summary class="ghost-btn" aria-label="Mais ações">Mais</summary>
          <div class="menu-body">
            <button id="f-change" class="ghost">Trocar espécie</button>
            <button id="f-export" class="ghost">Exportar só este</button>
            <button id="f-reset" class="ghost">Zerar a árvore</button>
            <button id="f-remove" class="ghost danger">Tirar do time</button>
          </div>
        </details>
      </div>`;
    if (view === "battle") {
        battlePanel(ed, { G, team, mon, $, esc, icon, typeChip, paste: pasteTeam, copy: copyBuild, trainers: () => { setView("trainers"); document.querySelector(".tr-card.on")?.scrollIntoView({ block: "center" }); } });
        if (Math.abs(scrollY - keepPage) > 1) scrollTo(0, keepPage);
        return;
    }
    if (view === "analyze") {
        ed.innerHTML = `
          <div class="panel team-panel" id="team-fight"><h3>Quem vence o líder</h3><p class="muted">Calculando…</p></div>
          <details class="panel more-fights"><summary>Ver as lutas de ${esc(mon.nick || sp.name)} uma a uma</summary><div id="fight-panel"><p class="muted">Calculando…</p></div></details>`;
        wireMenu(mon);
        clearTimeout(render.fight);
        render.fight = setTimeout(() => loadInfo().then(() => { teamPanel(); fightPanel(mon, state); }, (err) => onWins(err.message)), 30);
        if (Math.abs(scrollY - keepPage) > 1) scrollTo(0, keepPage);
        return;
    }
    const natureShort = NATURES[mon.nature] + natureNote(mon.nature);
    ed.innerHTML = head + `
      <details class="ficha" id="ficha" ${fichaOpen ? "open" : ""}>
        <summary><span>Ficha</span><span class="ficha-sum muted">${esc(natureShort)} · ${esc(G.E.abilities[mon.ability]?.name || "sem habilidade")} · ${mon.item ? esc(mon.item) : "sem item"}${mon.nick ? " · " + esc(sp.name) : ""}</span></summary>
        <div class="mon-fields">
          <label>Apelido<input id="f-nick" value="${esc(mon.nick)}" maxlength="12" placeholder="${esc(sp.name)}"></label>
          <label>Gênero<select id="f-gender">${genderOptions(G.E.species[mon.start], mon.gender)}</select></label>
          <label>Natureza<select id="f-nature">${NATURES.map((n, i) => `<option value="${i}" ${i === mon.nature ? "selected" : ""}>${n}${natureNote(i)}</option>`).join("")}</select></label>
          <label>Habilidade<select id="f-ability">${sp.abilities.map((a) => `<option value="${a}" ${a === mon.ability ? "selected" : ""}>${esc(G.E.abilities[a]?.name || a)}</option>`).join("")}</select></label>
          <label>Item<input id="f-item" list="item-list" value="${esc(mon.item)}" placeholder="nenhum"><datalist id="item-list">${Object.entries(ITEMS).map(([i, d]) => `<option value="${esc(i)}">${esc(d)}</option>`).join("")}</datalist></label>
        </div>
        <p class="muted ability-desc">${esc(G.E.abilities[mon.ability]?.desc || "")}${itemNote(mon.item)}</p>
      </details>
      <div class="work">
        <div class="tree-wrap">
          <div class="tree-points"><b>${points}</b> <span>pontos livres</span> <small class="muted">${G.spent(state)} de ${G.total(team.settings)} gastos</small></div>
          <div class="legend"><span class="lg open"></span>aberto <span class="lg ready"></span>dá para abrir <span class="lg locked"></span>bloqueado <span class="lg shut"></span>fechado de vez <span class="lg turn"></span>virada: troca de trilha <span class="lg gate"></span>porta
            <span class="legend-hint"><span class="hint-mouse">Passe o mouse para ver o que dá · clique para abrir ou fechar</span><span class="hint-touch">Toque num nó para abrir ou fechar · o que ele dá aparece ao lado</span></span></div>
          <div class="tree-scroll" id="tree-scroll"><div class="lanes-bar">${lanesSvg()}</div>${treeSvg(state, gender, sp)}</div>
        </div>
        <div class="side">
          <div class="panel" id="node-panel">${nodePanel(mon, state, gender)}</div>
          <div class="panel">${statsPanel(mon, state)}</div>
          <div class="panel">${movesPanel(mon, state)}</div>
        </div>
      </div>`;
    wireEditor(mon, state, gender);
    const node = tree.layout.nodes[selectedNode];
    const scroll = $("tree-scroll");
    if (scroll && keepTree !== undefined && render.keptFor === mon) scroll.scrollTop = keepTree;
    else if (scroll && node) scroll.scrollTop = node.y * SQUEEZE * TILE * ZOOM - scroll.clientHeight / 2;
    render.keptFor = mon;
    render.quiet = performance.now() + 200;
    if (Math.abs(scrollY - keepPage) > 1) scrollTo(0, keepPage);
    showPop(mon, state, gender);
}

function genderOptions(sp, g) {
    if (sp.gender === 255) return `<option value="255">—</option>`;
    const opts = [];
    if (sp.gender !== 254) opts.push(`<option value="0" ${g === 0 ? "selected" : ""}>♂</option>`);
    if (sp.gender !== 0) opts.push(`<option value="254" ${g === 254 ? "selected" : ""}>♀</option>`);
    return opts.join("");
}

function natureNote(i) {
    const order = ["ATTACK", "DEFENSE", "SPEED", "SP. ATK", "SP. DEF"];
    const up = Math.floor(i / 5), down = i % 5;
    return up === down ? " (neutra)" : ` (+${order[up]} −${order[down]})`;
}

// ---------------------------------------------------------------- a árvore

const TILE = 12, NODE_W = 54, NODE_H = 21, ZOOM = 1.3, SQUEEZE = 0.72;   // (a árvore aparece 30% maior, e apertada na vertical)

function nodeState(state, gender, id) {
    const layout = G.treeOf(state.species).layout;
    if (has(state.nodes, id)) return "open";
    if (G.isShut(layout, state.nodes, id)) return "shut";
    if (G.isReachable(state, team.settings, id, gender)) return "ready";
    return "locked";
}

function doorSpecies(state, gender, node) {
    const tree = G.treeOf(state.species);
    const species = tree.line[node.tier + 1];
    if (node.tier === G.stageOf(state.species)) {
        const ts = G.targets(state.species, gender);
        if (ts.length && !ts.some((t) => t.to === species)) return ts[0].to;
        if (ts.length > 1 && G.E.species[state.species].forks) return null;
    }
    return species;
}

function nodeName(state, gender, node, short = false) {
    if (node.kind === "EVOLVE") {
        const s = doorSpecies(state, gender, node);
        return s ? G.E.species[s].name : "EVOLUTION";
    }
    if (node.kind === "ROLE" && state.role) return (node.tier === 1 ? (short ? "★ " : "FULL ") : "") + ROLES[state.role].key;
    let name = short ? KIND_LABEL[node.kind] : KIND_NAME[node.kind];
    if (["ATTACK", "DEFENSE", "SUPPORT", "SWAP"].includes(node.kind) || (!short && ["TANK", "ASSASSIN"].includes(node.kind))) name += " " + (node.tier + 1);
    if (node.kind === "MASTERY" && G.treeOf(state.species).layout.floors === 3 && node.tier !== 1) name += node.tier === 0 ? " 1" : " 2";
    if (node.kind === "ROLE" && node.tier === 1 && short) name = "★ ROLE";
    return name;
}

// As três trilhas, da esquerda para a direita, cada uma com a sua cor (as mesmas do jogo)
const LANES = [["DEFENSE", 5, "def"], ["SUPPORT", 15, "sup"], ["ATTACK", 25, "atk"]];
const ON_LANE = new Set(["ATTACK", "DEFENSE", "SUPPORT", "DEF", "ATK", "SPD", "TANK", "ASSASSIN"]);
const laneOf = (n) => (ON_LANE.has(n.kind) ? LANES.find((l) => l[1] === n.x)?.[2] : null);
const GATE = 26;        // (o vão de uma porta entre dois cartões: tantos px acima e abaixo do meio dela)

// Os nomes das trilhas: ficam presos no topo enquanto a árvore rola
function lanesSvg() {
    const W = 30 * TILE;
    return `<svg class="lanes" viewBox="0 0 ${W} 20" width="${W * ZOOM}" height="${20 * ZOOM}">${LANES.map(([name, x, key]) =>
        `<g class="lane-${key}"><rect x="${x * TILE - 34}" y="2" width="68" height="15" rx="7.5"/><text x="${x * TILE}" y="13">${name}</text></g>`).join("")}</svg>`;
}

function treeSvg(state, gender, sp) {
    const layout = G.treeOf(state.species).layout;
    const W = 30 * TILE, H = (layout.height + 2) * TILE * SQUEEZE + TILE;
    const types = [...new Set(sp.types)];
    const px = (n) => n.x * TILE, py = (n) => (n.y * SQUEEZE + 1.5) * TILE;
    const open = (i) => has(state.nodes, i);
    const isPack2 = (n) => ["ATTACK", "DEFENSE", "SUPPORT"].includes(n.kind) && n.tier === 1;
    // Atrás de tudo: um cartão por andar, e entre dois o vão onde fica a porta (a evolução ou a maestria)
    const doors = [...new Set(layout.nodes.filter((n) => n.kind === "EVOLVE").map((n) => n.y))].sort((x, y) => y - x);
    const shut = (row) => !layout.nodes.some((n, i) => n.y === row && (n.kind === "EVOLVE" || n.kind === "MASTERY") && open(i));
    const back = [];
    let bottom = H - 6;
    for (const row of doors) {
        const y = py({ y: row });
        back.push(`<rect class="card" x="6" y="${y + GATE}" width="${W - 12}" height="${bottom - y - GATE}" rx="12"/>`);
        for (const x of [15, W - 15]) {
            back.push(`<path class="gate-mark" d="M${x},${y - 7}l5,5h-10z M${x},${y}l5,5h-10z"/>`);
        }
        bottom = y - GATE;
    }
    back.push(`<rect class="card" x="6" y="6" width="${W - 12}" height="${bottom - 6}" rx="12"/>`);
    // A virada: a fileira logo acima dos pacotes 2. Dali cada trilha continua subindo por qualquer uma das três
    const pack2 = layout.nodes.find(isPack2);
    const turnRow = Math.max(...layout.nodes.filter((n) => n.y < pack2.y).map((n) => n.y));
    const turnY = py({ y: turnRow }), rung = (turnY + py(pack2)) / 2;
    back.push(`<rect class="band" x="20" y="${turnY - 15}" width="${W - 40}" height="${rung + 6 - (turnY - 15)}" rx="13"/>`);
    for (const x of [10, 20]) {
        const c = x * TILE;
        back.push(`<path class="band-arrow" d="M${c - 3},${turnY - 5}v10l-6,-5z M${c + 3},${turnY - 5}v10l6,-5z"/>`);
    }
    back.push(`<path class="ln turn" d="M${5 * TILE},${rung}H${25 * TILE}"/>`);
    // As linhas, como no jogo: cada trilha sobe reta; porta, troca e classe ficam num trilho que cruza as três (abrem
    // pelo último nó abaixo, em qualquer trilha, e não levam a lugar nenhum); passando por uma porta fechada, a trilha
    // fica pontilhada
    const lines = [], rails = [], lit = [];
    layout.nodes.forEach((a, i) => {
        if (onBar(a)) {
            const door = a.kind === "EVOLVE" || (a.kind === "MASTERY" && layout.floors > 1) ? " door" : "";
            rails.push(`<path class="rail${door}" d="M${30},${py(a)}H${W - 30}"/><circle class="rail-end${door}" cx="30" cy="${py(a)}" r="2.5"/><circle class="rail-end${door}" cx="${W - 30}" cy="${py(a)}" r="2.5"/>`);
            return;
        }
        for (const j of a.any) {
            const b = layout.nodes[j];
            if (b.y < a.y || (b.y === a.y && j < i)) continue;       // (cada linha uma vez: de quem está abaixo)
            const on = open(i) && open(j);
            const half = open(i) || open(j);
            if (!on && a.x !== b.x && a.y !== b.y && isPack2(b)) continue;      // (a virada ainda não usada: é o degrau violeta)
            const cls = on ? "ln on" : half ? "ln half" : "ln";
            const to = on ? lit : lines;        // (as tomadas por cima das outras)
            const gate = a.x === b.x ? doors.find((row) => row > a.y && row < b.y && shut(row)) : undefined;
            if (a.y === b.y) to.push(`<path class="${cls}" d="M${px(a)},${py(a)}H${px(b)}"/>`);
            else if (gate !== undefined) {
                const y = py({ y: gate });
                to.push(`<path class="${cls}" d="M${px(b)},${py(b)}V${y + GATE}M${px(b)},${y - GATE}V${py(a)}"/><path class="${cls} dots" d="M${px(b)},${y + GATE}V${y - GATE}"/>`);
            } else {
                const mid = (py(a) + py(b)) / 2;
                to.push(`<path class="${cls}" d="M${px(b)},${py(b)}V${mid}H${px(a)}V${py(a)}"/>`);
            }
        }
    });
    lines.push(...lit);
    const broke = G.points(state, team.settings) <= 0;   // (sem pontos: o que dava para abrir fica apagado)
    const nodes = layout.nodes.map((n, i) => {
        const st0 = nodeState(state, gender, i);
        const st = st0 === "ready" && broke ? "ready broke" : st0;
        const label = nodeName(state, gender, n, true);
        const sel = i === selectedNode ? " sel" : "";
        const lane = laneOf(n) ? ` lane lane-${laneOf(n)}` : "";
        if (SMALL.has(n.kind)) {
            // (como no jogo: só a bolinha, com um ponto nos cruzamentos; o nome aparece ao passar o mouse)
            const dot = n.kind === "TANK" || n.kind === "ASSASSIN" ? `<circle class="dot" cx="${px(n)}" cy="${py(n)}" r="2.6"/>` : "";
            return `<g class="nd small${lane} ${st}${sel}" data-id="${i}"><title>${esc(KIND_NAME[n.kind])}</title><circle cx="${px(n)}" cy="${py(n)}" r="8"/>${dot}</g>`;
        }
        // (um pacote é uma pílula na cor da trilha; a porta é a maior; o que é de todas as trilhas, um quadrado arredondado)
        const w = n.kind === "EVOLVE" ? 68 : NODE_W, h = n.kind === "EVOLVE" ? 26 : lane ? 22 : NODE_H;
        return `<g class="nd big ${n.kind.toLowerCase()}${lane} ${st}${sel}" data-id="${i}"><rect x="${px(n) - w / 2}" y="${py(n) - h / 2}" width="${w}" height="${h}" rx="${n.kind === "EVOLVE" ? 13 : lane ? 11 : 7}"/>` +
            `<text x="${px(n)}" y="${py(n) + 3}">${esc(label.length > 11 ? label.slice(0, 10) + "…" : label)}</text></g>`;
    }).join("");
    return `<svg class="tree" viewBox="0 0 ${W} ${H}" width="${W * ZOOM}" height="${H * ZOOM}" style="--back:${TYPE_COLORS[types[0]] || "#555"}">${back.join("")}${rails.join("")}${lines.join("")}${nodes}</svg>`;
}

// ---------------------------------------------------------------- o painel do nó

function statDiff(before, after, all = false) {
    return `<table class="diff">${STATS.map((s, i) => {
        if (!all && before[i] === after[i]) return "";
        const cls = after[i] > before[i] ? "up" : after[i] < before[i] ? "down" : "";
        return `<tr><td>${s}</td><td>${before[i]}</td><td>→</td><td class="${cls}">${after[i]}</td></tr>`;
    }).join("")}</table>`;
}

function moveRow(k, extra = "") {
    const m = G.E.moves[k];
    if (!m) return "";
    return `<div class="mv" title="${esc(m.desc)}">${typeChip(m.type)}<b>${esc(m.name)}</b><span class="muted">${CAT[m.cat] || ""}${m.power ? " · " + m.power : ""}${m.acc ? " · " + m.acc + "%" : ""} · ${m.pp} PP${m.prio ? " · prio " + (m.prio > 0 ? "+" : "") + m.prio : ""}</span>${extra}<small>${esc(m.desc)}</small></div>`;
}

function nodePanel(mon, state, gender, id = selectedNode, tip = false) {
    const tree = G.treeOf(state.species), layout = tree.layout, node = layout.nodes[id];
    if (!node) return "";
    const st = nodeState(state, gender, id);
    const points = G.points(state, team.settings);
    const head = { open: '<span class="tag open">ABERTO</span>', ready: `<span class="tag ready">${points ? "1 PONTO" : "SEM PONTOS"}</span>`,
        locked: `<span class="tag locked">${esc(G.needs(state, team.settings, id, gender))}</span>`, shut: '<span class="tag shut">FECHADO PARA SEMPRE</span>' }[st];
    let body = "";
    const cur = G.stats(state, mon.nature);
    const withNode = (extra = {}) => G.stats({ ...state, nodes: (state.nodes | (1 << id)) >>> 0, ...(G.raisesAttack(state, id) ? { lean: G.leanTakes(state) } : {}), ...extra }, mon.nature);
    const without = () => G.stats({ ...state, nodes: (state.nodes & ~(1 << id)) >>> 0 }, mon.nature);
    const depends = G.dependsOnEvolution(state, node);
    const gives = depends ? [] : G.nodeGives(state, id);
    const movesHtml = gives.length ? `<div class="moves-list">${gives.map((m) => moveRow(m)).join("")}</div>` : "";
    const statBlock = () => (st === "open" ? statDiff(without(), cur) : statDiff(cur, withNode()));

    switch (node.kind) {
        case "ROOT":
            body = `<p>Sempre aberto e de graça. Os primeiros golpes:</p>${movesHtml}`;
            break;
        case "ATTACK": case "DEFENSE": case "SUPPORT":
            if (depends) body = `<p class="muted">Os golpes dependem da evolução.</p>`;
            else if (G.packIsEmpty(tree, state.nodes, node)) body = `<p>Pacote vazio: este Pokémon quase não aprende golpes, então o nó dá status.</p>${statBlock()}`;
            else body = `<p>Pacote de golpes do caminho ${node.kind}.</p>${movesHtml}`;
            break;
        case "SWAP":
            if (st === "open") {
                const tier = node.tier, pair = G.swapPair((state.swaps >> (tier * 4)) & 0xF);
                body = `<p>Trocou ${STATS[pair[0]]} com ${STATS[pair[1]]}.</p>` + statDiff(G.stats({ ...state, swaps: state.swaps & ~(0xF << (tier * 4)) }, mon.nature), cur);
            } else body = `<p>Dois status trocam de lugar. O maior dos dois perde um décimo. Cada status entra em uma troca só.</p>`;
            break;
        case "MASTERY": {
            const m = tree.mastery[node.tier];
            body = `<p><b>Maestria:</b> ${esc(G.masteryText(m))}</p>`;
            if (layout.floors > 1) body += `<p class="muted">${node.tier === 2 ? "Os status crescem de novo, 10% do que a última forma teria a mais, e domina mais uma coisa." : "Nunca mais evolui, mas segue com os golpes dele e cresce 30% do que a próxima forma teria."}</p>`;
            if (st !== "shut" && (node.tier === G.stageOf(state.species) || st === "open" || node.tier === 2)) body += statBlock();
            body += movesHtml;
            break;
        }
        case "ROLE":
            if (state.role) body = `<p><b>${ROLES[state.role].key}${node.tier === 0 ? " (metade)" : ""}</b>: ${esc(ROLES[state.role].text)}</p>`;
            else body = `<p>${node.tier === 0 ? "A classe: o que ele será daí em diante. Metade dos status agora, tudo depois da LIGA." : "A classe inteira: todos os status e o efeito em batalha."}</p>`;
            if (st === "open") body += statDiff(without(), cur);
            break;
        case "EVOLVE": {
            const ts = node.tier === G.stageOf(state.species) ? G.targets(state.species, gender) : [];
            if (depends) body = `<p class="muted">O golpe depende da evolução.</p>`;
            else body = movesHtml ? `<p>Aprende ao evoluir:</p>${movesHtml}` : "";
            if (ts.length) body += `<p class="muted">${ts.map((t) => `${G.E.species[t.to].name}: ${t.badges} insígnia${t.badges === 1 ? "" : "s"}${t.item ? " + " + ITEM_NAMES(t.item) : ""}`).join("<br>")}</p>`;
            body += `<p class="muted">${st === "open" ? "O caminho para cima e os golpes do andar seguinte." : "Evolui e abre o próximo andar. A MASTERY ao lado fecha para sempre."}</p>`;
            break;
        }
        default:
            if (st !== "open" && node.kind !== "TANK" && node.kind !== "ASSASSIN" && st !== "shut") {
                const opts = G.choiceOptions(state, id);
                body = `<p>Escolha um dos ${opts.length === 3 ? "três" : "dois"} status, para sempre:</p><div class="choices">` +
                    opts.map((o) => `<div class="choice"><b>${STATS[o.stat]}</b>${statDiff(cur, withNode({ picked: (state.picked | (1 << id)) >>> 0, special: o.lean === 2 || o.guard === 2 ? (state.special | (1 << id)) >>> 0 : state.special, choices: o.choice ? (state.choices | (1 << id)) >>> 0 : state.choices & ~(1 << id) }))}</div>`).join("") + `</div>`;
            } else body = statBlock();
            body += movesHtml;
    }
    return `<div class="panel-head"><h3>${esc(nodeName(state, gender, node))}</h3>${head}</div>${body}${tip ? (st === "ready" && points ? '<p class="muted small">Clique para abrir.</p>' : st === "open" && id !== 0 ? '<p class="muted small">Clique para fechar.</p>' : "") : actions(mon, state, gender, node, st, points)}`;
}

// TANK e ASSASSIN: sobem o ataque mais alto, e só perguntam quando os dois estão iguais
function needsAttack(state, id) { return G.attackIsToPick(state) && G.raisesAttack(state, id); }
// A classe: um botão, ou um para cada escolha quando ATTACK e SP. ATK (ou DEFENSE e SP. DEF) estão iguais
function roleButtons(mon, state, role, name) {
    const ask = G.roleAsks(state, role), cur = G.stats(state, mon.nature), out = [];
    for (const power of ask.power ? [1, 2] : [0]) for (const guard of ask.guard ? [1, 2] : [0]) {
        const act = { role, power: power || undefined, guard: guard || undefined };
        const label = [name, ["", "ATTACK", "SP. ATK"][power], ["", "DEFENSE", "SP. DEF"][guard]].filter(Boolean).join(" · ");
        const after = G.stats({ ...state, nodes: (state.nodes | (1 << selectedNode)) >>> 0, role: state.role || role, ...G.roleTakes(state, act) }, mon.nature);
        out.push(`<button data-open='${JSON.stringify(act)}'>${label}</button>${statDiff(cur, after)}`);
    }
    return (out.length > 1 ? `<small>Iguais: qual cresce?</small>` : "") + out.join("");
}
function attackButtons(mon, state) {
    const cur = G.stats(state, mon.nature), nodes = (state.nodes | (1 << selectedNode)) >>> 0;
    return `<div class="act col"><small>Iguais: qual ataque cresce?</small><div class="act">` + [1, 2].map((lean) => {
        const i = lean === 1 ? 1 : 4;
        return `<button data-open='{"lean":${lean}}'>${STATS[i]} <small>${cur[i]} → ${G.stats({ ...state, nodes, lean }, mon.nature)[i]}</small></button>`;
    }).join("") + `</div></div>`;
}

function actions(mon, state, gender, node, st, points) {
    if (st === "open") return node.kind === "ROOT" ? "" : `<div class="act"><button id="node-close" class="ghost">Fechar este nó</button><small class="muted">Os que dependem dele fecham junto.</small></div>`;
    if (st !== "ready" || !points) return "";
    switch (node.kind) {
        case "HP": case "REFLEX": case "DEF": case "ATK": case "SPD": {
            const cur = G.stats(state, mon.nature), on = (state.nodes | (1 << selectedNode)) >>> 0;
            const gain = (o) => { const i = o.stat, v = G.stats({ ...state, nodes: on, picked: (state.picked | (1 << selectedNode)) >>> 0, special: o.lean === 2 || o.guard === 2 ? (state.special | (1 << selectedNode)) >>> 0 : state.special, choices: o.choice ? (state.choices | (1 << selectedNode)) >>> 0 : state.choices & ~(1 << selectedNode) }, mon.nature); return `${cur[i]} → ${v[i]}`; };
            return `<div class="act">` + G.choiceOptions(state, selectedNode).map((o) => `<button data-open='${JSON.stringify({ choice: o.choice, lean: o.lean, guard: o.guard })}'>${STATS[o.stat]} <small>${gain(o)}</small></button>`).join("") + `</div>`;
        }
        case "SWAP": {
            const pick = pending?.swap;
            const opts = STATS.map((s, i) => {
                const taken = G.swapTaken(state, i);
                return `<button class="${pick === i ? "on" : ""}" data-swap="${i}" ${taken ? "disabled" : ""}>${s}</button>`;
            }).join("");
            let preview = "";
            if (pick !== undefined && pending.with !== undefined) {
                const pair = G.pairOf(pick, pending.with);
                preview = statDiff(G.stats(state, mon.nature), G.stats({ ...state, nodes: (state.nodes | (1 << selectedNode)) >>> 0, swaps: state.swaps | (pair << (node.tier * 4)) }, mon.nature)) +
                    `<button data-open='{"pair":${pair}}'>Trocar ${STATS[pick]} ↔ ${STATS[pending.with]}</button>`;
            }
            return `<div class="act col"><small>${pick === undefined ? "Escolha o primeiro status" : "Agora o segundo"}</small><div class="grid3">${opts}</div>${preview}</div>`;
        }
        case "ROLE":
            if (state.role) return `<div class="act col">${roleButtons(mon, state, state.role, "Abrir (1 ponto)")}</div>`;
            return `<div class="act col"><small>Escolha a classe (para sempre):</small>` + G.readyRoles(state).map((r) => {
                const name = ROLES[r].key + (r === G.bestRole(state) ? " ★" : "");
                return `<div class="role-opt"><small>${esc(ROLES[r].text)}</small>${roleButtons(mon, state, r, name)}</div>`;
            }).join("") + `</div>`;
        case "EVOLVE":
            return `<div class="act col">` + G.readyTargets(state, team.settings, gender).map((t) => {
                const sp = G.E.species[t.to];
                return `<button data-open='{"target":"${t.to}"}'>${icon(sp, 24)} Evoluir para ${esc(sp.name)}${t.item ? " (" + ITEM_NAMES(t.item) + ")" : ""}</button>`;
            }).join("") + `</div>`;
        default:
            return needsAttack(state, selectedNode) ? attackButtons(mon, state) : `<div class="act"><button data-open='{}'>Abrir (1 ponto)</button></div>`;
    }
}

// ---------------------------------------------------------------- status e golpes

function statsPanel(mon, state) {
    const now = G.stats(state, mon.nature);
    const bare = G.stats(G.start(state.species), mon.nature);
    const base = G.E.species[state.species].stats;
    const max = 300;
    return `<h3>Status</h3><table class="stats">` + STATS.map((s, i) => `
      <tr><td>${s}</td><td class="muted">${base[i]}</td><td><div class="bar"><i style="width:${Math.min(100, (Math.min(now[i], bare[i]) / max) * 100)}%"></i><b style="width:${Math.min(100, (Math.max(0, now[i] - bare[i]) / max) * 100)}%"></b><s style="width:${Math.min(100, (Math.max(0, bare[i] - now[i]) / max) * 100)}%"></s></div></td>
      <td><b>${now[i]}</b>${now[i] !== bare[i] ? ` <small class="${now[i] > bare[i] ? "up" : "down"}">${now[i] > bare[i] ? "+" : ""}${now[i] - bare[i]}</small>` : ""}</td></tr>`).join("") +
      `<tr class="sum"><td>Total</td><td class="muted">${base.reduce((a, b) => a + b, 0)}</td><td></td><td><b>${now.reduce((a, b) => a + b, 0)}</b></td></tr></table>`;
}

// ---------------------------------------------------------------- o teste de combate

let foeCache = { key: "", foes: [] }, openFight = -1;
function foesFor(settings) {
    const key = JSON.stringify(settings);
    if (foeCache.key !== key) {
        foeCache = { key, foes: FOES.map((f) => {
            const b = buildFoe(G, f, settings);
            const sp = G.E.species[b.state.species];
            return { f, b, spec: { species: b.state.species, icon: sp, name: sp.name, state: b.state, stats: b.stats, moves: b.moves, ability: sp.abilities[0] || "", nature: 0, gender: defaultGender(sp), item: "" } };
        }) };
    }
    return foeCache.foes;
}

// ---------------------------------------------------------------- quem vence o líder (o time inteiro)

const winCache = new Map(), RUNS = 20;
// O Pokémon do time contra cada um dos 6 adversários, no motor do jogo: { win: [6], turns: [6], left }. Vai enchendo; quando muda, onWins redesenha
function winsOf(mon) {
    const key = JSON.stringify([mon.start, mon.gender, mon.nature, mon.ability, mon.item, mon.moves, mon.history, team.settings]);
    if (!winCache.has(key)) {
        const foes = foesFor(team.settings), w = { win: foes.map(() => null), turns: foes.map(() => null), left: foes.length, jobs: [], error: "" };
        winCache.set(key, w);
        const me = specOf(G, mon, team.settings, itemKey(mon.item));
        foes.forEach(({ spec }, i) => {
            const run = measure(me, spec, RUNS);
            w.jobs.push(run);
            run.done.then((r) => { w.win[i] = r.win; w.turns[i] = r.turns; w.left--; onWins(); }, (err) => { w.error = err.message; winCache.delete(key); onWins(err.message); });
        });
    }
    return winCache.get(key);
}
// (quem saiu do time ou mudou não precisa mais ser medido)
function dropOld() {
    const now = new Set(team.mons.map(winsOf));
    for (const [k, w] of winCache) if (w.left && !now.has(w)) { w.jobs.forEach((j) => j.drop()); winCache.delete(k); }
}
let winsTimer = 0;
function onWins(error = "") {
    clearTimeout(winsTimer);
    winsTimer = setTimeout(() => {
        if (!$("team-fight")) return;
        if (error) { $("team-fight").innerHTML = `<h3>Análise do time</h3><p class="error">Não deu para lutar: ${esc(error)}</p>`; return; }
        const mon = team.mons[selected];
        teamPanel();
        if (mon) fightPanel(mon, stateOf(mon).state);
    }, 120);
}

const combos = (n, k, from = 0) => (k === 0 ? [[]] : [...Array(Math.max(0, n - from)).keys()].map((i) => i + from)
    .flatMap((i) => combos(n, k - 1, i + 1).map((c) => [i, ...c])));

// O resumo do time por tipo: fraco contra, resiste a, forte contra e sem cobertura
const ALL_TYPES = ["NORMAL", "FIRE", "WATER", "ELECTRIC", "GRASS", "ICE", "FIGHTING", "POISON", "GROUND", "FLYING", "PSYCHIC", "BUG", "ROCK", "GHOST", "DRAGON", "DARK", "STEEL", "FAIRY"];
function typeCard() {
    const members = team.mons.map((m) => {
        const { state } = stateOf(m);
        const sp = G.E.species[state.species];
        const stats = G.stats(state, m.nature);
        const moves = pickMoves(G, state, stats, m.moves).filter((k) => G.E.moves[k].cat !== "X" && (G.E.moves[k].power || 0) > 1);
        return { types: [...new Set(sp.types)], ability: m.ability || sp.abilities[0], moves };
    });
    const hit = (t, mb) => (t === "GROUND" && mb.ability === "ABILITY_LEVITATE" ? 0 : effect(t, mb.types));
    const weak = [], resist = [];
    for (const t of ALL_TYPES) {
        const w = members.filter((mb) => hit(t, mb) > 1).length, r = members.filter((mb) => hit(t, mb) < 1).length;
        if (w >= 2 && w > r) weak.push([t, w]);
        else if (r >= 2 && w === 0) resist.push([t, r]);
    }
    const best = ALL_TYPES.map((t) => [t, Math.max(0, ...members.flatMap((mb) => mb.moves.map((k) => effect(G.E.moves[k].type, [t]))))]);
    const strong = best.filter(([, v]) => v > 1).map(([t]) => t), holes = best.filter(([, v]) => v < 1).map(([t]) => t);
    const chips = (list, n) => (list.length ? list.map((x) => (Array.isArray(x) ? `${typeChip(x[0])}<small class="muted">${x[1]}</small>` : typeChip(x))).join(" ") : `<span class="muted">${n}</span>`);
    return `<div class="type-card">
        <div><b>Fraco contra</b>${chips(weak.sort((a, b) => b[1] - a[1]), "nada que pegue 2 ou mais")}</div>
        <div><b>Resiste a</b>${chips(resist.sort((a, b) => b[1] - a[1]), "—")}</div>
        <div><b>Forte contra</b>${chips(strong, "—")}</div>
        <div><b>Sem cobertura</b>${chips(holes, "acerta tudo pelo menos neutro")}</div>
        <p class="muted small">O número é quantos do time são fracos ou resistem. Forte contra: algum golpe de dano do time é super efetivo.</p></div>`;
}

// O que cada classe de adversário é, em palavras
const FOE_KIND = {
    SLAYER: ["Atacantes fortes", "batem muito, mas são lentos"],
    WALL: ["Muralhas", "aguentam muito e vencem no cansaço"],
    RACER: ["Rápidos", "agem primeiro e batem mais quando agem"],
    TANK: ["Tanques", "aguentam e ainda batem"],
    SUPPORT: ["Suportes", "status, cura e veneno"],
    ASSASSIN: ["Assassinos", "frágeis, mas acertam crítico"],
};

// A análise do time, sem números de simulação: o que o time aguenta, os tipos e o equilíbrio
function teamPanel() {
    const panel = $("team-fight");
    if (!panel) return;
    const mons = team.mons;
    if (!mons.length) { panel.innerHTML = ""; return; }
    const foes = foesFor(team.settings);
    const info = mons.map((m) => {
        const { state } = stateOf(m);
        const sp = G.E.species[state.species];
        const stats = G.stats(state, m.nature);
        const moves = pickMoves(G, state, stats, m.moves);
        return { name: m.nick || sp.name, sp, state, stats, moves };
    });
    const all = mons.map(winsOf), left = all.reduce((n, w) => n + w.left, 0);
    dropOld();
    if (left) {
        const total = mons.length * foes.length;
        panel.innerHTML = `<h3>Análise do time</h3><p class="muted">Lutando no motor do jogo: ${total - left} de ${total}…</p><div class="fight-bar"><i style="width:${Math.round((100 * (total - left)) / total)}%"></i></div><h4>Tipos</h4>${typeCard()}`;
        return;
    }
    const W = all.map((w) => w.win);
    const HOLD = 0.6;

    // contra cada tipo de adversário: quantos do time seguram
    const rows = foes.map(({ f }, j) => {
        const holders = info.filter((_, i) => W[i][j] >= HOLD).map((x) => x.name);
        const best = Math.max(...W.map((w) => w[j]));
        const [rate, cls] = holders.length >= 2 ? ["Segura bem", "ok"] : holders.length === 1 ? ["Depende de um", "mid"] : best >= 0.35 ? ["Sofre", "warn"] : ["Ninguém segura", "bad"];
        const [title, what] = FOE_KIND[ROLES[f.role].key];
        return { cls, html: `<li class="${cls}"><div><b>${title}</b><small>${what}</small></div><span class="rate ${cls}">${rate}</span>` +
            `<p>${holders.length ? `Quem segura: ${holders.map(esc).join(", ")}` : "Ninguém do time segura bem."}</p></li>` };
    });
    const bad = rows.filter((r) => r.cls === "bad" || r.cls === "warn").length;
    const headline = bad === 0 ? "O time segura todo tipo de adversário." : bad === 1 ? "O time tem um ponto fraco." : `O time tem ${bad} pontos fracos.`;

    // o equilíbrio: classes, físico x especial, velocidade
    const roleCount = {};
    info.forEach((x) => { const k = x.state.role ? ROLES[x.state.role].key : "sem classe"; roleCount[k] = (roleCount[k] || 0) + 1; });
    let phys = 0, spec = 0, status = 0;
    info.forEach((x) => x.moves.forEach((k) => { const c = G.E.moves[k]?.cat; c === "P" ? phys++ : c === "S" ? spec++ : status++; }));
    const speeds = info.map((x) => x.stats[3]).sort((a, b) => b - a);
    const fast = info.filter((x) => x.stats[3] >= 100).map((x) => x.name);
    const lean = phys > spec * 2 ? "quase tudo físico: uma muralha de DEFENSE trava o time" : spec > phys * 2 ? "quase tudo especial: uma muralha de SP. DEF trava o time" : "equilibrado entre físico e especial";
    const balance = `<ul class="facts">
        <li><b>Classes:</b> ${Object.entries(roleCount).map(([k, n]) => `${n} ${k}`).join(", ")}</li>
        <li><b>Golpes:</b> ${phys} físicos, ${spec} especiais, ${status} de status. ${lean[0].toUpperCase() + lean.slice(1)}.</li>
        <li><b>Velocidade:</b> ${fast.length ? `${fast.length} rápido${fast.length > 1 ? "s" : ""} (${fast.map(esc).join(", ")})` : "ninguém rápido"}. O mais lento tem ${speeds[speeds.length - 1]} de SPEED.</li>
      </ul>`;

    panel.innerHTML = `<h3>Análise do time</h3>
        <p class="headline">${headline}</p>
        <h4>Contra cada tipo de adversário</h4>
        <ul class="kinds">${rows.map((r) => r.html).join("")}</ul>
        <h4>Tipos</h4>
        ${typeCard()}
        <h4>Equilíbrio</h4>
        ${balance}
        <p class="muted small">Tudo com as insígnias escolhidas no topo. "Segura" quer dizer que o POKéMON vence a maioria das lutas contra esse tipo de adversário.</p>`;
}

function fightPanel(mon, state) {
    const panel = $("fight-panel");
    if (!panel || team.mons[selected] !== mon) return;
    const stats = G.stats(state, mon.nature);
    const moves = pickMoves(G, state, stats, mon.moves);
    const sp = G.E.species[state.species];
    const wins = winsOf(mon), me = specOf(G, mon, team.settings, itemKey(mon.item));
    const filled = moves.filter((m) => !mon.moves.includes(m));
    const rows = foesFor(team.settings).map(({ f, b, spec }, i) => {
        const known = wins.win[i] !== null;
        const fsp = G.E.species[b.state.species];
        const pct = known ? Math.round(wins.win[i] * 100) : 0;
        const cls = !known ? "" : pct >= 60 ? "up" : pct <= 40 ? "down" : "";
        const detail = i === openFight ? `<div class="fight-detail">
            <p><b>${esc(fsp.name)}</b> ${[...new Set(fsp.types)].map(typeChip).join("")} · ${b.state.role ? ROLES[b.state.role].key : "sem classe ainda"} · ${G.spent(b.state)} pontos</p>
            <p class="muted">${STATS.map((s, j) => `${s} ${b.stats[j]}`).join(" · ")}</p>
            <p class="muted">Ability: ${esc(G.E.abilities[spec.ability]?.name || "-")} · Golpes: ${spec.moves.map((m) => esc(G.E.moves[m].name)).join(", ")}</p>
            <div class="log" id="fight-log"><p class="muted">Lutando…</p></div></div>` : "";
        return `<div class="fight ${i === openFight ? "on" : ""}" data-fight="${i}">
            <div class="fight-row">${icon(fsp)}<div class="fight-name"><b>${ROLES[f.role].key}</b><small>${esc(fsp.name)}</small></div>
            <div class="fight-bar"><i style="width:${pct}%"></i></div><b class="${cls}">${known ? pct + "%" : "…"}</b><small class="muted">${known ? wins.turns[i].toFixed(1).replace(".", ",") + " turnos" : ""}</small></div>${detail}</div>`;
    }).join("");
    panel.innerHTML = `<h3>Luta a luta: ${esc(mon.nick || sp.name)}</h3><p class="muted small">Escolha outro Pokémon na lista do time para ver as lutas dele. Clique num adversário para ver uma luta inteira.</p>
        <p class="muted small">Um contra um, com as mesmas insígnias. Os adversários são fixos e montam a árvore pela classe deles.
        ${filled.length ? `Golpes que você não escolheu foram completados: ${filled.map((m) => esc(G.E.moves[m].name)).join(", ")}.` : ""}</p>${rows}
        <p class="muted small">${RUNS} lutas contra cada um, no motor do próprio jogo, com a IA dos treinadores dos dois lados: golpes, habilidades, itens, MASTERY e MEGA valem como na ROM. Os adversários daqui não usam item.</p>`;
    for (const el of panel.querySelectorAll("[data-fight]")) el.onclick = () => { const i = +el.dataset.fight; openFight = openFight === i ? -1 : i; fightPanel(mon, state); };
    // (a luta aberta: a mesma até mudar o Pokémon ou o adversário)
    if (openFight < 0) return;
    const spec = foesFor(team.settings)[openFight].spec, key = JSON.stringify([mon, team.settings, openFight]);
    if (fightLog.key !== key) fightLog = { key, wait: readFight(me, spec) };
    const mine = fightLog;
    mine.wait.then((log) => { if (fightLog === mine && $("fight-log")) $("fight-log").innerHTML = logHtml(log, esc); }, (err) => { if ($("fight-log")) $("fight-log").textContent = err.message; });
}
let fightLog = { key: "" };

function movesPanel(mon, state) {
    const tree = G.treeMoves(state);
    const tms = G.E.species[state.species].tms.filter((m) => !tree.includes(m));
    const opt = (m) => `<option value="${m}">${esc(G.E.moves[m].name)}${G.E.moves[m].tm ? " (" + G.E.moves[m].tm + ")" : ""}</option>`;
    const sel = (i) => `<select data-move="${i}"><option value="">—</option><optgroup label="Da árvore">${tree.map(opt).join("")}</optgroup>` +
        (tms.length ? `<optgroup label="TM / HM">${tms.map(opt).join("")}</optgroup>` : "") + `</select>`;
    const chosen = mon.moves.filter((m) => tree.includes(m) || tms.includes(m) || G.E.species[state.species].tms.includes(m)).map((m) => moveRow(m)).join("");
    return `<h3>Golpes <small class="muted">${tree.length} da árvore</small></h3><div class="move-pick">${[0, 1, 2, 3].map(sel).join("")}</div><div class="moves-list">${chosen}</div>`;
}

// ---------------------------------------------------------------- os cliques

// Fecha um nó. Uma evolução com que ele já entrou no time (os times de antes de 2026-12-22) volta para a forma anterior
function closeNode(mon, state, id) {
    const node = G.treeOf(state.species).layout.nodes[id];
    if (node.kind === "EVOLVE") while (G.stageOf(mon.start) > node.tier) mon.start = parentOf(mon.start);
    mon.history = mon.history.filter((a) => a.id !== id);
    return settle(mon);
}

// Clique no nó: abre na hora; se ele pede uma escolha (status, classe, troca, evolução), as opções aparecem do lado dele
function clickNode(mon, state, gender, id) {
    selectedNode = id;
    pending = null;
    popNode = -1;
    const node = G.treeOf(state.species).layout.nodes[id];
    const st = nodeState(state, gender, id);
    if (st === "open" && id !== 0) {
        // (clicar de novo fecha, e os que dependem dele fecham junto)
        const lost = closeNode(mon, state, id);
        save();
        render();
        if (lost) toast(`${lost} nó(s) fecharam junto.`);
        return;
    }
    if (st !== "ready") return render();
    if (!G.points(state, team.settings)) { toast("Sem pontos livres."); return render(); }
    const targets = node.kind === "EVOLVE" ? G.readyTargets(state, team.settings, gender) : [];
    const choose = ["HP", "REFLEX", "DEF", "ATK", "SPD", "SWAP"].includes(node.kind) || (node.kind === "ROLE" && (!state.role || Object.values(G.roleAsks(state, state.role)).some(Boolean))) || targets.length > 1 || needsAttack(state, id);
    if (choose) { popNode = id; return render(); }
    const action = { id };
    if (targets.length === 1) action.target = targets[0].to;
    openNode(mon, state, gender, action);
}

function openNode(mon, state, gender, action) {
    const next = G.apply(state, team.settings, gender, action);
    if (!next) return toast("Não deu para abrir.");
    settle(mon);
    mon.history.push(action);
    pending = null;
    popNode = -1;
    save();
    render();
}

// As opções do nó numa caixinha presa a ele
function showPop(mon, state, gender) {
    const pop = $("node-pop");
    if (!pop) return;
    const g = document.querySelector(`.nd[data-id="${popNode}"]`);
    if (popNode < 0 || !g) { pop.hidden = true; return; }
    const node = G.treeOf(state.species).layout.nodes[popNode];
    pop.innerHTML = `<div class="panel-head"><h3>${esc(nodeName(state, gender, node))}</h3><button class="ghost x" id="pop-x">✕</button></div>` +
        actions(mon, state, gender, node, "ready", G.points(state, team.settings));
    pop.hidden = false;
    const r = g.getBoundingClientRect(), t = pop.getBoundingClientRect();
    let x = r.right + 10;
    if (x + t.width > innerWidth - 8) x = r.left - t.width - 10;
    pop.style.left = Math.max(8, x) + "px";
    pop.style.top = Math.max(8, Math.min(innerHeight - t.height - 8, r.top + r.height / 2 - t.height / 2)) + "px";
    $("pop-x").onclick = () => { popNode = -1; pop.hidden = true; };
    pop.onclick = (e) => e.stopPropagation();
    wireActions(mon, state, gender, pop);
}

function wireActions(mon, state, gender, root) {
    for (const b of root.querySelectorAll("[data-open]")) b.onclick = () => openNode(mon, state, gender, { id: selectedNode, ...JSON.parse(b.dataset.open) });
    for (const b of root.querySelectorAll("[data-swap]")) {
        b.onclick = () => {
            const i = +b.dataset.swap;
            if (!pending || pending.swap === undefined || pending.with !== undefined) pending = { swap: i };
            else if (pending.swap === i) pending = null;
            else pending.with = i;
            render();
        };
    }
}

function wireMenu(mon) {
    const changed = () => { save(); render(); };
    if (!$("f-change")) return;
    $("f-export").onclick = () => exportDialog({ ...team, mons: [mon] }, "pokemon");
    $("f-change").onclick = () => openPicker(selected);
    $("f-reset").onclick = () => { if (confirm("Fechar todos os nós deste Pokémon?")) { mon.start = baseOf(mon.start); mon.history = []; settle(mon); selectedNode = 0; changed(); } };
    $("f-remove").onclick = () => removeMon(selected);
}

// O que o item faz
function itemNote(text) {
    const want = (text || "").trim().toLowerCase();
    if (!want) return "";
    const name = Object.keys(ITEMS).find((n) => n.toLowerCase() === want);
    if (!name) return `<br><b>${esc(text)}</b>: esse item não existe no jogo.`;
    return `<br><b>${esc(name)}</b>: ${esc(ITEMS[name])}`;
}

function wireEditor(mon, state, gender) {
    const changed = (lost = 0) => { save(); render(); if (lost) toast(`${lost} nó(s) fecharam junto.`); };
    $("f-nick").oninput = (e) => { mon.nick = e.target.value; save(); renderTeam(); };
    $("f-item").onchange = (e) => { mon.item = e.target.value; save(); render(); };
    $("f-nature").onchange = (e) => { mon.nature = +e.target.value; changed(); };
    $("f-ability").onchange = (e) => { mon.ability = e.target.value; changed(); };
    $("f-gender").onchange = (e) => { mon.gender = +e.target.value; changed(settle(mon)); };
    wireMenu(mon);
    $("ficha").ontoggle = (e) => { fichaOpen = e.target.open; };
    const tip = $("node-tip");
    for (const g of document.querySelectorAll(".nd")) {
        g.onclick = (e) => { e.stopPropagation(); tip.hidden = true; clickNode(mon, state, gender, +g.dataset.id); };
        g.onmouseenter = () => {
            if (matchMedia("(hover: none)").matches || +g.dataset.id === popNode) return;
            tip.innerHTML = nodePanel(mon, state, gender, +g.dataset.id, true);
            tip.hidden = false;
            const r = g.getBoundingClientRect(), t = tip.getBoundingClientRect();
            let x = r.right + 10, y = r.top + r.height / 2 - t.height / 2;
            if (x + t.width > innerWidth - 8) x = r.left - t.width - 10;
            y = Math.max(8, Math.min(innerHeight - t.height - 8, y));
            tip.style.left = Math.max(8, x) + "px";
            tip.style.top = y + "px";
        };
        g.onmouseleave = () => (tip.hidden = true);
    }
    wireActions(mon, state, gender, $("node-panel"));
    const close = $("node-close");
    if (close) close.onclick = () => {
        changed(closeNode(mon, state, selectedNode));
    };
    document.querySelectorAll("[data-move]").forEach((s) => {
        const i = +s.dataset.move;
        s.value = mon.moves[i] || "";
        s.onchange = () => {
            const moves = mon.moves.slice();
            moves[i] = s.value;
            mon.moves = moves.filter((m, j) => m && moves.indexOf(m) === j);
            changed();
        };
    });
}

let toastTimer;
function toast(text, label, fn) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = text;
    if (label) {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = (e) => { e.stopPropagation(); t.classList.remove("on"); fn(); };
        t.appendChild(b);
    }
    t.classList.toggle("act", !!label);
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), label ? 6000 : 3500);
}

// ---------------------------------------------------------------- exportar e importar

function packOf(t) {
    return { v: 1, trees: G.R.trees, game: "pokemon-remnant", name: t.name || "", settings: t.settings,
        mons: t.mons.map((m) => ({ start: m.start, nick: m.nick, gender: m.gender, nature: m.nature, ability: m.ability, item: m.item, moves: m.moves, history: m.history })) };
}

function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let s = "";
    bytes.forEach((b) => (s += String.fromCharCode(b)));
    return CODE + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(text) {
    text = text.trim();
    if (text.startsWith("{")) return JSON.parse(text);
    const i = text.indexOf(CODE);
    if (i < 0) throw new Error("não é um código do builder");
    const b = text.slice(i + CODE.length).split(/\s/)[0].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

function summary(t) {
    const lines = [`${t.name || "Time"} · ${t.settings.leader ? leaderName(t.settings.leader) : t.settings.league ? "Liga vencida" : t.settings.badges + " insígnias"} · ${G.total(t.settings)} pontos`, ""];
    for (const mon of t.mons) {
        const { state } = G.replay(mon.start, t.settings, mon.gender === 255 ? undefined : mon.gender, mon.history, mon.nature);
        const sp = G.E.species[state.species];
        const stats = G.stats(state, mon.nature);
        lines.push(`${mon.nick ? mon.nick + " (" + sp.name + ")" : sp.name}${mon.item ? " @ " + mon.item : ""}`);
        lines.push(`Habilidade: ${G.E.abilities[mon.ability]?.name || "-"} · Natureza: ${NATURES[mon.nature]}`);
        if (state.role) lines.push(`Classe: ${ROLES[state.role].key}${has(state.nodes, NODES - 1) ? " (inteira)" : " (metade)"}`);
        const tree = G.treeOf(state.species);
        const mast = [0, 1, 2].filter((t) => tree.layout.nodes.some((n, i) => n.kind === "MASTERY" && n.tier === t && has(state.nodes, i)));
        for (const m of mast) lines.push(`Maestria: ${G.masteryText(tree.mastery[m])}`);
        lines.push(STATS.map((s, i) => `${s} ${stats[i]}`).join(" / "));
        lines.push(`Nós: ${G.spent(state)} de ${G.total(t.settings)} pontos`);
        for (const m of mon.moves) lines.push(`- ${G.E.moves[m].name}`);
        lines.push("");
    }
    return lines.join("\n");
}

function exportDialog(t, what) {
    const data = packOf(t);
    const code = encode(data);
    $("io-title").textContent = what === "time" ? "Exportar time" : "Exportar Pokémon";
    $("io-help").textContent = "Mande este código para alguém: em Importar, é só colar. O texto embaixo é só para ler.";
    $("io-text").value = code + "\n\n" + summary(t);
    $("io-text").readOnly = true;
    $("io-actions").innerHTML = `<button id="io-copy">Copiar código</button><button id="io-copy-text" class="ghost">Copiar texto</button><button id="io-file" class="ghost">Baixar .json</button>`;
    $("io-copy").onclick = () => copy(code);
    $("io-copy-text").onclick = () => copy(summary(t));
    $("io-file").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
        a.download = ((t.name || (what === "time" ? "time" : G.E.species[t.mons[0].start].name)) + ".remnant.json").replace(/[^\w.-]+/g, "_");
        a.click();
    };
    $("io").showModal();
}

function copy(text) {
    navigator.clipboard.writeText(text).then(() => toast("Copiado."), () => { $("io-text").select(); document.execCommand("copy"); toast("Copiado."); });
}

// O time do adversário na aba Batalha: o código de outro time, sem mexer no seu
function pasteTeam(done) {
    $("io-title").textContent = "Importar time para a IA";
    $("io-help").textContent = "Cole o código (ou o .json) de um time exportado aqui no site. A IA do jogo usa esse time contra o seu, e o seu não muda.";
    $("io-text").value = "";
    $("io-text").readOnly = false;
    $("io-actions").innerHTML = `<button id="io-go">Usar como adversário</button><label class="file ghost">Abrir arquivo<input id="io-upload" type="file" accept=".json,application/json" hidden></label>`;
    $("io-upload").onchange = async (e) => { const f = e.target.files[0]; if (f) $("io-text").value = await f.text(); };
    $("io-go").onclick = () => {
        let data;
        try { data = decode($("io-text").value); } catch (err) { return toast("Não entendi: " + err.message); }
        const mons = (data.mons || []).filter((m) => G.E.species[m.start]).map((m) => ({ ...newMon(m.start), ...m, history: m.history || [], moves: m.moves || [] })).slice(0, 6);
        if (!mons.length) return toast("Não achei nenhum Pokémon aí.");
        const t = { name: data.name || "", trees: data.trees, settings: { ...emptyTeam().settings, ...data.settings }, mons };
        const old = renew(t);
        $("io").close();
        done(t);
        if (old) toast("Era do desenho antigo das árvores: esse time vem sem nós abertos.");
    };
    $("io").showModal();
}

function importDialog() {
    $("io-title").textContent = "Importar";
    $("io-help").textContent = "Cole o código (ou o .json) de um time ou de um Pokémon. Um time substitui o atual; um Pokémon entra no time.";
    $("io-text").value = "";
    $("io-text").readOnly = false;
    $("io-actions").innerHTML = `<button id="io-go">Importar</button><label class="file ghost">Abrir arquivo<input id="io-upload" type="file" accept=".json,application/json" hidden></label>`;
    $("io-upload").onchange = async (e) => { const f = e.target.files[0]; if (f) $("io-text").value = await f.text(); };
    $("io-go").onclick = () => {
        let data;
        try { data = decode($("io-text").value); } catch (err) { return toast("Não entendi: " + err.message); }
        const mons = (data.mons || []).filter((m) => G.E.species[m.start]).map((m) => ({ ...newMon(m.start), ...m, history: m.history || [], moves: m.moves || [] }));
        if (!mons.length) return toast("Não achei nenhum Pokémon aí.");
        const old = renew({ trees: data.trees, mons });
        if (mons.length === 1 && team.mons.length < 6 && team.mons.length) {
            team.mons.push(mons[0]);
            selected = team.mons.length - 1;
        } else {
            if (team.mons.length && !confirm("Substituir o time atual por este?")) return;
            team = { name: data.name || "", trees: G.R.trees, settings: { ...emptyTeam().settings, ...data.settings }, mons: mons.slice(0, 6) };
            team.settings.steps = Math.min(team.settings.steps, G.R.maxSteps);
            selected = 0;
        }
        const lost = team.mons.reduce((n, m) => n + settle(m), 0);
        save();
        $("io").close();
        selectedNode = 0;
        render();
        toast(old ? "Importado. Era do desenho antigo das árvores: os nós vieram fechados, com os pontos para distribuir de novo."
            : lost ? `Importado. ${lost} nó(s) não couberam e ficaram fechados.` : "Importado.");
    };
    $("io").showModal();
}

gate();
