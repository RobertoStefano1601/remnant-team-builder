// As regras da árvore, portadas de src/remnant_tree.c do Pokémon Remnant (mesma conta inteira do jogo).
// Os dados: data/engine.json (gerado por tools/generate.py) e data/arvores.xlsx (a planilha das árvores).

export const KINDS = ["ROOT", "ATTACK", "DEFENSE", "SUPPORT", "SWAP", "MASTERY", "ROLE", "EVOLVE",
    "HP", "REFLEX", "DEF", "ATK", "SPD", "TANK", "ASSASSIN"];
const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
export const STATS = ["HP", "ATTACK", "DEFENSE", "SPEED", "SP. ATK", "SP. DEF"];
const HP = 0, ATK = 1, DEF = 2, SPE = 3, SPA = 4, SPD = 5;
export const PATHS = ["ATTACK", "DEFENSE", "SUPPORT"];
export const NODES = 32;

export const NATURES = ["Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish", "Lax",
    "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet", "Bashful", "Rash",
    "Calm", "Gentle", "Sassy", "Careful", "Quirky"];
const NATURE_ORDER = [ATK, DEF, SPE, SPA, SPD];

export const ROLES = [
    null,
    { key: "SLAYER", node: K.ATTACK, percent: [5, 15, 0, 0, -10], text: "Maior ataque +15%, HP +5%, SPEED -10%. Bate 20% mais forte em quem está com a vida cheia." },
    { key: "WALL", node: K.DEFENSE, percent: [20, -10, 25, 5, 0], text: "HP +20%, defesas +25% e +5%, ataques -10%. Leva 25% menos de golpe super efetivo." },
    { key: "RACER", node: K.SUPPORT, percent: [15, -5, -10, -10, 20], text: "SPEED +20%, HP +15%, ataques -5%, defesas -10%. Bate 20% mais forte quando age primeiro." },
    { key: "TANK", node: K.TANK, percent: [25, 5, 10, 0, -15], text: "HP +25%, defesa +10%, ataque +5%, SPEED -15%. Leva 25% menos dano abaixo de metade da vida." },
    { key: "SUPPORT", node: K.SUPPORT, percent: [30, -25, 15, 5, 0], text: "HP +30%, defesas +15% e +5%, ataques -25%. Os golpes de status saem primeiro." },
    { key: "ASSASSIN", node: K.ASSASSIN, percent: [5, 10, -10, -10, 5], text: "Ataque +10%, SPEED +5%, HP +5%, defesas -10%. Acerta crítico com mais frequência." },
];

const SWAP_PAIRS = [[0, 0], [HP, ATK], [HP, DEF], [HP, SPE], [HP, SPA], [HP, SPD], [ATK, DEF], [ATK, SPE], [ATK, SPA], [ATK, SPD],
    [DEF, SPE], [DEF, SPA], [DEF, SPD], [SPE, SPA], [SPE, SPD], [SPA, SPD]];

const MASTERY_ARG = {
    NO_CHARGE: "move", NO_RECHARGE: "move", PRIORITY: "move", FIVE_HITS: "move", STAB: "type", DOUBLE_EFFECT: "move",
    ACCURACY: "move", POWER: "move", FIRST_CRIT: "", WEATHER_DAMAGE: "weather", KO_HEAL: "", IMMUNE: "status", CRIT: "move",
    EFFECT: "move", MORE_PP: "", START_ACCURACY: "", START_EVASION: "", RESIST: "type", BERRY: "",
    UNIQUE: "unique",       // (a form's own: engine.json unique, from tools/unique.py)
};
const WEATHERS = { SUN: "sol", RAIN: "chuva", SAND: "tempestade de areia", HAIL: "granizo" };
const STATUSES = { SLEEP: "posto para dormir", BURN: "queimado", PARALYSIS: "paralisado", POISON: "envenenado", FREEZE: "congelado", CONFUSION: "confuso" };

const ONE = 256, TREE_GROWTH = 36, STAY_GROWS = 30, STAY_GROWS_2 = 10;
const CHOICE_HP = 6, CHOICE_STAT = 4, CHOICE_ATTACK = 3, CHOICE_OTHER = 2, OWN_OTHER = 6, CHOICE_BESIDE = 2;
const WORTH_FOOT = 40, WORTH_TOP = 160, WORTH_START = 76;
const NODE_STATS = { [K.ROOT]: [2, 0, 0, 0], [K.TANK]: [5, 1, 1, -2], [K.ASSASSIN]: [3, 3, -2, 4] };
const OWN_TANK = [6, 1, 3, -2], OWN_ASSASSIN = [4, 6, -2, 5];
// Os nós pequenos do caminho da própria linha (OwnChoice no jogo): o que ganha o status escolhido, o que ganha o HP
// quando é ele o escolhido, o HP que vem junto de qualquer outro e a SPEED que vem com ele
const OWN_CHOICE = {
    DEFENSE: { [K.DEF]: [7, CHOICE_HP, 4, 0] },
    ATTACK: { [K.ATK]: [6, CHOICE_HP, 3, 2], [K.REFLEX]: [5, CHOICE_HP, CHOICE_BESIDE, 0] },
    SUPPORT: { [K.SPD]: [4, 9, 6, 0], [K.REFLEX]: [5, CHOICE_HP, 4, 0] },
};
const NO_FORM = 3;

const bit = (n) => (1 << n) >>> 0;
const has = (mask, n) => ((mask >>> n) & 1) === 1;
const popcount = (m) => { let c = 0; for (m >>>= 0; m; m &= m - 1) c++; return c; };
const div = (a, b) => Math.trunc(a / b);

// ---------------------------------------------------------------- os dados

export class Game {
    constructor(engine, rows) {
        this.E = engine;
        this.R = engine.rules;
        this.byName = {};
        for (const [k, m] of Object.entries(engine.moves)) this.byName[m.name.toLowerCase()] = k;
        this.problems = [];
        const sheet = {};
        for (const r of rows) if (r.LINE) sheet[r.LINE.trim()] = r;
        this.trees = engine.lines.map((line, i) => this.makeTree(line, sheet[line.key], i));
    }

    moves(text, where) {
        const out = [];
        for (let name of String(text || "").split(/[,;]/)) {
            name = name.trim();
            if (!name || name === "-") continue;
            const k = this.byName[name.toLowerCase()];
            if (!k) this.problems.push(`${where}: golpe "${name}" não existe`);
            else out.push(k);
        }
        return out;
    }

    mastery(text, where) {
        text = String(text || "").trim();
        if (!text) return { kind: "", arg: "" };
        const sp = text.indexOf(" ");
        const kind = sp < 0 ? text : text.slice(0, sp), arg = sp < 0 ? "" : text.slice(sp + 1).trim();
        if (!(kind in MASTERY_ARG)) { this.problems.push(`${where}: maestria "${kind}" não existe`); return { kind: "", arg: "" }; }
        let value = arg;
        if (MASTERY_ARG[kind] === "move") {
            value = this.byName[arg.toLowerCase()] || "MOVE_" + arg.toUpperCase().replace(/[ -]/g, "_");
            if (!this.E.moves[value]) this.problems.push(`${where}: golpe "${arg}" da maestria não existe`);
        }
        if (MASTERY_ARG[kind] === "unique" && !this.E.unique?.[arg]) this.problems.push(`${where}: maestria única "${arg}" não existe`);
        return { kind, arg: value };
    }

    makeTree(line, row, index) {
        const sizes = line.shape.split("/").map(Number);
        const layout = this.E.layouts[line.shape];
        const tree = { index, key: line.key, line: line.line, doors: line.doors, undecided: line.undecided, layout, sizes,
            path: "ATTACK", root: [], gains: [[], []], mastery: [{}, {}, {}], packs: [], extra: [] };
        if (!row) { this.problems.push(`${line.key}: não está na planilha`); row = {}; }
        const path = String(row.PATH || "").trim().toUpperCase();
        tree.path = PATHS.includes(path) ? path : "ATTACK";
        tree.root = this.moves(row.ROOT, line.key).slice(0, 2);
        tree.gains = [0, 1].map((n) => (n < line.line.length - 1 ? this.moves(row["EVOLUTION " + (n + 1)], line.key) : []));
        tree.mastery = ["MASTERY 1", "MASTERY MIDDLE", "MASTERY 2"].map((c) => this.mastery(row[c], line.key));
        for (let form = 0; form < line.line.length; form++) {
            const got = [];
            for (const p of PATHS) {
                for (let t = 0; t < 3; t++) {
                    const floor = groupFloor(sizes, t);
                    const col = `${p} ${t + 1}` + (floor === form ? "" : ` (STAYED ${form + 1})`);
                    got.push(floor < form ? [] : this.moves(row[col], line.key));
                }
            }
            tree.packs.push(got);
        }
        const names = String(row["STAT NODES"] || "").split(",").map((s) => s.trim());
        const beside = layout.nodes.filter((n) => K[n.kind] >= K.HP).length;
        tree.extra = [];
        for (let i = 0; i < beside; i++) {
            const n = names[i] || "";
            tree.extra.push(n && n !== "-" ? (this.moves(n, line.key)[0] || null) : null);
        }
        return tree;
    }

    species(k) { return this.E.species[k]; }
    treeOf(species) { return this.trees[this.E.species[species].tree]; }
    stageOf(species) { return this.E.species[species].stage; }
    moveInfo(k) { return this.E.moves[k]; }

    // ------------------------------------------------------------ o estado de um Pokémon

    // (TreeStart: as evoluções com que ele chega já estão abertas, pagas como as de todo mundo)
    start(species) {
        const layout = this.treeOf(species).layout;
        let nodes = 1;
        for (let i = 0; i < this.stageOf(species); i++) nodes |= bit(findNode(layout, K.EVOLVE, i));
        return { species, nodes: nodes >>> 0, choices: 0, swaps: 0, role: 0, lean: 0, special: 0, picked: 0, guard: 0, power: 0 };
    }

    // (leader 9 = ELITE4: quem chega na Elite Four tem as 8 insígnias; o topo das árvores continua fechado, só abre com a Liga vencida)
    // Líder do ginásio N: 1 ponto a mais do que quem chega (N-1 insígnias) sem grind
    // (os pontos das insígnias, sem os das lutas)
    leaderPoints(leader) {
        const b = leader - 1;
        return Math.min(this.R.base[b], this.R.cap[b]) + 1;
    }
    total(settings) {
        if (settings.leader) return this.leaderPoints(settings.leader);
        const b = settings.league ? 8 : settings.badges;
        const total = this.R.base[b] + Math.min(settings.steps, this.R.maxSteps);
        return settings.league ? Math.min(total + this.R.league, this.R.leagueCap) : Math.min(total, this.R.cap[b]);
    }
    spent(state) { return popcount(state.nodes & ~1); }
    points(state, settings) { return Math.max(0, this.total(settings) - this.spent(state)); }
    // (o líder sobe a árvore até a insígnia dele: o 7 abre o que pede 7)
    badges(settings) { return settings.leader ? Math.min(settings.leader, 8) : settings.league ? 8 : settings.badges; }

    isTop(layout, node) { return node.y <= layout.nodes[NODES - 2].y; }

    nodeBadges(tree, node) {
        const k = K[node.kind];
        if (isMove(k)) {
            if (node.tier === 1 && tree.layout.floors === 3) return Math.min(this.R.tierBadges[1], tree.doors[1]);
            return this.R.tierBadges[node.tier];
        }
        if (k === K.MASTERY && tree.layout.floors > 1) return tree.doors[Math.min(node.tier, 1)];
        if (k === K.ROLE && node.tier === 0) return this.R.roleBadges;
        return 0;
    }

    isShut(layout, nodes, id) {
        const node = layout.nodes[id];
        if (has(nodes, id) || layout.floors === 1) return false;
        if (node.kind !== "EVOLVE" && node.kind !== "MASTERY") return false;
        if (node.kind === "MASTERY" && node.tier === 2) return hasNode(layout, nodes, K.EVOLVE, 0);
        return hasNode(layout, nodes, K.MASTERY, 0) || hasNode(layout, nodes, node.kind === "EVOLVE" ? K.MASTERY : K.EVOLVE, node.tier);
    }

    isNear(state, node) { return node.any.length === 0 || node.any.some((i) => has(state.nodes, i)); }

    // As trilhas passam pela porta, não por dentro dela: o que está acima pede a porta, a evolução ou uma maestria
    // (FloorIsOpen no jogo). A porta fica no andar a que ela leva
    floorIsOpen(layout, nodes, node) {
        const floor = node.floor - (isDoor(node) && node.floor ? 1 : 0);
        return floor === 0 || layout.nodes.some((n, i) => has(nodes, i) && n.floor === floor && isDoor(n));
    }

    targets(species, gender) {
        return this.E.evolutions.filter((e) => e.from === species && (e.gender === null || gender === undefined || e.gender === gender));
    }

    readyTargets(state, settings, gender) {
        return this.targets(state.species, gender).filter((t) => this.badges(settings) >= t.badges);
    }

    // (tudo, menos os pontos para pagar)
    isReachable(state, settings, id, gender) {
        const tree = this.treeOf(state.species), layout = tree.layout, node = layout.nodes[id];
        if (has(state.nodes, id) || this.isShut(layout, state.nodes, id) || !this.isNear(state, node)
            || !this.floorIsOpen(layout, state.nodes, node) || this.badges(settings) < this.nodeBadges(tree, node) || (this.isTop(layout, node) && !(settings.league && !settings.leader)))
            return false;
        if (node.kind === "EVOLVE") return this.readyTargets(state, settings, gender).length > 0;
        if (node.kind === "ROLE") return state.role !== 0 || bestRole(layout, state.nodes) !== 0;
        return true;
    }

    // O que um nó fechado espera
    needs(state, settings, id, gender) {
        const tree = this.treeOf(state.species), layout = tree.layout, node = layout.nodes[id];
        if (this.isShut(layout, state.nodes, id)) return "Fechado para sempre";
        if (this.isTop(layout, node) && !(settings.league && !settings.leader)) return "Pede a LIGA vencida";
        if (node.kind === "EVOLVE" && node.tier === this.stageOf(state.species)) {
            const ts = this.targets(state.species, gender);
            if (ts.length && !ts.some((t) => this.badges(settings) >= t.badges)) {
                const b = Math.min(...ts.map((t) => t.badges));
                return `Pede ${b} insígnia${b === 1 ? "" : "s"}`;
            }
            if (!ts.length) return "Sem evolução possível";
        }
        const b = this.nodeBadges(tree, node);
        if (this.badges(settings) < b) return `Pede ${b} insígnia${b === 1 ? "" : "s"}`;
        if (node.kind === "ROLE" && state.role === 0 && bestRole(layout, state.nodes) === 0) return "Pede um nó de um caminho";
        if (!this.floorIsOpen(layout, state.nodes, node)) return this.stayedForm(layout, state.nodes) !== NO_FORM ? "Pede a MAESTRIA abaixo" : "Pede a EVOLUÇÃO abaixo";
        return onBar(node) ? "Pede um nó logo abaixo, em qualquer trilha" : "Pede um nó vizinho aberto";
    }

    stayedForm(layout, nodes) {
        if (layout.floors === 1) return NO_FORM;
        return hasNode(layout, nodes, K.MASTERY, 0) ? 0 : hasNode(layout, nodes, K.MASTERY, 1) ? 1 : NO_FORM;
    }

    nodeMoves(tree, nodes, node) {
        const form = Math.min(node.floor, this.stayedForm(tree.layout, nodes));
        return (tree.packs[form] || [])[(K[node.kind] - K.ATTACK) * 3 + node.tier] || [];
    }

    packIsEmpty(tree, nodes, node) { return isMove(K[node.kind]) && this.nodeMoves(tree, nodes, node).length === 0; }

    nodeExtra(tree, id) {
        const nodes = tree.layout.nodes;
        if (K[nodes[id].kind] < K.HP) return null;
        let n = 0;
        for (let i = 0; i < id; i++) n += K[nodes[i].kind] >= K.HP ? 1 : 0;
        return tree.extra[n] || null;
    }

    // (um nó acima de onde a linha se divide: o que ele ensina ainda não se sabe)
    dependsOnEvolution(state, node) {
        const tree = this.treeOf(state.species);
        return tree.undecided !== 0 && node.floor >= tree.undecided && node.floor > this.stageOf(state.species)
            && this.stayedForm(tree.layout, state.nodes) === NO_FORM;
    }

    // Os golpes que um nó dá
    nodeGives(state, id) {
        const tree = this.treeOf(state.species), node = tree.layout.nodes[id], out = [];
        const add = (m) => { if (m && !out.includes(m)) out.push(m); };
        if (node.kind === "ROOT") tree.root.forEach(add);
        if (isMove(K[node.kind])) this.nodeMoves(tree, state.nodes, node).forEach(add);
        if (node.kind === "EVOLVE") (tree.gains[node.tier] || []).forEach(add);
        if (node.kind === "MASTERY" && MASTERY_ARG[tree.mastery[node.tier]?.kind] === "move") add(tree.mastery[node.tier].arg);
        if (node.kind === "MASTERY" && tree.mastery[node.tier]?.kind === "UNIQUE") (this.E.unique?.[tree.mastery[node.tier].arg]?.gives || []).forEach(add);
        add(this.nodeExtra(tree, id));
        return out;
    }

    treeMoves(state) {
        const out = [];
        for (let i = 0; i < NODES; i++) if (has(state.nodes, i)) for (const m of this.nodeGives(state, i)) if (!out.includes(m)) out.push(m);
        return out;
    }

    masteryText(m) {
        if (!m || !m.kind) return "";
        const mv = (k) => this.E.moves[k]?.name || k;
        const a = m.arg;
        switch (m.kind) {
            case "NO_CHARGE": return `${mv(a)} acerta na hora, sem turno de carga.`;
            case "NO_RECHARGE": return `Não precisa descansar depois de ${mv(a)}.`;
            case "PRIORITY": return `${mv(a)} sai primeiro.`;
            case "FIVE_HITS": return `${mv(a)} sempre acerta 5 vezes.`;
            case "STAB": return `Os golpes ${a} batem o dobro, não uma vez e meia.`;
            case "DOUBLE_EFFECT": return `O efeito extra de ${mv(a)} acontece com o dobro da frequência.`;
            case "ACCURACY": return `${mv(a)} nunca erra.`;
            case "POWER": return `${mv(a)} ganha 30 de força.`;
            case "FIRST_CRIT": return "O primeiro turno na batalha é sempre crítico.";
            case "WEATHER_DAMAGE": return `Os golpes batem o dobro com ${WEATHERS[a] || a}.`;
            case "KO_HEAL": return "Derrubar um inimigo devolve metade da vida.";
            case "IMMUNE": return `Nunca pode ser ${STATUSES[a] || a}.`;
            case "CRIT": return `${mv(a)} acerta crítico com muito mais frequência.`;
            case "EFFECT": return `O efeito extra de ${mv(a)} acontece 20% mais.`;
            case "MORE_PP": return "O primeiro uso de cada golpe na batalha não gasta PP.";
            case "START_ACCURACY": return "Entra na batalha com a precisão aumentada.";
            case "START_EVASION": return "Entra na batalha com a evasão aumentada.";
            case "RESIST": return `Leva metade do dano de golpes ${a}.`;
            case "BERRY": return "A berry que segura cura o dobro.";
            case "UNIQUE": return `Só dela: ${this.E.unique?.[a]?.text || a}`;
        }
        return m.kind;
    }

    // ------------------------------------------------------------ os status (RemnantTree_BaseStats)

    baseStats(state) {
        const sp = this.E.species[state.species];
        const base = sp.stats.slice();
        let total = base.reduce((a, b) => a + b, 0);
        const tree = this.treeOf(state.species), layout = tree.layout;
        total = this.growStayed(tree, layout, state.nodes, sp.stage, total, base);
        // (quanto mais fraca a forma, mais os nós dão: quem fica não ganha deles mais do que a última forma da linha ganharia)
        if (this.stayedForm(layout, state.nodes) !== NO_FORM) total = Math.max(total, this.E.species[tree.line[tree.line.length - 1]].stats.reduce((a, b) => a + b, 0));
        swapStats(base, state.swaps & 0xF);
        swapStats(base, state.swaps >> 4);
        const attack = betterAttack(base, state.lean), strong = betterAttack(base, state.power), weaker = strong === ATK ? SPA : ATK;
        const defense = betterDefense(base, state.guard), other = defense === DEF ? SPD : DEF;
        const quarters = [0, 0, 0, 0, 0, 0];
        for (let i = 0; i < NODES; i++) {
            if (!has(state.nodes, i)) continue;
            const node = layout.nodes[i], k = K[node.kind];
            const worth = nodeWorth(layout, i);
            if (k >= K.HP && k <= K.SPD) {
                const stat = choiceStat(base, k, has(state.choices, i), leanOf(state, i));
                const mine = (OWN_CHOICE[tree.path] || {})[k];
                if (stat === HP) quarters[HP] += (mine ? mine[1] : CHOICE_HP) * worth;
                else quarters[stat] += (mine ? mine[0] : stat === ATK || stat === SPA ? CHOICE_ATTACK : CHOICE_STAT) * worth;
                if (k === K.DEF) quarters[stat === DEF ? SPD : DEF] += (mine ? OWN_OTHER : CHOICE_OTHER) * worth;
                if (stat !== HP && worth > WORTH_START) { quarters[HP] += (mine ? mine[2] : CHOICE_BESIDE) * worth; quarters[SPE] += (mine ? mine[3] : 0) * worth; }
                continue;
            }
            if (this.packIsEmpty(tree, state.nodes, node)) {
                quarters[HP] += CHOICE_BESIDE * worth;
                if (k === K.ATTACK) quarters[attack] += CHOICE_ATTACK * worth;
                else if (k === K.SUPPORT) quarters[SPE] += CHOICE_STAT * worth;
                else { quarters[DEF] += CHOICE_BESIDE * worth; quarters[SPD] += CHOICE_BESIDE * worth; }
                continue;
            }
            const stats = tree.path === "DEFENSE" && k === K.TANK ? OWN_TANK
                : tree.path === "ATTACK" && k === K.ASSASSIN ? OWN_ASSASSIN : (NODE_STATS[k] || [0, 0, 0, 0]);
            quarters[HP] += stats[0] * worth;
            quarters[attack] += stats[1] * worth;
            quarters[DEF] += stats[2] * worth;
            quarters[SPD] += stats[2] * worth;
            quarters[SPE] += stats[3] * worth;
        }
        // (seis nós: eram doze enquanto os pontos iam até 22; com 14 e 16 cada nó vale o dobro)
        const share = div((TREE_GROWTH + Math.max(30, total < 600 ? div((600 - total) * 3, 10) : 0)) * ONE * 2, 9);
        for (let i = 0; i < 6; i++) base[i] = changeStat(base[i], share, quarters[i]);
        const whole = hasNode(layout, state.nodes, K.ROLE, 1) ? 100 : 200;
        const percent = state.role ? ROLES[state.role].percent : [0, 0, 0, 0, 0];
        base[HP] += div(base[HP] * percent[0], whole);
        base[strong] += div(base[strong] * percent[1], whole);
        if (percent[1] < 0) base[weaker] += div(base[weaker] * percent[1], whole);
        base[defense] += div(base[defense] * percent[2], whole);
        base[other] += div(base[other] * percent[3], whole);
        base[SPE] += div(base[SPE] * percent[4], whole);
        return base;
    }

    growStayed(tree, layout, nodes, stage, total, base) {
        if (this.stayedForm(layout, nodes) !== stage) return total;
        let like = stage + 1, percent = STAY_GROWS;
        if (hasNode(layout, nodes, K.MASTERY, 2)) { like = 2; percent = STAY_GROWS_2; }
        const target = tree.line[like];
        if (!target) return total;
        let gain = this.E.species[target].stats.reduce((a, b) => a + b, 0);
        if (gain <= total) return total;
        gain = div((gain - total) * percent, 100);
        let grown = 0;
        for (let i = 0; i < 6; i++) { base[i] += div(base[i] * gain, total); grown += base[i]; }
        return grown;
    }

    // Os status no level 50, IV 31, sem EV (CalculateMonStats)
    stats(state, nature = 0) {
        const base = this.baseStats(state);
        const out = [];
        for (let i = 0; i < 6; i++) {
            if (i === HP) {
                out.push(state.species === "SPECIES_SHEDINJA" ? 1 : div((2 * base[HP] + 31) * 50, 100) + 50 + 10);
                continue;
            }
            let n = div((2 * base[i] + 31) * 50, 100) + 5;
            const up = NATURE_ORDER[div(nature, 5)], down = NATURE_ORDER[nature % 5];
            if (up !== down) { if (i === up) n = div(n * 110, 100); else if (i === down) n = div(n * 90, 100); }
            out.push(n);
        }
        return out;
    }

    // As duas opções de um nó pequeno: qual status cada uma sobe
    choiceStats(state, id) {
        const base = this.baseStats(state);
        const k = K[this.treeOf(state.species).layout.nodes[id].kind];
        return [choiceStat(base, k, false, state.lean), choiceStat(base, k, true, state.lean)];
    }

    // POWER pergunta sempre se sobe ATTACK ou SP. ATK (REFLEX não tem ataque: HP ou SPEED), e VIGOR qual defesa, sejam quais forem os status base (state.special:
    // os que foram para o especial; state.picked: os que alguém escolheu). TANK e ASSASSIN sobem o ataque mais alto
    // na hora em que o nó abre (state.lean: 1 ou 2), e só perguntam no empate. A classe reforça o ataque e a defesa mais altos na hora
    // em que o nó dela abre (state.power e state.guard: 1 ou 2), e só pergunta quando os dois estão iguais (ação: power, guard).
    // Sem escolha (os times de antes de 2026-12-22): cresce o maior, como era
    keep(s, state, id, key, value) {
        const k = K[this.treeOf(state.species).layout.nodes[id].kind];
        if (key === "lean" ? k === K.ATK : k === K.HP) {
            s.picked = ((state.picked || 0) | bit(id)) >>> 0;
            if (value === 2) s.special = ((state.special || 0) | bit(id)) >>> 0;
        }
    }
    // (como a ficha mostra, com a natureza, e sem o que a classe dá)
    higherOnes(state) {
        const now = this.stats({ ...state, role: 0 }, state.nature || 0);
        return { guard: now[SPD] > now[DEF] ? 2 : 1, power: now[SPA] > now[ATK] ? 2 : 1, tie: { guard: now[SPD] === now[DEF], power: now[SPA] === now[ATK] } };
    }
    // O que a classe pergunta: os pares iguais que ela mexe só de um lado
    roleAsks(state, role) {
        const { tie } = this.higherOnes(state), p = ROLES[state.role || role].percent;
        return { power: tie.power && p[1] > 0, guard: tie.guard && p[2] !== p[3] };
    }
    // (com a escolha de quem abriu, que só vale no empate; sem ela, ATTACK e DEFENSE)
    roleTakes(state, action) {
        const { guard, power, tie } = this.higherOnes(state);
        return { guard: tie.guard && action.guard === 2 ? 2 : guard, power: tie.power && action.power === 2 ? 2 : power };
    }
    attackIsToPick(state) { return this.higherOnes(state).tie.power; }
    // (a escolha de quem abriu só vale no empate; sem ela, ATTACK)
    leanTakes(state, action = {}) { const { power, tie } = this.higherOnes(state); return tie.power && action.lean === 2 ? 2 : power; }
    raisesAttack(state, id) {
        const tree = this.treeOf(state.species), node = tree.layout.nodes[id], k = K[node.kind];
        if (k === K.TANK || k === K.ASSASSIN) return true;
        if (k === K.ATTACK) return this.packIsEmpty(tree, state.nodes, node);
        return false;
    }
    // As opções de um nó pequeno: [{choice, lean?, stat}], três nos que sobem um ataque ou, em VIGOR, uma defesa
    choiceOptions(state, id) {
        const [a, b] = this.choiceStats(state, id);
        const out = [{ choice: 0, stat: a }, { choice: 1, stat: b }];
        const k = K[this.treeOf(state.species).layout.nodes[id].kind];
        if (k === K.ATK) out.splice(0, 1, { choice: 0, lean: 1, stat: ATK }, { choice: 0, lean: 2, stat: SPA });
        if (k === K.HP) out.splice(1, 1, { choice: 1, guard: 1, stat: DEF }, { choice: 1, guard: 2, stat: SPD });
        return out;
    }

    swapTaken(state, stat) {
        const a = state.swaps & 0xF, b = state.swaps >> 4;
        return (a && SWAP_PAIRS[a].includes(stat)) || (b && SWAP_PAIRS[b].includes(stat));
    }
    pairOf(a, b) {
        const lo = Math.min(a, b), hi = Math.max(a, b);
        return SWAP_PAIRS.findIndex((p, i) => i > 0 && p[0] === lo && p[1] === hi);
    }
    swapPair(pair) { return SWAP_PAIRS[pair]; }
    readyRoles(state) {
        const layout = this.treeOf(state.species).layout;
        return ROLES.map((r, i) => i).filter((i) => i && roleIsReady(layout, state.nodes, i));
    }
    bestRole(state) { return bestRole(this.treeOf(state.species).layout, state.nodes); }

    // ------------------------------------------------------------ abrir nós

    // Uma ação: {id, lean?, guard?, power?, choice?, pair?, role?, target?}. Devolve o novo estado, ou null se não dá
    apply(state, settings, gender, action) {
        const tree = this.treeOf(state.species), layout = tree.layout, node = layout.nodes[action.id];
        if (!node || !this.isReachable(state, settings, action.id, gender) || this.points(state, settings) < 1) return null;
        const s = { ...state, nodes: (state.nodes | bit(action.id)) >>> 0 };
        const k = K[node.kind];
        if (k >= K.HP && k <= K.SPD) {
            if (k === K.ATK && !action.choice && action.lean) this.keep(s, state, action.id, "lean", action.lean);
            if (k === K.HP && action.choice && action.guard) this.keep(s, state, action.id, "guard", action.guard);
            s.choices = action.choice ? (state.choices | bit(action.id)) >>> 0 : (state.choices & ~bit(action.id)) >>> 0;
        } else if (k === K.SWAP) {
            const pair = action.pair | 0, p = SWAP_PAIRS[pair];
            if (!pair || this.swapTaken(state, p[0]) || this.swapTaken(state, p[1])) return null;
            s.swaps = state.swaps | (pair << (node.tier * 4));
        } else if (k === K.ROLE) {
            if (state.role === 0) {
                if (!action.role || !roleIsReady(layout, state.nodes, action.role)) return null;
                s.role = action.role;
            }
        } else if (k === K.EVOLVE) {
            const t = this.readyTargets(state, settings, gender).find((t) => t.to === action.target);
            if (!t) return null;
            s.species = t.to;
        }
        if (this.raisesAttack(state, action.id)) s.lean = this.leanTakes(state, action);
        if (k === K.ROLE) Object.assign(s, this.roleTakes(state, action));
        return s;
    }

    // Refaz tudo a partir do começo: o que não dá mais (insígnias a menos, um nó tirado) cai fora
    replay(species, settings, gender, history, nature = 0) {
        let state = { ...this.start(species), nature };
        const kept = [], dropped = [];
        for (const a of history) {
            const next = this.apply(state, settings, gender, a);
            if (next) { state = next; kept.push(a); } else dropped.push(a);
        }
        return { state, kept, dropped };
    }
}

// ---------------------------------------------------------------- as contas do jogo

function isMove(k) { return k === K.ATTACK || k === K.DEFENSE || k === K.SUPPORT; }
function isDoor(node) { return node.kind === "EVOLVE" || node.kind === "MASTERY"; }
// (o que é de todas as trilhas: portas, trocas e a classe ficam numa barra que cruza as três)
export function onBar(node) { return node.kind === "EVOLVE" || node.kind === "MASTERY" || node.kind === "SWAP" || node.kind === "ROLE"; }

export function groupFloor(sizes, tier) {
    const last = sizes.length - 1;
    if (tier === 0 || last === 0) return 0;
    if (last === 2) return tier;
    return tier === 1 && sizes[0] >= 13 ? 0 : 1;
}

function findNode(layout, kind, tier) {
    return layout.nodes.findIndex((n) => K[n.kind] === kind && n.tier === tier);
}
function hasNode(layout, nodes, kind, tier) {
    const id = findNode(layout, kind, tier);
    return id >= 0 && has(nodes, id);
}

function statYield(stat) { return stat < 125 * ONE ? Math.min(div(200 * ONE - stat, 150), ONE) : ONE / 2; }
function growStat(stat, points) {
    stat *= ONE;
    for (; points >= ONE; points -= ONE) stat += statYield(stat);
    stat += div(statYield(stat) * points, ONE);
    return div(stat + ONE / 2, ONE);
}
function changeStat(stat, share, quarters) {
    if (quarters >= 0) return growStat(stat, div(share * quarters, 400));
    const less = div(div(statYield(stat * ONE) * div(share * -quarters, 400), ONE), ONE);
    return Math.max(div(stat, 2), stat - Math.min(stat, less));
}
function nodeWorth(layout, id) {
    const foot = layout.nodes[0].y, top = layout.nodes[NODES - 2].y;
    return WORTH_FOOT + div((foot - layout.nodes[id].y) * (WORTH_TOP - WORTH_FOOT), foot - top);
}
function swapStats(base, pair) {
    if (!pair) return;
    const [a, b] = SWAP_PAIRS[pair];
    const t = base[a];
    base[a] = base[b];
    base[b] = t;
    if (base[a] >= base[b]) base[a] = div(base[a] * 9, 10);
    else base[b] = div(base[b] * 9, 10);
}
// (1 ATTACK, 2 SP. ATK; 0 sem escolha: o maior)
function betterAttack(base, lean) { return lean ? (lean === 2 ? SPA : ATK) : base[SPA] > base[ATK] ? SPA : ATK; }
function betterDefense(base, guard) { return guard ? (guard === 2 ? SPD : DEF) : base[SPD] > base[DEF] ? SPD : DEF; }
function leanOf(state, id) { return has(state.picked || 0, id) ? (has(state.special || 0, id) ? 2 : 1) : 0; }
function choiceStat(base, k, second, lean) {
    switch (k) {
        case K.DEF: return second ? SPD : DEF;
        case K.HP: return second ? betterDefense(base, lean) : HP;
        case K.ATK: return second ? HP : betterAttack(base, lean);
        case K.REFLEX: return second ? SPE : HP;
        default: return second ? HP : SPE;
    }
}
function roleIsReady(layout, nodes, role) {
    for (let t = 0; t < 3; t++) if (hasNode(layout, nodes, ROLES[role].node, t)) return true;
    return false;
}
function bestRole(layout, nodes) {
    const same = { [K.ATK]: K.ATTACK, [K.DEF]: K.DEFENSE, [K.SPD]: K.SUPPORT };
    let best = 0, bestCount = 0;
    for (let role = 1; role < ROLES.length; role++) {
        if (!roleIsReady(layout, nodes, role)) continue;
        let count = 0;
        for (let i = 0; i < NODES; i++) {
            const k = K[layout.nodes[i].kind];
            if (has(nodes, i) && (k === ROLES[role].node || same[k] === ROLES[role].node)) count += k >= K.TANK ? 2 : 1;
        }
        if (count > bestCount) { best = role; bestCount = count; }
    }
    return best;
}

export { has, bit };
