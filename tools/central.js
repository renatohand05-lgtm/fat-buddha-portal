/* Coletor do "Requerimento Lojas" (cozinha central → lojas) → Portal Fat Buddha (só leitura)
   Roda na aba da planilha no Google Sheets, com a sessão do usuário. Cada aba é um envio para uma loja numa data
   (ex.: "Brooklin Req. semanal 28/11/2026"); lê a coluna "Enviado" (caixas/pacotes), "Lote" e "Recebido".
   Uso:  await FBCentral.coletar('2026-08-01')   → lê as abas a partir da data
         FBCentral.botao()                       → "Enviar ao Portal Fat Buddha" (o portal pede "Gravar no portal") */
(function(){
const PORTAL='https://portalfatbuddha.com.br';
const sl=ms=>new Promise(r=>setTimeout(r,ms));
const F=window.FBCentral=window.FBCentral||{abas:[],log:[],estado:'parado'};
const id=(location.pathname.match(/\/d\/([^/]+)/)||[])[1];
const LOJA=[[/brook/i,'brooklyn'],[/perdiz/i,'perdizes'],[/vila\s*mari/i,'vilamariana'],[/tatuap/i,'tatuape'],[/butant/i,'butanta']];
F.lojaDe=n=>{for(const [re,l] of LOJA) if(re.test(n)) return l; return null};
F.dataDe=n=>{const m=String(n).match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/?\s*(\d{4}|\d{2}))?/); if(!m) return null; let [,d,mo,y]=m; y=y?(y.length===2?'20'+y:y):'2026'; return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`};
F.nomesAbas=()=>[...new Set([...document.querySelectorAll('.docs-sheet-tab-name')].map(e=>e.textContent))];
function csv(t){const out=[];let row=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"')q=true;else if(ch===','){row.push(c);c=''}else if(ch==='\n'){row.push(c);out.push(row);row=[];c=''}else if(ch!=='\r')c+=ch}if(c||row.length){row.push(c);out.push(row)}return out}
// quantidade da coluna "Enviado": "3", "1,5", "9 + 6 + 2" (lotes diferentes somados), "3,5 kilos" (→ caixas pelo peso da
// embalagem), "19 unidades" numa caixa com N pacotes (→ 19/N caixas). Texto sem número (ex.: um lote digitado no lugar) fica sem quantidade.
F.qtd=(raw,emb)=>{const r=String(raw||'').trim().toLowerCase(), e=String(emb||'').toLowerCase().replace(',','.'), nb=x=>+String(x).replace(',','.');
  if(!r) return null;
  if(/^\d+(?:[.,]\d+)?$/.test(r)) return nb(r);
  if(/^\d+(?:[.,]\d+)?(\s*\+\s*\d+(?:[.,]\d+)?)+$/.test(r)) return r.match(/\d+(?:[.,]\d+)?/g).reduce((a,x)=>a+nb(x),0);
  const ns=[...e.matchAll(/c\/\s*(\d+)/g)].map(m=>+m[1]);
  let m=r.match(/^(\d+(?:[.,]\d+)?)\s*(kilos?|kg)$/);
  if(m){const w=e.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|g|gr)\b/); if(!w) return null; let kg=+w[1]/(/^(g|gr)$/.test(w[2])?1000:1); if(ns.length>=2) kg*=ns[0]; return Math.round(nb(m[1])/kg*1e4)/1e4}
  m=r.match(/^(\d+(?:[.,]\d+)?)\s*(unidades?|un|und)$/);
  if(m){const v=nb(m[1]); return ns[0]>1&&/caixa|pct|pacote/.test(e)?Math.round(v/ns[0]*1e4)/1e4:v}
  return null};
F.lerAba=async nome=>{const r=await fetch(`/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(nome)}`,{credentials:'include'}); if(!r.ok) throw new Error('HTTP '+r.status); const L=csv(await r.text());
  let sec='', itens=[];
  for(const x of L){const v=x.map(s=>String(s||'').trim()); if(!v.some(Boolean)) continue; if(/^produto$/i.test(v[0])) continue; if(/^unidade$/i.test(v[0])) break;
    if(v[0]&&!v.slice(1).some(Boolean)){sec=v[0];continue}
    const env=F.qtd(v[2],v[1]); if(!(env>0)&&!v[4]) continue;
    itens.push([sec,v[0],v[1],env,v[3]||'',v[4]||''])}
  return itens};
F.coletar=async(desde='2026-08-01',nomes)=>{F.estado='coletando'; F.log=[]; F.abas=[];
  nomes=nomes||F.nomesAbas();
  for(const n of nomes){const l=F.lojaDe(n), d=F.dataDe(n); if(!l||!d||d<desde) continue;
    try{F.estado='lendo '+n; const it=await F.lerAba(n); F.abas.push({l,data:d,aba:n,itens:it}); F.log.push(`${n}: ${it.length}`)}catch(e){F.log.push(`${n}: erro ${e.message}`)} await sl(150)}
  F.estado='pronto'; return {abas:F.abas.length, linhas:F.abas.reduce((a,x)=>a+x.itens.length,0)}};
F.pacote=()=>({fonte:'central',p:{abas:F.abas}});
F.botao=function(){
  let b=document.getElementById('fbEnviar'); if(b) b.remove();
  b=document.createElement('button'); b.id='fbEnviar'; b.textContent='Enviar ao Portal Fat Buddha';
  b.style.cssText='position:fixed;top:90px;right:28px;z-index:2147483647;padding:16px 22px;background:#e5303f;color:#fff;font:600 16px system-ui;border:0;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer';
  b.onclick=async()=>{
    const gz=new Uint8Array(await new Response(new Blob([JSON.stringify(F.pacote())]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let s='';for(let i=0;i<gz.length;i+=8192)s+=String.fromCharCode.apply(null,gz.subarray(i,i+8192));
    const enc=btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    window.open(PORTAL+'/?t='+Date.now()+'#ponte-pacote='+enc,'_blank');
    F.estado='aberto no portal: confirmar em "Gravar no portal"'; b.textContent='Confirme na aba do portal'; setTimeout(()=>b.remove(),8000);
  };
  document.body.appendChild(b); return 'botão pronto';
};
})();
