/* Logística do dia, pedido a pedido, lida na tela Pedidos do Portal do Parceiro iFood.
   O painel Desempenho › Logística do iFood só mostra até ontem; aqui o dia de hoje sai do
   histórico de cada pedido (aprovado, pronto, entregador na loja, a caminho, entregue).
   Uso, na aba portal.ifood.com.br/orders já na loja certa e na página 1:
     FBLog.rodar()      → percorre os pedidos de hoje (FBLog.estado / FBLog.ped)
     FBLog.resumo()     → médias do dia: preparo, espera do entregador, entrega real etc. */
(function(){
const L=window.FBLog={ped:[],estado:'parado',pag:0,pulados:0,parar:false};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const hojeDM=()=>new Date().toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}).slice(0,5);
const oid=()=>new URLSearchParams(location.search).get('orderId');
const chev=()=>[...document.querySelectorAll('button')].filter(b=>/chevron/i.test(b.getAttribute('aria-label')||b.innerText||''));
const EV={'Pedido aprovado':'apr','Confirmado':'conf','Pedido pronto':'pronto','Entregador a caminho da loja':'acl','Entregador chegou na loja':'chl','A caminho do cliente':'acc','Entregador chegou no cliente':'chc','Concluído':'concl','Pedido despachado':'desp','Cancelado':'canc'};
const toMin=(s,dm)=>{const m=s.match(/(\d\d)\/(\d\d) • (\d\d):(\d\d)/);if(!m)return null;const dd=+dm.slice(0,2);return (+m[1]===dd?0:(+m[1]>dd?1440:-1440))+(+m[3])*60+(+m[4])};
L.loja=()=>{const b=[...document.querySelectorAll('button')].find(x=>/^Fat Buddha/.test(x.innerText.trim()));return b?b.innerText.trim():''};
L.rodar=async function(){
  const dm=hojeDM(); Object.assign(L,{ped:[],estado:'rodando',pag:0,pulados:0,parar:false,lojaNome:L.loja()});
  const vistos=new Set(); let fim=false;
  for(let p=0;p<80&&!fim&&!L.parar;p++){ L.pag=p+1; const rows=chev();
    for(const b of rows){ if(L.parar)break; const antes=oid(); b.click();
      for(let k=0;k<40&&oid()===antes;k++) await sl(100);
      const id=oid(); if(!id||id===antes){L.pulados++;continue} if(vistos.has(id))continue; vistos.add(id);
      let t=''; for(let k=0;k<30;k++){ await sl(150); t=document.body.innerText; if(/Realizado em \d\d\/\d\d/.test(t)&&/Histórico do pedido/.test(t))break }
      const ex=[...document.querySelectorAll('button')].find(x=>/Expandir histórico/.test(x.innerText)); if(ex){ex.click(); await sl(350); t=document.body.innerText}
      const real=t.match(/Realizado em (\d\d\/\d\d) • (\d\d:\d\d)/)||[];
      if(real[1]&&real[1]!==dm){fim=true;break}
      const i=t.indexOf('Histórico do pedido'), j=t.indexOf('Recolher histórico'), h=t.slice(i,j>i?j:i+900).split('\n'), ev={};
      for(let q=0;q<h.length-1;q++){const key=EV[h[q].trim()]; if(key&&ev[key]==null){const v=toMin(h[q+1],dm); if(v!=null)ev[key]=v}}
      L.ped.push({id,n:(t.match(/Pedido nº (\d+)\nRealizado/)||[])[1],hr:real[2]||null,tipo:(t.match(/Tipo de entrega\n([^\n]+)/)||[])[1]||'',canal:(t.match(/Canal de venda\n([^\n]+)/)||[])[1]||'',st:(t.match(/Realizado em[^\n]*\n([^\n]+)/)||[])[1]||'',ev});
    }
    if(fim||L.parar)break;
    const nx=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='page-next'); if(!nx||nx.disabled)break;
    nx.click(); for(let k=0;k<40;k++){await sl(150); const r0=chev()[0]; if(r0&&!rows.includes(r0))break} await sl(1200);
  }
  L.estado='fim'; return L.ped.length;
};
L.resumo=function(){
  const med=a=>{a=a.filter(x=>x!=null&&x>=0&&x<240);return a.length?Math.round(a.reduce((s,x)=>s+x,0)/a.length*10)/10:null};
  const ok=L.ped.filter(p=>!/cancel/i.test(p.st)&&p.ev.apr!=null), parc=ok.filter(p=>/Parceira/i.test(p.tipo));
  const d=(p,a,b)=>p.ev[a]!=null&&p.ev[b]!=null?p.ev[b]-p.ev[a]:null;
  const turno=h=>{const x=+String(h||'0').slice(0,2);return x<6?'Madrugada':x<11?'Manhã':x<15?'Almoço':x<18?'Tarde':x<23?'Jantar':'Ceia'};
  const porTurno={}; parc.forEach(p=>{const t=turno(p.hr);(porTurno[t]=porTurno[t]||[]).push(p)});
  return {loja:L.lojaNome,pedidos:L.ped.length,concluidos:ok.length,parceira:parc.length,cancelados:L.ped.filter(p=>/cancel/i.test(p.st)).length,
    preparo:med(ok.map(p=>d(p,'conf','pronto')??d(p,'apr','pronto'))),
    alocacao:med(parc.map(p=>d(p,'apr','acl'))), ate_loja:med(parc.map(p=>d(p,'acl','chl'))),
    espera:med(parc.map(p=>p.ev.chl!=null&&p.ev.acc!=null?p.ev.acc-Math.max(p.ev.chl,p.ev.pronto??p.ev.chl):null)),
    espera_total:med(parc.map(p=>d(p,'chl','acc'))), ate_cliente:med(parc.map(p=>d(p,'acc','chc'))),
    entrega:med(parc.map(p=>p.ev.chc!=null?p.ev.chc-p.ev.apr:(p.ev.concl!=null?p.ev.concl-p.ev.apr:null))),
    turnos:Object.fromEntries(Object.entries(porTurno).map(([t,a])=>[t,{n:a.length,espera:med(a.map(p=>d(p,'chl','acc'))),preparo:med(a.map(p=>d(p,'conf','pronto'))),entrega:med(a.map(p=>p.ev.chc!=null?p.ev.chc-p.ev.apr:null))}]))};
};
})();
