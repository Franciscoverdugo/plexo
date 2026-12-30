# Paso 2 del catálogo de placas conocidas. Arma fuentes/catalogo/catalogo.db
#   python3 -I tools/catalogo.py <carpeta con dmi.jsonl, toh.json, wd-tel.json, wd-tab.json, los/_data/devices>
import json, sys, re, sqlite3, collections, os, unicodedata
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../fuentes/catalogo/catalogo.db')
C = collections.Counter
key = lambda s: re.sub(r'[^A-Z0-9]', '', unicodedata.normalize('NFD', str(s or '').replace('+', 'plus')).upper())
BAD = re.compile(r'^(to be filled.*|tobefilled.*|system .*|default.*|others?|not (specified|applicable|available|defined).*|base ?board.*|reserved|portable pc|type ?[12].*|unknow.*|product ?name.*|invalid.*|all series|none|null|n/?a|x+|\*+|0+|1+|[-. ]*|notebook( pc)?|laptop|desktop|computer|pc|motherboard|mainboard|board|oem|o\.e\.m\.?|undefined|vaio|lnvnb.*|intel powered.*|.*\?\?.*|series|standard|empty|test.*|sample|123.*|abcd.*|name|model|version.*|rev.*|hp|lenovo|dell.*|asus|acer|super server|.*xxxxx.*|.*please change.*|smbios.*|insyde.*|aptio.*|.*insydeh2o.*|.*efi.bios.*|.* platform|.* crb|.*default ?string.*|standard pc.*|.*o\.e\.m.*)$', re.I)
def ok(s, n=3): s = (s or '').strip(); return s if len(s) >= n and len(s) <= 60 and not BAD.match(s) and s.isprintable() else ''
VIRTUAL = re.compile(r'acidanthera|red ?hat|qemu|kvm|vmware|virtualbox|innotek|xen|bochs|parallels|microsoft corporation virtual|hackintosh|google compute|amazon ec2|openstack', re.I)
CHIPSET = re.compile(r'^[A-Z]{1,2}\d{2,3}[A-Z]?$')
VEN = {'Hewlett-Packard': 'HP', 'ASUSTek Computer': 'ASUS', 'Gigabyte Technology': 'Gigabyte', 'Samsung Electronics': 'Samsung', 'HUAWEI': 'Huawei', 'Fujitsu Siemens': 'Fujitsu Siemens', 'LG Electronics': 'LG', 'TUXEDO': 'Tuxedo', 'Micro-Star International': 'MSI', 'Panasonic': 'Panasonic'}
CLASE = {'Notebook': 'Laptop', 'Convertible': 'Laptop', 'Tablet': 'Laptop', 'Desktop': 'PC', 'All In One': 'PC', 'Mini Pc': 'PC', 'Server': 'Servidor', 'System On Chip': 'PC', 'Stick Pc': 'PC', 'Firewall': 'PC'}
def cpu(s):
    s = re.sub(r'\((R|TM|tm)\)|CPU|Processor|@.*|with Radeon.*|\b\d+-Core\b|Genuine|\bAPU\b.*', ' ', s or ''); s = re.sub(r'\s+', ' ', s).strip(); return s if re.match(r'(1\dth Gen )?(Intel|AMD)\b.*\d', s) and len(s) < 48 else ''
ROMS = {2 ** k for k in range(8, 17)} | {12288}   # capacidades de chip en kB, y 8 + 4 MB
G = {}
def mem(x):
    a = x if isinstance(x, list) else [x]; o = []
    for v in a:
        v = str(v or '').strip(); m = re.match(r'^(\d+)(NAND)?$', v)
        if v in ('', '-', '¿', 'None'): continue
        o.append(m[1] + ' MB' + (' NAND' if m[2] else '') if m else v.replace('more than', 'más de').replace('CF card', 'tarjeta CF'))
    return ', '.join(o)
def item(clase, maker, name, n=1):
    k = (clase, key(maker), key(name)); g = G.setdefault(k, {'clase': clase, 'maker': C(), 'name': C(), 'n': 0, 'pn': C(), 'interno': C(), 'alias': C(), 'cpu': C(), 'ram': C(), 'rom': C(), 'datos': [], 'src': set(), 'url': ''}); g['n'] += n; g['maker'][maker] += 1; g['name'][name] += 1; return g

for l in open(os.path.join(SRC, 'dmi.jsonl')):
    t, v, model, sm, sp, sv, fam, bm, bp, bv, cp, ram, rom = json.loads(l); t = CLASE.get(t.strip('"'))
    if not t or v == 'Others' or VIRTUAL.search(' '.join(map(str, (v, sm, sp)))): continue
    if v in ('GEEKOM', 'Shuttle') or re.match(r'^GB-B', sp or ''): t = 'PC'
    if v == 'Synology': t = 'Servidor'
    v = VEN.get(v, v); lap = t == 'Laptop'; bp0, sp0 = ok(bp), ok(sp); al = []; pn = ''; name = ''
    if v == 'Lenovo':
        name = ok(re.sub(r'^Lenovo\s+(?!Product)', '', sv or '')) or ok(sp); name = '' if re.match(r'(lenovo|invalid)', name, re.I) or key(name) == 'LENOVOPRODUCT' else name
        m = re.match(r'^([0-9A-Z]{4})(?:[0-9A-Z]{3,6})?$', (sp or '').strip()); pn = 'MT ' + m[1] if m and re.search(r'\d', m[1]) and key(m[1]) != key(name) else ''
        model = ''
        if m and key(name) == key(sp): continue   # solo trae el tipo, sin nombre
        if bp0 and re.match(r'^[A-Z][A-Za-z0-9 _./-]+$', bp0) and key(bp0) not in (key(sp), key(name)) and not lap: al.append(bp0)
    elif v == 'HP':
        name = re.sub(r'\s+', ' ', re.sub(r'^(HP|Hewlett-Packard)\s+|\s+(Notebook PC|PC)$', '', sp0)).strip(); name = '' if BAD.match(name) else name
        m = re.match(r'^(?:0x)?([0-9A-F]{4})h?$', bp0, re.I); pn = m[1].upper() if m else ''
    elif v == 'Dell':
        name = '' if re.match(r'^0?[0-9A-Z]{5,6}\b.*\?', sp or '') else sp0; m = re.match(r'^0([0-9A-Z]{5})$', bp0); pn = '0' + m[1] if m else ''
        if m: al.append(m[1])
    elif v == 'MSI':
        m = re.match(r'^(.*?)\s*\((MS-\w+)\)', bp0)
        if m: name, pn = ok(m[1]), m[2]
        elif lap: name, pn = sp0, bp0 if re.match(r'^MS-\w+$', bp0) else ''
    elif not lap and v in ('ASUS', 'Gigabyte', 'ASRock', 'Biostar', 'ECS', 'Foxconn', 'Intel', 'Supermicro', 'EVGA', 'ABIT', 'NZXT', 'Huanan', 'HUANANZHI', 'Machinist', 'MACHINIST', 'Pegatron', 'Colorful', 'Colorful Technology And Development', 'Maxsun', 'MAXSUN', 'DFI', 'Epox', 'EPoX COMPUTER', 'EVGA'):
        name = re.sub(r'-CF$', '', ok(bp0.rstrip('.')))
        if v == 'Intel' and re.match(r'^[A-Z]{2,3}\d', bv or ''): al.append(bv)
        if sp0 and key(sp0) != key(name) and v == 'ASUS' and re.search(r'\d', sp0): al.append(sp0)
    elif v == 'Apple':
        name = sp0 if re.match(r'^(Mac|iMac|Xserve)[A-Za-z]*\d+,\d+$', sp0) else ''
        if name: al += [name.replace('MacBook', 'MacBook ').replace('iMacPro', 'iMac Pro').replace('  ', ' ')] + ([bp0] if bp0.startswith('Mac-') else [])
    else:
        name = re.sub(r'^(.*?)([A-Z0-9]+)_\2\w*$', r'\1\2', sp0) or (ok(model) if not lap else '')
        if bp0 and key(bp0) != key(name):
            if v in ('Samsung',) or key(bp0) in key(name) or key(bp0).startswith(key(name)) and v not in ('Huawei', 'HONOR'): al.append(bp0)
            else: pn = bp0
    name = re.sub(r'\s+W10DG$', '', name)
    if t == 'Laptop' and v in ('MSI', 'ASUS', 'Gigabyte', 'ASRock') and not re.match(r'^[A-Z]\d{3}[A-Z]{0,3}$', name) and re.search(r'(^(PRIME|TUF|ROG) .*|^)\b(GA-)?([ABXZ]\d{3}M?|H\d{2,3}M)\b(?!.*(Laptop|Notebook))', name): t = 'PC'
    if v == 'Intel' and CHIPSET.match(key(name)): v, name = 'Genérica', 'Placa con chipset ' + key(name)
    interno = ''
    if pn and (v == 'Acer' or not re.search(r'\d', pn)) and not pn.startswith('MT '): interno, pn = pn, ''
    if re.search(r'\d{9,}', pn): pn = ''   # series individuales
    al = [a for a in al if not re.search(r'\d{9,}', a)]
    if not name or key(name) == key(v) or len(key(name)) < 2 or re.fullmatch(r'\d{1,3}', name): continue
    g = item(t, v, name); g['src'].add('dmi')
    if pn: g['pn'][pn] += 1
    if interno: g['interno'][interno] += 1
    for a in al: g['alias'][a] += 1
    if ok(model) and key(model) != key(name): g['alias'][model] += 1
    if cpu(cp): g['cpu'][cpu(cp)] += 1
    if ram: g['ram'][ram] += 1
    if rom and re.match(r'^\d+ [kM]B$', rom) and int(rom.split()[0]) * (1 if rom[-2] == 'k' else 1024) in ROMS: z, un = rom.split(); g['rom'][rom if un == 'MB' or int(z) < 1024 else f'{int(z) // 1024} MB'] += 1

d = json.load(open(os.path.join(SRC, 'toh.json'))); cap = d['captions']; val = lambda x: ', '.join(map(str, x)) if isinstance(x, list) else str(x) if x not in (None, '-', '¿') else ''
for e in d['entries']:
    r = dict(zip(cap, e)); b, m = val(r['Brand']).strip(), val(r['Model']).strip()
    if not b or not m or not re.search(r'router|wifi ap|modem|range|switch', val(r['Device Type']), re.I): continue
    volt = re.sub(r'^([\d.]+)\s*v?$', r'\1 V', val(r['Serial connection voltage']), flags=re.I); nv = re.match(r'^([\d.]+) V$', volt)
    if nv and float(nv[1]) >= 5: volt = 'nivel por confirmar: la fuente dice ' + volt + ', podría ser RS-232. Mídelo antes de conectar un adaptador'
    poder = val(r['Power Supply']); poder = '' if re.match(r'^\s*[0-2](\.\d+)?\s*V', poder) else poder
    g = item('Router', b, m, 0); g['src'].add('toh'); ver = val(r['Version'])
    if ver: g['alias'][m + ' ' + ver] += 1
    if val(r['CPU']): g['cpu'][val(r['CPU'])] += 1
    dat = [('Versión', ver), ('Memoria', ' y '.join(x for x in (mem(r['RAM MB']) and 'RAM ' + mem(r['RAM MB']), mem(r['Flash MB']) and 'almacenamiento ' + mem(r['Flash MB'])) if x)),
      ('Alimentación', poder), ('Puerto serie', ' · '.join(x for x in ({'Yes': 'Sí', 'No': 'No'}.get(val(r['Serial']), ''), val(r['Serial connection parameters']), volt) if x)), ('JTAG', {'Yes': 'Sí', 'No': 'No'}.get(val(r['JTAG']), '')), ('Switch', val(r['Switch']))]
    g['datos'].append([[k, v[:180]] for k, v in dat if v]); f = val(r['FCCID'])
    fid = re.search(r'fcc\.io/([A-Z0-9/-]+)', f); 
    if fid: g['alias'][fid[1].replace('/', '')] += 1
    if val(r['Device Page']): g['url'] = 'https://openwrt.org/' + val(r['Device Page']).replace(':', '/')

MARCAS = 'Samsung Xiaomi Redmi Poco Motorola Huawei Honor Nokia Sony LG HTC OnePlus Oppo Vivo Realme Google Asus Lenovo ZTE Alcatel BlackBerry Meizu Tecno Infinix itel Nothing Fairphone BQ Wiko Apple Acer Amazon Microsoft Palm Siemens Ericsson Panasonic Sharp Umidigi Doogee Cubot Blackview'.split()
LARGO = {'SAMSUNGELECTRONICS': 'Samsung', 'SAMSUNGGROUP': 'Samsung', 'APPLEINC': 'Apple', 'LGELECTRONICS': 'LG', 'SONYGROUP': 'Sony', 'SONYMOBILE': 'Sony', 'SONYMOBILECOMMUNICATIONS': 'Sony', 'MOTOROLAMOBILITY': 'Motorola', 'HMDGLOBAL': 'Nokia', 'HUAWEI': 'Huawei', 'GOOGLELLC': 'Google', 'ASUS': 'Asus', 'NOKIACORPORATION': 'Nokia'}
def tel(maker, name):
    w = name.split()[0] if name.split() else ''; w2 = next((m for m in MARCAS if m.lower() == w.lower()), '')
    if re.match(r'^(iPhone|iPad|iPod)', name): return 'Apple', name
    if w in ('Nexus', 'Pixel'): return 'Google', name
    if w2 in ('Redmi', 'Poco'): return 'Xiaomi', name
    m = w2 or LARGO.get(key(maker), maker)
    if not m: return '', name
    return m, re.sub('^' + re.escape(m) + r'\s+', '', name, flags=re.I)
for f in ('wd-tel.json', 'wd-tab.json'):
    for b in json.load(open(os.path.join(SRC, f)))['results']['bindings']:
        v = {k: x['value'] for k, x in b.items()}; name = re.sub(r'\s*\((\d{4}|smartphone|phone|mobile phone)\)', lambda m: ' ' + m[1] if m[1].isdigit() else '', re.sub(r'\((\d)\)', r'\1', v['iLabel'])).strip()
        if re.match(r'^Q\d+$', name) or re.search(r'series$|^\W', name, re.I) or not re.search(r'[A-Za-z]', name): continue
        mk, nm = tel(v.get('maker', ''), name)
        if not mk or key(nm) == key(mk) or (not re.search(r'\d', nm) and int(v['links']) < 8) or nm in ('iPhone', 'iPad', 'BlackBerry'): continue
        if re.search(r'book\b|kindle$|duo$', nm, re.I) and mk in ('Honor', 'HONOR', 'Huawei', 'Amazon', 'Apple', 'Xiaomi') and 'nova' not in nm: continue
        if mk == 'Apple' and re.match(r'^iPhone (1[89]|2\d)', nm) and not v.get('year'): continue
        g = item('Celular', mk, nm, 0); g['src'].add('wd'); g['wiki'] = max(g.get('wiki', 0), int(v['links'])); g['url'] = g['url'] or v['i'].replace('http:', 'https:')
        soc = 'Apple A19 Pro' if mk == 'Apple' and re.match(r'^iPhone (17 Pro|Air)', nm) else v.get('soc', '')
        if re.search(r'\d', soc): g['cpuwd'] = soc
        if v.get('year'): g['datos'].append([['Año', v['year']]])
D = os.path.join(SRC, 'los/_data/devices')
def y(t, k): m = re.search(r'^' + k + r':\s*(.+)$', t, re.M); return m[1].strip().strip('\'"') if m else ''
for f in sorted(os.listdir(D)):
    t = open(os.path.join(D, f), encoding='utf8').read(); ty = y(t, 'type')
    if ty not in ('phone', 'tablet', ''): continue
    ven, name = y(t, 'vendor'), y(t, 'name')
    if not ven or not name: continue
    base = re.sub(r'\s*\(([^)]*)\)$', lambda m: ' ' + m[1] if re.match(r'^(\d{4}|[1-9]|M\d\w*|\d+(st|nd|rd|th) gen\w*)$', m[1], re.I) else '', name)
    for one in [x.strip() for x in base.split(' / ')]:
        mk, nm = tel(ven, one); g = item('Celular', mk, nm, 0); g['src'].add('los'); g['los'] = 8
        if y(t, 'soc'): g['cpu'][re.sub(r'^Qualcomm (?=[A-Z]*\d)', 'Qualcomm ', y(t, 'soc'))] += 3
        for m in re.findall(r"[^,\[\]'\"]+", y(t, 'models')):
            if len(m.strip()) > 2: g['alias'][m.strip()] += 1
        g['alias'][y(t, 'codename')] += 1; g['url'] = 'https://wiki.lineageos.org/devices/' + y(t, 'codename') + '/'
        if y(t, 'release').isdigit() and not g['datos']: g['datos'].append([['Año', y(t, 'release')]])

for g in G.values():
    if not g['cpu'] and g.get('cpuwd'): g['cpu'][g['cpuwd']] = 1   # la ficha exacta de LineageOS manda sobre Wikidata
    if g['cpu']: g['cpu'] = C({k: v for k, v in g['cpu'].items() if re.search(r'\d', k)})
rows = [g for g in G.values() if 'dmi' not in g['src'] or g['n'] >= 2]
by = collections.defaultdict(list)
for g in rows: by[g['clase']].append(g)
for a in by.values():
    marca = C(g['maker'].most_common(1)[0][0] for g in a)
    ano = lambda g: max([int(v) for d in g['datos'] for k, v in d if k == 'Año'] or [0])
    a.sort(key=lambda g: (-g['n'], -(g.get('wiki', 0) + g.get('los', 0) + (20 if ano(g) >= 2018 else 0)), -marca[g['maker'].most_common(1)[0][0]] if g['clase'] == 'Router' else 0, g['name'].most_common(1)[0][0]))
    for i, g in enumerate(a): g['lugar'] = i + 1
rows.sort(key=lambda g: (g['lugar'], g['clase']))
if os.path.exists(OUT): os.remove(OUT)
os.makedirs(os.path.dirname(OUT), exist_ok=True); db = sqlite3.connect(OUT)
db.executescript('''CREATE TABLE placas(id TEXT PRIMARY KEY, clase TEXT NOT NULL, maker TEXT NOT NULL, name TEXT NOT NULL, lugar INTEGER NOT NULL, vistas INTEGER NOT NULL, body TEXT NOT NULL) WITHOUT ROWID;
CREATE INDEX por_clase ON placas(clase,lugar);
CREATE TABLE claves(k TEXT NOT NULL, id TEXT NOT NULL, tipo TEXT NOT NULL, texto TEXT NOT NULL, PRIMARY KEY(k,id)) WITHOUT ROWID;
CREATE VIRTUAL TABLE texto USING fts5(t, id UNINDEXED, lugar UNINDEXED, tokenize="unicode61 remove_diacritics 2");
CREATE TABLE info(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;''')
used = set(); top = lambda c, n: [[k, v] for k, v in c.most_common(n)]
for g in rows:
    mk, nm = g['maker'].most_common(1)[0][0], g['name'].most_common(1)[0][0]
    base = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', (g['clase'][:3] + '-' + mk + '-' + nm)).encode('ascii', 'ignore').decode().lower()).strip('-')[:60]; i = base; n = 2
    while i in used: i = base[:56] + '-' + str(n); n += 1
    used.add(i)
    dat = g['datos'][0] if len(g['datos']) == 1 else []; vers = g['datos'] if g['clase'] == 'Router' and len(g['datos']) > 1 else []
    reales = [k for k in g['pn'] if not k.startswith('MT ')]
    body = {'interno': [k for k, _ in g['interno'].most_common(12)], 'mas': {k: v for k, v in (('pn', len(reales) - 24), ('cpu', len(g['cpu']) - 4), ('versiones', len(vers) - 8)) if v > 0}, 'pn': [x for x in top(g['pn'], 200) if not x[0].startswith('MT ')][:24], 'tipos': [k[3:] for k, _ in g['pn'].most_common(24) if k.startswith('MT ')], 'alias': [k for k, _ in g['alias'].most_common(12)], 'cpu': top(g['cpu'], 4), 'ram': [k for k, v in g['ram'].most_common(2) if v * 5 >= sum(g['ram'].values())], 'rom': [k for k, v in g['rom'].most_common(2) if v * 5 >= sum(g['rom'].values())], 'datos': dat, 'versiones': vers[:8], 'src': sorted(g['src']), 'url': g['url'], 'wiki': g.get('wiki', 0)}
    db.execute('INSERT INTO placas VALUES(?,?,?,?,?,?,?)', (i, g['clase'], mk, nm, g['lugar'], g['n'], json.dumps({k: v for k, v in body.items() if v}, ensure_ascii=False, separators=(',', ':'))))
    ks = {key(nm): ('nombre', nm), key(mk + nm): ('nombre', nm)}
    for a in g['alias']: ks.setdefault(key(a), ('alias', a))
    for p in g['pn']: ks[key(p)] = ('tipo' if p.startswith('MT ') else 'placa', re.sub('^MT ', '', p)); ks.setdefault(key(re.sub(r'^MT ', '', p)), ('tipo', p[3:]))
    for a in g['interno']: ks.setdefault(key(a), ('interno', a))
    for k, (t, x) in ks.items():
        if len(k) >= 2: db.execute('INSERT OR IGNORE INTO claves VALUES(?,?,?,?)', (k, i, t, x))
    db.execute('INSERT INTO texto VALUES(?,?,?)', (' '.join([mk, nm, re.sub(r'(?<=[a-zA-Z])(?=\d)|(?<=\d)(?=[a-zA-Z])', ' ', nm)] + body['alias']), i, g['lugar']))
info = {'total': len(rows), 'numeros': len({p for g in rows for p in g['pn'] if not p.startswith('MT ')}), **{'clase:' + k: len(v) for k, v in by.items()}, 'fuentes': json.dumps({
  'dmi': {'de': 'Linux Hardware Project (linuxhw/DMI)', 'lic': 'CC BY 4.0', 'url': 'https://github.com/linuxhw/DMI'}, 'toh': {'de': 'Tabla de hardware de OpenWrt', 'lic': 'CC BY-SA 4.0', 'url': 'https://openwrt.org/toh/start'},
  'wd': {'de': 'Wikidata', 'lic': 'CC0', 'url': 'https://www.wikidata.org'}, 'los': {'de': 'Wiki de LineageOS', 'lic': 'CC BY-SA 3.0', 'url': 'https://wiki.lineageos.org'}}, ensure_ascii=False)}
db.executemany('INSERT INTO info VALUES(?,?)', [(k, str(v)) for k, v in info.items()]); db.commit(); db.execute('VACUUM'); db.close(); print({k: v for k, v in info.items() if k != 'fuentes'}, os.path.getsize(OUT))
