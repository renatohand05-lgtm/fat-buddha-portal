/* =====================================================================
   PAINEL OPERACIONAL › COMPARATIVO DE VENDAS e COMP POR PRODUTO
   Dia × dia hora a hora (cupons, ticket, salão × delivery), melhores dias da semana
   na história de cada operação e crescimento do ticket puxado por produto.
   Fontes: vendas_diarias e colibri_dado (Colibri, desde 2026) + saipos_dado / saipos_prod_mes
   (Saipos: Brooklin, Vila Mariana e Perdizes antes da troca de PDV). No mesmo dia vale o Colibri.
   Venda = itens − descontos (sem taxa de entrega). Cupom = pedido não cancelado.
   ===================================================================== */
const CP={dias:null,load:null,hr:{},loja:'rede',a:null,b:null,modo:'tot',wd:5,top:10,
  prod:null,pload:null,pLoja:'rede',pa:null,pb:null,pq:'',pcat:'',pord:'dc'};
const CP_WD=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const CP_WDC=['dom','seg','ter','qua','qui','sex','sáb'];
const cpWd=iso=>new Date(iso+'T12:00').getDay();
const cpDM=iso=>iso?iso.slice(8)+'/'+iso.slice(5,7)+'/'+iso.slice(2,4):'—';
const cpTk=v=>ok_(v)?'R$ '+nf2.format(v):'—';
const cpN=v=>ok_(v)?nf0.format(v):'—';
const cpDelta=(a,b,inv)=>{if(!ok_(a)||!ok_(b)||!b) return '<span class="muted">—</span>';const d=(a/b-1)*100, up=inv?d<0:d>=0;return `<span class="tn-d ${up?'up':'dn'}">${d>=0?'▲ +':'▼ −'}${nf1.format(Math.abs(d))}%</span>`};
const cpIds=()=>OPER.map(l=>l.id).filter(id=>P.veTudo||S.minhas.includes(id));
const cpSel=l=>l==='rede'?cpIds():[l];
const cpNorm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
/* mesma chave para o produto no Saipos e no Colibri: o Colibri corta o nome em 30 letras, o Saipos usa 'Diversos - ' nos itens do app e grafias diferentes */
const cpChave=s=>cpNorm(s).replace(/^diversos /,'').replace(/ com /g,' c ').replace(/ sem /g,' s ').replace(/beringela/g,'berinjela').replace(/\s+/g,'').slice(0,22);

async function cpTudo(tab,sel,campos,filtro){
  const out=[]; for(let de=0;;de+=1000){let q=sb.from(tab).select(campos); q=filtro(q).range(de,de+999); const {data,error}=await q; if(error) throw error; out.push(...(data||[])); if(!data||data.length<1000) break} return out;
}
/* dias: Colibri (vendas_diarias) e, onde não houver, Saipos */
function cpCarrega(){
  if(CP.dias) return Promise.resolve(CP.dias);
  if(CP.load) return CP.load;
  CP.load=cpTudo('saipos_dado',null,'loja_id,data,x',q=>q.eq('rel','dia').order('data').order('loja_id')).then(rows=>{
    const M=new Map();
    rows.forEach(r=>{const x=r.x||{}; M.set(r.loja_id+'|'+r.data,{v:+x.v||0,n:+x.n||0,vs:+(x.sal||[])[1]||0,ns:+(x.sal||[])[0]||0,vd:+(x.del||[])[1]||0,nd:+(x.del||[])[0]||0,cn:+x.canc_n||0,f:'Saipos'})});
    // na troca de sistema os dois PDVs rodaram juntos e o mesmo pedido do iFood aparece nos dois: vale o que tem mais cupons no dia
    (S.db.vendas_diarias||[]).forEach(r=>{const vs=+r.salao||0, vd=+r.delivery||0, ns=+r.pedidos_salao||0, nd=+r.pedidos_delivery||0; if(!(vs+vd)) return;
      const k=r.loja_id+'|'+r.data, sa=M.get(k); if(sa&&sa.n>=ns+nd){sa.tr=true; return}
      M.set(k,{v:vs+vd,n:ns+nd,vs,ns,vd,nd,f:'Colibri',tr:!!sa})});
    CP.dias=M; CP.load=null; return M;
  }).catch(e=>{CP.load=null; throw e});
  return CP.load;
}
function cpDia(ids,d){
  const o={v:0,n:0,vs:0,ns:0,vd:0,nd:0,f:new Set(),l:0};
  ids.forEach(id=>{const r=CP.dias&&CP.dias.get(id+'|'+d); if(!r) return; ['v','n','vs','ns','vd','nd'].forEach(k=>o[k]+=r[k]); o.f.add(r.f+(r.tr?' (troca de PDV)':'')); o.l++});
  return o.l?o:null;
}
/* hora a hora de um dia: canal por hora do Colibri › total por hora do Colibri › Saipos */
async function cpHorasCarrega(ids,datas){
  const falta=datas.filter(d=>d&&!ids.every(id=>CP.hr[id+'|'+d]!==undefined)); if(!falta.length) return;
  const [c,s]=await Promise.all([
    sb.from('colibri_dado').select('loja_id,data,rel,x').in('loja_id',ids).in('data',falta).in('rel',['hora','canal_hora']),
    sb.from('saipos_dado').select('loja_id,data,x').in('loja_id',ids).in('data',falta).eq('rel','hora')]);
  ids.forEach(id=>falta.forEach(d=>{CP.hr[id+'|'+d]=null}));
  const C={}; (c.data||[]).forEach(r=>{(C[r.loja_id+'|'+r.data]||(C[r.loja_id+'|'+r.data]={}))[r.rel]=r.x});
  (s.data||[]).forEach(r=>{const k=r.loja_id+'|'+r.data, dd=CP.dias&&CP.dias.get(k); if(dd&&dd.f!=='Saipos') return; delete C[k];
    CP.hr[k]={split:true,h:r.x.map(e=>({h:+e[0],ns:+e[1]||0,vs:+e[2]||0,nd:+e[3]||0,vd:+e[4]||0}))}});
  Object.entries(C).forEach(([k,o])=>{const id=k.split('|')[0];
    if(o.canal_hora) CP.hr[k]={split:true,h:o.canal_hora.map(e=>({h:+e[0],vs:+e[1]||0,vd:(+e[2]||0)+(+e[3]||0)+(+e[4]||0),ns:+e[5]||0,nd:+e[6]||0}))};
    else if(o.hora){const dv=(LBYID[id]||{}).canais==='delivery';
      CP.hr[k]={split:dv,h:o.hora.map(e=>{const v=+e[3]||0,n=+e[4]||0;return dv?{h:+e[0],vs:0,ns:0,vd:v,nd:n}:{h:+e[0],v,n}})}}});
}
function cpHoras(ids,d){
  const H={}; let split=true, tem=false;
  ids.forEach(id=>{const r=CP.hr[id+'|'+d]; if(!r) return; tem=true; if(!r.split) split=false;
    r.h.forEach(e=>{const h=semOrd(e.h), o=H[h]||(H[h]={h,n:0,v:0,ns:0,vs:0,nd:0,vd:0});
      if(e.v!=null){o.v+=e.v;o.n+=e.n}else{o.vs+=e.vs;o.ns+=e.ns;o.vd+=e.vd;o.nd+=e.nd;o.v+=e.vs+e.vd;o.n+=e.ns+e.nd}})});
  return tem?{split,H}:null;
}
/* calendário comparável: a N-ésima ocorrência do dia da semana no mês (1ª sexta, 2º sábado…) contra a mesma do mesmo mês do ano anterior */
const cpNth=iso=>Math.ceil(+iso.slice(8)/7);
function cpPar(iso,anos=1){
  const y=+iso.slice(0,4)-anos, m=+iso.slice(5,7), wd=cpWd(iso), n=cpNth(iso);
  const p1=new Date(y,m-1,1,12), off=(wd-p1.getDay()+7)%7, dia=1+off+7*(n-1);
  return dia>new Date(y,m,0).getDate()?null:`${y}-${String(m).padStart(2,'0')}-${String(dia).padStart(2,'0')}`;
}
const cpOrd=(n,wd)=>n+(wd===6||wd===0?'º':'ª');
const cpUltimo=(ids,wd)=>{let d=addDia(isoHoje(),-1); for(let i=0;i<400;i++,d=addDia(d,-1)) if(cpWd(d)===wd&&cpDia(ids,d)) return d; return null};

/* ---------------- 1. comparativo de vendas ---------------- */
async function renderComp(){
  const el=$('#cpBox'); if(!el) return;
  if(!CP.dias){el.innerHTML='<div class="card"><h3>Comparativo de vendas <small>carregando o histórico…</small></h3></div>';
    try{await cpCarrega()}catch(e){el.innerHTML=`<div class="card"><h3>Comparativo de vendas</h3><p class="muted">Não consegui ler o histórico: ${esc(e.message||e)}</p></div>`;return} if(PO.sub!=='comp') return}
  cpVisao('loja');
  const ids=cpSel(CP.loja);
  if(!CP.a||!cpDia(ids,CP.a)) CP.a=cpUltimo(ids,CP.wd)||addDia(isoHoje(),-1);
  const wdA=cpWd(CP.a);
  // comparar com: mesmo dia do ano passado (Nª ocorrência do dia da semana no mês) · semana passada · melhor da história · outra data
  CP.bm=CP.bm||'ano'; let aviso='';
  if(CP.bm==='ano'){const p=cpPar(CP.a); if(p&&cpDia(ids,p)) CP.b=p; else {CP.b=addDia(CP.a,-7); aviso=`Sem venda ${p?'em '+cpDM(p):'nesse dia'} no ano passado para esta seleção (o histórico começa em jan/2025): comparando com a semana passada.`}}
  else if(CP.bm==='sem') CP.b=addDia(CP.a,-7);
  else if(CP.bm==='best'){const g=uniq([...CP.dias.keys()].map(k=>k.split('|')[1])).filter(d=>d!==CP.a&&cpWd(d)===wdA).map(d=>({d,o:cpDia(ids,d)})).filter(x=>x.o).sort((a,b)=>b.o.v-a.o.v)[0]; CP.b=g?g.d:addDia(CP.a,-7)}
  else if(!CP.b) CP.b=addDia(CP.a,-7);
  // rede: só as lojas que venderam nos dois dias (lojas novas não inflam a comparação)
  const idsC=ids.length>1?ids.filter(id=>CP.dias.get(id+'|'+CP.a)&&CP.dias.get(id+'|'+CP.b)):ids;
  const foraC=ids.filter(id=>!idsC.includes(id)&&CP.dias.get(id+'|'+CP.a));
  const A=cpDia(idsC,CP.a), B=cpDia(idsC,CP.b);
  // melhores dias da semana escolhida, por operação
  const datas=new Map(); CP.dias.forEach((r,k)=>{const [id,d]=k.split('|'); if(ids.includes(id)&&cpWd(d)===CP.wd) datas.set(d,1)});
  const best=CP.loja==='rede'?[{id:'rede',ids}].concat(ids.map(id=>({id,ids:[id]}))):[{id:CP.loja,ids}];
  const rk=best.map(g=>{const ls=[...datas.keys()].map(d=>({d,...(cpDia(g.ids,d)||{})})).filter(o=>o.v>0&&(g.id!=='rede'||o.l===g.ids.length||o.l>=2));
    ls.sort((a,b)=>b.v-a.v); const ult4=ls.slice().sort((a,b)=>b.d.localeCompare(a.d)).slice(0,4);
    return {...g,ls,top:ls.slice(0,CP.top),med4:ult4.length?sum(ult4,o=>o.v)/ult4.length:null,tk4:ult4.length?sum(ult4,o=>o.v)/Math.max(1,sum(ult4,o=>o.n)):null}}).filter(g=>g.ls.length);
  await cpHorasCarrega(idsC,[CP.a,CP.b]);
  if(PO.sub!=='comp') return;
  const HA=cpHoras(idsC,CP.a), HB=cpHoras(idsC,CP.b), split=HA&&HB&&HA.split&&HB.split, modo=split?CP.modo:'tot';
  const pick=(o,m)=>o?m==='sal'?[o.ns,o.vs]:m==='del'?[o.nd,o.vd]:[o.n,o.v]:[0,0];
  const hs=uniq(Object.keys((HA||{}).H||{}).concat(Object.keys((HB||{}).H||{}))).map(Number).sort((a,b)=>a-b).filter(h=>{const a=pick(HA&&HA.H[h],modo),b=pick(HB&&HB.H[h],modo);return a[0]||b[0]});
  const tk=(v,n)=>n?v/n:null;
  const opts=`<option value="rede">Rede · todas as operações</option>`+cpIds().map(id=>`<option value="${id}" ${CP.loja===id?'selected':''}>${esc(lojaNome(id))}</option>`).join('');
  const fonteTxt=o=>o?[...o.f].join(' + '):'sem venda';
  const nomeA=`${CP_WD[wdA]} ${cpDM(CP.a).slice(0,5)}`, nomeB=`${CP_WD[cpWd(CP.b)]} ${cpDM(CP.b)}`;
  const pc=(a,b)=>b?(a/b-1)*100:null, sinal=v=>v>=0?'+':'−', abs=v=>Math.abs(v);
  // frase do resumo
  let frase='';
  if(A&&B){const dv=A.v-B.v, pv=pc(A.v,B.v), pn=pc(A.n,B.n), tA=tk(A.v,A.n), tB=tk(B.v,B.n), pt=pc(tA,tB), dn=A.n-B.n;
    const ref=CP.bm==='ano'&&!aviso?`no mesmo dia do ano passado (${cpOrd(cpNth(CP.a),wdA)} ${CP_WD[wdA]} de ${MESES_L[+CP.a.slice(5,7)-1].toLowerCase()}, ${cpDM(CP.b)})`:CP.bm==='best'?`no melhor ${CP_WD[wdA]} da história (${cpDM(CP.b)})`:`em ${nomeB}`;
    frase=`<b>${nomeA.replace(/^./,c=>c.toUpperCase())}</b> vendeu <b>${brl(A.v)}</b>, <b class="${dv>=0?'up':'down'}">${brl(abs(dv))} ${dv>=0?'a mais':'a menos'} (${sinal(pv)}${nf1.format(abs(pv))}%)</b> do que ${ref}, que fez ${brl(B.v)}.
      Foram <b>${nf0.format(abs(dn))} cupons ${dn>=0?'a mais':'a menos'}</b> (${sinal(pn)}${nf1.format(abs(pn))}%) e cada cupom saiu <b>${cpTk(abs(tA-tB))} ${tA>=tB?'mais caro':'mais barato'}</b> (${sinal(pt)}${nf1.format(abs(pt))}%).
      ${abs(pn)>=abs(pt)?`O que mais pesou foi a <b>quantidade de cupons</b>.`:`O que mais pesou foi o <b>valor de cada cupom</b>.`}`;
    // turnos
    if(HA&&HB){const t=(H,f)=>Object.values(H.H).filter(o=>f(o.h%24)).reduce((s,o)=>s+o.v,0), alm=h=>h>=5&&h<17, jan=h=>!(h>=5&&h<17);
      const a1=t(HA,alm), b1=t(HB,alm), a2=t(HA,jan), b2=t(HB,jan);
      if(b1&&b2) frase+=` No <b>almoço</b> ${a1>=b1?'vendeu':'perdeu'} ${sinal(pc(a1,b1))}${nf1.format(abs(pc(a1,b1)))}% e no <b>jantar</b> ${sinal(pc(a2,b2))}${nf1.format(abs(pc(a2,b2)))}%.`}
  } else frase=A?`Sem venda em ${nomeB} para comparar.`:`Sem venda em ${nomeA}.`;
  const tile=(lbl,a,b,fm)=>{const p=a!=null&&b?pc(a,b):null;return `<div class="cp-big"><span>${lbl}</span><b>${a!=null?fm(a):'—'}</b><em>${p==null?'':`<i class="${p>=0?'up':'down'}">${p>=0?'▲':'▼'} ${nf1.format(abs(p))}%</i>`} antes ${b!=null?fm(b):'—'}</em></div>`};
  const canal=(lbl,na,va,nb,vb)=>`<tr><td>${lbl}</td><td class="num"><b>${cpN(na)}</b> <span class="muted">× ${cpN(nb)}</span></td><td class="num">${cpDelta(na,nb)}</td><td class="num"><b>${cpTk(tk(va,na))}</b> <span class="muted">× ${cpTk(tk(vb,nb))}</span></td><td class="num">${cpDelta(tk(va,na),tk(vb,nb))}</td></tr>`;
  // horas que mais mudaram
  let hTxt='';
  if(hs.length&&HA&&HB){const dd=hs.map(h=>({h,d:pick(HA.H[h],'tot')[1]-pick(HB.H[h],'tot')[1]})).sort((a,b)=>a.d-b.d); const pi=dd[0], me=dd.at(-1);
    hTxt=`${me&&me.d>0?`Melhor hora: <b>${me.h%24}h</b> (<span class="up">+${brl(me.d)}</span>). `:''}${pi&&pi.d<0?`Hora que mais perdeu: <b>${pi.h%24}h</b> (<span class="down">−${brl(-pi.d)}</span>).`:''}`}
  const tabela=hs.map(h=>{const a=pick(HA&&HA.H[h],modo), b=pick(HB&&HB.H[h],modo), ta=tk(a[1],a[0]), tb=tk(b[1],b[0]);
    return `<tr><td>${String(h%24).padStart(2,'0')}h</td><td class="num">${cpN(a[0])}</td><td class="num muted">${cpN(b[0])}</td><td class="num">${a[0]-b[0]>=0?'+':'−'}${nf0.format(Math.abs(a[0]-b[0]))}</td>
      <td class="num">${cpTk(ta)}</td><td class="num muted">${cpTk(tb)}</td><td class="num">${cpDelta(ta,tb)}</td><td class="num">${brl(a[1])}</td><td class="num muted">${brl(b[1])}</td><td class="num">${cpDelta(a[1],b[1])}</td></tr>`}).join('');
  const tot=[pick(A,modo),pick(B,modo)];
  const rkT=(g,n)=>`<table class="po-tbl cp-rk"><thead><tr><th>#</th><th>Dia</th><th class="num">Venda</th><th class="num">Cupons</th><th class="num">Ticket</th></tr></thead><tbody>
    ${g.top.slice(0,n).map((o,i)=>`<tr data-cpd="${o.d}" class="${o.d===CP.a?'on':''}" title="Abrir ${cpDM(o.d)}"><td>${i+1}</td><td>${CP_WDC[cpWd(o.d)]} ${cpDM(o.d)}</td><td class="num"><b>${brl(o.v)}</b></td><td class="num">${cpN(o.n)}</td><td class="num">${cpTk(tk(o.v,o.n))}</td></tr>`).join('')}</tbody></table>`;
  const g0=rk[0];
  const det=(k,t,html)=>`<details class="cp-det" data-cpdet="${k}" ${CP.det&&CP.det[k]?'open':''}><summary>${t}</summary><div class="cp-det-c">${html}</div></details>`;
  el.innerHTML=`<div class="card cp-ctl">
      <label>Operação<select class="inp" id="cpLoja">${opts}</select></label>
      <label>Dia<input class="inp" type="date" id="cpA" value="${CP.a}"></label>
      <div class="cp-cmp"><span class="small muted">Comparar com</span><span class="seg" id="cpBm">${[['ano','mesmo dia do ano passado'],['sem','semana passada'],['best','melhor '+CP_WDC[wdA]+' da história'],['livre','outra data']].map(([k,t])=>`<button data-v="${k}" class="${CP.bm===k?'on':''}">${t}</button>`).join('')}</span>
        ${CP.bm==='livre'?`<input class="inp sm" type="date" id="cpB" value="${CP.b}" style="width:auto">`:''}</div>
    </div>
    <div class="card mt cp-resumo">
      <div class="cp-frase">${frase}</div>
      ${aviso?`<div class="small muted" style="margin-top:6px">${aviso}</div>`:''}
      ${ids.length>1&&foraC.length?`<div class="small muted" style="margin-top:6px">Comparando as mesmas lojas nos dois dias: ${idsC.map(lojaNome).join(', ')}. Fora da comparação (sem venda no outro dia): ${foraC.map(lojaNome).join(', ')}.</div>`:''}
      <div class="cp-bigs">${tile('Venda',A&&A.v,B&&B.v,brl)}${tile('Cupons',A&&A.n,B&&B.n,cpN)}${tile('Ticket médio',A&&tk(A.v,A.n),B&&tk(B.v,B.n),cpTk)}</div>
      ${A&&B?`<table class="po-tbl cp-canal"><thead><tr><th></th><th class="num">Cupons</th><th></th><th class="num">Ticket médio</th><th></th></tr></thead><tbody>
        ${canal('Delivery',A.nd,A.vd,B.nd,B.vd)}${(A.ns||B.ns)&&!A.f.has('Saipos')&&!B.f.has('Saipos')?canal('Salão',A.ns,A.vs,B.ns,B.vs):''}</tbody></table>`:''}
    </div>
    <div class="card mt"><h3>Cupons por hora <span style="display:flex;gap:8px;align-items:center"><span class="seg" id="cpModo">${[['tot','Total'],['sal','Salão'],['del','Delivery']].map(([k,n])=>`<button data-v="${k}" class="${modo===k?'on':''}" ${!split&&k!=='tot'?'disabled':''}>${n}</button>`).join('')}</span></span></h3>
      ${hs.length?`<div class="chart" style="height:230px"><canvas id="cCpCup"></canvas></div><div class="small" style="margin-top:6px">${hTxt}</div>
      ${det('hora','Ver ticket e venda hora a hora',`<div class="chart" style="height:200px"><canvas id="cCpTk"></canvas></div>
        <div class="tbl-wrap mt"><table class="po-tbl cp-h"><thead><tr><th>Hora</th><th class="num">Cupons ${cpDM(CP.a).slice(0,5)}</th><th class="num">${cpDM(CP.b).slice(0,5)}</th><th class="num">Δ</th><th class="num">Ticket</th><th class="num">antes</th><th class="num">Δ</th><th class="num">Venda</th><th class="num">antes</th><th class="num">Δ</th></tr></thead>
        <tbody>${tabela}</tbody><tfoot><tr><td><b>Dia</b></td><td class="num"><b>${cpN(tot[0][0])}</b></td><td class="num muted">${cpN(tot[1][0])}</td><td class="num">${tot[0][0]-tot[1][0]>=0?'+':'−'}${nf0.format(Math.abs(tot[0][0]-tot[1][0]))}</td><td class="num"><b>${cpTk(tk(tot[0][1],tot[0][0]))}</b></td><td class="num muted">${cpTk(tk(tot[1][1],tot[1][0]))}</td><td class="num">${cpDelta(tk(tot[0][1],tot[0][0]),tk(tot[1][1],tot[1][0]))}</td><td class="num"><b>${brl(tot[0][1])}</b></td><td class="num muted">${brl(tot[1][1])}</td><td class="num">${cpDelta(tot[0][1],tot[1][1])}</td></tr></tfoot></table></div>`)}`
      :'<p class="muted">Sem venda por hora para estes dias.</p>'}</div>
    ${cpCalHtml(ids)}
    <div class="card mt"><h3>Melhores ${CP_WD[CP.wd]}s da história <span class="seg" id="cpWd">${[1,2,3,4,5,6,0].map(w=>`<button data-v="${w}" class="${CP.wd===w?'on':''}">${CP_WDC[w]}</button>`).join('')}</span></h3>
      ${g0?`<div class="small muted" style="margin-bottom:8px">${g0.id==='rede'?'Rede':esc(lojaNome(g0.id))} · média das 4 últimas ${CP_WD[CP.wd]}s: <b>${brl(g0.med4)}</b> · clique num dia para comparar</div><div class="tbl-wrap">${rkT(g0,5)}</div>`:'<p class="muted">Sem dias com venda.</p>'}
      ${rk.length>1?det('rkl','Ver o ranking de cada loja',`<div class="grid g2">${rk.slice(1).map(g=>`<div><b>${esc(lojaNome(g.id))}</b> <span class="small muted">média das 4 últimas ${brl(g.med4)}</span><div class="tbl-wrap">${rkT(g,5)}</div></div>`).join('')}</div>`):''}
      ${det('mes','Ver a evolução mês a mês',`<div class="grid g2"><div><div class="small muted">Venda média da ${CP_WD[CP.wd]}</div><div class="chart"><canvas id="cCpMesV"></canvas></div></div><div><div class="small muted">Ticket médio da ${CP_WD[CP.wd]}</div><div class="chart"><canvas id="cCpMesT"></canvas></div></div></div>`)}
    </div>
    <p class="small muted mt">Fontes: ${esc(fonteTxt(A))} no dia, ${esc(fonteTxt(B))} na comparação. Histórico desde jan/2025 (Saipos) e Colibri a partir de 2026. Venda = itens − descontos, sem taxa de entrega; cupom = pedido não cancelado.</p>`;
  // eventos
  $('#cpLoja').value=CP.loja;
  $('#cpLoja').onchange=e=>{CP.loja=e.target.value; cpVisaoSet(CP.loja); CP.a=null; renderComp()};
  $('#cpA').onchange=e=>{if(e.target.value){CP.a=e.target.value; renderComp()}};
  const cb=$('#cpB'); if(cb) cb.onchange=e=>{if(e.target.value){CP.b=e.target.value; renderComp()}};
  $$('#cpBm button').forEach(b=>b.onclick=()=>{CP.bm=b.dataset.v; renderComp()});
  $$('#cpModo button').forEach(b=>b.onclick=()=>{if(b.disabled) return; CP.modo=b.dataset.v; renderComp()});
  $$('#cpWd button').forEach(b=>b.onclick=()=>{CP.wd=+b.dataset.v; renderComp()});
  const cm=$('#cpCalMes'); if(cm) cm.onchange=e=>{CP.cm=e.target.value; renderComp()};
  const ca=$('#cpCalAnos'); if(ca) ca.onchange=e=>{CP.canos=+e.target.value; renderComp()};
  $$('#cpCalMesmas button').forEach(b=>b.onclick=()=>{CP.cmesmas=b.dataset.v==='1'; renderComp()});
  $$('#cpCalWd button').forEach(b=>b.onclick=()=>{CP.cwd=b.dataset.v; renderComp()});
  $$('[data-cpab]').forEach(tr=>tr.onclick=()=>{const [a,b]=tr.dataset.cpab.split('|'); CP.a=a; CP.b=b; CP.bm='livre'; renderComp().then(()=>$('#cpBox').scrollIntoView({behavior:'smooth'}))});
  cpCalGrafico();
  $$('[data-cpd]').forEach(tr=>tr.onclick=()=>{CP.a=tr.dataset.cpd; renderComp(); $('#cpBox').scrollIntoView({behavior:'smooth'})});
  cpDetalhes(el);
  if(hs.length){
    const lab=hs.map(h=>(h%24)+'h'), a=hs.map(h=>pick(HA&&HA.H[h],modo)), b=hs.map(h=>pick(HB&&HB.H[h],modo));
    mk('cCpCup',{type:'bar',data:{labels:lab,datasets:[{label:cpDM(CP.a),data:a.map(x=>x[0]),backgroundColor:'rgba(229,48,63,.85)',borderRadius:4,order:2},
      {type:'line',label:cpDM(CP.b),data:b.map(x=>x[0]),borderColor:C.gold,backgroundColor:C.gold,pointRadius:2.5,borderWidth:2,tension:.3,order:1}]},
      options:{animation:false,plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,font:{size:10.5}}},tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+nf0.format(c.parsed.y)+' cupons'}}},scales:{x:xG,y:{grid:{color:C.grid},border:{display:false},ticks:{maxTicksLimit:5}}}}});
    mk('cCpTk',{type:'line',data:{labels:lab,datasets:[{label:cpDM(CP.a),data:a.map(x=>x[0]?x[1]/x[0]:null),borderColor:C.red,backgroundColor:C.red,pointRadius:2.5,borderWidth:2,tension:.3,spanGaps:true},
      {label:cpDM(CP.b),data:b.map(x=>x[0]?x[1]/x[0]:null),borderColor:C.gold,backgroundColor:C.gold,pointRadius:2.5,borderWidth:2,borderDash:[4,3],tension:.3,spanGaps:true}]},
      options:{animation:false,plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,font:{size:10.5}}},tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+cpTk(c.parsed.y)}}},scales:{x:xG,y:{grid:{color:C.grid},border:{display:false},ticks:{callback:v=>'R$ '+nf0.format(v),maxTicksLimit:5}}}}});
  }
  // média do dia da semana por mês (rede: só meses em que todas as operações da seleção venderam não é exigido; soma por dia)
  const M={}; [...datas.keys()].forEach(d=>{const o=cpDia(ids,d); if(!o||!o.v) return; const m=d.slice(0,7), x=M[m]||(M[m]={v:0,n:0,k:0}); x.v+=o.v; x.n+=o.n; x.k++});
  const ms=Object.keys(M).sort();
  if(ms.length){
    mk('cCpMesV',{type:'bar',data:{labels:ms.map(mesTxt),datasets:[{label:'Venda média',data:ms.map(m=>M[m].v/M[m].k),backgroundColor:'rgba(229,48,63,.85)',borderRadius:4}]},
      options:{animation:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+brl(c.parsed.y)+' · '+M[ms[c.dataIndex]].k+' dia(s)'}}},scales:{x:xG,y:Object.assign({},yR,{ticks:{callback:v=>brlK(v),maxTicksLimit:5}})}}});
    mk('cCpMesT',{type:'line',data:{labels:ms.map(mesTxt),datasets:[{label:'Ticket médio',data:ms.map(m=>M[m].n?M[m].v/M[m].n:null),borderColor:C.gold,backgroundColor:C.gold,pointRadius:3,borderWidth:2,tension:.3}]},
      options:{animation:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+cpTk(c.parsed.y)+' · '+nf0.format(M[ms[c.dataIndex]].n)+' cupons'}}},scales:{x:xG,y:{grid:{color:C.grid},border:{display:false},ticks:{callback:v=>'R$ '+nf0.format(v),maxTicksLimit:5}}}}});
  }
}

/* ---------------- 2. comp por produto ---------------- */
function cpProdCarrega(){
  if(CP.prod) return Promise.resolve(CP.prod);
  if(CP.pload) return CP.pload;
  CP.pload=(async()=>{const {data,error}=await sb.rpc('prod_mes_json',{desde:'2025-01-01'}); if(error) throw error;
    const out=(data||[]).map(e=>({loja_id:e[0],mes:e[1],categoria:e[2],produto:e[3],qtd:e[4],valor:e[5],fonte:e[6]})); CP.prod=out; CP.pload=null; return out})().catch(e=>{CP.pload=null; throw e});
  return CP.pload;
}
async function renderCompProd(){
  const el=$('#cprBox'); if(!el) return;
  if(!CP.prod||!CP.dias){el.innerHTML='<div class="card"><h3>Comp por produto <small>carregando produtos e cupons…</small></h3></div>';
    try{await Promise.all([cpCarrega(),cpProdCarrega()])}catch(e){el.innerHTML=`<div class="card"><h3>Comp por produto</h3><p class="muted">Não consegui ler os produtos: ${esc(e.message||e)}</p></div>`;return} if(PO.sub!=='cprod') return}
  cpVisao('pLoja');
  const ids=cpSel(CP.pLoja);
  const rows=CP.prod.filter(r=>ids.includes(r.loja_id)&&r.produto&&+r.valor>0); // complementos sem valor (ponto, molho à parte) ficam fora
  const catDe={}; CP.prod.forEach(r=>{if(r.fonte==='colibri'&&r.categoria) catDe[cpChave(r.produto)]=r.categoria});
  const meses=uniq(rows.map(r=>r.mes.slice(0,7))).sort();
  if(!meses.length){el.innerHTML='<div class="card"><h3>Comp por produto</h3><p class="muted">Sem produtos para esta seleção.</p></div>';return}
  const mAtual=ymOf(isoHoje()), fech=meses.filter(m=>m<mAtual);
  if(!CP.pa||!meses.includes(CP.pa)) CP.pa=fech.at(-1)||meses.at(-1);
  if(!CP.pb||!meses.includes(CP.pb)) CP.pb=meses.includes(addMes(CP.pa,-12))?addMes(CP.pa,-12):(meses.includes(addMes(CP.pa,-1))?addMes(CP.pa,-1):meses[0]);
  // lojas com produto em cada mês; cupons só dessas lojas
  // rede: só as operações com produto nos dois meses (mesmas lojas)
  const lojasM0=m=>uniq(rows.filter(r=>r.mes.slice(0,7)===m).map(r=>r.loja_id));
  const comuns=CP.pLoja==='rede'?lojasM0(CP.pa).filter(id=>lojasM0(CP.pb).includes(id)):ids;
  const lojasM=m=>lojasM0(m).filter(id=>comuns.includes(id));
  const rowsC=rows.filter(r=>comuns.includes(r.loja_id));
  const cup=m=>{const ls=lojasM(m); let n=0,v=0; for(let d=iniMes(m);d<=fimMes(m);d=addDia(d,1)) ls.forEach(id=>{const r=CP.dias.get(id+'|'+d); if(r){n+=r.n;v+=r.v}}); return {n,v,ls}};
  const cA=cup(CP.pa), cB=cup(CP.pb);
  const agg=m=>{const P={}; rowsC.filter(r=>r.mes.slice(0,7)===m).forEach(r=>{const k=cpChave(r.produto), nm=String(r.produto).replace(/^Diversos - /,''); const o=P[k]||(P[k]={k,nome:nm,cat:catDe[k]||String(r.categoria||'').toUpperCase(),q:0,v:0,f:new Set()}); o.q+=+r.qtd||0; o.v+=+r.valor||0; o.f.add(r.fonte); if(r.fonte==='saipos'&&nm.length>o.nome.length&&!/^Diversos/.test(r.produto)) o.nome=nm}); return P};
  const PA=agg(CP.pa), PB=agg(CP.pb);
  let L=uniq(Object.keys(PA).concat(Object.keys(PB))).map(k=>{const a=PA[k]||{q:0,v:0}, b=PB[k]||{q:0,v:0}, ref=PA[k]||PB[k];
    const pa=a.q?a.v/a.q:null, pb=b.q?b.v/b.q:null, ca=cA.n?a.v/cA.n:0, cb=cB.n?b.v/cB.n:0;
    return {k,nome:ref.nome,cat:ref.cat||'',qa:a.q,qb:b.q,va:a.v,vb:b.v,pa,pb,ca,cb,dc:ca-cb,ia:cA.n?a.q/cA.n*100:0,ib:cB.n?b.q/cB.n*100:0}});
  const cats=uniq(L.map(o=>o.cat).filter(Boolean)).sort();
  const totA=sum(L,o=>o.va), totB=sum(L,o=>o.vb);
  const tkA=cA.n?cA.v/cA.n:null, tkB=cB.n?cB.v/cB.n:null, tpA=cA.n?totA/cA.n:null, tpB=cB.n?totB/cB.n:null;
  // tabela filtrada e ordenada
  let T=L.filter(o=>(!CP.pcat||o.cat===CP.pcat)&&(!CP.pq||cpNorm(o.nome).includes(cpNorm(CP.pq))));
  const ordF={dc:o=>-Math.abs(o.dc),va:o=>-o.va,qa:o=>-o.qa,dq:o=>-((o.qb?o.qa/o.qb:9)),dp:o=>-((o.pa&&o.pb)?o.pa/o.pb:0),nome:o=>o.nome};
  T.sort((a,b)=>{const f=ordF[CP.pord]||ordF.dc, x=f(a), y=f(b); return typeof x==='string'?x.localeCompare(y):x-y});
  const top=L.filter(o=>Math.abs(o.dc)>0.005).sort((a,b)=>Math.abs(b.dc)-Math.abs(a.dc)).slice(0,14).sort((a,b)=>b.dc-a.dc);
  const C2={}; L.forEach(o=>{const c=C2[o.cat||'—']||(C2[o.cat||'—']={cat:o.cat||'—',qa:0,qb:0,va:0,vb:0}); c.qa+=o.qa;c.qb+=o.qb;c.va+=o.va;c.vb+=o.vb});
  const CT=Object.values(C2).sort((a,b)=>b.va-a.va);
  const opts=`<option value="rede">Rede · todas as operações</option>`+cpIds().map(id=>`<option value="${id}" ${CP.pLoja===id?'selected':''}>${esc(lojaNome(id))}</option>`).join('');
  const mOpt=sel=>meses.slice().reverse().map(m=>`<option value="${m}" ${m===sel?'selected':''}>${mesLongo(m)}${m===mAtual?' (parcial)':''}</option>`).join('');
  const th=(k,t,num)=>`<th class="${num?'num':''} cp-o${CP.pord===k?' on':''}" data-po="${k}">${t}</th>`;
  const dR=(a,b)=>{const d=a-b;return `<span class="tn-d ${d>=0?'up':'dn'}">${d>=0?'+':'−'}R$ ${nf2.format(Math.abs(d))}</span>`};
  const sobe=L.filter(o=>o.dc>0.005).sort((a,b)=>b.dc-a.dc).slice(0,3), desce=L.filter(o=>o.dc<-0.005).sort((a,b)=>a.dc-b.dc).slice(0,3);
  const lst=a=>a.map(o=>`<b>${esc(o.nome)}</b> (${o.dc>=0?'+':'−'}R$ ${nf2.format(Math.abs(o.dc))})`).join(', ');
  const dT=ok_(tkA)&&ok_(tkB)?tkA-tkB:null;
  const frase=dT==null?'Sem cupons suficientes para comparar.':`Em <b>${mesLongo(CP.pa).toLowerCase()}</b> cada cupom saiu em média <b>${cpTk(tkA)}</b>, <b class="${dT>=0?'up':'down'}">${dT>=0?'+':'−'}R$ ${nf2.format(Math.abs(dT))} (${dT>=0?'+':'−'}${nf1.format(Math.abs((tkA/tkB-1)*100))}%)</b> que em ${mesLongo(CP.pb).toLowerCase()} (${cpTk(tkB)}).
    ${sobe.length?`<br>O que mais <span class="up">puxou o ticket para cima</span>: ${lst(sobe)} por cupom.`:''}
    ${desce.length?`<br>O que mais <span class="down">puxou para baixo</span>: ${lst(desce)} por cupom.`:''}`;
  const tile=(lbl,a,b,fm)=>{const p=ok_(a)&&b?(a/b-1)*100:null;return `<div class="cp-big"><span>${lbl}</span><b>${ok_(a)?fm(a):'—'}</b><em>${p==null?'':`<i class="${p>=0?'up':'down'}">${p>=0?'▲':'▼'} ${nf1.format(Math.abs(p))}%</i>`} antes ${ok_(b)?fm(b):'—'}</em></div>`};
  const itA=cA.n?sum(L,o=>o.qa)/cA.n:null, itB=cB.n?sum(L,o=>o.qb)/cB.n:null;
  const simples=L.filter(o=>o.qa||o.qb).sort((a,b)=>Math.abs(b.dc)-Math.abs(a.dc)).slice(0,15);
  el.innerHTML=`<div class="card cp-ctl">
      <label>Operação<select class="inp" id="cprLoja">${opts}</select></label>
      <label>Mês<select class="inp" id="cprA">${mOpt(CP.pa)}</select></label>
      <label>Comparar com<select class="inp" id="cprB">${mOpt(CP.pb)}</select></label>
      <div class="cp-q"><button class="btn sm" data-cprq="m12">mesmo mês do ano passado</button><button class="btn sm" data-cprq="m1">mês anterior</button></div>
    </div>
    <div class="card mt cp-resumo">
      <div class="cp-frase">${frase}</div>
      <div class="cp-bigs">${tile('Ticket médio',tkA,tkB,cpTk)}${tile('Cupons',cA.n,cB.n,cpN)}${tile('Itens por cupom',itA,itB,v=>nf2.format(v))}</div>
      <div class="small muted">${CP.pLoja==='rede'?`Mesmas lojas nos dois meses: ${comuns.map(lojaNome).join(', ')||'nenhuma'}.`:esc(lojaNome(CP.pLoja))+'.'} Venda do mês ${brl(cA.v)} × ${brl(cB.v)} (${cpDelta(cA.v,cB.v)}).</div>
    </div>
    <div class="card mt"><h3>O que mexeu no ticket <small>quanto cada produto colocou ou tirou de cada cupom</small></h3>
      <div class="chart" style="height:${Math.max(220,top.length*24)}px"><canvas id="cCprTop"></canvas></div>
      <div class="tbl-wrap mt"><table class="po-tbl cp-p"><thead><tr><th>Produto</th><th class="num">Vendidos</th><th class="num">antes</th><th class="num">Δ</th><th class="num">Preço médio</th><th class="num">Δ preço</th><th class="num">Efeito no ticket</th></tr></thead><tbody>
        ${simples.map(o=>`<tr><td>${esc(o.nome)}</td><td class="num"><b>${cpN(o.qa)}</b></td><td class="num muted">${cpN(o.qb)}</td><td class="num">${o.qb?cpDelta(o.qa,o.qb):o.qa?'<span class="tn-d up">novo</span>':'<span class="tn-d dn">saiu</span>'}</td><td class="num">${cpTk(o.pa||o.pb)}</td><td class="num">${cpDelta(o.pa,o.pb)}</td><td class="num">${dR(o.ca,o.cb)}</td></tr>`).join('')}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">Os 15 produtos que mais mexeram no ticket. Efeito no ticket = quanto o produto vale por cupom agora menos antes: sobe quando sai mais vezes ou fica mais caro.</div>
      <details class="cp-det" data-cpdet="pall" ${CP.det&&CP.det.pall?'open':''}><summary>Ver todos os produtos e categorias</summary><div class="cp-det-c">
        <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap"><input class="inp sm" id="cprQ" placeholder="buscar produto" value="${esc(CP.pq)}" style="width:190px"><select class="inp sm" id="cprCat" style="width:auto"><option value="">Todas as categorias</option>${cats.map(c=>`<option ${CP.pcat===c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="tbl-wrap"><table class="po-tbl cp-p"><thead><tr>${th('nome','Produto')}<th>Categoria</th>${th('qa','Qtd',1)}<th class="num">antes</th>${th('dq','Δ qtd',1)}<th class="num">Preço médio</th><th class="num">antes</th>${th('dp','Δ preço',1)}<th class="num">Por 100 cupons</th><th class="num">antes</th>${th('va','Venda',1)}<th class="num">antes</th>${th('dc','Efeito no ticket',1)}</tr></thead><tbody>
        ${T.map(o=>`<tr><td>${esc(o.nome)}</td><td class="muted small">${esc(o.cat)}</td><td class="num">${cpN(o.qa)}</td><td class="num muted">${cpN(o.qb)}</td><td class="num">${o.qb?cpDelta(o.qa,o.qb):o.qa?'<span class="tn-d up">novo</span>':'—'}</td><td class="num">${cpTk(o.pa)}</td><td class="num muted">${cpTk(o.pb)}</td><td class="num">${cpDelta(o.pa,o.pb)}</td><td class="num">${nf1.format(o.ia)}</td><td class="num muted">${nf1.format(o.ib)}</td><td class="num">${brl(o.va)}</td><td class="num muted">${brl(o.vb)}</td><td class="num">${dR(o.ca,o.cb)}</td></tr>`).join('')}</tbody></table></div>
        <h4 style="margin:16px 0 6px">Por categoria</h4>
        <div class="tbl-wrap"><table class="po-tbl"><thead><tr><th>Categoria</th><th class="num">Qtd</th><th class="num">antes</th><th class="num">Δ</th><th class="num">R$ por cupom</th><th class="num">antes</th><th class="num">Efeito no ticket</th></tr></thead><tbody>
        ${CT.map(c=>`<tr><td>${esc(c.cat)}</td><td class="num">${cpN(c.qa)}</td><td class="num muted">${cpN(c.qb)}</td><td class="num">${cpDelta(c.qa,c.qb)}</td><td class="num">${cpTk(cA.n?c.va/cA.n:null)}</td><td class="num muted">${cpTk(cB.n?c.vb/cB.n:null)}</td><td class="num">${cA.n&&cB.n?dR(c.va/cA.n,c.vb/cB.n):'—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="small muted" style="margin-top:6px">Preço médio = venda do produto ÷ quantidade (mostra reajuste e desconto). Por 100 cupons = quantos saem a cada 100 pedidos. Complementos sem valor ficam fora. Fonte: ${esc(uniq(rowsC.filter(r=>r.mes.slice(0,7)===CP.pa).map(r=>r.fonte==='saipos'?'Saipos':'Colibri')).join(' + ')||'—')} × ${esc(uniq(rowsC.filter(r=>r.mes.slice(0,7)===CP.pb).map(r=>r.fonte==='saipos'?'Saipos':'Colibri')).join(' + ')||'—')}.</div>
      </div></details></div>`;
  cpDetalhes(el);
  $('#cprLoja').value=CP.pLoja;
  $('#cprLoja').onchange=e=>{CP.pLoja=e.target.value; cpVisaoSet(CP.pLoja); CP.pa=CP.pb=null; renderCompProd()};
  $('#cprA').onchange=e=>{CP.pa=e.target.value; renderCompProd()};
  $('#cprB').onchange=e=>{CP.pb=e.target.value; renderCompProd()};
  $('#cprCat').onchange=e=>{CP.pcat=e.target.value; renderCompProd()};
  let tq; $('#cprQ').oninput=e=>{clearTimeout(tq); tq=setTimeout(()=>{CP.pq=e.target.value; renderCompProd(); const i=$('#cprQ'); if(i){i.focus(); i.setSelectionRange(i.value.length,i.value.length)}},350)};
  $$('[data-po]').forEach(h=>h.onclick=()=>{CP.pord=h.dataset.po; renderCompProd()});
  $$('[data-cprq]').forEach(b=>b.onclick=()=>{const m=b.dataset.cprq==='m1'?addMes(CP.pa,-1):addMes(CP.pa,-12); if(meses.includes(m)){CP.pb=m; renderCompProd()} else toast('Sem produtos em '+mesLongo(m)+' para esta seleção')});
  if(top.length) mk('cCprTop',{type:'bar',data:{labels:top.map(o=>o.nome.length>28?o.nome.slice(0,27)+'…':o.nome),datasets:[{label:'Δ R$ por cupom',data:top.map(o=>o.dc),backgroundColor:top.map(o=>o.dc>=0?'rgba(63,197,142,.85)':'rgba(229,48,63,.85)'),borderRadius:4}]},
    options:{indexAxis:'y',animation:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const o=top[c.dataIndex];return [' Δ '+(o.dc>=0?'+':'−')+'R$ '+nf2.format(Math.abs(o.dc))+' por cupom',' qtd '+nf0.format(o.qa)+' × '+nf0.format(o.qb)+' · preço '+cpTk(o.pa)+' × '+cpTk(o.pb)]}}}},
      scales:{x:{grid:{color:C.grid},border:{display:false},ticks:{callback:v=>'R$ '+nf2.format(v),maxTicksLimit:5}},y:{grid:{display:false},border:{display:false},ticks:{font:{size:10.5}}}}}});
}
// coleta nova gravada (Colibri, Saipos…): relê o histórico na próxima montagem da tela
try{const bcCp=new BroadcastChannel('fb-portal'); bcCp.onmessage=e=>{if(e.data&&e.data.tipo==='dados'){CP.dias=null;CP.prod=null;CP.hr={}}}}catch(e){}

/* ---------- calendário comparável ano a ano (Nª ocorrência do dia da semana no mês) ---------- */
let CP_CAL=null;
function cpCalHtml(ids){
  const hj=isoHoje(), mAt=ymOf(hj);
  const ms=uniq([...CP.dias.keys()].filter(k=>ids.includes(k.split('|')[0])).map(k=>k.split('|')[1].slice(0,7))).concat([mAt]).filter((v,i,a)=>a.indexOf(v)===i).sort().reverse();
  if(!CP.cm||!ms.includes(CP.cm)) CP.cm=mAt;
  const m=CP.cm, cwd=CP.cwd||'all', an=CP.canos||1, y0=+m.slice(0,4)-an;
  const dias=[]; for(let d=iniMes(m);d<=fimMes(m);d=addDia(d,1)) if(cwd==='all'||cpWd(d)===+cwd) dias.push(d);
  const tk=(v,n)=>n?v/n:null;
  // mesmas lojas: em cada par de dias só entram as operações que venderam nos dois (padrão na rede)
  const mesmas=ids.length>1&&CP.cmesmas!==false, tem=(id,x)=>!!(x&&CP.dias.get(id+'|'+x));
  const doMes=ids.filter(id=>[...Array(31).keys()].some(i=>tem(id,addDia(iniMes(m),i))&&addDia(iniMes(m),i)<=fimMes(m)));
  const L=dias.map(d=>{const b=cpPar(d,an), fut=d>=hj, idsP=!mesmas?ids:fut?doMes.filter(id=>tem(id,b)):ids.filter(id=>tem(id,d)&&tem(id,b));
    const A=!fut&&idsP.length?cpDia(idsP,d):null, B=b&&idsP.length?cpDia(idsP,b):null; return {d,b,n:cpNth(d),wd:cpWd(d),A,B,fut}});
  const sem=[1,2,3,4,5].map(n=>{const ls=L.filter(o=>o.n===n); if(!ls.length) return null;
    const ok=ls.filter(o=>o.A&&o.B); // só dias que já aconteceram e têm par no ano passado
    const s=k=>[sum(ok,o=>o.A[k]),sum(ok,o=>o.B[k])], sb=k=>sum(ls,o=>o.B?o.B[k]:0);
    return {n,ls,ok,v:s('v'),c:s('n'),vb:sb('v'),cb:sb('n'),de:ls[0].d,ate:ls.at(-1).d}}).filter(Boolean);
  CP_CAL={m,sem,y0};
  const okT=L.filter(o=>o.A&&o.B), vA=sum(okT,o=>o.A.v), vB=sum(okT,o=>o.B.v), nA=sum(okT,o=>o.A.n), nB=sum(okT,o=>o.B.n);
  const vBm=sum(L,o=>o.B?o.B.v:0), restoB=sum(L.filter(o=>o.fut&&o.B),o=>o.B.v);
  const d=(a,b)=>cpDelta(a,b);
  const linha=o=>{const tA=o.A&&tk(o.A.v,o.A.n), tB=o.B&&tk(o.B.v,o.B.n);
    return `<tr ${o.b&&!o.fut?`data-cpab="${o.d}|${o.b}" title="Abrir hora a hora: ${cpDM(o.d)} × ${cpDM(o.b)}"`:''} class="${o.fut?'fut':''}">
      <td><b>${cpOrd(o.n,o.wd)} ${CP_WDC[o.wd]}</b></td><td>${cpDM(o.d)}</td><td class="muted">${o.b?cpDM(o.b):'não houve'}</td>
      <td class="num"><b>${o.A?brl(o.A.v):o.fut?'<span class="muted">'+(o.d===hj?'hoje':'a vir')+'</span>':'—'}</b></td><td class="num muted">${o.B?brl(o.B.v):'—'}</td><td class="num">${o.A&&o.B?d(o.A.v,o.B.v):''}</td>
      <td class="num">${o.A?cpN(o.A.n):''}</td><td class="num muted">${o.B?cpN(o.B.n):''}</td><td class="num">${o.A&&o.B?d(o.A.n,o.B.n):''}</td>
      <td class="num">${o.A?cpTk(tA):''}</td><td class="num muted">${o.B?cpTk(tB):''}</td><td class="num">${o.A&&o.B?d(tA,tB):''}</td></tr>`};
  const sub=s=>`<tr class="cp-sub"><td colspan="3"><b>${s.n}ª semana</b> <span class="muted small">dias ${+s.de.slice(8)}–${+s.ate.slice(8)}${s.ok.length<s.ls.length&&s.ok.length?` · comparando ${s.ok.length} de ${s.ls.length} dias`:''}</span></td>
      <td class="num"><b>${s.ok.length?brl(s.v[0]):'—'}</b></td><td class="num muted">${s.ok.length?brl(s.v[1]):brl(s.vb)}</td><td class="num">${s.ok.length?d(s.v[0],s.v[1]):''}</td>
      <td class="num">${s.ok.length?cpN(s.c[0]):''}</td><td class="num muted">${s.ok.length?cpN(s.c[1]):cpN(s.cb)}</td><td class="num">${s.ok.length?d(s.c[0],s.c[1]):''}</td>
      <td class="num">${s.ok.length?cpTk(tk(s.v[0],s.c[0])):''}</td><td class="num muted">${s.ok.length?cpTk(tk(s.v[1],s.c[1])):cpTk(tk(s.vb,s.cb))}</td><td class="num">${s.ok.length?d(tk(s.v[0],s.c[0]),tk(s.v[1],s.c[1])):''}</td></tr>`;
  const pv=vB?(vA/vB-1)*100:null, tA=tk(vA,nA), tB=tk(vB,nB);
  const fr=okT.length?`<b>${mesLongo(m)}</b> até ontem vendeu <b>${brl(vA)}</b>, <b class="${pv>=0?'up':'down'}">${pv>=0?'+':'−'}${nf1.format(Math.abs(pv))}%</b> sobre os mesmos dias de ${mesLongo(y0+m.slice(4)).toLowerCase()} (${brl(vB)}).
      Cupons ${cpDelta(nA,nB)} · ticket médio ${cpTk(tA)} (${cpDelta(tA,tB)}).${restoB&&vB?` Se o resto do mês seguir esse ritmo, fecha perto de <b>${brl(vA+restoB*vA/vB)}</b> (${mesLongo(y0+m.slice(4)).toLowerCase()} fechou ${brl(vBm)}).`:''}`:'';
  const semTiles=sem.map(s=>{const p=s.ok.length&&s.v[1]?(s.v[0]/s.v[1]-1)*100:null;
    return `<div class="cp-sem"><span>${s.n}ª semana <em>dias ${+s.de.slice(8)}–${+s.ate.slice(8)}</em></span>${p!=null?`<b class="${p>=0?'up':'down'}">${p>=0?'▲ +':'▼ −'}${nf1.format(Math.abs(p))}%</b><small>${brl(s.v[0])} × ${brl(s.v[1])}${s.ok.length<s.ls.length?' · até agora':''}</small>`:`<b class="muted">a vir</b><small>meta: ${brl(s.vb)} em ${y0}</small>`}</div>`}).join('');
  return `<div class="card mt"><h3>Mês × mesmo mês do ano passado <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <select class="inp sm" id="cpCalMes" style="width:auto">${ms.map(x=>`<option value="${x}" ${x===m?'selected':''}>${mesLongo(x)}</option>`).join('')}</select>
      <select class="inp sm" id="cpCalAnos" style="width:auto">${[1,2,3,4].map(a=>{const yy=+m.slice(0,4)-a, tem=[...CP.dias.keys()].some(k=>ids.includes(k.split('|')[0])&&k.split('|')[1].startsWith(yy+m.slice(4)));return `<option value="${a}" ${a===an?'selected':''}>× ${mesLongo(yy+m.slice(4))}${tem?'':' (sem dados)'}</option>`}).join('')}</select></span></h3>
    ${okT.length?`<div class="cp-frase">${fr}</div>`:`<div class="small muted">Sem vendas de ${mesLongo(y0+m.slice(4))} nas fontes do portal: o histórico começa em jan/2025 (Saipos).</div>`}
    <div class="cp-sems">${semTiles}</div>
    <div class="chart mt" style="height:180px"><canvas id="cCpCal"></canvas></div>
    <div class="small muted">Cada dia é comparado com o mesmo dia da semana na mesma posição do mês no ano anterior: 1ª sexta × 1ª sexta, 2º sábado × 2º sábado. Semana = dias 1–7, 8–14, 15–21, 22–28 e 29 em diante.${ids.length>1&&mesmas?' Só entram as lojas que venderam nos dois anos.':''}</div>
    ${`<details class="cp-det" data-cpdet="cal" ${CP.det&&CP.det.cal?'open':''}><summary>Ver dia a dia</summary><div class="cp-det-c">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${ids.length>1?`<span class="seg" id="cpCalMesmas"><button data-v="1" class="${CP.cmesmas!==false?'on':''}">mesmas lojas</button><button data-v="0" class="${CP.cmesmas===false?'on':''}">todas as lojas</button></span>`:''}<span class="seg" id="cpCalWd"><button data-v="all" class="${cwd==='all'?'on':''}">todos os dias</button>${[1,2,3,4,5,6,0].map(w=>`<button data-v="${w}" class="${cwd===String(w)?'on':''}">${CP_WDC[w]}</button>`).join('')}</span></div>
      <div class="tbl-wrap"><table class="po-tbl cp-cal"><thead><tr><th>Dia</th><th>${m.slice(0,4)}</th><th>${y0}</th><th class="num">Venda</th><th class="num">${y0}</th><th class="num">Δ</th><th class="num">Cupons</th><th class="num">${y0}</th><th class="num">Δ</th><th class="num">Ticket</th><th class="num">${y0}</th><th class="num">Δ</th></tr></thead>
      <tbody>${sem.map(s=>s.ls.map(linha).join('')+sub(s)).join('')}</tbody>
      <tfoot><tr><td colspan="3"><b>Mês · dias comparáveis</b></td><td class="num"><b>${brl(vA)}</b></td><td class="num muted">${brl(vB)}</td><td class="num">${d(vA,vB)}</td><td class="num"><b>${cpN(nA)}</b></td><td class="num muted">${cpN(nB)}</td><td class="num">${d(nA,nB)}</td><td class="num"><b>${cpTk(tA)}</b></td><td class="num muted">${cpTk(tB)}</td><td class="num">${d(tA,tB)}</td></tr></tfoot></table></div>
      <div class="small muted" style="margin-top:6px">Clique num dia para ver a comparação dele lá em cima. Dias que ainda vão acontecer mostram quanto o mesmo dia fez no ano passado.</div></div></details>`}</div>`;
}
function cpCalGrafico(){
  if(!CP_CAL||!document.getElementById('cCpCal')) return;
  const S=CP_CAL.sem, y=CP_CAL.m.slice(0,4);
  mk('cCpCal',{type:'bar',data:{labels:S.map(s=>`${s.n}ª semana (${+s.de.slice(8)}–${+s.ate.slice(8)})`),datasets:[
    {label:y,data:S.map(s=>s.ok.length?s.v[0]:null),backgroundColor:'rgba(229,48,63,.85)',borderRadius:4},
    {label:String(CP_CAL.y0),data:S.map(s=>s.ok.length?s.v[1]:s.vb),backgroundColor:'rgba(242,179,61,.75)',borderRadius:4}]},
    options:{animation:false,plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,font:{size:10.5}}},tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+brl(c.parsed.y),afterBody:it=>{const s=S[it[0].dataIndex];return s.ok.length&&s.ok.length<s.ls.length?`(${s.ok.length} de ${s.ls.length} dias já comparáveis)`:''}}}},
      scales:{x:xG,y:Object.assign({},yR,{ticks:{callback:v=>brlK(v),maxTicksLimit:5}})}}});
}

/* "ver detalhes": lembra o que ficou aberto e redesenha os gráficos que estavam escondidos */
function cpDetalhes(root){
  CP.det=CP.det||{};
  root.querySelectorAll('details[data-cpdet]').forEach(d=>d.addEventListener('toggle',()=>{CP.det[d.dataset.cpdet]=d.open;
    if(d.open) d.querySelectorAll('canvas').forEach(c=>{try{charts[c.id]&&charts[c.id].resize()}catch(e){}})}));
}

/* ---------- Painel › Resultado › "Comp mês a mês e acumulado do ano": a mesma tabela também em cupons e ticket médio ----------
   Venda: a tabela original (fechamento do grupo no DRE). Cupons e ticket: caixa deste ano (Colibri) × caixa do ano anterior (Saipos),
   loja a loja; "mesmas lojas" só conta a loja no mês em que ela vendeu em pelo menos 80% dos dias comparados do ano anterior. */
function poCompAnoCaixa(ids,gl,mes,fim){
  const m=PO.compMet||'v';
  return `<div id="poCompAno"><div style="display:flex;justify-content:flex-end;margin-top:18px"><span class="seg" id="poCompMet">${[['v','Venda'],['n','Cupons'],['t','Ticket médio']].map(([k,t])=>`<button data-v="${k}" class="${m===k?'on':''}">${t}</button>`).join('')}</span></div>
    <div id="poCompAnoTab">${m==='v'?poCompAnoHtml(ids,gl,mes,fim).replace('<h3 style="margin-top:18px">','<h3 style="margin-top:4px">'):'<p class="muted small">carregando cupons…</p>'}</div></div>`;
}
function poCompAnoLiga(ids,gl,mes,fim){
  $$('#poCompMet button').forEach(b=>b.onclick=()=>{PO.compMet=b.dataset.v; $$('#poCompMet button').forEach(x=>x.classList.toggle('on',x===b)); poCompAnoMet(ids,gl,mes,fim)});
  if((PO.compMet||'v')!=='v') poCompAnoMet(ids,gl,mes,fim);
}
async function poCompAnoMet(ids,gl,mes,fim){
  const el=$('#poCompAnoTab'); if(!el) return; const met=PO.compMet||'v';
  if(met==='v'){el.innerHTML=poCompAnoHtml(ids,gl,mes,fim).replace('<h3 style="margin-top:18px">','<h3 style="margin-top:4px">'); return}
  el.innerHTML='<p class="muted small">carregando cupons…</p>';
  return cpCompAnoTabela(el,ids,gl,mes,fim,met,false);
  try{await cpCarrega()}catch(e){el.innerHTML=`<p class="muted">Não consegui ler o histórico de cupons: ${esc(e.message||e)}</p>`;return}
  const ano=mes.slice(0,4), aa=d=>addDia(d,-364), mg=gl.filter(id=>ids.includes(id)), G=(id,d)=>CP.dias.get(id+'|'+d);
  const meses=[]; for(let k=1;k<=+mes.slice(5,7);k++) meses.push(ano+'-'+String(k).padStart(2,'0'));
  const ac={T:{v:0,n:0},M:{v:0,n:0},A:{v:0,n:0}}, L=[];
  for(const m of meses){
    const fech=m<mes, ds=[]; for(let d=iniMes(m),f=fech?fimMes(m):fim;d<=f;d=addDia(d,1)) ds.push(d);
    const ma=(+m.slice(0,4)-1)+m.slice(4), dsA=fech?(()=>{const o=[];for(let d=iniMes(ma);d<=fimMes(ma);d=addDia(d,1))o.push(d);return o})():ds.map(aa);
    const soma=(ls,dd)=>{let v=0,n=0;ls.forEach(id=>dd.forEach(d=>{const r=G(id,d);if(r){v+=r.v;n+=r.n}}));return {v,n}};
    const cob=id=>dsA.filter(d=>G(id,d)).length>=.8*dsA.length; // a loja existia (e estava no sistema) no período do ano anterior
    const lm=mg.filter(cob);
    const T=soma(ids,ds), M=soma(lm,ds), A=soma(lm,dsA);
    const ok=A.n>0;
    if(ok){['T','M','A'].forEach(k=>{const x={T,M,A}[k];ac[k].v+=x.v;ac[k].n+=x.n})}
    L.push({m,fech,T,M,A,ok,lm,acum:ok?JSON.parse(JSON.stringify(ac)):null});
  }
  const vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad', pv=v=>v==null?'—':(v>0?'+':'')+nf1.format(v)+'%';
  const cel=v=>v==null||!isFinite(v)?'<span class="muted">—</span>':poCel(pv(v),vst(v));
  const val=x=>met==='n'?x.n:(x.n?x.v/x.n:null), fm=v=>v==null?'—':met==='n'?nf0.format(v):'R$ '+nf2.format(v);
  const comp=(a,b)=>a!=null&&b?(a/b-1)*100:null, dif=(a,b)=>a!=null&&b!=null?(met==='n'?(a-b>=0?'+':'−')+nf0.format(Math.abs(a-b)):(a-b>=0?'+':'−')+'R$ '+nf2.format(Math.abs(a-b))):'—';
  const lin=x=>{const t=val(x.T), mm=val(x.M), a=val(x.A);
    return `<tr><td><b>${esc(mesTxt(x.m))}</b>${x.fech?'':`<div class="small muted">até ${fmtD(fim).slice(0,5)}</div>`}${x.ok&&x.lm.length<mg.length?`<div class="small muted">mesmas: ${x.lm.map(lojaNome).join(', ')}</div>`:''}</td>
      <td class="num">${x.T.n?fm(t):'—'}</td><td class="num">${x.ok?fm(mm):'—'}</td><td class="num">${x.ok?fm(a):'—'}</td>
      <td class="num">${x.ok?cel(comp(mm,a)):cel(null)}</td><td class="num">${x.ok?cel(comp(t,a)):cel(null)}</td><td class="num">${x.ok?dif(t,a):'—'}</td>
      <td class="num po-gs">${x.acum?cel(comp(val(x.acum.M),val(x.acum.A))):cel(null)}</td><td class="num">${x.acum?cel(comp(val(x.acum.T),val(x.acum.A))):cel(null)}</td></tr>`};
  const nome=met==='n'?'Cupons':'Ticket médio', tT=val(ac.T), tM=val(ac.M), tA=val(ac.A);
  el.innerHTML=`<h3 style="margin-top:4px">Comp mês a mês e acumulado do ano <small>${met==='n'?'cupons (pedidos não cancelados)':'ticket médio = venda ÷ cupons'} · ${ano} × ${+ano-1} · caixa: Colibri este ano, Saipos no ano anterior</small></h3>
    <div class="tbl-wrap"><table><thead><tr><th>Mês</th><th class="num">Este ano · todas as lojas</th><th class="num">Este ano · mesmas lojas</th><th class="num">Ano anterior</th><th class="num">Comp mesmas lojas</th><th class="num">Comp total</th><th class="num">${met==='n'?'Crescimento em cupons':'Diferença no ticket'}</th><th class="num po-gs">Acumulado · mesmas lojas</th><th class="num">Acumulado · total</th></tr></thead><tbody>
    ${L.map(lin).join('')}
    <tr class="tot"><td><b>Acumulado ${ano}</b><div class="small muted">meses com ano anterior</div></td><td class="num"><b>${fm(tT)}</b></td><td class="num"><b>${fm(tM)}</b></td><td class="num"><b>${fm(tA)}</b></td><td class="num">${cel(comp(tM,tA))}</td><td class="num">${cel(comp(tT,tA))}</td><td class="num"><b>${dif(tT,tA)}</b></td><td></td><td></td></tr></tbody></table></div>
    <p class="small muted" style="margin-top:8px">${nome} do caixa nos dois anos (este ano Colibri; ano anterior Saipos, que começou em jan/2025). Mesmas lojas = ${esc(mg.map(lojaNome).join(', '))}, contadas no mês só quando venderam em pelo menos 80% dos dias do mesmo período do ano anterior (por isso janeiro e os primeiros meses da Vila Mariana podem ficar de fora). Total = todas as lojas abertas este ano contra o mesmo ano anterior. Meses fechados: mês inteiro × mês inteiro; mês em andamento: até ontem × mesmos dias da semana do ano anterior. Venda do caixa = itens − descontos, sem taxa de entrega.</p>`;
}

/* filtro "Visão" do Painel (rede ou uma loja) vale também no Comparativo e no Comp por produto, e vice-versa */
function cpVisao(k){const v=PO.lojaSel; if(!v) return; const ok=v==='rede'||cpIds().includes(v); if(ok&&CP['_v'+k]!==v){CP['_v'+k]=v; CP[k]=v; if(k==='loja')CP.a=null; else CP.pa=CP.pb=null}}
function cpVisaoSet(v){PO.lojaSel=v; CP._vloja=CP._vpLoja=v; CP.loja=CP.pLoja=v; if(v!=='rede'){PO.prLoja=v;PO.vcLoja=v} const g=$('#grpLoja'); if(g) g.value=v}

/* Minha loja (Painel › Resultado com uma loja na Visão): o mesmo comp mês a mês da rede, só desta loja.
   Venda, cupons e ticket do caixa nos dois anos (o fechamento do DRE do ano anterior é do grupo, sem divisão por loja). */
function mlCompAno(id,ref){
  const box=$('#mlCompBox'); if(!box) return;
  const mes=S.mes, ontem=addDia(isoHoje(),-1), fim=ref&&ref.startsWith(mes)&&ref<=ontem?ref:(fimMes(mes)<ontem?fimMes(mes):ontem);
  const m=PO.compMetL||'v';
  box.innerHTML=`<div class="card mt po-comp"><h3>Comp anual · crescimento de ${esc(lojaNome(id))} <small id="mlCompPer">carregando…</small></h3>
    <div class="grid g4" id="mlCompKpis" style="margin-bottom:12px"></div>
    <div style="display:flex;justify-content:flex-end"><span class="seg" id="mlCompMet">${[['v','Venda'],['n','Cupons'],['t','Ticket médio']].map(([k,t])=>`<button data-v="${k}" class="${m===k?'on':''}">${t}</button>`).join('')}</span></div>
    <div id="mlCompTab"><p class="muted small">carregando o comp da loja…</p></div></div>`;
  $$('#mlCompMet button').forEach(b=>b.onclick=()=>{PO.compMetL=b.dataset.v; $$('#mlCompMet button').forEach(x=>x.classList.toggle('on',x===b)); cpCompAnoTabela($('#mlCompTab'),[id],[id],mes,fim,PO.compMetL,true)});
  cpCompAnoTabela($('#mlCompTab'),[id],[id],mes,fim,m,true).then(()=>mlCompKpis(id,mes,fim));
}
/* KPIs do mês da loja, no mesmo formato do comp da rede: mesmos dias da semana do ano anterior (364 dias) */
function mlCompKpis(id,mes,fim){
  const el=$('#mlCompKpis'); if(!el||!CP.dias) return;
  const ini=iniMes(mes); if(fim<ini){el.innerHTML='';return}
  const ds=poDias(ini,fim), aa=d=>addDia(d,-364), dsA=ds.map(aa), G=(i,d)=>CP.dias.get(i+'|'+d);
  const cx=(ls,dd)=>{let v=0,n=0;ls.forEach(i=>dd.forEach(d=>{const r=G(i,d);if(r){v+=r.v;n+=r.n}}));return {v,n}};
  const per=`${fmtD(ini).slice(0,5)} a ${fmtD(fim).slice(0,5)}`, perA=`${fmtD(aa(ini)).slice(0,5)}/${aa(ini).slice(2,4)} a ${fmtD(aa(fim)).slice(0,5)}/${aa(fim).slice(2,4)}`;
  const pe=$('#mlCompPer'); if(pe) pe.textContent=`${per} contra ${perA} (mesmos dias da semana do ano anterior)`;
  const cob=dsA.filter(d=>G(id,d)).length>=.8*dsA.length;
  const T=poSoma([id],ds,poVendaDia), CA=cx([id],dsA), CT=cx([id],ds), grp=poGrpLojas(), sg=cx(grp,dsA).v, GF=(poGrpSoma(dsA)||{}).v;
  const A=cob&&CA.v>0?(T&&T.f.has('dre')&&GF&&sg>0?GF*CA.v/sg:CA.v):null; // período sem DRE: caixa × caixa
  // iFood × iFood, dia a dia em que os dois anos têm iFood
  let I=0,IA=0; ds.forEach(d=>{const x=poIfoodDia(id,d),y=poIfoodDia(id,aa(d)); if(x&&y&&y.v>0){I+=x.v;IA+=y.v}});
  const pc=(a,b)=>a!=null&&b?(a/b-1)*100:null, vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad';
  const kp=(lbl,val,f,sub,st)=>kpi(lbl,val,f,sub).replace('class="card kpi"',`class="card kpi${st?' kpi-'+st:''}"`);
  const cV=T&&A?pc(T.v,A):null, cN=cob?pc(CT.n,CA.n):null, tA=CT.n?CT.v/CT.n:null, tB=cob&&CA.n?CA.v/CA.n:null, cT=pc(tA,tB), cI=IA?pc(I,IA):null;
  el.innerHTML=cob?
    kp('Comp da loja · venda',cV,'var',`${brlK(T?T.v:0)} × ${brlK(A)} · ${T&&T.f.has('dre')?'venda oficial × fechamento do ano anterior':'caixa × caixa do ano anterior'}${cI!=null?` · iFood × iFood: ${(cI>=0?'+':'')+nf1.format(cI)}%`:''}`,vst(cV))+
    kp('Comp de cupons',cN,'var',`${nf0.format(CT.n)} × ${nf0.format(CA.n)} cupons`,vst(cN))+
    kp('Ticket médio',tA,'ticket',`antes ${tB?'R$ '+nf2.format(tB):'—'}${cT!=null?` · ${(cT>=0?'+':'')+nf1.format(cT)}%`:''}`,vst(cT))+
    kpi('Crescimento em reais',T&&A?T.v-A:null,'brlK','venda a mais que no mesmo período do ano anterior')
    :`<div class="card kpi" style="grid-column:1/-1"><div class="lbl">Comp da loja</div><div class="sub">Sem venda de ${esc(lojaNome(id))} no mesmo período do ano anterior: loja nova (o comp começa quando ela completar um ano) ou anterior ao histórico do portal (jan/2025).</div></div>`;
  animateKpis(el);
}
async function cpCompAnoTabela(el,ids,gl,mes,fim,met,loja){
  if(!el) return;
  try{await cpCarrega()}catch(e){el.innerHTML=`<p class="muted">Não consegui ler o histórico: ${esc(e.message||e)}</p>`;return}
  const ano=mes.slice(0,4), aa=d=>addDia(d,-364), mg=gl.filter(id=>ids.includes(id)), G=(id,d)=>CP.dias.get(id+'|'+d);
  const meses=[]; for(let k=1;k<=+mes.slice(5,7);k++) meses.push(ano+'-'+String(k).padStart(2,'0'));
  const ac={T:{v:0,n:0},M:{v:0,n:0},A:{v:0,n:0}}, L=[];
  for(const m of meses){
    const fech=m<mes, ds=[]; for(let d=iniMes(m),f=fech?fimMes(m):fim;d<=f;d=addDia(d,1)) ds.push(d);
    const ma=(+m.slice(0,4)-1)+m.slice(4), dsA=fech?(()=>{const o=[];for(let d=iniMes(ma);d<=fimMes(ma);d=addDia(d,1))o.push(d);return o})():ds.map(aa);
    const soma=(ls,dd)=>{let v=0,n=0;ls.forEach(id=>dd.forEach(d=>{const r=G(id,d);if(r){v+=r.v;n+=r.n}}));return {v,n}};
    const lm=mg.filter(id=>dsA.filter(d=>G(id,d)).length>=.8*dsA.length);
    const T=soma(ids,ds), M=soma(lm,ds), A=soma(lm,dsA);
    if(met==='v'){
      // venda oficial do portal (fechamento do DRE da loja nos meses fechados, caixa no resto) — a mesma do Resultado
      const ox=poSoma(ids,ds,poVendaDia); T.v=ox?ox.v:0; const om=poSoma(lm,ds,poVendaDia); M.v=om?om.v:0;
      // mês com fechamento no DRE: ano anterior = fechamento do grupo no DRE dividido pelo peso de cada loja no caixa (Saipos).
      // mês sem fechamento (venda do caixa): ano anterior pelo caixa do Saipos, igual com igual.
      if(ox&&ox.f.has('dre')){const c=poGrpCfg(), grp=poGrpLojas(), sg=soma(grp,dsA).v, gf=fech?(c&&c.meses[ma]&&+c.meses[ma].fat>0?+c.meses[ma].fat:null):((poGrpSoma(ds.map(aa))||{}).v||null);
        if(gf&&sg>0) A.v=gf*A.v/sg} else A.cx=true;
    }
    const ok=A.n>0&&A.v>0;
    if(ok){['T','M','A'].forEach(k=>{const x={T,M,A}[k];ac[k].v+=x.v;ac[k].n+=x.n})}
    L.push({m,fech,T,M,A,ok,lm,acum:ok?JSON.parse(JSON.stringify(ac)):null});
  }
  const vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad', pv=v=>v==null?'—':(v>0?'+':'')+nf1.format(v)+'%';
  const cel=v=>v==null||!isFinite(v)?'<span class="muted">—</span>':poCel(pv(v),vst(v));
  const val=x=>met==='v'?x.v:met==='n'?x.n:(x.n?x.v/x.n:null), fm=v=>v==null?'—':met==='v'?brlK(v):met==='n'?nf0.format(v):'R$ '+nf2.format(v);
  const comp=(a,b)=>a!=null&&b?(a/b-1)*100:null;
  const dif=(a,b)=>{if(a==null||b==null) return '—'; const d=a-b, s=d>=0?'+':'−'; return met==='v'?s+brlK(Math.abs(d)):met==='n'?s+nf0.format(Math.abs(d)):s+'R$ '+nf2.format(Math.abs(d))};
  const nome=met==='v'?'venda oficial (a mesma do Resultado e do DRE)':met==='n'?'cupons (pedidos não cancelados)':'ticket médio = venda ÷ cupons';
  if(loja&&!L.some(x=>x.ok)){el.innerHTML=`<h3 style="margin-top:4px">Comp mês a mês e acumulado do ano · ${esc(lojaNome(ids[0]))}</h3><p class="muted">Sem venda desta loja no ano anterior: loja nova (o comp começa quando ela completar um ano) ou anterior ao histórico do portal, que começa em jan/2025.</p>`;return}
  const lin=x=>{const t=val(x.T), mm=val(x.M), a=val(x.A);
    return loja?`<tr><td><b>${esc(mesTxt(x.m))}</b>${x.fech?'':`<div class="small muted">até ${fmtD(fim).slice(0,5)}</div>`}${met==='v'&&x.A.cx&&x.ok?'<div class="small muted">caixa × caixa</div>':''}</td>
      <td class="num">${x.T.n?fm(t):'—'}</td><td class="num">${x.ok?fm(a):'—'}</td><td class="num">${x.ok?cel(comp(t,a)):cel(null)}</td><td class="num">${x.ok?dif(t,a):'—'}</td>
      <td class="num po-gs">${x.acum?cel(comp(val(x.acum.T),val(x.acum.A))):cel(null)}</td></tr>`
    :`<tr><td><b>${esc(mesTxt(x.m))}</b>${x.fech?'':`<div class="small muted">até ${fmtD(fim).slice(0,5)}</div>`}${x.ok&&x.lm.length<mg.length?`<div class="small muted">mesmas: ${x.lm.map(lojaNome).join(', ')}</div>`:''}</td>
      <td class="num">${x.T.n?fm(t):'—'}</td><td class="num">${x.ok?fm(mm):'—'}</td><td class="num">${x.ok?fm(a):'—'}</td>
      <td class="num">${x.ok?cel(comp(mm,a)):cel(null)}</td><td class="num">${x.ok?cel(comp(t,a)):cel(null)}</td><td class="num">${x.ok?dif(t,a):'—'}</td>
      <td class="num po-gs">${x.acum?cel(comp(val(x.acum.M),val(x.acum.A))):cel(null)}</td><td class="num">${x.acum?cel(comp(val(x.acum.T),val(x.acum.A))):cel(null)}</td></tr>`};
  const tT=val(ac.T), tM=val(ac.M), tA=val(ac.A), difH=met==='v'?'Crescimento em reais':met==='n'?'Crescimento em cupons':'Diferença no ticket';
  const head=loja?`<th>Mês</th><th class="num">Este ano</th><th class="num">Ano anterior</th><th class="num">Comp</th><th class="num">${difH}</th><th class="num po-gs">Acumulado do ano</th>`
    :`<th>Mês</th><th class="num">Este ano · todas as lojas</th><th class="num">Este ano · mesmas lojas</th><th class="num">Ano anterior</th><th class="num">Comp mesmas lojas</th><th class="num">Comp total</th><th class="num">${difH}</th><th class="num po-gs">Acumulado · mesmas lojas</th><th class="num">Acumulado · total</th>`;
  const totL=loja?`<tr class="tot"><td><b>Acumulado ${ano}</b><div class="small muted">meses com ano anterior</div></td><td class="num"><b>${fm(tT)}</b></td><td class="num"><b>${fm(tA)}</b></td><td class="num">${cel(comp(tT,tA))}</td><td class="num"><b>${dif(tT,tA)}</b></td><td></td></tr>`
    :`<tr class="tot"><td><b>Acumulado ${ano}</b><div class="small muted">meses com ano anterior</div></td><td class="num"><b>${fm(tT)}</b></td><td class="num"><b>${fm(tM)}</b></td><td class="num"><b>${fm(tA)}</b></td><td class="num">${cel(comp(tM,tA))}</td><td class="num">${cel(comp(tT,tA))}</td><td class="num"><b>${dif(tT,tA)}</b></td><td></td><td></td></tr>`;
  el.innerHTML=`<h3 style="margin-top:4px">Comp mês a mês e acumulado do ano${loja?' · '+esc(lojaNome(ids[0])):''} <small>${nome} · ${ano} × ${+ano-1}${met==='v'?'':' · caixa: Colibri este ano, Saipos no ano anterior'}</small></h3>
    <div class="tbl-wrap"><table><thead><tr>${head}</tr></thead><tbody>${L.map(lin).join('')}${totL}</tbody></table></div>
    <p class="small muted" style="margin-top:8px">${loja?(met==='v'?'Este ano: venda oficial da loja, igual ao Resultado. Meses com fechamento no DRE: ano anterior = fechamento do grupo no DRE dividido entre as lojas pelo peso de cada uma no caixa do Saipos (o DRE do ano anterior não tem divisão por loja). Meses ainda sem fechamento (\"caixa × caixa\"): caixa deste ano (Colibri) × caixa do ano anterior (Saipos), porque o caixa fica abaixo do fechamento oficial.':'Cupons e ticket do caixa da loja nos dois anos (Colibri este ano, Saipos no ano anterior).')+' O mês só entra quando a loja vendeu em pelo menos 80% dos dias do mesmo período do ano anterior.':`Mesmas lojas = ${esc(mg.map(lojaNome).join(', '))}, contadas no mês só quando venderam em pelo menos 80% dos dias do mesmo período do ano anterior (por isso janeiro e os primeiros meses da Vila Mariana podem ficar de fora). Total = todas as lojas abertas este ano contra o mesmo ano anterior.`} Meses fechados: mês inteiro × mês inteiro; mês em andamento: até ontem × mesmos dias da semana do ano anterior. Venda do caixa = itens − descontos, sem taxa de entrega.</p>`;
}

/* venda e cupons do caixa (Colibri/Saipos) de um conjunto de lojas em dias dados; null enquanto o histórico não carregou */
function cpCaixaSoma(ls,dias){if(!CP.dias) return null; let v=0,n=0,t=false; ls.forEach(id=>dias.forEach(d=>{const r=CP.dias.get(id+'|'+d); if(r){v+=r.v;n+=r.n;t=true}})); return t?{v,n,f:new Set(['caixa'])}:null}
