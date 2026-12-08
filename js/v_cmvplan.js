/* ================= CMV pela contagem da planilha =================
   Mesma conta do Painel de CMV (estoque inicial + compras do EverLoja + cozinha central − estoque final) ÷ venda,
   mas com o estoque exatamente como foi digitado nas planilhas ESTOQUE <LOJA>: sem o ajuste pelo EverLoja e sem a
   correção de digitação pelo padrão das contagens. Ao lado, a versão ajustada (a do Painel) para ver quanto cada fonte muda o CMV. */
const EVP = {mes:null, loja:''};
function evPlanC(c){
  if(c._plan) return c._plan;
  const cont=c.cont.map(x=>{const qp=x.qtd_planilha!=null?+x.qtd_planilha:+x.qtd||0;
    return {...x,qtd:qp,valor:x.valorPlan,ajustado:false,corrigido:false,qtd_everloja:null,qtd_referencia:null,ajuste:null}});
  return c._plan={...c,cont};
}
async function renderCmvPlan(){
  const el=$('#cm-plan'); if(!el) return;
  const ev=$('#cm-ever'); if(ev) ev.innerHTML='';
  if(!P.gestor){el.innerHTML='<div class="card"><div class="empty">A análise pela contagem é visível só para a gestão.</div></div>';return}
  if(!EV.c) el.innerHTML='<div class="card"><div class="empty">Carregando contagens das planilhas, compras do EverLoja e fichas técnicas…</div></div>';
  const c=await evCarregar(), cP=evPlanC(c);
  const meses=uniq(c.cont.map(x=>String(x.data).slice(0,7))).filter(m=>c.res.some(r=>r.mes===m)||c.comp.some(r=>r.mes===m)).sort().reverse();
  if(!meses.length){el.innerHTML='<div class="card"><h3>CMV pela contagem da planilha</h3><div class="empty">Ainda não há contagens das planilhas com compras no mesmo mês.</div></div>';return}
  if(!EVP.mes||!meses.includes(EVP.mes)) EVP.mes=meses.includes(S.mes)?S.mes:meses[0];
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id));
  if(EVP.loja&&!lojas.some(l=>l.id===EVP.loja)) EVP.loja='';
  const ids=EVP.loja?[EVP.loja]:lojas.map(l=>l.id), M=EVP.mes, onde=EVP.loja?lojaNome(EVP.loja):'rede';
  const metaCmv=+((cfg('dre')||{}).cmv)||21, st=v=>v==null?'':v<=metaCmv?'ok':v<=metaCmv+2?'warn':'bad';
  const tagP=v=>v==null?'—':`<span class="tag ${st(v)}">${evPct(v)}</span>`;
  const dpp=(a,b)=>a==null||b==null?'—':Math.abs(a-b)<0.05?'<span class="small muted">igual</span>':`<span class="ev-var ${a-b>0?'up':'dn'}">${a-b>0?'+':'−'}${nf1.format(Math.abs(a-b))} p.p.</span>`;
  const AP=evAnalise(cP,ids,M), AE=evAnalise(c,ids,M);
  const kp=(lbl,val,f,sub,s)=>kpi(lbl,val,f,sub).replace('class="card kpi"',`class="card kpi${s?' kpi-'+s:''}"`);
  const parcial=M===ymOf(isoHoje());

  /* por loja: mês */
  const porLoja=(EVP.loja?lojas.filter(l=>l.id===EVP.loja):lojas).map(l=>{const p=evAnalise(cP,[l.id],M), e=evAnalise(c,[l.id],M); return {l,p,e}});
  /* semanas: planilha × ajustada */
  const semP=evSemanas(cP).filter(r=>ids.includes(r.loja_id)), semE=evSemanas(c);
  const semanas=uniq(semP.map(r=>r.semana)).sort().slice(-6);
  const cmvS=r=>r&&r.vendas?(r.estoque_inicial+r.compras-r.estoque_final)/r.vendas*100:null;
  const semHtml=semanas.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${semanas.map(s=>`<th class="num">${fmtD(s).slice(0,5)}</th>`).join('')}</tr></thead><tbody>
    ${(EVP.loja?lojas.filter(l=>l.id===EVP.loja):lojas).map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${semanas.map(s=>{const p=semP.find(r=>r.loja_id===l.id&&r.semana===s), e=semE.find(r=>r.loja_id===l.id&&r.semana===s), vp=cmvS(p), ve=cmvS(e);
      return `<td class="num">${vp==null?'—':`${tagP(vp)}<div class="small muted">ajustado ${evPct(ve)} · teórico ${evPct(p.cmv_teorico)}</div>`}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">Semana de segunda a domingo, da contagem de segunda até a da segunda seguinte. Em cima, o CMV pela planilha; embaixo, o mesmo com a contagem ajustada (EverLoja e correção de digitação) e o teórico das fichas.</p>`
    :'<div class="empty">Ainda não há semana fechada com contagem no início e no fim e compras do EverLoja carregadas.</div>';

  /* onde planilha e versão ajustada divergem nas contagens usadas no mês */
  const dts={}; [AE.est].forEach(E=>(E.det||[]).forEach(d=>{dts[d.id]=[d.dI,d.dF]}));
  const div=c.cont.filter(x=>dts[x.loja_id]&&dts[x.loja_id].includes(x.data)&&(x.ajustado||x.corrigido||x.ajuste==='EverLoja diferente; mantida a planilha')&&x.custo!=null)
    .map(x=>{const f=+x.fator||1, u=(c.itens[x.cod]||{}).u||x.unidade; return {x,n:(c.itens[x.cod]||{}).n||x.item,u,qp:(+x.qtd_planilha||0)*f,qe:x.qtd_everloja!=null?+x.qtd_everloja:null,qa:(+x.qtd||0)*f,imp:(x.valor||0)-(x.valorPlan||0),
      tipo:x.ajustado?'EverLoja':x.corrigido?'digitação':'mantida'}}).sort((a,b)=>Math.abs(b.imp)-Math.abs(a.imp));
  const impTot=sum(div,d=>d.imp);
  const divHtml=div.length?`<div class="tbl-wrap ev-scroll"><table class="ev-t"><thead><tr><th>Item</th><th class="hm">Contagem</th><th class="num">Planilha</th><th class="num">EverLoja</th><th class="num">Usado no ajustado</th><th class="num">Efeito no estoque</th></tr></thead><tbody>
    ${div.slice(0,80).map(d=>`<tr><td><b>${esc(d.n)}</b>${ids.length>1?` <span class="small muted">· ${esc(lojaNome(d.x.loja_id))}</span>`:''}<div>${d.tipo==='EverLoja'?'<span class="tag ok">ajustado pelo EverLoja</span>':d.tipo==='digitação'?'<span class="tag">erro de digitação corrigido</span>':'<span class="tag warn">EverLoja fora do padrão · mantida a planilha</span>'}</div></td>
      <td class="hm">${fmtD(d.x.data).slice(0,5)}</td><td class="num">${evQ(d.qp,d.u)}</td><td class="num">${d.qe!=null?evQ(d.qe,d.u):'—'}</td><td class="num">${evQ(d.qa,d.u)}</td><td class="num">${Math.abs(d.imp)<0.5?'—':(d.imp>0?'+':'−')+brl(Math.abs(d.imp))}</td></tr>`).join('')}</tbody></table></div>`
    :'<div class="empty">Nas contagens usadas no mês, a planilha e a versão ajustada são iguais.</div>';

  el.innerHTML=`
  <div class="card ev-top"><div class="rs-top">
    <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="evpLoja"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,EVP.loja)}</select></label>
    <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="evpMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}${m===ymOf(isoHoje())?' (em andamento)':''}</option>`).join('')}</select></label>
  </div>
  <div class="small muted mt">Estoque exatamente como foi digitado nas planilhas de contagem das lojas, sem ajuste pelo EverLoja e sem correção de digitação. Compras do EverLoja, cozinha central e vendas são as mesmas do Painel de CMV.${parcial?' Mês em andamento: o estoque final é a última contagem.':''}</div></div>

  <div class="grid ev-k mt" id="evpKpis">
    ${kp('CMV pela planilha',AP.cmvCorreto,'pct1',`(compras + central + estoque inicial − final) ÷ venda · ${esc(onde)} · meta ${nf1.format(metaCmv)}%`,st(AP.cmvCorreto))}
    ${kp('CMV com a contagem ajustada',AE.cmvCorreto,'pct1','o do Painel de CMV: planilha conferida com o EverLoja e erros de digitação corrigidos')}
    ${kp('Planilha − ajustado',AP.cmvCorreto!=null&&AE.cmvCorreto!=null?AP.cmvCorreto-AE.cmvCorreto:null,'pp',`efeito dos ajustes no estoque: ${impTot>=0?'+':'−'}${brl(Math.abs(impTot))} em ${div.length} itens`)}
    ${kp('CMV teórico',AP.cmvTeo,'pct1','pratos vendidos × fichas técnicas')}
    ${kp('Estoque inicial (planilha)',AP.est.ok?AP.est.ei.loja+AP.est.ei.central:null,'brl',AP.est.ok?`contagens de ${esc(uniq(AP.est.det.map(d=>fmtD(d.dI).slice(0,5))).join(', '))}`:'sem inventário no início do mês')}
    ${kp('Estoque final (planilha)',AP.est.ok?AP.est.ef.loja+AP.est.ef.central:null,'brl',AP.est.ok?`contagens de ${esc(uniq(AP.est.det.map(d=>fmtD(d.dF).slice(0,5))).join(', '))}`:'sem contagem no fim do período')}
  </div>

  ${!EVP.loja?`<div class="card mt"><h3>Por loja <small>${mesTxt(M)}${parcial?' até a última contagem':''} · planilha × ajustado</small></h3><div class="tbl-wrap"><table class="ev-t">
    <thead><tr><th>Loja</th><th class="num">Venda</th><th class="num hm">Compras + central</th><th class="num">Estoque inicial</th><th class="num">Estoque final</th><th class="num">CMV planilha</th><th class="num">CMV ajustado</th><th class="num hm">Diferença</th><th class="num hm">Teórico</th></tr></thead>
    <tbody>${porLoja.map(({l,p,e})=>`<tr class="ev-click" data-lojap="${l.id}"><td><b>${esc(l.nome)}</b>${p.est.ok?`<div class="small muted">${fmtD(p.est.det[0].dI).slice(0,5)} → ${fmtD(p.est.det[0].dF).slice(0,5)}</div>`:'<div class="small muted">sem contagens no período</div>'}</td>
      <td class="num">${p.vendas?brl(p.vendas):'—'}</td><td class="num hm">${brl(p.compras+p.central)}</td><td class="num">${p.est.ok?brl(p.est.ei.loja+p.est.ei.central):'—'}</td><td class="num">${p.est.ok?brl(p.est.ef.loja+p.est.ef.central):'—'}</td>
      <td class="num">${tagP(p.cmvCorreto)}</td><td class="num">${evPct(e.cmvCorreto)}</td><td class="num hm">${dpp(p.cmvCorreto,e.cmvCorreto)}</td><td class="num hm">${evPct(p.cmvTeo)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">Toque numa loja para abrir só ela. Sem a central lançada, o CMV fica só com as compras da loja.</p></div>`:''}

  <div class="card mt"><h3>CMV semanal pela planilha <small>últimas ${semanas.length||''} semanas fechadas · ${esc(onde)}</small></h3>${semHtml}</div>

  <div class="card mt"><h3>Onde a planilha e o ajustado divergem <small>${mesTxt(M)} · contagens usadas no mês · ${div.length} itens · efeito ${impTot>=0?'+':'−'}${brl(Math.abs(impTot))}</small></h3>
    ${divHtml}
    <p class="small muted mt">Efeito positivo: o ajustado tem mais estoque que a planilha. Isso reduz o CMV se for na contagem final e aumenta se for na inicial. "Mantida a planilha": o EverLoja estava fora do padrão das contagens vizinhas.</p></div>

  ${evEstoqueHtml(cP,AP,ids,M,onde)}
  ${evFaltasHtml(cP,ids,M,onde,AP.vendas)}`;

  animateKpis(el);
  $('#evpLoja').onchange=e=>{EVP.loja=e.target.value;renderCmvPlan()};
  $('#evpMes').onchange=e=>{EVP.mes=e.target.value;renderCmvPlan()};
  el.querySelectorAll('tr[data-lojap]').forEach(tr=>tr.onclick=()=>{EVP.loja=tr.dataset.lojap;renderCmvPlan();el.scrollIntoView({behavior:'smooth',block:'start'})});
  evFaltasBind(m=>{EVP.mes=m;renderCmvPlan()});
}
