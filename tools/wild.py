#!/usr/bin/env python3
"""data/wild.json: os lugares do jogo onde aparecem selvagens, para a aba Selvagens (js/wild.js).

    python3 tools/wild.py ../pokemon-remnant

Do jogo saem o nome de cada lugar, o que aparece nele hoje, a chance de cada vaga e quem o jogador consegue de outro jeito
(ovo, fóssil, presente). A lista de lugares e a ordem são daqui; quem tem mato e água foi conferido nos mapas (2026-12-28).
O texto que a aba exporta volta para src/data/wild_encounters.json do jogo pelo id do mapa.
"""
import json, os, re, struct, sys

GAME = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "../pokemon-remnant")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "wild.json")
PHOTOS = os.path.join(os.path.dirname(OUT), "mapas")
read = lambda p: open(os.path.join(GAME, p), encoding="utf-8").read()

# a viagem, trecho a trecho: mapa, o que o distingue dos outros do mesmo nome, seções (m mato ou chão, s surf, p pesca). Conferido
# nos mapas por check(), que também acusa mapa novo com mato ou água que não esteja aqui nem em SKIP
APART = "Cavernas dos lendários"
JOURNEY = {
    "FALLOW a BARTER TOWN": [("Camp", "acampamento", "m"), ("Village", "", "sp"), ("Route1", "", "msp"), ("Market", "", "sp")],
    "BARTER TOWN a BALE TOWN": [("Route2", "fazendas", "msp"), ("FarmCity", "lagoa da fazenda", "sp")],
    "BALE TOWN a PAUPERA TOWN": [("Route3", "", "m"), ("Favela", "favela", "msp"), ("Favela_Cave", "caverna", "m"), ("Favela_Tunnel", "túnel", "msp")],
    "PAUPERA TOWN a MAMMON TOWN": [("Route4", "cemitério", "msp"), ("Route5", "montanha", "msp"), ("Mine", "entrada", "m"), ("Mine_B1F", "subsolo", "m"), ("MiningTown", "rio escuro", "sp")],
    "MAMMON TOWN a FILTERBUG": [("Route6", "poluída", "msp"), ("Sanitation", "", "sp")],
    "FILTERBUG a FLOWPOWER": [("Route7", "campo e rio", "msp"), ("PowerPlant", "lado de fora", "msp"), ("PowerPlant_Turbines", "sala das turbinas", "m")],
    "FLOWPOWER a OMEGAI CITY": [("Route8", "elétrica", "msp")],
    "OMEGAI CITY a ALLOYALTY": [("Route9", "", "msp"), ("Metalworks_Works", "1º andar, aço", "m"), ("Metalworks_Works2F", "2º andar, fogo", "m"),
                                ("Metalworks_WorksB1F", "subsolo, gelo", "m"), ("RiverTunnel", "da ROUTE 6 a ALLOYALTY", "m")],
    "DOPABETIA a KAPITOWN": [("Route10", "", "msp"), ("Capital", "lagoa", "sp")],
    "KAPITOWN a HARBORAGE": [("Route11", "cinzas", "m"), ("Route12", "costa", "msp"), ("PortCity", "porto", "sp")],
    "O mar e o rio de HARBORAGE": [("Route16", "mar", "sp"), ("River", "rio", "msp"), ("RiverUnderwater", "fundo da ROUTE 15", "s"), ("Tailrace", "canal de descarga", "sp")],
    "HARBORAGE a SEREN TOWN": [("Route13", "", "msp"), ("WildForest", "", "msp"), ("Route14", "céu", "msp"), ("MoralCity", "", "sp"), ("Stairway", "", "msp")],
    "KAPITOWN à Liga": [("VictoryRoad_Passage", "passagem secreta", "m"), ("VictoryRoad", "lado de fora", "msp"), ("VictoryRoad_Grotto", "1º andar, escritórios", "m"),
                         ("VictoryRoad_Cave1F", "2º andar, servidores", "m"), ("VictoryRoad_CaveB1F", "3º andar, átrio", "msp")],
    APART: [("Sanitation_Grotto", "gruta do mergulho", "msp"), ("Sanitation_Underwater", "fundo da gruta", "s"), ("SoiledLake", "embaixo de FILTERBUG", "msp"),
            ("StormShaft", "subida pela ROUTE 8", "m"), ("StormCave", "pela ROUTE 8", "m"), ("CharredTower", "pela ROUTE 11", "m"),
            ("Mine_B2F", "2º subsolo, com STRENGTH", "m"), ("Fault", "embaixo da mina", "m"), ("MoralCity_Temple", "templo do MEW", "m")],
}
PLACES = [(area, *p) for area, ps in JOURNEY.items() for p in ps]
# a água escura da mina (aberta no jogo em 2026-12-28, tools/remnant/dark_water.py)
DARK = {"Favela", "Route4", "Route5", "Route6", "MiningTown"}
# têm chão ou água que dariam selvagem, mas não são lugar disso: ginásios, prédios, chafariz, salas de lendário
SKIP = {"Capital_HQ", "Capital_HQ2F", "Capital_HQ3F", "Route7_PumpHouse", "Sanitation_Gym", "TechCity_VoltHall", "TechCity_VoltHall2F", "TechCity_VoltHall3F", "League", "Maelstrom", "MiningTown_Gym", "MiningTown_GymB2F", "MiningTown_GymB3F", "PortCity_Gym", "PortCity_Gym2",
        "PortCity_Gym3", "PortCity_Gym4", "PortCity_GymBridge", "PortCity_Wreck", "PowerPlant_Control", "RiverCaves",
        "Route11_Incinerator", "Trench", "TrenchGrotto"}
# o que combina com cada lugar, para o botão Sugerir: os tipos do chão e quem não pode faltar nele. Água: os da água doce ou do mar
THEMES = {
    "Camp": ("NORMAL BUG", "SENTRET ZIGZAGOON WURMPLE CATERPIE WEEDLE PIDGEY STARLY HOOTHOOT SEEDOT BIDOOF"),
    "Route1": ("NORMAL FLYING", "STARLY PIDGEY SHINX ZIGZAGOON TAILLOW RALTS SEEDOT MAREEP POOCHYENA SENTRET BIDOOF WURMPLE LOTAD"),
    "Route2": ("GRASS BUG", "ODDISH HOPPIP MAREEP DODUO PONYTA COMBEE CHERUBI LEDYBA TAUROS MILTANK SUNKERN PARAS SEEDOT SPINARAK"),
    "Route3": ("NORMAL GROUND POISON", "SPEAROW NIDORAN_F NIDORAN_M MANKEY GROWLITHE ELECTRIKE SANDSHREW EKANS GLAMEOW AIPOM VULPIX RATTATA"),
    "Favela": ("POISON DARK NORMAL", "MEOWTH STUNKY GRIMER MURKROW CROAGUNK HOUNDOUR POOCHYENA KOFFING KECLEON SPINDA GLAMEOW RATTATA"),
    "Favela_Cave": ("ROCK GROUND POISON", "ZUBAT GEODUDE MACHOP GASTLY ABRA WHISMUR SABLEYE NINCADA DUNSPARCE ONIX GRIMER"),
    "Favela_Tunnel": ("POISON GROUND ROCK", "ZUBAT GRIMER KOFFING RATTATA GEODUDE GULPIN WHISMUR DIGLETT DITTO"),
    "Route4": ("GHOST DARK", "GASTLY SHUPPET DUSKULL MISDREAVUS CUBONE MURKROW HOOTHOOT DRIFLOON HOUNDOUR SPINARAK SPIRITOMB ABSOL"),
    "Route5": ("ROCK FIGHTING GROUND", "MACHOP GEODUDE SWABLU NUMEL MEDITITE PHANPY GLIGAR TEDDIURSA HIPPOPOTAS SKARMORY SPOINK MANKEY"),
    "Mine": ("ROCK GROUND STEEL", "ZUBAT GEODUDE DIGLETT ARON MAKUHITA NOSEPASS ONIX MAWILE RHYHORN SABLEYE"),
    "Mine_B1F": ("ROCK GROUND STEEL", "GEODUDE DIGLETT MACHOP ONIX ARON SHUCKLE DUNSPARCE RHYHORN MAWILE LARVITAR BELDUM SUDOWOODO"),
    "Route6": ("POISON", "EKANS SEVIPER ZANGOOSE SKORUPI GULPIN GRIMER KOFFING STUNKY VENONAT CROAGUNK"),
    "Route7": ("GRASS BUG", "BELLSPROUT EXEGGCUTE TANGELA VENONAT SUNKERN SHROOMISH PARAS VOLBEAT ILLUMISE YANMA FARFETCHD"),
    "PowerPlant": ("ELECTRIC", "MAREEP PACHIRISU MAGNEMITE VOLTORB PIKACHU ELECTRIKE SHINX PORYGON DITTO PLUSLE MINUN"),
    "PowerPlant_Turbines": ("ELECTRIC STEEL", "VOLTORB MAGNEMITE BRONZOR PACHIRISU PLUSLE MINUN ELECTABUZZ PORYGON DITTO MAREEP"),
    "Route8": ("ELECTRIC", "ELECTRIKE SHINX MAGNEMITE VOLTORB PIKACHU PLUSLE MINUN MAREEP ELECTABUZZ PACHIRISU"),
    "Metalworks_Works": ("STEEL", "MAGNEMITE ARON BRONZOR MAWILE SKARMORY PINECO NOSEPASS ONIX BELDUM SCYTHER GEODUDE"),
    "Metalworks_Works2F": ("FIRE", "SLUGMA NUMEL GROWLITHE PONYTA VULPIX HOUNDOUR TORKOAL MAGMAR"),
    "Metalworks_WorksB1F": ("ICE", "SPHEAL SNORUNT SWINUB SEEL SNOVER DELIBIRD SNEASEL JYNX"),
    "Route9": ("PSYCHIC", "DROWZEE RALTS GIRAFARIG NATU SPOINK WOBBUFFET LUNATONE SOLROCK MR_MIME JYNX ABRA BALTOY SPINDA CHIMECHO"),
    "Route10": ("FAIRY NORMAL", "BUNEARY SNUBBULL SKITTY PONYTA CLEFAIRY STANTLER LICKITUNG KANGASKHAN KECLEON CASTFORM CHANSEY JIGGLYPUFF GLAMEOW"),
    "Route11": ("FIRE GROUND", "CACNEA TRAPINCH SANDSHREW ABSOL SKARMORY SLUGMA NUMEL MURKROW KOFFING GRIMER MAGMAR BALTOY"),
    "Route12": ("WATER", "WINGULL KRABBY SHELLOS CORPHISH CHATOT STARYU CORSOLA LAPRAS SLOWPOKE"),
    "River": ("WATER GRASS", "PSYDUCK LOTAD MARILL YANMA BUIZEL WOOPER SURSKIT CARNIVINE BIDOOF"),
    "Route13": ("BUG NORMAL", "SENTRET BIDOOF CATERPIE WEEDLE WURMPLE KRICKETOT PIDGEY HOOTHOOT SPEAROW JIGGLYPUFF DODUO SMEARGLE"),
    "WildForest": ("GRASS BUG", "TEDDIURSA SLAKOTH PINECO BURMY HERACROSS PINSIR TROPIUS SCYTHER ROSELIA EEVEE"),
    "Route14": ("FLYING", "BAGON SWABLU STARLY TAILLOW NATU COMBEE DRIFLOON HOOTHOOT CHATOT GLIGAR PIDGEY SPEAROW"),
    "Stairway": ("DRAGON FLYING PSYCHIC", "GIBLE SWABLU NATU STARLY TRAPINCH ABSOL BAGON DRATINI RALTS MEDITITE"),
    "VictoryRoad": ("FIGHTING ROCK DARK", "MACHOP GEODUDE ZUBAT MEDITITE ONIX SNEASEL HITMONLEE HITMONCHAN HITMONTOP LARVITAR GIBLE BELDUM"),
    "VictoryRoad_Passage": ("DARK GHOST STEEL", "SNEASEL MURKROW HOUNDOUR SABLEYE GASTLY DUSKULL MISDREAVUS BRONZOR ZUBAT MAWILE"),
    "VictoryRoad_Grotto": ("NORMAL PSYCHIC", "PORYGON MEOWTH KECLEON DROWZEE MR_MIME CHANSEY SNORLAX BRONZOR GLAMEOW DITTO SMEARGLE"),
    "VictoryRoad_Cave1F": ("ELECTRIC STEEL", "MAGNEMITE VOLTORB PORYGON BELDUM ELECTABUZZ BRONZOR SHINX ELECTRIKE ARON MAWILE DITTO"),
    "VictoryRoad_CaveB1F": ("DRAGON PSYCHIC STEEL", "DRATINI BAGON GIBLE LARVITAR BELDUM RALTS EEVEE SCYTHER RIOLU ABSOL"),
    "SoiledLake": ("POISON", "CARNIVINE CROAGUNK WOOPER GRIMER SKORUPI GULPIN ZUBAT EKANS STUNKY"),
    "CharredTower": ("FIRE GHOST", "HOUNDOUR SLUGMA MAGMAR NUMEL TORKOAL GASTLY DUSKULL MISDREAVUS SHUPPET VULPIX"),
    "StormShaft": ("ELECTRIC ROCK", "VOLTORB MAGNEMITE SHINX ELECTRIKE ELEKID GEODUDE NOSEPASS"),
    "Mine_B2F": ("ROCK GROUND STEEL", "RHYHORN ONIX ARON LARVITAR BELDUM SHUCKLE MAWILE NOSEPASS SABLEYE GEODUDE"),
    "Sanitation_Grotto": ("WATER ROCK", "ZUBAT WOOPER PSYDUCK LUNATONE SABLEYE SHELLOS_WEST GEODUDE"),
    "MoralCity_Temple": ("", "UNOWN"),       # (só ele, pedido dele)
    "StormCave": ("ELECTRIC", "ELECTRIKE MAGNEMITE VOLTORB ELECTABUZZ SHINX MAREEP PIKACHU"),
    "Fault": ("GROUND ROCK FIRE", "RHYHORN ONIX NUMEL SLUGMA TORKOAL GEODUDE LARVITAR TRAPINCH HIPPOPOTAS LUNATONE SOLROCK"),
    "RiverTunnel": ("ROCK GROUND", "ZUBAT GEODUDE WHISMUR DUNSPARCE DIGLETT NOSEPASS ONIX"),
}
FRESH = {"surf": "MARILL PSYDUCK GOLDEEN POLIWAG LOTAD WOOPER SURSKIT BUIZEL SLOWPOKE BIDOOF",
         "good": "MAGIKARP GOLDEEN POLIWAG BARBOACH", "super": "GOLDEEN POLIWAG BARBOACH FEEBAS DRATINI MAGIKARP CORPHISH"}
SEA = {"surf": "TENTACOOL WINGULL WAILMER MANTINE SPHEAL SEEL LAPRAS CORSOLA",
       "good": "MAGIKARP TENTACOOL KRABBY SHELLDER HORSEA REMORAID LUVDISC", "super": "KRABBY SHELLDER STARYU HORSEA REMORAID CARVANHA CHINCHOU CORSOLA QWILFISH FINNEON CLAMPERL RELICANTH WAILMER"}
AT_SEA = {"Route12", "PortCity", "Route16", "RiverUnderwater"}
DIRTY = {"surf": "GRIMER TENTACOOL WOOPER CROAGUNK KOFFING", "good": "MAGIKARP BARBOACH TENTACOOL GRIMER", "super": "GRIMER BARBOACH TENTACOOL QWILFISH CARVANHA CORPHISH"}
OWN_WATER = {("RiverUnderwater", "surf"): "CLAMPERL CHINCHOU RELICANTH HORSEA LUVDISC", ("Route8", "surf"): "CHINCHOU POLIWAG GOLDEEN MARILL PSYDUCK",
             ("MoralCity", "super"): "DRATINI FEEBAS GOLDEEN MAGIKARP POLIWAG", ("Sanitation", "surf"): "WOOPER PSYDUCK TENTACOOL MARILL POLIWAG"}


def named(text, species):
    """os nomes curtos, na forma em que o site os conhece"""
    keys = [next((s for s in ("SPECIES_" + p, f"SPECIES_{p}_NORMAL", f"SPECIES_{p}_PLANT", f"SPECIES_{p}_WEST") if s in species), p) for p in text.split()]
    assert all(k in species for k in keys), [k for k in keys if k not in species]
    return keys


def theme(name, kinds, species):
    out = {}
    for k in kinds:
        types, picks = THEMES[name] if k == "mato" else ("WATER", OWN_WATER.get((name, k)) or (DIRTY if name in DARK else SEA if name in AT_SEA else FRESH)[k])
        picks = named(picks, species)
        out[k] = {"types": types.split(), "picks": picks}
        if k != "mato":     # (o resto da mesma água, menos provável)
            out[k]["also"] = sorted(set(named(" ".join((SEA if name in AT_SEA else FRESH).values()), species)) - set(picks))
    return out


# ---- os mapas: onde está cada coisa e a foto
def blocks(name, layouts, attrs, m):
    e = layouts[m["layout"]]
    n = e["width"] * e["height"]
    g = struct.unpack(f"<{n}H", open(os.path.join(GAME, e["blockdata_filepath"]), "rb").read())
    return e, g, [attrs(e["primary_tileset"], v & 0x3FF) if v & 0x3FF < 512 else attrs(e["secondary_tileset"], (v & 0x3FF) - 512) for v in g]


def reader():
    """os layouts e o comportamento de cada bloco (o nome dele, MB_...)"""
    layouts = {l.get("id"): l for l in json.loads(read("data/layouts/layouts.json"))["layouts"]}
    names = re.findall(r"^\s*(MB_\w+)", re.search(r"enum[^{]*\{(.*?)\}", read("include/constants/metatile_behaviors.h"), re.S)[1], re.M)
    bits = dict(re.findall(r"\[(MB_\w+)\]\s*=\s*([^,\n]+)", read("src/metatile_behavior.c")))
    headers, tiles, known = read("src/data/tilesets/headers.h"), read("src/data/tilesets/metatiles.h"), {}

    def attrs(tileset, i):
        if tileset not in known:
            sym = re.search(r"struct Tileset %s =.*?metatileAttributes = (\w+)" % tileset, headers, re.S)[1]
            b = open(os.path.join(GAME, re.search(sym + r'\[\] = INCBIN_U16\("(.*?)"', tiles)[1]), "rb").read()
            known[tileset] = struct.unpack(f"<{len(b) // 2}H", b)
        return names[known[tileset][i] & 0xFF] if i < len(known[tileset]) else "MB_NORMAL"
    return layouts, attrs, {k for k, v in bits.items() if "SURFABLE" in v}, {k for k, v in bits.items() if "ENCOUNTERS" in v}


def runs(on, w):
    """as células acesas, em faixas [x, y, quantas]"""
    out = []
    for i, x in enumerate(on):
        if not x: continue
        if out and out[-1][1] == i // w and out[-1][0] + out[-1][2] == i % w: out[-1][2] += 1
        else: out.append([i % w, i // w, 1])
    return out


def photo(name, e, g):
    from PIL import Image
    if GAME + "/tools/remnant" not in sys.path: sys.path.insert(0, GAME + "/tools/remnant")
    from render_map import Tileset
    here = os.getcwd(); os.chdir(GAME)
    try:
        t = Tileset(e["primary_tileset"], e["secondary_tileset"]); im = Image.new("RGB", (e["width"] * 16, e["height"] * 16))
        for i, v in enumerate(g): im.paste(t.metatile(v & 0x3FF), (i % e["width"] * 16, i // e["width"] * 16))
    finally: os.chdir(here)
    os.makedirs(PHOTOS, exist_ok=True)
    im.quantize(96, dither=Image.Dither.NONE).save(os.path.join(PHOTOS, name + ".png"), optimize=True)


# na água (surf, mergulho e pesca) os pontos nunca ficam abaixo dos do jogador no ginásio 4, que libera o SURF (pedido dele): 3 do começo e 4 insígnias
SURF_POINTS = 7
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
    species = json.load(open(os.path.join(os.path.dirname(OUT), "engine.json")))["species"]
    places = []
    layouts, attrs, surf, tall = reader()
    level = [0, 0]                                       # (quem não tem pontos no jogo começa com os do lugar anterior da viagem)
    for area, name, note, kinds in PLACES:
        m = json.loads(read(f"data/maps/Remnant{name}/map.json"))
        e = now.get(m["id"], {})
        have = {}
        for k in kinds:
            for key, field, a, b in sections[k]:
                have[key] = [x["species"] for x in e[field]["mons"][a:b]] if field in e else []
        title = secs[m["region_map_section"]]
        e_, g, b = blocks(name, layouts, attrs, m)
        w = e_["width"]
        land = runs([x in tall and x not in surf and not v >> 10 & 3 for x, v in zip(b, g)], w)
        water = runs([x in surf and x in tall and x != "MB_WATERFALL" and not v >> 10 & 3 for x, v in zip(b, g)], w)
        where = {k: land if k == "mato" else water for k in have}
        assert all(where.values()), (name, "não tem", [k for k in where if not where[k]])
        photo("Remnant" + name, e_, g)
        level = points.get(m["id"], level)
        least = 0 if "mato" in have else SURF_POINTS
        assert level[0] >= least, (name, level)
        places.append({"id": "Remnant" + name, "area": area, "name": title, "note": note, "now": have, "points": level, "least": least, "guess": m["id"] not in points, "dive": m["map_type"] == "MAP_TYPE_UNDERWATER", "size": [w, e_["height"]], "where": where, "shallow": "MB_PUDDLE" in b, "theme": theme(name, have, species),
                       "indoor": m["map_type"] in ("MAP_TYPE_UNDERGROUND", "MAP_TYPE_INDOOR")})
    ours = {name for _, name, _, _ in PLACES} | SKIP
    for d in sorted(os.listdir(os.path.join(GAME, "data/maps"))):
        p = f"data/maps/{d}/map.json"
        if not d.startswith("Remnant") or d[7:] in ours or not os.path.exists(os.path.join(GAME, p)): continue
        _, g, b = blocks(d, layouts, attrs, json.loads(read(p)))
        if any(not v >> 10 & 3 and (x in surf or x in tall) for x, v in zip(b, g)): print("!! fora da lista:", d)
    other = {k: "lendário" for k, s in species.items() if s["dex"] in LEGENDS}
    for s in re.findall(r"SPECIES_\w+", re.search(r"randomelement (SPECIES_PICHU.*)", read("data/maps/RemnantMarket/scripts.inc"))[1]): other[s] = "ovo"
    for s in re.findall(r"SPECIES_\w+", read("data/scripts/remnant_fossils.inc")): other[s] = "fóssil"
    other["SPECIES_ROTOM"] = "presente"
    # os iniciais das regiões e quem eles viram: só nos quatro trios da história e no cercado de BARTER TOWN, nunca em rota (pedido dele)
    line = re.findall(r"SPECIES_\w+", re.search(r"sStarters\[\] =\s*\{(.*?)\}", read("src/remnant.c"), re.S)[1])
    after = {}
    for v in json.load(open(os.path.join(os.path.dirname(OUT), "engine.json")))["evolutions"]: after.setdefault(v["from"], set()).add(v["to"])
    for s in line: line += sorted(after.get(s, set()) - set(line))
    assert len(line) == 36, line
    for s in line: other[s] = "inicial"
    assert not [p["id"] for p in places if any(other.get(s) == "inicial" for v in p["now"].values() for s in v)]
    assert all(k in species for k in other), [k for k in other if k not in species]
    out = {"surfPoints": SURF_POINTS, "rates": {"mato": rates["land_mons"], "surf": rates["water_mons"], "good": fish[2:5], "super": fish[5:10]}, "places": places, "other": other}
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(places), "lugares,", len(other), "conseguidos de outro jeito")


main()
