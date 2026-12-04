/* ================= CAIXA E PAGAMENTOS (Colibri Cloud) =================
   Dados lidos das consultas do Colibri Cloud e gravados em colibri_dado (colibri_importar):
   dia (faturamento, serviço, pessoas), pag (meios de pagamento), turno (fechamento de caixa),
   desc (descontos), entrega (entregadores), atend (atendentes), modo (salão × entrega), hora e prod. */
const CB = {loja:'', mes:null, cache:{}};
const cbLojas = () => LOJAS.filter(l=>['brooklyn','perdizes','vilamariana','tatuape','butanta'].includes(l.id)&&(P.veTudo||P.gestor||S.minhas.includes(l.id)));
const cbIds = () => CB.loja ? [CB.loja] : cbLojas().map(l=>l.id);
const cb2 = v => ok_(v)?'R$ '+nf2.format(v):'—';
const cbPct = (a,b) => b ? a/b*100 : null;
const cbOnline = m => /ifood|99|online|rappi|aiqfome|voucher.*online/i.test(m||'');

async function cbCarrega(m){
  const ids=cbIds(), k=m+'|'+ids.join(','); if(CB.cache[k]) return CB.cache[k];
  const ini=iniMes(m), fim=fimMes(m), out=[];
  for(let de=0;;de+=1000){
    const {data,error}=await sb.from('colibri_dado').select('loja_id,data,rel,x').in('loja_id',ids).gte('data',ini).lte('data',fim)
      .in('rel',['dia','pag','turno','desc','entrega','atend','modo']).order('data').range(de,de+999);
    if(error){console.warn(error.message);break}
    out.push(...(data||[])); if(!data||data.length<1000) break;
  }
  return CB.cache[k]=out;
}
function cbTab(cab,linhas,vazio){
  if(!linhas.length) return `<div class="empty">${vazio||'Sem dados no período.'}</div>`;
  return `<table><thead><tr>${cab.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table>`;
}
const cbBar = (p,cls) => `<div class="cb-bar ${cls||''}"><i style="width:${Math.max(0,Math.min(100,p||0))}%"></i></div>`;


/* hoje até agora: a rotina copia o Colibri de hora em hora */
async function cbHoje(){
  const el=$('#cbHoje'); if(!el) return;
  const hoje=isoHoje(), d7=(()=>{const x=new Date(hoje+'T12:00');x.setDate(x.getDate()-7);return x.toISOString().slice(0,10)})(), ids=cbIds();
  const {data,error}=await sb.from('colibri_dado').select('loja_id,data,rel,x,atualizado_em').in('loja_id',ids).in('data',[hoje,d7]).in('rel',['dia','hora']);
  if(error){el.innerHTML='';return}
  const H=(data||[]).filter(r=>r.data===hoje);
  if(!H.length){el.innerHTML=`<div class="card"><h3>Hoje até agora <small>${fmtD(hoje)}</small></h3><div class="empty">Ainda sem vendas de hoje no portal. A rotina copia o Colibri de hora em hora, das 11h à meia-noite.</div></div>`;return}
  const quando=new Date(Math.max(...H.map(r=>+new Date(r.atualizado_em)))).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
  const hmax=Math.max(-1,...H.filter(r=>r.rel==='hora').flatMap(r=>r.x.filter(e=>(+e[1]||0)>0).map(e=>+e[0])));
  const lin=ids.map(id=>{const dia=H.find(r=>r.loja_id===id&&r.rel==='dia'), hr=H.find(r=>r.loja_id===id&&r.rel==='hora');
    const real=dia?+dia.x[2]||0:hr?sum(hr.x,e=>+e[3]||0):0, pes=dia?+dia.x[3]||0:hr?sum(hr.x,e=>+e[4]||0):0;
    const ant=(data||[]).find(r=>r.loja_id===id&&r.data===d7&&r.rel==='hora'), base=ant?sum(ant.x.filter(e=>+e[0]<=hmax),e=>+e[3]||0):null;
    return {id,real,pes,base}}).filter(o=>o.real||o.base);
  const T=sum(lin,o=>o.real), TB=lin.every(o=>o.base==null)?null:sum(lin,o=>o.base||0), P=sum(lin,o=>o.pes);
  const v=(a,b)=>b?`<span class="cb-dif ${a>=b?'ok':'bad'}">${a>=b?'▲':'▼'} ${nf1.format(Math.abs(a/b-1)*100)}%</span>`:'—';
  el.innerHTML=`<div class="card"><h3>Hoje até agora <small>${fmtD(hoje)} · atualizado às ${quando} · vendas até as ${hmax>=0?hmax+'h59':'—'} · comparação com o mesmo dia da semana passada até o mesmo horário</small></h3>
    <div class="grid g3" style="margin-bottom:10px">${kpi('Faturamento hoje',T,'brl',TB!=null?`semana passada até ${hmax}h59: ${brl(TB)}`:'')}${kpi('Pedidos / pessoas',P,'int',P?'ticket '+cb2(T/P):'')}${kpi('Variação',TB?(T/TB-1)*100:null,'pct1','contra o mesmo horário da semana passada')}</div>
    ${cbTab([['Loja'],['Faturamento','num'],['Pedidos','num'],['Ticket','num'],['Semana passada (mesmo horário)','num'],['Variação','num']],
      lin.sort((a,b)=>b.real-a.real).map(o=>`<tr><td><b>${esc((LOJAS.find(l=>l.id===o.id)||{}).nome||o.id)}</b></td><td class="num">${brl(o.real)}</td><td class="num">${nf0.format(o.pes)}</td><td class="num">${o.pes?cb2(o.real/o.pes):'—'}</td><td class="num">${o.base!=null?brl(o.base):'—'}</td><td class="num">${v(o.real,o.base)}</td></tr>`))}</div>`;
  animateKpis(el);
}

async function renderCaixa(){
  const top=$('#cbTop'), ls=cbLojas(), c=cfg('colibri')||{};
  if(!c.ate){ top.innerHTML='<div class="empty">Ainda não há dados do Colibri no portal. Peça ao Claude: <b>"atualizar Colibri"</b>, com o Colibri Cloud aberto e logado no seu Chrome.</div>'; ['#cbKpis','#cbCorpo','#cbHoje'].forEach(s=>$(s).innerHTML=''); return }
  if(CB.loja&&!ls.some(l=>l.id===CB.loja)) CB.loja='';
  const meses=[]; for(let m=ymOf(c.ate); m>=ymOf(c.de||c.ate); m=addMes(m,-1)) meses.push(m);
  if(!CB.mes||!meses.includes(CB.mes)) CB.mes=meses[0];
  const quando=c.atualizado_em?new Date(c.atualizado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):null;
  top.innerHTML=`<div class="rs-top"><label class="f" style="margin:0"><span>Loja</span><select class="inp" id="cbLoja"><option value="">Rede (${ls.length} lojas)</option>${optLojas(ls,CB.loja)}</select></label>
    <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="cbMes">${meses.map(m=>`<option value="${m}" ${m===CB.mes?'selected':''}>${mesLongo(m)}${m===ymOf(c.ate)&&c.ate<fimMes(m)?' (até '+fmtD(c.ate).slice(0,5)+')':''}</option>`).join('')}</select></label>
    <div class="small muted">Fonte: <b>Colibri Cloud</b> (consultas do PDV)${quando?` · atualizado em ${quando}`:''} · dados até ${fmtD(c.ate)}</div></div>`;
  $('#cbLoja').onchange=e=>{CB.loja=e.target.value;renderCaixa()};
  $('#cbMes').onchange=e=>{CB.mes=e.target.value;renderCaixa()};
  cbHoje();
  $('#cbCorpo').innerHTML='<div class="card"><div class="empty">Carregando os dados do Colibri…</div></div>';
  const rows=await cbCarrega(CB.mes), R=r=>rows.filter(x=>x.rel===r);
  const L=id=>{const l=LOJAS.find(x=>x.id===id);return l?l.nome:id};

  // totais do mês
  const dias=R('dia'), fat=sum(dias,r=>+r.x[0]||0), serv=sum(dias,r=>+r.x[1]||0), real=sum(dias,r=>+r.x[2]||0), pes=sum(dias,r=>+r.x[3]||0);
  const pag=new Map(); R('pag').forEach(r=>r.x.forEach(e=>pag.set(e[0],(pag.get(e[0])||0)+(+e[1]||0))));
  const pagT=[...pag.values()].reduce((a,b)=>a+b,0), online=[...pag.entries()].filter(([k])=>cbOnline(k)).reduce((a,[,v])=>a+v,0);
  const dsc=new Map(); let dscV=0, dscN=0; R('desc').forEach(r=>r.x.forEach(e=>{const k=[e[0]||'',e[1]||'',e[2]||''].join('¦'); const o=dsc.get(k)||{modo:e[0],motivo:e[1],desc:e[2],n:0,v:0,func:new Map()}; o.n+=+e[4]||0; o.v+=+e[5]||0; o.func.set(e[3]||'—',(o.func.get(e[3]||'—')||0)+(+e[5]||0)); dsc.set(k,o); dscV+=+e[5]||0; dscN+=+e[4]||0}));
  // caixa: só meios conferidos pelo operador (valor informado) ou dinheiro
  const cx=[]; R('turno').forEach(r=>r.x.forEach(e=>{const meio=e[2]||'', inf=+e[7]||0, calc=+e[6]||0, dif=+e[8]||0; if(cbOnline(meio)&&!inf) return; if(!inf&&!/dinheiro/i.test(meio)) return; cx.push({loja:r.loja_id,data:r.data,func:e[1],meio,venda:+e[3]||0,sang:+e[4]||0,sup:+e[5]||0,calc,inf,dif,ab:e[9],fe:e[10]})}));
  const difT=sum(cx,x=>x.dif), difAbs=sum(cx,x=>Math.abs(x.dif)), difN=cx.filter(x=>Math.abs(x.dif)>=5).length;
  const ent=new Map(); R('entrega').forEach(r=>r.x.forEach(e=>{const k=r.loja_id+'¦'+(e[0]||'—'); const o=ent.get(k)||{loja:r.loja_id,nome:e[0]||'—',q:0,tx:0,tot:0}; o.q+=+e[1]||0; o.tx+=+e[2]||0; o.tot+=+e[3]||0; ent.set(k,o)}));
  const at=new Map(); R('atend').forEach(r=>r.x.forEach(e=>{const k=r.loja_id+'¦'+(e[0]||'—'); const o=at.get(k)||{loja:r.loja_id,nome:e[0]||'—',q:0,v:0}; o.q+=+e[1]||0; o.v+=+e[2]||0; at.set(k,o)}));
  const md=new Map(); R('modo').forEach(r=>r.x.forEach(e=>{const o=md.get(e[0])||{f:0,p:0,s:0}; o.f+=+e[1]||0; o.p+=+e[4]||+e[2]||0; o.s+=+e[3]||0; md.set(e[0],o)}));

  $('#cbKpis').innerHTML=kpi('Faturamento (Colibri)',real,'brlK',`${dias.length?new Set(dias.map(r=>r.data)).size+' dias':'sem dias'} · bruto ${brl(fat)}`)+
    kpi('Pedidos / pessoas',pes,'int',pes?`ticket ${cb2(real/pes)}`:'')+
    kpi('Taxa de serviço',serv,'brl',fat?nf1.format(cbPct(serv,fat))+'% do bruto':'')+
    kpi('Pago online (apps)',cbPct(online,pagT),'pct1',`${brl(online)} de ${brl(pagT)} recebidos`)+
    kpi('Descontos',dscV,'brl',fat?`${nf1.format(cbPct(dscV,fat))}% do faturamento · ${nf0.format(dscN)} lançamentos`:'')+
    kpi('Diferença de caixa',difT,'brl',`${nf0.format(difN)} fechamentos com diferença ≥ R$ 5 · soma absoluta ${brl(difAbs)}`);
  animateKpis($('#cbKpis'));

  const pagL=[...pag.entries()].sort((a,b)=>b[1]-a[1]);
  const dscL=[...dsc.values()].sort((a,b)=>b.v-a.v);
  const cxL=cx.filter(x=>Math.abs(x.dif)>=0.01).sort((a,b)=>Math.abs(b.dif)-Math.abs(a.dif));
  const entL=[...ent.values()].sort((a,b)=>b.q-a.q), atL=[...at.values()].sort((a,b)=>b.v-a.v);
  const mdL=[...md.entries()].sort((a,b)=>b[1].f-a[1].f), mdT=sum(mdL,x=>x[1].f);
  const multi=cbIds().length>1;
  $('#cbCorpo').innerHTML=`<div class="grid g2">
    <div class="card"><h3>Meios de pagamento <small>${mesLongo(CB.mes)} · valor recebido</small></h3>${cbTab([['Meio'],['Valor','num'],['Participação','num'],['']],
      pagL.map(([k,v])=>`<tr><td>${esc(k)}${cbOnline(k)?' <span class="tag">app</span>':''}</td><td class="num">${brl(v)}</td><td class="num">${nf1.format(cbPct(v,pagT)||0)}%</td><td style="width:28%">${cbBar(cbPct(v,pagT))}</td></tr>`))}</div>
    <div class="card"><h3>Venda por modo <small>salão/balcão (ficha) × entrega</small></h3>${cbTab([['Modo'],['Faturamento','num'],['Atendimentos','num'],['Ticket','num'],['Participação','num']],
      mdL.map(([k,o])=>`<tr><td>${esc(k)}</td><td class="num">${brl(o.f)}</td><td class="num">${nf0.format(o.p)}</td><td class="num">${o.p?cb2(o.f/o.p):'—'}</td><td class="num">${nf1.format(cbPct(o.f,mdT)||0)}%</td></tr>`))}</div></div>
  <div class="card mt"><h3>Fechamento de caixa <small>diferença entre o calculado pelo sistema e o informado pelo operador · só meios conferidos no caixa (dinheiro e cartões contados)</small></h3>${cbTab([['Data'],multi?['Loja']:null,['Operador'],['Meio'],['Calculado','num'],['Informado','num'],['Diferença','num'],['Sangria','num']].filter(Boolean),
      cxL.slice(0,40).map(x=>`<tr><td>${fmtD(x.data).slice(0,5)}${x.ab?` <span class="muted small">${x.ab}</span>`:''}</td>${multi?`<td class="small">${esc(L(x.loja))}</td>`:''}<td class="small">${esc(x.func||'—')}</td><td class="small">${esc(x.meio)}</td><td class="num">${cb2(x.calc)}</td><td class="num">${cb2(x.inf)}</td><td class="num"><span class="cb-dif ${Math.abs(x.dif)<5?'ok':Math.abs(x.dif)<50?'warn':'bad'}">${x.dif>0?'+':''}${cb2(x.dif)}</span></td><td class="num">${x.sang?cb2(x.sang):'—'}</td></tr>`),
      'Nenhuma diferença de caixa no período (ou os caixas não foram conferidos no Colibri).')}${cxL.length>40?`<p class="small muted">Mostrando as 40 maiores diferenças de ${cxL.length}.</p>`:''}</div>
  <div class="card mt"><h3>Descontos <small>por tipo e motivo · ${nf0.format(dscN)} lançamentos</small></h3>${cbTab([['Modo'],['Descrição'],['Motivo'],['Quem lançou (maior valor)'],['Qtd','num'],['Valor','num']],
      dscL.slice(0,25).map(o=>{const f=[...o.func.entries()].sort((a,b)=>b[1]-a[1])[0];return `<tr><td>${esc(o.modo||'—')}</td><td>${esc(o.desc||'—')}</td><td>${esc(o.motivo||'—')}</td><td class="small">${esc(f?f[0]:'—')}</td><td class="num">${nf0.format(o.n)}</td><td class="num">${brl(o.v)}</td></tr>`}))}</div>
  <div class="grid g2 mt">
    <div class="card"><h3>Entregadores <small>entregas do delivery próprio registradas no Colibri</small></h3>${cbTab([['Entregador'],multi?['Loja']:null,['Entregas','num'],['Taxa','num'],['Pedidos','num']].filter(Boolean),
      entL.slice(0,20).map(o=>`<tr><td>${esc(o.nome)}</td>${multi?`<td class="small">${esc(L(o.loja))}</td>`:''}<td class="num">${nf0.format(o.q)}</td><td class="num">${brl(o.tx)}</td><td class="num">${brl(o.tot)}</td></tr>`),'Sem entregas registradas no período.')}</div>
    <div class="card"><h3>Vendas por atendente <small>inclui os integradores (iFood, 99Food)</small></h3>${cbTab([['Atendente'],multi?['Loja']:null,['Itens','num'],['Valor','num']].filter(Boolean),
      atL.slice(0,20).map(o=>`<tr><td>${esc(o.nome)}</td>${multi?`<td class="small">${esc(L(o.loja))}</td>`:''}<td class="num">${nf0.format(o.q)}</td><td class="num">${brl(o.v)}</td></tr>`))}</div></div>`;
}
