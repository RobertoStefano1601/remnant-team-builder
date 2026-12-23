#!/usr/bin/env python3
"""Gera os dados do builder a partir do repositório do jogo (pokemon-remnant). Não muda nada lá: só lê.

    python3 tools/generate.py                      # o jogo em ../pokemon-remnant
    python3 tools/generate.py /caminho/do/jogo

Saídas:
  data/engine.json   o que não está na planilha: layouts das árvores, linhas, evoluções, status base, golpes
  data/arvores.xlsx  a planilha das árvores (golpes, maestrias, caminho). O site lê esta planilha ao abrir:
                     para rebalancear, basta trocar este arquivo pela planilha nova.
  icons/*.png        os ícones dos Pokémon
"""
import json, os, re, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
GAME = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(OUT, "..", "pokemon-remnant"))
TREES = os.path.join(GAME, "tools", "remnant", "trees")
sys.path.insert(0, TREES)

import rules                                    # noqa: E402  (as regras do jogo, as mesmas que o build.py usa)
from rules import SPECIES, MOVES, lines, floors, layout, need, targets, undecided, canon, PATHS   # noqa: E402
from draft import title                         # noqa: E402


def first_branch(text):
    """Fica só com o primeiro ramo de cada #if (as opções do jogo são as da geração mais nova)"""
    out, skip = [], []
    for line in text.split("\n"):
        t = line.strip()
        if t.startswith("#if"):
            skip.append(False)
            continue
        if t.startswith("#elif") or t.startswith("#else"):
            skip[-1] = True
            continue
        if t.startswith("#endif"):
            skip.pop()
            continue
        if not any(skip):
            out.append(line)
    return "\n".join(out)


FLAGS = {}     # golpe -> letras: c contato, p soco, s som, k corte, b mordida, u pulso, l bala


def descriptions():
    """As descrições dos golpes, de src/data/moves_info.h"""
    text = first_branch(open(os.path.join(GAME, "src", "data", "moves_info.h"), encoding="utf-8").read())
    join = lambda s: "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', s)).replace("\\n", " ").replace("  ", " ").strip()
    shared = {m.group(1): join(m.group(2)) for m in re.finditer(r"static const u8 (\w+)\[\] = _\(((?:\s*\"(?:[^\"\\]|\\.)*\"\s*)+)\);", text)}
    out = {}
    for m in re.finditer(r"\[(MOVE_\w+)\]\s*=\s*\{(.*?)\n    \},", text, re.S):
        body = m.group(2)
        FLAGS[m.group(1)] = "".join(c for c, f in (("c", "makesContact"), ("p", "punchingMove"), ("s", "soundMove"), ("k", "slicingMove"),
                                                    ("b", "bitingMove"), ("u", "pulseMove"), ("l", "ballisticMove"))
                                    if re.search(r"\." + f + r"\s*=\s*(?:TRUE|\w+ >= GEN_(?:\d)\b)", body))
        d = re.search(r"\.description = COMPOUND_STRING\(((?:\s*\"(?:[^\"\\]|\\.)*\"\s*)+)\)", body)
        if d:
            out[m.group(1)] = join(d.group(1))
            continue
        d = re.search(r"\.description = (\w+)", body)
        if d and d.group(1) in shared:
            out[m.group(1)] = shared[d.group(1)]
    return out


def abilities():
    """As habilidades de cada espécie (species_info) e os nomes delas (abilities.h)"""
    import glob
    names = {}
    text = first_branch(open(os.path.join(GAME, "src", "data", "abilities.h"), encoding="utf-8").read())
    for m in re.finditer(r"\[(ABILITY_\w+)\]\s*=\s*\{\s*\.name = _\(\"([^\"]*)\"\),\s*\.description\s*=\s*(?:#[^\n]*\n\s*|COMPOUND_STRING\(\s*)*\"([^\"]*)\"", text):
        names[m.group(1)] = dict(name=m.group(2), desc=m.group(3))
    of = {}
    for path in sorted(glob.glob(os.path.join(GAME, "src", "data", "pokemon", "species_info", "*.h"))):
        text = first_branch(open(path, encoding="utf-8").read())
        macros = {m.group(1): m.group(2) for m in re.finditer(r"#define (\w+_ABILITIES)\s*\{([^}]*)\}", text)}
        # (as espécies feitas por macro: UNOWN_MISC_INFO, MOTHIM_SPECIES_INFO...)
        for m in re.finditer(r"#define (\w+?)_(?:MISC|SPECIES)_INFO\b.*?\.abilities = \{([^}]*)\}", text, re.S):
            of.setdefault("SPECIES_" + m.group(1), [a.strip() for a in m.group(2).split(",") if a.strip()])
        parts = re.split(r"\n    \[(SPECIES_\w+)\]\s*=", text)
        for k, body in zip(parts[1::2], parts[2::2]):
            m = re.search(r"\.abilities = (?:\{([^}]*)\}|(\w+))", body)
            if m and k not in of:
                got = m.group(1) if m.group(1) is not None else macros.get(m.group(2), "")
                of[k] = [a.strip() for a in got.split(",") if a.strip()]
    return names, of


def weights():
    """O peso de cada espécie, em hectogramas (species_info)"""
    import glob
    of = {}
    for path in sorted(glob.glob(os.path.join(GAME, "src", "data", "pokemon", "species_info", "*.h"))):
        text = first_branch(open(path, encoding="utf-8").read())
        for m in re.finditer(r"#define (\w+?)_(?:MISC|SPECIES)_INFO\b(.*?)(?=\n\n|\n    \[SPECIES|\n#define)", text, re.S):
            w = re.search(r"\.weight = (\d+)", m.group(2))
            if w:
                of.setdefault("SPECIES_" + m.group(1), int(w.group(1)))
        parts = re.split(r"\n    \[(SPECIES_\w+)\]\s*=", text)
        for k, body in zip(parts[1::2], parts[2::2]):
            w = re.search(r"\.weight = (\d+)", body)
            if w:
                of.setdefault(k, int(w.group(1)))
    return of


def tms():
    text = open(os.path.join(GAME, "include", "constants", "tms_hms.h"), encoding="utf-8").read()
    out = {}
    for kind in ("TM", "HM"):
        block = re.search(r"#define FOREACH_%s\(F\)(.*?)\n\n" % kind, text, re.S).group(1)
        for i, m in enumerate(re.findall(r"F\((\w+)\)", block)):
            out["MOVE_" + m] = "%s%02d" % (kind, i + 1)
    return out


def kept():
    """Os golpes que só vêm com a evolução: quem ainda não evoluiu não aprende nem por TM (sTreeKept, remnant_trees.h)"""
    text = open(os.path.join(GAME, "src", "data", "remnant_trees.h"), encoding="utf-8").read()
    pool = re.findall(r"MOVE_\w+", re.search(r"sTreeMoves\[\]\s*=\s*\{(.*?)\n\};", text, re.S).group(1))
    out = {}
    for name, at in re.findall(r"\{(SPECIES_\w+), (\d+)\}", re.search(r"sTreeKept\[\]\s*=\s*\{(.*?)\n\};", text, re.S).group(1)):
        i = int(at)
        out[name] = pool[i:pool.index("MOVE_NONE", i)]
    return out


def icon(species, name):
    folder = species[len("SPECIES_"):].lower()
    for path in (os.path.join(GAME, "graphics", "pokemon", folder, "icon.png"),
                 os.path.join(GAME, "graphics", "pokemon", folder, "a", "icon.png"),          # (UNOWN)
                 os.path.join(GAME, "graphics", "pokemon", folder.split("_")[0], "icon.png")):     # (CASTFORM_NORMAL...)
        if os.path.exists(path):
            break
    else:
        return None
    from PIL import Image
    im = Image.open(path)
    im = im.crop((0, 0, 32, 32)).convert("RGBA") if im.mode != "P" else im.crop((0, 0, 32, 32))
    if im.mode == "P":
        im.info["transparency"] = 0
        im = im.convert("RGBA")
    out = os.path.join(OUT, "icons", name + ".png")
    im.save(out)
    return name + ".png"


def main():
    all_lines = lines()
    shapes = sorted({floors(l)[0] for l in all_lines})
    layouts = {}
    for shape in shapes:
        nodes, height = layout(shape)
        layouts["/".join(map(str, shape))] = {
            "height": height,
            "floors": len(shape),
            "nodes": [dict(kind=n["kind"], tier=n["tier"], floor=n["floor"], x=n["x"] // 8, y=n["y"], any=sorted(set(n["any"])))
                      for n in nodes],
        }

    used = {s for l in all_lines for s in l}
    of_dex, stage = {}, {}
    out_lines = []
    for i, line in enumerate(all_lines):
        shape, doors = floors(line)
        for s, species in enumerate(line):
            of_dex.setdefault(SPECIES[species]["dex"], i)
            stage[SPECIES[species]["dex"]] = s
        out_lines.append(dict(key=" > ".join(title(s) for s in line), line=line, shape="/".join(map(str, shape)),
                              doors=list(doors), undecided=undecided(line)))
    forks = {SPECIES[s]["dex"] for l in all_lines for s in l if len({k[k.index(s) + 1] for k in all_lines if s in k[:-1]}) > 1}

    evolutions = []
    for k in sorted(SPECIES, key=lambda k: SPECIES[k]["id"]):
        if SPECIES[k]["flags"] & 0x40:
            continue
        for t in targets(k):
            if SPECIES[t]["flags"] & 0x40 or SPECIES[t]["dex"] == SPECIES[k]["dex"]:
                continue
            stone, badges, gender = need(k, t)
            evolutions.append(dict(**{"from": k}, to=t, item=stone, badges=badges, gender=gender))

    os.makedirs(os.path.join(OUT, "icons"), exist_ok=True)
    species = {}
    missing = []
    for k in sorted(used, key=lambda k: SPECIES[k]["dex"]):
        s = SPECIES[k]
        dex = s["dex"]
        name = k[len("SPECIES_"):].lower()
        got = icon(k, name)
        if not got:
            missing.append(k)
        species[k] = dict(name=s["name"].upper(), dex=dex, stats=s["stats"], types=[t[len("TYPE_"):] for t in s["types"]],
                          gender=s["gender"], tree=of_dex[dex], stage=stage[dex], forks=dex in forks, icon=got)

    ability_names, ability_of = abilities()
    tm_of = tms()
    closed = kept()
    weight_of = weights()
    for k, v in species.items():
        got = ability_of.get(k) or ability_of.get("_".join(k.split("_")[:2]), [])
        v["abilities"] = list(dict.fromkeys(a for a in got if a != "ABILITY_NONE"))
        v["weight"] = weight_of.get(k) or weight_of["_".join(k.split("_")[:2])]
        v["tms"] = [m for m in SPECIES[k]["teach"] if m in tm_of and m not in closed.get(k, [])]
    desc = descriptions()
    moves = {}
    for k, m in MOVES.items():
        if k == "MOVE_NONE":
            continue
        moves[k] = dict(name=m["name"], type=m["type"][len("TYPE_"):], cat=m["cat"], power=m["power"], acc=m["acc"], pp=m["pp"],
                        prio=m["prio"], desc=desc.get(k, ""), tm=tm_of.get(k),
                        effect=m["effect"][len("EFFECT_"):], strikes=m["strikes"], multi=m["multi"], crit=m["crit"], flags=FLAGS.get(k, ""),
                        extra=[[e[len("MOVE_EFFECT_"):], c, o] for e, c, o in m["extra"]])

    engine = dict(
        source="pokemon-remnant",
        layouts=layouts, lines=out_lines, abilities={k: v for k, v in ability_names.items()
                                                       if any(k in s["abilities"] for s in species.values())}, species=species, evolutions=evolutions, moves=moves,
        # (as do jogo, remnant_tree.c: base = START_POINTS + sBadgePoints, o que tem quem nunca lutou; maxSteps = MAX_STEP_POINTS,
        #  o que as lutas dão no máximo; LEAGUE_POINTS; trees é a versão do desenho das árvores)
        rules=dict(base=list(rules.BASE), cap=list(rules.CAP), league=1, leagueCap=rules.LEAGUE_CAP, maxSteps=rules.FIGHTS, tierBadges=list(rules.TIER_BADGES), roleBadges=5,
                   trees=2),
    )
    with open(os.path.join(OUT, "data", "engine.json"), "w", encoding="utf-8") as f:
        json.dump(engine, f, ensure_ascii=False, separators=(",", ":"))
    shutil.copy(os.path.join(GAME, "docs", "remnant", "arvores.xlsx"), os.path.join(OUT, "data", "arvores.xlsx"))
    print(len(layouts), "layouts,", len(out_lines), "linhas,", len(species), "espécies,", len(moves), "golpes,",
          sum(1 for v in desc.values() if v), "descrições")
    if missing:
        print("sem ícone:", ", ".join(missing))


if __name__ == "__main__":
    main()
