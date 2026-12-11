/* =====================================================================
   Pedido sugerido · hortifruti e ovos (Estoque e CMV › Pedido sugerido)
   Entregas segunda, quarta e sexta. Consumo das últimas 5 semanas:
   compras do EverLoja + estoque da contagem do início − estoque da contagem do fim,
   dividido pela venda do período (R$ 1.000). Aplicado à venda média de cada dia da
   semana das últimas 4 semanas, nos dias que cada entrega cobre, com margem.
   ===================================================================== */
const PED={loja:null,c:null,carregando:null,margem:0.10};
const PED_ITENS=[ // ordem da lista, código da contagem e como reconhecer na nota do EverLoja
  ['Ovos Label Rouge','ovos','200031',d=>/LABEL ROUGE/.test(d)],
  ['Cebolinha','kg','200075',d=>/CEBOLINHA/.test(d)],
  ['Brócolis','kg','200071',d=>/BROCOL/.test(d)],
  ['Cenoura','kg','200076',d=>/CENOURA/.test(d)],
  ['Cebola branca','kg','200074',d=>/CEBOLA/.test(d)&&!/ROXA/.test(d)&&!/CEBOLINHA/.test(d)],
  ['Batata','kg','200069',d=>/BATATA/.test(d)],
  ['Berinjela japonesa','kg','200070',d=>/BERINJELA/.test(d)],
  ['Repolho','kg','200092',d=>/REPOLHO/.test(d)],
  ['Ervilha torta','kg','200081',d=>/ERVILHA/.test(d)],
  ['Coentro','kg','200077',d=>/COENTRO/.test(d)],
  ['Cebola roxa','kg','200100',d=>/CEBOLA ROXA/.test(d)],
  ['Pepino japonês','kg','200086',d=>/PEPINO/.test(d)],
  ['Limão tahiti','kg','200084',d=>/LIMAO/.test(d)],
  ['Cogumelo shiitake','kg','200079',d=>/SHI+.?TAKE/.test(d)],
  ['Cogumelo Paris','kg','200078',d=>/PARIS/.test(d)],
  ['Pimenta de cheiro','kg','200087',d=>/PIMENTA DE CHEIRO/.test(d)],
  ['Pimenta dedo-de-moça','kg','200088',d=>/DEDO DE MOCA|^PIMENTA VERMELHA/.test(d)],
  ['Vagem holandesa','kg','200094',d=>/VAGEM/.test(d)],
  ['Alho descascado','kg','200067',d=>/ALHO/.test(d)&&!/PORO/.test(d)],
  ['Gengibre','kg','200082',d=>/GENGIBRE/.test(d)],
  ['Abacaxi','kg',null,d=>/ABACAXI/.test(d)],
  ['Laranja','kg',null,d=>/LARANJA/.test(d)]];
const PED_ENTREGAS=[{k:'seg',n:'Segunda',dw:1,cob:'segunda e terça',dias:[1,2]},{k:'qua',n:'Quarta',dw:3,cob:'quarta e quinta',dias:[3,4]},{k:'sex',n:'Sexta',dw:5,cob:'sexta, sábado e domingo',dias:[5,6,0]}];
const pedNorm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
const pedItemDe=ds=>{const d=pedNorm(ds); if(/MACARR|ESPAGUETE|EDAMAME|CALDO/.test(d)) return null; if(/^OVO|\bOVOS?\b/.test(d)&&!/LABEL ROUGE/.test(d)) return null; const it=PED_ITENS.find(i=>i[3](d)); return it?it[0]:null};
const pedArred=(v,un)=>v<=0?0:un==='ovos'?Math.ceil(v/30)*30:Math.max(.5,Math.ceil(v*2)/2);
const pedFmt=(v,un)=>v==null?'—':un==='ovos'?Math.round(v).toLocaleString('pt-BR'):nf1.format(v).replace(',0','');

async function pedCarregar(){
  if(PED.c) return PED.c; if(PED.carregando) return PED.carregando;
  PED.carregando=(async()=>{
    const desde=addDia(isoHoje(),-56), cods=PED_ITENS.map(i=>i[2]).filter(Boolean);
    const [cont,comp]=await Promise.all([
      pagTudo(o=>sb.from('estoque_contagens').select('loja_id,data,cod,secao,qtd,fator,inventario',o).gte('data',desde).eq('inventario',false).order('data')),
      pagTudo(o=>sb.from('everloja_compras').select('loja_id,data,ds_item,qtd_base,v_total,grupo,subgrupo',o).gte('data',desde).order('data'))]);
    PED.c={cont:cont.filter(x=>cods.includes(String(x.cod))||/^HORT/i.test(x.secao||'')),comp:comp.filter(x=>pedItemDe(x.ds_item))};
    PED.carregando=null; return PED.c})();
  return PED.carregando;
}
function pedVendas(id,ini,fim){ // [ini, fim]
  return (S.db.vendas_diarias||[]).filter(r=>r.loja_id===id&&!r.demo&&r.data>=ini&&r.data<=fim).map(r=>({d:r.data,v:(+r.salao||0)+(+r.delivery||0)})).filter(r=>r.v>0);
}
function pedCalcular(id){
  const c=PED.c, hoje=isoHoje();
  const cont=c.cont.filter(x=>x.loja_id===id&&x.data<hoje), datas=uniq(cont.map(x=>x.data)).sort();
  if(!datas.length) return {erro:'Sem contagem de estoque nas últimas semanas para esta loja.'};
  const d1=datas.at(-1), alvo=addDia(d1,-35);
  let d0=datas.filter(d=>d<=addDia(alvo,3)&&d>=addDia(alvo,-3)).sort((a,b)=>Math.abs(new Date(a)-new Date(alvo))-Math.abs(new Date(b)-new Date(alvo)))[0]||null;
  const ini=d0||alvo, dias=Math.round((new Date(d1)-new Date(ini))/864e5);
  const vend=pedVendas(id,ini,addDia(d1,-1)), vTot=sum(vend,r=>r.v), diasVenda=vend.length;
  if(!vTot) return {erro:'Sem vendas no portal para o período das contagens.'};
  const fator=diasVenda&&diasVenda<dias?diasVenda/dias:1; // loja sem venda registrada em parte do período
  const temHort=d=>cont.some(x=>x.data===d&&/^HORT/i.test(x.secao||''));
  const qCont=(d,cod)=>{const r=cont.filter(x=>x.data===d&&String(x.cod)===cod); return r.length?sum(r,x=>(+x.qtd||0)*(+x.fator||1)):null};
  // média de venda por dia da semana nas últimas 4 semanas (até ontem)
  const v4=pedVendas(id,addDia(hoje,-28),addDia(hoje,-1)), dowM=[0,1,2,3,4,5,6].map(w=>{const x=v4.filter(r=>new Date(r.d+'T12:00').getDay()===w); return x.length?sum(x,r=>r.v)/x.length:0});
  const linhas=PED_ITENS.map(([nome,un,cod])=>{
    const cp=c.comp.filter(x=>x.loja_id===id&&x.data>=ini&&x.data<d1&&pedItemDe(x.ds_item)===nome);
    const compras=sum(cp,x=>+x.qtd_base||0), valor=sum(cp,x=>+x.v_total||0);
    let adj=0, ajustado=false;
    if(cod&&d0){const e0=qCont(d0,cod), e1=qCont(d1,cod);
      if(e0!=null&&e1!=null){adj=e0-e1;ajustado=true}
      else if(un==='kg'&&!/200078|200079/.test(cod)&&temHort(d0)&&temHort(d1)){adj=(e0||0)-(e1||0);ajustado=true}}
    const cons=Math.max(0,compras+adj)*fator;
    if(!cons) return null;
    const porMil=cons/vTot*1000, dia=cons/(diasVenda||dias);
    const ped={}; PED_ENTREGAS.forEach(e=>{ped[e.k]=porMil*sum(e.dias,w=>dowM[w])/1000*(1+PED.margem)});
    const e1=cod?qCont(d1,cod):null;
    return {nome,un,cod,compras,valor,adj,ajustado,cons,dia,porMil,ped,est:e1};
  }).filter(Boolean);
  return {d0,d1,ini,dias,vTot,diasVenda,fator,dowM,linhas};
}
function pedProxima(){ // entrega de hoje, ou a próxima
  const w=new Date(isoHoje()+'T12:00').getDay();
  return PED_ENTREGAS.find(e=>e.dw===w)||PED_ENTREGAS.find(e=>e.dw>w)||PED_ENTREGAS[0];
}
const pedEstKey=(id,e)=>`fbPed|${id}|${isoHoje()}|${e}`;
function pedEstLer(id,e){try{return JSON.parse(localStorage.getItem(pedEstKey(id,e))||'{}')}catch(x){return {}}}
function pedEstGravar(id,e,o){try{localStorage.setItem(pedEstKey(id,e),JSON.stringify(o))}catch(x){}}

async function renderPedido(){
  const el=$('#cm-ped'); if(!el) return;
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id));
  if(!PED.loja||!lojas.some(l=>l.id===PED.loja)) PED.loja=(lojas[0]||{}).id;
  if(!PED.c){el.innerHTML='<div class="card"><div class="empty">Carregando compras, contagens e vendas…</div></div>'; await pedCarregar()}
  const id=PED.loja, R=pedCalcular(id), prox=pedProxima();
  PED.ent=PED.ent||prox.k; const E=PED_ENTREGAS.find(e=>e.k===PED.ent)||prox;
  const head=`<div class="card" style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;padding:12px 14px">
    <label class="f">Loja<select class="inp" id="pedLoja" style="min-width:170px">${optLojas(lojas,id)}</select></label>
    <div class="subnav" id="pedEnt" style="margin:0">${PED_ENTREGAS.map(e=>`<button data-e="${e.k}" class="${e.k===E.k?'on':''}">${e.n}${e.k===prox.k?' · próxima':''}</button>`).join('')}</div>
    <div class="actions" style="margin:0 0 0 auto"><button class="btn sm" id="pedCsv">Exportar CSV</button><button class="btn sm" id="pedImp">Imprimir</button></div></div>`;
  if(R.erro){el.innerHTML=head+`<div class="card mt"><div class="empty">${esc(R.erro)}</div></div>`;pedLigar(el,null,E);return}
  const est=pedEstLer(id,E.k), dm=R.dowM, cobV=sum(E.dias,w=>dm[w]);
  const kpis=`<div class="grid g4 mt">
    ${kpi(`Pedido de ${E.n.toLowerCase()}`,R.linhas.length,'int',`cobre ${E.cob}`)}
    ${kpi('Venda prevista no período',cobV,'brl','média das últimas 4 semanas')}
    ${kpi('Ovos no pedido',(R.linhas.find(l=>l.un==='ovos')||{ped:{}}).ped[E.k]!=null?pedArred(R.linhas.find(l=>l.un==='ovos').ped[E.k],'ovos'):null,'int','bandejas de 30')}
    ${kpi('Base do consumo',R.vTot,'brl',`vendas de ${fmtD(R.ini).slice(0,5)} a ${fmtD(addDia(R.d1,-1)).slice(0,5)}`)}</div>`;
  const rows=R.linhas.map((l,i)=>{const s=pedArred(l.ped[E.k],l.un), e=est[l.nome], pedir=e==null||e===''?s:pedArred(Math.max(0,l.ped[E.k]*1-(+e||0)),l.un);
    return `<tr><td><b>${esc(l.nome)}</b></td><td class="muted">${l.un}</td><td class="num">${pedFmt(s,l.un)}</td>
      <td class="num"><input class="inp sm" type="number" min="0" step="${l.un==='ovos'?30:0.5}" data-pest="${esc(l.nome)}" value="${e==null?'':e}" placeholder="—" style="width:84px;text-align:right"></td>
      <td class="num"><b class="ped-pedir">${pedFmt(pedir,l.un)}</b></td>
      <td class="num muted">${pedFmt(l.dia,l.un==='ovos'?'ovos':'kg')}</td>
      <td class="num muted">${l.est!=null?pedFmt(l.est,l.un):'—'}</td></tr>`}).join('');
  const tbl=`<div class="card mt"><h3>Pedido sugerido · ${esc(lojaNome(id))} · entrega de ${E.n.toLowerCase()} <small>preencha o estoque de agora: a coluna Pedir desconta sozinha</small></h3>
    <div class="tbl-wrap"><table id="tPed"><tr><th>Item</th><th>Un.</th><th class="num">Sugerido</th><th class="num">Estoque agora</th><th class="num">Pedir</th><th class="num">Consumo por dia</th><th class="num">Última contagem</th></tr>${rows}</table></div>
    <div class="small muted mt">Consumo = compras do EverLoja de ${fmtD(R.ini)} a ${fmtD(addDia(R.d1,-1))}${R.d0?' ± estoque das contagens de '+fmtD(R.d0)+' e '+fmtD(R.d1):''}, dividido pela venda do período e aplicado à venda média de cada dia da semana das últimas 4 semanas (${E.cob}), com ${Math.round(PED.margem*100)}% de margem. Ovos arredondados em bandejas de 30; o resto de meio em meio quilo.${R.fator<1?` A loja tem venda registrada em ${R.diasVenda} dos ${R.dias} dias do período, e o consumo foi ajustado a esses dias.`:''} Última contagem: ${fmtD(R.d1)}.</div></div>`;
  el.innerHTML=head+kpis+tbl;
  if(typeof animateKpis==='function') animateKpis(el);
  pedLigar(el,R,E);
}
function pedLigar(el,R,E){
  const s=el.querySelector('#pedLoja'); if(s) s.onchange=()=>{PED.loja=s.value;renderPedido()};
  el.querySelectorAll('#pedEnt [data-e]').forEach(b=>b.onclick=()=>{PED.ent=b.dataset.e;renderPedido()});
  if(!R) return;
  const id=PED.loja;
  el.querySelectorAll('[data-pest]').forEach(inp=>inp.oninput=()=>{const o=pedEstLer(id,E.k); if(inp.value==='') delete o[inp.dataset.pest]; else o[inp.dataset.pest]=+inp.value; pedEstGravar(id,E.k,o);
    const l=R.linhas.find(x=>x.nome===inp.dataset.pest), sug=pedArred(l.ped[E.k],l.un), v=inp.value===''?sug:pedArred(Math.max(0,l.ped[E.k]-(+inp.value||0)),l.un);
    inp.closest('tr').querySelector('.ped-pedir').textContent=pedFmt(v,l.un)});
  const linhasCsv=()=>{const o=pedEstLer(id,E.k); return R.linhas.map(l=>{const sug=pedArred(l.ped[E.k],l.un), e=o[l.nome]; return [l.nome,l.un,sug,e??'',e==null?sug:pedArred(Math.max(0,l.ped[E.k]-(+e||0)),l.un),l.dia.toFixed(2)]})};
  el.querySelector('#pedCsv').onclick=()=>csv(`pedido-${id}-${E.k}-${isoHoje()}.csv`,[['Item','Un.','Sugerido','Estoque agora','Pedir','Consumo por dia']].concat(linhasCsv()));
  el.querySelector('#pedImp').onclick=()=>{const w=window.open('','_blank'); if(!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Pedido ${esc(lojaNome(id))}</title><style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}td.n,th.n{text-align:right}</style>
      <h2>Pedido de hortifruti e ovos · ${esc(lojaNome(id))}</h2><p>Entrega de ${E.n.toLowerCase()} (cobre ${E.cob}) · ${fmtD(isoHoje())}</p>
      <table><tr><th>Item</th><th>Un.</th><th class="n">Pedir</th></tr>${linhasCsv().map(r=>`<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td class="n"><b>${pedFmt(r[4],r[1])}</b></td></tr>`).join('')}</table>`);
    w.document.close(); w.focus(); w.print()};
}
