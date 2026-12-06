/* ================= MINHA AGENDA =================
   Agenda privada e compartilhada só entre as pessoas da lista agenda_acesso (Renato e Gabriel).
   O acesso é conferido no banco (agenda_pode); para os demais usuários a aba nem aparece. */
const AG = {mes:null, dia:null, ev:[], carregado:false};
const AG_TIPO = {compromisso:['Compromisso','#e5303f'], reuniao:['Reunião','#c98f2c'], reuniao_presencial:['Reunião presencial','#e07b39'], reuniao_semanal:['Reunião semanal','#d4a72c'], reuniao_mensal:['Reunião mensal','#a8842a'], treinamento:['Treinamento','#2fb5b0'], evento_empresa:['Evento da empresa','#ec6ea0'], visita:['Visita a loja','#3fa37a'], tarefa:['Tarefa','#6d8bff'], pessoal:['Pessoal','#b46bd6'], outro:['Outro','#8a817c']};
const agHora = iso => new Date(iso).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
const agDia = iso => new Date(iso).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const agIso = (d,h) => `${d}T${h||'00:00'}:00-03:00`;

async function agCarregar(){
  const ini=ferAdd(AG.mes+'-01',-7), fim=ferAdd(fimMes(AG.mes),45);
  const {data,error}=await sb.from('agenda_eventos').select('*').gte('inicio',agIso(ini)).lte('inicio',agIso(fim,'23:59')).order('inicio');
  if(error){toast('Não foi possível abrir a agenda: '+error.message);AG.ev=[];return}
  AG.ev=data||[]; AG.carregado=true;
  try{const {data:cs}=await sb.rpc('agenda_compartilhados'); AG.quem=cs||[]; const {data:dn}=await sb.rpc('agenda_sou_dono'); AG.dono=dn===true}catch(e){AG.quem=AG.quem||[]}
}
const agQuemTxt=()=>{const ns=(AG.quem||[]).map(q=>q.user_id===(S.user&&S.user.id)?'você':(q.nome||q.email||'').split(' ')[0]);return ns.length?ns.join(', ').replace(/, ([^,]*)$/,' e $1'):'você'};
const agDoDia = d => AG.ev.filter(e=>agDia(e.inicio)===d).sort((a,b)=>(b.dia_inteiro-a.dia_inteiro)||a.inicio.localeCompare(b.inicio));

async function renderAgenda(){
  const hoje=isoHoje();
  if(!AG.mes) AG.mes=ymOf(hoje);
  if(!AG.dia) AG.dia=hoje;
  const box=$('#agCorpo'); if(!box) return;
  if(!AG.carregado||AG.ultMes!==AG.mes){ box.innerHTML='<div class="card empty">Carregando a agenda…</div>'; await agCarregar(); AG.ultMes=AG.mes; }
  const [y,m]=AG.mes.split('-').map(Number), prim=new Date(y,m-1,1).getDay(), nd=new Date(y,m,0).getDate();
  const cel=[]; for(let i=0;i<prim;i++) cel.push(null); for(let d=1;d<=nd;d++) cel.push(`${AG.mes}-${String(d).padStart(2,'0')}`);
  while(cel.length%7) cel.push(null);
  const prox=[]; for(let i=0;i<7;i++){const d=ferAdd(hoje,i);agDoDia(d).filter(e=>!e.concluido).forEach(e=>prox.push(e))}
  const itemHtml=e=>{const t=AG_TIPO[e.tipo]||AG_TIPO.outro;return `<div class="ag-it ${e.concluido?'feito':''}" data-ev="${e.id}"><i style="background:${t[1]}"></i>
    <div class="ag-it-h">${e.dia_inteiro?'Dia todo':agHora(e.inicio)+(e.fim?' – '+agHora(e.fim):'')}</div>
    <div class="ag-it-t"><b>${esc(e.titulo)}</b><small>${esc(t[0])}${e.loja_id?' · '+esc(lojaNome(e.loja_id)):''}${e.local?' · '+esc(e.local):''}${e.criado_nome?' · por '+esc(e.criado_nome):''}</small>${e.notas?`<div class="small muted">${esc(e.notas)}</div>`:''}</div></div>`};
  const dSel=agDoDia(AG.dia), fSel=ferDe(AG.dia);
  box.innerHTML=`<div class="ag-wrap">
    <div class="card ag-cal">
      <div class="ag-top"><div class="ag-nav"><button class="btn sm" data-agm="-1">‹</button><b>${esc(mesLongo(AG.mes))}</b><button class="btn sm" data-agm="1">›</button><button class="btn sm" id="agHoje">Hoje</button></div>
        <span style="display:flex;gap:8px"><button class="btn" id="agComp" title="Quem vê e edita esta agenda">👥 Compartilhar</button><button class="btn pri" id="agNovo">+ Novo compromisso</button></span></div>
      <div class="ag-grid">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(x=>`<div class="ag-dh">${x}</div>`).join('')}
        ${cel.map(d=>{if(!d) return '<div class="ag-c vazio"></div>';const es=agDoDia(d),fs=ferDe(d);
          return `<div class="ag-c ${d===hoje?'hoje':''} ${d===AG.dia?'sel':''} ${fs.some(f=>f.tipo!=='vespera'&&f.tipo!=='comemorativa')?'fer':''}" data-agd="${d}">
            <div class="ag-n">${+d.slice(8)}</div>${fs.length?`<div class="ag-f" title="${esc(ferTxt(fs))}">${esc(ferTxt(fs))}</div>`:''}
            ${es.slice(0,3).map(e=>`<div class="ag-e ${e.concluido?'feito':''}" style="border-color:${(AG_TIPO[e.tipo]||AG_TIPO.outro)[1]}">${e.dia_inteiro?'':agHora(e.inicio)+' '}${esc(e.titulo)}</div>`).join('')}${es.length>3?`<div class="ag-mais">+${es.length-3}</div>`:''}</div>`}).join('')}
      </div></div>
    <div class="ag-lado">
      <div class="card"><h3>${new Date(AG.dia+'T12:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})}${AG.dia===hoje?' <span class="es-hoje">hoje</span>':''}
        <span style="margin-left:auto"><button class="btn sm" id="agNovoDia">+ Neste dia</button></span></h3>
        ${fSel.length?`<div class="es-fer-t" style="margin:-4px 0 8px">${esc(ferTxt(fSel))}</div>`:''}
        ${dSel.length?dSel.map(itemHtml).join(''):'<div class="small muted">Nada marcado neste dia.</div>'}</div>
      <div class="card mt"><h3>Próximos 7 dias <small>${prox.length} ${prox.length===1?'compromisso':'compromissos'}</small></h3>
        ${prox.length?prox.map(e=>`<div class="ag-pd">${new Date(agDia(e.inicio)+'T12:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}</div>${itemHtml(e)}`).join(''):'<div class="small muted">Nenhum compromisso nos próximos 7 dias.</div>'}</div>
      <p class="small muted mt">Agenda privada: só ${esc(agQuemTxt())} ${(AG.quem||[]).length>1?'veem e editam':'vê e edita'}.</p>
    </div></div>`;
  $$('#agCorpo [data-agm]').forEach(b=>b.onclick=()=>{AG.mes=addMes(AG.mes,+b.dataset.agm);AG.dia=AG.mes===ymOf(hoje)?hoje:AG.mes+'-01';renderAgenda()});
  $('#agHoje').onclick=()=>{AG.mes=ymOf(hoje);AG.dia=hoje;renderAgenda()};
  $$('#agCorpo [data-agd]').forEach(c=>{c.onclick=()=>{AG.dia=c.dataset.agd;renderAgenda()};c.ondblclick=()=>agEditar(null,c.dataset.agd)});
  $$('#agCorpo [data-ev]').forEach(c=>c.onclick=()=>agEditar(AG.ev.find(e=>e.id==c.dataset.ev)));
  $('#agNovo').onclick=()=>agEditar(null,AG.dia);
  $('#agNovoDia').onclick=()=>agEditar(null,AG.dia);
  $('#agComp').onclick=agCompartilhar;
  const sub=$('#pSub'); if(sub&&S.tab==='agenda') sub.textContent=`Agenda privada · só ${agQuemTxt()} ${(AG.quem||[]).length>1?'veem e editam':'vê e edita'}`;
}

async function agCompartilhar(){
  const {data:cs}=await sb.rpc('agenda_compartilhados'); AG.quem=cs||[];
  let us=[]; if(AG.dono){const {data}=await sb.rpc('agenda_usuarios'); us=data||[]}
  const eu=S.user&&S.user.id;
  modal(`<h3>Compartilhar a agenda <small><button class="btn sm" id="mX">Fechar</button></small></h3>
    <p class="small muted" style="margin:-4px 0 12px">Quem está nesta lista vê e edita todos os compromissos. ${AG.dono?'Só você, como dono, escolhe quem entra e quem sai.':'Só o dono da agenda escolhe quem entra e quem sai.'}</p>
    <div class="ag-sh">${AG.quem.map(q=>`<div class="ag-sh-i"><div class="av">${esc(((q.nome||q.email||'?').trim()[0]||'?').toUpperCase())}</div>
      <div><b>${esc(q.nome||q.email||'')}</b>${q.user_id===eu?' <span class="small muted">(você)</span>':''}<div class="small muted">${q.dono?'Dono da agenda':'Pode ver e editar'}${q.email?' · '+esc(q.email):''}</div></div>
      ${AG.dono&&!q.dono?`<button class="btn sm" data-agrm="${q.user_id}">Remover</button>`:''}</div>`).join('')}</div>
    ${AG.dono?`<div class="form-row mt" style="grid-template-columns:1fr auto;align-items:end">
      <label class="f">Compartilhar com<select class="inp" id="agUs"><option value="">Escolha uma pessoa do portal…</option>${us.map(u=>`<option value="${u.user_id}">${esc(u.nome||u.email)}${u.papel?' · '+esc(PAPEL_TXT[u.papel]||u.papel):''}</option>`).join('')}</select></label>
      <button class="btn pri" id="agAdd">Compartilhar</button></div>
      <p class="small muted">A pessoa precisa ter acesso ativo ao portal. A aba "Minha agenda" aparece para ela na próxima vez que entrar.</p>`:''}`,el=>{
    el.querySelector('#mX').onclick=fecharModal;
    const ad=el.querySelector('#agAdd'); if(ad) ad.onclick=async()=>{const uid=el.querySelector('#agUs').value;if(!uid){toast('Escolha uma pessoa.');return}
      if(await dbw(sb.rpc('agenda_compartilhar',{uid,ligar:true}),'Agenda compartilhada.')!==null){AG.carregado=false;fecharModal();await renderAgenda();agCompartilhar()}};
    el.querySelectorAll('[data-agrm]').forEach(b=>b.onclick=async()=>{const q=AG.quem.find(x=>x.user_id===b.dataset.agrm);
      if(!confirm(`Tirar o acesso de ${q&&q.nome||'esta pessoa'} à agenda?`))return;
      if(await dbw(sb.rpc('agenda_compartilhar',{uid:b.dataset.agrm,ligar:false}),'Acesso removido.')!==null){AG.carregado=false;fecharModal();await renderAgenda();agCompartilhar()}});
  });
}

function agEditar(ev,dia){
  const d=ev?agDia(ev.inicio):(dia||isoHoje());
  modal(`<h3>${ev?'Editar compromisso':'Novo compromisso'} <small><button class="btn sm" id="mX">Fechar</button></small></h3>
    <div class="form-row" style="grid-template-columns:1fr">
      <label class="f">Título<input class="inp" id="agT" value="${esc(ev?ev.titulo:'')}" placeholder="ex.: Reunião com o Lucas, visita ao Tatuapé"></label></div>
    <div class="form-row" style="grid-template-columns:1.3fr 1fr 1fr">
      <label class="f">Data<input type="date" class="inp" id="agD" value="${d}"></label>
      <label class="f">Início<input type="time" class="inp" id="agHi" value="${ev&&!ev.dia_inteiro?agHora(ev.inicio):'09:00'}"></label>
      <label class="f">Fim<input type="time" class="inp" id="agHf" value="${ev&&ev.fim&&!ev.dia_inteiro?agHora(ev.fim):''}"></label></div>
    <label class="f" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" id="agDT" ${ev&&ev.dia_inteiro?'checked':''}> Dia todo</label>
    <div class="form-row" style="grid-template-columns:1fr 1fr">
      <label class="f">Tipo<select class="inp" id="agTp">${Object.entries(AG_TIPO).map(([k,v])=>`<option value="${k}" ${(ev?ev.tipo:'compromisso')===k?'selected':''}>${v[0]}</option>`).join('')}</select></label>
      <label class="f">Loja (opcional)<select class="inp" id="agL"><option value="">—</option>${optLojas(LOJAS,ev?ev.loja_id:'')}</select></label></div>
    <label class="f">Local<input class="inp" id="agLc" value="${esc(ev&&ev.local||'')}" placeholder="endereço, link da reunião…"></label>
    <label class="f">Anotações<textarea class="inp" id="agNt" rows="3">${esc(ev&&ev.notas||'')}</textarea></label>
    ${ev?`<label class="f" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" id="agOk" ${ev.concluido?'checked':''}> Concluído</label>`:''}
    <div class="actions mt">${ev?'<button class="btn" id="agDel">Excluir</button>':''}<button class="btn pri" id="agSv">Salvar</button></div>`,el=>{
    el.querySelector('#mX').onclick=fecharModal;
    const dt=el.querySelector('#agDT'), sync=()=>{el.querySelector('#agHi').disabled=dt.checked;el.querySelector('#agHf').disabled=dt.checked}; dt.onchange=sync; sync();
    el.querySelector('#agSv').onclick=async()=>{
      const t=el.querySelector('#agT').value.trim(), dd=el.querySelector('#agD').value, di=dt.checked, hi=el.querySelector('#agHi').value||'09:00', hf=el.querySelector('#agHf').value;
      if(!t||!dd){toast('Informe o título e a data.');return}
      if(!di&&hf&&hf<=hi){toast('O fim precisa ser depois do início.');return}
      const o={titulo:t,inicio:agIso(dd,di?'00:00':hi),fim:di||!hf?null:agIso(dd,hf),dia_inteiro:di,tipo:el.querySelector('#agTp').value,loja_id:el.querySelector('#agL').value||null,
        local:el.querySelector('#agLc').value.trim()||null,notas:el.querySelector('#agNt').value.trim()||null,updated_at:new Date().toISOString()};
      if(ev){const ok=el.querySelector('#agOk');o.concluido=!!(ok&&ok.checked)} else o.criado_nome=(S.perfil&&S.perfil.nome||'').split(' ')[0]||null;
      const r=ev?await dbw(sb.from('agenda_eventos').update(o).eq('id',ev.id),'Compromisso salvo.'):await dbw(sb.from('agenda_eventos').insert(o),'Compromisso marcado.');
      if(r!==null){fecharModal();AG.dia=dd;AG.mes=ymOf(dd);AG.carregado=false;renderAgenda()}};
    const del=el.querySelector('#agDel'); if(del) del.onclick=async()=>{if(!confirm('Excluir este compromisso?'))return;
      if(await dbw(sb.from('agenda_eventos').delete().eq('id',ev.id),'Compromisso excluído.')!==null){fecharModal();AG.carregado=false;renderAgenda()}};
  });
}
