/* ================= CMV · Resumo (primeira aba do CMV) =================
   Tudo o que já entrou, sem precisar procurar: contagens recebidas por loja e data (com os itens de cada uma),
   CMV do mês (mês fechado pelo inventário do dia 1 e mês em andamento até a última contagem) e CMV de cada semana,
   inclusive a última semana ainda provisória (fecha quando entram as notas e os envios da central da semana). */
const RES = {sel:null, mesAb:null};
// CMV de um período entre duas contagens: (estoque inicial + compras do EverLoja + central − estoque final) ÷ venda
function resPeriodo(c,id,dI,dF){
  const fim=addDia(dF,-1), dentro=d=>!!d&&d>=dI&&d<=fim;
  const val=d=>sum(c.cont.filter(x=>x.loja_id===id&&x.data===d),x=>x.valor||0);
  const vendas=(lojaStatsPer(id,dI,fim)||{}).fat||0;
  const compras=sum(c.comp.filter(x=>x.loja_id===id&&dentro(x.data)&&ehCmv(x)),x=>+x.v_total||0);
  const central=sum(c.env.filter(x=>x.loja_id===id&&dentro(String(x.data))&&!x.fora),x=>x.valor||0);
  const iniComp=c.comp.filter(x=>x.loja_id===id&&x.data).reduce((m,x)=>!m||x.data<m?x.data:m,null);
  let custoTeo=0, vProd=0; c.prodDia.filter(r=>r.loja_id===id&&dentro(String(r.data))).forEach(r=>(r.x||[]).forEach(([g,cod,nome,qt,v])=>{vProd+=+v||0; const f=evFicha(c,nome), cf=f?+c.custoFicha[f.id]:0; if(cf) custoTeo+=cf*(+qt||0)}));
  const ei=val(dI), ef=val(dF);
  return {dI,dF,vendas,compras,central,ei,ef,cmv:vendas&&compras?(ei+compras+central-ef)/vendas*100:null,teo:vProd&&vendas?custoTeo/vendas*100:null,semCompras:!iniComp||dI<addDia(iniComp,-4)};
}
async function renderCmvRes(){
  const el=$('#cm-res'); if(!el) return;
  if(!P.gestor){el.innerHTML='<div class="card"><div class="empty">O resumo do CMV é visível só para a gestão.</div></div>';return}
  if(!EV.c) el.innerHTML='<div class="card"><div class="empty">Carregando contagens, compras e vendas…</div></div>';
  const c=await evCarregar(), cP=evPlanC(c);
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id)), hoje=isoHoje(), ontem=addDia(hoje,-1);
  const metaCmv=+((cfg('dre')||{}).cmv)||21, st=v=>v==null?'':v<=metaCmv?'ok':v<=metaCmv+2?'warn':'bad';
  const quando=d=>d===hoje?'hoje':d===ontem?'ontem':fmtD(d).slice(0,5);
  const datasL=id=>uniq(c.cont.filter(x=>x.loja_id===id).map(x=>x.data)).sort();

  /* ---------- 1. contagens recebidas ---------- */
  const todas=uniq(c.cont.filter(x=>lojas.some(l=>l.id===x.loja_id)).map(x=>x.data)).sort(), cols=todas.slice(-9);
  const ult=todas[todas.length-1], comUlt=lojas.filter(l=>datasL(l.id).includes(ult));
  const resumoC=(id,d)=>{const L=c.cont.filter(x=>x.loja_id===id&&x.data===d); return {n:L.length,v:sum(L,x=>x.valor||0),ev:L.filter(x=>x.qtd_everloja!=null).length,aj:L.filter(x=>x.ajustado||x.corrigido).length}};
  if(RES.sel&&!c.cont.some(x=>x.loja_id+'|'+x.data===RES.sel)) RES.sel=null;
  const cel=(id,d)=>{const r=resumoC(id,d); if(!r.n) return `<td class="num"><span class="rs-vz">—</span></td>`;
    const k=id+'|'+d; return `<td class="num"><button class="rs-ct${RES.sel===k?' on':''}" data-ct="${k}"><b>✓ ${brlK(r.v)}</b><small>${r.n} itens${r.ev?' · EverLoja':''}</small></button></td>`};
  let det='';
  if(RES.sel){const [id,d]=RES.sel.split('|'), L=c.cont.filter(x=>x.loja_id===id&&x.data===d).map(x=>{const f=+x.fator||1, it=c.itens[x.cod]||{};
      return {n:it.n||x.item,g:x.cod?evGrupoEst(x.cod):'Sem ligação com a Cozinha',u:it.u||x.unidade,qp:(+(x.qtd_planilha??x.qtd)||0)*f,qe:x.qtd_everloja!=null?+x.qtd_everloja:null,qa:(+x.qtd||0)*f,v:x.valor,x}}).sort((a,b)=>(b.v||0)-(a.v||0));
    const gs=uniq(L.map(r=>r.g)).map(g=>({g,v:sum(L.filter(r=>r.g===g),r=>r.v||0),n:L.filter(r=>r.g===g).length})).sort((a,b)=>b.v-a.v);
    det=`<div class="rs-det mt"><div class="rs-deth"><b>${esc(lojaNome(id))} · contagem de ${fmtD(d)}</b><span class="small muted">${L.length} itens · estoque ${brl(sum(L,r=>r.v||0))}</span><button class="btn sm" data-ct="">Fechar</button></div>
      <div class="ev-pt mt">${gs.map(g=>`<span class="tag">${esc(g.g)} · ${brlK(g.v)} · ${g.n}</span>`).join(' ')}</div>
      <div class="tbl-wrap ev-scroll mt"><table class="ev-t"><thead><tr><th>Item</th><th class="hm">Grupo</th><th class="num">Planilha</th><th class="num">EverLoja</th><th class="num">Valor usado</th><th class="num">R$</th></tr></thead><tbody>
      ${L.map(r=>`<tr><td><b>${esc(r.n)}</b>${r.x.ajustado?' <span class="tag ok">ajustado pelo EverLoja</span>':r.x.corrigido?' <span class="tag">digitação corrigida</span>':''}</td><td class="hm">${esc(r.g)}</td><td class="num">${evQ(r.qp,r.u)}</td><td class="num">${r.qe!=null?evQ(r.qe,r.u):'—'}</td><td class="num">${evQ(r.qa,r.u)}</td><td class="num">${r.v!=null?brl(r.v):'<span class="small muted">sem custo</span>'}</td></tr>`).join('')}</tbody></table></div></div>`}

  /* ---------- 2. CMV do mês ---------- */
  const mesAtual=ymOf(hoje), mesAnt=addMes(mesAtual,-1);
  const mesL=(id,m,cc)=>{const ds=datasL(id), dI=evDataPerto(ds,iniMes(m)); let dF=evDataPerto(ds,iniMes(addMes(m,1))), parcial=false;
    if(!dF){dF=ds.filter(d=>d>(dI||'')&&d<iniMes(addMes(m,1))).pop(); parcial=true} if(!dI||!dF||dF<=dI) return null; return {...resPeriodo(cc,id,dI,dF),parcial}};
  const celM=(r,rp)=>r&&r.cmv!=null?`<span class="tag ${st(r.cmv)} rs-big">${evPct(r.cmv)}</span><div class="small muted">planilha ${evPct(rp&&rp.cmv)} · teórico ${evPct(r.teo)}</div><div class="small muted">${fmtD(r.dI).slice(0,5)} → ${fmtD(r.dF).slice(0,5)}${r.semCompras?' · compras incompletas':''}</div>`:'<span class="small muted">sem contagem no início e no fim</span>';
  const mesHtml=`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">${mesTxt(mesAnt)} · fechado</th><th class="num">${mesTxt(mesAtual)} · até a última contagem</th></tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td><td class="num">${celM(mesL(l.id,mesAnt,c),mesL(l.id,mesAnt,cP))}</td><td class="num">${celM(mesL(l.id,mesAtual,c),mesL(l.id,mesAtual,cP))}</td></tr>`).join('')}</tbody></table></div>`;

  /* ---------- 3. CMV por semana (inclui a última, provisória) ---------- */
  const wd=d=>new Date(d+'T12:00').getDay();
  const semL=id=>{const seg={}; datasL(id).forEach(d=>{const w=wd(d); const s=w===1?d:w===0?addDia(d,1):null; if(s&&(!seg[s]||w===1)) seg[s]=d});
    const ss=Object.keys(seg).sort(), out={};
    for(let i=0;i<ss.length-1;i++){const s=ss[i], s2=ss[i+1]; if(s2!==addDia(s,7)) continue; const r=resPeriodo(c,id,seg[s],seg[s2]); if(!r.vendas) continue;
      out[s]={...r,prov:!seg[addDia(s2,7)],plan:resPeriodo(cP,id,seg[s],seg[s2]).cmv}}
    return out};
  const semMap={}; lojas.forEach(l=>semMap[l.id]=semL(l.id));
  const semanas=uniq(Object.values(semMap).flatMap(o=>Object.keys(o))).sort().slice(-5);
  const cenMed=(id,s)=>{const ant=Object.entries(semMap[id]).filter(([k])=>k<s).slice(-4).map(([,r])=>r.central); return ant.length?sum(ant,v=>v)/ant.length:null};
  const semHtml=semanas.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${semanas.map(s=>`<th class="num">${fmtD(s).slice(0,5)} a ${fmtD(addDia(s,6)).slice(0,5)}</th>`).join('')}</tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${semanas.map(s=>{const r=semMap[l.id][s]; if(!r||r.cmv==null) return '<td class="num"><span class="small muted">—</span></td>';
      const m=cenMed(l.id,s), cenBaixa=m&&r.central<m*0.35;
      return `<td class="num${r.prov?' rs-prov':''}"><span class="tag ${st(r.cmv)}">${evPct(r.cmv)}</span>${r.prov?' <span class="tag warn">provisória</span>':''}<div class="small muted">planilha ${evPct(r.plan)} · teórico ${evPct(r.teo)}</div>${cenBaixa?`<div class="small" style="color:#ffd27a">central só ${brlK(r.central)} (média ${brlK(m)})</div>`:''}${r.semCompras?'<div class="small muted">compras incompletas</div>':''}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>`
    :'<div class="empty">Ainda não há duas contagens de segunda-feira seguidas.</div>';

  const compUlt=c.comp.reduce((m,x)=>x.data&&x.data>m?x.data:m,''), envUlt=c.env.reduce((m,x)=>String(x.data)>m?String(x.data):m,'');
  el.innerHTML=`
  <div class="card rs-hero"><h3>Resumo do CMV e das contagens</h3>
    <div class="rs-st mt">
      <div><span class="small muted">Última contagem</span><b>${ult?quando(ult)+' · '+fmtD(ult):'—'}</b><small>${comUlt.length} de ${lojas.length} lojas${comUlt.length<lojas.length?' · falta: '+esc(lojas.filter(l=>!comUlt.includes(l)).map(l=>l.nome).join(', ')):''}</small></div>
      <div><span class="small muted">Compras do EverLoja</span><b>${compUlt?'até '+fmtD(compUlt):'—'}</b><small>pela data da nota</small></div>
      <div><span class="small muted">Cozinha central</span><b>${envUlt?'até '+fmtD(envUlt):'—'}</b><small>planilha Requerimento Lojas</small></div>
      <div><span class="small muted">Vendas</span><b>até ${fmtD(ontem)}</b><small>Colibri e iFood</small></div>
    </div>
    <p class="small muted mt">CMV = (estoque inicial + compras + cozinha central − estoque final) ÷ venda. O número grande usa a contagem conferida com o EverLoja; embaixo vem o mesmo cálculo só com a planilha e o CMV teórico das fichas. Meta ${nf1.format(metaCmv)}%.</p></div>

  <div class="card mt"><h3>CMV do mês <small>o mês fecha com o inventário do dia 1º do mês seguinte</small></h3>${mesHtml}</div>

  <div class="card mt"><h3>CMV por semana <small>de segunda a domingo · da contagem de segunda até a da segunda seguinte</small></h3>${semHtml}
    <p class="small muted mt">Provisória: a semana já tem a contagem final, mas pode mudar quando entrarem as notas e os envios da cozinha central da semana. Ela fica definitiva quando chega a contagem da segunda seguinte.</p></div>

  <div class="card mt"><h3>Contagens recebidas <small>toque numa contagem para ver os itens · valor do estoque pelo custo atual</small></h3>
    <div class="tbl-wrap"><table class="ev-t rs-cg"><thead><tr><th>Loja</th>${cols.map(d=>`<th class="num">${fmtD(d).slice(0,5)}<div class="small muted">${['dom','seg','ter','qua','qui','sex','sáb'][wd(d)]}</div></th>`).join('')}</tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${cols.map(d=>cel(l.id,d)).join('')}</tr>`).join('')}</tbody></table></div>
    ${det}</div>`;

  el.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>{RES.sel=b.dataset.ct||null; renderCmvRes().then(()=>{const d=$('#cm-res .rs-det'); if(d) d.scrollIntoView({behavior:'smooth',block:'start'})})});
}
