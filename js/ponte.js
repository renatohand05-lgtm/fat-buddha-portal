/* =========================================================
   PONTE DE IMPORTAÇÃO — recebe dados lidos no Colibri Cloud ou no Portal do Parceiro iFood
   O coletor roda na aba do Colibri/iFood (sessão do usuário) e abre o portal com #ponte.
   Esta aba avisa que está pronta, recebe o pacote e grava com a sessão de gestor.
   ========================================================= */
(function(){
  const ORIGENS=['https://grupofatbuddha.colibricloud.com','https://portal.ifood.com.br'];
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
    if(fonte==='cardapio'){const {data,error}=await sb.rpc('cardapio_importar',{p}); if(error) throw new Error(error.message); return data}
    if(fonte==='delivery_upd'){const {data,error}=await sb.rpc('delivery_atualizar',{p}); if(error) throw new Error(error.message); return data}
    throw new Error('fonte desconhecida');
  }
  window.addEventListener('message',async e=>{
    if(!ORIGENS.includes(e.origin)||!e.data||e.data.tipo!=='fb-importar') return;
    try{
      const g=(await sb.rpc('gestor')).data;
      if(g!==true) throw new Error('seu usuário não pode importar dados (só administração e diretoria)');
      const r=await grava(e.data.fonte,e.data.p);
      avisa({tipo:'fb-resultado',ok:true,r},e.origin);
      if(typeof toast==='function') toast(e.data.fonte==='colibri'?`Colibri atualizado até ${r.ate}`:e.data.fonte==='ifood_vendas'?`Histórico do iFood: ${r.dias} dias gravados`:e.data.fonte==='financeiro'?`Campanhas e financeiro atualizados (${r.meses_financeiro} meses)`:e.data.fonte==='cardapio'?`Cardápio atualizado (${r.lojas} loja${r.lojas>1?'s':''})`:e.data.fonte==='delivery_upd'?`Gestão de Delivery atualizada até ${r.data_ate}`:'iFood atualizado');
    }catch(err){ avisa({tipo:'fb-resultado',ok:false,erro:String(err.message||err)},e.origin); if(typeof toast==='function') toast('Falha ao importar: '+(err.message||err)) }
  });
  logado().then(ok=>avisa(ok?{tipo:'fb-pronto'}:{tipo:'fb-resultado',ok:false,erro:'faça login no portal nesta aba'}));
})();
