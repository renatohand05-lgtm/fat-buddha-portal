/* Campanhas (Desempenho › Marketing) e Financeiro do Portal do Parceiro iFood, lidos na tela (sessão do usuário).
   Na aba portal.ifood.com.br/performance-v2/marketing, com a loja certa aberta:
     await FBFin.marketing('30')            → últimos 30 dias (resumo + todas as campanhas)
     await FBFin.marketing('Novembro 2026') → mês fechado (o iFood guarda os 3 últimos meses fechados)
   Na tela Financeiro (portal.ifood.com.br/revenue/billaas/home):
     FBFin.financeiro()                     → resumo do mês aberto na tela
   Tudo fica em FBFin.lojas[<loja>] e também em localStorage 'fbfin' (sobrevive à troca de loja).
   FBFin.botao() → "Enviar ao Portal Fat Buddha" (grava via financeiro_importar). Só leitura: não altera nada no iFood. */
(function(){
const NOME={'Fat Buddha - Brooklin':'brooklyn','Fat Buddha - Perdizes':'perdizes','Fat Buddha Vila Mariana':'vilamariana','Fat Buddha - Tatuapé':'tatuape','Fat Buddha - Butantã':'butanta'};
const UUID={brooklyn:'ca88097f-2669-49c2-a416-98ac94bf0f10',perdizes:'04ccd87f-a3e4-4dc4-a966-22ab2f79fd8a',vilamariana:'5ca3b360-3e9b-47c7-859b-deda86db4673',tatuape:'5aa2afca-c645-42b2-8ae2-8044e8b40f16',butanta:'cac4e7d6-5c2d-450b-bf32-a94e50290cfb'};
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const PORTAL='https://portalfatbuddha.com.br';
const F=window.FBFin=window.FBFin||{lojas:{},resultado:null,estado:'parado'};
try{F.lojas=Object.assign(JSON.parse(localStorage.getItem('fbfin')||'{}'),F.lojas)}catch(e){}
const salva=()=>{try{localStorage.setItem('fbfin',JSON.stringify(F.lojas))}catch(e){}};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const lab=b=>(b.getAttribute('aria-label')||b.innerText||'').trim();
const num=s=>{if(s==null)return null;const m=String(s).replace(/\s/g,'').match(/(-?)R?\$?(-?)([\d.]+,\d{2}|[\d.]+)/);if(!m)return null;const v=+m[3].replace(/\./g,'').replace(',','.');return (m[1]||m[2])?-v:v};
const dmy=s=>{const m=s&&s.match(/(\d\d)\/(\d\d)\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:null};
F.loja=()=>{const b=[...document.querySelectorAll('button')].find(x=>/^Fat Buddha/.test(x.innerText.trim()));return b?NOME[b.innerText.trim()]||null:null};
const clicaTexto=(txt,raiz=document)=>{const el=[...raiz.querySelectorAll('button,label,[role=radio],[role=button],span,div')].filter(e=>e.children.length<=2&&(e.innerText||'').trim()===txt).pop();if(el){(el.closest('button,label,[role=radio],[role=button]')||el).click();return true}return false};
async function filtro(periodo){
  let af=null; for(let i=0;i<25&&!af;i++){af=[...document.querySelectorAll('button')].find(b=>lab(b)==='Alterar filtros'); if(!af) await sl(800)} if(!af) throw new Error('botão Alterar filtros não encontrado');
  af.click(); await sl(1500); const dlg=document;
  if(periodo==='30'||periodo==='7'){clicaTexto('Período corrente',dlg); await sl(500); if(!clicaTexto(periodo==='30'?'Últ. 30 dias':'Últ. 7 dias',dlg)) throw new Error('opção de período não encontrada')}
  else{clicaTexto('Mês fechado',dlg); await sl(800); if(!clicaTexto(periodo,dlg)) throw new Error('mês '+periodo+' não disponível')}
  await sl(500); const ap=[...dlg.querySelectorAll('button')].find(b=>lab(b)==='Aplicar'); if(!ap) throw new Error('botão Aplicar não encontrado'); ap.click();
  for(let i=0;i<20;i++){await sl(800); if(!/Todos os filtros/.test(document.body.innerText)&&/Valor total das vendas/.test(document.body.innerText)) break}
  await sl(2500);
}
function resumo(){
  const t=document.body.innerText.replace(/\s+/g,' ');
  const g=re=>{const m=t.match(re);return m?num(m[1]):null};
  const per=t.match(/Dados do período: (\d\d\/\d\d\/\d{4}) - (\d\d\/\d\d\/\d{4})/);
  return {inicio:per?dmy(per[1]):null,fim:per?dmy(per[2]):null,
    ordersWithCampaign:g(/Resumo do investimento Pedidos com promoção ([\d.]+)/), gmvCampaign:g(/Valor total das vendas (R\$\s?[\d.,]+)/),
    storeSubsidy:g(/Minha loja (R\$\s?[\d.,]+)/)??g(/Total investido pela loja (R\$\s?[\d.,]+)/), ifoodSubsidy:g(/iFood (R\$\s?[\d.,]+) \(/),
    totalInvest:g(/Investimento Total investido (R\$\s?[\d.,]+)/), roi:g(/Retorno a cada real investido (R\$\s?[\d.,]+)/), avgTicket:g(/Ticket médio (R\$\s?[\d.,]+)/)};
}
async function campanhas(){
  const out=new Map();
  const tab=()=>[...document.querySelectorAll('table')].find(x=>/Promoções \(\d+\)/.test(x.innerText));
  // espera a tabela de promoções terminar de carregar (fica estável por 3 leituras)
  {let ant='',est=0;for(let i=0;i<30&&est<3;i++){await sl(700);const t=tab();const k=t?t.innerText:'';if(k&&k===ant)est++;else est=0;ant=k}}
  // volta para a página 1 da tabela (o iFood mantém a página ao trocar o filtro)
  {const b1=[...document.querySelectorAll('button')].find(b=>(b.innerText||'').trim()==='1'&&b.closest('nav,ul,div')&&/Próximo|Anterior/.test(b.parentElement.parentElement.innerText+' '+[...b.parentElement.parentElement.querySelectorAll('button')].map(lab).join(' ')));
   if(b1){const t0=tab(), a0=t0?t0.innerText:''; b1.click(); for(let i=0;i<15;i++){await sl(400); const t2=tab(); if(t2&&t2.innerText!==a0) break} await sl(800)}}
  const N=+((tab()||{innerText:''}).innerText.match(/Promoções \((\d+)\)/)||[0,0])[1];
  let semAvanco=0;
  for(let p=0;p<80&&out.size<N;p++){
    const tb=tab(); if(!tb) break; const n0=out.size;
    [...tb.rows].forEach(r=>{const c=[...r.cells].map(x=>x.innerText.trim());if(c.length<4||!c[0]||/^Promoções \(/.test(c[0])||!/R\$/.test(c[2]||''))return;const nome=c[0].replace(/\s*\n+\s*/g,' · ');out.set(nome+'|'+c[1]+'|'+c[2]+'|'+c[3],{name:nome,orders:num(c[1]),gmv:num(c[2]),invest:num(c[3]),roi:num(c[4])})});
    if(out.size>=N) break;
    if(out.size===n0){ if(++semAvanco>=4) break } else semAvanco=0;
    const nx=[...document.querySelectorAll('button')].find(b=>lab(b)==='Próximo'); if(!nx){await sl(800);continue}
    if(nx.disabled){await sl(800);continue}
    const antes=tb.innerText; nx.click(); for(let i=0;i<20;i++){await sl(400); const t2=tab(); if(t2&&t2.innerText!==antes) break}
    await sl(300);
  }
  F.ultimoTotal=N;
  return [...out.values()];
}
F.marketing=async function(periodo){
  const l=F.loja(); if(!l) throw new Error('loja não reconhecida'); if(!/marketing/.test(location.pathname)) throw new Error('abra Desempenho › Marketing');
  F.estado='marketing '+periodo+' · '+l; await filtro(periodo);
  const r=resumo(), cl=(await campanhas()).map(c=>Object.assign({storeId:UUID[l]},c));
  const chave=periodo==='30'?'d30':periodo==='7'?'d7':(()=>{const [mn,a]=periodo.toLowerCase().split(' ');return a+'-'+String(MESES.indexOf(mn)+1).padStart(2,'0')})();
  const L=F.lojas[l]=F.lojas[l]||{}; (L.campanhas=L.campanhas||{})[chave]=Object.assign({storeId:UUID[l]},r,{list:cl}); salva();
  F.estado='pronto · '+l+' '+chave; return {chave,...r,campanhas:cl.length};
};
F.financeiro=function(){
  const l=F.loja(); if(!l) throw new Error('loja não reconhecida');
  const t=document.body.innerText.replace(/\s+/g,' ');
  const g=re=>{const m=t.match(re);return m?num(m[1]):null};
  const mm=t.match(/(Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro|Dezembro) (?:de )?(\d{4})/i);
  const mes=mm?mm[2]+'-'+String(MESES.indexOf(mm[1].toLowerCase())+1).padStart(2,'0'):null;
  const f={storeId:UUID[l],mes,sales:g(/Valor das vendas (-?R\$\s?-?[\d.,]+)/),fees:g(/Taxas e comissões (-?R\$\s?-?[\d.,]+)/),servicesPromos:g(/Serviços e promoções (-?R\$\s?-?[\d.,]+)/),adjustments:g(/Ajustes (-?R\$\s?-?[\d.,]+)/),net:g(/Total faturamento (-?R\$\s?-?[\d.,]+)/),pending:g(/Total em repasses (-?R\$\s?-?[\d.,]+)/),directToStore:g(/Valores recebidos direto pela loja (-?R\$\s?-?[\d.,]+)/)};
  if(f.sales==null) throw new Error('resumo financeiro não encontrado na tela');
  const ri=t.indexOf('Repasses do mês'); let rf=t.indexOf(' Total R$',ri); if(rf<0) rf=t.indexOf('Total em repasses'); const seg=ri>=0&&rf>ri?t.slice(ri,rf):'';
  const rep=[]; seg.split(/(?=\d\d\/\d\d\/\d{4} \d\d a \d\d\/\d\d\/\d{4})/).forEach(x=>{const m=x.match(/^(\d\d\/\d\d\/\d{4}) (\d\d a \d\d\/\d\d\/\d{4}) (.*?) -?R\$/);if(!m)return;const vs=(x.match(/-?R\$\s?-?[\d.,]+/g)||[]).map(num);if(!vs.length)return;rep.push({pagamento:dmy(m[1]),periodo:m[2],situacao:m[3].trim(),valor:vs[vs.length-1]})});
  f.repasses=rep; if(rep.length){f.transferred=rep.filter(r=>/^pago/i.test(r.situacao)).reduce((a,r)=>a+r.valor,0); f.pending=rep.filter(r=>!/^pago/i.test(r.situacao)).reduce((a,r)=>a+r.valor,0); f.totalRepasses=g(/Total em repasses (-?R\$\s?-?[\d.,]+)/)}
  const ro=t.match(/Pedidos cancelados com reembolso (\d+)/g); if(ro) f.refundOrders=+ro.pop().match(/(\d+)$/)[1]; f.refunds=g(/Valor total de reembolso (R\$\s?[\d.,]+)/);
  const L=F.lojas[l]=F.lojas[l]||{}; (L.financeiro=L.financeiro||{})[mes||'atual']=f; salva(); F.estado='financeiro '+mes+' · '+l; return f;
};

const ABR=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
F.financeiroMes=async function(ano,mes){ // mes 1..12
  const bt=[...document.querySelectorAll('button,div,span')].filter(e=>/^(Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro|Dezembro) de \d{4}$/.test((e.innerText||'').trim())).pop();
  if(!bt) throw new Error('seletor de mês não encontrado');
  const antes=document.body.innerText.match(/Valor das vendas[^R]*R\$\s?[\d.,]+/)?.[0];
  const ano$=()=>document.querySelector('[class*=year-display]');
  if(!ano$()){(bt.closest('button')||bt).click(); await sl(900)}
  for(let i=0;i<6;i++){ const lb=ano$(); if(!lb) throw new Error('ano não encontrado'); const a=+lb.innerText.trim(); if(a===ano) break;
    const bs=[...(lb.closest('[class*=picker-header]')||lb.parentElement.parentElement).querySelectorAll('button')]; (a>ano?bs[0]:bs[bs.length-1]).click(); await sl(500) }
  const mb=[...document.querySelectorAll('label,button')].find(b=>b.innerText.trim()===ABR[mes-1]); if(!mb) throw new Error('mês não encontrado');
  const inp=mb.querySelector('input'); if(mb.disabled||(inp&&inp.disabled)||mb.getAttribute('aria-disabled')==='true'||/disabled/i.test(mb.className)) { document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); return null }
  mb.click();
  for(let i=0;i<20;i++){ await sl(600); const t=document.body.innerText; const tit=new RegExp(MESES[mes-1]+' de '+ano,'i').test(t); const v=t.match(/Valor das vendas[^R]*R\$\s?[\d.,]+/)?.[0]; if(tit&&(v!==antes||i>8)&&/Total faturamento/.test(t)) break }
  await sl(1200); try{return F.financeiro()}catch(e){return null}
};
F.financeiroHist=async function(meses=14){
  const d=new Date(); let a=d.getFullYear(), m=d.getMonth()+1, vazio=0; const out=[];
  for(let k=0;k<meses;k++){ let r=null; try{r=await F.financeiroMes(a,m)}catch(e){out.push(a+'-'+m+' erro '+e.message)}
    if(r&&r.sales) {out.push(r.mes+' '+r.sales); vazio=0} else {vazio++; if(vazio>=2) break}
    m--; if(!m){m=12;a--} }
  return out;
};

F.trocar=async function(nome){
  if(F.loja()===NOME[nome]) return true;
  [...document.querySelectorAll('button')].find(b=>/^Fat Buddha/.test(b.innerText.trim())).click(); await sl(1500);
  const tl=[...document.querySelectorAll('button,a,li,div,span')].filter(e=>e.innerText&&e.innerText.trim()==='Trocar loja').pop(); if(tl) tl.click(); await sl(3000);
  const acha=()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.innerText&&e.innerText.trim()===nome).pop();
  let el=acha(); for(let i=0;i<8&&!el;i++){ document.querySelectorAll('*').forEach(x=>{if(x.scrollHeight>x.clientHeight+20&&getComputedStyle(x).overflowY!=='visible') x.scrollTop+=400}); await sl(600); el=acha() }
  if(!el) throw new Error('loja '+nome+' não encontrada na lista'); el.scrollIntoView({block:'center'}); await sl(300); el.click();
  for(let i=0;i<20;i++){await sl(700); if(F.loja()===NOME[nome]) break} await sl(6000);
  if(F.loja()!==NOME[nome]) throw new Error('não trocou para '+nome); return true;
};
F.todasMarketing=async function(nomes,periodos=['30','Novembro 2026','Outubro 2026','Setembro 2026']){
  F.log=F.log||[];
  for(const n of nomes){ try{await F.trocar(n)}catch(e){F.log.push('erro '+e.message);continue}
    for(const p of periodos){ try{const r=await F.marketing(p); F.log.push(`${NOME[n]} ${r.chave} ${r.ordersWithCampaign} ped · inv ${r.totalInvest} · ${r.campanhas}/${F.ultimoTotal}`)}catch(e){F.log.push(`${NOME[n]} ${p} erro ${e.message}`)} } }
  F.log.push('fim marketing'); return F.log;
};
F.todasFinanceiro=async function(nomes,meses=16){
  F.log=F.log||[];
  for(const n of nomes){ try{await F.trocar(n)}catch(e){F.log.push('erro '+e.message);continue}
    try{const r=await F.financeiroHist(meses); F.log.push(NOME[n]+' fin '+r.length+' meses: '+r[0]+' … '+r[r.length-1])}catch(e){F.log.push(NOME[n]+' fin erro '+e.message)} }
  F.log.push('fim financeiro'); return F.log;
};
F.limpar=()=>{F.lojas={};salva();return 'ok'};
F.botao=function(){
  let b=document.getElementById('fbFinEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbFinEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ if(!Object.keys(F.lojas).length){b.textContent='Nada para enviar';return}
    const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'financeiro',p:{lojas:F.lojas}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultado=e.data; F.estado=e.data.ok?'gravado':'erro: '+e.data.erro; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h) };
  document.body.appendChild(b); return 'botão pronto';
};
})();
