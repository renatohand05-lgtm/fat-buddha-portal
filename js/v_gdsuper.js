/* =====================================================================
   GESTÃO DE DELIVERY › SUPER RESTAURANTE (programa Super do iFood)
   Fonte: Portal do Parceiro iFood › Análise › Super, lido com a sessão do usuário (tools/ifood-super.js), tabela ifood_super.
   Três coisas separadas, nunca misturadas:
   - 🏅 nível oficial: o que o iFood mostra hoje no app (ciclo fechado, avaliado no dia 10);
   - ⏳ próxima avaliação: parcial em andamento, pode mudar até o fechamento do mês;
   - 🎯 onde agir: até 3 prioridades, com a evidência e o próximo passo (responsável e prazo ficam em branco).
   O portal não cria nível nem nota: só repete o que o iFood mostra. O nível da loja é o menor dos 3 pilares (regra do iFood).
   ===================================================================== */
// Regra do programa como aparece na página Super do iFood (lida em 10/12/2026)
const SUPER_REGRA={lida:'2026-12-10',min:{pedidos:180,avaliacoes:40},
  niveis:[['Super','A partir de 4,7','Até 1%','Até 2,5%'],['4','4,6','1,01% a 3%','2,51% a 3%'],['3','4,3 a 4,5','3,01% a 6%','3,01% a 4,5%'],['2','3,9 a 4,2','6,01% a 9%','4,51% a 10%'],['1','Abaixo de 3,9','A partir de 9,01%','A partir de 10,01%']]};
const SUP_P=[['aval','Avaliações','média das avaliações'],['canc','Cancelamentos','por responsabilidade da loja'],['cham','Pedidos com chamados','erro no pedido de responsabilidade da loja']];
const supNv=t=>{if(t==null) return null; const s=String(t).trim(); if(/^super$/i.test(s)) return 5; const m=s.match(/\d/); return m?+m[0]:null};
const supNvTxt=n=>n==null?'não confirmado':n===5?'Super':'Nível '+n;
const supSt=n=>n==null?'neu':n===5?'ok':n===4?'warn':'bad';
const supMesAno=d=>{if(!d) return ''; const [a,m]=d.split('-'); return ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+m-1]+'/'+a.slice(2)};
const supCiclo=r=>r&&r.ciclo_ini?`${supMesAno(r.ciclo_ini)} a ${supMesAno(r.ciclo_fim)}`:'—';
// avaliação = dia 10 do mês seguinte ao fim do ciclo
const supAvalEm=r=>{if(!r||!r.ciclo_fim) return null; const d=new Date(r.ciclo_fim+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+10); return d.toISOString().slice(0,10)};
// margem até sair da faixa Super (só para ordenar as prioridades; não é nota do iFood)
const supMargem=(k,v)=>v==null?null:k==='aval'?(v-4.7)/0.3:k==='canc'?(1-v)/1:(2.5-v)/2.5;
const supLimite={aval:'mínimo 4,7',canc:'até 1%',cham:'até 2,5%'};
const SUP_PASSO={
  aval:'Ler as avaliações de 1 a 3 estrelas do mês (iFood › Avaliações e a Voz do cliente), atacar o tema que mais aparece e contestar as indevidas antes do fim do mês.',
  canc:'Revisar os cancelamentos do mês por responsabilidade da loja (item em falta, loja fechada, atraso no preparo) e pausar no iFood os itens sem estoque antes de faltar.',
  cham:'Conferir a montagem na expedição com checklist (itens, adicionais, bebidas, lacre) e revisar os chamados do mês para achar o erro que mais se repete.'};

function supUlt(id,tipo){return (GD.super||[]).filter(r=>r.loja_id===id&&r.tipo===tipo).sort((a,b)=>(b.ciclo_fim||'').localeCompare(a.ciclo_fim||'')||(b.atualizado||'').localeCompare(a.atualizado||'')||(b.capturado_em||'').localeCompare(a.capturado_em||''))[0]||null}
function supNivelLoja(r){if(!r) return null; const ns=SUP_P.map(([k])=>supNv(r[k+'_nivel'])); return ns.some(n=>n==null)?null:Math.min(...ns)}
function supCel(r,k,marg){
  if(!r) return '<span class="muted">—</span>';
  const n=supNv(r[k+'_nivel']), txt=r[k+'_txt']||(r[k]!=null?String(r[k]):null);
  if(txt==null) return '<span class="muted">sem dado</span>';
  let mg='';
  if(marg&&r[k]!=null){const v=+r[k]; mg=k==='aval'?(v<=4.7?'no limite do Super':`folga de ${nf1.format(v-4.7)} ponto`):`folga de ${nf2.format((k==='canc'?1:2.5)-v)} p.p.`; if(n!=null&&n<5) mg='fora da faixa Super'}
  return `${poCel(esc(txt),supSt(n))}<div class="small muted">${n==null?'nível não informado':supNvTxt(n)}${mg?' · '+mg:''}</div>`;
}
function supPrioridades(ids){
  const c=[];
  ids.forEach(id=>{const par=supUlt(id,'parcial'), of=supUlt(id,'oficial');
    SUP_P.forEach(([k,n])=>{
      const vp=par&&par[k]!=null?+par[k]:null, np=par?supNv(par[k+'_nivel']):null, no=of?supNv(of[k+'_nivel']):null;
      let m=supMargem(k,vp); if(m==null) return;
      if(np!=null&&np<5) m=-1+m; // já fora da faixa na parcial
      if(m>=0.5&&!(no!=null&&no<5)) return;
      if(no!=null&&no<5) m=Math.min(m,-0.5); // fora do Super no oficial (o cliente já não vê o selo): vem primeiro
      c.push({id,k,n,m,par,of,vp,np,no})})});
  return c.sort((a,b)=>a.m-b.m).slice(0,3);
}
function supApoio(id,k){ // dado do próprio portal (iFood dia a dia), rotulado como apoio
  if(typeof ifResumo!=='function') return '';
  const m=isoHoje().slice(0,7), rs=(S.db.ifood_diario||[]).filter(r=>!r.demo&&r.loja_id===id&&r.data.slice(0,7)===m&&r.data<isoHoje());
  if(!rs.length) return ''; const R=ifResumo(rs);
  if(k==='aval'&&R.nota!=null) return `Apoio do portal: nota iFood em ${supMesAno(m+'-01')} até ontem ${nf1.format(R.nota)} (${rs.length} dias).`;
  if(k==='canc'&&R.cancel!=null) return `Apoio do portal: cancelamentos em ${supMesAno(m+'-01')} até ontem ${nf2.format(R.cancel)}% de ${nf0.format(R.ped)} pedidos (todas as causas, não só as da loja).`;
  return '';
}
function supPlanoAberto(id,k){return (S.db.planos_acao||[]).find(a=>a.loja_id===id&&a.origem==='ifood'&&a.secao==='Super Restaurante'&&(a.problema||'').includes(SUP_P.find(x=>x[0]===k)[1])&&!['Concluído','Cancelado'].includes(a.status))}


/* ---------- matriz de critérios por loja (janela fechada × próxima avaliação parcial) ---------- */
// pedidos concluídos e avaliações recebidas: o iFood não mostra a contagem na página Super; vêm do iFood dia a dia do portal
function supContagem(id,ini,fim){
  if(!ini||!fim) return null; const ate=fim<isoHoje()?fim:addDia(isoHoje(),-1);
  const rs=(S.db.ifood_diario||[]).filter(r=>!r.demo&&r.loja_id===id&&r.data>=ini&&r.data<=ate);
  const dp=rs.filter(r=>r.pedidos!=null), da=rs.filter(r=>r.avaliacoes!=null);
  const tot=Math.round((new Date(ate+'T12:00')-new Date(ini+'T12:00'))/864e5)+1;
  return {ped:dp.length?sum(dp,r=>(+r.pedidos||0)-(+r.cancelados||0)):null,av:da.length?sum(da,r=>+r.avaliacoes||0):null,
    diasP:dp.length,diasA:da.length,tot,ini,ate,desde:rs.length?rs[0].data:null};
}
const SUP_CHIP={ok:['✓','Atende'],warn:['!','Atende, pouca margem'],bad:['✕','Fora da meta'],min:['◷','Mínimo não atingido'],minp:['◷','Mínimo ainda não atingido'],base:['◌','Base incompleta'],neu:['–','Sem dado']};
const supChip=(st,txt)=>{const c=SUP_CHIP[st]||SUP_CHIP.neu; return `<span class="sr-chip ${st}"><i>${c[0]}</i>${txt||c[1]}</span>`};
function supSitCrit(k,r){ // situação de um pilar do iFood
  if(!r||r[k]==null) return {st:'neu',v:null,txt:'—'};
  const v=+r[k], n=supNv(r[k+'_nivel']), txt=r[k+'_txt']||String(v);
  if(n!=null&&n<5) return {st:'bad',v,txt,n};
  const pouca=k==='aval'?v<=4.7:k==='canc'?v>=0.75:v>=2;
  return {st:pouca?'warn':'ok',v,txt,n};
}
function supSitMin(c,campo,min,emAndamento){
  if(!c||c[campo]==null) return {st:'neu',txt:'—'};
  const v=c[campo], dias=campo==='ped'?c.diasP:c.diasA, cheio=dias>=c.tot;
  const txt=nf0.format(v);
  if(v>=min) return {st:'ok',txt,v,nota:cheio?'':`${dias} de ${c.tot} dias com dado`};
  if(emAndamento) return {st:'minp',txt,v,nota:`faltam ${nf0.format(min-v)}`};
  if(!cheio) return {st:'base',txt,v,nota:`${dias} de ${c.tot} dias com dado`};
  return {st:'min',txt,v,nota:`faltam ${nf0.format(min-v)}`};
}
const supDM=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'—';
function supLojaCard(id){
  const of=supUlt(id,'oficial'), par=supUlt(id,'parcial'), n=supNivelLoja(of);
  const cF=of?supContagem(id,of.ciclo_ini,of.ciclo_fim):null, cP=par?supContagem(id,par.ciclo_ini,par.atualizado||par.ciclo_fim):null;
  const linhas=[
    ['Nota','meta ≥ 4,7',supSitCrit('aval',of),supSitCrit('aval',par)],
    ['Cancelamentos','meta ≤ 1%',supSitCrit('canc',of),supSitCrit('canc',par)],
    ['Chamados','meta ≤ 2,5%',supSitCrit('cham',of),supSitCrit('cham',par)],
    ['Pedidos concluídos','meta ≥ '+SUPER_REGRA.min.pedidos,supSitMin(cF,'ped',SUPER_REGRA.min.pedidos,false),supSitMin(cP,'ped',SUPER_REGRA.min.pedidos,true),true],
    ['Avaliações recebidas','meta ≥ '+SUPER_REGRA.min.avaliacoes,supSitMin(cF,'av',SUPER_REGRA.min.avaliacoes,false),supSitMin(cP,'av',SUPER_REGRA.min.avaliacoes,true),true]];
  const cel=s=>`<td class="sr-c ${s.st==='bad'||s.st==='min'?'out':''}"><div class="sr-n">${esc(s.txt)}</div>${supChip(s.st)}${s.nota?`<div class="sr-nt">${esc(s.nota)}</div>`:''}</td>`;
  const msg=of&&of.nivel_txt?of.nivel_txt.split(' | ').filter(s=>!/^(\d|Super|Seu nível Super|Previsão do próximo nível|Confira o nível|Esse será)/.test(s)).join(' '):'';
  const lv=n==null?'<span class="sr-lv neu">Não confirmado</span>':`<span class="sr-lv ${n===5?'ok':n===4?'warn':'bad'}">${n===5?'★ Super':'Nível '+n}</span>`;
  return `<div class="sr-card">
    <div class="sr-h"><span class="sr-ic"><svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z"/></svg></span>
      <div class="sr-ht"><b>Super Restaurante · ${esc(lojaNome(id))}</b><span>${of?`Nível oficial · ciclo ${supCiclo(of)} · avaliado em ${fmtD(supAvalEm(of))}`:'Sem leitura oficial do iFood: nível não confirmado'}</span></div>${lv}</div>
    <table class="sr-t"><thead><tr><th>Critério</th><th>Janela fechada<small>${of?supDM(of.ciclo_ini)+' a '+supDM(of.ciclo_fim):'—'}</small></th><th class="pr">Próxima · parcial<small>${par?supDM(par.ciclo_ini)+' a '+supDM(par.atualizado||par.ciclo_fim):'—'}</small></th></tr></thead>
      <tbody>${linhas.map(([nm,meta,a,b,calc])=>`<tr><td class="sr-k"><b>${nm}</b><small>${meta}${calc?' · <span title="O iFood não mostra essa contagem na página Super; vem do iFood dia a dia do portal (pedidos menos cancelados)">pelo portal</span>':''}</small></td>${cel(a)}${cel(b)}</tr>`).join('')}</tbody></table>
    ${msg?`<div class="sr-msg">“${esc(msg)}”<span> · mensagem do iFood</span></div>`:''}</div>`;
}
/* ---------- prioridade (card lateral) ---------- */
const SUP_TIT={aval:'Nota que sustenta o Super',canc:'Cancelamentos que afetam o Super',cham:'Chamados que afetam o Super'};
const SUP_ESC={aval:[4,5],canc:[0,3],cham:[0,5]}, SUP_META={aval:4.7,canc:1,cham:2.5};
function supPrioCard(p,i){
  const usaOf=p.no!=null&&p.no<5, r=usaOf?p.of:p.par, s=supSitCrit(p.k,r), [a,b]=SUP_ESC[p.k];
  const pos=v=>Math.max(0,Math.min(100,(v-a)/(b-a)*100)), outro=usaOf?p.par:p.of, so=supSitCrit(p.k,outro), ab=supPlanoAberto(p.id,p.k);
  return `<div class="sr-pc"><div class="sr-pc-h"><svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z"/></svg>Prioridade ${i+1}</div>
    <b class="sr-pc-t">${SUP_TIT[p.k]}</b><span class="sr-pc-s">${esc(lojaNome(p.id))} · ${usaOf?'nível atual · oficial':'próxima avaliação · parcial'}</span>
    <div class="sr-big">${esc(s.txt)}<small>${p.k==='aval'?'meta ≥ 4,7':supLimite[p.k].replace('até','meta ≤')}</small></div>
    <div class="sr-bar ${s.st}"><i style="width:${s.v!=null?pos(s.v):0}%"></i><em style="left:${pos(SUP_META[p.k])}%"></em></div>
    ${supChip(s.st)}
    <div class="sr-pc-ev">${usaOf?'Parcial':'Oficial'}: <b>${esc(so.txt)}</b> ${so.st!=='neu'?'· '+SUP_CHIP[so.st][1].toLowerCase():''}${supApoio(p.id,p.k)?`<br>${supApoio(p.id,p.k)}`:''}</div>
    <div class="sr-pc-pp"><b>Próximo passo</b>${SUP_PASSO[p.k]}<div class="sr-nt">Responsável: — · Prazo: —</div></div>
    ${P.gestor?(ab?`<div class="sr-nt">Plano de ação já aberto · ${esc(ab.status)}</div>`:`<button class="btn sm" data-supplano="${i}">Criar plano de ação</button>`):''}</div>`;
}

function gdSuper(ids){
  const lojas=ids.map(id=>({id,of:supUlt(id,'oficial'),par:supUlt(id,'parcial')}));
  if(!lojas.some(x=>x.of||x.par)) return gdVazio(`Ainda não há leitura do programa Super. ${P.gestor?'Rode o coletor <b>tools/ifood-super.js</b> na aba do Portal do Parceiro iFood (Análise › Super) e clique em <b>Enviar ao Portal Fat Buddha</b>.':'Peça para um gestor atualizar.'}`);
  const nOf=lojas.map(x=>supNivelLoja(x.of)), supers=nOf.filter(n=>n===5).length, conf=nOf.filter(n=>n!=null).length;
  const par0=lojas.map(x=>x.par).filter(Boolean).sort((a,b)=>(b.ciclo_fim||'').localeCompare(a.ciclo_fim||''))[0], of0=lojas.map(x=>x.of).filter(Boolean)[0];
  const prox=supAvalEm(par0), falta=prox?Math.round((new Date(prox+'T12:00')-new Date(isoHoje()+'T12:00'))/864e5):null;
  const lido=lojas.flatMap(x=>[x.of,x.par]).filter(Boolean).map(r=>r.capturado_em).sort().at(-1);
  const lidoTxt=lido?new Date(lido).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace(',',' às'):'—';
  const pr=supPrioridades(ids); GD._supPr=pr;
  return `<div class="sr-hero">
      <div class="sr-hero-l"><span class="sr-ic lg"><svg viewBox="0 0 24 24"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z"/></svg></span>
        <div><div class="gd-eyebrow">Programa Super do iFood</div><h2>${conf?`${supers} de ${ids.length} loja${ids.length>1?'s':''} com selo Super`:'Nível não confirmado'}</h2>
        <div class="sr-pills">${lojas.map((x,i)=>`<span class="sr-pill ${nOf[i]==null?'neu':nOf[i]===5?'ok':nOf[i]===4?'warn':'bad'}">${esc(lojaNome(x.id))} · ${nOf[i]==null?'não confirmado':nOf[i]===5?'Super':'Nível '+nOf[i]}</span>`).join('')}</div></div></div>
      <div class="sr-facts"><div><small>Próxima avaliação</small><b>${prox?fmtD(prox):'—'}</b><span>${falta!=null?`em ${falta} dia${falta===1?'':'s'} · ciclo ${supCiclo(par0)}`:''}</span></div>
        <div><small>Parcial do iFood</small><b>${par0&&par0.atualizado?fmtD(par0.atualizado):'—'}</b><span>em andamento, pode mudar</span></div>
        <div><small>Lido no iFood</small><b>${lidoTxt}</b><span>Análise › Super</span></div></div></div>
    <div class="sr-grid"><div class="sr-main">${ids.map(supLojaCard).join('')}
        <details class="sr-regra"><summary>Regra do programa · como aparece na página Super do iFood em ${fmtD(SUPER_REGRA.lida)}</summary>
          <p class="small muted">Avaliação no dia 10 de cada mês, com os 3 meses fechados anteriores. O nível da loja é o menor dos 3 pilares. Para participar: ${SUPER_REGRA.min.pedidos} pedidos e ${SUPER_REGRA.min.avaliacoes} avaliações nos 3 meses.</p>
          <table class="sr-t"><thead><tr><th>Nível</th><th>Avaliações</th><th>Cancelamentos</th><th>Pedidos com chamados</th></tr></thead><tbody>${SUPER_REGRA.niveis.map(r=>`<tr><td class="sr-k"><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table></details></div>
      <aside class="sr-side">${pr.length?pr.map(supPrioCard).join(''):`<div class="sr-pc"><div class="sr-pc-h">Prioridades</div><b class="sr-pc-t">Nenhum pilar perto do limite</b><span class="sr-pc-s">Na parcial, todas as lojas têm folga no Super.</span></div>`}
        <div class="sr-pc sr-dl"><div class="sr-pc-h plain">Sob pedido</div>
          <button class="sr-dlb" id="supRel"><span class="sr-fi html">HTML</span><div><b>Relatório</b><small>Onde agir agora</small></div></button>
          <button class="sr-dlb" id="supXls"><span class="sr-fi xls">XLSX</span><div><b>Planilha Excel</b><small>Critérios e plano de ação</small></div></button>
          <div class="sr-nt">Números do iFood lidos em ${lidoTxt}</div></div></aside></div>`;
}
GD_AFTER.super=(ids)=>{
  $$('[data-supplano]').forEach(b=>b.onclick=async()=>{const p=GD._supPr[+b.dataset.supplano]; if(!p) return; b.disabled=true;
    const r={loja_id:p.id,origem:'ifood',secao:'Super Restaurante',prioridade:p.m<0.1?'Alta':'Média',status:'Pendente',
      problema:`Super iFood · ${p.n}: ${p.par&&p.par[p.k+'_txt']||'—'} na parcial ${supCiclo(p.par)} (${supLimite[p.k]})`,acao:SUP_PASSO[p.k],
      evidencia:`Portal do Parceiro iFood › Super, lido em ${fmtD(isoHoje())}. Oficial ${supCiclo(p.of)}: ${p.of&&p.of[p.k+'_txt']||'—'}.`};
    if(await dbw(sb.from('planos_acao').insert(r),'Plano de ação criado em Planos de ação.')){await load(['planos_acao']);renderGD()} else b.disabled=false});
  const rb=$('#supRel'); if(rb) rb.onclick=()=>supRelatorio(ids);
  const xb=$('#supXls'); if(xb) xb.onclick=()=>supExcel(ids);
};
function supBaixar(nome,blob){const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
// linhas comuns ao relatório e à planilha
function supLinhas(ids){
  return ids.flatMap(id=>{const of=supUlt(id,'oficial'), par=supUlt(id,'parcial');
    const cF=of?supContagem(id,of.ciclo_ini,of.ciclo_fim):null, cP=par?supContagem(id,par.ciclo_ini,par.atualizado||par.ciclo_fim):null;
    return [['Nota','≥ 4,7',supSitCrit('aval',of),supSitCrit('aval',par),'iFood'],['Cancelamentos','≤ 1%',supSitCrit('canc',of),supSitCrit('canc',par),'iFood'],['Chamados','≤ 2,5%',supSitCrit('cham',of),supSitCrit('cham',par),'iFood'],
      ['Pedidos concluídos','≥ '+SUPER_REGRA.min.pedidos,supSitMin(cF,'ped',SUPER_REGRA.min.pedidos,false),supSitMin(cP,'ped',SUPER_REGRA.min.pedidos,true),'portal'],
      ['Avaliações recebidas','≥ '+SUPER_REGRA.min.avaliacoes,supSitMin(cF,'av',SUPER_REGRA.min.avaliacoes,false),supSitMin(cP,'av',SUPER_REGRA.min.avaliacoes,true),'portal']].map(l=>({id,of,par,l}))});
}
async function supExcel(ids){
  if(!window.XLSX){await new Promise((ok,er)=>{const s=document.createElement('script'); s.src='vendor/xlsx.mini.min.js'; s.onload=ok; s.onerror=()=>er(new Error('não carregou o gerador de planilha')); document.head.appendChild(s)}).catch(e=>toast(e.message))}
  if(!window.XLSX) return;
  const crit=[['Loja','Nível oficial','Critério','Meta','Janela fechada','Situação (fechada)','Próxima · parcial','Situação (parcial)','Fonte']].concat(
    supLinhas(ids).map(({id,of,par,l})=>[lojaNome(id),supNvTxt(supNivelLoja(of)),l[0],l[1],l[2].txt,SUP_CHIP[l[2].st][1],l[3].txt,SUP_CHIP[l[3].st][1],l[4]==='iFood'?'Portal do Parceiro iFood › Super':'Portal Fat Buddha (iFood dia a dia)']));
  const pr=supPrioridades(ids), plano=[['Prioridade','Loja','Critério','Oficial','Parcial','Meta','Próximo passo','Responsável','Prazo']].concat(
    pr.map((p,i)=>[i+1,lojaNome(p.id),p.n,p.of&&p.of[p.k+'_txt']||'—',p.par&&p.par[p.k+'_txt']||'—',supLimite[p.k],SUP_PASSO[p.k],'','']));
  const wb=XLSX.utils.book_new(), w1=XLSX.utils.aoa_to_sheet(crit), w2=XLSX.utils.aoa_to_sheet(plano);
  w1['!cols']=[18,14,22,10,16,24,16,26,34].map(w=>({wch:w})); w2['!cols']=[10,16,16,10,10,12,70,18,12].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb,w2,'Plano de ação'); XLSX.utils.book_append_sheet(wb,w1,'Critérios');
  supBaixar(`super-restaurante-fat-buddha-${isoHoje()}.xlsx`,new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
}
// relatório para levar à reunião: HTML único, mesmo desenho dos cards (fundo claro, para imprimir)
function supRelatorio(ids){
  const pr=supPrioridades(ids), L=supLinhas(ids), lojas=ids.map(id=>({id,of:supUlt(id,'oficial'),par:supUlt(id,'parcial')}));
  const ch=s=>`<span class="c ${s.st}">${SUP_CHIP[s.st][0]} ${SUP_CHIP[s.st][1]}</span>`;
  const card=x=>{const n=supNivelLoja(x.of), ls=L.filter(r=>r.id===x.id);
    return `<div class="card"><div class="h"><span class="ic">★</span><div><b>Super Restaurante · ${esc(lojaNome(x.id))}</b><small>${x.of?`Nível oficial · ciclo ${supCiclo(x.of)} · avaliado em ${fmtD(supAvalEm(x.of))}`:'nível não confirmado'}</small></div><span class="lv ${n===5?'ok':n==null?'neu':n===4?'warn':'bad'}">${supNvTxt(n)}</span></div>
      <table><tr><th>Critério</th><th>Janela fechada<small>${x.of?supDM(x.of.ciclo_ini)+' a '+supDM(x.of.ciclo_fim):''}</small></th><th class="pr">Próxima · parcial<small>${x.par?supDM(x.par.ciclo_ini)+' a '+supDM(x.par.atualizado):''}</small></th></tr>
      ${ls.map(({l})=>`<tr><td><b>${l[0]}</b><small>meta ${l[1]}${l[4]==='portal'?' · pelo portal':''}</small></td>${[l[2],l[3]].map(s=>`<td class="${s.st==='bad'||s.st==='min'?'out':''}"><div class="n">${esc(s.txt)}</div>${ch(s)}</td>`).join('')}</tr>`).join('')}</table></div>`};
  const h=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Super Restaurante · Fat Buddha · ${fmtD(isoHoje())}</title><style>
  *{box-sizing:border-box}body{font:14px/1.45 Inter,system-ui,sans-serif;color:#1d1a1f;background:#f3effa;margin:0;padding:32px}main{max-width:1080px;margin:auto}
  h1{font-size:26px;margin:0}.sub{color:#6b6475;margin:4px 0 24px}.grid{display:grid;grid-template-columns:1fr 300px;gap:18px;align-items:start}
  .card{background:#fff;border-radius:18px;padding:20px 22px;box-shadow:0 6px 24px rgba(60,40,90,.08);margin-bottom:18px}
  .h{display:flex;align-items:center;gap:12px;margin-bottom:12px}.h b{display:block;font-size:17px}.h small{color:#7a7384}.ic{width:36px;height:36px;border-radius:50%;background:#e5303f;color:#fff;display:grid;place-items:center;font-size:17px;flex:none}
  .lv{margin-left:auto;padding:4px 12px;border-radius:999px;font-weight:700;font-size:12px}.lv.ok{background:#e3f6ec;color:#1b7a4a}.lv.warn{background:#fdf1d8;color:#9a6a00}.lv.bad{background:#fde4e6;color:#c4202f}.lv.neu{background:#eee;color:#666}
  table{width:100%;border-collapse:separate;border-spacing:0 2px}th{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#6b6475;text-align:left;padding:8px 10px;border-bottom:1px solid #eee}th small{display:block;text-transform:none;letter-spacing:0;font-weight:500}th.pr{color:#e5303f}
  td{padding:10px;border-bottom:1px solid #f2eef5;vertical-align:top}td small{display:block;color:#8a8392;font-size:12px}td.out{outline:1.5px solid #e5303f;outline-offset:-3px;border-radius:12px}.n{font-size:22px;font-weight:750;margin-bottom:4px}
  .c{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:3px 9px;border-radius:999px}.c.ok{background:#e3f6ec;color:#1b7a4a}.c.warn{background:#fdf1d8;color:#9a6a00}.c.bad,.c.min{background:#fde4e6;color:#c4202f}.c.minp,.c.base,.c.neu{background:#eeecf1;color:#5e5868}
  .p .t{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#e5303f;font-weight:700}.p b.tt{display:block;font-size:18px;margin:6px 0 2px}.p .big{font-size:34px;font-weight:800;margin:10px 0 6px}.p .big small{font-size:13px;color:#7a7384;font-weight:500;margin-left:6px}
  .bar{position:relative;height:8px;border-radius:9px;background:#f0ecf3;margin:6px 0 10px}.bar i{position:absolute;left:0;top:0;bottom:0;border-radius:9px;background:#1b7a4a}.bar.bad i{background:#e5303f}.bar.warn i{background:#e0a100}.bar em{position:absolute;top:-4px;bottom:-4px;width:2px;background:#1d1a1f}
  .pp{font-size:13px;margin-top:10px}.m{color:#7a7384;font-size:12px}@media(max-width:860px){.grid{grid-template-columns:1fr}}@media print{body{background:#fff;padding:0}.card{box-shadow:none;border:1px solid #eee;break-inside:avoid}}</style></head><body><main>
  <h1>Super Restaurante · Fat Buddha</h1><div class="sub">Fonte: Portal do Parceiro iFood › Análise › Super · gerado em ${new Date().toLocaleString('pt-BR')} · janela fechada = nível que o cliente vê hoje; parcial = próxima avaliação, ainda em andamento.</div>
  <div class="grid"><div>${lojas.map(card).join('')}</div><div>${pr.map((p,i)=>{const usaOf=p.no!=null&&p.no<5, s=supSitCrit(p.k,usaOf?p.of:p.par), [a,b]=SUP_ESC[p.k], pos=v=>Math.max(0,Math.min(100,(v-a)/(b-a)*100));
    return `<div class="card p"><div class="t">★ Prioridade ${i+1}</div><b class="tt">${SUP_TIT[p.k]}</b><div class="m">${esc(lojaNome(p.id))} · ${usaOf?'nível atual · oficial':'próxima avaliação · parcial'}</div>
    <div class="big">${esc(s.txt)}<small>${p.k==='aval'?'meta ≥ 4,7':supLimite[p.k].replace('até','meta ≤')}</small></div><div class="bar ${s.st}"><i style="width:${s.v!=null?pos(s.v):0}%"></i><em style="left:${pos(SUP_META[p.k])}%"></em></div>${ch(s)}
    <div class="pp"><b>Próximo passo:</b> ${SUP_PASSO[p.k]}</div><div class="m" style="margin-top:8px">Responsável: ____________ · Prazo: ____________</div></div>`}).join('')||'<div class="card">Nenhum pilar perto do limite na parcial.</div>'}</div></div></main></body></html>`;
  supBaixar(`super-restaurante-fat-buddha-${isoHoje()}.html`,new Blob([h],{type:'text/html'}));
}
