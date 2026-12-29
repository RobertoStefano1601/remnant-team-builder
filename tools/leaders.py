#!/usr/bin/env python3
"""data/leaders.json: os times dos 8 líderes de ginásio, como estão no jogo, para a aba Batalha (js/fight.js).

    python3 tools/leaders.py ../pokemon-remnant

Lê src/data/trainers.party (Pokémon, item, habilidade, natureza e golpes) e sTrainerTrees de src/remnant_tree.c (os nós). Quem
ainda não tem golpes escritos usa os que o jogo dá sozinho, guardados em tools/leaders_default.json (lidos do próprio jogo): se
esse time mudar sem ganhar golpes, o script para e avisa.
"""
import json, os, re, sys

GAME = os.path.abspath(sys.argv[1])
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
E = json.load(open(os.path.join(DATA, "engine.json"), encoding="utf-8"))
ITEMS = json.load(open(os.path.join(DATA, "battle.json"), encoding="utf-8"))["items"]
GYMS = [("ROXANNE_1", "BALE TOWN"), ("BRAWLY_1", "MAMMON TOWN"), ("JUAN_1", "FILTERBUG FACILITY"), ("WATTSON_1", "OMEGAI CITY"),
        ("NORMAN_1", "DOPABETIA CITY"), ("WINONA_1", "KAPITOWN"), ("TATE_AND_LIZA_1", "HARBORAGE PORT"), ("FLANNERY_1", "SEREN TOWN")]
NATURES = "Hardy Lonely Brave Adamant Naughty Bold Docile Relaxed Impish Lax Timid Hasty Serious Jolly Naive Modest Mild Quiet Bashful Rash Calm Gentle Sassy Careful Quirky".split()
STATS = "HP ATK DEF SPE SPA SPD".split()
SWAPS = [(0, 0)] + [(STATS.index(a), STATS.index(b)) for a, b in re.findall(r"\[([A-Z]+), ([A-Z]+)\]", re.search(r"SWAP_PAIRS = (.*?);", open(os.path.join(HERE, "..", "js", "engine.js"), encoding="utf-8").read(), re.S)[1])]
ALIAS = {"SPECIES_SHELLOS": "SPECIES_SHELLOS_WEST"}
key = lambda kind, name: kind + "_" + re.sub(r"[^A-Z0-9]+", "_", name.upper().replace("'", "").replace("♀", "_F").replace("♂", "_M")).strip("_")
low = {n.lower(): n for n in ITEMS}


def trees():
    src = open(os.path.join(GAME, "src/remnant_tree.c"), encoding="utf-8").read()
    names = {m: i for i, m in enumerate(re.findall(r"ROLE_\w+", re.search(r"enum[^{]*\{\s*(ROLE_NONE.*?)\}", src + open(os.path.join(GAME, "include/remnant_tree.h"), encoding="utf-8").read(), re.S)[1]))}
    names.update(LEAN_NONE=0, LEAN_ATK=1, LEAN_SPATK=2, TRUE=1, FALSE=0)
    out = {}
    for row in re.findall(r"^    \{TRAINER_(\w+), (SPECIES_\w+),\s*(.*?)\},", re.search(r"sTrainerTrees\[\] =\n\{(.*?)\n\};", src, re.S)[1], re.M):
        v = [names[x] if x in names else sum(1 << int(b) for b in re.findall(r"BIT\((\d+)\)", x)) if "BIT" in x else int(x, 0) for x in re.split(r",\s*", row[2])]
        v += [0] * (8 - len(v))
        out[row[0], row[1]] = dict(zip(("nodes", "choices", "swaps", "role", "lean", "special", "guard", "power"), v))
    return out


def grown(sp, t):
    """O que o jogo faz com a árvore de um treinador (RemnantTree_TrainerParty): sem ataque escolhido, cresce o mais alto dos dois."""
    t = dict(t, nodes=t["nodes"] | 1)
    if not t["lean"]:
        s = list(E["species"][sp]["stats"])
        for p in (t["swaps"] & 15, t["swaps"] >> 4):
            if p:
                a, b = SWAPS[p]
                s[a], s[b] = s[b], s[a]
        guard, special = s[5] > s[2], s[4] > s[1]       # (HP, ATK, DEF, SPE, SPA, SPD: quem fica cresce por igual, então a ordem não muda)
        line = E["lines"][E["species"][sp]["tree"]]
        t.update(guard=int(guard), power=int(special), special=0)
        for i, n in enumerate(E["layouts"][line["shape"]]["nodes"]):
            if not t["nodes"] >> i & 1:
                continue
            k = n["kind"]
            if (k == "HP" and guard) or (k == "ATK" and special):
                t["special"] |= 1 << i
            if (k == "ATK" and not t["choices"] >> i & 1) or k in ("TANK", "ASSASSIN"):
                t["lean"] = 2 if special else 1
    t["guard"] += 1         # (no site: 1 ATTACK ou DEFENSE, 2 SP. ATK ou SP. DEF)
    t["power"] += 1
    return t


def main():
    party = open(os.path.join(GAME, "src/data/trainers.party"), encoding="utf-8").read()
    auto = json.load(open(os.path.join(HERE, "leaders_default.json"), encoding="utf-8"))
    by_name = {m["name"].lower(): k for k, m in E["moves"].items()}
    tree, out = trees(), []
    for gym, (who, town) in enumerate(GYMS, 1):
        body = re.search(r"=== TRAINER_%s ===\n(.*?)(?=\n=== |\Z)" % who, party, re.S)[1]
        head, *mons = re.split(r"\n\s*\n", body.strip())
        team = []
        for i, text in enumerate(m for m in mons if m.strip()):
            first, *rest = [l.strip() for l in text.strip().split("\n")]
            name, _, item = [x.strip() for x in first.partition("@")]
            sp = key("SPECIES", re.sub(r"\s*\([MF]\)$", "", name))
            sp = ALIAS.get(sp, sp)
            assert sp in E["species"], (who, name)
            get = lambda what: next((l[len(what) + 1:].strip() for l in rest if l.startswith(what + ":")), "")
            nature = next((l[:-7] for l in rest if l.endswith(" Nature")), "Hardy")
            moves = [by_name[l[1:].strip().lower()] for l in rest if l.startswith("-")]
            ability = key("ABILITY", get("Ability")) if get("Ability") else ""
            if not moves or not ability:
                d = auto[who][i]
                assert d["species"] == sp, f"{who}: {name} não tem golpes escritos e não está em leaders_default.json"
                moves, ability = moves or d["moves"], ability or d["ability"]
            assert ability in E["species"][sp]["abilities"], (who, name, ability, E["species"][sp]["abilities"])
            assert not item or item.lower() in low, (who, item)
            t = tree.pop((who, sp), None)
            team.append(dict(species=sp, ability=ability, moves=moves, nature=NATURES.index(nature), item=low[item.lower()] if item else "",
                             tree=grown(sp, t or dict(nodes=1, choices=0, swaps=0, role=0, lean=0, special=0, guard=0, power=0))))
        out.append(dict(gym=gym, name=re.search(r"^Name: (.*)", head, re.M)[1], town=town, done=any(m["tree"]["nodes"] != 1 for m in team), mons=team))
    assert not tree, ("árvores de quem não está no time", list(tree))
    with open(os.path.join(DATA, "leaders.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    for l in out:
        print(l["gym"], l["name"], l["town"], "com árvore" if l["done"] else "sem árvore", ", ".join(m["species"][8:] for m in l["mons"]))


main()
