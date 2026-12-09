/* ================= CMV · Painel de entradas e saídas (EverLoja × Colibri × fichas técnicas × cozinha central) =================
   Entradas: compras por item do EverLoja (everloja_compras / everloja_notas / everloja_resumo) e o valor que a cozinha central
             (FGLR) manda para cada loja (cmv_central, lançado pela gestão — as proteínas não passam pelo EverLoja da loja).
   Saídas:   produtos vendidos no PDV (colibri_dado rel 'prod', dia a dia; MyDash onde faltar) × fichas técnicas (cozinha_conteudo / cozinha_custos).
   CMV correto (de compras) = (compras de mercadoria da loja + central) ÷ venda do mês. Sem a variação de estoque (contagem), é o CMV de compras.
   CMV teórico = Σ pratos vendidos × custo da ficha ÷ venda. Diferença = o que comprou a mais do que as fichas consomem. */
const EV = {mes:null, loja:'', c:null, carregando:null, busca:'', fam:''};
const evNorm = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()
  .replace(/beringela/g,'berinjela').replace(/kiwpie/g,'kewpie').replace(/roisin/g,'hoisin')
  .replace(/[·\-–]/g,' ').replace(/(\d)\s+g\b/g,'$1g').replace(/\s+/g,' ').trim();
// o PDV corta o nome em 30 letras: sem nome exato, aceita a ficha que começa igual (se só uma começar assim)
function evFicha(c,nome){const n=evNorm(nome); if(c.porNome[n]) return c.porNome[n]; if(String(nome).length<28||n.length<15) return null; const ks=Object.keys(c.porNome).filter(k=>k.startsWith(n)); return ks.length===1?c.porNome[ks[0]]:null}
const EV_IMPOSTO = 0.084;   // preço do PDV é bruto: o CMV do prato é sobre a venda líquida (−8,4%)
// manutenção (peças, serviços, equipamentos e utensílios) tem aba própria e não aparece no CMV
const ehManut = x => (x.grupo||'')==='MANUTENCAO'||/COMPRA (MANUTENCAO|UTENSILIOS)/.test(x.familia||'');
const ehCmv = x => /INSUMOS|EMBALAGENS|BEBIDAS|ALIMENTOS/.test(x.grande_grupo||'') && !/FUNCIONARIO/.test(x.grupo||'');
const evCap = s => String(s||'').toLowerCase().replace(/^(mp|ma|na|s)-/,'').replace(/(^|[\s/(])([a-zà-ú])/g,(m,a,b)=>a+b.toUpperCase());

function evInvalidar(){EV.c=null}
async function evCarregar(){
  if(EV.c) return EV.c; if(EV.carregando) return EV.carregando;
  EV.carregando=(async()=>{
    const desde=addMes(ymOf(isoHoje()),-5);
    const q=(t,f,cols='*')=>pagTudo(opt=>{let r=sb.from(t).select(cols,opt); return f?f(r):r});
    const buscar=()=>Promise.all([
      q('everloja_resumo'), P.gestor?q('everloja_compras',r=>r.gte('mes',desde).order('id')):Promise.resolve([]),
      P.gestor?q('everloja_notas',r=>r.gte('mes',desde).order('loja_id').order('numero').order('serie').order('fornecedor')):Promise.resolve([]),
      q('everloja_perdas',r=>r.gte('data',iniMes(desde)).order('loja_id').order('numero')), q('cmv_central',r=>r.gte('mes',desde)),
      sb.from('cozinha_conteudo').select('chave,dados').then(r=>r.data||[]),
      P.gestor?sb.from('cozinha_custos').select('chave,dados').then(r=>r.data||[]):Promise.resolve([]),
      q('mydash_produtos',r=>r.gte('periodo',desde).lte('periodo','9999-12').like('periodo','____-__').order('loja_id').order('periodo').order('produto')),
      q('colibri_dado',r=>r.eq('rel','prod').gte('data',iniMes(desde)).order('data').order('loja_id'),'loja_id,data,x'),
      P.gestor?q('estoque_contagens',r=>r.gte('data',iniMes(addMes(desde,-1))).order('data').order('loja_id').order('item')):Promise.resolve([]),
      q('central_envios',r=>r.gte('data',iniMes(addMes(ymOf(isoHoje()),-8))).order('loja_id').order('aba').order('produto'),'loja_id,data,aba,secao,produto,embalagem,enviado,lote,recebido'),
      P.gestor?q('everloja_contagens',r=>r.gte('data',iniMes(addMes(desde,-1))).order('loja_id').order('nr').order('cd_item'),'loja_id,nr,data,nome,cd_item,ds_item,um,qtd'):Promise.resolve([]),
      q('everloja_perdas_itens',r=>r.order('loja_id').order('numero').order('linha'),'loja_id,numero,linha,codigo,descricao,qtd')]);
    // cópia local (IndexedDB): abre o CMV na hora com os dados da última visita e troca pelos novos assim que chegam
    let raw=EV.fresco, doCache=false; EV.fresco=null;
    if(!raw){try{const ck=await idbOp('readonly',st=>st.get('ev')); if(ck&&ck.v===2&&ck.uid===(S.user&&S.user.id)&&Date.now()-ck.t<864e5){raw=ck.raw; doCache=true}}catch(e){}}
    const guardar=r=>idbOp('readwrite',st=>st.put({v:2,t:Date.now(),uid:S.user&&S.user.id,raw:r},'ev')).catch(()=>{});
    if(!raw){raw=await buscar(); guardar(raw)}
    if(doCache) setTimeout(()=>buscar().then(r=>{guardar(r); EV.fresco=r; EV.c=null; return evCarregar()}).then(c=>P.gestor&&typeof evSincSemanas==='function'?evSincSemanas().catch(()=>{}):null).then(()=>{if(['cmv','manut','dre'].includes(S.tab)&&RENDER[S.tab]){const f=document.activeElement; if(f&&/INPUT|SELECT|TEXTAREA/.test(f.tagName)) return; const y=scrollY; Promise.resolve(RENDER[S.tab]()).then(()=>scrollTo(0,y)).catch(()=>{})}}).catch(e=>console.warn('CMV em segundo plano',e)),300);
    const [res,comp,notas,per,centralMan,cont,cust,prodMd,prodCol,contg,envios,evcont,perIt]=raw;
    const ct={}; cont.forEach(r=>ct[r.chave]=r.dados); const cu={}; cust.forEach(r=>cu[r.chave]=r.dados);
    const fichas=ct.fichas||[], itens=ct.itens||{}, fid={}; fichas.forEach(f=>fid[f.id]=f);
    const porNome={}; fichas.filter(f=>f.t==='a').forEach(f=>porNome[evNorm(f.n)]=f);
    // saída de produtos: Colibri dia a dia (todos os itens) somado no mês; o MyDash (só a curva principal) completa onde o Colibri não tem
    const agg={}; prodCol.forEach(r=>{const m=String(r.data).slice(0,7); (r.x||[]).forEach(([g,cod,nome,qt,v])=>{const k=r.loja_id+'|'+m+'|'+nome; const o=agg[k]||(agg[k]={loja_id:r.loja_id,periodo:m,produto:nome,grupo:g,qtd:0,valor:0,fonte:'colibri'}); o.qtd+=+qt||0; o.valor+=+v||0})});
    const temCol=new Set(Object.values(agg).map(o=>o.loja_id+'|'+o.periodo));
    const prod=Object.values(agg).concat(prodMd.filter(p=>!temCol.has(p.loja_id+'|'+p.periodo)).map(p=>({...p,grupo:p.categoria||p.grupo||'',fonte:'mydash'})));
    // data de cada compra: vem da nota recebida
    const dNota={}; notas.forEach(n=>dNota[n.loja_id+'|'+n.numero]=n.data); comp.forEach(x=>{if(!x.data) x.data=dNota[x.loja_id+'|'+x.nota]||null});
    // de-para dos itens de compra do EverLoja para os insumos das fichas: {cd_everloja:[cod_ficha, fator para a unidade da ficha]}
    const mapa=ct.everloja_mapa||{};
    EV.carregando=null;
    const custoItem=cu.itens||{}, custoFicha=cu.fichas||{};
    // custo unitário de um item da Cozinha: custo do insumo; sem ele, custo da ficha de produção ÷ rendimento
    const custoDe=cod=>{if(!cod)return null; const v=+custoItem[cod]; if(v) return v; const it=itens[cod]; if(it&&it.f!=null&&+custoFicha[it.f]) return +custoFicha[it.f]/(+(fid[it.f]||{}).r||1); return null};
    // contagens de estoque (planilhas ESTOQUE <LOJA>), valorizadas pelo custo atual da Cozinha
    const cont2=contg.map(x=>{const cu=custoDe(x.cod), f=+x.fator||1, v=cu!=null?(+x.qtd||0)*f*cu:null, qp=x.qtd_planilha!=null?+x.qtd_planilha:+x.qtd||0; return {...x,custo:cu,valor:v,valorPlan:cu!=null?qp*f*cu:null,ajustado:x.ajuste==='ajustado pelo EverLoja',corrigido:x.ajuste==='corrigido pelo padrão das contagens',central:!!x.cod&&(x.cod.length<=3||x.cod==='200129')}});
    // envios da cozinha central (Requerimento Lojas): quantidade enviada × embalagem → unidade da Cozinha × custo atual
    const env=envios.map(x0=>{const aj=EV_ENV_AJUSTE.find(a=>a.aba===x0.aba&&a.re.test(x0.produto)&&x0.enviado==null), x=aj?{...x0,enviado:aj.enviado,estimado:aj.obs}:x0;
      const m=evCentralMap(x.produto), it=m&&m.cod?itens[m.cod]:null, u=it?it.u:(m&&m.u)||'', q=m&&m.q!=null?m.q:m&&(m.cod||m.u)?evEmbalagem(x.embalagem,u,m.pad):null;
      let cu=m&&m.cod?custoDe(m.cod):null, prov=m&&m.nota&&cu!=null?`${m.nota} (R$ ${nf2.format(cu)}/${u})`:null;
      if(m&&m.prov&&(cu==null||m.forca)){const pv=m.prov({comp,custoDe,itens}); if(pv&&pv.v){cu=pv.v; prov=pv.fonte}}
      const qb=q!=null&&x.enviado!=null?q*(+x.enviado):null; return {...x,mes:String(x.data).slice(0,7),cod:m?m.cod||null:null,fora:!!(m&&m.fora),u,qb,custo:cu,prov,valor:qb!=null&&cu!=null?qb*cu:null}});
    // central por loja e mês: soma dos envios valorizados; sem envios, vale o valor lançado à mão (cmv_central)
    const cenAgg={}; env.filter(x=>!x.fora&&x.valor!=null).forEach(x=>{const k=x.loja_id+'|'+x.mes; cenAgg[k]=(cenAgg[k]||0)+x.valor});
    const central=Object.entries(cenAgg).map(([k,v])=>{const [loja_id,mes]=k.split('|');return {loja_id,mes,valor:v,fonte:'envios'}}).concat(centralMan.filter(m=>!cenAgg[m.loja_id+'|'+m.mes]).map(m=>({...m,fonte:'manual'})));
    return EV.c={_cache:doCache,evcont,perIt,res,comp,notas,per,central,centralMan,env,prod,prodDia:prodCol,fichas,itens,fid,porNome,mapa,custoFicha,custoItem,custoDe,cont:cont2};
  })();
  return EV.carregando;
}
// abre a ficha em insumos de compra, atravessando as produções intermediárias (molhos, preparos)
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
  const lojasCompra=new Set(res.map(r=>r.loja_id).concat(comp.map(x=>x.loja_id)));
  const compras=res.length?sum(res,r=>+(r.compras_cmv??r.compras)||0):sum(comp.filter(ehCmv),x=>+x.v_total||0);
  const comprasTotal=res.length?sum(res,r=>+r.compras||0):sum(comp,x=>+x.v_total||0);
  const cen=c.central.filter(x=>ids.includes(x.loja_id)&&x.mes===mes), central=sum(cen,x=>+x.valor||0), lojasCentral=new Set(cen.map(x=>x.loja_id));
  // saídas × fichas
  const prod=c.prod.filter(x=>ids.includes(x.loja_id)&&x.periodo===mes);
  let vProd=0,vFicha=0,custoTeo=0; const teo={}, semFicha={}, pratos={}, gruposV={};
  prod.forEach(p=>{const v=+p.valor||0, q=+p.qtd||0; vProd+=v; const f=evFicha(c,p.produto), g=p.grupo||'Outros';
    const go=gruposV[g]||(gruposV[g]={g,qtd:0,v:0,custo:0,vf:0}); go.qtd+=q; go.v+=v;
    const k=f?'f'+f.id:'n'+p.produto, o=pratos[k]||(pratos[k]={nome:f?f.n:p.produto,grupo:g,f,qtd:0,v:0,custo:null}); o.qtd+=q; o.v+=v;
    if(!f){if(v>0)semFicha[p.produto]=(semFicha[p.produto]||0)+v;return}
    vFicha+=v; go.vf+=v; const cf=+c.custoFicha[f.id]; if(cf){custoTeo+=cf*q; go.custo+=cf*q; o.custo=(o.custo||0)+cf*q} evExplode(f,q,teo,c)});
  const lojasProd=new Set(prod.map(p=>p.loja_id)), idsP=ids.filter(i=>lojasProd.has(i));
  const vendasP=sum(idsP,id=>lojaStats(id,mes).fat||0);
  const comprasP=sum(idsP,id=>{const r=c.res.find(x=>x.loja_id===id&&x.mes===mes);return (r?+(r.compras_cmv??r.compras)||0:sum(comp.filter(x=>x.loja_id===id&&ehCmv(x)),x=>+x.v_total||0))+sum(cen.filter(x=>x.loja_id===id),x=>+x.valor||0)});
  // compras por insumo (com o de-para para os insumos das fichas)
  const porItem={}; comp.forEach(x=>{const mp=c.mapa[x.cd_item], k=mp?String(mp[0]):'ev:'+x.cd_item, fat=mp?(+mp[1]||1):1, it=mp?c.itens[k]:null;
    const o=porItem[k]||(porItem[k]={cod:k,nome:it?it.n:x.ds_item,um:it?it.u:x.um,grupo:x.grupo,sub:x.subgrupo,q:0,v:0,forn:new Set(),ev:new Set(),n:0}); o.q+=(+x.qtd_base||0)*fat; o.v+=+x.v_total||0; o.n++; o.ev.add(x.ds_item); if(x.fornecedor)o.forn.add(x.fornecedor)});
  c.env.filter(x=>ids.includes(x.loja_id)&&x.mes===mes&&x.cod&&!x.fora&&x.qb!=null).forEach(x=>{const k=x.cod, it=c.itens[k]||{}; const o=porItem[k]||(porItem[k]={cod:k,nome:it.n||x.produto,um:it.u,grupo:'COZINHA CENTRAL',sub:'',q:0,v:0,forn:new Set(),ev:new Set(),n:0}); o.q+=x.qb; o.v+=x.valor||0; o.n++; o.ev.add(x.produto); o.forn.add('Cozinha central')});
  const porGrupo={}; res.forEach(r=>Object.entries(r.por_grupo||{}).forEach(([g,v])=>porGrupo[g]=(porGrupo[g]||0)+(+v||0)));
  // estoque contado: inventário do dia 1 do mês (inicial) e do dia 1 do mês seguinte (final); mês em andamento usa a última contagem
  const est=evEstoque(c,ids,mes);
  const dEst=est.ok?(est.ei.loja-est.ef.loja)+(lojasCentral.size?(est.ei.central-est.ef.central):0):0;
  const cmvCorreto=vendas&&lojasCompra.size?(compras+central+dEst)/vendas*100:null;
  return {vendas,compras,comprasTotal,central,lojasCentral,lojasCompra,cmvCompras:vendas&&lojasCompra.size?compras/vendas*100:null,cmvCorreto,
    custoTeo,cmvTeo:vendasP&&custoTeo?custoTeo/vendasP*100:null,cmvComprasP:vendasP?comprasP/vendasP*100:null,idsP,
    est,dEst,cobertura:vProd?vFicha/vProd*100:null,vProd,teo,porItem,porGrupo,semFicha,lojasProd,pratos,gruposV,comp,temCompras:!!lojasCompra.size};
}
// CMV semanal real (aba "CMV semanal"): de uma contagem de segunda (ou do domingo anterior) até a da segunda seguinte.
// Compras do EverLoja pela data da nota + envios da central + estoque contado (loja e itens da central), vendas do dia a dia
// e teórico pelas saídas do Colibri × custo das fichas. Grava em cmv_contagens (o que a aba CMV semanal lê).
function evSemanas(c){
  const out=[], wd=d=>new Date(d+'T12:00').getDay();
  uniq(c.cont.map(x=>x.loja_id)).forEach(id=>{
    const ds=uniq(c.cont.filter(x=>x.loja_id===id).map(x=>x.data)).sort(), seg={};
    ds.forEach(d=>{const w=wd(d); const s=w===1?d:w===0?addDia(d,1):null; if(s&&(!seg[s]||w===1)) seg[s]=d});
    const segs=Object.keys(seg).sort(), val=d=>sum(c.cont.filter(x=>x.loja_id===id&&x.data===d),x=>x.valor||0);
    for(let i=0;i<segs.length-1;i++){
      const s=segs[i], s2=segs[i+1]; if(s2!==addDia(s,7)) continue;
      // a semana só fecha quando já existe a contagem da segunda seguinte: assim a contagem final já foi conferida pelas vizinhas
      // e as compras e envios da central da semana já entraram
      const prov=!seg[addDia(s2,7)];   // sem a contagem da segunda seguinte: semana provisória (aparece marcada e se atualiza sozinha)
      const dI=seg[s], dF=seg[s2], fim=addDia(dF,-1), dentro=d=>d&&d>=dI&&d<=fim;
      const vendas=(lojaStatsPer(id,dI,fim)||{}).fat||0; if(!vendas) continue;
      const compras=sum(c.comp.filter(x=>x.loja_id===id&&dentro(x.data)&&ehCmv(x)),x=>+x.v_total||0);
      const central=sum(c.env.filter(x=>x.loja_id===id&&dentro(String(x.data))&&!x.fora),x=>x.valor||0);
      if(!compras) continue; // semana sem compras do EverLoja carregadas: não dá para fechar o CMV
      // compras do EverLoja só valem a partir da primeira nota carregada da loja: semana que começa antes fica de fora
      const iniComp=c.comp.filter(x=>x.loja_id===id&&x.data).reduce((m,x)=>!m||x.data<m?x.data:m,null); if(!iniComp||dI<iniComp) continue;
      let custoTeo=0, vProd=0; c.prodDia.filter(r=>r.loja_id===id&&dentro(String(r.data))).forEach(r=>(r.x||[]).forEach(([g,cod,nome,qt,v])=>{vProd+=+v||0; const f=evFicha(c,nome), cf=f?+c.custoFicha[f.id]:0; if(cf) custoTeo+=cf*(+qt||0)}));
      out.push({loja_id:id,semana:s,vendas:Math.round(vendas*100)/100,cmv_teorico:vProd?Math.round(custoTeo/vendas*1e4)/100:null,
        estoque_inicial:Math.round(val(dI)*100)/100,compras:Math.round((compras+central)*100)/100,transf_entrada:0,transf_saida:0,devolucoes:0,
        estoque_final:Math.round(val(dF)*100)/100,responsavel:'Automático · EverLoja + central + contagens',demo:false,
        obs:`${prov?'Provisória · ':''}Contagens ${fmtD(dI).slice(0,5)} → ${fmtD(dF).slice(0,5)} · compras EverLoja ${brl(compras)} · cozinha central ${brl(central)}`});
    }
  });
  // loja sem saída de produtos do PDV (Butantã, só iFood): teórico = média das outras lojas na mesma semana (a coluna é obrigatória)
  out.filter(r=>r.cmv_teorico==null).forEach(r=>{const o=out.filter(x=>x.semana===r.semana&&x.cmv_teorico!=null); if(o.length){r.cmv_teorico=Math.round(sum(o,x=>x.cmv_teorico)/o.length*100)/100; r.obs+=' · teórico = média das outras lojas (sem saída de produtos do PDV)'}});
  return out.filter(r=>r.cmv_teorico!=null);
}
let EV_SINC=null;
async function evSincSemanas(){
  if(!P.gestor) return; if(EV_SINC) return EV_SINC;
  EV_SINC=(async()=>{try{
    const c=await evCarregar(); if(c._cache){EV_SINC=null; return 0} // cópia local: só grava quando os dados novos chegarem
    const novas=evSemanas(c), atual=S.db.cmv_contagens||[];
    const mudou=novas.filter(n=>{const a=atual.find(x=>x.loja_id===n.loja_id&&x.semana===n.semana); return !a||a.demo||a.responsavel!==n.responsavel||/^Provis/.test(a.obs||'')!==/^Provis/.test(n.obs||'')||['vendas','cmv_teorico','estoque_inicial','compras','estoque_final'].some(k=>Math.abs((+a[k]||0)-(+n[k]||0))>0.5)});
    // semana lançada à mão por alguém continua valendo: só atualiza as automáticas ou as de demonstração
    const up=mudou.filter(n=>{const a=atual.find(x=>x.loja_id===n.loja_id&&x.semana===n.semana); return !a||a.demo||a.responsavel===n.responsavel});
    // semanas automáticas que deixaram de fechar (ex.: contagem corrigida) saem da lista
    const sobra=atual.filter(a=>a.responsavel==='Automático · EverLoja + central + contagens'&&!novas.some(n=>n.loja_id===a.loja_id&&n.semana===a.semana));
    try{if(typeof evSincMes==='function') await evSincMes(c)}catch(e){console.warn('cmv_mes',e)}
    if(!up.length&&!sobra.length) return 0;
    if(up.length){const {error}=await sb.from('cmv_contagens').upsert(up,{onConflict:'loja_id,semana'}); if(error){console.warn('cmv semanal',error.message);return 0}}
    for(const a of sobra){const {error}=await sb.from('cmv_contagens').delete().eq('id',a.id); if(error) console.warn('cmv semanal',error.message)}
    await load(['cmv_contagens']); if(typeof cmSub!=='undefined'&&cmSub==='sem'&&$('#cm-sem')&&$('#cm-sem').classList.contains('on')) renderCMV();
    return up.length+sobra.length}catch(e){console.warn('cmv semanal',e);return 0}})();
  return EV_SINC;
}
// inventário do dia 1: quando a loja contou no dia 31 ou no dia 2, vale essa contagem
const evDataPerto=(ds,alvo)=>ds.includes(alvo)?alvo:ds.includes(addDia(alvo,1))?addDia(alvo,1):ds.includes(addDia(alvo,-1))?addDia(alvo,-1):null;
function evEstoque(c,ids,mes){
  const lojas=ids.filter(id=>c.cont.some(x=>x.loja_id===id)); if(!lojas.length) return {ok:false,lojas:[]};
  const ini=iniMes(mes), prox=iniMes(addMes(mes,1));
  const datas=id=>uniq(c.cont.filter(x=>x.loja_id===id).map(x=>x.data)).sort();
  const soma=(id,d)=>{const L=c.cont.filter(x=>x.loja_id===id&&x.data===d);return {loja:sum(L.filter(x=>!x.central),x=>x.valor||0),central:sum(L.filter(x=>x.central),x=>x.valor||0),linhas:L}};
  const ei={loja:0,central:0}, ef={loja:0,central:0}, det=[]; let ok=true, parcial=false;
  lojas.forEach(id=>{const ds=datas(id); const dI=evDataPerto(ds,ini); let dF=evDataPerto(ds,prox);
    if(!dF){const ult=ds.filter(d=>d>(dI||ini)&&d<prox).pop(); if(ult){dF=ult;parcial=true}}
    if(!dI||!dF){ok=false;return}
    const a=soma(id,dI), b=soma(id,dF); ei.loja+=a.loja; ei.central+=a.central; ef.loja+=b.loja; ef.central+=b.central; det.push({id,dI,dF,a,b})});
  const serie=uniq(c.cont.filter(x=>lojas.includes(x.loja_id)).map(x=>x.data)).sort().map(d=>({d,loja:sum(c.cont.filter(x=>lojas.includes(x.loja_id)&&x.data===d&&!x.central),x=>x.valor||0),central:sum(c.cont.filter(x=>lojas.includes(x.loja_id)&&x.data===d&&x.central),x=>x.valor||0),inv:c.cont.some(x=>lojas.includes(x.loja_id)&&x.data===d&&x.inventario)}));
  return {ok:ok&&det.length===lojas.length,lojas,ei,ef,det,parcial,serie,completo:lojas.length===ids.length};
}
// produto do Requerimento Lojas → código da Cozinha (pad: unidades por embalagem quando a planilha não informa)
const EV_CENTRAL=[[/FUNCION/,null,1],[/^CAIXA (5 ?LT|FAT)/,null,1],[/CALDO DE PORCO/,'500'],[/CALDO DE COGUMELO/,'501'],[/MOLHO AGRIDOCE/,'518'],[/MOLHO MISSO/,'520'],[/MOLHO ORANGE/,'522'],[/MOLHO TONKATSU/,'524'],[/MARINADA SHOGAYA/,'516'],[/PASTA VERMELHA/,'529'],[/PASTA VERDE/,'528'],[/MOLHO NOODLES/,'521'],[/MOLHO TARE/,'523'],[/HOISIN/,'519'],
  [/PANCETTA/,'527'],[/CAMARAO/,'502'],[/CHICKEN/,'503'],[/COSTELA/,'506'],[/FILE MIGNON/,'507'],[/FRANGO DE ARROZ/,'508'],[/KARAAGE/,'200129',0.85],[/KATSU SANDO/,'510'],[/PORCO DE ARROZ/,'530'],[/PORK BELLY/,'531'],[/WAGYU SHOGAYAKI/,'535'],[/WAGYU/,'538'],[/^(?!.*PAPEL).*MANTEIGA/,'200037'],[/SUNOMONO/,'533'],[/MAIONESE BASE CHILI/,'200119'],
  [/COOKIE BRANCO/,'504'],[/COOKIE PRETO/,'505'],[/MOUSSE/,'526'],[/MIX (DE )?SHOYU/,'539'],[/BROTO DE BETERRABA/,'200072'],[/BROTO/,'200073'],[/GUARDANAPO/,'400021'],[/KEWPIE/,'200099'],[/KIMCHI/,'200042'],[/GYOZA WAGYU/,'200110'],[/GYOZA/,'200103'],[/PAO BAO/,'200098'],[/EDAMAME/,'200080']];
// Complemento (dez/26): itens da planilha que não tinham ligação com a Cozinha. Ordem importa: a primeira regra que casar vale.
// fora = não entra no CMV (comida e café da equipe, caixas plásticas reutilizáveis, material de limpeza e escritório).
// prov = custo provisório enquanto o item não tem custo na Cozinha: preço médio pago pelas outras lojas no EverLoja no período,
//        ou custo médio de itens parecidos da central. Aparece marcado como "custo provisório" no portal.
const evPrecoComp=(re,rot)=>({comp})=>{const L=comp.filter(x=>re.test(String(x.ds_item||'').toUpperCase())&&+x.qtd_base>0&&+x.v_total>0); if(!L.length) return null;
  const v=sum(L,x=>+x.v_total)/sum(L,x=>+x.qtd_base), ls=uniq(L.map(x=>x.loja_id)).length, ds=L.map(x=>x.data).filter(Boolean).sort();
  return {v,fonte:`${rot}: preço médio pago por ${ls} loja(s) no EverLoja${ds.length?` de ${fmtD(ds[0]).slice(0,5)} a ${fmtD(ds[ds.length-1]).slice(0,5)}`:''} (R$ ${nf2.format(v)})`}};
const evMediaCod=(cods,mult,rot)=>({custoDe})=>{const vs=cods.map(k=>custoDe(k)).filter(v=>v>0); if(!vs.length) return null; const v=sum(vs,x=>x)/vs.length*mult; return {v,fonte:`${rot} (R$ ${nf2.format(v)})`}};
const EV_CENTRAL2=[
  // fora do CMV: comida e café da equipe, caixas plásticas reutilizáveis, limpeza, EPI e material de escritório
  [/FUNCION|^CAI[XC]AS? ?(DE )?\d|CAIXAS? (BRANCAS? )?VAZADAS?|ETIQUETA (VALIDADE|QUICK|MANUAL)|FITA ADESIVA|PAPEL TO[LA]+HA|PAPEL HIGIEN|FILTRO DE CAF|^CAFE\b|^SUCO\b|MARGARINA|^PAO\b|LEITE|LUVA|MASCARA|STRE?TCH|MARMITA|ISOPOR|MERLUZA|TILAPIA|COXAO MOLE|LINGUICA|PALETA|COXA S|PASSARINHO|HAMB|CARNE MOIDA|COPA LOMBO|^ACEM|EMPANADO|KIBE|SASSAMI|PERNIL|ALMO[MN]DEGA|TORRESMO|MOLHO DE TOMATE|SASS?MI|VAZDA|DUREX|BOBINA/,{fora:true}],
  // embalagens e adesivos (antes dos insumos: "ADESIVO MAYO CURRY" não é curry)
  [/EMBALAGEM (DE )?COOKIE/,{cod:'400004'}],
  [/ADESIVO.*GEMA/,{cod:'400032',pad:1000}],[/ADESIVO.*AJITAMA/,{cod:'400033',pad:1000}],[/ADESIVO.*ORANGE/,{cod:'400035',pad:1000}],[/ADESIVO.*GYOZA/,{cod:'400037',pad:1000}],
  [/ADESIVO TAMPA LOGO/,{cod:'400016',pad:1000}],[/ADESIVO LACRE|^LACRE/,{cod:'400009',pad:1000}],
  [/^ADESIVO/,{u:'un',pad:1000,prov:evMediaCod(['400016','400026','400031','400032','400033','400035'],1,'Adesivo pelo custo médio dos adesivos de tampa da Cozinha, rolo de 1.000')}],
  [/KRAFT BOWL? MOLHO/,{cod:'400007',pad:1}],[/TAMPA BOWL? MOLHO/,{cod:'400012',pad:1}],[/KRAFT BOWL? GRANDE/,{cod:'400005',pad:1}],[/KRAFT BOWL? MEDIO/,{cod:'400006',pad:1}],[/KRAFT BOWL? PEQUENO/,{cod:'400008',pad:1}],
  [/TAMPA BOWL? GRANDE/,{cod:'400010',pad:1}],[/TAMPA BOWL? MEDIO/,{cod:'400011',pad:1}],[/TAMPA BOWL? PEQUENO/,{cod:'400013',pad:1}],
  [/CAIXA (DE )?CHI?C?K?EN SANDO/,{cod:'400000',pad:100}],[/CAIXA (DE )?KATSU SANDO/,{cod:'400001',pad:100}],[/CAIXA (DE )?VEGGIE SANDO/,{cod:'400002',pad:100}],
  [/GUARDANAPO/,{cod:'400021',pad:2000}],[/PAPEL MANTEIGA/,{cod:'400023'}],
  [/CAIXA POTE/,{u:'un',pad:2000,prov:evPrecoComp(/POTE (PAPEL )?KRAFT.*(80|90) ?ML/,'Pote 80 ml')}],[/TAMPA POTE/,{u:'un',pad:2000,prov:evPrecoComp(/TAMPA (PT 080|PET 67)/,'Tampa do pote 80 ml')}],
  [/SACO KRAFT/,{u:'un',pad:100,prov:evPrecoComp(/SACO DE PAPEL KRAFT/,'Saco kraft')}],
  [/GARFO|FACA DESC|COLHER/,{u:'un',pad:1,prov:evPrecoComp(/GARFO REF|TALHER|COLHER DESC/,'Talher descartável')}],
  // insumos com custo na Cozinha
  [/PRE ?MIST[UO]?[RT]A (DE )?TEMPURA|^MISTURA (DE )?TEMPURA/,{cod:'517',pad:30}],
  [/ACUCAR/,{cod:'200022',pad:1}],[/^SAL\b/,{cod:'200058',pad:1}],[/VINAGRE DE ARROZ/,{cod:'200066',pad:1}],[/ARROZ JAPON/,{cod:'200020'}],
  [/PIMENTA COREANA/,{cod:'200055',pad:1}],[/PIMENTA S[IR]+ACHA/,{cod:'200057'}],[/FURIKAKE/,{cod:'200045',pad:20}],[/CURRY/,{cod:'200044',pad:1}],
  [/MOLHO (DE )?OSTRA/,{cod:'200050'}],[/CEBOLA CRISPY/,{cod:'200032'}],[/MACARRAO/,{cod:'200038',pad:0.5}],
  [/OLEO DE GERGELIM/,{cod:'200064',pad:1}],[/^OLEO\b/,{cod:'200065',q:0.9}],
  [/MAIONESE BASE CHIL/,{cod:'200119',pad:1}],
  [/SAKE SECO/,{cod:'200001',pad:5}],[/SAKE|SEKE|SAQUE/,{cod:'200001',q:0.18,nota:'Saquê para o cliente (180 ml) pelo custo por litro do saquê seco da Cozinha'}],
  [/CERVEJA [RT]EMPURA/,{cod:'200097',pad:0.35}],[/CAIXA (DE )?FRITURA/,{cod:'400003',pad:1}],[/PIMENTA DO REINO/,{cod:'200056',pad:1}],[/^CO+C?KIE PRETO/,{cod:'505'}],[/^CO+C?KIE BRANCO/,{cod:'504'}],[/^COSTELA$/,{cod:'506',pad:10}],
  [/GYOZA SUIN/,{cod:'200103',pad:1,forca:true,prov:evPrecoComp(/GYOZA.*SUIN/,'Gyoza suína')}],
  [/CERVEJA ASAHI/,{u:'un',pad:1,prov:evPrecoComp(/CERVEJA.*(LONG NECK|330)/,'Referência: cerveja long neck 330 ml')}],
  [/BROWNIE/,{u:'un',pad:1,prov:evMediaCod(['504','505'],0.06,'Brownie 60 g pelo custo médio por kg dos cookies da central')}],
  [/MOLHO BARRIGA/,{u:'kg',prov:evMediaCod(['518','519','520','521','522','523','524'],1,'Molho barriga pelo custo médio por kg dos molhos da central')}]];
// envio com a quantidade ilegível na planilha: estimado pelo mesmo lote mandado à loja no período
const EV_ENV_AJUSTE=[{aba:'Brooklin Re. 02/10/26',re:/WAGYU \(120/,enviado:3,obs:'quantidade estimada: o Enviado tinha o lote (WAG011026); o Brooklin recebeu 3, 3, 2 e 5 caixas desse lote em outubro (mediana 3)'}];
function evCentralMap(nome){const n=String(nome||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
  for(const [re,o] of EV_CENTRAL2) if(re.test(n)) return o;
  for(const [re,cod,pad] of EV_CENTRAL) if(re.test(n)) return cod?{cod,pad}:{fora:true}; return null}
// embalagem do envio → quantidade na unidade da Cozinha (kg/L ou unidades). Ex.: "Caixa c/ 20 pacotes c/ 500g" = 10 kg ou 20 un
function evEmbalagem(emb,u,pad){const e=String(emb||'').toLowerCase().replace(/\./g,'').replace(',','.'); const ns=[...e.matchAll(/c\/\s*(\d+(?:\.\d+)?)/g)].map(m=>+m[1]);
  const w=e.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|quilo|g|gr|gramas|ml|l|lt|litro)\b/); let kg=null; if(w){const v=+w[1]; kg=/^(g|gr|gramas|ml)$/.test(w[2])?v/1000:v}
  let cont=ns.filter((x,i)=>!(w&&i===ns.length-1&&String(x)===w[1]));
  if(!w&&ns.length>=2&&ns[ns.length-1]>=50){kg=ns[ns.length-1]/1000; cont=ns.slice(0,-1)}   // "c/ 250" sem unidade = gramas
  let un=cont.length?cont.reduce((a,b)=>a*b,1):null;
  if(/kg|^l$|lt|litro/i.test(u||'')){ if(kg!=null) return (un||1)*kg; return pad||null }
  if(un!=null) return un; return pad||(kg!=null?1:null)}
const evPct=v=>v==null||!isFinite(v)?'—':nf1.format(v)+'%';
const evQ=(v,u)=>{if(v==null)return '—';u=String(u||'').toLowerCase();if(Math.abs(v)<1&&v!==0&&/^(kg|l|lt|litro)$/.test(u))return nf0.format(v*1000)+(u==='kg'?' g':' ml');return (Math.abs(v)>=100?nf0.format(v):Math.abs(v)<10?nf2.format(v).replace(/,?0+$/,''):nf1.format(v))+(u?' '+u:'')};
const evBar=(v,max,cls='')=>`<span class="ev-bar ${cls}"><i style="width:${max?Math.max(1.5,Math.min(100,v/max*100)):0}%"></i></span>`;
// custo: subir é ruim (vermelho); venda: subir é bom (passe bom=true)
const evVar=(a,b,bom)=>a==null||!b?'':`<span class="ev-var ${(a>b)!==!!bom?'up':'dn'}">${a>b?'▲':'▼'} ${nf0.format(Math.abs(a/b-1)*100)}%</span>`;

function evCentralHtml(c,ids,M,M1,onde,lojas){
  const E=c.env.filter(x=>ids.includes(x.loja_id)&&x.mes===M), E1=c.env.filter(x=>ids.includes(x.loja_id)&&x.mes===M1);
  if(!E.length) return `<div class="card mt"><h3>Cozinha central <small>${esc(onde)} · ${mesTxt(M).toLowerCase()}</small></h3><div class="empty">Sem envios da cozinha central lidos para ${mesTxt(M).toLowerCase()}. Eles vêm da planilha Requerimento Lojas (coluna Enviado de cada aba).</div></div>`;
  const ok=E.filter(x=>!x.fora&&x.valor!=null), fora=E.filter(x=>x.fora), sem=E.filter(x=>!x.fora&&x.valor==null);
  const porLoja=lojas.filter(l=>ids.includes(l.id)).map(l=>{const L=ok.filter(x=>x.loja_id===l.id);return {l,v:sum(L,x=>x.valor),n:uniq(E.filter(x=>x.loja_id===l.id).map(x=>x.aba)).length,v1:sum(E1.filter(x=>x.loja_id===l.id&&!x.fora),x=>x.valor||0),venda:lojaStats(l.id,M).fat||0}}).filter(o=>o.n);
  const prod={}; ok.forEach(x=>{const k=x.cod; const o=prod[k]||(prod[k]={n:(c.itens[k]||{}).n||x.produto,u:x.u,q:0,v:0,cx:0}); o.q+=x.qb||0; o.v+=x.valor||0; o.cx+=+x.enviado||0});
  const pl=Object.values(prod).sort((a,b)=>b.v-a.v), mx=Math.max(1,...pl.map(o=>o.v)), tot=sum(ok,x=>x.valor);
  return `<div class="card mt"><h3>Cozinha central · o que chegou da FGLR <small>${esc(onde)} · ${mesTxt(M).toLowerCase()} · planilha Requerimento Lojas, valorizado pelo custo das fichas</small></h3>
    <div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">Envios</th><th class="num">Valor recebido</th><th class="num">% da venda</th><th class="num hm">${mesTxt(M1)}</th></tr></thead><tbody>
    ${porLoja.map(o=>`<tr><td><b>${esc(o.l.nome)}</b></td><td class="num">${o.n}</td><td class="num"><b>${brl(o.v)}</b></td><td class="num">${o.venda?evPct(o.v/o.venda*100):'—'}</td><td class="num hm">${o.v1?brl(o.v1):'—'}</td></tr>`).join('')}</tbody></table></div>
    <div class="ev-forn mt">${pl.slice(0,16).map(o=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(o.n)}</b><small class="muted">${nf0.format(o.cx)} caixa(s)/pacote(s) · ${evQ(o.q,o.u)}</small></span><span class="num">${brl(o.v)}</span>${evBar(o.v,mx)}</div>`).join('')}</div>
    ${(()=>{const ms=uniq(c.env.map(x=>x.mes)).sort().slice(-8); const ls=lojas.filter(l=>ids.includes(l.id)&&c.env.some(x=>x.loja_id===l.id)); if(ms.length<2) return '';
      const val=(l,m)=>sum(c.env.filter(x=>x.loja_id===l&&x.mes===m&&!x.fora),x=>x.valor||0);
      return `<details class="ev-d mt"><summary><span class="ev-n"><b>Histórico da central</b> <span class="small muted">valor enviado por loja e mês · % da venda</span></span><span></span></summary><div class="tbl-wrap" style="padding:0 10px 10px"><table class="ev-t"><thead><tr><th>Mês</th>${ls.map(l=>`<th class="num">${esc(l.nome)}</th>`).join('')}<th class="num">Rede</th></tr></thead><tbody>
      ${ms.slice().reverse().map(m=>{const t=sum(ls,l=>val(l.id,m)), vt=sum(ls,l=>lojaStats(l.id,m).fat||0); return `<tr><td>${mesTxt(m)}</td>${ls.map(l=>{const v=val(l.id,m), vd=lojaStats(l.id,m).fat||0; return `<td class="num">${v?brl(v):'—'}${v&&vd?`<div class="small muted">${evPct(v/vd*100)}</div>`:''}</td>`}).join('')}<td class="num"><b>${t?brl(t):'—'}</b>${t&&vt?`<div class="small muted">${evPct(t/vt*100)}</div>`:''}</td></tr>`}).join('')}
      </tbody></table></div></details>`})()}
    <p class="small muted mt">Total da central no mês: ${brl(tot)}. Conta: quantidade enviada × itens por caixa (da coluna Embalagem) × custo atual da ficha na Cozinha.${fora.length?` Fora do CMV (comida da equipe, caixas): ${uniq(fora.map(x=>x.produto)).slice(0,6).map(esc).join(', ')}.`:''}${(()=>{const pv=E.filter(x=>x.prov&&x.valor!=null); if(!pv.length) return ''; const g={}; pv.forEach(x=>{const k=x.prov; g[k]=(g[k]||0)+x.valor}); return ` <b>Custo provisório</b> (até ganhar custo na Cozinha): ${Object.entries(g).map(([f,v])=>esc(f)+' → '+brl(v)).join('; ')}.`})()}${(()=>{const es=E.filter(x=>x.estimado); return es.length?` <b>Quantidade estimada:</b> ${es.map(x=>esc(x.produto.trim())+' ('+esc(x.aba)+'): '+esc(x.estimado)).join('; ')}.`:''})()}${sem.length?` Sem custo e sem referência nas outras lojas: ${uniq(sem.map(x=>x.produto.trim())).slice(0,10).map(esc).join(', ')}.`:''} Karaage sem embalagem na planilha: considerado pacote de 5 porções (0,85 kg).</p></div>`;
}
/* ---------- Faltas de estoque por grupo: o que entrou, o que as fichas dizem que saiu e o que a contagem mostrou ----------
   consumo real = estoque inicial + entradas (central + compras do EverLoja pelo de-para) − estoque final contado
   consumo pela ficha = pratos vendidos no PDV × ficha técnica (nível loja: as produções da central chegam prontas, não abrem)
   real > ficha → sumiu (porção acima, desperdício, perda sem lançamento, refeição de funcionário, desvio)
   real < ficha → vendeu mais do que entrou: chegou mercadoria fora da planilha da central/EverLoja (ou a ficha está maior que o porcionado)
   ficha explica menos de 25% do uso → uso fora da ficha (ex.: óleo de fritura): ou falta ficha, ou é uso operacional */
const EV_GRUPOS_EST=['Proteínas','Ovos','Congelados','Resfriados (molhos e caldos)','Hortifruti','Pães','Secos e mercearia','Sobremesas','Embalagens'];
function evGrupoEst(cod){
  cod=String(cod); const n=+cod;
  if(['200031','200111','200112'].includes(cod)) return 'Ovos';
  if(/^(502|503|506|507|508|510|527|530|531|534|535|538)$/.test(cod)||cod==='200129'||(n>=200004&&n<=200019)||['200115','200116','200117','200155','200164'].includes(cod)) return 'Proteínas';
  if(['200103','200110','200080','200098'].includes(cod)) return 'Congelados';
  if(/^(500|501|514|516|518|519|520|521|522|523|524|528|529|533|539)$/.test(cod)||['200042','200037','200099','200119','200035'].includes(cod)) return 'Resfriados (molhos e caldos)';
  if(/^(504|505|526|600)$/.test(cod)) return 'Sobremesas';
  if(cod==='200029') return 'Pães';
  if(n>=200067&&n<=200100) return 'Hortifruti';
  if(n>=400000) return 'Embalagens';
  return 'Secos e mercearia';
}
function evFaltas(c,ids,mes){
  const ini=iniMes(mes), prox=iniMes(addMes(mes,1)), lojas=[], itens=[];
  ids.forEach(id=>{
    const ds=uniq(c.cont.filter(x=>x.loja_id===id).map(x=>x.data)).sort();
    const dI=evDataPerto(ds,ini); let dF=evDataPerto(ds,prox), parcial=false;
    if(!dF){const u=ds.filter(d=>d>(dI||ini)&&d<prox).pop(); if(u){dF=u;parcial=true}}
    if(!dI||!dF) return;
    const dentro=d=>!!d&&d>=dI&&d<dF, it={}, o=cod=>it[cod]||(it[cod]={loja_id:id,cod,ei:0,ef:0,cen:0,ev:0,evV:0,teo:0,cI:false,cF:false,pratos:{}});
    c.cont.filter(x=>x.loja_id===id&&x.cod&&(x.data===dI||x.data===dF)).forEach(x=>{const q=(+x.qtd||0)*(+x.fator||1), r=o(String(x.cod)); if(x.data===dI){r.ei+=q;r.cI=true} else {r.ef+=q;r.cF=true}});
    c.env.filter(x=>x.loja_id===id&&dentro(String(x.data))&&x.cod&&!x.fora&&x.qb!=null).forEach(x=>{o(String(x.cod)).cen+=x.qb});
    c.comp.filter(x=>x.loja_id===id&&dentro(x.data)).forEach(x=>{const m=c.mapa[x.cd_item]; if(!m) return; const r=o(String(m[0])); r.ev+=(+x.qtd_base||0)*(+m[1]||1); r.evV+=+x.v_total||0});
    let vProd=0, vFicha=0;
    c.prodDia.filter(r=>r.loja_id===id&&dentro(String(r.data))).forEach(r=>(r.x||[]).forEach(([g,cd,nome,qt,v])=>{vProd+=+v||0; const f=evFicha(c,nome); if(!f) return; vFicha+=+v||0; const q=+qt||0;
      (f.ins||[]).concat(f.emb||[]).forEach(([k,qq])=>{const r=o(String(k)), u=q*(+qq||0); r.teo+=u; r.pratos[f.n]=(r.pratos[f.n]||0)+u})}));
    // loja sem saída de produtos do PDV (ex.: Butantã, só iFood) não tem consumo pela ficha: fica fora para não virar tudo "sumiu"
    if(!vProd){lojas.push({id,dI,dF,parcial,semProd:true});return}
    lojas.push({id,dI,dF,parcial,cobertura:vFicha/vProd});
    Object.values(it).forEach(r=>{const cu=c.custoDe(r.cod); r.custo=cu; r.grupo=evGrupoEst(r.cod); r.nome=(c.itens[r.cod]||{}).n||r.cod; r.u=(c.itens[r.cod]||{}).u||'';
      r.entra=r.cen+r.ev; r.ok=r.cI&&r.cF; r.real=r.ei+r.entra-r.ef; r.dif=r.real-r.teo;
      const giro=Math.max(r.ei+r.entra,r.teo,r.ef);
      r.tipo=!r.ok||cu==null?'fora':(giro>0&&Math.abs(r.dif)>giro*1.05&&r.real<0)?'conferir':(r.real>0&&r.teo<=r.real*0.25)?'semficha':Math.abs(r.dif)<=Math.max(r.teo*0.02,0.0001)?'ok':r.dif>0?'falta':'sobra';
      r.vReal=cu!=null?Math.max(r.real,0)*cu:null; r.vTeo=cu!=null?r.teo*cu:null; r.valor=cu!=null?r.dif*cu:null;
      itens.push(r)});
  });
  const conta=itens.filter(r=>['falta','sobra','ok','semficha'].includes(r.tipo));
  const tot=xs=>({n:xs.length,sumiu:sum(xs.filter(r=>r.tipo==='falta'),r=>r.valor),semRegistro:-sum(xs.filter(r=>r.tipo==='sobra'),r=>r.valor),semFicha:sum(xs.filter(r=>r.tipo==='semficha'),r=>r.vReal),
    teo:sum(xs.filter(r=>r.tipo!=='semficha'),r=>r.vTeo), real:sum(xs.filter(r=>r.tipo!=='semficha'),r=>r.vReal)});
  const grupos=EV_GRUPOS_EST.map(g=>({g,...tot(conta.filter(r=>r.grupo===g)),itens:conta.filter(r=>r.grupo===g)})).filter(g=>g.n);
  const semProd=lojas.filter(l=>l.semProd).map(l=>l.id); lojas.splice(0,lojas.length,...lojas.filter(l=>!l.semProd));
  return {semProd,lojas,itens,grupos,...tot(conta),porLoja:lojas.map(l=>({...l,...tot(conta.filter(r=>r.loja_id===l.id))})),
    conferir:itens.filter(r=>r.tipo==='conferir'),naoContados:itens.filter(r=>!r.ok&&r.custo!=null&&(r.teo>0||r.entra>0))};
}
/* Perdas por grupo → itens: escolhe o grupo à esquerda e vê os itens que mais perdem à direita (rede soma as lojas) */
const EV_FT={falta:{t:'Sumiu',d:'saiu mais do que as fichas explicam',v:r=>r.valor},sobra:{t:'Sem entrada',d:'vendido sem entrada registrada (central/EverLoja)',v:r=>-r.valor},semficha:{t:'Fora da ficha',d:'usado sem ficha (falta ficha ou uso operacional)',v:r=>r.vReal}};
// detalhe: Desperdício (lançado como perda) · Quebra total (desperdício + sumiu além das fichas + fora da ficha) · Sem entrada (à parte)
function evQuebraItens(){
  const X=EV._F; if(!X) return {desp:[],quebra:[]}; const {F,ids,M}=X, c=EV.c, m={};
  const o=(k,nome,u,grupo)=>m[k]||(m[k]={cod:k,nome,u,grupo,desp:{q:0,v:0},sumiu:{q:0,v:0},fora:{q:0,v:0},v:0,lojas:{},lojasD:{}});
  const lj=(x,id,v)=>{x.lojas[id]=(x.lojas[id]||0)+v};
  if(typeof dpValorar==='function'&&c&&M) dpValorar(c).filter(x=>ids.includes(x.loja_id)&&String(x.data).slice(0,7)===M&&x.valor!=null).forEach(x=>{
    const cz=x.codigo&&c.itens[x.codigo]; const k=cz?String(x.codigo):'P:'+String(x.descricao).trim().toUpperCase();
    const r=o(k,cz?(c.itens[x.codigo].n||x.descricao):evCap(String(x.descricao).toLowerCase()),cz?(c.itens[x.codigo].u||x.un):(x.un||'un'),cz?evGrupoEst(String(x.codigo)):'Pratos prontos');
    r.desp.q+=x.q; r.desp.v+=x.valor; lj(r,x.loja_id,x.valor); r.lojasD[x.loja_id]=(r.lojasD[x.loja_id]||0)+x.valor});
  F.itens.forEach(r0=>{if(r0.tipo==='falta'&&r0.valor>0){const r=o(String(r0.cod),r0.nome,r0.u,r0.grupo); r.sumiu.q+=r0.real-r0.teo; r.sumiu.v+=r0.valor; lj(r,r0.loja_id,r0.valor)}
    else if(r0.tipo==='semficha'&&r0.vReal>0){const r=o(String(r0.cod),r0.nome,r0.u,r0.grupo); r.fora.q+=r0.real; r.fora.v+=r0.vReal; lj(r,r0.loja_id,r0.vReal)}});
  const all=Object.values(m);
  const fin=(xs,val,lk)=>xs.map(x=>({...x,v:val(x),lojasArr:Object.entries(x[lk]).map(([id,v])=>({id,v})).sort((a,b)=>b.v-a.v)})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  return {desp:fin(all,x=>x.desp.v,'lojasD'), quebra:fin(all,x=>x.desp.v+x.sumiu.v+x.fora.v,'lojas')};
}
function evSegHtml(ft){const X=EV._F, F=X.F, Q=evQuebraItens();
  const B=[['desp','Desperdício',sum(Q.desp,x=>x.v),'lançado como perda'],['quebra','Quebra total',sum(Q.quebra,x=>x.v),'desperdício + o que sumiu além das fichas + o usado fora da ficha técnica'],['sobra','Sem entrada',sum(F.itens.filter(r=>r.tipo==='sobra'&&EV_FT.sobra.v(r)>0),EV_FT.sobra.v),EV_FT.sobra.d]];
  return `<div class="ev-seg mt">${B.map(([k,t,v])=>`<button class="${k===ft?'on':''}" data-ft="${k}">${t} <b>${brlK(v)}</b></button>`).join('')}<span class="small muted">${(B.find(b=>b[0]===ft)||B[1])[3]}</span></div>`}
function evQuebraPane(ft){
  const X=EV._F, ids=X.ids, multi=ids.length>1, Q=evQuebraItens(), base=ft==='desp'?Q.desp:Q.quebra;
  const GR=EV_GRUPOS_EST.concat(['Pratos prontos']);
  const grupos=GR.map(g=>{const it=base.filter(x=>x.grupo===g); return {g,it,v:sum(it,x=>x.v),n:it.length}}).filter(g=>g.n).sort((a,b)=>b.v-a.v);
  const total=sum(grupos,g=>g.v), mxG=Math.max(1,...grupos.map(g=>g.v));
  const sel=EV.fg&&grupos.some(g=>g.g===EV.fg)?EV.fg:''; const its=sel?grupos.find(g=>g.g===sel).it:base;
  const lim=EV.fall?its.length:12, mxI=its.length?its[0].v:1;
  const tile=(g,nome,v,sub,on)=>`<button class="ev-gt${on?' on':''}" data-fg="${esc(g)}"><span class="ev-gtn"><b>${esc(nome)}</b><small>${sub}</small></span><span class="ev-gtv">${brl(v)}</span>${evBar(v,g?mxG:Math.max(1,total))}</button>`;
  const parte=(t,p,u)=>p.v>0?`<span>${t} <b>${evQ(p.q,u)}</b> · ${brl(p.v)}${p.q>0?` · R$ ${nf2.format(p.v/p.q)}/${esc(u||'un')}`:''}</span>`:'';
  const linha=(o,i)=>`<div class="ev-ir"><span class="ev-irk">${i+1}</span><span class="ev-irn"><b>${esc(o.nome)}</b><small class="ev-qp">${ft==='desp'?parte('desperdício',o.desp,o.u):[parte('desperdício',o.desp,o.u),parte('sumiu',o.sumiu,o.u),parte('fora da ficha',o.fora,o.u)].filter(Boolean).join(' · ')}${sel?'':` · ${esc(o.grupo)}`}</small>
      ${multi?`<span class="ev-irl">${o.lojasArr.map(l=>`<i>${esc(lojaNome(l.id))} ${l.v>=1000?brlK(l.v).replace(' mil','k'):brl(l.v)}</i>`).join('')}</span>`:''}</span><span class="ev-irv">${brl(o.v)}</span>${evBar(o.v,mxI)}</div>`;
  return `${evSegHtml(ft)}
  ${grupos.length?`<div class="ev-pg mt">
    <div class="ev-gl">${tile('','Todos os grupos',total,`${base.length} itens`,!sel)}${grupos.map(g=>tile(g.g,g.g,g.v,`${g.n} ${g.n>1?'itens':'item'}`,sel===g.g)).join('')}</div>
    <div class="ev-il"><div class="ev-ih"><b>${ft==='desp'?'Itens desperdiçados':'Itens com mais quebra'} · ${esc(sel||'todos os grupos')}</b><span class="small muted">${its.length} itens · ${brl(sum(its,o=>o.v))}</span></div>
      ${its.slice(0,lim).map(linha).join('')}
      ${its.length>12?`<button class="btn sm mt" data-fall="1">${EV.fall?'Mostrar só os 12 maiores':`Mostrar todos os ${its.length}`}</button>`:''}</div>
  </div>`:`<div class="empty mt">Nada nesta categoria no período.</div>`}`;
}
function evPerdasPane(){
  const X=EV._F; if(!X) return ''; let ft0=EV.ft||'quebra'; if(ft0==='falta'||ft0==='semficha') ft0='quebra'; if(ft0!=='sobra') return evQuebraPane(ft0);
  const {F,ids}=X, ft='sobra', T=EV_FT[ft], multi=ids.length>1;
  const doTipo=F.itens.filter(r=>r.tipo===ft&&T.v(r)>0);
  const agrega=xs=>{const m={}; xs.forEach(r=>{const o=m[r.cod]||(m[r.cod]={cod:r.cod,nome:r.nome,u:r.u,grupo:r.grupo,teo:0,real:0,v:0,lojas:[]}); o.teo+=r.teo; o.real+=Math.max(r.real,0); o.v+=T.v(r); o.lojas.push({id:r.loja_id,v:T.v(r)})});
    return Object.values(m).map(o=>({...o,lojas:o.lojas.sort((a,b)=>b.v-a.v)})).sort((a,b)=>b.v-a.v)};
  const grupos=EV_GRUPOS_EST.map(g=>{const xs=doTipo.filter(r=>r.grupo===g), it=agrega(xs), base=F.grupos.find(x=>x.g===g)||{};
    return {g,v:sum(xs,T.v),n:it.length,teo:base.teo||0,real:base.real||0,it}}).filter(g=>g.n).sort((a,b)=>b.v-a.v);
  const total=sum(grupos,g=>g.v), mxG=Math.max(1,...grupos.map(g=>g.v));
  let sel=EV.fg&&grupos.some(g=>g.g===EV.fg)?EV.fg:''; const its=sel?grupos.find(g=>g.g===sel).it:agrega(doTipo);
  const lim=EV.fall?its.length:12, mxI=its.length?its[0].v:1;
  const tile=(g,nome,v,sub,on)=>`<button class="ev-gt${on?' on':''}" data-fg="${esc(g)}"><span class="ev-gtn"><b>${esc(nome)}</b><small>${sub}</small></span><span class="ev-gtv">${brl(v)}</span>${evBar(v,g?mxG:Math.max(1,total))}</button>`;
  const pctAcima=(a,b)=>b>0?Math.round((a-b)/b*100):null;
  const linha=(o,i)=>{const p=pctAcima(o.real,o.teo);
    return `<div class="ev-ir"><span class="ev-irk">${i+1}</span><span class="ev-irn"><b>${esc(o.nome)}</b><small>${ft==='semficha'?`saíram ${evQ(o.real,o.u)}${o.teo?` · fichas explicam ${evQ(o.teo,o.u)}`:' · nenhuma ficha usa'}`:`ficha ${evQ(o.teo,o.u)} → real ${evQ(o.real,o.u)}${p!=null?` <span class="ev-var ${p>0?'up':'dn'}">${p>0?'+':'−'}${nf0.format(Math.abs(p))}%</span>`:''}${(()=>{const d=o.real-o.teo; if(!(Math.abs(d)>0)) return ''; const cu=o.v&&d?Math.abs(o.v/d):null; return ` · <b>${d>0?'perda de ':'faltou entrada de '}${evQ(Math.abs(d),o.u)}</b>${cu?` · R$ ${nf2.format(cu)} por ${esc(o.u||'un')}`:''}`})()}`}${sel?'':` · ${esc(o.grupo)}`}</small>
      ${multi?`<span class="ev-irl">${o.lojas.map(l=>`<i>${esc(lojaNome(l.id))} ${l.v>=1000?brlK(l.v).replace(' mil','k'):brl(l.v)}</i>`).join('')}</span>`:''}</span><span class="ev-irv">${brl(o.v)}</span>${evBar(o.v,mxI)}</div>`};
  return `${evSegHtml(ft)}
  ${grupos.length?`<div class="ev-pg mt">
    <div class="ev-gl">${tile('','Todos os grupos',total,`${its.length&&!sel?its.length:sum(grupos,g=>g.n)} itens`,!sel)}${grupos.map(g=>tile(g.g,g.g,g.v,`${g.n} ${g.n>1?'itens':'item'}${ft==='falta'?(t=>t>0?` · +${nf0.format((sum(g.it,o=>o.real)-t)/t*100)}% acima da ficha`:'')(sum(g.it,o=>o.teo)):''}`,sel===g.g)).join('')}</div>
    <div class="ev-il"><div class="ev-ih"><b>Itens que mais perdem · ${esc(sel||'todos os grupos')}</b><span class="small muted">${its.length} itens · ${brl(sum(its,o=>o.v))}</span></div>
      ${its.slice(0,lim).map(linha).join('')}
      ${its.length>12?`<button class="btn sm mt" data-fall="1">${EV.fall?'Mostrar só os 12 maiores':`Mostrar todos os ${its.length}`}</button>`:''}</div>
  </div>`:`<div class="empty mt">Nada nesta categoria no período.</div>`}`;
}
function evFaltasBind(onMes){
  const pf=$('#evFaltas'); if(!pf) return;
  pf.addEventListener('click',e=>{const b=e.target.closest('[data-fg],[data-ft],[data-fall],[data-fmes]'); if(!b) return;
    if(b.dataset.fmes){onMes(b.dataset.fmes);return}
    if(b.dataset.fg!=null){EV.fg=b.dataset.fg;EV.fall=false} if(b.dataset.ft){EV.ft=b.dataset.ft;EV.fall=false} if(b.dataset.fall) EV.fall=!EV.fall;
    const pg=$('#evPg'); if(pg) pg.innerHTML=evPerdasPane()});
}
function evFaltasHtml(c,ids,M,onde,vendas){
  if(!P.gestor) return '';
  const F=evFaltas(c,ids,M); EV._F={F,ids,M};
  if(!F.lojas.length) return `<div class="card mt"><h3>Onde o estoque está sumindo <small>${esc(onde)}</small></h3><div class="empty">${F.semProd.length?`${esc(F.semProd.map(lojaNome).join(', '))} ainda não tem a saída de produtos do PDV, então não dá para comparar o consumo com as fichas.`:`Precisa do inventário do dia 1 e de uma contagem no fim do mês das lojas de ${esc(onde)}.`}</div></div>`;
  const vL=sum(F.lojas,l=>lojaStats(l.id,M).fat||0)||vendas, pv=v=>vL?` · ${evPct(v/vL*100)} da venda`:'';
  const disp=x=>x.teo?(x.real-x.teo)/x.teo*100:null, dTxt=v=>v==null?'—':`<span class="ev-var ${v>0?'up':'dn'}">${v>0?'+':'−'}${nf0.format(Math.abs(v))}%</span>`;
  const qq=(v,u)=>evQ(v,u), nomeL=id=>ids.length>1?lojaNome(id):'';
  const frase=r=>r.tipo==='falta'?`pela ficha saíam ${qq(r.teo,r.u)}, saíram ${qq(r.real,r.u)}: ${qq(r.dif,r.u)} a mais (${nf0.format(r.teo?r.dif/r.teo*100:0)}% acima da ficha)`
    :r.tipo==='sobra'?`a ficha pede ${qq(r.teo,r.u)}, mas só entraram e saíram do estoque ${qq(r.real,r.u)}: faltam ${qq(-r.dif,r.u)} de entrada registrada`
    :r.tipo==='semficha'?`saíram ${qq(r.real,r.u)}${r.teo?` e as fichas explicam só ${qq(r.teo,r.u)}`:', nenhuma ficha usa'}`:'dentro da ficha';
  const emb=sum(F.itens.filter(r=>r.tipo==='falta'&&r.grupo==='Embalagens'),r=>r.valor);
  const semReg=F.itens.filter(r=>r.tipo==='sobra').sort((a,b)=>a.valor-b.valor).slice(0,8), semF=F.itens.filter(r=>r.tipo==='semficha').sort((a,b)=>b.vReal-a.vReal).slice(0,6);
  const linhaIt=r=>`<tr><td>${esc(r.nome)}${nomeL(r.loja_id)?` <span class="small muted">· ${esc(nomeL(r.loja_id))}</span>`:''}<div class="small muted">${esc(frase(r))}</div></td>
    <td class="num">${qq(r.teo,r.u)}</td><td class="num">${qq(r.real,r.u)}</td><td class="num hm">${dTxt(r.teo?r.dif/r.teo*100:null)}</td>
    <td class="num"><b>${r.tipo==='semficha'?brl(r.vReal):brl(Math.abs(r.valor))}</b><div>${r.tipo==='falta'?'<span class="tag bad">sumiu</span>':r.tipo==='sobra'?'<span class="tag warn">sem entrada</span>':r.tipo==='semficha'?'<span class="tag">fora da ficha</span>':'<span class="tag ok">ok</span>'}</div></td></tr>`;
  const porLoja=F.porLoja.length>1?`<div class="tbl-wrap mt"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">Sumiu</th><th class="num">% da venda</th><th class="num hm">Fora da ficha</th><th class="num hm">Sem entrada registrada</th><th class="num hm">Real × ficha</th></tr></thead><tbody>${F.porLoja.map(l=>{const v=lojaStats(l.id,M).fat||0;
    return `<tr><td><b>${esc(lojaNome(l.id))}</b><div class="small muted">${fmtD(l.dI).slice(0,5)} → ${fmtD(l.dF).slice(0,5)}${l.parcial?' (última contagem)':''} · ${l.cobertura!=null?nf0.format(l.cobertura*100)+'% da venda com ficha':''}</div></td><td class="num"><b>${brl(l.sumiu)}</b></td><td class="num">${v?evPct(l.sumiu/v*100):'—'}</td><td class="num hm">${brl(l.semFicha)}</td><td class="num hm">${brl(l.semRegistro)}</td><td class="num hm">${dTxt(disp(l))}</td></tr>`}).join('')}</tbody></table></div>`:'';
  return `<div class="card mt" id="evFaltas"><h3>Onde o estoque está sumindo <small>${mesTxt(M)} · ${esc(onde)} · consumo real (estoque inicial + entradas − estoque final) × consumo pelas fichas dos pratos vendidos</small></h3>
    <div class="grid ev-k mt">
      ${kpi('Sumiu do estoque',F.sumiu,'brl',`saiu mais do que as fichas explicam${pv(F.sumiu)}${emb?` · ${brlK(emb)} disso é embalagem`:''}`).replace('class="card kpi"','class="card kpi kpi-bad"')}
      ${kpi('Usado fora da ficha',F.semFicha,'brl',semF.length?esc(uniq(semF.map(r=>r.nome.toLowerCase())).slice(0,3).join(', '))+': falta ficha ou é uso operacional':'tudo o que saiu tem ficha')}
      ${kpi('Vendido sem entrada registrada',F.semRegistro,'brl','mercadoria que chegou fora da planilha da central e do EverLoja · deixa o CMV correto menor do que é').replace('class="card kpi"','class="card kpi kpi-warn"')}
    </div>
    ${F.lojas.some(l=>l.parcial)&&M===ymOf(isoHoje())?`<div class="ev-aviso mt"><span>Mês em andamento: contagens de ${esc(uniq(F.lojas.map(l=>fmtD(l.dI).slice(0,5))).join('/'))} até ${esc(uniq(F.lojas.map(l=>fmtD(l.dF).slice(0,5))).join('/'))}. Os valores ainda são de poucos dias.</span><button class="btn sm" data-fmes="${addMes(M,-1)}">Ver ${mesTxt(addMes(M,-1))} fechado</button></div>`:''}
    <div id="evPg">${evPerdasPane()}</div>
    ${porLoja}
    ${semReg.length?`<details class="ev-d mt"><summary><span class="ev-n"><b>Vendido sem entrada registrada</b> <span class="small muted">${semReg.length} itens · onde a entrada não está na planilha da central nem no EverLoja</span></span><span class="ev-v">${brl(F.semRegistro)}</span></summary><div class="tbl-wrap" style="padding:0 10px 10px"><table class="ev-t"><thead><tr><th>Item</th><th class="num">Pela ficha</th><th class="num">Real</th><th class="num hm">Dispersão</th><th class="num">R$</th></tr></thead><tbody>${semReg.map(linhaIt).join('')}</tbody></table></div></details>`:''}
    <p class="small muted mt">Sumiu = porção acima da ficha, desperdício, perda sem lançamento, refeição de funcionário ou desvio. Só entram itens contados no início e no fim do período e com custo na Cozinha${F.naoContados.length?`; ${F.naoContados.length} itens com venda ou entrada ficaram de fora por não estarem nas duas contagens`:''}${F.conferir.length?`; ${F.conferir.length} com unidade ou contagem a conferir (${esc(F.conferir.slice(0,4).map(r=>r.nome).join(', '))})`:''}. As compras do EverLoja entram pelo de-para com os insumos da Cozinha; caixas de sando e bebidas ainda não têm de-para.${F.semProd.length?` ${esc(F.semProd.map(lojaNome).join(', '))} fica de fora: sem saída de produtos do PDV para comparar com as fichas.`:''}</p></div>`;
}
function evEstoqueHtml(c,A,ids,M,onde){
  const E=A.est; if(!P.gestor) return '';
  const semCont=ids.filter(i=>!E.lojas||!E.lojas.includes(i));
  if(!E.lojas||!E.lojas.length) return `<div class="card mt"><h3>Estoque contado <small>${esc(onde)}</small></h3><div class="empty">Sem contagens de estoque no portal para ${esc(onde)}. Hoje entram as planilhas ESTOQUE BROOKLYN e ESTOQUE PERDIZES (inventário do dia 1 e contagens semanais).</div></div>`;
  const ini=iniMes(M);
  // por loja: inventário inicial, final e CMV da loja pelo estoque
  const linhas=E.det.map(d=>{const comp=(c.res.find(x=>x.loja_id===d.id&&x.mes===M)||{}), cpr=+(comp.compras_cmv??comp.compras)||0, cen=(c.central.find(x=>x.loja_id===d.id&&x.mes===M)||{}).valor, v=lojaStats(d.id,M).fat||0;
    const cmvL=cpr+d.a.loja-d.b.loja, cmvT=cen!=null?cmvL+(+cen)+d.a.central-d.b.central:null;
    return `<tr><td><b>${esc(lojaNome(d.id))}</b><div class="small muted">${fmtD(d.dI).slice(0,5)} → ${fmtD(d.dF).slice(0,5)}${d.dF<iniMes(addMes(M,1))?' (última contagem)':''}</div></td><td class="num">${brl(d.a.loja)}<div class="small muted">central ${brlK(d.a.central)}</div></td><td class="num">${brl(d.b.loja)}<div class="small muted">central ${brlK(d.b.central)}</div></td><td class="num">${brl(cpr)}</td><td class="num"><b>${brl(cmvL)}</b><div class="small muted">${v?evPct(cmvL/v*100)+' da venda':''}</div></td><td class="num">${cmvT!=null?`<b>${brl(cmvT)}</b><div class="small muted">${v?evPct(cmvT/v*100):''}</div>`:'<span class="tag warn">lançar central</span>'}</td></tr>`}).join('');
  // evolução das contagens (últimas 10)
  const ser=(E.serie||[]).slice(-10), mx=Math.max(1,...ser.map(x=>x.loja+x.central));
  const serHtml=ser.map(x=>`<div class="ev-dia ev-est" title="${fmtD(x.d)} · loja ${brl(x.loja)} · central ${brl(x.central)}"><div class="ev-cols ev-stack"><i class="s" style="height:${x.central/mx*100}%"></i><i class="c" style="height:${x.loja/mx*100}%"></i></div><span>${fmtD(x.d).slice(0,5)}${x.inv?'*':''}</span></div>`).join('');
  // itens: inicial × final, cobertura pelo consumo teórico
  const lojasE=E.lojas, dIs={}, dFs={}; E.det.forEach(d=>{dIs[d.id]=d.dI;dFs[d.id]=d.dF});
  const it={}; c.cont.filter(x=>lojasE.includes(x.loja_id)&&(x.data===dIs[x.loja_id]||x.data===dFs[x.loja_id])).forEach(x=>{const k=x.cod||x.item; const o=it[k]||(it[k]={n:(c.itens[x.cod]||{}).n||x.item,cod:x.cod,u:(c.itens[x.cod]||{}).u||x.unidade,central:x.central,qi:0,qf:0,vi:0,vf:0,aj:[],cp:[]}); const q=(+x.qtd||0)*(+x.fator||1); if(x.corrigido) o.cp.push(`${fmtD(x.data).slice(0,5)}: planilha ${evQ((+x.qtd_planilha||0)*(+x.fator||1),o.u)} → ${evQ(q,o.u)} (contagens vizinhas ≈ ${evQ((+x.qtd_referencia||0)*(+x.fator||1),o.u)})`); if(x.ajustado) o.aj.push(`${fmtD(x.data).slice(0,5)}: planilha ${evQ((+x.qtd_planilha||0)*(+x.fator||1),o.u)} → EverLoja ${evQ(+x.qtd_everloja,o.u)}`);
    if(x.data===dIs[x.loja_id]){o.qi+=q;o.vi+=x.valor||0} if(x.data===dFs[x.loja_id]){o.qf+=q;o.vf+=x.valor||0}});
  const dias=Math.max(1,Math.min(diasNoMes(M),M===ymOf(isoHoje())?+isoHoje().slice(8)-1:diasNoMes(M)));
  const teoL=evAnalise(c,lojasE,M).teo;
  const ajs=c.cont.filter(x=>lojasE.includes(x.loja_id)&&(x.data===dIs[x.loja_id]||x.data===dFs[x.loja_id])&&x.ajustado), ajImp=sum(ajs,x=>(x.valor||0)-(x.valorPlan||0)), conf=c.cont.filter(x=>lojasE.includes(x.loja_id)&&(x.data===dIs[x.loja_id]||x.data===dFs[x.loja_id])&&x.qtd_everloja!=null).length, mant=c.cont.filter(x=>lojasE.includes(x.loja_id)&&(x.data===dIs[x.loja_id]||x.data===dFs[x.loja_id])&&x.ajuste==='EverLoja diferente; mantida a planilha');
  const cps=c.cont.filter(x=>lojasE.includes(x.loja_id)&&(x.data===dIs[x.loja_id]||x.data===dFs[x.loja_id])&&x.corrigido), cpImp=sum(cps,x=>(x.valor||0)-(x.valorPlan||0));
  const itl=Object.values(it).map(o=>{const t=o.cod?teoL[o.cod]||0:0; return {...o,dv:o.vf-o.vi,cob:t?o.qf/(t/dias):null,susp:(o.qi>0&&o.qf>o.qi*5&&o.vf>300)||(o.qf>0&&o.qi>o.qf*5&&o.vi>300)}}).sort((a,b)=>b.vf-a.vf);
  const susp=itl.filter(o=>o.susp);
  return `<div class="card mt"><h3>Estoque contado <small>planilhas de contagem · ${esc(lojasE.map(lojaNome).join(' e '))} · valorizado pelo custo atual da Cozinha</small></h3>
    ${semCont.length&&!EV.loja?`<p class="small muted">Sem contagens no portal: ${esc(semCont.map(lojaNome).join(', '))}. Para elas o CMV correto fica só com compras e central.</p>`:''}
    ${conf?`<p class="small mt"><b>Contagens conferidas com o EverLoja:</b> ${conf} itens dos inventários têm a contagem lançada no EverLoja; ${ajs.length} estavam diferentes na planilha e foram ajustados pelo EverLoja (efeito de ${ajImp>=0?'+':'−'}${brl(Math.abs(ajImp))} no estoque). ${mant.length?` Em ${mant.length} itens o lançamento do EverLoja estava fora do padrão das contagens da semana anterior e seguinte (ex.: ${esc(mant.slice(0,2).map(x=>((c.itens[x.cod]||{}).n||x.item)+' '+evQ(+x.qtd_everloja,(c.itens[x.cod]||{}).u)+' no EverLoja').join('; '))}), então ficou a planilha.`:''} Onde o EverLoja não tem o item, vale a planilha.</p>`:''}
    ${cps.length?`<p class="small mt"><b>Erros de digitação corrigidos:</b> ${cps.length} itens dos inventários do período destoavam mais de 5× das contagens da semana anterior e da seguinte (ex.: ${esc(cps.slice().sort((a,b)=>Math.abs((b.valor||0)-(b.valorPlan||0))-Math.abs((a.valor||0)-(a.valorPlan||0))).slice(0,3).map(x=>((c.itens[x.cod]||{}).n||x.item)+' '+evQ((+x.qtd_planilha||0)*(+x.fator||1),(c.itens[x.cod]||{}).u||x.unidade)+' → '+evQ((+x.qtd||0)*(+x.fator||1),(c.itens[x.cod]||{}).u||x.unidade)).join('; '))}). Quando mover a vírgula explicava o número, usamos esse valor; senão, a mediana das contagens vizinhas. Efeito de ${cpImp>=0?'+':'−'}${brl(Math.abs(cpImp))} no estoque. A planilha original continua guardada.</p>`:''}
    ${E.ok?`<div class="tbl-wrap mt"><table class="ev-t"><thead><tr><th>Loja</th><th class="num">Estoque inicial</th><th class="num">Estoque final</th><th class="num">Compras (EverLoja)</th><th class="num">CMV da loja pelo estoque</th><th class="num">CMV com a central</th></tr></thead><tbody>${linhas}</tbody></table></div>
    <p class="small muted mt">CMV da loja = estoque inicial + compras − estoque final, só dos itens que a loja compra. CMV com a central = soma também a central lançada e a variação do estoque de produções da central (proteínas, molhos e sobremesas).</p>`
    :`<div class="empty">Falta o inventário do dia 1 de ${mesTxt(M).toLowerCase()} ou uma contagem depois dele para fechar o mês.</div>`}
    <div class="grid g2 mt">
      <div><div class="small muted" style="margin-bottom:6px">Valor do estoque em cada contagem (* inventário do dia 1)</div><div class="ev-dias">${serHtml}</div>
        <div class="small muted mt"><span class="ev-sw c"></span> itens da loja &nbsp; <span class="ev-sw s"></span> produções da central</div></div>
      <div>${susp.length?`<div class="small"><b>Conferir na planilha</b> · quantidades que mudaram mais de 5 vezes entre o inventário inicial e o final:</div><ul class="small ev-susp">${susp.slice(0,8).map(o=>`<li>${esc(o.n)}: ${evQ(o.qi,o.u)} → ${evQ(o.qf,o.u)}</li>`).join('')}</ul>`:'<div class="small muted">Nenhuma quantidade fora do padrão entre o inventário inicial e o final.</div>'}</div>
    </div>
    <details class="ev-d mt"><summary><span class="ev-n"><b>Item a item</b> <span class="small muted">${itl.length} itens contados · inicial × final · cobertura em dias pelo consumo das fichas</span></span><span></span></summary>
      <div class="tbl-wrap" style="padding:0 10px 10px"><table class="ev-t"><thead><tr><th>Item</th><th class="num">Inicial</th><th class="num">Final</th><th class="num">Valor final</th><th class="num">Variação</th><th class="num">Cobertura</th></tr></thead><tbody>
      ${itl.map(o=>`<tr><td>${esc(o.n)}${o.central?' <span class="tag">central</span>':''}${o.aj.length?` <span class="tag ok" title="${esc(o.aj.join(' · '))}">ajustado pelo EverLoja</span><div class="small muted">${esc(o.aj.join(' · '))}</div>`:''}${o.cp.length?` <span class="tag" title="${esc(o.cp.join(' · '))}">corrigido pelo padrão</span><div class="small muted">${esc(o.cp.join(' · '))}</div>`:''}${o.susp?' <span class="tag warn">conferir</span>':''}</td><td class="num">${evQ(o.qi,o.u)}</td><td class="num">${evQ(o.qf,o.u)}</td><td class="num">${o.vf?brl(o.vf):'—'}</td><td class="num">${o.dv?(o.dv>0?'+':'−')+brl(Math.abs(o.dv)):'—'}</td><td class="num">${o.cob!=null?nf0.format(o.cob)+' dias':'—'}</td></tr>`).join('')}
      </tbody></table></div></details></div>`;
}
async function renderCmvEver(){
  const el=$('#cm-ever'); if(!el) return;
  ['#cm-plan','#cm-evl'].forEach(id=>{const pl=$(id); if(pl) pl.innerHTML=''});
  if(!EV.c) el.innerHTML='<div class="card"><div class="empty">Carregando compras do EverLoja, saída de produtos e fichas técnicas…</div></div>';
  const c=await evCarregar();
  const meses=uniq(c.res.map(r=>r.mes).concat(c.comp.map(r=>r.mes)).concat(c.env.map(r=>r.mes))).sort().reverse();
  if(!meses.length){el.innerHTML=`<div class="card"><h3>Painel de CMV <small>entradas e saídas</small></h3><div class="empty">Ainda não há compras do EverLoja no portal. A leitura é feita pelo Claude na sessão do EverLoja (Consultas › Compras Por Item, DANFEs Recebidas e Perdas).</div></div>`;return}
  if(!EV.mes||!meses.includes(EV.mes)) EV.mes=meses.includes(S.mes)?S.mes:meses[0];
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id));
  if(EV.loja&&!lojas.some(l=>l.id===EV.loja)) EV.loja='';
  const ids=EV.loja?[EV.loja]:lojas.map(l=>l.id), M=EV.mes, M1=addMes(M,-1);
  const A=evAnalise(c,ids,M), B=evAnalise(c,ids,M1);
  const hoje=isoHoje(), parcial=M===ymOf(hoje), onde=EV.loja?lojaNome(EV.loja):'rede';
  const metaCmv=+((cfg('dre')||{}).cmv)||21;
  const st=v=>v==null?'':v<=metaCmv?'ok':v<=metaCmv+2?'warn':'bad';
  const kp=(lbl,val,f,sub,s)=>kpi(lbl,val,f,sub).replace('class="card kpi"',`class="card kpi${s?' kpi-'+s:''}"`);
  const faltaCentral=ids.filter(i=>A.lojasCompra.has(i)&&!A.lojasCentral.has(i));
  const quando=(cfg('everloja')||{}).atualizado_em;
  const dif=A.cmvComprasP!=null&&A.cmvTeo!=null?A.cmvComprasP-A.cmvTeo:null;

  /* ---------- ENTRADAS: árvore grande grupo › grupo › subgrupo › item ---------- */
  const arv={}; A.comp.filter(x=>!ehManut(x)).forEach(x=>{const gg=x.grande_grupo||'SEM GRUPO', g=x.grupo||'SEM GRUPO', sg=x.subgrupo||'—';
    const a=arv[gg]||(arv[gg]={v:0,cmv:false,g:{}}); a.v+=+x.v_total||0; if(ehCmv(x))a.cmv=true;
    const b=a.g[g]||(a.g[g]={v:0,s:{}}); b.v+=+x.v_total||0;
    const s=b.s[sg]||(b.s[sg]={v:0,it:{}}); s.v+=+x.v_total||0;
    const it=s.it[x.cd_item]||(s.it[x.cd_item]={n:x.ds_item,um:x.um,q:0,v:0,forn:new Set(),c:0}); it.q+=+x.qtd_base||0; it.v+=+x.v_total||0; it.c++; if(x.fornecedor)it.forn.add(x.fornecedor)});
  const arvB={}; B.comp.filter(x=>!ehManut(x)).forEach(x=>{const gg=x.grande_grupo||'SEM GRUPO', k=gg+'|'+(x.grupo||'SEM GRUPO'); arvB[k]=(arvB[k]||0)+(+x.v_total||0); arvB[gg]=(arvB[gg]||0)+(+x.v_total||0)});
  const busca=evNorm(EV.busca);
  const ggs=Object.entries(arv).sort((a,b)=>(b[1].cmv-a[1].cmv)||(b[1].v-a[1].v)), maxGG=Math.max(1,...ggs.map(([,a])=>a.v));
  const arvoreHtml=ggs.map(([gg,a])=>{
    const grupos=Object.entries(a.g).sort((x,y)=>y[1].v-x[1].v);
    const corpo=grupos.map(([g,b])=>{const subs=Object.entries(b.s).sort((x,y)=>y[1].v-x[1].v);
        const subHtml=subs.map(([sg,s])=>{let its=Object.values(s.it).sort((x,y)=>y.v-x.v); if(busca) its=its.filter(i=>evNorm(i.n).includes(busca)||[...i.forn].some(f=>evNorm(f).includes(busca)));
          if(busca&&!its.length) return '';
          return `<div class="ev-sg"><div class="ev-sgh"><span>${esc(evCap(sg))}</span><span>${brl(s.v)} · ${its.length} ${its.length===1?'item':'itens'}</span></div>
          <div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Item</th><th class="num">Comprado</th><th class="num">Preço médio</th><th class="num">Total</th><th class="hm">Fornecedor</th></tr></thead><tbody>
          ${its.map(i=>`<tr><td>${esc(i.n)}${i.c>1?` <span class="small muted">${i.c} entregas</span>`:''}</td><td class="num">${evQ(i.q,i.um)}</td><td class="num">${i.q?'R$ '+nf2.format(i.v/i.q):'—'}</td><td class="num"><b>${brl(i.v)}</b></td><td class="small hm">${esc([...i.forn].slice(0,2).join(', '))}</td></tr>`).join('')}
          </tbody></table></div></div>`}).join('');
        if(busca&&!subHtml) return '';
        return `<details class="ev-d ev-g" ${busca?'open':''}><summary><span class="ev-n">${esc(evCap(g))}</span><span class="ev-v">${brl(b.v)}</span><span class="ev-p hm">${evPct(A.vendas?b.v/A.vendas*100:null)}</span><span class="ev-b hm">${evBar(b.v,a.v)}</span><span class="ev-m hm">${evVar(b.v,arvB[gg+'|'+g])}</span></summary>${subHtml}</details>`}).join('');
    if(busca&&!corpo) return '';
    return `<details class="ev-d ev-gg" ${busca?'open':''}><summary><span class="ev-n"><b>${esc(evCap(gg))}</b>${a.cmv?'':' <span class="tag">fora do CMV</span>'}</span><span class="ev-v">${brl(a.v)}</span><span class="ev-p hm">${evPct(A.vendas?a.v/A.vendas*100:null)}</span><span class="ev-b hm">${evBar(a.v,maxGG,a.cmv?'':'off')}</span><span class="ev-m hm">${evVar(a.v,arvB[gg])}</span></summary>${corpo}</details>`}).join('');

  /* ---------- ENTRADAS: dia a dia e fornecedores ---------- */
  const dias=diasDoMes(M), porDia={}; A.comp.filter(ehCmv).forEach(x=>{if(x.data)porDia[x.data]=(porDia[x.data]||0)+(+x.v_total||0)});
  const vendaDia=d=>sum(ids,id=>{const r=IDX.vd.get(id+'|'+d);return r?(+r.salao||0)+(+r.delivery||0):0});
  const maxDia=Math.max(1,...dias.map(d=>Math.max(porDia[d]||0,vendaDia(d)*0.25)));
  const diaHtml=dias.filter(d=>d<=hoje).map(d=>{const v=porDia[d]||0, vd=vendaDia(d);
    return `<div class="ev-dia" title="${fmtD(d)} · compras ${brl(v)} · venda ${brl(vd)}"><div class="ev-cols"><i class="c" style="height:${v/maxDia*100}%"></i><i class="s" style="height:${vd*0.25/maxDia*100}%"></i></div><span>${+d.slice(8)}</span></div>`}).join('');
  const forn={}; A.comp.filter(ehCmv).forEach(x=>{const f=x.fornecedor||'Sem fornecedor'; const o=forn[f]||(forn[f]={f,v:0,notas:new Set(),g:{}}); o.v+=+x.v_total||0; o.notas.add(x.nota); o.g[x.grupo]=(o.g[x.grupo]||0)+(+x.v_total||0)});
  const fornL=Object.values(forn).sort((a,b)=>b.v-a.v), maxF=Math.max(1,...fornL.map(f=>f.v));
  const notaManut=new Set(), notaOutra=new Set(); A.comp.forEach(x=>(ehManut(x)?notaManut:notaOutra).add(x.loja_id+'|'+x.nota));
  const notasM=c.notas.filter(n=>ids.includes(n.loja_id)&&n.mes===M&&!(notaManut.has(n.loja_id+'|'+n.numero)&&!notaOutra.has(n.loja_id+'|'+n.numero))).sort((a,b)=>(b.data||'').localeCompare(a.data||''));

  /* ---------- SAÍDAS: grupos do cardápio e pratos ---------- */
  const gv=Object.values(A.gruposV).filter(g=>g.v>0).sort((a,b)=>b.v-a.v), maxGV=Math.max(1,...gv.map(g=>g.v));
  let pr=Object.values(A.pratos).filter(p=>p.v>0).sort((a,b)=>b.v-a.v); if(busca) pr=pr.filter(p=>evNorm(p.nome).includes(busca)||evNorm(p.grupo).includes(busca));
  const prB={}; Object.values(B.pratos).forEach(p=>prB[p.nome]=p);
  const fichaDet=f=>{if(!f)return '';const linhas=(f.ins||[]).concat(f.emb||[]).map(([cod,q])=>{const it=c.itens[String(cod)]||{},cu=+c.custoItem[String(cod)]||(it.f!=null&&+c.custoFicha[it.f]?+c.custoFicha[it.f]/(+(c.fid[it.f]||{}).r||1):0);return {n:it.n||('Item '+cod),u:it.u||'',q:+q||0,cu:cu*(+q||0)}}).sort((a,b)=>b.cu-a.cu);
    const tot=Math.max(...linhas.map(l=>l.cu),0.01); return `<div class="ev-ficha">${linhas.map(l=>`<div><span>${esc(l.n)}</span><span class="muted">${evQ(l.q,l.u)}</span><span>${l.cu?'R$ '+nf2.format(l.cu):'—'}</span>${evBar(l.cu,tot)}</div>`).join('')}</div>`};

  /* ---------- insumo a insumo: comprado × consumo teórico ---------- */
  const itensKeys=uniq(Object.keys(A.porItem).concat(Object.keys(A.teo)));
  const ins=itensKeys.map(k=>{const p=A.porItem[k], t=A.teo[k]||0, it=c.itens[k]||{}, pm=p&&p.q?p.v/p.q:(+c.custoItem[k]||null);
    const dq=(p?p.q:0)-t; return {cod:k,nome:p?p.nome:(it.n||'Item '+k),um:p?p.um:it.u,ev:p?p.ev:null,comp:p?p.q:0,teo:t,dq,dv:pm!=null?dq*pm:null,pct:t?((p?p.q:0)/t-1)*100:null}})
    .filter(o=>o.teo>0&&o.comp>0).sort((a,b)=>Math.abs(b.dv||0)-Math.abs(a.dv||0));
  const nMapa=Object.keys(c.mapa).length;
  const top=Object.values(A.porItem).sort((a,b)=>b.v-a.v).slice(0,25).map(o=>{const b=B.porItem[o.cod];const pm=o.q?o.v/o.q:null,pm1=b&&b.q?b.v/b.q:null;return {...o,pm,pm1,var:pm&&pm1?(pm/pm1-1)*100:null}});
  const perdas=c.per.filter(p=>ids.includes(p.loja_id)&&ymOf(p.data||'')===M).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  const perTipo={}; perdas.forEach(p=>{const t=p.tipo||'Sem tipo';perTipo[t]=(perTipo[t]||0)+1});

  /* ---------- por loja ---------- */
  const linhasLoja=lojas.map(l=>({l,a:evAnalise(c,[l.id],M)})).filter(o=>o.a.temCompras||o.a.vendas);

  el.innerHTML=`
  <div class="card ev-top"><div class="rs-top">
    <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="evLoja"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,EV.loja)}</select></label>
    <label class="f" style="margin:0"><span>Mês</span><select class="inp" id="evMes">${meses.map(m=>`<option value="${m}" ${m===M?'selected':''}>${mesTxt(m)}${m===ymOf(hoje)?' (em andamento)':''}</option>`).join('')}</select></label>
    <label class="f" style="margin:0;flex:1;min-width:180px"><span>Buscar produto, insumo ou fornecedor</span><input class="inp" id="evBusca" value="${esc(EV.busca)}" placeholder="ex.: arroz, gyoza, Keishi"></label>
  </div>
  <div class="small muted mt">Entradas: compras da loja no EverLoja + cozinha central (lançada abaixo). Saídas: produtos vendidos no PDV (Colibri, dia a dia) × fichas técnicas.${quando?` Compras atualizadas em ${new Date(quando).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}.`:''}${parcial?' Mês em andamento.':''}</div></div>

  <div class="grid ev-k mt" id="evKpis">
    ${kp('Venda do mês',A.vendas,'brl',`${onde}${B.vendas?` · ${mesTxt(M1).toLowerCase()}: ${brlK(B.vendas)}`:''}`)}
    ${kp('Compras de mercadoria',A.compras,'brl',`insumos, embalagens e bebidas (EverLoja) · manutenção fica na aba Manutenção`)}
    ${kp('Cozinha central',A.lojasCentral.size?A.central:null,'brl',faltaCentral.length?`falta lançar: ${faltaCentral.map(lojaNome).join(', ')}`:(c.env.some(x=>ids.includes(x.loja_id)&&x.mes===M)?'envios da planilha Requerimento Lojas':'proteínas e preparos vindos da FGLR'),faltaCentral.length?'warn':'')}
    ${kp('CMV correto',A.cmvCorreto,'pct1',(faltaCentral.length?`sem a central de ${faltaCentral.length} loja(s): o número real é maior`:`(compras + central ± estoque) ÷ venda · meta ${nf1.format(metaCmv)}%`)+(A.est.ok?` · estoque contado de ${A.est.lojas.map(lojaNome).join(' e ')} ${A.dEst>=0?'+':'−'} ${brlK(Math.abs(A.dEst))}`:''),faltaCentral.length?'warn':st(A.cmvCorreto))}
    ${kp('CMV teórico',A.cmvTeo,'pct1',A.cmvTeo!=null?`pratos vendidos × fichas · ${nf0.format(A.cobertura||0)}% da venda com ficha${A.idsP.length<ids.length?' · sem '+ids.filter(i=>!A.lojasProd.has(i)).map(lojaNome).join(', '):''}`:(A.idsP.length?'sem fichas com custo':'sem saída de produtos no mês'),'')}
    ${kp('Real − teórico',dif,'pp',dif==null?'precisa das compras e da saída de produtos':'acima de zero: comprou mais do que as fichas consomem',dif==null?'':dif<=1?'ok':dif<=3?'warn':'bad')}
  </div>

  ${!EV.loja?`<div class="card mt"><h3>Por loja <small>${mesTxt(M)}${parcial?' até hoje':''}</small></h3><div class="tbl-wrap"><table class="ev-t">
    <thead><tr><th>Loja</th><th class="num">Venda</th><th class="num">Compras</th><th class="num">Central</th><th class="num">CMV correto</th><th class="num hm">CMV teórico</th><th class="num hm">Real − teórico</th><th class="num hm">Perdas</th></tr></thead>
    <tbody>${linhasLoja.map(({l,a})=>{const d=a.cmvComprasP!=null&&a.cmvTeo!=null?a.cmvComprasP-a.cmvTeo:null;const np=c.per.filter(p=>p.loja_id===l.id&&ymOf(p.data||'')===M).length;const sc=a.lojasCentral.size;
      return `<tr class="ev-click" data-loja="${l.id}"><td><b>${esc(l.nome)}</b></td><td class="num">${a.vendas?brl(a.vendas):'—'}</td><td class="num">${a.temCompras?brl(a.compras):'—'}</td><td class="num">${sc?brl(a.central):'<span class="tag warn">lançar</span>'}</td><td class="num"><span class="tag ${sc?st(a.cmvCorreto):''}">${evPct(a.cmvCorreto)}</span></td><td class="num hm">${evPct(a.cmvTeo)}</td><td class="num hm">${d==null?'—':(d>0?'+':'')+nf1.format(d)+' p.p.'}</td><td class="num hm">${np||'—'}</td></tr>`}).join('')}</tbody></table></div>
    <p class="small muted mt">Toque numa loja para abrir o detalhe dela. Sem a central lançada, o CMV correto mostra só as compras da loja.</p></div>`:''}

  ${evCentralHtml(c,ids,M,M1,onde,lojas)}
  <details class="ev-d mt" ${A.central&&c.env.some(x=>ids.includes(x.loja_id)&&x.mes===M)?'':'open'}><summary><span class="ev-n"><b>Lançar a central à mão</b> <span class="small muted">só para loja e mês sem envios na planilha Requerimento Lojas</span></span><span></span></summary><div style="padding:0 14px 14px">
    <div class="ev-cen">${(EV.loja?lojas.filter(l=>l.id===EV.loja):lojas).map(l=>{const r=c.centralMan.find(x=>x.loja_id===l.id&&x.mes===M);
      return `<div class="ev-cenl"><b>${esc(l.nome)}</b>${P.gestor?`<input class="inp" type="number" step="0.01" min="0" inputmode="decimal" data-cen="${l.id}" value="${r?r.valor:''}" placeholder="R$ do mês"><input class="inp" data-ceno="${l.id}" value="${esc(r&&r.obs||'')}" placeholder="origem (ex.: nota da central)">`:`<span>${r?brl(r.valor):'—'}</span><span class="small muted">${esc(r&&r.obs||'')}</span>`}</div>`}).join('')}</div>
    ${P.gestor?'<div class="actions mt"><button class="btn" id="evCenSalvar">Salvar valores da central</button></div>':''}</div></details>

  ${evEstoqueHtml(c,A,ids,M,onde)}
  ${evFaltasHtml(c,ids,M,onde,A.vendas)}
  ${P.gestor?`<div class="card mt"><h3>Entradas · o que está chegando <small>${mesTxt(M)} · ${esc(onde)} · por família, grupo e item</small></h3>
    <div class="ev-leg small muted"><span>Família</span><span>Total</span><span class="hm">% da venda</span><span class="hm">Peso</span><span class="hm">× ${mesTxt(M1).toLowerCase()}</span></div>
    ${arvoreHtml||`<div class="empty">${busca?'Nada encontrado nas compras.':'Sem compras no mês.'}</div>`}
    <p class="small muted mt">Toque numa família para abrir os grupos, subgrupos e cada item com quantidade, preço médio pago e fornecedor. "Fora do CMV": limpeza, uso e consumo e refeição da equipe. Manutenção (peças, serviços, equipamentos e utensílios) fica na aba Manutenção.</p></div>

  <div class="grid g2 mt">
    <div class="card"><h3>Compras dia a dia <small>mercadoria × venda do dia</small></h3>
      <div class="ev-dias">${diaHtml||'<div class="empty">Sem datas.</div>'}</div>
      <div class="small muted mt"><span class="ev-sw c"></span> compras (pela data da nota) &nbsp; <span class="ev-sw s"></span> venda do dia ÷ 4 (para caber na mesma escala)</div></div>
    <div class="card"><h3>Fornecedores <small>${fornL.length} no mês</small></h3>
      <div class="ev-forn">${fornL.slice(0,14).map(f=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(f.f)}</b><small class="muted">${f.notas.size} nota(s) · ${esc(Object.entries(f.g).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([g])=>evCap(g)).join(', '))}</small></span><span class="num">${brl(f.v)}</span>${evBar(f.v,maxF)}</div>`).join('')||'<div class="empty">Sem compras.</div>'}</div></div>
  </div>`:''}

  <div class="card mt"><h3>Saídas · o que está saindo <small>${mesTxt(M)} · ${esc(onde)} · grupos do cardápio (PDV)</small></h3>
    ${gv.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Grupo</th><th class="num">Qtd</th><th class="num">Venda</th><th class="num hm">% da venda</th><th class="num">Custo (fichas)</th><th class="num">CMV do grupo</th><th class="hm"></th></tr></thead><tbody>
    ${gv.map(g=>`<tr><td><b>${esc(evCap(g.g))}</b>${g.v>0&&g.vf<g.v*0.95?` <span class="small muted">${nf0.format(g.vf/g.v*100)}% com ficha</span>`:''}</td><td class="num">${nf0.format(g.qtd)}</td><td class="num">${brl(g.v)}</td><td class="num hm">${evPct(A.vProd?g.v/A.vProd*100:null)}</td><td class="num">${g.custo?brl(g.custo):'—'}</td><td class="num">${g.custo&&g.vf?`<span class="tag ${st(g.custo/(g.vf*(1-EV_IMPOSTO))*100)}">${evPct(g.custo/(g.vf*(1-EV_IMPOSTO))*100)}</span>`:'—'}</td><td class="hm" style="width:22%">${evBar(g.v,maxGV)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">CMV do grupo e dos pratos: custo das fichas ÷ venda líquida (preço do PDV menos ${nf1.format(EV_IMPOSTO*100)}% de imposto).</p>`:'<div class="empty">Sem saída de produtos no mês para esta seleção (a Butantã não está no Colibri).</div>'}</div>

  ${pr.length?`<div class="card mt"><h3>Pratos e produtos <small>${pr.length} vendidos · toque para ver a ficha</small></h3>
    <div class="ev-leg ev-legp small muted"><span>Produto</span><span>Qtd</span><span>Venda</span><span class="hm">Preço médio</span><span>CMV</span></div>
    <div class="ev-pr">${pr.slice(0,80).map(p=>{const pu=p.qtd?p.v/p.qtd:0, cmv=p.custo&&p.v?p.custo/(p.v*(1-EV_IMPOSTO))*100:null, b=prB[p.nome];
      return `<details class="ev-d ev-prd"><summary><span class="ev-n"><b>${esc(p.nome)}</b><small class="muted">${esc(evCap(p.grupo))}${p.f?'':' · sem ficha'}</small></span><span class="num">${nf0.format(p.qtd)}${b&&b.qtd?` ${evVar(p.qtd,b.qtd,true)}`:''}</span><span class="num">${brl(p.v)}</span><span class="num hm">${pu?'R$ '+nf2.format(pu):'—'}</span><span class="num">${cmv!=null?`<span class="tag ${st(cmv)}">${evPct(cmv)}</span>`:'—'}</span></summary>
        ${p.f?`<div class="ev-pd"><div class="small muted">Custo por unidade: ${p.custo&&p.qtd?'R$ '+nf2.format(p.custo/p.qtd):'—'} · preço médio líquido: ${pu?'R$ '+nf2.format(pu*(1-EV_IMPOSTO)):'—'} · custo no mês: ${p.custo?brl(p.custo):'—'}</div>${P.gestor?fichaDet(p.f):''}</div>`:'<div class="ev-pd small muted">Sem ficha técnica cadastrada na Cozinha: fica fora do CMV teórico.</div>'}</details>`}).join('')}</div></div>`:''}

  ${P.gestor?`
  <div class="card mt"><h3>Insumo a insumo · comprado × consumo teórico <small>${mesTxt(M)} · ${esc(onde)}</small></h3>
    ${ins.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Insumo</th><th class="num">Comprado</th><th class="num">Consumo teórico</th><th class="num hm">Diferença</th><th class="num">Comprado ÷ teórico</th><th class="num">Diferença em R$</th></tr></thead><tbody>
    ${ins.slice(0,40).map(o=>`<tr><td><b>${esc(o.nome)}</b>${o.ev&&o.ev.size?`<div class="small muted">${esc([...o.ev].slice(0,2).join(' · '))}</div>`:''}</td><td class="num">${evQ(o.comp,o.um)}</td><td class="num">${evQ(o.teo,o.um)}</td><td class="num hm">${(o.dq>0?'+':'')+evQ(o.dq,o.um)}</td><td class="num"><span class="tag ${o.pct==null?'':Math.abs(o.pct)<=10?'ok':Math.abs(o.pct)<=25?'warn':'bad'}">${o.pct==null?'—':(o.pct>0?'+':'')+nf0.format(o.pct)+'%'}</span></td><td class="num">${o.dv==null?'—':(o.dv>0?'+':'')+brl(o.dv)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">Consumo teórico = pratos vendidos × fichas, abrindo molhos e preparos. Acima do teórico: estoque formado, perda, porção maior que a ficha ou venda fora do caixa. Abaixo: consumo de estoque anterior ou item vindo da central.${parcial?' Mês em andamento: compras e vendas ainda incompletas.':''}</p>`
    :`<div class="empty">${nMapa?'Sem cruzamento no mês para esta seleção.':'Falta ligar os itens de compra do EverLoja aos insumos das fichas (os códigos dos dois sistemas são diferentes). Assim que o de-para estiver cadastrado, esta tabela mostra item a item o comprado contra o consumo das fichas.'}</div>`}</div>

  <div class="card mt"><h3>Preço médio pago <small>os 25 itens de maior gasto em ${mesTxt(M).toLowerCase()} · ${esc(onde)} · × ${mesTxt(M1).toLowerCase()}</small></h3>
    ${top.length?`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Item</th><th class="hm">Fornecedor</th><th class="num">Comprado</th><th class="num">Gasto</th><th class="num">Preço médio</th><th class="num hm">${mesTxt(M1)}</th><th class="num">Variação</th></tr></thead><tbody>
    ${top.map(o=>`<tr><td><b>${esc(o.nome)}</b><div class="small muted">${esc(evCap(o.sub||o.grupo||''))}</div></td><td class="small hm">${esc([...o.forn].slice(0,2).join(', '))}</td><td class="num">${evQ(o.q,o.um)}</td><td class="num">${brl(o.v)}</td><td class="num">${o.pm!=null?'R$ '+nf2.format(o.pm):'—'}</td><td class="num hm">${o.pm1!=null?'R$ '+nf2.format(o.pm1):'—'}</td><td class="num">${o.var==null?'—':`<span class="tag ${o.var<=0?'ok':o.var<=5?'warn':'bad'}">${o.var>0?'+':''}${nf1.format(o.var)}%</span>`}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Sem compras no mês.</div>'}</div>

  <div class="grid g2 mt">
    <div class="card"><h3>Notas recebidas <small>${notasM.length} no mês</small></h3>
      ${notasM.length?`<div class="tbl-wrap ev-scroll"><table class="ev-t"><thead><tr><th>Data</th>${EV.loja?'':'<th class="hm">Loja</th>'}<th>Fornecedor</th><th class="num">Valor</th></tr></thead><tbody>${notasM.map(n=>`<tr><td>${n.data?fmtD(n.data).slice(0,5):'—'}</td>${EV.loja?'':`<td class="hm">${esc(lojaNome(n.loja_id))}</td>`}<td>${esc(n.fornecedor||n.razao||'')}<div class="small muted">nº ${esc(n.numero)}</div></td><td class="num">${n.valor!=null?brl(n.valor):'—'}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Sem notas no mês.</div>'}</div>
    <div class="card"><h3>Perdas lançadas no EverLoja <small>${perdas.length} no mês</small></h3>
      ${perdas.length?`<div class="ev-pt">${Object.entries(perTipo).sort((a,b)=>b[1]-a[1]).map(([t,n])=>`<span class="tag">${esc(t)} · ${n}</span>`).join(' ')}</div>
      <div class="tbl-wrap ev-scroll mt"><table class="ev-t"><thead><tr><th>Data</th>${EV.loja?'':'<th>Loja</th>'}<th class="hm">Tipo</th><th>Observação</th></tr></thead><tbody>${perdas.slice(0,200).map(p=>`<tr><td>${p.data?fmtD(p.data).slice(0,5):'—'}</td>${EV.loja?'':`<td>${esc(lojaNome(p.loja_id))}</td>`}<td class="hm">${esc(p.tipo||'')}</td><td>${esc(p.obs||'')}<div class="small muted">nº ${esc(p.numero)}</div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Nenhuma perda lançada no mês.</div>'}</div>
  </div>
  ${Object.keys(A.semFicha).length?`<p class="small muted mt">Vendidos sem ficha técnica (fora do CMV teórico): ${Object.entries(A.semFicha).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([n,v])=>esc(n)+' ('+brlK(v)+')').join(', ')}.</p>`:''}`
  :'<div class="card mt"><div class="small muted">O detalhe item a item (preços pagos, notas e consumo por insumo) é visível só para a gestão.</div></div>'}`;

  animateKpis(el);
  evFaltasBind(m=>{EV.mes=m;renderCmvEver()});
  $('#evLoja').onchange=e=>{EV.loja=e.target.value;renderCmvEver()};
  $('#evMes').onchange=e=>{EV.mes=e.target.value;renderCmvEver()};
  let tb; $('#evBusca').oninput=e=>{clearTimeout(tb);tb=setTimeout(()=>{EV.busca=e.target.value;renderCmvEver().then(()=>{const i=$('#evBusca');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}})},350)};
  el.querySelectorAll('tr.ev-click').forEach(tr=>tr.onclick=()=>{EV.loja=tr.dataset.loja;renderCmvEver();el.scrollIntoView({behavior:'smooth',block:'start'})});
  const bs=$('#evCenSalvar'); if(bs) bs.onclick=async()=>{
    const rows=[...el.querySelectorAll('[data-cen]')].map(i=>({loja_id:i.dataset.cen,v:i.value.trim(),obs:(el.querySelector(`[data-ceno="${i.dataset.cen}"]`)||{}).value||null}));
    const up=rows.filter(r=>r.v!=='').map(r=>({loja_id:r.loja_id,mes:M,valor:+r.v.replace(',','.')||0,obs:r.obs,atualizado_em:new Date().toISOString()}));
    const del=rows.filter(r=>r.v===''&&c.centralMan.some(x=>x.loja_id===r.loja_id&&x.mes===M)).map(r=>r.loja_id);
    bs.disabled=true;
    let err=null; if(up.length){const {error}=await sb.from('cmv_central').upsert(up,{onConflict:'loja_id,mes'}); err=error}
    if(!err&&del.length){const {error}=await sb.from('cmv_central').delete().eq('mes',M).in('loja_id',del); err=error}
    bs.disabled=false;
    if(err){toast('Não foi possível salvar: '+err.message);return}
    toast('Valores da central salvos'); evInvalidar(); renderCmvEver();
  };
}
