/* =====================================================================
   VISÃO GERAL: esta semana × semana passada (até a mesma hora) e
   hoje hora a hora × mesmo dia da semana passada, com a tendência de fechamento.
   Fonte: colibri_dado (rel 'dia' e 'hora'), a mesma do card "Vendas de hoje":
   Colibri nas lojas de salão e iFood na Butantã. Dias fechados batem com vendas_diarias.
   ===================================================================== */
const SEM={t:0,dia:null,ids:'',d:null,load:null};
const semMin=(iso)=>{const p=new Date(iso).toLocaleTimeString('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hour12:false}).split(':');let h=+p[0]%24;if(h<5)h+=24;return h*60+(+p[1])};
const semHM=m=>`${String(Math.floor(m/60)%24).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
const semOrd=h=>h<5?h+24:h; // dia operacional vira às 5h: madrugada no fim do dia
const semDow=iso=>(new Date(iso+'T12:00').getDay()+6)%7; // 0 = segunda
const SEM_DS=['seg','ter','qua','qui','sex','sáb','dom'];

function semCarrega(ids){
  const k=ids.join(','), hj=isoHoje();
  if(SEM.d&&SEM.ids===k&&SEM.dia===hj&&Date.now()-SEM.t<55000) return false;
  if(SEM.load) return true;
  const ini=addDia(hj,-semDow(hj)-7);
  SEM.load=sb.from('colibri_dado').select('loja_id,data,rel,x,atualizado_em').in('loja_id',ids).gte('data',ini).lte('data',hj).in('rel',['dia','hora']).then(({data,error})=>{
    SEM.load=null; if(error) return;
    const D={}; (data||[]).forEach(r=>{(D[r.loja_id]||(D[r.loja_id]={}))[r.data]=Object.assign((D[r.loja_id]||{})[r.data]||{},{[r.rel]:r.x},r.rel==='dia'?{q:r.atualizado_em}:{})});
    Object.assign(SEM,{t:Date.now(),dia:hj,ids:k,d:D});
    if(S.tab==='geral') renderSemana();
  });
  return true;
}
/* venda de um dia fechado até o minuto m (hora cheia + fração da hora em curso) */
function semAte(hs,m){
  let v=0; (hs||[]).forEach(e=>{const h=semOrd(+e[0]), a=h*60, val=+e[3]||0; if(a+60<=m) v+=val; else if(a<m) v+=val*(m-a)/60});
  return v;
}
function renderSemana(){
  const el=$('#gSemana'); if(!el) return;
  const ids=OPER.map(l=>l.id).filter(id=>P.veTudo||S.minhas.includes(id));
  if(!ids.length){el.innerHTML='';return}
  semCarrega(ids);
  const hj=isoHoje(), D=SEM.d;
  if(!D||SEM.dia!==hj){el.innerHTML=`<div class="card"><h3>Esta semana × semana passada <small>carregando…</small></h3></div><div class="card"><h3>Hoje hora a hora × semana passada <small>carregando…</small></h3></div>`;return}
  const dw=semDow(hj), ini=addDia(hj,-dw), hjA=addDia(hj,-7), iniA=addDia(ini,-7);
  const dias=[...Array(dw+1).keys()].map(i=>addDia(ini,i));
  const tot=(id,d)=>{const r=(D[id]||{})[d];return r&&r.dia?+r.dia[2]||0:null};
  const fech=(id,d)=>IDX.fech&&(IDX.fech.has('*|'+d)||IDX.fech.has(id+'|'+d));
  // por loja: hoje até a hora da última leitura; semana passada até o mesmo minuto do mesmo dia
  const L=ids.map(id=>{
    const r=(D[id]||{})[hj], m=r&&r.q?semMin(r.q):null, rA=(D[id]||{})[hjA];
    const hojeV=tot(id,hj), aCut=rA&&rA.hora&&m!=null?semAte(rA.hora,m):null, aFull=tot(id,hjA);
    const sem=sum(dias.slice(0,-1),d=>tot(id,d)||0)+(hojeV||0);
    const semA=sum(dias.slice(0,-1),d=>tot(id,addDia(d,-7))||0)+(aCut!=null?aCut:0);
    const frac=aCut!=null&&aFull?aCut/aFull:null, proj=hojeV!=null&&frac&&frac>=.15?hojeV/Math.min(frac,1):null; // depois que a semana passada já tinha fechado, a tendência é a própria venda de hoje
    return {id,m,hojeV,aCut,aFull,sem,semA,proj,semHoraA:rA&&!rA.hora};
  }).filter(o=>o.sem||o.semA);
  const ms=L.map(o=>o.m).filter(v=>v!=null), mRef=ms.length?Math.max(...ms):null, hTxt=mRef!=null?semHM(mRef):'';
  const dTxt=(a,b)=>{if(!b) return '<span class="muted">—</span>';const d=(a/b-1)*100;return `<span class="tn-d ${d>=0?'up':'dn'}">${d>=0?'▲ +':'▼ −'}${nf1.format(Math.abs(d))}%</span>`};
  const S1=sum(L,o=>o.sem), S0=sum(L,o=>o.semA), mx=Math.max(...L.map(o=>Math.max(o.sem,o.semA)),1);
  const semHr=L.filter(o=>o.semHoraA).map(o=>lojaNome(o.id));
  // dia em que a rede esteve fechada nesta semana (ex.: confraternização): comparação também sem esse dia na semana passada
  const dFech=dias.filter(d=>d!==hj&&ids.every(id=>fech(id,d))), S0s=S0-sum(dFech,d=>sum(L,o=>tot(o.id,addDia(d,-7))||0));
  const semFech=dFech.length&&S0s!==S0?`<em>sem ${dFech.map(d=>SEM_DS[semDow(d)]+' '+d.slice(8)+'/'+d.slice(5,7)).join(', ')} (fechado): ${dTxt(S1,S0s)}</em>`:'';
  // faixa dia a dia (rede)
  const tira=dias.map(d=>{const a=sum(L,o=>tot(o.id,d)||0), dA=addDia(d,-7), b=d===hj?sum(L,o=>o.aCut||0):sum(L,o=>tot(o.id,dA)||0);
    const fc=ids.every(id=>fech(id,d)), fcA=ids.every(id=>fech(id,dA));
    return `<div class="sw-dia${d===hj?' hj':''}"><span>${SEM_DS[semDow(d)]} ${d.slice(8)}/${d.slice(5,7)}${d===hj&&hTxt?` <em>até ${hTxt}</em>`:''}</span><b>${fc?'fechado':brlK(a)}</b><small>${fcA?'fechado':brlK(b)}${fc||fcA?'':' · '+dTxt(a,b)}</small></div>`}).join('');
  const card1=`<div class="card"><h3>Esta semana × semana passada <small>${SEM_DS[0]} ${fmtD(ini).slice(0,5)} → ${SEM_DS[dw]} ${fmtD(hj).slice(0,5)}${hTxt?' até '+hTxt:''} × ${fmtD(iniA).slice(0,5)} → ${fmtD(hjA).slice(0,5)} até a mesma hora</small></h3>
    <div class="sw-top"><div><span>Esta semana</span><b>${brl(S1)}</b></div><div><span>Semana passada</span><b>${brl(S0)}</b></div><div><span>Diferença</span><b>${dTxt(S1,S0)}</b><em>${S1-S0>=0?'+':'−'}${brl(Math.abs(S1-S0))}</em>${semFech}</div></div>
    <div class="sw-tira">${tira}</div>
    <div class="sw-l"><div class="sw-r sw-hd"><span>Operação</span><span></span><span>Esta semana</span><span>Passada</span><span>Δ</span></div>
    ${L.slice().sort((a,b)=>b.sem-a.sem).map(o=>`<div class="sw-r" title="${esc(lojaNome(o.id))}: ${brl(o.sem)} nesta semana × ${brl(o.semA)} na semana passada até a mesma hora"><span class="nm">${esc(lojaNome(o.id))}</span><span class="sw-m"><i style="width:${o.sem/mx*100}%"></i><i class="a" style="width:${o.semA/mx*100}%"></i></span><b>${brl(o.sem)}</b><span class="muted">${brl(o.semA)}</span>${dTxt(o.sem,o.semA)}</div>`).join('')}</div>
    <div class="small muted" style="margin-top:10px">Hoje entra até a última leitura${hTxt?' ('+hTxt+')':''}; a ${SEM_DS[dw]} passada entra até o mesmo horário, pela venda por hora.${semHr.length?' Sem venda por hora na semana passada: '+semHr.join(', ')+'.':''}</div></div>`;

  // hora a hora: rede hoje × mesmo dia da semana passada
  const hH={}, hA={};
  L.forEach(o=>{const r=(D[o.id]||{})[hj], rA=(D[o.id]||{})[hjA];
    ((r&&r.hora)||[]).forEach(e=>{const h=semOrd(+e[0]);hH[h]=(hH[h]||0)+(+e[3]||0)});
    ((rA&&rA.hora)||[]).forEach(e=>{const h=semOrd(+e[0]);hA[h]=(hA[h]||0)+(+e[3]||0)})});
  const hs=uniq(Object.keys(hH).concat(Object.keys(hA)).map(Number)).sort((a,b)=>a-b);
  const comA=L.filter(o=>o.aCut!=null), hjCmp=sum(comA,o=>o.hojeV||0), aCut=sum(comA,o=>o.aCut), aFull=sum(comA,o=>o.aFull||0);
  const ritmo=aCut?hjCmp/aCut:null, hjTot=sum(L,o=>o.hojeV||0);
  const proj=sum(L,o=>o.proj!=null?o.proj:(o.hojeV||0)), temProj=L.some(o=>o.proj!=null), fullA=sum(L,o=>o.aFull||0);
  const hHs=Object.keys(hH).map(Number).filter(h=>hH[h]>0), hAg=hHs.length?Math.max(...hHs):null; // última faixa com venda lida (ainda pela metade)
  const sem2=L.filter(o=>o.aCut==null&&o.hojeV).map(o=>lojaNome(o.id));
  const pl=L.filter(o=>o.hojeV).sort((a,b)=>(b.proj||b.hojeV)-(a.proj||a.hojeV));
  const card2=`<div class="card"><h3>Hoje hora a hora × ${SEM_DS[dw]} passada <small>${fmtD(hj).slice(0,5)} × ${fmtD(hjA).slice(0,5)}${hTxt?' · leitura das '+hTxt:''} · a hora em curso ainda está pela metade</small></h3>
    <div class="sw-top"><div><span>Até agora</span><b>${brl(hjTot)}</b><em>${SEM_DS[dw]} passada até ${hTxt||'a mesma hora'}: ${brl(aCut)}</em></div>
      <div><span>Ritmo</span><b>${ritmo!=null?dTxt(hjCmp,aCut):'—'}</b><em>contra a mesma hora da semana passada</em></div>
      <div><span>Tendência de fechamento</span><b>${temProj?brl(proj):'—'}</b><em>${temProj&&fullA?`${SEM_DS[dw]} passada fechou ${brl(fullA)} · ${dTxt(proj,fullA)}`:'aparece depois das primeiras horas de venda'}</em></div></div>
    <div class="chart" style="height:210px"><canvas id="cSemHora"></canvas></div>
    ${temProj?`<div class="sw-pl">${pl.map(o=>`<span title="${esc(lojaNome(o.id))}: ${brl(o.hojeV)} até agora${o.aFull?` · ${SEM_DS[dw]} passada fechou ${brl(o.aFull)}`:''}">${esc(lojaNome(o.id))} <b>${o.proj!=null?brlK(o.proj):brlK(o.hojeV)}</b>${o.proj!=null&&o.aFull?' '+dTxt(o.proj,o.aFull):''}</span>`).join('')}</div>`:''}
    <div class="small muted" style="margin-top:8px">Tendência = venda de hoje até agora ÷ quanto da ${SEM_DS[dw]} passada já tinha saído até este horário. Barras claras: projeção das próximas horas no ritmo de hoje.${sem2.length?' Sem comparação por hora: '+sem2.join(', ')+'.':''}</div></div>`;
  el.innerHTML=card1+card2;
  const hjV=hs.map(h=>hAg!=null&&h>hAg?null:(hH[h]||0)), pjV=hs.map(h=>hAg!=null&&h>hAg&&ritmo!=null?(hA[h]||0)*ritmo:null);
  mk('cSemHora',{type:'bar',data:{labels:hs.map(h=>(h%24)+'h'),datasets:[
    {label:'Hoje',data:hjV,backgroundColor:hs.map(h=>h===hAg?'rgba(229,48,63,.55)':'rgba(229,48,63,.9)'),borderRadius:5,order:2},
    {label:'Projeção',data:pjV,backgroundColor:'rgba(229,48,63,.22)',borderColor:'rgba(229,48,63,.6)',borderWidth:1,borderDash:[4,3],borderRadius:5,order:3},
    {type:'line',label:SEM_DS[dw].replace(/^./,c=>c.toUpperCase())+' passada',data:hs.map(h=>hA[h]||0),borderColor:C.gold,backgroundColor:C.gold,pointRadius:2.5,borderWidth:2,tension:.3,order:1}]},
    options:{animation:false,plugins:{legend:{display:true,position:'bottom',labels:{boxWidth:8,font:{size:10.5}}},
      tooltip:{callbacks:{label:c=>c.parsed.y==null?null:' '+c.dataset.label+': '+brl(c.parsed.y),
        afterBody:it=>{const h=hs[it[0].dataIndex], a=hA[h]||0, v=hH[h];return v!=null&&a&&(hAg==null||h<hAg)?'Δ '+((v/a-1)*100>=0?'+':'−')+nf1.format(Math.abs((v/a-1)*100))+'% na hora':''}}}},
      scales:{x:Object.assign({},xG,{stacked:true}),y:Object.assign({},yR,{stacked:false,ticks:{callback:v=>brlK(v),maxTicksLimit:5}})}}});
}

/* atualização completa: quando uma coleta é gravada (Colibri, iFood, EverLoja… pela aba-ponte do portal),
   as outras abas do portal abertas recarregam todos os dados e remontam a tela atual inteira.
   Ao voltar para a aba, a parte do dia (vendas de hoje, turnos e comparativos) é lida de novo na hora. */
let FB_RELOAD=null;
function fbRecarregarTudo(){
  if(FB_RELOAD) return FB_RELOAD;
  SEM.t=0; try{TURNO_HJ.t=0}catch(e){} try{HOJE.t=0}catch(e){} try{CACHE={}}catch(e){}
  FB_RELOAD=load().then(()=>{
    const f=document.activeElement, dig=f&&/INPUT|SELECT|TEXTAREA/.test(f.tagName);
    if(!dig&&RENDER[S.tab]){const y=scrollY; Promise.resolve(RENDER[S.tab]()).then(()=>scrollTo(0,y)).catch(()=>{})}
    if(S.tab==='geral'||S.tab==='loja') liveAtualizar();
  }).catch(e=>console.warn('recarga',e)).finally(()=>{FB_RELOAD=null});
  return FB_RELOAD;
}
try{const bc=new BroadcastChannel('fb-portal'); bc.onmessage=e=>{if(e.data&&e.data.tipo==='dados'&&P.papel) fbRecarregarTudo()}}catch(e){}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible'||!P.papel||!(S.tab==='geral'||S.tab==='loja')) return;
  SEM.t=0; try{TURNO_HJ.t=0}catch(e){} liveAtualizar();
});
