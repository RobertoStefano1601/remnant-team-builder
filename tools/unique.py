"""engine.json["unique"]: each form's own mastery (UNIQUE <FORM> in the sheet), its text in Portuguese from the game's
docs/remnant/MAESTRIAS_UNICAS.md and the moves its node gives from src/remnant_signatures.c. Usage: unique.py <game repo>"""
import json, re, sys
game = sys.argv[1]
norm = lambda n: re.sub(r"[^A-Z0-9]+", "_", n.upper().replace("♀", "_F").replace("♂", "_M")).strip("_")
doc = open(game + "/docs/remnant/MAESTRIAS_UNICAS.md", encoding="utf-8").read()
text = {}
for name, t in re.findall(r"^\| ([^|]+?) \| ([^|]+?) \|$", doc, re.M):
    if name.strip() not in ("Pokémon", "---"):
        text[norm(name.replace("✱", ""))] = t.replace("✱", "").strip()
for line in doc.split("\n"):
    if " · " in line:
        body = line.split(": ", 1)[1] if line.startswith(("Simulação", "Proposta")) or "Proposta:" in line else line
        body = body.split("Proposta: ", 1)[-1]
        for item in body.split(" · "):
            name, _, t = item.strip().rstrip(".").partition(" ")
            if name and name.replace("-", "").replace(".", "").isupper():
                text[norm(name)] = t.strip()
for name, t in re.findall(r"(TAILLOW|DUSKULL|SEEDOT|FEEBAS|SHROOMISH|NUZLEAF) ([^;.]+[;.])", doc.split("Trocas aprovadas", 1)[1].split("Simulação")[0]):
    text[name] = t.rstrip(";.").strip()
src = open(game + "/src/remnant_signatures.c", encoding="utf-8").read()
found = list(re.finditer(r"\[SIG_(\w+)\]\s*=\s*\{TEXT\(\"((?:[^\"\\]|\\.)*)\"\)(?:,\s*\{([^}]*)\})?", src))
gives = {m.group(1): re.findall(r"MOVE_\w+", m.group(3) or "") for m in found}
game_text = {m.group(1): m.group(2).replace("\\n", " ") for m in found}    # (what the game says: the same on the site)
out = {k: {"text": game_text[k], "gives": [g for g in v if g != "MOVE_NONE"]} for k, v in gives.items()}
# (the effects that are only numbers, from sEffects: [kind, of what, value])
for form, row in re.findall(r"\[SIG_(\w+)\]\s*=\s*\{(\{FX_.*\})\},", src):
    out[form]["fx"] = [[a, b.replace("FX_TYPE + TYPE_", "T_").replace("FX_", "").replace("STAT_", ""), int(v)]
                       for a, b, v in re.findall(r"\{FX_(\w+), ([^,]+), (\d+)\}", row)]
missing = [k for k, v in out.items() if not v["text"]]
engine = json.load(open("data/engine.json", encoding="utf-8"))
engine["unique"] = out      # (in engine.json: the site reads it with the rest)
json.dump(engine, open("data/engine.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "missing text:", missing)
