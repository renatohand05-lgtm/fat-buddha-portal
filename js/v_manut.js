/* ================= Manutenção =================
   Equipamento parado (chamados abertos pelas lojas) e gasto com manutenção (compras do EverLoja do grupo MANUTENÇÃO),
   acompanhados semana a semana. Nada disso entra no CMV. */
const MN={loja:'',cham:null,gastos:null,carregando:null,edit:null,filtro:'abertos'};
const MN_CAT=['Refrigeração','Cocção e fritura','Exaustão','Elétrica','Hidráulica','Gás','Lava-louças','Ar-condicionado','PDV e impressoras','Predial','Outros'];
const MN_EQ=['Geladeira','Freezer','Câmara fria','Ultracongelador','Fritadeira','Fogão / wok','Chapa','Forno','Panela de arroz','Coifa / exaustor','Lava-louças','Ar-condicionado','Seladora a vácuo','Balança','PDV / impressora','Máquina de gelo'];
FMTS.dias=v=>nf1.format(v).replace(',0','')+(Math.round(v*10)===10?' dia':' dias');
const MN_ST={aberto:['bad','aberto'],'em andamento':['warn','em andamento'],'aguardando peça':['warn','aguardando peça'],resolvido:['ok','resolvido']};
// categoria do gasto pelo nome do item comprado
function mnCatItem(n){n=String(n||'').toUpperCase();
  if(/MICRO ?MOTOR|EMBRACO|TERMOSTATO|COMPRESSOR|R134|R404|R290|GAS REFRIG|REFRIGER|DANFOSS|EVAPORAD|CONDENSAD|MOTOR VENT|MICROMOTOR|FULL GAUGE|SENSOR TEMP|GRADE DE REFRIG|BORRACHA.*(PORTA|GELADEIRA)|GAXETA/.test(n)) return 'Refrigeração';
  if(/EXAUST|COIFA|DUTO|FILTRO.*(INOX|COIFA|LABIRINTO)/.test(n)) return 'Exaustão';
  if(/AR CONDIC|SPLIT/.test(n)) return 'Ar-condicionado';
  if(/QUEIMADOR|FOGAO|CHAPA|FRITADEIRA|WOK|BOCAL|VALVULA DE GAS|REGULADOR|MANGUEIRA GAS|TERMOPAR/.test(n)) return 'Cocção e gás';
  if(/DISJUNTOR|CABO|TOMADA|CONDUL|LAMPADA|LED|FIO |INTERRUPTOR|PLUG|EXTENSAO|RELE|CONTATORA|ELETR/.test(n)) return 'Elétrica';
  if(/FILTRO.*(CARV|ULTRASORB|AGUA)|PURIFICADOR|REFIL/.test(n)) return 'Água e filtros';
  if(/FLEXIVEL|REGISTRO|TORNEIRA|SIFAO|MANGUEIRA|TUBO|CONEXAO|VALVULA|DRENO|JOELHO|LUVA PVC|ENGATE|CAIXA D|BOIA|VEDA/.test(n)) return 'Hidráulica';
  if(/BALANCA|IMPRESSORA|TV |TELEVIS|SELADORA|LIQUIDIF|PROCESSADOR|MICRO.?ONDAS|BATEDEIRA|MIXER|TABLET|ROTEADOR/.test(n)) return 'Equipamentos';
  if(/PENEIRA|CESTO|CACAROLA|CAÇAROLA|PANELA|ESCORREDOR|PORCIONADOR|TAMPA INOX|ESPATULA|CONCHA|PEGADOR|FACA|TABUA|BACIA|CUBA|GN\d|BIOPRATIKA|CAIXA VAZADA|POTE|ESTRADO|PRATELEIRA|ESTANTE|CAIXA TERMICA|LIXEIRA|CARRINHO|BANCADA|CJ \d|COMPONENTE|GRADE CUBO|FRIGIDEIRA|ASSADEIRA|CHAIRA|AMOLADOR|RALADOR/.test(n)) return 'Utensílios e mobiliário';
  if(/TINTA|EPOXI|ESCADA|MOLA|DORMA|SUPORTE|CIMENTO|PARAFUSO|BUCHA|SILICONE|ADESIVO PU|SERRA|BROCA|REJUNTE|ARGAMASSA|FECHADURA|DOBRADICA|PUXADOR/.test(n)) return 'Predial';
  return 'Outros'}
async function mnCarregar(forca){
  if(!forca&&MN.cham) return; if(MN.carregando) return MN.carregando;
  MN.carregando=(async()=>{try{
    const desde=iniMes(addMes(ymOf(isoHoje()),-5));
    const [c,g]=await Promise.all([
      pagTudo(opt=>sb.from('manutencao_chamados').select('*',opt).order('aberto_em',{ascending:false}).order('id',{ascending:false})),
      P.gestor?pagTudo(opt=>sb.from('everloja_compras').select('loja_id,data,mes,nota,fornecedor,ds_item,qtd,um,v_total,familia,grupo,subgrupo',opt).gte('mes',desde.slice(0,7)).or('grupo.eq.MANUTENCAO,familia.eq.COMPRA MANUTENCAO,familia.eq.COMPRA UTENSILIOS/EQUIPAMENTOS').order('id')):Promise.resolve([])]);
    MN.cham=c; MN.gastos=g.map(x=>({...x,tipo:/UTENSILIOS|EQUIPAMENTOS/.test(x.familia||'')?'Equipamentos e utensílios':/USO E CONSUMO/.test(x.familia||'')?'Uso e consumo':'Peças e serviços',cat:mnCatItem(x.ds_item)}));
    // por loja e mês, para o DRE (linha Manutenção) quando não há valor lançado no fechamento
    IDX.manEv=new Map(); MN.gastos.forEach(x=>{const k=x.loja_id+'|'+x.mes; IDX.manEv.set(k,(IDX.manEv.get(k)||0)+(+x.v_total||0))}); IDX.manEvMeses=new Set(MN.gastos.map(x=>x.mes));
    CACHE={}; if(['dre','geral','loja','orc'].includes(S.tab)&&RENDER[S.tab]){const y=scrollY; Promise.resolve(RENDER[S.tab]()).then(()=>scrollTo(0,y)).catch(()=>{})}
    }finally{MN.carregando=null}})();
  return MN.carregando;
}
// dias parados de um chamado dentro de [a,b] (datas inclusivas)
function mnDias(c,a,b){const ini=c.aberto_em>a?c.aberto_em:a, f0=c.resolvido_em||isoHoje(), fim=f0<b?f0:b; if(fim<ini) return 0; return Math.round((new Date(fim+'T12:00')-new Date(ini+'T12:00'))/864e5)+1}
const mnSeg=d=>{const x=new Date(d+'T12:00');x.setDate(x.getDate()-((x.getDay()+6)%7));return x.toISOString().slice(0,10)};
async function renderManut(){
  const el=$('#mnCorpo'); if(!el) return;
  if(!MN.cham) el.innerHTML='<div class="card"><div class="empty">Carregando chamados e gastos de manutenção…</div></div>';
  await mnCarregar();
  const lojas=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id)); if(MN.loja&&!lojas.some(l=>l.id===MN.loja)) MN.loja='';
  const ids=MN.loja?[MN.loja]:lojas.map(l=>l.id), hoje=isoHoje(), onde=MN.loja?lojaNome(MN.loja):'rede';
  const C=MN.cham.filter(c=>ids.includes(c.loja_id)), G=MN.gastos.filter(x=>ids.includes(x.loja_id)&&x.data);
  const abertos=C.filter(c=>c.status!=='resolvido'), parados=abertos.filter(c=>c.impacto==='parado');
  const mes=ymOf(hoje), iniM=iniMes(mes), mesAnt=addMes(mes,-1);
  const diasMes=sum(C.filter(c=>c.impacto==='parado'),c=>mnDias(c,iniM,hoje));
  const res90=C.filter(c=>c.status==='resolvido'&&c.resolvido_em>=addDia(hoje,-90)), mttr=res90.length?sum(res90,c=>mnDias(c,c.aberto_em,c.resolvido_em))/res90.length:null;
  const velhos=abertos.filter(c=>c.aberto_em<=addDia(hoje,-7));
  const reinc=(()=>{const m={}; C.filter(c=>c.aberto_em>=addDia(hoje,-90)).forEach(c=>{const k=c.loja_id+'|'+String(c.equipamento).trim().toLowerCase(); m[k]=(m[k]||[]).concat([c])}); return Object.values(m).filter(v=>v.length>=2)})();
  const gMes=sum(G.filter(x=>x.mes===mes),x=>+x.v_total||0), gAnt=sum(G.filter(x=>x.mes===mesAnt),x=>+x.v_total||0);
  const vendaMes=sum(ids,id=>lojaStats(id,mes).fat||0), vendaAnt=sum(ids,id=>lojaStats(id,mesAnt).fat||0);
  const kp=(l,v,f,s,cl)=>kpi(l,v,f,s).replace('class="card kpi"',`class="card kpi${cl?' kpi-'+cl:''}"`);

  /* semana a semana (12 semanas) */
  const segs=[]; for(let s=mnSeg(addDia(hoje,-7*11));s<=hoje;s=addDia(s,7)) segs.push(s);
  const semRow=(id,s)=>{const f=addDia(s,6)<hoje?addDia(s,6):hoje, Cs=MN.cham.filter(c=>c.loja_id===id);
    return {ab:Cs.filter(c=>c.aberto_em>=s&&c.aberto_em<=f).length,res:Cs.filter(c=>c.resolvido_em&&c.resolvido_em>=s&&c.resolvido_em<=f).length,
      dias:sum(Cs.filter(c=>c.impacto==='parado'),c=>mnDias(c,s,f)),gasto:sum(MN.gastos.filter(x=>x.loja_id===id&&x.data>=s&&x.data<=f),x=>+x.v_total||0),venda:(lojaStatsPer(id,s,f)||{}).fat||0}};
  const tot=s=>{const rs=ids.map(id=>semRow(id,s)); return {ab:sum(rs,r=>r.ab),res:sum(rs,r=>r.res),dias:sum(rs,r=>r.dias),gasto:sum(rs,r=>r.gasto),venda:sum(rs,r=>r.venda)}};
  const segsV=segs.slice().reverse();
  const semHtml=`<div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Semana</th><th class="num">Chamados abertos</th><th class="num">Resolvidos</th><th class="num">Dias de equipamento parado</th><th class="num">Gasto com manutenção</th><th class="num hm">% da venda</th></tr></thead><tbody>
    ${segsV.map(s=>{const t=tot(s); return `<tr><td><b>${fmtD(s).slice(0,5)}</b> <span class="small muted">a ${fmtD(addDia(s,6)).slice(0,5)}</span></td><td class="num">${t.ab||'—'}</td><td class="num">${t.res||'—'}</td><td class="num">${t.dias?`<span class="tag ${t.dias>=7?'bad':t.dias>=3?'warn':''}">${t.dias} dia${t.dias>1?'s':''}</span>`:'—'}</td><td class="num">${t.gasto?brl(t.gasto):'—'}</td><td class="num hm">${t.venda&&t.gasto?evPct(t.gasto/t.venda*100):'—'}</td></tr>`}).join('')}</tbody></table></div>`;
  const lojaSemHtml=ids.length>1?`<div class="tbl-wrap mt"><table class="ev-t"><thead><tr><th>Loja</th>${segs.slice(-8).map(s=>`<th class="num">${fmtD(s).slice(0,5)}</th>`).join('')}</tr></thead><tbody>
    ${lojas.filter(l=>ids.includes(l.id)).map(l=>`<tr><td><b>${esc(l.nome)}</b></td>${segs.slice(-8).map(s=>{const r=semRow(l.id,s); return `<td class="num">${r.dias?`<span class="tag ${r.dias>=7?'bad':r.dias>=3?'warn':''}">${r.dias}d</span>`:''}${r.gasto?`<div class="small muted">${brlK(r.gasto).replace(' mil','k')}</div>`:(r.dias?'':'<span class="small muted">—</span>')}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small muted mt">Por loja: dias de equipamento parado na semana (etiqueta) e gasto com manutenção (embaixo).</p>`:'';

  /* chamados */
  const pode=lojasOperaveis().filter(l=>ids.includes(l.id)).length>0;
  const lista=(MN.filtro==='abertos'?abertos:C).slice().sort((a,b)=>(a.status==='resolvido')-(b.status==='resolvido')||a.aberto_em.localeCompare(b.aberto_em)*(MN.filtro==='abertos'?1:-1));
  const linhaC=c=>{const d=mnDias(c,c.aberto_em,c.resolvido_em||hoje), st=MN_ST[c.status]||['',c.status];
    return `<tr><td><b>${esc(c.equipamento)}</b> <span class="small muted">· ${esc(c.categoria)}</span>${ids.length>1?`<div class="small muted">${esc(lojaNome(c.loja_id))}</div>`:''}${c.descricao?`<div class="small muted">${esc(c.descricao)}</div>`:''}${c.solucao?`<div class="small">✓ ${esc(c.solucao)}</div>`:''}</td>
      <td><span class="tag ${st[0]}">${esc(st[1])}</span><div class="small muted">${c.impacto==='parado'?'parado':c.impacto==='parcial'?'funcionando parcial':'sem impacto'}</div></td>
      <td class="num">${fmtD(c.aberto_em).slice(0,5)}${c.resolvido_em?` → ${fmtD(c.resolvido_em).slice(0,5)}`:''}</td><td class="num"><b>${d} dia${d>1?'s':''}</b></td><td class="num hm">${c.custo!=null?brl(c.custo):'—'}</td><td class="hm">${esc(c.responsavel||'')}</td>
      <td class="num">${P.operar(c.loja_id)?`${c.status!=='resolvido'?`<button class="btn sm" data-mres="${c.id}">Resolvido</button> `:''}<button class="btn sm" data-medit="${c.id}">Editar</button>`:''}</td></tr>`};
  const e=MN.edit?MN.cham.find(c=>c.id===MN.edit)||{}:{};
  const lojasForm=lojasOperaveis().filter(l=>OPER.some(o=>o.id===l.id));
  const form=pode||MN.edit?`<details class="ev-d mt" id="mnForm" ${MN.edit||!C.length?'open':''}><summary><span class="ev-n"><b>${MN.edit?'Editar chamado':'Abrir chamado de manutenção'}</b> <span class="small muted">equipamento parado ou com defeito</span></span><span></span></summary><div style="padding:4px 14px 14px">
    <div class="mn-f">
      <label class="f">Loja<select class="inp" id="mnLoja">${optLojas(lojasForm,e.loja_id||MN.loja||(lojasForm[0]||{}).id)}</select></label>
      <label class="f">Equipamento<input class="inp" id="mnEq" list="mnEqL" value="${esc(e.equipamento||'')}" placeholder="ex.: Fritadeira 2"><datalist id="mnEqL">${MN_EQ.concat(uniq(MN.cham.map(c=>c.equipamento))).map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
      <label class="f">Categoria<select class="inp" id="mnCat">${MN_CAT.map(x=>`<option ${x===(e.categoria||'Refrigeração')?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="f">Impacto<select class="inp" id="mnImp">${[['parado','Parado'],['parcial','Funcionando parcial'],['sem impacto','Sem impacto na operação']].map(([v,t])=>`<option value="${v}" ${v===(e.impacto||'parado')?'selected':''}>${t}</option>`).join('')}</select></label>
      <label class="f">Parou em<input class="inp" type="date" id="mnAb" value="${e.aberto_em||hoje}" max="${hoje}"></label>
      <label class="f">Situação<select class="inp" id="mnSt">${Object.keys(MN_ST).map(v=>`<option value="${v}" ${v===(e.status||'aberto')?'selected':''}>${MN_ST[v][1]}</option>`).join('')}</select></label>
      <label class="f">Voltou a funcionar em<input class="inp" type="date" id="mnRes" value="${e.resolvido_em||''}" max="${hoje}"></label>
      <label class="f">Técnico ou fornecedor<input class="inp" id="mnResp" value="${esc(e.responsavel||'')}"></label>
      <label class="f">Custo do conserto (R$)<input class="inp" type="number" step="0.01" min="0" id="mnCusto" value="${e.custo??''}"></label>
      <label class="f mn-w">O que aconteceu<input class="inp" id="mnDesc" value="${esc(e.descricao||'')}" placeholder="ex.: não gela, temperatura em 12 °C"></label>
      <label class="f mn-w">Causa e solução<input class="inp" id="mnSol" value="${esc(e.solucao||'')}" placeholder="ex.: troca do termostato"></label>
    </div>
    <div class="actions mt"><button class="btn primary" id="mnSalvar">${MN.edit?'Salvar alterações':'Abrir chamado'}</button>${MN.edit?' <button class="btn" id="mnCancelar">Cancelar</button>':''}${MN.edit&&P.gestor?' <button class="btn" id="mnExcluir">Excluir</button>':''}</div></div></details>`:'';

  /* gastos (EverLoja) */
  let gastosHtml='';
  if(P.gestor){const meses=[addMes(mes,-2),mesAnt,mes];
    const porTipo=uniq(G.map(x=>x.tipo)).map(t=>({t,ms:meses.map(m=>sum(G.filter(x=>x.tipo===t&&x.mes===m),x=>+x.v_total||0))}));
    const porCat=uniq(G.filter(x=>x.mes>=addMes(mes,-2)).map(x=>x.cat)).map(k=>({k,v:sum(G.filter(x=>x.cat===k&&x.mes>=addMes(mes,-2)),x=>+x.v_total||0),n:G.filter(x=>x.cat===k&&x.mes>=addMes(mes,-2)).length})).sort((a,b)=>b.v-a.v), mxC=Math.max(1,...porCat.map(o=>o.v));
    const porLoja=lojas.filter(l=>ids.includes(l.id)).map(l=>({l,ms:meses.map(m=>sum(G.filter(x=>x.loja_id===l.id&&x.mes===m),x=>+x.v_total||0)),vs:meses.map(m=>lojaStats(l.id,m).fat||0)}));
    const top=G.filter(x=>x.mes>=addMes(mes,-2)).slice().sort((a,b)=>b.v_total-a.v_total).slice(0,15);
    const rep=(()=>{const m={}; G.filter(x=>x.mes>=addMes(mes,-2)&&x.tipo==='Peças e serviços').forEach(x=>{const k=x.loja_id+'|'+String(x.ds_item).slice(0,28); (m[k]=m[k]||[]).push(x)}); return Object.values(m).filter(v=>uniq(v.map(x=>x.nota)).length>=2).sort((a,b)=>sum(b,x=>x.v_total)-sum(a,x=>x.v_total)).slice(0,6)})();
    /* quanto pesa: 6 meses, % da venda, projeção do mês, meta do DRE */
    const meta=+dreBase().manutencao||1.5, m6=[]; for(let i=5;i>=0;i--) m6.push(addMes(mes,-i));
    const dPass=Math.max(1,+hoje.slice(8)-1), dMes=diasDoMes(mes).length, comDado=new Set(MN.gastos.map(x=>x.mes));
    const lin=lojas.filter(l=>ids.includes(l.id)).map(l=>{const g=m6.map(m=>sum(G.filter(x=>x.loja_id===l.id&&x.mes===m),x=>+x.v_total||0)), v=m6.map(m=>lojaStats(l.id,m).fat||0);
      const fech=m6.slice(0,5).map((m,i)=>i).filter(i=>v[i]>0&&comDado.has(m6[i])), med=fech.length?sum(fech,i=>g[i])/fech.length:0, medP=fech.length&&sum(fech,i=>v[i])?sum(fech,i=>g[i])/sum(fech,i=>v[i])*100:null;
      const pAt=v[5]?g[5]/v[5]*100:null; return {l,g,v,med,medP,pAt,proj:g[5]+med/30.4*(dMes-dPass),ch:MN.cham.filter(c=>c.loja_id===l.id&&c.aberto_em>=iniMes(addMes(mes,-2))).length}}).sort((a,b)=>b.g[5]+b.med-(a.g[5]+a.med));
    const rede=m6.map((m,i)=>({g:sum(lin,o=>o.g[i]),v:sum(lin,o=>o.v[i])})), pR=r=>r.v?r.g/r.v*100:null;
    const fechR=rede.slice(0,5).filter((r,i)=>r.v&&comDado.has(m6[i])), medR=fechR.length?sum(fechR,r=>r.g)/fechR.length:0, medRP=fechR.length?sum(fechR,r=>r.g)/sum(fechR,r=>r.v)*100:null;
    const projR=rede[5].g+medR/30.4*(dMes-dPass), projRP=rede[5].v?projR/(rede[5].v/dPass*dMes)*100:null, mxL=Math.max(1,...lin.map(o=>o.med));
    const tg=p=>p==null?'—':`<span class="tag ${p<=meta?'ok':p<=meta*1.3?'warn':'bad'}">${evPct(p)}</span>`;
    const ch3=MN.cham.filter(c=>ids.includes(c.loja_id)&&c.aberto_em>=iniMes(addMes(mes,-2))).length, ps3=sum(G.filter(x=>x.mes>=addMes(mes,-2)&&x.tipo==='Peças e serviços'),x=>+x.v_total||0);
    const forn=(()=>{const m={}; G.filter(x=>x.mes>=addMes(mes,-2)).forEach(x=>{const k=(x.fornecedor||'Sem fornecedor').trim(); const o=m[k]||(m[k]={k,v:0,n:new Set(),ls:new Set()}); o.v+=+x.v_total||0; o.n.add(x.nota); o.ls.add(lojaNome(x.loja_id))}); return Object.values(m).sort((a,b)=>b.v-a.v).slice(0,10)})(), mxF=Math.max(1,...forn.map(o=>o.v));
    const cats=uniq(G.filter(x=>x.mes>=addMes(mes,-2)).map(x=>x.cat)).map(k=>({k,v:sum(G.filter(x=>x.cat===k&&x.mes>=addMes(mes,-2)),x=>+x.v_total||0)})).sort((a,b)=>b.v-a.v).slice(0,7);
    const pesoHtml=`<div class="card mt"><h3>Quanto a manutenção pesa no faturamento <small>${esc(onde)} · meta do DRE: até ${evPct(meta)} da venda</small></h3>
      <div class="grid g4 mt">
        ${kp(`% da venda em ${mesTxt(mes).toLowerCase()}`,pR(rede[5]),'pct1',`${brl(rede[5].g)} sobre ${brlK(rede[5].v)} de venda`,pR(rede[5])==null?'':pR(rede[5])<=meta?'ok':pR(rede[5])<=meta*1.3?'warn':'bad')}
        ${kp('Projeção do mês',projR,'brl',`gasto até hoje + média diária dos meses fechados no resto do mês${projRP!=null?' · '+evPct(projRP)+' da venda':''}`)}
        ${kp('Média por mês',medR,'brl',`últimos ${fechR.length} meses fechados${medRP!=null?' · '+evPct(medRP)+' da venda':''}`)}
        ${kp('Média por loja/mês',lin.length?medR/lin.length:null,'brl',ch3?`${ch3} chamado(s) em 3 meses · ${brl(ps3/ch3)} de peça e serviço por chamado`:'peças, serviços, equipamentos e utensílios')}
      </div>
      <h4 class="mt">Gasto por loja <small class="muted">do maior para o menor · % da venda de cada loja · etiqueta verde dentro da meta</small></h4>
      <div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${m6.filter(m=>comDado.has(m)||m===mes).map(m=>`<th class="num">${mesTxt(m).slice(0,3)}${m===mes?' (até hoje)':''}</th>`).join('')}<th class="num">Média/mês</th><th class="num">Projeção ${mesTxt(mes).slice(0,3).toLowerCase()}</th></tr></thead><tbody>
      ${lin.map(o=>`<tr><td><b>${esc(o.l.nome)}</b>${evBar(o.med,mxL)}</td>${o.g.map((g,i)=>comDado.has(m6[i])||m6[i]===mes?`<td class="num">${g?brl(g):'—'}<div class="small">${g&&o.v[i]?tg(g/o.v[i]*100):''}</div></td>`:'').join('')}<td class="num"><b>${o.med?brl(o.med):'—'}</b><div class="small">${tg(o.medP)}</div></td><td class="num">${o.g[5]?brl(o.proj):'—'}</td></tr>`).join('')}
      <tr><td><b>Rede</b></td>${rede.map((r,i)=>comDado.has(m6[i])||m6[i]===mes?`<td class="num"><b>${r.g?brl(r.g):'—'}</b><div class="small">${r.g&&r.v?tg(pR(r)):''}</div></td>`:'').join('')}<td class="num"><b>${brl(medR)}</b><div class="small">${tg(medRP)}</div></td><td class="num"><b>${brl(projR)}</b></td></tr></tbody></table></div>
      ${cats.length?`<h4 class="mt">Tipo de peça × loja <small class="muted">últimos 3 meses</small></h4><div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${cats.map(c=>`<th class="num">${esc(c.k)}</th>`).join('')}</tr></thead><tbody>
        ${lin.map(o=>`<tr><td><b>${esc(o.l.nome)}</b></td>${cats.map(c=>{const v=sum(G.filter(x=>x.loja_id===o.l.id&&x.cat===c.k&&x.mes>=addMes(mes,-2)),x=>+x.v_total||0); return `<td class="num">${v?brl(v):'<span class="small muted">—</span>'}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>`:''}
      ${forn.length?`<h4 class="mt">Fornecedores de manutenção <small class="muted">últimos 3 meses</small></h4><div class="ev-forn mt">${forn.map(o=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(o.k)}</b><small class="muted">${o.n.size} nota(s) · ${esc([...o.ls].join(', '))}</small></span><b>${brl(o.v)}</b>${evBar(o.v,mxF)}</div>`).join('')}</div>`:''}
    </div>`;
    gastosHtml=pesoHtml+`<div class="card mt"><h3>Gasto com manutenção <small>compras do EverLoja · ${esc(onde)} · fora do CMV</small></h3>
      <div class="tbl-wrap"><table class="ev-t"><thead><tr><th>Loja</th>${meses.map(m=>`<th class="num">${mesTxt(m)}${m===mes?' (até hoje)':''}</th>`).join('')}</tr></thead><tbody>
      ${porLoja.map(o=>`<tr><td><b>${esc(o.l.nome)}</b></td>${o.ms.map((v,i)=>`<td class="num">${v?brl(v):'—'}${v&&o.vs[i]?`<div class="small muted">${evPct(v/o.vs[i]*100)} da venda</div>`:''}</td>`).join('')}</tr>`).join('')}
      ${porTipo.map(o=>`<tr><td class="small muted">${esc(o.t)}</td>${o.ms.map(v=>`<td class="num small muted">${v?brl(v):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="grid g2 mt"><div><h4>Para onde foi o dinheiro <small class="muted">últimos 3 meses, pelo tipo de peça</small></h4><div class="ev-forn mt">${porCat.map(o=>`<div class="ev-fr"><span class="ev-fn"><b>${esc(o.k)}</b><small class="muted">${o.n} compra(s)</small></span><b>${brl(o.v)}</b>${evBar(o.v,mxC)}</div>`).join('')||'<div class="empty">Sem compras.</div>'}</div></div>
        <div><h4>Maiores compras <small class="muted">últimos 3 meses</small></h4><div class="tbl-wrap ev-scroll mt"><table class="ev-t"><tbody>${top.map(x=>`<tr><td>${esc(x.ds_item)}<div class="small muted">${esc(lojaNome(x.loja_id))} · ${x.data?fmtD(x.data).slice(0,5):''} · ${esc(x.fornecedor||'')} · ${esc(x.cat)}</div></td><td class="num"><b>${brl(x.v_total)}</b></td></tr>`).join('')}</tbody></table></div></div></div>
      ${rep.length?`<h4 class="mt">Peça comprada mais de uma vez na mesma loja <small class="muted">sinal de defeito que volta</small></h4><div class="tbl-wrap"><table class="ev-t"><tbody>${rep.map(v=>`<tr><td><b>${esc(v[0].ds_item)}</b><div class="small muted">${esc(lojaNome(v[0].loja_id))} · ${uniq(v.map(x=>x.data)).sort().map(d=>fmtD(d).slice(0,5)).join(', ')}</div></td><td class="num">${uniq(v.map(x=>x.nota)).length} notas · <b>${brl(sum(v,x=>x.v_total))}</b></td></tr>`).join('')}</tbody></table></div>`:''}</div>`}

  /* análises */
  const an=[]; const add=(n,t,x)=>an.push({n,t,x});
  if(parados.length) add('bad',`${parados.length} equipamento(s) parado(s) agora`,parados.map(c=>`${c.equipamento} (${lojaNome(c.loja_id)}, ${mnDias(c,c.aberto_em,hoje)} dia${mnDias(c,c.aberto_em,hoje)>1?'s':''})`).join(' · '));
  if(velhos.length) add('warn',`${velhos.length} chamado(s) aberto(s) há mais de 7 dias`,'Cobrar o técnico ou o fornecedor da peça e registrar a previsão na situação "aguardando peça".');
  reinc.forEach(v=>add('warn',`${v[0].equipamento} da ${lojaNome(v[0].loja_id)} parou ${v.length} vezes em 90 dias`,'Defeito que volta: avaliar manutenção preventiva ou troca do equipamento.'));
  if(P.gestor&&gMes&&vendaMes&&gAnt&&vendaAnt&&gMes/vendaMes>gAnt/vendaAnt*1.5&&gMes>1000) add('warn',`Gasto com manutenção em ${mesTxt(mes).toLowerCase()} acima do mês anterior`,`${brl(gMes)} (${evPct(gMes/vendaMes*100)} da venda) contra ${brl(gAnt)} (${evPct(gAnt/vendaAnt*100)}) em ${mesTxt(mesAnt).toLowerCase()}.`);
  if(P.gestor&&typeof dreBase==='function'){const mt=+dreBase().manutencao||1.5; lojas.filter(l=>ids.includes(l.id)).forEach(l=>{const m3=[addMes(mes,-3),addMes(mes,-2),mesAnt], g=sum(MN.gastos.filter(x=>x.loja_id===l.id&&m3.includes(x.mes)),x=>+x.v_total||0), v=sum(m3,m=>lojaStats(l.id,m).fat||0); if(v&&g/v*100>mt*1.3&&g>1500) add('warn',`${l.nome}: manutenção em ${evPct(g/v*100)} da venda nos últimos 3 meses`,`${brl(g)} no período, acima da meta de ${evPct(mt)}. Ver as maiores compras e as peças repetidas da loja.`)})}
  if(!MN.cham.length) add('info','Comece registrando cada equipamento que parar','Com os chamados abertos pelas lojas, a aba calcula os dias de equipamento parado, o tempo médio de conserto e os equipamentos que mais quebram, semana a semana. O gasto com peças e serviços já vem do EverLoja.');

  el.innerHTML=`
  <div class="card ev-top"><div class="rs-top">
    <label class="f" style="margin:0"><span>Loja</span><select class="inp" id="mnSel"><option value="">Rede (${lojas.length} lojas)</option>${optLojas(lojas,MN.loja)}</select></label>
  </div><div class="small muted mt">Chamados de equipamento parado lançados pelas lojas e gasto com manutenção vindo do EverLoja (peças, serviços, equipamentos e utensílios). Esses gastos ficam fora do CMV.</div></div>
  <div class="grid mn-k mt" id="mnKpis">
    ${kp('Parados agora',parados.length,'int',parados.length?esc(uniq(parados.map(c=>c.equipamento)).slice(0,3).join(', ')):'nenhum equipamento parado',parados.length?'bad':'')}
    ${kp('Dias de equipamento parado',diasMes,'int',`em ${mesTxt(mes).toLowerCase()} · soma dos dias de cada equipamento`,diasMes>=10?'bad':diasMes>=4?'warn':'')}
    ${kp('Tempo médio de conserto',mttr,'dias',res90.length?`${res90.length} chamado(s) resolvido(s) em 90 dias`:'sem chamado resolvido em 90 dias')}
    ${kp('Abertos há mais de 7 dias',velhos.length,'int',velhos.length?'cobrar técnico ou peça':'tudo em dia',velhos.length?'warn':'')}
    ${P.gestor?kp('Gasto com manutenção',gMes,'brl',`${mesTxt(mes).toLowerCase()} até hoje${vendaMes?' · '+evPct(gMes/vendaMes*100)+' da venda':''}${gAnt?' · '+mesTxt(mesAnt).toLowerCase()+': '+brlK(gAnt):''}`):''}
  </div>
  ${an.length?`<div class="card mt"><h3>Pontos de atenção</h3><div class="rs-an">${an.map(a=>`<div class="rs-ai ${a.n}"><b>${esc(a.t)}</b><p>${esc(a.x)}</p></div>`).join('')}</div></div>`:''}
  <div class="card mt"><h3>Chamados <small>${abertos.length} aberto(s) · ${C.length} no total</small></h3>
    <div class="ev-seg"><button class="${MN.filtro==='abertos'?'on':''}" data-mf="abertos">Abertos <b>${abertos.length}</b></button><button class="${MN.filtro==='todos'?'on':''}" data-mf="todos">Todos <b>${C.length}</b></button></div>
    ${lista.length?`<div class="tbl-wrap mt"><table class="ev-t"><thead><tr><th>Equipamento</th><th>Situação</th><th class="num">Parou → voltou</th><th class="num">Parado</th><th class="num hm">Custo</th><th class="hm">Técnico</th><th></th></tr></thead><tbody>${lista.map(linhaC).join('')}</tbody></table></div>`:`<div class="empty mt">${MN.filtro==='abertos'?'Nenhum chamado aberto.':'Nenhum chamado registrado ainda.'}</div>`}
    ${form}</div>
  <div class="card mt"><h3>Semana a semana <small>${esc(onde)} · últimas 12 semanas · segunda a domingo</small></h3>${semHtml}${lojaSemHtml}</div>
  ${gastosHtml}`;

  animateKpis(el);
  $('#mnSel').onchange=e=>{MN.loja=e.target.value;renderManut()};
  el.querySelectorAll('[data-mf]').forEach(b=>b.onclick=()=>{MN.filtro=b.dataset.mf;renderManut()});
  el.querySelectorAll('[data-medit]').forEach(b=>b.onclick=()=>{MN.edit=+b.dataset.medit;renderManut().then(()=>{const f=$('#mnForm');if(f)f.scrollIntoView({behavior:'smooth',block:'center'})})});
  el.querySelectorAll('[data-mres]').forEach(b=>b.onclick=async()=>{const c=MN.cham.find(x=>x.id===+b.dataset.mres); const sol=await pedir('Equipamento voltou a funcionar',`${c.equipamento} · o que foi feito? (opcional)`,{valor:c.solucao||'',ok:'Marcar como resolvido'}); if(sol===null) return;
    if(await dbw(sb.from('manutencao_chamados').update({status:'resolvido',resolvido_em:isoHoje(),solucao:sol||c.solucao||null}).eq('id',c.id),'Chamado resolvido.')){await mnCarregar(true);renderManut()}});
  const sv=$('#mnSalvar'); if(sv) sv.onclick=async()=>{const v=id=>($('#'+id)||{}).value;
    const r={loja_id:v('mnLoja'),equipamento:(v('mnEq')||'').trim(),categoria:v('mnCat'),impacto:v('mnImp'),aberto_em:v('mnAb')||isoHoje(),status:v('mnSt'),resolvido_em:v('mnRes')||null,responsavel:(v('mnResp')||'').trim()||null,custo:v('mnCusto')===''?null:+v('mnCusto'),descricao:(v('mnDesc')||'').trim()||null,solucao:(v('mnSol')||'').trim()||null};
    if(!r.equipamento){toast('Informe o equipamento.');return}
    if(r.resolvido_em&&r.resolvido_em<r.aberto_em){toast('A data em que voltou não pode ser antes da data em que parou.');return}
    if(r.resolvido_em&&r.status!=='resolvido') r.status='resolvido';
    const q=MN.edit?sb.from('manutencao_chamados').update(r).eq('id',MN.edit):sb.from('manutencao_chamados').insert(r);
    if(await dbw(q,MN.edit?'Chamado atualizado.':'Chamado aberto.')){MN.edit=null;await mnCarregar(true);renderManut()}};
  const cc=$('#mnCancelar'); if(cc) cc.onclick=()=>{MN.edit=null;renderManut()};
  const ex=$('#mnExcluir'); if(ex) ex.onclick=async()=>{if(!confirm('Excluir este chamado?'))return; if(await dbw(sb.from('manutencao_chamados').delete().eq('id',MN.edit),'Chamado excluído.')){MN.edit=null;await mnCarregar(true);renderManut()}};
}
