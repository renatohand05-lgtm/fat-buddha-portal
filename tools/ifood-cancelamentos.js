/* Cancelamentos do iFood → Portal Fat Buddha, lidos direto da tela de Pedidos (sem baixar relatório)
   Roda na aba portal.ifood.com.br, com a sessão do usuário. Só leitura: lista os pedidos cancelados
   (total e parcial) e abre o detalhe de cada um, sem clicar em nada que altere o pedido ou a loja.
   Uso:  await FBCanc.ler('2026-12-08','2026-12-11')  → monta FBCanc.linhas das 5 lojas
         FBCanc.botao()                               → "Enviar ao Portal Fat Buddha" (grava via ifood_cancelamentos_importar) */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const LOJAS={brooklyn:'ca88097f-2669-49c2-a416-98ac94bf0f10',perdizes:'04ccd87f-a3e4-4dc4-a966-22ab2f79fd8a',vilamariana:'5ca3b360-3e9b-47c7-859b-deda86db4673',tatuape:'5aa2afca-c645-42b2-8ae2-8044e8b40f16',butanta:'cac4e7d6-5c2d-450b-bf32-a94e50290cfb'};
const URL_GQ='https://portal-api.ifood.com.br/next-web-bff/orders/graphql';
const F=window.FBCanc={linhas:[],log:[],estado:'parado',resultado:null};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const G=async(q,v)=>{for(let i=0;i<4;i++){const r=await fetch(URL_GQ,{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({query:q,variables:v||{}})}); if(r.status===429){await sl(6000);continue} const j=await r.json(); if(j.errors) throw new Error(j.errors[0].message); return j.data} throw new Error('iFood recusou (429)')};
const LISTA=`query($s:[UUID]!,$de:String,$ate:String,$p:Int,$st:[String]){ orders: listOrdersV2(storeIds:$s from:$de to:$ate page:$p size:50 status:$st){ groups{ orders{ id shortId createdAt lastStatus: currentStatus bag{ total } } } hasNext } }`;
const DET=`query($id:UUID!){ getOrder(id:$id){ status{ status createdAt metadata } events{ value createdAt metadata } } }`;
const ORIG={CONSUMER:'CLIENTE',CUSTOMER:'CLIENTE',RESTAURANT:'LOJA',MERCHANT:'LOJA',OPERATION:'IFOOD',IFOOD:'IFOOD',LOGISTICS:'LOGISTICS'};
const SEMC={HAS_CREDIT_OCCURRENCE:'O CANCELAMENTO DESTE PEDIDO FOI ANALISADO E O REEMBOLSO JÁ FOI APROVADO PARA SUA LOJA',MERCHANT_ACCEPTED:'SUA LOJA ACEITOU A SOLICITAÇÃO DO CLIENTE',EXPIRED:'PRAZO PARA CONTESTAR ENCERRADO'};
const p2=x=>String(x).padStart(2,'0');
const hora=iso=>{const m=String(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})/);return m?{dh:`${m[1]}T${m[2]}:${m[3]}:${m[4]}`,h:+m[2]}:null};
const faixa=h=>{const a=h-h%2;return `${p2(a)}:00-${p2((a+2)%24)}:00`};
F.ler=async function(de,ate,lojas=Object.keys(LOJAS)){
  F.linhas=[];F.log=[];F.de=de;F.ate=ate;F.lojas=lojas;
  for(const l of lojas){ let n=0;
    try{
      for(const st of ['CANCELLED','PARTIAL_CANCELLATION']){ for(let p=0;p<20;p++){ F.estado=`lendo ${l} ${st} p${p}`;
        const d=await G(LISTA,{s:[LOJAS[l]],de,ate,p,st:[st]}); const os=d.orders.groups.flatMap(g=>g.orders);
        for(const o of os){ const det=(await G(DET,{id:o.id})).getOrder; await sl(250);
          const t=hora(o.createdAt); if(!t) continue;
          const cs=(det.status||[]).find(s=>s.status==='CANCELLED'), cp=cs&&cs.metadata&&cs.metadata.cancellationPolicy;
          const evs=det.events||[], par=evs.find(e=>/^PARTIALLY_CANCELLED/.test(e.value)), pm=par&&par.metadata||{};
          const neg=evs.some(e=>/NEGOTIATION/.test(e.value));
          let motivo, origem, vcanc, itens=null, contest=null, semc=null;
          if(st==='CANCELLED'){ motivo=cp&&(cp.cancelCodeDescription||cp.reason)||'CANCELADO'; origem=cp&&(ORIG[cp.origin]||cp.origin)||null; vcanc=o.bag&&o.bag.total?+o.bag.total.value:null;
            const c=cp&&cp.contestation; if(c){contest=c.contestable?'SIM':'NÃO'; semc=(c.reasons||[]).map(r=>SEMC[r]||r).join('; ')||null} }
          else { const its=pm.items||[]; vcanc=its.reduce((s,i)=>s+(+((i.amount||{}).value)||0)/100,0)||null;
            itens=its.map(i=>`${i.quantity||1}x ${i.description}${i.reason?' ('+i.reason+')':''}`).join('; ')||null;
            motivo='ITEM CANCELADO NO PEDIDO'+(pm.cancelCode?' · código '+pm.cancelCode:''); origem=ORIG[pm.origin]||pm.origin||null; }
          F.linhas.push({l,pedido:o.shortId,dh:t.dh,turno:t.h<17&&t.h>=5?'ALMOÇO':'JANTAR',faixa:faixa(t.h),status:st==='CANCELLED'?'CANCELADO':'CANCELAMENTO PARCIAL',
            motivo:String(motivo).toUpperCase(),super:null,vped:o.bag&&o.bag.total?+o.bag.total.value:null,vcanc,itens,origem,neg:neg?'SIM':'NÃO',contest,lim:null,solic:null,semc,stc:null}); n++; }
        if(!d.orders.hasNext) break; } }
      F.log.push(`${l}: ${n} cancelamento(s)`);
    }catch(e){F.log.push(`${l}: erro ${e.message}`)} }
  F.estado='pronto: '+F.linhas.length+' cancelamentos'; return F.log;
};
F.botao=function(){
  let b=document.getElementById('fbCancEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbCancEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'ifood_canc',p:{linhas:F.linhas,de:F.de,ate:F.ate,lojas:F.lojas,origem:'iFood › Pedidos (leitura da tela)'}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultado=e.data; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h); };
  document.body.appendChild(b); return 'botão pronto';
};
})();
