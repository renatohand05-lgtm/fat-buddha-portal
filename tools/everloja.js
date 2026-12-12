/* Coletor do EverLoja → Portal Fat Buddha (só leitura)
   Roda na aba www.everloja.net.br, com a sessão do usuário. Lê as telas de consulta como uma pessoa:
   escolhe a empresa e o período nos filtros, clica em Consultar e lê a tabela (rolando, porque ela só desenha o que aparece).
   Nunca usa "Novo", "Gerar", "Salvar", lançamentos ou exclusões.
   Uso:  await FBEver.coletar(['Mês Anterior','Mês Atual'])   → compras por item, notas recebidas e perdas das 5 lojas
         await FBEver.estoque()                               → saldo de estoque atual das 5 lojas (Suprimentos)
         await FBEver.perdasItens(['Mês Atual'])              → itens de cada perda (selecionar a perda mostra os itens embaixo; só leitura)
         FBEver.botao()                                       → "Enviar ao Portal Fat Buddha" (o portal pede "Gravar no portal") */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const LOJAS=[['FAT BROOKLIN','brooklyn'],['FAT VILA MARIANA','vilamariana'],['FAT PERDIZES','perdizes'],['FAT TATUAPE','tatuape'],['FAT BUTANTA','butanta']];
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const num=s=>{if(s==null)return null;s=String(s).replace(/[R$\s]/g,'');if(!s)return null;return +s.replace(/\./g,'').replace(',','.')};
const iso=s=>{const m=String(s||'').match(/(\d{2})\/(\d{2})\/(\d{4})/);return m?m[3]+'-'+m[2]+'-'+m[1]:null};
const p2=x=>String(x).padStart(2,'0');
const mesDe=per=>{const d=new Date(Date.now()-3*3600e3);if(/Anterior/.test(per))d.setUTCMonth(d.getUTCMonth()-1,1);return d.getUTCFullYear()+'-'+p2(d.getUTCMonth()+1)};
const F=window.FBEver=window.FBEver||{dados:{blocos:{},perdas:[],estoque:[]},estado:'parado',log:[]};
try{const s=JSON.parse(localStorage.getItem('fbever')||'null');if(s&&s.blocos)F.dados=s}catch(e){}
const salva=()=>{try{localStorage.setItem('fbever',JSON.stringify(F.dados))}catch(e){}};
F.limpar=()=>{F.dados={blocos:{},perdas:[],estoque:[]};salva();return 'ok'};

// ---------- tela ----------
const vis=t=>[...document.querySelectorAll('button,a,span,div,p')].filter(e=>e.children.length===0&&(e.innerText||'').trim()===t).find(e=>{const r=e.getBoundingClientRect();return r.left<240&&r.width>0});
async function abreMenu(){ if(!vis('Início')){const h=document.querySelector('header button, button[aria-label*=menu i]');if(h){h.click();await sl(800)}} }
F.menu=async(grupo,nome)=>{await abreMenu(); let it=vis(nome); if(!it&&grupo){const g=vis(grupo); if(g){(g.closest('button,a')||g).click(); await sl(900); it=vis(nome)}} if(!it) throw new Error('menu '+nome+' não encontrado'); (it.closest('button,a')||it).click(); await sl(3500)};
const main=()=>document.querySelector('main')||document.body;
const visivel=el=>{if(!el||el.getBoundingClientRect().width===0)return false;let p=el;while(p&&p!==document.body){const cs=getComputedStyle(p);if(cs.display==='none'||cs.visibility==='hidden')return false;p=p.parentElement}return true};
F.campo=rotulo=>[...main().querySelectorAll('input')].filter(visivel).find(i=>{let p=i;for(let k=0;k<7;k++){p=p.parentElement;if(!p)break;const t=(p.innerText||'').replace(/​/g,'').split('\n').map(x=>x.trim()).filter(Boolean);if(t.length&&t.length<=4&&t[0].replace('*','').trim()===rotulo)return true;if(t.length>4)break}return false});
// o filtro (Busca Avançada) recolhe depois de cada consulta: reabre com um clique só e espera
F.abreFiltro=async()=>{if(F.campo('Empresa'))return true; const h=[...main().querySelectorAll('.MuiAccordionSummary-root,[role=button],button')].find(e=>/Busca Avançada/.test(e.innerText||'')&&visivel(e)); if(!h)return false; h.click(); for(let i=0;i<15;i++){await sl(300); if(F.campo('Empresa'))return true} return false};
F.sel=async(rotulo,opcao)=>{let cb=F.campo(rotulo); if(!cb){await F.abreFiltro(); cb=F.campo(rotulo)} if(!cb) throw new Error('campo '+rotulo+' não encontrado'); const btn=[...cb.parentElement.querySelectorAll('button')].pop(); (btn||cb).click(); cb.focus(); await sl(900);
  const op=[...document.querySelectorAll('[role=option]')].find(o=>o.innerText.trim().toUpperCase().includes(opcao.toUpperCase())); if(!op){document.body.click(); throw new Error('opção '+opcao+' não encontrada em '+rotulo)} op.click(); await sl(700); return cb.value};
F.consultar=async()=>{const b=[...main().querySelectorAll('button')].filter(b=>/^(Buscar|Consultar|Pesquisar)$/.test((b.innerText||'').trim())&&visivel(b)).pop(); if(!b) throw new Error('botão Consultar não encontrado'); b.click(); await sl(1500);
  for(let i=0;i<60;i++){const busy=[...main().querySelectorAll('.MuiCircularProgress-root,.MuiLinearProgress-root,.MuiDataGrid-overlay [role=progressbar]')].some(visivel); if(!busy) break; await sl(1000)} await sl(1000)};
// a tabela só desenha as linhas visíveis: rola meia tela por vez, espera desenhar e repete até ler todas
F.grid=async()=>{const g=[...main().querySelectorAll('.MuiDataGrid-root')].find(visivel); if(!g) return {linhas:[],esperado:0}; const sc=g.querySelector('.MuiDataGrid-virtualScroller');
  const rc=+(g.querySelector('[role=grid]')||{getAttribute:()=>0}).getAttribute('aria-rowcount')||0, esperado=rc?rc-1:null; const out=new Map();
  const le=()=>g.querySelectorAll('.MuiDataGrid-row[data-id]').forEach(r=>{const id=r.getAttribute('data-id')+'#'+r.getAttribute('data-rowindex'); if(out.has(id))return; const o={}; r.querySelectorAll('[data-field]').forEach(c=>{const f=c.getAttribute('data-field'); if(f&&!/__check__|actions/.test(f)) o[f]=c.innerText.trim()}); if(Object.values(o).some(v=>v)) out.set(id,o)});
  for(let pass=0;pass<3&&(esperado==null||out.size<esperado);pass++){ sc.scrollTop=0; await sl(500);
    for(let k=0;k<2000;k++){ le(); if(sc.scrollTop+sc.clientHeight>=sc.scrollHeight-2){await sl(400); le(); break} sc.scrollTop+=Math.max(120,Math.floor(sc.clientHeight/2)); await sl(250)} }
  return {linhas:[...out.values()], esperado}};
// ---------- leituras ----------
async function filtros(emp,per){ await F.sel('Empresa',emp); if(per&&F.campo('Período')) await F.sel('Período',per); }
F.compras=async(emp,per)=>{await F.menu('Consultas','Compras Por Item'); await filtros(emp,per); await F.consultar(); const g=await F.grid();
  return {...g, linhas:g.linhas.map(o=>({cd_item:o.cd_item,ds_item:o.ds_item,embalagem:o.ds_embalagem,um:o.sg_unidademedida,qtd:num(o.qt_item),qt_emb:num(o.qt_embalagem),v_unit:num(o.vl_unitario),v_total:num(o.vl_total),fornecedor:o.fantasia_fornecedor,nota:o.nr_nota,serie:o.cd_serie_fiscal,familia:o.ds_familia,grande_grupo:o.ds_grandegrupo,grupo:o.ds_grupo,subgrupo:o.ds_subgrupo}))}};
F.notas=async(emp,per)=>{await F.menu('Consultas','DANFEs Recebidas'); await filtros(emp,per); await F.consultar(); const g=await F.grid();
  const pick=(o,re)=>{const k=Object.keys(o).find(k=>re.test(k));return k?o[k]:null};
  return {...g, campos:g.linhas[0]?Object.keys(g.linhas[0]):[], linhas:g.linhas.map(o=>({numero:pick(o,/^nr_|numero|nota/i),serie:pick(o,/serie/i)||'',fornecedor:pick(o,/fantasia/i)||'',razao:pick(o,/razao/i),data:iso(pick(o,/^dt_|data|emissao/i)),valor:num(pick(o,/vl_total|valor/i))}))}};
F.perdas=async(emp,per)=>{await F.menu('Consultas','Perdas'); await filtros(emp,per); await F.consultar(); const g=await F.grid(); const pick=(o,re)=>{const k=Object.keys(o).find(k=>re.test(k));return k?o[k]:null};
  return {...g, campos:g.linhas[0]?Object.keys(g.linhas[0]):[], linhas:g.linhas.map(o=>({numero:pick(o,/perda/i),data:iso(pick(o,/^dt_|data/i)),movimento:pick(o,/movimento$|nr_mov/i),tipo:pick(o,/tipo/i),obs:pick(o,/obs/i),deposito:pick(o,/deposito/i)}))}};

F.coletar=async(periodos=['Mês Anterior','Mês Atual'],lojas=LOJAS)=>{F.estado='coletando'; F.log=[];
  for(const [emp,l] of lojas){ for(const per of periodos){ const mes=mesDe(per), k=l+'|'+mes;
      try{ F.estado='notas '+l+' '+mes; const n=await F.notas(emp,per);
        F.estado='compras '+l+' '+mes; const c=await F.compras(emp,per);
        F.dados.blocos[k]={l,mes,notas:n.linhas,compras:c.linhas}; salva();
        F.log.push(`${l} ${mes}: ${c.linhas.length}/${c.esperado} itens · ${n.linhas.length}/${n.esperado} notas · R$ ${Math.round(c.linhas.reduce((s,x)=>s+(x.v_total||0),0))}`);
      }catch(e){F.log.push(`${l} ${mes}: erro ${e.message}`)} }
    try{ F.estado='perdas '+l; for(const per of periodos){ const p=await F.perdas(emp,per); p.linhas.forEach(x=>{x.l=l; if(x.numero) F.dados.perdas=F.dados.perdas.filter(y=>!(y.l===l&&y.numero===x.numero)).concat([x])}); } salva();
    }catch(e){F.log.push(`${l} perdas: erro ${e.message}`)} }
  F.estado='pronto'; return F.log};
F.estoque=async(lojas=LOJAS)=>{const hoje=new Date(Date.now()-3*3600e3).toISOString().slice(0,10);
  for(const [emp,l] of lojas){ try{ F.estado='estoque '+l; await F.menu(null,'Suprimentos'); await F.sel('Empresa',emp); await sl(800); await F.consultar(); const g=await F.grid();
      const L=g.linhas.map(o=>{const v=Object.values(o);const pick=re=>{const k=Object.keys(o).find(k=>re.test(k));return k?o[k]:null};return {l,data:hoje,cd_item:pick(/^cd_item|^item/i)||v[0],ds_item:pick(/^ds_item|descri/i)||v[1],um:pick(/unidade|^um$|sg_/i),qtd:num(pick(/qt_saldo|q.*saldo/i)),valor:num(pick(/vl_saldo|v.*saldo/i))}}).filter(x=>x.cd_item);
      F.dados.estoque=F.dados.estoque.filter(x=>!(x.l===l&&x.data===hoje)).concat(L); salva(); F.log.push(`${l} estoque: ${L.length}/${g.esperado} itens`);
    }catch(e){F.log.push(`${l} estoque: erro ${e.message}`)} }
  F.estado='pronto'; return F.log};

// itens de cada perda: em Consultas › Perdas, selecionar a linha mostra a tabela "Itens" (descrição com código e quantidade aplicada)
F.docs=F.docs||{};
F.perdasItensLoja=async(emp,l,per)=>{
  await F.menu('Consultas','Perdas'); await filtros(emp,per); await F.consultar();
  const g=[...main().querySelectorAll('.MuiDataGrid-root')].find(visivel); if(!g) return l+': sem grade';
  const sc=g.querySelector('.MuiDataGrid-virtualScroller'); const rc=+(g.querySelector('[role=grid]')||{getAttribute:()=>0}).getAttribute('aria-rowcount')||0, esperado=rc?rc-1:null;
  const feitos=new Set(); sc.scrollTop=0; await sl(600);
  for(let guarda=0;guarda<600;guarda++){
    const rows=[...g.querySelectorAll('.MuiDataGrid-row[data-id]')].filter(r=>!feitos.has(r.getAttribute('data-id')));
    if(!rows.length){ if(sc.scrollTop+sc.clientHeight>=sc.scrollHeight-2) break; sc.scrollTop+=Math.max(120,Math.floor(sc.clientHeight/2)); await sl(500); continue }
    const r=rows[0]; feitos.add(r.getAttribute('data-id'));
    const v=[...r.querySelectorAll('[data-field]')].map(x=>x.innerText.trim()); const cell=r.querySelector('[data-field]');
    r.scrollIntoView({block:'nearest'}); ['mousedown','mouseup','click'].forEach(t=>cell.dispatchEvent(new MouseEvent(t,{bubbles:true}))); await sl(1700);
    const tb=[...document.querySelectorAll('table.MuiTable-root')].find(visivel);
    const itens=tb?[...tb.querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>td.innerText.trim()).filter(x=>x!=='')).filter(a=>a.length>=2).map(a=>[a[0],String(num(a[1]))]):[];
    F.docs[l+'|'+v[0]]={l,numero:v[0],data:iso(v[1]),movimento:v[2],tipo:v[3],obs:v[4],deposito:v[5],itens};
  }
  return `${l}: ${feitos.size}/${esperado} perdas com itens lidos`;
};
F.perdasItens=async(periodos=['Mês Atual'],lojas=LOJAS)=>{F.estado='itens das perdas'; for(const [emp,l] of lojas) for(const per of periodos){ try{F.log.push(await F.perdasItensLoja(emp,l,per))}catch(e){F.log.push(`${l} itens das perdas: erro ${e.message}`)} } F.estado='pronto'; return F.log};

// contagens lançadas no EverLoja (Lançamentos › Contagem): F.cdet = {'loja|nr': {loja,nr,data:'dd/mm/aaaa',nome,itens:[[cd,ds,um,qtd_convertido,qtd_contada]]}}
const isoBR=s=>{const m=String(s||'').match(/(\d{2})\/(\d{2})\/(\d{4})/);return m?m[3]+'-'+m[2]+'-'+m[1]:null};
F.pacote=(so)=>({fonte:'everloja',p:{blocos:so==='contagens'?[]:Object.values(F.dados.blocos),perdas:so==='contagens'?[]:F.dados.perdas,estoque:so==='contagens'?[]:F.dados.estoque, perdas_docs:so==='contagens'?[]:Object.values(F.docs||{}),
  contagens:Object.values(F.cdet||{}).map(c=>({l:c.loja,nr:c.nr,data:isoBR(c.data),nome:c.nome,itens:c.itens.map(i=>[i[0],i[1],i[2],num(i[3])])}))}});
// envio: o pacote vai compactado no endereço da aba do portal, que pede a confirmação ("Gravar no portal")
F.botao=function(){
  let b=document.getElementById('fbEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;top:90px;right:28px;z-index:2147483647;padding:16px 22px;background:#e5303f;color:#fff;font:600 16px system-ui;border:0;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer';
  b.onclick=async()=>{
    const gz=new Uint8Array(await new Response(new Blob([JSON.stringify(F.pacote(F.enviarSo))]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let s='';for(let i=0;i<gz.length;i+=8192)s+=String.fromCharCode.apply(null,gz.subarray(i,i+8192));
    const enc=btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    if(enc.length>1800000){b.textContent='Pacote grande demais: envie menos meses por vez';return}
    window.open(PORTAL+'/?t='+Date.now()+'#ponte-pacote='+enc,'_blank');
    F.estado='aberto no portal: confirmar em "Gravar no portal"'; b.textContent='Confirme na aba do portal'; setTimeout(()=>b.remove(),8000);
  };
  document.body.appendChild(b); return 'botão pronto';
};
})();
