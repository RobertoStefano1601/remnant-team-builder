#!/usr/bin/env python3
"""data/wild.json: os lugares do jogo onde aparecem selvagens, para a aba Selvagens (js/wild.js).

    python3 tools/wild.py ../pokemon-remnant

Do jogo saem o nome de cada lugar, o que aparece nele hoje, a chance de cada vaga e quem o jogador consegue de outro jeito
(ovo, fóssil, presente). A lista de lugares e a ordem são daqui; quem tem mato e água foi conferido nos mapas (2026-12-28).
O texto que a aba exporta volta para src/data/wild_encounters.json do jogo pelo id do mapa.
"""
import json, os, re, sys

GAME = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "../pokemon-remnant")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "wild.json")
read = lambda p: open(os.path.join(GAME, p), encoding="utf-8").read()

# mapa, o que o distingue dos outros do mesmo nome, seções (m mato ou chão, s surf, p pesca), e se hoje é um lugar vazio
GAME_ORDER, APART, EMPTY = "Na ordem do jogo", "Lugares à parte", "Hoje sem nenhum (só se você quiser)"
PLACES = [(GAME_ORDER, *p) for p in [
    ("Route1", "", "msp"), ("Route2", "fazendas", "m"), ("Route3", "", "m"), ("Favela", "", "m"), ("Favela_Cave", "caverna", "m"),
    ("Favela_Tunnel", "túnel", "m"), ("Route4", "cemitério", "m"), ("Route5", "montanha", "m"), ("Mine", "entrada", "m"),
    ("Mine_B1F", "subsolo", "m"), ("Route6", "poluída", "m"), ("Route7", "campo e rio", "msp"), ("PowerPlant", "lado de fora", "msp"),
    ("Route8", "elétrica", "msp"), ("Metalworks_Works", "1º andar, aço", "m"), ("Metalworks_Works2F", "2º andar, fogo", "m"),
    ("Metalworks_WorksB1F", "subsolo, gelo", "m"), ("Route9", "", "msp"), ("Route10", "", "msp"), ("Route11", "cinzas", "m"),
    ("Route12", "costa", "msp"), ("PortCity", "", "sp"), ("River", "rio", "msp"), ("Route13", "", "msp"), ("WildForest", "", "msp"),
    ("Route14", "céu", "msp"), ("Stairway", "", "m"), ("MoralCity", "", "sp"), ("VictoryRoad", "", "msp"), ("VictoryRoad_CaveB1F", "subsolo", "sp"),
]] + [(APART, *p) for p in [
    ("RiverUnderwater", "fundo do rio", "s"), ("Route16", "mar", "sp"), ("SoiledLake", "", "m"), ("CharredTower", "", "m"),
    ("StormCave", "", "m"), ("Fault", "", "m"),
]] + [(EMPTY, *p) for p in [("Village", "", "sp"), ("Market", "", "sp"), ("Sanitation", "", "sp"), ("RiverTunnel", "", "m")]]
LEGENDS = {144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, *range(377, 387), *range(480, 494)}


def main():
    group = json.loads(read("src/data/wild_encounters.json"))["wild_encounter_groups"][0]
    rates = {f["type"]: f["encounter_rates"] for f in group["fields"]}
    now = {e["map"]: e for e in group["encounters"]}
    secs = {s["id"]: s.get("name", "") for s in json.loads(read("src/data/region_map/region_map_sections.json"))["map_sections"]}
    fish = rates["fishing_mons"]
    points = {m: [int(a), int(b)] for m, a, b in re.findall(r"\{(MAP_\w+), (\d+), (\d+)\}", read("src/data/remnant_wild_points.h"))}
    # (não existe OLD ROD no Remnant: as duas vagas dela eu completo na hora de pôr no jogo)
    sections = {"m": [["mato", "land_mons", 0, 12]], "s": [["surf", "water_mons", 0, 5]],
                "p": [["good", "fishing_mons", 2, 5], ["super", "fishing_mons", 5, 10]]}
    places = []
    for area, name, note, kinds in PLACES:
        m = json.loads(read(f"data/maps/Remnant{name}/map.json"))
        e = now.get(m["id"], {})
        have = {}
        for k in kinds:
            for key, field, a, b in sections[k]:
                have[key] = [x["species"] for x in e[field]["mons"][a:b]] if field in e else []
        title = secs[m["region_map_section"]]
        places.append({"id": "Remnant" + name, "area": area, "name": title, "note": note, "now": have, "points": points.get(m["id"], [0, 0]),
                       "indoor": m["map_type"] in ("MAP_TYPE_UNDERGROUND", "MAP_TYPE_INDOOR")})
    species = json.load(open(os.path.join(os.path.dirname(OUT), "engine.json")))["species"]
    other = {k: "lendário" for k, s in species.items() if s["dex"] in LEGENDS}
    for s in re.findall(r"SPECIES_\w+", re.search(r"randomelement (SPECIES_PICHU.*)", read("data/maps/RemnantMarket/scripts.inc"))[1]): other[s] = "ovo"
    for s in re.findall(r"SPECIES_\w+", read("data/scripts/remnant_fossils.inc")): other[s] = "fóssil"
    other["SPECIES_ROTOM"] = "presente"
    assert all(k in species for k in other), [k for k in other if k not in species]
    out = {"rates": {"mato": rates["land_mons"], "surf": rates["water_mons"], "good": fish[2:5], "super": fish[5:10]}, "places": places, "other": other}
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(places), "lugares,", len(other), "conseguidos de outro jeito")


main()
