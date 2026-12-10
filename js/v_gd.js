/* =====================================================================
   GESTÃO DE DELIVERY — dados do app "Gestão de Delivery" (Toqan / iFood)
   O arquivo do Toqan (index.html ou JSON) é importado pela tela "Fontes e importação";
   o banco guarda o snapshot dividido por loja (delivery_snap / delivery_snap_loja).
   Desconhecido = null, nunca zero.
   ===================================================================== */
let GD={sub:'ini',jan:'d7',de:'',ate:'',snap:null,carregado:false,itLoja:'',itOrd:'gmv',revLoja:''};
const GD_SUBS=[['ini','Início'],['comp','Comparar lojas'],['vendas','Vendas e pedidos'],['funil','Funil e conversão'],['oper','Operação e entrega'],['aval','Avaliações'],['super','Super Restaurante'],['canc','Cancelamentos'],
  ['card','Cardápio'],['camp','Campanhas'],['fin','Financeiro'],['cli','Clientes e mercado'],['opp','Oportunidades'],['fontes','Fontes e importação']];
const gdN=v=>typeof v==='number'&&isFinite(v);
const gdSum=(a,f)=>{let t=0,n=0;a.forEach(x=>{const v=f(x);if(gdN(v)){t+=v;n++}});return n?t:null};
const gdDiv=(a,b)=>gdN(a)&&gdN(b)&&b!==0?a/b:null;
const gdPct=(v,d=1)=>gdN(v)?(v*100).toFixed(d).replace('.',',')+'%':'—';
const gdInt=v=>gdN(v)?nf0.format(v):'—';
const gdMin=v=>gdN(v)?nf0.format(Math.round(v))+' min':'—';
// minutos com segundos (ex.: 12 min 24 s) para as tabelas de preparo e entrega
const gdMinS=(v,sinal)=>{if(!gdN(v)) return '—'; const t=Math.round(Math.abs(v)*60), m=Math.floor(t/60), s=t%60, sg=sinal?(v>0?'+':v<0?'−':''):(v<0?'−':''); return `${sg}${m} min${s?` ${String(s).padStart(2,'0')} s`:''}`};
const gdBRL=v=>gdN(v)?'R$ '+nf2.format(v):'—';
const gdDM=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7):'';
const gdLerp=(v,bad,good)=>Math.max(0,Math.min(1,(v-bad)/(good-bad)));
const GD_DIAS=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

async function gdCarregar(force){
  if(GD.carregado&&!force) return;
  const {data:s,error}=await sb.from('delivery_snap').select('id,gerado_em,data_ate,rede,importado_em').order('gerado_em',{ascending:false,nullsFirst:false}).order('id',{ascending:false}).limit(1);
  if(error){console.error(error);GD.snap=null;GD.carregado=true;return}
  if(!s||!s.length){GD.snap=null;GD.carregado=true;return}
  const {data:ls}=await sb.from('delivery_snap_loja').select('loja_id,dados').eq('snap_id',s[0].id);
  const lojas={};(ls||[]).forEach(r=>lojas[r.loja_id]=r.dados);
  GD.snap={...s[0],lojas};
  try{const {data:ch}=await sb.from('ifood_cardapio').select('loja_id,data,resumo,atualizado_em').order('data',{ascending:false}).limit(400); GD.cardHist=ch||[]}catch(e){GD.cardHist=[]}
  try{const {data:pz}=await sb.from('ifood_pausas').select('loja_id,data,item,categoria,preco').gte('data',addDia(isoHoje(),-30)).order('data',{ascending:false}).limit(3000); GD.pausas=pz||[]}catch(e){GD.pausas=[]}
  try{const {data:rr}=await sb.from('rel_ruptura_itens').select('*').order('semana',{ascending:false}).limit(1000); GD.rupRel=rr||[]}catch(e){GD.rupRel=[]}
  try{const {data:cp}=await sb.from('ifood_campanhas').select('loja_id,periodo,fim,inicio,resumo,atualizado_em').order('fim',{ascending:false}).limit(600); GD.campHist=cp||[]}catch(e){GD.campHist=[]}
  try{const {data:fm}=await sb.from('ifood_financeiro_mes').select('loja_id,mes,dados,atualizado_em').order('mes',{ascending:false}).limit(600); GD.finHist=fm||[]}catch(e){GD.finHist=[]}
  try{const [c1,c2]=await Promise.all([pagTudo(o=>sb.from('ifood_cancelamentos').select('loja_id,pedido,data_hora,data,turno,faixa,status,motivo,impactou_super,valor_cancelado,origem',o).order('data_hora',{ascending:true})),sb.from('ifood_canc_cobertura').select('*')]); GD.canc=c1||[]; GD.cancCob=(c2&&c2.data)||[]}catch(e){GD.canc=[];GD.cancCob=[]}
  try{const {data:su}=await sb.from('ifood_super').select('*').order('capturado_em',{ascending:false}).limit(500); GD.super=su||[]}catch(e){GD.super=[]}
  GD.carregado=true;
}
const gdL=id=>(GD.snap&&GD.snap.lojas[id])||{};
const gdMeta=()=>{const ids=Object.keys(GD.snap?GD.snap.lojas:{});return (GD.snap&&GD.snap.rede&&GD.snap.rede.windows)?GD.snap.rede:(ids.length?gdL(ids[0]).meta||{}:{})};
function gdIds(){
  if(!GD.snap) return [];
  const disp=Object.keys(GD.snap.lojas), vis=poLojas().map(l=>l.id).filter(id=>disp.includes(id));
  if(PO.lojaSel&&PO.lojaSel!=='rede') return vis.filter(id=>id===PO.lojaSel);
  return vis;
}
const gdAll=(ids,k)=>ids.flatMap(id=>(gdL(id)[k]||[]).map(x=>({...x,loja:id})));

/* período livre (De/até): janelas e KPIs calculados do ifood_diario (dia a dia, desde nov/2025) */
const gdPerJan=()=>{if(!GD.ate)GD.ate=addDia(isoHoje(),-1);if(!GD.de)GD.de=addDia(GD.ate,-29);if(GD.de>GD.ate)[GD.de,GD.ate]=[GD.ate,GD.de];
  const n=poDias(GD.de,GD.ate).length;return {per:{start:GD.de,end:GD.ate},perprev:{start:addDia(GD.de,-n),end:addDia(GD.de,-1)}}};
const gdWins=()=>Object.assign({},(GD.snap?gdMeta().windows:null)||{},GD.jan==='per'?gdPerJan():{});
const gdJt=w=>w==='d7'?'últimos 7 dias':w==='d30'?'últimos 30 dias':(()=>{const j=gdPerJan().per;return `${fmtD(j.start)} a ${fmtD(j.end)}`})();
const gdJn=w=>w==='d7'?'7 dias':w==='d30'?'30 dias':gdJt(w);
function gdKDiario(ids,w){
  const j=gdPerJan()[w]; const rows=(S.db.ifood_diario||[]).filter(r=>ids.includes(r.loja_id)&&!r.demo&&r.data>=j.start&&r.data<=j.end);
  if(!rows.length) return {gmv:null,orders:null,cancelled:null,rating:null,ratingCount:null,ticket:null,cancelRate:null};
  const nb=v=>v==null?null:+v, gmv=gdSum(rows,r=>nb(r.faturamento)), orders=gdSum(rows,r=>nb(r.pedidos)), cancelled=gdSum(rows,r=>nb(r.cancelados));
  const rr=rows.filter(r=>r.nota!=null), rc=gdSum(rr,r=>+r.avaliacoes||1), rw=gdSum(rr,r=>(+r.nota)*(+r.avaliacoes||1));
  return {gmv,orders,cancelled,ratingCount:rr.some(r=>r.avaliacoes!=null)?gdSum(rr,r=>nb(r.avaliacoes)):null,rating:gdDiv(rw,rc),ticket:gdDiv(gmv,gdN(orders)&&gdN(cancelled)?orders-cancelled:orders),cancelRate:gdN(cancelled)?gdDiv(cancelled,orders):null};
}
const gdDireto=()=>((gdMeta().sources)||[]).some(s=>s.id==='portal');
/* ---------- cálculos (mesma regra do app do Toqan) ---------- */
function gdK(ids,w){
  if(w==='per'||w==='perprev') return gdKDiario(ids,w);
  const rows=ids.map(id=>gdL(id).kpis&&gdL(id).kpis[w]).filter(Boolean);
  if(!rows.length) return {gmv:null,orders:null,cancelled:null,rating:null,ratingCount:null,ticket:null,cancelRate:null};
  const gmv=gdSum(rows,r=>r.gmv), orders=gdSum(rows,r=>r.orders), cancelled=gdSum(rows,r=>r.cancelled), rc=gdSum(rows,r=>r.ratingCount);
  const rw=gdSum(rows,r=>gdN(r.rating)&&gdN(r.ratingCount)?r.rating*r.ratingCount:null);
  return {gmv,orders,cancelled,ratingCount:rc,rating:gdDiv(rw,rc),ticket:gdDiv(gmv,gdN(orders)&&gdN(cancelled)?orders-cancelled:orders),cancelRate:gdDiv(cancelled,orders)};
}
function gdCmp(ids,w){
  const cur=gdK(ids,w), prev=gdK(ids,w+'prev'), ch=(a,b)=>gdN(a)&&gdN(b)&&b!==0?(a-b)/b:null;
  return {cur,prev,delta:{gmv:ch(cur.gmv,prev.gmv),orders:ch(cur.orders,prev.orders),ticket:ch(cur.ticket,prev.ticket),cancelRate:gdN(cur.cancelRate)&&gdN(prev.cancelRate)?cur.cancelRate-prev.cancelRate:null,rating:gdN(cur.rating)&&gdN(prev.rating)?cur.rating-prev.rating:null}};
}
function gdCatScore(c){
  if(!c||!gdN(c.items)||!c.items) return null;
  if(c.photoMissing==null&&c.descMissing==null&&c.pausedAddonGroups&&!c.pausedAddonGroups.length&&!c.addonsLidos) return null;
  let s=1-((c.photoMissing||0)+(c.descMissing||0))/(2*c.items);
  if((c.pausedAddonGroups||[]).length) s=Math.min(s,0.59);
  return Math.max(0,Math.min(1,s));
}
function gdHealth(ids,w){
  const c=gdCmp(ids,w), parts=[];
  if(gdN(c.delta.gmv)) parts.push(['Vendas',30,gdLerp(c.delta.gmv,-0.2,0.1)]);
  if(gdN(c.cur.cancelRate)) parts.push(['Cancelamento',30,gdLerp(-c.cur.cancelRate,-0.06,-0.015)]);
  if(gdN(c.cur.rating)) parts.push(['Nota',25,gdLerp(c.cur.rating,4.3,4.9)]);
  const cs=ids.map(id=>gdCatScore((gdL(id).catalog||[])[0])).filter(gdN);
  if(cs.length) parts.push(['Cardápio',15,cs.reduce((a,b)=>a+b,0)/cs.length]);
  const ws=parts.reduce((a,p)=>a+p[1],0);
  return {score:ws?Math.round(parts.reduce((a,p)=>a+p[1]*p[2],0)/ws*100):null,parts,...c};
}
const gdNivel=s=>s==null?'neu':s>=75?'ok':s>=55?'warn':'bad';
/* ---------- onde estou perdendo dinheiro no delivery (30 dias do iFood) ----------
   pausas: cada leitura diária do cardápio com o item pausado conta 1 dia; venda/dia do item = faturamento dele em 30 dias ÷ 30
           (se ficou pausado quase o mês todo, estima pelo peso do item nas outras lojas × faturamento desta loja)
   cancelamentos: pedidos cancelados × ticket médio · loja fechada: horas fora do ar × venda por hora aberta */
const gdNm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/^promocao do dia!?\s*/,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const gdPausaIgnorar=p=>!p.preco||/desativad|controle/i.test(p.categoria||'')||/edite o nome/i.test(p.item||'');
function gdPerdas(ids){
  const lojas=Object.keys(GD.snap?GD.snap.lojas:{}), base={};
  lojas.forEach(id=>{const L=gdL(id), k=(L.kpis||{}).d30||{}, ip={}; (L.itemPerformance||[]).forEach(x=>{const n=gdNm(x.name); ip[n]=(ip[n]||0)+(+x.gmv||0)}); base[id]={gmv:+k.gmv||0,orders:+k.orders||0,cancelled:+k.cancelled||0,ip}});
  const share=(n,exc)=>{let g=0,t=0;lojas.filter(id=>id!==exc&&base[id].gmv>0).forEach(id=>{g+=base[id].ip[n]||0;t+=base[id].gmv});return t?g/t:0};
  const ultDia=(GD.pausas||[]).reduce((a,p)=>p.data>a?p.data:a,'');
  const itens=[];
  ids.forEach(id=>{
    const ps=(GD.pausas||[]).filter(p=>p.loja_id===id&&!gdPausaIgnorar(p)), por={};
    ps.forEach(p=>{const n=gdNm(p.item); const o=por[n]||(por[n]={loja:id,item:p.item,cat:p.categoria,preco:+p.preco,dias:new Set(),agora:false}); if(String(p.item).length<String(o.item).length) o.item=p.item; o.dias.add(p.data); if(p.data===ultDia) o.agora=true});
    const B=base[id]||{gmv:0,ip:{}}, vDia=B.gmv/30;
    Object.entries(por).forEach(([n,o])=>{const own=B.ip[n]||0, sh=share(n,id), prox=sh*B.gmv;
      // vendeu pouco no mês porque ficou pausado: usa o peso do item nas outras lojas
      const usaProxy=own<prox*0.35&&prox>0, d30=usaProxy?prox:own, dia=d30/30, dias=o.dias.size;
      itens.push({...o,dias,dia,peso:vDia?dia/vDia:null,perdido:dia*dias,proxy:usaProxy,semVenda:!d30})});
  });
  const porLoja=ids.map(id=>{const L=gdL(id), B=base[id]||{gmv:0,orders:0,cancelled:0}, its=itens.filter(i=>i.loja===id&&!i.semVenda);
    const tk=B.orders-B.cancelled>0?B.gmv/(B.orders-B.cancelled):null, cr=L.cancelReasons||[], cTot=gdSum(cr,r=>r.count)||0, cLoja=gdSum(cr.filter(r=>r.merchant),r=>r.count)||0;
    const canc=tk?B.cancelled*tk:0, cancLoja=cTot?canc*cLoja/cTot:null;
    const av=(L.availability||[])[0]||{}, hAb=+av.openHours||0, pct=gdN(av.pct)?av.pct:null, hFech=pct!=null&&hAb?hAb*(1-pct):0, vHora=pct&&hAb?B.gmv/(hAb*pct):0;
    const rel=(GD.rupRel||[]).filter(r=>r.loja_id===id), relSem=rel.length?rel.reduce((a,r)=>r.semana>a?r.semana:a,''):null, relV=sum(rel.filter(r=>r.semana===relSem),r=>+r.perda_rs||0);
    const pausaDia=sum(its.filter(i=>i.agora),i=>i.dia);
    return {id,gmv:B.gmv,pausa:sum(its,i=>i.perdido),pausaDia,nPausa:its.filter(i=>i.agora).length,canc,cancLoja,cancN:B.cancelled,hFech,fechado:hFech*vHora,pctAberta:pct,relSem,relV,
      total:sum(its,i=>i.perdido)+canc+hFech*vHora}});
  return {itens:itens.sort((a,b)=>b.perdido-a.perdido),porLoja,ultDia,dias:uniq((GD.pausas||[]).map(p=>p.data)).length};
}
function gdPerdasHtml(ids){
  if(!GD.snap) return '';
  const P_=gdPerdas(ids), tot=k=>sum(P_.porLoja,l=>l[k]||0), its=P_.itens.filter(i=>!i.semVenda), agora=its.filter(i=>i.agora).sort((a,b)=>b.dia-a.dia), mx=Math.max(1,...its.map(i=>i.perdido));
  const gmv=tot('gmv'), pv=v=>gmv?` · ${gdPct(v/gmv)} do iFood`:'';
  const linha=i=>`<tr><td>${esc(i.item)}${ids.length>1?` <span class="small muted">· ${esc(lojaNome(i.loja))}</span>`:''}<div class="small muted">${esc(i.cat||'')}${i.proxy?' · venda estimada pelas outras lojas':''}</div></td><td class="num">${brl(i.dia)}</td><td class="num">${gdPct(i.peso)}</td><td class="num">${i.dias} dia${i.dias>1?'s':''}${i.agora?' <span class="tag bad">pausado agora</span>':''}</td><td class="num"><b>${brl(i.perdido)}</b></td></tr>`;
  const rel=P_.porLoja.filter(l=>l.relV>0);
  return `<div class="card mt" id="gdPerdas"><h3>Onde estou perdendo dinheiro <small>iFood · últimos 30 dias · itens pausados, cancelamentos e loja fora do ar, em reais</small></h3>
    <div class="grid g4" style="margin-bottom:12px">
      ${gdCard('Itens pausados agora',brl(sum(agora,i=>i.dia)),'<span class="small muted">por dia</span>',`${agora.length} ite${agora.length===1?'m':'ns'} que vendem · já perdeu ${brl(tot('pausa'))} em ${P_.dias} dia${P_.dias===1?'':'s'} de leitura`)}
      ${gdCard('Cancelamentos',brl(tot('canc')),'',`${gdInt(tot('cancN'))} pedidos${pv(tot('canc'))}${tot('cancLoja')?` · ${brl(tot('cancLoja'))} por motivo da loja`:''}`)}
      ${gdCard('Loja fora do ar',brl(tot('fechado')),'',`${nf0.format(tot('hFech'))} h fechada no horário de funcionamento · estimado pela venda média por hora`)}
      ${gdCard('Total na mesa',brl(tot('pausa')+tot('canc')+tot('fechado')),'',`soma das três frentes${pv(tot('pausa')+tot('canc')+tot('fechado'))}`)}
    </div>
    ${agora.length?`<h4>Pausados agora: quanto cada um tira por dia</h4><div class="gd-al" style="margin-top:8px">${agora.slice(0,8).map(i=>`<div class="gd-al-i ${i.peso>=0.03?'bad':'warn'}"><div><b>${esc(i.item)}</b>${ids.length>1?` · ${esc(lojaNome(i.loja))}`:''} <span class="tag">${brl(i.dia)}/dia</span></div><div class="small">Representa ${gdPct(i.peso)} da venda do iFood da loja${i.proxy?' (estimado pelas outras lojas, porque aqui ficou pausado quase o mês todo)':''}. Pausado em ${i.dias} das últimas ${P_.dias} leituras: ${brl(i.perdido)} que deixaram de entrar.</div><div class="small muted">→ Ver se falta insumo na loja ou na central e reativar no Portal do Parceiro assim que normalizar.</div></div>`).join('')}</div>`:''}
    ${ids.length>1?`<div class="tbl-wrap mt">${gdTab([['Loja'],['Pausas','num'],['Pausado agora/dia','num'],['Cancelamentos','num'],['Fora do ar','num'],['Total','num'],['% do iFood','num']],P_.porLoja.slice().sort((a,b)=>b.total-a.total).map(l=>`<tr><td><b>${esc(lojaNome(l.id))}</b></td><td class="num">${brl(l.pausa)}</td><td class="num">${l.pausaDia?brl(l.pausaDia):'—'}</td><td class="num">${brl(l.canc)}</td><td class="num">${brl(l.fechado)}<div class="small muted">${l.pctAberta!=null?gdPct(l.pctAberta)+' aberta':''}</div></td><td class="num"><b>${brl(l.total)}</b></td><td class="num">${l.gmv?gdPct(l.total/l.gmv):'—'}</td></tr>`))}</div>`:''}
    ${its.length?`<details class="mt"><summary class="small" style="cursor:pointer"><b>Todos os itens pausados</b> · ${its.length} com venda · ordenados pelo que já deixaram de faturar</summary><div class="tbl-wrap mt" style="max-height:420px;overflow:auto">${gdTab([['Item'],['Venda/dia','num'],['% da venda','num'],['Pausado','num'],['Deixou de faturar','num']],its.map(linha))}</div></details>`:''}
    ${rel.length?`<p class="small mt">Relatório semanal de rupturas: ${rel.map(l=>`${esc(lojaNome(l.id))} ${brl(l.relV)} na semana de ${fmtD(l.relSem).slice(0,5)}`).join(' · ')}.</p>`:''}
    <p class="small muted mt">O iFood não guarda histórico de pausa: ele começa na primeira leitura (${P_.ultDia?fmtD(P_.dias>1?uniq((GD.pausas||[]).map(p=>p.data)).sort()[0]:P_.ultDia):'—'}) e cada leitura do dia conta como um dia pausado. Itens em "Itens desativados - controle" e sem preço ficam de fora; itens pausados que não vendem em nenhuma loja também. Cancelamento em reais = pedidos cancelados × ticket médio; fora do ar = horas fechadas no horário × venda média por hora aberta.</p></div>`;
}
function gdAlertas(ids,w){
  const out=[];
  ids.forEach(id=>{
    const c=gdCmp([id],w), nm=lojaNome(id), L=gdL(id);
    if(gdN(c.cur.cancelRate)&&c.cur.cancelRate>=0.04){const top=(L.cancelReasons||[]).slice().sort((a,b)=>b.count-a.count)[0];
      out.push({id,sev:c.cur.cancelRate>=0.055?'bad':'warn',tipo:'Cancelamento',t:`cancelamento em ${gdPct(c.cur.cancelRate)}`,why:top?`Motivo mais frequente: "${top.reason}" (${top.count} em 30 dias).`:'Motivos não informados.',acao:'Abrir os pedidos cancelados e tratar o motivo principal com a equipe do turno.'})}
    if(gdN(c.delta.gmv)&&c.delta.gmv<=-0.12){const small=gdN(c.cur.orders)&&c.cur.orders<120;
      out.push({id,sev:c.delta.gmv<=-0.25&&!small?'bad':'warn',tipo:'Vendas',t:`faturamento ${gdPct(c.delta.gmv)} vs período anterior`,why:small?`Base pequena (${gdInt(c.cur.orders)} pedidos).`:`De ${brl(c.prev.gmv)} para ${brl(c.cur.gmv)}.`,acao:'Conferir disponibilidade, itens pausados e campanhas ativas no período.'})}
    if(gdN(c.cur.rating)&&c.cur.rating<4.65){const un=((L.reviews||{}).negatives||[]).filter(n=>n.answered===false).length;
      out.push({id,sev:c.cur.rating<4.5?'bad':'warn',tipo:'Avaliações',t:`nota ${nf2.format(c.cur.rating)}`,why:un?`${un} avaliações negativas sem resposta.`:`${gdInt(c.cur.ratingCount)} avaliações no período.`,acao:'Responder as negativas e revisar os temas mais citados com a cozinha.'})}
    const cat=(L.catalog||[])[0];
    if(cat&&(cat.pausedAddonGroups||[]).length){const g=cat.pausedAddonGroups;
      out.push({id,sev:'bad',tipo:'Cardápio',t:`${g.length} grupo${g.length>1?'s':''} de adicionais pausado${g.length>1?'s':''}`,why:g.slice(0,3).map(x=>`"${x.name}" (${x.items})`).join(', ')+(g.length>3?` e mais ${g.length-3}`:'')+'.',acao:'Reativar no Portal do Parceiro o que não estiver pausado de propósito.'})}
    if(GD.pausas&&GD.pausas.length){const pz=gdPerdas([id]).itens.filter(i=>i.agora&&!i.semVenda).sort((a,b)=>b.dia-a.dia), pd=sum(pz,i=>i.dia), vd=((L.kpis||{}).d30||{}).gmv/30;
      if(pz.length&&pd>0) out.push({id,sev:vd&&pd/vd>=0.05?'bad':'warn',tipo:'Pausas',t:`${pz.length} ite${pz.length>1?'ns':'m'} pausado${pz.length>1?'s':''}: ${brl(pd)} por dia`,why:pz.slice(0,3).map(i=>`${i.item} (${brl(i.dia)}/dia, ${gdPct(i.peso)} da venda)`).join(', ')+(pz.length>3?` e mais ${pz.length-3}.`:'.'),acao:'Ver se falta insumo na loja ou na central e reativar no Portal do Parceiro assim que normalizar.'})}
    const av=(L.availability||[])[0];
    if(av&&gdN(av.pct)&&av.pct<0.985) out.push({id,sev:av.pct<0.97?'bad':'warn',tipo:'Disponibilidade',t:`loja aberta ${gdPct(av.pct)} do horário`,why:gdN(av.closures)?`${gdInt(av.closures)} fechamentos em 30 dias (${gdInt(av.closedMinutes)} min fechada).`:'Fechamentos não detalhados.',acao:'Investigar fechamentos fora do horário e a conexão do gestor de pedidos.'});
  });
  return out.sort((a,b)=>(a.sev==='bad'?0:1)-(b.sev==='bad'?0:1));
}
function gdSemaforo(id,w,als){
  const own=als.filter(a=>a.id===id), h=gdHealth([id],w); let lv=gdNivel(h.score);
  if(own.some(a=>a.sev==='bad')) lv='bad'; else if(own.some(a=>a.sev==='warn')&&lv==='ok') lv='warn';
  return {lv,score:h.score,motivos:own.map(a=>a.t)};
}
function gdSerie(ids){
  const m=new Map();
  (S.db.ifood_diario||[]).filter(r=>ids.includes(r.loja_id)&&!r.demo&&r.faturamento!=null).forEach(r=>{const o=m.get(r.data)||{date:r.data,gmv:0,orders:0,cancelled:0};o.gmv+=+r.faturamento||0;o.orders+=+r.pedidos||0;o.cancelled+=+r.cancelados||0;m.set(r.data,o)});
  const snap=new Map(); gdAll(ids,'daily').forEach(r=>{const o=snap.get(r.date)||{date:r.date,gmv:0,orders:0,cancelled:0};o.gmv+=r.gmv||0;o.orders+=r.orders||0;o.cancelled+=r.cancelled||0;snap.set(r.date,o)});
  snap.forEach((o,d)=>m.set(d,o));
  return [...m.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

/* logística diária lida direto do Portal do Parceiro (ifood_diario, Entrega Parceira) */
function gdLog(ids,dias,iniP,fimP){
  // peso: pedidos da Entrega Parceira; sem ele (logística lida do resumo do dia), os pedidos do dia
  const rs=(S.db.ifood_diario||[]).filter(r=>ids.includes(r.loja_id)&&!r.demo&&r.entrega_min!=null&&(+r.pedidos_entrega>0||+r.pedidos>0)).map(r=>+r.pedidos_entrega>0?r:{...r,pedidos_entrega:+r.pedidos});
  if(!rs.length) return {fim:null,ini:null,por:{},serie:[]};
  const fim=fimP||rs.reduce((a,r)=>r.data>a?r.data:a,''), ini=iniP||addDia(fim,-(dias-1)), dentro=rs.filter(r=>r.data>=ini&&r.data<=fim);
  const ag=g=>{const n=gdSum(g,r=>+r.pedidos_entrega);if(!n)return null;const w=f=>{const v=g.filter(r=>r[f]!=null);const nn=gdSum(v,r=>+r.pedidos_entrega);return nn?gdSum(v,r=>r[f]*r.pedidos_entrega)/nn:null};
    const custo=gdSum(g.filter(r=>r.custo_entrega_medio!=null),r=>r.custo_entrega_medio*r.pedidos_entrega);
    return {n,ent:w('entrega_min'),prom:w('prometido_min'),prep:w('preparo_min'),cfg:w('preparo_config_min'),esp:w('espera_loja_min'),aloc:w('alocacao_min'),cli:w('ate_cliente_min'),custoMed:w('custo_entrega_medio'),custo,cancAtr:gdSum(g,r=>r.canc_atraso),atr:g.some(r=>r.atrasados!=null)?gdSum(g,r=>r.atrasados):null,dias:new Set(g.map(r=>r.data)).size}};
  const por={}; ids.forEach(id=>{por[id]=ag(dentro.filter(r=>r.loja_id===id))}); por.total=ag(dentro);
  const m=new Map(); rs.forEach(r=>{const a=m.get(r.data)||[];a.push(r);m.set(r.data,a)});
  const serie=[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,g])=>({d,...ag(g)}));
  return {fim,ini,por,serie:iniP?serie.filter(r=>r.d>=ini&&r.d<=fim):serie};
}
const gdLogW=(ids,w)=>w==='per'?(()=>{const j=gdPerJan().per;return gdLog(ids,null,j.start,j.end)})():gdLog(ids,(w==='d7'?7:30));

/* ---------- pedaços de interface ---------- */
const gdDelta=(v,inv,pp)=>{if(!gdN(v))return '<span class="muted small">sem comparação</span>';const bom=inv?v<0:v>0, z=Math.abs(v)<1e-9;
  return `<span class="gd-d ${z?'':bom?'up':'down'}">${v>0?'▲':v<0?'▼':'■'} ${pp?(v>0?'+':'')+nf1.format(v*100)+' p.p.':(v>0?'+':'')+nf1.format(v*100)+'%'}</span>`};
const gdCard=(lbl,val,delta,ante)=>`<div class="card gd-k"><div class="gd-k-h"><span>${lbl}</span>${delta}</div><div class="gd-k-v">${val}</div><div class="small muted">${ante||''}</div></div>`;
const gdBarra=(rot,v,max,txt,cls)=>`<div class="gd-bar"><span class="gd-bar-l">${rot}</span><span class="gd-bar-t"><i class="${cls||''}" style="width:${gdN(v)&&max?Math.max(1.5,Math.min(100,v/max*100)):0}%"></i></span><b class="gd-bar-v">${txt}</b></div>`;
const gdTab=(cab,linhas)=>`<div class="tbl-wrap"><table><thead><tr>${cab.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${linhas.join('')||`<tr><td colspan="${cab.length}" class="muted">Sem dados.</td></tr>`}</tbody></table></div>`;
const gdVazio=msg=>`<div class="card"><div class="empty">${msg}</div></div>`;

function renderGD(){
  const root=$('#gdRoot');
  if(!GD.carregado){root.innerHTML=`<div class="card"><div class="empty">Carregando os dados de delivery…</div></div>`;gdCarregar().then(()=>{if(S.tab==='gd')renderGD()});return}
  const w=GD.jan, WS=gdWins(), win=WS[w], winP=WS[w+'prev'];
  const ids=gdIds();
  const topo=`<div class="card gd-top"><div class="subnav" id="gdNav">${GD_SUBS.map(([k,l])=>`<button data-s="${k}" class="${GD.sub===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="gd-top-r"><div class="subnav" id="gdJan"><button data-j="d7" class="${w==='d7'?'on':''}">7 dias</button><button data-j="d30" class="${w==='d30'?'on':''}">30 dias</button><button data-j="per" class="${w==='per'?'on':''}" title="Escolha a data inicial e final (vendas, pedidos, cancelamentos, nota e logística do iFood dia a dia, desde nov/2025)">Período</button></div>
    ${w==='per'?`<label class="grp-loja grp-dia"><span>De</span><input type="date" class="inp" id="gdDe" min="2025-11-01" max="${isoHoje()}" value="${GD.de}"></label><label class="grp-loja grp-dia"><span>Até</span><input type="date" class="inp" id="gdAte" min="2025-11-01" max="${isoHoje()}" value="${GD.ate}"></label>`:''}
    <span class="small muted">${GD.snap?`Fonte: ${w==='per'?'iFood dia a dia (Portal do Parceiro)':gdDireto()?'Portal do Parceiro iFood (leitura direta)':'iFood via Toqan'} · ${win?`${fmtD(win.start)} a ${fmtD(win.end)}`:''}${winP?` vs ${fmtD(winP.start)} a ${fmtD(winP.end)}`:''} · dados até ${fmtD(GD.snap.data_ate)}`:''}</span></div></div>`;
  let corpo='';
  if(!GD.snap) corpo=gdVazio(`Nenhum arquivo do Toqan importado ainda. ${P.gestor?'Vá em <b>Fontes e importação</b> e envie o index.html do app Gestão de Delivery.':'Peça para um gestor importar o arquivo do Toqan.'}`);
  else if(!ids.length&&GD.sub!=='fontes') corpo=gdVazio('As lojas que você acompanha não estão no arquivo importado.');
  if(GD.sub==='fontes'||(!corpo)) corpo=({ini:gdIni,comp:gdComp,vendas:gdVendas,funil:gdFunil,oper:gdOper,aval:gdAval,canc:(i,w)=>typeof gdCanc==='function'?gdCanc(i,w):gdVazio('Recarregue a página.'),super:(i,w)=>typeof gdSuper==='function'?gdSuper(i,w):gdVazio('Recarregue a página.'),card:gdCard_,camp:gdCamp,fin:gdFin,cli:gdCli,opp:gdOpp,fontes:gdFontes})[GD.sub](ids,w);
  root.innerHTML=topo+corpo; animateKpis(root);
  $$('#gdNav [data-s]').forEach(b=>b.onclick=()=>{GD.sub=b.dataset.s;renderGD()});
  $$('#gdJan [data-j]').forEach(b=>b.onclick=()=>{GD.jan=b.dataset.j;if(GD.jan==='per')gdPerJan();renderGD()});
  const gde=$('#gdDe'), gda=$('#gdAte'); if(gde&&gda){gde.onchange=()=>{GD.de=gde.value;renderGD()};gda.onchange=()=>{GD.ate=gda.value;renderGD()}}
  (GD_AFTER[GD.sub]||(()=>{}))(ids,w);
}
const GD_AFTER={};
GD_AFTER.fin=()=>{const s=$('#gdFinMes'); if(s) s.onchange=()=>{GD.finMes=s.value;renderGD()}};

/* ---------- comparativo com o ano anterior (mesmo dia da semana, 364 dias) · iFood dia a dia ---------- */
function gdAnual(ids,w){
  const j=gdWins()[w]; if(!j) return '';
  const aa=d=>addDia(d,-364), dias=poDias(j.start,j.end);
  const idx=new Map((S.db.ifood_diario||[]).filter(r=>!r.demo&&ids.includes(r.loja_id)).map(r=>[r.loja_id+'|'+r.data,r]));
  const ag=(id,ds)=>{const rs=ds.map(d=>idx.get(id+'|'+d)).filter(r=>r&&r.faturamento!=null);if(!rs.length)return null;
    const p=gdSum(rs,r=>+r.pedidos||0), wm=f=>{const v=rs.filter(r=>r[f]!=null&&+r.pedidos>0);const n=gdSum(v,r=>+r.pedidos);return n?gdSum(v,r=>r[f]*r.pedidos)/n:null};
    const nr=rs.filter(r=>r.nota!=null);
    return {fat:gdSum(rs,r=>+r.faturamento),ped:p,ticket:gdDiv(gdSum(rs,r=>+r.faturamento),p),prep:wm('preparo_min'),ent:wm('entrega_min'),nota:nr.length?gdSum(nr,r=>(+r.nota)*(+r.avaliacoes||1))/gdSum(nr,r=>+r.avaliacoes||1):null}};
  const L=ids.map(id=>{const par=dias.filter(d=>{const a=idx.get(id+'|'+d),b=idx.get(id+'|'+aa(d));return a&&b&&a.faturamento!=null&&b.faturamento!=null});
    return {id,cur:ag(id,dias),ly:ag(id,dias.map(aa)),c:par.length?ag(id,par):null,a:par.length?ag(id,par.map(aa)):null,n:par.length}});
  const com=L.filter(x=>x.c&&x.a&&x.a.fat>0), tC=gdSum(com,x=>x.c.fat), tA=gdSum(com,x=>x.a.fat), pC=gdSum(com,x=>x.c.ped), pA=gdSum(com,x=>x.a.ped);
  const ch=(a,b)=>gdN(a)&&gdN(b)&&b?(a-b)/b:null, mn=v=>gdN(v)?nf1.format(v).replace(',0','')+' min':'—', nt=v=>gdN(v)?nf2.format(v):'—';
  const cel=v=>gdN(v)?`<span class="gd-d ${v>=0?'up':'down'}">${v>=0?'▲':'▼'} ${(v>0?'+':'')+nf1.format(v*100)}%</span>`:'<span class="muted">—</span>';
  const linha=(nome,x,tot)=>`<tr${tot?' class="tot"':''}><td><b>${esc(nome)}</b>${!tot&&!x.n&&x.cur?'<div class="small muted">sem venda no ano anterior</div>':''}</td>
    <td class="num">${x.c?brl(x.c.fat):x.cur?brl(x.cur.fat):'—'}</td><td class="num">${x.a?brl(x.a.fat):'—'}</td><td class="num">${cel(x.c&&x.a?ch(x.c.fat,x.a.fat):null)}</td>
    <td class="num">${x.c?gdInt(x.c.ped):x.cur?gdInt(x.cur.ped):'—'}</td><td class="num">${x.a?gdInt(x.a.ped):'—'}</td><td class="num">${cel(x.c&&x.a?ch(x.c.ped,x.a.ped):null)}</td>
    <td class="num">${gdBRL((x.c||x.cur||{}).ticket)}</td><td class="num">${gdBRL((x.a||{}).ticket)}</td>
    <td class="num">${mn((x.cur||{}).prep)} <span class="muted small">· ${mn((x.ly||{}).prep)}</span></td><td class="num">${mn((x.cur||{}).ent)} <span class="muted small">· ${mn((x.ly||{}).ent)}</span></td><td class="num">${nt((x.cur||{}).nota)} <span class="muted small">· ${nt((x.ly||{}).nota)}</span></td></tr>`;
  const rede={n:com.length,c:com.length?{fat:tC,ped:pC,ticket:gdDiv(tC,pC)}:null,a:com.length?{fat:tA,ped:pA,ticket:gdDiv(tA,pA)}:null,cur:null,ly:null};
  return `<div class="card mt"><h3>Comparativo com o ano anterior <small>iFood · ${fmtD(j.start)} a ${fmtD(j.end)} contra ${fmtD(aa(j.start))} a ${fmtD(aa(j.end))} (mesmos dias da semana) · comp só com os dias que têm venda nos dois anos</small></h3>
    <div class="grid g3" style="margin-bottom:12px">${gdCard('Comp faturamento iFood',com.length?brl(tC):'—',cel(ch(tC,tA)),com.length?'ano anterior: '+brl(tA):'sem venda no mesmo período do ano anterior')+gdCard('Comp pedidos',com.length?gdInt(pC):'—',cel(ch(pC,pA)),com.length?'ano anterior: '+gdInt(pA):'—')+gdCard('Ticket médio',com.length?gdBRL(gdDiv(tC,pC)):'—',cel(ch(gdDiv(tC,pC),gdDiv(tA,pA))),com.length?'ano anterior: '+gdBRL(gdDiv(tA,pA)):'—')}</div>
    ${gdTab([['Loja'],['Faturamento','num'],['Ano anterior','num'],['Comp','num'],['Pedidos','num'],['Ano anterior','num'],['Comp','num'],['Ticket','num'],['Ticket ano ant.','num'],['Preparo · ano ant.','num'],['Entrega · ano ant.','num'],['Nota · ano ant.','num']],
      L.map(x=>linha(lojaNome(x.id),x)).concat(ids.length>1&&com.length?[linha('Rede',rede,true)]:[]))}
    <p class="small muted" style="margin-top:8px">O histórico do iFood começa em 11/11/2025; tempos de preparo, entrega e nota do ano anterior só aparecem onde o iFood guardou esses dados.</p></div>`;
}

/* ---------- 1. Início ---------- */
function gdIni(ids,w){
  const h=gdHealth(ids,w), c=h, als=gdAlertas(ids,w), sem=ids.map(id=>({id,...gdSemaforo(id,w,als)})).sort((a,b)=>(a.score??999)-(b.score??999));
  const n={ok:sem.filter(s=>s.lv==='ok').length,warn:sem.filter(s=>s.lv==='warn').length,bad:sem.filter(s=>s.lv==='bad').length};
  const acao=n.bad+n.warn, escopo=ids.length>1?'Rede':lojaNome(ids[0]), jt=gdJt(w);
  const tit=ids.length>1?(acao?`${acao} loja${acao>1?'s':''} pede${acao>1?'m':''} ação agora`:'Todas as lojas saudáveis'):(sem[0]&&sem[0].lv!=='ok'?`${escopo} pede ação agora`:`${escopo} está saudável`);
  const ang=gdN(h.score)?h.score/100*180:0;
  GD_AFTER.ini=()=>{const s=gdSerie(ids), win=gdWins(), cur=win[w], prv=win[w+'prev']; if(!cur){noData('cGdDia','Sem série diária.');return}
    const a=s.filter(r=>r.date>=cur.start&&r.date<=cur.end), b=s.filter(r=>prv&&r.date>=prv.start&&r.date<=prv.end);
    mk('cGdDia',{type:'line',data:{labels:a.map(r=>gdDM(r.date)),datasets:[{label:'Período atual',data:a.map(r=>r.gmv),borderColor:C.red,backgroundColor:'rgba(229,48,63,.15)',fill:true,tension:.3,pointRadius:2},{label:'Período anterior',data:b.slice(-a.length).map(r=>r.gmv),borderColor:C.tick,borderDash:[5,4],tension:.3,pointRadius:0}]},
      options:{plugins:{tooltip:{callbacks:{label:x=>` ${x.dataset.label}: ${brl(x.parsed.y)}`}}},scales:{x:{grid:{display:false}},y:{grid:{color:C.grid},ticks:{callback:v=>brlK(v)}}}}})};
  return `<div class="card gd-hero"><div><div class="gd-eyebrow">${esc(escopo)} · ${jt}</div><h2>${esc(tit)}</h2>
      <p>Faturamento de <b>${brl(c.cur.gmv)}</b> em <b>${gdInt(c.cur.orders)}</b> pedidos${gdN(c.delta.gmv)?`, ${c.delta.gmv>=0?'alta':'queda'} de <b>${nf1.format(Math.abs(c.delta.gmv*100))}%</b> contra o período anterior`:''}.</p>
      <div class="gd-hero-k"><div><span>Ticket médio</span><b>${gdBRL(c.cur.ticket)}</b>${gdDelta(c.delta.ticket)}</div><div><span>Cancelamento</span><b>${gdPct(c.cur.cancelRate)}</b>${gdDelta(c.delta.cancelRate,true,true)}</div><div><span>Nota</span><b>${gdN(c.cur.rating)?nf2.format(c.cur.rating):'—'}</b>${gdN(c.delta.rating)?`<span class="gd-d ${c.delta.rating>=0?'up':'down'}">${c.delta.rating>=0?'▲':'▼'} ${(c.delta.rating>=0?'+':'')+nf2.format(c.delta.rating)}</span>`:''}</div></div></div>
    <div class="gd-score"><svg viewBox="0 0 120 70"><path d="M10 62 A50 50 0 0 1 110 62" class="gd-arc-bg"/><path d="M10 62 A50 50 0 0 1 110 62" class="gd-arc gd-${gdNivel(h.score)}" style="stroke-dasharray:${(ang/180*157).toFixed(1)} 200"/></svg>
      <b>${h.score??'—'}</b><span>score de saúde</span>${ids.length>1?`<div class="small"><i class="gd-dot ok"></i>${n.ok} saudáveis <i class="gd-dot warn"></i>${n.warn} atenção <i class="gd-dot bad"></i>${n.bad} críticas</div>`:`<div class="small muted">${h.parts.map(p=>`${p[0]} ${Math.round(p[2]*100)}`).join(' · ')}</div>`}</div></div>
  <div class="grid g4 mt">${gdCard('Faturamento',brl(c.cur.gmv),gdDelta(c.delta.gmv),'antes: '+brl(c.prev.gmv))+gdCard('Pedidos',gdInt(c.cur.orders),gdDelta(c.delta.orders),'antes: '+gdInt(c.prev.orders))+gdCard('Ticket médio',gdBRL(c.cur.ticket),gdDelta(c.delta.ticket),'antes: '+gdBRL(c.prev.ticket))+gdCard('Cancelamento',gdPct(c.cur.cancelRate),gdDelta(c.delta.cancelRate,true,true),'antes: '+gdPct(c.prev.cancelRate))}</div>
  ${gdAnual(ids,w)}
  <div class="grid g21 mt"><div class="card"><h3>Faturamento diário <small>período atual vs anterior, dia a dia</small></h3><div class="chart"><canvas id="cGdDia"></canvas></div></div>
    <div class="card"><h3>Semáforo das lojas <small>score de 0 a 100 e motivo</small></h3>${sem.map(s=>`<div class="gd-sem"><i class="gd-dot ${s.lv}"></i><div><b>${esc(lojaNome(s.id))}</b><div class="small muted">${esc(s.motivos[0]||'sem alerta')}</div></div><b class="gd-sem-n">${s.score??'—'}</b></div>`).join('')}</div></div>
  ${gdPerdasHtml(ids)}
  <div class="card mt"><h3>O que fazer agora <small>${als.length} alerta${als.length===1?'':'s'} · regras de cancelamento, vendas, nota, cardápio e disponibilidade</small></h3>
    <div class="gd-al">${als.map(a=>`<div class="gd-al-i ${a.sev}"><div><span class="tag">${a.tipo}</span> <b>${esc(lojaNome(a.id))}: ${esc(a.t)}</b></div><div class="small">${esc(a.why)}</div><div class="small muted">→ ${esc(a.acao)}</div></div>`).join('')||'<div class="empty">Nenhum alerta no período.</div>'}</div></div>`;
}

/* ---------- 2. Comparar lojas ---------- */
function gdComp(ids,w){
  const als=gdAlertas(ids,w);
  const LGc=gdLogW(ids,w);
  const rows=ids.map(id=>{const c=gdCmp([id],w), L=gdL(id), f=(L.funnel||[])[0], av=(L.availability||[])[0], lg=L.logistics||[], ped=gdSum(lg,x=>x.orders);
    const late=ped?gdSum(lg,x=>gdN(x.lateRate)?x.lateRate*x.orders:null)/ped:null, prep=ped?gdSum(lg,x=>gdN(x.prepMin)?x.prepMin*x.orders:null)/ped:null, ent=ped?gdSum(lg,x=>gdN(x.deliveryMin)?x.deliveryMin*x.orders:null)/ped:null;
    const lgr=LGc.por[id], per=w==='per';
    // período escolhido: só a logística dia a dia daquele período (o resumo de 30 dias do snapshot não vale para ele)
    return {id,c,s:gdSemaforo(id,w,als),conv:f?gdDiv(f.orders,f.visits):null,av:av?av.pct:null,late:per?(lgr&&lgr.atr!=null&&lgr.n?lgr.atr/lgr.n:null):late,prep:lgr?lgr.prep:per?null:prep,ent:lgr?lgr.ent:per?null:ent,custo:lgr?lgr.custoMed:null,paus:((L.catalog||[])[0]||{}).paused}});
  const cel=(v,ok,warn,inv,txt)=>!gdN(v)?'—':poCel(txt,inv?(v<=ok?'ok':v<=warn?'warn':'bad'):(v>=ok?'ok':v>=warn?'warn':'bad'));
  const ultLog=(S.db.ifood_diario||[]).filter(r=>ids.includes(r.loja_id)&&!r.demo&&r.entrega_min!=null).reduce((m,r)=>r.data>m?r.data:m,''), ultFat=(S.db.ifood_diario||[]).filter(r=>ids.includes(r.loja_id)&&!r.demo&&r.faturamento!=null).reduce((m,r)=>r.data>m?r.data:m,'');
  const fimJ=w==='per'?gdPerJan().per.end:null, aviso=fimJ&&((ultLog&&fimJ>ultLog)||(ultFat&&fimJ>ultFat))?`<p class="small muted" style="margin:-4px 0 10px">O iFood só publica o dia anterior no fim da manhã. Neste momento a logística vai até <b>${ultLog?fmtD(ultLog):'—'}</b> e as vendas e cancelamentos do iFood até <b>${ultFat?fmtD(ultFat):'—'}</b>; os dias depois disso aparecem com "—" até a próxima leitura (11h e 14h).</p>`:'';
  return `<div class="card"><h3>Comparar lojas <small>${gdJn(w)} · conversão, disponibilidade e logística em 30 dias</small></h3>${aviso}${gdTab(
    [['Loja'],['Score','num'],['Faturamento','num'],['Δ','num'],['Pedidos','num'],['Ticket','num'],['Cancelamento','num'],['Nota','num'],['Conversão','num'],['Aberta','num'],['Preparo','num'],['Entrega','num'],['Atraso','num'],['Custo/entrega','num'],['Itens pausados','num']],
    rows.map(r=>`<tr><td><i class="gd-dot ${r.s.lv}"></i> <b>${esc(lojaNome(r.id))}</b></td><td class="num">${r.s.score??'—'}</td><td class="num">${brl(r.c.cur.gmv)}</td><td class="num">${gdDelta(r.c.delta.gmv)}</td><td class="num">${gdInt(r.c.cur.orders)}</td><td class="num">${gdBRL(r.c.cur.ticket)}</td>
      <td class="num">${cel(r.c.cur.cancelRate,0.02,0.04,true,gdPct(r.c.cur.cancelRate))}</td><td class="num">${cel(r.c.cur.rating,4.75,4.6,false,gdN(r.c.cur.rating)?nf2.format(r.c.cur.rating):'')}</td><td class="num">${gdPct(r.conv)}</td>
      <td class="num">${cel(r.av,0.985,0.97,false,gdPct(r.av))}</td><td class="num">${gdMin(r.prep)}</td><td class="num">${gdMin(r.ent)}</td><td class="num">${cel(r.late,0.15,0.3,true,gdPct(r.late,0))}</td><td class="num">${gdBRL(r.custo)}</td><td class="num">${gdInt(r.paus)}</td></tr>`))}</div>`;
}

/* ---------- 3. Vendas e pedidos ---------- */
function gdVendas(ids){
  const dt=new Map(); gdAll(ids,'deliveryTypes').forEach(r=>{const o=dt.get(r.type)||{type:r.type,orders:0,gmv:0};o.orders+=r.orders||0;o.gmv+=r.gmv||0;dt.set(r.type,o)});
  const tipos=[...dt.values()].sort((a,b)=>b.gmv-a.gmv), tg=gdSum(tipos,x=>x.gmv);
  const top=gdAll(ids,'topItems').sort((a,b)=>b.gmv-a.gmv).slice(0,12);
  GD_AFTER.vendas=()=>{
    const s=gdSerie(ids);
    { const mm=new Map(); s.forEach(r=>{const m=r.date.slice(0,7);mm.set(m,(mm.get(m)||0)+r.gmv)}); const fimM=ymOf(isoHoje()), ms=[]; for(let m=addMes(fimM,-11);m<=fimM;m=addMes(m,1)) ms.push(m);
      const cur=ms.map(m=>mm.get(m)||null), ly=ms.map(m=>mm.get(addMes(m,-12))||null);
      mk('cGdAno',{data:{labels:ms.map(m=>mesTxt(m)),datasets:[{type:'bar',label:'Este ano',data:cur,backgroundColor:'rgba(229,48,63,.6)',borderRadius:4},{type:'bar',label:'Ano anterior',data:ly,backgroundColor:'rgba(160,160,160,.45)',borderRadius:4}]},
        options:{plugins:{tooltip:{callbacks:{label:x=>` ${x.dataset.label}: ${brl(x.parsed.y)}`,afterBody:()=>''}}},scales:{x:{grid:{display:false}},y:{grid:{color:C.grid},ticks:{callback:v=>brlK(v)}}}}});
      const el=$('#gdAnoTab'); if(el){const ix=new Map((S.db.ifood_diario||[]).filter(r=>!r.demo&&ids.includes(r.loja_id)&&r.faturamento!=null).map(r=>[r.loja_id+'|'+r.data,+r.faturamento]));
        const lfl=m=>{let c=0,a=0;const dd=new Set();ids.forEach(id=>diasDoMes(m).forEach(d=>{const x=ix.get(id+'|'+d),p=ix.get(id+'|'+addDia(d,-364));if(x!=null&&p!=null){c+=x;a+=p;dd.add(d)}}));return dd.size&&a?{v:c/a-1,n:dd.size}:null};
        const lin=ms.filter((m,i)=>cur[i]||ly[i]).map(m=>{const i=ms.indexOf(m), c=cur[i], a=ly[i], L=lfl(m), v=L?L.v:null;return `<tr><td>${mesTxt(m)}${L&&L.n<diasNoMes(m)?` <span class="small muted">(${L.n} dias comparáveis)</span>`:''}</td><td class="num">${c?brl(c):'—'}</td><td class="num">${a?brl(a):'—'}</td><td class="num">${gdN(v)?`<span class="gd-d ${v>=0?'up':'down'}">${v>=0?'▲':'▼'} ${(v>0?'+':'')+nf1.format(v*100)}%</span>`:'<span class="muted">—</span>'}</td></tr>`});
        el.innerHTML=gdTab([['Mês'],['Este ano','num'],['Ano anterior','num'],['Comp','num']],lin)+'<p class="small muted" style="margin-top:6px">Este ano e ano anterior mostram o total de cada mês. O comp usa só as lojas e os dias que existem nos dois anos (mesmo dia da semana), por isso o mês atual e nov/25 (o histórico do iFood começa em 11/11/2025) não distorcem a comparação.</p>'} }
    mk('cGdSerie',{data:{labels:s.map(r=>gdDM(r.date)),datasets:[{type:'bar',label:'Faturamento',data:s.map(r=>r.gmv),backgroundColor:'rgba(229,48,63,.55)',borderRadius:3,yAxisID:'y'},{type:'line',label:'Pedidos',data:s.map(r=>r.orders),borderColor:C.gold,pointRadius:0,tension:.3,yAxisID:'y1'}]},
      options:{plugins:{tooltip:{callbacks:{label:x=>x.dataset.yAxisID==='y'?` Faturamento: ${brl(x.parsed.y)}`:` Pedidos: ${gdInt(x.parsed.y)}`}}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:16}},y:{grid:{color:C.grid},ticks:{callback:v=>brlK(v)}},y1:{position:'right',grid:{display:false}}}}});
    const hr=Array(24).fill(0); gdAll(ids,'hourly').forEach(r=>hr[r.hour]+=r.orders||0); const h0=hr.findIndex(v=>v>0), h1=23-hr.slice().reverse().findIndex(v=>v>0);
    if(h0<0) noData('cGdHora','O portal do iFood não traz pedidos por hora. Veja o ritmo por hora no Painel (MyDash).'); else mk('cGdHora',{type:'bar',data:{labels:hr.slice(h0,h1+1).map((_,i)=>(h0+i)+'h'),datasets:[{label:'Pedidos',data:hr.slice(h0,h1+1),backgroundColor:C.red,borderRadius:3}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{grid:{color:C.grid}}}}});
    const wd=Array(7).fill(0), wg=Array(7).fill(0); gdAll(ids,'weekday').forEach(r=>{wd[r.weekday]+=r.orders||0;wg[r.weekday]+=r.gmv||0});
    if(!wg.some(v=>v>0)){const fim=s.length?s[s.length-1].date:null; if(fim){const ini=new Date(fim+'T12:00:00');ini.setDate(ini.getDate()-29);const i0=ini.toISOString().slice(0,10); s.filter(r=>r.date>=i0).forEach(r=>{wg[new Date(r.date+'T12:00:00').getDay()]+=r.gmv||0})}}
    mk('cGdSemana',{type:'bar',data:{labels:GD_DIAS,datasets:[{label:'Faturamento',data:wg,backgroundColor:C.gold,borderRadius:3}]},options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:x=>` ${brl(x.parsed.y)} · ${gdInt(wd[x.dataIndex])} pedidos`}}},scales:{x:{grid:{display:false}},y:{grid:{color:C.grid},ticks:{callback:v=>brlK(v)}}}}});
  };
  return `<div class="card mt" style="margin-top:0;margin-bottom:16px"><h3>Mês a mês · este ano × ano anterior <small>faturamento iFood por mês · ${ids.length>1?'rede':esc(lojaNome(ids[0]))}</small></h3><div class="chart" style="height:280px"><canvas id="cGdAno"></canvas></div><div id="gdAnoTab"></div></div>
  <div class="card"><h3>Faturamento e pedidos por dia <small>canal iFood · desde ${fmtD((gdSerie(ids)[0]||{}).date)}</small></h3><div class="chart" style="height:300px"><canvas id="cGdSerie"></canvas></div></div>
  <div class="grid g2 mt"><div class="card"><h3>Pedidos por hora <small>30 dias</small></h3><div class="chart"><canvas id="cGdHora"></canvas></div></div><div class="card"><h3>Faturamento por dia da semana <small>30 dias</small></h3><div class="chart"><canvas id="cGdSemana"></canvas></div></div></div>
  <div class="grid g2 mt"><div class="card"><h3>Tipos de entrega <small>30 dias</small></h3>${!tipos.length?'<p class="muted small">O portal do iFood não separa os pedidos por tipo de entrega. Veja a logística em Operação.</p>':gdTab([['Tipo'],['Pedidos','num'],['Faturamento','num'],['Participação','num']],tipos.map(t=>`<tr><td>${esc(t.type)}</td><td class="num">${gdInt(t.orders)}</td><td class="num">${brl(t.gmv)}</td><td class="num">${gdPct(gdDiv(t.gmv,tg))}</td></tr>`))}</div>
    <div class="card"><h3>Itens mais vendidos <small>30 dias</small></h3>${gdTab([['Item'],ids.length>1?['Loja']:null,['Qtd','num'],['Faturamento','num']].filter(Boolean),top.map(t=>`<tr><td>${esc(t.name)}</td>${ids.length>1?`<td class="small">${esc(lojaNome(t.loja))}</td>`:''}<td class="num">${gdInt(t.qty)}</td><td class="num">${brl(t.gmv)}</td></tr>`))}</div></div>`;
}

/* ---------- 4. Funil ---------- */
function gdFunil(ids){
  const E=[['visits','Visitas à loja'],['menuViews','Viram um item'],['carts','Colocaram na sacola'],['checkouts','Revisaram o pedido'],['orders','Pedidos']];
  const fs=ids.map(id=>({id,f:(gdL(id).funnel||[])[0],t:gdCmp([id],'d30').cur.ticket})).filter(x=>x.f&&gdN(x.f.visits));
  const tot=E.map(([k])=>gdSum(fs,x=>x.f[k]));
  const todas=GD.snap?Object.keys(GD.snap.lojas).map(id=>(gdL(id).funnel||[])[0]).filter(f=>f&&f.visits):[];
  const med=v=>{const a=v.filter(gdN).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2};
  const medConv=med(todas.map(f=>f.orders/f.visits));
  return `<div class="card"><h3>Funil de vendas <small>30 dias · canal iFood · ${ids.length>1?'rede':esc(lojaNome(ids[0]))}</small></h3>
    <div class="gd-funil">${E.map(([k,l],i)=>`<div class="gd-f"><div class="gd-f-b" style="width:${tot[0]?Math.max(4,tot[i]/tot[0]*100):0}%"></div><span>${l}</span><b>${gdInt(tot[i])}</b><em>${i?gdPct(gdDiv(tot[i],tot[i-1]))+' da etapa anterior':''}</em></div>`).join('')}</div>
    <p class="small muted" style="margin-top:10px">Conversão total (visita → pedido): <b>${gdPct(gdDiv(tot[4],tot[0]))}</b>${gdN(medConv)?` · mediana das lojas ${gdPct(medConv)}`:''}</p></div>
  <div class="card mt"><h3>Conversão por loja <small>onde cada loja perde clientes</small></h3>${gdTab([['Loja'],['Visitas','num'],['Visita → item','num'],['Item → sacola','num'],['Sacola → revisão','num'],['Revisão → pedido','num'],['Conversão','num'],['Pedidos a mais se chegar na mediana','num']],
    fs.map(({id,f,t})=>{const cv=f.orders/f.visits, extra=gdN(medConv)&&cv<medConv?Math.round(f.visits*(medConv-cv)):0;
      return `<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(f.visits)}</td><td class="num">${gdPct(gdDiv(f.menuViews,f.visits))}</td><td class="num">${gdPct(gdDiv(f.carts,f.menuViews))}</td><td class="num">${gdPct(gdDiv(f.checkouts,f.carts))}</td><td class="num">${gdPct(gdDiv(f.orders,f.checkouts))}</td><td class="num">${poCel(gdPct(cv),gdN(medConv)?(cv>=medConv?'ok':'warn'):'neu')}</td><td class="num">${extra?`${gdInt(extra)} · ${brl(extra*(t||0))}`:'—'}</td></tr>`}))}</div>`;
}

/* ---------- 5. Operação e entrega ---------- */
function gdOper(ids,w){
  const motivos=new Map(); gdAll(ids,'cancelReasons').forEach(r=>motivos.set(r.reason,(motivos.get(r.reason)||0)+r.count));
  const mv=[...motivos.entries()].sort((a,b)=>b[1]-a[1]), mt=gdSum(mv,x=>x[1]);
  const turnos=new Map(); gdAll(ids,'logistics').forEach(r=>{const o=turnos.get(r.shift)||{shift:r.shift,orders:0,p:0,e:0,pr:0,l:0,nre:0,temT:false};if(r.prepMin!=null||r.deliveryMin!=null)o.temT=true;o.nre+=(r.nreMin||0)*(r.orders||0);const n=r.orders||0;o.orders+=n;o.p+=(r.prepMin||0)*n;o.e+=(r.deliveryMin||0)*n;o.pr+=(r.promisedMin||0)*n;o.l+=(r.lateRate||0)*n;turnos.set(r.shift,o)});
  const turnoSoEspera=[...turnos.values()].length&&![...turnos.values()].some(t=>t.temT);
  const ts=[...turnos.values()].sort((a,b)=>b.orders-a.orders);
  const LG=gdLogW(ids,w), real=id=>LG.por[id];
  const cr=ids.map(id=>({id,c:gdCmp([id],w).cur})).sort((a,b)=>(b.c.cancelRate||0)-(a.c.cancelRate||0)), mx=Math.max(0.02,...cr.map(x=>x.c.cancelRate||0));
  const avs=ids.map(id=>({id,a:(gdL(id).availability||[])[0]})).filter(x=>x.a).sort((a,b)=>a.a.pct-b.a.pct);
  const CORM=[C.red,'#5a8fd8',C.gold,'#2c9f73','#9b6bd6','#c2410c','#8b8b8b'];
  GD_AFTER.oper=()=>{
    if(mv.length) mk('cGdMot',{type:'doughnut',data:{labels:mv.slice(0,6).map(x=>x[0]).concat(mv.length>6?['Outros']:[]),datasets:[{data:mv.slice(0,6).map(x=>x[1]).concat(mv.length>6?[gdSum(mv.slice(6),x=>x[1])]:[]),backgroundColor:CORM,borderWidth:0}]},options:{cutout:'62%',plugins:{legend:{display:false}}}}); else noData('cGdMot','Sem cancelamentos com motivo.');
    const sl=LG.serie.slice(-90); if(sl.length) mk('cGdLogDia',{data:{labels:sl.map(r=>gdDM(r.d)),datasets:[{type:'line',label:'Entrega real (min)',data:sl.map(r=>r.ent),borderColor:C.red,pointRadius:0,tension:.3,yAxisID:'y'},{type:'line',label:'Prometido (min)',data:sl.map(r=>r.prom),borderColor:C.tick,borderDash:[5,4],pointRadius:0,tension:.3,yAxisID:'y'},{type:'line',label:'Preparo real (min)',data:sl.map(r=>r.prep),borderColor:C.gold,pointRadius:0,tension:.3,yAxisID:'y'},{type:'bar',label:'Custo por entrega (R$)',data:sl.map(r=>r.custoMed),backgroundColor:'rgba(90,143,216,.35)',borderRadius:2,yAxisID:'y1'}]},
      options:{interaction:{mode:'index',intersect:false},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:15}},y:{grid:{color:C.grid},title:{display:true,text:'minutos'}},y1:{position:'right',grid:{display:false},ticks:{callback:v=>'R$ '+v}}}}}); else noData('cGdLogDia','Sem leitura diária da logística do iFood.');
    const s=gdSerie(ids).slice(-30); mk('cGdCancDia',{type:'line',data:{labels:s.map(r=>gdDM(r.date)),datasets:[{label:'Cancelados',data:s.map(r=>r.cancelled),borderColor:C.red,backgroundColor:'rgba(229,48,63,.12)',fill:true,tension:.3,pointRadius:2}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{grid:{color:C.grid},ticks:{precision:0}}}}});
  };
  return `<div class="grid g2"><div class="card"><h3>Taxa de cancelamento por loja <small>${gdJn(w)} · referência saudável abaixo de 2%</small></h3>${cr.map(x=>gdBarra(esc(lojaNome(x.id)),x.c.cancelRate,mx,`${gdPct(x.c.cancelRate)} (${gdInt(x.c.cancelled)})`,x.c.cancelRate>=0.04?'bad':x.c.cancelRate>=0.02?'warn':'ok')).join('')}</div>
    <div class="card"><h3>Motivos de cancelamento <small>30 dias · ${gdInt(mt)} cancelamentos</small></h3><div class="gd-don"><div class="chart" style="height:200px;width:200px"><canvas id="cGdMot"></canvas></div><div class="gd-leg">${mv.slice(0,7).map((m,i)=>`<div><i style="background:${CORM[Math.min(i,6)]}"></i><span>${esc(m[0])}</span><b>${gdPct(gdDiv(m[1],mt))} · ${m[1]}</b></div>`).join('')}</div></div></div></div>
  <div class="card mt"><h3>Cancelamentos por dia <small>últimos 30 dias</small></h3><div class="chart" style="height:220px"><canvas id="cGdCancDia"></canvas></div></div>
  <div class="grid g2 mt"><div class="card"><h3>${turnoSoEspera?'Espera do entregador por turno <small>30 dias · iFood direto · minutos que o entregador espera na loja</small>':'Entrega e preparo por turno <small>30 dias · média ponderada por pedidos (entregas iFood)</small>'}</h3>${turnoSoEspera?gdTab([['Turno'],['Pedidos','num'],['Espera do entregador','num']],ts.map(t=>`<tr><td><b>${esc(t.shift)}</b></td><td class="num">${gdInt(t.orders)}</td><td class="num">${poCel(gdMin(t.nre/t.orders),t.nre/t.orders<=5?'ok':t.nre/t.orders<=8?'warn':'bad')}</td></tr>`)):gdTab([['Turno'],['Pedidos','num'],['Preparo','num'],['Entrega','num'],['Prometido','num'],['Atrasos','num']],
      ts.map(t=>`<tr><td><b>${esc(t.shift)}</b></td><td class="num">${gdInt(t.orders)}</td><td class="num">${gdMin(t.p/t.orders)}</td><td class="num">${gdMin(t.e/t.orders)}</td><td class="num">${gdMin(t.pr/t.orders)}</td><td class="num">${poCel(gdPct(t.l/t.orders),t.l/t.orders<=0.15?'ok':t.l/t.orders<=0.3?'warn':'bad')}</td></tr>`))}</div>
    <div class="card"><h3>Tempo de preparo <small>configurado no iFood vs real · ${LG.fim?`${fmtD(LG.ini)} a ${fmtD(LG.fim)} · iFood direto`:'aguardando a leitura da logística do iFood'}</small></h3>${gdTab([['Loja'],['Configurado','num'],['Real','num'],['Diferença','num'],['Espera do entregador','num']],
      ids.map(id=>{const r=real(id), cfg=r&&r.cfg!=null?r.cfg:((gdL(id).prepTime||[])[0]||{}).configuredMin, d=r&&gdN(cfg)?r.prep-cfg:null;
        return `<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdMinS(cfg)}</td><td class="num">${r?gdMinS(r.prep):'<span class="muted small">sem dado</span>'}</td><td class="num">${gdN(d)?poCel(gdMinS(d,true),Math.abs(d)<=3?'ok':d>0?'bad':'warn'):'—'}</td><td class="num">${r?gdMinS(r.esp):'—'}</td></tr>`}))}
      <p class="small muted" style="margin-top:8px">Preparo configurado abaixo do real faz o iFood chamar o entregador cedo demais: ele espera na loja e a entrega atrasa.</p></div></div>
  <div class="grid g2 mt"><div class="card"><h3>Disponibilidade da loja <small>30 dias · % do horário com a loja aberta no iFood</small></h3>${avs.map(x=>gdBarra(esc(lojaNome(x.id)),x.a.pct,1,`${gdPct(x.a.pct)}${gdN(x.a.closures)?` · ${gdInt(x.a.closures)} fech.`:gdN(x.a.openHours)?` · ${gdInt(x.a.openHours)} h abertas`:''}`,x.a.pct<0.97?'bad':x.a.pct<0.985?'warn':'ok')).join('')||'<div class="empty">Sem dados.</div>'}</div>
    <div class="card"><h3>Entrega full service (Entrega Parceira) <small>${LG.fim?`${fmtD(LG.ini)} a ${fmtD(LG.fim)} · Portal do Parceiro iFood`:''}</small></h3>${gdTab([['Loja'],['Pedidos','num'],['Entrega real','num'],['Prometido','num'],['Custo por entrega','num'],['Custo logístico','num'],['Canc. por atraso','num']],
      ids.map(id=>{const r=real(id);return r?`<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(r.n)}</td><td class="num">${poCel(gdMinS(r.ent),gdN(r.prom)?(r.ent<=r.prom?'ok':r.ent<=r.prom+3?'warn':'bad'):'neu')}${gdN(r.prom)&&gdN(r.ent)?`<div class="small muted">${gdMinS(r.ent-r.prom,true)} vs prometido</div>`:''}</td><td class="num">${gdMinS(r.prom)}</td><td class="num">${gdBRL(r.custoMed)}</td><td class="num">${brl(r.custo)}</td><td class="num">${gdInt(r.cancAtr)}</td></tr>`:`<tr><td><b>${esc(lojaNome(id))}</b></td><td colspan="6" class="muted small">sem leitura da logística do iFood</td></tr>`}).concat(ids.length>1&&LG.por.total?[`<tr class="tot"><td><b>Rede</b></td><td class="num"><b>${gdInt(LG.por.total.n)}</b></td><td class="num"><b>${gdMinS(LG.por.total.ent)}</b>${gdN(LG.por.total.prom)&&gdN(LG.por.total.ent)?`<div class="small muted">${gdMinS(LG.por.total.ent-LG.por.total.prom,true)} vs prometido</div>`:''}</td><td class="num">${gdMinS(LG.por.total.prom)}</td><td class="num">${gdBRL(LG.por.total.custoMed)}</td><td class="num"><b>${brl(LG.por.total.custo)}</b></td><td class="num">${gdInt(LG.por.total.cancAtr)}</td></tr>`]:[]))}</div></div>
  <div class="card mt"><h3>Logística dia a dia <small>${ids.length>1?'rede':esc(lojaNome(ids[0]))} · entrega real vs prometida, preparo e custo por entrega · iFood direto</small></h3><div class="chart" style="height:280px"><canvas id="cGdLogDia"></canvas></div></div></div></div>`;
}

/* ---------- 6. Avaliações ---------- */
function gdAval(ids,w){
  const D=[0,0,0,0,0]; ids.forEach(id=>((gdL(id).reviews||{}).distribution||[]).forEach(d=>D[d.stars-1]+=d.count||0)); const dt=D.reduce((a,b)=>a+b,0);
  const T=new Map(); ids.forEach(id=>((gdL(id).reviews||{}).themes||[]).forEach(t=>T.set(t.theme,(T.get(t.theme)||0)+t.count))); const tv=[...T.entries()].sort((a,b)=>b[1]-a[1]), tmx=tv.length?tv[0][1]:0;
  let neg=[]; ids.forEach(id=>((gdL(id).reviews||{}).negatives||[]).forEach(n=>neg.push({...n,loja:id}))); neg.sort((a,b)=>b.date.localeCompare(a.date));
  const c=gdCmp(ids,'d30').cur, sem=neg.filter(n=>n.answered===false).length;
  return `<div class="grid g4">${kpi('Nota 30 dias',c.rating,'dec2',`${gdInt(c.ratingCount)} avaliações`)}${kpi('Avaliações 1 a 3★',D[0]+D[1]+D[2]||null,'int',dt?gdPct((D[0]+D[1]+D[2])/dt)+' do total':'')}${kpi('Negativas sem resposta',neg.length?sem:null,'int',`das ${neg.length} mais recentes com comentário`)}${gdCard('Tema mais marcado',tv.length?esc(tv[0][0]):'—','',tv.length?`${tv[0][1]} marcações nas notas 1 a 3`:'')}</div>
  <div class="grid g2 mt"><div class="card"><h3>Distribuição das notas <small>30 dias</small></h3>${[5,4,3,2,1].map(s=>gdBarra(s+'★',D[s-1],Math.max(...D),`${gdInt(D[s-1])} · ${gdPct(gdDiv(D[s-1],dt),0)}`,s>=4?'ok':s===3?'warn':'bad')).join('')}</div>
    <div class="card"><h3>Temas das avaliações negativas <small>tags marcadas pelo cliente nas notas 1 a 3 · 30 dias</small></h3>${tv.slice(0,10).map(t=>gdBarra(esc(t[0]),t[1],tmx,gdInt(t[1]),'bad')).join('')||'<div class="empty">Sem temas.</div>'}</div></div>
  <div class="card mt"><h3>Comentários negativos <small>${neg.length} mais recentes · a Voz do cliente tem o histórico completo de 4 meses</small></h3><div class="po-cms">${neg.slice(0,40).map(n=>`<div class="po-cm neg"><div class="po-cm-h"><span class="po-st">${'★'.repeat(n.stars)}<i>${'★'.repeat(5-n.stars)}</i></span><b>${esc(lojaNome(n.loja))}</b><span class="muted small">${fmtD(n.date)}${n.answered===false?' · <b style="color:var(--amber)">sem resposta</b>':''}</span></div><p>${esc(n.comment||'')}</p><div class="po-cm-f">${(n.tags||[]).map(t=>`<span class="po-tm">${esc(t)}</span>`).join('')}</div></div>`).join('')||'<div class="empty">Sem comentários.</div>'}</div></div>`;
}
FMTS.dec2=v=>nf2.format(v);

/* ---------- 7. Cardápio ---------- */
function gdCard_(ids){
  const cats=ids.map(id=>({id,c:(gdL(id).catalog||[])[0]||{}}));
  const mi=gdAll(ids,'menuItems'), paus=mi.filter(m=>m.paused);
  const ip=gdAll(ids,'itemPerformance').map(x=>({...x,conv:gdN(x.views)&&x.views>0&&gdN(x.qty)?x.qty/x.views:null,promo:gdN(x.promoQty)&&x.qty?x.promoQty/x.qty:null}));
  const fl=ip.filter(x=>!GD.itLoja||x.loja===GD.itLoja).filter(x=>!(gdN(x.conv)&&x.conv>=1));
  const ord={gmv:(a,b)=>(b.gmv||0)-(a.gmv||0),views:(a,b)=>(b.views||0)-(a.views||0),conv:(a,b)=>(b.conv??-1)-(a.conv??-1),convAsc:(a,b)=>(a.conv??9)-(b.conv??9)}[GD.itOrd];
  const vs=fl.filter(x=>gdN(x.views)&&x.views>=150).map(x=>x.conv).filter(gdN).sort((a,b)=>a-b), mc=vs.length?vs[Math.floor(vs.length/2)]:null;
  GD_AFTER.card=()=>{const s=$('#gdItLoja'); if(s){s.value=GD.itLoja;s.onchange=()=>{GD.itLoja=s.value;renderGD()}} $$('#gdItOrd [data-o]').forEach(b=>b.onclick=()=>{GD.itOrd=b.dataset.o;renderGD()})};
  return `<div class="card"><h3>Saúde do cardápio <small>itens, pausas, foto e descrição</small></h3>${gdTab([['Loja'],['Itens','num'],['Pausados','num'],['Sem foto','num'],['Sem descrição','num'],['Grupos de adicionais pausados','num'],['Nota do cardápio','num']],
    cats.map(({id,c})=>{const sc=gdCatScore(c);return `<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(c.items)}</td><td class="num">${c.paused?poCel(gdInt(c.paused),'warn'):'0'}</td><td class="num">${gdInt(c.photoMissing)}</td><td class="num">${gdInt(c.descMissing)}</td><td class="num">${(c.pausedAddonGroups||[]).length?poCel((c.pausedAddonGroups||[]).length,'bad'):'0'}</td><td class="num">${gdN(sc)?poCel(Math.round(sc*100),gdNivel(sc*100)):'—'}</td></tr>`}))}</div>
  ${gdCardHist(ids)}
  <div class="grid g2 mt"><div class="card"><h3>Itens pausados <small>${paus.length} · o que o cliente não consegue pedir agora (ruptura ou pausa)</small></h3><div class="tbl-wrap" style="max-height:380px;overflow:auto">${gdTab([['Item'],ids.length>1?['Loja']:null,['Categoria'],['Preço','num']].filter(Boolean),paus.sort((a,b)=>a.loja.localeCompare(b.loja)).map(m=>`<tr><td>${esc(m.name)}</td>${ids.length>1?`<td class="small">${esc(lojaNome(m.loja))}</td>`:''}<td class="small muted">${esc(m.category||'')}</td><td class="num">${gdBRL(m.price)}</td></tr>`))}</div></div>
    <div class="card"><h3>Grupos de adicionais pausados <small>derrubam o score de cardápio</small></h3><div class="tbl-wrap" style="max-height:380px;overflow:auto">${gdTab([['Grupo'],ids.length>1?['Loja']:null,['Itens','num']].filter(Boolean),cats.flatMap(({id,c})=>(c.pausedAddonGroups||[]).map(g=>`<tr><td>${esc(g.name)}</td>${ids.length>1?`<td class="small">${esc(lojaNome(id))}</td>`:''}<td class="num">${gdInt(g.items)}</td></tr>`)))}</div></div></div>
  <div class="card mt"><h3>Desempenho dos pratos <small>30 dias · visualizações, vendas e conversão (vendas ÷ visualizações)${gdN(mc)?` · mediana ${gdPct(mc)}`:''}</small></h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">${ids.length>1?`<select class="inp" id="gdItLoja" style="width:auto"><option value="">Todas as lojas</option>${optLojas(LOJAS.filter(l=>ids.includes(l.id)),GD.itLoja)}</select>`:''}<div class="subnav" id="gdItOrd"><button data-o="gmv" class="${GD.itOrd==='gmv'?'on':''}">Mais faturamento</button><button data-o="views" class="${GD.itOrd==='views'?'on':''}">Mais vistos</button><button data-o="conv" class="${GD.itOrd==='conv'?'on':''}">Melhor conversão</button><button data-o="convAsc" class="${GD.itOrd==='convAsc'?'on':''}">Pior conversão</button></div></div>
    <div class="tbl-wrap" style="max-height:520px;overflow:auto">${gdTab([['Item'],ids.length>1?['Loja']:null,['Visualizações','num'],['Vendas','num'],['Conversão','num'],['Faturamento','num'],['Vendido em promoção','num']].filter(Boolean),
      fl.sort(ord).slice(0,80).map(x=>`<tr><td>${esc(x.name)}</td>${ids.length>1?`<td class="small">${esc(lojaNome(x.loja))}</td>`:''}<td class="num">${gdInt(x.views)}</td><td class="num">${gdInt(x.qty)}</td><td class="num">${gdN(x.conv)&&gdN(mc)&&x.views>=150?poCel(gdPct(x.conv),x.conv>=mc?'ok':x.conv>=mc*0.6?'warn':'bad'):gdPct(x.conv)}</td><td class="num">${brl(x.gmv)}</td><td class="num">${gdPct(x.promo,0)}</td></tr>`))}</div></div>`;
}

/* histórico do cardápio: uma leitura por loja e por dia (tabela ifood_cardapio) */
function gdCardHist(ids){
  const hs=(GD.cardHist||[]).filter(r=>ids.includes(r.loja_id)); if(!hs.length) return '';
  const dias=[...new Set(hs.map(r=>r.data))].sort().reverse().slice(0,14), ult=hs.reduce((a,r)=>r.atualizado_em>a?r.atualizado_em:a,'');
  const cel=(id,d)=>{const r=hs.find(x=>x.loja_id===id&&x.data===d);if(!r)return '<td class="num muted">—</td>';const c=r.resumo||{};return `<td class="num" title="${gdInt(c.items)} itens · ${gdInt(c.photoMissing)} sem foto · ${gdInt(c.descMissing)} sem descrição">${c.paused?poCel(gdInt(c.paused),'warn'):'0'}<div class="small muted">${gdInt(c.items)} itens</div></td>`};
  return `<div class="card mt"><h3>Histórico do cardápio <small>itens pausados por dia · uma leitura por dia do Portal do Parceiro iFood · última às ${ult?new Date(ult).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'} · o iFood não guarda o histórico, ele começa na primeira leitura (05/12/2026)</small></h3>
    <div class="tbl-wrap">${gdTab([['Loja'],...dias.map(d=>[gdDM(d),'num'])],ids.map(id=>`<tr><td><b>${esc(lojaNome(id))}</b></td>${dias.map(d=>cel(id,d)).join('')}</tr>`))}</div></div>`;
}

/* ---------- 8. Campanhas ---------- */
function gdCamp(ids){
  const bs=ids.map(id=>({id,b:gdL(id).campaignsStore||{},g:gdCmp([id],'d30').cur})).filter(x=>x.b);
  const cl=gdAll(ids,'campaignsList').sort((a,b)=>(b.gmv||0)-(a.gmv||0));
  const si=gdSum(bs,x=>x.b.ifoodSubsidy), sl=gdSum(bs,x=>x.b.storeSubsidy), oc=gdSum(bs,x=>x.b.ordersWithCampaign), ot=gdSum(bs,x=>x.g.orders);
  return `<div class="grid g4">${kpi('Subsídio do iFood',si,'brl','30 dias · pago pelo iFood')}${kpi('Subsídio da loja',sl,'brl','30 dias · sai da margem da loja')}${kpi('Pedidos com campanha',oc,'int',ot?gdPct(oc/ot)+' dos pedidos':'')}${kpi('Campanhas com venda',cl.filter(c=>c.orders).length||null,'int','no período')}</div>
  <div class="card mt"><h3>Subsídios por loja <small>30 dias</small></h3>${gdTab([['Loja'],['Pedidos com campanha','num'],['% dos pedidos','num'],['Subsídio iFood','num'],['Subsídio loja','num'],['Loja ÷ faturamento','num'],['Vendas com promoção','num'],['Total investido','num'],['Retorno por R$ 1 da loja','num'],['Ticket médio','num']],
    bs.map(({id,b,g})=>`<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(b.ordersWithCampaign)}</td><td class="num">${gdPct(gdDiv(b.ordersWithCampaign,g.orders))}</td><td class="num">${gdBRL(b.ifoodSubsidy)}</td><td class="num">${gdBRL(b.storeSubsidy)}</td><td class="num">${gdPct(gdDiv(b.storeSubsidy,g.gmv))}</td><td class="num">${gdBRL(b.gmvCampaign)}</td><td class="num">${gdBRL(b.totalInvest)}</td><td class="num">${gdBRL(b.roi)}</td><td class="num">${gdBRL(b.avgTicket)}</td></tr>`))}${(()=>{const d=bs.map(x=>x.b).find(b=>b.inicio);return d?`<p class="small muted" style="margin-top:8px">Período do iFood: ${fmtD(d.inicio)} a ${fmtD(d.fim)}. "Retorno por R$ 1 da loja" é o número do iFood: quanto as vendas com promoção trouxeram para cada real que a loja investiu.</p>`:''})()}</div>
  <div class="card mt"><h3>Campanhas <small>${cl.length} · 30 dias · ordenadas por faturamento</small></h3><div class="tbl-wrap" style="max-height:520px;overflow:auto">${(()=>{const sub=cl.some(c=>gdN(c.ifoodSubsidy)||gdN(c.storeSubsidy)), inv=cl.some(c=>gdN(c.invest));return gdTab([['Campanha'],ids.length>1?['Loja']:null,['Pedidos','num'],['Faturamento','num'],sub?['Subsídio iFood','num']:null,sub?['Subsídio loja','num']:null,inv?['Investimento','num']:null,inv?['Retorno por R$ 1 da loja','num']:null].filter(Boolean),
    cl.slice(0,120).map(c=>`<tr><td>${esc(c.name)}</td>${ids.length>1?`<td class="small">${esc(lojaNome(c.loja))}</td>`:''}<td class="num">${gdInt(c.orders)}</td><td class="num">${brl(c.gmv)}</td>${sub?`<td class="num">${gdBRL(c.ifoodSubsidy)}</td><td class="num">${gdBRL(c.storeSubsidy)}</td>`:''}${inv?`<td class="num">${gdBRL(c.invest)}</td><td class="num">${gdBRL(c.roi)}</td>`:''}</tr>`))})()}</div></div>
  ${gdCampHist(ids)}`;
}

function gdCampHist(ids){
  const hs=(GD.campHist||[]).filter(r=>ids.includes(r.loja_id)&&/^\d{4}-\d{2}$/.test(r.periodo)); if(!hs.length) return '';
  const ms=[...new Set(hs.map(r=>r.periodo))].sort().reverse(), S=(rs,k)=>gdSum(rs,r=>(r.resumo||{})[k]);
  const lin=(nome,rs)=>{const g=S(rs,'gmvCampaign'),t=S(rs,'totalInvest'),lj=S(rs,'storeSubsidy');return `<td class="num">${gdInt(S(rs,'ordersWithCampaign'))}</td><td class="num">${gdBRL(g)}</td><td class="num">${gdBRL(lj)}</td><td class="num">${gdBRL(S(rs,'ifoodSubsidy'))}</td><td class="num">${gdBRL(t)}</td><td class="num">${gdN(g)&&lj?gdBRL(g/lj-1):'—'}</td>`};
  const rows=[]; ms.forEach(m=>{const rm=hs.filter(r=>r.periodo===m); if(ids.length>1) rows.push(`<tr><td><b>${mesLongo(m)}</b></td><td><b>Rede</b></td>${lin('Rede',rm)}</tr>`); ids.forEach(id=>{const r=rm.filter(x=>x.loja_id===id); if(r.length) rows.push(`<tr><td${ids.length>1?' class="small muted"':''}>${ids.length>1?'':`<b>${mesLongo(m)}</b>`}</td><td>${esc(lojaNome(id))}</td>${lin(id,r)}</tr>`)})});
  return `<div class="card mt"><h3>Histórico mês a mês <small>meses fechados · Desempenho › Marketing do iFood · o iFood mostra os 3 últimos meses fechados; daqui para frente cada mês fica gravado</small></h3><div class="tbl-wrap">${gdTab([['Mês'],['Loja'],['Pedidos com promoção','num'],['Vendas com promoção','num'],['Investido pela loja','num'],['Investido pelo iFood','num'],['Total investido','num'],['Retorno por R$ 1 da loja','num']],rows)}</div></div>`;
}

/* ---------- 9. Financeiro ---------- */
function gdFin(ids){
  const FH=(GD.finHist||[]), mesesF=[...new Set(FH.map(r=>r.mes))].sort().reverse(), mAt=isoHoje().slice(0,7);
  const m=(GD.finMes&&mesesF.includes(GD.finMes))?GD.finMes:gdMeta().financeMonth;
  const fs=ids.map(id=>{const h=FH.find(r=>r.loja_id===id&&r.mes===m);return {id,f:h?h.dados:(gdL(id).finance||{})}});
  const T=k=>gdSum(fs,x=>x.f[k]);
  return `<div class="grid g4">${kpi('Vendas no iFood',T('sales'),'brl',m?mesLongo(m):'')}${kpi('Taxas e comissões',T('fees')!=null?-T('fees'):null,'brl',T('sales')?gdPct(-T('fees')/T('sales'))+' das vendas':'')}${kpi('Serviços e promoções',T('servicesPromos')!=null?-T('servicesPromos'):null,'brl','incentivos e serviços contratados')}${kpi('Líquido',T('net'),'brl','depois de taxas, serviços e ajustes')}</div>
  <div class="card mt"><h3>Financeiro do iFood por loja <small>${m?mesLongo(m):''}${m===mAt?' (parcial)':''} · fonte: consulta financeira do iFood</small>${mesesF.length?` <select class="inp" id="gdFinMes" style="width:auto;float:right;margin-top:-6px">${mesesF.map(x=>`<option value="${x}"${x===m?' selected':''}>${mesLongo(x)}${x===mAt?' (parcial)':''}</option>`).join('')}</select>`:''}</h3>${gdTab([['Loja'],['Vendas','num'],['Taxas e comissões','num'],['% vendas','num'],['Serviços e promoções','num'],['Ajustes','num'],['Líquido','num'],['Repassado','num'],['A receber','num']],
    fs.map(({id,f})=>gdN(f.sales)?`<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${brl(f.sales)}</td><td class="num">${brl(f.fees)}</td><td class="num">${gdPct(gdDiv(-f.fees,f.sales))}</td><td class="num">${brl(f.servicesPromos)}</td><td class="num">${brl(f.adjustments)}</td><td class="num"><b>${brl(f.net)}</b></td><td class="num">${brl(f.transferred)}</td><td class="num">${brl(f.pending)}</td></tr>`:`<tr><td><b>${esc(lojaNome(id))}</b></td><td colspan="8" class="muted small">a consulta financeira do iFood não retornou dados desta loja</td></tr>`))}
    ${(()=>{const LGf=gdLog(ids,30);return LGf.por.total?`<p style="margin-top:10px"><b>Custo logístico (Entrega Parceira), ${fmtD(LGf.ini)} a ${fmtD(LGf.fim)}:</b> ${brl(LGf.por.total.custo)} em ${gdInt(LGf.por.total.n)} entregas · ${gdBRL(LGf.por.total.custoMed)} por entrega (Portal do Parceiro iFood).</p>`:''})()}<p class="small muted" style="margin-top:8px">No full service (Entrega Parceira) o custo logístico vem dentro de "Taxas e comissões". O frete separado só existe nas entregas Sob demanda. Ajustes podem incluir antecipações (ex.: "Upfront via Crédito") que inflam o líquido.</p></div>
  ${gdFinHist(ids,mesesF,mAt)}`;
}
function gdFinHist(ids,ms,mAt){
  const FH=(GD.finHist||[]).filter(r=>ids.includes(r.loja_id)); if(!FH.length) return '';
  const T=(m,k)=>gdSum(FH.filter(r=>r.mes===m),r=>(r.dados||{})[k]);
  const rows=ms.filter(m=>FH.some(r=>r.mes===m)).map(m=>{const v=T(m,'sales'),f=T(m,'fees');return `<tr><td><b>${mesLongo(m)}</b>${m===mAt?' <span class="small muted">parcial</span>':''}</td><td class="num">${brl(v)}</td><td class="num">${brl(f)}</td><td class="num">${gdPct(gdDiv(-f,v))}</td><td class="num">${brl(T(m,'servicesPromos'))}</td><td class="num">${brl(T(m,'adjustments'))}</td><td class="num"><b>${brl(T(m,'net'))}</b></td><td class="num">${gdBRL(T(m,'transferred'))}</td><td class="num">${gdBRL(T(m,'pending'))}</td><td class="num">${gdBRL(T(m,'directToStore'))}</td></tr>`});
  const ult=FH.reduce((a,r)=>r.atualizado_em>a?r.atualizado_em:a,'');
  return `<div class="card mt"><h3>Financeiro mês a mês <small>${ids.length>1?'soma das lojas selecionadas':esc(lojaNome(ids[0]))} · Financeiro do Portal do Parceiro iFood · última leitura ${ult?new Date(ult).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'}</small></h3><div class="tbl-wrap">${gdTab([['Mês'],['Vendas','num'],['Taxas e comissões','num'],['% vendas','num'],['Serviços e promoções','num'],['Ajustes','num'],['Líquido','num'],['Repassado','num'],['A receber','num'],['Recebido direto na loja','num']],rows)}</div></div>`;
}

/* ---------- 10. Clientes e mercado ---------- */
function gdCli(ids){
  const cs=ids.map(id=>({id,c:(gdL(id).customers||[])[0]||{},m:(gdL(id).market||[])[0]||{}}));
  return `<div class="card"><h3>Clientes <small>canal iFood · base da loja</small></h3>${gdTab([['Loja'],['Novos','num'],['Recorrentes','num'],['Reativados','num'],['Em risco','num'],['Perdidos','num']],
    cs.map(({id,c})=>`<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(c.newCustomers)}</td><td class="num">${gdInt(c.recurring)}</td><td class="num">${gdInt(c.reactivated)}</td><td class="num">${gdN(c.atRisk)?poCel(gdInt(c.atRisk),'warn'):'—'}</td><td class="num">${gdInt(c.churned)}</td></tr>`))}
    <p class="small muted" style="margin-top:8px">"Em risco" são clientes que pararam de pedir há algum tempo: público para cupom de reativação.</p></div>
  <div class="card mt"><h3>Mercado <small>Dashmote · região de cada loja</small></h3>${gdTab([['Loja'],['População em 1 km','num'],['Percentil de demanda','num'],['Restaurantes similares','num'],['Observação']],
    cs.map(({id,m})=>`<tr><td><b>${esc(lojaNome(id))}</b></td><td class="num">${gdInt(m.population1km)}</td><td class="num">${gdN(m.demandPercentile)?m.demandPercentile+'º':'—'}</td><td class="num">${gdInt(m.similarCount)}</td><td class="small muted po-wrap">${esc(m.note||'')}</td></tr>`))}</div>`;
}

/* ---------- 11. Oportunidades ---------- */
function gdOpp(ids){
  const rede=(GD.snap.rede&&GD.snap.rede.opportunities)||[], loja=gdAll(ids,'opportunities');
  const os=(ids.length>1||P.gestor?rede:[]).concat(loja).sort((a,b)=>(b.impactBRL||0)-(a.impactBRL||0));
  const tot=gdSum(os,o=>o.impactBRL);
  return `<div class="card gd-hero gd-opp"><div><div class="gd-eyebrow">Oportunidades estimadas</div><h2>${gdN(tot)?'≈ '+brl(tot)+' por mês':'Oportunidades qualitativas'}</h2><p>Somando as oportunidades com conta em R$. As qualitativas aparecem sem valor.</p></div></div>
  <div class="gd-al mt">${os.map(o=>`<div class="card gd-op"><div class="gd-op-h"><b>${esc(o.title)}</b>${gdN(o.impactBRL)?`<span class="gd-op-v">${brl(o.impactBRL)}/mês</span>`:'<span class="tag">qualitativo</span>'}</div><div class="small muted" style="margin:4px 0 6px">${o.loja?esc(lojaNome(o.loja))+' · ':''}${esc(o.confidence||'')}</div><div class="small">${esc(o.calc||'')}</div></div>`).join('')||gdVazio('Sem oportunidades no arquivo.')}</div>`;
}

/* ---------- 12. Fontes e importação ---------- */
function gdFontes(){
  const meta=GD.snap?gdMeta():{}, src=meta.sources||[], st={usada:['ok','usada'],parcial:['warn','parcial'],nao_usada:['neu','não usada']};
  GD_AFTER.fontes=()=>{const f=$('#gdArq'); if(f) f.onchange=()=>gdImportar(f.files[0])};
  return `<div class="card"><h3>Atualização direta do iFood</h3><p class="small muted">Os dados desta área são lidos direto do Portal do Parceiro iFood (vendas, cancelamentos e motivos, disponibilidade, funil, itens, clientes, avaliações, cardápio e financeiro), pela sessão do iFood aberta no seu Chrome. Para atualizar, peça ao Claude: <b>"atualizar iFood"</b>.${GD.snap?` Última leitura: <b>${fmtD(GD.snap.data_ate)}</b>${gdDireto()?' (direto do portal)':' (arquivo do Toqan)'}.`:''}</p></div>
  <div class="card mt"><h3>Alternativa: importar o app do Toqan</h3>
    <p class="small muted" style="margin-bottom:10px">No Toqan, abra o app <b>Gestão de Delivery</b>, clique em <b>Atualizar</b> e baixe o <b>index.html</b>. Envie o arquivo aqui: o portal lê os dados de dentro dele e atualiza todas as telas de Delivery. Cada loja só vê os próprios dados.</p>
    ${P.gestor?`<label class="btn pri" style="cursor:pointer">Escolher arquivo do Toqan (index.html ou .json)<input type="file" id="gdArq" accept=".html,.htm,.json,text/html,application/json" hidden></label>`:'<div class="small muted">Somente gestores podem importar.</div>'}
    <div class="small" id="gdArqMsg" style="margin-top:10px">${GD.snap?`Último arquivo: dados até <b>${fmtD(GD.snap.data_ate)}</b>, gerado em ${new Date(GD.snap.gerado_em).toLocaleString('pt-BR')} · importado em ${new Date(GD.snap.importado_em).toLocaleString('pt-BR')} · ${Object.keys(GD.snap.lojas).length} lojas`:'Nenhum arquivo importado.'}</div></div>
  ${src.length?`<div class="card mt"><h3>Fontes e cobertura <small>o que foi possível buscar no iFood</small></h3>${gdTab([['Fonte'],['Situação'],['Observação']],src.map(s=>`<tr><td><b>${esc(s.label)}</b></td><td>${poCel((st[s.status]||['neu',s.status])[1],(st[s.status]||['neu'])[0])}</td><td class="small muted po-wrap">${esc(s.note||'')}</td></tr>`))}</div>`:''}`;
}
function gdJsonDe(txt){
  const t=txt.trim(); if(t.startsWith('{')) return JSON.parse(t);
  const k='window.__SNAPSHOT__=', i=t.indexOf(k); if(i<0) throw new Error('não encontrei os dados do Toqan (window.__SNAPSHOT__) no arquivo');
  let j=i+k.length, d=0, str=false, esc_=false;
  for(;j<t.length;j++){const ch=t[j];
    if(str){if(esc_)esc_=false;else if(ch==='\\')esc_=true;else if(ch==='"')str=false;continue}
    if(ch==='"')str=true;else if(ch==='{')d++;else if(ch==='}'){d--;if(!d)break}}
  return JSON.parse(t.slice(i+k.length,j+1));
}
async function gdImportar(f){
  const msg=$('#gdArqMsg'); if(!f) return;
  try{
    msg.textContent='Lendo o arquivo…';
    const snap=gdJsonDe(await f.text());
    if(!snap.stores||!snap.stores.length) throw new Error('o arquivo não tem lojas');
    if(snap.mode&&snap.mode!=='real') throw new Error('o arquivo está em modo demonstração, sem dados reais');
    msg.textContent=`Enviando ${snap.stores.length} lojas, dados até ${fmtD(snap.dataThrough)}…`;
    const {data,error}=await sb.rpc('delivery_importar',{p:snap});
    if(error) throw new Error(error.message);
    toast(`Delivery atualizado: ${data.lojas} lojas, dados até ${fmtD(data.data_ate)}${(data.sem_vinculo||[]).length?` · ${data.sem_vinculo.length} loja(s) sem vínculo`:''}.`);
    await gdCarregar(true); renderGD();
  }catch(e){console.error(e);msg.innerHTML=`<span style="color:var(--bad)">Não foi possível importar: ${esc(e.message)}</span>`}
}
