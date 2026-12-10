/* ================= Desperdício (perdas lançadas no EverLoja) =================
   Cada perda do EverLoja (Consultas › Perdas) traz os itens descartados: pratos prontos ou insumos, com a quantidade.
   Valor: prato pela ficha técnica; insumo pelo custo da Cozinha; o resto pelo preço médio pago no EverLoja. */
const DP={mes:null,loja:''};
function dpValorar(c){
  if(c._dp) return c._dp;
  // preço pago no EverLoja pela descrição do item (o código da perda é do PDV ou da Cozinha, não o do cadastro de compras)
  const nd=t=>String(t||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]+/g,' ').trim();
  const pr={}; (c.comp||[]).forEach(x=>{const k=nd(x.ds_item); const qq=+x.qtd_base>0?+x.qtd_base:+x.qtd; if(!k||!(qq>0)) return; const o=pr[k]||(pr[k]={q:0,v:0}); o.q+=qq; o.v+=+x.v_total||0});
  const cab={}; (c.per||[]).forEach(p=>cab[p.loja_id+'|'+p.numero]=p);
  // item lançado na unidade da planilha (ex.: pão de forma em FATIAS): converte pelo fator da planilha de contagem
  const fat={}; (c.cont||[]).forEach(x=>{if(x.cod&&+x.fator>0&&+x.fator!==1&&x.unidade) fat[String(x.cod)]={f:+x.fator,u:nd(x.unidade)}});
  const out=(c.perIt||[]).map(i=>{const p=cab[i.loja_id+'|'+i.numero]||{}, q=+i.qtd||0; let cu=null, base='';
    const fu=i.codigo&&fat[i.codigo]; if(fu&&fu.u&&nd(i.descricao).includes(fu.u.replace(/S$/,''))){cu=c.custoDe(i.codigo); if(cu!=null){cu=cu*fu.f; base='cozinha'}}
    const f=cu==null&&evFicha(c,i.descricao); if(f&&+c.custoFicha[f.id]&&!(i.codigo&&i.codigo.length>=6&&c.itens[i.codigo])){cu=+c.custoFicha[f.id]; base='ficha'}
    if(cu==null&&i.codigo&&c.itens[i.codigo]&&c.custoDe(i.codigo)!=null){cu=c.custoDe(i.codigo); base='cozinha'}
    const kd=nd(i.descricao); if(cu==null&&pr[kd]&&pr[kd].q){cu=pr[kd].v/pr[kd].q; base='compra'}
    if(cu==null&&kd.length>=12){const pf=kd.split(' ').slice(0,3).join(' '), ks=Object.keys(pr).filter(k=>k.startsWith(pf)&&pr[k].q&&pr[k].v>0); if(ks.length){const q=sum(ks,k=>pr[k].q), v=sum(ks,k=>pr[k].v); cu=v/q; base='compra'}}
    const un=(i.codigo&&c.itens[i.codigo]&&c.itens[i.codigo].u)||'un';
    return {...i,un,data:p.data,tipo:p.tipo||'SEM TIPO',obs:p.obs||'',q,custo:cu,base,valor:cu!=null?q*cu:null}}).filter(x=>x.data&&x.q>0);
  // lançamento com quantidade absurda (ex.: 2.900 kg de brócolis numa perda) fica fora da conta e vai para "conferir"
  const qs={}; out.forEach(x=>{const k=nd(x.descricao); (qs[k]=qs[k]||[]).push(x.q)});
  const med=k=>{const a=(qs[k]||[]).slice().sort((x,y)=>x-y); return a.length?a[Math.floor(a.length/2)]:0};
  out.forEach(x=>{const m=med(nd(x.descricao)); if(x.valor!=null&&x.valor>1500&&(x.valor>5000||x.q>Math.max(20*m,m+50))){x.suspeito=true; x.valorLancado=x.valor; x.valor=null}});
  return c._dp=out;
}
const dpCap=s=>evCap(String(s||'').toLowerCase());
async function renderDesperdicio(){
  const el=$('#perEver'); if(!el) return;
  if(!EV.c) el.innerHTML='<div class="card"><div class="empty">Carregando as perdas lançadas no EverLoja…</div></div>';
  const c=await evCarregar(), LE=dpValorar(c);
  // perdas registradas no próprio portal (Registrar perda) somam com as do EverLoja
  const hj=isoHoje(), {data:pp}=await sb.from('perdas').select('loja_id,data,item,quantidade,unidade,motivo,valor').gte('data',iniMes(addMes(ymOf(hj),-3))).order('data').limit(5000);
  const L=LE.concat((pp||[]).map((p,i)=>({loja_id:p.loja_id,numero:'portal-'+i,data:p.data,tipo:String(p.motivo||'Portal').toUpperCase(),descricao:p.item,un:p.unidade||'un',q:+p.quantidade||0,valor:p.valor!=null?+p.valor:null,base:'portal'})));
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id)); if(DP.loja&&!lojas.some(l=>l.id===DP.loja)) DP.loja='';
  const meses=uniq(L.map(x=>String(x.data).slice(0,7))).sort().reverse();
  if(!meses.length){el.innerHTML='<div class="card"><h3>Desperdício</h3><div class="empty">Ainda não há perdas do EverLoja com os itens no portal.</div></div>';return}
  if(!DP.mes||!meses.includes(DP.mes)) DP.mes=meses.includes(S.mes)?S.mes:meses[0];
  const ids=DP.loja?[DP.loja]:lojas.map(l=>l.id), M=DP.mes, M1=addMes(M,-1), hoje=isoHoje(), onde=DP.loja?lojaNome(DP.loja):'rede';
  const X=L.filter(x=>ids.includes(x.loja_id)&&String(x.data).slice(0,7)===M), X1=L.filter(x=>ids.includes(x.loja_id)&&String(x.data).slice(0,7)===M1);
  const vX=sum(X,x=>x.valor||0), vX1=sum(X1,x=>x.valor||0), venda=sum(ids,id=>lojaStats(id,M).fat||0), venda1=sum(ids,id=>lojaStats(id,M1).fat||0);
  const semV=X.filter(x=>x.valor==null&&!x.suspeito), susp=X.filter(x=>x.suspeito), regs=uniq(X.map(x=>x.loja_id+'|'+x.numero)).length;
  const diasM=M===ymOf(hoje)?Math.max(1,+hoje.slice(8)-1):diasDoMes(M).length;
  const pct=v=>venda?evPct(v/venda*100):'—';
  const kp=(l,v,f,s,cl)=>kpi(l,v,f,s).replace('class="card kpi"',`class="card kpi${cl?' kpi-'+cl:''}"`);
  // sumiu sem registro (estoque × fichas) no mesmo mês, para comparar com o que foi lançado
  let sumiu=null, qSumiu=null, qFora=null; try{const F=evFaltas(c,ids,M); if(F.lojas.length){qSumiu=F.sumiu||0; qFora=F.semFicha||0; sumiu=qSumiu+qFora}}catch(e){} // quebra = sumiu além das fichas + consumo fora da ficha técnica
  const tot=vX+(sumiu||0);
  const pLoja=lojas.filter(l=>ids.includes(l.id)).map(l=>{const q=sum(X.filter(x=>x.loja_id===l.id),x=>x.valor||0); let f=null; try{const F=evFaltas(c,[l.id],M); if(F.lojas.length) f=(F.sumiu||0)+(F.semFicha||0)}catch(e){} const vd=lojaStats(l.id,M).fat||0; return {l,q,f,t:q+(f||0),vd}}).sort((a,b)=>b.t-a.t);
  // por tipo
  const tipos=uniq(X.map(x=>x.tipo)).map(t=>({t,v:sum(X.filter(x=>x.tipo===t),x=>x.valor||0),n:uniq(X.filter(x=>x.tipo===t).map(x=>x.loja_id+'|'+x.numero)).length})).sort((a,b)=>b.v-a.v), mxT=Math.max(1,...tipos.map(o=>o.v));
  // por loja
  const porLoja=lojas.filter(l=>ids.includes(l.id)).map(l=>{const Y=X.filter(x=>x.loja_id===l.id), Y1=X1.filter(x=>x.loja_id===l.id), v=sum(Y,x=>x.valor||0), v1=sum(Y1,x=>x.valor||0), vd=lojaStats(l.id,M).fat||0, vd1=lojaStats(l.id,M1).fat||0;
    return {l,v,v1,vd,p:vd?v/vd*100:null,p1:vd1?v1/vd1*100:null,n:uniq(Y.map(x=>x.numero)).length}}).sort((a,b)=>b.v-a.v);
  // itens
  const it={}; X.forEach(x=>{const k=x.descricao.trim().toUpperCase(); const o=it[k]||(it[k]={n:x.descricao,un:x.un,q:0,v:0,ls:new Set(),tipos:{},base:x.base}); o.q+=x.q; o.v+=x.valor||0; o.ls.add(lojaNome(x.loja_id)); o.tipos[x.tipo]=(o.tipos[x.tipo]||0)+1});
  const itens=Object.values(it).sort((a,b)=>b.v-a.v||b.q-a.q), mxI=Math.max(1,...itens.map(o=>o.v));
  // semanas (8)
  const seg=d=>{const x=new Date(d+'T12:00');x.setDate(x.getDate()-((x.getDay()+6)%7));return x.toISOString().slice(0,10)};
  const segs=[]; for(let s=seg(addDia(hoje,-7*7));s<=hoje;s=addDia(s,7)) segs.push(s);
  const semRow=(id,s)=>{const f=addDia(s,6); return {v:sum(L.filter(x=>x.loja_id===id&&x.data>=s&&x.data<=f),x=>x.valor||0),vd:(lojaStatsPer(id,s,f<hoje?f:addDia(hoje,-1))||{}).fat||0}};
  const semHtml=`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${segs.map(s=>`<th class="num">${fmtD(s).slice(0,5)}</th>`).join('')}</tr></thead><tbody>
    ${lojas.filter(l=>ids.includes(l.id)).map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${segs.map(s=>{const r=semRow(l.id,s); return `<td class="num">${r.v?`${brl(r.v)}<div class="small muted">${r.vd?evPct(r.v/r.vd*100):''}</div>`:'<span class="small muted">—</span>'}</td>`}).join('')}</tr>`).join('')}
    <tr><td><b>Rede</b></td>${segs.map(s=>{const rs=ids.map(id=>semRow(id,s)), v=sum(rs,r=>r.v), vd=sum(rs,r=>r.vd); return `<td class="num"><b>${v?brl(v):'—'}</b>${v&&vd?`<div class="small muted">${evPct(v/vd*100)}</div>`:''}</td>`}).join('')}</tr></tbody></table></div>`;
  // dia a dia do mês: valor lançado por loja e % da venda do dia
  const SEM=['dom','seg','ter','qua','qui','sex','sáb'], lsD=lojas.filter(l=>ids.includes(l.id));
  const diasD=diasDoMes(M).filter(d=>d<hoje).reverse();
  const vdDia=(id,d)=>(lojaStatsPer(id,d,d)||{}).fat||0;
  const DD=diasD.map(d=>{const Y=X.filter(x=>x.data===d), por={}; lsD.forEach(l=>{const v=sum(Y.filter(x=>x.loja_id===l.id),x=>x.valor||0); por[l.id]={v,vd:vdDia(l.id,d),n:uniq(Y.filter(x=>x.loja_id===l.id).map(x=>x.numero)).length}});
    const v=sum(Y,x=>x.valor||0), vd=sum(lsD,l=>por[l.id].vd); return {d,Y,por,v,vd,n:uniq(Y.map(x=>x.loja_id+'|'+x.numero)).length,fech:typeof lojaFechada==='function'&&lojaFechada(d)}});
  const comV=DD.filter(o=>o.v>0), mediaD=comV.length?sum(comV,o=>o.v)/comV.length:0, pico=comV.slice().sort((a,b)=>b.v-a.v)[0];
  const celD=(v,vd)=>v?`${brl(v)}${vd?`<div class="small muted">${evPct(v/vd*100)}</div>`:''}`:'<span class="small muted">—</span>';
  const itensDia=o=>{const g={}; o.Y.forEach(x=>{const k=x.loja_id+'|'+x.descricao.trim().toUpperCase()+'|'+x.tipo; const r=g[k]||(g[k]={l:x.loja_id,n:x.descricao,un:x.un,t:x.tipo,q:0,v:0,susp:false}); r.q+=x.q; r.v+=x.valor||0; if(x.suspeito) r.susp=true});
    return Object.values(g).sort((a,b)=>b.v-a.v||b.q-a.q).map(r=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(r.n)}</b><small class="muted">${esc(lojaNome(r.l))} · ${nf2.format(r.q).replace(/,00$/,'')} ${esc(r.un)} · ${esc(dpCap(r.t))}${r.susp?' · quantidade fora do normal, fora da conta':''}</small></span><b>${r.v?brl(r.v):'sem valor'}</b></div>`).join('')};
  const diaHtml=`<div class="card mt"><h3>Dia a dia <small>${mesTxt(M)} · desperdício lançado por dia e % da venda do dia · toque no dia para ver os itens</small></h3>
    <div class="grid g3" style="margin-bottom:10px">${kpi('Média por dia com lançamento',mediaD||null,'brl',`${comV.length} de ${DD.filter(o=>!o.fech).length} dias com perda lançada`)}${kpi('Dia de maior desperdício',pico?pico.v:null,'brl',pico?`${SEM[new Date(pico.d+'T12:00').getDay()]} ${fmtD(pico.d).slice(0,5)}${pico.vd?' · '+evPct(pico.v/pico.vd*100)+' da venda':''}`:'—')}${kpi('Dias sem nenhum lançamento',DD.filter(o=>!o.v&&!o.fech&&o.vd>0).length,'int','dias com venda e sem perda lançada: costuma ser perda não registrada')}</div>
    <div class="chart"><canvas id="cDpDia"></canvas></div>
    <div class="tbl-wrap mt"><table class="ev-t"><thead><tr><th>Dia</th>${lsD.length>1?lsD.map(l=>`<th class="num">${esc(l.nome)}</th>`).join(''):''}<th class="num">${lsD.length>1?'Rede':esc(onde)}</th><th class="num hm">Registros</th></tr></thead><tbody>
    ${DD.map(o=>`<tr data-dpdia="${o.d}" style="${o.Y.length?'cursor:pointer':''}"><td><b>${fmtD(o.d).slice(0,5)}</b> <span class="small muted">${SEM[new Date(o.d+'T12:00').getDay()]}</span>${o.fech?' <span class="tag">lojas fechadas</span>':''}</td>
      ${lsD.length>1?lsD.map(l=>`<td class="num">${celD(o.por[l.id].v,o.por[l.id].vd)}</td>`).join(''):''}<td class="num"><b>${o.v?brl(o.v):'—'}</b>${o.v&&o.vd?`<div class="small muted">${evPct(o.v/o.vd*100)}</div>`:''}</td><td class="num hm">${o.n||'—'}</td></tr>
      <tr class="dp-dia-det" data-det="${o.d}" style="display:none"><td colspan="${lsD.length>1?lsD.length+3:3}"><div class="ev-forn">${o.Y.length?itensDia(o):''}</div></td></tr>`).join('')}
    <tr><td><b>Mês</b></td>${lsD.length>1?lsD.map(l=>{const v=sum(DD,o=>o.por[l.id].v), vd=sum(DD,o=>o.por[l.id].vd);return `<td class="num"><b>${v?brl(v):'—'}</b>${v&&vd?`<div class="small muted">${evPct(v/vd*100)}</div>`:''}</td>`}).join(''):''}<td class="num"><b>${brl(sum(DD,o=>o.v))}</b>${sum(DD,o=>o.vd)?`<div class="small muted">${evPct(sum(DD,o=>o.v)/sum(DD,o=>o.vd)*100)}</div>`:''}</td><td class="num hm">${regs||'—'}</td></tr></tbody></table></div></div>`;
  // análises
  const an=[]; const add=(n,t,x)=>an.push({n,t,x});
  if(venda&&vX/venda>0.01) add('bad',`Desperdício de ${pct(vX)} da venda em ${mesTxt(M).toLowerCase()}`,`${brl(vX)} em ${regs} registros. Referência de mercado para restaurante: até 1% da venda.`);
  if(vX1&&venda1&&venda&&vX/venda>vX1/venda1*1.3) add('warn','Desperdício subindo',`${pct(vX)} contra ${evPct(vX1/venda1*100)} em ${mesTxt(M1).toLowerCase()}.`);
  if(tipos[0]&&vX) add('warn',`Principal motivo: ${dpCap(tipos[0].t)} (${nf0.format(tipos[0].v/vX*100)}% do valor)`,`${brl(tipos[0].v)} em ${tipos[0].n} registros. ${/QUEIM|ERRO|PADR/.test(tipos[0].t)?'É falha de execução: treinar a praça e conferir tempo e temperatura.':/ESTRAG|VENC|VALID/.test(tipos[0].t)?'É compra ou produção acima do giro: ajustar o pedido e o padrão de produção do dia.':''}`);
  if(itens[0]&&itens[0].v) add('warn',`Item que mais desperdiça: ${itens[0].n}`,`${nf2.format(itens[0].q).replace(/,00$/,'')} ${itens[0].un} · ${brl(itens[0].v)} · ${[...itens[0].ls].join(', ')}.`);
  if(sumiu!=null&&sumiu>vX*2&&sumiu>2000) add('bad','A quebra é muito maior do que o desperdício lançado',`Desperdício lançado: ${brl(vX)}. Quebra (sumiu e fora da ficha técnica): ${brl(sumiu)}. A diferença é perda sem registro (porcionamento, descarte não lançado ou desvio).`);
  const semReg=lojas.filter(l=>ids.includes(l.id)&&!X.some(x=>x.loja_id===l.id));
  if(semReg.length) add('info',`Sem perda lançada no mês: ${semReg.map(l=>l.nome).join(', ')}`,'Loja sem nenhum descarte lançado quase sempre é perda que não está sendo registrada.');
  if(susp.length) add('bad',`${susp.length} lançamento(s) de perda para conferir no EverLoja`,`Quantidade fora do normal, deixada fora da conta: ${susp.slice(0,4).map(x=>`${lojaNome(x.loja_id)} nº ${x.numero} (${fmtD(x.data).slice(0,5)}): ${x.descricao} ${nf2.format(x.q)} ${x.un}, daria ${brl(x.valorLancado)}`).join(' · ')}. Provável erro de digitação (ex.: gramas lançadas como quilos).`);
  if(semV.length) add('info',`${semV.length} item(ns) sem valor`,`Sem ficha, sem custo na Cozinha e sem compra no EverLoja: ${uniq(semV.map(x=>x.descricao)).slice(0,6).join(', ')}.`);

  el.innerHTML=`<div class="card ev-top"><div class="rs-top">
      <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="dpLoja"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,DP.loja)}</select></label>
      <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="dpMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}${m===ymOf(hoje)?' (em andamento)':''}</option>`).join('')}</select></label></div>
    <div class="small muted mt">Desperdício = perdas lançadas no EverLoja (Consultas › Perdas), item a item, mais as registradas aqui no portal. Prato pelo custo da ficha técnica, insumo pelo custo da Cozinha e o resto pelo preço pago no EverLoja.</div></div>
  <div class="grid dp-k mt">
    ${kp('Quebra total do mês',tot,'brl',`<b>desperdício ${brl(vX)}</b> + <b>quebra ${sumiu!=null?brl(sumiu):'—'}</b> · ${esc(onde)}`,venda&&tot/venda>0.02?'bad':venda&&tot/venda>0.01?'warn':'')}
    ${kp('% da venda',venda?tot/venda*100:null,'pct1',`desperdício ${pct(vX)} · quebra ${sumiu!=null?pct(sumiu):'—'} · venda de ${brlK(venda)}`,venda&&tot/venda>0.02?'bad':venda&&tot/venda>0.01?'warn':'')}
    ${kp('Desperdício',vX,'brl',`lançado como perda · ${regs} registro(s) · ${brl(vX/diasM)} por dia${vX1&&venda1?` · ${mesTxt(M1).toLowerCase()}: ${brl(vX1)}`:''}`,venda&&vX/venda>0.01?'bad':'')}
    ${kp('Quebra',sumiu,'brl',sumiu!=null?`sumiu ${brl(qSumiu)} + fora da ficha técnica ${brl(qFora)} · <b>toque para ver item a item</b>`:'precisa de contagem no início e no fim do mês',sumiu>vX?'warn':'').replace('class="card kpi','data-dpsumiu="1" style="cursor:pointer" class="card kpi')}
  </div>
  ${diaHtml}
  <div class="card mt"><h3>Quebra total por loja <small>${mesTxt(M)} · desperdício (lançado) + quebra (sumiu e fora da ficha técnica)</small></h3><div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">Desperdício</th><th class="num">Quebra</th><th class="num">Quebra total</th><th class="num">% venda</th><th class="num hm">Desperdício / quebra</th></tr></thead><tbody>
    ${pLoja.map(o=>`<tr><td><b>${esc(o.l.nome)}</b></td><td class="num">${o.q?brl(o.q):'—'}${o.vd&&o.q?`<div class="small muted">${evPct(o.q/o.vd*100)}</div>`:''}</td><td class="num">${o.f!=null?brl(o.f):'<span class="small muted">sem contagem/PDV</span>'}${o.vd&&o.f?`<div class="small muted">${evPct(o.f/o.vd*100)}</div>`:''}</td><td class="num"><b>${brl(o.t)}</b></td><td class="num">${o.vd?`<span class="tag ${o.t/o.vd>0.02?'bad':o.t/o.vd>0.01?'warn':'ok'}">${evPct(o.t/o.vd*100)}</span>`:'—'}</td><td class="num hm">${o.t?`${nf0.format(o.q/o.t*100)}% / ${nf0.format((o.f||0)/o.t*100)}%`:'—'}</td></tr>`).join('')}
    <tr><td><b>${esc(onde==='rede'?'Rede':onde)}</b></td><td class="num"><b>${brl(vX)}</b></td><td class="num"><b>${sumiu!=null?brl(sumiu):'—'}</b></td><td class="num"><b>${brl(tot)}</b></td><td class="num"><b>${venda?evPct(tot/venda*100):'—'}</b></td><td class="num hm">${tot?`${nf0.format(vX/tot*100)}% / ${nf0.format((sumiu||0)/tot*100)}%`:'—'}</td></tr></tbody></table></div>
    <div class="small muted mt">Desperdício = o que a loja lançou como perda (EverLoja e portal). Quebra = tudo o que sumiu do estoque além do que as fichas dos pratos vendidos explicam e além do lançado, mais o consumo de itens que estão fora da ficha técnica. Butantã fica sem a quebra enquanto não tiver a saída de produtos do PDV.</div></div>
  ${an.length?`<div class="card mt"><h3>Leitura do desperdício</h3><div class="rs-an">${an.map(a=>`<div class="rs-ai ${a.n}"><b>${esc(a.t)}</b><p>${esc(a.x)}</p></div>`).join('')}</div></div>`:''}
  <div class="grid g2 mt">
    <div class="card"><h3>Por motivo <small>${mesTxt(M)}</small></h3><div class="ev-forn">${tipos.map(o=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(dpCap(o.t))}</b><small class="muted">${o.n} registro(s) · ${vX?nf0.format(o.v/vX*100):0}% do valor · ${pct(o.v)} da venda</small></span><b>${brl(o.v)}</b>${evBar(o.v,mxT)}</div>`).join('')||'<div class="empty">Sem perdas no mês.</div>'}</div></div>
    <div class="card"><h3>Por loja <small>${mesTxt(M)} × ${mesTxt(M1).toLowerCase()}</small></h3><div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">Desperdício</th><th class="num">% venda</th><th class="num hm">${mesTxt(M1)}</th><th class="num hm">Registros</th></tr></thead><tbody>
      ${porLoja.map(o=>`<tr><td><b>${esc(o.l.nome)}</b></td><td class="num"><b>${o.v?brl(o.v):'—'}</b></td><td class="num">${o.p!=null&&o.v?`<span class="tag ${o.p>1?'bad':o.p>0.6?'warn':'ok'}">${evPct(o.p)}</span>`:'—'}</td><td class="num hm">${o.v1?brl(o.v1)+(o.p1!=null?` · ${evPct(o.p1)}`:''):'—'}</td><td class="num hm">${o.n||'—'}</td></tr>`).join('')}</tbody></table></div></div>
  </div>
  <div id="dpSumiu"></div>
  <div class="card mt"><h3>Itens desperdiçados <small>${mesTxt(M)} · ${itens.length} itens · do maior valor para o menor</small></h3>
    <div class="ev-forn">${itens.slice(0,DP.todos?itens.length:15).map(o=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(o.n)}</b><small class="muted">${nf2.format(o.q).replace(/,00$/,'')} ${esc(o.un)} · ${esc([...o.ls].join(', '))} · ${esc(Object.entries(o.tipos).sort((a,b)=>b[1]-a[1]).map(([t])=>dpCap(t)).slice(0,2).join(', '))}${o.base==='ficha'?' · custo da ficha':o.base==='compra'?' · preço do EverLoja':''}</small></span><b>${o.v?brl(o.v):'sem valor'}</b>${evBar(o.v,mxI)}</div>`).join('')}</div>
    ${itens.length>15?`<button class="btn sm mt" id="dpTodos">${DP.todos?'Mostrar só os 15 maiores':`Mostrar os ${itens.length}`}</button>`:''}</div>
  <div class="card mt"><h3>Semana a semana <small>últimas 8 semanas · valor e % da venda da semana</small></h3>${semHtml}</div>`;
  animateKpis(el);
  { const ds=DD.slice().reverse();
    mk('cDpDia',{type:'bar',data:{labels:ds.map(o=>+o.d.slice(8,10)),datasets:[{label:'Desperdício',data:ds.map(o=>o.v||null),backgroundColor:ds.map(o=>o.vd&&o.v/o.vd>0.01?'rgba(229,48,63,.75)':'rgba(229,48,63,.4)'),borderRadius:4}]},
      options:{plugins:{legend:{display:false},tooltip:{callbacks:{title:t=>{const o=ds[t[0].dataIndex];return `${SEM[new Date(o.d+'T12:00').getDay()]} ${fmtD(o.d).slice(0,5)}`},label:c=>{const o=ds[c.dataIndex];return ` ${brl(o.v)}${o.vd?` · ${evPct(o.v/o.vd*100)} da venda`:''} · ${o.n} registro(s)`}}}},scales:{y:{...yR,ticks:{callback:v=>'R$ '+nf0.format(v)}},x:xG}}});
    el.querySelectorAll('[data-dpdia]').forEach(tr=>tr.onclick=()=>{const det=el.querySelector(`[data-det="${tr.dataset.dpdia}"]`); if(det&&det.querySelector('.ev-fr')) det.style.display=det.style.display==='none'?'':'none'}); }
  // detalhe do "sumiu sem registro": item a item, por loja (mesma análise da aba de CMV)
  const abrirSumiu=()=>{const box=$('#dpSumiu'); if(!box) return; if(box.innerHTML){box.innerHTML='';return}
    ['#cm-ever','#cm-plan','#cm-evl'].forEach(id=>{const o=$(id); if(o&&o.querySelector('#evFaltas')) o.innerHTML=''});
    box.innerHTML=evFaltasHtml(c,ids,M,onde,venda)||'<div class="card mt"><div class="empty">Sem dados para o detalhe.</div></div>';
    evFaltasBind(m=>{DP.mes=m; DP.abrirSumiu=true; renderDesperdicio()}); box.scrollIntoView({behavior:'smooth',block:'start'})};
  const kS=el.querySelector('[data-dpsumiu]'); if(kS&&sumiu!=null) kS.onclick=abrirSumiu;
  if(DP.abrirSumiu){DP.abrirSumiu=false; abrirSumiu()}
  $('#dpLoja').onchange=e=>{DP.loja=e.target.value;renderDesperdicio()};
  $('#dpMes').onchange=e=>{DP.mes=e.target.value;renderDesperdicio()};
  const bt=$('#dpTodos'); if(bt) bt.onclick=()=>{DP.todos=!DP.todos;renderDesperdicio()};
}
