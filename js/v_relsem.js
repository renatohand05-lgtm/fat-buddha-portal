/* ================= RELATÓRIO SEMANAL DE OPERAÇÕES =================
   Dados vêm da planilha semanal do Lucas (Google Sheets), importada todo dia às 06h pela função
   importar_relatorio: rel_semanas, rel_kpis (kpi · vendas · qualidade · ruptura), rel_ruptura_itens e log_operacoes.
   Ocorrências do log que pedem ação viram itens em Planos de ação (origem "reuniao"). */
const RS = {sem:null, lLoja:'', lSit:'abertas', lBusca:'', lMax:120};
const rsNum = (v,u) => {
  if(v==null||v==='') return '—'; const n=+v;
  if(/^R\$/.test(u||'')) return Math.abs(n)>=1000?brl(n):(n<0?'-':'')+'R$ '+nf2.format(Math.abs(n));
  if(/^%/.test(u||'')||u==='%') return nf2.format(n).replace(/,?0+$/,'').replace(/,$/,'')+'%';
  if(u==='pedidos'||u==='itens'||u==='pausas') return nf0.format(n);
  return nf2.format(n);
};
// semáforo: dentro da meta · até 10% fora · fora
function rsSem(v,m,sent){
  if(v==null||m==null) return 's-neu';
  const v1=+v, m1=+m, tol=Math.abs(m1)*0.1;
  if(sent==='maior') return v1>=m1?'s-ok':v1>=m1-tol?'s-warn':'s-bad';
  return v1<=m1?'s-ok':v1<=m1+tol?'s-warn':'s-bad';
}
function rsDelta(r){
  if(r.anterior==null||r.valor==null) return '';
  const d=+r.valor- +r.anterior; if(Math.abs(d)<1e-9) return '<div class="rs-d">= sem. anterior</div>';
  const bom=(r.sentido==='maior')===(d>0);
  const pct=r.unidade==='%'||/^%/.test(r.unidade||'');
  const txt=pct?(d>0?'+':'')+nf2.format(d).replace(/,?0+$/,'').replace(/,$/,'')+' p.p.':(+r.anterior?((d>0?'+':'')+nf1.format(d/Math.abs(+r.anterior)*100)+'%'):'');
  return `<div class="rs-d ${bom?'up':'dn'}">${d>0?'▲':'▼'} ${txt}</div>`;
}
const rsLojaNome = l => l==='rede'?'Rede':lojaNome(l);
function rsLojasDe(rows){
  const tem=new Set(rows.map(r=>r.loja));
  return LOJAS.map(l=>l.id).filter(id=>tem.has(id)).concat(tem.has('rede')?['rede']:[]);
}
function rsGrupo(grupo){
  const rows=(S.db.rel_kpis||[]).filter(r=>r.semana===RS.sem&&r.grupo===grupo);
  const inds=[...new Map(rows.slice().sort((a,b)=>a.ordem-b.ordem).map(r=>[r.indicador,r])).keys()];
  return {rows, inds, lojas:rsLojasDe(rows), get:(i,l)=>rows.find(r=>r.indicador===i&&r.loja===l)};
}
function rsTabela(g,opt={}){
  if(!g.rows.length) return '<tr><td><div class="empty">Sem dados desta semana na planilha.</div></td></tr>';
  const comMeta=g.rows.some(r=>r.meta_txt);
  return `<tr><th>Indicador</th>${g.lojas.map(l=>`<th class="num">${esc(rsLojaNome(l))}</th>`).join('')}${comMeta?'<th class="num">Meta</th>':''}</tr>`+
    g.inds.filter(i=>!opt.so||opt.so.includes(i)).map(i=>{
      const any=g.rows.find(r=>r.indicador===i);
      return `<tr><td style="white-space:normal;min-width:170px"><b>${esc(opt.nome?opt.nome(i):i)}</b>${any.unidade&&!opt.semUn?`<div class="small muted">${esc(any.unidade.length>60?any.unidade.slice(0,60)+'…':any.unidade)}</div>`:''}</td>`+
        g.lojas.map(l=>{const r=g.get(i,l);if(!r)return '<td class="num muted">—</td>';
          const meta=r.meta!=null?r.meta:null, txt=r.valor!=null?rsNum(r.valor,r.unidade):(r.texto||'—');
          return `<td class="num">${meta!=null&&r.valor!=null?`<span class="sem ${rsSem(r.valor,meta,r.sentido)}" style="min-width:0">${esc(txt)}</span>`:`<span class="${r.valor==null?'muted small':''}">${esc(txt)}</span>`}${r.obs&&r.grupo==='kpi'?`<span class="rs-pa-tag rs-pa" data-rskpa="${esc(r.indicador+'|'+l)}" title="Ver plano de ação">P.A.</span>`:''}${rsDelta(r)}</td>`}).join('')+
        (comMeta?`<td class="num muted">${esc(any.meta_txt||'—')}</td>`:'')+'</tr>'}).join('');
}
function renderRelSem(){
  const sems=(S.db.rel_semanas||[]).slice().sort((a,b)=>b.semana.localeCompare(a.semana));
  const el=$('#rsTop');
  if(!sems.length){el.innerHTML='<div class="empty">O relatório semanal ainda não foi importado.</div>';['#rsKpis','#tRsKpi','#tRsVen','#tRsQual','#tRsRupL','#tRsRupI','#rsRupComum','#tRsLog'].forEach(s=>$(s).innerHTML='');return}
  if(!RS.sem||!sems.some(s=>s.semana===RS.sem)) RS.sem=sems[0].semana;
  const s=sems.find(x=>x.semana===RS.sem), cf=cfg('relatorio_operacoes')||{};
  const quando=cf.ultima_importacao?new Date(cf.ultima_importacao).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):null;
  el.innerHTML=`<div class="rs-top"><label class="f" style="margin:0"><span>Semana</span><select class="inp" id="rsSem">${sems.map(x=>`<option value="${x.semana}" ${x.semana===RS.sem?'selected':''}>${fmtD(x.semana).slice(0,5)} a ${fmtD(x.fim).slice(0,5)}/${x.fim.slice(0,4)}${x.versao?' · v'+esc(x.versao):''}</option>`).join('')}</select></label>
    <div class="small muted">Fonte: planilha <b>${esc(s.arquivo_nome||'Relatório de operações')}</b>${s.arquivo_id?` · <a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(s.arquivo_id)}/edit" target="_blank" rel="noopener">abrir no Google Sheets</a>`:''}<br>Atualização automática todos os dias às 06h${quando?` · última leitura ${esc(quando)}`:''}</div></div>`;
  $('#rsSem').onchange=e=>{RS.sem=e.target.value;renderRelSem()};

  const kp=rsGrupo('kpi'), ve=rsGrupo('vendas'), qu=rsGrupo('qualidade'), ru=rsGrupo('ruptura');
  // destaques
  const fat=ve.get('Faturamento','rede'), ped=ve.get('Pedidos','rede'), tk=ve.get('Ticket médio','rede'), perda=ru.get('Perda estimada','rede'), pgmv=ru.get('% do GMV (total)','rede');
  const fora=kp.rows.filter(r=>r.loja!=='rede'&&r.meta!=null&&r.valor!=null&&rsSem(r.valor,r.meta,r.sentido)==='s-bad').length;
  const abertas=(S.db.planos_acao||[]).filter(a=>a.origem==='reuniao'&&!['Concluído','Cancelado'].includes(a.status));
  const varPct=r=>r&&r.anterior?((+r.valor/ +r.anterior-1)*100):null;
  $('#rsKpis').innerHTML=kpi('Faturamento da semana',fat?+fat.valor:null,'brlK',fat&&fat.anterior?`${varPct(fat)>=0?'+':''}${nf1.format(varPct(fat))}% vs semana anterior`:'Colibri')+
    kpi('Pedidos',ped?+ped.valor:null,'int',ped&&ped.anterior?`${varPct(ped)>=0?'+':''}${nf1.format(varPct(ped))}% vs semana anterior`:'')+
    kpi('Ticket médio',tk?+tk.valor:null,'ticket',tk&&tk.anterior?`antes ${'R$ '+nf2.format(+tk.anterior)}`:'')+
    kpi('Perda por ruptura (iFood)',perda?+perda.valor:null,'brl',pgmv?`${nf2.format(+pgmv.valor)}% do faturamento no iFood`:'estimativa do iFood')+
    kpi('Indicadores fora da meta',kp.rows.length?fora:null,'int',`de ${kp.rows.filter(r=>r.loja!=='rede'&&r.meta!=null&&r.valor!=null).length} medições por loja`)+
    kpi('Ações abertas da reunião',abertas.length,'int',`${abertas.filter(a=>!a.responsavel||!a.prazo).length} sem responsável ou prazo`);
  animateKpis($('#rsKpis'));

  $('#tRsKpi').innerHTML=rsTabela(kp,{nome:rsIndNome});
  $('#tRsKpi').querySelectorAll('[data-rskpa]').forEach(b=>b.onclick=()=>{const [i,l]=b.dataset.rskpa.split('|');const r=kp.get(i,l);if(r)rsPaModal(i,l,RS.sem,r)});
  $('#tRsVen').innerHTML=rsTabela(ve,{semUn:true});
  $('#tRsQual').innerHTML=rsTabela(qu,{semUn:true});
  const obsQ=qu.rows.filter(r=>r.obs&&r.loja!=='rede');
  $('#rsQualObs').innerHTML=obsQ.length?obsQ.map(r=>`<div class="small" style="margin-top:6px"><b>${esc(rsLojaNome(r.loja))}:</b> <span class="muted">${esc(r.obs)}</span></div>`).join(''):'';
  $('#tRsRupL').innerHTML=rsTabela(ru,{semUn:true});

  // ruptura: itens
  const its=(S.db.rel_ruptura_itens||[]).filter(i=>i.semana===RS.sem);
  const porItem={}; its.forEach(i=>{const k=i.item.trim().toLowerCase();(porItem[k]=porItem[k]||{nome:i.item,lojas:new Set(),rs:0}).lojas.add(i.loja_id);porItem[k].rs+= +i.perda_rs||0});
  const comuns=Object.values(porItem).filter(x=>x.lojas.size>=3).sort((a,b)=>b.lojas.size-a.lojas.size||b.rs-a.rs);
  $('#rsRupComum').innerHTML=comuns.length?`<div class="rs-alerta"><b>Falta em várias lojas ao mesmo tempo</b> (aponta abastecimento ou produção central, não erro de uma loja): ${comuns.slice(0,6).map(x=>`${esc(x.nome)} <span class="muted">(${x.lojas.size} lojas · ${brl(x.rs)})</span>`).join(' · ')}</div>`:'';
  const top=its.slice().sort((a,b)=>(+b.perda_rs||0)-(+a.perda_rs||0)).slice(0,RS.rupTodos?its.length:15);
  $('#tRsRupI').innerHTML=its.length?`<tr><th>Loja</th><th>Item</th><th>Giro</th><th>Dias parado</th><th>Situação</th><th class="num">Perda estimada</th></tr>`+top.map(i=>`<tr><td>${esc(lojaNome(i.loja_id))}</td><td style="white-space:normal"><b>${esc(i.item)}</b></td><td><span class="tag">${esc(i.giro||'')}</span></td><td class="small">${esc(i.dias_txt||'')}</td><td>${i.status&&/pausad/i.test(i.status)?`<span class="sem s-bad" style="min-width:0">${esc(i.status)}</span>`:`<span class="muted small">${esc(i.status||'')}</span>`}</td><td class="num">${rsNum(i.perda_rs,'R$')}</td></tr>`).join('')+
    (its.length>15?`<tr><td colspan="6" style="text-align:center"><button class="btn sm" id="rsRupMais">${RS.rupTodos?'Mostrar só os 15 maiores':'Ver os '+its.length+' itens'}</button></td></tr>`:'')
    :'<tr><td><div class="empty">Sem itens de ruptura nesta semana.</div></td></tr>';
  const bm=$('#rsRupMais'); if(bm) bm.onclick=()=>{RS.rupTodos=!RS.rupTodos;renderRelSem()};
  rsHist(); rsDia(); rsLog();
}
/* ---------- log de ocorrências ---------- */
function rsLog(){
  const pa=new Map((S.db.planos_acao||[]).map(a=>[a.id,a]));
  const all=(S.db.log_operacoes||[]).slice().sort((a,b)=>(b.data||'').localeCompare(a.data||'')||b.id-a.id);
  const sel=$('#rsLLoja'); if(sel&&!sel.dataset.ok){sel.innerHTML='<option value="">Todas</option>'+(P.veTudo?'<option value="rede">Rede / gestão</option>':'')+optLojas(LOJAS.filter(l=>all.some(x=>x.loja_id===l.id)));sel.dataset.ok=1}
  const sit=o=>{const p=o.plano_id&&pa.get(o.plano_id);if(o.resolvido||(p&&['Concluído','Cancelado'].includes(p.status)))return 'resolvida';return p?'acao':'sem'};
  const q=RS.lBusca.trim().toLowerCase();
  const lst=all.filter(o=>(!RS.lLoja||(RS.lLoja==='rede'?!o.loja_id:o.loja_id===RS.lLoja))&&
    (RS.lSit==='todas'||(RS.lSit==='abertas'?sit(o)!=='resolvida':sit(o)===RS.lSit))&&
    (!q||(o.descricao+' '+(o.escopo||'')+' '+(o.acao_resp||'')).toLowerCase().includes(q)));
  $('#rsLCount').textContent=`${lst.length} de ${all.length} ocorrências`;
  const st=o=>{const p=o.plano_id&&pa.get(o.plano_id), s=sit(o);
    if(s==='resolvida') return '<span class="sem s-ok" style="min-width:0">Resolvida</span>';
    if(p) return `<span class="sem ${p.status==='Em andamento'?'s-warn':'s-neu'}" style="min-width:0">${esc(p.status)}</span>${p.responsavel?`<div class="small muted">${esc(p.responsavel)}</div>`:''}`;
    return P.gestor?`<button class="btn sm" data-rsac="${o.id}">Criar ação</button>`:'<span class="small muted">só no log</span>'};
  $('#tRsLog').innerHTML=lst.length?`<tr><th>Data</th><th>Loja</th><th>Ocorrência</th><th>Planilha</th><th>Ação no portal</th></tr>`+lst.slice(0,RS.lMax).map(o=>`<tr>
      <td class="small">${fmtD(o.data)}</td><td><b>${esc(o.loja_id?lojaNome(o.loja_id):(o.escopo||'Rede / gestão'))}</b>${o.loja_id&&o.escopo&&rel_norm_js(o.escopo)!==rel_norm_js(lojaNome(o.loja_id))?`<div class="small muted">${esc(o.escopo)}</div>`:''}</td>
      <td style="white-space:pre-line;min-width:260px">${esc(o.descricao)}${o.acao_resp?`<div class="small muted" style="margin-top:4px">↳ ${esc(o.acao_resp)}</div>`:''}</td>
      <td class="small">${o.status_planilha?esc(o.status_planilha):'<span class="muted">sem status</span>'}${o.gravidade?`<div class="muted">${esc(o.gravidade)}</div>`:''}${o.recorrente?'<div class="muted">recorrente</div>':''}</td>
      <td>${st(o)}</td></tr>`).join('')+(lst.length>RS.lMax?`<tr><td colspan="5" style="text-align:center"><button class="btn sm" id="rsLMais">Mostrar mais ${Math.min(120,lst.length-RS.lMax)}</button></td></tr>`:'')
    :'<tr><td><div class="empty">Nenhuma ocorrência para este filtro.</div></td></tr>';
  const m=$('#rsLMais'); if(m) m.onclick=()=>{RS.lMax+=120;rsLog()};
  $('#tRsLog').querySelectorAll('[data-rsac]').forEach(b=>b.onclick=async()=>{
    const o=all.find(x=>x.id===+b.dataset.rsac); if(!o) return;
    b.disabled=true;
    const r={loja_id:o.loja_id||null,origem:'reuniao',problema:o.descricao.slice(0,700),secao:'Log de ocorrências',escopo:o.loja_id?null:o.escopo,acao:o.acao_resp||null,
      prioridade:o.gravidade||'Média',obs:'Registrado no log em '+fmtD(o.data)+(o.escopo?' · '+o.escopo:'')};
    const {data,error}=await sb.from('planos_acao').insert(r).select('id').single();
    if(error){b.disabled=false;toast('Não foi possível criar a ação: '+error.message);return}
    await sb.from('log_operacoes').update({plano_id:data.id,plano_dispensado:false}).eq('id',o.id);
    toast('Ação criada em Planos de ação.'); await load(['planos_acao','log_operacoes']); rsLog();
  });
}
const rel_norm_js = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function initRelSem(){
  const lj=$('#rsLLoja'); if(!lj) return;
  lj.onchange=()=>{RS.lLoja=lj.value;RS.lMax=120;rsLog()};
  $('#rsLSit').onchange=e=>{RS.lSit=e.target.value;RS.lMax=120;rsLog()};
  let t; $('#rsLBusca').oninput=e=>{clearTimeout(t);t=setTimeout(()=>{RS.lBusca=e.target.value;RS.lMax=120;rsLog()},200)};
  $('#rsLCsv').onclick=()=>{const pa=new Map((S.db.planos_acao||[]).map(a=>[a.id,a]));
    csv('log-de-ocorrencias-fat-buddha.csv',[['Data','Loja','Escopo na planilha','Ocorrência','Gravidade','Status na planilha','Recorrente','Ação / responsável','Ação no portal','Resolvida']].concat(
      (S.db.log_operacoes||[]).map(o=>{const p=o.plano_id&&pa.get(o.plano_id);return [o.data,o.loja_id?lojaNome(o.loja_id):'Rede / gestão',o.escopo,o.descricao,o.gravidade,o.status_planilha,o.recorrente?'Sim':'',o.acao_resp,p?p.status:'',o.resolvido?'Sim':'']})))};
  $('#rsHInd').onchange=e=>{RSH.ind=e.target.value;rsHist()};
  $('#rsHN').onchange=e=>{RSH.n=+e.target.value;rsHist()};
  $('#rsIrPlanos').onclick=()=>{const s=$('#paOr');if(s)s.value='reuniao';go('planos')};
}
/* ---------- histórico semana a semana ---------- */
const RSH={ind:'vendas|Faturamento', n:12};
const rsCor = l => l==='rede'?'#b9aa9e':PAL[Math.max(0,LOJAS.findIndex(x=>x.id===l))%PAL.length];
const rsIndNome = i => i==='porcentagem do fat'?'Custo logístico (% do faturamento próprio)':i;
function rsHistOpcoes(){
  const K=S.db.rel_kpis||[], tem=g=>[...new Map(K.filter(r=>r.grupo===g).sort((a,b)=>a.ordem-b.ordem).map(r=>[r.indicador,1])).keys()];
  const grp=[['vendas','Vendas'],['kpi','Operação'],['qualidade','Qualidade iFood'],['ruptura','Ruptura iFood']];
  let h=grp.map(([g,n])=>{const is=tem(g);return is.length?`<optgroup label="${n}">${is.map(i=>`<option value="${esc(g+'|'+i)}">${esc(rsIndNome(i))}</option>`).join('')}</optgroup>`:''}).join('');
  if(K.some(r=>r.grupo==='canais')) h+=`<optgroup label="Canais"><option value="canais|proprio">Canal próprio (Olga) · % do faturamento dos apps</option></optgroup>`;
  return h;
}
function rsSerie(){
  const [g,ind]=RSH.ind.split('|'), K=S.db.rel_kpis||[];
  const todas=[...new Set(K.filter(r=>r.grupo===g).map(r=>r.semana))].sort();
  const sems=todas.slice(-RSH.n);
  if(g==='canais'){
    const v=sems.map(s=>{const rs=K.filter(r=>r.grupo==='canais'&&r.semana===s);const t=rs.reduce((a,r)=>a+(+r.valor||0),0),o=rs.filter(r=>/olga/i.test(r.indicador)).reduce((a,r)=>a+(+r.valor||0),0);return t?o/t*100:null});
    return {sems,lojas:['rede'],val:(l,s)=>{const i=sems.indexOf(s);return v[i]==null?null:{valor:v[i],unidade:'%',sentido:'maior'}},un:'%',meta:null};
  }
  const rows=K.filter(r=>r.grupo===g&&r.indicador===ind&&sems.includes(r.semana));
  const lojas=rsLojasDe(rows), ref=rows.slice().sort((a,b)=>b.semana.localeCompare(a.semana))[0]||{};
  return {sems,lojas,val:(l,s)=>rows.find(r=>r.loja===l&&r.semana===s)||null,un:ref.unidade||'',meta:ref.meta!=null?+ref.meta:null,metaTxt:ref.meta_txt,sentido:ref.sentido};
}
function rsHist(){
  const sel=$('#rsHInd'); if(!sel) return;
  if(!sel.dataset.ok){sel.innerHTML=rsHistOpcoes();sel.dataset.ok=1}
  if(![...sel.options].some(o=>o.value===RSH.ind)&&sel.options.length) RSH.ind=sel.options[0].value;
  sel.value=RSH.ind; $('#rsHN').value=String(RSH.n);
  const S_=rsSerie(), lab=S_.sems.map(s=>fmtD(s).slice(0,5));
  $('#rsHInfo').textContent=S_.sems.length?`${S_.sems.length} semana${S_.sems.length>1?'s':''} · ${fmtD(S_.sems[0]).slice(0,5)} a ${fmtD(S_.sems[S_.sems.length-1]).slice(0,5)}`:'sem histórico';
  const fmtV=v=>rsNum(v,S_.un);
  const ds=S_.lojas.map(l=>({label:rsLojaNome(l),data:S_.sems.map(s=>{const r=S_.val(l,s);return r&&r.valor!=null?+r.valor:null}),
    borderColor:rsCor(l),backgroundColor:rsCor(l),borderWidth:2,pointRadius:4,pointHoverRadius:6,tension:.25,spanGaps:true,borderDash:l==='rede'?[6,4]:undefined}));
  if(S_.meta!=null) ds.push({label:'Meta '+(S_.metaTxt||fmtV(S_.meta)),data:S_.sems.map(()=>S_.meta),borderColor:'rgba(255,236,220,.45)',borderWidth:1.5,borderDash:[3,4],pointRadius:0,pointHoverRadius:0,fill:false});
  mk('cRsHist',{type:'line',data:{labels:lab,datasets:ds},options:{interaction:{mode:'index',intersect:false},
    plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+(c.parsed.y==null?'—':fmtV(c.parsed.y))}}},
    scales:{x:{grid:{display:false}},y:{grid:{color:C.grid},border:{display:false},ticks:{callback:v=>fmtV(v)}}}}});
  // tabela: semanas × lojas, com o P.A. registrado
  const ultimas=S_.sems.slice().reverse();
  $('#tRsHist').innerHTML=ultimas.length?`<tr><th>Semana</th>${S_.lojas.map(l=>`<th class="num">${esc(rsLojaNome(l))}</th>`).join('')}</tr>`+ultimas.map(s=>`<tr><td class="small"><b>${fmtD(s).slice(0,5)}</b> a ${fmtD(isoAdd(s,6)).slice(0,5)}</td>${S_.lojas.map(l=>{const r=S_.val(l,s);
      if(!r) return '<td class="num muted">—</td>';
      const txt=r.valor!=null?fmtV(r.valor):(r.texto||'—'), meta=r.meta!=null?r.meta:S_.meta;
      const pa=r.obs&&RSH.ind.split('|')[0]!=='canais'?`<span class="rs-pa-tag rs-pa" data-rspa="${esc(s+'|'+l)}" title="Ver plano de ação">P.A.</span>`:'';
      return `<td class="num">${meta!=null&&r.valor!=null?`<span class="sem ${rsSem(r.valor,meta,r.sentido||S_.sentido)}" style="min-width:0">${esc(txt)}</span>`:`<span class="${r.valor==null?'muted small':''}">${esc(txt)}</span>`}${pa}</td>`}).join('')}</tr>`).join('')
    :'<tr><td><div class="empty">Sem histórico para este indicador.</div></td></tr>';
  $('#tRsHist').querySelectorAll('[data-rspa]').forEach(b=>b.onclick=()=>{const [s,l]=b.dataset.rspa.split('|');const r=S_.val(l,s);if(r)rsPaModal(RSH.ind.split('|')[1],l,s,r)});
}
const isoAdd=(d,n)=>{const x=new Date(d+'T12:00');x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
function rsPaModal(ind,l,s,r){
  // linha do tempo do P.A. deste indicador nesta loja
  const hist=(S.db.rel_kpis||[]).filter(x=>x.grupo===r.grupo&&x.indicador===ind&&x.loja===l&&x.obs).sort((a,b)=>b.semana.localeCompare(a.semana));
  modal(`<h3 style="margin:0 0 4px">${esc(rsIndNome(ind))} · ${esc(rsLojaNome(l))}</h3><div class="small muted" style="margin-bottom:12px">Plano de ação registrado na reunião semanal (aba "Dashboard de plano de ação")</div>
    <div style="max-height:60vh;overflow:auto">${hist.map(x=>`<div class="card" style="padding:10px 12px;margin-bottom:8px;${x.semana===s?'box-shadow:inset 0 0 0 1px rgba(242,179,61,.45)':''}"><div class="small"><b>${fmtD(x.semana).slice(0,5)} a ${fmtD(isoAdd(x.semana,6)).slice(0,5)}</b> · resultado <b>${esc(x.valor!=null?rsNum(x.valor,x.unidade):(x.texto||'—'))}</b></div><div style="white-space:pre-line;margin-top:6px">${esc(x.obs)}</div></div>`).join('')}</div>
    <div class="actions mt"><button class="btn" onclick="fecharModal()">Fechar</button></div>`);
}
/* ---------- venda por dia ---------- */
function rsDia(){
  const el=$('#tRsDia'); if(!el) return;
  const V=(S.db.rel_vendas_dia||[]).filter(r=>r.fonte==='colibri'), dias=[0,1,2,3,4,5,6].map(i=>isoAdd(RS.sem,i));
  const nomes=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  const lojas=LOJAS.map(l=>l.id).filter(id=>V.some(r=>r.loja_id===id&&dias.includes(r.data)));
  if(!lojas.length){el.innerHTML='<tr><td><div class="empty">Sem venda por dia desta semana.</div></td></tr>';$('#rsCanais').innerHTML='';return}
  const get=(l,d)=>V.find(r=>r.loja_id===l&&r.data===d);
  const max=Math.max(...lojas.flatMap(l=>dias.map(d=>{const r=get(l,d);return r?+r.faturamento||0:0})));
  // média por dia da semana nas 8 semanas anteriores (rede)
  const ini8=isoAdd(RS.sem,-56), med=nomes.map((_,i)=>{const ds=V.filter(r=>r.data>=ini8&&r.data<RS.sem&&((new Date(r.data+'T12:00').getDay()+6)%7)===i);const sem=new Set(ds.map(r=>r.data)).size;return sem?ds.reduce((a,r)=>a+(+r.faturamento||0),0)/sem:null});
  const totDia=dias.map(d=>lojas.reduce((a,l)=>a+(+(get(l,d)||{}).faturamento||0),0));
  el.innerHTML=`<tr><th>Loja</th>${nomes.map((n,i)=>`<th class="num">${n} ${fmtD(dias[i]).slice(0,2)}</th>`).join('')}<th class="num">Semana</th></tr>`+
    lojas.map(l=>{let t=0;return `<tr><td><b>${esc(lojaNome(l))}</b></td>${dias.map(d=>{const r=get(l,d),v=r?+r.faturamento:null;if(v!=null)t+=v;return `<td class="num rs-heat" title="${r?nf0.format(+r.pedidos||0)+' pedidos':''}"><i style="--o:${v?(v/max*.45).toFixed(2):0}"></i><span>${v!=null?brl(v):'—'}</span></td>`}).join('')}<td class="num"><b>${brl(t)}</b></td></tr>`}).join('')+
    `<tr><td><b>Rede</b></td>${totDia.map(v=>`<td class="num"><b>${brl(v)}</b></td>`).join('')}<td class="num"><b>${brl(totDia.reduce((a,b)=>a+b,0))}</b></td></tr>`+
    (med.some(v=>v!=null)?`<tr><td class="muted small">Média da rede · 8 semanas antes</td>${med.map((v,i)=>{const d=v?(totDia[i]/v-1)*100:null;return `<td class="num small muted">${v?brl(v):'—'}${d!=null?`<div class="rs-d ${d>=0?'up':'dn'}">${d>=0?'▲':'▼'} ${nf1.format(Math.abs(d))}%</div>`:''}</td>`}).join('')}<td></td></tr>`:'');
  const C_=(S.db.rel_kpis||[]).filter(r=>r.grupo==='canais'&&r.semana===RS.sem);
  const tot=C_.reduce((a,r)=>a+(+r.valor||0),0);
  $('#rsCanais').innerHTML=C_.length?'<b>Canais (rede):</b> '+C_.sort((a,b)=>a.ordem-b.ordem).map(r=>`${esc(r.indicador)} ${brl(+r.valor)} <span class="muted">(${nf1.format(+r.valor/tot*100)}% · ${nf0.format(+r.obs||0)} pedidos)</span>`).join(' · '):'';
}
