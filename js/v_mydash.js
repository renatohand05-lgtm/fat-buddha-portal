/* ================= PRODUTOS, CANAIS E HORA A HORA (MyDash) =================
   Dados do MyDash (BI sobre o PDV Colibri), copiados todo dia às 05h40 pela tarefa agendada
   via mydash_importar: mydash_dia (venda do dia, canais), mydash_mes (canais, categorias e turnos do mês),
   mydash_hora (venda por hora) e mydash_produtos (curva de produtos do mês ou do dia).
   A venda do dia também vai para vendas_diarias / vendas_hora, que alimentam o Painel e Vendas. */
const MX = {loja:'', mes:null, busca:'', prod:{}, hora:{}};
const MX_CANAIS = ['iFood','Delivery próprio','Balcão','99Food'];
const MX_DS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const mxLojas = () => { const t=new Set((S.db.mydash_mes||[]).map(r=>r.loja_id)); return LOJAS.filter(l=>t.has(l.id)&&(P.veTudo||P.gestor||S.minhas.includes(l.id))); };
const mxIds = () => MX.loja ? [MX.loja] : mxLojas().map(l=>l.id);
function mxSoma(objs){ const o={}; objs.forEach(x=>Object.entries(x||{}).forEach(([k,v])=>o[k]=(o[k]||0)+(+v||0))); return o; }
function mxMes(m){
  const ids=mxIds(), rs=(S.db.mydash_mes||[]).filter(r=>r.mes===m&&ids.includes(r.loja_id));
  if(!rs.length) return null;
  return {f:sum(rs,r=>+r.faturamento||0), p:sum(rs,r=>+r.pedidos||0), c:mxSoma(rs.map(r=>r.canais)), g:mxSoma(rs.map(r=>r.categorias)), t:mxSoma(rs.map(r=>r.turnos)), n:rs.length};
}
const mxPct = (a,b) => b ? a/b*100 : null;
const mxDelta = (a,b,pp) => {
  if(a==null||b==null) return '';
  if(pp){ const d=a-b; return `${d>=0?'▲':'▼'} ${(d>0?'+':'')+nf1.format(d)} p.p. vs mês anterior`; }
  if(!b) return ''; const d=(a/b-1)*100; return `${d>=0?'▲':'▼'} ${(d>0?'+':'')+nf1.format(d)}% vs mês anterior`;
};

async function mxCarregaProd(m){
  const k=m+'|'+mxIds().join(','); if(MX.prod[k]) return MX.prod[k];
  const ids=mxIds(); let q=sb.from('mydash_produtos').select('loja_id,periodo,produto,categoria,qtd,valor').in('loja_id',ids);
  // mês fechado: curva mensal; mês corrente: soma dos dias
  q = m<ymOf(isoHoje()) ? q.eq('periodo',m) : q.like('periodo',m+'-%');
  const {data,error}=await q.range(0,9999); if(error){console.warn(error.message);return MX.prod[k]=[]}
  const mp=new Map(); (data||[]).forEach(r=>{const o=mp.get(r.produto)||{produto:r.produto,categoria:r.categoria,qtd:0,valor:0};o.qtd+=+r.qtd||0;o.valor+=+r.valor||0;mp.set(r.produto,o)});
  return MX.prod[k]=[...mp.values()].sort((a,b)=>b.valor-a.valor);
}
async function mxCarregaHora(ini,fim){
  const k=ini+'|'+fim+'|'+mxIds().join(','); if(MX.hora[k]) return MX.hora[k];
  const {data,error}=await sb.from('mydash_hora').select('loja_id,data,hora,valor').in('loja_id',mxIds()).gte('data',ini).lte('data',fim).range(0,19999);
  if(error){console.warn(error.message);return MX.hora[k]=[]}
  return MX.hora[k]=data||[];
}

function renderMix(){
  const ls=mxLojas(), top=$('#mxTop');
  if(!ls.length){top.innerHTML='<div class="empty">Ainda não há dados do MyDash no portal.</div>';['#mxKpis','#tMxCat','#tMxProd','#tMxHora'].forEach(s=>$(s).innerHTML='');return}
  if(MX.loja&&!ls.some(l=>l.id===MX.loja)) MX.loja='';
  const meses=[...new Set((S.db.mydash_mes||[]).map(r=>r.mes))].sort().reverse();
  if(!MX.mes||!meses.includes(MX.mes)) MX.mes=meses.find(m=>m<ymOf(isoHoje()))||meses[0];
  const cf=cfg('mydash')||{}, quando=cf.ultima_importacao?new Date(cf.ultima_importacao).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):null;
  top.innerHTML=`<div class="rs-top"><label class="f" style="margin:0"><span>Loja</span><select class="inp" id="mxLoja"><option value="">Rede (${ls.length} lojas)</option>${optLojas(ls,MX.loja)}</select></label>
    <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="mxMesSel">${meses.map(m=>`<option value="${m}" ${m===MX.mes?'selected':''}>${mesLongo(m)}${m===ymOf(isoHoje())?' (parcial)':''}</option>`).join('')}</select></label>
    <div class="small muted">Fonte: <b>MyDash</b> (PDV Colibri)${quando?` · atualizado em ${quando}`:''} · a Butantã ainda não aparece no MyDash</div></div>`;
  $('#mxLoja').onchange=e=>{MX.loja=e.target.value;renderMix()};
  $('#mxMesSel').onchange=e=>{MX.mes=e.target.value;renderMix()};

  const A=mxMes(MX.mes), B=mxMes(addMes(MX.mes,-1));
  const tA=A?A.f/(A.p||1):null, tB=B?B.f/(B.p||1):null;
  const ifA=A?mxPct(A.c.iFood||0,A.f):null, ifB=B?mxPct(B.c.iFood||0,B.f):null;
  const prA=A?mxPct(A.c['Delivery próprio']||0,A.f):null, prB=B?mxPct(B.c['Delivery próprio']||0,B.f):null;
  const jA=A?mxPct(A.t.Jantar||0,(A.t.Jantar||0)+(A.t['Almoço']||0)):null, jB=B?mxPct(B.t.Jantar||0,(B.t.Jantar||0)+(B.t['Almoço']||0)):null;
  // mês em andamento: faturamento e pedidos não se comparam com o mês anterior inteiro
  const parcial=MX.mes===ymOf(isoHoje()), ult=parcial?diasDoMes(MX.mes).filter(d=>mxIds().some(id=>IDX.vd.has(id+'|'+d))).at(-1):null;
  const subP=parcial?`mês em andamento${ult?' · de 01 a '+fmtD(ult).slice(0,5):''}`:null;
  $('#mxKpis').innerHTML=
    kpi('Faturamento',A&&A.f,'brlK',subP||mxDelta(A&&A.f,B&&B.f))+
    kpi('Pedidos',A&&A.p,'int',subP||mxDelta(A&&A.p,B&&B.p))+
    kpi('Ticket médio',tA,'ticket',mxDelta(tA,tB))+
    kpi('Participação iFood',ifA,'pct1',mxDelta(ifA,ifB,true))+
    kpi('Delivery próprio',prA,'pct1',mxDelta(prA,prB,true))+
    kpi('Jantar no faturamento',jA,'pct1',mxDelta(jA,jB,true));
  animateKpis($('#mxKpis'));

  // canais mês a mês (empilhado, cores fixas por canal)
  const ms=meses.slice().reverse().slice(-12), M=ms.map(mxMes);
  const canais=MX_CANAIS.concat([...new Set(M.flatMap(x=>x?Object.keys(x.c):[]))].filter(c=>!MX_CANAIS.includes(c)));
  const usados=canais.filter(c=>M.some(x=>x&&(x.c[c]||0)>0));
  mk('cMxCanal',{type:'bar',data:{labels:ms.map(m=>mesLongo(m).slice(0,3)+'/'+m.slice(2,4)+(m===ymOf(isoHoje())?' (parcial)':'')),
    datasets:usados.map(c=>({label:c,data:M.map(x=>x?Math.round(x.c[c]||0):null),backgroundColor:PAL[canais.indexOf(c)%PAL.length],borderColor:'rgba(20,14,12,1)',borderWidth:{top:2},borderRadius:4,stack:'s'}))},
    options:{plugins:{legend:{display:true,position:'bottom'},tooltip:{callbacks:{label:c=>{const t=M[c.dataIndex];return ` ${c.dataset.label}: ${brl(c.parsed.y)} · ${nf1.format(c.parsed.y/t.f*100)}%`}}}},scales:{y:{...yR,stacked:true},x:{...xG,stacked:true}}}});

  // categorias do mês
  const cats=A?Object.entries(A.g).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]):[];
  const totC=sum(cats,c=>c[1]);
  $('#tMxCat').innerHTML=cats.length?`<thead><tr><th>Categoria</th><th class="num">Faturamento</th><th class="num">%</th><th class="num">${parcial?'mix vs mês anterior':'vs mês anterior'}</th></tr></thead><tbody>${cats.map(([k,v])=>{
      const totB=B?sum(Object.values(B.g),x=>+x||0):0;
      // mês em andamento: compara a participação no mix (p.p.), não o valor
      const pb=parcial?(B&&totB?(v/totC-(B.g[k]||0)/totB)*100:null):(B&&B.g[k]?(v/B.g[k]-1)*100:null);
      return `<tr><td>${esc(k)}</td><td class="num">${brl(v)}</td><td class="num rs-heat" style="--o:${(v/cats[0][1]*.55).toFixed(2)}"><i></i><span>${nf1.format(v/totC*100)}%</span></td><td class="num ${pb==null?'':pb>=0?'up':'down'}">${pb==null?'—':(pb>0?'+':'')+nf1.format(pb)+(parcial?' p.p.':'%')}</td></tr>`}).join('')}</tbody>`
    :'<tr><td><div class="empty">Sem categorias neste mês.</div></td></tr>';

  mxProdutos(); mxHora();
}

async function mxProdutos(){
  const el=$('#tMxProd'); el.innerHTML='<tr><td class="muted small">Carregando…</td></tr>';
  const m=MX.mes, [cur,ant]=await Promise.all([mxCarregaProd(m),mxCarregaProd(addMes(m,-1))]);
  if(m!==MX.mes) return;
  const antM=new Map(ant.map(r=>[r.produto,r])), tot=sum(cur,r=>r.valor);
  let ac=0; const rows=cur.filter(r=>r.valor>0).map((r,i)=>{ac+=r.valor;const pa=ac/tot;return {...r,rank:i+1,part:r.valor/tot,classe:pa<=.8?'A':pa<=.95?'B':'C',ant:antM.get(r.produto)}});
  const b=MX.busca.trim().toLowerCase(), vis=b?rows.filter(r=>(r.produto+' '+r.categoria).toLowerCase().includes(b)):rows;
  $('#mxProdInfo').textContent=rows.length?`${rows.length} produtos · ${brl(tot)}${m===ymOf(isoHoje())?' · soma dos dias importados':''}`:'';
  if(!rows.length){el.innerHTML=`<tr><td><div class="empty">${m===ymOf(isoHoje())?`Os produtos de ${mesLongo(m).toLowerCase()} entram dia a dia: a tarefa das 05h40 grava os produtos vendidos no dia anterior.`:`A curva de produtos de ${mesLongo(m).toLowerCase()} ainda não foi importada. A tarefa diária preenche um mês por vez.`}</div></td></tr>`;return}
  el.innerHTML=`<thead><tr><th class="num">#</th><th>Produto</th><th>Categoria</th><th class="num">Qtd</th><th class="num">Faturamento</th><th class="num">% do mês</th><th>Curva</th><th class="num">Qtd mês anterior</th><th class="num">Variação</th></tr></thead><tbody>${vis.slice(0,150).map(r=>{
    const v=r.ant&&r.ant.qtd?(r.qtd/r.ant.qtd-1)*100:null;
    return `<tr><td class="num muted">${r.rank}</td><td><b>${esc(r.produto)}</b></td><td class="small muted">${esc(r.categoria||'')}</td><td class="num">${nf0.format(r.qtd)}</td><td class="num">${brl(r.valor)}</td><td class="num">${nf1.format(r.part*100)}%</td><td><span class="tag mx-${r.classe.toLowerCase()}">${r.classe}</span></td><td class="num muted">${r.ant?nf0.format(r.ant.qtd):'—'}</td><td class="num ${v==null?'':v>=0?'up':'down'}">${v==null?'—':(v>0?'+':'')+nf1.format(v)+'%'}</td></tr>`}).join('')}</tbody>`;
  $('#mxCsv').onclick=()=>csv(`produtos_${MX.loja||'rede'}_${m}.csv`,[['#','Produto','Categoria','Qtd','Faturamento','% do mês','Curva','Qtd mês anterior']].concat(rows.map(r=>[r.rank,r.produto,r.categoria,r.qtd,r.valor.toFixed(2).replace('.',','),(r.part*100).toFixed(1).replace('.',','),r.classe,r.ant?r.ant.qtd:''])));
}

async function mxHora(){
  const el=$('#tMxHora'); el.innerHTML='<tr><td class="muted small">Carregando…</td></tr>';
  const m=MX.mes, ini=iniMes(m), fim=fimMes(m) < isoHoje() ? fimMes(m) : isoHoje();
  const rs=await mxCarregaHora(ini,fim); if(m!==MX.mes) return;
  const dias=new Set(rs.map(r=>r.data)), porDs={};
  // média por dia da semana × hora (soma das lojas escolhidas em cada dia)
  const cel={}; rs.forEach(r=>{const ds=new Date(r.data+'T12:00:00').getDay();cel[ds+'|'+r.hora]=(cel[ds+'|'+r.hora]||0)+ +r.valor});
  dias.forEach(d=>{const ds=new Date(d+'T12:00:00').getDay();porDs[ds]=(porDs[ds]||0)+1});
  const horas=[...new Set(rs.map(r=>r.hora))].sort((a,b)=>((a+19)%24)-((b+19)%24));
  $('#mxHoraInfo').textContent=dias.size?`${dias.size} dia(s) de ${mesLongo(m).toLowerCase()} com hora a hora · média por dia da semana`:'';
  if(!rs.length){el.innerHTML='<tr><td><div class="empty">O hora a hora deste mês ainda está sendo carregado do MyDash (a tarefa diária preenche o histórico aos poucos).</div></td></tr>';return}
  const ord=[1,2,3,4,5,6,0].filter(d=>porDs[d]);
  const val=(d,h)=>porDs[d]?(cel[d+'|'+h]||0)/porDs[d]:0, mx=Math.max(...ord.flatMap(d=>horas.map(h=>val(d,h))));
  const totH=h=>sum(ord,d=>cel[d+'|'+h]||0)/dias.size;
  el.innerHTML=`<thead><tr><th>Dia</th>${horas.map(h=>`<th class="num">${h}h</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>${ord.map(d=>`<tr><td><b>${MX_DS[d]}</b> <span class="small muted">${porDs[d]}×</span></td>${horas.map(h=>{const v=val(d,h);return `<td class="num rs-heat" style="--o:${mx?(v/mx*.85).toFixed(2):0}" title="${MX_DS[d]} ${h}h · média ${brl(v)}"><i></i><span>${v?nf0.format(v):'—'}</span></td>`}).join('')}<td class="num"><b>${brlK(sum(horas,h=>val(d,h)))}</b></td></tr>`).join('')}
    <tr><td class="muted">Média</td>${horas.map(h=>`<td class="num muted">${nf0.format(totH(h))}</td>`).join('')}<td class="num muted">${brlK(sum(horas,totH))}</td></tr></tbody>`;
}

function initMix(){
  $('#mxBusca').oninput=e=>{MX.busca=e.target.value;mxProdutos()};
}
