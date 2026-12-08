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
  const mesAnt2=addMes(mesAtual,-2), mesesV=[mesAnt2,mesAnt,mesAtual];
  const mesHtml=`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${mesesV.map(m=>`<th class="num">${mesTxt(m)} · ${m===mesAtual?'até a última contagem':'fechado'}</th>`).join('')}</tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${mesesV.map(m=>`<td class="num">${celM(mesL(l.id,m,c),mesL(l.id,m,cP))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  /* ---------- 3. CMV por semana (inclui a última, provisória) ---------- */
  const wd=d=>new Date(d+'T12:00').getDay();
  const semL=id=>{const seg={}; datasL(id).forEach(d=>{const w=wd(d); const s=w===1?d:w===0?addDia(d,1):null; if(s&&(!seg[s]||w===1)) seg[s]=d});
    const ss=Object.keys(seg).sort(), out={};
    for(let i=0;i<ss.length-1;i++){const s=ss[i], s2=ss[i+1]; if(s2!==addDia(s,7)) continue; const r=resPeriodo(c,id,seg[s],seg[s2]); if(!r.vendas) continue;
      out[s]={...r,prov:!seg[addDia(s2,7)],plan:resPeriodo(cP,id,seg[s],seg[s2]).cmv}}
    return out};
  const semMap={}; lojas.forEach(l=>semMap[l.id]=semL(l.id));
  const semanas=uniq(Object.values(semMap).flatMap(o=>Object.keys(o).filter(k=>o[k].cmv!=null))).sort().slice(-13);
  const cenMed=(id,s)=>{const ant=Object.entries(semMap[id]).filter(([k])=>k<s).slice(-4).map(([,r])=>r.central); return ant.length?sum(ant,v=>v)/ant.length:null};
  const semHtml=semanas.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${semanas.map(s=>`<th class="num">${fmtD(s).slice(0,5)}<div class="small muted">a ${fmtD(addDia(s,6)).slice(0,5)}</div></th>`).join('')}</tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${semanas.map(s=>{const r=semMap[l.id][s]; if(!r||r.cmv==null) return '<td class="num"><span class="small muted">—</span></td>';
      const m=cenMed(l.id,s), cenBaixa=m&&r.central<m*0.35;
      return `<td class="num${r.prov?' rs-prov':''}"><span class="tag ${st(r.cmv)}">${evPct(r.cmv)}</span>${r.prov?'<div><span class="tag warn">provisória</span></div>':''}<div class="small muted">teórico ${evPct(r.teo)}</div><div class="small muted">planilha ${evPct(r.plan)}</div>${cenBaixa?`<div class="small" style="color:#ffd27a">central só ${brlK(r.central)} (média ${brlK(m)})</div>`:''}${r.semCompras?'<div class="small muted">compras incompletas</div>':''}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>`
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

  <div class="card mt"><h3>CMV por semana <small>últimas ${semanas.length} semanas · de segunda a domingo, da contagem de segunda até a da segunda seguinte</small></h3>${semHtml}
    <p class="small muted mt">Provisória: a semana já tem a contagem final, mas pode mudar quando entrarem as notas e os envios da cozinha central da semana. Ela fica definitiva quando chega a contagem da segunda seguinte.</p></div>

  <div class="card mt"><h3>Contagens recebidas <small>toque numa contagem para ver os itens · valor do estoque pelo custo atual</small></h3>
    <div class="tbl-wrap"><table class="ev-t rs-cg"><thead><tr><th>Loja</th>${cols.map(d=>`<th class="num">${fmtD(d).slice(0,5)}<div class="small muted">${['dom','seg','ter','qua','qui','sex','sáb'][wd(d)]}</div></th>`).join('')}</tr></thead><tbody>
    ${lojas.map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${cols.map(d=>cel(l.id,d)).join('')}</tr>`).join('')}</tbody></table></div>
    ${det}</div>

  ${resAnalises({c,lojas,mesL,semMap,semanas,mesAnt,mesAtual,metaCmv,datasL,ult})}`;

  el.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>{RES.sel=b.dataset.ct||null; renderCmvRes().then(()=>{const d=$('#cm-res .rs-det'); if(d) d.scrollIntoView({behavior:'smooth',block:'start'})})});
}

/* ---------- Análises e recomendações: leitura automática dos números, do jeito que a gestão leria ---------- */
function resAnalises({c,lojas,mesL,semMap,semanas,mesAnt,mesAtual,metaCmv,datasL,ult}){
  const A=[], add=(nivel,titulo,texto,acao,peso=0)=>A.push({nivel,titulo,texto,acao,peso});
  const pp=v=>(v>0?'+':'−')+nf1.format(Math.abs(v))+' p.p.';
  // 1) CMV do mês fechado contra meta e teórico, com o dinheiro que isso representa
  const fech=lojas.map(l=>({l,r:mesL(l.id,mesAnt,c)})).filter(x=>x.r&&x.r.cmv!=null);
  const comTeo=fech.filter(x=>x.r.teo!=null);
  comTeo.forEach(({l,r})=>{const gap=r.cmv-r.teo, rs=gap/100*r.vendas;
    if(gap>2) add('bad',`${l.nome}: ${evPct(r.cmv)} de CMV em ${mesTxt(mesAnt).toLowerCase()}, ${pp(gap)} acima do teórico`,`São cerca de ${brl(rs)} a mais do que as fichas explicam para ${brlK(r.vendas)} de venda. Meta ${nf1.format(metaCmv)}%.`,'Abrir "Onde o estoque está sumindo" no Painel de CMV com esta loja e cobrar os 3 primeiros itens da lista.',rs)
    else if(r.cmv>metaCmv) add('warn',`${l.nome}: ${evPct(r.cmv)} em ${mesTxt(mesAnt).toLowerCase()}, acima da meta mas perto do teórico (${evPct(r.teo)})`,`O consumo está coerente com as fichas: o CMV alto vem do mix de pratos e dos custos, não de perda.`,'Rever preço e ficha dos pratos com CMV mais alto em "Pratos e produtos".',Math.max(0,(r.cmv-metaCmv)/100*r.vendas))
    else add('ok',`${l.nome}: ${evPct(r.cmv)} em ${mesTxt(mesAnt).toLowerCase()}, dentro da meta`,`Teórico ${evPct(r.teo)}. Diferença de ${pp(gap)}.`,'Manter a rotina de contagem e conferência com o EverLoja.',-1)});
  fech.filter(x=>x.r.teo==null).forEach(({l,r})=>{
    if(r.cmv>metaCmv+12) add('bad',`${l.nome}: ${evPct(r.cmv)} em ${mesTxt(mesAnt).toLowerCase()} — número fora do padrão da rede`,`A loja não tem saída de produtos no Colibri (só iFood), então não há CMV teórico. Estoque inicial ${brl(r.ei)}, final ${brl(r.ef)}, compras ${brl(r.compras)} e central ${brl(r.central)} para ${brl(r.vendas)} de venda: um CMV assim costuma ser contagem inicial alta demais ou compra lançada na loja errada.`,'Conferir a contagem do início do mês e as notas lançadas para a loja no EverLoja.',r.vendas*(r.cmv-metaCmv)/100)});
  // 2) tendência das últimas semanas fechadas
  lojas.forEach(l=>{const ws=semanas.map(s=>semMap[l.id][s]).filter(r=>r&&r.cmv!=null&&!r.prov).slice(-4); if(ws.length<3) return;
    const ini=ws[0].cmv, fim=ws[ws.length-1].cmv, sobe=ws.every((r,i)=>!i||r.cmv>=ws[i-1].cmv-0.3);
    if(sobe&&fim-ini>3) add('warn',`${l.nome}: CMV subindo há ${ws.length} semanas (${evPct(ini)} → ${evPct(fim)})`,`Tendência de alta seguida, sem semana de alívio.`,'Ver na semana mais recente quais grupos subiram (proteínas costumam puxar) e se houve troca de fornecedor ou de preço.',(fim-ini)*1000)});
  // 3) onde está o dinheiro: itens que mais sumiram no mês fechado
  try{const F=evFaltas(c,lojas.map(l=>l.id),mesAnt); const top=F.itens.filter(r=>r.tipo==='falta'&&r.valor>0); const ag={}; top.forEach(r=>{const o=ag[r.cod]||(ag[r.cod]={n:r.nome,v:0,ls:[],teo:0,real:0}); o.v+=r.valor; o.ls.push(lojaNome(r.loja_id)); o.teo+=r.teo; o.real+=Math.max(r.real,0)});
    const L=Object.values(ag).sort((a,b)=>b.v-a.v).slice(0,3); if(L.length) add('bad',`Itens que mais sumiram em ${mesTxt(mesAnt).toLowerCase()}: ${L.map(o=>o.n.toLowerCase()).join(', ')}`,L.map(o=>`${o.n}: ${brl(o.v)} (${o.teo?'+'+nf0.format((o.real-o.teo)/o.teo*100)+'% acima da ficha':'sem ficha'}; ${uniq(o.ls).join(', ')})`).join(' · ')+'.','Porcionar com balança/medida nesses itens, conferir validade e descarte, e incluir os três na contagem diária.',sum(L,o=>o.v));
    if(F.semRegistro>5000) add('warn',`${brl(F.semRegistro)} vendidos sem entrada registrada em ${mesTxt(mesAnt).toLowerCase()}`,'Mercadoria que saiu pelas vendas e não aparece nem nas compras do EverLoja nem nos envios da central: falta lançamento (nota, transferência entre lojas ou envio fora da planilha).','Cobrar que toda transferência entre lojas e todo envio extra da central vá para a planilha Requerimento Lojas.',F.semRegistro*0.3)}catch(e){}
  // 4) qualidade dos dados que sustentam o CMV
  const ultC=l=>{const ds=datasL(l.id); return ds[ds.length-1]};
  const semEv=lojas.filter(l=>{const d=ultC(l); return d&&!c.cont.some(x=>x.loja_id===l.id&&x.data===d&&x.qtd_everloja!=null)});
  if(semEv.length) add('warn',`Contagem sem conferência no EverLoja: ${semEv.map(l=>l.nome).join(', ')}`,'Na última contagem dessas lojas não há lançamento no EverLoja preenchido (ou a contagem foi aberta e ficou em branco). Sem a segunda fonte, erro de digitação na planilha passa direto para o CMV.','Pedir que a contagem de segunda seja lançada também no EverLoja, no mesmo dia.',500);
  const atr=lojas.filter(l=>{const d=ultC(l); return !d||d<addDia(ult,-1)});
  if(atr.length) add('warn',`Contagem atrasada: ${atr.map(l=>l.nome+' (última '+(ultC(l)?fmtD(ultC(l)).slice(0,5):'—')+')').join(', ')}`,'Sem a contagem da segunda, a semana dessas lojas não fecha.','Cobrar a contagem até segunda às 11h.',800);
  const envM=c.env.filter(x=>x.mes===mesAnt&&!x.fora), rec=envM.filter(x=>String(x.recebido||'').trim()).length;
  if(envM.length&&rec<envM.length*0.1) add('warn','Ninguém confirma o recebimento da cozinha central',`Em ${mesTxt(mesAnt).toLowerCase()} foram ${envM.length} itens enviados e ${rec} com a coluna "Recebido" preenchida. Sem isso, o que sai da central entra no CMV da loja sem conferência de que chegou.`,'Loja confere e preenche "Recebido" na aba do requerimento no ato da entrega.',600);
  const prov=sum(c.env.filter(x=>x.mes===mesAnt&&x.prov&&x.valor!=null),x=>x.valor); if(prov>500) add('info',`${brl(prov)} da central em ${mesTxt(mesAnt).toLowerCase()} estão com custo provisório`,'Brownie, molho barriga, gyoza, adesivos, saco kraft e outros ainda não têm custo cadastrado na Cozinha; usamos preço médio das lojas ou de itens parecidos.','Cadastrar o custo desses itens na Cozinha para o número ficar exato.',100);
  const sum0=semanas.length?semanas[semanas.length-1]:null; if(sum0&&lojas.some(l=>(semMap[l.id][sum0]||{}).prov)) add('info',`Semana de ${fmtD(sum0).slice(0,5)} ainda é provisória`,'Os números dessa semana podem mudar quando entrarem as notas e os envios da central que faltam.','Ela fecha sozinha quando chegar a contagem da próxima segunda.',50);
  // 5) reconhecimento
  const best=comTeo.slice().sort((a,b)=>(a.r.cmv-a.r.teo)-(b.r.cmv-b.r.teo))[0];
  if(best&&best.r.cmv-best.r.teo<=1){ for(let i=A.length-1;i>=0;i--) if(A[i].nivel==='ok'&&A[i].titulo.startsWith(best.l.nome+':')) A.splice(i,1);
  add('ok',`Destaque: ${best.l.nome} fechou ${mesTxt(mesAnt).toLowerCase()} com o CMV colado no teórico (${evPct(best.r.cmv)} × ${evPct(best.r.teo)})`,'Porcionamento e controle funcionando: é a referência para as outras lojas.','Usar a rotina desta loja (contagem, porcionamento, descarte) como padrão nas outras.',-2)}
  const ord={bad:0,warn:1,info:2,ok:3}; A.sort((a,b)=>ord[a.nivel]-ord[b.nivel]||b.peso-a.peso);
  if(!A.length) return '';
  return `<div class="card mt"><h3>Análises e recomendações <small>leitura automática dos números · atualiza junto com os dados</small></h3>
    <div class="rs-an">${A.map(a=>`<div class="rs-ai ${a.nivel}"><b>${esc(a.titulo)}</b><p>${esc(a.texto)}</p>${a.acao?`<p class="rs-ac">→ ${esc(a.acao)}</p>`:''}</div>`).join('')}</div></div>`;
}

/* CMV do mês por loja gravado em cmv_mes: o Painel operacional, as metas e o DRE leem daqui (o portal se alimenta sozinho).
   Mês fechado = inventário do dia 1 ao inventário do dia 1 seguinte; mês em andamento = até a última contagem. */
async function evSincMes(c){
  if(!P.gestor||typeof resPeriodo!=='function') return 0;
  const cP=evPlanC(c), hoje=isoHoje(), meses=[addMes(ymOf(hoje),-2),addMes(ymOf(hoje),-1),ymOf(hoje)], out=[];
  uniq(c.cont.map(x=>x.loja_id)).forEach(id=>{const ds=uniq(c.cont.filter(x=>x.loja_id===id).map(x=>x.data)).sort();
    meses.forEach(m=>{const dI=evDataPerto(ds,iniMes(m)); let dF=evDataPerto(ds,iniMes(addMes(m,1))), parcial=false;
      if(!dF){dF=ds.filter(d=>d>(dI||'')&&d<iniMes(addMes(m,1))).pop(); parcial=true} if(!dI||!dF||dF<=dI) return;
      const r=resPeriodo(c,id,dI,dF); if(r.cmv==null||r.semCompras) return; const rp=resPeriodo(cP,id,dI,dF);
      const rd=v=>v==null?null:Math.round(v*100)/100;
      out.push({loja_id:id,mes:m,cmv:rd(r.cmv),cmv_planilha:rd(rp.cmv),cmv_teorico:rd(r.teo),vendas:rd(r.vendas),compras:rd(r.compras),central:rd(r.central),estoque_inicial:rd(r.ei),estoque_final:rd(r.ef),data_ini:dI,data_fim:dF,parcial,atualizado_em:new Date().toISOString()})})});
  const atual=S.db.cmv_mes||[], mud=out.filter(n=>{const a=atual.find(x=>x.loja_id===n.loja_id&&x.mes===n.mes); return !a||a.data_fim!==n.data_fim||a.parcial!==n.parcial||Math.abs((+a.cmv||0)-n.cmv)>0.05||Math.abs((+a.cmv_teorico||0)-(n.cmv_teorico||0))>0.05});
  if(!mud.length) return 0;
  const {error}=await sb.from('cmv_mes').upsert(mud,{onConflict:'loja_id,mes'}); if(error){console.warn('cmv_mes',error.message);return 0}
  await load(['cmv_mes']); if(typeof CACHE!=='undefined'){try{CACHE={}}catch(e){}}
  if(['painel','loja','metas','geral','dre'].includes(S.tab)){try{const y=scrollY; RENDER[S.tab](); scrollTo(0,y)}catch(e){}}
  return mud.length;
}
