// A aba Itens e TMs: o que há no chão, de presente e à venda em cada lugar. Só o que mudou vai no texto exportado.
// O jogo de hoje vem de data/game.json (tools/game.py)
import { getJson, exportDialog, importDialog, sheetOpen, sheetSave, sheetNote } from "./share.js?v=63";

const STORE = "remnant-items-v1";
const HEAD = "REMNANT ITENS v1";
const CATS = ["TMs", "Tutores", "Segurar", "Mega", "Evolução", "Cura", "Berries", "Bolas", "Outros"];
const CAT = { P: "Físico", S: "Especial", X: "Status" };
const PLACE = { "Difícil": 0, "Médio": 1, "Não precisa": 3 };          // (o resto fica entre os dois)

// (quando cada HM fica disponível, como o jogo está em 2026-12-28; FLY não serve de obstáculo)
const HMS = { ROCK_SMASH: ["ROCK SMASH", "ginásio 2"], SURF: ["SURF", "ginásio 4"], FLASH: ["FLASH", "depois do ginásio 4"], DIVE: ["DIVE", "depois do ginásio 6"],
    WATERFALL: ["WATERFALL", "depois do ginásio 7"], STRENGTH: ["STRENGTH", "ginásio 8"], CUT: ["CUT", "hoje ninguém dá esta HM"] };
const hmName = (h) => (HMS[h] ? HMS[h][0] : "o que combinar com o lugar");

let ready = false, W = null, ui = null, at = 0;
let plan = {};                                   // { spots: {vaga: item | "-"}, shops: {loja: [itens]}, extra: {lugar: [{item, note}]}, hard: {lugar: [{item, hm, note}]} }
let sel = { sec: "extra", i: -1 };               // sec: "spots", "extra", "hard" ou o id de uma loja
let F = { q: "", cat: "TMs", type: "", set: "", missing: false };

const isTm = (k) => k.startsWith("ITEM_TM_");
const isTutor = (k) => k.startsWith("ITEM_TUTOR_");       // (não é item: alguém que ensina o golpe)
const taught = (k) => isTm(k) || isTutor(k);
const move = (k) => ui.G.E.moves["MOVE_" + k.slice(isTm(k) ? 8 : 11)];
const known = (k) => !!(W.items[k] || W.tms[k] || W.tutors[k]);
const name = (k) => (isTm(k) ? "TM " + move(k).name : isTutor(k) ? "Tutor de " + move(k).name : W.items[k]?.name || k.slice(5));
const text = (k) => (taught(k) ? move(k).desc : W.items[k]?.desc || "");
const place = () => W.places[at];
const now = (s) => plan.spots[s.id] || s.item;                       // "-" = tirado
const stock = (s) => plan.shops[s.id] || s.items;
const isAdd = (sec) => sec === "extra" || sec === "hard";        // (as duas partes de item a mais; "hard" é o que fica atrás de uma HM)
const added = (p, sec) => plan[sec][p.map] || [];
const clean = (p) => ({ spots: {}, shops: {}, extra: {}, hard: {}, ...p });
const save = () => { localStorage.setItem(STORE, JSON.stringify(plan)); sheetSave("items"); };
const changes = (p) => p.spots.filter((s) => plan.spots[s.id]).length + p.shops.filter((s) => plan.shops[s.id]).length + added(p, "extra").length + added(p, "hard").length;

function whereIs() {
    const out = {}, add = (k, p) => { if (k !== "-") (out[k] ||= []).push(p.name); };
    for (const p of W.places) {
        for (const s of p.spots) add(now(s), p);
        for (const s of p.shops) for (const k of stock(s)) add(k, p);
        for (const x of added(p, "extra")) add(x.item, p);
        for (const x of added(p, "hard")) add(x.item, { name: `${p.name} (difícil${x.hm ? `, ${hmName(x.hm)}` : ""})` });
    }
    return out;
}

// ---- mexer
function edit(fn) { const before = JSON.stringify(plan); fn(); save(); draw(); return () => { plan = JSON.parse(before); save(); draw(); }; }
function setSpot(s, k) { if (k === s.item) delete plan.spots[s.id]; else plan.spots[s.id] = k; }
function setStock(s, list) { if (list.join() === s.items.join()) delete plan.shops[s.id]; else plan.shops[s.id] = list; }
function setAdded(p, sec, list) { if (list.length) plan[sec][p.map] = list; else delete plan[sec][p.map]; }
function put(k, to = sel) {
    const p = place(), { sec, i } = to;
    if (isTutor(k) && !isAdd(sec)) return ui.toast("Tutor é uma pessoa: clique antes na parte \"Novo aqui\".");
    if (sec === "spots") {
        if (i < 0) return ui.toast("Clique primeiro na vaga que você quer trocar.");
        sel = { sec, i: -1 };
        return edit(() => setSpot(p.spots[i], k));
    }
    if (isAdd(sec)) {
        const list = added(p, sec).map((x) => ({ ...x }));
        if (i >= 0) list[i].item = k; else list.push({ item: k, note: "", ...(sec === "hard" ? { hm: "" } : {}) });
        sel = { sec, i: -1 };
        return edit(() => setAdded(p, sec, list));
    }
    const shop = p.shops.find((s) => s.id === sec), list = [...stock(shop)];
    if (list.includes(k)) return ui.toast(`${name(k)} já está à venda aí.`);
    if (i >= 0) list[i] = k; else list.push(k);
    sel = { sec, i: -1 };
    edit(() => setStock(shop, list));
}

// ---- o texto que vai e volta
const code = (k) => (k === "-" ? "-" : k.slice(5));
function toText() {
    const out = [HEAD, "# só o que mudou; \"-\" tira o item dali; \"novo\" é um item a mais naquele lugar; TUTOR_ é alguém que ensina o golpe", "# \"difícil\" é um item a mais atrás de um obstáculo: a HM escrita depois do @, ou a que combinar com o lugar", ""];
    for (const p of W.places) {
        if (!changes(p)) continue;
        out.push(`${p.name} [${p.map}]`);
        for (const s of p.spots) if (plan.spots[s.id]) out.push(`  vaga ${s.id} (${s.kind}, ${s.where}): ${code(s.item)} -> ${code(plan.spots[s.id])}`);
        for (const s of p.shops) if (plan.shops[s.id]) out.push(`  loja ${s.id} (${s.name}): ${stock(s).map(code).join(", ") || "-"}`);
        for (const x of added(p, "extra")) out.push(`  novo: ${code(x.item)}${x.note ? ` | ${x.note}` : ""}`);
        for (const x of added(p, "hard")) out.push(`  difícil: ${code(x.item)}${x.hm ? ` @ ${x.hm}` : ""}${x.note ? ` | ${x.note}` : ""}`);
        out.push("");
    }
    return out.join("\n");
}
function fromText(t) {
    if (!t.includes(HEAD)) throw new Error("não é um texto da aba Itens e TMs");
    const next = clean({}), bad = [];
    const item = (s) => { const k = "ITEM_" + s.trim(); if (known(k)) return k; bad.push(s.trim()); return ""; };
    let p = null, m;
    for (const line of t.split(/\r?\n/)) {
        if (/^\s*(#|$)/.test(line) || line.includes(HEAD)) continue;
        if ((m = /^\S.*\[(\w+)\]\s*$/.exec(line))) { p = W.places.find((x) => x.map === m[1]); if (!p) bad.push(m[1]); }
        else if (!p) continue;
        else if ((m = /^\s*vaga (\w+).*->\s*(\S+)\s*$/.exec(line))) {
            const k = m[2] === "-" ? "-" : item(m[2]);
            if (!p.spots.some((s) => s.id === m[1])) bad.push(m[1]); else if (k) next.spots[m[1]] = k;
        } else if ((m = /^\s*loja (\w+) \(.*?\):\s*(.*)$/.exec(line))) {
            if (!p.shops.some((s) => s.id === m[1])) bad.push(m[1]);
            else next.shops[m[1]] = m[2].trim() === "-" ? [] : m[2].split(",").map(item).filter(Boolean);
        } else if ((m = /^\s*novo:\s*(\w+)\s*(?:\|\s*(.*))?$/.exec(line))) {
            const k = item(m[1]);
            if (k) (next.extra[p.map] ||= []).push({ item: k, note: (m[2] || "").trim() });
        } else if ((m = /^\s*difícil:\s*(\w+)(?:\s*@\s*(\w+))?\s*(?:\|\s*(.*))?$/.exec(line))) {
            const k = item(m[1]);
            if (m[2] && !HMS[m[2]]) bad.push(m[2]);
            if (k) (next.hard[p.map] ||= []).push({ item: k, note: (m[3] || "").trim(), hm: HMS[m[2]] ? m[2] : "" });
        } else bad.push(line.trim());
    }
    return { next, bad };
}

// ---- a tela
export function itemsPanel(el, ctx) {
    ui = ctx;
    ui.el = el;
    if (ready) return draw();
    el.innerHTML = '<p class="muted pad">Carregando os itens…</p>';
    getJson("game.json").then(async (d) => {
        W = { ...d, places: d.places };
        try { plan = clean(JSON.parse(localStorage.getItem(STORE))); } catch { plan = clean({}); }
        await sheetOpen("items", ui, () => plan, (x) => { plan = clean(x); save(); }, { on: () => ui.active() && !!ui.el.querySelector("#i-export"), draw });
        ready = true;
        if (ui.active()) draw();
    }).catch((err) => { el.innerHTML = `<p class="error pad">Não deu para carregar os itens: ${ui.esc(err.message)}</p>`; });
}

function slotHtml(k, i, sec, { label = "", was = "", x = true, note = null, hm = null } = {}) {
    const { esc } = ui, gone = k === "-";
    return `<div class="wild-slot it-slot${gone ? " empty" : ""}${sel.sec === sec && sel.i === i ? " on" : ""}${was ? " changed" : ""}" data-n="${i}" role="button" tabindex="0" title="${gone ? "" : esc(text(k))}">
        <span>${gone ? '<span class="muted">nada</span>' : esc(name(k))}<small>${esc(label)}${was ? `${label ? " · " : ""}era ${esc(was)}` : ""}</small>${note === null ? "" : `<input class="it-note" value="${esc(note)}" placeholder="${isTutor(k) ? "Quem ensina e o que pede" : "Onde ou quem dá"} (opcional)" aria-label="${isTutor(k) ? "Quem ensina e o que pede" : "Onde ou quem dá"}">`}${hm === null ? "" : `<select class="it-hm" aria-label="Obstáculo"><option value="">Obstáculo: o que combinar</option>${Object.entries(HMS).map(([v, [n, w]]) => `<option value="${v}" ${v === hm ? "selected" : ""}>${n} (${w})</option>`).join("")}</select>`}</span>
        ${was ? `<button class="wild-x it-back" title="Voltar ao que está no jogo" aria-label="Voltar ao que está no jogo">↺</button>` : ""}${x && !gone ? `<button class="wild-x it-del" aria-label="Tirar ${esc(name(k))}">✕</button>` : ""}</div>`;
}

function draw() {
    const { el, esc } = ui, p = place();
    const keep = [".wild-places", ".wild-list"].map((s) => el.querySelector(s)?.scrollTop || 0);
    const where = whereIs(), fresh = Object.keys(where).filter((k) => isTm(k) && !W.tms[k].now).length;
    const places = W.places.map((x, i) => {
        const n = changes(x);
        return `<button class="wild-place${i === at ? " on" : ""}" data-i="${i}"><span>${esc(x.name)}</span><em class="${n ? "some" : ""}">${n ? `${n} ${n > 1 ? "mudanças" : "mudança"}` : ""}</em></button>`;
    }).join("");
    const box = (sec, title, info, body, back) => `<section class="wild-sec${sel.sec === sec ? " on" : ""}" data-sec="${sec}"><header><h3>${esc(title)}</h3><span class="muted small">${esc(info)}</span>${back ? '<button class="ghost wild-clear">Voltar ao do jogo</button>' : ""}</header>${body}</section>`;
    const grid = (h) => `<div class="wild-slots">${h}</div>`;
    const spots = p.spots.length ? box("spots", "No chão e de presente", "clique numa vaga e depois no item que entra nela",
        grid(p.spots.map((s, i) => slotHtml(now(s), i, "spots", { label: s.kind === "presente" ? s.where : `${s.kind}, ${s.where}${s.n ? `, ${s.n} unidades` : ""}`, was: plan.spots[s.id] ? name(s.item) : "" })).join("")),
        p.spots.some((s) => plan.spots[s.id])) : "";
    const extra = box("extra", "Novo aqui", "itens e tutores a mais: eu escolho o ponto do mapa, ou você escreve onde",
        added(p, "extra").length ? grid(added(p, "extra").map((x, i) => slotHtml(x.item, i, "extra", { note: x.note })).join("")) : '<p class="muted small it-none">Nenhum. Com esta parte marcada, clique num item da lista.</p>');
    const hard = box("hard", "Difícil de obter", "fica atrás de uma HM: eu mexo no mapa para ter o obstáculo",
        added(p, "hard").length ? grid(added(p, "hard").map((x, i) => slotHtml(x.item, i, "hard", { note: x.note, hm: x.hm || "" })).join("")) : '<p class="muted small it-none">Nenhum. Clique nesta parte e depois num item, TM ou Mega Stone da lista.</p>');
    const shops = p.shops.map((s) => box(s.id, s.name, `à venda, ${stock(s).length} itens`,
        stock(s).length ? grid(stock(s).map((k, i) => slotHtml(k, i, s.id, { label: s.prices && s.items.includes(k) ? `¥${s.prices[s.items.indexOf(k)].toLocaleString("pt-BR")}` : s.items.includes(k) ? "" : "novo na loja" })).join("")) : '<p class="muted small it-none">Loja vazia.</p>', plan.shops[s.id])).join("");
    el.innerHTML = `<div class="wild">
      <aside class="wild-places">${places}</aside>
      <div class="wild-main">
        <div class="wild-head"><h2>${esc(p.name)}</h2><div class="actions">${sheetNote()}<button id="i-export">Exportar</button><button id="i-import" class="ghost">Importar</button></div></div>
        <p class="muted small wild-help">Aqui está o que o jogo tem hoje. O que você não mexer continua igual. HMs, itens da história e as peças do meio das trocas em cadeia não aparecem.${fresh ? ` TMs novos em uso: ${fresh}.` : ""}</p>
        ${extra}${hard}${spots}${shops}
      </div>
      <aside class="wild-pick">
        <div class="wild-filters">
          <input id="i-q" placeholder="Procurar item ou golpe" value="${esc(F.q)}">
          <select id="i-cat" aria-label="Categoria"><option value="">Tudo</option>${CATS.map((c) => `<option ${c === F.cat ? "selected" : ""}>${c}</option>`).join("")}</select>
          <select id="i-type" aria-label="Tipo do golpe"><option value="">Todos os tipos</option>${ui.types.map((t) => `<option ${t === F.type ? "selected" : ""}>${t}</option>`).join("")}</select>
          <select id="i-set" class="wide" aria-label="Quais TMs">${[["", "Todos os TMs do jogo"], ["good", "Só os bons e raros"], ["now", "Só os 50 de antes"]].map(([v, x]) => `<option value="${v}" ${v === F.set ? "selected" : ""}>${x}</option>`).join("")}</select>
          <label class="small"><input type="checkbox" id="i-missing" ${F.missing ? "checked" : ""}> Só os que não estão em lugar nenhum</label>
        </div>
        <div class="wild-list"></div>
      </aside></div>`;
    drawList(where);
    wire(where);
    [".wild-places", ".wild-list"].forEach((s, i) => { el.querySelector(s).scrollTop = keep[i]; });
}

function drawList(where) {
    const { el, esc, typeChip } = ui, q = F.q.trim().toUpperCase();
    const all = [...Object.keys(W.tms), ...Object.keys(W.tutors), ...Object.keys(W.items)];
    const cat = (k) => (isTm(k) ? "TMs" : isTutor(k) ? "Tutores" : W.items[k].cat);
    // (procurar pelo nome olha todas as categorias)
    const list = all.filter((k) => (q ? name(k).toUpperCase().includes(q) : !F.cat || cat(k) === F.cat) && (!F.type || (taught(k) && move(k).type === F.type)) && (!F.set || (isTm(k) && (F.set === "now" ? W.tms[k].now : W.tms[k].place in PLACE && W.tms[k].place !== "Não precisa"))) && (!F.missing || !where[k]));
    list.sort((a, b) => CATS.indexOf(cat(a)) - CATS.indexOf(cat(b)) || (isTm(a) ? (PLACE[W.tms[a].place] ?? 2) - (PLACE[W.tms[b].place] ?? 2) || W.tms[b].gain - W.tms[a].gain : isTutor(a) ? W.tutors[b].gain - W.tutors[a].gain : name(a).localeCompare(name(b))));
    el.querySelector(".wild-list").innerHTML = list.map((k) => {
        const used = [...new Set(where[k] || [])], t = W.tms[k] || W.tutors[k], m = t && move(k);
        const info = t ? `${CAT[m.cat]}${m.cat !== "X" && m.power > 1 ? ` ${m.power}` : ""} · ${t.gain} famílias ganhariam${t.place === "Não precisa" ? " · quase todos já têm na árvore" : t.place ? ` · lugar ${t.place.toLowerCase()}` : ""}${t.weak ? " · o Smogon quase não usa" : ""}${t.now || isTutor(k) ? "" : " · TM novo"}` : text(k);
        return `<button class="wild-mon it-item${used.length ? " used" : ""}" data-k="${k}" draggable="true" title="${esc(text(k))}"><span><strong>${esc(t ? m.name : name(k))}</strong><small class="muted">${esc(info)}</small>${used.length ? `<small class="it-in">em ${esc(used.slice(0, 3).join(", "))}${used.length > 3 ? ` e mais ${used.length - 3}` : ""}</small>` : ""}</span>${t ? `<div class="pick-types">${typeChip(m.type)}</div>` : ""}</button>`;
    }).join("") || '<p class="muted pad">Nenhum item com esses filtros.</p>';
    for (const b of el.querySelectorAll(".it-item")) {
        b.onclick = () => put(b.dataset.k);
        b.ondragstart = (e) => e.dataTransfer.setData("text/plain", b.dataset.k);
    }
}

function wire(where) {
    const { el, $, toast } = ui, p = place();
    for (const b of el.querySelectorAll(".wild-place")) b.onclick = () => { at = +b.dataset.i; sel = { sec: "extra", i: -1 }; draw(); };
    $("i-export").onclick = () => (W.places.some(changes) ? exportDialog(ui, "itens", toText()) : toast("Mude pelo menos um item antes de exportar."));
    $("i-import").onclick = () => importDialog(ui, "itens", fromText, (next) => edit(() => { plan = next; }));
    const filter = (i, ev, f, get) => { $(i)[ev] = (e) => { F[f] = get(e.target); drawList(where); el.querySelector(".wild-list").scrollTop = 0; }; };
    filter("i-q", "oninput", "q", (t) => t.value);
    filter("i-cat", "onchange", "cat", (t) => t.value);
    filter("i-type", "onchange", "type", (t) => t.value);
    filter("i-set", "onchange", "set", (t) => t.value);
    filter("i-missing", "onchange", "missing", (t) => t.checked);
    for (const box of el.querySelectorAll(".wild-sec")) {
        const sec = box.dataset.sec, shop = p.shops.find((s) => s.id === sec), back = box.querySelector(".wild-clear");
        box.onclick = () => { if (sel.sec !== sec) { sel = { sec, i: -1 }; draw(); } };
        box.ondragover = (e) => e.preventDefault();
        box.ondrop = (e) => { e.preventDefault(); const k = e.dataTransfer.getData("text/plain"); if (known(k)) put(k, { sec, i: -1 }); };
        if (back) back.onclick = (e) => { e.stopPropagation(); toast("Voltou ao que está no jogo.", "Desfazer", edit(() => { if (shop) delete plan.shops[sec]; else for (const s of p.spots) delete plan.spots[s.id]; })); };
        for (const s of box.querySelectorAll(".it-slot")) {
            const i = +s.dataset.n, del = s.querySelector(".it-del"), undo = s.querySelector(".it-back"), note = s.querySelector(".it-note");
            s.onclick = (e) => { e.stopPropagation(); sel = { sec, i: sel.sec === sec && sel.i === i ? -1 : i }; draw(); };
            s.onkeydown = (e) => { if (e.target === s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); s.click(); } };
            s.ondragover = (e) => { e.preventDefault(); s.classList.add("over"); };
            s.ondragleave = () => s.classList.remove("over");
            s.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const k = e.dataTransfer.getData("text/plain"); if (known(k)) put(k, { sec, i }); };
            if (undo) undo.onclick = (e) => { e.stopPropagation(); edit(() => { delete plan.spots[p.spots[i].id]; }); };
            const hm = s.querySelector(".it-hm");
            if (hm) { hm.onclick = (e) => e.stopPropagation(); hm.onchange = () => edit(() => { plan.hard[p.map][i].hm = hm.value; }); }
            if (del) del.onclick = (e) => {
                e.stopPropagation();
                sel = { sec, i: -1 };
                edit(() => (sec === "spots" ? setSpot(p.spots[i], "-") : shop ? setStock(shop, stock(shop).filter((_, j) => j !== i)) : setAdded(p, sec, added(p, sec).filter((_, j) => j !== i))));
            };
            if (note) { note.onclick = (e) => e.stopPropagation(); note.oninput = () => { plan[sec][p.map][i].note = note.value.replace(/[|\n]/g, " "); save(); }; }
        }
    }
}
