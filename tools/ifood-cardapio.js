/* Saúde do cardápio, lida na tela Cardápio do Portal do Parceiro iFood (sessão do usuário, aba portal.ifood.com.br/menu/list)
   FBCard.ler()      → percorre a loja aberta: itens (categoria, preço, pausado, foto, descrição) e grupos de complementos pausados.
                       Resultado em FBCard.lojas[<loja_id>]. Troque de loja e rode de novo para as outras.
   FBCard.botao()    → botão "Enviar ao Portal Fat Buddha" (grava via cardapio_importar; o envio precisa de um clique). */
(function(){
const UUID={'ca88097f-2669-49c2-a416-98ac94bf0f10':'brooklyn','04ccd87f-a3e4-4dc4-a966-22ab2f79fd8a':'perdizes','5ca3b360-3e9b-47c7-859b-deda86db4673':'vilamariana','5aa2afca-c645-42b2-8ae2-8044e8b40f16':'tatuape','cac4e7d6-5c2d-450b-bf32-a94e50290cfb':'butanta'};
const NOME={'Fat Buddha - Brooklin':'brooklyn','Fat Buddha - Perdizes':'perdizes','Fat Buddha Vila Mariana':'vilamariana','Fat Buddha - Tatuapé':'tatuape','Fat Buddha - Butantã':'butanta'};
const PORTAL='https://portalfatbuddha.com.br';
const F=window.FBCard=window.FBCard||{lojas:{},resultado:null,estado:'parado'};
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const lab=b=>(b.getAttribute('aria-label')||b.innerText||'').trim();
const stBtns=()=>[...document.querySelectorAll('button')].filter(b=>/^(Pausar|Ativar)$/.test(lab(b)));
const hojeSP=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
F.loja=()=>{const b=[...document.querySelectorAll('button')].find(x=>/^Fat Buddha/.test(x.innerText.trim()));return b?NOME[b.innerText.trim()]||null:null};
function linhaDe(b){const cnt=c=>[...c.querySelectorAll('button')].filter(x=>/^(Pausar|Ativar)$/.test(lab(x))).length;let c=b,ok=null;for(let i=0;i<16&&c.parentElement;i++){c=c.parentElement;if(cnt(c)>1)break;ok=c}return ok}
// a lista é virtual: só existe na tela o que está perto da área visível; por isso lê aos poucos e acumula
function lerVisiveis(tipo,acc){
  let cat=null;
  for(const b of stBtns()){
    const row=linhaDe(b); if(!row) continue;
    const txt=row.innerText.split('\n').map(s=>s.trim()).filter(Boolean);
    const hdr=row.innerText.match(/^([^\n]+)\n?\s*\((\d+) (itens?|opç(ões|ão)|complementos?)\)/);
    if(hdr){cat={nome:hdr[1].trim(),n:+hdr[2],pausado:lab(b)==='Ativar'}; if(tipo==='grupos') acc.set('g|'+cat.nome,{name:cat.nome,items:cat.n,paused:cat.pausado}); continue}
    if(tipo==='grupos') continue;
    // categoria: o cabeçalho mais próximo acima da linha (mesmo que o cabeçalho já tenha saído da tela)
    let catNome=cat?cat.nome:null, catPaus=cat?cat.pausado:false;
    if(!catNome){let c=row;for(let i=0;i<10&&c;i++){c=c.parentElement;const m=c&&c.innerText.match(/^([^\n]+)\n\s*\((\d+) itens?\)/);if(m){catNome=m[1].trim();break}}}
    const nome=(row.querySelector('button')&&lab(row.querySelector('button')))||txt[0];
    const img=[...row.querySelectorAll('img')].some(i=>/static-images|ifood/.test(i.src||'')&&!/placeholder|default|sem-foto|no-image/i.test(i.src||''));
    const desc=txt.filter(s=>s!==nome&&s.length>=15&&!/^(Oferta Simples|Complementos|Promoção|Pizza|Item)$/i.test(s)).length>0;
    const precos=[...row.querySelectorAll('input')].filter(i=>i.type==='text'&&/\d/.test(i.value)).map(i=>+i.value.replace(/[^\d,]/g,'').replace(',','.')).filter(v=>v>0);
    acc.set((catNome||'')+'|'+nome,{name:nome,category:catNome,price:precos.length?Math.min(...precos):null,paused:lab(b)==='Ativar'||catPaus||false,photo:img,desc});
  }
}
async function lerAba(tipo){
  const acc=new Map(), cats=()=>[...document.querySelectorAll('button')].filter(b=>/^(Fechar|Abrir|Expandir) categoria$/.test(lab(b)));
  window.scrollTo(0,0); await sl(800);
  const n0=cats().length;
  for(let k=0;k<Math.max(n0,1);k++){const b=cats()[k]; if(b){if(/^(Abrir|Expandir)/.test(lab(b))){b.click();await sl(800)} b.scrollIntoView({block:'start'})}
    let ult=-1; for(let i=0;i<8;i++){await sl(600); const n=stBtns().length; if(n===ult)break; ult=n}
    lerVisiveis(tipo,acc);
    // percorre a categoria até o fim, lendo cada trecho
    for(let i=0;i<12;i++){window.scrollBy(0,500); await sl(450); lerVisiveis(tipo,acc); const nb=cats()[k+1]; if(nb&&nb.getBoundingClientRect().top<window.innerHeight*0.6)break}
  }
  for(let i=0;i<20;i++){window.scrollBy(0,600); await sl(400); lerVisiveis(tipo,acc)}
  window.scrollTo(0,0);
  return [...acc.values()];
}
F.ler=async function(){
  const l=F.loja(); if(!l){F.estado='loja não reconhecida';return null}
  F.estado='lendo itens · '+l;
  if(!/\/menu\/list/.test(location.pathname)){F.estado='abra o Cardápio (menu/list)';return null}
  const itens=await lerAba('itens');
  // complementos: aba "Complementos" da mesma tela
  let grupos=[]; const bc=[...document.querySelectorAll('button')].find(x=>lab(x)==='Complementos'&&!x.closest('[class*=card],[class*=Card]'));
  if(bc){bc.click(); await sl(2500); F.estado='lendo complementos · '+l; grupos=await lerAba('grupos');
    const bp=[...document.querySelectorAll('button')].find(x=>lab(x)==='Produtos'); if(bp){bp.click(); await sl(1500)}}
  const id=Object.keys(UUID).find(k=>UUID[k]===l);
  const resumo={storeId:id,items:itens.length,paused:itens.filter(i=>i.paused).length,photoMissing:itens.filter(i=>!i.photo).length,descMissing:itens.filter(i=>!i.desc).length,pausedAddonGroups:grupos.filter(g=>g.paused).map(g=>({name:g.name,items:g.items})),addonGroups:grupos.length,addonsLidos:!!bc};
  F.lojas[l]={catalog:[resumo],menuItems:itens.map(i=>Object.assign({storeId:id},i))};
  F.estado='pronto · '+Object.keys(F.lojas).join(', '); return resumo;
};
F.botao=function(){
  let b=document.getElementById('fbCardEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbCardEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ if(!Object.keys(F.lojas).length){b.textContent='Nada para enviar';return}
    const w=window.open(PORTAL+'/#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'cardapio',p:{data:hojeSP(),lojas:F.lojas}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultado=e.data; F.estado=e.data.ok?'gravado':'erro: '+e.data.erro; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h) };
  document.body.appendChild(b); return 'botão pronto';
};
})();
