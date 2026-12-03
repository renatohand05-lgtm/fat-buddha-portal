/* ================= CLIMA NAS LOJAS (topo do Painel operacional) =================
   Previsão da Open-Meteo para a localização de cada loja, lida a cada 30 min pela função "clima"
   e guardada em clima_cache. Visões: agora (hoje) e semana; por loja ou todas. */
const CL={loja:'todas', modo:'agora'};
const CL_WMO={0:['Céu limpo','☀️'],1:['Predomínio de sol','🌤️'],2:['Parcialmente nublado','⛅'],3:['Nublado','☁️'],45:['Neblina','🌫️'],48:['Neblina','🌫️'],
  51:['Garoa fraca','🌦️'],53:['Garoa','🌦️'],55:['Garoa forte','🌧️'],56:['Garoa gelada','🌧️'],57:['Garoa gelada','🌧️'],61:['Chuva fraca','🌦️'],63:['Chuva','🌧️'],65:['Chuva forte','🌧️'],
  66:['Chuva gelada','🌧️'],67:['Chuva gelada','🌧️'],71:['Neve','❄️'],73:['Neve','❄️'],75:['Neve','❄️'],77:['Neve','❄️'],80:['Pancadas fracas','🌦️'],81:['Pancadas de chuva','🌧️'],82:['Pancadas fortes','⛈️'],
  85:['Neve','❄️'],86:['Neve','❄️'],95:['Trovoada','⛈️'],96:['Trovoada com granizo','⛈️'],99:['Trovoada com granizo','⛈️']};
const clW=(c,noite)=>{const w=CL_WMO[c]||['—','🌡️'];return noite&&c<=1?[w[0],'🌙']:w};
const clT=v=>v==null?'—':Math.round(+v)+'°';
const clP=v=>v==null?'—':Math.round(+v)+'%';
const clMm=v=>v==null?'':(+v>=0.1?nf1.format(+v).replace(',0','')+' mm':'');
const clDiaNome=iso=>{const d=new Date(iso+'T12:00');const h=isoHoje();if(iso===h)return 'Hoje';return ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][d.getDay()]+' '+iso.slice(8,10)};
const clDados=()=>{const c=(S.db.clima_cache||[]).find(x=>x.chave==='previsao');return c?{...c.dados,atualizado_em:c.atualizado_em}:null};
// maior chance de chuva numa janela de horas de hoje (hora[] começa hoje 00h)
const clJanela=(L,a,b)=>{const p=(L.hora&&L.hora.prob||[]).slice(a,b+1).filter(v=>v!=null);return p.length?Math.max(...p):null};
const clBarra=p=>`<span class="cl-bar" title="Chance de chuva"><i style="width:${Math.max(0,Math.min(100,+p||0))}%"></i></span>`;
function renderClima(){
  const el=$('#poClima'); if(!el) return;
  const D=clDados();
  const ok=l=>P.veTudo||S.minhas.includes(l);
  const lojas=D?(D.lojas||[]).filter(x=>ok(x.loja_id)&&LBYID[x.loja_id]):[];
  if(!D||!lojas.length){el.innerHTML='<div class="cl-vazio small muted">🌤️ Clima das lojas: aguardando a primeira leitura da previsão.</div>';return}
  if(CL.loja!=='todas'&&!lojas.some(x=>x.loja_id===CL.loja)) CL.loja='todas';
  if(lojas.length===1) CL.loja=lojas[0].loja_id;
  const sel=CL.loja==='todas'?lojas:lojas.filter(x=>x.loja_id===CL.loja);
  const hora=new Date(D.atualizado_em).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
  const h=new Date().toLocaleString('en-US',{timeZone:'America/Sao_Paulo',hour:'numeric',hour12:false})|0;
  // alerta: chuva provável no pico do jantar (18h–22h) ou do almoço (11h–14h) de hoje
  const al=w=>sel.filter(L=>(clJanela(L,w[0],w[1])||0)>=60).map(L=>lojaNome(L.loja_id));
  const alJ=h<=22?al([18,22]):[], alA=h<=14?al([11,14]):[];
  const alerta=(alA.length||alJ.length)?`<div class="cl-alerta">☔ Chuva provável hoje${alA.length?` no almoço (11h–14h) em <b>${esc(alA.join(', '))}</b>`:''}${alA.length&&alJ.length?' e':''}${alJ.length?` no jantar (18h–22h) em <b>${esc(alJ.join(', '))}</b>`:''}.</div>`:'';
  let corpo='';
  if(CL.modo==='agora'){
    if(sel.length>1){
      corpo=`<div class="cl-tiles">${sel.map(L=>{const a=L.atual||{},w=clW(a.weather_code,a.is_day===0),d=L.dia||{};
        return `<button class="cl-tile" data-cll="${L.loja_id}" title="Ver ${esc(lojaNome(L.loja_id))}">
          <div class="cl-nome">${esc(lojaNome(L.loja_id))}</div>
          <div class="cl-agora"><span class="cl-ico">${w[1]}</span><span class="cl-temp">${clT(a.temperature_2m)}</span></div>
          <div class="small">${esc(w[0])} · ${clT(d.min&&d.min[0])}/${clT(d.max&&d.max[0])}</div>
          <div class="small cl-chuva">Chuva hoje ${clP(d.prob&&d.prob[0])}${clMm(d.mm&&d.mm[0])?' · '+clMm(d.mm[0]):''}</div>
          ${clBarra(d.prob&&d.prob[0])}
          <div class="small muted">Almoço ${clP(clJanela(L,11,14))} · Jantar ${clP(clJanela(L,18,22))}</div></button>`}).join('')}</div>`;
    } else {
      const L=sel[0],a=L.atual||{},w=clW(a.weather_code,a.is_day===0),d=L.dia||{},H=L.hora||{};
      const prox=[];for(let i=h;i<Math.min(h+14,(H.time||[]).length);i++)prox.push(i);
      corpo=`<div class="cl-um"><div class="cl-um-agora"><span class="cl-ico lg">${w[1]}</span><div><div class="cl-temp lg">${clT(a.temperature_2m)}</div>
          <div class="small">${esc(w[0])} · sensação ${clT(a.apparent_temperature)}</div>
          <div class="small muted">mín. ${clT(d.min&&d.min[0])} · máx. ${clT(d.max&&d.max[0])} · umidade ${clP(a.relative_humidity_2m)} · vento ${a.wind_speed_10m!=null?Math.round(a.wind_speed_10m)+' km/h':'—'}</div>
          <div class="small cl-chuva">Chuva hoje ${clP(d.prob&&d.prob[0])}${clMm(d.mm&&d.mm[0])?' · '+clMm(d.mm[0]):''}</div></div></div>
        <div class="cl-horas">${prox.map(i=>{const wh=clW(H.cod[i],i%24<6||i%24>=19);return `<div class="cl-h${(i%24>=11&&i%24<=14)||(i%24>=18&&i%24<=22)?' pico':''}" title="${esc(wh[0])}"><div class="small muted">${String(i%24).padStart(2,'0')}h</div><div>${wh[1]}</div><div class="small"><b>${clT(H.temp[i])}</b></div><div class="small cl-chuva">${clP(H.prob[i])}</div>${clBarra(H.prob[i])}</div>`}).join('')}</div></div>`;
    }
  } else {
    const dias=(sel[0].dia&&sel[0].dia.time)||[];
    if(sel.length>1){
      corpo=`<div class="tbl-wrap"><table class="cl-sem"><tr><th>Loja</th>${dias.map(t=>`<th class="num">${clDiaNome(t)}</th>`).join('')}</tr>`+
        sel.map(L=>{const d=L.dia||{};return `<tr><td><b>${esc(lojaNome(L.loja_id))}</b></td>${dias.map((t,i)=>{const w=clW(d.cod[i]);return `<td class="num" title="${esc(w[0])}${clMm(d.mm[i])?' · '+clMm(d.mm[i]):''}"><div>${w[1]} <b>${clT(d.max[i])}</b> <span class="muted">${clT(d.min[i])}</span></div><div class="small cl-chuva">☔ ${clP(d.prob[i])}</div>${clBarra(d.prob[i])}</td>`}).join('')}</tr>`}).join('')+'</table></div>';
    } else {
      const d=sel[0].dia||{};
      corpo=`<div class="cl-dias">${dias.map((t,i)=>{const w=clW(d.cod[i]);return `<div class="cl-dia"><div class="small"><b>${clDiaNome(t)}</b></div><div class="cl-ico">${w[1]}</div><div class="small">${esc(w[0])}</div>
        <div><b>${clT(d.max[i])}</b> <span class="muted">${clT(d.min[i])}</span></div><div class="small cl-chuva">☔ ${clP(d.prob[i])}${clMm(d.mm[i])?' · '+clMm(d.mm[i]):''}</div>${clBarra(d.prob[i])}
        ${+d.horas[i]?`<div class="small muted">${Math.round(d.horas[i])}h de chuva</div>`:''}</div>`}).join('')}</div>`;
    }
  }
  el.innerHTML=`<div class="cl-top"><b>Clima nas lojas</b>
      <select class="inp sm" id="clLoja" style="width:auto">${lojas.length>1?'<option value="todas">Todas as lojas</option>':''}${lojas.map(L=>`<option value="${L.loja_id}" ${L.loja_id===CL.loja?'selected':''}>${esc(lojaNome(L.loja_id))}</option>`).join('')}</select>
      <div class="seg" id="clModo"><button data-m="agora" class="${CL.modo==='agora'?'on':''}">Hoje</button><button data-m="semana" class="${CL.modo==='semana'?'on':''}">Próximos 7 dias</button></div>
      <span class="small muted" style="margin-left:auto">atualizado às ${hora} · previsão ${esc(D.fonte||'Open-Meteo')}</span></div>${alerta}${corpo}`;
  $('#clLoja').onchange=e=>{CL.loja=e.target.value;renderClima()};
  $$('#clModo button').forEach(b=>b.onclick=()=>{CL.modo=b.dataset.m;renderClima()});
  $$('#poClima [data-cll]').forEach(b=>b.onclick=()=>{CL.loja=b.dataset.cll;renderClima()});
}
// releitura a cada 30 min enquanto o painel estiver aberto
setInterval(async()=>{if(document.hidden||!document.querySelector('#tab-painel.on'))return;try{await load(['clima_cache']);renderClima()}catch(e){}},30*60*1000);
