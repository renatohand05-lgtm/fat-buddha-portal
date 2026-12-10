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

function gdSuper(ids){
  const lojas=ids.map(id=>({id,of:supUlt(id,'oficial'),par:supUlt(id,'parcial')}));
  if(!lojas.some(x=>x.of||x.par)) return gdVazio(`Ainda não há leitura do programa Super. ${P.gestor?'Rode o coletor <b>tools/ifood-super.js</b> na aba do Portal do Parceiro iFood (Análise › Super) e clique em <b>Enviar ao Portal Fat Buddha</b>.':'Peça para um gestor atualizar.'}`);
  const nOf=lojas.map(x=>supNivelLoja(x.of)), supers=nOf.filter(n=>n===5).length, conf=nOf.filter(n=>n!=null).length;
  const par0=lojas.map(x=>x.par).filter(Boolean).sort((a,b)=>(b.ciclo_fim||'').localeCompare(a.ciclo_fim||''))[0], of0=lojas.map(x=>x.of).filter(Boolean)[0];
  const prox=supAvalEm(par0), falta=prox?Math.round((new Date(prox+'T12:00')-new Date(isoHoje()+'T12:00'))/864e5):null;
  const lido=lojas.flatMap(x=>[x.of,x.par]).filter(Boolean).map(r=>r.capturado_em).sort().at(-1);
  const lidoTxt=lido?new Date(lido).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
  const pr=supPrioridades(ids);
  const tab=(tipo)=>`<table class="po-tbl"><thead><tr><th class="po-fix">Loja</th><th>Nível</th>${SUP_P.map(([,n,d])=>`<th class="num">${n}<div class="po-th2">${d}</div></th>`).join('')}<th>Ciclo</th><th>Mensagem do iFood</th></tr></thead><tbody>${lojas.map(x=>{const r=x[tipo==='oficial'?'of':'par'], n=supNivelLoja(r), msg=r&&r.nivel_txt?r.nivel_txt.split(' | ').filter(s=>!/^(\d|Super|Seu nível Super|Previsão do próximo nível|Confira o nível|Esse será)/.test(s)).join(' '):'';
      return `<tr><td class="po-fix"><b>${esc(lojaNome(x.id))}</b></td><td>${r?poCel(supNvTxt(n),supSt(n)):'<span class="muted">não confirmado</span>'}</td>${SUP_P.map(([k])=>`<td class="num">${supCel(r,k,tipo==='parcial')}</td>`).join('')}
        <td class="small">${r?`${supCiclo(r)}<div class="muted">${tipo==='oficial'?'avaliado em '+fmtD(supAvalEm(r)):'parcial até '+(r.atualizado?fmtD(r.atualizado):'—')}</div>`:'—'}</td><td class="small muted">${esc(msg)||'—'}</td></tr>`}).join('')}</tbody></table>`;
  const prHtml=pr.length?pr.map((p,i)=>{const ab=supPlanoAberto(p.id,p.k), vtxt=p.par&&p.par[p.k+'_txt'], otxt=p.of&&p.of[p.k+'_txt'];
      const ev=`Parcial ${p.par?supCiclo(p.par):''}: ${esc(vtxt||'—')} (${supLimite[p.k]})${p.np!=null&&p.np<5?' · fora da faixa Super':''}. Oficial ${p.of?supCiclo(p.of):''}: ${esc(otxt||'—')}${p.no!=null?' · '+supNvTxt(p.no):''}.`;
      return `<div class="card gd-op"><div class="gd-op-h"><b>${i+1}. ${esc(lojaNome(p.id))} · ${p.n}</b>${p.np!=null&&p.np<5||p.no!=null&&p.no<5?'<span class="tag" style="background:rgba(229,48,63,.18)">fora do Super</span>':'<span class="tag">perto do limite</span>'}</div>
        <div class="small" style="margin:6px 0">${ev}</div>${supApoio(p.id,p.k)?`<div class="small muted">${supApoio(p.id,p.k)}</div>`:''}
        <div class="small" style="margin-top:6px"><b>Próximo passo:</b> ${SUP_PASSO[p.k]}</div>
        <div class="small muted" style="margin-top:4px">Responsável: — · Prazo: —</div>
        ${P.gestor?`<div style="margin-top:8px">${ab?`<span class="small muted">Plano de ação já aberto (${esc(ab.status)})</span>`:`<button class="btn sm" data-supplano="${i}">Criar plano de ação</button>`}</div>`:''}</div>`}).join(''):'<div class="card"><div class="empty">Nenhum pilar perto do limite do Super na parcial. Manter a rotina.</div></div>';
  GD._supPr=pr;
  return `<div class="card gd-hero"><div><div class="gd-eyebrow">Programa Super do iFood</div><h2>${conf?`${supers} de ${ids.length} loja${ids.length>1?'s':''} Super hoje`:'Nível não confirmado'}</h2>
      <p>Fonte: Portal do Parceiro iFood › Análise › Super · lido em ${lidoTxt}. O iFood avalia no dia 10 de cada mês os 3 meses fechados anteriores; o nível da loja é o menor dos 3 pilares. Mínimo para participar: ${SUPER_REGRA.min.pedidos} pedidos e ${SUPER_REGRA.min.avaliacoes} avaliações nos 3 meses.</p></div>
      <div class="gd-top-r"><button class="btn sm" id="supRel">Baixar relatório</button></div></div>
    <div class="grid g4 mt">${kpi('Lojas Super hoje',conf?supers:null,'int',conf?`oficial · ciclo ${supCiclo(of0)}`:'sem leitura oficial')}${kpi('Fora do Super hoje',conf?conf-supers:null,'int',lojas.filter((x,i)=>nOf[i]!=null&&nOf[i]<5).map(x=>lojaNome(x.id)).join(', ')||'nenhuma')}${kpi('Próxima avaliação',falta,'int',prox?`dias · ${fmtD(prox)} · ciclo ${supCiclo(par0)}`:'')}${kpi('Prioridades',pr.length,'int','pilares perto do limite ou fora do Super')}</div>
    <div class="card mt"><h3>🏅 Nível atual (oficial) <small>o que o cliente vê hoje no app · ciclo ${supCiclo(of0)} · avaliado em ${of0?fmtD(supAvalEm(of0)):'—'}</small></h3><div class="tbl-wrap">${tab('oficial')}</div>
      <p class="small muted" style="margin-top:8px">Nível e pilares exatamente como o iFood mostra na página Super de cada loja. Bater a meta num pilar não dá o selo: vale o menor dos 3.</p></div>
    <div class="card mt"><h3>⏳ Próxima avaliação (parcial) <small>ciclo ${supCiclo(par0)} · em andamento · atualizada pelo iFood em ${par0&&par0.atualizado?fmtD(par0.atualizado):'—'} · avaliação em ${prox?fmtD(prox):'—'}</small></h3><div class="tbl-wrap">${tab('parcial')}</div>
      <p class="small muted" style="margin-top:8px">A parcial ainda não fechou e pode mudar até o último dia do mês. Mostra como cada loja ficaria se os indicadores continuassem iguais.</p></div>
    <h3 class="mt" style="margin-left:4px">🎯 Onde agir <small class="muted">até 3 prioridades, pelo pilar mais perto de sair da faixa Super</small></h3><div class="gd-al">${prHtml}</div>
    <div class="card mt"><h3>Regra do programa <small>como aparece na página Super do iFood em ${fmtD(SUPER_REGRA.lida)}</small></h3><table class="po-tbl"><thead><tr><th>Nível</th><th class="num">Avaliações</th><th class="num">Cancelamentos</th><th class="num">Pedidos com chamados</th></tr></thead><tbody>${SUPER_REGRA.niveis.map(r=>`<tr><td><b>${r[0]}</b></td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td></tr>`).join('')}</tbody></table></div>`;
}
GD_AFTER.super=(ids)=>{
  $$('[data-supplano]').forEach(b=>b.onclick=async()=>{const p=GD._supPr[+b.dataset.supplano]; if(!p) return; b.disabled=true;
    const r={loja_id:p.id,origem:'ifood',secao:'Super Restaurante',prioridade:p.m<0.1?'Alta':'Média',status:'Pendente',
      problema:`Super iFood · ${p.n}: ${p.par&&p.par[p.k+'_txt']||'—'} na parcial ${supCiclo(p.par)} (${supLimite[p.k]})`,acao:SUP_PASSO[p.k],
      evidencia:`Portal do Parceiro iFood › Super, lido em ${fmtD(isoHoje())}. Oficial ${supCiclo(p.of)}: ${p.of&&p.of[p.k+'_txt']||'—'}.`};
    if(await dbw(sb.from('planos_acao').insert(r),'Plano de ação criado em Planos de ação.')){await load(['planos_acao']);renderGD()} else b.disabled=false});
  const rb=$('#supRel'); if(rb) rb.onclick=()=>supRelatorio(ids);
};
// relatório para levar à reunião: HTML único, com os mesmos números da tela
function supRelatorio(ids){
  const lojas=ids.map(id=>({id,of:supUlt(id,'oficial'),par:supUlt(id,'parcial')})), pr=supPrioridades(ids);
  const par0=lojas.map(x=>x.par).filter(Boolean)[0], of0=lojas.map(x=>x.of).filter(Boolean)[0];
  const cor=n=>n==null?'#777':n===5?'#1f9d55':n===4?'#c98f05':'#d4303f';
  const cel=(r,k)=>{if(!r) return '—'; const n=supNv(r[k+'_nivel']); return `<span style="color:${cor(n)};font-weight:600">${esc(r[k+'_txt']||'—')}</span><br><small>${supNvTxt(n)}</small>`};
  const tb=t=>`<table><tr><th>Loja</th><th>Nível</th>${SUP_P.map(([,n])=>`<th>${n}</th>`).join('')}</tr>${lojas.map(x=>{const r=x[t],n=supNivelLoja(r);return `<tr><td><b>${esc(lojaNome(x.id))}</b></td><td style="color:${cor(n)};font-weight:700">${supNvTxt(n)}</td>${SUP_P.map(([k])=>`<td>${cel(r,k)}</td>`).join('')}</tr>`}).join('')}</table>`;
  const h=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Super Restaurante · Fat Buddha · ${fmtD(isoHoje())}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#222;max-width:960px;margin:32px auto;padding:0 20px}h1{color:#c4202f;margin-bottom:4px}h2{margin-top:28px;border-bottom:2px solid #eee;padding-bottom:4px}table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border:1px solid #e3e3e3;padding:8px 10px;text-align:left;vertical-align:top}th{background:#faf5f2}small{color:#777}.p{border:1px solid #eee;border-radius:10px;padding:12px 14px;margin:10px 0}.m{color:#777;font-size:12px}</style></head><body>
    <h1>Super Restaurante · Fat Buddha</h1><div class="m">Fonte: Portal do Parceiro iFood › Análise › Super · gerado em ${new Date().toLocaleString('pt-BR')} · ${lojas.length} loja${lojas.length>1?'s':''}</div>
    <h2>🏅 Nível atual (oficial)</h2><div class="m">Ciclo ${supCiclo(of0)} · avaliado em ${of0?fmtD(supAvalEm(of0)):'—'} · é o nível que o cliente vê hoje no app. O nível da loja é o menor dos 3 pilares.</div>${tb('of')}
    <h2>⏳ Próxima avaliação (parcial)</h2><div class="m">Ciclo ${supCiclo(par0)} · atualizada pelo iFood em ${par0&&par0.atualizado?fmtD(par0.atualizado):'—'} · avaliação em ${par0?fmtD(supAvalEm(par0)):'—'} · em andamento, pode mudar até o fechamento.</div>${tb('par')}
    <h2>🎯 Onde agir</h2>${pr.length?pr.map((p,i)=>`<div class="p"><b>${i+1}. ${esc(lojaNome(p.id))} · ${p.n}</b><br>Parcial: ${esc(p.par&&p.par[p.k+'_txt']||'—')} (${supLimite[p.k]}) · Oficial: ${esc(p.of&&p.of[p.k+'_txt']||'—')}<br>${supApoio(p.id,p.k)?`<span class="m">${supApoio(p.id,p.k)}</span><br>`:''}<b>Próximo passo:</b> ${SUP_PASSO[p.k]}<br><span class="m">Responsável: ____________ · Prazo: ____________</span></div>`).join(''):'<p>Nenhum pilar perto do limite na parcial.</p>'}
    <h2>Regra do programa</h2><div class="m">Como aparece na página Super do iFood em ${fmtD(SUPER_REGRA.lida)}. Mínimo: ${SUPER_REGRA.min.pedidos} pedidos e ${SUPER_REGRA.min.avaliacoes} avaliações nos 3 meses.</div><table><tr><th>Nível</th><th>Avaliações</th><th>Cancelamentos</th><th>Pedidos com chamados</th></tr>${SUPER_REGRA.niveis.map(r=>`<tr>${r.map((c,j)=>j?`<td>${c}</td>`:`<td><b>${c}</b></td>`).join('')}</tr>`).join('')}</table></body></html>`;
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([h],{type:'text/html'})); a.download=`super-restaurante-fat-buddha-${isoHoje()}.html`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
