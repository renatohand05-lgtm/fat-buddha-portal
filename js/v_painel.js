/* =====================================================================
   PAINEL OPERACIONAL — no formato do painel regional que as operações do BK recebem
   D-1 · acumulado · projeção · meta (ponderada pelo dia da semana) por loja,
   produtividade (venda por hora trabalhada), voz do cliente e situação das bases
   ===================================================================== */
FMTS.dec1=v=>nf1.format(v);
FMTS.var=v=>(v>0?'+':v<0?'−':'')+nf1.format(Math.abs(v))+'%';
const poYR={grid:{color:C.grid},border:{display:false},ticks:{callback:v=>Math.abs(v)>=1000?brlK(v):'R$ '+nf0.format(v)}};
// todos veem a mesma tela ao abrir: Período = Mês (nada fica salvo por computador)
try{['fb_po_per','fb_po_de','fb_po_ate','fb_gd_jan','fb_gd_de','fb_gd_ate'].forEach(k=>localStorage.removeItem(k))}catch(e){}
let PO={dia:'',per:'mes',de:'',ate:'',sub:'res',vz:'com',lojaSel:null,loja:'rede',prLoja:null,vcPer:'mes',vcFonte:'todas',vcLoja:'',vcTema:'',vcNeg:false,vcLim:60};

const poLojas=()=>OPER.filter(l=>P.veTudo||S.minhas.includes(l.id));
const poFaixas=hs=>{const g=[];hs.forEach(h=>{const u=g.at(-1);if(u&&h===u[1]+1)u[1]=h;else g.push([h,h])});const f=h=>String(h%24).padStart(2,'0')+'h';return g.map(([a,b])=>a===b?f(a):f(a)+'–'+f(b)).join(', ')};
const poPct=v=>v==null||!isFinite(v)?'—':nf1.format(v).replace(',0','')+'%';
const poVar=v=>v==null||!isFinite(v)?'—':(v>0?'+':v<0?'−':'')+nf1.format(Math.abs(v)).replace(',0','')+'%';
const poSt=p=>p==null||!isFinite(p)?'neu':p>=100?'ok':p>=90?'warn':'bad';
const poCel=(txt,st)=>`<span class="sem s-${st||'neu'}">${txt}</span>`;
const poDM=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7):'—';
const poDiaSem=iso=>({dom:'domingo',seg:'segunda',ter:'terça',qua:'quarta',qui:'quinta',sex:'sexta',sab:'sábado'})[wkOfIso(iso)];
/* dia de referência do D-1: ontem no mês corrente; último dia do mês nos meses fechados */
/* dia escolhido no filtro "Dia" do painel (vazio = automático: ontem) */
const poDiaSel=(mes=S.mes)=>PO.dia&&ymOf(PO.dia)===mes?PO.dia:null;
function poRef(mes=S.mes){const ds=poDiaSel(mes);if(ds)return ds;const h=isoHoje(),m=ymOf(h);let r=mes===m?addDia(h,-1):mes<m?fimMes(mes):null;if(r&&ymOf(r)!==mes)r=null;return r}
/* meta ponderada: o peso do dia da semana (configurado) define quanto da meta do mês cabe a cada dia */
// dias com a loja fechada (calendário) têm peso zero: saem da meta e da projeção
function poPesoAte(mes,ate,loja){return sum(diasDoMes(mes).filter(d=>d<=ate),d=>pesoD(d,loja))}
const poPesoMes=(mes,loja)=>poPesoAte(mes,fimMes(mes),loja);

/* ---------- linha de uma loja (todos os indicadores do painel) ---------- */
function poLinha(id,mes=S.mes){
  const k='po|'+id+'|'+mes+'|'+(poDiaSel(mes)||''); if(CACHE[k]) return CACHE[k];
  const s=lojaStats(id,mes), ref=poRef(mes), pm=poPesoMes(mes,id);
  let ate=null, fonte='';
  const dSel=poDiaSel(mes);
  if(s.nReg){ate=diasDoMes(mes).filter(d=>IDX.vd.has(id+'|'+d)&&(!dSel||d<=dSel)).at(-1);fonte='venda diária lançada'}
  else if(s.acum){ate=s.acum.ate&&ymOf(s.acum.ate)===mes?s.acum.ate:fimMes(mes);fonte=(s.acum.fonte||'caixa')+' · acumulado'}
  let real=s.temVenda?s.fat:null, pedM=s.temVenda?s.ped:null, ticketM=s.ticket; const meta=s.meta;
  // filtro de dia: realizado e pedidos acumulados só até o dia escolhido
  if(dSel&&s.nReg){const rs=diasDoMes(mes).filter(d=>d<=dSel).map(d=>IDX.vd.get(id+'|'+d)).filter(Boolean);
    real=rs.length?sum(rs,r=>(+r.salao)+(+r.delivery)):null;pedM=rs.length?sum(rs,r=>(+r.pedidos_salao)+(+r.pedidos_delivery)):null;ticketM=pedM?real/pedM:null;if(!rs.length)ate=null}
  const pa=ate?poPesoAte(mes,ate,id):null;
  const metaAte=meta!=null&&ate?meta*pa/pm:null;
  const proj=real!=null&&pa?real*pm/pa:null;
  const r1=ref?IDX.vd.get(id+'|'+ref):null;
  const d1=r1?(+r1.salao)+(+r1.delivery):null, d1p=r1?(+r1.pedidos_salao)+(+r1.pedidos_delivery):null;
  const m1=ref?metaDiaLoja(id,ref):null;
  // indicadores com meta (mesma regra do semáforo de Metas e indicadores)
  const ms=Object.fromEntries(METAS(id,mes).map(m=>[m.k,m])), v=s.vals;
  let ind=k=>({v:v[k]??null,st:ms[k]?status(ms[k],v[k]):'neu',src:s.src[k]||''});
  // filtro de dia: indicadores acumulados só até o dia escolhido
  if(dSel){const vv={},sr={};
    const ifd=(S.db.ifood_diario||[]).filter(r=>r.loja_id===id&&ymOf(r.data)===mes&&r.data<=dSel);
    if(ifd.length&&typeof ifResumo==='function'){const R=ifResumo(ifd),t=`iFood · ${ifd.length} dia${ifd.length>1?'s':''} até ${poDM(dSel)}`;
      [['preparo',R.preparo],['cancel',R.cancel],['ifood',R.nota],['online',R.online]].forEach(([k,x])=>{if(x!=null){vv[k]=x;sr[k]=t}})}
    const cm=(S.db.cmv_contagens||[]).filter(r=>r.loja_id===id&&ymOf(r.semana)===mes&&r.semana<=dSel);
    const cmM=(S.db.cmv_mes||[]).find(r=>r.loja_id===id&&r.mes===mes&&r.cmv!=null&&(!r.data_fim||r.data_fim<=addDia(dSel,1)));
    if(cmM){vv.cmv=+cmM.cmv;sr.cmv=`CMV do mês pelas contagens · ${poDM(cmM.data_ini)} → ${poDM(cmM.data_fim)}${cmM.parcial?' (em andamento)':''}`}
    else if(cm.length&&typeof cmvRealR==='function'){const vs=sum(cm,r=>r.vendas);if(vs>0){vv.cmv=sum(cm,cmvRealR)/vs*100;sr.cmv=`${cm.length} contage${cm.length>1?'ns':'m'} até ${poDM(dSel)}`}}
    ind=k=>({v:vv[k]??null,st:ms[k]&&vv[k]!=null?status(ms[k],vv[k]):'neu',src:sr[k]||`sem dado até ${poDM(dSel)}`})}
  // Google: posição no fim do mês (ou hoje); com filtro de dia, a nota daquele dia
  const gRef=dSel||(fimMes(mes)<isoHoje()?fimMes(mes):isoHoje());
  const gs=typeof ggSerie==='function'?ggSerie(id):[], gr=gs.length?ggEm(gs,gRef):null;
  const gm=typeof ggMeta==='function'?ggMeta():4.5;
  const google={v:gr?+gr.nota:null,st:gr?(+gr.nota>=gm?'ok':+gr.nota>=gm-.3?'warn':'bad'):'neu',total:gr?gr.total:null,data:gr?gr.data:null};
  // visita de qualidade: média do mês; na falta, a última antes do fim do mês
  const vq=(S.db.visitas_qualidade||[]).filter(x=>x.loja_id===id&&x.data<=(dSel||fimMes(mes))).sort((a,b)=>a.data.localeCompare(b.data));
  const vm=vq.filter(x=>ymOf(x.data)===mes), mq=metaQual(id,mes);
  const visita=vm.length?{v:sum(vm,x=>x.score)/vm.length,data:vm.at(-1).data,mes:true}:vq.length?{v:+vq.at(-1).score,data:vq.at(-1).data,mes:false}:{v:null};
  visita.st=visita.v==null?'neu':visita.v>=mq?'ok':visita.v>=mq-10?'warn':'bad';
  // pessoas
  const prev=sum((S.db.quadro_previsto||[]).filter(q=>q.loja_id===id),q=>q.previsto), atv=people().filter(p=>p.loja_id===id).length;
  const vagas=typeof vagasAnd==='function'?sum(vagasAnd().filter(x=>x.loja_id===id),x=>x.quantidade-x.preenchidas):0;
  const prod=poProd(id,mes);
  const o={id,nome:lojaNome(id),s,ate,fonte,real,meta,metaAte,pMtd:metaAte?real/metaAte*100:null,proj,pProj:meta&&proj!=null?proj/meta*100:null,
    ref,d1,d1p,m1,pD1:m1&&d1!=null?d1/m1*100:null,ped:pedM,ticket:ticketM,
    ifood:ind('ifood'),preparo:ind('preparo'),cancel:ind('cancel'),online:ind('online'),cmv:ind('cmv'),google,visita,
    quadro:{atv,prev,st:prev?(atv>=prev?'ok':atv>=prev*.8?'warn':'bad'):'neu'},vagas,prod};
  return CACHE[k]=o;
}
/* curva acumulada da loja: meta, realizado e projeção (seguindo o peso dos dias da semana) */
function poCurva(id,mes=S.mes){
  const ds=diasDoMes(mes), L=poLinha(id,mes), pm=poPesoMes(mes,id);
  let acM=0; const meta=ds.map(d=>{const md=L.meta!=null&&pm?L.meta*pesoD(d,id)/pm:null;if(md==null)return null;acM+=md;return acM});
  let acR=0; const real=ds.map(d=>{if(!L.ate||d>L.ate)return null;if(L.s.nReg){const r=IDX.vd.get(id+'|'+d);acR+=r?(+r.salao)+(+r.delivery):0;return acR}return d===L.ate?L.real:null});
  const pa=L.ate?poPesoAte(mes,L.ate,id):null;
  const proj=ds.map(d=>!L.ate||L.real==null||d<L.ate||!pa?null:L.real*poPesoAte(mes,d,id)/pa);
  return {ds,meta,real,proj,L};
}

/* ---------- produtividade: venda por hora trabalhada (escala × caixa) ---------- */
function poEscala(id,mes){
  const es=(S.db.escalas||[]).filter(e=>e.unidade===id&&!['arquivada','proposta'].includes(e.tipo));
  let e=es.find(e=>!esC4(e)&&e.mes===mes&&e.tipo==='vigente')||es.find(e=>!esC4(e)&&e.mes===mes)
     ||es.filter(e=>esC4(e)&&e.inicio&&e.inicio<=fimMes(mes)).sort((a,b)=>b.inicio.localeCompare(a.inicio))[0];
  if(e) return {e,aprox:false};
  e=es.filter(e=>!esC4(e)&&e.tipo==='vigente').sort((a,b)=>(b.mes||'').localeCompare(a.mes||''))[0];
  return e?{e,aprox:true}:null;
}
function poChave(e,iso){const dk=wkOfIso(iso);
  if(esC4(e)){const df=esDifD(iso,e.inicio||'2026-12-14');if(df<0)return null;return `w${Math.floor((df%28)/7)+1}${dk}`}
  return dk==='dom'?'dom'+Math.ceil(+iso.slice(8,10)/7):dk}
function poProd(id,mes=S.mes){
  const k='pr|'+id+'|'+mes+'|'+(poDiaSel(mes)||''); if(CACHE[k]!==undefined) return CACHE[k];
  const s=lojaStats(id,mes), esc_=poEscala(id,mes);
  if(!s.temVenda||!esc_) return CACHE[k]=null;
  let ds=s.nReg?diasDoMes(mes).filter(d=>IDX.vd.has(id+'|'+d)):diasDoMes(mes).filter(d=>d<=(s.acum.ate&&ymOf(s.acum.ate)===mes?s.acum.ate:fimMes(mes)));
  // filtro de dia: produtividade só do dia escolhido (precisa da venda do dia)
  const dSel=poDiaSel(mes); if(dSel){if(!s.nReg||!IDX.vd.has(id+'|'+dSel))return CACHE[k]=null;ds=[dSel]}
  const fatP=s.nReg?sum(ds,d=>{const r=IDX.vd.get(id+'|'+d);return r?(+r.salao)+(+r.delivery):0}):s.fat, pedP=s.nReg?sum(ds,d=>{const r=IDX.vd.get(id+'|'+d);return r?(+r.pedidos_salao)+(+r.pedidos_delivery):0}):s.ped;
  const linhas=e=>esLinhas(e.id).filter(l=>!/Vaga|definir/i.test(l.vinculo||''));
  const ls=linhas(esc_.e);
  // escala nova (rodízio) que só começa no meio do mês: antes do início vale a escala semanal mais recente
  const ant=(S.db.escalas||[]).filter(e=>e.unidade===id&&e.tipo==='vigente'&&!esC4(e)&&(!e.mes||e.mes<=mes)).sort((a,b)=>(b.mes||'').localeCompare(a.mes||''))[0];
  const lsAnt=ant&&ant.id!==esc_.e.id?linhas(ant):null;
  const ph=Array(25).fill(0); let min=0, alm=0, jan=0;
  let nAnt=0,nNova=0;
  ds.forEach(d=>{let e=esc_.e,L=ls,key=poChave(e,d); if(!key&&lsAnt){e=ant;L=lsAnt;key=poChave(e,d)} if(!key) return; if(e===ant)nAnt++;else nNova++; let a=0,j=0;
    L.forEach(l=>{const t=esTurno((l.dias||{})[key]); if(t.t!=='trab') return; min+=t.min; if(t.alm)a++; if(t.jan)j++;
      t.segs.forEach(([x,y])=>{for(let h=Math.floor(x/60);h*60<y&&h<25;h++){const ov=Math.min(y,(h+1)*60)-Math.max(x,h*60);if(ov>0)ph[h]+=ov/60}})});
    alm+=a; jan+=j});
  const horas=min/60;
  const venda=Array(25).fill(null);
  // venda por hora: primeiro a venda real de cada dia (MyDash/PDV, vendas_hora); sem ela, o acumulado do relatório do caixa
  const dset=new Set(ds), hr=(S.db.vendas_hora||[]).filter(x=>x.loja_id===id&&!x.demo&&dset.has(x.data));
  let diasH=ds.length, fonteH=null;
  if(hr.length){hr.forEach(x=>venda[x.hora]=(venda[x.hora]||0)+(+x.salao||0)+(+x.delivery||0));diasH=new Set(hr.map(x=>x.data)).size;fonteH=`venda real por hora · ${diasH} dia${diasH>1?'s':''} (MyDash)`}
  else{const hsrc=s.acum||IDX.vhm.get(id+'|'+mes); if(hsrc){Object.entries(hsrc.horas).forEach(([h,v])=>venda[+h]=(venda[+h]||0)+v);
    if(hsrc.ate&&ymOf(hsrc.ate)===mes)diasH=diasDoMes(mes).filter(d=>d<=hsrc.ate).length;fonteH=`${hsrc.fonte||'caixa'} · acumulado${hsrc.ate?' até '+fmtD(hsrc.ate).slice(0,5):''}`}}
  const ped=pedP;
  const escala=nAnt&&nNova?{nome:`${ant.nome} + ${esc_.e.nome} (desde ${fmtD(esc_.e.inicio).slice(0,5)})`}:nAnt?ant:esc_.e, aprox=nAnt&&!nNova?ant.mes!==mes:esc_.aprox;
  return CACHE[k]={escala,aprox,dias:ds.length,pessoas:ls.length,horas,fat:fatP,ped,rsH:horas?fatP/horas:null,pedH:horas&&ped?ped/horas:null,
    alm:ds.length?alm/ds.length:null,jan:ds.length?jan/ds.length:null,ph,venda,diasH,fonteH,temHora:venda.some(v=>v)};
}

/* ---------- situação das bases (a aba check_dados do painel do BK) ---------- */
const PO_FREQ={diaria:[1,3],semanal:[8,14],mensal:[40,70]};
function poBases(){
  if(CACHE.bases) return CACHE.bases;
  const h=isoHoje(), db=S.db;
  const mx=(rows,f)=>{let m=null;(rows||[]).forEach(r=>{const v=f(r);if(v&&(!m||v>m))m=v});return m};
  const real=rows=>(rows||[]).filter(r=>!r.demo);
  const B=(o)=>{const rows=o.rows||[], rr=real(rows), so=rows.length&&!rr.length;
    const ult=o.ult!==undefined?o.ult:mx(so?rows:rr,o.f);
    let st,txt;
    if(o.pend){st='sem';txt='ainda não recebida'}
    else if(!rows.length){st='sem';txt='nenhum registro ainda'}
    else if(so){st='demo';txt='só dados de demonstração'}
    else{let lag=esDifD(h,ult.slice(0,10)); const [a,b]=PO_FREQ[o.freq];
      // dia com as lojas fechadas (calendário, "Loja fechada") não tem dado: não conta como atraso
      if(o.freq==='diaria'&&typeof lojaFechada==='function') for(let d=addDia(ult.slice(0,10),1);d<h;d=addDia(d,1)) if(lojaFechada(d)) lag--;st=lag<=a?'ok':lag<=b?'warn':'bad';
      txt=st==='ok'?'em dia':`${lag-a} dia${lag-a===1?'':'s'} de atraso`}
    return Object.assign(o,{ult:ult?ult.slice(0,10):null,st,txt})};
  const out=[
    B({k:'caixa',n:'Vendas do caixa (Colibri)',freq:'diaria',rows:db.vendas_hora_mes,f:r=>r.ate,alim:'Resultado por loja, Vendas, Minha loja, Produtividade',como:'automático: consultas do Colibri Cloud ("atualizar Colibri" ou rotina diária)'}),
    B({k:'vd',n:'Venda diária por canal',freq:'diaria',rows:db.vendas_diarias,f:r=>r.data,alim:'D-1, meta do dia, venda dia a dia, salão × delivery',como:'automático pelo MyDash (05h40) · ou Vendas › importar o faturamento diário do Colibri'}),
    B({k:'mydash',n:'MyDash · canais, categorias e produtos',freq:'diaria',rows:db.mydash_mes,f:r=>r.atualizado_em,alim:'Produtos, canais e hora a hora',como:'tarefa diária das 05h40 (conector MyDash)'}),
    B({k:'ifood',n:'iFood · desempenho',freq:'diaria',rows:db.ifood_diario,f:r=>r.data,alim:'nota, tempo de preparo, cancelamento e tempo online',como:'iFood › importar relatório ou conectar a API'}),
    B({k:'ifc',n:'iFood · comentários',freq:'semanal',rows:db.ifood_comentarios,f:r=>r.data,alim:'Voz do cliente',como:'Painel operacional › Voz do cliente › importar comentários'}),
    B({k:'google',n:'Google · nota e avaliações',freq:'diaria',rows:db.google_notas,f:r=>r.data,alim:'nota pública e comentários do Google',como:'atualização automática (Qualidade › Google)'}),
    B({k:'cmv',n:'CMV semanal',freq:'semanal',rows:db.cmv_contagens,f:r=>r.semana?addDia(r.semana,6):null,alim:'CMV no painel, DRE e metas',como:'CMV por loja › contagem semanal'}),
    B({k:'delchk',n:'Checklist de delivery',freq:'semanal',rows:db.delivery_checklists,f:r=>r.data,alim:'indicadores de delivery sem iFood conectado',como:'Checklist de delivery'}),
    B({k:'visita',n:'Visita de qualidade',freq:'mensal',rows:db.visitas_qualidade,f:r=>r.data,alim:'nota da visita no painel',como:'Checklist de qualidade'}),
    B({k:'vistoria',n:'Vistoria de operações',freq:'semanal',rows:db.vistorias_operacao,f:r=>r.data,alim:'retorno das vistorias',como:'Checklist de qualidade › vistoria'}),
    B({k:'rh',n:'RH mensal',freq:'mensal',rows:db.rh_movimentos,f:r=>r.mes?fimMes(r.mes):null,alim:'turnover e absenteísmo',como:'Indicadores de RH › movimentações'}),
    B({k:'dre',n:'Fechamento do DRE',freq:'mensal',rows:db.dre_lancamentos,f:r=>r.mes?fimMes(r.mes):null,alim:'resultado oficial por loja',como:'DRE por loja › lançamentos'}),
    B({k:'mix',n:'Mix de produtos (Colibri)',pend:true,freq:'diaria',alim:'alavancas de venda: % de pedidos com bebida, sobremesa e combo',como:'relatório de vendas por produto do Colibri'}),
  ];
  return CACHE.bases=out;
}
const PO_BST={ok:['ok','em dia'],warn:['warn','atrasada'],bad:['bad','atrasada'],demo:['neu','demonstração'],sem:['neu','pendente']};
function poBasesPill(){
  const el=$('#btnBases'); if(!el) return;
  if(!P.papel||P.papel==='colaborador'){el.classList.add('hidden');return}
  const bs=poBases(), atr=bs.filter(b=>b.st==='warn'||b.st==='bad'), grave=bs.some(b=>b.st==='bad');
  el.classList.remove('hidden'); el.className='pill-month bases-pill '+(atr.length?(grave?'b-bad':'b-warn'):'b-ok');
  el.innerHTML=`<i></i>${atr.length?`${atr.length} base${atr.length>1?'s':''} atrasada${atr.length>1?'s':''}`:'Bases em dia'}`;
  el.title=atr.length?'Atrasadas: '+atr.map(b=>b.n).join(', '):'Todas as bases com dados recebidos estão em dia';
}
function poFaixaHtml(){
  const bs=poBases().filter(b=>['caixa','vd','ifood','google','cmv','visita'].includes(b.k));
  return `<div class="po-faixa">${bs.map(b=>`<button class="po-fx ${b.st}" data-pobase="${b.k}" title="${esc(b.n)} · ${esc(b.txt)}${b.ult?' · último dado '+fmtD(b.ult):''}"><i></i><span><b>${esc(b.n)}</b><small>${b.ult?'até '+poDM(b.ult)+' · ':''}${esc(b.txt)}</small></span></button>`).join('')}<button class="po-fx mais" data-pobase="todas"><span><b>Todas as bases</b><small>ver situação completa</small></span></button></div>`;
}

/* ================= render ================= */
function renderPainel(){
  garantirHora(iniMes(S.mes),fimMes(S.mes)).then(novo=>{if(novo&&S.tab==='painel'){Object.keys(CACHE).filter(k=>k.startsWith('pr|')).forEach(k=>delete CACHE[k]);renderPainel()}});
  try{renderClima()}catch(e){console.error(e)}
  $('#poFaixa').innerHTML=poFaixaHtml();
  $$('#poFaixa [data-pobase]').forEach(b=>b.onclick=()=>{PO.sub='bases';go('painel')});
  $$('#tab-painel .po-sec').forEach(s=>s.classList.toggle('on',s.id==='po-'+PO.sub));
  try{({res:poResultado,prod:poProdutividade,voz:poVoz,bases:poBasesTela,comp:renderComp,cprod:renderCompProd})[PO.sub]()}catch(e){console.error(e);toast('Erro ao montar o painel: '+e.message)}
}

/* ---------- 1. resultado por loja ---------- */
function poResultado(){
  const box=$('#poAnoBox'), sec=$('#po-res');
  if(box){sec.classList.toggle('po-ano',PO.per==='ano'||PO.per==='per'); if(PO.per==='ano'||PO.per==='per'){poAno();return} box.innerHTML=''}
  const mes=S.mes, ls=poLojas(), L=ls.map(l=>poLinha(l.id,mes)), com=L.filter(x=>x.real!=null);
  const tot=f=>com.length?sum(com,f):null;
  const real=tot(x=>x.real), metaAte=tot(x=>x.metaAte||0), meta=sum(L,x=>x.meta||0), proj=tot(x=>x.proj||0);
  const ped=tot(x=>x.ped||0), ates=uniq(com.map(x=>x.ate)).sort(), ateTxt=ates.length?(ates.length===1?poDM(ates[0]):`${poDM(ates[0])} a ${poDM(ates.at(-1))}`):'';
  const ref=poRef(mes), dSel=poDiaSel(mes), d1L=L.filter(x=>x.d1!=null), hoje=isoHoje(), ehAtual=ymOf(hoje)===mes&&!dSel;
  const metaHoje=ehAtual?sum(ls,l=>metaDiaLoja(l.id,hoje)||0):null;
  const kp=(lbl,val,f,sub,st,bar)=>kpi(lbl,val,f,sub,bar).replace('class="card kpi"',`class="card kpi${st?' kpi-'+st:''}"`);
  $('#poKpis').innerHTML=
    kp(dSel?`Realizado até ${poDM(dSel)}`:'Realizado no mês',real,'brlK',com.length?`até ${ateTxt} · ${com.length} de ${ls.length} lojas`:'sem venda no mês',null,meta&&real!=null?real/meta*100:null)+
    kp('Versus meta até a data',metaAte&&real!=null?real/metaAte*100:null,'pct1',metaAte?`meta até ${ateTxt}: ${brlK(metaAte)}`:'meta do mês não cadastrada',metaAte&&real!=null?poSt(real/metaAte*100):'')+
    kp('Projeção de fechamento',proj||null,'brlK',meta&&proj?`${poPct(proj/meta*100)} da meta de ${brlK(meta)}`:'pelo ritmo do mês',meta&&proj?poSt(proj/meta*100):'')+
    kp(dSel?`Dia ${poDM(dSel)} · ${poDiaSem(dSel)}`:`Ontem (D-1)${ref?' · '+poDM(ref):''}`,d1L.length?sum(d1L,x=>x.d1):null,'brlK',d1L.length?`meta do dia ${brlK(sum(d1L,x=>x.m1||0))}`:dSel?'sem venda lançada nesse dia':'aguardando a venda diária do caixa',d1L.length?poSt(sum(d1L,x=>x.d1)/sum(d1L,x=>x.m1||0)*100):'')+
    kp('Ticket médio',ped?real/ped:null,'ticket',ped?`${nf0.format(ped)} pedidos ${dSel?'até '+poDM(dSel):'no mês'}`:'sem pedidos no período')+
    kp(ehAtual?`Meta de hoje · ${poDiaSem(hoje)}`:'Meta média por dia',ehAtual?metaHoje:meta?meta/diasNoMes(mes):null,'brlK',ehAtual?(ls.length&&ls.every(l=>lojaFechada(hoje,l.id))?'🔒 lojas fechadas hoje: sem meta no dia':'peso do dia da semana aplicado'):'meta do mês ÷ dias');
  animateKpis($('#poKpis'));
  poCompMes(ls,mes,dSel);
  { const fb=$('#poFer'); if(fb){ const ids=ls.map(l=>l.id), pr=ferProx(21,null);
    // o último feriado (até 7 dias atrás) com o efeito na venda
    const ult=[]; for(let i=1;i<=7;i++){const d=ferAdd(hoje,-i),fs=ferDe(d);if(fs.length){const ef=ferEfeito(d,ids);if(ef)ult.push({d,fs,ef})}}
    fb.innerHTML=(pr.length||ult.length)?`<div class="card mt fer-card"><h3>Feriados e datas fortes <small>próximas 3 semanas · "no último" compara a venda daquele dia com a média do mesmo dia da semana nas 4 semanas anteriores (lojas deste painel)</small></h3>
      ${pr.length?ferChipsHtml(pr,ids):'<div class="small muted">Nenhum feriado ou data forte nas próximas 3 semanas.</div>'}
      ${ult.length?`<p class="small muted" style="margin-top:10px">Recente: ${ult.map(x=>`<b>${esc(ferTxt(x.fs))}</b> (${fmtD(x.d)}) vendeu ${brlK(x.ef.v)}, ${x.ef.var>=0?'+':''}${nf1.format(x.ef.var*100)}% vs. a média do mesmo dia da semana`).join(' · ')}</p>`:''}</div>`:''; } }

  // curva acumulada: rede ou loja
  $('#poLoja').innerHTML=`<option value="rede">Rede</option>`+optLojas(ls,PO.loja);
  if(PO.loja!=='rede'&&!ls.some(l=>l.id===PO.loja))PO.loja='rede';
  $('#poLoja').value=PO.loja; $('#poLoja').onchange=()=>{PO.loja=$('#poLoja').value;poResultado()};
  poGraficoCurva(PO.loja==='rede'?ls.map(l=>l.id):[PO.loja],mes);

  // meta do dia
  $('#poDia').innerHTML=poMetaDiaHtml(ls,mes);

  // tabela no formato do painel regional
  $('#poTabela').innerHTML=poTabelaHtml(L,mes);
  $('#poTabInfo').textContent=com.length?`vendas: ${uniq(com.map(x=>x.fonte)).join(' · ')}`:'';
  $$('#poTabela [data-ploja]').forEach(b=>b.onclick=()=>{mlSel=b.dataset.ploja;go('loja')});

  // ranking pelo % da meta até a data
  const rk=L.filter(x=>x.pMtd!=null).sort((a,b)=>b.pMtd-a.pMtd);
  $('#poRank').innerHTML=rk.length?rk.map((x,i)=>{const st=poSt(x.pMtd);return `<div class="po-rk"><span class="pos ${i===0?'p1':''}">${i+1}</span><div><div class="po-rk-h"><b>${esc(x.nome)}</b>${poCel(poPct(x.pMtd),st)}</div>
    <div class="po-rk-bar"><i class="${st}" style="width:${Math.min(100,x.pMtd/1.25)}%"></i><em style="left:${100/1.25}%"></em></div>
    <div class="small muted">${brlK(x.real)} de ${brlK(x.metaAte)} até ${poDM(x.ate)}${x.proj&&x.meta?` · projeção ${poPct(x.pProj)}`:''}</div></div></div>`}).join('')+`<p class="small muted" style="margin-top:4px">Barra até 125% da meta; a marca vertical é 100%.</p>`
    :`<div class="empty">Sem venda com meta cadastrada em ${mesLongo(mes)}.</div>`;

  // pontos de atenção
  const at=[];
  L.forEach(x=>{
    if(x.pMtd!=null&&x.pMtd<100) at.push([x.pMtd<90?'bad':'warn',`${x.nome}: ${poPct(x.pMtd)} da meta até ${poDM(x.ate)}`,`faltam ${brlK(x.metaAte-x.real)} para a meta acumulada${x.proj&&x.meta?`; no ritmo atual o mês fecha em ${brlK(x.proj)} (${poPct(x.pProj)})`:''}`,x.pMtd]);
    [['ifood','Nota iFood',v=>nf1.format(v)],['preparo','Tempo de preparo',v=>nf1.format(v).replace(',0','')+' min'],['cancel','Cancelamentos',v=>poPct(v)],['online','Tempo online',v=>poPct(v)],['cmv','CMV',v=>poPct(v)]].forEach(([k,n,f])=>{if(x[k].st==='bad')at.push(['bad',`${x.nome}: ${n} ${f(x[k].v)}`,`fora da meta · ${x[k].src}`,200])});
    if(x.google.st==='bad') at.push(['bad',`${x.nome}: Google ${nf1.format(x.google.v)}★`,'abaixo da meta da nota do Google',210]);
    if(x.quadro.st==='bad') at.push(['bad',`${x.nome}: quadro ${x.quadro.atv}/${x.quadro.prev}`,`${x.vagas?x.vagas+' vaga'+(x.vagas>1?'s':'')+' em andamento':'sem vaga aberta para completar'}`,220]);
  });
  poBases().filter(b=>b.st==='bad'||b.st==='warn').forEach(b=>at.push([b.st,`Base atrasada: ${b.n}`,`último dado ${fmtD(b.ult)} · ${b.txt}`,300]));
  at.sort((a,b)=>(a[0]==='bad'?0:1)-(b[0]==='bad'?0:1)||a[3]-b[3]);
  $('#poAtencao').innerHTML=at.length?at.map(([c,t,d])=>`<div class="alert"><span class="dot" style="background:var(--${c==='bad'?'bad':'amber'})"></span><div><b>${esc(t)}</b><div class="small muted">${esc(d)}</div></div></div>`).join(''):`<div class="empty">Nada fora do esperado ${poDiaSel(mes)?'até '+poDM(poDiaSel(mes)):'no mês'}.</div>`;
}


/* ---------- venda completa do ano anterior: fechamento do grupo (DRE · planilha de fechamento, "Faturamento Total" do mês)
   O fechamento é do grupo (Brooklin, Perdizes e Vila Mariana), sem divisão por loja. Para um período de dias, o mês é
   distribuído pelo peso de cada dia no iFood do grupo naquele mês; sem o iFood do mês inteiro, por igual entre os dias. */
const poGrpCfg=()=>{const c=cfg('fat_grupo_mensal');return c&&c.meses?c:null};
const poGrpLojas=()=>{const c=poGrpCfg();return c&&c.lojas||['brooklyn','perdizes','vilamariana']};
let GRP_IF=null, GRP_IFN=-1;
function poGrpIfMes(){const a=S.db.ifood_diario||[]; if(GRP_IF&&GRP_IFN===a.length) return GRP_IF; GRP_IFN=a.length; const M=new Map(), gl=poGrpLojas();
  a.forEach(r=>{if(r.demo||r.faturamento==null||!gl.includes(r.loja_id))return; const m=r.data.slice(0,7), o=M.get(m)||{v:0,min:'9'}; o.v+=+r.faturamento; if(r.data<o.min)o.min=r.data; M.set(m,o)}); GRP_IF=M; return M}
function poGrpDia(d){const c=poGrpCfg(), m=d.slice(0,7), g=c&&c.meses[m]; if(!g||!(g.fat>0)) return null;
  const I=poGrpIfMes().get(m); let w;
  if(I&&I.v>0&&I.min<=m+'-03') w=sum(poGrpLojas(),id=>{const x=poIfoodDia(id,d);return x?x.v:0})/I.v; else w=1/diasNoMes(m);
  return {v:g.fat*w,n:(g.clientes||0)*w,f:'dre'}}
// soma do grupo no ano anterior para uma lista de dias; null se algum mês não tiver fechamento
function poGrpSoma(dias){let v=0,n=0;for(const d of dias){const x=poGrpDia(d);if(!x)return null;v+=x.v;n+=x.n}return dias.length?{v,n}:null}

/* ---------- comp anual no mês: mesmo período do ano anterior (mesmo dia da semana, 364 dias) ---------- */
function poCompMes(ls,mes,dSel){
  const box=$('#poCompBox'); if(!box) return;
  const ontem=addDia(isoHoje(),-1), ini=iniMes(mes), fim=dSel||(fimMes(mes)<ontem?fimMes(mes):ontem);
  if(fim<ini){box.innerHTML='';return}
  const dias=poDias(ini,fim), aa=d=>addDia(d,-364), ids=ls.map(l=>l.id), gl=poGrpLojas();
  const L=ls.map(l=>{let I=0,IA=0,ni=0;
    dias.forEach(d=>{const i=poIfoodDia(l.id,d),ia=poIfoodDia(l.id,aa(d));if(i&&ia&&ia.v>0){I+=i.v;IA+=ia.v;ni++}});
    const tot=poSoma([l.id],dias,poVendaDia);
    return {id:l.id,nome:l.nome,tot,I,IA,ni,ci:ni&&IA>0?(I/IA-1)*100:null,grp:gl.includes(l.id)}});
  const ci=L.filter(x=>x.ci!=null), I=sum(ci,x=>x.I), IA=sum(ci,x=>x.IA), cI=ci.length&&IA>0?(I/IA-1)*100:null;
  // venda completa: o fechamento do ano anterior é do grupo inteiro, então só vale quando a visão tem as lojas do grupo
  if(typeof CP!=='undefined'&&!CP.dias&&typeof cpCarrega==='function') cpCarrega().then(()=>{if(S.tab==='painel'&&PO.sub==='res') poCompMes(ls,mes,dSel)}).catch(()=>{});
  const temGrp=gl.every(id=>ids.includes(id));
  const RT=poSoma(ids,dias,poVendaDia), RM=poSoma(gl.filter(id=>ids.includes(id)),dias,poVendaDia);
  // período ainda sem fechamento no DRE (venda deste ano do caixa): o ano anterior também pelo caixa (Saipos), para comparar igual com igual
  const cxP=RT&&!RT.f.has('dre')&&typeof cpCaixaSoma==='function'?cpCaixaSoma(gl,dias.map(aa)):null;
  const AF=temGrp?(cxP&&cxP.v>0?cxP:poGrpSoma(dias.map(aa))):null;
  const cF=AF&&RT&&AF.v>0?(RT.v/AF.v-1)*100:null, cM=AF&&RM&&AF.v>0?(RM.v/AF.v-1)*100:null;
  const novas=L.filter(x=>!x.grp&&x.tot).map(x=>x.nome);
  const vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad', pv=v=>v==null?'—':(v>0?'+':'')+nf1.format(v)+'%';
  const cel=v=>v==null?'<span class="muted">—</span>':poCel(pv(v),vst(v));
  const per=`${fmtD(ini).slice(0,5)} a ${fmtD(fim).slice(0,5)}`, perA=`${fmtD(aa(ini)).slice(0,5)}/${aa(ini).slice(2,4)} a ${fmtD(aa(fim)).slice(0,5)}/${aa(fim).slice(2,4)}`;
  const kp=(lbl,val,sub,st)=>kpi(lbl,val,'var',sub).replace('class="card kpi"',`class="card kpi${st?' kpi-'+st:''}"`);
  const k1=AF?kp('Comp da rede · venda completa',cF,`${brlK(RT.v)} × ${brlK(AF.v)} · ${cxP&&cxP.v>0?'caixa deste ano × caixa do ano anterior (mês ainda sem fechamento no DRE)':'todas as lojas este ano × fechamento do grupo no DRE'}${novas.length?` · mesmas lojas (sem ${novas.join(' e ')}): ${pv(cM)}`:''}`,vst(cF))
    :kp('Comp da rede · venda completa',null,temGrp?'sem fechamento do DRE para esse período do ano anterior':'o fechamento do ano anterior é do grupo, sem divisão por loja: veja o comp iFood',null);
  const lin=x=>`<tr><td><b>${esc(x.nome)}</b>${x.grp?'':'<div class="small muted">loja nova · sem ano anterior</div>'}</td><td class="num">${x.tot?brlK(x.tot.v):'—'}</td><td class="num muted">—</td><td class="num muted">—</td><td class="num">${x.ci!=null?brlK(x.I):'—'}</td><td class="num">${x.ci!=null?brlK(x.IA):'—'}</td><td class="num">${cel(x.ci)}</td><td class="num">${x.tot&&x.tot.n?'R$ '+nf2.format(x.tot.v/x.tot.n):'—'}</td><td class="num muted">—</td></tr>`;
  const linM=AF&&novas.length?`<tr class="po-sub"><td><span class="muted">Mesmas lojas</span><div class="small muted">${esc(gl.map(lojaNome).join(', '))}</div></td><td class="num">${brlK(RM.v)}</td><td class="num">${brlK(AF.v)}</td><td class="num">${cel(cM)}</td><td></td><td></td><td></td><td class="num">${RM.n?'R$ '+nf2.format(RM.v/RM.n):'—'}</td><td class="num">${AF.n?'R$ '+nf2.format(AF.v/AF.n):'—'}</td></tr>`:'';
  box.innerHTML=`<div class="card mt po-comp"><h3>Comp anual · crescimento das lojas <small>${per} contra ${perA} (mesmos dias da semana do ano anterior)</small></h3>
    <div class="grid g3" style="margin-bottom:12px">${k1}${kp('Comp iFood × iFood',cI,ci.length?`${brlK(I)} × ${brlK(IA)} · só o canal iFood, loja a loja`:'sem iFood no ano anterior',vst(cI))}${kpi('Crescimento em reais',AF&&RT?RT.v-AF.v:null,'brlK',AF?'venda completa a mais que no mesmo período do ano anterior':'—')}</div>
    <div class="tbl-wrap"><table><thead><tr><th>Loja</th><th class="num">Este ano</th><th class="num">Ano anterior</th><th class="num">Comp</th><th class="num">iFood este ano</th><th class="num">iFood ano anterior</th><th class="num">Comp iFood</th><th class="num">Ticket este ano</th><th class="num">Ticket ano anterior</th></tr></thead><tbody>
    ${L.map(lin).join('')}
    <tr class="tot"><td><b>Rede</b></td><td class="num"><b>${RT?brlK(RT.v):'—'}</b></td><td class="num"><b>${AF?brlK(AF.v):'—'}</b></td><td class="num">${cel(cF)}</td><td class="num"><b>${ci.length?brlK(I):'—'}</b></td><td class="num"><b>${ci.length?brlK(IA):'—'}</b></td><td class="num">${cel(cI)}</td><td class="num">${RT&&RT.n?'R$ '+nf2.format(RT.v/RT.n):'—'}</td><td class="num">${AF&&AF.n?'R$ '+nf2.format(AF.v/AF.n):'—'}</td></tr>${linM}</tbody></table></div>
    <p class="small muted" style="margin-top:8px">Venda completa (salão, iFood, 99, app próprio e demais canais): este ano vem do caixa, ou do fechamento oficial do DRE nos meses fechados; o ano anterior vem do fechamento do grupo no DRE (planilha de fechamento, "Faturamento Total" do mês), distribuído nos dias pelo peso de cada dia no iFood do mês. Esse fechamento é do grupo (Brooklin, Perdizes e Vila Mariana) e não tem a divisão por loja, por isso o comp completo aparece só na linha da rede; loja a loja, o comp é o do iFood × iFood.</p>${temGrp?poCompAnoCaixa(ids,gl,mes,fim):''}</div>`;
  animateKpis(box); if(temGrp&&typeof poCompAnoLiga==='function') poCompAnoLiga(ids,gl,mes,fim);
}

/* comp mês a mês e acumulado do ano: venda completa deste ano (caixa ou fechamento do DRE) × fechamento do grupo no ano anterior.
   Mês fechado: mês inteiro × mês inteiro do ano anterior (como no DRE). Mês em andamento: até ontem, contra os mesmos dias da semana do ano anterior. */
function poCompAnoHtml(ids,gl,mes,fim){
  const ano=mes.slice(0,4), c=poGrpCfg(); if(!c) return '';
  const meses=[]; for(let k=1;k<=+mes.slice(5,7);k++) meses.push(ano+'-'+String(k).padStart(2,'0'));
  const mg=gl.filter(id=>ids.includes(id)), aa=d=>addDia(d,-364);
  let aT=0,aM=0,aA=0, linhas=[];
  for(const m of meses){
    const fech=m<mes, ini=iniMes(m), f=fech?fimMes(m):fim, ds=poDias(ini,f);
    const T=poSoma(ids,ds,poVendaDia), M=poSoma(mg,ds,poVendaDia);
    const ma=(+m.slice(0,4)-1)+m.slice(4); let A=fech?(c.meses[ma]&&c.meses[ma].fat>0?{v:+c.meses[ma].fat}:null):poGrpSoma(ds.map(aa));
    // mês sem fechamento do DRE este ano (venda do caixa): ano anterior também pelo caixa (Saipos) — igual com igual
    if(T&&!T.f.has('dre')&&typeof cpCaixaSoma==='function'){const cx=cpCaixaSoma(mg,fech?poDias(iniMes(ma),fimMes(ma)):ds.map(aa)); if(cx&&cx.v>0) A={v:cx.v,n:cx.n,cx:true}}
    if(!T||!A){linhas.push({m,T,M,A,cT:null,cM:null,acT:null,acM:null,fech});continue}
    aT+=T.v; aM+=M?M.v:0; aA+=A.v;
    linhas.push({m,T,M,A,cT:T.v/A.v*100-100,cM:M?M.v/A.v*100-100:null,acT:aT/aA*100-100,acM:aM/aA*100-100,fech});
  }
  if(!linhas.some(x=>x.A)) return '';
  const vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad', pv=v=>v==null?'—':(v>0?'+':'')+nf1.format(v)+'%';
  const cel=v=>v==null?'<span class="muted">—</span>':poCel(pv(v),vst(v)), dif=x=>x.T&&x.A?x.T.v-x.A.v:null;
  const lin=x=>`<tr><td><b>${esc(mesTxt(x.m))}</b>${x.fech?'':`<div class="small muted">até ${fmtD(fim).slice(0,5)}</div>`}${x.A&&x.A.cx?'<div class="small muted">caixa × caixa</div>':''}</td>
    <td class="num">${x.T?brlK(x.T.v):'—'}</td><td class="num">${x.M?brlK(x.M.v):'—'}</td><td class="num">${x.A?brlK(x.A.v):'—'}</td>
    <td class="num">${cel(x.cM)}</td><td class="num">${cel(x.cT)}</td><td class="num">${dif(x)!=null?brlK(dif(x)):'—'}</td>
    <td class="num po-gs">${cel(x.acM)}</td><td class="num">${cel(x.acT)}</td></tr>`;
  const tot={T:aT,M:aM,A:aA};
  return `<h3 style="margin-top:18px">Comp mês a mês e acumulado do ano <small>venda completa · ${ano} × ${+ano-1} · ano anterior pelo fechamento do grupo no DRE</small></h3>
    <div class="tbl-wrap"><table><thead><tr><th>Mês</th><th class="num">Este ano · todas as lojas</th><th class="num">Este ano · mesmas lojas</th><th class="num">Ano anterior</th><th class="num">Comp mesmas lojas</th><th class="num">Comp total</th><th class="num">Crescimento em reais</th><th class="num po-gs">Acumulado · mesmas lojas</th><th class="num">Acumulado · total</th></tr></thead><tbody>
    ${linhas.map(lin).join('')}
    <tr class="tot"><td><b>Acumulado ${ano}</b></td><td class="num"><b>${brlK(tot.T)}</b></td><td class="num"><b>${brlK(tot.M)}</b></td><td class="num"><b>${brlK(tot.A)}</b></td><td class="num">${cel(tot.A?tot.M/tot.A*100-100:null)}</td><td class="num">${cel(tot.A?tot.T/tot.A*100-100:null)}</td><td class="num"><b>${brlK(tot.T-tot.A)}</b></td><td></td><td></td></tr></tbody></table></div>
    <p class="small muted" style="margin-top:8px">Mesmas lojas = ${esc(mg.map(lojaNome).join(', '))}, as lojas que já existiam no ano anterior (o fechamento do grupo é delas). Total = todas as lojas abertas este ano contra o mesmo fechamento. Meses fechados comparam o mês inteiro com o mês inteiro do ano anterior, como no DRE; o mês em andamento compara até ontem com os mesmos dias da semana do ano anterior. Meses ainda sem fechamento no DRE (marcados "caixa × caixa") comparam o caixa deste ano (Colibri) com o caixa do ano anterior (Saipos), porque o caixa fica abaixo do fechamento oficial e comparar caixa com DRE derrubaria o comp.</p>`;
}

/* ---------- período livre (de/até), janeiro até hoje e comp com o ano anterior ---------- */
/* venda do dia: caixa (venda diária) quando houver; senão o resumo de vendas do iFood (lojas antes do Colibri).
   Mês com fechamento oficial no DRE (linha "fat"): o total do mês é o do fechamento, distribuído nos dias pelo peso de cada dia
   no caixa (mês todo no caixa) ou no iFood (mês antes do caixa); assim o período bate com o DRE. */
let IFD_IDX=null, IFD_N=-1;
function ifdIdx(){const a=S.db.ifood_diario||[]; if(IFD_IDX&&IFD_N===a.length) return IFD_IDX; IFD_N=a.length; IFD_IDX=new Map(a.filter(r=>!r.demo).map(r=>[r.loja_id+'|'+r.data,r])); return IFD_IDX}
let DRM=new Map(), DRN='';
function poDreMes(id,m){
  const fo=IDX.dl&&IDX.dl.get(id+'|'+m+'|fat'); if(!fo||!(+fo.valor>0)) return null;
  const sig=(S.db.vendas_diarias||[]).length+'|'+(S.db.ifood_diario||[]).length+'|'+(S.db.dre_lancamentos||[]).length;
  if(sig!==DRN){DRM=new Map();DRN=sig}
  const k=id+'|'+m; if(DRM.has(k)) return DRM.get(k);
  const F=+fo.valor, ds=poDias(iniMes(m),fimMes(m)), base=ds.map(d=>[d,poVendaBase(id,d)]), com=base.filter(x=>x[1]);
  let modo, pz;
  if(com.length&&com.every(x=>x[1].f!=='ifood')){modo='caixa';pz=com.map(([d,b])=>[d,b.v,b.n])}
  else{const fi=ds.map(d=>[d,poIfoodDia(id,d)]).filter(x=>x[1]);
    if(fi.length&&fi[0][0]<=m+'-03'){modo='ifood';pz=fi.map(([d,i])=>[d,i.v,i.n])} else{modo='igual';pz=ds.map(d=>[d,1,0])}}
  const tot=sum(pz,x=>x[1]), w=new Map();
  if(tot>0) pz.forEach(([d,v,n])=>{if(v>0)w.set(d,{v:F*v/tot,n:modo==='ifood'?n*F/tot:n,f:'dre'})});
  const o={F,modo,w}; DRM.set(k,o); return o;
}
function poVendaDia(id,d){
  const m=d.slice(0,7); if(m<isoHoje().slice(0,7)){const x=poDreMes(id,m); if(x) return x.w.get(d)||null}
  return poVendaBase(id,d);
}
function poVendaBase(id,d){
  const r=IDX.vd.get(id+'|'+d); if(r) return {v:(+r.salao)+(+r.delivery),n:(+r.pedidos_salao)+(+r.pedidos_delivery),f:'caixa'};
  const h=typeof hojeDe==='function'?hojeDe(id,d):null; if(h) return {v:h.sal+h.del,n:h.ps+h.pd,f:'hoje'};
  const i=ifdIdx().get(id+'|'+d); if(i&&i.faturamento!=null) return {v:+i.faturamento,n:+i.pedidos||0,f:'ifood'};
  return null;
}
const poIfoodDia=(id,d)=>{const i=ifdIdx().get(id+'|'+d);return i&&i.faturamento!=null?{v:+i.faturamento,n:+i.pedidos||0}:null};
const poDias=(a,b)=>{const o=[];for(let d=a;d<=b;d=addDia(d,1))o.push(d);return o};
function poSoma(ids,dias,fn){let v=0,n=0,t=false,f=new Set();ids.forEach(id=>dias.forEach(d=>{const x=fn(id,d);if(x){v+=x.v;n+=x.n||0;t=true;if(x.f)f.add(x.f)}}));return t?{v,n,f}:null}
function poPerDatas(){
  const hoje=isoHoje(), ontem=addDia(hoje,-1);
  if(PO.per==='ano') return [hoje.slice(0,4)+'-01-01',ontem];
  let a=PO.de||iniMes(ymOf(ontem)), b=PO.ate||ontem; if(b<a)[a,b]=[b,a]; return [a,b];
}
function poAno(){
  const [ini,fim]=poPerDatas(), ls=poLojas(), ids=ls.map(l=>l.id), dias=poDias(ini,fim), N=dias.length;
  // comp: mesmo dia da semana do ano anterior (364 dias antes) e período anterior do mesmo tamanho
  const aa=d=>addDia(d,-364), diasAA=dias.map(aa), diasPA=poDias(addDia(ini,-N),addDia(ini,-1));
  const linha=id=>{const R=poSoma([id],dias,poVendaDia), A=poSoma([id],diasAA,poVendaDia), I=poSoma([id],dias,poIfoodDia), IA=poSoma([id],diasAA,poIfoodDia), P=poSoma([id],diasPA,poVendaDia);
    const meta=sum(dias,d=>metaDiaLoja(id,d)||0)||null;
    // comp justo: só os dias que têm venda nos dois anos (o histórico do iFood começa em nov/2025)
    const RC=A?poSoma([id],dias.filter(d=>poVendaDia(id,aa(d))),poVendaDia):null, IC=IA?poSoma([id],dias.filter(d=>poIfoodDia(id,aa(d))),poIfoodDia):null;
    const pcv=(a,b)=>a&&b&&b.v>0?a.v/b.v*100-100:null;
    // ano anterior só com o resumo do iFood não é a venda completa: loja a loja fica sem comp completo (vale o iFood × iFood)
    if(A&&A.f&&A.f.has('ifood')) return {id,nome:(ls.find(l=>l.id===id)||{}).nome,R,A:null,I,IA,P,meta,RC:null,IC,cR:null,cI:pcv(IC,IA),parc:false};
    return {id,nome:(ls.find(l=>l.id===id)||{}).nome,R,A,I,IA,P,meta,RC,IC,cR:pcv(RC,A),cI:pcv(IC,IA),parc:A&&RC&&R&&RC.v<R.v-0.5}};
  const L=ids.map(linha);
  const somaL=(k,flt=()=>true)=>{const xs=L.filter(flt).map(x=>x[k]).filter(Boolean);return xs.length?{v:sum(xs,x=>x.v),n:sum(xs,x=>x.n)}:null};
  const R=somaL('R'), meta=sum(L,x=>x.R||x.meta?x.meta||0:0)||null;
  // comp da rede só com lojas que venderam nos dois períodos (mesmas lojas)
  const cmp=L.filter(x=>x.RC&&x.A&&x.A.v>0), compR=cmp.length?sum(cmp,x=>x.RC.v)/sum(cmp,x=>x.A.v)*100-100:null;
  const cmpI=L.filter(x=>x.IC&&x.IA&&x.IA.v>0), compI=cmpI.length?sum(cmpI,x=>x.IC.v)/sum(cmpI,x=>x.IA.v)*100-100:null, parc=L.some(x=>x.parc);
  const cmpP=L.filter(x=>x.R&&x.P&&x.P.v>0), compP=cmpP.length?sum(cmpP,x=>x.R.v)/sum(cmpP,x=>x.P.v)*100-100:null;
  const comDre=uniq(dias.filter(d=>ids.some(id=>{const x=poDreMes(id,d.slice(0,7));return x&&d.slice(0,7)<isoHoje().slice(0,7)})).map(d=>mesTxt(d.slice(0,7))));
  const soIfood=L.filter(x=>x.R&&x.R.f.has('ifood')).map(x=>x.nome), aaIfood=L.some(x=>x.R&&x.A&&x.A.v>0&&x.A.f.has('ifood'));
  // venda completa do ano anterior: fechamento do grupo no DRE (só quando a visão tem as lojas do grupo)
  const gl=poGrpLojas(), temGrp=gl.every(id=>ids.includes(id)), AF=temGrp?poGrpSoma(diasAA):null, cF=AF&&R&&AF.v>0?R.v/AF.v*100-100:null;
  const RM=poSoma(gl.filter(id=>ids.includes(id)),dias,poVendaDia), cM=AF&&RM&&AF.v>0?RM.v/AF.v*100-100:null, novas=ls.filter(l=>!gl.includes(l.id)&&L.find(x=>x.id===l.id&&x.R)).map(l=>l.nome);
  const ifGrp=[]; gl.filter(id=>ids.includes(id)).forEach(id=>dias.forEach(d=>{const x=poVendaDia(id,d);if(x&&x.f==='ifood')ifGrp.push(lojaNome(id)+' '+fmtD(d).slice(0,5))}));
  const soIfGrp=ifGrp.length?(ifGrp.length<=3?ifGrp.join(', '):ifGrp.length+' dias')+' sem caixa: só o iFood':'';
  const vst=v=>v==null?'':v>=0?'ok':v>=-5?'warn':'bad';
  const box=$('#poAnoBox'), titulo=PO.per==='ano'?'Janeiro até ontem':'Período escolhido';
  box.innerHTML=`<div class="card" style="margin-bottom:14px"><div class="small"><b>${titulo}:</b> ${fmtD(ini)} a ${fmtD(fim)} · ${N} dia${N>1?'s':''} · comparado com ${fmtD(aa(ini))} a ${fmtD(aa(fim))} (mesmos dias da semana do ano anterior) e com ${fmtD(diasPA[0])} a ${fmtD(diasPA.at(-1))} (período anterior)</div>${comDre.length?`<div class="small muted" style="margin-top:4px">Meses com fechamento oficial no DRE usam o faturamento do fechamento, igual ao DRE: ${esc(comDre.join(', '))}.</div>`:''}${soIfood.length?`<div class="small muted" style="margin-top:4px">Dias sem caixa e sem fechamento no DRE usam o resumo de vendas do iFood (só o canal iFood): ${esc(soIfood.join(', '))}.</div>`:''}${parc?'<div class="small muted" style="margin-top:4px">O histórico do iFood começa em 11/11/2025. Quando o ano anterior não tem todos os dias, o comp usa só os dias com venda nos dois anos.</div>':''}</div>
    <div class="grid g6" id="poAnoKpis"></div>
    <div class="card mt"><h3>${N>62?'Mês a mês':'Dia a dia'} <small>realizado × ano anterior × meta</small></h3><div class="chart lg"><canvas id="cPoAno"></canvas></div></div>
    <div class="card mt"><h3>Comp por loja <small>mesmas datas do ano anterior (mesmo dia da semana) · iFood × iFood compara só o canal iFood</small></h3><div class="tbl-wrap po-scroll" id="poAnoTab"></div></div>
    ${N>31?'<div class="card mt"><h3>Por loja, mês a mês <small>realizado e % da meta</small></h3><div class="tbl-wrap po-scroll" id="poAnoMes"></div></div>':''}`;
  const kp=(lbl,val,f,sub,st,bar)=>kpi(lbl,val,f,sub,bar).replace('class="card kpi"',`class="card kpi${st?' kpi-'+st:''}"`);
  const A=somaL('A',x=>x.R&&x.A&&x.A.v>0), Rc=somaL('RC',x=>x.RC&&x.A&&x.A.v>0);
  $('#poAnoKpis').innerHTML=
    kp('Realizado',R?R.v:null,'brlK',`${fmtD(ini).slice(0,5)} a ${fmtD(fim).slice(0,5)} · ${L.filter(x=>x.R).length} lojas`,null,meta&&R?R.v/meta*100:null)+
    kp('Versus meta',meta&&R?R.v/meta*100:null,'pct1',meta?`meta do período: ${brlK(meta)}`:'meta não cadastrada no período',meta&&R?poSt(R.v/meta*100):'')+
    (AF?kp('Comp · venda completa',cF,'var',`${brlK(R.v)} × ${brlK(AF.v)} · todas as lojas × fechamento do grupo no DRE${novas.length?` · mesmas lojas: ${cM==null?'—':(cM>0?'+':'')+nf1.format(cM)+'%'}`:''}${soIfGrp?' · '+soIfGrp:''}`,vst(cF)):
    kp('Comp · ano anterior',compR,'var',compR!=null?`${brlK(Rc.v)} × ${brlK(A.v)} · ${cmp.length} loja${cmp.length>1?'s':''} com venda nos dois anos${aaIfood?' · ano anterior só com iFood (o caixa começa em 2026)':''}${parc?' · só os dias com venda nos dois anos':''}`:'sem venda no mesmo período do ano anterior',vst(compR)))+
    kp('Comp iFood × iFood',compI,'var',compI!=null?`${cmpI.length} loja${cmpI.length>1?'s':''} · só o canal iFood`:'sem iFood no ano anterior',vst(compI))+
    kp('Versus período anterior',compP,'var',compP!=null?`${fmtD(diasPA[0]).slice(0,5)} a ${fmtD(diasPA.at(-1)).slice(0,5)}`:'sem venda no período anterior',vst(compP))+
    kp('Pedidos',R?R.n:null,'int',R&&R.n?`ticket médio R$ ${nf2.format(R.v/R.n)}`:'');
  animateKpis($('#poAnoKpis'));
  // gráfico
  const grupos=N>62?uniq(dias.map(ymOf)).map(m=>({lab:mesTxt(m),ds:dias.filter(d=>ymOf(d)===m)})):dias.map(d=>({lab:d.slice(8,10)+'/'+d.slice(5,7),ds:[d]}));
  const ser=fn=>grupos.map(g=>{const x=poSoma(ids,g.ds,fn);return x?Math.round(x.v):null});
  const realS=ser(poVendaDia), aaS=grupos.map(g=>{const f=temGrp?poGrpSoma(g.ds.map(aa)):null;if(f)return Math.round(f.v);const x=poSoma(ids,g.ds.map(aa),poVendaDia);return x?Math.round(x.v):null}), metaS=grupos.map(g=>{const v=sum(ids,id=>sum(g.ds,d=>metaDiaLoja(id,d)||0));return v||null});
  mk('cPoAno',{data:{labels:grupos.map(g=>g.lab),datasets:[
    {type:'bar',label:'Realizado',data:realS,backgroundColor:'rgba(229,48,63,.85)',borderRadius:5,order:2},
    {type:'bar',label:'Ano anterior',data:aaS,backgroundColor:'rgba(238,219,202,.45)',borderRadius:5,order:3},
    {type:'line',label:'Meta',data:metaS,borderColor:'#d28e05',borderDash:[6,5],borderWidth:2,pointRadius:N>62?3:0,tension:.25,order:1}]},
    options:{interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.parsed.y==null?null:' '+c.dataset.label+': '+brl(c.parsed.y)}}},scales:{y:yR,x:{...xG,ticks:{maxRotation:0,autoSkip:true,maxTicksLimit:16}}}}});
  // comp por loja
  const pc=(a,b)=>a&&b&&b.v>0?a.v/b.v*100-100:null, cc=v=>v==null?'<span class="muted">—</span>':poCel((v>0?'+':v<0?'−':'')+nf1.format(Math.abs(v))+'%',vst(v));
  const lin=(x,rede)=>`<tr class="${rede?'po-rede':''}"><td class="po-fix"><b>${esc(x.nome)}</b>${x.R&&x.R.f&&x.R.f.has&&x.R.f.has('dre')?' <span class="tag" title="meses com fechamento oficial: faturamento do DRE">DRE</span>':''}${x.R&&x.R.f&&x.R.f.has&&x.R.f.has('ifood')?' <span class="tag" title="dias sem caixa: resumo do iFood">iFood</span>':''}</td>
    <td class="num po-gs"><b>${x.R?brlK(x.R.v):'—'}</b></td><td class="num muted">${brlK(x.meta)}</td><td class="num">${x.meta&&x.R?poCel(poPct(x.R.v/x.meta*100),poSt(x.R.v/x.meta*100)):'—'}</td>
    <td class="num po-gs">${x.A?brlK(x.A.v):'—'}</td><td class="num">${cc(x.cR!==undefined?x.cR:pc(x.R,x.A))}</td>
    <td class="num po-gs">${x.I?brlK(x.I.v):'—'}</td><td class="num">${x.IA?brlK(x.IA.v):'—'}</td><td class="num">${cc(x.cI!==undefined?x.cI:pc(x.I,x.IA))}</td>
    <td class="num po-gs">${x.P?brlK(x.P.v):'—'}</td><td class="num">${cc(x.cP!==undefined?x.cP:pc(x.R,x.P))}</td>
    <td class="num po-gs">${x.R&&x.R.n?nf0.format(x.R.n):'—'}</td><td class="num">${x.R&&x.R.n?'R$ '+nf2.format(x.R.v/x.R.n):'—'}</td><td class="num">${x.A&&x.A.n&&x.R&&x.R.n?'R$ '+nf2.format(x.A.v/x.A.n):'—'}</td></tr>`;
  const rede={nome:'Rede',R,meta,A:AF?{v:AF.v,n:AF.n}:somaL('A'),I:somaL('I'),IA:somaL('IA'),P:somaL('P'),cR:AF?cF:compR,cI:compI,cP:compP};
  $('#poAnoTab').innerHTML=`<table class="po-tbl"><thead><tr><th class="po-fix"></th><th colspan="3" class="po-g c2">Período</th><th colspan="2" class="po-g c3">Ano anterior</th><th colspan="3" class="po-g c5">iFood × iFood</th><th colspan="2" class="po-g c4">Período anterior</th><th colspan="3" class="po-g c1">Pedidos</th></tr>
    <tr><th class="po-fix">Loja</th><th class="num po-gs">Real</th><th class="num">Meta</th><th class="num">% meta</th><th class="num po-gs">Real</th><th class="num">Comp</th><th class="num po-gs">Atual</th><th class="num">Ano ant.</th><th class="num">Comp</th><th class="num po-gs">Real</th><th class="num">Var.</th><th class="num po-gs">Pedidos</th><th class="num">Ticket</th><th class="num">Ticket ano ant.</th></tr></thead>
    <tbody>${L.map(x=>lin(x)).join('')}${L.length>1?lin(rede,true):''}</tbody></table>
    <p class="small muted" style="margin-top:8px">Comp = realizado ÷ mesmo período do ano anterior (364 dias antes, mesmo dia da semana). ${AF?'Na linha da rede, o ano anterior é a venda completa do fechamento do grupo no DRE (Brooklin, Perdizes e Vila Mariana, todos os canais), distribuída nos dias pelo peso de cada dia no iFood do mês; o fechamento não tem divisão por loja, então loja a loja vale o comp iFood × iFood.':'Na linha da rede o comp considera só as lojas que venderam nos dois períodos.'}</p>`;
  // mês a mês
  if(N>31){const meses=uniq(dias.map(ymOf));
    const cel=(id,m)=>{const ds=dias.filter(d=>ymOf(d)===m), x=poSoma(id?[id]:ids,ds,poVendaDia), mt=sum(id?[id]:ids,i=>sum(ds,d=>metaDiaLoja(i,d)||0));return !x?'<span class="muted">—</span>':`${brlK(x.v)}${mt?`<div>${poCel(poPct(x.v/mt*100),poSt(x.v/mt*100))}</div>`:''}`};
    $('#poAnoMes').innerHTML=`<table class="po-tbl"><thead><tr><th class="po-fix">Loja</th>${meses.map(m=>`<th class="num">${mesTxt(m)}</th>`).join('')}</tr></thead><tbody>${ls.map(l=>`<tr><td class="po-fix"><b>${esc(l.nome)}</b></td>${meses.map(m=>`<td class="num">${cel(l.id,m)}</td>`).join('')}</tr>`).join('')}${ls.length>1?`<tr class="po-rede"><td class="po-fix"><b>Rede</b></td>${meses.map(m=>`<td class="num">${cel(null,m)}</td>`).join('')}</tr>`:''}</tbody></table>`}
}

function poGraficoCurva(ids,mes){
  const cs=ids.map(id=>poCurva(id,mes)), ds=cs[0]?cs[0].ds:diasDoMes(mes);
  const soma=arr=>ds.map((_,i)=>{const vs=cs.map(c=>c[arr][i]);return vs.every(v=>v==null)?null:vs.some(v=>v==null)?undefined:sum(vs)});
  let meta=soma('meta'), real=soma('real'), proj=soma('proj');
  meta=meta.map(v=>v===undefined?null:v); real=real.map(v=>v===undefined?null:v); proj=proj.map(v=>v===undefined?null:v);
  const temReal=real.some(v=>v!=null), umPonto=real.filter(v=>v!=null).length===1;
  $('#poCurvaSub').textContent=cs.length&&cs.every(c=>c.L.s.acum)?'acumulado do caixa':'';
  if(!meta.some(v=>v!=null)&&!temReal){noData('cPoCurva','Sem meta e sem venda no mês.');return}
  mk('cPoCurva',{type:'line',data:{labels:ds.map(d=>+d.slice(8,10)),datasets:[
    {label:'Meta acumulada',data:meta,borderColor:'#d28e05',borderWidth:2,borderDash:[6,5],pointRadius:0,tension:.25},
    {label:'Realizado',data:real,borderColor:C.red,backgroundColor:C.red,borderWidth:2.5,pointRadius:umPonto?7:0,pointHoverRadius:8,pointBorderColor:'#1d1715',pointBorderWidth:2,fill:false,tension:.25,spanGaps:false},
    {label:'Projeção',data:proj,borderColor:'rgba(238,219,202,.75)',borderWidth:2,borderDash:[2,4],pointRadius:0,tension:.25}
  ]},options:{interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{title:t=>{const d=ds[t[0].dataIndex],fs=d?ferDe(d):[];return 'Dia '+t[0].label+(fs.length?' · '+ferTxt(fs):'')},label:c=>c.parsed.y==null?null:' '+c.dataset.label+': '+brl(c.parsed.y)}}},
    scales:{y:yR,x:{...xG,ticks:{maxRotation:0,autoSkipPadding:10}}}}});
}

function poMetaDiaHtml(ls,mes){
  const hoje=isoHoje(), ref=poRef(mes), dSel=poDiaSel(mes);
  if(dSel){const prox=addDia(dSel,1)<=fimMes(mes)?addDia(dSel,1):null;
    return `<table class="po-dia"><thead><tr><th>Loja</th><th class="num">Dia ${poDM(dSel)}<div class="po-th2">${poDiaSem(dSel)} · real · meta</div></th><th class="num">Var.</th></tr></thead><tbody>${ls.map(l=>{const x=poLinha(l.id,mes);
      return `<tr><td><b>${esc(l.nome)}</b></td><td class="num">${x.d1!=null?poCel(brlK(x.d1),poSt(x.pD1))+`<div class="small muted">meta ${brlK(x.m1)}</div>`:`<span class="muted">— · ${x.m1!=null?brlK(x.m1):'—'}</span>`}</td><td class="num">${x.pD1!=null?poCel(poVar(x.pD1-100),poSt(x.pD1)):'—'}${x.d1p?`<div class="small muted">${nf0.format(x.d1p)} ped.</div>`:''}</td></tr>`}).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">Filtro de dia ligado: a tabela, o acumulado e a projeção vão até ${poDM(dSel)}.${prox?` Meta de ${poDM(prox)} (${poDiaSem(prox)}): ${brlK(sum(ls,l=>metaDiaLoja(l.id,prox)||0))} na rede.`:''}</p>`}
  if(ymOf(hoje)===mes){
    const am=addDia(hoje,1)<=fimMes(mes)?addDia(hoje,1):null;
    return `<table class="po-dia"><thead><tr><th>Loja</th><th class="num">Ontem ${poDM(ref)}<div class="po-th2">real · meta</div></th><th class="num">Hoje ${poDM(hoje)}<div class="po-th2">${poDiaSem(hoje)}</div></th></tr></thead><tbody>${ls.map(l=>{const x=poLinha(l.id,mes);
      return `<tr><td><b>${esc(l.nome)}</b></td><td class="num">${x.d1!=null?poCel(brlK(x.d1),poSt(x.pD1))+`<div class="small muted">${brlK(x.m1)}</div>`:`<span class="muted">— · ${x.m1!=null?brlK(x.m1):'—'}</span>`}</td><td class="num"><b>${brlK(metaDiaLoja(l.id,hoje))}</b></td></tr>`}).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">Meta do dia = meta do mês × peso do dia da semana. Dias com a loja fechada (Configurações › Feriados, tipo “Loja fechada”) ficam sem meta e saem da meta do mês.${am?` Amanhã (${poDiaSem(am)}): ${brlK(sum(ls,l=>metaDiaLoja(l.id,am)||0))} na rede.`:''} ${ls.some(l=>poLinha(l.id,mes).d1!=null)?'':'O realizado de ontem aparece quando a venda diária do caixa for importada.'}</p>`;
  }
  const pw=pesoDia(), ord=['seg','ter','qua','qui','sex','sab','dom'], pm=poPesoMes(mes);
  return `<table><thead><tr><th>Loja</th>${ord.map(d=>`<th class="num">${({seg:'Seg',ter:'Ter',qua:'Qua',qui:'Qui',sex:'Sex',sab:'Sáb',dom:'Dom'})[d]}</th>`).join('')}</tr></thead><tbody>${ls.map(l=>{const m=IDX.mv.get(l.id+'|'+mes);
    return `<tr><td><b>${esc(l.nome)}</b></td>${ord.map(d=>`<td class="num">${m!=null?brlK(m*pw[d]/pm):'—'}</td>`).join('')}</tr>`}).join('')}</tbody></table><p class="small muted" style="margin-top:10px">Meta de cada dia da semana em ${mesLongo(mes).toLowerCase()}.</p>`;
}

function poTabelaHtml(L,mes){
  const g=(t,n,cls)=>`<th colspan="${n}" class="po-g ${cls}">${t}</th>`;
  const ind=(o,f)=>o.v==null?'<span class="muted">—</span>':poCel(f(o.v),o.st);
  const fNota=v=>nf1.format(v), fMin=v=>nf1.format(v).replace(',0','')+' min', fP=v=>poPct(v);
  const linha=(x,rede)=>`<tr class="${rede?'po-rede':''}">
    <td class="po-fix">${rede?'<b>Rede</b>':`<button class="po-lk" data-ploja="${x.id}">${esc(x.nome)}</button>`}${!rede&&x.ate?`<div class="small muted">até ${poDM(x.ate)}</div>`:''}</td>
    <td class="num">${x.d1!=null?brl(x.d1):'—'}</td><td class="num muted">${x.m1!=null?brl(x.m1):'—'}</td><td class="num">${x.pD1!=null?poCel(poVar(x.pD1-100),poSt(x.pD1)):'—'}</td>
    <td class="num po-gs"><b>${brlK(x.real)}</b></td><td class="num muted">${brlK(x.metaAte)}</td><td class="num">${x.pMtd!=null?poCel(poVar(x.pMtd-100),poSt(x.pMtd)):'—'}</td>
    <td class="num po-gs">${brlK(x.proj)}</td><td class="num muted">${brlK(x.meta)}</td><td class="num">${x.pProj!=null?poCel(poPct(x.pProj),poSt(x.pProj)):'—'}</td>
    <td class="num po-gs">${x.ped!=null?nf0.format(x.ped):'—'}</td><td class="num">${x.ticket?'R$ '+nf2.format(x.ticket):'—'}</td>
    <td class="num po-gs">${ind(x.ifood,fNota)}</td><td class="num">${ind(x.preparo,fMin)}</td><td class="num">${ind(x.cancel,fP)}</td><td class="num">${ind(x.online,fP)}</td>
    <td class="num po-gs">${x.google.v!=null?poCel(nf1.format(x.google.v)+'★',x.google.st):'—'}</td><td class="num">${x.visita.v!=null?poCel(nf0.format(x.visita.v)+'%',x.visita.st)+(!rede&&!x.visita.mes?`<div class="small muted">${poDM(x.visita.data)}</div>`:''):'—'}</td>
    <td class="num po-gs">${rede?(x.cmvRede!=null?`<b>${poPct(x.cmvRede)}</b><div class="small muted">média ponderada</div>`:'—'):ind(x.cmv,fP)}</td>
    <td class="num po-gs">${x.quadro.prev?poCel(`${x.quadro.atv}/${x.quadro.prev}`,x.quadro.st):x.quadro.atv||'—'}</td><td class="num">${x.vagas||'—'}</td><td class="num">${x.prod&&x.prod.rsH?'R$ '+nf0.format(x.prod.rsH):'—'}</td>
  </tr>`;
  const com=L.filter(x=>x.real!=null), tt=f=>sum(L,f);
  const cmR=(()=>{const ids=L.map(x=>x.id), rs=(S.db.cmv_mes||[]).filter(r=>r.mes===mes&&ids.includes(r.loja_id)&&r.cmv!=null&&+r.vendas>0); return rs.length?sum(rs,r=>+r.cmv*+r.vendas)/sum(rs,r=>+r.vendas):null})();
  const rede={cmvRede:cmR,real:com.length?tt(x=>x.real||0):null,metaAte:tt(x=>x.metaAte||0)||null,meta:tt(x=>x.meta||0)||null,proj:com.length?tt(x=>x.proj||0):null,
    d1:L.some(x=>x.d1!=null)?tt(x=>x.d1||0):null,m1:L.some(x=>x.d1!=null)?tt(x=>x.d1!=null?x.m1||0:0):null,ped:com.length?tt(x=>x.ped||0):null,
    quadro:{atv:tt(x=>x.quadro.atv),prev:tt(x=>x.quadro.prev)},vagas:tt(x=>x.vagas)};
  rede.pMtd=rede.metaAte&&rede.real!=null?rede.real/rede.metaAte*100:null; rede.pProj=rede.meta&&rede.proj?rede.proj/rede.meta*100:null; rede.pD1=rede.m1&&rede.d1!=null?rede.d1/rede.m1*100:null;
  rede.ticket=rede.ped?rede.real/rede.ped:null; rede.quadro.st=rede.quadro.prev?(rede.quadro.atv>=rede.quadro.prev?'ok':rede.quadro.atv>=rede.quadro.prev*.8?'warn':'bad'):'neu';
  // Rede no delivery e na qualidade: média das lojas ponderada pelos pedidos do iFood no mês (até o dia escolhido);
  // Google pelo número de avaliações; visita pela média simples. A cor segue a meta da rede.
  {const dS=poDiaSel(mes), pi=new Map(); (S.db.ifood_diario||[]).forEach(r=>{if(r.demo||ymOf(r.data)!==mes||(dS&&r.data>dS)) return; pi.set(r.loja_id,(pi.get(r.loja_id)||0)+(+r.pedidos||0))});
    const msR=Object.fromEntries(METAS(null,mes).map(m=>[m.k,m]));
    const med=(k,peso)=>{const v=L.filter(x=>x[k]&&x[k].v!=null); if(!v.length) return {v:null,st:'neu'};
      const w=x=>peso?(pi.get(x.id)||0):1, W=sum(v,w), val=W?sum(v,x=>x[k].v*w(x))/W:sum(v,x=>x[k].v)/v.length;
      return {v:val,st:msR[k]?status(msR[k],val):'neu'}};
    rede.ifood=med('ifood',true); rede.preparo=med('preparo',true); rede.cancel=med('cancel',true); rede.online=med('online',false);
    const gv=L.filter(x=>x.google&&x.google.v!=null), gw=sum(gv,x=>x.google.total||0), gm=typeof ggMeta==='function'?ggMeta():4.5;
    const gn=gv.length?(gw?sum(gv,x=>x.google.v*(x.google.total||0))/gw:sum(gv,x=>x.google.v)/gv.length):null;
    rede.google={v:gn,st:gn==null?'neu':gn>=gm?'ok':gn>=gm-.3?'warn':'bad'};
    const vv=L.filter(x=>x.visita&&x.visita.v!=null), vn=vv.length?sum(vv,x=>x.visita.v)/vv.length:null, mq=metaQual(null,mes);
    rede.visita={v:vn,mes:true,st:vn==null?'neu':vn>=mq?'ok':vn>=mq-10?'warn':'bad'}}
  const hs=L.filter(x=>x.prod&&x.prod.horas); rede.prod=hs.length?{rsH:sum(hs,x=>x.prod.fat)/sum(hs,x=>x.prod.horas)}:null;
  return `<table class="po-tbl"><thead>
    <tr><th class="po-fix"></th>${g(poDiaSel(mes)?'Vendas do dia '+poDM(poDiaSel(mes)):'Vendas ontem (D-1)',3,'c1')}${g(poDiaSel(mes)?'Acumulado até '+poDM(poDiaSel(mes)):'Acumulado no mês',3,'c2')}${g('Projeção do mês',3,'c3')}${g('Pedidos',2,'c4')}${g('Delivery',4,'c5')}${g('Qualidade',2,'c6')}${g('Custo',1,'c7')}${g('Pessoas',3,'c8')}</tr>
    <tr><th class="po-fix">Loja</th><th class="num">Real</th><th class="num">Meta</th><th class="num">Var.</th><th class="num po-gs">Real</th><th class="num">Meta até a data</th><th class="num">Var.</th>
    <th class="num po-gs">Projeção</th><th class="num">Meta do mês</th><th class="num">% meta</th><th class="num po-gs">Pedidos</th><th class="num">Ticket</th>
    <th class="num po-gs">Nota iFood</th><th class="num">Preparo</th><th class="num">Cancel.</th><th class="num">Online</th><th class="num po-gs">Google</th><th class="num">Visita</th><th class="num po-gs">CMV</th>
    <th class="num po-gs">Quadro</th><th class="num">Vagas</th><th class="num">R$/h trab.</th></tr></thead>
    <tbody>${L.map(x=>linha(x)).join('')}${L.length>1?linha(rede,true):''}</tbody></table>`;
}

/* ---------- 2. produtividade ---------- */
function poProdutividade(){
  const mes=S.mes, ls=poLojas(), R=ls.map(l=>({l,p:poProd(l.id,mes)})), com=R.filter(r=>r.p&&r.p.horas);
  const H=sum(com,r=>r.p.horas), F=sum(com,r=>r.p.fat), Pd=sum(com,r=>r.p.ped||0);
  $('#prKpis').innerHTML=
    kpi('Venda por hora trabalhada',H?F/H:null,'brl','rede · faturamento ÷ horas escaladas')+
    kpi('Pedidos por hora trabalhada',H&&Pd?Pd/H:null,'dec1',Pd?'rede · pedidos ÷ horas escaladas':'sem pedidos no período')+
    kpi('Horas escaladas',H||null,'int',com.length?`${com.length} loja${com.length>1?'s':''} · ${poDiaSel(mes)?'dia '+poDM(poDiaSel(mes)):uniq(com.map(r=>r.p.dias)).join('/')+' dias do mês'}`:'sem escala ou venda no mês')+
    kpi('Pessoas na escala',com.length?sum(com,r=>r.p.pessoas):null,'int','sem contar vagas abertas');
  animateKpis($('#prKpis'));
  const mx=Math.max(1,...com.map(r=>r.p.rsH));
  $('#prTabela').innerHTML=R.length?`<table><thead><tr><th>Loja</th><th>Escala usada</th><th class="num">Dias</th><th class="num">Horas escaladas</th><th class="num">Faturamento</th><th class="num" style="min-width:150px">R$ por hora trab.</th><th class="num">Pedidos/hora</th><th class="num">Almoço<div class="po-th2">pessoas 12h30</div></th><th class="num">Jantar<div class="po-th2">pessoas 20h</div></th></tr></thead><tbody>${R.map(({l,p})=>p?`<tr>
      <td><b>${esc(l.nome)}</b></td><td>${esc(p.escala.nome)}${p.aprox?' <span class="tag" title="Não há escala salva para este mês; usamos a mais recente">aproximada</span>':''}</td><td class="num">${p.dias}</td><td class="num">${nf0.format(p.horas)} h</td><td class="num">${brlK(p.fat)}</td>
      <td class="num"><b>${p.rsH?'R$ '+nf0.format(p.rsH):'—'}</b><div class="po-mini"><i style="width:${p.rsH?p.rsH/mx*100:0}%"></i></div></td><td class="num">${p.pedH?nf1.format(p.pedH):'—'}</td><td class="num">${p.alm!=null?nf1.format(p.alm):'—'}</td><td class="num">${p.jan!=null?nf1.format(p.jan):'—'}</td></tr>`
      :`<tr><td><b>${esc(l.nome)}</b></td><td colspan="8" class="muted">${poDiaSel(mes)&&!IDX.vd.has(l.id+'|'+poDiaSel(mes))?'sem venda lançada em '+poDM(poDiaSel(mes)):lojaStats(l.id,mes).temVenda?'sem escala cadastrada':'sem venda no mês'}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhuma loja em operação.</div>';

  const op=com.filter(r=>r.p.temHora);
  if(!PO.prLoja||!op.some(r=>r.l.id===PO.prLoja)) PO.prLoja=op.length?op[0].l.id:null;
  $('#prLoja').innerHTML=optLojas(op.map(r=>r.l),PO.prLoja); $('#prLoja').onchange=()=>{PO.prLoja=$('#prLoja').value;poProdutividade()};
  const p=PO.prLoja?poProd(PO.prLoja,mes):null;
  if(!p){noData('cPrVenda','Precisa da venda por hora do caixa e de uma escala da loja.');noData('cPrPessoa','Precisa da venda por hora do caixa e de uma escala da loja.');$('#prInsight').innerHTML='<div class="empty">Sem dados para a análise por hora.</div>';$('#prHoras').innerHTML='';return}
  const hs=[];for(let h=6;h<=24;h++) if((p.venda[h]||0)>0||p.ph[h]>0) hs.push(h);
  const lab=hs.map(h=>String(h%24).padStart(2,'0')+'h'), vd=hs.map(h=>p.venda[h]?p.venda[h]/(p.diasH||p.dias):0), pe=hs.map(h=>p.ph[h]/p.dias), rp=hs.map((h,i)=>pe[i]>0?vd[i]/pe[i]:null);
  const tv=sum(hs.filter(h=>p.ph[h]>0),h=>p.venda[h]||0), tp=sum(hs,h=>p.ph[h]), med=tp?tv/tp:null;
  $('#prSub').textContent=`${poDiaSel(mes)?'dia '+poDM(poDiaSel(mes))+' ('+poDiaSem(poDiaSel(mes))+')':p.dias+' dias'} · ${p.escala.nome}${p.aprox?' (aproximada)':''}${p.fonteH?' · '+p.fonteH:''}`;
  mk('cPrVenda',{type:'bar',data:{labels:lab,datasets:[{label:'Venda média',data:vd,backgroundColor:'#c98f2c',borderRadius:4,maxBarThickness:26}]},
    options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' Venda média: '+brl(c.parsed.y)+' por dia'}}},scales:{y:poYR,x:{...xG,ticks:{maxRotation:0,autoSkipPadding:6}}}}});
  mk('cPrPessoa',{type:'bar',data:{labels:lab,datasets:[
    {label:'R$ por pessoa na hora',data:rp,backgroundColor:'#4f9cf0',borderRadius:4,maxBarThickness:26},
    {type:'line',label:'Média da loja',data:hs.map(()=>med),borderColor:'rgba(238,219,202,.7)',borderDash:[5,4],borderWidth:1.5,pointRadius:0}]},
    options:{interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.parsed.y==null?' sem ninguém na escala':' '+c.dataset.label+': '+brl(c.parsed.y),afterBody:t=>{const i=t[0].dataIndex;return `Pessoas na escala: ${nf1.format(pe[i])}`}}}},scales:{y:poYR,x:{...xG,ticks:{maxRotation:0,autoSkipPadding:6}}}}});
  const it=hs.map((h,i)=>({h,l:lab[i],v:vd[i],p:pe[i],r:rp[i]}));
  const sem=it.filter(x=>x.v>0&&x.p===0), apert=it.filter(x=>x.r!=null&&med&&x.r>med*1.35&&x.v>0).sort((a,b)=>b.r-a.r).slice(0,4), folga=it.filter(x=>x.v>0&&x.r!=null&&med&&x.r<med*.55&&x.p>=1).sort((a,b)=>a.r-b.r).slice(0,4), prep=it.filter(x=>!x.v&&x.p>0);
  const li=(c,t,d)=>`<div class="alert"><span class="dot" style="background:${c}"></span><div><b>${t}</b><div class="small muted">${d}</div></div></div>`;
  $('#prInsight').innerHTML=(apert.length?li('var(--bad)','Equipe apertada: '+apert.map(x=>x.l).join(', '),`muita venda por pessoa (acima de 1,35× a média de ${brl(med)}). Reforçar nesses horários ou antecipar a produção.`):'')+
    (folga.length?li('var(--amber)','Equipe folgada: '+folga.map(x=>x.l).join(', '),'pouca venda por pessoa nesses horários. Vale conferir se a entrada, a pausa ou a saída pode mudar.'):'')+
    (prep.length?li('#8a7c72','Equipe sem venda no caixa: '+poFaixas(prep.map(x=>x.h)),`${nf1.format(sum(prep,x=>x.p))} pessoas-hora por dia em preparo, abertura ou fechamento.`):'')+
    (sem.length?li('var(--bad)','Venda sem ninguém na escala: '+sem.map(x=>x.l).join(', '),'a escala não cobre esse horário. Confira os horários cadastrados.'):'')+
    (!apert.length&&!folga.length&&!sem.length?'<div class="empty">Equipe proporcional à venda em todas as horas.</div>':'')+
    `<p class="small muted" style="margin-top:8px">Venda: relatório por hora do caixa. Pessoas: escala da loja, sem vagas abertas. Valores médios por dia.</p>`;
  $('#prHoras').innerHTML=`<table><thead><tr><th>Hora</th><th class="num">Venda média por dia</th><th class="num">Pessoas na escala</th><th class="num">R$ por pessoa</th></tr></thead><tbody>${it.map(x=>`<tr><td>${x.l}</td><td class="num">${x.v?brl(x.v):'—'}</td><td class="num">${x.p?nf1.format(x.p):'—'}</td><td class="num">${!x.v?'<span class="small muted">preparo</span>':x.r!=null?poCel(brl(x.r),med?(x.r>med*1.35?'bad':x.r<med*.55?'warn':'ok'):'neu'):'<span class="small" style="color:var(--bad)">sem escala</span>'}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- 3. voz do cliente (Google + iFood) ---------- */
const PO_TEMAS=[
  ['Atraso e demora',/demor|atras|tempo de (espera|entrega)|chegou tarde|esper(ei|amos|ando)|lent[oa]|mais de (uma|1|2|duas) hora/],
  ['Temperatura',/\bfri[oa]s?\b|gelad|morn[oa]|esfri/],
  ['Porção e tamanho',/pequen|pouc[ao]s? (comida|arroz|carne|frango|quantidade)|porc(ao|oes)|quantidade|miser|tamanho/],
  ['Sabor e preparo',/sem (gosto|sabor|tempero)|salgad|insoss|queimad|\bcru[as]?\b|dur[oa]s?\b|murch|oleos|gordur|ressecad|sabor ruim|massa crua|passad[oa] do ponto|azed|estragad/],
  ['Pedido errado ou faltando',/falt(ou|ando|aram)|nao veio|nao vieram|veio errad|pedido errad|item errad|esquec|trocad|incomplet/],
  ['Embalagem',/embalag|vaz(ou|ando|ad)|derram|amass|lacre/],
  ['Atendimento',/atend|educad|grosse|grossa|grosso|simpat|antipat|funcionari|garcom|garçom|caixa /],
  ['Preço',/\bcar[oa]s?\b|preco|custo.benef|nao vale/],
  ['Higiene',/cabelo|sujeir|\bsuj[oa]s?\b|inseto|barata|mosca|higien|plastico na/],
];
const PO_ELOGIO=/otim|excelent|delici|maravilh|perfeit|amei|adorei|recomendo|muito bo[am]|saboros|incrivel|melhor|top\b|nota 10|show/;
const poNorm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function poTemas(t){const n=poNorm(t);return PO_TEMAS.filter(([,r])=>r.test(n)).map(([x])=>x)}
function poComentarios(){
  if(CACHE.vc) return CACHE.vc;
  const g=(S.db.google_reviews||[]).map(r=>({id:'g:'+r.id,fonte:'Google',loja:r.loja_id,data:(r.publicado_em||'').slice(0,10),nota:+r.nota,texto:r.texto||'',autor:r.autor||'',quando:r.relativo||'',ref:String(r.id).split('/').pop()}));
  const i=(S.db.ifood_comentarios||[]).map(r=>({id:'i:'+r.id,fonte:'iFood',loja:r.loja_id,data:r.data,nota:r.nota!=null?+r.nota:null,texto:r.comentario||'',autor:r.pedido?'pedido '+String(r.pedido).slice(0,8):'',ref:r.pedido||String(r.id)}));
  const all=g.concat(i).filter(x=>x.data);
  all.forEach(x=>{x.temas=poTemas(x.texto);x.neg=x.nota!=null&&x.nota<=3;x.elogio=!x.neg&&PO_ELOGIO.test(poNorm(x.texto))});
  return CACHE.vc=all.sort((a,b)=>b.data.localeCompare(a.data));
}
function poVoz(){
  $$('#vzNav button').forEach(b=>b.classList.toggle('on',b.dataset.v===PO.vz));
  $('#vz-com').classList.toggle('hidden',PO.vz!=='com'); $('#qs-google').classList.toggle('hidden',PO.vz!=='gg');
  if(PO.vz==='gg'){renderGoogle();return}
  const mes=S.mes, ls=poLojas(), ids=ls.map(l=>l.id);
  const dSel=poDiaSel(mes);
  const m4=iniMes(addMes(ymOf(isoHoje()),-4));
  const ini=dSel||(PO.vcPer==='mes'?iniMes(mes):PO.vcPer==='4m'?m4:addDia(isoHoje(),-90)), fim=dSel||(PO.vcPer==='mes'?fimMes(mes):isoHoje());
  $('#vcPerTxt').textContent=dSel?`dia ${poDM(dSel)} (filtro de dia)`:PO.vcPer==='mes'?mesLongo(mes):PO.vcPer==='4m'?`de ${fmtD(m4)} até hoje`:'últimos 90 dias';
  $$('#vcPer button').forEach(b=>{b.classList.toggle('on',b.dataset.p===PO.vcPer);b.onclick=()=>{PO.vcPer=b.dataset.p;PO.vcLim=60;poVoz()}});
  const base=poComentarios().filter(x=>ids.includes(x.loja)&&x.data>=ini&&x.data<=fim);
  const comNota=base.filter(x=>x.nota!=null), neg=base.filter(x=>x.neg), comTxt=base.filter(x=>x.texto.trim());
  const cont={}; neg.forEach(x=>x.temas.forEach(t=>cont[t]=(cont[t]||0)+1));
  const temas=Object.entries(cont).sort((a,b)=>b[1]-a[1]);
  const nG=base.filter(x=>x.fonte==='Google').length, nI=base.length-nG;
  $('#vcKpis').innerHTML=
    kpi('Avaliações no período',base.length||null,'int',`Google ${nG} · iFood ${nI}`)+
    kpi('Nota média',comNota.length?sum(comNota,x=>x.nota)/comNota.length:null,'dec1',comNota.length?'de 1 a 5 estrelas':'sem nota no período')+
    kpi('Avaliações negativas',comNota.length?neg.length/comNota.length*100:null,'pct1',`${neg.length} com 3 estrelas ou menos`)+
    kpi('Tema que mais aparece',null,'int','');
  animateKpis($('#vcKpis'));
  const k4=$('#vcKpis').lastElementChild; k4.querySelector('.val').textContent=temas.length?temas[0][0]:'—'; k4.querySelector('.val').classList.add('po-val-txt');
  k4.querySelector('.sub').textContent=temas.length?`${temas[0][1]} das ${neg.length} negativas`:neg.length?'negativas sem tema reconhecido':'nenhuma negativa no período';
  if(temas.length) mk('cVcTemas',{type:'bar',data:{labels:temas.map(t=>t[0]),datasets:[{label:'Avaliações negativas',data:temas.map(t=>t[1]),backgroundColor:'#d93a48',borderRadius:4,maxBarThickness:22}]},
    options:{indexAxis:'y',onClick:(e,el)=>{if(el.length){const t=temas[el[0].index][0];PO.vcTema=PO.vcTema===t?'':t;poVozLista(base)}},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${c.parsed.x} avaliação${c.parsed.x>1?'ões':''} negativa${c.parsed.x>1?'s':''}`}}},
      scales:{x:{grid:{color:C.grid},border:{display:false},ticks:{precision:0}},y:{grid:{display:false},border:{display:false}}}}});
  else noData('cVcTemas',neg.length?'As avaliações negativas do período não citam um tema reconhecido.':'Nenhuma avaliação negativa no período.');
  // por loja
  $('#vcLojas').innerHTML=`<table><thead><tr><th>Loja</th><th class="num">Avaliações</th><th class="num">Nota</th><th class="num">Negativas</th><th>Tema principal</th><th class="num">Google</th></tr></thead><tbody>${ls.map(l=>{
    const b=base.filter(x=>x.loja===l.id), cn=b.filter(x=>x.nota!=null), ng=b.filter(x=>x.neg), c={};ng.forEach(x=>x.temas.forEach(t=>c[t]=(c[t]||0)+1));const tp=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];
    const pn=cn.length?ng.length/cn.length*100:null, gg=poLinha(l.id,mes).google;
    return `<tr><td><b>${esc(l.nome)}</b></td><td class="num">${b.length||'—'}</td><td class="num">${cn.length?nf1.format(sum(cn,x=>x.nota)/cn.length):'—'}</td><td class="num">${pn!=null?poCel(poPct(pn),pn<=15?'ok':pn<=30?'warn':'bad'):'—'}</td><td class="po-wrap" style="min-width:130px">${tp?`${esc(tp[0])} <span class="muted small">(${tp[1]})</span>`:'<span class="muted">—</span>'}</td><td class="num">${gg.v!=null?poCel(nf1.format(gg.v)+'★',gg.st):'—'}</td></tr>`}).join('')}</tbody></table>`;
  // evolução mês a mês (períodos maiores que um mês)
  const evoOn=!dSel&&PO.vcPer!=='mes'; $('#vcEvoCard').classList.toggle('hidden',!evoOn);
  if(evoOn){const ms=uniq(base.map(x=>x.data.slice(0,7))).sort();
    $('#vcEvo').innerHTML=`<table><thead><tr><th>Mês</th><th class="num">Avaliações</th><th class="num">Nota</th><th class="num">Negativas</th><th>Temas que mais aparecem nas negativas</th></tr></thead><tbody>${ms.map(m=>{
      const b=base.filter(x=>x.data.startsWith(m)), cn=b.filter(x=>x.nota!=null), ng=b.filter(x=>x.neg), c={}; ng.forEach(x=>x.temas.forEach(t=>c[t]=(c[t]||0)+1));
      const tp=Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,3), pn=cn.length?ng.length/cn.length*100:null;
      return `<tr><td><b>${esc(mesLongo(m))}</b>${m===ymOf(isoHoje())?' <span class="muted small">(parcial)</span>':''}</td><td class="num">${b.length}</td><td class="num">${cn.length?nf1.format(sum(cn,x=>x.nota)/cn.length):'—'}</td><td class="num">${pn!=null?poCel(poPct(pn),pn<=15?'ok':pn<=30?'warn':'bad'):'—'}</td><td class="po-wrap small">${tp.length?tp.map(([t,n])=>`${esc(t)} <span class="muted">(${n})</span>`).join(' · '):'<span class="muted">—</span>'}</td></tr>`}).join('')}</tbody></table>`;}
  // filtros
  $('#vcLoja').innerHTML=`<option value="">Todas as lojas</option>`+optLojas(ls,PO.vcLoja); $('#vcLoja').onchange=()=>{PO.vcLoja=$('#vcLoja').value;PO.vcLim=60;poVozLista(base)};
  $('#vcFonte').value=PO.vcFonte; $('#vcFonte').onchange=()=>{PO.vcFonte=$('#vcFonte').value;PO.vcLim=60;poVozLista(base)};
  $('#vcNeg').checked=PO.vcNeg; $('#vcNeg').onchange=()=>{PO.vcNeg=$('#vcNeg').checked;PO.vcLim=60;poVozLista(base)};
  $('#vcImport').onclick=poImportarIfood; $('#vcModelo').onclick=()=>csv('modelo-comentarios-ifood.csv',[['Loja','ID Pedido','Data do Pedido','Data Avaliação','Avaliação','Comentários'],[ls[0]?ls[0].nome:'Perdizes','abc123','2026-11-20','2026-11-21','2','Veio frio e faltou o molho']]);
  poVozLista(base);
}
function poVozLista(base){
  const temasDisp=uniq(base.flatMap(x=>x.temas));
  if(PO.vcTema&&!temasDisp.includes(PO.vcTema)) PO.vcTema='';
  $('#vcTemas').innerHTML=`<button class="po-chip ${PO.vcTema?'':'on'}" data-t="">Todos os temas</button>`+PO_TEMAS.map(([t])=>t).filter(t=>temasDisp.includes(t)).map(t=>`<button class="po-chip ${PO.vcTema===t?'on':''}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
  $$('#vcTemas [data-t]').forEach(b=>b.onclick=()=>{PO.vcTema=b.dataset.t;poVozLista(base)});
  const rs=base.filter(x=>(!PO.vcLoja||x.loja===PO.vcLoja)&&(PO.vcFonte==='todas'||x.fonte===PO.vcFonte)&&(!PO.vcNeg||x.neg)&&(!PO.vcTema||x.temas.includes(PO.vcTema))&&x.texto.trim());
  const pa=S.db.planos_acao||[], temPlano=x=>pa.some(a=>a.loja_id===x.loja&&(a.obs||'').includes('ref '+x.ref));
  $('#vcN').textContent=`${rs.length} comentário${rs.length===1?'':'s'}`;
  $('#vcLista').innerHTML=rs.length?rs.slice(0,PO.vcLim).map(x=>`<div class="po-cm ${x.neg?'neg':x.elogio?'pos':''}">
      <div class="po-cm-h"><span class="po-st" aria-label="${x.nota??'sem'} estrelas">${x.nota!=null?'★'.repeat(Math.round(x.nota))+'<i>'+'★'.repeat(5-Math.round(x.nota))+'</i>':'sem nota'}</span>
        <span class="tag po-f-${x.fonte==='Google'?'g':'i'}">${x.fonte}</span><b>${esc(lojaNome(x.loja))}</b><span class="muted small">${fmtD(x.data)}${x.autor?' · '+esc(x.autor):''}</span></div>
      <p>${esc(x.texto)}</p>
      <div class="po-cm-f">${x.temas.map(t=>`<span class="po-tm">${esc(t)}</span>`).join('')}${x.elogio?'<span class="po-tm ok">Elogio</span>':''}
        ${x.neg&&P.editar(x.loja)?(temPlano(x)?'<span class="small muted" style="margin-left:auto">plano de ação criado</span>':`<button class="btn sm" style="margin-left:auto" data-vcpa="${esc(x.id)}">Criar plano de ação</button>`):''}</div>
    </div>`).join('')+(rs.length>PO.vcLim?`<div style="text-align:center;margin-top:10px"><span class="small muted">Mostrando ${PO.vcLim} de ${rs.length}, os mais recentes.</span> <button class="btn sm" data-vcx="mais">Ver mais</button></div>`:'')
    :`<div class="empty">${poVozVazio(base)}</div>`;
  $$('#vcLista [data-vcx]').forEach(b=>b.onclick=()=>{const k=b.dataset.vcx;
    if(k==='neg'){PO.vcNeg=false;$('#vcNeg').checked=false;poVozLista(base)}
    else if(k==='tema'){PO.vcTema='';poVozLista(base)}
    else if(k==='filtros'){PO.vcNeg=false;PO.vcTema='';PO.vcLoja='';PO.vcFonte='todas';poVoz()}
    else if(k==='90'){PO.vcPer='90';PO.vcNeg=false;poVoz()}
    else if(k==='dia'){PO.dia='';go('painel')}
    else if(k==='mais'){PO.vcLim+=60;poVozLista(base)}});
  $$('#vcLista [data-vcpa]').forEach(b=>b.onclick=async()=>{const x=rs.find(r=>r.id===b.dataset.vcpa);if(!x)return;
    const ok=await dbw(sb.from('planos_acao').insert({loja_id:x.loja,origem:x.fonte==='Google'?'google':'ifood',problema:`Avaliação de ${x.nota}★ no ${x.fonte}: "${x.texto.slice(0,220)}${x.texto.length>220?'…':''}"`,secao:x.temas[0]||'Avaliações de clientes',prioridade:x.nota<=2?'Alta':'Média',status:'Pendente',obs:`${x.autor||'Cliente'} · ${fmtD(x.data)} · ref ${x.ref}`}),'Plano de ação criado.');
    if(ok){await load(['planos_acao']);poVozLista(base)}});
}
function poVozVazio(base){
  const bt=(k,t)=>`<button class="btn sm" data-vcx="${k}">${t}</button>`, b=[];
  let msg;
  if(base.length){
    const comTxt=base.filter(x=>x.texto.trim()), neg=comTxt.filter(x=>x.neg).length;
    msg=PO.vcNeg&&!neg&&comTxt.length?`Nenhuma avaliação negativa no período: os ${comTxt.length} comentários são de 4 ou 5 estrelas.`:'Nenhum comentário com esses filtros.';
    if(PO.vcNeg) b.push(bt('neg','Mostrar também as positivas'));
    if(PO.vcTema) b.push(bt('tema','Todos os temas'));
    if(PO.vcLoja||PO.vcFonte!=='todas') b.push(bt('filtros','Limpar filtros'));
  } else msg='Nenhuma avaliação no período.';
  if(poDiaSel(S.mes)) b.push(bt('dia','Tirar o filtro de dia'));
  else if(PO.vcPer==='mes') b.push(bt('90','Ver os últimos 90 dias'));
  return `${msg}${b.length?`<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px">${b.join('')}</div>`:''}`;
}
function poImportarIfood(){
  const ls=lojasEditaveis(true);
  if(!ls.length){toast('Sem permissão para importar.');return}
  modal(`<h3>Importar comentários do iFood</h3><p class="small muted" style="margin-bottom:12px">Arquivo CSV com as colunas Loja (ou escolha abaixo), ID Pedido, Data do Pedido, Data Avaliação, Avaliação (1 a 5) e Comentários. Linhas já importadas são ignoradas.</p>
    <label class="f">Loja<select class="inp" id="ivLoja"><option value="">pela coluna Loja do arquivo</option>${optLojas(ls)}</select></label>
    <label class="f mt">Arquivo<input class="inp" type="file" id="ivArq" accept=".csv,text/csv"></label>
    <div class="actions mt"><button class="btn" id="ivNo">Cancelar</button><button class="btn pri" id="ivOk">Importar</button></div>`,b=>{
    b.querySelector('#ivNo').onclick=fecharModal;
    b.querySelector('#ivOk').onclick=async()=>{const f=b.querySelector('#ivArq').files[0];if(!f){toast('Escolha o arquivo.');return}
      const rows=parseCsv(await f.text()); if(rows.length<2){toast('Arquivo vazio.');return}
      const hd=rows[0].map(poNorm), col=(...ks)=>hd.findIndex(h=>ks.some(k=>h.includes(k)));
      const cL=col('loja','restaurante'), cP=col('id pedido','pedido'), cDP=col('data do pedido'), cD=hd.findIndex(h=>h.includes('data') && h.includes('avalia')), cN=hd.findIndex(h=>(h.includes('avaliacao')||h.includes('nota'))&&!h.includes('data')), cC=col('coment');
      const fixa=b.querySelector('#ivLoja').value, porNome=n=>{const x=poNorm(n);return ls.find(l=>poNorm(l.nome)===x||l.id===x||x.includes(poNorm(l.nome)))};
      const ex=new Set((S.db.ifood_comentarios||[]).map(r=>[r.loja_id,r.pedido||'',r.data,r.comentario||''].join('|')));
      const out=[], erros=[];
      rows.slice(1).forEach((r,i)=>{const lj=fixa?ls.find(l=>l.id===fixa):cL>=0?porNome(r[cL]):null;
        const d=dataBR(r[cD>=0?cD:cDP]||''), n=cN>=0?numBR(r[cN]):null;
        if(!lj){erros.push(`linha ${i+2}: loja não encontrada`);return} if(!d){erros.push(`linha ${i+2}: data inválida`);return}
        const o={loja_id:lj.id,pedido:cP>=0&&r[cP]?String(r[cP]).trim():null,data_pedido:cDP>=0?dataBR(r[cDP]):null,data:d,nota:n!=null&&!isNaN(n)&&n>=1&&n<=5?n:null,comentario:cC>=0&&r[cC]&&r[cC].trim()!=='-'?r[cC].trim():null};
        const kk=[o.loja_id,o.pedido||'',o.data,o.comentario||''].join('|'); if(ex.has(kk)) return; ex.add(kk); out.push(o)});
      if(!out.length){toast(erros.length?erros[0]:'Nenhuma linha nova no arquivo.');return}
      let ok=0; for(let i=0;i<out.length;i+=500){if(await dbw(sb.from('ifood_comentarios').insert(out.slice(i,i+500))))ok+=Math.min(500,out.length-i);else break}
      fecharModal(); toast(`${ok} comentário${ok===1?'':'s'} importado${ok===1?'':'s'}${erros.length?` · ${erros.length} linha(s) ignorada(s)`:''}.`);
      await load(['ifood_comentarios']); poVoz();
    }});
}

/* ---------- 4. bases ---------- */
function poBasesTela(){
  const bs=poBases(), n=s=>bs.filter(b=>b.st===s).length;
  $('#bsKpis').innerHTML=kpi('Em dia',n('ok'),'int','bases com dado recente')+kpi('Atrasadas',n('warn')+n('bad'),'int','passaram do prazo de atualização')+kpi('Só demonstração',n('demo'),'int','precisam do dado real')+kpi('Ainda não recebidas',n('sem'),'int','liberam novos indicadores');
  animateKpis($('#bsKpis'));
  const fq={diaria:'diária (D-1)',semanal:'semanal',mensal:'mensal'};
  $('#bsTabela').innerHTML=`<table><thead><tr><th>Base</th><th>Situação</th><th>Último dado</th><th>Frequência</th><th>Alimenta</th><th>Como atualizar</th></tr></thead><tbody>${bs.map(b=>{const [c,t]=PO_BST[b.st];
    return `<tr><td><b>${esc(b.n)}</b></td><td>${poCel(b.st==='ok'?'em dia':b.st==='sem'?'pendente':b.st==='demo'?'demonstração':t,c)}<div class="small muted">${esc(b.txt)}</div></td><td>${b.ult?fmtD(b.ult):'—'}</td><td>${fq[b.freq]}</td><td class="po-wrap small">${esc(b.alim)}</td><td class="po-wrap small muted">${esc(b.como)}</td></tr>`}).join('')}</tbody></table>
    <p class="small muted" style="margin-top:10px">Prazos: base diária em dia quando tem o dado de ontem; semanal até 8 dias; mensal até 40 dias depois do fim do mês.</p>`;
}

function initPainel(){
  $$('#vzNav button').forEach(b=>b.onclick=()=>{PO.vz=b.dataset.v;poVoz()});
  const bb=$('#btnBases'); if(bb) bb.onclick=()=>{PO.sub='bases';go('painel')};
}
