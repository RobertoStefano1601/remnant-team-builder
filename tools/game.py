#!/usr/bin/env python3
"""data/game.json: os itens, os TMs e os treinadores que estão no jogo, lugar por lugar, para as abas de montar o jogo
(js/items.js e js/trainers.js).

    python3 tools/game.py ../pokemon-remnant planilha-dos-tms.xlsx

Sem a planilha, as contas de cada TM ficam as que já estão em data/game.json (servem enquanto a lista de TMs for a mesma).
A planilha é a de remnant-ranking/equilibrio/tms_planilha.py: quantas árvores têm cada golpe e quantas famílias ganhariam com o TM.
Itens de história (HMs, varas, passes…) e as peças do meio das trocas em cadeia ficam de fora: mudar um deles quebra a história.
"""
import json, os, re, sys
import openpyxl

GAME, SHEET = os.path.abspath(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else None
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
read = lambda p: open(os.path.join(GAME, p), encoding="utf-8").read()
E = json.load(open(os.path.join(DATA, "engine.json")))

ORDER = """Camp Village Route1 Market Route2 FarmCity Route3 Favela Favela_Cave Favela_Tunnel Favela_Hideout Route4 Route5 MiningTown Mine
Route6 RiverStation RiverTunnel Sanitation Route7 TechCity Route8 PowerPlant Metalworks Route9 GuineaPigCity Route10 Capital Route11 Route12
PortCity River Route13 WildForest Route14 Stairway MoralCity VictoryRoad League Route16 SoiledLake CharredTower StormCave Fault Maelstrom Trench""".split()
LEADER = "Prêmio do líder"
GIFTS = {   # quem dá o quê (o script que tem o giveitem)
    "RemnantFarmCity_Gym_EventScript_GiveTM": LEADER, "RemnantMiningTown_GymB3F_EventScript_GiveTM": LEADER,
    "RemnantSanitation_Gym_EventScript_GiveTM": LEADER, "RemnantTechCity_GymTop_EventScript_GiveTM": LEADER,
    "RemnantGuineaPigCity_GymTop_EventScript_GiveTM": LEADER, "RemnantCapital_Gym_EventScript_GiveTM": LEADER,
    "RemnantPortCity_GymBridge_EventScript_GiveTM": LEADER, "RemnantMoralCity_GymTop_EventScript_GiveTM": LEADER,
    "RemnantCapital_MartRooftop_EventScript_WorkerGift": "Funcionário no terraço da loja",
    "RemnantFavela_Scrapper_EventScript_Scrapper": "Catador, na casa dele", "RemnantMoralCity_EventScript_Soup": "Quem serve a sopa",
    "RemnantPowerPlant_Control_EventScript_Drawer": "Cofre da FLOWPOWER", "RemnantMetalworks_Works_EventScript_Crate": "Cofre da ALLOYALTY",
    "RemnantTechCity_GeneLab_EventScript_Cabinet": "Cofre do SPLICE LAB", "RemnantSanitation_Treatment_EventScript_Barrel": "Cofre da FILTERBUG",
    "RemnantPortCity_ImportOffice_EventScript_Safe": "Cofre da importadora", "RemnantRoute7_PumpHouse_EventScript_PumpMan": "Fim da troca em cadeia, casa de bombas",
    "RemnantPortCity_EventScript_OldMerchant": "Fim da troca em cadeia, depois da Liga",
}
SHOPS = {
    "RemnantMarket_Pokemart_Stall": "Barraca", "RemnantMarket_Pokemart_Berries": "Barraca de berries", "RemnantRoute2_House_Pokemart": "Casa do velho",
    "RemnantFarmCity_Bakery_Pokemart": "Padaria", "RemnantFarmCity_Barn_Pokemart": "Celeiro", "RemnantFavela_WaterSeller_Pokemart": "Vendedor de água",
    "RemnantPortCity_Pokemart_Stones": "Banca de pedras", "RemnantPortCity_Pokemart_Imports": "Banca de importados", "RemnantPortCity_Pokemart_Balls": "Banca de bolas",
    "RemnantPortCity_Pokemart_Vitamins": "Banca de ervas", "RemnantPortCity_Pokemart_Dealer": "Vendedor escondido",
    "RemnantGuineaPigCity_Slots_Mart_Prizes": "Prêmios do cassino", "RemnantCapital_Mart_Pokemart_Clerk": "Loja, 1º andar: berries",
    "RemnantCapital_Mart2F_Pokemart_Balls": "Loja, 2º andar: bolas", "RemnantCapital_Mart2F_Pokemart_Medicine": "Loja, 2º andar: remédios",
    "RemnantCapital_Mart3F_Pokemart_XItems": "Loja, 3º andar: equipáveis de tipo", "RemnantCapital_Mart3F_Pokemart_Vitamins": "Loja, 3º andar: outros equipáveis",
    "RemnantCapital_Mart4F_Pokemart_BigTMs": "Loja, 4º andar: TMs fortes", "RemnantCapital_Mart4F_Pokemart_SmallTMs": "Loja, 4º andar: TMs de apoio",
    "RemnantCapital_Mart5F_Pokemart_Accessories": "Loja, 5º andar: bichos de estimação", "RemnantCapital_MartRooftop_Pokemart_Drinks": "Loja, terraço: bebidas",
    "RemnantLeague_Lobby_Pokemart": "Loja da Liga",
}
FLOORS = {"B1F": "subsolo", "B2F": "2º subsolo", "Cave1F": "1º andar", "CaveB1F": "subsolo", "Grotto": "entrada", "Cave": "caverna", "Tunnel": "túnel", "Underwater": "debaixo d'água",
          "Works": "1º andar", "Works2F": "2º andar", "WorksB1F": "subsolo", "Incinerator": "ASHWORKS", "PumpHouse": "casa de bombas"}
# quem o rival tem por parceiro vem de quem o jogador escolheu no acampamento
PICK = {"TREECKO": "TYROGUE", "MUDKIP": "BUDEW", "TORCHIC": "MUNCHLAX"}

secs = {s["id"]: s.get("name", "") for s in json.loads(read("src/data/region_map/region_map_sections.json"))["map_sections"]}
layouts = {l["id"]: l for l in json.loads(read("data/layouts/layouts.json"))["layouts"] if l.get("id")}
tm_order = re.findall(r"F\((\w+)\)", re.search(r"#define FOREACH_TM\(F\)(.*?)\n\n", read("include/constants/tms_hms.h"), re.S)[1])


def item(k):
    m = re.fullmatch(r"ITEM_TM(\d+)", k)
    return "ITEM_TM_" + tm_order[int(m[1]) - 1] if m else {"ITEM_UP_GRADE": "ITEM_UPGRADE"}.get(k, k)


def place_of(name):
    """(a posição na ordem do jogo, a parte do mapa)"""
    n = name[7:]
    best = max((o for o in ORDER if n == o or n.startswith(o + "_") or (o in ("Metalworks", "RiverStation", "River") and n.startswith(o) and n != "RiverTunnel" and o != "River")), key=len, default=None)
    return (ORDER.index(best) if best else 99), n


def corner(m, x, y):
    l = layouts[m["layout"]]
    v, h = "norte sul".split(), "oeste leste".split()
    a = v[0] if y < l["height"] / 3 else v[1] if y >= l["height"] * 2 / 3 else ""
    b = h[0] if x < l["width"] / 3 else h[1] if x >= l["width"] * 2 / 3 else ""
    return {"norteoeste": "noroeste", "norteleste": "nordeste", "suloeste": "sudoeste", "sulleste": "sudeste"}.get(a + b, a + b) or "centro"


# ---- os itens que servem para alguma coisa no Remnant (sem vitamina, RARE CANDY, X item, cristal Z, placa…)
CATS = {"HELD_ITEM": "Segurar", "SPECIAL_HELD_ITEM": "Segurar", "TYPE_BOOST_HELD_ITEM": "Segurar", "INCENSE": "Segurar", "GEM": "Segurar", "MEGA_STONE": "Mega",
        "EVOLUTION_ITEM": "Evolução", "EVOLUTION_STONE": "Evolução", "HEALTH_RECOVERY": "Cura", "STATUS_RECOVERY": "Cura", "PP_RECOVERY": "Cura",
        "FIELD_USE": "Outros", "SELLABLE": "Outros", "AUX_ITEM": "Outros"}
KEEP = {"ITEM_PP_UP": "Cura", "ITEM_PP_MAX": "Cura", "ITEM_ESCAPE_ROPE": "Outros"}
# de Pokémon e modos que o Remnant não tem, ou sem nenhum efeito nele
DEAD = {"ITEM_" + k for k in """LUCKY_EGG EXP_SHARE MACHO_BRACE POKE_DOLL FLUFFY_TAIL POKE_TOY NONE STRANGE_BALL SAFARI_BALL SPORT_BALL PARK_BALL CHERISH_BALL
SHOAL_SALT SHOAL_SHELL WISHING_PIECE RUSTED_SWORD RUSTED_SHIELD RED_ORB BLUE_ORB BOTTLE_CAP GOLD_BOTTLE_CAP CORNERSTONE_MASK WELLSPRING_MASK HEARTHFLAME_MASK
AUX_EVASION AUX_GUARD AUX_POWER AUX_POWERGUARD CHOICE_DUMPLING SWAP_SNACK TWICE_SPICED_RADISH POKESHI_DOLL BOOSTER_ENERGY JUBILIFE_MUFFIN REMEDY
FINE_REMEDY SUPERB_REMEDY MAX_HONEY GALARICA_TWIG ARMORITE_ORE DYNITE_ORE SWEET_APPLE TART_APPLE CRACKED_POT CHIPPED_POT GALARICA_CUFF GALARICA_WREATH
PRISM_SCALE WHIPPED_DREAM SACHET STRAWBERRY_SWEET LOVE_SWEET BERRY_SWEET CLOVER_SWEET FLOWER_SWEET STAR_SWEET RIBBON_SWEET AUSPICIOUS_ARMOR GIMMIGHOUL_COIN
LEADERS_CREST MALICIOUS_ARMOR BLACK_AUGURITE PEAT_BLOCK SYRUPY_APPLE UNREMARKABLE_TEACUP MASTERPIECE_TEACUP METAL_ALLOY ENIGMA_BERRY_E_READER
RAZZ_BERRY BLUK_BERRY NANAB_BERRY WEPEAR_BERRY PINAP_BERRY POMEG_BERRY KELPSY_BERRY QUALOT_BERRY HONDEW_BERRY GREPA_BERRY TAMATO_BERRY CORNN_BERRY MAGOST_BERRY
RABUTA_BERRY NOMEL_BERRY SPELON_BERRY PAMTRE_BERRY WATMEL_BERRY DURIN_BERRY BELUE_BERRY""".split()}


def load_items():
    out, names = {}, {v["name"].upper() for v in E["species"].values()}
    for m in re.finditer(r"\n    \[(ITEM_\w+)\] =\n    \{(.*?)\n    \},", read("src/data/items.h"), re.S):
        k, b = m[1], m[2]
        name = re.search(r'\.name = ITEM_NAME\("([^"]+)"\)', b)
        sort = re.search(r"\.sortType = ITEM_TYPE_(\w+)", b)
        pocket = re.search(r"\.pocket = POCKET_(\w+)", b)
        if not name or not pocket or k in DEAD or k.startswith(("ITEM_TM", "ITEM_HM")): continue
        cat = {"POKE_BALLS": "Bolas", "BERRIES": "Berries"}.get(pocket[1]) or CATS.get(sort[1] if sort else "")
        if k in KEEP: cat = KEEP[k]
        elif pocket[1] == "KEY_ITEMS" or not cat: continue
        d = re.search(r"\.description = (?:COMPOUND_STRING\()?((?:\s*\"[^\"]*\")+)", b)
        desc = " ".join(re.findall(r'"([^"]*)"', d[1])).replace("\\n", " ").replace("  ", " ").strip() if d else ""
        mega = re.search(r"enables (.+?) to", desc)
        if cat == "Mega" and not (mega and mega[1].upper() in names): continue
        out[k] = {"name": name[1], "cat": cat, "desc": desc}
    return out


# dos 50 de antes, os que quase nenhum set do Smogon usa
WEAK = """ATTRACT DIG DOUBLE_TEAM HAIL HYPER_BEAM SAFEGUARD SANDSTORM SECRET_POWER SHOCK_WAVE SKILL_SWAP SNATCH STEEL_WING TORMENT WATER_PULSE""".split()


def load_tms():
    if not SHEET:
        old = json.load(open(os.path.join(DATA, "game.json"), encoding="utf-8"))
        assert set(old["tms"]) == {"ITEM_TM_" + k for k in tm_order}, "a lista de TMs mudou: passe a planilha"
        return old["tms"], old["tutors"]
    by_name = {v["name"]: k for k, v in E["moves"].items()}
    wb = openpyxl.load_workbook(SHEET, read_only=True)
    place = {r[0]: r[7] for r in wb["Bons e raros"].iter_rows(min_row=3, values_only=True)}
    # só os TMs que estão no jogo: os 50 de antes e, desde 28/12, os melhores pelos sets do Smogon, os clássicos e os do Radical Red
    tutors = [m[5:] for m in json.loads(read("src/data/pokemon/special_movesets.json"))["extraTutors"]]
    out, taught = {}, {}
    for r in wb["Todos"].iter_rows(min_row=3, values_only=True):
        k = by_name[r[0]][5:]
        if k in tutors: taught["ITEM_TUTOR_" + k] = {"trees": r[5], "gain": r[6], "place": ""}
        if k in tm_order: out["ITEM_TM_" + k] = [r[5], r[6], place.get(r[0], "") or ("Não precisa" if r[7] == "Não precisa" else "")]
    for k in tm_order: out.setdefault("ITEM_TM_" + k, [None, None, ""])
    return {k: {"trees": a, "gain": b, "place": c, **({"now": 1} if tm_order.index(k[8:]) < 50 else {}), **({"weak": 1} if k[8:] in WEAK else {})} for k, (a, b, c) in out.items()}, taught


# ---- os treinadores
def load_teams():
    """O que só o arquivo dos times sabe (tools/remnant/trainer_teams): a ideia, a ordem no caminho, os pontos, a árvore e a força medida."""
    teams, force = json.loads(read("tools/remnant/trainer_teams/times.json")), json.loads(read("tools/remnant/trainer_teams/forca.json"))
    out = {}
    rival = [t for t in json.loads(read("tools/remnant/trainer_teams/rival/times.json")) if t["id"].startswith("BRENDAN_")]     # (o rival: o mesmo time para os dois)
    force |= {k.replace("BRENDAN", w): v for k, v in json.loads(read("tools/remnant/trainer_teams/rival/forca.json")).items() for w in ("BRENDAN", "MAY")}
    teams += [{**t, "id": t["id"].replace("BRENDAN", w), "last": 1} for t in rival for w in ("BRENDAN", "MAY")]
    names = {"BRASA_MINA": "REMNANT_CROW_BOSS", "BRASA_GYM": "REMNANT_BRASA_GYM"}     # (o BRASA; as duas ao lado do jogador não são lutas contra ele)
    force |= {names[k]: v for k, v in json.loads(read("tools/remnant/trainer_teams/brasa/forca.json")).items()}
    teams += [{**t, "id": names[t["id"]], "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/brasa/times.json")) if t["id"] in names]
    names = {"HOKO_SNORLAX": "REMNANT_FOLD", "HOKO_HITMONTOP": "REMNANT_HOKO_TYROGUE", "HOKO_ROSERADE": "REMNANT_HOKO_BUDEW"}     # (o HOKO: um time para cada Pokémon que ele pode ter roubado)
    force |= {names[k]: v for k, v in json.loads(read("tools/remnant/trainer_teams/hoko/forca.json")).items()}
    teams += [{**t, "id": names[t["id"]], "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/hoko/times.json"))]
    # (os provisórios dos amigos, até cada um mandar o dele; o TARIK é o da segunda Liga)
    force |= json.loads(read("tools/remnant/trainer_teams/amigos/forca.json"))
    teams += [{**t, "idea": ("" if t.get("mine") else "Time provisório, até o amigo mandar o dele. ") + t["idea"], "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/amigos/times.json"))]
    # (os donos dos 5 cofres)
    force |= json.loads(read("tools/remnant/trainer_teams/cofres/forca.json"))
    teams += [{**t, "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/cofres/times.json"))]
    # (a primeira Liga e o MR. GALE: nenhum com a 2ª classe, que o jogador só abre depois dela)
    force |= json.loads(read("tools/remnant/trainer_teams/liga1/forca.json"))
    teams += [{**t, "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/liga1/times.json"))]
    # (a segunda Liga: GILBERT, MAGNUS e CAROLINE de novo, o TARIK está nos amigos, e o BETO, medido em 60 lutas)
    force |= json.loads(read("tools/remnant/trainer_teams/liga2/forca.json")) | {"REMNANT_BETO": {"w": 80, "n": 60}}
    teams += [{**t, "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/liga2/times.json"))]
    teams += [{"idea": "O campeão da segunda Liga.", "hard": False, "kind": "single", **t, "id": "REMNANT_BETO", "last": 1} for t in json.loads(read("tools/remnant/trainer_teams/beto/times.json"))]
    for i, t in enumerate(teams):
        extra = {"idea": t["idea"], "points": max(m["spent"] for m in t["mons"]), "badges": t["badges"], "win": force[t["id"]]["w"]}
        if t["hard"] or t["id"].endswith("_GUARD"): extra["hard"] = 1
        if t["kind"] == "multi": extra["multi"] = 1
        out["TRAINER_" + t["id"]] = (999 if "last" in t else i, extra, [[m["species"], m["state"]["nodes"], m["state"]["choices"], m["state"]["swaps"], m["state"]["role"]] for m in t["mons"]])
    return out


def load_trainers():
    norm = lambda s: re.sub("[^A-Z0-9]", "", s.upper().replace("♀", "F").replace("♂", "M"))
    species = {norm(v["name"]): k for k, v in E["species"].items()}
    species.update({norm(k[8:]): k for k in E["species"]})
    moves = {norm(v["name"]): k for k, v in E["moves"].items()}
    out = {}
    for b in re.split(r"\n(?==== TRAINER_)", "\n" + read("src/data/trainers.party"))[1:]:
        parts = re.sub(r"/\*.*?\*/", "", b, flags=re.S).split("\n\n")
        info = dict(l.split(": ", 1) for l in parts[0].split("\n")[1:] if ": " in l)
        mons, level = [], 0
        for p in parts[1:]:
            lines = [l.strip() for l in p.strip().split("\n") if l.strip()]
            if not lines: continue
            head, _, held = lines[0].partition(" @ ")
            head = re.sub(r"\s*\((M|F)\)$", "", head.strip())
            nick = re.search(r"\(([^)]+)\)$", head)
            sp = species[norm(nick[1] if nick else head)]
            mon = {"sp": sp}
            if held: mon["item"] = held.strip()
            mv = [moves[norm(l[2:])] for l in lines if l.startswith("- ")]
            if mv: mon["moves"] = mv
            for l in lines:
                if l.startswith("Level: "): level = max(level, int(l[7:]))
                if l.endswith(" Nature"): mon["nature"] = l[:-7]
                if l.startswith("Ability: "): mon["ability"] = l[9:]
            mons.append(mon)
        out[re.match(r"=== (TRAINER_\w+) ===", b)[1]] = {"name": info.get("Name", ""), "cls": re.sub(" Frlg$", "", info.get("Class", "")), "mons": mons, "level": level,
                                                         "double": info.get("Double Battle") == "Yes"}
    return out


# as casas onde ficam os vendedores e os tutores novos (31/12)
HOUSES = {"RemnantRoute3_Shack6": "barraco de quem conserta", "RemnantFarmCity_FarmB": "casa do capataz", "RemnantVictoryRoad": "o varredor", "RemnantFavela_Shack2": "barraco com o vendedor", "RemnantFavela_Shack5": "barraco dos CROWS", "RemnantMiningTown_Cabin4": "alojamento dos mineiros", "RemnantRoute7_PumpHouse": "casa de bombas",
          "RemnantTechCity_ServerHall3": "sala de servidores", "RemnantTechCity_MoveRelearner": "casa do MOVE TUTOR", "RemnantRoute8_LinemensCabin": "cabana dos eletricistas", "RemnantWildForest": "canto da floresta",
          "RemnantCapital_MartRooftop": "terraço da loja de departamentos", "RemnantRoute11_Incinerator": "incinerador", "RemnantPortCity_WidowHouse": "casa da viúva", "RemnantPortCity_ClerkHouse": "casa do escriturário",
          "RemnantMoralCity_TravellerHut": "casa do viajante do DRAGONITE", "RemnantMoralCity_Temple": "templo", "RemnantMoralCity_GiverHut": "casa do poleiro", "RemnantVillage_Lab": "laboratório"}

TUTOR_OF = {"os mais fortes": "dos golpes mais fortes", "os dos iniciais": "dos golpes dos iniciais"}


def main():
    items, (tms, tutors), trainers, teams = load_items(), load_tms(), load_trainers(), load_teams()
    groups = json.loads(read("data/maps/map_groups.json"))
    maps = sorted((n for g in groups["group_order"] for n in groups[g] if n.startswith("Remnant")), key=lambda n: place_of(n)[0])
    places, seen, odd = {}, set(), []
    # (desde 30/12 as bolas, mercadores e tutores novos ficam em data/scripts/remnant_items.inc, com o nome do mapa no rótulo,
    #  e tools/remnant/items_place/lugares.json diz o HM de cada "difícil" e quem cobra o quê nos tutores)
    extra_src = read("data/scripts/remnant_items.inc") if os.path.exists(os.path.join(GAME, "data/scripts/remnant_items.inc")) else ""
    xbody = {a: b for a, b in re.findall(r"^(\w+)::?\n(.*?)(?=^\w+::?$|\Z)", extra_src, re.S | re.M)}
    lug = json.loads(read("tools/remnant/items_place/lugares.json")) if os.path.exists(os.path.join(GAME, "tools/remnant/items_place/lugares.json")) else []
    how = {(l["map"], l.get("x"), l.get("y")): ("" if l.get("challenge") else "atrás de ") + l["how"].split(", e dá também")[0] for l in lug if l.get("how")}
    for n in maps:
        order, short = place_of(n)
        m = json.loads(read(f"data/maps/{n}/map.json"))
        path = f"data/maps/{n}/scripts.inc"
        s = read(path) if os.path.exists(os.path.join(GAME, path)) else ""
        gym = "_Gym" in n
        title = secs.get(m["region_map_section"], "") + (" · ginásio" if gym else "")
        p = places.setdefault(title, {"name": title, "spots": [], "shops": [], "trainers": [], "map": n})
        part = "fundo do rio" if short == "RiverUnderwater" else FLOORS.get(short.split("_")[-1], "") if "_" in short else ""
        where = lambda x, y: ", ".join(filter(None, [part, corner(m, x, y)]))
        body = {a: b for a, b in re.findall(r"^(\w+)::?\n(.*?)(?=^\w+::?$|\Z)", s, re.S | re.M)}
        mine = {o["script"] for o in m["object_events"] if o["script"].startswith("RemnantItems_")}
        body.update({k: v for k, v in xbody.items() if k in mine or any(k.startswith(x + "_") for x in mine)})
        for o in m["object_events"]:
            f = re.search(r"finditem (\w+)(?:, (\d+))?", body.get(o["script"], "") + body.get(o["script"] + "_Take", ""))     # (_Take: a coisa de um desafio, depois da luta)
            f = f or re.search(r"setvar VAR_0x8009, (ITEM_\w+)()\n\tgoto RemnantItems_Mega_Take", body.get(o["script"], ""))     # (as Mega Stones, desde 01/01)
            hm = how.get((n, o["x"], o["y"]), "")
            if f: p["spots"].append({"id": o["flag"], "kind": "difícil" if hm else "chão", "item": item(f[1]), "where": where(o["x"], o["y"]) + (f", {hm}" if hm else ""), **({"n": int(f[2])} if f[2] else {})})
            g = re.search(r"giveitem (\w+)", body.get(o["script"] + "_Take", ""))     # (o segundo prêmio do cofre da rota)
            if f and g: p["spots"].append({"id": o["flag"] + ":2", "kind": "difícil", "item": item(g[1]), "where": where(o["x"], o["y"]) + ", segundo prêmio do cofre da rota"})
        for b in m["bg_events"]:
            if b["type"] == "hidden_item":
                hm = how.get((n, b["x"], b["y"]), "")
                p["spots"].append({"id": b["flag"], "kind": "escondido", "item": item(b["item"]), "where": where(b["x"], b["y"]) + (f", {hm}" if hm else "")})
        for l in lug:                                   # (os tutores: um "presente" por golpe)
            if l["map"] == n and l["kind"] == "tutor":
                for mv in l["moves"]:
                    p["spots"].append({"id": f"tutor:{n}:{mv[5:]}", "kind": "presente", "item": ("ITEM_TM_" + mv[5:]) if ("ITEM_TM_" + mv[5:]) in tms else "ITEM_TUTOR_" + mv[5:],
                                       "where": f"Tutor {TUTOR_OF.get(l['type'], 'de ' + l['type'])} ({HOUSES[n]}), ¥{l['price'][mv]:,} cada vez" + (", depois da Liga" if l.get("after_league") else "")})
            if l["map"] == n and l["kind"] == "canteiro":
                p["spots"].append({"id": f"canteiro:{n[7:]}:{l['x']}:{l['y']}", "kind": "canteiro", "item": item(l["thing"]), "where": where(l["x"], l["y"])})
            if l["map"] == n and l["kind"] == "confere":
                p["spots"] += [{"id": f"confere:{i[5:]}", "kind": "presente", "item": i, "where": f"Alguém dá a quem tem no time {l['asks']}" + (f" ({part})" if part else "")} for i in l["items"]]
            if l["map"] == n and l["kind"] == "líder":
                p["spots"].append({"id": f"lider:{l['name']}", "kind": "presente", "item": l["thing"], "where": f"{l['name']} dá {'quando perde, depois da Liga' if l['battle'] else 'a quem já venceu a Liga'}" + (f" ({part})" if part else "")})
            if l["map"] == n and l["kind"] == "treinador":
                p["spots"].append({"id": f"mega:{l['trainer'][8:]}", "kind": "presente", "item": l["thing"], "where": (f"Quem vence {l['name'].replace(' & ', ' e ')}, {'que usam' if ' & ' in l['name'] else 'que usa'} a Mega" + (", depois da Liga" if l["name"] == "BRASA" else "")) + (f" ({part})" if part else "")})
        for lab, text in body.items():
            g = re.search(r"giveitem (\w+)", text)
            if g and lab in GIFTS: p["spots"].append({"id": lab, "kind": "presente", "item": item(g[1]), "where": GIFTS[lab]})
            stock = re.findall(r"\.2byte (ITEM_\w+)", text)
            if stock: p["shops"].append({"id": lab, "name": SHOPS.get(lab, f"{'Mercador de TMs' if 'ITEM_TM_' in text else 'Equipáveis'} ({HOUSES.get(n, 'na rua')})" if lab.startswith("RemnantItems_") else "Loja"), "items": [item(i) for i in stock if i != "ITEM_NONE"]})
        for line in s.split("\n"):
            if not re.search(r"trainerbattle|multi_", line): continue
            for t in re.findall(r"TRAINER_[A-Z0-9_]+", line):
                if t not in trainers or t in seen: continue
                seen.add(t)
                d = trainers[t]
                r = re.match(r"TRAINER_(MAY|BRENDAN)_(\w+)_(TREECKO|MUDKIP|TORCHIC)$", t)
                note = f"se você escolheu {PICK[r[3]]}" if r else ""
                twin = r and next((x for x in p["trainers"] if x["note"] == note and [{k: v for k, v in m.items() if k != "tree"} for m in x["mons"]] == d["mons"]), None)
                if twin: twin["ids"].append(t[8:]); continue
                p["trainers"].append({"ids": [t[8:]], "name": "RIVAL" if r else d["name"], "cls": "" if r else d["cls"], "note": note, "level": d["level"], "mons": d["mons"],
                                      **({"double": 1} if d["double"] else {})})
                if t in teams:          # (o número da ordem sai antes de gravar, como o level)
                    n, extra, trees = teams[t]
                    assert [x[0] for x in trees] == [x["sp"] for x in d["mons"]], (t, "times.json e trainers.party não batem: rode apply.py no jogo")
                    p["trainers"][-1].update(extra, n=n, mons=[{**x, "tree": y[1:]} for x, y in zip(d["mons"], trees)])
    src = read("src/shop.c")
    for place, name, var in (("BARTER TOWN", "SWAP HALL (peças únicas e caras)", "sSwapHallStock"), ("HARBORAGE PORT", "Leilão, um lote por insígnia", "sAuctionStock"),
                             ("HARBORAGE PORT", "Mega Stones, uma de cada (casa do escriturário)", "sStoneStock"),
                             ("SEREN TOWN", "Mega Stones de lendários, uma de cada (casa da senhora que era rica)", "sLegendStoneStock")):
        rows = re.findall(r"\{(ITEM_\w+),\s*(\d+)", re.search(var + r"\[.*?\};", src, re.S)[0])
        places[place]["shops"].append({"id": var, "name": name, "items": [a for a, _ in rows], "prices": [int(b) for _, b in rows]})
    out = [p for p in places.values() if p["name"] and (p["spots"] or p["shops"] or p["trainers"])]
    for p in out:
        # na ordem em que se encontra cada um; os outros (líder, rival, chefes), depois. Nem a ordem nem o level vão para o site
        p["trainers"].sort(key=lambda t: (t.get("n", 999), t["level"]))
        for t in p["trainers"]: del t["level"]; t.pop("n", 0)
        for n in {(t["name"], t["cls"]) for t in p["trainers"] if not t["note"]}:     # (o mesmo treinador com mais de um time)
            same = [t for t in p["trainers"] if (t["name"], t["cls"]) == n and not t["note"]]
            for i, t in enumerate(same): t["note"] = "revanche, depois da Liga" if t["ids"][0] in ("ROXANNE_2", "JUAN_2", "WATTSON_2", "WINONA_2", "TATE_AND_LIZA_2") else "primeira luta" if t["ids"][0] in ("ROXANNE_1", "JUAN_1", "WATTSON_1", "WINONA_1", "TATE_AND_LIZA_1") else f"time {i + 1} de {len(same)}" if len(same) > 1 else ""
        for i in [s["item"] for s in p["spots"]] + [i for s in p["shops"] for i in s["items"]]:
            if i not in items and i not in tms and i not in tutors: odd.append(i)
    # os golpes que cada um aprende na série (só para a lista de golpes dos treinadores), por número
    learn = json.loads(read("src/data/pokemon/all_learnables.json"))
    names = sorted(E["moves"])
    num = {k: i for i, k in enumerate(names)}
    alias = {k: next((a for a in (k[8:], k[8:].split("_")[0], k[8:] + "_NORMAL") if a in learn), None) for k in E["species"]}
    print("sem golpes:", [k for k, a in alias.items() if not a])
    learns = {k: sorted(num[m] for m in learn[a] if m in num) for k, a in alias.items() if a}
    json.dump({"moves": names, "learns": learns, "items": items, "tms": tms, "tutors": tutors, "places": out}, open(os.path.join(DATA, "game.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(len(items), "itens,", len(tms), "TMs,", len(tutors), "tutores,", sum(len(p["spots"]) for p in out), "vagas,", sum(len(p["shops"]) for p in out), "lojas,",
          sum(len(p["trainers"]) for p in out), "treinadores; fora da lista:", sorted(set(odd)))
    for p in out: print(p["name"], p["map"], len(p["spots"]), len(p["shops"]), len(p["trainers"]))


main()
