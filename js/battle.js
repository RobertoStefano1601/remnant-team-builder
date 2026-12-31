// O teste de combate: o Pokémon montado contra um adversário fixo de cada classe, um contra um, muitas vezes.
// Uma simulação simples, no espírito de tools/remnant/trees/battles.py do jogo: dano do jogo no level 50, tipos, STAB,
// crítico, precisão, prioridade e velocidade, os efeitos das classes e das maestrias, status e os golpes de status mais
// comuns, e as habilidades que mudam uma luta um contra um. Sem trocas e sem itens.
import { SIG, STATFX } from "./fight-data.js?v=104";
import { ROLES, has, NODES } from "./engine.js?v=104";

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
trick("DEFENSE_CURL", { up: { [DEF]: 1 } });
trick("COSMIC_POWER DEFEND_ORDER STOCKPILE", { up: { [DEF]: 1, [SPD]: 1 } });
trick("AGILITY ROCK_POLISH AUTOTOMIZE", { up: { [SPE]: 2 } });
trick("CHARM FEATHER_DANCE", { down: { [ATK]: 2 } });
trick("SCREECH", { down: { [DEF]: 2 } });
trick("FAKE_TEARS METAL_SOUND", { down: { [SPD]: 2 } });
trick("SCARY_FACE COTTON_SPORE", { down: { [SPE]: 2 } });
trick("EERIE_IMPULSE", { down: { [SPA]: 2 } });
trick("TICKLE", { down: { [ATK]: 1, [DEF]: 1 } });
trick("NOBLE_ROAR", { down: { [ATK]: 1, [SPA]: 1 } });
trick("PROTECT DETECT KINGS_SHIELD SPIKY_SHIELD BANEFUL_BUNKER SILK_TRAP OBSTRUCT", { protect: true });
trick("SUBSTITUTE", { sub: true });
trick("TAUNT", { taunt: true });
trick("ENCORE", { encore: true });
trick("HAZE", { haze: true });
trick("ROAR WHIRLWIND", { roar: true });
trick("BELLY_DRUM", { drum: true });
trick("STRING_SHOT", { down: { [SPE]: 2 } });
trick("WITHDRAW HARDEN", { up: { [DEF]: 1 } });
trick("SMOKESCREEN SAND_ATTACK FLASH KINESIS", { blind: 1 });
trick("INGRAIN AQUA_RING", { root: 16 });
// a MASTERY 1 que muda um golpe de status
const OWN_TRICK = {
    BULBASAUR: { LEECH_SEED: { seed: 6 } }, GROTLE: { LEECH_SEED: { seed: 8, plus: { [SPE]: -1 } } }, SQUIRTLE: { WITHDRAW: { up: { [DEF]: 1, [SPD]: 1 } } },
    METAPOD: { HARDEN: { up: { [DEF]: 2, [SPD]: 2 } } }, KAKUNA: { HARDEN: { up: { [DEF]: 1 }, also: 4 } },
    TURTWIG: { WITHDRAW: { up: { [DEF]: 1 }, also: 4 } },
    SHELLOS: { RECOVER: { heal: 2, cure: true } }, MEWTWO: { RECOVER: { heal: 2, cure: true } }, HORSEA: { SMOKESCREEN: { blind: 2, own: SPE } }, HIPPOPOTAS: { SAND_ATTACK: { blind: 2, own: DEF } },
    SEADRA: { AGILITY: { up: { [SPE]: 2, [SPA]: 1 } } }, OMANYTE: { SHELL_SMASH: { up: { [ATK]: 2, [SPA]: 2, [SPE]: 2, [DEF]: -1 } } },
   
    JIRACHI: { WISH: { heal: 4 / 3 } },
   
    WURMPLE: { STRING_SHOT: { down: { [SPE]: 3 } } },
    AZURILL: { SPLASH: { up: { [DEF]: 1, [SPD]: 1 } } }, GULPIN: { STOCKPILE: { up: { [DEF]: 1, [SPD]: 1 }, also: 8 } },
    LILEEP: { INGRAIN: { root: 8 } }, SEALEO: { ENCORE: { encore: 6 } },
    BIDOOF: { YAWN: { status: "slp", yawn: 1 } }, CHERUBI: { MORNING_SUN: { heal: 1.5 } }, CROAGUNK: { TAUNT: { taunt: true, own: ATK } }, MANAPHY: { TAIL_GLOW: { up: { [SPA]: 3, [SPE]: 1 } } },
    UXIE: { AMNESIA: { up: { [SPD]: 2, [DEF]: 1 } } },
    CLEFAIRY: { MOONLIGHT: { heal: 1.5 } },
};
export const ownTrick = (sig, k) => (OWN_TRICK[sig] || {})[k.slice(5)];
// Os itens que contam na luta (pelo nome escrito no campo Item, sem espaços nem maiúsculas)
const ITEMS = new Set(["leftovers", "blacksludge", "sitrusberry", "lifeorb", "focussash", "choiceband", "choicespecs", "choicescarf", "assaultvest", "eviolite"]);
export const ITEM_LIST = ["Leftovers", "Black Sludge", "Sitrus Berry", "Life Orb", "Focus Sash", "Choice Band", "Choice Specs", "Choice Scarf", "Assault Vest", "Eviolite"];
const FIXED = { MOVE_NIGHT_SHADE: 50, MOVE_SEISMIC_TOSS: 50, MOVE_SONIC_BOOM: 20, MOVE_DRAGON_RAGE: 40 };
const ODD = new Set(list("FOCUS_PUNCH DREAM_EATER LAST_RESORT SYNCHRONOISE BELCH SPIT_UP SNORE FLING BEAT_UP PRESENT TRUMP_CARD BIDE FUTURE_SIGHT " +
    "DOOM_DESIRE FAKE_OUT FIRST_IMPRESSION EXPLOSION SELF_DESTRUCT FINAL_GAMBIT SHEER_COLD HORN_DRILL FISSURE GUILLOTINE ENDEAVOR SUPER_FANG " +
    "SUCKER_PUNCH STRUGGLE NATURAL_GIFT COUNTER MIRROR_COAT METAL_BURST PSYWAVE"));
const GUESS = { MOVE_KNOCK_OFF: 65, MOVE_GRASS_KNOT: 70, MOVE_LOW_KICK: 65, MOVE_FLAIL: 60, MOVE_REVERSAL: 60, MOVE_GYRO_BALL: 75, MOVE_HEAVY_SLAM: 85, MOVE_RETURN: 102,
    MOVE_FRUSTRATION: 102, MOVE_ELECTRO_BALL: 80, MOVE_PUNISHMENT: 60, MOVE_WRING_OUT: 60, MOVE_CRUSH_GRIP: 60, MOVE_HEX: 65, MOVE_ERUPTION: 120,
    MOVE_WATER_SPOUT: 120, MOVE_HIDDEN_POWER: 60, MOVE_MAGNITUDE: 70, MOVE_PAYBACK: 50, MOVE_AVALANCHE: 60, MOVE_REVENGE: 60, MOVE_TRIPLE_KICK: 20, MOVE_TRIPLE_AXEL: 40 };
// (o poder que depende da luta, como em CalcMoveBasePower de src/battle_util.c: peso, velocidade, vida, estágios, quem agiu primeiro)
const TARGET_HP = { MOVE_WRING_OUT: 120, MOVE_CRUSH_GRIP: 120, MOVE_HARD_PRESS: 100 };
const heavy = (z) => z.b.weight * (z.ab === "ABILITY_HEAVY_METAL" ? 2 : z.ab === "ABILITY_LIGHT_METAL" ? 0.5 : 1);
const ups = (z) => z.stage.reduce((a, b) => a + Math.max(0, b), 0);
function fightPower(s, f, x, o, p, own) {
    const speed = (z) => Math.max(1, statOf(z, SPE));
    switch (x.k) {
        case "MOVE_LOW_KICK": case "MOVE_GRASS_KNOT": { const w = heavy(f); return (w < 100 ? 20 : w < 250 ? 40 : w < 500 ? 60 : w < 1000 ? 80 : w < 2000 ? 100 : 120) + own; }
        case "MOVE_HEAVY_SLAM": case "MOVE_HEAT_CRASH": return [40, 40, 60, 80, 100, 120][Math.min(5, Math.floor(heavy(s) / heavy(f)))] + own;
        case "MOVE_ELECTRO_BALL": return [40, 60, 80, 120, 150][Math.min(4, Math.floor(speed(s) / speed(f)))] + own;
        case "MOVE_GYRO_BALL": if (s.b.sig !== "BRONZOR") return Math.min(150, Math.floor((25 * speed(f)) / speed(s)) + 1) + own; break;
        case "MOVE_WRING_OUT": case "MOVE_CRUSH_GRIP": case "MOVE_HARD_PRESS": return Math.max(1, Math.floor((f.hp * TARGET_HP[x.k]) / f.stats[HP])) + own;
        case "MOVE_PUNISHMENT": return Math.min(200, 60 + 20 * ups(f)) + own;
        case "MOVE_STORED_POWER": case "MOVE_POWER_TRIP": return 20 + 20 * ups(s) + own;
        case "MOVE_PAYBACK": return o.second ? p * 2 : p;
        case "MOVE_AVALANCHE": case "MOVE_REVENGE": return s.hurt ? p * 2 : p;
        case "MOVE_BOLT_BEAK": case "MOVE_FISHIOUS_REND": return o.second ? p : p * 2;
        case "MOVE_WEATHER_BALL": return weather(s) ? p * 2 : p;
        case "MOVE_SMELLING_SALTS": return f.status === "par" ? p * 2 : p;
        case "MOVE_WAKE_UP_SLAP": return f.status === "slp" ? p * 2 : p;
        case "MOVE_BARB_BARRAGE": return f.status === "psn" || f.status === "tox" ? p * 2 : p;
        case "MOVE_INFERNAL_PARADE": return f.status ? p * 2 : p;
    }
    return p;
}
const RECOILS = { MOVE_TAKE_DOWN: 4, MOVE_SUBMISSION: 4, MOVE_WILD_CHARGE: 4, MOVE_HEAD_CHARGE: 4, MOVE_HEAD_SMASH: 2, MOVE_LIGHT_OF_RUIN: 2 };     // (o resto, 1/3)
const HITS_DEF = new Set(["MOVE_PSYSHOCK", "MOVE_PSYSTRIKE", "MOVE_SECRET_SWORD"]);
const BALL = { rain: "WATER", sun: "FIRE", sand: "ROCK", snow: "ICE", hail: "ICE" };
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

// A MASTERY 2 de quem ficou na primeira forma: a única dela (UNIQUE <FORMA>_2), só o nome da forma
function secondOf(G, state) {
    const m = masteries(G, state).find((x) => x.kind === "UNIQUE" && x.arg.endsWith("_2"));
    return m ? m.arg.slice(0, -2) : "";
}

export function fighter(G, name, state, stats, moves, ability, item = "", mates = 0, gender = 255) {
    const sp = G.E.species[state.species];
    const key = String(item || "").toLowerCase().replace(/[^a-z]/g, "");
    return {
        gender, weight: sp.weight || 500, item: ITEMS.has(key) ? key : "", nfe: G.E.evolutions.some((e) => e.from === state.species),
        evolved: G.E.evolutions.some((e) => e.to === state.species), name, species: state.species, types: [...new Set(sp.types)], stats, moves,
        ability: ability && sp.abilities.includes(ability) ? ability : sp.abilities[0] || "",
        role: state.role ? ROLES[state.role].key : "", whole: has(state.nodes, NODES - 1) && state.role !== 0,
        mast: masteries(G, state), second: secondOf(G, state), mates, sig: SIGOF(G, state), fx: G.E.unique?.[SIGOF(G, state)]?.fx || [],
    };
}

// Os efeitos de número da MASTERY 1 (sEffects em src/remnant_signatures.c): [o que faz, em que golpes ou status, quanto]
const FXSTAT = { ATK, DEF, SPEED: SPE, SPATK: SPA, SPDEF: SPD };
const fxOf = (s, kind) => (s.b.fx || []).filter((e) => e[0] === kind);
const fxHas = (of, x, type) => of === "ALL" || of === "T_" + type || (of === "PHYSICAL" && x.phys) || (of === "SPECIAL" && !x.phys)
    || (of === "CONTACT" && x.flags.includes("c")) || (of === "BITE" && x.flags.includes("b")) || (of === "PUNCH" && x.flags.includes("p")) || (of === "SOUND" && x.flags.includes("s"));
const typeOf = (s, x) => (A(s, "NORMALIZE") ? "NORMAL" : x.type);
// A MASTERY 1 única, em códigos (js/fight-data.js); o que não cabe em código está no meio da luta, pelo nome (s.b.sig)
const codes = (b) => SIG[b.sig] || [];
const BONES = new Set(["MOVE_BONE_CLUB", "MOVE_BONEMERANG", "MOVE_BONE_RUSH"]);
const reachesSky = (s, x) => s.b.sig === "RHYDON" || (s.b.sig === "CUBONE" && BONES.has(x.k));
const inMv = (k, l) => l.split("/").includes(k.slice(5));
const SKIN = { PIXILATE: "FAIRY", AERILATE: "FLYING", REFRIGERATE: "ICE", DRAGONIZE: "DRAGON" };
function facts(G, b, k) {
    const x = facts0(G, b, k), ab = b.ability.slice(8), g = b.sig;
    let m = 1;
    if (SKIN[ab] && x.type === "NORMAL" && !x.status) { x.type = SKIN[ab]; m *= 1.2; }
    if (ab === "TOUGH_CLAWS" && x.flags.includes("c")) m *= 1.3;
    if (ab === "STRONG_JAW" && x.flags.includes("b")) m *= 1.5;
    if (ab === "MEGA_LAUNCHER" && x.flags.includes("u")) m *= 1.5;
    if (ab === "PARENTAL_BOND" && x.hits === 1 && !x.charge) m *= 1.25;
    if (ab === "ELECTRIC_SURGE" && x.type === "ELECTRIC") m *= 1.3;
    if (ab === "MEGA_SOL" && x.type === "FIRE") m *= 1.5;
    if (ab === "MEGA_SOL" && x.sun) x.charge = false;
    for (const c of codes(b)) {
        const [h, v = ""] = c.split(":"), [l, q] = v.split("*"), [mv, val = ""] = v.split("="), [what, p] = val.split(",");
        if (h === "m" && inMv(k, l)) m *= +q;
        else if (h === "t" && x.type === l) m *= +q;
        else if (h === "a" && inMv(k, v)) x.acc = null;
        else if (h === "z" && inMv(k, mv)) x.acc = +val;
        else if (h === "c" && inMv(k, v)) x.critStage = 3;
        else if (h === "x" && inMv(k, mv)) x.extra = x.extra.map(([e, p0]) => [e, Math.max(p0, +val)]);
        else if (h === "y" && inMv(k, mv)) x.extra = [...x.extra, [what, +p]];
        else if (h === "Z" && inMv(k, mv)) x.extra = [[what, +p]];
        else if (h === "Y" && x.type === mv && !x.status) x.extra = [...x.extra, [what, +p]];
        else if (h === "q" && inMv(k, v)) x.sure = true;
        else if (h === "r" && inMv(k, v)) x.prio += 1;
        else if (h === "n" && inMv(k, v)) x.charge = false;
        else if (h === "w" && inMv(k, mv)) x.each = +val;
        else if (h === "5" && inMv(k, v)) { x.hits = 5; x.multi = false; }
        else if (/^s[0-9]/.test(h) && x.flags.includes("k")) m *= +h.slice(1);
        else if (/^b[0-9]/.test(h) && x.flags.includes("b")) m *= +h.slice(1);
    }
    x.trick = ownTrick(g, k) || x.trick;
    const hits = !x.status, extra = (what, p) => { x.extra = [...x.extra, [what, p]]; };
    if (hits && g === "NIDORAN_M" && x.phys) extra("psn", .3);
    if (hits && g === "TENTACOOL" && x.type !== "WATER" && x.flags.includes("c")) extra("psn", .3);
    if (hits && g === "ELECTABUZZ" && x.flags.includes("p")) extra("par", .2);
    if (hits && g === "LUXIO" && x.flags.includes("c")) extra("par", .2);
    if (hits && g === "LOUDRED" && x.flags.includes("s")) extra("flinch", .2);
    if (hits && g === "SKORUPI" && x.type === "POISON") x.extra = [...x.extra.filter(([e]) => e !== "psn" && e !== "tox"), ["tox", 1]];
    if (g === "ZUBAT" || (hits && ((g === "PIDGEOTTO" && x.type === "FLYING") || (g === "REMORAID" && x.type === "WATER")))) x.acc = null;
    if ((g === "PIDGEOTTO" && x.type === "FLYING") || (["KRABBY", "GLAMEOW"].includes(g) && x.flags.includes("c")) || (g === "STARYU" && ["WATER", "PSYCHIC"].includes(x.type))
        || g === "VENONAT" || g === "MEOWTH") x.critStage += 1;
    if (g === "DODUO" && hits && x.flags.includes("c")) { m *= .6; x.hits *= 2; }
    if (g === "MAGNETON" && hits && x.type === "ELECTRIC") { m *= .45; x.hits = 3; }
    if (g === "YANMA" && hits && (x.type === "BUG" || x.type === "FLYING")) extra("flinch", .2);
    if (g === "LOTAD" && x.drain) m *= 1.5;
    if (g === "PILOSWINE") x.recoil = 0;
    if (g === "WHISMUR" && x.flags.includes("s")) m *= 1.3;
    if (g === "CHINGLING" && x.flags.includes("s")) x.acc = null;
    if (g === "NOSEPASS" && x.type === "ROCK") x.acc = null;
    if (g === "GROVYLE" && x.flags.includes("k")) x.critStage += 1;
    if (g === "POOCHYENA" && x.flags.includes("b")) x.extra = x.extra.map(([e, p]) => [e, e === "flinch" ? Math.min(1, p + .2) : p]);
    if (g === "SPHEAL" && k === "MOVE_ROLLOUT") x.type = "ICE";
    if (g === "LOMBRE" && k === "MOVE_FAKE_OUT") { x.each = 40; x.extra = [["flinch", 1]]; }
    x.full = g === "GOLBAT" ? .75 : g === "SHROOMISH" ? 1 : k === "MOVE_DRAINING_KISS" || k === "MOVE_OBLIVION_WING" ? .75 : .5;
    const K = k.slice(5);
    if (g === "CRESSELIA" && K === "PSYCHIC") m *= 1.3;
    if ((g === "GROUDON" && x.type === "GROUND") || (g === "ENTEI" && x.type === "FIRE")) m *= 1.5;
    if (g === "REGIROCK" && x.type === "ROCK") m *= 1.3;
    if (g === "ZAPDOS" && K === "THUNDER") x.acc = Math.max(x.acc || 0, .85);
    if (g === "PALKIA" && K === "SPACIAL_REND") { x.acc = null; x.critStage += 1; }
    if (g === "LUGIA" && K === "AEROBLAST") x.critStage = 3;
    const ch = { HO_OH: ["SACRED_FIRE", .7], REGICE: ["ICE_BEAM", .3] }[g];
    if (ch && K === ch[0]) x.extra = x.extra.map(([e, p]) => [e, Math.max(p, ch[1])]);
    x.boost = m; x.statfx = (STATFX[k] || []).filter((e) => !(g === "CELEBI" && k === "MOVE_LEAF_STORM")).map(([a, c, st]) => [a, x.sure ? 1 : c, st]); x.wrap = G.E.moves[k].extra.some((e) => e[0] === "WRAP"); x.half = G.E.moves[k].effect === "MAX_HP_50_RECOIL" && g !== "PILOSWINE"; x.locks = G.E.moves[k].extra.some((e) => e[0] === "THRASH");
    return x;
}
function sigGuard(s, f, x, type, mul, o2) {
    const second = o2.second;
    let m = x.boost || 1;
    for (const c of codes(f.b)) {
        const [h, v = ""] = c.split(":"), [l, q] = v.split("*");
        if (h === "d" && type === l) m *= +q;
        else if (h.startsWith("da")) m *= +h.slice(2);
        else if (h.startsWith("dp") && x.phys) m *= +h.slice(2);
        else if (h.startsWith("ds") && !x.phys) m *= +h.slice(2);
    }
    const a = s.b.sig, o = s, full = (z) => z.hp >= z.stats[HP], half = (z) => z.hp * 2 >= z.stats[HP], touch = x.flags.includes("c");
    if (a === "EKANS" && f.status === "par") m *= 1.5;
    if (a === "PIKACHU" && type === "ELECTRIC" && !s.used) m *= 2;
    if (a === "MAREEP" && type === "ELECTRIC" && s.used) m *= 2;
    if (a === "DROWZEE" && type === "PSYCHIC" && f.status === "slp") m *= 1.5;
    if (a === "CHARMANDER" && type === "FIRE" && !half(s)) m *= 1.5;
    if (a === "VULPIX" && type === "FIRE" && f.status === "brn") m *= 1.3;
    if (a === "SLAKOTH" && s.rested) m *= 1.5;
    if (o2.crit && a === "MEOWTH") m *= 1.5;
    if (a === "TAILLOW" && f.stats[HP] > s.stats[HP]) m *= 1.3;
    if (a === "CARVANHA" && x.flags.includes("b")) m *= half(f) ? 1.3 : 1.5;
    if (a === "GLIGAR" && touch && s.turns === 0) m *= 1.5;
    if (a === "SNEASEL" && (type === "DARK" || type === "ICE") && !second) m *= 1.5;
    if (a === "GIBLE" && type === "DRAGON" && weather(s) === "sand") m *= 1.5;
    if (a === "DIGLETT" && type === "GROUND") m *= s.once1 ? 1.3 : 2;
    if (a === "GRAVELER" && (type === "ROCK" || type === "GROUND")) m *= s.ready ? 1.5 : 1.2;
    if (a === "HOUNDOUR" && type === "FIRE" && s.ready) m *= 1.5;
    if (a === "ANORITH" && (type === "ROCK" || type === "BUG")) m *= statOf(f, SPE) > statOf(s, SPE) ? 1.8 : 1.4;
    if (a === "PRINPLUP" && (type === "WATER" || type === "STEEL")) m *= Math.floor(s.hp * 1000 / s.stats[HP]) > Math.floor(f.hp * 1000 / f.stats[HP]) ? 1.5 : 1.2;
    if (a === "SHINX" && type === "ELECTRIC") m *= s.ready ? 2 : 1.4;
    const g = f.b.sig;
    if (g === "KABUTO" && f.turns === 0) m *= .5;
    if (g === "SEEDOT" && half(f)) m *= .75;
    if (g === "RALTS" && mul > 1) m *= .5;
    if (g === "IGGLYBUFF" && touch) m *= .7;
    if (g === "CLAMPERL" && x.phys && half(f)) m *= .5;
    if (g === "BUDEW" && !x.phys && full(f)) m *= .5;
    if ((g === "BURMY" || g === "SENTRET") && !f.used) m *= .5;
    if (g === "PORYGON2" && f.learned === type) m *= .5;
    if (g === "REGISTEEL" || (g === "REGICE" && !x.phys)) m *= .75;
    if (g === "REGIROCK" && x.phys) m *= .5;
    for (const [, of, v] of fxOf(s, "HITS")) if (fxHas(of, x, type)) m *= v / 100;
    for (const [, of, v] of fxOf(f, "TAKES")) if (fxHas(of, x, type)) m *= v / 100;
    return m;
}
// O que não muda durante a luta
function facts0(G, b, k) {
    const m = G.E.moves[k];
    if (k === "MOVE_JUDGMENT" && b.sig === "ARCEUS") return { ...facts0(G, { ...b, sig: "" }, k), judge: true };
    const own = (kind) => b.mast.some((x) => x.kind === kind && x.arg === k);
    let each = FIXED[k] ? 0 : power(G, k) ? GUESS[k] || m.power : 0;
    if (own("POWER") && each) each += 30;
    let hits = m.strikes > 1 ? m.strikes : m.multi ? 3 : 1;
    if (own("FIVE_HITS") && m.multi) hits = 5;
    const extra = [];
    for (const [e, chance, self] of m.extra) {
        const what = SECONDARY[e];
        if (!what || !chance || self) continue;
        const c = own("DOUBLE_EFFECT") ? chance * 2 : own("EFFECT") ? chance + 20 : chance;
        extra.push([what, Math.min(100, c) / 100]);
    }
    if (k === "MOVE_SECRET_POWER" && !extra.length) extra.push(["par", .3]);
    return {
        k, name: m.name, each, hits, multi: !!m.multi && !own("FIVE_HITS"), fixed: FIXED[k] || 0, status: m.cat === "X", phys: m.cat === "P", type: m.type,
        acc: own("ACCURACY") || !m.acc ? null : m.acc / 100,
        prio: m.prio + (own("PRIORITY") ? 1 : 0) + (b.role === "SUPPORT" && b.whole && m.cat === "X" ? 1 : 0),
        critStage: m.crit + (own("CRIT") ? 2 : 0) + (b.role === "ASSASSIN" && b.whole ? 1 : 0), extra, trick: TRICKS[k],
        drain: m.extra.some((e) => e[0] === "ABSORB"), recoil: m.effect === "RECOIL" ? RECOILS[k] || 3 : 0, crash: m.effect === "RECOIL_IF_MISS",
        charge: CHARGES.has(k) && !own("NO_CHARGE"), rests: RECHARGES.has(k) && !own("NO_RECHARGE"),
        powder: /POWDER|SPORE/.test(k), flags: m.flags || "", stab2: b.mast.some((x) => x.kind === "STAB" && x.arg === m.type),
        sun: k === "MOVE_SOLAR_BEAM" || k === "MOVE_SOLAR_BLADE",
    };
}
const STRUGGLE = { k: "MOVE_STRUGGLE", name: "Struggle", each: 50, hits: 1, fixed: 0, status: false, phys: true, type: "NORMAL", acc: null, prio: 0,
    critStage: 0, extra: [], flags: "c", recoil: 4 };

// ---- habilidades

// (a habilidade vale se o NEUTRALIZING GAS não estiver em campo)
const A = (s, name) => !s.ctx.gas && s.ab === "ABILITY_" + name;
// (as de defesa que o MOLD BREAKER de quem ataca ignora)
const D = (att, def, name) => A(def, name) && !A(att, "MOLD_BREAKER");
const weather = (s) => (s.ctx.calm ? "" : s.ctx.weather);
const WEATHER_NAMES = { rain: "chuva", sun: "sol forte", sand: "tempestade de areia", snow: "neve", hail: "granizo" };
const icy = (w) => w === "snow" || w === "hail";      // (o granizo do ARTICUNO fere quem não é de Gelo; a neve sobe a defesa de quem é)
const NO_TRACE = new Set(["TRACE", "IMPOSTER", "MULTITYPE", "FORECAST", "FLOWER_GIFT", "NEUTRALIZING_GAS", "WONDER_GUARD"].map((a) => "ABILITY_" + a));

// (CASTFORM: o tipo do clima)
function forecast(s) {
    if (!s.b.species.startsWith("SPECIES_CASTFORM")) return;
    if (A(s, "FORECAST")) s.t = [{ rain: "WATER", sun: "FIRE", snow: "ICE", hail: "ICE" }[weather(s)] || "NORMAL"];
}

function side(b, ctx) {
    return { b, ctx, ab: b.ability, t: [...b.types], stats: [...b.stats], hp: b.stats[HP], stage: [0, 0, 0, 0, 0, 0], status: "", count: 0, conf: 0,
        seed: false, charge: null, rest: false, first: true, flinch: false, drowsy: 0, ff: false, loaf: false, turns: 0, disabled: null,
        item: b.item || "", prot: 0, protecting: false, sub: 0, taunt: 0, encore: null, last: null, choice: null,
        used: false, once1: false, ready: false, taken: 0, grip: 0, pain: false, learned: "", wrap: null, root: 0,
        // (a MASTERY 2: o que aconteceu desde que entrou)
        same: 0, acted: false, dodged: false, wasHit: false, once: false, raised: 0, seen: "", acc: 0 };
}

// ---- As MASTERY 2 (src/remnant_signatures.c). GASTLY, LARVITAR, TOGEPI e HAPPINY agem ao cair, derrubar ou trocar: nada um contra um
const M2 = (s, name) => s.b.second === name;
const below = (s) => s.hp * 2 < s.stats[HP];
const better = (s) => (s.stats[SPA] > s.stats[ATK] ? SPA : ATK);
function mend(s, h, log) {
    h = Math.min(s.stats[HP] - s.hp, Math.max(1, Math.floor(h)));
    if (s.hp > 0 && h > 0) { s.hp += h; say(log, `${s.b.name} recupera ${h} (MASTERY).`); }
}
function sting(s, n, log) {
    if (s.hp <= 0 || A(s, "MAGIC_GUARD")) return;
    const d = Math.max(1, Math.floor(s.stats[HP] / n));
    s.hp = Math.max(0, s.hp - d);
    say(log, `${s.b.name} perde ${d} (MASTERY).`);
}
function secondDamage(s, f, x, type, mul) {
    let m = 1;
    switch (s.b.second) {
        case "POLIWAG": if (f.status === "slp") m = 1.1; break;
        case "ODDISH": if (f.status) m = 1.15; break;
        case "MAGBY": if (f.status === "brn") m = 1.3; break;
        case "TREECKO": if (f.b.evolved) m = 1.2; break;
        case "ELEKID": if (type === "ELECTRIC") m = 1 + 0.05 * Math.min(3, s.turns); break;
        case "RHYHORN": if (s.last === x.k) m = 1 + 0.2 * Math.min(3, s.same); break;
        case "CHIMCHAR": if (s.last && s.last !== x.k) m = 1.4; break;
        case "GIBLE": if (!s.acted) m = 1.3; break;
        case "SEEDOT": if (!s.acted) m = 1.5; break;
        case "AZURILL": if (x.flags.includes("c")) m = 1.12; break;
        case "PIPLUP": if (!below(s)) m = 1.25; break;
        case "WHISMUR": if (below(s)) m = 1.1; break;
        case "BAGON": if (s.wasHit) m = 1.1; break;
        case "STARLY": m = 1 + 0.05 * Math.min(5, s.b.mates); break;
    }
    switch (f.b.second) {
        case "CATERPIE": if (!f.once) m *= 0.25; break;
        case "MUDKIP": if (!f.once && mul > 1) m *= 0.5; break;
        case "NIDORAN_F": if (mul > 1) m *= 0.9; break;
        case "SQUIRTLE": if (below(f)) m *= 0.7; break;
        case "LOTAD": if (!x.phys) m *= 0.8; break;
        case "TURTWIG": if (x.phys) m *= 0.8; break;
        case "PORYGON": if (f.seen === type) m *= 0.7; break;
    }
    return m;
}
// Depois de um golpe que machucou: o de quem bateu e o de quem levou
function secondAfter(G, s, f, x, dmg, mul, rnd, log) {
    const c = x.flags.includes("c"), type = A(s, "NORMALIZE") ? "NORMAL" : x.type, first = !f.wasHit, up = (q, i, n) => boost(q, i, n, false, log, G);
    f.wasHit = true;
    if (s.hp > 0) {
        if (M2(s, "TOTODILE")) { if (s.raised < 2) { s.raised++; up(s, better(s), 1); } mend(s, s.stats[HP] / 16, log); }
        if (M2(s, "ZUBAT") && c) mend(s, dmg / 4, log);
        if (M2(s, "BELLSPROUT") && (type === "GRASS" || type === "POISON")) mend(s, dmg / 4, log);
        if (M2(s, "CLEFFA") && type === "FAIRY") mend(s, dmg / 8, log);
        if (M2(s, "TORCHIC") && type === "FIRE") mend(s, s.stats[HP] / 16, log);
        if (M2(s, "PIDGEY") && type === "FLYING" && f.hp > 0 && rnd() < 0.3) f.acc = Math.min(6, f.acc + 1);
    }
    if (M2(f, "PICHU")) sting(s, 12, log);
    if (M2(f, "GEODUDE") && c) sting(s, 6, log);
    if (M2(f, "SHINX") && c) s.acc = Math.min(6, s.acc + 1);
    if (M2(f, "BELDUM") && c) boost(s, SPE, -1, true, log, G);
    const give = M2(f, "WEEDLE") && c ? "psn" : M2(f, "CYNDAQUIL") && first ? "brn" : "";
    if (give && s.hp > 0 && canAfflict(s, give)) { afflict(s, give, rnd, null, log); say(log, `${s.b.name} ${STATUS_WORDS[give]} (MASTERY).`); }
    if (f.hp <= 0) return;
    if (M2(f, "CHARMANDER") && mul > 1) up(f, better(f), 2);
    if (M2(f, "RALTS") && first) up(f, x.phys ? DEF : SPD, 1);
    if (M2(f, "ARON") && first) up(f, DEF, 1);
    if (M2(f, "PORYGON")) f.seen = type;
    if (M2(f, "MUDKIP") && mul > 1) f.once = true;
    if (f.once) return;
    if (M2(f, "CATERPIE")) { f.once = true; up(f, SPA, 1); up(f, SPD, 1); up(f, SPE, 1); }
    if (M2(f, "NIDORAN_M") && f.hp * 3 < f.stats[HP]) { f.once = true; up(f, better(f), 1); }
    if (M2(f, "SWINUB") && below(f)) { f.once = true; mend(f, f.stats[HP] / 3, log); }
    if (M2(f, "DRATINI") && below(f)) { f.once = true; f.status = ""; up(f, SPE, 1); }
}
const say = (log, s) => log && log.push(s);
const pct = (s) => Math.round((s.hp / s.stats[HP]) * 100);

function stageMul(n) { return n >= 0 ? (2 + n) / 2 : 2 / (2 - n); }
function statOf(s, i, stage = s.stage[i]) {
    let v = s.stats[i] * stageMul(stage);
    const w = weather(s), st = s.status;
    if (i === SPE) {
        if (st === "par" && !A(s, "QUICK_FEET")) v /= 2;
        if (st && A(s, "QUICK_FEET")) v *= 1.5;
        if ((w === "rain" && A(s, "SWIFT_SWIM")) || (w === "sun" && A(s, "CHLOROPHYLL")) || (w === "sand" && A(s, "SAND_RUSH"))) v *= 2;
        if (A(s, "SLOW_START") && s.turns < 5) v /= 2;
    }
    if (i === SPE && ((s.b.sig === "PHIONE" && w === "rain"))) v *= 2;
    if (i === ATK) {
        if (A(s, "HUGE_POWER") || A(s, "PURE_POWER")) v *= 2;
        if (A(s, "HUSTLE")) v *= 1.5;
        if (st && A(s, "GUTS")) v *= 1.5;
        if ((st === "psn" || st === "tox") && A(s, "TOXIC_BOOST")) v *= 1.5;
        if (A(s, "SLOW_START") && s.turns < 5) v /= 2;
    }
    if (i === SPA) {
        if (st === "brn" && A(s, "FLARE_BOOST")) v *= 1.5;
        if (w === "sun" && A(s, "SOLAR_POWER")) v *= 1.5;
    }
    if (i === DEF) {
        if (st && A(s, "MARVEL_SCALE")) v *= 1.5;
        if (w === "snow" && s.t.includes("ICE")) v *= 1.5;
    }
    if (i === SPD && w === "sand" && s.t.includes("ROCK")) v *= 1.5;
    const it = s.item;
    if ((i === SPE && it === "choicescarf") || (i === ATK && it === "choiceband") || (i === SPA && it === "choicespecs") || (i === SPD && it === "assaultvest")) v *= 1.5;
    if ((i === DEF || i === SPD) && it === "eviolite" && s.b.nfe) v *= 1.5;
    return Math.max(1, Math.floor(v));
}

// Sobe ou desce um status, com SIMPLE, CONTRARY, CLEAR BODY, DEFIANT...
function boost(s, i, n, byFoe, log, G) {
    if (byFoe && n < 0 && s.b.sig === "MACHOP") return;
    if (byFoe && n < 0 && s.b.sig === "GROWLITHE") { if (i !== ATK) s.stage[i] = Math.max(-6, s.stage[i] + n); s.stage[ATK] = Math.min(6, s.stage[ATK] + 1); say(log, `${s.b.name}: cão fiel, o ataque sobe (MASTERY).`); return; }
    if (A(s, "CONTRARY")) n = -n;
    if (A(s, "SIMPLE")) n *= 2;
    if (n < 0 && byFoe && (A(s, "CLEAR_BODY") || A(s, "WHITE_SMOKE") || (i === ATK && A(s, "HYPER_CUTTER")) || (i === DEF && A(s, "BIG_PECKS")))) {
        say(log, `${s.b.name}: ${abName(G, s.ab)} impede a queda.`);
        return;
    }
    const was = s.stage[i];
    s.stage[i] = Math.max(-6, Math.min(6, s.stage[i] + n));
    if (s.stage[i] < was && byFoe) {
        if (A(s, "DEFIANT")) { s.stage[ATK] = Math.min(6, s.stage[ATK] + 2); say(log, `${s.b.name}: DEFIANT sobe o ataque.`); }
        if (A(s, "COMPETITIVE")) { s.stage[SPA] = Math.min(6, s.stage[SPA] + 2); say(log, `${s.b.name}: COMPETITIVE sobe o ataque especial.`); }
    }
}
// (dois status que caem de uma vez só: DEFIANT, COMPETITIVE e o cão fiel do GROWLITHE respondem uma vez)
function lowerBoth(s, stats, log, G) {
    const answers = A(s, "DEFIANT") || A(s, "COMPETITIVE") || s.b.sig === "GROWLITHE";
    const ab = s.ab, sig = s.b.sig;
    stats.forEach((i, n) => {
        if (n && answers) {
            if (sig === "GROWLITHE") { if (i !== ATK) s.stage[i] = Math.max(-6, s.stage[i] - 1); return; }
            s.ab = "";
            boost(s, i, -1, true, log, G);
            s.ab = ab;
        } else boost(s, i, -1, true, log, G);
    });
}
const abName = (G, a) => G.E.abilities[a]?.name || a.replace("ABILITY_", "");

function canAfflict(s, what, from) {
    if ((s.b.sig === "RAIKOU" && what === "par") || (s.b.sig === "SUICUNE" && s.hp * 2 > s.stats[HP])) return false;
    if (s.status) return false;
    if ((["MAGMAR", "TORCHIC"].includes(s.b.sig) && what === "frz")) return false;
    if ((IMMUNE[what] || []).some((t) => s.t.includes(t))) return false;
    if (s.b.mast.some((x) => x.kind === "IMMUNE" && (WARDS[x.arg] || []).includes(what))) return false;
    const def = (name) => (from ? D(from, s, name) : A(s, name));
    if (what === "slp" && (def("INSOMNIA") || def("VITAL_SPIRIT"))) return false;
    if (what === "par" && def("LIMBER")) return false;
    if ((what === "psn" || what === "tox") && def("IMMUNITY")) return false;
    if (what === "brn" && def("WATER_VEIL")) return false;
    if (what === "frz" && def("MAGMA_ARMOR")) return false;
    if (weather(s) === "sun" && def("LEAF_GUARD")) return false;
    return true;
}
function afflict(s, what, rnd, from, log) {
    if (what === "confuse") {
        if (!s.conf && s.b.sig !== "MANTYKE" && !s.b.mast.some((x) => x.kind === "IMMUNE" && x.arg === "CONFUSION") && !(from ? D(from, s, "OWN_TEMPO") : A(s, "OWN_TEMPO"))) s.conf = 2 + Math.floor(rnd() * 3);
        return;
    }
    if (what === "flinch") { if (!(from ? D(from, s, "INNER_FOCUS") : A(s, "INNER_FOCUS"))) s.flinch = true; return; }
    if (!canAfflict(s, what, from)) return;
    s.status = what;
    // (dorme de 1 a 3 turnos: acorda e age no seguinte)
    s.count = what === "slp" ? ((from && from.b.sig === "DARKRAI" ? 4 : 2 + Math.floor(rnd() * 3))) : what === "tox" ? 1 : 0;
    if (from && A(s, "SYNCHRONIZE") && ["brn", "par", "psn", "tox"].includes(what) && canAfflict(from, what)) {
        afflict(from, what, rnd, null, log);
        say(log, `${s.b.name}: SYNCHRONIZE passa o mesmo para ${from.b.name}.`);
    }
}

// (0 macho, 254 fêmea, 255 sem gênero)
const opposite = (s, f) => s.b.gender !== 255 && f.b.gender !== 255 && s.b.gender !== f.b.gender;
const same = (s, f) => s.b.gender !== 255 && s.b.gender === f.b.gender;
const WINDY = new Set("AIR_CUTTER BLEAKWIND_STORM BLIZZARD FAIRY_WIND GUST HEAT_WAVE HURRICANE ICY_WIND PETAL_BLIZZARD SANDSEAR_STORM SPRINGTIDE_STORM TWISTER WHIRLWIND WILDBOLT_STORM".split(" ").map((m) => "MOVE_" + m));

// Golpe que a habilidade do outro absorve: o nome da habilidade
function absorbs(s, f, type, x) {
    if (type === "GROUND" && !x.status && M2(f, "BAGON")) return "LEVITATE";
    if (type === "GROUND" && D(s, f, "LEVITATE") && !reachesSky(s, x)) return "LEVITATE";
    if (f.b.sig === "MUDKIP" && x.prio > 0) return "LEVITATE";
    if ((type === "FIRE" && (f.ab === "ABILITY_PRIMORDIAL_SEA")) || (type === "WATER" && f.ab === "ABILITY_DESOLATE_LAND")) return "LEVITATE";
    if (codes(f.b).includes("d:" + type + "*0")) return ["MAGNEMITE", "LARVITAR", "ARON", "DUSCLOPS"].includes(f.b.sig) ? "VOLT_ABSORB" : "LEVITATE";
    if (type === "FIRE" && D(s, f, "FLASH_FIRE")) return "FLASH_FIRE";
    if (type === "WATER") for (const a of ["WATER_ABSORB", "STORM_DRAIN", "DRY_SKIN"]) if (D(s, f, a)) return a;
    if (type === "ELECTRIC") for (const a of ["VOLT_ABSORB", "MOTOR_DRIVE", "LIGHTNING_ROD"]) if (D(s, f, a)) return a;
    if (type === "GRASS" && D(s, f, "SAP_SIPPER")) return "SAP_SIPPER";
    if (x.flags.includes("s") && D(s, f, "SOUNDPROOF")) return "SOUNDPROOF";
    if (WINDY.has(x.k) && D(s, f, "WIND_RIDER")) return "WIND_RIDER";
    if ((x.k === "MOVE_EXPLOSION" || x.k === "MOVE_SELF_DESTRUCT") && (A(s, "DAMP") || D(s, f, "DAMP"))) return "DAMP";
    return "";
}
function absorbed(G, s, f, a, log) {
    const heal = (n) => { const h = Math.min(f.stats[HP] - f.hp, Math.floor(f.stats[HP] / n)); f.hp += h; return h; };
    let what = "";
    if (["WATER_ABSORB", "VOLT_ABSORB", "DRY_SKIN"].includes(a)) what = `recupera ${heal(4)}`;
    if (a === "FLASH_FIRE") { f.ff = true; what = "fortalece o fogo"; }
    if (a === "MOTOR_DRIVE") { boost(f, SPE, 1, false, log, G); what = "sobe a velocidade"; }
    if (a === "LIGHTNING_ROD" || a === "STORM_DRAIN") { boost(f, SPA, 1, false, log, G); what = "sobe o ataque especial"; }
    if (a === "WIND_RIDER") { boost(f, ATK, 1, false, log, G); what = "sobe o ataque"; }
    if (a === "SAP_SIPPER") { boost(f, ATK, 1, false, log, G); what = "sobe o ataque"; }
    say(log, `${f.b.name}: ${abName(G, "ABILITY_" + a)} absorve o golpe` + (what ? ` e ${what}.` : "."));
}

// O dano, como na calculadora: arredonda a cada passo. o = {crit, roll, second}
const bestType = (f) => Object.keys(CHART).reduce((a, t) => (effect(t, f.t) > effect(a, f.t) ? t : a), "NORMAL");
function calc(s, f, x, o) {
    const type = A(s, "NORMALIZE") ? "NORMAL" : x.judge ? bestType(f) : x.k === "MOVE_WEATHER_BALL" ? BALL[weather(s)] || x.type : x.type;
    if (absorbs(s, f, type, x)) return { dmg: 0, mul: 0, absorb: true };
    const ft = (A(s, "SCRAPPY") && (type === "NORMAL" || type === "FIGHTING")) ? f.t.filter((t) => t !== "GHOST") : reachesSky(s, x) && type === "GROUND" ? f.t.filter((t) => t !== "FLYING") : f.t;
    let mul = effect(type, ft);
    if (x.k === "MOVE_FREEZE_DRY" && ft.includes("WATER")) mul *= 2 / (effect(type, ["WATER"]) || 1);
    if (x.k === "MOVE_FLYING_PRESS") mul *= effect("FLYING", ft);
    // (DELTA STREAM: o que é forte contra Voador bate normal)
    if ((s.ab === "ABILITY_DELTA_STREAM" || f.ab === "ABILITY_DELTA_STREAM") && !s.ctx.gas && ft.includes("FLYING") && effect(type, ["FLYING"]) > 1) mul /= 2;
    if (!mul) return { dmg: 0, mul: 0 };
    if (A(f, "WONDER_GUARD") && mul <= 1) return { dmg: 0, mul: 0, absorb: true };
    if (x.fixed) return { dmg: x.fixed, mul, each: x.fixed, hits: 1 };
    const w = weather(s);
    // poder (os que mudam com a vida ou o status de alguém)
    let p = x.each;
    const own = s.b.mast.some((y) => y.kind === "POWER" && y.arg === x.k) ? 30 : 0;
    if (x.k === "MOVE_ERUPTION" || x.k === "MOVE_WATER_SPOUT") p = Math.max(1, Math.floor((150 * (s.b.sig === "WAILMER" ? Math.max(s.hp, s.stats[HP] / 2) : s.hp)) / s.stats[HP])) + own;
    if (x.k === "MOVE_FLAIL" || x.k === "MOVE_REVERSAL") { const r = Math.floor((48 * s.hp) / s.stats[HP]); p = (r <= 1 ? 200 : r <= 4 ? 150 : r <= 9 ? 100 : r <= 16 ? 80 : r <= 32 ? 40 : 20) + own; }
    if (x.k === "MOVE_FLAIL" && s.b.sig === "MAGIKARP" && s.once1) p = 200;
    if ((x.k === "MOVE_HEX" && f.status) || (x.k === "MOVE_FACADE" && s.status) || (x.k === "MOVE_BRINE" && f.hp * 2 <= f.stats[HP])
        || (x.k === "MOVE_VENOSHOCK" && (f.status === "psn" || f.status === "tox")) || (x.k === "MOVE_ACROBATICS" && !s.item)) p *= 2;
    p = fightPower(s, f, x, o, p, own);
    if (x.k === "MOVE_KNOCK_OFF" && f.item) p *= 1.5;
    if (A(s, "TECHNICIAN") && p <= 60) p *= 1.5;
    if (A(s, "IRON_FIST") && x.flags.includes("p")) p *= 1.2;
    if (A(s, "RECKLESS") && (x.recoil || x.crash)) p *= 1.2;
    if (A(s, "RIVALRY")) p *= same(s, f) ? 1.25 : opposite(s, f) ? 0.75 : 1;
    if (A(s, "SHEER_FORCE") && (x.extra.length || (x.statfx || []).some((e) => !e[0] || e[2][0][1] > 0))) p *= 1.3;
    if (A(s, "SHARPNESS") && x.flags.includes("k")) p *= 1.5;
    if (A(s, "NORMALIZE")) p *= 1.2;
    if (A(s, "ANALYTIC") && o.second) p *= 1.3;
    if (w === "sand" && A(s, "SAND_FORCE") && ["ROCK", "GROUND", "STEEL"].includes(type)) p *= 1.3;
    if (type === "FIRE" && D(s, f, "HEATPROOF")) p *= 0.5;
    if (type === "FIRE" && D(s, f, "DRY_SKIN")) p *= 1.25;
    p = Math.max(1, Math.floor(p));
    // ataque e defesa (crítico ignora o que atrapalha; UNAWARE ignora os estágios do outro)
    const who = x.k === "MOVE_FOUL_PLAY" ? f : s, ai = x.k === "MOVE_BODY_PRESS" ? DEF : x.phys ? ATK : SPA, di = x.phys || HITS_DEF.has(x.k) ? DEF : SPD;
    let as = D(s, f, "UNAWARE") ? 0 : who.stage[ai], ds = A(s, "UNAWARE") ? 0 : f.stage[di];
    if (o.crit) { as = Math.max(0, as); ds = Math.min(0, ds); }
    if (s.b.sig === "TRAPINCH" && (type === "GROUND" || x.flags.includes("b"))) ds = Math.min(0, ds);
    // (FOUL PLAY e BODY PRESS: o status é o dos estágios, sem a habilidade de quem ele é, e com a de quem bate)
    const odd = who === f || x.k === "MOVE_BODY_PRESS", ab0 = who.ab, it0 = who.item;
    if (who === f) { who.ab = ""; who.item = ""; }
    let atk = statOf(who, ai, as);
    who.ab = ab0; who.item = it0;
    if (odd) {       // (o que sobe o ataque físico vale também para a defesa que bate)
        if (A(s, "GUTS") && s.status) atk = Math.floor(atk * 1.5);
        if (A(s, "HUGE_POWER") || A(s, "PURE_POWER")) atk *= 2;
        if (A(s, "HUSTLE")) atk = Math.floor(atk * 1.5);
    }
    const def = statOf(f, di, ds);
    if (type === "FIRE" && s.ff) atk = Math.floor(atk * 1.5);
    if (s.hp * 3 <= s.stats[HP] && ((type === "FIRE" && A(s, "BLAZE")) || (type === "WATER" && A(s, "TORRENT")) || (type === "GRASS" && A(s, "OVERGROW")) || (type === "BUG" && A(s, "SWARM")))) atk = Math.floor(atk * 1.5);
    if ((type === "FIRE" || type === "ICE") && D(s, f, "THICK_FAT")) atk = Math.floor(atk / 2);
    let d = Math.floor(Math.floor((22 * p * atk) / def) / 50) + 2;
    if (w === "rain" && type === "WATER") d = Math.floor(d * 1.5);
    if (w === "rain" && type === "FIRE") d = Math.floor(d * 0.5);
    if (w === "sun" && type === "FIRE") d = Math.floor(d * 1.5);
    if (w === "sun" && type === "WATER") d = Math.floor(d * 0.5);
    if (o.crit) d = Math.floor(d * (A(s, "SNIPER") ? 2.25 : 1.5));
    d = Math.floor(d * o.roll);
    if (s.t.includes(type) || A(s, "PROTEAN")) d = Math.floor(d * (x.stab2 || A(s, "ADAPTABILITY") ? 2 : 1.5));
    d = Math.floor(d * mul);
    if (x.phys && s.status === "brn" && !A(s, "GUTS") && x.k !== "MOVE_FACADE") d = Math.floor(d / 2);
    let m = 1;
    if (A(s, "TINTED_LENS") && mul < 1) m *= 2;
    if (mul > 1 && (D(s, f, "FILTER") || D(s, f, "SOLID_ROCK"))) m *= 0.75;
    if (f.hp >= f.stats[HP] && D(s, f, "MULTISCALE")) m *= 0.5;
    if (s.item === "lifeorb") m *= 1.3;
    if (f.b.mast.some((y) => y.kind === "RESIST" && y.arg === type)) m *= 0.5;
    m *= secondDamage(s, f, x, type, mul) * sigGuard(s, f, x, type, mul, o);
    if (f.b.role === "WALL" && f.b.whole && mul > 1) m *= 0.75;
    if (s.b.whole && ((s.b.role === "SLAYER" && f.hp >= f.stats[HP]) || (s.b.role === "RACER" && !o.second))) m *= 1.2;
    if (f.b.whole && f.b.role === "TANK" && f.hp * 2 < f.stats[HP]) m *= 0.75;
    d = Math.max(1, Math.floor(d * m));
    const hits = x.multi && A(s, "SKILL_LINK") ? 5 : x.hits;
    return { dmg: d * hits, mul, each: d, hits };
}

function critChance(s, f, x) {
    if (f.b.sig === "SQUIRTLE" || f.b.sig === "GEODUDE") return 0;
    if (D(s, f, "BATTLE_ARMOR") || D(s, f, "SHELL_ARMOR")) return 0;
    return [1 / 24, 1 / 8, 1 / 2, 1][Math.min(3, (M2(s, "HORSEA") && x.type === "WATER" ? 2 : 0) + x.critStage + (A(s, "SUPER_LUCK") ? 1 : 0))];
}
function accuracy(s, f, x) {
    // (as que esquivam sozinhas valem até no golpe que nunca erra)
    const slip = x.status ? 1 : M2(f, "HOPPIP") && x.flags.includes("c") ? 0.9 : M2(f, "ABRA") && !f.dodged ? 0.7 : 1;
    if (x.acc === null || A(s, "NO_GUARD") || A(f, "NO_GUARD")) return slip;
    let a = x.acc * slip * (s.acc && !A(s, "KEEN_EYE") && !A(s, "ILLUMINATE") ? 3 / (3 + s.acc) : 1);
    if (A(s, "COMPOUND_EYES")) a *= 1.3;
    if (A(s, "HUSTLE") && x.phys) a *= 0.8;
    const w = weather(s);
    if ((w === "sand" && D(s, f, "SAND_VEIL")) || (icy(w) && D(s, f, "SNOW_CLOAK"))) a *= 0.8;
    if (f.conf && D(s, f, "TANGLED_FEET")) a *= 0.5;
    if (x.status && D(s, f, "WONDER_SKIN")) a = Math.min(a, 0.5);
    return Math.min(1, a);
}

function estimate(s, f, x) {
    if (x.status) return 0;
    const r = calc(s, f, x, { crit: false, roll: 0.925, second: false });
    return r.dmg * (1 + critChance(s, f, x) / 2) * accuracy(s, f, x);
}

// O que o outro perde (ou eu ganho) por turno sem fazer nada: veneno, queimadura, semente, areia, sobras
function passive(s) {
    const max = s.stats[HP];
    if (A(s, "MAGIC_GUARD")) return 0;
    let v = 0;
    if (s.status === "brn") v += max / 16;
    if (s.status === "psn" && !A(s, "POISON_HEAL")) v += max / 8;
    if (s.status === "tox" && !A(s, "POISON_HEAL")) v += (max * s.count) / 16;
    if (s.seed) v += max / s.seed;
    return v;
}
const hpOf = (s) => s.stats[HP];
const onFoeTrick = (t) => t && (t.status || t.yawn || t.seed || t.confuse || t.down || t.blind || t.taunt || t.encore || t.roar);

// O maior dano que s tira de f agora (com os estágios que s tem)
function bestHit(s, f, fx) {
    return Math.max(0, ...fx.filter((x) => !x.status).map((x) => estimate(s, f, x)));
}
// Quanto um golpe de setup aumenta o meu melhor dano e diminui o dele
function setupGain(s, f, fx, fxF, up) {
    const before = bestHit(s, f, fx), threat = bestHit(f, s, fxF);
    const keep = [...s.stage];
    for (const [i, n] of Object.entries(up)) s.stage[i] = Math.max(-6, Math.min(6, s.stage[i] + (A(s, "SIMPLE") ? 2 * n : n) * (A(s, "CONTRARY") ? -1 : 1)));
    const after = bestHit(s, f, fx), threatAfter = bestHit(f, s, fxF);
    // (mais rápido que ele depois do setup?)
    const outspeeds = statOf(s, SPE) > statOf(f, SPE);
    s.stage = keep;
    const faster = !(statOf(s, SPE) > statOf(f, SPE)) && outspeeds ? hpOf(f) * 0.25 : 0;
    // (o boost vale pelo resto da luta: quantos turnos ainda faltam para derrubar, até 4)
    const horizon = Math.min(4, Math.max(1.5, f.hp / Math.max(1, before)));
    return (after - before) * horizon + (threat - threatAfter) * horizon + faster;
}

// O que cada um faz, como um treinador do Radical Red: derruba se dá; senão monta (setup, Toxic, Protect, cura) quando é seguro
function choose(s, f, fx, fxF) {
    const max = hpOf(s), hpFrac = s.hp / max;
    const threat = bestHit(f, s, fxF);                 // o que ele me tira por turno
    const safe = threat * 2 < s.hp;                    // aguento mais dois golpes
    const bounce = D(s, f, "MAGIC_BOUNCE");
    const blocked = (x) => f.sub && !A(s, "INFILTRATOR") && onFoeTrick(x.trick) && !x.flags.includes("s");
    let best = null, bestV = -1;
    for (const x of fx) {
        if (s.disabled && s.disabled.k === x.k) continue;
        if (s.choice && s.choice !== x.k) continue;
        if (x.status && (s.taunt || s.item === "assaultvest")) continue;
        let v = estimate(s, f, x);
        if (f.sub && !x.status) v = Math.min(v, f.sub) + Math.max(0, v - f.sub) * 0.3;
        if (v >= f.hp && !f.sub) v = 10000 + v;
        if ((x.charge && !(x.sun && weather(s) === "sun")) || x.rests) v *= 0.55;
        if (x.recoil && !A(s, "ROCK_HEAD") && !A(s, "MAGIC_GUARD") && Math.min(v, f.hp) / x.recoil >= s.hp) v *= 0.05;
        if (x.half && v < f.hp && !A(s, "MAGIC_GUARD")) v *= s.hp * 2 <= max ? 0.05 : 0.6;
        if (x.k === "MOVE_CLEAR_SMOG") v += Math.max(0, f.stage.reduce((a, b) => a + Math.max(0, b), 0)) * hpOf(f) * 0.12;
        const t = x.trick;
        if (t) {
            const turnsAlive = threat > 0 ? s.hp / threat : 9;
            if (blocked(x) || (onFoeTrick(t) && bounce)) v = 0;
            else if (t.yawn) v = canAfflict(f, "slp", s) && !f.drowsy ? hpOf(f) * 0.35 : 0;
            else if (t.status) {
                const ok = canAfflict(f, t.status, s) && !absorbs(s, f, x.type, x) && !(x.powder && f.t.includes("GRASS")) && !(x.type === "ELECTRIC" && f.t.includes("GROUND"));
                const w = t.status === "slp" ? 0.5 : t.status === "tox" ? 0.15 * Math.min(4, turnsAlive) : t.status === "par" ? (statOf(f, SPE) > statOf(s, SPE) ? 0.4 : 0.25) : 0.3;
                v = ok ? hpOf(f) * w : 0;
            }
            else if (t.seed) v = !f.seed && !f.t.includes("GRASS") ? hpOf(f) * 0.08 * Math.min(4, turnsAlive) : 0;
            else if (t.confuse) v = f.conf ? 0 : hpOf(f) * 0.12;
            else if (t.heal || t.rest) {
                const gain = t.rest ? max - s.hp : Math.min(max - s.hp, max / t.heal);
                // (só cura se cura mais do que ele tira, e se precisa)
                v = hpFrac < 0.6 && gain > threat * 0.9 && !(t.rest && s.rest) ? gain * 1.3 : 0;
                if (t.rest && s.status) v += max * 0.2;
            }
            else if (t.up) v = safe || (threat < s.hp && hpFrac > 0.8) ? Math.max(0, setupGain(s, f, fx, fxF, t.up)) : 0;
            else if (t.drum) v = s.hp > max / (t.drum === 4 ? 4 : 2) && threat < s.hp - max / (t.drum === 4 ? 4 : 2) && s.stage[ATK] < 6 ? Math.max(0, setupGain(s, f, fx, fxF, { [ATK]: 12 })) * 0.8 : 0;
            else if (t.down) v = Object.entries(t.down).some(([i]) => f.stage[i] > -2) ? hpOf(f) * 0.1 : 0;
            else if (t.blind) v = f.acc < 3 ? hpOf(f) * 0.1 * t.blind : 0;
            else if (t.root) v = s.root ? 0 : (max / t.root) * Math.min(6, turnsAlive);
            else if (t.protect) {
                // (o loop de stall: o veneno dele corre e as minhas sobras curam; nunca duas vezes seguidas)
                const tick = passive(f) + (s.item === "leftovers" || (s.item === "blacksludge" && s.t.includes("POISON")) ? max / 16 : 0) + (f.seed ? 0 : 0);
                v = s.prot ? 0 : tick > 0 ? tick * 1.6 + (threat >= s.hp ? threat * 0.5 : 0) : f.charge ? hpOf(f) * 0.2 : 0;
            }
            else if (t.sub) v = !s.sub && s.hp > max / 4 + 1 && hpFrac > 0.55 && threat < max / 4 ? hpOf(f) * 0.3 : 0;
            else if (t.taunt) v = !f.taunt && fxF.some((y) => y.status) ? hpOf(f) * (fxF.some((y) => y.trick && (y.trick.up || y.trick.heal || y.trick.protect)) ? 0.3 : 0.15) : 0;
            else if (t.encore) v = !f.encore && f.last && fxF.find((y) => y.k === f.last)?.status ? hpOf(f) * 0.4 : 0;
            else if (t.haze || t.roar) {
                const his = f.stage.reduce((a, b) => a + Math.max(0, b), 0), mine = t.haze ? s.stage.reduce((a, b) => a + Math.max(0, b), 0) : 0;
                v = his >= 2 ? (his - mine) * hpOf(f) * 0.12 + (t.roar && f.sub ? hpOf(f) * 0.15 : 0) : 0;
            }
        }
        if (hpFrac < 0.8 && ((M2(s, "MAREEP") && /_COTTON_/.test(x.k)) || (M2(s, "SPHEAL") && x.k === "MOVE_DEFENSE_CURL"))) {
            const h = Math.min(max - s.hp, max / (M2(s, "MAREEP") ? 7 : 8));
            if (h > threat * 0.35) v += h * 1.2;
        }
        if (v > bestV) { best = x; bestV = v; }
    }
    return best;
}

const STATUS_WORDS = { slp: "dormiu", par: "ficou paralisado", brn: "se queimou", tox: "foi muito envenenado", psn: "foi envenenado", frz: "congelou" };

function act(G, s, f, x, rnd, first, log) {
    const who = s.b.name;
    if (A(s, "TRUANT") && s.loaf) { s.loaf = false; say(log, `${who} está com preguiça (TRUANT).`); if (s.b.sig === "SLAKOTH") s.rested = true; if (M2(s, "SLAKOTH")) mend(s, s.stats[HP] / 8, log); return; }
    s.loaf = true;
    if (s.rest) { s.rest = false; say(log, `${who} descansa do golpe anterior.`); return; }
    if (s.status === "slp") {
        s.count -= A(s, "EARLY_BIRD") ? 2 : 1;
        if (s.count > 0) { say(log, `${who} está dormindo.`); return; }
        s.status = "";
        say(log, `${who} acorda.`);
    }
    if (s.status === "frz") {
        if (rnd() < 0.8) { say(log, `${who} está congelado.`); return; }
        s.status = "";
    }
    if (s.flinch && s.b.sig === "VIGOROTH") s.flinch = false;
    if (s.flinch) {
        s.flinch = false;
        say(log, `${who} recuou.`);
        if (A(s, "STEADFAST")) boost(s, SPE, 1, false, log, G);
        return;
    }
    if (s.status === "par" && s.b.sig !== "VIGOROTH" && rnd() < 0.25) { say(log, `${who} está paralisado e não se move.`); return; }
    if (s.conf) {
        s.conf--;
        if (rnd() < 1 / 3) {
            const dmg = Math.max(1, Math.floor((Math.floor((22 * 40 * statOf(s, ATK)) / statOf(s, DEF)) / 50 + 2) * 0.925));
            s.hp = Math.max(0, s.hp - dmg);
            say(log, `${who} está confuso e se machuca (${dmg}).`);
            return;
        }
    }
    if (s.charmed && rnd() < 0.5) { say(log, `${who} está apaixonado e não se move.`); return; }
    if (x.status && s.taunt) { say(log, `${who} não consegue usar ${x.name} por causa do TAUNT.`); return; }
    if (x.charge && s.charge !== x.k && !(x.sun && weather(s) === "sun")) { s.charge = x.k; say(log, `${who} carrega ${x.name}.`); return; }
    s.charge = null;
    const before = s.last;
    const remember = () => { s.same = before === x.k ? Math.min(3, s.same + 1) : 1; s.last = x.k; s.acted = true;
        const g = s.b.sig, type = x.status ? "" : typeOf(s, x);
        if (g === "DIGLETT" && type === "GROUND") s.once1 = true;
        if ((g === "GRAVELER" && (type === "ROCK" || type === "GROUND")) || ((g === "HOUNDOUR" || g === "MONFERNO") && type === "FIRE")) s.ready = false;
        if (g === "SHINX") s.ready = type !== "ELECTRIC";
    };
    const go = () => {
    if (s.item.startsWith("choice") && !s.choice) s.choice = x.k;
    if (!(x.trick && x.trick.protect)) s.prot = 0;
    const ghostly = s.b.sig === "HAUNTER" && x.type === "GHOST";
    if ((!x.status || onFoeTrick(x.trick)) && f.protecting && !ghostly) { say(log, `${who} usa ${x.name}, mas ${f.b.name} se protege.`); return; }
    const misses = rnd() >= accuracy(s, f, x);
    if (!x.status) f.dodged = true;
    if (misses) { say(log, `${who} usa ${x.name}, e erra.`); return; }
    if (M2(s, "MAREEP") && /_COTTON_/.test(x.k)) mend(s, s.stats[HP] / 7, log);
    if (M2(s, "SPHEAL") && x.k === "MOVE_DEFENSE_CURL") mend(s, s.stats[HP] / 8, log);
    const t = x.trick;
    if (t) {
        // (os que vão no outro: MAGIC BOUNCE devolve)
        const onFoe = onFoeTrick(t);
        if (onFoe && f.sub && !x.flags.includes("s") && !A(s, "INFILTRATOR") && !t.roar) { say(log, `${who} usa ${x.name}, mas o substituto de ${f.b.name} bloqueia.`); return; }
        let tg = f, src = s;
        if (onFoe && D(s, f, "MAGIC_BOUNCE")) { tg = s; src = f; say(log, `${f.b.name}: MAGIC BOUNCE devolve ${x.name}.`); }
        if (onFoe && tg === f) {
            const a = absorbs(s, f, x.type, x);
            if (a) { absorbed(G, s, f, a, log); return; }
        }
        let did = "";
        if (t.yawn) { if (canAfflict(tg, "slp", src) && !tg.drowsy) { tg.drowsy = t.yawn === 1 ? 1 : 2; did = "ficou com sono"; } }
        else if (t.status) {
            if (canAfflict(tg, t.status, src) && !(x.powder && tg.t.includes("GRASS")) && !(x.type === "ELECTRIC" && tg.t.includes("GROUND"))) {
                afflict(tg, t.status, rnd, src, log);
                did = STATUS_WORDS[t.status];
            }
        }
        else if (t.seed) { if (!tg.seed && !tg.t.includes("GRASS")) { tg.seed = t.seed === 6 ? 6 : 8; if (t.plus) boost(tg, SPE, -1, true, log, G); did = "foi semeado"; } }
        else if (t.confuse) { if (!tg.conf) { afflict(tg, "confuse", rnd, src, log); did = tg.conf ? "ficou confuso" : ""; } }
        else if (t.protect) {
            const ok = rnd() < Math.pow(1 / 3, s.prot);
            s.prot++;
            if (ok) { s.protecting = true; say(log, `${who} se protege (${x.name}).`); }
            else say(log, `${who} tenta ${x.name} de novo e falha.`);
            return;
        }
        else if (t.sub) {
            const c = Math.floor(s.stats[HP] / 4);
            if (s.sub || s.hp <= c) { say(log, `${who} usa ${x.name}, mas falha.`); return; }
            s.hp -= c; s.sub = c;
            say(log, `${who} cria um substituto (perde ${c}).`);
            return;
        }
        else if (t.taunt) { if (!tg.taunt) { tg.taunt = 3; if (t.own) boost(s, t.own, 1, false, log, G); did = "foi provocado e só pode atacar"; } }
        else if (t.encore) { if (!tg.encore && tg.last) { tg.encore = { k: tg.last, turns: t.encore === 6 ? 6 : 3 }; did = "fica preso no último golpe"; } }
        else if (t.roar) { tg.stage = [0, 0, 0, 0, 0, 0]; tg.sub = 0; if (t.own) boost(s, t.own, 1, false, log, G); did = "perde os boosts"; }
        else if (t.blind) { tg.acc = Math.min(6, tg.acc + t.blind); if (t.own) boost(s, t.own, 1, false, log, G); did = "enxerga pior"; }
        else if (t.root) { s.root = t.root; did = ""; say(log, `${who} usa ${x.name}.`); return; }
        else if (t.haze) { s.stage = [0, 0, 0, 0, 0, 0]; f.stage = [0, 0, 0, 0, 0, 0]; say(log, `${who} usa ${x.name}: os estágios de todos voltam ao normal.`); return; }
        else if (t.drum) {
            if (s.hp <= s.stats[HP] / (t.drum === 4 ? 4 : 2) || s.stage[ATK] >= 6) { say(log, `${who} usa ${x.name}, mas falha.`); return; }
            s.hp -= Math.floor(s.stats[HP] / (t.drum === 4 ? 4 : 2)); s.stage[ATK] = 6;
            say(log, `${who} usa ${x.name}: perde metade da vida e o ataque vai ao máximo.`);
            return;
        }
        else if (t.heal) { const h = Math.min(s.stats[HP] - s.hp, Math.floor(s.stats[HP] / t.heal)); s.hp += h; if (t.cure) s.status = ""; say(log, `${who} usa ${x.name} e recupera ${h}.`); return; }
        else if (t.rest) { s.hp = s.stats[HP]; s.status = "slp"; s.count = s.b.sig === "SLAKOTH" ? 2 : 3; say(log, `${who} usa ${x.name}, cura tudo e dorme.`); return; }
        else if (t.up) { if (t.also) mend(s, s.stats[HP] / t.also, log); for (const [i, n] of Object.entries(t.up)) boost(s, +i, n, false, log, G); say(log, `${who} usa ${x.name}.`); return; }
        else if (t.down) { say(log, `${who} usa ${x.name}.`); for (const [i, n] of Object.entries(t.down)) boost(tg, +i, -n, tg !== s, log, G); return; }
        say(log, `${who} usa ${x.name}` + (did ? `: ${tg.b.name} ${did}.` : ", sem efeito."));
        return;
    }
    const crit = !x.fixed && (rnd() < critChance(s, f, x) || (s.first && s.b.mast.some((m) => m.kind === "FIRST_CRIT")));
    const r = calc(s, f, x, { crit, roll: (85 + Math.floor(rnd() * 16)) / 100, second: !first });
    if (r.absorb) {
        const a = absorbs(s, f, A(s, "NORMALIZE") ? "NORMAL" : x.type, x);
        if (a) absorbed(G, s, f, a, log);
        else say(log, `${who} usa ${x.name}: WONDER GUARD protege ${f.b.name}.`);
        return;
    }
    if (!r.mul) { say(log, `${who} usa ${x.name}, mas não afeta ${f.b.name}.`); return; }
    const orb = () => {
        if (s.item === "lifeorb" && !A(s, "MAGIC_GUARD") && s.hp > 0) { const d = Math.floor(s.stats[HP] / 10); s.hp = Math.max(0, s.hp - d); say(log, `${who} perde ${d} com o LIFE ORB.`); }
    };
    if (f.sub && !x.flags.includes("s") && !ghostly && !A(s, "INFILTRATOR")) {
        const d = Math.min(f.sub, r.dmg);
        f.sub -= d;
        say(log, `${who} usa ${x.name}: o substituto de ${f.b.name} leva ${d}` + (f.sub <= 0 ? " e quebra." : "."));
        orb();
        if (x.recoil && !A(s, "ROCK_HEAD") && !A(s, "MAGIC_GUARD")) s.hp = Math.max(0, s.hp - Math.floor(d / x.recoil));
        return;
    }
    let dmg = Math.min(f.hp, r.dmg);
    let sturdy = false;
    if (dmg >= f.hp && f.hp === f.stats[HP] && D(s, f, "STURDY")) { dmg = f.hp - 1; sturdy = true; }
    else if (dmg >= f.hp && f.hp === f.stats[HP] && f.item === "focussash") { dmg = f.hp - 1; f.item = ""; say(log, `${f.b.name} aguenta com o FOCUS SASH.`); }
    if (dmg >= f.hp && f.b.sig === "MOLTRES" && !f.reborn) { dmg = f.hp - 1; f.reborn = 1; }
    if (dmg >= f.hp && M2(f, "WURMPLE") && !f.once) { dmg = f.hp - 1; f.once = true; f.stage[SPE] = Math.min(6, f.stage[SPE] + 2); say(log, `${f.b.name} aguenta com 1 de vida e fica mais rápido (MASTERY).`); }
    const fg = f.b.sig, touch = x.flags.includes("c");
    if (dmg >= f.hp && fg === "SLOWPOKE" && !f.once1) { dmg = f.hp - 1; f.once1 = f.pain = true; say(log, `${f.b.name} ainda não sentiu a dor (MASTERY).`); }
    if (dmg >= f.hp && ((fg === "RHYHORN" && f.hp === f.stats[HP]) || (fg === "MAGIKARP" && !f.once1))) { dmg = f.hp - 1; f.once1 = true; }
    if ((dmg >= f.hp && fg === "ABRA" && !f.once1) || (fg === "VOLTORB" && !f.once1)) { f.once1 = true; say(log, `${who} usa ${x.name}, e ${f.b.name} escapa.`); return; }
    const had = f.hp;
    f.hp -= dmg; f.hurt = true;
    const tag = r.mul > 1 ? " (super efetivo)" : r.mul < 1 ? " (pouco efetivo)" : "";
    say(log, `${who} usa ${x.name}${r.hits > 1 ? ` (${r.hits}x)` : ""}${crit ? ", crítico" : ""}${tag}: ${dmg} (${f.b.name} fica com ${pct(f)}%).`);
    if (f.hp <= 0 && A(f, "INNARDS_OUT") && !A(s, "MAGIC_GUARD")) { s.hp = Math.max(0, s.hp - had); say(log, `${who} perde ${had} com INNARDS OUT.`); }
    if (sturdy) say(log, `${f.b.name} aguenta com STURDY.`);
    if (crit && f.hp > 0 && A(f, "ANGER_POINT")) { f.stage[ATK] = 6; say(log, `${f.b.name}: ANGER POINT leva o ataque ao máximo.`); }
    if (x.drain) {
        const d = Math.floor(dmg * (x.full || .5)); if (s.b.sig === "SHROOMISH") s.status = "";
        if (A(f, "LIQUID_OOZE")) { s.hp = Math.max(0, s.hp - d); say(log, `${who} perde ${d} com LIQUID OOZE.`); }
        else s.hp = Math.min(s.stats[HP], s.hp + d);
    }
    if (x.recoil && !A(s, "ROCK_HEAD") && !A(s, "MAGIC_GUARD")) s.hp = Math.max(0, s.hp - Math.floor(dmg / x.recoil));
    if (x.rests) s.rest = true;
    {   // MASTERY 1
        const g = s.b.sig, up = (z, i, n = 1) => boost(z, i, n, false, log, G), low = f.hp * 2 < f.stats[HP], mt = A(s, "NORMALIZE") ? "NORMAL" : x.type;
        if (g === "PIKACHU" && mt === "ELECTRIC") s.used = true;
        if (g === "MAREEP" && mt === "ELECTRIC") s.used = false;
        if (g === "PONYTA" && mt === "FIRE") up(s, SPE);
        if (g === "PICHU" && mt === "ELECTRIC") s.hp = Math.max(0, s.hp - Math.floor(s.stats[HP] / 8));
        if (g === "SLAKOTH") s.rested = false;
        if (g === "ELECTRIKE" && touch) up(s, SPE);
        if ((g === "HOUNDOUR" && mt === "DARK") || (g === "MONFERNO" && mt === "FIGHTING")) s.ready = true;
        if (g === "TEDDIURSA" && touch) mend(s, s.stats[HP] / 8, log);
        if (g === "AIPOM" && touch && f.item && !s.item && !D(s, f, "STICKY_HOLD")) { s.item = f.item; f.item = ""; say(log, `${who} toma o item de ${f.b.name} (MASTERY).`); }
        if (g === "LAIRON" && (mt === "STEEL" || mt === "ROCK") && f.hp > 0 && rnd() < 0.3) boost(f, DEF, -1, true, log, G);
        if (fg === "HAPPINY" && !f.once1) { f.once1 = true; sting(s, 8, log); }
        if (f.hp > 0) {
            if (g === "WEEPINBELL" && mt === "POISON") boost(f, SPD, -1, true, log, G);
            if (g === "CHIKORITA" && mt === "GRASS" && rnd() < 0.3) boost(f, ATK, -1, true, log, G);
            if ((g === "PIPLUP" && mt === "WATER" && rnd() < 0.3) || (g === "MARSHTOMP" && mt === "GROUND")) boost(f, SPE, -1, true, log, G);
        }
        for (const [, of, v] of fxOf(s, "DRAINS")) if (fxHas(of, x, mt)) mend(s, dmg * v / 100, log);
        if ((g === "BELDUM" && x.k === "MOVE_TAKE_DOWN") || (g === "BALTOY" && x.k === "MOVE_RAPID_SPIN")) up(s, DEF);
        if (x.k === "MOVE_BUG_BITE" && s.hp > 0) { if (g === "KRICKETOT") mend(s, s.stats[HP] / 8, log); }
        if (x.wrap && f.hp > 0 && !f.wrap) { const own = { SHELLDER: "MOVE_CLAMP", HEATRAN: "MOVE_MAGMA_STORM" }[g] === x.k; f.wrap = { n: own ? 6 : 8, turns: own ? 5 : 4 + Math.floor(rnd() * 2) }; }
        f.learned = mt;
        if (f.hp > 0) {
            if (["BURMY", "MAREEP", "SENTRET"].includes(fg)) f.used = true;
            if (fg === "GRAVELER") f.ready = true;
            if (fg === "TOGEPI" && ++f.taken === 3) mend(f, f.stats[HP] / 2, log);
            if (fg === "DRIFLOON" && touch && s.hp > 0 && !f.grip) f.grip = 4;
            if (fg === "TORCHIC" && touch && s.hp > 0 && rnd() < 0.3 && canAfflict(s, "brn")) { afflict(s, "brn", rnd, null, log); say(log, `${who} se queima ao encostar (MASTERY).`); }
            for (const [, , v] of fxOf(f, "ANGERS")) if (rnd() * 100 < v) up(f, better(f));
            if (fg === "MANKEY" && (f.given = f.given || 0) < 3) { f.given++; up(f, ATK); }
            if (fg === "NIDORINO" && r.mul > 1) up(f, ATK, 2);
            if (fg === "MAGIKARP" && f.once1 && !f.used) { f.used = true; up(f, SPE, 2); }
            if (fg === "PSYDUCK" && s.hp > 0 && rnd() < 0.3) afflict(s, "confuse", rnd, null, log);
            if (fg === "PORYGON" && !f.once1) {
                const l = Object.keys(CHART).filter((t) => effect(mt, [t]) < 1);
                if (l.length) { f.once1 = true; f.t = [l[Math.floor(rnd() * l.length)]]; say(log, `${f.b.name} vira do tipo ${f.t[0]} (MASTERY).`); }
            }
            if (low && !f.once1 && fg === "MACHOKE") { f.once1 = true; up(f, ATK, 2); }
            if (low && !f.once1 && fg === "CYNDAQUIL") { f.once1 = true; up(f, SPE); up(f, better(f)); }
            if (x.phys && fg === "ONIX") up(f, DEF);
            if (x.phys && fg === "TANGELA") up(f, SPE);
            if (r.mul > 1 && fg === "PHANPY") up(f, DEF);
        }
        if (fg === "CASCOON" && rnd() < 0.2) afflict(s, "psn", rnd, null, log);
        if (touch && s.hp > 0) {
            if (fg === "LEDYBA") boost(s, ATK, -1, true, log, G);
            for (const [, , v] of fxOf(f, "THORNS")) if (!A(s, "MAGIC_GUARD")) { const d = Math.floor(s.stats[HP] / v); s.hp = Math.max(0, s.hp - d); say(log, `${s.b.name} perde ${d} (MASTERY).`); }
            for (const [, , v] of fxOf(f, "POISONS_TOUCH")) if (s.hp > 0 && rnd() * 100 < v) afflict(s, "psn", rnd, null, log);
            if (fg === "WOOPER") boost(s, SPE, -1, true, log, G);
            if (fg === "STUNKY") s.acc = Math.min(6, s.acc + 1);
            if (fg === "SLUGMA" && !A(s, "MAGIC_GUARD")) s.hp = Math.max(0, s.hp - Math.floor(s.stats[HP] / 8));
        }
    }
    if (x.half && !A(s, "MAGIC_GUARD")) { const d = Math.ceil(s.stats[HP] / 2); s.hp = Math.max(0, s.hp - d); say(log, `${who} perde ${d} com o golpe.`); }
    for (const [self, chance, st] of x.statfx || []) {
        const sf = A(s, "SHEER_FORCE");
        if (self ? s.hp <= 0 || (sf && st[0][1] > 0) : f.hp <= 0 || f.sub || sf || D(s, f, "SHIELD_DUST")) continue;
        if (rnd() >= (A(s, "SERENE_GRACE") ? chance * 2 : chance)) continue;
        const o = self ? s : f;
        for (const [i, n] of st) { if (i < 6) boost(o, i, n, !self, log, G); else if (i === 6 && !self) f.acc = Math.min(6, f.acc - n); }
        say(log, `${o.b.name}: status ${st[0][1] > 0 ? "sobem" : "caem"}.`);
    }
    if (x.locks) { if (!s.thrash) s.thrash = { k: x.k, n: 1 + Math.floor(rnd() * 2) }; else if (--s.thrash.n <= 0) { s.thrash = null; if (!["RAYQUAZA"].includes(s.b.sig) && canAfflict(s, "confuse")) afflict(s, "confuse", rnd, null, log); } }
    orb();
    if (dmg > 0) secondAfter(G, s, f, x, dmg, r.mul, rnd, log);
    if (f.hp > 0 && x.k === "MOVE_KNOCK_OFF" && f.item) { say(log, `${f.b.name} perde o item.`); f.item = ""; }
    if (f.hp > 0 && x.k === "MOVE_CLEAR_SMOG") f.stage = [0, 0, 0, 0, 0, 0];
    berry(f, log);
    const type = A(s, "NORMALIZE") ? "NORMAL" : x.type;
    if (f.hp > 0 && A(f, "COLOR_CHANGE") && !f.t.includes(type)) { f.t = [type]; say(log, `${f.b.name} vira do tipo ${type} (COLOR CHANGE).`); }
    // contato
    if (x.flags.includes("c")) {
        const hurt = (n, why) => { if (A(s, "MAGIC_GUARD") || s.hp <= 0) return; const d = Math.floor(s.stats[HP] / n); s.hp = Math.max(0, s.hp - d); say(log, `${who} perde ${d} com ${why}.`); };
        if (rnd() < 0.3) {
            const give = A(f, "STATIC") ? "par" : A(f, "FLAME_BODY") ? "brn" : A(f, "POISON_POINT") ? "psn" : "";
            if (give && canAfflict(s, give)) { afflict(s, give, rnd, null, log); say(log, `${who} ${STATUS_WORDS[give]} com ${abName(G, f.ab)}.`); }
            if (A(f, "EFFECT_SPORE") && !s.t.includes("GRASS")) {
                const g = ["psn", "par", "slp"][Math.floor(rnd() * 3)];
                if (canAfflict(s, g)) { afflict(s, g, rnd, null, log); say(log, `${who} ${STATUS_WORDS[g]} com EFFECT SPORE.`); }
            }
        }
        if (A(f, "ROUGH_SKIN")) hurt(8, "ROUGH SKIN");
        if (A(f, "CUTE_CHARM") && s.hp > 0 && f.hp > 0 && !s.charmed && opposite(s, f) && !A(s, "OBLIVIOUS") && rnd() < 0.3) { s.charmed = true; say(log, `${who} se apaixona com CUTE CHARM.`); }
        if (f.hp <= 0 && A(f, "AFTERMATH")) hurt(4, "AFTERMATH");
        if (f.hp > 0 && A(s, "POISON_TOUCH") && rnd() < 0.3 && canAfflict(f, "psn")) { afflict(f, "psn", rnd, s, log); say(log, `${f.b.name} foi envenenado com POISON TOUCH.`); }
    }
    if (f.hp > 0 && A(f, "CURSED_BODY") && !s.disabled && rnd() < 0.3) { s.disabled = { k: x.k, turns: 4 }; say(log, `${f.b.name}: CURSED BODY bloqueia ${x.name}.`); }
    if (f.hp > 0) {
        if (type === "DARK" && A(f, "JUSTIFIED")) boost(f, ATK, 1, false, log, G);
        if (["BUG", "GHOST", "DARK"].includes(type) && A(f, "RATTLED")) boost(f, SPE, 1, false, log, G);
        if (x.phys && A(f, "WEAK_ARMOR")) { boost(f, DEF, -1, false, log, G); boost(f, SPE, 2, false, log, G); }
    }
    // efeitos secundários
    if (f.hp > 0 && !A(s, "SHEER_FORCE") && !D(s, f, "SHIELD_DUST")) {
        const extra = x.extra.map(([w, c]) => [w, A(s, "SERENE_GRACE") ? Math.min(1, c * 2) : c]);
        if (A(s, "STENCH") && !extra.some(([w]) => w === "flinch")) extra.push(["flinch", 0.1]);
        if (M2(s, "IGGLYBUFF")) extra.push(["slp", 0.1]);
        if (M2(s, "SEEDOT") && !s.acted) extra.push(["flinch", 1]);
        for (const [what, chance] of extra) if (rnd() < chance && (what !== "flinch" || first)) afflict(f, what, rnd, s, log);
    }
    };
    go();
    remember();
}

function berry(s, log) {
    if (s.item === "sitrusberry" && s.hp > 0 && s.hp * 2 <= s.stats[HP]) {
        const h = Math.floor(s.stats[HP] / 4);
        s.hp += h; s.item = "";
        say(log, `${s.b.name} come a SITRUS BERRY e recupera ${h}.`);
    }
}

function endOfTurn(G, s, f, log, rnd) {
    if (s.hp <= 0) return;
    s.turns++;
    for (const c of codes(s.b)) { if (c === "h16" || c === "h8") mend(s, s.stats[HP] / +c.slice(1), log); if (c === "cu") s.status = ""; }
    {
        const g = s.b.sig, W = weather(s), M = s.stats[HP];
        const most = ["DRATINI", "KIRLIA", "MEDITITE"].includes(g) ? 2 : 3;
        for (const [, , v] of fxOf(s, "HEALS")) mend(s, M / v, log);
        for (const [, i, v] of fxOf(s, "GROWS")) if (s.turns % v === 0 && s.turns / v <= most) boost(s, FXSTAT[i], 1, false, log, G);
        if ((g === "ELEKID" && s.turns % 2 === 0 && s.turns <= 4) || (g === "SHELGON" && s.turns % 3 === 0 && s.turns <= 9)) boost(s, better(s), 1, false, log, G);
        if (g === "CACNEA") mend(s, M / (W === "sand" ? 8 : 16), log);
        if (g === "HIPPOPOTAS" && W === "sand") mend(s, M / 16, log);
        if (g === "SILCOON" && s.turns % 2 === 0 && s.turns <= 6) boost(s, SPD, 1, false, log, G);
        if ((g === "SNOVER" && icy(W)) || (g === "PHIONE" && W === "rain")) mend(s, M / 8, log);
        if (s.root) mend(s, M / s.root, log);
        if (g === "PARAS" && f.hp > 0 && !A(f, "MAGIC_GUARD")) { const d = Math.min(f.hp, Math.floor(f.stats[HP] / 16)); f.hp -= d; mend(s, d, log); }
        if (s.wrap) { if (!A(s, "MAGIC_GUARD")) s.hp = Math.max(0, s.hp - Math.floor(M / s.wrap.n)); if (--s.wrap.turns <= 0) s.wrap = null; if (s.hp <= 0) return; }
    }
    if (s.b.sig === "DRIFLOON" && s.grip) { s.grip--; if (f.hp > 0) sting(f, 16, log); }
    if (s.pain) { s.pain = false; s.hp = 0; say(log, `${s.b.name} sente a dor e cai (MASTERY).`); return; }
    if (s.reborn === 1) { s.reborn = 2; mend(s, s.stats[HP] / 2, log); }
    if (["CRESSELIA", "SHAYMIN"].includes(s.b.sig) || (s.b.sig === "KYOGRE" && weather(s) === "rain")) mend(s, s.stats[HP] / 16, log);
    if (s.b.second) {
        const up = (i) => boost(s, i, 1, false, log, G);
        if (M2(s, "BULBASAUR") || (M2(s, "WEEDLE") && f.hp > 0 && (f.status === "psn" || f.status === "tox"))) mend(s, s.stats[HP] / 16, log);
        if (M2(s, "MACHOP") && s.turns <= 2) { up(ATK); up(DEF); }
        if (M2(s, "MAGNEMITE") && s.turns === 1) up(SPA);
        if (M2(s, "BUDEW") && s.turns === 1) { up(SPA); up(SPD); }
    }
    if (M2(f, "TRAPINCH") && f.hp > 0) { sting(s, 16, log); if (s.hp <= 0) return; }
    if (s.taunt) s.taunt--;
    if (s.encore && --s.encore.turns === 0) s.encore = null;
    if (s.drowsy && --s.drowsy === 0 && canAfflict(s, "slp")) { afflict(s, "slp", rnd, null, log); say(log, `${s.b.name} adormece.`); }
    if (s.disabled && --s.disabled.turns === 0) s.disabled = null;
    const max = s.stats[HP], w = weather(s), guard = A(s, "MAGIC_GUARD");
    const heal = (n, why) => { const h = Math.min(max - s.hp, Math.floor(max / n)); if (h > 0) { s.hp += h; say(log, `${s.b.name} recupera ${h} (${why}).`); } };
    let lost = 0;
    if (w === "sand" && !["ROCK", "GROUND", "STEEL"].some((t) => s.t.includes(t)) && !["SAND_VEIL", "SAND_RUSH", "SAND_FORCE", "OVERCOAT"].some((a) => A(s, a))) lost += Math.floor(max / 16);
    if (w === "rain" && A(s, "RAIN_DISH")) heal(16, "RAIN DISH");
    if (w === "hail" && !s.t.includes("ICE") && !["SNOW_CLOAK", "ICE_BODY", "OVERCOAT"].some((a) => A(s, a))) lost += Math.floor(max / 16);
    if (icy(w) && A(s, "ICE_BODY")) heal(16, "ICE BODY");
    if (w === "rain" && A(s, "DRY_SKIN")) heal(8, "DRY SKIN");
    if (w === "sun" && (A(s, "DRY_SKIN") || A(s, "SOLAR_POWER"))) lost += Math.floor(max / 8);
    if (s.status && ((w === "rain" && A(s, "HYDRATION")) || (A(s, "SHED_SKIN") && rnd() < 0.3))) { s.status = ""; say(log, `${s.b.name} se cura (${abName(G, s.ab)}).`); }
    if ((s.status === "psn" || s.status === "tox") && A(s, "POISON_HEAL")) heal(8, "POISON HEAL");
    else {
        if (s.status === "brn") lost += Math.floor(max / 16);
        if (s.status === "psn") lost += Math.floor(max / 8);
        if (s.status === "tox") lost += Math.floor((max * s.count++) / 16);
    }
    if (s.seed) { const d = Math.floor(max / s.seed); if (!guard) { lost += d; if (f.hp > 0) f.hp = Math.min(f.stats[HP], f.hp + d); } }
    if (s.item === "leftovers" || (s.item === "blacksludge" && s.t.includes("POISON"))) heal(16, s.item === "leftovers" ? "LEFTOVERS" : "BLACK SLUDGE");
    else if (s.item === "blacksludge") lost += Math.floor(max / 8);
    if (guard) lost = 0;
    if (lost) { s.hp = Math.max(0, s.hp - lost); say(log, `${s.b.name} perde ${lost} (${pct(s)}%).`); }
    berry(s, log);
    if (s.hp <= 0) return;
    if (f.hp > 0 && f.status === "slp" && A(s, "BAD_DREAMS") && !A(f, "MAGIC_GUARD")) { const d = Math.floor(f.stats[HP] / 8); f.hp = Math.max(0, f.hp - d); say(log, `${f.b.name} perde ${d} com BAD DREAMS.`); }
    if (A(s, "SPEED_BOOST")) boost(s, SPE, 1, false, null, G);
    if (A(s, "MOODY")) {
        const up = [ATK, DEF, SPE, SPA, SPD].filter((i) => s.stage[i] < 6), down = [ATK, DEF, SPE, SPA, SPD].filter((i) => s.stage[i] > -6);
        const u = up[Math.floor(rnd() * up.length)];
        if (u !== undefined) s.stage[u] = Math.min(6, s.stage[u] + 2);
        const rest = down.filter((i) => i !== u), d = rest[Math.floor(rnd() * rest.length)];
        if (d !== undefined) s.stage[d] = Math.max(-6, s.stage[d] - 1);
    }
}

// (EEVEE: o tipo que menos apanha dos tipos do outro, e o golpe dele no lugar do último)
const EEVEELUTIONS = [["FIRE", "MOVE_FLAME_WHEEL"], ["ELECTRIC", "MOVE_THUNDER_FANG"], ["WATER", "MOVE_WATERFALL"], ["PSYCHIC", "MOVE_ZEN_HEADBUTT"], ["DARK", "MOVE_CRUNCH"], ["GRASS", "MOVE_SEED_BOMB"], ["ICE", "MOVE_ICE_FANG"]];

// Quem entra primeiro em campo: NEUTRALIZING GAS, IMPOSTER, TRACE, INTIMIDATE, DOWNLOAD e o clima
function start(G, sides, log, rnd) {
    const ctx = sides[0].ctx;
    ctx.gas = sides.some((s) => s.ab === "ABILITY_NEUTRALIZING_GAS");
    if (ctx.gas) say(log, "NEUTRALIZING GAS: nenhuma habilidade funciona.");
    for (const [s, f] of [[sides[0], sides[1]], [sides[1], sides[0]]]) {
        if (A(s, "IMPOSTER")) {
            s.ab = f.ab; s.t = [...f.t]; s.stats = [s.stats[HP], ...f.stats.slice(1)]; s.stage = [...f.stage];
            s.b = { ...f.b, name: s.b.name, stats: s.stats };
            s.copied = true;
            say(log, `${s.b.name} se transforma em ${f.b.name} (IMPOSTER).`);
        }
    }
    for (const [s, f] of [[sides[0], sides[1]], [sides[1], sides[0]]]) {
        if (A(s, "TRACE") && !NO_TRACE.has(f.ab)) { s.ab = f.ab; say(log, `${s.b.name} copia ${abName(G, f.ab)} (TRACE).`); }
    }
    const bySpeed = [...sides].sort((a, b) => statOf(b, SPE) - statOf(a, SPE));
    for (const s of bySpeed) {
        const f = sides[0] === s ? sides[1] : sides[0];
        if (A(s, "INTIMIDATE")) {
            if (["INNER_FOCUS", "SCRAPPY", "OWN_TEMPO", "OBLIVIOUS"].some((a) => A(f, a))) say(log, `${f.b.name} ignora o INTIMIDATE.`);
            else { say(log, `${s.b.name}: INTIMIDATE baixa o ataque de ${f.b.name}.`); boost(f, ATK, -1, true, log, G); }
            if (A(f, "RATTLED")) boost(f, SPE, 1, false, log, G);
        }
        if (A(s, "DOWNLOAD")) { const i = statOf(f, DEF) < statOf(f, SPD) ? ATK : SPA; boost(s, i, 1, false, log, G); say(log, `${s.b.name}: DOWNLOAD sobe o ${i === ATK ? "ataque" : "ataque especial"}.`); }
        if (A(s, "SLOW_START")) say(log, `${s.b.name} começa devagar (SLOW START).`);
        if (A(s, "PRESSURE")) say(log, `${s.b.name} exerce PRESSURE.`);
    }
    // (o mais lento põe o clima por último e fica valendo)
    for (const s of bySpeed) {
        const w = A(s, "DRIZZLE") || A(s, "PRIMORDIAL_SEA") ? "rain" : A(s, "DROUGHT") || A(s, "DESOLATE_LAND") ? "sun" : A(s, "SAND_STREAM") ? "sand" : A(s, "SNOW_WARNING") ? "snow" : "";
        if (w) { ctx.weather = w; ctx.wturns = /PRIMORDIAL|DESOLATE/.test(s.ab) ? 99 : 5; say(log, `${s.b.name} traz ${WEATHER_NAMES[w]} (${abName(G, s.ab)}).`); }
    }
    ctx.calm = sides.some((s) => A(s, "AIR_LOCK") || A(s, "CLOUD_NINE"));
}

// (play: os golpes de quem joga o lado A, um por turno em que ele escolhe. Quando acabam, a luta para e devolve as opções:
// refazer com a mesma semente e um golpe a mais continua de onde estava)
export function battle(G, A_, B_, rnd, log = null, play = null) {
    const ctx = { weather: "", wturns: 0, gas: false, calm: false };
    const sides = [side(A_, ctx), side(B_, ctx)];
    start(G, sides, log, rnd);
    sides.forEach((s, i) => {
        const f = sides[1 - i], g = s.b.sig, I = { ATK, DEF, SPE, SPA, SPD };
        for (const c of codes(s.b)) if (/^f:[A-Z]+-1,/.test(c)) lowerBoth(f, c.slice(2).split(",").map((p) => I[p.slice(0, 3)]), log, G);
        else if (/^[ef]:/.test(c)) for (const p of c.slice(2).split(",")) {
            const k = p.slice(0, 3), n = parseInt(p.slice(3));
            if (k in I) { if (c[0] === "e") boost(s, I[k], n, false, log, G); else boost(f, I[k], n, true, log, G); }
            else if (c[0] === "e") f.acc = Math.min(6, f.acc + 1);
            else { f.acc = Math.min(6, f.acc + 1); if (A(f, "DEFIANT") || f.b.sig === "GROWLITHE") boost(f, ATK, A(f, "DEFIANT") ? 2 : 1, false, log, G); if (A(f, "COMPETITIVE")) boost(f, SPA, 2, false, log, G); }
        }
        for (const [, i] of fxOf(s, "COMES_UP")) boost(s, FXSTAT[i], 1, false, log, G);
        lowerBoth(f, fxOf(s, "COMES_LOWERS").map(([, i]) => FXSTAT[i]), log, G);
        if (g === "STARLY" && !A(f, "OBLIVIOUS")) { f.taunt = 2; say(log, `${s.b.name} irrita ${f.b.name}, que só pode atacar por 2 turnos (MASTERY).`); }
        if (g === "GIBLE") { ctx.weather = "sand"; ctx.wturns = 5; say(log, `${s.b.name} levanta uma tempestade de areia (MASTERY).`); }
        if (g === "NINCADA") s.sub = Math.floor(s.stats[HP] / 4);
        if (g === "EEVEE") {
            const [type, move] = EEVEELUTIONS.reduce((a, b) => (f.t.reduce((m, o) => m * effect(o, [b[0]]), 1) < f.t.reduce((m, o) => m * effect(o, [a[0]]), 1) ? b : a));
            s.t = [type];
            s.b = { ...s.b, moves: s.b.moves.length < 4 ? [...s.b.moves, move] : [...s.b.moves.slice(0, 3), move] };
            say(log, `${s.b.name} vira do tipo ${type} e aprende ${G.E.moves[move].name} (MASTERY).`);
        }
        if (g === "AZELF") { s.stage[ATK]++; s.stage[SPA]++; }
        if (g === "MESPRIT") lowerBoth(f, [ATK, SPA], log, G);
        if (g === "GLOOM") lowerBoth(f, [ATK, SPA], log, G);
        if (g === "NIDORINA" && statOf(f, SPE) < statOf(s, SPE) && !f.t.includes("FLYING") && !A(f, "LEVITATE") && canAfflict(f, "psn", s)) { afflict(f, "psn", rnd, s, log); say(log, `${f.b.name} pisa nos TOXIC SPIKES e é envenenado (MASTERY).`); }
        if (g === "MEW") { const k = [ATK, DEF, SPA, SPD, SPE].reduce((a, b) => (s.stats[b] > s.stats[a] ? b : a)); s.stage[k]++; }
        if (g === "DEOXYS") { if (s.stats[SPE] > f.stats[SPE]) { s.stage[ATK]++; s.stage[SPA]++; } else { s.stage[DEF]++; s.stage[SPD]++; } }
        if (g === "REGIGIGAS") s.ab = "";
        if (g === "ARTICUNO") { ctx.weather = "hail"; ctx.wturns = 8; }
    });
    sides.forEach((s, i) => { if (M2(s, "CHIKORITA")) boost(sides[1 - i], SPA, -1, true, log, G); if (M2(s, "DUSKULL")) boost(sides[1 - i], SPE, -1, true, log, G); });
    sides.forEach(forecast);
    const fx = sides.map((s) => s.b.moves.map((k) => facts(G, s.b, k)));
    let asked = 0;
    const snapshot = (s) => ({ hp: s.hp, max: s.stats[HP], status: s.status, stage: [...s.stage], seed: !!s.seed, conf: !!s.conf, sub: !!s.sub });
    for (let turn = 1; turn <= 50; turn++) {
        let mine = null;
        if (play) {
            const s = sides[0], f = sides[1];
            const forced = s.charge || s.thrash || s.encore || s.rest || (A(s, "TRUANT") && s.loaf);
            const can = forced ? [] : fx[0].filter((x) => !(s.disabled && s.disabled.k === x.k) && !(s.choice && s.choice !== x.k) && !(x.status && (s.taunt || s.item === "assaultvest")));
            if (can.length) {
                const k = play[asked++];
                if (!k) return { pending: true, turn, sides: sides.map(snapshot), options: fx[0].map((x) => ({ k: x.k, ok: can.includes(x), share: x.status ? 0 : calc(s, f, x, { crit: false, roll: 0.925, second: false }).dmg / f.stats[HP] })) };
                mine = can.find((x) => x.k === k) || can[0];
            }
        }
        say(log, `— Turno ${turn}`);
        const picks = [0, 1].map((i) => {
            const s = sides[i];
            if (i === 0 && mine) return mine;
            if (s.charge) return fx[i].find((x) => x.k === s.charge);
            if (s.thrash) return fx[i].find((x) => x.k === s.thrash.k);
            if (s.encore) return fx[i].find((x) => x.k === s.encore.k) || STRUGGLE;
            return choose(s, sides[1 - i], fx[i], fx[1 - i]) || STRUGGLE;
        });
        const prio = picks.map((x, i) => x.prio + (!x.status && ((M2(sides[i], "SEEDOT") && !sides[i].acted) || (sides[i].b.sig === "SPEAROW" && !sides[i].acted)
            || (sides[i].b.sig === "DIGLETT" && !sides[i].once1 && typeOf(sides[i], x) === "GROUND") || (sides[i].b.sig === "MONFERNO" && sides[i].ready && typeOf(sides[i], x) === "FIRE")
            || (sides[i].hp >= sides[i].stats[HP] && ((sides[i].b.sig === "PIDGEY" && x.type === "FLYING") || (sides[i].b.sig === "BELLSPROUT" && x.type === "GRASS")))) ? 1 : 0) + (x.status && A(sides[i], "PRANKSTER") ? 1 : 0));
        const speed = sides.map((s) => (A(s, "STALL") ? -1 : statOf(s, SPE)));
        const order = prio[0] !== prio[1] ? (prio[0] > prio[1] ? [0, 1] : [1, 0])
            : speed[0] !== speed[1] ? (speed[0] > speed[1] ? [0, 1] : [1, 0]) : rnd() < 0.5 ? [0, 1] : [1, 0];
        for (let n = 0; n < 2; n++) {
            const i = order[n], s = sides[i], f = sides[1 - i];
            if (s.hp <= 0 || f.hp <= 0) break;
            act(G, s, f, picks[i], rnd, n === 0, log);
            s.first = false;
        }
        sides.forEach((s) => { s.flinch = false; s.protecting = false; s.hurt = false; });
        for (const i of order) endOfTurn(G, sides[i], sides[1 - i], log, rnd);
        if (ctx.weather && --ctx.wturns === 0) { say(log, `Acaba a ${WEATHER_NAMES[ctx.weather]}.`); ctx.weather = ""; }
        sides.forEach(forecast);
        if (sides[0].hp <= 0 || sides[1].hp <= 0) {
            const won = sides[1].hp <= 0 && sides[0].hp > 0 ? 0 : sides[0].hp <= 0 && sides[1].hp > 0 ? 1 : -1;
            say(log, won === -1 ? "Os dois caem." : `${[A_, B_][won].name} vence.`);
            return play ? { won, turns: turn, hp: sides.map((s) => s.hp / s.stats[HP]), sides: sides.map(snapshot) } : { won, turns: turn, hp: sides.map((s) => s.hp / s.stats[HP]) };
        }
    }
    say(log, "50 turnos: ninguém caiu.");
    return play ? { won: -1, turns: 50, hp: sides.map((s) => s.hp / s.stats[HP]), sides: sides.map(snapshot) } : { won: -1, turns: 50, hp: sides.map((s) => s.hp / s.stats[HP]) };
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
export function trial(G, A_, B_, runs = 300) {
    const r = rng(12345);
    let wins = 0, draws = 0, turns = 0, left = 0;
    for (let i = 0; i < runs; i++) {
        const res = battle(G, A_, B_, r);
        if (res.won === 0) { wins++; left += res.hp[0]; }
        if (res.won === -1) draws++;
        turns += res.turns;
    }
    const log = [];
    battle(G, A_, B_, rng(7), log);
    return { win: wins / runs, draw: draws / runs, turns: turns / runs, left: wins ? left / wins : 0, log };
}

export function SIGOF(G, state) { return (masteries(G, state).find((x) => x.kind === "UNIQUE" && !x.arg.endsWith("_2")) || {}).arg || ""; }
