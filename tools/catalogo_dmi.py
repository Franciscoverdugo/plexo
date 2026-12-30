# Paso 1 del catálogo. Lee un clon de github.com/linuxhw/DMI y saca solo equipo, tarjeta, procesador y memoria. No toma series ni identificadores.
#   python3 -I tools/catalogo_dmi.py <clon> <salida.jsonl>
import subprocess,sys,re,json,collections
repo,out=sys.argv[1:3]
ls=subprocess.run(['git','-C',repo,'-c','core.quotepath=off','ls-tree','-r','HEAD'],capture_output=True,text=True).stdout.splitlines()
it=[]
for l in ls:
    a,p=l.split('\t',1); p=p.strip('"').split('/')
    if len(p)==5: it.append((a.split()[2],p))
pr=subprocess.Popen(['git','-C',repo,'cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
import threading
def feed():
    for s,_ in it: pr.stdin.write((s+'\n').encode())
    pr.stdin.close()
threading.Thread(target=feed,daemon=True).start()
def sec(t,name):
    r=[]
    for m in re.finditer(r'^'+name+r'\n((?:\t.*\n)*)',t,re.M):
        d={}
        for x in m[1].splitlines():
            if x.startswith('\t\t') or ':' not in x: continue
            k,v=x.strip().split(':',1); d.setdefault(k,v.strip())
        r.append(d)
    return r
n=miss=0
with open(out,'w') as f:
    for s,p in it:
        h=pr.stdout.readline().split()
        if h[-1]==b'missing': miss+=1; continue
        t=pr.stdout.read(int(h[2])).decode('utf8','replace'); pr.stdout.read(1)
        sy=(sec(t,'System Information') or [{}])[0]; bb=(sec(t,'Base Board Information') or [{}])[0]; bi=(sec(t,'BIOS Information') or [{}])[0]; cp=(sec(t,'Processor Information') or [{}])[0]
        mem=collections.Counter(d.get('Type') for d in sec(t,'Memory Device') if re.match(r'(LP)?DDR',d.get('Type','')))
        f.write(json.dumps([p[0],p[1],p[3],sy.get('Manufacturer'),sy.get('Product Name'),sy.get('Version'),sy.get('Family'),bb.get('Manufacturer'),bb.get('Product Name'),bb.get('Version'),cp.get('Version'),mem.most_common(1)[0][0] if mem else None,bi.get('ROM Size')],ensure_ascii=False)+'\n'); n+=1
print(n,miss)
