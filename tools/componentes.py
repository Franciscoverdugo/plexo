"""Arma fuentes/componentes/componentes.db desde las bibliotecas abiertas de KiCad (CC BY-SA 4.0).
python3 -I tools/componentes.py <kicad-symbols> <kicad-footprints> <salida.db>"""
import sys, re, json, sqlite3, os, glob, hashlib, collections, subprocess
from urllib.parse import urlparse
SY, FP, OUT = sys.argv[1:4]
TOK = re.compile(r'"((?:[^"\\]|\\.)*)"|([()])|([^\s()"]+)')
def parse(t):
    st = [[]]
    for s, p, a in TOK.findall(t):
        if p == '(': st.append([])
        elif p == ')': x = st.pop(); st[-1].append(x)
        else: st[-1].append(a or s.replace('\\"', '"').replace('\\n', '\n'))
    return st[0][0]
def kids(x, k): return [i for i in x if isinstance(i, list) and i and i[0] == k]
def one(x, k): r = kids(x, k); return r[0] if r else None
f = lambda v: round(float(v), 3)
SKIP = re.compile(r'^(power|Graphic|Mechanical|Simulation_SPICE|Jumper|Connector|Device$|Device\b|Switch$|Auxiliary_Items|.*_IEEE)')
BRAND = {'ti.com':'Texas Instruments','st.com':'STMicroelectronics','analog.com':'Analog Devices','maximintegrated.com':'Analog Devices (Maxim)','maxim-ic.com':'Analog Devices (Maxim)','linear.com':'Analog Devices (Linear)','microchip.com':'Microchip','atmel.com':'Microchip (Atmel)','nxp.com':'NXP','onsemi.com':'onsemi','fairchildsemi.com':'onsemi (Fairchild)','infineon.com':'Infineon','irf.com':'Infineon (IR)','cypress.com':'Infineon (Cypress)','diodes.com':'Diodes Incorporated','vishay.com':'Vishay','nexperia.com':'Nexperia','rohm.com':'ROHM','renesas.com':'Renesas','intersil.com':'Renesas (Intersil)','idt.com':'Renesas (IDT)','espressif.com':'Espressif','raspberrypi.com':'Raspberry Pi','raspberrypi.org':'Raspberry Pi','toshiba.com':'Toshiba','nordicsemi.com':'Nordic Semiconductor','silabs.com':'Silicon Labs','allegromicro.com':'Allegro','monolithicpower.com':'Monolithic Power Systems','richtek.com':'Richtek','winbond.com':'Winbond','ftdichip.com':'FTDI','latticesemi.com':'Lattice','bosch-sensortec.com':'Bosch Sensortec','sensirion.com':'Sensirion','ablic.com':'ABLIC','trinamic.com':'Trinamic','analogdevices.com':'Analog Devices','broadcom.com':'Broadcom','lite-on.com':'Lite-On','liteon.com':'Lite-On','xilinx.com':'AMD (Xilinx)','micron.com':'Micron','issi.com':'ISSI','power.com':'Power Integrations','semtech.com':'Semtech','littelfuse.com':'Littelfuse','everlight.com':'Everlight','semikron.com':'Semikron','ixys.com':'Littelfuse (IXYS)','gigadevice.com':'GigaDevice','ams.com':'ams OSRAM','melexis.com':'Melexis','invensense.com':'TDK InvenSense','torexsemi.com':'Torex','sii.co.jp':'Seiko Instruments','mouser.com':'','wch.cn':'WCH','wch-ic.com':'WCH','holtek.com':'Holtek','sharpsma.com':'Sharp','isocom.com':'Isocom','nisshinbo-microdevices.co.jp':'Nisshinbo','qorvo.com':'Qorvo','cirrus.com':'Cirrus Logic','cirrus-logic.com':'Cirrus Logic','injoinic.com':'Injoinic','skyworksinc.com':'Skyworks','quectel.com':'Quectel','u-blox.com':'u-blox','traco.com':'Traco','tracopower.com':'Traco','recom-power.com':'RECOM','meanwell.com':'Mean Well','murata.com':'Murata','omron.com':'Omron'}
def brand(u):
    h = (urlparse(u).hostname or '').lower()
    for k, v in BRAND.items():
        if h == k or h.endswith('.' + k): return v
    return ''
db = sqlite3.connect(OUT)
db.executescript('''CREATE TABLE info(k TEXT PRIMARY KEY,v TEXT);CREATE TABLE pins(id INTEGER PRIMARY KEY,n INTEGER,body TEXT);CREATE TABLE forms(id INTEGER PRIMARY KEY,name TEXT UNIQUE,body TEXT);
CREATE TABLE parts(id INTEGER PRIMARY KEY,name TEXT,key TEXT,lib TEXT,maker TEXT,desc TEXT,words TEXT,sheet TEXT,pins INTEGER,form INTEGER,guess INTEGER);CREATE INDEX pk ON parts(key);
CREATE VIRTUAL TABLE find USING fts5(name,desc,words,maker,content='',tokenize='unicode61 remove_diacritics 2');''')
forms, sets, count = {}, {}, collections.Counter()
def form(name):
    if name in forms: return forms[name]
    forms[name] = None
    if ':' not in name: return None
    l, n = name.split(':', 1); p = os.path.join(FP, l + '.pretty', n + '.kicad_mod')
    if '..' in name or not os.path.isfile(p): return None
    x = parse(open(p, encoding='utf8').read()); pads, lines, box = [], [], []
    for q in kids(x, 'pad'):
        ly = one(q, 'layers') or []
        if not q[1] or not any(a in ('F.Cu', '*.Cu', 'F&B.Cu') for a in ly): continue
        a, s = one(q, 'at'), one(q, 'size'); pads.append([q[1], f(a[1]), f(a[2]), f(s[1]), f(s[2]), f(a[3]) if len(a) > 3 else 0, 1 if q[3] in ('circle', 'oval') else 0, 1 if q[2] == 'thru_hole' else 0])
    for q in x:
        if isinstance(q, list) and q and q[0] in ('fp_line', 'fp_rect', 'fp_circle', 'fp_poly') and (one(q, 'layer') or ['', ''])[1] == 'F.Fab':
            if q[0] == 'fp_line': a, b = one(q, 'start'), one(q, 'end'); lines.append([f(a[1]), f(a[2]), f(b[1]), f(b[2])])
            elif q[0] == 'fp_rect': a, b = one(q, 'start'), one(q, 'end'); X, Y, Z, W = map(f, (a[1], a[2], b[1], b[2])); lines += [[X, Y, Z, Y], [Z, Y, Z, W], [Z, W, X, W], [X, W, X, Y]]
            elif q[0] == 'fp_poly': pt = [(f(i[1]), f(i[2])) for i in kids(one(q, 'pts'), 'xy')]; lines += [[*pt[i - 1], *pt[i]] for i in range(len(pt))]
    if not pads or len(lines) > 400: lines = lines[:400]
    if not pads: return None
    forms[name] = db.execute('INSERT INTO forms(name,body) VALUES(?,?)', (name, json.dumps({'pads': pads, 'lines': lines}, separators=(',', ':')))).lastrowid
    return forms[name]
# Sin encapsulado asignado: el primero que la propia biblioteca marca como compatible y con el mismo número de terminales
import fnmatch
BASIC = [l + ':' + os.path.basename(p)[:-10] for l in ('Package_SO', 'Package_TO_SOT_SMD', 'Package_TO_SOT_THT', 'Package_DIP', 'Package_DFN_QFN', 'Package_QFP', 'Diode_SMD', 'Diode_THT') for p in sorted(glob.glob(FP + '/' + l + '.pretty/*.kicad_mod')) if not re.search('HandSolder|Socket|LongPads|ThermalVias|Horizontal|_Clearance', p)]
def compatible(filters, nums):
    for w in filters.split():
        w = w if ':' in w else '*:' + w; tried = 0
        for n in BASIC:
            if fnmatch.fnmatchcase(n, w):
                i = form(n); tried += 1
                if i and {q[0] for q in json.loads(db.execute('SELECT body FROM forms WHERE id=?', (i,)).fetchone()[0])['pads']} == nums: return i
                if tried > 25: break
    return None
# "[1,15,38-39]": varias terminales físicas en un solo pin del símbolo
def expand(n):
    if not re.match(r'^\[.+\]$', n): return [n]
    out = []
    for t in n[1:-1].split(','):
        t = t.strip(); m = re.match(r'^([A-Z]*)(\d+)-([A-Z]*)(\d+)$', t)
        if m and (m[3] in ('', m[1])) and int(m[4]) - int(m[2]) < 500: out += [m[1] + str(i) for i in range(int(m[2]), int(m[4]) + 1)]
        elif t: out.append(t)
    return out
TYPES = {'input': 'in', 'output': 'out', 'bidirectional': 'io', 'tri_state': 'out3', 'power_in': 'pwr', 'power_out': 'pout', 'passive': 'pas', 'open_collector': 'oc', 'open_emitter': 'oe', 'no_connect': 'nc', 'free': 'nc', 'unspecified': 'nd'}
for d in sorted(glob.glob(SY + '/*.kicad_symdir')):
    lib = os.path.basename(d)[:-13]
    if SKIP.match(lib): continue
    sym = {}
    for p in glob.glob(d + '/*.kicad_sym'):
        for s in kids(parse(open(p, encoding='utf8').read()), 'symbol'): sym[s[1]] = s
    def props(s):
        e = one(s, 'extends'); r = props(sym[e[1]]) if e and e[1] in sym else {}
        r.update({q[1]: q[2] for q in kids(s, 'property') if q[2] not in ('', '~')}); return r
    def base(s): e = one(s, 'extends'); return base(sym[e[1]]) if e and e[1] in sym else s
    for n, s in sym.items():
        p, b, pins, seen = props(s), base(s), [], set()
        for u in kids(b, 'symbol'):
            m = re.search(r'_(\d+)_(\d+)$', u[1])
            if not m or int(m[2]) > 1: continue
            for q in kids(u, 'pin'):
                a = one(q, 'at'); num, nm = one(q, 'number')[1], one(q, 'name')[1]
                for num in expand(num):
                  if num in seen: continue
                  seen.add(num); pins.append([num, '' if nm == '~' else nm, TYPES.get(q[1], 'nd'), int(m[1]), f(a[1]), f(a[2]), int(float(a[3])) if len(a) > 3 else 0])
        if len(pins) < 2: count['sin terminales'] += 1; continue
        # Los duplicados apilados vienen como pasivos: toman la función de su gemelo con el mismo nombre
        kind = {q[1]: q[2] for q in pins if q[1] and q[2] in ('pwr', 'pout')}
        for q in pins:
            if q[2] == 'pas' and q[1] in kind: q[2] = kind[q[1]]
        pins.sort(key=lambda q: [(0, int(t), '') if t.isdigit() else (1, 0, t) for t in re.findall(r'\d+|\D+', q[0])])
        body = json.dumps(pins, ensure_ascii=False, separators=(',', ':')); h = hashlib.sha1(body.encode()).digest()
        if h not in sets: sets[h] = db.execute('INSERT INTO pins(n,body) VALUES(?,?)', (len(pins), body)).lastrowid
        sh = p.get('Datasheet', ''); sh = sh if re.match(r'https?://', sh) else ''
        mk = brand(sh) or ('STMicroelectronics' if n.startswith('STM32') else ''); desc, words = p.get('Description', ''), p.get('ki_keywords', '')
        fm = form(p.get('Footprint', '')); gs = 0
        if not fm: fm = compatible(p.get('ki_fp_filters', ''), {q[0] for q in pins}); gs = int(bool(fm))
        i = db.execute('INSERT INTO parts(name,key,lib,maker,desc,words,sheet,pins,form,guess) VALUES(?,?,?,?,?,?,?,?,?,?)', (n, re.sub(r'[^A-Z0-9]', '', n.upper()), lib, mk, desc, words, sh, sets[h], fm, gs)).lastrowid
        db.execute('INSERT INTO find(rowid,name,desc,words,maker) VALUES(?,?,?,?,?)', (i, n, desc, words, mk)); count['componentes'] += 1; count['con forma'] += bool(fm); count['forma compatible'] += gs; count['con hoja'] += bool(sh); count['con fabricante'] += bool(mk)
rev = lambda d: subprocess.run(['git', '-C', d, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
db.executemany('INSERT INTO info VALUES(?,?)', [('licencia', 'CC BY-SA 4.0'), ('credito', 'KiCad Library Team y colaboradores'), ('fuente', 'https://gitlab.com/kicad/libraries'), ('simbolos', rev(SY)), ('formas', rev(FP)), ('total', str(count['componentes']))])
db.execute('DELETE FROM forms WHERE id NOT IN (SELECT form FROM parts WHERE form IS NOT NULL)'); db.commit(); db.execute('VACUUM'); db.close(); print(dict(count), 'juegos de terminales', len(sets), 'formas', sum(v is not None for v in forms.values()), round(os.path.getsize(OUT) / 1e6, 1), 'MB')
