/* Carregamento (logo com anel girando) e mensagem de boas-vindas ao abrir o portal.
   A mensagem aparece uma vez por dia para cada pessoa, só com números reais do portal (venda de ontem, mês até ontem, meta de hoje,
   alertas abertos) e uma sugestão do que olhar primeiro. Dá para abrir de novo pelo nome no menu. */

// abertura: o logo fica girando pelo menos 1,6 s (dá para ver mesmo quando o portal abre na hora pela cópia do aparelho)
const FB_SPLASH_MIN=1600;
function splashSai(){const s=document.getElementById('fbSplash'); if(!s||s.dataset.saindo) return; s.dataset.saindo='1';
  const falta=Math.max(0,FB_SPLASH_MIN-performance.now()); setTimeout(()=>{s.classList.add('sai'); setTimeout(()=>s.remove(),450)},falta)}
setTimeout(splashSai,25000); // nunca deixa a tela presa no carregamento
// segurança para aparelhos que ainda rodam a versão anterior do portal: some quando a tela de entrada ou o portal aparecem,
// e chama as boas-vindas se ninguém chamou
(function vigia(){let n=0; const t=setInterval(()=>{n++; const app=document.getElementById('app'), lg=document.getElementById('login');
  const pronto=(app&&!app.classList.contains('hidden'))||(lg&&!lg.classList.contains('hidden'));
  if(pronto) splashSai();
  if(app&&!app.classList.contains('hidden')&&n>=20&&!window.__fbBV&&typeof goC==='undefined'&&typeof S!=='undefined'&&S.user&&typeof OPER!=='undefined'&&OPER.length){window.__fbBV=1; boasVindas()}
  if(n>=20&&(window.__fbBV||(lg&&!lg.classList.contains('hidden')))||n>120) clearInterval(t)},250)})();

// troca de tela: o mesmo logo girando sobre a área da tela enquanto ela monta (como no Gestão no Foco)
let FBC=null;
function fbCarga(fn){
  const m=document.querySelector('main'); if(!m) return fn();
  const r=m.getBoundingClientRect();
  if(!FBC){FBC=document.createElement('div'); FBC.className='fb-carga'; FBC.setAttribute('role','status'); FBC.setAttribute('aria-live','polite');
    FBC.innerHTML='<span class="fb-sr">Carregando</span><div class="fb-sp-glow"></div><div class="fb-sp-wrap"><div class="fb-sp-halo"></div><div class="fb-sp-ring"></div><img src="logo.png" alt="" class="fb-sp-mark"></div>'; document.body.appendChild(FBC)}
  FBC.style.left=Math.max(0,r.left)+'px'; FBC.classList.remove('sai'); FBC.classList.add('on');
  const t0=performance.now(), meu=(fbCarga.n=(fbCarga.n||0)+1);
  // espera o logo aparecer na tela antes de montar (montar trava a página por um instante)
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    try{fn()}catch(e){console.error(e)}
    const pr=Promise.race([Promise.resolve(typeof S!=='undefined'?S.ultRender:null).catch(()=>{}),new Promise(ok=>setTimeout(ok,8000))]);
    pr.then(()=>{if(meu!==fbCarga.n) return; const falta=Math.max(0,550-(performance.now()-t0));
      setTimeout(()=>{if(meu!==fbCarga.n) return; FBC.classList.add('sai'); setTimeout(()=>{if(meu===fbCarga.n) FBC.classList.remove('on','sai')},300)},falta)});
  }));
}

function boasVindas(forcar){
  window.__fbBV=1;
  if(!forcar&&document.querySelector('.fb-bv')) return;
  try{
    const hoje=isoHoje(), chave='fbBV|'+((S.user&&S.user.id)||'')+'|'+hoje;
    if(!forcar){try{if(localStorage.getItem(chave)) return}catch(e){}}
    const ids=OPER.filter(l=>P.veTudo||P.gestor||S.minhas.includes(l.id)).map(l=>l.id); if(!ids.length) return;
    const ontem=addDia(hoje,-1), m=ymOf(ontem), SEM=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
    const fat=(id,a,b)=>((typeof lojaStatsPer==='function'?lojaStatsPer(id,a,b):null)||{}).fat||0;
    const L=ids.map(id=>{const vo=fat(id,ontem,ontem), mo=metaDiaLoja(id,ontem)||0, vm=fat(id,iniMes(m),ontem), mm=IDX.mv.get(id+'|'+m), ma=mm!=null?metaAteLoja(mm,m,ontem,id):0, mh=metaDiaLoja(id,hoje)||0;
      return {id,nome:lojaNome(id),vo,mo,vm,ma,mh,po:mo?vo/mo*100:null,pm:ma?vm/ma*100:null,fech:typeof lojaFechada==='function'&&lojaFechada(hoje,id)}});
    const t=k=>sum(L,x=>x[k]), vo=t('vo'), mo=t('mo'), vm=t('vm'), ma=t('ma'), mh=t('mh');
    const al=(typeof alertasVisiveis==='function'?alertasVisiveis():[]).filter(a=>!a.resolvido&&(!a.loja_id||ids.includes(a.loja_id)));
    const crit=al.filter(a=>a.nivel==='critico').length;
    const h=new Date().getHours(), oi=h<12?'Bom dia':h<18?'Boa tarde':'Boa noite', nome=String((S.perfil&&S.perfil.nome)||'').trim().split(/\s+/)[0].toLowerCase().replace(/^\p{L}/u,c=>c.toUpperCase());
    const pc=v=>v==null?'—':nf1.format(v)+'%', onde=ids.length>1?'a rede':L[0].nome;
    const itens=[];
    if(vo) itens.push(['📈',`Ontem (${SEM[new Date(ontem+'T12:00').getDay()]}, ${fmtD(ontem).slice(0,5)}): ${brl(vo)}`,mo?`${pc(vo/mo*100)} da meta do dia (${brl(mo)})`+(ids.length>1?` · melhor: ${(L.filter(x=>x.po!=null).sort((a,b)=>b.po-a.po)[0]||{}).nome||'—'}`:''):'sem meta para o dia']);
    else if(typeof lojaFechada==='function'&&lojaFechada(ontem)) itens.push(['🔒',`Ontem (${fmtD(ontem).slice(0,5)}) as lojas ficaram fechadas`,'o dia não conta na meta']);
    if(vm) itens.push(['🎯',`${mesTxt(m)} até ontem: ${brl(vm)}`,ma?`${pc(vm/ma*100)} da meta até a data (${brl(ma)})`:'sem meta cadastrada para o mês']);
    if(mh) itens.push(['☀️',`Meta de hoje: ${brl(mh)}`,L.filter(x=>x.mh).map(x=>`${x.nome} ${brlK(x.mh)}`).join(' · ')]);
    else if(L.every(x=>x.fech)) itens.push(['🔒','Hoje as lojas estão fechadas','sem meta no dia']);
    if(al.length) itens.push(['🔔',`${al.length} alerta${al.length>1?'s':''} em aberto${crit?` · ${crit} crítico${crit>1?'s':''}`:''}`,al.slice(0,2).map(a=>`${a.loja_id?lojaNome(a.loja_id)+': ':''}${a.titulo}`).join(' · ')]);
    // sugestão do dia: a loja mais longe da meta do mês; se todas estão no ritmo, a pior do dia de ontem
    const atr=L.filter(x=>x.pm!=null&&x.pm<97).sort((a,b)=>a.pm-b.pm)[0], ont=L.filter(x=>x.po!=null&&x.po<85).sort((a,b)=>a.po-b.po)[0];
    let dica='';
    if(atr) dica=`<b>Comece por ${esc(atr.nome)}:</b> está em ${pc(atr.pm)} da meta do mês até ontem, faltam ${brl(atr.ma-atr.vm)} para entrar no ritmo. Vale olhar canais, tempo de entrega e itens pausados no iFood da loja.`;
    else if(ont) dica=`<b>Ontem ${esc(ont.nome)} ficou em ${pc(ont.po)} da meta do dia.</b> Confira se foi chuva, ruptura ou loja fechada no iFood antes do almoço.`;
    else if(vm&&ma) dica=`<b>${ids.length>1?'Todas as lojas estão':esc(L[0].nome)+' está'} no ritmo da meta do mês.</b> Bom dia para olhar CMV e desperdício.`;
    if(!itens.length&&!dica) return;
    const box=document.createElement('div'); box.className='fb-bv'; box.setAttribute('role','dialog'); box.setAttribute('aria-label','Boas-vindas');
    box.innerHTML=`<div class="card"><h2>${oi}${nome?', '+esc(nome):''}! 👋</h2><div class="sub">Resumo d${ids.length>1?'a rede':'e '+esc(L[0].nome)} para começar o dia · ${fmtD(hoje)}</div>
      <ul>${itens.map(([i,b,s])=>`<li><i>${i}</i><div><b>${esc(b)}</b>${s?`<span>${esc(s)}</span>`:''}</div></li>`).join('')}</ul>
      ${dica?`<div class="dica">💡 ${dica}</div>`:''}
      <div class="acoes">${al.length?'<button class="btn sm" data-bv="alertas">Ver alertas</button>':''}${typeof abasPermitidas==='function'&&abasPermitidas().includes('painel')?'<button class="btn sm" data-bv="painel">Abrir o Painel operacional</button>':''}<button class="btn sm pri" data-bv="ok">Começar</button></div></div>`;
    const fechar=()=>{box.remove(); try{localStorage.setItem(chave,'1')}catch(e){}};
    box.addEventListener('click',e=>{const b=e.target.closest('[data-bv]'); if(e.target===box) return fechar(); if(!b) return; fechar();
      if(b.dataset.bv==='painel') go('painel'); else if(b.dataset.bv==='alertas'&&typeof abrirAlertas==='function') abrirAlertas()});
    document.addEventListener('keydown',function k(e){if(e.key==='Escape'){fechar();document.removeEventListener('keydown',k)}});
    document.body.appendChild(box);
  }catch(e){console.warn('boas-vindas',e)}
}
