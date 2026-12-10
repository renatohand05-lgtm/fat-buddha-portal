/* =====================================================================
   GESTÃO DE DELIVERY › CANCELAMENTOS (diagnóstico)
   Fonte: iFood › Relatórios › Cancelamentos (um arquivo por loja, lido com a sessão do usuário), tabela ifood_cancelamentos.
   Pedidos do período: iFood dia a dia do portal (ifood_diario). Regras:
   - número só sai do dado; zero num dia coberto pelo relatório é zero, fora da cobertura é "sem dado";
   - "quem pediu" é a origem como o iFood registra; "o que a loja controla" é a leitura do motivo (classificação do portal);
   - não culpa entregador nem cliente; fala em "pode reduzir"; abaixo de 1,5% diz primeiro que está saudável;
   - mexer no iFood (tempo de preparo, pausa) é sempre sugestão para o dono fazer.
   ===================================================================== */
const CC_ORIG={CLIENTE:'Cliente',LOGISTICS:'Logística','PESSOA ENTREGADORA PARCEIRA IFOOD':'Logística',IFOOD:'iFood',LOJA:'Loja',MERCHANT:'Loja'};
// o que o motivo diz sobre quem consegue mudar (leitura do portal; o motivo continua escrito como o iFood registra)
const CC_GRUPO=[
  ['cozinha','Cozinha e expedição',/PARTE DO ITEM|VEIO ERRADO|ERRADO OU INCOMPLETO|IMPRÓPRIO|QUALIDADE|ITEM INDISPON|REVIRADO|VIOLADO/],
  ['tempo','Tempo e atraso',/ATRASAD|ATRASO/],
  ['gestao','Gestão da loja',/SISTEMA|FORA DO HORÁRIO|DIFICULDADES INTERNAS|DUPLICADO|LOJA FECHADA|CANCELOU O PEDIDO PELO RESTAURANTE/],
  ['entrega','Entrega',/NÃO LOCALIZADO|VEÍCULO|ENTREGADOR|CÓDIGO|NÃO FOI ENTREGUE|ENDEREÇO/],
  ['cliente','Pedido do cliente',/./]];
const ccGrupo=m=>{const s=String(m||'').toUpperCase(); return (CC_GRUPO.find(g=>g[2].test(s))||CC_GRUPO[4])[0]};
const CC_LOJA_CONTROLA=['cozinha','tempo','gestao'];
const ccMot=m=>{const s=String(m||'—').toLowerCase(); return s.charAt(0).toUpperCase()+s.slice(1)};
const CC_COR={cozinha:'#ff5c68',tempo:'#f2b33d',gestao:'#c98f05',entrega:'#4f9cf0',cliente:'#8a7c72'};
const CC_PASSO={
  cozinha:'Conferência na expedição antes de liberar ao entregador: itens, adicionais e bebidas batendo com a comanda. Pode reduzir itens faltando e trocados.',
  tempo:'Comparar o preparo real com o informado no iFood e, onde o real passa, ajustar o tempo informado (sugestão para você fazer no iFood). Reforçar a cozinha nos horários que concentram atraso.',
  gestao:'Revisar com o gerente as ocorrências de sistema, horário de funcionamento e pedidos duplicados do período.',
  lacre:'Embalagem com lacre em todos os pedidos de delivery. Pode reduzir pedidos que chegam revirados ou violados.'};

function ccJanela(){ // mesma janela do topo da Gestão de Delivery (7 dias, 30 dias ou período)
  const ate=GD.jan==='per'?(GD.ate||addDia(isoHoje(),-1)):addDia(isoHoje(),-1);
  const n=GD.jan==='d7'?7:GD.jan==='per'?Math.max(1,Math.round((new Date((GD.ate||ate)+'T12:00')-new Date((GD.de||addDia(ate,-29))+'T12:00'))/864e5)+1):30;
  const de=GD.jan==='per'?(GD.de||addDia(ate,-29)):addDia(ate,-(n-1));
  return {de,ate,n,pde:addDia(de,-n),pate:addDia(de,-1)};
}
function ccCob(id){return (GD.cancCob||[]).filter(c=>c.loja_id===id)}
const ccCoberto=(id,d)=>ccCob(id).some(c=>d>=c.de&&d<=c.ate);
function ccResumo(ids,de,ate){
  const rs=(GD.canc||[]).filter(r=>ids.includes(r.loja_id)&&r.data>=de&&r.data<=ate);
  const tot=rs.filter(r=>r.status==='CANCELADO'), par=rs.filter(r=>r.status!=='CANCELADO');
  const dias=poDias(de,ate), cob=ids.map(id=>dias.filter(d=>ccCoberto(id,d)).length), diasCob=sum(cob,x=>x), diasTot=dias.length*ids.length;
  // pedidos só nos dias que o relatório cobre (mesma base do numerador)
  const ifd=(S.db.ifood_diario||[]).filter(r=>!r.demo&&ids.includes(r.loja_id)&&r.data>=de&&r.data<=ate&&ccCoberto(r.loja_id,r.data)&&r.pedidos!=null);
  const ped=ifd.length?sum(ifd,r=>+r.pedidos||0):null;
  return {rs,tot,par,ped,taxa:ped?tot.length/ped*100:null,valor:rs.some(r=>r.valor_cancelado!=null)?sum(rs,r=>+r.valor_cancelado||0):null,
    valTot:tot.some(r=>r.valor_cancelado!=null)?sum(tot,r=>+r.valor_cancelado||0):null,sup:rs.filter(r=>r.impactou_super).length,diasCob,diasTot};
}
function ccPrep(id,de,ate){const rs=(S.db.ifood_diario||[]).filter(r=>!r.demo&&r.loja_id===id&&r.data>=de&&r.data<=ate&&r.preparo_min!=null&&r.preparo_config_min!=null);
  if(!rs.length) return null; const w=r=>+r.pedidos||1, W=sum(rs,w); return {real:sum(rs,r=>r.preparo_min*w(r))/W,inf:sum(rs,r=>r.preparo_config_min*w(r))/W,dias:rs.length}}

function gdCanc(ids){
  if(!(GD.canc||[]).length) return gdVazio(`Ainda não há relatório de cancelamentos importado. ${P.gestor?'No Portal do Parceiro iFood: Relatórios › Cancelamentos › Personalizado, uma loja por vez.':''}`);
  const J=ccJanela(), A=ccResumo(ids,J.de,J.ate), B=ccResumo(ids,J.pde,J.pate);
  const cobMax=(GD.cancCob||[]).filter(c=>ids.includes(c.loja_id)).map(c=>c.ate).sort().at(-1), cobMin=(GD.cancCob||[]).filter(c=>ids.includes(c.loja_id)).map(c=>c.de).sort()[0];
  const onde=ids.length>1?(ids.length===poLojas().length?'todas as lojas':ids.length+' lojas'):lojaNome(ids[0]);
  const saud=A.taxa!=null&&A.taxa<1.5, varT=A.taxa!=null&&B.taxa?((A.taxa/B.taxa)-1)*100:null;
  // quem pediu (como o iFood registra)
  const org={}; A.rs.forEach(r=>{const k=CC_ORIG[r.origem]||'Outros'; org[k]=(org[k]||0)+1}); const nO=A.rs.length||1;
  const orgOrd=['Cliente','Logística','Loja','iFood','Outros'].filter(k=>org[k]);
  // o que a loja controla (pelo motivo)
  const gr={}; A.rs.forEach(r=>{const g=ccGrupo(r.motivo); gr[g]=(gr[g]||0)+1}); const ctl=sum(CC_LOJA_CONTROLA,g=>gr[g]||0);
  // motivos
  const mot=new Map(); A.rs.forEach(r=>{const k=r.motivo||'—', o=mot.get(k)||{n:0,t:0,v:0,g:ccGrupo(k)}; o.n++; if(r.status==='CANCELADO') o.t++; o.v+=+r.valor_cancelado||0; mot.set(k,o)});
  const motOrd=[...mot.entries()].sort((a,b)=>b[1].n-a[1].n), mx=motOrd.length?motOrd[0][1].n:1;
  // onde e quando
  const fx=['10:00-12:00','12:00-14:00','14:00-16:00','16:00-18:00','18:00-20:00','20:00-22:00','22:00-00:00'];
  const fxs=[...new Set(A.rs.map(r=>r.faixa).filter(Boolean))].sort((a,b)=>(fx.indexOf(a)+1||99)-(fx.indexOf(b)+1||99));
  const porLoja=ids.map(id=>({id,n:A.rs.filter(r=>r.loja_id===id).length,t:A.tot.filter(r=>r.loja_id===id).length,ped:ccResumo([id],J.de,J.ate).ped})).sort((a,b)=>b.n-a.n);
  const hm=Math.max(1,...porLoja.flatMap(l=>fxs.map(f=>A.rs.filter(r=>r.loja_id===l.id&&r.faixa===f).length)));
  const top2=porLoja.slice(0,2), top2n=sum(top2,l=>l.n), conc=ids.length>2&&A.rs.length&&top2n/A.rs.length>.5;
  const faixaTop=fxs.map(f=>[f,A.rs.filter(r=>r.faixa===f).length]).sort((a,b)=>b[1]-a[1])[0];
  // atraso x preparo
  const atr=A.rs.filter(r=>ccGrupo(r.motivo)==='tempo');
  const prep=ids.map(id=>({id,p:ccPrep(id,J.de,J.ate),a:atr.filter(r=>r.loja_id===id).length})).filter(x=>x.p||x.a);
  // plano: até 3, começando pelo que a loja controla
  const plano=[]; const nG=g=>gr[g]||0, nRev=A.rs.filter(r=>/REVIRADO|VIOLADO/.test(r.motivo||'')).length;
  const lentas=prep.filter(x=>x.p&&x.p.real>x.p.inf+1).sort((a,b)=>(b.p.real-b.p.inf)-(a.p.real-a.p.inf));
  const cand=[];
  if(nG('cozinha')-nRev>0) cand.push({k:'cozinha',n:nG('cozinha')-nRev,t:'Conferir o pedido antes de sair',ev:`${nG('cozinha')-nRev} cancelamentos por item faltando, trocado ou com problema de qualidade`});
  if(nG('tempo')>0) cand.push({k:'tempo',n:nG('tempo'),t:'Alinhar o tempo de preparo ao real',ev:`${nG('tempo')} cancelamentos por atraso${lentas.length?` · preparo real acima do informado em ${lentas.map(x=>lojaNome(x.id)).join(' e ')}`:''}`});
  if(nRev>0) cand.push({k:'lacre',n:nRev,t:'Lacrar a embalagem',ev:`${nRev} pedidos registrados como revirados ou violados`});
  if(nG('gestao')>0) cand.push({k:'gestao',n:nG('gestao'),t:'Rever ocorrências de gestão',ev:`${nG('gestao')} cancelamentos por sistema, horário, duplicidade ou dificuldade interna`});
  cand.sort((a,b)=>b.n-a.n).slice(0,saud?1:3).forEach(c=>plano.push(c)); GD._ccPlano=plano;
  const kpiN=(v,d=0)=>v==null?'—':d?nf1.format(v):nf0.format(v);
  const pill=A.taxa==null?'<span class="sr-pill neu">sem pedidos na base</span>':saud?'<span class="sr-pill ok">Saudável · abaixo de 1,5%</span>':A.taxa<3?'<span class="sr-pill warn">Atenção · entre 1,5% e 3%</span>':'<span class="sr-pill bad">Alto · acima de 3%</span>';
  const meses=[...new Set((GD.canc||[]).filter(r=>ids.includes(r.loja_id)).map(r=>r.data.slice(0,7)))].sort();
  GD._ccMeses=meses.map(m=>{const de=m+'-01', ate=fimMes(m)<isoHoje()?fimMes(m):addDia(isoHoje(),-1), R=ccResumo(ids,de,ate); return {m,R}});
  return `<div class="sr-hero cc-hero">
      <div class="sr-hero-l"><span class="sr-ic lg cc"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg></span>
        <div><div class="gd-eyebrow">Cancelamentos · ${esc(gdJt(GD.jan))} · ${esc(onde)}</div>
          <h2>${nf0.format(A.tot.length)} pedidos cancelados <small>${A.taxa!=null?nf2.format(A.taxa)+'% dos pedidos':''}</small></h2>
          <div class="sr-pills">${pill}${varT!=null?`<span class="sr-pill ${varT>30?'bad':varT>0?'warn':'ok'}">${varT>0?'+':''}${nf0.format(varT)}% vs ${J.n} dias anteriores</span>`:''}<span class="sr-pill neu">${nf0.format(A.par.length)} cancelamentos parciais</span></div></div></div>
      <div class="sr-facts"><div><small>Deixou de entrar</small><b>${A.valor!=null?brl(A.valor):'—'}</b><span>${A.valor!=null?`${A.valTot!=null?brl(A.valTot)+' em pedidos inteiros':''}`:'o relatório não trouxe valor'}</span></div>
        <div><small>Impactou o Super</small><b>${nf0.format(A.sup)}</b><span>como o iFood marcou</span></div>
        <div><small>Base</small><b>${A.ped!=null?nf0.format(A.ped):'—'} pedidos</b><span>${A.diasCob<A.diasTot?`${A.diasCob} de ${A.diasTot} loja-dias com relatório`:'todos os dias com relatório'}</span></div></div></div>
    ${saud?`<div class="cc-ok">✓ A taxa está saudável (${nf2.format(A.taxa)}%, abaixo de 1,5%). Vale manter a rotina; abaixo, uma única ação para o motivo que mais aparece.</div>`:''}
    <div class="sr-grid"><div class="sr-main cc-main">
      <div class="sr-card"><div class="sr-h"><div class="sr-ht"><b>De quem é</b><span>Quem pediu o cancelamento, como o iFood registra · ${nf0.format(A.rs.length)} casos (inteiros e parciais)</span></div></div>
        <div class="cc-stack">${orgOrd.map(k=>`<i style="width:${org[k]/nO*100}%" class="o-${k.normalize('NFD').replace(/[^a-z]/gi,'').toLowerCase()}" title="${k}: ${org[k]}"></i>`).join('')}</div>
        <div class="cc-leg">${orgOrd.map(k=>`<span><em class="o-${k.normalize('NFD').replace(/[^a-z]/gi,'').toLowerCase()}"></em>${k} <b>${nf0.format(org[k]/nO*100)}%</b> <small>${org[k]}</small></span>`).join('')}</div>
        <div class="cc-sep"></div>
        <div class="sr-ht"><b>O que a loja controla</b><span>Leitura do motivo: mesmo pedidos cancelados pelo cliente podem ter causa na loja (item faltando, atraso)</span></div>
        <div class="cc-big">${A.rs.length?nf0.format(ctl/A.rs.length*100)+'%':'—'}<small>${nf0.format(ctl)} de ${nf0.format(A.rs.length)} casos têm motivo que a loja consegue mudar</small></div>
        <div class="cc-stack">${CC_GRUPO.map(([g,n])=>gr[g]?`<i style="width:${gr[g]/nO*100}%;background:${CC_COR[g]}" title="${n}: ${gr[g]}"></i>`:'').join('')}</div>
        <div class="cc-leg">${CC_GRUPO.filter(([g])=>gr[g]).map(([g,n])=>`<span><em style="background:${CC_COR[g]}"></em>${n} <b>${gr[g]}</b></span>`).join('')}</div></div>
      <div class="sr-card"><div class="sr-h"><div class="sr-ht"><b>Motivos</b><span>Como o iFood registra · inteiros e parciais</span></div></div>
        ${motOrd.length?`<div class="cc-top"><small>Motivo nº 1</small><b>${esc(ccMot(motOrd[0][0]))}</b><span>${nf0.format(motOrd[0][1].n)} casos · ${nf0.format(motOrd[0][1].n/A.rs.length*100)}% do total${motOrd[0][1].v?` · ${brl(motOrd[0][1].v)}`:''}</span></div>`:''}
        <div class="cc-mot">${motOrd.slice(0,8).map(([m,o])=>`<div class="cc-mr"><div class="cc-ml"><span>${esc(ccMot(m))}</span><small>${CC_GRUPO.find(g=>g[0]===o.g)[1]}${o.t<o.n?` · ${o.n-o.t} parciais`:''}</small></div><div class="cc-mb"><i style="width:${o.n/mx*100}%;background:${CC_COR[o.g]}"></i></div><b>${o.n}</b></div>`).join('')||'<div class="empty">Sem cancelamentos no período.</div>'}</div></div>
      <div class="sr-card cc-wide"><div class="sr-h"><div class="sr-ht"><b>Onde e quando</b><span>${conc?`${esc(lojaNome(top2[0].id))} e ${esc(lojaNome(top2[1].id))} somam ${nf0.format(top2n/A.rs.length*100)}% dos casos`:'Casos por loja e faixa de 2 horas'}${faixaTop&&faixaTop[1]?` · pico entre ${faixaTop[0].replace('-',' e ')}`:''}</span></div></div>
        <div class="tbl-wrap"><table class="sr-t cc-hm"><thead><tr><th>Loja</th>${fxs.map(f=>`<th>${f.slice(0,2)}h–${f.slice(6,8)}h</th>`).join('')}<th>Taxa</th></tr></thead><tbody>${porLoja.map(l=>`<tr><td class="sr-k"><b>${esc(lojaNome(l.id))}</b><small>${l.n} casos · ${l.t} inteiros</small></td>${fxs.map(f=>{const n=A.rs.filter(r=>r.loja_id===l.id&&r.faixa===f).length;return `<td><span class="cc-cell" style="background:rgba(255,92,104,${n?0.12+0.7*n/hm:0.03})">${n||''}</span></td>`}).join('')}<td>${l.ped?`<b>${nf2.format(l.t/l.ped*100)}%</b>`:'—'}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="sr-card"><div class="sr-h"><div class="sr-ht"><b>Atraso × preparo</b><span>Cancelamentos por atraso e o preparo real comparado com o informado no iFood (média do período)</span></div></div>
        ${prep.length?`<table class="sr-t"><thead><tr><th>Loja</th><th>Por atraso</th><th>Preparo real</th><th>Informado</th><th>Diferença</th></tr></thead><tbody>${prep.sort((a,b)=>b.a-a.a).map(x=>{const d=x.p?x.p.real-x.p.inf:null;return `<tr><td class="sr-k"><b>${esc(lojaNome(x.id))}</b></td><td><div class="sr-n">${x.a}</div></td><td>${x.p?nf1.format(x.p.real)+' min':'—'}</td><td>${x.p?nf1.format(x.p.inf)+' min':'—'}</td><td>${d==null?'—':`<span class="sr-chip ${d>1?'bad':d>0.05?'warn':'ok'}">${d>0.05?'+':''}${nf1.format(d)} min</span>`}</td></tr>`}).join('')}</tbody></table>
        <p class="small muted" style="margin-top:8px">Atraso de cozinha costuma aparecer como "cliente desistiu" ou como problema de entrega. Onde o preparo real passa do informado, o pedido já sai atrasado.</p>`:'<div class="empty">Sem dado de preparo no período.</div>'}</div>
      <div class="sr-card cc-wide"><div class="sr-h"><div class="sr-ht"><b>Mês a mês</b><span>Cancelamentos inteiros e parciais e a taxa sobre os pedidos · relatório desde ${cobMin?fmtD(cobMin):'—'} até ${cobMax?fmtD(cobMax):'—'}</span></div></div>
        <div class="chart" style="height:240px"><canvas id="cCcMes"></canvas></div></div>
    </div>
    <aside class="sr-side">${plano.map((p,i)=>`<div class="sr-pc"><div class="sr-pc-h"><svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z"/></svg>Plano · ${i+1}</div>
        <b class="sr-pc-t">${p.t}</b><span class="sr-pc-s">${['cozinha','tempo','lacre','gestao'].includes(p.k)?'a loja controla':''}</span>
        <div class="sr-big">${p.n}<small>casos no período</small></div><div class="sr-pc-ev">${esc(p.ev)}.</div>
        <div class="sr-pc-pp"><b>O que fazer</b>${CC_PASSO[p.k]}<div class="sr-nt">Responsável: — · Prazo: —</div></div>
        ${P.gestor?`<button class="btn sm" data-ccplano="${i}">Criar plano de ação</button>`:''}</div>`).join('')||`<div class="sr-pc"><div class="sr-pc-h plain">Plano</div><b class="sr-pc-t">Nada a corrigir no período</b><span class="sr-pc-s">Nenhum cancelamento com motivo que a loja controla.</span></div>`}
      <div class="sr-pc"><div class="sr-pc-h plain">Últimos casos</div>${A.rs.slice().sort((a,b)=>b.data_hora.localeCompare(a.data_hora)).slice(0,6).map(r=>`<div class="cc-ult"><b>${esc(lojaNome(r.loja_id))}</b> · ${fmtD(r.data)} ${r.data_hora.slice(11,16)}<br><span>${esc(ccMot(r.motivo))}</span>${r.valor_cancelado!=null?` <em>${brl(+r.valor_cancelado)}</em>`:''}</div>`).join('')||'<div class="sr-nt">Sem casos.</div>'}
        <div class="sr-nt" style="margin-top:8px">Fonte: iFood › Relatórios › Cancelamentos</div></div></aside></div>`;
}
GD_AFTER.canc=(ids)=>{
  const M=GD._ccMeses||[]; if(M.length&&document.getElementById('cCcMes')){
    mk('cCcMes',{type:'bar',data:{labels:M.map(x=>mesTxt(x.m)),datasets:[
      {label:'Cancelados inteiros',data:M.map(x=>x.R.tot.length),backgroundColor:'#e5303f',borderRadius:4,stack:'a',maxBarThickness:42},
      {label:'Parciais',data:M.map(x=>x.R.par.length),backgroundColor:'rgba(242,179,61,.75)',borderRadius:4,stack:'a',maxBarThickness:42},
      {type:'line',label:'Taxa (% dos pedidos)',data:M.map(x=>x.R.taxa),yAxisID:'y2',borderColor:'#eedbca',backgroundColor:'#eedbca',borderWidth:2,pointRadius:3,tension:.3}]},
      options:{interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='y2'?` Taxa: ${c.parsed.y==null?'—':nf2.format(c.parsed.y)+'%'}`:` ${c.dataset.label}: ${c.parsed.y}`}}},
        scales:{y:{stacked:true,grid:{color:C.grid},border:{display:false}},y2:{position:'right',grid:{display:false},border:{display:false},ticks:{callback:v=>nf1.format(v)+'%'}},x:{...xG,stacked:true}}}});
  }
  $$('[data-ccplano]').forEach(b=>b.onclick=async()=>{const p=(GD._ccPlano||[])[+b.dataset.ccplano]; if(!p) return; b.disabled=true;
    const loja=ids.length===1?ids[0]:null;
    const r={loja_id:loja,escopo:loja?null:'Rede / gestão',origem:'ifood',secao:'Cancelamentos',prioridade:'Média',status:'Pendente',problema:`Cancelamentos iFood · ${p.t}: ${p.ev}`,acao:CC_PASSO[p.k],
      evidencia:`iFood › Relatórios › Cancelamentos · ${gdJt(GD.jan)} · lido no portal em ${fmtD(isoHoje())}`};
    if(await dbw(sb.from('planos_acao').insert(r),'Plano de ação criado em Planos de ação.')){await load(['planos_acao']);b.textContent='Plano criado ✓'} else b.disabled=false});
};
