// A aba Selvagens: em cada lugar do jogo, quem aparece no mato, no surf e na pesca. O texto exportado vai para o jogo.
// Os lugares vêm de data/wild.json (tools/wild.py); as vitórias, de data/ranking.json

const STORE = "remnant-wild-v1";
const HEAD = "REMNANT SELVAGENS v1";
const KINDS = { mato: "Mato", surf: "Surf", good: "Pesca · GOOD ROD", super: "Pesca · SUPER ROD" };
const SHORT = { mato: "mato", surf: "surf", good: "good rod", super: "super rod" };

let W = null, wins = null, loading = null, ui = null;
let plan = {}, at = 0, kind = "", slot = -1;                          // plan[lugar][seção] = as vagas, na ordem das chances ("" = vazia)
let F = { q: "", type: "", gen: "", sort: "end", missing: false };
let parent, kids;

const key = (k) => k.replace(/^SPECIES_/, "");
const sp = (k) => ui.G.E.species[k];
const place = () => W.places[at];
const kindsOf = (p) => Object.keys(p.now);
const kindName = (p, k) => (k === "mato" && p.indoor ? "Chão" : KINDS[k]);
const slotsOf = (id, k) => plan[id]?.[k] || W.rates[k].map(() => "");
const filled = (id, k) => (plan[id]?.[k] || []).filter(Boolean).length;
const pct = (k) => wins[k]?.rank?.[0]?.[1];
const color = (v) => (v === undefined ? "#777" : v < 40 ? "#f4b6b0" : v < 50 ? "#f9dfa3" : v <= 65 ? "#bfe3b4" : "#a9cdf2");
const save = () => localStorage.setItem(STORE, JSON.stringify(plan));

// ---- as famílias
const isBaby = (k) => W.other[k] === "ovo";
function family(k) { const out = [k]; for (const f of out) out.push(...(kids[f] || []).filter((x) => !out.includes(x))); return out; }
const rootOf = (k) => { while (parent[k]) k = parent[k]; return k; };
// a primeira camada: quem não vem de ninguém, ou só vem de um bebê que veio depois (PIKACHU, CLEFAIRY…; TOGETIC e LUCARIO não)
const isFirst = (k) => W.other[k] !== "lendário" && (!parent[k] || (isBaby(parent[k]) && sp(k).dex !== sp(parent[k]).dex + 1));
const firstOf = (k) => { while (!isFirst(k) && parent[k]) k = parent[k]; return k; };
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

// ---- mexer
function edit(fn) { const before = JSON.stringify(plan); fn(); save(); draw(); return () => { plan = JSON.parse(before); save(); draw(); }; }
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
    edit(() => setSlots(place().id, k, list));
}

// ---- o texto que vai e volta
function toText(where) {
    const out = [HEAD, "# chance de cada vaga e quem aparece nela; \"-\" é uma vaga vazia", ""];
    for (const p of W.places) {
        const ks = kindsOf(p).filter((k) => filled(p.id, k));
        if (!ks.length) continue;
        out.push(`${p.name}${p.note ? ` (${p.note})` : ""} [${p.id}]`);
        for (const k of ks) out.push(`  ${SHORT[k]}: ` + slotsOf(p.id, k).map((s, i) => `${W.rates[k][i]}% ${s ? key(s) : "-"}`).join(", "));
        out.push("");
    }
    const miss = missingOnes(where);
    out.push(`# ainda sem lugar (${miss.length}): ${miss.map(key).join(", ") || "nenhum"}`);
    return out.join("\n");
}
function fromText(text) {
    if (!text.includes(HEAD)) throw new Error("não é um texto da aba Selvagens");
    const next = {}, bad = [];
    let p = null;
    for (const line of text.split(/\r?\n/)) {
        if (/^\s*#/.test(line) || !line.trim() || line.includes(HEAD)) continue;
        const h = /\[(\w+)\]\s*$/.exec(line);
        if (h) { p = W.places.find((x) => x.id === h[1]); if (!p) bad.push(h[1]); continue; }
        const m = /^\s*([\w ]+?):\s*(.*)$/.exec(line), k = m && Object.keys(SHORT).find((x) => SHORT[x] === m[1]);
        if (!p || !k || !kindsOf(p).includes(k)) continue;
        const names = m[2].split(",").map((s) => s.trim().replace(/^\d+%\s*/, ""));
        (next[p.id] ||= {})[k] = W.rates[k].map((_, i) => {
            const n = names[i];
            if (!n || n === "-") return "";
            if (sp("SPECIES_" + n)) return "SPECIES_" + n;
            bad.push(n);
            return "";
        });
    }
    return { next, bad };
}
function dialog(title, help, text, readOnly, actions) {
    const { $ } = ui;
    $("io-title").textContent = title;
    $("io-help").textContent = help;
    $("io-text").value = text;
    $("io-text").readOnly = readOnly;
    $("io-actions").innerHTML = actions;
    $("io").showModal();
}
function exportText() {
    const { $ } = ui, text = toText(whereIs());
    dialog("Exportar selvagens", "Mande este texto (ou o arquivo) para o Claude pôr no jogo. Ele também serve para continuar em outro navegador, em Importar.", text, true,
        `<button id="io-copy">Copiar</button><button id="io-file" class="ghost">Baixar .txt</button>`);
    $("io-copy").onclick = () => ui.copyText(text);
    $("io-file").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
        a.download = "selvagens-remnant.txt";
        a.click();
    };
}
function importText() {
    const { $, toast } = ui;
    dialog("Importar selvagens", "Cole o texto exportado aqui. Ele entra no lugar de tudo o que está montado agora.", "", false,
        `<button id="io-go">Importar</button><label class="file ghost">Abrir arquivo<input id="io-upload" type="file" accept=".txt,text/plain" hidden></label>`);
    $("io-upload").onchange = async (e) => { const f = e.target.files[0]; if (f) $("io-text").value = await f.text(); };
    $("io-go").onclick = () => {
        let r;
        try { r = fromText($("io-text").value); } catch (err) { return toast("Não entendi: " + err.message); }
        $("io").close();
        const undo = edit(() => { plan = r.next; });
        toast(r.bad.length ? `Importado, mas não reconheci: ${r.bad.slice(0, 5).join(", ")}.` : "Importado.", "Desfazer", undo);
    };
}

// ---- a tela
function load() {
    const get = (f) => fetch("data/" + f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
    return loading ||= Promise.all([get("wild.json"), get("ranking.json")]).then(([w, r]) => {
        W = w;
        wins = r.mons;
        parent = {}; kids = {};
        for (const e of ui.G.E.evolutions) {
            parent[e.to] = e.from;
            if (!(kids[e.from] ||= []).includes(e.to)) kids[e.from].push(e.to);
        }
        try { plan = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { plan = {}; }
    }).catch((err) => { loading = null; throw err; });
}

export function wildPanel(el, ctx) {
    ui = ctx;
    ui.el = el;
    if (W) return draw();
    el.innerHTML = '<p class="muted pad">Carregando os lugares…</p>';
    load().then(() => ui.active() && draw(), (err) => { el.innerHTML = `<p class="error pad">Não deu para carregar os lugares: ${ui.esc(err.message)}</p>`; });
}

const badge = (k) => `<b class="wr" style="--w:${color(pct(k))}">${pct(k) ?? "?"}%</b>`;

function draw() {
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
          <header><h3>${kindName(p, k)}</h3><span class="muted small">${n ? `${n} de ${list.length} vagas` : "vazio: fica como está no jogo"}</span>${n ? `<button class="ghost wild-clear">Limpar</button>` : ""}</header>
          <div class="wild-slots">${list.map((s, i) => `<div class="wild-slot${s ? "" : " empty"}${k === kind && i === slot ? " on" : ""}" data-n="${i}" ${s ? 'draggable="true"' : ""} role="button" tabindex="0" aria-label="Vaga de ${W.rates[k][i]}%${s ? ": " + esc(sp(s).name) : ", vazia"}">
              <i>${W.rates[k][i]}%</i>${s ? `${icon(sp(s))}<span>${esc(sp(s).name)}${sum[s] > W.rates[k][i] ? `<small>ao todo ${sum[s]}%</small>` : ""}</span><button class="wild-x" aria-label="Tirar ${esc(sp(s).name)}">✕</button>` : `<span class="muted">vazia</span>`}</div>`).join("")}</div>
          ${now.length ? `<div class="wild-now"><span class="muted small">Hoje no jogo</span>${now.map((s) => `<span title="${esc(sp(s)?.name || key(s))}">${sp(s) ? icon(sp(s), 24) : esc(key(s))}</span>`).join("")}<button class="ghost wild-use" title="Os evoluídos entram como a primeira forma">Usar estes</button></div>` : ""}
        </section>`;
    }).join("");
    el.innerHTML = `<div class="wild">
      <aside class="wild-places">${places}</aside>
      <div class="wild-main">
        <div class="wild-head"><div><h2>${esc(p.name)}</h2><span class="muted">${esc(p.note)}</span></div>
          <div class="actions"><button id="w-export">Exportar</button><button id="w-import" class="ghost">Importar</button></div></div>
        <p class="muted small wild-help">Clique num Pokémon da lista para pôr na próxima vaga da parte marcada, ou arraste até a vaga. A mesma espécie pode ocupar várias. Vaga que sobrar vazia numa parte começada eu completo repetindo os que você pôs.</p>
        ${sections}
      </div>
      <aside class="wild-pick">
        <div class="wild-filters">
          <input id="w-q" placeholder="Procurar pelo nome ou número" value="${esc(F.q)}">
          <select id="w-type" aria-label="Tipo"><option value="">Todos os tipos</option>${ui.types.map((t) => `<option ${t === F.type ? "selected" : ""}>${t}</option>`).join("")}</select>
          <select id="w-gen" aria-label="Geração"><option value="">Todas as gerações</option>${[1, 2, 3, 4].map((g) => `<option value="${g}" ${+F.gen === g ? "selected" : ""}>Geração ${g}</option>`).join("")}</select>
          <select id="w-sort" aria-label="Ordem">${[["end", "Vitórias da forma final"], ["own", "Vitórias da 1ª forma"], ["weak", "Mais fracos primeiro"], ["dex", "Número"]].map(([v, t]) => `<option value="${v}" ${v === F.sort ? "selected" : ""}>${t}</option>`).join("")}</select>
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
    const list = Object.keys(G.E.species).filter((k) => isFirst(k) && (!F.missing || lost.has(k)) && (!F.gen || genOf(sp(k).dex) === +F.gen)
        && family(k).some((f) => (!q || sp(f).name.toUpperCase().includes(q) || String(sp(f).dex) === q) && (!F.type || sp(f).types.includes(F.type))));
    list.sort({ end: (a, b) => end(b) - end(a), own: (a, b) => (pct(b) ?? 0) - (pct(a) ?? 0), weak: (a, b) => end(a) - end(b), dex: (a, b) => sp(a).dex - sp(b).dex }[F.sort]);
    el.querySelector(".wild-list").innerHTML = list.map((k) => {
        const b = best(k), used = [...(where[k] || [])];
        const notes = [W.other[k] ? `já vem de ${W.other[k]}` : "", used.length ? `em ${used.slice(0, 3).join(", ")}${used.length > 3 ? ` e mais ${used.length - 3}` : ""}` : ""].filter(Boolean).join(" · ");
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
    $("w-export").onclick = () => (Object.keys(plan).length ? exportText() : toast("Ponha pelo menos um Pokémon num lugar antes de exportar."));
    $("w-import").onclick = importText;
    const filter = (i, ev, f, get) => { $(i)[ev] = (e) => { F[f] = get(e.target); drawList(where, miss); el.querySelector(".wild-list").scrollTop = 0; }; };
    filter("w-q", "oninput", "q", (t) => t.value);
    filter("w-type", "onchange", "type", (t) => t.value);
    filter("w-gen", "onchange", "gen", (t) => t.value);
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
            toast("Entraram os de hoje, na primeira forma.", "Desfazer", edit(() => setSlots(id, k, place().now[k].map((s) => (sp(s) ? firstOf(s) : "")))));
        };
        for (const s of sec.querySelectorAll(".wild-slot")) {
            const i = +s.dataset.n;
            s.onclick = (e) => { e.stopPropagation(); slot = kind === k && slot === i ? -1 : i; kind = k; draw(); };
            s.onkeydown = (e) => { if (e.target === s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); s.click(); } };
            const x = s.querySelector(".wild-x");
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
