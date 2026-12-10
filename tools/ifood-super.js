/* Programa Super do iFood → Portal Fat Buddha (somente leitura)
   Roda na aba do Portal do Parceiro (portal.ifood.com.br), com a sessão do usuário. Não clica em nada que altere a loja:
   só troca a loja no seletor, abre Análise › Super e alterna entre "Nível atual" e "Próxima avaliação".
   Uso:  await FBSuper.ler()     → lê as 5 lojas e monta o pacote em FBSuper.pacote
         FBSuper.botao()         → botão "Enviar ao Portal Fat Buddha" (o envio precisa de um clique; grava via ifood_super_importar) */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const NOMES={brooklyn:'Fat Buddha - Brooklin',perdizes:'Fat Buddha - Perdizes',vilamariana:'Fat Buddha Vila Mariana',tatuape:'Fat Buddha - Tatuapé',butanta:'Fat Buddha - Butantã'};
const MES={janeiro:1,fevereiro:2,'março':3,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
const p2=x=>String(x).padStart(2,'0');
const F=window.FBSuper={pacote:null,log:[],estado:'parado'};
function lojaAtual(){return [...document.querySelectorAll('button')].map(b=>b.innerText.trim()).find(x=>/^Fat Buddha/.test(x))||''}
async function trocar(nome){
  if(lojaAtual()===nome) return;
  [...document.querySelectorAll('button')].find(b=>/^Fat Buddha/.test(b.innerText.trim())).click(); await sl(1500);
  const tl=[...document.querySelectorAll('button,a,li,div,span')].filter(e=>e.innerText&&e.innerText.trim()==='Trocar loja').pop(); if(tl) tl.click(); await sl(3000);
  const acha=()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.innerText&&e.innerText.trim()===nome).pop();
  let el=acha(); for(let i=0;i<8&&!el;i++){ document.querySelectorAll('*').forEach(x=>{if(x.scrollHeight>x.clientHeight+20&&getComputedStyle(x).overflowY!=='visible') x.scrollTop+=400}); await sl(600); el=acha() }
  if(!el) throw new Error('loja '+nome+' não encontrada'); el.scrollIntoView({block:'center'}); await sl(300); el.click();
  for(let i=0;i<20&&lojaAtual()!==nome;i++) await sl(700); await sl(4000);
  if(lojaAtual()!==nome) throw new Error('não trocou para '+nome);
}
async function irSuper(){
  if(location.pathname!=='/reputation'){history.pushState({},'','/reputation');dispatchEvent(new PopStateEvent('popstate',{state:{}}))}
  for(let i=0;i<50&&!/Indicadores do Super|Sua loja (é|ainda|não)/.test(document.body.innerText);i++) await sl(500); await sl(2500);
}
async function visao(v){ // 'CURRENT' (Nível atual) ou 'NEXT' (Próxima avaliação)
  const r=document.querySelector('input[type=radio][value="'+v+'"]'); const lb=r&&(r.closest('label')||document.querySelector('label[for="'+r.id+'"]'));
  const txt=v==='CURRENT'?'Nível atual':'Próxima avaliação';
  const alvo=lb||[...document.querySelectorAll('label,button,span,div')].filter(e=>e.children.length<3&&e.innerText&&e.innerText.trim()===txt).pop();
  if(!alvo) return false; const antes=document.body.innerText; alvo.click();
  for(let i=0;i<16;i++){await sl(400); if(document.body.innerText!==antes) break} await sl(1500); return true;
}
const num=s=>{if(s==null)return null; const m=String(s).match(/-?\d+(?:,\d+)?/); return m?+m[0].replace(',','.'):null};
function ciclo(t){ // "(setembro, outubro e novembro de 2026)" → {ini:'2026-09-01',fim:'2026-11-30',txt}
  const m=t.match(/\(([a-zçã]+),\s*([a-zçã]+)\s+e\s+([a-zçã]+)\s+de\s+(\d{4})\)/i); if(!m) return null;
  const a=+m[4], m1=MES[m[1].toLowerCase()], m3=MES[m[3].toLowerCase()]; if(!m1||!m3) return {txt:m[0]};
  const a1=m1>m3?a-1:a, ult=new Date(Date.UTC(a,m3,0)).getUTCDate();
  return {ini:a1+'-'+p2(m1)+'-01',fim:a+'-'+p2(m3)+'-'+p2(ult),txt:m[1]+', '+m[2]+' e '+m[3]+' de '+a};
}
function lerVisao(){
  const t=document.body.innerText, L=t.split('\n').map(s=>s.trim()).filter(Boolean);
  const iI=L.findIndex(x=>x==='Indicadores do Super');
  const blocoIni=L.findIndex(x=>/^(Previsão do próximo nível|Seu nível Super)$/.test(x)), blocoFim=L.findIndex((x,i)=>i>blocoIni&&x==='Data da próxima avaliação');
  const nivelBloco=blocoIni>=0?L.slice(blocoIni,blocoFim>0?blocoFim:blocoIni+12):[];
  const o={ciclo:iI>=0?ciclo(L.slice(iI,iI+3).join(' ')):null, atualizado:null, nivel_txt:nivelBloco.join(' | ').slice(0,600), ind:{}};
  const au=t.match(/Última atualização:\s*(\d{2})\/(\d{2})\/(\d{4})/); if(au) o.atualizado=au[3]+'-'+au[2]+'-'+au[1];
  // nível marcado na régua 1-2-3-4-Super: texto da mensagem logo abaixo
  [['aval','Avaliações'],['canc','Cancelamentos'],['cham','Pedidos com chamados']].forEach(([k,n])=>{
    const i=L.findIndex((x,j)=>j>iI&&x===n); if(iI<0||i<0) return;
    const fim=L.findIndex((x,j)=>j>i&&(x==='Conferir detalhes'||x==='Acompanhe o desempenho da sua loja'||['Avaliações','Cancelamentos','Pedidos com chamados'].includes(x)));
    const B=L.slice(i+1,fim>0?fim:i+8);
    const vi=B.findIndex(x=>/^(-?\d+(,\d+)?%?|—|-)$/.test(x));
    const val=vi>=0?B[vi]:null, sel=vi>=0?B[vi+1]:null;
    o.ind[k]={v:val&&/\d/.test(val)?num(val):null,txt:val,nivel:sel&&/^(Super|Nível\s*\d|\d)$/i.test(sel)?sel:null,msg:B.slice(vi+2).join(' ').slice(0,300)||null,desc:B[0]||null};
  });
  return o;
}
F.lerLoja=async function(l){
  await trocar(NOMES[l]); await irSuper();
  const t=document.body.innerText, i=t.indexOf('Sua loja');
  const cab=i>=0?t.slice(i,i+160).split('\n').map(s=>s.trim()).filter(Boolean):[];
  const elegivel=!/não (é|está) elegível|ainda não (é|está) elegível|não atingiu os requisitos/i.test(t.slice(0,6000));
  const out={l,loja_ifood:lojaAtual(),cabecalho:cab.slice(0,3).join(' '),elegivel,lido_em:new Date().toISOString()};
  await visao('CURRENT'); out.atual=lerVisao();
  await visao('NEXT'); out.proxima=lerVisao();
  const pr=t.match(/Sua loja precisa ter pelo menos (\d+) pedidos e (\d+) avaliações/); if(pr) out.minimos={pedidos:+pr[1],avaliacoes:+pr[2]};
  return out;
};
F.ler=async function(ids=Object.keys(NOMES)){
  F.estado='lendo'; F.log=[]; const lojas=[];
  for(const l of ids){ try{ F.estado='lendo '+l; const r=await F.lerLoja(l); lojas.push(r); F.log.push(l+': '+r.cabecalho+' · atual '+JSON.stringify(r.atual.ind)) }catch(e){F.log.push(l+': erro '+e.message)} }
  F.pacote={fonte:'ifood_super',origem:'Portal do Parceiro iFood · Análise › Super',lojas};
  F.estado='pronto: '+lojas.length+' lojas'; return F.pacote;
};
F.botao=function(){
  let b=document.getElementById('fbEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;top:90px;right:28px;z-index:2147483647;padding:16px 22px;background:#e5303f;color:#fff;font:600 16px system-ui;border:0;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer';
  b.onclick=()=>{ if(!F.pacote){b.textContent='Nada para enviar';return}
    const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…'; F.resultado=null; F.estado='enviando';
    const on=e=>{ if(e.origin!==PORTAL||!e.data||typeof e.data!=='object') return;
      if(e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'ifood_super',p:F.pacote},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data.tipo==='fb-resultado'){ F.resultado=e.data; F.estado=e.data.ok?'enviado':'erro no portal'; b.textContent=e.data.ok?'Enviado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',on); if(e.data.ok) setTimeout(()=>b.remove(),4000) } };
    window.addEventListener('message',on);
  };
  document.body.appendChild(b); return 'botão pronto';
};
})();
