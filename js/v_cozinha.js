/* =====================================================================
   COZINHA · Treinamento e Fichas técnicas
   O conteúdo (fichas, guias de execução, receitas) é confidencial: fica só no banco, com acesso
   para quem está logado. Custos ficam numa tabela à parte, que o colaborador não lê.
   ===================================================================== */
const KZ={ord:'cardapio',d:null,c:null,prog:[],carregando:null,cat:'todos',busca:'',mod:null,lic:0,mult:1,quiz:null,nomes:null,feitos:{}};
const KZ_CAT=[['fried','Fried rice'],['bowls','Bowls e donburi'],['noodles','Noodles'],['sandos','Sandos'],['bao','Bao'],['porcoes','Porções'],['doces','Doces'],['extras','Extras'],['producao','Produção']];
const KZ_CATN=Object.fromEntries(KZ_CAT);
const KZ_MOD=[
  {m:'wok',n:'Praça Wok',d:'Fried rice, shogayaki e yaki noodles: sequência na wok, fogo e montagem.',ic:'<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M21 11l2-2"/><path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5"/>'},
  {m:'frit',n:'Fritadeira e chapa',d:'Sandos, donburis, porções, gyoza e bao: fritura, tempo e montagem.',ic:'<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M8 9V5M12 9V4M16 9V5"/><path d="M4 14h16"/>'},
  {m:'prod',n:'Produção',d:'Receitas de pré-preparo do livro da cozinha: insumos, rendimento, validade e passo a passo.',ic:'<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 11h20"/><path d="M9 7c0-1.2 1-1.6 1-3.2M14 7c0-1.2 1-1.6 1-3.2"/>'},
  {m:'quiz',n:'Quiz',d:'10 perguntas sorteadas a partir das fichas e dos guias. Nota a partir de 80% conta como aprovado.',ic:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5v.01"/>'}];
const kzVeCusto=()=>!!P.papel&&P.papel!=='colaborador';
const kzEquipe=()=>['admin','consultor','diretoria','regional','gerente'].includes(P.papel);
const nf3=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
const kzR$=v=>ok_(v)?'R$ '+nf2.format(v):'—';

/* ---------- dados ---------- */
async function kzCarregar(){
  if(KZ.d) return;
  if(KZ.carregando) return KZ.carregando;
  KZ.carregando=(async()=>{
    const [a,b,c]=await Promise.all([
      sb.from('cozinha_conteudo').select('chave,dados'),
      kzVeCusto()?sb.from('cozinha_custos').select('chave,dados'):Promise.resolve({data:[]}),
      sb.from('treinamento_progresso').select('*')]);
    if(a.error) throw a.error;
    const o={};(a.data||[]).forEach(r=>o[r.chave]=r.dados);
    const d={itens:o.itens||{},fichas:o.fichas||[],guias:o.guias||[],receitas:o.receitas||[]};
    const cc={};((b&&b.data)||[]).forEach(r=>cc[r.chave]=r.dados);
    KZ.c=cc.itens&&cc.fichas?cc:null;
    KZ.prog=(c&&c.data)||[];
    KZ.fb={};d.fichas.forEach(f=>KZ.fb[f.id]=f);
    KZ.gb={};d.guias.forEach(g=>{if(g.ficha!=null)KZ.gb[g.ficha]=g});
    KZ.usos={};d.fichas.forEach(f=>f.ins.forEach(([cod])=>{const it=d.itens[cod];if(it&&it.f!=null&&it.f!==f.id)(KZ.usos[it.f]=KZ.usos[it.f]||new Set()).add(f.id)}));
    KZ.d=d; kzMeus();
  })().finally(()=>KZ.carregando=null);
  return KZ.carregando;
}
function kzMeus(){KZ.feitos={};const u=S.user&&S.user.id;KZ.prog.filter(r=>r.user_id===u).forEach(r=>KZ.feitos[r.item]=r)}
// custo de um insumo: custo médio do cadastro; se for um preparo da casa sem custo, usa o custo da ficha dele por unidade produzida
function kzCustoItem(cod){
  if(!KZ.c) return null; const v=KZ.c.itens[cod]; if(ok_(v)) return +v;
  const it=KZ.d.itens[cod], f=it&&it.f!=null&&KZ.fb[it.f], cf=f&&KZ.c.fichas[f.id];
  return f&&ok_(cf)&&f.r?cf/f.r:null;
}
const kzCustoFicha=f=>KZ.c&&ok_(KZ.c.fichas[f.id])?+KZ.c.fichas[f.id]:null;
// preço de venda (site, delivery próprio) e CMV % do prato
const kzPreco=f=>{const p=KZ.c&&KZ.c.precos&&KZ.c.precos.p;return p&&ok_(p[f.id])&&+p[f.id]>0?+p[f.id]:null};
// imposto sobre a venda: o CMV é calculado sobre a venda líquida (preço do site menos o imposto)
const kzImposto=()=>{const v=KZ.c&&KZ.c.precos&&KZ.c.precos.imposto;return ok_(v)&&+v>=0&&+v<100?+v:8.4};
const kzLiquido=f=>{const p=kzPreco(f);return p?p*(1-kzImposto()/100):null};
const kzCmv=f=>{const c=kzCustoFicha(f),l=kzLiquido(f);return c!=null&&l?c/l*100:null};
const kzMetaCmv=()=>{try{const r=metaRow('cmv',null,S.mes);return r&&r.valor!=null?+r.valor:30}catch(e){return 30}};
const kzCmvCls=v=>v==null?'':v<=kzMetaCmv()?'ok':v<=kzMetaCmv()+5?'warn':'bad';

/* ---------- texto: os guias vêm em caixa alta; na tela ficam em frase normal ---------- */
const kzCap=s=>{s=String(s||'').trim().toLowerCase().replace(/\s+/g,' ');return s.charAt(0).toUpperCase()+s.slice(1)};
function kzQtd(q,u){
  if(!ok_(q)) return '—';
  if(u==='kg') return q<1?nf3.format(+(q*1000).toFixed(1))+' g':nf3.format(q)+' kg';
  if(u==='L') return q<1?nf3.format(+(q*1000).toFixed(1))+' ml':nf3.format(q)+' L';
  return nf3.format(q)+' '+(u||'un');
}
function kzChip(c){
  const u=c.toUpperCase(), t=kzCap(c);
  if(/FOGO/.test(u)){const k=/BAIXO/.test(u)?'baixo':/M[ÉE]DIO/.test(u)?'medio':'alto';
    return `<span class="kz-fire ${k}"><svg viewBox="0 0 24 24"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.6 1.4-4 2.4-5.4.3 1.6 1 2.6 2.1 3C11 8 11.4 5.4 12 3z"/></svg>${esc(t)}</span>`}
  if(/PASSAD/.test(u)) return `<span class="kz-tag ponto">${esc(t)}</span>`;
  return `<span class="kz-tag">${esc(t)}</span>`;
}
function kzPasso(s,i){
  const chips=[]; let t=String(s).replace(/\(([^)]*)\)/g,(m,x)=>{chips.push(x.trim());return ' '}).replace(/\s+/g,' ').trim();
  const partes=t.split(/\s*>\s*/).filter(Boolean).map(kzCap);
  const extra=[]; if(/TIMER/i.test(s)) extra.push('<span class="kz-tag timer">⏱ Timer</span>'); if(/RESERVA/i.test(s)) extra.push('<span class="kz-tag res">Reservar</span>');
  const txt=partes.length>1?`<b>${esc(partes[0])}</b><span class="kz-arr">›</span>${partes.slice(1).map(esc).join('<span class="kz-arr">›</span>')}`:`<b>${esc(partes[0]||'')}</b>`;
  return `<li style="--i:${i}"><span class="kz-n">${i+1}</span><div class="kz-pt"><div>${txt}</div>${chips.length||extra.length?`<div class="kz-chips">${chips.map(kzChip).join('')}${extra.join('')}</div>`:''}</div></li>`;
}
// montagem em camadas: a primeira linha é a base do prato
function kzMontagem(mo){
  if(!mo||!mo.length) return '';
  const n=mo.length;
  return `<div class="kz-layers">${mo.map((x,i)=>{const t=kzCap(String(x).replace(/>\s*$/,'')).replace(/\s*>\s*/g,' › ');
    return `<div class="kz-ly" style="--i:${i};--w:${100-Math.min(40,i*(40/Math.max(1,n-1)))}%"><span>${i+1}</span>${esc(t)}</div>`}).reverse().join('')}<div class="kz-base"></div></div>`;
}
/* fotos: as dos guias de execução ficam no portal (img/pratos); as de sobremesas e extras vêm do site fatbuddha.com.br.
   Preparos de produção usam a foto do prato ou extra que eles viram. Sem foto: ilustração pelo tipo do item. */
const KZ_SITE='https://fatbuddha.com.br/img/';
const KZ_FOTOS={9:'s:m-chocolate-chip-fat-cookie',18:'s:m-mousse-de-chocolate-80g',31:'s:m-gohan',32:'s:m-ovo-ajitama',35:'s:m-molho-agridoce',36:'s:m-molho-orange',
  38:'s:m-molho-hoisin',40:'s:m-crispy-de-cebola',41:'s:m-cebolinha',42:'s:m-maionese-kewpie',46:'s:m-gema-curada',47:'s:m-porcao-extra-pork-belly',
  54:'frit-003',56:'s:m-chocolate-chip-fat-cookie',60:'frit-001',63:'s:m-molho-agridoce',64:'s:m-molho-hoisin',67:'s:m-molho-orange',70:'s:m-mousse-de-chocolate-80g',
  75:'wok-026',76:'wok-024',78:'wok-002',82:'s:m-porcao-extra-pork-belly'};
const kzFotoF=f=>f.foto||KZ_FOTOS[f.id]||null;
const kzSrc=id=>id.startsWith('s:')?KZ_SITE+id.slice(2)+'.webp':'img/pratos/'+id+'.jpg';
function kzFoto(id,cls=''){return id?`<img class="${cls}" src="${kzSrc(id)}" alt="" loading="lazy" decoding="async"${id.startsWith('s:')?` referrerpolicy="no-referrer" onerror="this.remove()"`:''}>`:''}
// foto com a ilustração por baixo: se a foto externa não carregar, a ilustração aparece
const kzFotoOuPlace=(f,cls='')=>{const id=kzFotoF(f);return id?(id.startsWith('s:')?kzPlace(f):'')+kzFoto(id,cls):kzPlace(f)};
const KZ_IC={
  molho:'<path d="M4 11h16l-1.5 7a3 3 0 0 1-3 2.5h-7A3 3 0 0 1 5.5 18z"/><path d="M3 11h18"/><path d="M9 8c.5-1.5 2-2 3-2s2.5.5 3 2"/><circle cx="12" cy="15" r="1.2"/>',
  carne:'<path d="M15.5 4.5c3 1 4.5 4.5 3 7.5-1.7 3.4-5.6 6-9.5 6-2.5 0-4.5-1.6-4.5-4 0-3.5 3.3-4 5-6.5 1.6-2.4 3.5-3.9 6-3z"/><circle cx="11" cy="13" r="2"/><path d="M17 17l3 3"/>',
  doce:'<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9.5" r="1"/><circle cx="14.5" cy="8.5" r="1"/><circle cx="15" cy="14" r="1"/><circle cx="9.5" cy="15" r="1"/><circle cx="12" cy="12" r=".6"/>',
  vegetal:'<path d="M12 21c-4-3-7-7-7-11a7 7 0 0 1 14 0c0 4-3 8-7 11z"/><path d="M12 21V9"/><path d="M12 13l-3-2.5M12 11l3-2.5"/>',
  grao:'<path d="M5 13a7 7 0 0 0 14 0z"/><path d="M3.5 13h17"/><path d="M8 9.5c0-1.2.9-1.8 1.6-2.4M12 9c0-1.4 1-2 1.7-2.7M15.8 9.6c.2-1 .9-1.5 1.4-2"/>',
  massa:'<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 11c0-3 1-6 2-8M12 11c0-3 .6-6 1.6-8M16 11c0-2.5.3-5 1-7"/>',
  ovo:'<path d="M12 3c3.6 0 6.5 5.4 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.4 8.4 3 12 3z"/><circle cx="12" cy="14" r="2.6"/>',
  panela:'<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20"/><path d="M9 6.5c0-1.2 1-1.6 1-3.2M14 6.5c0-1.2 1-1.6 1-3.2"/>'};
function kzTipoIc(f){const n=kzNorm(f.n);
  if(f.k==='doces'||/cookie|mousse|chocolate/.test(n)) return 'doce';
  if(/ovo|gema/.test(n)) return 'ovo';
  if(/molho|mayo|maionese|sriracha|pasta |pasta$|marinada|caldo|tare|shoyu|kewpie|furikake|gergelim/.test(n)) return 'molho';
  if(/porco|frango|costela|wagyu|file|camarao|pork|pancetta|carne|chicken|katsu|beef/.test(n)) return 'carne';
  if(/cogumel|kimchi|sunomono|salada|cebol|vegeta|berinjela/.test(n)) return 'vegetal';
  if(/arroz|gohan/.test(n)) return 'grao';
  if(/noodle|massa|tempura/.test(n)) return 'massa';
  return 'panela'}
function kzPlace(f){return `<div class="kz-place c-${f.k}"><svg viewBox="0 0 24 24">${KZ_IC[kzTipoIc(f)]}</svg><span>${esc(f.n.replace(/^Extra · /,''))}</span></div>`}
function kzCarregando(el){el.innerHTML=`<div class="kz-load">${Array.from({length:8},(_,i)=>`<div class="kz-sk" style="--i:${i}"></div>`).join('')}</div>`}
function kzErro(el,e){el.innerHTML=`<div class="card"><h3>Não foi possível abrir o conteúdo da cozinha</h3><p class="muted small" style="margin-top:6px">${esc(e&&e.message||e)}</p><div class="actions mt"><button class="btn" id="kzTenta">Tentar de novo</button></div></div>`;
  const b=el.querySelector('#kzTenta'); if(b) b.onclick=()=>go(S.tab)}
const kzRodape=()=>`<p class="kz-conf"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Conteúdo confidencial Fat Buddha. Proibida a impressão e a cópia sem autorização. Fonte: fichas técnicas Everest, guias de execução e livro de receitas da cozinha.</p>`;

/* =====================================================================
   FICHAS TÉCNICAS
   ===================================================================== */
function renderFichas(){
  const el=$('#kzFichas'); if(!el) return;
  if(!KZ.d){kzCarregando(el);kzCarregar().then(()=>{if(S.tab==='fichas')renderFichas()}).catch(e=>kzErro(el,e));return}
  const F=KZ.d.fichas, pratos=F.filter(f=>f.t==='a'), prep=F.filter(f=>f.t==='i');
  const nIns=Object.values(KZ.d.itens).filter(i=>i.t!=='e').length, nEmb=Object.values(KZ.d.itens).filter(i=>i.t==='e').length;
  const ult=F.map(f=>f.d).filter(Boolean).sort().at(-1);
  el.innerHTML=`
  <div class="kz-hero card">
    <div class="kz-hero-t"><span class="kz-eyebrow">Cardápio Fat Buddha</span><h2>Fichas técnicas</h2><p>Cada prato e cada preparo da casa com insumos, gramaturas, embalagens e montagem. Toque num card para abrir a ficha completa.</p></div>
    <div class="kz-stats">
      <div><b data-cu="${pratos.length}">${pratos.length}</b><span>pratos, porções e extras</span></div>
      <div><b data-cu="${prep.length}">${prep.length}</b><span>preparos de produção</span></div>
      <div><b data-cu="${nIns}">${nIns}</b><span>insumos</span></div>
      <div><b data-cu="${nEmb}">${nEmb}</b><span>embalagens</span></div>
    </div>
    <div class="kz-hero-ph">${['wok-006','frit-001','wok-022','frit-021','wok-010'].map((p,i)=>`<img src="img/pratos/${p}.jpg" alt="" style="--i:${i}" decoding="async">`).join('')}</div>
  </div>
  <div class="kz-bar">
    <label class="kz-busca"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input class="inp" id="kzBusca" placeholder="Buscar prato, preparo ou insumo" value="${esc(KZ.busca)}" autocomplete="off"></label>
    ${KZ.c?`<select class="inp kz-ord" id="kzOrd" title="Ordenar"><option value="cardapio">Ordem do cardápio</option><option value="cmv">Maior CMV %</option><option value="margem">Menor margem em R$</option><option value="custo">Maior custo</option></select>`:''}<div class="kz-cats" id="kzCats"><button data-c="todos" class="${KZ.cat==='todos'?'on':''}">Tudo <i>${F.length}</i></button>${KZ_CAT.map(([k,n])=>{const q=F.filter(f=>f.k===k).length;return q?`<button data-c="${k}" class="${KZ.cat===k?'on':''}">${n} <i>${q}</i></button>`:''}).join('')}</div>
  </div>
  ${KZ.c?`<div class="kz-resumo" id="kzResumo"></div>`:''}
  <div id="kzGrid"></div>
  ${kzRodape()}
  <p class="small muted kz-src">Versão mais recente das fichas: ${fmtD(ult)}${KZ.c?' · custos pelo custo médio do cadastro (visível só para a gestão)':''}${KZ.c&&KZ.c.precos?` · preços de venda: ${esc(KZ.c.precos.fonte||'')}, ${fmtD(KZ.c.precos.data)}`:''}</p>`;
  el.querySelectorAll('#kzCats button').forEach(b=>b.onclick=()=>{KZ.cat=b.dataset.c;el.querySelectorAll('#kzCats button').forEach(x=>x.classList.toggle('on',x===b));kzGrade()});
  const so=el.querySelector('#kzOrd'); if(so){so.value=KZ.ord;so.onchange=()=>{KZ.ord=so.value;kzGrade()}}
  const bi=el.querySelector('#kzBusca'); let tm; bi.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{KZ.busca=bi.value;kzGrade()},140)};
  el.querySelectorAll('[data-cu]').forEach(b=>{try{countUp(b,+b.dataset.cu,v=>nf0.format(v))}catch(e){}});
  kzGrade();
}
const kzNorm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function kzGrade(){
  const g=$('#kzGrid'); if(!g) return;
  const q=kzNorm(KZ.busca.trim());
  let F=KZ.d.fichas.filter(f=>KZ.cat==='todos'||f.k===KZ.cat);
  if(q) F=F.filter(f=>kzNorm(f.n).includes(q)||f.ins.some(([c])=>kzNorm((KZ.d.itens[c]||{}).n).includes(q)));
  if(!F.length){g.innerHTML=`<div class="kz-vazio card"><b>Nada encontrado</b><span class="muted">Tente outro nome, como "karaage", "gohan" ou "molho".</span></div>`;return}
  let k=0; const card=f=>{const c=kzCustoFicha(f), g2=KZ.gb[f.id];
    return `<button class="kz-card" data-f="${f.id}" style="--i:${Math.min(k++,24)}">
      <div class="kz-ph">${kzFotoOuPlace(f)}<span class="kz-cat c-${f.k}">${esc(KZ_CATN[f.k]||f.k)}</span>${c!=null?`<span class="kz-cost">${kzR$(c)}${kzPreco(f)?`<em>de ${kzR$(kzPreco(f))}</em>`:''}</span>`:''}${kzCmv(f)!=null?`<span class="kz-cmv ${kzCmvCls(kzCmv(f))}">CMV ${nf1.format(kzCmv(f))}%</span>`:''}${g2?'<span class="kz-guia" title="Tem guia de execução">Guia</span>':''}</div>
      <div class="kz-cb"><b>${esc(f.n)}</b><span>${f.ins.length} insumo${f.ins.length===1?'':'s'}${f.emb.length?' · '+f.emb.length+' embalage'+(f.emb.length===1?'m':'ns'):''}${f.t==='i'?' · rende '+kzQtd(f.r,f.u):''}</span></div></button>`};
  if(KZ.c&&KZ.ord!=='cardapio'){const val={cmv:f=>kzCmv(f),margem:f=>{const l=kzLiquido(f),c=kzCustoFicha(f);return l&&c!=null?-(l-c):null},custo:f=>kzCustoFicha(f)}[KZ.ord];
    F=F.slice().sort((a,b)=>{const x=val(a),y=val(b);return (x==null)-(y==null)||(y??0)-(x??0)})}
  const res=$('#kzResumo'); if(res&&KZ.c){const P2=F.filter(f=>f.t==='a'&&f.k!=='extras'), cp=P2.filter(f=>kzCmv(f)!=null), meta=kzMetaCmv();
    const media=cp.length?sum(cp,kzCmv)/cp.length:null, acima=cp.filter(f=>kzCmv(f)>meta), sem=P2.filter(f=>!kzPreco(f));
    res.innerHTML=cp.length?`<div><span>CMV médio dos pratos</span><b class="${kzCmvCls(media)}">${nf1.format(media)}%</b><em>sobre a venda líquida (preço − ${nf1.format(kzImposto())}% de imposto) · média simples de ${cp.length} pratos${P.gestor?` · <button class="kz-lk" id="kzImp">alterar imposto</button>`:''}</em></div>
      <div><span>Acima da meta de ${nf0.format(meta)}%</span><b class="${acima.length?'bad':'ok'}">${acima.length}</b><em>${acima.slice().sort((a,b)=>kzCmv(b)-kzCmv(a)).slice(0,3).map(f=>esc(f.n)).join(', ')||'nenhum'}</em></div>
      <div><span>Sem preço no site</span><b>${sem.length}</b><em>${sem.slice(0,3).map(f=>esc(f.n)).join(', ')||'todos com preço'}</em></div>`:'';
    res.classList.toggle('hidden',!cp.length);
    const bi=res.querySelector('#kzImp'); if(bi) bi.onclick=async()=>{const v=await pedir('Imposto sobre a venda','Percentual (%)',{valor:String(kzImposto()).replace('.',','),ajuda:'Descontado do preço do site para chegar à venda líquida. O CMV e a margem de todas as fichas são calculados sobre a venda líquida.'});
      if(v==null) return; const n=parseFloat(String(v).replace(',','.')); if(!(n>=0&&n<100)){toast('Percentual inválido.');return}
      if(await kzSalvarPrecos({imposto:Math.round(n*100)/100})){toast('Imposto atualizado.');kzGrade()}}}
  const agrupar=KZ.cat==='todos'&&!q&&KZ.ord==='cardapio';
  g.innerHTML=agrupar?KZ_CAT.map(([ck,cn])=>{const L=F.filter(f=>f.k===ck);return L.length?`<div class="kz-sec"><h3>${cn}<small>${L.length}</small></h3><div class="kz-grid">${L.map(card).join('')}</div></div>`:''}).join('')
    :`<div class="kz-grid">${F.map(card).join('')}</div>`;
  g.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>kzAbrirFicha(+b.dataset.f));
}
function kzAbrirFicha(id){
  const f=KZ.fb[id]; if(!f) return; const I=KZ.d.itens, g=KZ.gb[id], cf=kzCustoFicha(f), vc=kzVeCusto()&&KZ.c;
  const linhas=f.ins.map(([cod,q,nb])=>{const it=I[cod]||{n:'Item '+cod,u:''};const cu=vc?kzCustoItem(cod):null;return {cod,it,q,nb,v:cu!=null?cu*q:null}});
  const emb=f.emb.map(([cod,q])=>{const it=I[cod]||{n:'Item '+cod,u:'un'};const cu=vc?kzCustoItem(cod):null;return {cod,it,q,v:cu!=null?cu*q:null}});
  const tIns=sum(linhas,l=>l.v), tEmb=sum(emb,l=>l.v), maxV=Math.max(0,...linhas.map(l=>l.v||0));
  const usos=[...(KZ.usos[id]||[])].map(x=>KZ.fb[x]).filter(Boolean);
  const html=`<div class="kz-det">
    <div class="kz-dh ${kzFotoF(f)?'':'sem'}">${kzFotoF(f)?kzFoto(kzFotoF(f),'kz-dbg')+kzFoto(kzFotoF(f),'kz-dimg'):kzPlace(f)}<div class="kz-dsh"></div>
      <button class="kz-x" id="kzX" aria-label="Fechar">×</button>
      <div class="kz-dt"><span class="kz-cat c-${f.k}">${esc(KZ_CATN[f.k]||f.k)}</span><h2>${esc(f.n)}</h2>
        <div class="kz-meta"><span>${f.t==='i'?'Preparo de produção':'Prato de venda'}</span><span>Rende ${kzQtd(f.r,f.u)}</span><span>Versão ${f.v||'—'}</span><span>${fmtD(f.d)}</span></div></div></div>
    <div class="kz-dg">
      <div>
        <h4>Ingredientes <small>${f.t==='i'?'para '+kzQtd(f.r,f.u):'por porção'}</small></h4>
        <div class="kz-ing">${linhas.map((l,i)=>`<div class="kz-ir" style="--i:${i}">
          <div class="kz-in">${l.it.f!=null&&KZ.fb[l.it.f]?`<button class="kz-lk" data-f="${l.it.f}">${esc(l.it.n)}<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button><em>preparo da casa</em>`:`<span>${esc(l.it.n)}</span>`}${l.nb?'<em class="nb">não baixa estoque</em>':''}</div>
          <b class="kz-iq">${kzQtd(l.q,l.it.u)}</b>
          ${vc?`<div class="kz-ic"><i style="--w:${maxV&&l.v?Math.max(3,l.v/maxV*100):0}%"></i><span>${kzR$(l.v)}</span></div>`:''}</div>`).join('')}</div>
        ${emb.length?`<h4 class="mt">Embalagens</h4><div class="kz-emb">${emb.map(e=>`<span><b>${nf3.format(e.q)}×</b> ${esc(e.it.n)}</span>`).join('')}</div>`:''}
        ${usos.length?`<h4 class="mt">Usado em</h4><div class="kz-usos">${usos.map(u=>`<button class="kz-lk chip" data-f="${u.id}">${esc(u.n)}</button>`).join('')}</div>`:''}
      </div>
      <div>
        ${vc?`<div class="kz-custo"><span>Custo da ficha</span><b>${kzR$(cf)}</b>${f.t==='i'&&f.r&&cf!=null?`<em>${kzR$(cf/f.r)} por ${esc(f.u)}</em>`:''}
          <div class="kz-cx"><div><span>Insumos</span><b>${kzR$(tIns)}</b></div><div><span>Embalagens</span><b>${kzR$(tEmb)}</b></div></div>
          ${(()=>{const pv=kzPreco(f),cm=kzCmv(f);if(f.t==='i')return '';
            return `<div class="kz-pv">${pv?`<div><span>Preço de venda</span><b>${kzR$(pv)}</b></div><div><span>Imposto ${nf1.format(kzImposto())}%</span><b>− ${kzR$(pv-kzLiquido(f))}</b></div><div><span>Venda líquida</span><b>${kzR$(kzLiquido(f))}</b></div><div><span>CMV <small>s/ líquida</small></span><b class="${kzCmvCls(cm)}">${nf1.format(cm)}%</b></div><div><span>Margem bruta</span><b>${kzR$(kzLiquido(f)-cf)}</b></div>`
              :`<div class="kz-pv0">Sem preço de venda cadastrado${P.gestor?'':' para este item'}.</div>`}${P.gestor?`<button class="kz-lk kz-ed" id="kzEdP">${pv?'Editar preço':'Cadastrar preço'}</button>`:''}</div>
            ${pv?`<div class="kz-cmvbar"><i class="${kzCmvCls(cm)}" style="--w:${Math.min(100,cm)}%"></i><s style="--m:${Math.min(100,kzMetaCmv())}%" title="Meta de CMV"></s></div><p class="small muted">Meta de CMV da rede: ${nf0.format(kzMetaCmv())}%. CMV e margem sobre a venda líquida: preço do delivery próprio menos ${nf1.format(kzImposto())}% de imposto. No iFood o preço e as taxas mudam.</p>`:''}`})()}
          ${cf!=null&&Math.abs(tIns+tEmb-cf)>0.05?`<p class="small muted">Há itens sem custo médio no cadastro; o total segue o cabeçalho da ficha.</p>`:''}</div>`:''}
        ${g?`<h4>Execução <small>${g.praca==='wok'?'praça Wok':'fritadeira e chapa'}</small></h4>${g.ex.length?`<ol class="kz-steps">${g.ex.map(kzPasso).join('')}</ol>`:'<p class="muted small">Prato pronto da produção: só montar.</p>'}
          <h4 class="mt">Montagem <small>de baixo para cima</small></h4>${kzMontagem(g.mo)}
          <button class="btn sm mt" id="kzTreinar">Abrir no treinamento</button>`
         :`<div class="kz-semguia"><b>${f.t==='i'?'Preparo de produção':'Sem guia de execução'}</b><span class="muted small">${f.t==='i'?'Siga as quantidades ao lado para a receita inteira. O modo de preparo das receitas do livro está no Treinamento, módulo Produção.':'Este item segue só as quantidades da ficha.'}</span></div>`}
      </div>
    </div>
    ${kzRodape()}</div>`;
  modal(html,b=>{
    b.querySelector('#kzX').onclick=fecharModal;
    b.querySelectorAll('.kz-lk[data-f]').forEach(x=>x.onclick=()=>kzAbrirFicha(+x.dataset.f));
    const ep=b.querySelector('#kzEdP'); if(ep) ep.onclick=async()=>{const v=await pedir('Preço de venda · '+f.n,'Preço em R$',{valor:kzPreco(f)!=null?String(kzPreco(f)).replace('.',','):'',placeholder:'Ex.: 63,00',ajuda:'Preço do delivery próprio (site). Deixe vazio para remover.'});
      if(v==null) return; const n=v.trim()===''?null:parseFloat(v.replace(/\./g,'').replace(',','.')); if(n!=null&&!(n>0)){toast('Preço inválido.');return}
      if(await kzSalvarPreco(f.id,n)){toast('Preço salvo.');kzAbrirFicha(f.id);if(S.tab==='fichas')kzGrade()} else kzAbrirFicha(f.id)};
    const t=b.querySelector('#kzTreinar'); if(t) t.onclick=()=>{fecharModal();const L=kzLicoes(g.praca);KZ.mod=g.praca;KZ.lic=Math.max(0,L.findIndex(x=>x.g===g));go('treino')};
    b.scrollTop=0;
  });
}

async function kzSalvarPrecos(extra){
  const dados=Object.assign({fonte:'Cadastro manual',p:{}},KZ.c.precos||{},extra,{data:isoHoje()});
  const {error}=await sb.from('cozinha_custos').upsert({chave:'precos',dados,atualizado_em:new Date().toISOString()},{onConflict:'chave'});
  if(error){toast(/row-level|permission|policy/i.test(error.message)?'Seu acesso ainda não permite alterar preços. Fale com o administrador do portal.':'Não foi possível salvar: '+error.message);return false}
  KZ.c.precos=dados; return true;
}
async function kzSalvarPreco(id,v){
  const at=KZ.c.precos||{fonte:'Cadastro manual',p:{}}, p=Object.assign({},at.p); if(v==null) delete p[id]; else p[id]=Math.round(v*100)/100;
  const dados=Object.assign({},at,{p,data:isoHoje()});
  const {error}=await sb.from('cozinha_custos').upsert({chave:'precos',dados,atualizado_em:new Date().toISOString()},{onConflict:'chave'});
  if(error){toast(/row-level|permission|policy/i.test(error.message)?'Seu acesso ainda não permite alterar preços. Fale com o administrador do portal.':'Não foi possível salvar: '+error.message);return false}
  KZ.c.precos=dados; return true;
}

/* =====================================================================
   TREINAMENTO
   ===================================================================== */
const kzKeyG=g=>'g:'+g.praca+':'+(g.ficha!=null?g.ficha:g.t);
const kzKeyR=r=>'r:'+r.n;
function kzLicoes(m){
  if(m==='prod') return KZ.d.receitas.map(r=>({r,k:kzKeyR(r),t:r.n}));
  return KZ.d.guias.filter(g=>g.praca===m).map(g=>({g,k:kzKeyG(g),t:g.t,foto:g.foto}));
}
const kzTodas=()=>['wok','frit','prod'].flatMap(kzLicoes);
function kzAnel(p,tam=112,lbl=''){const r=tam/2-9,c=2*Math.PI*r;
  return `<svg class="kz-ring" viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}"><defs><linearGradient id="kzg${tam}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2b33d"/><stop offset="1" stop-color="#e5303f"/></linearGradient></defs>
    <circle cx="${tam/2}" cy="${tam/2}" r="${r}" class="bgc"/><circle cx="${tam/2}" cy="${tam/2}" r="${r}" class="fg" stroke="url(#kzg${tam})" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${c*(1-Math.max(0,Math.min(1,p)))}" transform="rotate(-90 ${tam/2} ${tam/2})"/>
    <text x="50%" y="${lbl?'47%':'50%'}" dominant-baseline="middle" text-anchor="middle" class="v">${Math.round(p*100)}%</text>${lbl?`<text x="50%" y="66%" text-anchor="middle" class="l">${esc(lbl)}</text>`:''}</svg>`}
function kzAnimarAneis(el){requestAnimationFrame(()=>requestAnimationFrame(()=>el.querySelectorAll('.kz-ring .fg').forEach(c=>c.style.strokeDashoffset=c.dataset.off)))}
function renderTreino(){
  const el=$('#kzTreino'); if(!el) return;
  if(!KZ.d){kzCarregando(el);kzCarregar().then(()=>{if(S.tab==='treino')renderTreino()}).catch(e=>kzErro(el,e));return}
  if(KZ.mod==='quiz') return kzQuiz(el);
  if(KZ.mod) return kzModulo(el);
  const tot=kzTodas(), feitas=tot.filter(l=>KZ.feitos[l.k]).length, qz=KZ.feitos.quiz;
  const pctMod=m=>{const L=kzLicoes(m);return L.length?L.filter(l=>KZ.feitos[l.k]).length/L.length:0};
  const nome=(S.perfil&&S.perfil.nome||'').split(' ')[0];
  el.innerHTML=`
  <div class="kz-hero card tr">
    <div class="kz-hero-t"><span class="kz-eyebrow">Academia Fat Buddha</span><h2>${nome?esc(nome)+', bora treinar?':'Treinamento da cozinha'}</h2>
      <p>Os guias de execução das praças, as receitas de produção e um quiz para fixar. Marque cada lição como aprendida e acompanhe seu progresso.</p>
      <div class="kz-hb"><button class="btn pri" id="kzCont">${feitas?'Continuar de onde parei':'Começar pelo Wok'}</button><button class="btn" id="kzVerF">Ver fichas técnicas</button></div></div>
    <div class="kz-me">${kzAnel(tot.length?feitas/tot.length:0,132,'concluído')}<div><b>${feitas} de ${tot.length}</b><span>lições aprendidas</span>${qz?`<b class="mt6">${nf0.format(qz.nota||0)}%</b><span>melhor nota no quiz</span>`:'<span class="mt6">Quiz ainda não feito</span>'}</div></div>
  </div>
  <div class="kz-mods">${KZ_MOD.map((M,i)=>{const L=M.m==='quiz'?[]:kzLicoes(M.m), p=M.m==='quiz'?(qz?(qz.nota||0)/100:0):pctMod(M.m);
    const fotos=M.m==='wok'?['wok-002','wok-020','wok-010']:M.m==='frit'?['frit-001','frit-017','frit-023']:[];
    return `<button class="kz-mod m-${M.m}" data-m="${M.m}" style="--i:${i}">
      <div class="kz-mtop">${fotos.length?`<div class="kz-mph">${fotos.map(kzFoto).join('')}</div>`:`<div class="kz-mic"><svg viewBox="0 0 24 24">${M.ic}</svg></div>`}</div>
      <div class="kz-mb"><span class="kz-mn"><svg viewBox="0 0 24 24">${M.ic}</svg>${M.n}</span><p>${M.d}</p>
      <div class="kz-mp"><div class="kz-pb"><i style="--w:${Math.round(p*100)}%"></i></div><span>${M.m==='quiz'?(qz?'Melhor nota '+nf0.format(qz.nota||0)+'%':'Não feito'):L.filter(l=>KZ.feitos[l.k]).length+'/'+L.length}</span></div></div></button>`}).join('')}</div>
  ${kzEquipe()?'<div class="card mt" id="kzTime"><h3>Progresso da equipe</h3><p class="muted small">Carregando…</p></div>':''}
  ${kzRodape()}`;
  el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{KZ.mod=b.dataset.m;KZ.lic=kzPrimeiraPendente(KZ.mod);KZ.quiz=null;renderTreino();window.scrollTo({top:0})});
  el.querySelector('#kzVerF').onclick=()=>go('fichas');
  el.querySelector('#kzCont').onclick=()=>{const m=['wok','frit','prod'].find(m=>kzLicoes(m).some(l=>!KZ.feitos[l.k]))||'quiz';KZ.mod=m;KZ.lic=kzPrimeiraPendente(m);renderTreino();window.scrollTo({top:0})};
  kzAnimarAneis(el);
  if(kzEquipe()) kzTime();
}
const kzPrimeiraPendente=m=>{if(m==='quiz')return 0;const L=kzLicoes(m),i=L.findIndex(l=>!KZ.feitos[l.k]);return i<0?0:i};
async function kzTime(){
  const box=$('#kzTime'); if(!box) return;
  if(!KZ.nomes){try{const {data}=await sb.from('perfis').select('user_id,nome,papel');KZ.nomes={};(data||[]).forEach(p=>KZ.nomes[p.user_id]=p)}catch(e){KZ.nomes={}}}
  const tot=kzTodas(), chaves=new Set(tot.map(l=>l.k)), por={};
  KZ.prog.forEach(r=>{(por[r.user_id]=por[r.user_id]||{l:0,q:null,ult:null});const o=por[r.user_id];if(chaves.has(r.item))o.l++;if(r.item==='quiz')o.q=r.nota;if(!o.ult||r.concluido_em>o.ult)o.ult=r.concluido_em});
  const linhas=Object.entries(por).map(([u,o])=>({u,...o,p:tot.length?o.l/tot.length:0})).sort((a,b)=>b.p-a.p||(b.q||0)-(a.q||0));
  if(!document.body.contains(box)) return;
  box.innerHTML=`<div class="kz-th"><div><h3>Progresso da equipe</h3><p class="muted small">Quem já marcou lições como aprendidas e a melhor nota no quiz.</p></div><button class="btn sm" id="kzTimeAt">Atualizar</button></div>
    ${linhas.length?`<div class="kz-team">${linhas.map((x,i)=>{const p=KZ.nomes[x.u]||{};const n=p.nome||(x.u===S.user.id?(S.perfil.nome||'Você'):'Usuário');
      return `<div class="kz-tr" style="--i:${i}"><div class="av">${esc((n.trim()[0]||'?').toUpperCase())}</div><div class="kz-tn"><b>${esc(n)}</b><span>${esc(PAPEL_TXT[p.papel]||'')}${x.ult?' · último avanço '+new Date(x.ult).toLocaleDateString('pt-BR'):''}</span></div>
        <div class="kz-tp"><div class="kz-pb"><i style="--w:${Math.round(x.p*100)}%"></i></div><span>${x.l}/${tot.length}</span></div>
        <span class="kz-tq ${x.q==null?'':x.q>=80?'ok':'warn'}">${x.q==null?'Quiz —':'Quiz '+nf0.format(x.q)+'%'}</span></div>`}).join('')}</div>`
      :`<p class="muted small mt">Ninguém marcou lições ainda. Assim que a equipe começar, o avanço de cada pessoa aparece aqui.</p>`}`;
  box.querySelector('#kzTimeAt').onclick=async()=>{const {data}=await sb.from('treinamento_progresso').select('*');KZ.prog=data||KZ.prog;kzMeus();kzTime()};
}
async function kzMarcar(k,on,nota){
  const u=S.user.id;
  if(on){const row={user_id:u,item:k,nota:nota??null,concluido_em:new Date().toISOString()};
    const {error}=await sb.from('treinamento_progresso').upsert(row,{onConflict:'user_id,item'});
    if(error){toast('Não foi possível salvar: '+error.message);return false}
    KZ.prog=KZ.prog.filter(r=>!(r.user_id===u&&r.item===k)).concat([row]);
  }else{const {error}=await sb.from('treinamento_progresso').delete().eq('user_id',u).eq('item',k);
    if(error){toast('Não foi possível salvar: '+error.message);return false}
    KZ.prog=KZ.prog.filter(r=>!(r.user_id===u&&r.item===k))}
  kzMeus(); return true;
}
function kzModulo(el){
  const M=KZ_MOD.find(x=>x.m===KZ.mod), L=kzLicoes(KZ.mod); if(!L.length){KZ.mod=null;return renderTreino()}
  KZ.lic=Math.max(0,Math.min(L.length-1,KZ.lic)); const l=L[KZ.lic], fe=L.filter(x=>KZ.feitos[x.k]).length;
  el.innerHTML=`
  <div class="kz-mh"><button class="btn sm" id="kzVolta">‹ Módulos</button><div class="kz-mht"><span class="kz-mn"><svg viewBox="0 0 24 24">${M.ic}</svg>${M.n}</span><div class="kz-pb"><i style="--w:${Math.round(fe/L.length*100)}%"></i></div><span class="small muted">${fe}/${L.length} aprendidas</span></div></div>
  <div class="kz-lw">
    <nav class="kz-ll" id="kzLL">${L.map((x,i)=>`<button data-i="${i}" class="${i===KZ.lic?'on':''} ${KZ.feitos[x.k]?'ok':''}">${x.foto?kzFoto(x.foto):`<span class="kz-ln">${i+1}</span>`}<span>${esc(x.t)}</span><i>${KZ.feitos[x.k]?'✓':''}</i></button>`).join('')}</nav>
    <article class="kz-lc card" id="kzLC">${l.g?kzLicaoGuia(l):kzLicaoReceita(l)}
      <div class="kz-lf">
        <button class="btn" id="kzAnt" ${KZ.lic===0?'disabled':''}>‹ Anterior</button>
        <button class="btn ${KZ.feitos[l.k]?'feito':'pri'}" id="kzOk">${KZ.feitos[l.k]?'✓ Aprendida':'Marcar como aprendida'}</button>
        <button class="btn" id="kzProx">${KZ.lic===L.length-1?'Concluir módulo':'Próxima ›'}</button>
      </div></article>
  </div>${kzRodape()}`;
  el.querySelector('#kzVolta').onclick=()=>{KZ.mod=null;renderTreino();window.scrollTo({top:0})};
  el.querySelectorAll('#kzLL [data-i]').forEach(b=>b.onclick=()=>{KZ.lic=+b.dataset.i;KZ.mult=1;kzModulo(el);kzTopoLicao()});
  el.querySelector('#kzAnt').onclick=()=>{KZ.lic--;KZ.mult=1;kzModulo(el);kzTopoLicao()};
  el.querySelector('#kzProx').onclick=()=>{if(KZ.lic<L.length-1){KZ.lic++;KZ.mult=1;kzModulo(el);kzTopoLicao()}else{KZ.mod=null;renderTreino();window.scrollTo({top:0})}};
  el.querySelector('#kzOk').onclick=async e=>{const b=e.currentTarget;b.disabled=true;const on=!KZ.feitos[l.k];
    if(await kzMarcar(l.k,on)){if(on){b.classList.add('pop');toast('Lição marcada como aprendida.')}setTimeout(()=>{kzModulo(el)},on?380:0)}else b.disabled=false};
  const ft=el.querySelector('#kzFicha'); if(ft) ft.onclick=()=>kzAbrirFicha(+ft.dataset.f);
  el.querySelectorAll('[data-mult]').forEach(b=>b.onclick=()=>{KZ.mult=+b.dataset.mult;kzModulo(el)});
  el.querySelectorAll('.kz-ps input').forEach(c=>c.onchange=()=>c.closest('li').classList.toggle('done',c.checked));
  const on=el.querySelector('#kzLL .on'); if(on&&on.scrollIntoView&&MOVEL) on.scrollIntoView({block:'nearest',inline:'center'});
}
function kzTopoLicao(){const c=$('#kzLC');if(c&&c.getBoundingClientRect().top<70)c.scrollIntoView({block:'start',behavior:'smooth'})}
function kzLicaoGuia(l){
  const g=l.g, f=KZ.fb[g.ficha];
  return `<div class="kz-lh">${kzFoto(g.foto,'kz-dbg')}${kzFoto(g.foto,'kz-limg')}<div class="kz-lht"><span class="kz-eyebrow">${g.praca==='wok'?'Praça Wok':'Fritadeira e chapa'} · lição ${KZ.lic+1}</span><h2>${esc(g.t)}</h2>${g.rascunho?`<span class="kz-rasc">Guia provisório montado a partir da ficha técnica · confirmar com o chef</span>`:''}${f?`<button class="btn sm" id="kzFicha" data-f="${f.id}">Ver ficha técnica</button>`:''}</div></div>
    <div class="kz-l2">
      <section><h4>Execução</h4>${g.ex.length?`<ol class="kz-steps kz-big">${g.ex.map(kzPasso).join('')}</ol>`:'<p class="muted">Item pronto da produção: não vai à wok nem à fritadeira, só a montagem.</p>'}</section>
      <section><h4>Montagem <small>de baixo para cima</small></h4>${kzMontagem(g.mo)}
        ${f?`<div class="kz-mini"><h4>O que vai no prato</h4>${f.ins.map(([c,q])=>{const it=KZ.d.itens[c]||{n:c,u:''};return `<span><b>${kzQtd(q,it.u)}</b> ${esc(it.n)}</span>`}).join('')}</div>`:''}</section>
    </div>`;
}
// escala de receita: multiplica o primeiro número de cada linha de ingrediente (½, 1 ou 2 receitas)
function kzEscala(s,m){
  if(m===1) return kzCap(s);
  let v=null; const t=String(s).replace(/^(\d+(?:[.,]\d+)?)/,x=>{v=parseFloat(x.replace(',','.'))*m;return nf3.format(+v.toFixed(3))});
  return kzCap(v!=null&&v>1?t.replace(/^([\d.,]+\s+)KILO\b/i,'$1KILOS'):t);
}
function kzLicaoReceita(l){
  const r=l.r, inf=r.info||{};
  const tiles=[['Rendimento',inf.rendimento],['Validade',inf.validade],['Armazenagem',inf.armazenagem]].filter(x=>x[1]);
  const escala=r.ing.some(s=>/^\d/.test(s));
  return `<div class="kz-lh rec"><div class="kz-rico"><svg viewBox="0 0 24 24"><path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 11h20"/><path d="M9 7c0-1.2 1-1.6 1-3.2M14 7c0-1.2 1-1.6 1-3.2"/></svg></div><div class="kz-lht"><span class="kz-eyebrow">Produção · receita ${KZ.lic+1} · revisão ${esc(r.rev||'—')}</span><h2>${esc(r.n)}</h2></div></div>
    ${tiles.length?`<div class="kz-tiles">${tiles.map(([a,b],i)=>`<div style="--i:${i}"><span>${a}</span><b>${esc(kzCap(b))}</b></div>`).join('')}</div>`:''}
    ${(inf.obs||[]).length?`<div class="kz-obs">${inf.obs.map(o=>`<p>${esc(kzCap(o))}</p>`).join('')}</div>`:''}
    <div class="kz-l2">
      <section><div class="kz-ih"><h4>Ingredientes</h4>${escala?`<div class="seg kz-mult">${[[.5,'½ receita'],[1,'1 receita'],[2,'2 receitas']].map(([v,t])=>`<button data-mult="${v}" class="${KZ.mult===v?'on':''}">${t}</button>`).join('')}</div>`:''}</div>
        <ul class="kz-ri">${r.ing.map((s,i)=>`<li style="--i:${i}">${esc(kzEscala(s,KZ.mult))}</li>`).join('')}</ul>
        ${(r.eq||[]).length?`<h4 class="mt">Equipamentos e utensílios</h4><div class="kz-eq">${uniq(r.eq.map(kzCap)).map(e=>`<span>${esc(e)}</span>`).join('')}</div>`:''}</section>
      <section><h4>Modo de preparo <small>marque cada passo enquanto faz</small></h4>
        ${r.mp.map(p=>`${p.t?`<div class="kz-proc">${esc(p.t)}</div>`:''}<ol class="kz-ps">${p.p.map((s,i)=>`<li style="--i:${i}"><label><input type="checkbox"><span class="kz-n">${i+1}</span><span>${esc(kzCap(s))}</span></label></li>`).join('')}</ol>`).join('')}</section>
    </div>`;
}

/* ---------- quiz: perguntas montadas a partir das próprias fichas, guias e receitas ---------- */
const kzSh=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function kzGerarQuiz(){
  const D=KZ.d, Q=[], I=D.itens;
  // 1) ingredientes da ficha
  const pr=D.fichas.filter(f=>f.t==='a'&&f.k!=='extras'&&f.ins.length>=3);
  const salg=new Set(['fried','bowls','noodles','sandos','bao','porcoes']);
  const nomesIns=uniq(D.fichas.filter(f=>salg.has(f.k)).flatMap(f=>f.ins.map(([c])=>(I[c]||{}).n)).filter(Boolean));
  const proprio=(n,f)=>{const a=kzNorm(n),b=kzNorm(f.n);return a===b||b.includes(a)||a.includes(b)};
  kzSh(pr.filter(f=>salg.has(f.k))).slice(0,4).forEach(f=>{const tem=new Set(f.ins.map(([c])=>(I[c]||{}).n).filter(Boolean));
    const caract=[...tem].filter(n=>!proprio(n,f)&&!/^(arroz|gergelim|cebolinha|óleo|sal |sal$|água|molho de soja|shoyu)/i.test(n)), certo=kzSh(caract)[0];
    const err=kzSh(nomesIns.filter(n=>!tem.has(n)&&!proprio(n,f))).slice(0,3); if(!certo||err.length<3) return;
    Q.push({q:`Qual destes ingredientes vai no ${f.n}?`,ops:kzSh([certo,...err]),c:certo,x:`A ficha do ${f.n} leva: ${[...tem].join(', ')}.`,foto:f.foto})});
  // 2) montagem
  const el=g=>uniq(g.mo.flatMap(m=>String(m).split('+')).map(s=>kzCap(s.replace(/\(.*?\)/g,'').replace(/>/g,''))).filter(s=>s.length>2&&!/embrulh|cortar|caixa|lacre|papel|complementar|bowl kraft|sobre o|a parte|à parte/i.test(s)));
  const GO=D.guias.filter(g=>!g.rascunho); // guia provisório não entra no quiz
  const todosEl={}; GO.forEach(g=>el(g).forEach(e=>todosEl[e]=(todosEl[e]||0)+1));
  kzSh(GO.filter(g=>g.mo.length>=3)).slice(0,3).forEach(g=>{const E=el(g), raros=E.filter(e=>todosEl[e]<=3), certo=kzSh(raros.length?raros:E)[0];
    const err=kzSh(Object.keys(todosEl).filter(e=>!E.includes(e)&&todosEl[e]<=4)).slice(0,3); if(!certo||err.length<3) return;
    Q.push({q:`Na montagem do ${g.t}, qual destes itens entra?`,ops:kzSh([certo,...err]),c:certo,x:`Montagem do ${g.t}: ${g.mo.map(kzCap).join(' → ')}.`,foto:g.foto})});
  // 3) caixa dos sandos
  const sd=GO.filter(g=>g.mo.some(m=>/CAIXA (VERMELHA|AMARELA|VERDE)/.test(m)));
  if(sd.length){const g=kzSh(sd)[0], cor=kzCap(g.mo.join(' ').match(/CAIXA (VERMELHA|AMARELA|VERDE)/)[0]);
    Q.push({q:`Em qual caixa vai o ${g.t}?`,ops:kzSh(['Caixa vermelha','Caixa amarela','Caixa verde','Caixinha de fritura']),c:cor,x:`O ${g.t} é embrulhado e vai na ${cor.toLowerCase()}.`,foto:g.foto})}
  // 4) validade e rendimento das receitas
  const recs=D.receitas.filter(r=>r.info&&r.info.validade), vals=uniq(recs.map(r=>kzCap(r.info.validade)).concat(['5 dias','24 horas','7 dias','Diário']));
  kzSh(recs).slice(0,2).forEach(r=>{const c=kzCap(r.info.validade);Q.push({q:`Qual é a validade de ${r.n}?`,ops:kzSh([c,...kzSh(vals.filter(v=>v!==c)).slice(0,3)]),c,x:`${r.n}: validade de ${r.info.validade}${r.info.armazenagem?', armazenar em '+r.info.armazenagem.toLowerCase():''}.`})});
  const rr=kzSh(D.receitas.filter(r=>r.info&&r.info.rendimento));
  if(rr.length>3){const r=rr[0],c=kzCap(r.info.rendimento);Q.push({q:`Quanto rende uma receita de ${r.n}?`,ops:kzSh([c,...uniq(rr.slice(1).map(x=>kzCap(x.info.rendimento)).filter(v=>v!==c)).slice(0,3)]),c,x:`Uma receita de ${r.n} rende ${r.info.rendimento}.`})}
  // 5) tempos e cortes, tirados do passo a passo dos guias e do livro de receitas
  const passos=[...GO.map(g=>({n:g.t,ps:g.ex||[],foto:g.foto})),...D.receitas.map(r=>({n:r.n,ps:(r.mp||[]).flatMap(p=>p.p||[])}))];
  const RX={tempo:/(\d+:\d{2}\s*(?:min(?:utos)?)?|\d+\s*minutos)/i, corte:/(\d+(?:[.,]\d+)?\s*(?:x\s*\d+(?:[.,]\d+)?\s*)?(?:mm|cm))(?![a-z])/i};
  const nv=v=>v.toLowerCase().replace(/\s+/g,' ').replace(/(\d)\s*(mm|cm)/,'$1 $2').trim();
  const ach={tempo:[],corte:[]};
  passos.forEach(o=>o.ps.forEach(st=>Object.entries(RX).forEach(([k,re])=>{const m=String(st).match(re); if(m&&!(k==='corte'&&/profundidade|recipiente|gn /i.test(st))) ach[k].push({n:o.n,s:String(st),v:m[1],foto:o.foto})})));
  Object.values(ach).forEach(L=>{const vals=uniq(L.map(x=>nv(x.v))); kzSh(L).slice(0,2).forEach(x=>{const c=nv(x.v), err=kzSh(vals.filter(v=>v!==c)).slice(0,3); if(err.length<3) return;
    Q.push({q:`${x.n}: qual é o padrão neste passo? "${kzCap(x.s.replace(x.v,'____'))}"`,ops:kzSh([c,...err]),c,x:`O padrão é: ${kzCap(x.s)}.`,foto:x.foto})})});
  return kzSh(Q).slice(0,10);
}
function kzQuiz(el){
  if(!KZ.quiz) KZ.quiz={qs:kzGerarQuiz(),i:0,ok:0,resp:null};
  const Z=KZ.quiz, M=KZ_MOD[3];
  const topo=`<div class="kz-mh"><button class="btn sm" id="kzVolta">‹ Módulos</button><div class="kz-mht"><span class="kz-mn"><svg viewBox="0 0 24 24">${M.ic}</svg>Quiz da cozinha</span></div></div>`;
  if(Z.i>=Z.qs.length){
    const p=Z.qs.length?Z.ok/Z.qs.length:0, melhor=KZ.feitos.quiz&&KZ.feitos.quiz.nota||0;
    el.innerHTML=topo+`<div class="card kz-fim ${p>=.8?'ok':''}">${p>=.8?'<div class="kz-conf-fx">'+Array.from({length:28},(_,i)=>`<i style="--i:${i};--x:${Math.round(Math.random()*200-100)};--r:${Math.round(Math.random()*720)}"></i>`).join('')+'</div>':''}
      ${kzAnel(p,150,Z.ok+' de '+Z.qs.length)}<h2>${p>=.8?'Aprovado! Mandou bem.':p>=.5?'Quase lá':'Vale revisar os guias'}</h2>
      <p class="muted">${p>=.8?'Você domina os padrões da casa.':'Reveja as lições dos módulos e tente de novo: as perguntas mudam a cada rodada.'}${melhor>Math.round(p*100)?` Sua melhor nota continua ${nf0.format(melhor)}%.`:''}</p>
      <div class="kz-hb"><button class="btn pri" id="kzDeNovo">Fazer outra rodada</button><button class="btn" id="kzMods">Voltar aos módulos</button></div></div>${kzRodape()}`;
    el.querySelector('#kzVolta').onclick=el.querySelector('#kzMods').onclick=()=>{KZ.mod=null;KZ.quiz=null;renderTreino()};
    el.querySelector('#kzDeNovo').onclick=()=>{KZ.quiz=null;kzQuiz(el)};
    kzAnimarAneis(el);
    if(!Z.salvo){Z.salvo=true;const nota=Math.round(p*100);if(nota>melhor||!KZ.feitos.quiz)kzMarcar('quiz',true,Math.max(nota,melhor))}
    return;
  }
  const q=Z.qs[Z.i];
  el.innerHTML=topo+`<div class="card kz-q">
    <div class="kz-qp">${Z.qs.map((_,i)=>`<i class="${i<Z.i?'f':i===Z.i?'on':''}"></i>`).join('')}<span>${Z.i+1}/${Z.qs.length}</span></div>
    <div class="kz-qb">${q.foto?kzFoto(q.foto,'kz-qimg'):''}<div><h2>${esc(q.q)}</h2>
      <div class="kz-ops">${q.ops.map((o,i)=>`<button data-o="${i}" style="--i:${i}"><span>${'ABCD'[i]}</span>${esc(o)}</button>`).join('')}</div>
      <div class="kz-qx hidden" id="kzQx"></div></div></div></div>${kzRodape()}`;
  el.querySelector('#kzVolta').onclick=()=>{KZ.mod=null;KZ.quiz=null;renderTreino()};
  el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{
    if(Z.resp!=null) return; const o=q.ops[+b.dataset.o], certo=o===q.c; Z.resp=o; if(certo) Z.ok++;
    el.querySelectorAll('[data-o]').forEach(x=>{const v=q.ops[+x.dataset.o];x.disabled=true;if(v===q.c)x.classList.add('certo');else if(x===b)x.classList.add('errado')});
    const x=$('#kzQx'); x.className='kz-qx '+(certo?'ok':'bad'); x.innerHTML=`<b>${certo?'Isso mesmo!':'Não foi dessa vez.'}</b> ${esc(q.x)}<div><button class="btn pri sm" id="kzQn">${Z.i===Z.qs.length-1?'Ver resultado':'Próxima pergunta ›'}</button></div>`;
    x.querySelector('#kzQn').onclick=()=>{Z.i++;Z.resp=null;kzQuiz(el)};
  });
}
