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
// contagens lançadas no EverLoja (Lançamentos › Contagem) no mesmo formato das planilhas; contagem aberta e não preenchida fica de fora
function evEverC(c){
  if(c._evl) return c._evl;
  const cheia=new Set(); (c.evcont||[]).forEach(x=>{if(+x.qtd) cheia.add(x.loja_id+'|'+x.nr)});
  const ag={}; (c.evcont||[]).filter(x=>cheia.has(x.loja_id+'|'+x.nr)&&x.cd_item&&!/^3\d{5}$/.test(String(x.cd_item))).forEach(x=>{const k=x.loja_id+'|'+x.data+'|'+x.cd_item; const o=ag[k]||(ag[k]={loja_id:x.loja_id,data:x.data,cod:String(x.cd_item),item:x.ds_item,unidade:x.um,qtd:0,fator:1}); o.qtd+=+x.qtd||0});
    const nd=t=>String(t||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]+/g,' ').trim();
  const prN={}; (c.comp||[]).forEach(x=>{const k=nd(x.ds_item), q=+x.qtd_base>0?+x.qtd_base:+x.qtd; if(!k||!(q>0)) return; const o=prN[k]||(prN[k]={q:0,v:0}); o.q+=q; o.v+=+x.v_total||0});
  // o código da contagem do EverLoja é o da Cozinha (200xxx) ou do PDV (pratos); o das compras é outro cadastro
  const custo=(cod,nome)=>{
    if(c.itens[cod]){const cu=c.custoDe(cod); if(cu!=null) return cu} const pn=prN[nd(nome)]; if(pn&&pn.q&&pn.v>0) return pn.v/pn.q;
    if(cod.length<=3){const f=evFicha(c,nome); if(f&&+c.custoFicha[f.id]) return +c.custoFicha[f.id]} return null};
  // unidade: algumas lojas contam no EverLoja na unidade da planilha (ex.: pão de forma em fatias, fator 1/18).
  // Compara com a planilha da mesma loja (até 3 dias de distância) e, se a contagem bate com a planilha sem o fator, converte.
  const plq={}; (c.cont||[]).forEach(x=>{if(!x.cod||!(+x.fator>0)||+x.fator===1) return; const k=x.loja_id+'|'+x.cod; (plq[k]=plq[k]||[]).push({d:x.data,q:+(x.qtd_planilha??x.qtd)||0,f:+x.fator})});
  const conv=x=>{const L=(plq[x.loja_id+'|'+x.cod]||[]).filter(r=>r.q>0&&Math.abs(new Date(r.d)-new Date(x.data))<=3*864e5); if(!L.length||!(x.qtd>0)) return 1;
    const r=L.sort((a,b)=>Math.abs(new Date(a.d)-new Date(x.data))-Math.abs(new Date(b.d)-new Date(x.data)))[0]; const base=r.q*r.f;
    return Math.abs(Math.log(x.qtd/r.q))<Math.abs(Math.log(x.qtd/base))?r.f:1};
  Object.values(ag).forEach(x=>{const f=conv(x); if(f!==1){x.qtd_lida=x.qtd; x.qtd=x.qtd*f; x.convertido=f}});
  const cont=Object.values(ag).map(x=>{const cu=custo(x.cod,x.item), v=cu!=null?x.qtd*cu:null; return {...x,qtd_planilha:x.qtd,custo:cu,valor:v,valorPlan:v,ajustado:false,corrigido:false,qtd_everloja:x.qtd,central:x.cod.length<=3||x.cod==='200129'}});
  return c._evl={...c,cont};
}
async function renderCmvPlan(){return renderCmvFonte('plan')}
async function renderCmvEvl(){return renderCmvFonte('evl')}
async function renderCmvFonte(fonte){
  const EVL=fonte==='evl', NM=EVL?'EverLoja':'planilha';
  const el=$(EVL?'#cm-evl':'#cm-plan'); if(!el) return;
  ['#cm-ever',EVL?'#cm-plan':'#cm-evl'].forEach(id=>{const o=$(id); if(o) o.innerHTML=''});
  if(!P.gestor){el.innerHTML='<div class="card"><div class="empty">A análise pela contagem é visível só para a gestão.</div></div>';return}
  if(!EV.c) el.innerHTML='<div class="card"><div class="empty">Carregando contagens das planilhas, compras do EverLoja e fichas técnicas…</div></div>';
  const c=await evCarregar(), cP=EVL?evEverC(c):evPlanC(c);
  const meses=uniq(cP.cont.map(x=>String(x.data).slice(0,7))).filter(m=>c.res.some(r=>r.mes===m)||c.comp.some(r=>r.mes===m)).sort().reverse();
  if(!meses.length){el.innerHTML=`<div class="card"><h3>CMV pela contagem ${EVL?'do EverLoja':'da planilha'}</h3><div class="empty">Ainda não há contagens ${EVL?'preenchidas no EverLoja':'das planilhas'} com compras no mesmo mês.</div></div>`;return}
  if(!EVP.mes||!meses.includes(EVP.mes)) EVP.mes=meses.includes(S.mes)?S.mes:meses[0];
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id));
  if(EVP.loja&&!lojas.some(l=>l.id===EVP.loja)) EVP.loja='';
  const M=EVP.mes, ids0=EVP.loja?[EVP.loja]:lojas.map(l=>l.id), ids=EVL?ids0.filter(id=>evEstoque(cP,[id],M).ok):ids0, fora=ids0.filter(id=>!ids.includes(id)), onde=EVP.loja?lojaNome(EVP.loja):EVL&&fora.length?ids.map(lojaNome).join(', ')||'nenhuma loja':'rede';
  if(EVL&&!ids.length){el.innerHTML=`<div class="card ev-top"><div class="rs-top"><label class="f" style="margin:0"><span>Mês</span><select class="inp" id="evpMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}</option>`).join('')}</select></label></div><div class="empty mt">Em ${mesTxt(M).toLowerCase()} nenhuma ${EVP.loja?'contagem desta loja':'loja'} tem contagem no EverLoja no início e no fim do mês. As lojas que contam no EverLoja aparecem aqui assim que houver as duas contagens.</div></div>`; $('#evpMes').onchange=e=>{EVP.mes=e.target.value;renderCmvFonte(fonte)}; return}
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
    <p class="small muted mt">Semana de segunda a domingo, da contagem de segunda até a da segunda seguinte. Em cima, o CMV ${EVL?'pelo EverLoja':'pela planilha'}; embaixo, o mesmo com a contagem ajustada (EverLoja e correção de digitação) e o teórico das fichas.</p>`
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

  const divCard=EVL?'':`  <div class="card mt"><h3>Onde a planilha e o ajustado divergem <small>${mesTxt(M)} · contagens usadas no mês · ${div.length} itens · efeito ${impTot>=0?'+':'−'}${brl(Math.abs(impTot))}</small></h3>
    ${divHtml}
    <p class="small muted mt">Efeito positivo: o ajustado tem mais estoque que a planilha. Isso reduz o CMV se for na contagem final e aumenta se for na inicial. "Mantida a planilha": o EverLoja estava fora do padrão das contagens vizinhas.</p></div>
`;
  el.innerHTML=`
  <div class="card ev-top"><div class="rs-top">
    <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="evpLoja"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,EVP.loja)}</select></label>
    <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="evpMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}${m===ymOf(isoHoje())?' (em andamento)':''}</option>`).join('')}</select></label>
  </div>
  <div class="small muted mt">${EVL?`Estoque pelas contagens lançadas no EverLoja (Lançamentos › Contagem), valorizado pelo custo da Cozinha (ou pela ficha técnica e pelo preço pago no EverLoja quando o item não tem custo na Cozinha). Contagem aberta e não preenchida fica de fora. Lojas sem contagem no EverLoja no início e no fim do mês ficam fora da conta.${fora.length?` Fora em ${mesTxt(M).toLowerCase()}: ${esc(fora.map(lojaNome).join(', '))}.`:''}`:'Estoque exatamente como foi digitado nas planilhas de contagem das lojas, sem ajuste pelo EverLoja e sem correção de digitação.'} Compras do EverLoja, cozinha central e vendas são as mesmas do Painel de CMV.${parcial?' Mês em andamento: o estoque final é a última contagem.':''}</div></div>

  <div class="grid ev-k mt" id="evpKpis">
    ${kp(`CMV pelo ${EVL?'EverLoja':'planilha'}`.replace('pelo planilha','pela planilha'),AP.cmvCorreto,'pct1',`(compras + central + estoque inicial − final) ÷ venda · ${esc(onde)} · meta ${nf1.format(metaCmv)}%`,st(AP.cmvCorreto))}
    ${kp('CMV com a contagem ajustada',AE.cmvCorreto,'pct1','o do Painel de CMV: planilha conferida com o EverLoja e erros de digitação corrigidos')}
    ${kp(`${EVL?'EverLoja':'Planilha'} − ajustado`,AP.cmvCorreto!=null&&AE.cmvCorreto!=null?AP.cmvCorreto-AE.cmvCorreto:null,'pp',`efeito dos ajustes no estoque: ${impTot>=0?'+':'−'}${brl(Math.abs(impTot))} em ${div.length} itens`)}
    ${kp('CMV teórico',AP.cmvTeo,'pct1','pratos vendidos × fichas técnicas')}
    ${kp(`Estoque inicial (${NM})`,AP.est.ok?AP.est.ei.loja+AP.est.ei.central:null,'brl',AP.est.ok?`contagens de ${esc(uniq(AP.est.det.map(d=>fmtD(d.dI).slice(0,5))).join(', '))}`:'sem inventário no início do mês')}
    ${kp(`Estoque final (${NM})`,AP.est.ok?AP.est.ef.loja+AP.est.ef.central:null,'brl',AP.est.ok?`contagens de ${esc(uniq(AP.est.det.map(d=>fmtD(d.dF).slice(0,5))).join(', '))}`:'sem contagem no fim do período')}
  </div>

  ${!EVP.loja?`<div class="card mt"><h3>Por loja <small>${mesTxt(M)}${parcial?' até a última contagem':''} · ${NM} × ajustado</small></h3><div class="tbl-wrap"><table class="ev-t">
    <thead><tr><th>Loja</th><th class="num">Venda</th><th class="num hm">Compras + central</th><th class="num">Estoque inicial</th><th class="num">Estoque final</th><th class="num">CMV ${NM}</th><th class="num">CMV ajustado</th><th class="num hm">Diferença</th><th class="num hm">Teórico</th></tr></thead>
    <tbody>${porLoja.map(({l,p,e})=>`<tr class="ev-click" data-lojap="${l.id}"><td><b>${esc(l.nome)}</b>${p.est.ok?`<div class="small muted">${fmtD(p.est.det[0].dI).slice(0,5)} → ${fmtD(p.est.det[0].dF).slice(0,5)}</div>`:'<div class="small muted">sem contagens no período</div>'}</td>
      <td class="num">${p.vendas?brl(p.vendas):'—'}</td><td class="num hm">${brl(p.compras+p.central)}</td><td class="num">${p.est.ok?brl(p.est.ei.loja+p.est.ei.central):'—'}</td><td class="num">${p.est.ok?brl(p.est.ef.loja+p.est.ef.central):'—'}</td>
      <td class="num">${EVL&&!p.est.ok?'<span class="small muted">sem contagem</span>':tagP(p.cmvCorreto)}</td><td class="num">${evPct(e.cmvCorreto)}</td><td class="num hm">${EVL&&!p.est.ok?'—':dpp(p.cmvCorreto,e.cmvCorreto)}</td><td class="num hm">${evPct(p.cmvTeo)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">Toque numa loja para abrir só ela. Sem a central lançada, o CMV fica só com as compras da loja.</p></div>`:''}

  <div class="card mt"><h3>CMV semanal ${EVL?'pelo EverLoja':'pela planilha'} <small>últimas ${semanas.length||''} semanas fechadas · ${esc(onde)}</small></h3>${semHtml}</div>

  ${divCard}

  ${evEstoqueHtml(cP,AP,ids,M,onde)}
  ${evFaltasHtml(cP,ids,M,onde,AP.vendas)}`;

  animateKpis(el);
  $('#evpLoja').onchange=e=>{EVP.loja=e.target.value;renderCmvFonte(fonte)};
  $('#evpMes').onchange=e=>{EVP.mes=e.target.value;renderCmvFonte(fonte)};
  el.querySelectorAll('tr[data-lojap]').forEach(tr=>tr.onclick=()=>{EVP.loja=tr.dataset.lojap;renderCmvFonte(fonte);el.scrollIntoView({behavior:'smooth',block:'start'})});
  evFaltasBind(m=>{EVP.mes=m;renderCmvFonte(fonte)});
}
