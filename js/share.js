// O que as abas de montar o jogo (Selvagens, Itens e TMs, Treinadores) têm em comum: o texto que vai e volta e os dados do ranking

const files = {};
export const getJson = (f) => files[f] ||= fetch("data/" + f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); })
    .catch((err) => { delete files[f]; throw err; });

export const winColor = (v) => (v === undefined ? "#777" : v < 40 ? "#f4b6b0" : v < 50 ? "#f9dfa3" : v <= 65 ? "#bfe3b4" : "#a9cdf2");

function open(ui, title, help, text, readOnly, actions) {
    const { $ } = ui;
    $("io-title").textContent = title;
    $("io-help").textContent = help;
    $("io-text").value = text;
    $("io-text").readOnly = readOnly;
    $("io-actions").innerHTML = actions;
    $("io").showModal();
}

export function exportDialog(ui, what, text) {
    const { $ } = ui;
    open(ui, `Exportar ${what}`, "Mande este texto (ou o arquivo) para o Claude pôr no jogo. Ele também serve para continuar em outro navegador, em Importar.", text, true,
        `<button id="io-copy">Copiar</button><button id="io-file" class="ghost">Baixar .txt</button>`);
    $("io-copy").onclick = () => ui.copyText(text);
    $("io-file").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
        a.download = `${what}-remnant.txt`;
        a.click();
    };
}

// read(texto) devolve { next, bad } ou reclama; apply(next) devolve o desfazer
export function importDialog(ui, what, read, apply) {
    const { $, toast } = ui;
    open(ui, `Importar ${what}`, "Cole o texto exportado aqui. Ele entra no lugar de tudo o que está montado agora.", "", false,
        `<button id="io-go">Importar</button><label class="file ghost">Abrir arquivo<input id="io-upload" type="file" accept=".txt,text/plain" hidden></label>`);
    $("io-upload").onchange = async (e) => { const f = e.target.files[0]; if (f) $("io-text").value = await f.text(); };
    $("io-go").onclick = () => {
        let r;
        try { r = read($("io-text").value); } catch (err) { return toast("Não entendi: " + err.message); }
        $("io").close();
        const undo = apply(r.next);
        toast(r.bad.length ? `Importado, mas não reconheci: ${r.bad.slice(0, 5).join(", ")}.` : "Importado.", "Desfazer", undo);
    };
}

// ---- a planilha do projeto (pokemon-remnant/docs/remnant/jogo.xlsx), só no computador, com tools/planilha.py no ar.
// O que muda aqui vai para ela sozinho, e o que muda nela no Excel entra aqui quando a janela volta à frente. Cada aba guarda
// como a planilha estava na última vez (BASE): assim uma mudança de um lado não apaga a do outro
const BASE = (tab) => `remnant-sheet-${tab}`;
const tabs = {};                                                   // aba: { get, set, redraw, ui, timer, busy }
let when = null, state = "", quiet = false;
const same = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x)) ?? "";
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
export function merge(base, mine, theirs) {
    if (same(mine) === same(base)) return theirs;
    if (!isObj(mine) || !isObj(theirs)) return mine;
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
        const v = merge(isObj(base) ? base[k] : undefined, mine[k], theirs[k]);
        if (v !== undefined) out[k] = v;
    }
    return out;
}
const NOTE = { "": "Fica salvo só neste navegador", ok: "Salvo na planilha", saving: "Salvando na planilha…", excel: "Feche a planilha no Excel para salvar", off: "Sem a planilha: abra pelo \"Abrir Remnant\"" };
export const sheetNote = () => `<span class="sheet-state small ${state}" role="status">${NOTE[state]}</span>`;
function show(s) {
    state = s;
    for (const el of document.querySelectorAll(".sheet-state")) { el.textContent = NOTE[s]; el.className = `sheet-state small ${s}`; }
}
const getBase = (tab) => { try { return JSON.parse(localStorage.getItem(BASE(tab))) ?? undefined; } catch { return undefined; } };
const setBase = (tab, v) => localStorage.setItem(BASE(tab), JSON.stringify(v));

async function fetchSheet() {
    const r = await fetch("planilha", { cache: "no-store" }), d = await r.json();
    if (!r.ok) throw new Error(d.erro);
    when = d.quando;
    return d;
}
function take(tab, d) {
    const t = tabs[tab], mine = JSON.parse(JSON.stringify(t.get())), theirs = d.dados?.[tab];
    if (!theirs) return push(tab);
    const next = merge(getBase(tab), mine, theirs);
    if (same(next) !== same(mine)) { quiet = true; try { t.set(JSON.parse(JSON.stringify(next))); } finally { quiet = false; } }
    setBase(tab, theirs);
    if (same(next) !== same(theirs)) push(tab); else show("ok");
}
async function pull(only) {
    const d = await fetchSheet();
    for (const tab of only || Object.keys(tabs)) take(tab, d);
    const ui = Object.values(tabs)[0]?.ui;
    if (d.erros.length && ui) ui.toast(`Não entendi na planilha: ${d.erros.slice(0, 2).join("; ")}${d.erros.length > 2 ? ` e mais ${d.erros.length - 2}` : ""}.`);
}
// (chamada quando a aba abre: get dá o que está montado, set troca)
export async function sheetOpen(tab, ui, get, set, redraw) {
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return;
    tabs[tab] = { ui, get, set, redraw };
    try { await pull([tab]); } catch (err) { console.warn(err); show("off"); if (when !== null) ui.toast("Não deu para ler a planilha: " + err.message); }
}
function push(tab) { const t = tabs[tab]; clearTimeout(t.timer); t.timer = setTimeout(() => send(tab), 600); show("saving"); }
export function sheetSave(tab) { if (tabs[tab] && when !== null && !quiet) push(tab); }
let line = Promise.resolve();                                      // (um de cada vez: cada um muda a data do arquivo)
function send(tab) {
    return line = line.then(async () => {
        const dados = JSON.parse(JSON.stringify(tabs[tab].get()));
        const r = await fetch("planilha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aba: tab, dados, quando: when }) }), d = await r.json();
        if (r.status === 409) { await pull(); redraw(); return; }                  // (mudou no Excel: junta e salva de novo)
        if (r.status === 423) return show("excel");
        if (!r.ok) throw new Error(d.erro);
        when = d.quando;
        setBase(tab, dados);
        if (same(tabs[tab].get()) !== same(dados)) push(tab); else show("ok");
    }).catch((err) => { console.warn(err); show("off"); });
}
const redraw = () => { for (const t of Object.values(tabs)) if (t.redraw.on()) t.redraw.draw(); };
async function look() {
    if (!Object.keys(tabs).length || document.hidden) return;
    try {
        const d = await (await fetch("planilha/quando", { cache: "no-store" })).json();
        if (when === null || d.quando !== when) { await pull(); redraw(); }
        else if (state === "excel" || state === "off") for (const tab in tabs) if (same(tabs[tab].get()) !== same(getBase(tab))) push(tab); else show("ok");
    } catch { show("off"); }
}
addEventListener("focus", look);
document.addEventListener("visibilitychange", look);
