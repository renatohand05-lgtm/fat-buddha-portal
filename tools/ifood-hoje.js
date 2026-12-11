/* Vendas do dia da Butantã pelo Portal do Parceiro iFood → Portal Fat Buddha
   A Butantã não passa pelo Colibri: a venda dela vem dos pedidos do iFood.
   Roda na aba do iFood (portal.ifood.com.br), com a Butantã escolhida no seletor de loja.
   Uso:  await FBIfood.hoje()            → lê a lista de pedidos de hoje (hora e canal) e o resumo de ontem e anteontem
         await FBIfood.dias('2026-11-30','2026-12-03')  → dias fechados pelo resumo de vendas do iFood
         FBIfood.botao()                 → botão "Enviar ao Portal Fat Buddha" (o envio precisa de um clique) */
(function(){
const PORTAL='https://portalfatbuddha.com.br', LOJA='butanta', UUID='cac4e7d6-5c2d-450b-bf32-a94e50290cfb';
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const p2=x=>String(x).padStart(2,'0');
const hojeSP=()=>new Date(Date.now()-3*3600e3).toISOString().slice(0,10);
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const num=s=>+String(s||'').replace(/[^\d,-]/g,'').replace(',','.')||0;
const r2=v=>Math.round(v*100)/100;
const FB=window.FBIfood={pacote:null,resultado:null,estado:'parado',log:[]};
function lojaAtual(){return [...document.querySelectorAll('button')].map(b=>b.innerText.trim()).find(x=>/^Fat Buddha/.test(x))||''}
function linhas(ini){
  const L=document.body.innerText.split('\n').map(s=>s.trim()).filter(Boolean), out=[]; let dia=ini||null;
  for(let k=0;k<L.length;k++){
    if(/pedidos •/.test(L[k+1]||'')) dia=L[k];
    if(/^\d{2}:\d{2}$/.test(L[k])&&/^\d{3,5}$/.test(L[k+1]||'')) out.push({dia,h:+L[k].slice(0,2),n:L[k+1],canal:L[k+2],st:L[k+3],v:num(L[k+4])});
  }
  return out;
}
FB.hoje=async function(){
  for(let i=0;i<25&&!lojaAtual();i++) await sl(1000);
  if(!/Butant/i.test(lojaAtual())) throw new Error('escolha a loja Fat Buddha - Butantã no seletor do iFood (loja atual: '+(lojaAtual()||'?')+')');
  if(!/\/orders/.test(location.pathname)) throw new Error('abra a página Pedidos (portal.ifood.com.br/orders)');
  FB.estado='lendo pedidos';
  for(let i=0;i<20&&!/pedidos •/.test(document.body.innerText);i++) await sl(1000);
  const pagBtn=pg=>[...document.querySelectorAll('button,li,a,span')].filter(x=>x.children.length===0&&x.innerText&&x.innerText.trim()===String(pg)).pop();
  const assinatura=()=>linhas().map(o=>o.n).join(',');
  const muda=async antes=>{for(let i=0;i<20;i++){await sl(500); const a=assinatura(); if(a&&a!==antes) return true} return false};
  // volta para a página 1 (a lista mantém a página entre leituras)
  {const b1=pagBtn(1); if(b1){const a=assinatura(); b1.click(); await muda(a); await sl(800)}}
  const vistos=new Map(); let ult=null; linhas().forEach(o=>{vistos.set(o.n,o);ult=o.dia});
  for(let pg=2;pg<=20;pg++){
    const b=pagBtn(pg); if(!b) break;
    const a=assinatura(); b.click(); if(!await muda(a)) {await sl(1500)}
    const r=linhas(ult); r.forEach(o=>{vistos.set(o.n,o);ult=o.dia});
    if(!r.length||r.every(o=>o.dia!=='Hoje'&&o.dia!=='Ontem')) break;
  }
  const hoje=hojeSP(), D={Hoje:hoje,Ontem:addD(hoje,-1)}, itens=[];
  Object.entries(D).forEach(([rot,d])=>{
    const ps=[...vistos.values()].filter(o=>o.dia===rot&&!/cancel/i.test(o.st)); if(!ps.length) return;
    const H={}; ps.forEach(o=>{const a=H[o.h]||(H[o.h]={ifd:0,prop:0,n:0}); if(/sob demanda|pr[oó]pri|site|card[aá]pio/i.test(o.canal)) a.prop+=o.v; else a.ifd+=o.v; a.n++});
    const tot=r2(ps.reduce((s,o)=>s+o.v,0)), n=ps.length, prop=r2(ps.filter(o=>/sob demanda|pr[oó]pri|site|card[aá]pio/i.test(o.canal)).reduce((s,o)=>s+o.v,0));
    itens.push({l:LOJA,d,r:'dia',x:[tot,0,tot,n]});
    itens.push({l:LOJA,d,r:'modo',x:[['Entrega',tot,n,0,n]]});
    itens.push({l:LOJA,d,r:'hora',x:Object.keys(H).map(Number).sort((a,b)=>a-b).map(h=>[h,r2(H[h].ifd+H[h].prop),0,r2(H[h].ifd+H[h].prop),H[h].n])});
    itens.push({l:LOJA,d,r:'canal_hora',x:Object.keys(H).map(Number).sort((a,b)=>a-b).map(h=>[h,0,r2(H[h].ifd),0,r2(H[h].prop),0,H[h].n])});
    FB.log.push(d+': '+n+' pedidos, R$ '+tot+(prop?' (próprio/sob demanda R$ '+prop+')':''));
  });
  // dias fechados (ontem e anteontem) pelo resumo de vendas do iFood
  // o resumo oficial do iFood vale mais que a lista; dia ainda não consolidado (0 pedidos) fica com a lista
  // resumo ainda consolidando (bem menos pedidos que a lista do mesmo dia) não vale: fica a lista
  let fech=await FB.dias(addD(hoje,-2),addD(hoje,-1),true);
  fech=fech.filter(x=>{if(x.r!=='dia') return true; const li=itens.find(y=>y.d===x.d&&y.r==='dia'); if(li&&x.x[3]<li.x[3]*0.9){FB.log.push(x.d+': resumo do iFood ainda consolidando ('+x.x[3]+' de '+li.x[3]+' pedidos), fica a lista'); fech=fech; x._fora=1; return false} return true});
  fech=fech.filter(x=>!(x.r==='modo'&&!fech.some(y=>y.r==='dia'&&y.d===x.d)));
  const dFech=new Set(fech.map(x=>x.d));
  const final=itens.filter(x=>!dFech.has(x.d)||x.r==='hora'||x.r==='canal_hora'); itens.length=0; itens.push(...final,...fech);
  FB.pacote={fonte:'colibri',de:addD(hoje,-2),ate:hoje,itens}; FB.estado='pronto: '+itens.length+' blocos';
  return FB.log.slice(-3);
};
/* dias fechados (sem hora) pelo resumo de vendas do iFood, para completar a venda diária */
FB.dias=async function(de,ate,soItens){
  const itens=[];
  for(let d=de;d<=ate;d=addD(d,1)){
    const r=await (await fetch(`https://portal-api.ifood.com.br/next-web-bff/merchants/${UUID}/performance/sales?period=CUSTOM&startDay=${d}&finalDay=${d}&platform=IFOOD`,{credentials:'include'})).json();
    await sl(500);
    const n=r.totalSales&&r.totalSales.value, v=r.totalAmount&&r.totalAmount.value; if(n==null||!n){FB.log.push(d+': resumo do iFood ainda não fechou');continue}
    itens.push({l:LOJA,d,r:'dia',x:[r2(v),0,r2(v),n]}, {l:LOJA,d,r:'modo',x:[['Entrega',r2(v),n,0,n]]}); FB.log.push(d+': '+n+' pedidos, R$ '+r2(v)+' (resumo iFood)');
  }
  if(soItens) return itens;
  FB.pacote={fonte:'colibri',de,ate,itens}; FB.estado='pronto: '+itens.length+' blocos'; return itens.length;
};
/* histórico de vendas por dia das 5 lojas (resumo de vendas do iFood) → ifood_diario (pedidos e faturamento) */
const TODAS={brooklyn:'ca88097f-2669-49c2-a416-98ac94bf0f10',perdizes:'04ccd87f-a3e4-4dc4-a966-22ab2f79fd8a',vilamariana:'5ca3b360-3e9b-47c7-859b-deda86db4673',tatuape:'5aa2afca-c645-42b2-8ae2-8044e8b40f16',butanta:UUID};
FB.historico=async function(de,ate){
  const itens=[]; FB.estado='histórico';
  for(const [l,id] of Object.entries(TODAS)) for(let d=de;d<=ate;d=addD(d,1)){
    let r; for(let t=0;t<4;t++){ r=await fetch(`https://portal-api.ifood.com.br/next-web-bff/merchants/${id}/performance/sales?period=CUSTOM&startDay=${d}&finalDay=${d}&platform=IFOOD`,{credentials:'include'}); if(r.status!==429)break; await sl(15000) }
    await sl(350); FB.estado='histórico '+l+' '+d;
    if(!r.ok) continue; const o=await r.json(); const n=o.totalSales&&o.totalSales.value, v=o.totalAmount&&o.totalAmount.value;
    if(n==null||(!n&&!v)) continue; itens.push({l,d,n,v:r2(v)});
  }
  FB.pacote={fonte:'ifood_vendas',de,ate,itens}; FB.estado='pronto: '+itens.length+' dias'; return itens.length;
};
FB.botao=function(){
  let b=document.getElementById('fbEnviarIf'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbEnviarIf'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;top:90px;right:28px;z-index:2147483647;padding:16px 22px;background:#e5303f;color:#fff;font:600 16px system-ui;border:0;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer';
  b.onclick=()=>{ if(!FB.pacote){b.textContent='Nada para enviar';return}
    const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); if(!w){b.textContent='O navegador bloqueou a aba';return}
    b.textContent='Aguardando o portal…'; FB.resultado=null; FB.estado='enviando'; const t0=Date.now();
    const on=e=>{ if(e.origin!==PORTAL||!e.data||typeof e.data!=='object') return;
      if(e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:FB.pacote.fonte||'colibri',p:FB.pacote},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data.tipo==='fb-resultado'){ FB.resultado=e.data; FB.estado=e.data.ok?'enviado':'erro no portal'; b.textContent=e.data.ok?'Enviado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',on); if(e.data.ok) setTimeout(()=>b.remove(),4000) } };
    window.addEventListener('message',on);
    const tm=setInterval(()=>{ if(FB.resultado||Date.now()-t0>180000){clearInterval(tm); if(!FB.resultado){FB.estado='sem resposta do portal'; b.textContent='O portal não respondeu (está logado?)'}} },2000);
  };
  document.body.appendChild(b); return 'botão pronto';
};
})();
