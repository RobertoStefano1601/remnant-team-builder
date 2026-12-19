// O teste de combate: o Pokémon montado contra um adversário fixo de cada classe, um contra um, muitas vezes.
// Uma simulação simples, no espírito de tools/remnant/trees/battles.py do jogo: dano do jogo no level 50, tipos, STAB,
// crítico, precisão, prioridade e velocidade, os efeitos das classes e das maestrias, status e os golpes de status mais
// comuns. Sem trocas, sem itens, e das habilidades só LEVITATE.
import { ROLES, has, NODES } from "./engine.js";

const HP = 0, ATK = 1, DEF = 2, SPE = 3, SPA = 4, SPD = 5;

// O adversário de cada classe: a linha (pela primeira forma), até onde evolui e o que segue. Escolhas minhas,
// um tipo diferente para cada, e todos no caminho natural da classe
export const FOES = [
    { role: 1, start: "SPECIES_GROWLITHE", path: 25 },       // SLAYER: ARCANINE
    { role: 2, start: "SPECIES_SQUIRTLE", path: 5 },         // WALL: BLASTOISE
    { role: 3, start: "SPECIES_ELECTRIKE", path: 15 },       // RACER: MANECTRIC
    { role: 4, start: "SPECIES_ARON", path: 5 },             // TANK: AGGRON
    { role: 5, start: "SPECIES_ZUBAT", path: 15 },           // SUPPORT: CROBAT
    { role: 6, start: "SPECIES_GASTLY", path: 25 },          // ASSASSIN: GENGAR
];

const CHART = {     // atacante -> {defensor: multiplicador}
    NORMAL: { ROCK: .5, GHOST: 0, STEEL: .5 },
    FIRE: { FIRE: .5, WATER: .5, GRASS: 2, ICE: 2, BUG: 2, ROCK: .5, DRAGON: .5, STEEL: 2 },
    WATER: { FIRE: 2, WATER: .5, GRASS: .5, GROUND: 2, ROCK: 2, DRAGON: .5 },
    ELECTRIC: { WATER: 2, ELECTRIC: .5, GRASS: .5, GROUND: 0, FLYING: 2, DRAGON: .5 },
    GRASS: { FIRE: .5, WATER: 2, GRASS: .5, POISON: .5, GROUND: 2, FLYING: .5, BUG: .5, ROCK: 2, DRAGON: .5, STEEL: .5 },
    ICE: { FIRE: .5, WATER: .5, GRASS: 2, ICE: .5, GROUND: 2, FLYING: 2, DRAGON: 2, STEEL: .5 },
    FIGHTING: { NORMAL: 2, ICE: 2, POISON: .5, FLYING: .5, PSYCHIC: .5, BUG: .5, ROCK: 2, GHOST: 0, DARK: 2, STEEL: 2, FAIRY: .5 },
    POISON: { GRASS: 2, POISON: .5, GROUND: .5, ROCK: .5, GHOST: .5, STEEL: 0, FAIRY: 2 },
    GROUND: { FIRE: 2, ELECTRIC: 2, GRASS: .5, POISON: 2, FLYING: 0, BUG: .5, ROCK: 2, STEEL: 2 },
    FLYING: { ELECTRIC: .5, GRASS: 2, FIGHTING: 2, BUG: 2, ROCK: .5, STEEL: .5 },
    PSYCHIC: { FIGHTING: 2, POISON: 2, PSYCHIC: .5, DARK: 0, STEEL: .5 },
    BUG: { FIRE: .5, GRASS: 2, FIGHTING: .5, POISON: .5, FLYING: .5, PSYCHIC: 2, GHOST: .5, DARK: 2, STEEL: .5, FAIRY: .5 },
    ROCK: { FIRE: 2, ICE: 2, FIGHTING: .5, GROUND: .5, FLYING: 2, BUG: 2, STEEL: .5 },
    GHOST: { NORMAL: 0, PSYCHIC: 2, GHOST: 2, DARK: .5 },
    DRAGON: { DRAGON: 2, STEEL: .5, FAIRY: 0 },
    DARK: { FIGHTING: .5, PSYCHIC: 2, GHOST: 2, DARK: .5, FAIRY: .5 },
    STEEL: { FIRE: .5, WATER: .5, ELECTRIC: .5, ICE: 2, ROCK: 2, STEEL: .5, FAIRY: 2 },
    FAIRY: { FIRE: .5, FIGHTING: 2, POISON: .5, DRAGON: 2, DARK: 2, STEEL: .5 },
};
export function effect(type, types) {
    return [...new Set(types)].reduce((m, t) => m * (CHART[type]?.[t] ?? 1), 1);
}

const list = (s) => s.split(" ").map((m) => "MOVE_" + m);
const TRICKS = {};
const trick = (names, v) => list(names).forEach((m) => (TRICKS[m] = v));
trick("SPORE SLEEP_POWDER HYPNOSIS LOVELY_KISS SING GRASS_WHISTLE DARK_VOID", { status: "slp" });
trick("YAWN", { status: "slp", yawn: true });
trick("THUNDER_WAVE STUN_SPORE GLARE", { status: "par" });
trick("WILL_O_WISP", { status: "brn" });
trick("TOXIC", { status: "tox" });
trick("POISON_POWDER POISON_GAS", { status: "psn" });
trick("LEECH_SEED", { seed: true });
trick("CONFUSE_RAY SUPERSONIC SWEET_KISS TEETER_DANCE", { confuse: true });
trick("RECOVER ROOST SLACK_OFF SOFT_BOILED MILK_DRINK SYNTHESIS MOONLIGHT MORNING_SUN WISH", { heal: 2 });
trick("LIFE_DEW", { heal: 4 });
trick("REST", { rest: true });
trick("SWORDS_DANCE", { up: { [ATK]: 2 } });
trick("NASTY_PLOT", { up: { [SPA]: 2 } });
trick("TAIL_GLOW", { up: { [SPA]: 3 } });
trick("DRAGON_DANCE", { up: { [ATK]: 1, [SPE]: 1 } });
trick("QUIVER_DANCE", { up: { [SPA]: 1, [SPD]: 1, [SPE]: 1 } });
trick("CALM_MIND", { up: { [SPA]: 1, [SPD]: 1 } });
trick("BULK_UP COIL", { up: { [ATK]: 1, [DEF]: 1 } });
trick("CURSE", { up: { [ATK]: 1, [DEF]: 1, [SPE]: -1 } });
trick("SHELL_SMASH", { up: { [ATK]: 2, [SPA]: 2, [SPE]: 2, [DEF]: -1, [SPD]: -1 } });
trick("GROWTH WORK_UP", { up: { [ATK]: 1, [SPA]: 1 } });
trick("HOWL MEDITATE HONE_CLAWS", { up: { [ATK]: 1 } });
trick("IRON_DEFENSE BARRIER ACID_ARMOR", { up: { [DEF]: 2 } });
trick("AMNESIA", { up: { [SPD]: 2 } });
trick("COTTON_GUARD", { up: { [DEF]: 3 } });
trick("COSMIC_POWER DEFEND_ORDER STOCKPILE", { up: { [DEF]: 1, [SPD]: 1 } });
trick("AGILITY ROCK_POLISH AUTOTOMIZE", { up: { [SPE]: 2 } });
trick("CHARM FEATHER_DANCE", { down: { [ATK]: 2 } });
trick("SCREECH", { down: { [DEF]: 2 } });
trick("FAKE_TEARS METAL_SOUND", { down: { [SPD]: 2 } });
trick("SCARY_FACE COTTON_SPORE", { down: { [SPE]: 2 } });
trick("EERIE_IMPULSE", { down: { [SPA]: 2 } });
trick("TICKLE", { down: { [ATK]: 1, [DEF]: 1 } });
trick("NOBLE_ROAR", { down: { [ATK]: 1, [SPA]: 1 } });
const FIXED = { MOVE_NIGHT_SHADE: 50, MOVE_SEISMIC_TOSS: 50, MOVE_SONIC_BOOM: 20, MOVE_DRAGON_RAGE: 40 };
const ODD = new Set(list("FOCUS_PUNCH DREAM_EATER LAST_RESORT SYNCHRONOISE BELCH SPIT_UP SNORE FLING BEAT_UP PRESENT TRUMP_CARD BIDE FUTURE_SIGHT " +
    "DOOM_DESIRE FAKE_OUT FIRST_IMPRESSION EXPLOSION SELF_DESTRUCT FINAL_GAMBIT SHEER_COLD HORN_DRILL FISSURE GUILLOTINE ENDEAVOR SUPER_FANG " +
    "SUCKER_PUNCH STRUGGLE NATURAL_GIFT COUNTER MIRROR_COAT METAL_BURST PSYWAVE"));
const GUESS = { MOVE_GRASS_KNOT: 70, MOVE_LOW_KICK: 65, MOVE_FLAIL: 60, MOVE_REVERSAL: 65, MOVE_GYRO_BALL: 75, MOVE_HEAVY_SLAM: 85, MOVE_RETURN: 102,
    MOVE_FRUSTRATION: 102, MOVE_ELECTRO_BALL: 80, MOVE_PUNISHMENT: 60, MOVE_WRING_OUT: 60, MOVE_CRUSH_GRIP: 60, MOVE_HEX: 65, MOVE_ERUPTION: 120,
    MOVE_WATER_SPOUT: 120, MOVE_HIDDEN_POWER: 60, MOVE_MAGNITUDE: 70, MOVE_PAYBACK: 60, MOVE_AVALANCHE: 60, MOVE_REVENGE: 60 };
const CHARGES = new Set(list("SOLAR_BEAM SOLAR_BLADE SKY_ATTACK SKULL_BASH RAZOR_WIND FLY DIG DIVE BOUNCE PHANTOM_FORCE SHADOW_FORCE METEOR_BEAM"));
const RECHARGES = new Set(list("HYPER_BEAM GIGA_IMPACT FRENZY_PLANT BLAST_BURN HYDRO_CANNON ROCK_WRECKER ROAR_OF_TIME"));
const IMMUNE = { brn: ["FIRE"], par: ["ELECTRIC"], psn: ["POISON", "STEEL"], tox: ["POISON", "STEEL"], frz: ["ICE"], slp: [] };
const WARDS = { SLEEP: ["slp"], BURN: ["brn"], PARALYSIS: ["par"], POISON: ["psn", "tox"], FREEZE: ["frz"], CONFUSION: ["confuse"] };
const SECONDARY = { PARALYSIS: "par", BURN: "brn", POISON: "psn", TOXIC: "tox", FREEZE: "frz", FLINCH: "flinch", CONFUSION: "confuse", SLEEP: "slp" };

function power(G, k) {
    const m = G.E.moves[k];
    if (FIXED[k]) return 1;
    if (ODD.has(k) || m.cat === "X" || m.effect === "OHKO") return 0;
    let p = GUESS[k] || (m.power > 1 ? m.power : 0);
    if (m.strikes > 1) p *= m.strikes;
    else if (m.multi) p *= 3;
    return p;
}

// ---------------------------------------------------------------- montar um adversário

// Abre a árvore pela classe: evolui sempre, nunca fica com MASTERY nem troca, e prefere a coluna do caminho
export function buildFoe(G, foe, settings) {
    let state = G.start(foe.start);
    const history = [];
    for (let guard = 0; guard < 40 && G.points(state, settings) > 0; guard++) {
        const layout = G.treeOf(state.species).layout;
        let best = null, bestScore = -Infinity;
        for (let id = 0; id < NODES; id++) {
            const n = layout.nodes[id];
            if (n.kind === "MASTERY" || n.kind === "SWAP" || !G.isReachable(state, settings, id, undefined)) continue;
            const score = (n.kind === "EVOLVE" ? 1000 : 0) + (n.kind === "ROLE" ? 500 : 0) - Math.abs(n.x - foe.path) * 3 + (layout.nodes[0].y - n.y) * 0.1;
            if (score > bestScore) { best = id; bestScore = score; }
        }
        if (best === null) break;
        const n = layout.nodes[best];
        const action = { id: best };
        if (n.kind === "EVOLVE") action.target = G.readyTargets(state, settings, undefined)[0]?.to;
        if (n.kind === "ROLE" && !state.role) action.role = G.readyRoles(state).includes(foe.role) ? foe.role : G.bestRole(state);
        if (["HP", "REFLEX", "DEF", "ATK", "SPD"].includes(n.kind)) {
            // (a escolha que mais sobe o total dos status)
            const sum = (c) => G.stats({ ...state, nodes: (state.nodes | (1 << best)) >>> 0, choices: c ? (state.choices | (1 << best)) >>> 0 : state.choices }, 0).reduce((a, b) => a + b);
            action.choice = sum(1) > sum(0) ? 1 : 0;
        }
        const next = G.apply(state, settings, undefined, action);
        if (!next) break;
        state = next;
        history.push(action);
    }
    const stats = G.stats(state, 0);
    return { state, history, stats, moves: pickMoves(G, state, stats, []) };
}

// Os 4 golpes: os que já estão escolhidos, e o resto com os melhores golpes de dano (de tipos diferentes) e um de status
export function pickMoves(G, state, stats, chosen) {
    const known = G.treeMoves(state);
    const out = chosen.filter((m) => G.E.moves[m]).slice(0, 4);
    const types = G.E.species[state.species].types;
    const worth = (k) => {
        const m = G.E.moves[k];
        const p = power(G, k);
        if (!p) return 0;
        const stab = types.includes(m.type) ? 1.5 : 1;
        const st = m.cat === "P" ? stats[ATK] : stats[SPA];
        return (FIXED[k] ? 60 : p) * ((m.acc || 100) / 100) * stab * st * (CHARGES.has(k) || RECHARGES.has(k) ? 0.5 : 1);
    };
    const hits = known.filter((k) => worth(k) > 0 && !out.includes(k)).sort((a, b) => worth(b) - worth(a));
    const usedTypes = new Set(out.filter((k) => power(G, k)).map((k) => G.E.moves[k].type));
    for (const k of hits) {
        if (out.length >= 3) break;
        if (!usedTypes.has(G.E.moves[k].type)) { out.push(k); usedTypes.add(G.E.moves[k].type); }
    }
    const rank = (k) => { const t = TRICKS[k]; return !t ? 0 : t.status === "slp" ? 9 : t.status ? 8 : t.heal ? 7 : t.up ? 6 + Object.values(t.up).reduce((a, b) => a + b, 0) / 10 : t.seed ? 5 : 2; };
    const tricks = known.filter((k) => rank(k) && !out.includes(k)).sort((a, b) => rank(b) - rank(a));
    if (out.length < 4 && tricks.length && !out.some((k) => TRICKS[k])) out.push(tricks[0]);
    for (const k of hits) if (out.length < 4 && !out.includes(k)) out.push(k);
    return out.slice(0, 4);
}

// ---------------------------------------------------------------- a luta

function masteries(G, state) {
    const tree = G.treeOf(state.species);
    return tree.layout.nodes.map((n, i) => (n.kind === "MASTERY" && has(state.nodes, i) ? tree.mastery[n.tier] : null)).filter((m) => m && m.kind);
}

export function fighter(G, name, state, stats, moves, ability) {
    const sp = G.E.species[state.species];
    return {
        name, species: state.species, types: sp.types, stats, moves, ability,
        role: state.role ? ROLES[state.role].key : "", whole: has(state.nodes, NODES - 1) && state.role !== 0,
        mast: masteries(G, state),
    };
}

function facts(G, b, foe, k) {
    const m = G.E.moves[k];
    const own = (kind) => b.mast.some((x) => x.kind === kind && x.arg === k);
    let p = power(G, k);
    if (own("POWER") && p) p += 30;
    if (own("FIVE_HITS") && m.multi) p = (p / 3) * 5;
    let mul = 1;
    if (p) {
        mul = effect(m.type, foe.types);
        if (foe.ability === "ABILITY_LEVITATE" && m.type === "GROUND") mul = 0;
        if (b.types.includes(m.type) && !FIXED[k]) mul *= b.mast.some((x) => x.kind === "STAB" && x.arg === m.type) ? 2 : 1.5;
        if (foe.mast.some((x) => x.kind === "RESIST" && x.arg === m.type)) mul *= 0.75;
        if (foe.role === "WALL" && foe.whole && effect(m.type, foe.types) > 1) mul *= 0.75;
    }
    let crit = m.crit + (own("CRIT") ? 2 : 0) + (b.role === "ASSASSIN" && b.whole ? 1 : 0);
    const extra = [];
    for (const [e, chance, self] of m.extra) {
        const what = SECONDARY[e];
        if (!what || !chance || self) continue;
        let c = own("DOUBLE_EFFECT") ? chance * 2 : own("EFFECT") ? chance + 20 : chance;
        extra.push([what, Math.min(100, c) / 100]);
    }
    return {
        k, name: m.name, p, mul, fixed: FIXED[k] || 0, phys: m.cat === "P", type: m.type,
        acc: own("ACCURACY") || !m.acc ? 1 : m.acc / 100,
        prio: m.prio + (own("PRIORITY") ? 1 : 0) + (b.role === "SUPPORT" && b.whole && m.cat === "X" ? 1 : 0),
        crit: [1 / 24, 1 / 8, 1 / 2, 1][Math.min(3, crit)], extra, trick: TRICKS[k],
        drain: m.extra.some((e) => e[0] === "ABSORB"), recoil: m.effect === "RECOIL" ? 3 : 0,
        charge: CHARGES.has(k) && !own("NO_CHARGE"), rests: RECHARGES.has(k) && !own("NO_RECHARGE"),
        powder: /POWDER|SPORE/.test(k),
    };
}

function side(b) {
    return { b, drowsy: 0, hp: b.stats[HP], stage: [0, 0, 0, 0, 0, 0], status: "", count: 0, conf: 0, seed: false, charge: null, rest: false, first: true, flinch: false };
}
const statOf = (s, i) => {
    const n = s.stage[i];
    let v = s.b.stats[i] * (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
    if (i === SPE && s.status === "par") v /= 2;
    return v;
};

function canAfflict(s, what) {
    if (s.status) return false;
    if ((IMMUNE[what] || []).some((t) => s.b.types.includes(t))) return false;
    return !s.b.mast.some((x) => x.kind === "IMMUNE" && (WARDS[x.arg] || []).includes(what));
}
function afflict(s, what, rnd) {
    if (what === "confuse") { if (!s.conf && !s.b.mast.some((x) => x.kind === "IMMUNE" && x.arg === "CONFUSION")) s.conf = 2 + Math.floor(rnd() * 3); return; }
    if (what === "flinch") { s.flinch = true; return; }
    if (!canAfflict(s, what)) return;
    s.status = what;
    // (dorme de 1 a 3 turnos: acorda e age no seguinte)
    s.count = what === "slp" ? 2 + Math.floor(rnd() * 3) : what === "tox" ? 1 : 0;
}

function estimate(s, f, x) {
    if (x.fixed) return x.mul ? x.fixed : 0;
    if (!x.p) return 0;
    const a = x.phys ? ATK : SPA, d = x.phys ? DEF : SPD;
    return (22 * x.p * statOf(s, a) / statOf(f, d) / 50 + 2) * 0.925 * x.mul * (1 + x.crit / 2) * x.acc * (x.phys && s.status === "brn" ? 0.5 : 1);
}

// O que cada um faz: o golpe que derruba, senão o que vale mais agora
function choose(s, f, fx) {
    let best = null, bestV = -1;
    for (const x of fx) {
        let v = estimate(s, f, x);
        if (v >= f.hp) v = 10000 + v;
        if (x.charge || x.rests) v *= 0.55;
        const t = x.trick;
        if (t) {
            const hpFrac = s.hp / s.b.stats[HP];
            if (t.yawn) v = canAfflict(f, "slp") && !f.drowsy ? f.b.stats[HP] * 0.35 : 0;
            else if (t.status) v = canAfflict(f, t.status) && !(x.powder && f.b.types.includes("GRASS")) ? f.b.stats[HP] * (t.status === "slp" ? 0.45 : 0.3) : 0;
            else if (t.seed) v = !f.seed && !f.b.types.includes("GRASS") ? f.b.stats[HP] * 0.25 : 0;
            else if (t.confuse) v = f.conf ? 0 : f.b.stats[HP] * 0.12;
            else if (t.heal) v = hpFrac < 0.5 ? s.b.stats[HP] / t.heal : 0;
            else if (t.rest) v = hpFrac < 0.35 && !s.rest ? s.b.stats[HP] * 0.6 : 0;
            else if (t.up) v = hpFrac > 0.7 && Object.entries(t.up).some(([i, n]) => n > 0 && s.stage[i] < 2) ? f.b.stats[HP] * 0.28 : 0;
            else if (t.down) v = Object.entries(t.down).some(([i]) => f.stage[i] > -2) ? f.b.stats[HP] * 0.1 : 0;
        }
        if (v > bestV) { best = x; bestV = v; }
    }
    return best;
}

function act(s, f, x, rnd, first, log) {
    const who = s.b.name;
    if (s.rest) { s.rest = false; log && log.push(`${who} descansa do golpe anterior.`); return; }
    if (s.status === "slp") {
        if (--s.count > 0) { log && log.push(`${who} está dormindo.`); return; }
        s.status = "";
        log && log.push(`${who} acorda.`);
    }
    if (s.status === "frz") {
        if (rnd() < 0.8) { log && log.push(`${who} está congelado.`); return; }
        s.status = "";
    }
    if (s.flinch) { s.flinch = false; log && log.push(`${who} recuou.`); return; }
    if (s.status === "par" && rnd() < 0.25) { log && log.push(`${who} está paralisado e não se move.`); return; }
    if (s.conf) {
        s.conf--;
        if (rnd() < 1 / 3) {
            const dmg = Math.max(1, Math.floor((22 * 40 * statOf(s, ATK) / statOf(s, DEF) / 50 + 2) * 0.925));
            s.hp = Math.max(0, s.hp - dmg);
            log && log.push(`${who} está confuso e se machuca (${dmg}).`);
            return;
        }
    }
    if (x.charge && s.charge !== x.k) { s.charge = x.k; log && log.push(`${who} carrega ${x.name}.`); return; }
    s.charge = null;
    if (rnd() >= x.acc) { log && log.push(`${who} usa ${x.name}, e erra.`); return; }
    const t = x.trick;
    if (t) {
        let did = "";
        if (t.yawn && canAfflict(f, "slp") && !f.drowsy) { f.drowsy = 2; did = "ficou com sono"; }
        else if (t.yawn) did = "";
        else if (t.status && canAfflict(f, t.status) && !(x.powder && f.b.types.includes("GRASS"))) { afflict(f, t.status, rnd); did = { slp: "dormiu", par: "ficou paralisado", brn: "se queimou", tox: "foi muito envenenado", psn: "foi envenenado" }[t.status]; }
        else if (t.seed && !f.seed && !f.b.types.includes("GRASS")) { f.seed = true; did = "foi semeado"; }
        else if (t.confuse && !f.conf) { afflict(f, "confuse", rnd); did = f.conf ? "ficou confuso" : ""; }
        else if (t.heal) { const h = Math.min(s.b.stats[HP] - s.hp, Math.floor(s.b.stats[HP] / t.heal)); s.hp += h; log && log.push(`${who} usa ${x.name} e recupera ${h}.`); return; }
        else if (t.rest) { s.hp = s.b.stats[HP]; s.status = "slp"; s.count = 3; log && log.push(`${who} usa ${x.name}, cura tudo e dorme.`); return; }
        else if (t.up) { for (const [i, n] of Object.entries(t.up)) s.stage[i] = Math.max(-6, Math.min(6, s.stage[i] + n)); log && log.push(`${who} usa ${x.name}.`); return; }
        else if (t.down) { for (const [i, n] of Object.entries(t.down)) f.stage[i] = Math.max(-6, f.stage[i] - n); log && log.push(`${who} usa ${x.name}.`); return; }
        log && log.push(`${who} usa ${x.name}` + (did ? `: ${f.b.name} ${did}.` : ", sem efeito."));
        return;
    }
    if (!x.mul) { log && log.push(`${who} usa ${x.name}, mas não afeta ${f.b.name}.`); return; }
    const a = x.phys ? ATK : SPA, d = x.phys ? DEF : SPD;
    const crit = rnd() < x.crit || (s.first && s.b.mast.some((m) => m.kind === "FIRST_CRIT"));
    let pa = statOf(s, a), pd = statOf(f, d);
    if (crit) { pa = Math.max(pa, s.b.stats[a]); pd = Math.min(pd, f.b.stats[d]); }
    let dmg = x.fixed || (22 * x.p * pa / pd / 50 + 2) * (0.85 + 0.15 * rnd()) * x.mul * (crit ? 1.5 : 1);
    if (!x.fixed) {
        if (s.status === "brn" && x.phys) dmg *= 0.5;
        if (s.b.whole && ((s.b.role === "SLAYER" && f.hp >= f.b.stats[HP]) || (s.b.role === "RACER" && first))) dmg *= 1.2;
        if (f.b.whole && f.b.role === "TANK" && f.hp * 2 < f.b.stats[HP]) dmg *= 0.75;
    }
    dmg = Math.min(f.hp, Math.max(1, Math.floor(dmg)));
    f.hp -= dmg;
    const tag = x.mul > 1.5 * (s.b.types.includes(x.type) ? 1.5 : 1) ? " (super efetivo)" : x.mul < 1 ? " (pouco efetivo)" : "";
    log && log.push(`${who} usa ${x.name}${crit ? ", crítico" : ""}${tag}: ${dmg} (${f.b.name} fica com ${Math.round((f.hp / f.b.stats[HP]) * 100)}%).`);
    if (x.drain) s.hp = Math.min(s.b.stats[HP], s.hp + Math.floor(dmg / 2));
    if (x.recoil) s.hp = Math.max(0, s.hp - Math.floor(dmg / x.recoil));
    if (x.rests) s.rest = true;
    if (f.hp > 0) for (const [what, chance] of x.extra) if (rnd() < chance && (what !== "flinch" || first)) afflict(f, what, rnd);
}

function endOfTurn(s, f, log, rnd) {
    if (s.hp <= 0) return;
    if (s.drowsy && --s.drowsy === 0 && canAfflict(s, "slp")) { afflict(s, "slp", rnd); log && log.push(`${s.b.name} adormece.`); }
    const max = s.b.stats[HP];
    let lost = 0;
    if (s.status === "brn") lost += Math.floor(max / 16);
    if (s.status === "psn") lost += Math.floor(max / 8);
    if (s.status === "tox") lost += Math.floor((max * s.count++) / 16);
    if (s.seed) { const d = Math.floor(max / 8); lost += d; f.hp = Math.min(f.b.stats[HP], f.hp + d); }
    if (lost) { s.hp = Math.max(0, s.hp - lost); log && log.push(`${s.b.name} perde ${lost} (${Math.round((s.hp / max) * 100)}%).`); }
}

export function battle(G, A, B, rnd, log = null) {
    const sides = [side(A), side(B)];
    const fx = [A.moves.map((k) => facts(G, A, B, k)), B.moves.map((k) => facts(G, B, A, k))];
    for (let turn = 1; turn <= 50; turn++) {
        log && log.push(`— Turno ${turn}`);
        const picks = [0, 1].map((i) => (sides[i].charge ? fx[i].find((x) => x.k === sides[i].charge) : choose(sides[i], sides[1 - i], fx[i])) || { k: "MOVE_STRUGGLE", name: "Struggle", p: 50, mul: 1, acc: 1, prio: 0, crit: 1 / 24, extra: [], phys: true, type: "NORMAL" });
        const speed = [0, 1].map((i) => statOf(sides[i], SPE));
        let order = picks[0].prio !== picks[1].prio ? (picks[0].prio > picks[1].prio ? [0, 1] : [1, 0])
            : speed[0] !== speed[1] ? (speed[0] > speed[1] ? [0, 1] : [1, 0]) : rnd() < 0.5 ? [0, 1] : [1, 0];
        for (let n = 0; n < 2; n++) {
            const i = order[n], s = sides[i], f = sides[1 - i];
            if (s.hp <= 0 || f.hp <= 0) break;
            act(s, f, picks[i], rnd, n === 0, log);
            s.first = false;
        }
        sides.forEach((s) => (s.flinch = false));
        for (const i of order) endOfTurn(sides[i], sides[1 - i], log, rnd);
        if (sides[0].hp <= 0 || sides[1].hp <= 0) {
            const won = sides[1].hp <= 0 && sides[0].hp > 0 ? 0 : sides[0].hp <= 0 && sides[1].hp > 0 ? 1 : -1;
            log && log.push(won === -1 ? "Os dois caem." : `${[A, B][won].name} vence.`);
            return { won, turns: turn, hp: sides.map((s) => s.hp / s.b.stats[HP]) };
        }
    }
    log && log.push("50 turnos: ninguém caiu.");
    return { won: -1, turns: 50, hp: sides.map((s) => s.hp / s.b.stats[HP]) };
}

export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Muitas lutas: quanto ganha, em quantos turnos, e uma luta para ler
export function trial(G, A, B, runs = 300) {
    const r = rng(12345);
    let wins = 0, draws = 0, turns = 0, left = 0;
    for (let i = 0; i < runs; i++) {
        const res = battle(G, A, B, r);
        if (res.won === 0) { wins++; left += res.hp[0]; }
        if (res.won === -1) draws++;
        turns += res.turns;
    }
    const log = [];
    battle(G, A, B, rng(7), log);
    return { win: wins / runs, draw: draws / runs, turns: turns / runs, left: wins ? left / wins : 0, log };
}
