/* ================= CMV · Compras e consumo (EverLoja × vendas × fichas técnicas) =================
   Compras por item do EverLoja (everloja_compras / everloja_resumo), saída de produtos do PDV
   (mydash_produtos, curva mensal por loja, vinda do Colibri pelo MyDash) e fichas técnicas
   (cozinha_conteudo / cozinha_custos). Três leituras:
   1. CMV de compras  = compras do mês ÷ venda do mês (sem a variação de estoque, por isso não é o CMV real)
   2. CMV teórico     = Σ pratos vendidos × custo da ficha ÷ venda do mês
   3. Insumo a insumo = consumo teórico (vendas × fichas, abrindo as produções intermediárias) × o que foi comprado */
const EV = {mes:null, loja:'', c:null, carregando:null};
const evNorm = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()
  .replace(/beringela/g,'berinjela').replace(/kiwpie/g,'kewpie').replace(/roisin/g,'hoisin')
  .replace(/[·\-–]/g,' ').replace(/(\d)\s+g\b/g,'$1g').replace(/\s+/g,' ').trim();
// o PDV corta o nome em 30 letras: sem nome exato, aceita a ficha que começa igual (se só uma começar assim)
function evFicha(c,nome){const n=evNorm(nome); if(c.porNome[n]) return c.porNome[n]; if(String(nome).length<28||n.length<15) return null; const ks=Object.keys(c.porNome).filter(k=>k.startsWith(n)); return ks.length===1?c.porNome[ks[0]]:null}

async function evCarregar(){
  if(EV.c) return EV.c; if(EV.carregando) return EV.carregando;
  EV.carregando=(async()=>{
    const desde=addMes(ymOf(isoHoje()),-5);
    const q=async(t,f,cols='*')=>{let out=[];for(let de=0;;de+=1000){let r=sb.from(t).select(cols);if(f)r=f(r);const {data,error}=await r.range(de,de+999);if(error){console.warn(t,error.message);break}out=out.concat(data||[]);if(!data||data.length<1000)break}return out};
    const [res,comp,per,cont,cust,prodMd,prodCol]=await Promise.all([
      q('everloja_resumo'), P.gestor?q('everloja_compras',r=>r.gte('mes',desde)):Promise.resolve([]),
      q('everloja_perdas',r=>r.gte('data',iniMes(desde))),
      sb.from('cozinha_conteudo').select('chave,dados').then(r=>r.data||[]),
      P.gestor?sb.from('cozinha_custos').select('chave,dados').then(r=>r.data||[]):Promise.resolve([]),
      q('mydash_produtos',r=>r.gte('periodo',desde).lte('periodo','9999-12').like('periodo','____-__')),
      q('colibri_dado',r=>r.eq('rel','prod').gte('data',iniMes(desde)).order('data'),'loja_id,data,x')]);
    const ct={}; cont.forEach(r=>ct[r.chave]=r.dados); const cu={}; cust.forEach(r=>cu[r.chave]=r.dados);
    const fichas=ct.fichas||[], itens=ct.itens||{}, fid={}; fichas.forEach(f=>fid[f.id]=f);
    const porNome={}; fichas.filter(f=>f.t==='a').forEach(f=>porNome[evNorm(f.n)]=f);
    // saída de produtos: Colibri dia a dia (todos os itens) somado no mês; o MyDash (só a curva principal) completa onde o Colibri não tem
    const agg={}; prodCol.forEach(r=>{const m=String(r.data).slice(0,7); (r.x||[]).forEach(([g,cod,nome,qt,v])=>{const k=r.loja_id+'|'+m+'|'+nome; const o=agg[k]||(agg[k]={loja_id:r.loja_id,periodo:m,produto:nome,grupo:g,qtd:0,valor:0,fonte:'colibri'}); o.qtd+=+qt||0; o.valor+=+v||0})});
    const temCol=new Set(Object.values(agg).map(o=>o.loja_id+'|'+o.periodo));
    const prod=Object.values(agg).concat(prodMd.filter(p=>!temCol.has(p.loja_id+'|'+p.periodo)).map(p=>({...p,fonte:'mydash'})));
    EV.carregando=null;
    // de-para dos itens de compra do EverLoja para os insumos das fichas: {cd_everloja:[cod_ficha, fator para a unidade da ficha]}
    const mapa=ct.everloja_mapa||{};
    return EV.c={res,comp,per,prod,fichas,itens,fid,porNome,mapa,custoFicha:cu.fichas||{},custoItem:cu.itens||{}};
  })();
  return EV.carregando;
}
// abre a ficha em insumos de compra (códigos do EverLoja), atravessando as produções intermediárias
function evExplode(f,mult,acc,c,prof=0){
  if(!f||prof>6) return acc;
  const add=(cod,q)=>{const it=c.itens[cod], sub=it&&it.f!=null?c.fid[it.f]:null;
    if(sub&&sub.t==='i'&&sub.id!==f.id) evExplode(sub,mult*q/(+sub.r||1),acc,c,prof+1);
    else acc[cod]=(acc[cod]||0)+mult*q};
  (f.ins||[]).forEach(([cod,q])=>add(String(cod),+q||0));
  (f.emb||[]).forEach(([cod,q])=>add(String(cod),+q||0));
  return acc;
}
function evAnalise(c,ids,mes){
  const vendas=sum(ids,id=>lojaStats(id,mes).fat||0);
  const comp=c.comp.filter(x=>ids.includes(x.loja_id)&&x.mes===mes);
  const res=c.res.filter(x=>ids.includes(x.loja_id)&&x.mes===mes);
  const ehCmv=x=>/INSUMOS|EMBALAGENS|BEBIDAS|ALIMENTOS/.test(x.grande_grupo||'')&&!/FUNCIONARIO/.test(x.grupo||'');
  const compras=res.length?sum(res,r=>+(r.compras_cmv??r.compras)||0):sum(comp.filter(ehCmv),x=>+x.v_total||0);
  const comprasTotal=res.length?sum(res,r=>+r.compras||0):sum(comp,x=>+x.v_total||0);
  // saída de produtos (curva do mês) × fichas
  const prod=c.prod.filter(x=>ids.includes(x.loja_id)&&x.periodo===mes);
  let vProd=0,vFicha=0,custoTeo=0; const teo={}, semFicha={};
  prod.forEach(p=>{const v=+p.valor||0, q=+p.qtd||0; vProd+=v; const f=evFicha(c,p.produto);
    if(!f){semFicha[p.produto]=(semFicha[p.produto]||0)+v;return}
    vFicha+=v; const cf=+c.custoFicha[f.id]; if(cf) custoTeo+=cf*q; evExplode(f,q,teo,c)});
  const lojasProd=new Set(prod.map(p=>p.loja_id)), idsP=ids.filter(i=>lojasProd.has(i));
  const vendasP=sum(idsP,id=>lojaStats(id,mes).fat||0), comprasP=sum(idsP,id=>{const r=c.res.find(x=>x.loja_id===id&&x.mes===mes);return r?+(r.compras_cmv??r.compras)||0:sum(comp.filter(x=>x.loja_id===id&&ehCmv(x)),x=>+x.v_total||0)});
  // compras por insumo
  const porItem={}; comp.forEach(x=>{const mp=c.mapa[x.cd_item], k=mp?String(mp[0]):'ev:'+x.cd_item, fat=mp?(+mp[1]||1):1, it=mp?c.itens[k]:null;
    const o=porItem[k]||(porItem[k]={cod:k,nome:it?it.n:x.ds_item,um:it?it.u:x.um,grupo:x.grupo,q:0,v:0,forn:new Set(),ev:new Set()}); o.q+=(+x.qtd_base||0)*fat; o.v+=+x.v_total||0; o.ev.add(x.ds_item); if(x.fornecedor)o.forn.add(x.fornecedor)});
  const porGrupo={}; res.forEach(r=>Object.entries(r.por_grupo||{}).forEach(([g,v])=>porGrupo[g]=(porGrupo[g]||0)+(+v||0)));
  return {vendas,compras,comprasTotal,cmvCompras:vendas?compras/vendas*100:null,custoTeo,cmvTeo:vendasP&&custoTeo?custoTeo/vendasP*100:null,cmvComprasP:vendasP?comprasP/vendasP*100:null,idsP,
    cobertura:vProd?vFicha/vProd*100:null,vProd,teo,porItem,porGrupo,semFicha,lojasProd,temCompras:!!res.length};
}
const evPct=v=>v==null?'—':nf1.format(v)+'%';
const evQ=(v,u)=>v==null?'—':(Math.abs(v)>=100?nf0.format(v):nf1.format(v))+(u?' '+String(u).toLowerCase():'');

async function renderCmvEver(){
  const el=$('#cm-ever'); if(!el) return;
  el.innerHTML='<div class="card"><div class="empty">Carregando compras do EverLoja, vendas e fichas técnicas…</div></div>';
  const c=await evCarregar();
  const meses=uniq(c.res.map(r=>r.mes).concat(c.comp.map(r=>r.mes))).sort().reverse();
  if(!meses.length){el.innerHTML=`<div class="card"><h3>Compras e consumo <small>EverLoja</small></h3><div class="empty">Ainda não há compras do EverLoja no portal. A leitura é feita pelo Claude na sessão do EverLoja (Consultas › Compras Por Item e DANFEs Recebidas).</div></div>`;return}
  if(!EV.mes||!meses.includes(EV.mes)) EV.mes=meses.includes(S.mes)?S.mes:meses[0];
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id));
  if(EV.loja&&!lojas.some(l=>l.id===EV.loja)) EV.loja='';
  const ids=EV.loja?[EV.loja]:lojas.map(l=>l.id), M=EV.mes, M1=addMes(M,-1);
  const A=evAnalise(c,ids,M), B=evAnalise(c,ids,M1);
  const parcial=M===ymOf(isoHoje());
  const kp=(lbl,val,f,sub,st)=>kpi(lbl,val,f,sub).replace('class="card kpi"',`class="card kpi${st?' kpi-'+st:''}"`);
  const metaCmv=+((cfg('dre')||{}).cmv)||21;
  const st=v=>v==null?'':v<=metaCmv?'ok':v<=metaCmv+2?'warn':'bad';
  // por loja
  const linhasLoja=lojas.map(l=>{const a=evAnalise(c,[l.id],M);return {l,a}}).filter(o=>o.a.temCompras||o.a.vendas);
  // grupos
  const grupos=Object.entries(A.porGrupo).sort((a,b)=>b[1]-a[1]);
  // insumos: comprado × teórico
  const itensKeys=uniq(Object.keys(A.porItem).concat(Object.keys(A.teo)));
  const ins=itensKeys.map(k=>{const p=A.porItem[k], t=A.teo[k]||0, it=c.itens[k]||{}, pm=p&&p.q?p.v/p.q:(+c.custoItem[k]||null);
    const dq=(p?p.q:0)-t; return {cod:k,nome:p?p.nome:(it.n||'Item '+k),um:p?p.um:it.u,grupo:p?p.grupo:'',comp:p?p.q:0,vc:p?p.v:0,teo:t,dq,dv:pm!=null?dq*pm:null,pct:t?((p?p.q:0)/t-1)*100:null}})
    .filter(o=>o.teo>0&&o.comp>0).sort((a,b)=>Math.abs(b.dv||0)-Math.abs(a.dv||0));
  const naoComprados=itensKeys.map(k=>({k,t:A.teo[k]||0,p:A.porItem[k]})).filter(o=>o.t>0&&!o.p).length;
  // preço médio dos principais insumos: mês × mês anterior
  const top=Object.values(A.porItem).sort((a,b)=>b.v-a.v).slice(0,20).map(o=>{const b=B.porItem[o.cod];const pm=o.q?o.v/o.q:null,pm1=b&&b.q?b.v/b.q:null;return {...o,pm,pm1,var:pm&&pm1?(pm/pm1-1)*100:null}});
  const perdas=c.per.filter(p=>ids.includes(p.loja_id)&&ymOf(p.data||'')===M).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const quando=(cfg('everloja')||{}).atualizado_em;
  el.innerHTML=`
    <div class="card"><div class="rs-top">
      <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="evLoja"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,EV.loja)}</select></label>
      <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="evMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}${m===ymOf(isoHoje())?' (em andamento)':''}</option>`).join('')}</select></label>
      <div class="small muted" style="margin-left:auto;max-width:520px">Fonte: EverLoja (compras por item e notas recebidas) · saída de produtos do PDV (Colibri, dia a dia; MyDash onde faltar) · fichas técnicas da Cozinha${quando?` · atualizado em ${new Date(quando).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`:''}</div>
    </div></div>
    <div class="grid g4 mt" id="evKpis">
      ${kp('Compras de mercadoria',A.compras,'brl',`insumos, embalagens e bebidas${parcial?' · mês em andamento':''}${B.compras?` · ${mesTxt(M1).toLowerCase()}: ${brlK(B.compras)}`:''}${A.comprasTotal>A.compras?` · com limpeza e manutenção: ${brlK(A.comprasTotal)}`:''}`)}
      ${kp('CMV de compras',A.cmvCompras,'pct1',`compras ÷ venda de ${brlK(A.vendas)} · sem variação de estoque`,st(A.cmvCompras))}
      ${kp('CMV teórico',A.cmvTeo,'pct1',A.cmvTeo!=null?`pratos vendidos × fichas · ${nf0.format(A.cobertura||0)}% da venda de produtos com ficha${A.idsP.length<ids.length?' · sem '+ids.filter(i=>!A.lojasProd.has(i)).map(lojaNome).join(', ')+' (sem saída de produtos)':''}`:(A.idsP.length?'sem fichas com custo':'sem saída de produtos da loja no mês'),st(A.cmvTeo))}
      ${(()=>{const d=A.cmvComprasP!=null&&A.cmvTeo!=null?A.cmvComprasP-A.cmvTeo:null;return kp('Diferença compras − teórico',d,'pp','acima de zero: comprou mais do que as fichas consomem (estoque, perda ou porção maior)'+(A.idsP.length<ids.length?' · mesmas lojas do teórico':''),d==null?'':d<=1?'ok':d<=3?'warn':'bad')})()}
    </div>
    ${!EV.loja?`<div class="card mt"><h3>Por loja <small>${mesTxt(M)}${parcial?' até hoje':''} · meta de CMV ${nf1.format(metaCmv)}%</small></h3><div class="tbl-wrap"><table>
      <thead><tr><th>Loja</th><th class="num">Compras de mercadoria</th><th class="num">Venda</th><th class="num">CMV de compras</th><th class="num">CMV teórico</th><th class="num">Diferença</th><th class="num">Perdas lançadas</th></tr></thead>
      <tbody>${linhasLoja.map(({l,a})=>{const d=a.cmvCompras!=null&&a.cmvTeo!=null?a.cmvCompras-a.cmvTeo:null;const np=c.per.filter(p=>p.loja_id===l.id&&ymOf(p.data||'')===M).length;
        return `<tr><td><b>${esc(l.nome)}</b></td><td class="num">${a.temCompras?brl(a.compras):'—'}</td><td class="num">${a.vendas?brl(a.vendas):'—'}</td><td class="num"><span class="tag ${st(a.cmvCompras)}">${evPct(a.cmvCompras)}</span></td><td class="num">${evPct(a.cmvTeo)}</td><td class="num">${d==null?'—':(d>0?'+':'')+nf1.format(d)+' p.p.'}</td><td class="num">${np||'—'}</td></tr>`}).join('')}</tbody></table></div>
      <p class="small muted mt">O CMV de compras oscila com o ritmo de compra (uma compra grande no fim do mês sobe o número). Para o CMV real, entra a variação do estoque (contagem). O teórico usa todos os produtos vendidos no mês (Colibri, dia a dia) e o custo atual das fichas. A Butantã não está no Colibri, então fica sem teórico.</p></div>`:''}
    <div class="grid g2 mt">
      <div class="card"><h3>Compras por grupo <small>${mesTxt(M)} · ${EV.loja?lojaNome(EV.loja):'rede'}</small></h3>
        ${grupos.length?`<div class="tbl-wrap"><table><thead><tr><th>Grupo</th><th class="num">Compras</th><th class="num">% das compras</th><th class="num">% da venda</th><th class="num">${mesTxt(M1)}</th></tr></thead><tbody>
        ${grupos.map(([g,v])=>`<tr><td>${esc(g)}</td><td class="num">${brl(v)}</td><td class="num">${evPct(A.compras?v/A.compras*100:null)}</td><td class="num">${evPct(A.vendas?v/A.vendas*100:null)}</td><td class="num">${B.porGrupo[g]!=null?brl(B.porGrupo[g]):'—'}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Sem compras no mês.</div>'}</div>
      <div class="card"><h3>Perdas lançadas no EverLoja <small>${mesTxt(M)}</small></h3>
        ${perdas.length?`<div class="tbl-wrap"><table><thead><tr><th>Data</th>${EV.loja?'':'<th>Loja</th>'}<th>Tipo</th><th>Observação</th><th>Nº</th></tr></thead><tbody>${perdas.slice(0,40).map(p=>`<tr><td>${p.data?fmtD(p.data).slice(0,5):'—'}</td>${EV.loja?'':`<td>${esc(lojaNome(p.loja_id))}</td>`}<td>${esc(p.tipo||'')}</td><td>${esc(p.obs||'')}</td><td>${esc(p.numero)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small muted mt">${perdas.length} lançamento(s). O EverLoja mostra a perda por lançamento; os itens e valores de cada perda ficam no detalhe de cada uma.</p>`:'<div class="empty">Nenhuma perda lançada no mês.</div>'}</div>
    </div>
    ${P.gestor?`
    <div class="card mt"><h3>Insumo a insumo: comprado × consumo teórico <small>${mesTxt(M)} · ${EV.loja?lojaNome(EV.loja):'rede'} · consumo = pratos vendidos × fichas, abrindo molhos e preparos</small></h3>
      ${ins.length?`<div class="tbl-wrap"><table><thead><tr><th>Insumo</th><th>Grupo</th><th class="num">Comprado</th><th class="num">Consumo teórico</th><th class="num">Diferença</th><th class="num">Comprado ÷ teórico</th><th class="num">Diferença em R$</th></tr></thead><tbody>
      ${ins.slice(0,30).map(o=>`<tr><td><b>${esc(o.nome)}</b>${o.ev&&o.ev.size?`<div class="small muted">${esc([...o.ev].slice(0,2).join(' · '))}</div>`:''}</td><td class="small">${esc(o.grupo||'')}</td><td class="num">${evQ(o.comp,o.um)}</td><td class="num">${evQ(o.teo,o.um)}</td><td class="num">${(o.dq>0?'+':'')+evQ(o.dq,o.um)}</td><td class="num"><span class="tag ${o.pct==null?'':Math.abs(o.pct)<=10?'ok':Math.abs(o.pct)<=25?'warn':'bad'}">${o.pct==null?'—':(o.pct>0?'+':'')+nf0.format(o.pct)+'%'}</span></td><td class="num">${o.dv==null?'—':(o.dv>0?'+':'')+brl(o.dv)}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted mt">Ordem: maior diferença em R$ (pelo preço médio pago no mês). Acima do teórico: estoque formado, perda, porção maior que a ficha ou venda que não passou pelo caixa. Abaixo: consumo de estoque anterior ou compra fora do EverLoja. ${naoComprados?`${naoComprados} insumo(s) das fichas não tiveram compra no mês (vieram de estoque ou da cozinha central).`:''}${parcial?' Mês em andamento: compras e vendas ainda incompletas.':''}</p>`:'<div class="empty">Sem cruzamento possível no mês: precisa das compras do EverLoja e da saída de produtos da loja.</div>'}</div>
    <div class="card mt"><h3>Preço médio dos principais insumos <small>os 20 de maior gasto em ${mesTxt(M)} · ${EV.loja?lojaNome(EV.loja):'rede'}</small></h3>
      ${top.length?`<div class="tbl-wrap"><table><thead><tr><th>Insumo</th><th>Fornecedor(es)</th><th class="num">Comprado</th><th class="num">Gasto</th><th class="num">Preço médio</th><th class="num">${mesTxt(M1)}</th><th class="num">Variação</th></tr></thead><tbody>
      ${top.map(o=>`<tr><td><b>${esc(o.nome)}</b></td><td class="small">${esc([...o.forn].slice(0,2).join(', '))}</td><td class="num">${evQ(o.q,o.um)}</td><td class="num">${brl(o.v)}</td><td class="num">${o.pm!=null?'R$ '+nf2.format(o.pm):'—'}</td><td class="num">${o.pm1!=null?'R$ '+nf2.format(o.pm1):'—'}</td><td class="num">${o.var==null?'—':`<span class="tag ${o.var<=0?'ok':o.var<=5?'warn':'bad'}">${o.var>0?'+':''}${nf1.format(o.var)}%</span>`}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Sem compras no mês.</div>'}</div>
    ${Object.keys(A.semFicha).length?`<p class="small muted mt">Produtos vendidos sem ficha técnica (fora do CMV teórico): ${Object.entries(A.semFicha).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([n,v])=>esc(n)+' ('+brlK(v)+')').join(', ')}.</p>`:''}`
    :'<div class="card mt"><div class="small muted">O detalhe item a item (preços pagos e consumo por insumo) é visível só para a gestão.</div></div>'}`;
  animateKpis($('#evKpis'));
  $('#evLoja').onchange=e=>{EV.loja=e.target.value;renderCmvEver()};
  $('#evMes').onchange=e=>{EV.mes=e.target.value;renderCmvEver()};
}
