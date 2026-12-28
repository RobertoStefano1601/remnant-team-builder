"""O site no computador, salvando na planilha do projeto (pedido dele, 2026-12-28).

    python3 tools/planilha.py [porta]            # ou dois cliques em "Abrir Remnant.command"

Serve o site e guarda o que é montado em Selvagens, Itens e TMs e Treinadores em pokemon-remnant/docs/remnant/jogo.xlsx.
GET /planilha devolve o que está nela; POST /planilha {aba, dados, quando} troca as folhas daquela aba. Em todas as folhas vale
o mesmo: "Hoje no jogo" é só para olhar e a coluna "Novo" é a que conta; vazia = fica como está (nos selvagens, vaga por
preencher), "-" = tira. As folhas que não são daqui ficam como estão.
"""
import difflib, json, os, re, shutil, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.environ.get("REMNANT_PLANILHA") or os.path.join(SITE, "..", "pokemon-remnant", "docs", "remnant", "jogo.xlsx")
read = lambda f: json.load(open(os.path.join(SITE, "data", f), encoding="utf8"))
E, G, W = read("engine.json"), read("game.json"), read("wild.json")
KINDS = {"mato": "Mato ou chão", "surf": "Surf", "good": "GOOD ROD", "super": "SUPER ROD"}
SHEETS = {
    "wild": {"Selvagens": ["Lugar", "Parte", "Chance", "Hoje no jogo", "Novo", "Sugestão", "Código"],
             "Pontos de árvore": ["Lugar", "Hoje: de", "Hoje: a", "Novo: de", "Novo: a", "Código"]},
    "items": {"Itens e TMs": ["Lugar", "Tipo", "Onde", "Hoje no jogo", "Novo", "Obstáculo", "Observação", "Código"]},
    "trainers": {"Treinadores": ["Lugar", "Treinador", "Vaga", "Hoje no jogo", "Novo", "Item", "Golpe 1", "Golpe 2", "Golpe 3", "Golpe 4", "Nature", "Habilidade", "Código"]},
}
EDIT = {"Obstáculo", "Novo", "Novo: de", "Novo: a", "Observação", "Item", "Golpe 1", "Golpe 2", "Golpe 3", "Golpe 4", "Nature", "Habilidade"}
WIDE = {"Lugar": 26, "Treinador": 26, "Onde": 30, "Hoje no jogo": 34, "Novo": 24, "Observação": 40, "Obstáculo": 16, "Código": 44, "Tipo": 12, "Parte": 15, "Item": 18, "Habilidade": 18}

HMS = ["ROCK SMASH", "SURF", "FLASH", "DIVE", "WATERFALL", "STRENGTH", "CUT"]        # (o que fica entre o jogador e um item "difícil"; js/items.js)
SPECIES = {k: v["name"] for k, v in E["species"].items()}
MOVES = {k: v["name"] for k, v in E["moves"].items()}
ITEMS = {k: v["name"] for k, v in G["items"].items()}
THINGS = {**ITEMS, **{k: "TM " + MOVES["MOVE_" + k[8:]] for k in G["tms"]}, **{k: "Tutor de " + MOVES["MOVE_" + k[11:]] for k in G["tutors"]}}
back = lambda d, cut: {**{k[cut:].lower(): k for k in d}, **{v.lower(): k for k, v in d.items()}}
BY_SPECIES, BY_MOVE, BY_THING = back(SPECIES, 8), back(MOVES, 5), back(THINGS, 5)
ITEM_NAME = {v.lower(): v for v in ITEMS.values()}
ABILITY = {v["name"].lower(): v["name"] for v in E["abilities"].values()}
NATURES = {n.lower(): n for n in re.findall(r'"(\w+)"', re.search(r"NATURES = \[(.*?)\]", open(os.path.join(SITE, "js", "engine.js"), encoding="utf8").read(), re.S)[1])}


def thing(k): return "-" if k == "-" else THINGS.get(k, k)


def pairs(old, new, same=lambda x: x):
    """[(o de hoje, o novo)]: novo None = igual, "-" = sai; hoje None = entra a mais, na ordem"""
    out = []
    for op, a, b, c, d in difflib.SequenceMatcher(None, [same(x) for x in old], [same(x) for x in new], False).get_opcodes():
        if op == "equal": out += [(x, None) for x in old[a:b]]; continue
        for i in range(max(b - a, d - c)): out.append((old[a + i] if a + i < b else None, new[c + i] if c + i < d else "-"))
    return out


def mon_key(m): return (m["sp"], (m.get("item") or "").lower(), tuple(x for x in m.get("moves") or [] if x), m.get("nature") or "", m.get("ability") or "")


def mon_text(m):
    more = [m.get("item") or "", ", ".join(MOVES.get(x, x) for x in m.get("moves") or [] if x)]
    return SPECIES[m["sp"]] + "".join(f" · {x}" for x in more if x)


# ---- o que vai para cada folha
def rows(tab, d):
    d = d or {}
    if tab == "wild":
        plan, pts, auto = d.get("plan") or {}, d.get("pts") or {}, d.get("auto") or {}; a, b = [], []
        for p in W["places"]:
            name = p["name"] + (f" ({p['note']})" if p["note"] else "")
            for k, now in p["now"].items():
                new = plan.get(p["id"], {}).get(k) or []
                for i, rate in enumerate(W["rates"][k]):
                    s = new[i] if i < len(new) else ""; o = now[i] if i < len(now) else ""
                    a.append([name, "Chão" if k == "mato" and p["indoor"] else "Mato" if k == "mato" else KINDS[k], rate / 100, SPECIES.get(o, o[8:]), SPECIES.get(s, ""),
                              "sim" if s and auto.get(f"{p['id']}:{k}:{i}:{s}") else "", f"{p['id']}:{k}:{i + 1}"])
            n = pts.get(p["id"]) or ["", ""]
            b.append([name, *p["points"], *n, p["id"]])
        return {"Selvagens": a, "Pontos de árvore": b}
    if tab == "items":
        spots, shops, extra = d.get("spots") or {}, d.get("shops") or {}, d.get("extra") or {}; a = []
        for p in G["places"]:
            for s in p["spots"]: a.append([p["name"], s["kind"], s["where"], thing(s["item"]), thing(spots[s["id"]]) if s["id"] in spots else "", "", "", "vaga:" + s["id"]])
            for s in p["shops"]:
                new = shops.get(s["id"]); new = s["items"] if new is None else new
                a += [[p["name"], "loja", s["name"], thing(o) if o else "", "" if n is None else thing(n), "", "", "loja:" + s["id"]] for o, n in pairs(s["items"], new)]
                a.append([p["name"], "loja", s["name"], "", "", "", "", "loja:" + s["id"]])
            have = extra.get(p["map"]) or []
            a += [[p["name"], "novo", "", "", thing(x["item"]), "", x.get("note") or "", "novo:" + p["map"]] for x in have]
            a += [[p["name"], "novo", "", "", "", "", "", "novo:" + p["map"]] for _ in range(2)]
            a += [[p["name"], "difícil", "", "", thing(x["item"]), (x.get("hm") or "").replace("_", " "), x.get("note") or "", "dificil:" + p["map"]] for x in (d.get("hard") or {}).get(p["map"]) or []]
            a += [[p["name"], "difícil", "", "", "", "", "", "dificil:" + p["map"]] for _ in range(2)]
        return {"Itens e TMs": a}
    a = []
    for p in G["places"]:
        for t in p["trainers"]:
            new = d.get(t["ids"][0]); q = pairs(t["mons"], t["mons"] if new is None else new, mon_key)
            q += [(None, None)] * (6 - len(q))
            for i, (o, n) in enumerate(q):
                r = [""] * 8
                if n == "-": r[0] = "-"
                elif n:
                    mv = [MOVES.get(x, x) for x in n.get("moves") or [] if x][:4]
                    r = [SPECIES[n["sp"]], n.get("item") or "", *mv, *[""] * (4 - len(mv)), n.get("nature") or "", n.get("ability") or ""]
                a.append([p["name"], f"{t['cls']} {t['name']}".strip() + (f" ({t['note']})" if t["note"] else ""), i + 1, mon_text(o) if o else "", *r, t["ids"][0]])
    return {"Treinadores": a}


def fill(ws, head, data):
    ws.append(head)
    for r in data: ws.append([x if x != "" else None for x in r])
    ws.freeze_panes = "A2"; ws.auto_filter.ref = f"A1:{get_column_letter(len(head))}{len(data) + 1}"
    dark, soft, gray = PatternFill("solid", fgColor="26312C"), PatternFill("solid", fgColor="FFF4DC"), Font(color="888888")
    for i, h in enumerate(head, 1):
        c = ws.cell(1, i); c.font = Font(bold=True, color="F0E8D0"); c.fill = dark; c.alignment = Alignment(vertical="center")
        ws.column_dimensions[get_column_letter(i)].width = WIDE.get(h, 12)
        for y in range(2, len(data) + 2):
            c = ws.cell(y, i)
            if h in EDIT: c.fill = soft
            elif h in ("Hoje no jogo", "Código"): c.font = gray
            if h == "Chance": c.number_format = "0%"


# ---- o que está escrito nela
def table(wb, name, bad):
    if name not in wb.sheetnames: return
    it = wb[name].iter_rows(values_only=True); head = [str(h or "").strip() for h in next(it, [])]
    lost = [h for h in next(v for v in SHEETS.values() if name in v)[name] if h not in head and h != "Obstáculo"]
    if lost: raise ValueError(f"a folha {name} está sem a coluna {', '.join(lost)}")
    for n, r in enumerate(it, 2):
        v = {h: "" if x is None else x if isinstance(x, (int, float)) else str(x).strip() for h, x in zip(head, r) if h}
        if v["Código"]: yield v, (lambda what, n=n: bad.append(f"{name}, linha {n}: {what}"))
        elif any(v.get(h) not in ("", None) for h in EDIT if h in v): bad.append(f"{name}, linha {n}: falta o Código")


def parse(wb):
    bad = []; plan, pts, auto = {}, {}, {}
    look = lambda d, x, no: d.get(str(x).lower()) or no(x)
    places = {p["id"]: p for p in W["places"]}
    for v, no in table(wb, "Selvagens", bad):
        if not v["Novo"] or v["Novo"] == "-": continue
        try: pid, k, i = v["Código"].split(":"); i = int(i) - 1; places[pid]["now"][k]; assert 0 <= i < len(W["rates"][k])
        except (ValueError, KeyError, AssertionError): no(v["Código"]); continue
        s = look(BY_SPECIES, v["Novo"], no)
        if not s: continue
        plan.setdefault(pid, {}).setdefault(k, [""] * len(W["rates"][k]))[i] = s
        if str(v["Sugestão"]).lower() == "sim": auto[f"{pid}:{k}:{i}:{s}"] = 1
    for v, no in table(wb, "Pontos de árvore", bad):
        a, b = v["Novo: de"], v["Novo: a"]; p = places.get(v["Código"])
        if a == "" and b == "": continue
        if not p: no(v["Código"]); continue
        a = p["points"][0] if a == "" else a; b = p["points"][1] if b == "" else b
        if not all(isinstance(x, (int, float)) and x == int(x) for x in (a, b)) or not 0 <= a <= b <= 9: no(f"pontos {a} a {b}"); continue
        if [a, b] != p["points"]: pts[p["id"]] = [int(a), int(b)]
    spot = {s["id"]: s for p in G["places"] for s in p["spots"]}; shop = {s["id"]: s for p in G["places"] for s in p["shops"]}
    maps = {p["map"] for p in G["places"]}; items = {"spots": {}, "shops": {}, "extra": {}, "hard": {}}; stock = {}
    for v, no in table(wb, "Itens e TMs", bad):
        kind, _, i = v["Código"].partition(":"); new = str(v["Novo"])
        k = "-" if new == "-" else look(BY_THING, new, no) if new else ""
        if kind == "loja" and i in shop:
            old = BY_THING.get(str(v["Hoje no jogo"]).lower(), "")
            x = k if new else old
            if new and not k: x = old                     # (não entendi: fica o de hoje)
            if x and x != "-" and x not in stock.setdefault(i, []): stock[i].append(x)
            stock.setdefault(i, [])
        elif not new or not k: continue
        elif kind == "vaga" and i in spot:
            if k.startswith("ITEM_TUTOR_"): no("tutor é uma pessoa: ponha numa linha \"novo\"")
            elif k != spot[i]["item"]: items["spots"][i] = k
        elif kind == "novo" and i in maps:
            if k != "-": items["extra"].setdefault(i, []).append({"item": k, "note": re.sub(r"[|\n]", " ", str(v["Observação"]))})
        elif kind == "dificil" and i in maps:
            hm = str(v.get("Obstáculo") or "").upper().replace("_", " ")
            if hm and hm not in HMS: no(f"obstáculo {hm}"); hm = ""
            if k != "-": items["hard"].setdefault(i, []).append({"item": k, "hm": hm.replace(" ", "_"), "note": re.sub(r"[|\n]", " ", str(v["Observação"]))})
        else: no(v["Código"])
    items["shops"] = {i: l for i, l in stock.items() if l != shop[i]["items"]}
    team = {t["ids"][0]: t for p in G["places"] for t in p["trainers"]}; teams, turn = {}, {}
    for v, no in table(wb, "Treinadores", bad):
        i = v["Código"]
        if i not in team: no(i); continue
        # (os de hoje entram pela ordem das linhas que têm um)
        old = None
        if v["Hoje no jogo"]:
            n = turn[i] = turn.get(i, -1) + 1; old = team[i]["mons"][n] if n < len(team[i]["mons"]) else None
        lst = teams.setdefault(i, []); new = str(v["Novo"]); s = new and new != "-" and look(BY_SPECIES, new, no)
        extra = any(v[h] != "" for h in ("Item", "Golpe 1", "Golpe 2", "Golpe 3", "Golpe 4", "Nature", "Habilidade"))
        if new == "-": continue
        if not s:
            if new or not extra or not old:
                if extra and not old and not new: no("falta o Pokémon em Novo")
                if old: lst.append(old)
                continue
            s = old["sp"]                                 # (só o item, os golpes… do mesmo Pokémon)
        m = {"sp": s}
        for h, f, d in (("Item", "item", ITEM_NAME), ("Nature", "nature", NATURES), ("Habilidade", "ability", ABILITY)):
            x = v[h] != "" and look(d, v[h], no)
            if x: m[f] = x
        mv = [x for x in (look(BY_MOVE, v[f"Golpe {n}"], no) for n in range(1, 5) if v[f"Golpe {n}"] != "") if x]
        if mv: m["moves"] = list(dict.fromkeys(mv))
        if not new:                                       # (o que não foi escrito continua o dele)
            m = {**{f: x for f, x in old.items() if f != "sp"}, **m}
        if len(lst) < 6: lst.append(m)
        else: no("o time já tem 6")
    teams = {i: l for i, l in teams.items() if l and [mon_key(m) for m in l] != [mon_key(m) for m in team[i]["mons"]]}
    return {"wild": {"plan": plan, "pts": pts, "auto": auto}, "items": items, "trainers": teams}, bad


# ---- o arquivo
LOCK = threading.Lock(); mine = [None]
stamp = lambda: str(os.stat(FILE).st_mtime_ns) if os.path.exists(FILE) else ""
def in_excel(): return os.path.exists(os.path.join(os.path.dirname(FILE), "~$" + os.path.basename(FILE)))


def load():
    if not os.path.exists(FILE): return {"quando": "", "dados": None, "erros": []}
    when = stamp(); data, bad = parse(openpyxl.load_workbook(FILE))
    return {"quando": when, "dados": data, "erros": bad}


def store(tab, data):
    wb = openpyxl.load_workbook(FILE) if os.path.exists(FILE) else openpyxl.Workbook()
    if not os.path.exists(FILE): wb.remove(wb.active)
    elif mine[0] != stamp():                              # (mexido no Excel desde a última vez: guarda como estava)
        shutil.copy2(FILE, FILE[:-5] + "_antes.xlsx")
    order = [n for t in SHEETS.values() for n in t]
    for t in SHEETS:
        if t != tab and all(n in wb.sheetnames for n in SHEETS[t]): continue
        made = rows(t, data if t == tab else None)
        for name, head in SHEETS[t].items():
            at = wb.sheetnames.index(name) if name in wb.sheetnames else sum(n in wb.sheetnames for n in order[:order.index(name)])
            if name in wb.sheetnames: del wb[name]
            fill(wb.create_sheet(name, at), head, made[name])
    wb.active = min(wb.index(wb.active) if wb.active else 0, len(wb.sheetnames) - 1)
    tmp = FILE[:-5] + ".tmp.xlsx"; wb.save(tmp); os.replace(tmp, FILE); mine[0] = stamp()
    return {"quando": mine[0]}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=SITE, **k)
    def log_message(self, *a): pass
    def end_headers(self):                                # (o navegador sempre pergunta se mudou: nada de versão velha guardada)
        if not any(b"cache-control" in h.lower() for h in getattr(self, "_headers_buffer", [])): self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def ours(self):                                       # (outra página aberta no navegador não pode ler nem escrever)
        ok = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}; o = self.headers.get("Origin")
        return self.headers.get("Host") in ok and (o is None or o.split("://")[-1] in ok)
    def answer(self, code, data):
        b = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        path = self.path.split("?")[0]
        if path not in ("/planilha", "/planilha/quando"): return super().do_GET()
        if not self.ours(): return self.answer(403, {"erro": "não"})
        try:
            with LOCK: self.answer(200, {"quando": stamp()} if path.endswith("quando") else load())
        except Exception as e: self.answer(500, {"erro": str(e)})
    def do_POST(self):
        if self.path != "/planilha" or not self.ours(): return self.answer(403, {"erro": "não"})
        try:
            q = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if q["aba"] not in SHEETS: return self.answer(400, {"erro": "aba"})
            with LOCK:
                if in_excel(): return self.answer(423, {"erro": "aberta no Excel"})
                if q["quando"] != stamp(): return self.answer(409, {"erro": "mudou"})
                self.answer(200, store(q["aba"], q["dados"]))
        except Exception as e: self.answer(500, {"erro": str(e)})


if __name__ == "__main__":
    PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    print(f"http://localhost:{PORT}/?jogo   salvando em {os.path.abspath(FILE)}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
