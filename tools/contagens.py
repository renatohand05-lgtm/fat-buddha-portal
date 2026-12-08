"""Contagens de estoque das planilhas -> SQL de estoque_contagens.
Uso: python3 -I tools/contagens.py --desde AAAA-MM-DD loja=arquivo.json [loja=arquivo.json ...] > ins.sql
Cada arquivo.json = {"nome da aba": [[celulas da linha], ...], ...} (valores da aba, linha 1 = cabeçalho ITENS...).
Lojas: perdizes, brooklyn, vilamariana (tatuape, butanta quando houver planilha)."""
import re, json, sys, unicodedata
def nz(s): return re.sub(r'\s+',' ',unicodedata.normalize('NFD',s).encode('ascii','ignore').decode().upper()).strip()
M=[('PROD. CALDO DE PORCO','500',1),('PROD. CALDO DE COGUMELO','501',1),('PROD. MOLHO AGRIDOCE','518',1),('PROD. MOLHO MISSO','520',1),('PROD. MOLHO ORANGE','522',1),
('PROD. MOLHO TARE','523',1),('PROD. MOLHO TONKATSU','524',1),('PROD MARINADA SHOGAYAKE','516',1),('PROD. PASTA VERMELHA','529',1),('PROD. PASTA VERDE','528',1),('PROD. MOLHO NOODLES','521',1),
('PROD PANCETTA FINALIZACAO','527',1),('PROD CAMARAO','502',1),('PROD CHICKEN SANDO','503',1),('PROD COSTELA','506',1),('PROD FILE MIGNON DE ARROZ','507',1),('PROD FRANGO DE ARROZ','508',1),
('PROD KARAAGE','200129',0.17),('PROD KATSU SANDO','510',1),('PROD PORCO DE ARROZ','530',1),('PROD PORK BELLY','531',1),('PROD WAGYU SHOGAYAKI','535',1),('PROD WAGYU','538',1),
('PAO BAO','200098',1),('PAO DE FORMA FUNC',None,0),('PAO DE FORMA','200029',0.055556),('EDAMAME','200080',1),('GYOZA SUINO','200103',1),('GYOZA WAGYU','200110',1),('MANTEIGA SEM SAL','200037',1),
('KIMCHI','200042',1),('PROD. SUNOMONO','533',1),('MAIONESE BASE CHILI','200119',1),('COOKIE BRANCO','504',1),('COOKIE PRETO','505',1),('MOUSSE DE CHOCOLATE','526',1),
('MOLHO DE OSTRA','200050',1),('PASTA DE PIMENTA COREANA','200055',1),('PIMENTA SIRACHA','200057',1),('MIX DE SHOYU','539',1),('SHOYU NACIONAL','200061',1),('VINAGRE DE ARROZ','200066',1),('MAIONESE KEWPIE','200099',1),
('AMENDOIM','200033',1),('AMIDO DE MILHO','200023',1),('ARROZ JAPONES','200020',1),('PIMENTA DO REINO','200056',1),('CEBOLA CRISPY','200032',1),('CURRY INDIANO','200044',1),('FARINHA DE TRIGO','200025',1),
('FARINHA PANKO','200026',1),('FURIKAKE','200045',1),('GERGILIM MIX','200034',1),('MACARRAO YAKISSOBA','200038',1),('OLEO DE ALGODAO','200065',1),('OLEO DE GERGILIM','200064',1),('OLEO DE SOJA','200065',1),
('OVO (30/360','200031',1),('SAL REFINADO','200058',1),('PRE-MISTURA TEMPURA','517',1),('PRE - MISTURA TEMPURA','517',1),('MISTURA TEMPURA','517',1),
('BROTO DE BETERRABA','200072',1),('BROTO DE REPOLHO','200073',1),('COGUMELO PARIS','200078',1),('COGUMELO SHITAKE','200079',1),
('CAIXA CHICKEN SANDO','400000',1),('CAIXA KATSU SANDO','400001',1),('CAIXA VEGGIE SANDO','400002',1),('CAIXA BAO','400024',1),('CAIXA FRITURA','400003',1),('KRAFT BOWL NOODLES','400043',1),
('KRAFT BOWL GRANDE','400005',1),('KRAFT BOWL MEDIO','400006',1),('KRAFT BOWL MOLHO','400007',1),('PAPEL MANTEIGA CORTADO','400047',1),('PAPEL MANTEIGA','400023',1),('TAMPA BOWL GRANDE','400010',1),
('TAMPA BOWL MEDIO','400011',1),('TAMPA BOWL MOLHO','400012',1),('ADESIVO TAMPA LOGO','400016',1),('ADESIVO TAMPA MISSO','400026',1),('ADESIVO TAMPA AGRIDOCE','400031',1),('ADESIVO TAMPA GEMA CURADA','400032',1),
('ADESIVO TAMPA OVO AJITAMA','400033',1),('ADESIVO TAMPA ORANGE CHICKEN','400035',1),('ADESIVO TAMPA MOLHO GYOZA','400037',1),('ADESIVO GYOZA SUINO','400045',1),('ADESIVO TAMPA MAYO GOCHUJANG','400038',1),
('GUARDANAPO PERSONALIZADO','400021',1),('HASHI','400022',1),('LACRE','400009',1),
('ALHO ROXO','200068',1),('ALHO DESCASCADO','200067',1),('BATATA','200069',1),('BERINJELA JAPONESA','200070',1),('BROCOLIS COMUM','200071',1),('CEBOLA BRANCA','200074',1),('CEBOLINHA','200075',1),
('CENOURA CORTADA','200076',1),('CENOURA','200076',1),('COENTRO','200077',1),('ERVILHA TORTA','200081',1),('GENGIBRE','200082',1),('PEPINO JAPONES','200086',1),('PIMENTA DE CHEIRO','200087',1),
('PIMENTA DEDO DE MOCA','200088',1),('REPOLHO','200092',1),('VAGEM HOLANDESA','200094',1),('CEBOLA ROXA','200100',1)]
M=[(nz(a),b,c) for a,b,c in M]
def cod(nome):
    n=nz(nome)
    for a,b,c in M:
        if n.startswith(a): return b,c
    return None,0
def num(s):
    s=str(s if s is not None else '').strip()
    if not s or 'X' in s: return None
    s=s.replace(' ','')
    if ',' in s: s=s.replace('.','').replace(',','.')
    try: return float(s)
    except: return None
def dt(name):
    m=re.search(r'(\d{1,2})[/\\-](\d{1,2})(?:[/\\-](\d{2,4}))?',name)
    if not m: return None
    d,mo,y=m.groups(); y=y or '2026'; y='20'+y[-2:]
    return f"{y}-{int(mo):02d}-{int(d):02d}"
def parse(abas, desde):
    out={}; last=None
    for name in abas:
        rows=[[str(c if c is not None else '') for c in r] for r in abas[name]]
        nm=name
        if name.strip()=='01/11/2026]': nm='01/12/2026 (aba nomeada 01/11/2026])'
        if re.search(r'hort|pedido|base|modelo|rascunho|c[oó]pia|copy|sheet|p[aá]gina|requer|requisi',nm,re.I): continue
        d=dt(nm)
        if not d: continue
        if not re.search(r'\d{1,2}[/\\-]\d{1,2}[/\\-]\d{2,4}',nm) and last and d>last: d='2025'+d[4:]
        last=d
        if d<desde: continue
        if not rows or not rows[0] or rows[0][0].strip()!='ITENS': continue
        hdr=rows[0]+['']*8; sec=None; itens=[]
        for r in rows[1:]:
            if not r or not any(x.strip() for x in r): continue
            if len(r)==1 or (len(r)>=2 and not r[1].strip() and not any(x.strip() for x in r[2:])): sec=r[0].strip(); continue
            g=lambda k: r[k] if len(r)>k else ''
            u2=g(3).strip()
            itens.append(dict(sec=sec,n=r[0].strip(),u1=g(1).strip(),c1=num(g(2)),u2='' if 'X' in u2 else u2,c2=num(g(4)),
              fat=num(g(5)) if hdr[5].strip() in ('Quantidade','Quantidade Caixa') else None,
              uf=num(g(6)) if hdr[6].strip() in ('Unidade','Unitário') else None))
        out[d]={'aba':nm,'inv':bool(re.search('invent',nm,re.I)) or d.endswith('-01'),'itens':itens}
    return out
PK={'CAIXA','PACOTE','FARDO','GALÃO','BALDE','ROLO','GARRAFA','LATA','BAG','POTE','POTE PLÁSTICO'}
def main():
    a=sys.argv[1:]; desde='2026-08-01'
    if a and a[0]=='--desde': desde=a[1]; a=a[2:]
    r={}
    for x in a:
        l,f=x.split('=',1); r[l]=parse(json.load(open(f,encoding='utf-8')),'2000-01-01')
    F={}
    for v in r.values():
        for d in sorted(v):
            for i in v[d]['itens']:
                if i['fat'] is not None: F[i['n']]=(i['fat'], i['uf'] if i['uf'] is not None else 1)
    def qtd(i):
        c1=i['c1'] or 0; c2=i['c2'] or 0; f=F.get(i['n'])
        if not i['u2']: return c1*(f[0] or 1) if f and i['u1'].upper() in PK else c1
        if f: return c1*(f[0] or 1)+c2*(f[1] if f[1] is not None else 1)
        return c1+c2
    items={}; I=[]; D=[]
    for l,v in r.items():
        for d in sorted(v):
            if d<desde: continue
            s=v[d]; pares=[]; vistos=set()
            for i in s['itens']:
                if i['c1'] is None and i['c2'] is None: continue
                nome=i['n']
                if not nome or nome in vistos: continue
                vistos.add(nome); q=round(qtd(i),3); c,f=cod(nome)
                if not q or not c: continue
                un=(i['u2'] or i['u1'] or '').strip(); k=(i['sec'] or '',nome)
                if k not in items: items[k]=len(I); I.append([i['sec'] or '',nome,un,c,f])
                pares.append([items[k], int(q) if q==int(q) else q])
            D.append([l,d,s['aba'],s['inv'],pares])
    j=json.dumps({'I':I,'D':D},ensure_ascii=False,separators=(',',':'))
    sys.stderr.write(f"{len(D)} contagens, {len(I)} itens\n")
    print("with p as (select $J$"+j+"$J$::jsonb j), it as (select (e.ordinality-1)::int i, e.value v from p, jsonb_array_elements(p.j->'I') with ordinality e), r as (select x->>0 l,(x->>1)::date dt,x->>2 aba,(x->>3)::boolean inv,y from p, jsonb_array_elements(p.j->'D') x, jsonb_array_elements(x->4) y) insert into estoque_contagens(loja_id,data,aba,inventario,secao,item,unidade,qtd,cod,fator) select r.l,r.dt,r.aba,r.inv,it.v->>0,it.v->>1,it.v->>2,(r.y->>1)::numeric,nullif(it.v->>3,''),(it.v->>4)::numeric from r join it on it.i=(r.y->>0)::int on conflict (loja_id,data,item) do update set qtd=excluded.qtd,cod=excluded.cod,fator=excluded.fator,aba=excluded.aba,inventario=excluded.inventario,secao=excluded.secao,unidade=excluded.unidade,atualizado_em=now(); select contagens_ajustar(null);")
if __name__=='__main__': main()
