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
# o que combina com cada lugar, para o botão Sugerir: os tipos do chão e quem não pode faltar nele. Água: os da água doce ou do mar
THEMES = {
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
    "Route8": ("ELECTRIC", "ELECTRIKE SHINX MAGNEMITE VOLTORB PIKACHU PLUSLE MINUN MAREEP ELECTABUZZ PACHIRISU"),
    "Metalworks_Works": ("STEEL", "MAGNEMITE ARON BRONZOR MAWILE SKARMORY PINECO NOSEPASS ONIX BELDUM SCYTHER GEODUDE"),
    "Metalworks_Works2F": ("FIRE", "SLUGMA NUMEL GROWLITHE PONYTA VULPIX HOUNDOUR TORKOAL CHIMCHAR MAGMAR CYNDAQUIL TORCHIC CHARMANDER"),
    "Metalworks_WorksB1F": ("ICE", "SPHEAL SNORUNT SWINUB SEEL SNOVER DELIBIRD SNEASEL JYNX"),
    "Route9": ("PSYCHIC", "DROWZEE RALTS GIRAFARIG NATU SPOINK WOBBUFFET LUNATONE SOLROCK MR_MIME JYNX ABRA BALTOY SPINDA CHIMECHO"),
    "Route10": ("FAIRY NORMAL", "BUNEARY SNUBBULL SKITTY PONYTA CLEFAIRY STANTLER LICKITUNG KANGASKHAN KECLEON CASTFORM CHANSEY JIGGLYPUFF GLAMEOW"),
    "Route11": ("FIRE GROUND", "CACNEA TRAPINCH SANDSHREW ABSOL SKARMORY SLUGMA NUMEL MURKROW KOFFING GRIMER MAGMAR BALTOY"),
    "Route12": ("WATER", "WINGULL KRABBY SHELLOS CORPHISH CHATOT STARYU CORSOLA LAPRAS SQUIRTLE PIPLUP SLOWPOKE"),
    "River": ("WATER GRASS", "PSYDUCK LOTAD MARILL YANMA BUIZEL WOOPER SURSKIT TOTODILE MUDKIP CARNIVINE BIDOOF"),
    "Route13": ("BUG NORMAL", "SENTRET BIDOOF CATERPIE WEEDLE WURMPLE KRICKETOT PIDGEY HOOTHOOT SPEAROW JIGGLYPUFF DODUO SMEARGLE"),
    "WildForest": ("GRASS BUG", "TEDDIURSA SLAKOTH PINECO BURMY HERACROSS PINSIR TROPIUS BULBASAUR CHIKORITA TURTWIG TREECKO SCYTHER ROSELIA EEVEE"),
    "Route14": ("FLYING", "BAGON SWABLU STARLY TAILLOW NATU COMBEE DRIFLOON HOOTHOOT CHATOT GLIGAR PIDGEY SPEAROW"),
    "Stairway": ("DRAGON FLYING PSYCHIC", "GIBLE SWABLU NATU STARLY TRAPINCH ABSOL BAGON DRATINI RALTS MEDITITE"),
    "VictoryRoad": ("FIGHTING ROCK DARK", "MACHOP GEODUDE ZUBAT MEDITITE ONIX SNEASEL HITMONLEE HITMONCHAN HITMONTOP LARVITAR GIBLE BELDUM"),
    "SoiledLake": ("POISON", "CARNIVINE CROAGUNK WOOPER GRIMER SKORUPI GULPIN ZUBAT EKANS STUNKY"),
    "CharredTower": ("FIRE GHOST", "HOUNDOUR SLUGMA MAGMAR NUMEL TORKOAL GASTLY DUSKULL MISDREAVUS SHUPPET VULPIX"),
    "StormCave": ("ELECTRIC", "ELECTRIKE MAGNEMITE VOLTORB ELECTABUZZ SHINX MAREEP PIKACHU"),
    "Fault": ("GROUND ROCK FIRE", "RHYHORN ONIX NUMEL SLUGMA TORKOAL GEODUDE LARVITAR TRAPINCH HIPPOPOTAS LUNATONE SOLROCK"),
    "RiverTunnel": ("ROCK GROUND", "ZUBAT GEODUDE WHISMUR DUNSPARCE DIGLETT NOSEPASS ONIX"),
}
FRESH = {"surf": "MARILL PSYDUCK GOLDEEN POLIWAG LOTAD WOOPER SURSKIT BUIZEL SLOWPOKE BIDOOF",
         "good": "MAGIKARP GOLDEEN POLIWAG BARBOACH", "super": "GOLDEEN POLIWAG BARBOACH FEEBAS DRATINI MAGIKARP CORPHISH"}
SEA = {"surf": "TENTACOOL WINGULL WAILMER MANTINE SPHEAL SEEL LAPRAS CORSOLA PIPLUP",
       "good": "MAGIKARP TENTACOOL KRABBY SHELLDER HORSEA REMORAID LUVDISC", "super": "KRABBY SHELLDER STARYU HORSEA REMORAID CARVANHA CHINCHOU CORSOLA QWILFISH FINNEON CLAMPERL RELICANTH WAILMER"}
AT_SEA = {"Route12", "PortCity", "Route16", "RiverUnderwater"}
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
        types, picks = THEMES[name] if k == "mato" else ("WATER", OWN_WATER.get((name, k)) or (SEA if name in AT_SEA else FRESH)[k])
        picks = named(picks, species)
        out[k] = {"types": types.split(), "picks": picks}
        if k != "mato":     # (o resto da mesma água, menos provável)
            out[k]["also"] = sorted(set(named(" ".join((SEA if name in AT_SEA else FRESH).values()), species)) - set(picks))
    return out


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
    for area, name, note, kinds in PLACES:
        m = json.loads(read(f"data/maps/Remnant{name}/map.json"))
        e = now.get(m["id"], {})
        have = {}
        for k in kinds:
            for key, field, a, b in sections[k]:
                have[key] = [x["species"] for x in e[field]["mons"][a:b]] if field in e else []
        title = secs[m["region_map_section"]]
        places.append({"id": "Remnant" + name, "area": area, "name": title, "note": note, "now": have, "points": points.get(m["id"], [0, 0]), "theme": theme(name, have, species),
                       "indoor": m["map_type"] in ("MAP_TYPE_UNDERGROUND", "MAP_TYPE_INDOOR")})
    other = {k: "lendário" for k, s in species.items() if s["dex"] in LEGENDS}
    for s in re.findall(r"SPECIES_\w+", re.search(r"randomelement (SPECIES_PICHU.*)", read("data/maps/RemnantMarket/scripts.inc"))[1]): other[s] = "ovo"
    for s in re.findall(r"SPECIES_\w+", read("data/scripts/remnant_fossils.inc")): other[s] = "fóssil"
    other["SPECIES_ROTOM"] = "presente"
    assert all(k in species for k in other), [k for k in other if k not in species]
    out = {"rates": {"mato": rates["land_mons"], "surf": rates["water_mons"], "good": fish[2:5], "super": fish[5:10]}, "places": places, "other": other}
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(places), "lugares,", len(other), "conseguidos de outro jeito")


main()
