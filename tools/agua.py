"""Surf, GOOD ROD e SUPER ROD de todos os lugares. Village, Route1, Route7 e WildForest são dele (export de 2026-12-28); os
outros seguem o esquema dele ("os meus tao melhor"): só Pokémon de água, de rio e de mar misturados, primeiras formas nas vagas
comuns, evoluídos e fortes (rank do Smogon) nas raras, e lugares bem diferentes entre si. O mato fica com ele.

    python3 tools/agua.py [porta]      # põe na planilha pelo "Abrir Remnant" no ar; só preenche partes vazias
    python3 tools/agua.py site [porta] # escreve data/agua.json, com que o site público começa (js/wild.js): a planilha inteira, com o
                                       # mato e os pontos dele (pedido dele, 2026-12-29), e o plano daqui onde ela está vazia
"""
import json, os, sys, urllib.request
SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN = """
Village: CARVANHA SEEL GOLDUCK LUMINEON OCTILLERY | MAGIKARP STARYU CLAMPERL | MAGIKARP SPHEAL SEAKING HUNTAIL GOREBYSS
Route1: GOLDEEN TENTACOOL MANTYKE CORSOLA SHELLOS_WEST | MAGIKARP CARVANHA REMORAID | WAILMER KRABBY STARYU HORSEA DRATINI
Market: LOTAD SURSKIT BUIZEL LOMBRE MASQUERAIN | MAGIKARP POLIWAG CORPHISH | GOLDEEN BARBOACH LUVDISC CLAMPERL FEEBAS
Route2: WOOPER PSYDUCK MARILL QUAGSIRE AZUMARILL | MAGIKARP GOLDEEN SHELLDER | BARBOACH TENTACOOL CORPHISH WHISCASH GYARADOS
FarmCity: POLIWAG BIDOOF SURSKIT BIBAREL POLIWHIRL | MAGIKARP KRABBY LUVDISC | REMORAID FINNEON CORPHISH LUMINEON CRAWDAUNT
Favela: TENTACOOL WINGULL SHELLOS_WEST QWILFISH TENTACRUEL | MAGIKARP BARBOACH CARVANHA | CORPHISH KRABBY REMORAID OCTILLERY SHARPEDO
Favela_Tunnel: WOOPER TENTACOOL CHINCHOU QUAGSIRE RELICANTH | MAGIKARP BARBOACH CLAMPERL | SHELLDER HORSEA WHISCASH HUNTAIL CLOYSTER
Route4: PSYDUCK FINNEON SEEL DEWGONG SLOWPOKE | MAGIKARP CORPHISH CHINCHOU | CARVANHA CLAMPERL QWILFISH GOREBYSS CRAWDAUNT
Route5: BUIZEL WINGULL SHELLOS_WEST FLOATZEL GASTRODON_WEST | MAGIKARP BARBOACH HORSEA | POLIWAG SHELLDER WHISCASH SEADRA GYARADOS
MiningTown: WAILMER TENTACOOL CORSOLA KINGLER RELICANTH | MAGIKARP STARYU CORPHISH | CARVANHA REMORAID SHELLDER CLOYSTER STARMIE
Route6: CARVANHA TENTACOOL SHELLOS_WEST QWILFISH TENTACRUEL | MAGIKARP BARBOACH REMORAID | CORPHISH FINNEON OCTILLERY SHARPEDO CRAWDAUNT
Sanitation: LOTAD PSYDUCK MARILL GOLDUCK AZUMARILL | MAGIKARP GOLDEEN FEEBAS | POLIWAG LUVDISC SEAKING POLIWHIRL MILOTIC
Route7: WINGULL CHINCHOU KRABBY HORSEA STARYU | MAGIKARP GOLDEEN CORSOLA | WAILMER CORPHISH LUVDISC QWILFISH SHELLDER
PowerPlant: BUIZEL CHINCHOU KRABBY FLOATZEL LANTURN | MAGIKARP REMORAID STARYU | TENTACOOL HORSEA QWILFISH SEADRA STARMIE
Route8: POLIWAG WINGULL CHINCHOU LANTURN PELIPPER | MAGIKARP GOLDEEN SHELLDER | CORPHISH STARYU SEAKING CLOYSTER GYARADOS
Route9: SPHEAL PSYDUCK SEALEO SLOWPOKE SLOWBRO | MAGIKARP KRABBY CLAMPERL | FINNEON BARBOACH LUMINEON HUNTAIL KINGLER
Route10: SURSKIT SEEL MARILL MASQUERAIN AZUMARILL | MAGIKARP POLIWAG LUVDISC | GOLDEEN REMORAID CORSOLA OCTILLERY POLITOED
Capital: GOLDEEN LOTAD MANTYKE LUDICOLO LAPRAS | MAGIKARP LUVDISC FEEBAS | FINNEON CLAMPERL LUMINEON GOREBYSS MILOTIC
Route12: TENTACOOL WINGULL KRABBY PELIPPER LAPRAS | MAGIKARP SHELLDER STARYU | HORSEA CORSOLA KINGLER CLOYSTER STARMIE
PortCity: WINGULL WAILMER MANTYKE TENTACRUEL MANTINE | MAGIKARP REMORAID QWILFISH | CARVANHA LUVDISC OCTILLERY SEADRA SHARPEDO
Route16: SPHEAL SEEL SEALEO DEWGONG WALREIN | MAGIKARP FINNEON HORSEA | SHELLDER CLAMPERL LUMINEON GOREBYSS KINGDRA
River: BUIZEL PSYDUCK LOMBRE FLOATZEL LUDICOLO | MAGIKARP BARBOACH GOLDEEN | CORPHISH POLIWHIRL SEAKING WHISCASH GYARADOS
RiverUnderwater: CHINCHOU CLAMPERL RELICANTH HUNTAIL GOREBYSS
Tailrace: BUIZEL CHINCHOU FLOATZEL LANTURN STARMIE | MAGIKARP KRABBY CARVANHA | TENTACOOL STARYU QWILFISH KINGLER TENTACRUEL
Route13: MARILL WOOPER BIBAREL QUAGSIRE AZUMARILL | MAGIKARP POLIWAG CORPHISH | GOLDEEN POLIWHIRL SEAKING POLIWRATH POLITOED
WildForest: FINNEON STARYU MANTINE STARMIE LAPRAS | REMORAID BARBOACH FEEBAS | POLIWHIRL SEAKING DRATINI MILOTIC CLOYSTER
Route14: WINGULL MASQUERAIN MANTINE PELIPPER DRAGONAIR | MAGIKARP GOLDEEN DRATINI | HORSEA POLIWHIRL SEAKING SEADRA GYARADOS
MoralCity: SLOWPOKE GOLDUCK DEWGONG SLOWKING SLOWBRO | MAGIKARP FEEBAS DRATINI | LUVDISC CORSOLA LUMINEON DRAGONAIR MILOTIC
Stairway: MASQUERAIN PELIPPER LUDICOLO MANTINE LAPRAS | MAGIKARP CHINCHOU DRATINI | STARYU SEADRA DRAGONAIR STARMIE GYARADOS
VictoryRoad: GOLDUCK FLOATZEL QUAGSIRE SLOWBRO POLIWRATH | MAGIKARP CARVANHA CORPHISH | WHISCASH SEAKING CRAWDAUNT SHARPEDO GYARADOS
VictoryRoad_CaveB1F: GOLDUCK LANTURN TENTACRUEL WAILORD WALREIN | MAGIKARP REMORAID HORSEA | OCTILLERY LUMINEON CLOYSTER MILOTIC KINGDRA
Sanitation_Grotto: SEEL CHINCHOU SEALEO DEWGONG LAPRAS | MAGIKARP BARBOACH CLAMPERL | SHELLDER WHISCASH LANTURN HUNTAIL CLOYSTER
Sanitation_Underwater: CLAMPERL HORSEA SEADRA RELICANTH KINGDRA
SoiledLake: TENTACOOL SHELLOS_WEST QUAGSIRE GASTRODON_WEST TENTACRUEL | MAGIKARP BARBOACH CARVANHA | CORPHISH QWILFISH WHISCASH CRAWDAUNT MILOTIC
"""
KINDS = ("surf", "good", "super")


def plan():
    W = json.load(open(f"{SITE}/data/wild.json")); E = json.load(open(f"{SITE}/data/engine.json"))["species"]; out = {}
    for line in PLAN.strip().splitlines():
        name, rest = line.split(": "); parts = [["SPECIES_" + x for x in p.split()] for p in rest.split("|")]
        out["Remnant" + name] = dict(zip(KINDS, parts))
    for p in W["places"]:                                 # (nenhuma água sem ninguém, nenhuma vaga sobrando)
        need = {k: len(W["rates"][k]) for k in p["now"] if k != "mato"}
        assert {k: len(v) for k, v in out.get(p["id"], {}).items()} == need, (p["id"], need)
    for i, d in out.items():
        for k, v in d.items(): assert not any(W["other"].get(s) == "inicial" for s in v), (i, k)     # (inicial não aparece em rota, pedido dele)
        for k, v in d.items(): assert all(s in E for s in v) and len(set(v)) == len(v), (i, k)
    out["RemnantMoralCity_Temple"] = {"mato": ["SPECIES_UNOWN"] * 12}      # (só ele no templo do MEW, pedido dele)
    return out


if __name__ == "__main__" and sys.argv[1:2] == ["site"]:
    import hashlib
    w = json.load(urllib.request.urlopen(f"http://localhost:{sys.argv[2] if len(sys.argv) > 2 else 8123}/planilha"))["dados"]["wild"]
    p = plan(); W = json.load(open(f"{SITE}/data/wild.json"))
    for q in W["places"]:
        for k in q["now"]:
            s = w["plan"].get(q["id"], {}).get(k) or []
            if any(s): assert len(s) == len(W["rates"][k]) and not any(W["other"].get(x) == "inicial" for x in s), (q["id"], k); p.setdefault(q["id"], {})[k] = s
    pts = w["pts"]; v = hashlib.md5(json.dumps([p, pts], sort_keys=True).encode()).hexdigest()[:8]
    import subprocess                                    # (a que está no ar vai junto: quem não mexeu nela recebe a nova)
    was = json.loads(subprocess.check_output(["git", "show", "origin/main:data/agua.json"], cwd=SITE))
    if was["version"] == v: sys.exit("igual")
    olds = []                                            # (todas as que já estiveram no ar: quem não abria o site há dias também recebe)
    for c in subprocess.check_output(["git", "log", "origin/main", "--format=%h", "--", "data/agua.json"], cwd=SITE, text=True).split():
        o = json.loads(subprocess.check_output(["git", "show", c + ":data/agua.json"], cwd=SITE))["plan"]
        if o not in olds: olds.append(o)
    json.dump({"version": v, "plan": p, "pts": pts, "old": olds, "oldPts": was.get("pts", {})}, open(f"{SITE}/data/agua.json", "w"), separators=(",", ":")); print("data/agua.json", v)
elif __name__ == "__main__":
    at = f"http://localhost:{sys.argv[1] if len(sys.argv) > 1 else 8123}/planilha"
    d = json.load(urllib.request.urlopen(at)); w = (d["dados"] or {}).get("wild") or {"plan": {}, "pts": {}, "auto": {}}; n = 0
    for i, ks in plan().items():
        for k, v in ks.items():
            if any(w["plan"].get(i, {}).get(k) or []): print("já tinha:", i, k); continue
            w["plan"].setdefault(i, {})[k] = v; n += len(v)
    q = urllib.request.Request(at, json.dumps({"aba": "wild", "dados": w, "quando": d["quando"]}).encode(), {"Content-Type": "application/json"})
    print(n, "vagas", json.load(urllib.request.urlopen(q)))
