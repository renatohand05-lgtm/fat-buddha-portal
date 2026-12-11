/* Gestão de Delivery: leitura do dia no Portal do Parceiro iFood (sessão do usuário, aba portal.ifood.com.br)
   FBDel.coletar()  → KPIs de 7 e 30 dias (e períodos anteriores), série diária, motivos de cancelamento,
                      disponibilidade e nota das avaliações, das 5 lojas. Resultado em FBDel.pacote.
   FBDel.botao()    → botão "Enviar ao Portal Fat Buddha" (o envio precisa de um clique; grava via delivery_atualizar). */
(function(){
const LOJAS={brooklyn:'ca88097f-2669-49c2-a416-98ac94bf0f10',perdizes:'04ccd87f-a3e4-4dc4-a966-22ab2f79fd8a',vilamariana:'5ca3b360-3e9b-47c7-859b-deda86db4673',tatuape:'5aa2afca-c645-42b2-8ae2-8044e8b40f16',butanta:'cac4e7d6-5c2d-450b-bf32-a94e50290cfb'};
const PORTAL='https://portalfatbuddha.com.br';
const F=window.FBDel={pacote:null,resultado:null,estado:'parado'};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const G=async u=>{for(let i=0;i<4;i++){const r=await fetch(u,{credentials:'include'});if(r.status===429){await sl(8000);continue}return r.ok?r.json():{}}return {}};
// período: padrão = últimos 7 e 30 dias do iFood; com {ate:'AAAA-MM-DD'} as janelas terminam nesse dia (period=CUSTOM)
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const QP=(per,ate)=>ate?`?period=CUSTOM&startDay=${addD(ate,per==='LAST_7_DAYS'?-6:-29)}&finalDay=${ate}&platform=IFOOD`:'?period='+per+'&platform=IFOOD';
F.coletar=async function(opt){
  opt=opt||{}; F.ate=opt.ate||null;
  F.estado='lendo'; const lojas={}; let W=null, ate=null;
  for(const [l,id] of Object.entries(LOJAS)){
    const B='https://portal-api.ifood.com.br/next-web-bff/merchants/'+id+'/performance/', k={}, o=lojas[l]={};
    let p7=null,p30=null;
    for(const [w,per] of [['d7','LAST_7_DAYS'],['d30','LAST_30_DAYS']]){
      const q=QP(per,F.ate);
      const [s,c,a]=await Promise.all([G(B+'sales'+q),G(B+'operation/cancellation'+q+'&includePartial=true'),G(B+'operation/availability'+q)]);
      if(!s.totalAmount){F.estado='erro: '+l+' sem vendas (sessão do iFood?)';continue}
      const v=s.totalAmount.value, vc=s.totalAmount.comparativePercentage, n=s.totalSales.value, nc=s.totalSales.comparativePercentage, rep=c.report||[];
      const novaLoja=vc!=null&&vc>=0.99; // loja nova: o iFood compara com período sem venda
      k[w]={gmv:v,orders:n,cancelled:rep.reduce((t,x)=>t+(x.currentValue||0),0)};
      k[w+'prev']=novaLoja?{gmv:null,orders:null,cancelled:null}:{gmv:vc>-1?Math.round(v/(1+vc)*100)/100:null,orders:nc>-1?Math.round(n/(1+nc)):null,cancelled:rep.reduce((t,x)=>t+(x.previousValue||0),0)};
      if(w==='d7'){p7=s.periods; const g=async t=>(await G(B+'sales/report'+q+'&type='+t)).report||[]; const [rn,rv]=await Promise.all([g('TOTAL_SALES'),g('TOTAL_AMOUNT')]);
        const cd=Object.fromEntries(rep.map(x=>[x.currentStartAtDate,x.currentValue]));
        o.daily=rn.filter(x=>x.currentValue>0).map((x,i)=>({storeId:id,date:x.currentStartAtDate,orders:x.currentValue,gmv:(rv.find(y=>y.currentStartAtDate===x.currentStartAtDate)||{}).currentValue??null,cancelled:cd[x.currentStartAtDate]??0}))}
      else{p30=s.periods; o.cancelReasons=(c.byReason||[]).map(x=>({storeId:id,reason:x.reason,count:x.total,merchant:!!x.isMerchantResponsibility}));
        o.availability=[{storeId:id,pct:a.openTimePercentage??null,openHours:a.openTime?Math.round(a.openTime.hours+a.openTime.minutes/60):null,closures:null,closedMinutes:null}]}
      await sl(250);
    }
    if(!p7||!p30) continue;
    // nota: avaliações do iFood por dia, nas mesmas janelas
    const rv={}; let pg=1,tot=1; while(pg<=tot&&pg<80){const j=await G(`https://portal-api.ifood.com.br/review-web-bff/v3/stores/${id}/reviews?startDate=${p30.previousStartAtDate}&endDate=${p30.currentFinishAtDate}&pageSize=100&page=${pg}&type=order`);tot=(j.page&&j.page.total)||0;(j.reviews||[]).forEach(r=>{const d=(r.createdAt||'').slice(0,10);rv[d]=rv[d]||[0,0];rv[d][0]++;rv[d][1]+=r.rating});pg++}
    const nota=(a,b)=>{let n=0,s=0;Object.entries(rv).forEach(([d,[c,t]])=>{if(d>=a&&d<=b){n+=c;s+=t}});return {ratingCount:n,rating:n?Math.round(s/n*1000)/1000:null}};
    Object.assign(k.d7,nota(p7.currentStartAtDate,p7.currentFinishAtDate)); Object.assign(k.d7prev,nota(p7.previousStartAtDate,p7.previousFinishAtDate));
    Object.assign(k.d30,nota(p30.currentStartAtDate,p30.currentFinishAtDate)); if(k.d30prev.gmv!=null) Object.assign(k.d30prev,nota(p30.previousStartAtDate,p30.previousFinishAtDate));
    o.kpis=k;
    if(!W){W={d7:{start:p7.currentStartAtDate,end:p7.currentFinishAtDate},d7prev:{start:p7.previousStartAtDate,end:p7.previousFinishAtDate},d30:{start:p30.currentStartAtDate,end:p30.currentFinishAtDate},d30prev:{start:p30.previousStartAtDate,end:p30.previousFinishAtDate}};ate=p7.currentFinishAtDate}
  }
  // o iFood só consolida o dia anterior ao longo da manhã: se o último dia vier zerado, as janelas ainda não fecharam
  const ult=Object.values(lojas).flatMap(o=>o.daily||[]).filter(d=>d.date===ate).reduce((t,d)=>t+d.orders,0);
  if(!W){F.estado='erro: nenhuma loja lida';return null}
  // dia com as lojas fechadas (confraternização, Natal, Ano-Novo) vem zerado mesmo consolidado: não trava a leitura
  const FECH=window.FB_FECHADOS||F.fechados;
  if(!ult&&!FECH.includes(ate)){F.estado='iFood ainda não consolidou '+ate;F.pacote=null;return null}
  // consolidando aos poucos (de madrugada vem só uma parte dos pedidos): menos da metade da média dos 6 dias anteriores ainda não fechou
  {const ds=Object.values(lojas).flatMap(o=>o.daily||[]), ant=[...new Set(ds.map(d=>d.date))].filter(d=>d<ate&&!FECH.includes(d)).sort().slice(-6);
   const med=ant.length?ant.reduce((t,d)=>t+ds.filter(x=>x.date===d).reduce((s,x)=>s+x.orders,0),0)/ant.length:0;
   if(ult&&med&&ult<med*0.5&&!FECH.includes(ate)){
     // volta um dia: manda as janelas até o último dia já fechado
     if(!opt.ate&&!opt.semVoltar){F.log=(F.log||[]).concat(`${ate} ainda consolidando (${ult} de ~${Math.round(med)} pedidos): lendo até ${addD(ate,-1)}`); return F.coletar({ate:addD(ate,-1),semVoltar:true})}
     F.estado=`iFood ainda consolidando ${ate} (${ult} de ~${Math.round(med)} pedidos)`;F.pacote=null;return null}}
  F.pacote={fonte:'delivery_upd',data_ate:ate,windows:W,lojas};
  try{ const dd=await F.diario30(); if(dd.length) F.pacote.diario={dias:dd} }catch(e){ F.diaErro=e.message }
  // logística do dia anterior (Desempenho › Logística, período "Ontem"), loja a loja
  if(F.comLogistica!==false){ try{ F.estado='lendo a logística'; const dl=await F.logistica(); if(dl.length) F.pacote.logistica={dias:dl} }catch(e){ F.logErro=e.message } }
  F.estado='pronto: '+Object.keys(lojas).length+' lojas até '+ate+(F.pacote.logistica?' · logística de '+F.pacote.logistica.dias.length+' loja(s)':''); return F.pacote;
};
/* dia a dia dos últimos 7 dias (o iFood agrupa por semana em 30 dias) (pedidos, venda, cancelados e avaliações do iFood) para completar o ifood_diario */
F.diario30=async function(){
  const out=[];
  for(const [l,id] of Object.entries(LOJAS)){
    const B='https://portal-api.ifood.com.br/next-web-bff/merchants/'+id+'/performance/', q=QP('LAST_7_DAYS',F.ate); // 30 dias vem por semana: dia a dia só nos 7 dias
    const [s,c]=await Promise.all([G(B+'sales'+q),G(B+'operation/cancellation'+q+'&includePartial=true')]); if(!s.periods) continue;
    const g=async t=>(await G(B+'sales/report'+q+'&type='+t)).report||[]; const [rn,rv]=await Promise.all([g('TOTAL_SALES'),g('TOTAL_AMOUNT')]);
    const cd=Object.fromEntries((c.report||[]).map(x=>[x.currentStartAtDate,x.currentValue]));
    const av={}; let pg=1,tot=1; while(pg<=tot&&pg<60){const j=await G(`https://portal-api.ifood.com.br/review-web-bff/v3/stores/${id}/reviews?startDate=${s.periods.currentStartAtDate}&endDate=${s.periods.currentFinishAtDate}&pageSize=100&page=${pg}&type=order`);tot=(j.page&&j.page.total)||0;(j.reviews||[]).forEach(r=>{const d=(r.createdAt||'').slice(0,10);av[d]=av[d]||[0,0];av[d][0]++;av[d][1]+=r.rating});pg++}
    rn.forEach(x=>{const d=x.currentStartAtDate; if(!(x.currentValue>0)) return; const a=av[d];
      out.push({l,d,ped:x.currentValue,fat:(rv.find(y=>y.currentStartAtDate===d)||{}).currentValue??null,canc:cd[d]??0,nav:a?a[0]:0,nota:a?Math.round(a[1]/a[0]*1000)/1000:null})});
    await sl(250);
  }
  return out;
};
F.botaoDia=function(dias){ let b=document.getElementById('fbDiaEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbDiaEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:80px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;cursor:pointer';
  b.onclick=()=>{ const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'ifood_dia',p:{dias}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultadoDia=e.data; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h) };
  document.body.appendChild(b); return dias.length+' dias prontos'};
F.fechados=['2026-12-08','2026-12-24','2026-12-25','2026-12-31'];
const NOMES={brooklyn:'Fat Buddha - Brooklin',perdizes:'Fat Buddha - Perdizes',vilamariana:'Fat Buddha Vila Mariana',tatuape:'Fat Buddha - Tatuapé',butanta:'Fat Buddha - Butantã'};
const lojaAtual=()=>{const b=[...document.querySelectorAll('button')].find(x=>/^Fat Buddha/.test(x.innerText.trim()));return b?b.innerText.trim():''};
const ontemSP=()=>new Date(Date.now()-3*3600e3-864e5).toISOString().slice(0,10);
async function trocar(nome){
  if(lojaAtual()===nome) return;
  [...document.querySelectorAll('button')].find(b=>/^Fat Buddha/.test(b.innerText.trim())).click(); await sl(1500);
  const tl=[...document.querySelectorAll('button,a,li,div,span')].filter(e=>e.innerText&&e.innerText.trim()==='Trocar loja').pop(); if(tl) tl.click(); await sl(3000);
  const acha=()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.innerText&&e.innerText.trim()===nome).pop();
  let el=acha(); for(let i=0;i<8&&!el;i++){ document.querySelectorAll('*').forEach(x=>{if(x.scrollHeight>x.clientHeight+20&&getComputedStyle(x).overflowY!=='visible') x.scrollTop+=400}); await sl(600); el=acha() }
  if(!el) throw new Error('loja '+nome+' não encontrada'); el.scrollIntoView({block:'center'}); await sl(300); el.click();
  for(let i=0;i<20&&lojaAtual()!==nome;i++) await sl(700); await sl(5000);
  if(lojaAtual()!==nome) throw new Error('não trocou para '+nome);
}
async function irLog(){
  if(location.pathname!=='/performance-v2/logistic'){history.pushState({},'','/performance-v2/logistic');dispatchEvent(new PopStateEvent('popstate',{state:{}}))}
  for(let i=0;i<50&&!document.body.innerText.includes('Resumo logístico');i++) await sl(500); await sl(1500);
  if(!document.body.innerText.includes('Resumo logístico')) throw new Error('tela de Logística não abriu');
}
const resumo=()=>{const t=document.body.innerText, i=t.indexOf('Resumo logístico'); return i<0?'':t.slice(i,i+900)};
async function periodoOntem(){
  const perto=(el,txt)=>{let p=el;for(let k=0;k<5&&p;k++){p=p.parentElement;if(p&&p.innerText&&p.innerText.includes(txt))return p}return null};
  const lab=[...document.querySelectorAll('label')].find(l=>l.innerText.trim()==='Período');
  const bt=(lab&&lab.parentElement&&lab.parentElement.parentElement&&lab.parentElement.parentElement.querySelector('[aria-label="Abrir lista de opções"]'))
    ||[...document.querySelectorAll('[aria-label="Abrir lista de opções"]')].find(b=>{const c=perto(b,'Período');return c&&!c.innerText.includes('Raio de entrega')});
  if(!bt) throw new Error('filtro Período não encontrado'); bt.click(); await sl(800);
  const op=[...document.querySelectorAll('[role=option]')].find(o=>o.innerText.trim()==='Ontem'); if(!op) throw new Error('opção Ontem não encontrada'); op.click(); await sl(600);
  const ex=[...document.querySelectorAll('button')].find(b=>/^Exportar$/.test(b.innerText.trim())), todos=[...document.querySelectorAll('button')], ap=ex?todos[todos.indexOf(ex)-1]:null;
  const antes=resumo(); if(ap&&!ap.innerText.trim()) ap.click();
  for(let i=0;i<24;i++){await sl(500); if(resumo()!==antes) break} await sl(2500);
}
function lerResumo(){
  const s=resumo().split('\n').map(x=>x.trim()).filter(Boolean), mn=x=>{const m=String(x||'').match(/^([+-]?\d+)\s*min$/);return m?+m[1]:null};
  const v=lbl=>{const i=s.indexOf(lbl);if(i<0)return [null,null];const a=mn(s[i+1]),d=mn(s[i+2]);return [a,d]};
  const [ent,dEnt]=v('Tempo médio real de entrega'), [prep,dPrep]=v('Tempo médio de preparo do pedido'), [canc]=v('Pedidos cancelados por atraso');
  const [aloc]=v('iFood alocou o entregador'), [ateL]=v('Entregador foi à caminho da loja'), [esp]=v('Entregador esperou na loja'), [ateC]=v('Entregador foi ao cliente');
  return {ent,prom:ent!=null?ent-(dEnt||0):null,prep,cfg:prep!=null?prep-(dPrep||0):null,canc,aloc,ate_loja:ateL,esp,ate_cli:ateC};
}
F.logistica=async function(ids=Object.keys(NOMES)){
  const d=F.ate&&F.ate<ontemSP()?F.ate:ontemSP(), orig=lojaAtual(), out=[]; F.logLog=[];
  for(const l of ids){ try{ await trocar(NOMES[l]); await irLog(); if(d===ontemSP()) await periodoOntem(); else await periodoDia(d); const r=lerResumo();
      if(!r.ent&&!r.prep){F.logLog.push(l+': '+d+' ainda sem logística no iFood');continue}
      out.push({l,d,...r}); F.logLog.push(l+': entrega '+r.ent+' min · preparo '+r.prep+' min');
    }catch(e){F.logLog.push(l+': erro '+e.message)} }
  try{ if(orig&&lojaAtual()!==orig) await trocar(orig) }catch(e){}
  return out;
};
/* histórico da logística dia a dia: o iFood deixa escolher datas dos últimos ~60 dias (Personalizado, um dia por vez).
   FBDel.logHist(['brooklyn',...], 'AAAA-MM-DD', 'AAAA-MM-DD') → guarda em localStorage 'fblog' (retoma de onde parou) e em FBDel.hist;
   FBDel.botaoLog() → botão "Enviar ao Portal Fat Buddha" com a logística (grava via ifood_logistica_importar). */
const MES_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const rotDia=d=>{const [y,m,dd]=d.split('-');return `${MES_EN[+m-1]} ${dd} ${y}`};
async function abrirPeriodo(){const lab=[...document.querySelectorAll('label')].find(l=>l.innerText.trim()==='Período');const bt=lab&&lab.parentElement.parentElement.querySelector('[aria-label="Abrir lista de opções"]');if(!bt)throw new Error('filtro Período não encontrado');bt.click();await sl(700)}
async function periodoDia(d){
  await abrirPeriodo(); const op=[...document.querySelectorAll('[role=option]')].find(o=>o.innerText.trim()==='Personalizado'); if(!op) throw new Error('opção Personalizado não encontrada'); op.click(); await sl(900);
  const alvo=d.slice(0,7);
  for(let k=0;k<6;k++){const c=[...document.querySelectorAll('.DayPicker-Day[aria-label]')].find(x=>!/outside/.test(x.className)); if(!c) throw new Error('calendário não abriu');
    const [mm,,yy]=c.getAttribute('aria-label').slice(4).split(' '), cur=yy+'-'+String(MES_EN.indexOf(mm)+1).padStart(2,'0'); if(cur===alvo) break;
    document.querySelector(cur>alvo?'[aria-label="Mês anterior"]':'[aria-label="Próximo mês"]').click(); await sl(350)}
  const dia=()=>[...document.querySelectorAll('.DayPicker-Day')].find(x=>(x.getAttribute('aria-label')||'').endsWith(rotDia(d))&&!/outside/.test(x.className));
  let el=dia(); if(!el||el.getAttribute('aria-disabled')==='true') throw new Error(d+' fora do período que o iFood deixa escolher');
  el.click(); await sl(300); el=dia(); if(el) el.click(); await sl(400);
  const ex=[...document.querySelectorAll('button')].find(b=>/^Exportar$/.test(b.innerText.trim())), todos=[...document.querySelectorAll('button')], ap=ex?todos[todos.indexOf(ex)-1]:null;
  const antes=resumo(); if(ap) ap.click(); for(let i=0;i<10;i++){await sl(400); if(resumo()!==antes) break} await sl(1800);
}
F.hist=(()=>{try{return JSON.parse(localStorage.getItem('fblog')||'{}')}catch(e){return {}}})();
F.logHist=async function(ids,de,ate){
  F.histLog=[]; F.parar=false; const orig=lojaAtual();
  for(const l of ids){ if(F.parar) break;
    try{ await trocar(NOMES[l]); await irLog() }catch(e){F.histLog.push(l+': erro '+e.message);continue}
    for(let d=de;d<=ate&&!F.parar;d=new Date(Date.parse(d+'T12:00:00Z')+864e5).toISOString().slice(0,10)){
      const k=l+'|'+d; if(F.hist[k]!==undefined) continue;
      try{ F.estado='logística '+l+' '+d; await periodoDia(d); const r=lerResumo(); F.hist[k]=(!r.ent&&!r.prep)?null:{l,d,...r};
        localStorage.setItem('fblog',JSON.stringify(F.hist)) }catch(e){F.histLog.push(k+': '+e.message)} }
    F.histLog.push(l+': ok') }
  try{ if(orig&&lojaAtual()!==orig) await trocar(orig) }catch(e){}
  F.estado='histórico pronto'; return Object.values(F.hist).filter(Boolean).length;
};
F.botaoLog=function(){
  const dias=Object.values(F.hist).filter(Boolean); let b=document.getElementById('fbLogEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbLogEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'ifood_log',p:{dias}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultadoLog=e.data; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h) };
  document.body.appendChild(b); return dias.length+' dias prontos';
};
F.botao=function(){
  let b=document.getElementById('fbDelEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbDelEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ if(!F.pacote){b.textContent='Nada para enviar';return}
    const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'delivery_upd',p:F.pacote},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultado=e.data; F.estado=e.data.ok?'gravado':'erro: '+e.data.erro; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h) };
  document.body.appendChild(b); return 'botão pronto';
};
})();
