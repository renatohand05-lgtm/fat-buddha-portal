/* Coletor do Saipos (histórico de vendas de Brooklin, Vila Mariana e Perdizes antes do Colibri).
   Roda na aba do Saipos já logada (conta.saipos.com), usando o próprio cliente da página — só leitura.
   Não grava nome, telefone ou endereço de cliente: soma tudo por dia e hora dentro do navegador.
   Uso:  FBSaipos.ler('2025-01','2026-05')   → vendas por dia/hora/tipo/canal + produtos por mês
         FBSaipos.botao()                     → "Enviar ao Portal Fat Buddha" (grava via saipos_importar) */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const LOJAS={53874:'brooklyn',59778:'vilamariana',53873:'perdizes'};
const F=window.FBSaipos={dias:[],prod:[],log:[],estado:'parado',resultado:null};
const http=()=>angular.element(document.body).injector().get('$http');
const API='https://api.saipos.com/v1/stores/';
const br=(y,m,d)=>`${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}/${y}`;
const r2=v=>Math.round(v*100)/100;
// dia operacional: a madrugada (antes das 5h) conta no dia anterior · horário de São Paulo (UTC-3)
// o Saipos devolve algumas vendas de 28 a 31/12 com o ano seguinte (ano da semana): data no futuro volta um ano
function local(iso){const t=new Date(new Date(iso).getTime()-3*3600e3); if(t.getTime()>Date.now()+864e5) t.setUTCFullYear(t.getUTCFullYear()-1); let h=t.getUTCHours(); if(h<5) t.setUTCDate(t.getUTCDate()-1); return {d:t.toISOString().slice(0,10),h:t.getUTCHours()}}
async function vendasMes(st,y,m){
  const ult=new Date(y,m,0).getDate(), rows=[], vistos=new Set(); let ini=1, n=0;
  do{ const f={start_date:br(y,m,1),end_date:br(y,m,ult),id_partner_sale:[],id_store_shift:0,id_store_partner_sale:[],id_store_site_data:[],id_sale_types:[1,2,3,4],id_store_discount_coupon:0,rows_per_page:1000,rownum_initial:ini,total_rows:null,load_summary:false,sale_status_filter:[1,2,3,4],add_or_discount_filter:[1,2,3]};
    const r=await http().get(API+st+'/sales-by-period?filter='+encodeURIComponent(JSON.stringify(f)));
    const rs=r.data.rows||[]; n=rs.length;
    rs.forEach(x=>{ if(vistos.has(x.id_sale)) return; vistos.add(x.id_sale); rows.push({c:x.created_at,t:x.id_sale_type,ca:x.sale_canceled===true||x.sale_canceled==='true',it:+x.total_amount_items||0,ds:+x.total_discount||0,tx:+x.delivery_fee||0,tot:+x.total_amount||0,p:x.desc_partner_sale||(x.id_sale_type===3||x.id_sale_type===4?'Salão':'Próprio')})});
    ini+=1000;
  }while(n===1000);
  return rows;
}
async function prodMes(st,y,m){
  const ult=new Date(y,m,0).getDate();
  const f={groupChoicesByItem:false,groupItemsByCategory:true,ignoredChoices:[],start_date:br(y,m,1),end_date:br(y,m,ult),id_sale_types:[1,2,3,4],groupByChoiceItemCode:false,id_partner_sale:0,id_store_partner_sale:-1,id_store_site_data:-1,categories_filter:'allCategoriesSelected',products_filter:'allProductsSelected'};
  const r=await http().get(API+st+'/itemsSold?filter='+encodeURIComponent(JSON.stringify(f)));
  const out=[]; (r.data.items||[]).forEach(c=>(c.items||[]).forEach(i=>out.push([String(c.desc_store_category_item||'').replace(/\s*-\s*(Brooklin|Vila Mariana|Perdizes)\s*$/i,''),String(i.desc_item||'').trim(),+i.total_qtt||0,r2(+i.total_value||0)])));
  // opções pagas (extras e adicionais): no Colibri elas saem como produto "Extra - …"
  (r.data.choices||[]).forEach(g=>{const ex=/extra|adicion/i.test(g.desc_store_choice||'');
    (g.choiceItems||[]).forEach(i=>{if(!(+i.total_value>0)) return; const nm=String(i.desc_store_choice_item||'').trim();
      out.push([ex?'Extras':'Opções',ex?'Extra - '+nm:String(g.desc_store_choice||'').trim()+' - '+nm,+i.total_qtt||0,r2(+i.total_value||0)])})});
  return out;
}
function agrega(l,rows){
  const D={};
  rows.forEach(s=>{const {d,h}=local(s.c), o=D[d]||(D[d]={H:{},C:{},T:{},n:0,v:0,it:0,ds:0,tx:0,tot:0,cn:0,cv:0}); const v=s.it-s.ds;
    if(s.ca){o.cn++; o.cv+=s.tot; return}
    const del=s.t===1||s.t===2, hh=o.H[h]||(o.H[h]=[h,0,0,0,0]); if(del){hh[3]++;hh[4]+=v}else{hh[1]++;hh[2]+=v}
    const cc=o.C[s.p]||(o.C[s.p]=[s.p,0,0]); cc[1]++; cc[2]+=v; const tt=o.T[s.t]||(o.T[s.t]=[s.t,0,0]); tt[1]++; tt[2]+=v;
    o.n++; o.v+=v; o.it+=s.it; o.ds+=s.ds; o.tx+=s.tx; o.tot+=s.tot});
  return Object.entries(D).map(([d,o])=>{
    const hs=Object.values(o.H).sort((a,b)=>a[0]-b[0]).map(e=>[e[0],e[1],r2(e[2]),e[3],r2(e[4])]);
    const sal=hs.reduce((a,e)=>[a[0]+e[1],a[1]+e[2]],[0,0]), del=hs.reduce((a,e)=>[a[0]+e[3],a[1]+e[4]],[0,0]);
    return [{l,d,r:'hora',x:hs},{l,d,r:'canal',x:Object.values(o.C).map(e=>[e[0],e[1],r2(e[2])])},
      {l,d,r:'dia',x:{n:o.n,v:r2(o.v),itens:r2(o.it),desc:r2(o.ds),taxa:r2(o.tx),total:r2(o.tot),canc_n:o.cn,canc_v:r2(o.cv),sal:[sal[0],r2(sal[1])],del:[del[0],r2(del[1])],tipos:Object.values(o.T).map(e=>[e[0],e[1],r2(e[2])])}}];
  }).flat();
}
F.lerProd=async function(de='2025-01',ate=new Date().toISOString().slice(0,7),lojas=Object.keys(LOJAS)){
  F.dias=[];F.prod=[];F.log=[];F.estado='lendo produtos';F.de=de;F.ate=ate;
  for(const st of lojas){const l=LOJAS[st];
    for(let [y,m]=de.split('-').map(Number);`${y}-${String(m).padStart(2,'0')}`<=ate;m===12?(y++,m=1):m++){const mes=`${y}-${String(m).padStart(2,'0')}`;
      try{const pr=await prodMes(st,y,m); if(pr.length){F.prod.push({l,m:mes+'-01',itens:pr}); F.log.push(`${l} ${mes}: ${pr.length} produtos`)}}catch(e){F.log.push(`${l} ${mes}: erro ${e.status||e.message}`)} } }
  F.estado='pronto: '+F.prod.length+' meses de produtos'; return F.log;
};
F.ler=async function(de='2025-01',ate=new Date().toISOString().slice(0,7),lojas=Object.keys(LOJAS)){
  F.dias=[];F.prod=[];F.log=[];F.estado='lendo';F.de=de;F.ate=ate;
  for(const st of lojas){const l=LOJAS[st], todas=[];
    for(let [y,m]=de.split('-').map(Number);`${y}-${String(m).padStart(2,'0')}`<=ate;m===12?(y++,m=1):m++){
      const mes=`${y}-${String(m).padStart(2,'0')}`;
      try{const rows=await vendasMes(st,y,m); if(!rows.length) continue; todas.push(...rows);
        const pr=await prodMes(st,y,m); if(pr.length) F.prod.push({l,m:mes+'-01',itens:pr});
        F.log.push(`${l} ${mes}: ${rows.length} vendas, ${pr.length} produtos`); F.estado=`lendo ${l} ${mes}`;
      }catch(e){F.log.push(`${l} ${mes}: erro ${e.status||e.message}`)} }
    // agrega a loja inteira de uma vez: a madrugada do dia 1º (que vem na consulta do mês seguinte) fica no último dia do mês
    F.dias.push(...agrega(l,todas)); }
  F.estado='pronto: '+F.dias.filter(x=>x.r==='dia').length+' dias'; return F.log;
};
F.botao=function(){
  let b=document.getElementById('fbSaiposEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbSaiposEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:14px 18px;background:#e5303f;color:#fff;border:0;border-radius:10px;font:600 15px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer';
  b.onclick=()=>{ const w=window.open(PORTAL+'/?t='+Date.now()+'#ponte','fbponte'); b.textContent='Abrindo o portal…';
    const h=e=>{ if(e.origin!==PORTAL) return;
      if(e.data&&e.data.tipo==='fb-pronto'){ w.postMessage({tipo:'fb-importar',fonte:'saipos',p:{dias:F.dias,prod:F.prod,de:F.de,ate:F.ate}},PORTAL); b.textContent='Gravando no portal…' }
      if(e.data&&e.data.tipo==='fb-resultado'){ F.resultado=e.data; b.textContent=e.data.ok?'Gravado ✓':'Erro: '+e.data.erro; window.removeEventListener('message',h) } };
    window.addEventListener('message',h); };
  document.body.appendChild(b); return 'botão pronto';
};
})();
