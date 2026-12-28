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
