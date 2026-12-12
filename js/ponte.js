/* =========================================================
   PONTE DE IMPORTAÇÃO — recebe dados lidos no Colibri Cloud ou no Portal do Parceiro iFood
   O coletor roda na aba do Colibri/iFood (sessão do usuário) e abre o portal com #ponte.
   Esta aba avisa que está pronta, recebe o pacote e grava com a sessão de gestor.
   ========================================================= */
(function(){
  const ORIGENS=['https://grupofatbuddha.colibricloud.com','https://portal.ifood.com.br','https://conta.saipos.com'];
  // envio sem window.opener (o Colibri isola as abas que abre): o pacote vem compactado no endereço,
  // #ponte-pacote=<gzip base64url>. Só grava depois que um usuário de gestão confirma na tela.
  const HP='#ponte-pacote=';
  if(location.hash.startsWith(HP)){
    const raw=location.hash.slice(HP.length); history.replaceState(null,'',location.pathname+location.search);
    (async()=>{
      const b64=raw.replace(/-/g,'+').replace(/_/g,'/'), bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
      const txt=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      const pk=JSON.parse(txt);
      if(!['colibri','ifood_vendas','everloja','central','relatorio'].includes(pk.fonte)) throw new Error('fonte não aceita');
      for(let i=0;i<60&&!document.body;i++) await espera(200);
      const it=(pk.p&&(pk.p.itens||(pk.p.blocos&&pk.p.blocos.length?pk.p.blocos.map(b=>({l:b.l,d:b.mes})):(pk.p.abas||[]).map(x=>({l:x.l,d:x.data})))))||[], lojas=[...new Set(it.map(x=>x.l))], dias=[...new Set(it.map(x=>x.d))].sort();
      const box=document.createElement('div'); box.id='fbPonteBox';
      box.style.cssText='position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#1d1412;color:#f6e9dd;border:1px solid #e5303f;border-radius:14px;padding:18px 22px;font:500 14px system-ui;box-shadow:0 10px 40px rgba(0,0,0,.5);max-width:520px';
      box.innerHTML=`<b style="font-size:16px">Importar dados do ${pk.fonte==='colibri'?'Colibri':pk.fonte==='everloja'?'EverLoja':pk.fonte==='central'?'Requerimento das lojas (cozinha central)':pk.fonte==='relatorio'?'relatório semanal de operações':'iFood'}</b><div style="margin:8px 0 14px;opacity:.85">${it.length} blocos · ${lojas.length} loja(s) · ${dias.length?dias[0].split('-').reverse().join('/')+(dias.length>1?' a '+dias.at(-1).split('-').reverse().join('/'):''):''}</div>
        <button id="fbPonteOk" style="background:#e5303f;color:#fff;border:0;border-radius:9px;padding:10px 18px;font:600 15px system-ui;cursor:pointer">Gravar no portal</button>
        <button id="fbPonteNo" style="background:transparent;color:#f6e9dd;border:1px solid #6e4c43;border-radius:9px;padding:10px 16px;font:500 14px system-ui;margin-left:8px;cursor:pointer">Cancelar</button><div id="fbPonteMsg" style="margin-top:10px"></div>`;
      document.body.appendChild(box);
      const msg=t=>{document.getElementById('fbPonteMsg').textContent=t};
      document.getElementById('fbPonteNo').onclick=()=>box.remove();
      document.getElementById('fbPonteOk').onclick=async()=>{
        const bt=document.getElementById('fbPonteOk'); bt.disabled=true; msg('Gravando…');
        try{ if(!await logado()) throw new Error('faça login no portal nesta aba');
          const g=(await sb.rpc('gestor')).data; if(g!==true) throw new Error('seu usuário não pode importar dados (só administração e diretoria)');
          const r=await grava(pk.fonte,pk.p); try{new BroadcastChannel('fb-portal').postMessage({tipo:'dados',fonte:pk.fonte})}catch(_){} msg('Gravado ✓ '+(r.ate?'até '+r.ate.split('-').reverse().join('/'):'')); document.title='Gravado ✓ · Fat Buddha';
          if(typeof CACHE!=='undefined'){try{CACHE={}}catch(_){}} if(typeof liveAtualizar==='function') liveAtualizar();
          setTimeout(()=>box.remove(),6000);
        }catch(err){ msg('Erro: '+(err.message||err)); bt.disabled=false; document.title='Erro na importação · Fat Buddha' }
      };
    })().catch(err=>{console.warn('ponte-pacote',err)});
    return;
  }
  if(!window.opener) return;
  const avisa=(msg,orig)=>{(orig?[orig]:ORIGENS).forEach(o=>{try{window.opener.postMessage(msg,o)}catch(_){}})};
  const espera=ms=>new Promise(r=>setTimeout(r,ms));
  async function logado(){for(let i=0;i<90;i++){try{const s=await sb.auth.getSession(); if(s.data&&s.data.session) return true}catch(_){} await espera(1000)} return false}
  async function grava(fonte,p){
    if(fonte==='colibri'){
      const it=(p&&p.itens)||[], tot={itens:0,vendas_diarias:0,hora_mes:0,itens_vendidos:0};
      for(let i=0;i<it.length;i+=300){
        const {data,error}=await sb.rpc('colibri_importar',{p:{itens:it.slice(i,i+300)}});
        if(error) throw new Error(error.message);
        Object.keys(tot).forEach(k=>tot[k]+=(data&&data[k])||0);
        if(typeof toast==='function') toast(`Colibri: ${Math.min(i+300,it.length)} de ${it.length} blocos gravados`);
      }
      return Object.assign(tot,{de:p.de,ate:p.ate});
    }
    if(fonte==='ifood_vendas'){
      const it=(p&&p.itens)||[]; let n=0;
      for(let i=0;i<it.length;i+=800){const {data,error}=await sb.rpc('ifood_vendas_importar',{p:{itens:it.slice(i,i+800)}}); if(error) throw new Error(error.message); n+=(data&&data.dias)||0}
      return {dias:n,de:p.de,ate:p.ate};
    }
    if(fonte==='ifood'){const {data,error}=await sb.rpc('delivery_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='financeiro'){const {data,error}=await sb.rpc('financeiro_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='central'){const {data,error}=await sb.rpc('central_envios_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='everloja'){let out={};
      if((p.blocos&&p.blocos.length)||(p.perdas&&p.perdas.length)||(p.estoque&&p.estoque.length)){const {data,error}=await sb.rpc('everloja_importar',{p}); if(error) throw new Error(error.message); out=data||{}}
      if(p.contagens&&p.contagens.length){const {data,error}=await sb.rpc('everloja_contagens_importar',{p:{contagens:p.contagens}}); if(error) throw new Error(error.message); out={...out,...(data||{})}}
      if(p.perdas_docs&&p.perdas_docs.length){let n=0; for(let i=0;i<p.perdas_docs.length;i+=150){const {data,error}=await sb.rpc('everloja_perdas_itens_importar',{p:{docs:p.perdas_docs.slice(i,i+150)}}); if(error) throw new Error(error.message); n+=(data&&data.itens)||0} out={...out,itens_perdas:n}}
      return out}
    if(fonte==='cardapio'){const {data,error}=await sb.rpc('cardapio_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='delivery_upd'){const lg=p.logistica, dd=p.diario; delete p.logistica; delete p.diario; const {data,error}=await sb.rpc('delivery_atualizar',{p}); if(error) throw new Error(error.message);
      let out={...(data||{})};
      if(dd){const r3=await sb.rpc('ifood_diario_completar',{p:dd}); if(r3.error) throw new Error(r3.error.message); out.diario=r3.data}
      if(lg){const r2=await sb.rpc('ifood_logistica_importar',{p:lg}); if(r2.error) throw new Error(r2.error.message); out.logistica=r2.data} return out}
    if(fonte==='ifood_dia'){const {data,error}=await sb.rpc('ifood_diario_completar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='relatorio'){const {data,error}=await sb.rpc('importar_relatorio',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='ifood_canc'){const {data,error}=await sb.rpc('ifood_cancelamentos_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='ifood_super'){const {data,error}=await sb.rpc('ifood_super_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='ifood_log'){const {data,error}=await sb.rpc('ifood_logistica_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='saipos'){const ds=p.dias||[], pr=p.prod||[]; let nd=0, np=0;
      for(let i=0;i<ds.length;i+=600){const {data,error}=await sb.rpc('saipos_importar',{p:{dias:ds.slice(i,i+600)}}); if(error) throw new Error(error.message); nd+=(data&&data.dias)||0; if(typeof toast==='function') toast(`Saipos: ${Math.min(i+600,ds.length)} de ${ds.length} blocos`)}
      for(let i=0;i<pr.length;i+=6){const {data,error}=await sb.rpc('saipos_importar',{p:{prod:pr.slice(i,i+6)}}); if(error) throw new Error(error.message); np+=(data&&data.produtos)||0}
      return {dias:nd,produtos:np,de:p.de,ate:p.ate}}
    throw new Error('fonte desconhecida');
  }
  window.addEventListener('message',async e=>{
    if(!ORIGENS.includes(e.origin)||!e.data||e.data.tipo!=='fb-importar') return;
    try{
      const g=(await sb.rpc('gestor')).data;
      if(g!==true) throw new Error('seu usuário não pode importar dados (só administração e diretoria)');
      const r=await grava(e.data.fonte,e.data.p);
      try{new BroadcastChannel('fb-portal').postMessage({tipo:'dados',fonte:e.data.fonte})}catch(_){}
      avisa({tipo:'fb-resultado',ok:true,r},e.origin);
      if(typeof toast==='function') toast(e.data.fonte==='colibri'?`Colibri atualizado até ${r.ate}`:e.data.fonte==='ifood_vendas'?`Histórico do iFood: ${r.dias} dias gravados`:e.data.fonte==='financeiro'?`Campanhas e financeiro atualizados (${r.meses_financeiro} meses)`:e.data.fonte==='cardapio'?`Cardápio atualizado (${r.lojas} loja${r.lojas>1?'s':''})`:e.data.fonte==='delivery_upd'?`Gestão de Delivery atualizada até ${r.data_ate}`:'iFood atualizado');
    }catch(err){ avisa({tipo:'fb-resultado',ok:false,erro:String(err.message||err)},e.origin); if(typeof toast==='function') toast('Falha ao importar: '+(err.message||err)) }
  });
  logado().then(ok=>avisa(ok?{tipo:'fb-pronto'}:{tipo:'fb-resultado',ok:false,erro:'faça login no portal nesta aba'}));
})();
