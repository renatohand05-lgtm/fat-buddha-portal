/* Coletor do Colibri Cloud → Portal Fat Buddha
   Roda dentro da aba do Colibri Cloud (grupofatbuddha.colibricloud.com), com a sessão do usuário.
   Uso:  await FBColibri.coletar('2026-12-01','2026-12-03')  → monta o pacote em FBColibri.pacote
         (até 10 dias também traz o canal por hora: balcão, iFood, 99Food e delivery próprio)
         FBColibri.botao()   → mostra o botão "Enviar ao Portal Fat Buddha" (o envio precisa de um clique)
   O portal recebe o pacote pela aba aberta pelo botão e grava com a sessão de gestor (colibri_importar). */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const B='/consultas/restful/';
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const loja=n=>{n=String(n||'');return /Perdizes/i.test(n)?'perdizes':/Brooklin|Brooklyn/i.test(n)?'brooklyn':/Vila/i.test(n)?'vilamariana':/Tatuap/i.test(n)?'tatuape':/Butant/i.test(n)?'butanta':null};
const p2=x=>String(x).padStart(2,'0');
const iso=v=>{if(v==null)return null; if(Array.isArray(v))return v[0]+'-'+p2(v[1])+'-'+p2(v[2]); if(typeof v==='number'){const d=new Date(v-3*3600e3);return d.toISOString().slice(0,10)}
  const s=String(v); let m=s.match(/(\d{2})\/(\d{2})\/(\d{4})/); if(m)return m[3]+'-'+m[2]+'-'+m[1]; m=s.match(/(\d{4})-(\d{2})-(\d{2})/); return m?m[0]:null};
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const dias=(a,b)=>{const o=[];for(let d=a;d<=b;d=addD(d,1))o.push(d);return o};
const r2=v=>v==null?null:Math.round(v*100)/100;

async function consulta(id,tpl,ini,fim){
  const body={idRelatorio:id,formato:'JSON',dias:null,dtInicio:ini,dtFim:fim,redes:[],lojas:[],grupos:[],materiais:[],tiposRecebimento:[],atendentes:[],intervalosHora:[],ordem:null,top:null,filtrosDesc:[],modosVenda:[],tiposCancelamentos:[],nome:'',ordenacao:null,clientes:null,ticket:null,numVenda:null};
  for(let t=0;t<4;t++){try{
    const r=await fetch(B+'dados/filtrar',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)});
    if(r.status===401||r.status===403||r.redirected) throw Object.assign(new Error('sessão do Colibri expirada'),{fatal:true});
    if(!r.ok) throw new Error('filtrar '+r.status);
    const tk=(await r.json()).token;
    for(let i=0;i<150;i++){
      const g=await (await fetch(B+'gerouconsulta/'+tpl+'?token='+encodeURIComponent(tk),{credentials:'include',headers:{Accept:'application/json'}})).json();
      if(g.erro) throw new Error(g.msg||'erro na consulta');
      if(g.gerouConsulta){ if(!g.possuiDados) return [];
        const u=/GRID$/.test(id)?B+'grid-result/'+tpl:'/consultas/exportar/JSON/'+tpl;
        const o=await (await fetch(u+'?token='+encodeURIComponent(tk),{credentials:'include',headers:{Accept:'application/json'}})).json();
        return o.resultadoConsulta||[] }
      await sl(700) }
    throw new Error('tempo esgotado');
  }catch(e){ if(e.fatal) throw e; FB.log.push(id+' '+ini+': '+e.message+' (tentativa '+(t+1)+')'); await sl(2500*(t+1)) } }
  throw new Error(id+' '+ini+' falhou');
}

const FB=window.FBColibri={log:[],pacote:null,resultado:null,estado:'parado'};
const add=(M,l,d,r,row)=>{if(!l||!d)return; const k=l+'|'+d+'|'+r; (M[k]=M[k]||{l,d,r,x:[]}).x.push(row)};

/* opções: porDia (hora, modo de venda, produtos, atendentes) — padrão true */
FB.coletar=async function(de,ate,op){
  op=Object.assign({porDia:true},op||{}); if(op.canais==null) op.canais=dias(de,ate).length<=10; FB.estado='coletando'; FB.log=[]; const M={}, D={};
  try{
  // consultas por período (trazem a data em cada linha), em blocos de até 31 dias
  for(let a=de;a<=ate;){ let b=addD(a,30); if(b>ate)b=ate;
    FB.estado='período '+a+' a '+b;
    (await consulta('FATURAMENTO_DIARIO_MULTI_LOJA','consultas.faturamento.diaria-multi-loja',a,b)).forEach(x=>{const l=loja(x.numeroENomeLoja),d=iso(x.dataContabilFormatada||x.dataContabil); if(l&&d)D[l+'|'+d]={l,d,r:'dia',x:[r2(x.faturamento),r2(x.servico),r2(x.totalReal),x.pessoas]}});
    (await consulta('FATURAMENTO_POR_MEIO_DE_PAGAMENTO','consultas.faturamento.faturamento-por-meio-de-pagamento',a,b)).forEach(x=>add(M,loja(x.lojaNome),iso(x.dataContabilFormatada||x.dataContabil),'pag',[x.nomeRecebimento,r2(x.valorTotal),r2(x.valorServico)]));
    (await consulta('TURNO_FECHAMENTO','consultas.turnos.turno-fechamento',a,b)).forEach(x=>add(M,loja(x.loja),iso(x.dtAbertura),'turno',[x.turnoId,x.funcionario,x.meioRecebimento,r2(x.vlVenda),r2(x.vlSangria),r2(x.vlSuprimento),r2(x.vlCalculado),r2(x.vlInformado),r2(x.vlDiferenca),Array.isArray(x.dtAbertura)?x.dtAbertura.slice(3,5).map(p2).join(':'):null,Array.isArray(x.dtFechamento)?iso(x.dtFechamento)+' '+x.dtFechamento.slice(3,5).map(p2).join(':'):null]));
    const dsc={}; (await consulta('DESCONTOS_GRID','consultas.faturamento.descontos',a,b)).forEach(x=>{const l=loja(x.loja),d=iso(x.dtDescontoStr||x.dtDesconto); if(!l||!d)return; const k=[l,d,x.modoVenda||'',x.motivo||'',x.descricao||'',x.funcionario||''].join('¦'); const o=dsc[k]||(dsc[k]={l,d,row:[x.modoVenda||null,x.motivo||null,x.descricao||null,x.funcionario||null,0,0]}); o.row[4]++; o.row[5]+=x.valor||0});
    Object.values(dsc).forEach(o=>{o.row[5]=r2(o.row[5]); add(M,o.l,o.d,'desc',o.row)});
    (await consulta('FATURAMENTO_ENTREGAS_GRID','consultas.faturamento.entregas',a,b)).forEach(x=>add(M,loja(x.lojaNome),iso(x.dataContabil),'entrega',[x.entregador,x.qtdEntregas,r2(x.totalTxEntrega),r2(x.totalPedido)]));
    (await consulta('VENDAS_CANCELADAS_DATA_GRID','consultas.vendas.canceladas-data-grid',a,b)).forEach(x=>{const ks=Object.keys(x).filter(k=>x[k]!=null); const dk=ks.find(k=>/^(dt|data)/i.test(k)); add(M,loja(x.loja||x.lojaNome||x.numeroENomeLoja),iso(dk?x[dk]:null),'cancel',ks.map(k=>k+'='+(typeof x[k]==='object'?JSON.stringify(x[k]):x[k])))});
    a=addD(b,1) }
  // consultas sem data na linha: uma por dia
  if(op.porDia) for(const d of dias(de,ate)){
    FB.estado='dia '+d;
    (await consulta('FATURAMENTO_POR_HORA_LOJA','consultas.faturamento.faturamento-por-hora-loja',d,d)).forEach(x=>{if(x.totalRecebido||x.numeroDePessoas)add(M,loja(x.nome),d,'hora',[x.hora,r2(x.totalRecebido),r2(x.servico),r2(x.totalReal),x.numeroDePessoas])});
    (await consulta('FATURAMENTO_POR_MODO_DE_VENDA','consultas.faturamento.faturamento-por-modo-de-venda',d,d)).forEach(x=>add(M,loja(x.lojaNome),d,'modo',[x.nomeModoVenda,r2(x.faturamento),x.pessoas,r2(x.servico),x.atendimentos]));
    (await consulta('VENDA_MATERIAIS_GRUPO_LOJA','consultas.vendas.materiais',d,d)).forEach(x=>{if(x.fatoItemVendaQtd)add(M,loja(x.lojaNome),d,'prod',[x.grupoNome,x.materialCod,x.materialDescri,x.fatoItemVendaQtd,r2(x.fatoItemVendaVlTotal)])});
    (await consulta('VOLUME_DE_VENDAS_POR_ATENDENTE','consultas.vendas.volume-de-vendas-por-atendente',d,d)).forEach(x=>add(M,loja(x.lojaNome),d,'atend',[x.atendente,x.quantidade,r2(x.valorTotal)]));
    if(op.canais){
      // canal por hora: balcão e entrega pelo faturamento real (sem taxa de entrega); dentro da entrega, iFood e 99Food pelo meio de pagamento online; o resto é delivery próprio
      const C={}, k=(l,h)=>{const o=C[l]||(C[l]={}); return o[h]||(o[h]={h,bal:0,ent:0,ifd:0,n99:0,pb:0,pe:0})};
      (await consulta('FATURAMENTO_PIVOT_GRID','consultas.faturamento.faturamento-pivot-grid',d,d)).forEach(x=>{const l=loja(x.lojaNome); if(!l)return; const o=k(l,+x.hora);
        if(String(x.modoVenda)==='2'){o.ent+=+x.valorReal||0; o.pe+=+x.numeroAtendimentos||0} else {o.bal+=+x.valorReal||0; o.pb+=+x.numeroAtendimentos||0}});
      (await consulta('FATURAMENTO_MEIO_PIVOT_GRID','consultas.faturamento.faturamento-meio-pivot',d,d)).forEach(x=>{const l=loja(x.lojaNome); if(!l||String(x.modoVenda)!=='2')return; const o=k(l,+x.hora);
        if(/ifood/i.test(x.meioPagamento)) o.ifd+=+x.valor||0; else if(/99/.test(x.meioPagamento)) o.n99+=+x.valor||0});
      Object.entries(C).forEach(([l,hs])=>Object.values(hs).sort((a,b)=>a.h-b.h).forEach(o=>add(M,l,d,'canal_hora',[o.h,r2(o.bal),r2(o.ifd),r2(o.n99),r2(Math.max(0,o.ent-o.ifd-o.n99)),o.pb,o.pe])));
    }
  }
  const itens=Object.values(D).concat(Object.values(M));
  FB.pacote={fonte:'colibri',de,ate,geradoEm:new Date().toISOString(),itens};
  FB.estado='pronto: '+itens.length+' blocos';
  return {itens:itens.length,lojas:[...new Set(itens.map(i=>i.l))],avisos:FB.log.length};
  }catch(e){FB.estado='erro: '+e.message; throw e}
};

/* resumo para conferência: faturamento real por loja no período */
FB.resumo=()=>{const s={}; (FB.pacote&&FB.pacote.itens||[]).filter(i=>i.r==='dia').forEach(i=>{s[i.l]=(s[i.l]||0)+(i.x[2]||0)}); Object.keys(s).forEach(k=>s[k]=r2(s[k])); return s};

/* envio: abre o portal numa aba nova (precisa de um clique) e entrega o pacote pela ponte */
FB.botao=function(){
  let b=document.getElementById('fbEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;top:90px;right:28px;z-index:2147483647;padding:16px 22px;background:#e5303f;color:#fff;font:600 16px system-ui;border:0;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer';
  b.onclick=async()=>{ if(!FB.pacote){b.textContent='Nada para enviar';return}
    // o Colibri isola as abas que abre (Cross-Origin-Opener-Policy), então o pacote vai compactado no endereço
    // e o portal pede a confirmação na tela ("Gravar no portal")
    const gz=new Uint8Array(await new Response(new Blob([JSON.stringify({fonte:'colibri',p:FB.pacote})]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let s='';for(let i=0;i<gz.length;i+=8192)s+=String.fromCharCode.apply(null,gz.subarray(i,i+8192));
    const enc=btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    if(enc.length>1800000){b.textContent='Pacote grande demais: colete menos dias por vez';return}
    const w2=window.open(PORTAL+'/?t='+Date.now()+'#ponte-pacote='+enc,'_blank'); if(!w2){b.textContent='O navegador bloqueou a aba';}
    FB.estado='aberto no portal: confirmar em "Gravar no portal"'; b.textContent='Confirme na aba do portal'; setTimeout(()=>b.remove(),8000); return;
    const w=w2;
    b.textContent='Aguardando o portal…'; FB.resultado=null; FB.estado='enviando';
    const t0=Date.now();
    const on=e=>{ if(e.origin!==PORTAL||!e.data||typeof e.data!=='object') return;
      if(e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'colibri',p:FB.pacote},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data.tipo==='fb-resultado'){ FB.resultado=e.data; FB.estado=e.data.ok?'enviado':'erro no portal'; b.textContent=e.data.ok?'Enviado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',on); if(e.data.ok) setTimeout(()=>b.remove(),4000) } };
    window.addEventListener('message',on);
    const tm=setInterval(()=>{ if(FB.resultado||Date.now()-t0>180000){clearInterval(tm); if(!FB.resultado){FB.estado='sem resposta do portal'; b.textContent='O portal não respondeu (está logado?)'}} },2000);
  };
  document.body.appendChild(b); return 'botão pronto';
};
})();
