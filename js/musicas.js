// A aba Músicas (só com a senha do dono): ouvir as prévias da trilha, marcar Gostei ou Refazer e copiar a resposta.
// A lista vem de data/musicas.json e os arquivos ficam em musicas/<id>.mp3
import { getJson } from "./share.js?v=86";

const STORE = "remnant-music-v2";
const audio = new Audio();
audio.preload = "none";
let D = null, ui = null, at = 0, votes = {};
try { votes = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* sem votos guardados */ }

const save = () => { try { localStorage.setItem(STORE, JSON.stringify(votes)); } catch { /* navegador sem espaço */ } };
const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const el = (id) => document.getElementById(id);
const here = () => D && el("mu-list");
export const stopMusic = () => audio.pause();

export async function musicPanel(ed, tools) {
    ui = tools;
    if (!D) {
        ed.innerHTML = '<p class="muted pad">Carregando as músicas…</p>';
        try { D = await getJson("musicas.json"); } catch (err) {
            ed.innerHTML = `<p class="error pad">Não deu para carregar as músicas: ${ui.esc(err.message)}</p>`;
            return;
        }
        if (!ui.active()) return;
    }
    const e = ui.esc;
    let cat = "";
    ed.innerHTML = `<div class="mu">
      <div class="mu-now"><h2 id="mu-name"></h2><p id="mu-desc" class="muted"></p>
        <button id="mu-wave" aria-label="Ir para um ponto da música"></button>
        <div class="mu-ctl"><button id="mu-play">Tocar</button><button id="mu-prev" class="ghost">Anterior</button><button id="mu-next" class="ghost">Próxima</button><span id="mu-time" class="muted"></span></div></div>
      <p class="muted">Marque Gostei ou Refazer em cada uma, copie a resposta e cole na conversa. As músicas tocam duas vezes seguidas, e os toques, uma.</p>
      <div class="mu-ctl"><button id="mu-copy">Copiar resposta</button><span id="mu-count" class="muted"></span></div>
      <div id="mu-list">${D.map((d, n) => (d.c !== cat ? `<h3>${e(cat = d.c)}</h3>` : "") + `<div class="mu-row" data-n="${n}">
        <button class="ghost" data-play aria-label="Tocar ${e(d.t)}">▶</button><div><b>${e(d.t)}</b><small class="muted">${e(d.d)}</small></div>
        ${d.ok ? '<small class="muted mu-side">No jogo</small>' : `<div class="mu-side"><button class="ghost" data-v="g">Gostei</button><button class="ghost" data-v="r">Refazer</button></div>
        <input data-note placeholder="O que mudar?" aria-label="O que mudar em ${e(d.t)}" hidden>`}</div>`).join("")}</div></div>`;
    const list = el("mu-list");
    list.onclick = (ev) => {
        const row = ev.target.closest(".mu-row"), b = ev.target.closest("button");
        if (!row || !b) return;
        const n = +row.dataset.n, id = D[n].id;
        if ("play" in b.dataset) return n === at && !audio.paused ? audio.pause() : play(n);
        votes[id] = { ...votes[id], v: votes[id]?.v === b.dataset.v ? "" : b.dataset.v };
        save();
        paint();
    };
    list.oninput = (ev) => {
        const id = D[+ev.target.closest(".mu-row").dataset.n].id;
        votes[id] = { ...votes[id], n: ev.target.value };
        save();
    };
    el("mu-play").onclick = () => (audio.paused ? play(at) : audio.pause());
    el("mu-prev").onclick = () => play((at + D.length - 1) % D.length);
    el("mu-next").onclick = () => play((at + 1) % D.length);
    el("mu-wave").onclick = (ev) => {
        const r = el("mu-wave").getBoundingClientRect();
        if (ev.detail && audio.duration) audio.currentTime = (ev.clientX - r.left) / r.width * audio.duration;
        if (audio.paused) play(at);
    };
    el("mu-copy").onclick = () => ui.copyText(answer());
    show();
    paint();
}

function play(n) {
    const src = `musicas/${D[n].id}.mp3?v=2`;
    at = n;
    if (!audio.src.endsWith(src)) audio.src = src;
    show();
    audio.play().catch((err) => err.name !== "AbortError" && ui.toast("Não consegui tocar esta música. Tente de novo."));
}

function show() {
    if (!here()) return;
    const d = D[at];
    el("mu-name").textContent = d.t;
    el("mu-desc").textContent = d.d || "Toque curto, toca uma vez.";
    el("mu-wave").innerHTML = d.k.map((k) => `<i style="height:${Math.max(4, k)}%"></i>`).join("");
    tick();
    state();
}

function tick() {
    if (!here()) return;
    const mine = audio.src.endsWith(`musicas/${D[at].id}.mp3?v=2`), t = mine ? audio.currentTime : 0, all = (mine && audio.duration) || D[at].s;
    el("mu-time").textContent = `${clock(t)} / ${clock(all)}`;
    [...el("mu-wave").children].forEach((b, i, l) => b.classList.toggle("on", i / l.length < t / all));
}

function state() {
    if (!here()) return;
    el("mu-play").textContent = audio.paused ? "Tocar" : "Pausar";
    for (const r of document.querySelectorAll(".mu-row")) {
        const on = +r.dataset.n === at;
        r.classList.toggle("on", on);
        r.querySelector("[data-play]").textContent = on && !audio.paused ? "❚❚" : "▶";
    }
}

function paint() {
    for (const r of document.querySelectorAll(".mu-row")) {
        const v = votes[D[+r.dataset.n].id] || {}, note = r.querySelector("[data-note]");
        if (!note) continue;
        for (const b of r.querySelectorAll("[data-v]")) { b.classList.toggle("on", b.dataset.v === v.v); b.setAttribute("aria-pressed", b.dataset.v === v.v); }
        note.hidden = v.v !== "r";
        if (note !== document.activeElement) note.value = v.n || "";
    }
    const [g, r, s] = groups();
    el("mu-count").textContent = `${g.length} gostei, ${r.length} refazer, ${s.length} sem voto`;
}

const groups = () => ["g", "r", ""].map((v) => D.filter((d) => !d.ok && (votes[d.id]?.v || "") === v));
function answer() {
    const [g, r, s] = groups(), names = (l) => l.map((d) => d.t).join(", ") || "nenhuma";
    return `Gostei: ${names(g)}\nRefazer: ${r.map((d) => d.t + (votes[d.id].n ? ` (${votes[d.id].n})` : "")).join(", ") || "nenhuma"}\nSem voto: ${names(s)}`;
}

audio.ontimeupdate = tick;
audio.onplay = audio.onpause = state;
audio.onended = () => (here() && at < D.length - 1 ? play(at + 1) : state());
