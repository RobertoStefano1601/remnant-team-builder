// A aba Treinadores: o time de cada um, lugar por lugar. Só os times que mudaram vão no texto exportado.
// Os times de hoje vêm de data/game.json (tools/game.py); as vitórias, de data/ranking.json
import { NATURES, NODES, ROLES, has } from "./engine.js?v=84";
import { getJson, winColor, exportDialog, importDialog, sheetOpen, sheetSave, sheetNote } from "./share.js?v=84";

const STORE = "remnant-trainers-v1";
const HEAD = "REMNANT TREINADORES v1";

let ready = false, W = null, wins = null, ui = null, at = 0, moveBy = null, itemBy = null;
let plan = {};                                   // {treinador: [{sp, item, moves, nature, ability}]}
let who = "", slot = -1;
let F = { q: "", type: "", gen: "", sort: "win" };

const sp = (k) => ui.G.E.species[k];
const moveName = (k) => ui.G.E.moves[k]?.name || k;
const abilityName = (k) => ui.G.E.abilities[k]?.name || k;
const pct = (k) => wins[k]?.rank?.[0]?.[1];
const place = () => W.places[at];
const idOf = (t) => t.ids[0];
const team = (t) => plan[idOf(t)] || t.mons;
const find = (id) => W.places.flatMap((p) => p.trainers).find((t) => idOf(t) === id);
const save = () => { localStorage.setItem(STORE, JSON.stringify(plan)); sheetSave("trainers"); };
const label = (t) => `${t.cls} ${t.name}`.trim();
const mean = (list) => { const v = list.map((m) => pct(m.sp)).filter((x) => x !== undefined); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : undefined; };

function edit(fn) {
    if (ui.locked) return () => {};
    const before = JSON.stringify(plan); fn(); save(); draw(); return () => { plan = JSON.parse(before); save(); draw(); }; }
const plain = (m) => JSON.stringify([m.sp, m.item || "", (m.moves || []).filter(Boolean), m.nature || "", m.ability || ""]);
function setTeam(t, list) { if (list.map(plain).join() === t.mons.map(plain).join()) delete plan[idOf(t)]; else plan[idOf(t)] = list; }
function put(k, t = find(who), i = slot) {
    if (!t) return ui.toast("Clique primeiro num treinador.");
    const list = [...team(t)];
    if (i < 0 && list.length >= 6) return ui.toast("O time já tem 6. Clique em um deles para trocar.");
    if (i < 0) list.push({ sp: k }); else list[i] = { sp: k, ...(list[i].item ? { item: list[i].item } : {}) };       // (os golpes eram do outro)
    who = idOf(t);
    slot = i;
    edit(() => setTeam(t, list));
}
function change(t, i, fields) {
    const list = team(t).map((m) => ({ ...m }));
    Object.assign(list[i], fields);
    for (const f of ["item", "nature", "ability"]) if (!list[i][f]) delete list[i][f];
    if (!(list[i].moves || []).some(Boolean)) delete list[i].moves;
    return edit(() => setTeam(t, list));
}

// ---- o texto que vai e volta
const line = (m) => m.sp.slice(8) + (m.item ? ` @ ${m.item}` : "") + ((m.moves || []).some(Boolean) ? `: ${m.moves.filter(Boolean).map(moveName).join(", ")}` : "")
    + (m.nature ? ` | nature ${m.nature}` : "") + (m.ability ? ` | ability ${m.ability}` : "");
function toText() {
    const out = [HEAD, "# só os times que mudaram; sem golpes escritos, o jogo escolhe", ""];
    for (const p of W.places) {
        const list = p.trainers.filter((t) => plan[idOf(t)]);
        if (!list.length) continue;
        out.push(`${p.name} [${p.map}]`);
        for (const t of list) out.push(`  ${label(t)}${t.note ? ` (${t.note})` : ""} {${t.ids.join("+")}}`, ...team(t).map((m) => "    " + line(m)));
        out.push("");
    }
    return out.join("\n");
}
function fromText(text) {
    if (!text.includes(HEAD)) throw new Error("não é um texto da aba Treinadores");
    const next = {}, bad = [];
    let t = null, m;
    for (const l of text.split(/\r?\n/)) {
        if (/^\s*(#|$)/.test(l) || l.includes(HEAD) || /^\S.*\[\w+\]\s*$/.test(l)) continue;
        if ((m = /\{([\w+]+)\}\s*$/.exec(l))) { t = find(m[1].split("+")[0]); if (t) next[idOf(t)] = []; else bad.push(m[1]); continue; }
        if (!t) continue;
        const [main, ...rest] = l.trim().split(" | "), a = /^(\w+)(?: @ ([^:]+))?(?::\s*(.*))?$/.exec(main);
        if (!a || !sp("SPECIES_" + a[1])) { bad.push(main); continue; }
        const mon = { sp: "SPECIES_" + a[1] };
        if (a[2]) { const it = itemBy[a[2].trim().toLowerCase()]; if (it) mon.item = it; else bad.push(a[2]); }
        if (a[3]) mon.moves = a[3].split(",").map((s) => { const k = moveBy[s.trim().toLowerCase()]; if (!k) bad.push(s.trim()); return k; }).filter(Boolean).slice(0, 4);
        for (const r of rest) { const x = /^(nature|ability) (.+)$/.exec(r.trim()); if (x) mon[x[1]] = x[2]; }
        if (next[idOf(t)].length < 6) next[idOf(t)].push(mon);
    }
    for (const id in next) if (!next[id].length) delete next[id];
    return { next, bad };
}

// ---- a luta contra ele, na aba Batalha: o time que está na tela, com as suas mudanças
const rival = (t) => ({ id: idOf(t), label: label(t), leader: t.cls === "Leader" && !plan[idOf(t)] ? t.name : "", badges: t.badges, double: !!(t.double || t.multi), edited: !!plan[idOf(t)], mons: team(t) });

// ---- a tela
export function trainersPanel(el, ctx) {
    ui = ctx;
    ui.el = el;
    if (ready) return draw();
    el.innerHTML = '<p class="muted pad">Carregando os treinadores…</p>';
    Promise.all([getJson("game.json"), getJson("ranking.json")]).then(async ([d, r]) => {
        W = { ...d, places: d.places.filter((p) => p.trainers.length) };
        wins = r.mons;
        moveBy = Object.fromEntries(Object.entries(ui.G.E.moves).map(([k, m]) => [m.name.toLowerCase(), k]));
        itemBy = Object.fromEntries(Object.values(W.items).map((i) => [i.name.toLowerCase(), i.name]));
        for (const t of W.places.flatMap((p) => p.trainers)) for (const m of t.mons) if (m.item) m.item = itemBy[m.item.toLowerCase()] || m.item;
        if (!ui.locked) try { plan = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { plan = {}; }
        if (!ui.locked) await sheetOpen("trainers", ui, () => plan, (x) => { plan = x; save(); }, { on: () => ui.active() && !!ui.el.querySelector("#t-export"), draw });
        ready = true;
        if (ui.active()) draw();
    }).catch((err) => { el.innerHTML = `<p class="error pad">Não deu para carregar os treinadores: ${ui.esc(err.message)}</p>`; });
}

// o que o Pokémon tem de especial na árvore (só no time que está no jogo: quem você trocar ainda não tem árvore)
function special(m) {
    if (!m.tree) return "";
    const [nodes, , , role] = m.tree, tree = ui.G.treeOf(m.sp), out = role ? [`Classe ${ROLES[role].key}`] : [];
    for (let i = 0; i < NODES; i++) if (has(nodes, i) && tree.layout.nodes[i].kind === "MASTERY") out.push(`Maestria: ${ui.G.masteryText(tree.mastery[tree.layout.nodes[i].tier])}`);
    return out.join(" · ");
}
const badge = (v) => `<b class="wr" style="--w:${winColor(v)}">${v ?? "?"}%</b>`;

function detail(t, i) {
    const { esc } = ui, m = team(t)[i], s = sp(m.sp), moves = m.moves || [];
    const opt = (v, cur, none) => `<option value="">${none}</option>` + v.map((x) => `<option ${x === cur ? "selected" : ""}>${esc(x)}</option>`).join("");
    const abilities = [...new Set([...s.abilities.map(abilityName), ...(m.ability ? [m.ability] : [])])];
    return `<div class="tr-detail"><label>Item<input class="tr-item" list="tr-items" value="${esc(m.item || "")}" placeholder="nenhum"></label>
        ${[0, 1, 2, 3].map((n) => `<label>Golpe ${n + 1}<input class="tr-move" data-m="${n}" list="tr-moves" value="${esc(moves[n] ? moveName(moves[n]) : "")}" placeholder="o jogo escolhe"></label>`).join("")}
        <label>Nature<select class="tr-nature">${opt(NATURES, m.nature, "tanto faz")}</select></label>
        <label>Habilidade<select class="tr-ability">${opt(abilities, m.ability, "a normal dele")}</select></label></div>`;
}

function draw() {
    const { el, esc, icon, locked } = ui, p = place();
    if (!p.trainers.some((t) => idOf(t) === who)) { who = idOf(p.trainers[0]); slot = -1; }
    const keep = [".wild-places", ".wild-list"].map((s) => el.querySelector(s)?.scrollTop || 0);
    const places = W.places.map((x, i) => {
        const n = x.trainers.filter((t) => plan[idOf(t)]).length;
        return `<button class="wild-place${i === at ? " on" : ""}" data-i="${i}"><span>${esc(x.name)}</span><em class="${n === x.trainers.length ? "full" : n ? "some" : ""}">${locked ? "" : n + "/"}${x.trainers.length}</em></button>`;
    }).join("");
    const cards = p.trainers.map((t) => {
        const id = idOf(t), on = id === who, list = team(t), old = plan[id];
        if (on && slot >= list.length) slot = -1;
        return `<section class="wild-sec tr-card${on ? " on" : ""}" data-id="${id}">
          <header><h3>${esc(label(t))}</h3>${t.cls === "Leader" ? '<span class="tr-tag">chefe</span>' : ""}${t.hard ? '<span class="tr-tag hard">desafiador</span>' : ""}${t.double ? '<span class="tr-tag">luta em dupla</span>' : ""}${t.multi ? '<span class="tr-tag">luta ao lado de outro</span>' : ""}<span class="muted small">${esc(t.note)}</span>${locked ? "" : `<span class="small">média ${badge(mean(list))}</span>`}${t.points && !old ? `<span class="muted small">${t.points} ponto${t.points > 1 ? "s" : ""} de árvore${locked ? "" : ` · vence ${t.win}% na simulação`}</span>` : ""}${old ? '<button class="ghost wild-clear">Voltar ao do jogo</button>' : ""}${`<button class="ghost tr-fight" title="Leva este time para a aba Batalha, contra o seu">Batalhar contra</button>`}</header>${t.idea && !old ? `<p class="tr-idea">${esc(t.idea)}</p>` : ""}
          <div class="wild-slots">${list.map((m, i) => `<div class="wild-slot tr-mon${on && i === slot ? " on" : ""}" data-n="${i}" ${locked ? "" : 'draggable="true" role="button" tabindex="0"'}>${icon(sp(m.sp))}<span>${esc(sp(m.sp).name)}${locked ? "" : " " + badge(pct(m.sp))}<small>${esc([m.item, (m.moves || []).some(Boolean) ? m.moves.filter(Boolean).map(moveName).join(", ") : ""].filter(Boolean).join(" · "))}</small>${old ? "" : `<small class="tr-special">${esc(special(m))}</small>`}</span>${list.length > 1 && !locked ? `<button class="wild-x" aria-label="Tirar ${esc(sp(m.sp).name)}">✕</button>` : ""}</div>`).join("")}${list.length < 6 && !locked ? '<button class="wild-slot empty tr-add">+ mais um</button>' : ""}</div>
          ${on && slot >= 0 ? detail(t, slot) : ""}
          ${old ? `<div class="wild-now"><span class="muted small">Hoje no jogo</span>${t.mons.map((m) => `<span title="${esc(sp(m.sp).name)}">${icon(sp(m.sp), 24)}</span>`).join("")}</div>` : ""}</section>`;
    }).join("");
    const mon = team(find(who))[slot];
    const learn = mon ? (W.learns[mon.sp] || []).map((n) => moveName(W.moves[n])).sort() : [];
    el.innerHTML = `<div class="wild${locked ? " locked" : ""}">
      <aside class="wild-places">${places}</aside>
      <div class="wild-main">
        <div class="wild-head"><h2>${esc(p.name)}</h2>${locked ? "" : `<div class="actions">${sheetNote()}<button id="t-export">Exportar</button><button id="t-import" class="ghost">Importar</button></div>`}</div>
        <p class="muted small wild-help">${locked ? 'Os treinadores do jogo, lugar por lugar. Escolha um e clique em "Batalhar contra" para lutar com o seu time contra o dele.' : 'Clique num Pokémon do time para trocar ou mexer nele, ou em "mais um" para pôr outro, e escolha na lista. O treinador que você não mexer continua igual. A porcentagem ao lado do nome é a de vitórias do Pokémon no ranking do site. "Vence na simulação" é quantas lutas o treinador ganhou de times sorteados do mesmo tamanho, com os pontos daquela parte do jogo.'}</p>
        ${cards}
        <datalist id="tr-items">${Object.values(W.items).filter((i) => ["Segurar", "Mega", "Berries"].includes(i.cat)).map((i) => `<option value="${esc(i.name)}">`).join("")}</datalist>
        <datalist id="tr-moves">${learn.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      </div>
      ${locked ? "" : `<aside class="wild-pick">
        <div class="wild-filters">
          <input id="t-q" placeholder="Procurar pelo nome ou número" value="${esc(F.q)}">
          <select id="t-type" aria-label="Tipo"><option value="">Todos os tipos</option>${ui.types.map((x) => `<option ${x === F.type ? "selected" : ""}>${x}</option>`).join("")}</select>
          <select id="t-gen" aria-label="Geração"><option value="">Todas as gerações</option>${[1, 2, 3, 4].map((g) => `<option value="${g}" ${+F.gen === g ? "selected" : ""}>Geração ${g}</option>`).join("")}</select>
          <select id="t-sort" class="wide" aria-label="Ordem">${[["win", "Mais vitórias primeiro"], ["weak", "Mais fracos primeiro"], ["dex", "Número"]].map(([v, x]) => `<option value="${v}" ${v === F.sort ? "selected" : ""}>${x}</option>`).join("")}</select>
        </div>
        <div class="wild-list"></div>
      </aside>`}</div>`;
    if (!locked) drawList();
    wire();
    [".wild-places", ".wild-list"].forEach((s, i) => { const x = el.querySelector(s); if (x) x.scrollTop = keep[i]; });
}

function drawList() {
    const { el, esc, icon, typeChip, G } = ui, q = F.q.trim().toUpperCase();
    const genOf = (d) => (d <= 151 ? 1 : d <= 251 ? 2 : d <= 386 ? 3 : 4), used = {};
    for (const p of W.places) for (const t of p.trainers) for (const k of new Set(team(t).map((m) => m.sp))) used[k] = (used[k] || 0) + 1;
    const list = Object.keys(G.E.species).filter((k) => (!q || sp(k).name.toUpperCase().includes(q) || String(sp(k).dex) === q) && (!F.type || sp(k).types.includes(F.type)) && (!F.gen || genOf(sp(k).dex) === +F.gen));
    const v = (k) => pct(k) ?? 0;
    list.sort({ win: (a, b) => v(b) - v(a), weak: (a, b) => v(a) - v(b), dex: (a, b) => sp(a).dex - sp(b).dex }[F.sort]);
    el.querySelector(".wild-list").innerHTML = list.map((k) => `<button class="wild-mon" data-k="${k}" draggable="true">${icon(sp(k))}<span><strong>${esc(sp(k).name)}</strong> ${badge(pct(k))}<small class="muted">${used[k] ? `com ${used[k]} treinador${used[k] > 1 ? "es" : ""}` : "com ninguém ainda"}</small></span><div class="pick-types">${[...new Set(sp(k).types)].map(typeChip).join("")}</div></button>`).join("")
        || '<p class="muted pad">Nenhum Pokémon com esses filtros.</p>';
    for (const b of el.querySelectorAll(".wild-mon")) {
        b.onclick = () => put(b.dataset.k);
        b.ondragstart = (e) => e.dataTransfer.setData("text/plain", b.dataset.k);
    }
}

function wire() {
    const { el, $, toast, locked } = ui;
    for (const b of el.querySelectorAll(".wild-place")) b.onclick = () => { at = +b.dataset.i; who = ""; slot = -1; draw(); };
    if (locked) {                                                     // (só ver e batalhar)
        for (const b of el.querySelectorAll(".tr-fight")) b.onclick = () => { const t = find(b.closest(".tr-card").dataset.id); who = idOf(t); ui.against(rival(t)); };
        return;
    }
    $("t-export").onclick = () => (Object.keys(plan).length ? exportDialog(ui, "treinadores", toText()) : toast("Mude pelo menos um treinador antes de exportar."));
    $("t-import").onclick = () => importDialog(ui, "treinadores", fromText, (next) => edit(() => { plan = next; }));
    for (const [i, ev, f] of [["t-q", "oninput", "q"], ["t-type", "onchange", "type"], ["t-gen", "onchange", "gen"], ["t-sort", "onchange", "sort"]])
        $(i)[ev] = (e) => { F[f] = e.target.value; drawList(); el.querySelector(".wild-list").scrollTop = 0; };
    for (const card of el.querySelectorAll(".tr-card")) {
        const id = card.dataset.id, t = find(id), back = card.querySelector(".wild-clear"), add = card.querySelector(".tr-add");
        card.onclick = (e) => { if (who !== id && !e.target.closest(".tr-detail")) { who = id; slot = -1; draw(); } };
        card.ondragover = (e) => e.preventDefault();
        card.ondrop = (e) => { e.preventDefault(); const k = e.dataTransfer.getData("text/plain"); if (sp(k)) put(k, t, -1); };
        card.querySelector(".tr-fight").onclick = (e) => { e.stopPropagation(); who = id; slot = -1; ui.against(rival(t)); };
        if (back) back.onclick = (e) => { e.stopPropagation(); slot = -1; toast("Voltou ao time do jogo.", "Desfazer", edit(() => { delete plan[id]; })); };
        if (add) add.onclick = (e) => { e.stopPropagation(); who = id; slot = -1; draw(); toast(`Escolha na lista quem entra no time de ${t.name}.`); };
        for (const s of card.querySelectorAll(".tr-mon")) {
            const i = +s.dataset.n, x = s.querySelector(".wild-x");
            s.onclick = (e) => { e.stopPropagation(); slot = who === id && slot === i ? -1 : i; who = id; draw(); };
            s.onkeydown = (e) => { if (e.target === s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); s.click(); } };
            if (x) x.onclick = (e) => { e.stopPropagation(); who = id; slot = -1; edit(() => setTeam(t, team(t).filter((_, j) => j !== i))); };
            s.ondragstart = (e) => e.dataTransfer.setData("text/plain", `mon:${id}:${i}`);
            s.ondragover = (e) => { e.preventDefault(); s.classList.add("over"); };
            s.ondragleave = () => s.classList.remove("over");
            s.ondrop = (e) => {
                e.preventDefault(); e.stopPropagation();
                const d = e.dataTransfer.getData("text/plain"), m = /^mon:(\w+):(\d+)$/.exec(d);
                if (sp(d)) return put(d, t, i);
                if (m && m[1] === id) { const l = [...team(t)]; [l[i], l[m[2]]] = [l[m[2]], l[i]]; who = id; slot = -1; edit(() => setTeam(t, l)); }
            };
        }
        const box = card.querySelector(".tr-detail");
        if (!box) continue;
        box.onclick = (e) => e.stopPropagation();
        const m = team(t)[slot];
        box.querySelector(".tr-item").onchange = (e) => {
            const v = e.target.value.trim(), k = itemBy[v.toLowerCase()];
            if (v && !k) { e.target.value = m.item || ""; return toast(`Não achei o item "${v}".`); }
            change(t, slot, { item: k });
        };
        for (const inp of box.querySelectorAll(".tr-move")) inp.onchange = () => {
            const v = inp.value.trim(), k = moveBy[v.toLowerCase()], n = +inp.dataset.m, moves = [0, 1, 2, 3].map((j) => m.moves?.[j] || "");
            if (v && !k) { inp.value = moves[n] ? moveName(moves[n]) : ""; return toast(`Não achei o golpe "${v}". Os nomes são os do jogo, em inglês.`); }
            if (k && moves.includes(k) && moves[n] !== k) { inp.value = moves[n] ? moveName(moves[n]) : ""; return toast(`${v} já é um dos golpes dele.`); }
            moves[n] = k || "";
            change(t, slot, { moves });
        };
        box.querySelector(".tr-nature").onchange = (e) => change(t, slot, { nature: e.target.value });
        box.querySelector(".tr-ability").onchange = (e) => change(t, slot, { ability: e.target.value });
    }
}
