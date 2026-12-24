// O motor de batalha do jogo, numa linha à parte: recebe os times, devolve o que aconteceu e pergunta a próxima escolha
import { machine } from "./gba.js?v=43";

let base = null, info = null, m = null, ask = null, over = false, events = [], state = null, tally = null;

function read(at) {
    let s = "";
    const extra = { 4: 3, 11: 2, 16: 2, 0: 0, 7: 0, 9: 0, 10: 0, 15: 0, 21: 0, 22: 0 };
    for (let i = 0; i < 300; i++) {
        const c = m.r8(at + i);
        if (c === 0xff) break;
        if (c === 0xfe || c === 0xfa || c === 0xfb) s += " ";
        else if (c === 0xfc) { const k = m.r8(at + i + 1); i += 1 + (extra[k] ?? 1); }
        else s += info.chars[c] ?? "";
    }
    return s;
}

function line(s) {
    const g = /#(\w) ?([-\d ]*)/.exec(s);
    if (!g) { if (s.startsWith("CRASH")) over = "crash"; return; }
    const v = g[2].trim().split(" ").map(Number);
    switch (g[1]) {
        case "P": if (v[0] === 0 && v[1] === 0) state = { party: [[], []], on: [{}, {}] };
            state.party[v[0]][v[1]] = { species: v[2], hp: v[3], max: v[4], status: v[5], item: v[6] }; break;
        case "B": Object.assign(state.on[v[0]], { idx: v[1], species: v[2], hp: v[3], max: v[4], status: v[5], ability: v[6], item: v[7], moves: [] }); break;
        case "Y": state.on[v[0]].types = v.slice(1); break;
        case "G": state.on[v[0]].stage = v.slice(1).map((x) => x - 6); break;
        case "K": state.on[v[0]].moves[v[1]] = { id: v[2], pp: v[3] }; break;
        case "W": state.weather = v[0]; state.turn = v[2]; break;
        case "L":
            if (v[0] === 0) { const t = read(info.sym.gDisplayedStringBattle); if (t.trim() && t !== events.at(-1)?.text) events.push({ text: t }); }
            else if (v[0] === 1) events.push({ hp: v[2], max: v[3], who: v[1] });
            else if (v[0] === 2) events.push({ into: v[2], who: v[1], species: v[3], hp: v[4] });
            break;
        case "A": ask = { kind: v[0], moves: v[1], party: v[2], trapped: v[3], mega: v[4] }; break;
        case "T": events.push({ turn: v[0] }); break;
        case "R": if (tally) { tally.n++; tally.turns += v[2] + 1; if (v[1] === 1) tally.win++; else if (v[1] !== 2) tally.draw++; }
            over = v[1] === 1 ? "win" : v[1] === 2 ? "lose" : "draw"; break;
    }
}

function set(values) {
    const dv = new DataView(base.buffer);
    for (const [k, v] of Object.entries(values)) dv.setUint32(info.sym[k], v, true);
    return dv;
}

function go() {
    const limit = performance.now() + 20000;
    while (!ask && !over && m.exit === null && performance.now() < limit) m.run(2e5);
    if (!ask && !over) over = "crash";
    postMessage({ type: "turn", events, state, ask, over });
    events = [];
}

onmessage = async ({ data }) => {
    try {
        if (data.type === "load") {
            const r = await fetch(data.url);
            if (!r.ok) throw new Error("battle.bin " + r.status);
            base = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
            info = data.info;
            postMessage({ type: "ready" });
        } else if (data.type === "start") {
            const rom = base, dv = set({ gTeamCount: 1, gTeamHuman: 1, gTeamLog: 1 });
            tally = null;
            rom.set(data.teams, info.sym.gTeams);
            dv.setUint32(info.sym.gSimSeed, data.seed, true);
            dv.setUint32(info.sym.gTeamWeather, data.weather || 0, true);
            ask = null; over = false; events = []; state = null;
            m = machine(rom, line);
            go();
        } else if (data.type === "sim") {
            // (a IA do jogo dos dois lados, n lutas seguidas)
            const dv = set({ gTeamCount: data.n, gTeamHuman: 0, gTeamLog: +data.log, gTeamWeather: 0 });
            for (let i = 0; i < data.n; i++) base.set(data.teams, info.sym.gTeams + i * data.teams.length);
            dv.setUint32(info.sym.gSimSeed, data.seed, true);
            ask = null; over = false; events = []; state = null; tally = { win: 0, draw: 0, turns: 0, n: 0 };
            if (data.log) events.push({ turn: 1 });
            m = machine(base, line);
            const limit = performance.now() + 60000;
            while (tally.n < data.n && over !== "crash" && m.exit === null && performance.now() < limit) m.run(2e5);
            if (tally.n < data.n) throw new Error("uma luta não terminou");
            postMessage({ type: "sim", ...tally, over, events });
            events = [];
        } else if (data.type === "answer") {
            ask = null;
            m.w32(info.sym.gTeamAnswer, data.value | 0);
            go();
        }
    } catch (err) { postMessage({ type: "error", text: err.message }); }
};
