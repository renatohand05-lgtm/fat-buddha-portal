/* =====================================================================
   Contagem semanal e mensal das lojas: folha item a item da operação
   (mesmo modelo para semanal e mensal). O modelo de cada grupo de lojas
   fica em contagem_modelos; cada contagem em contagens_loja.
   Rascunho salva sozinho; finalizada trava para o gerente e vai para o Drive.
   ===================================================================== */
const CTG = {loja:null, tipo:'semanal', data:null, modelos:null, row:null, hist:[], ant:null, sujo:new Set(), timer:null, salvando:false, busca:'', pend:false, sec:null};

const ctgNum = v => {if(v==null)return null;const s=String(v).trim().replace(/\s/g,'').replace(',','.');if(s==='')return null;const n=+s;return isFinite(n)&&n>=0?n:NaN};
const ctgFmt = v => v==null||v===''?'':String(+(+v).toFixed(3)).replace('.',',');
const ctgUn = u => String(u||'').toLowerCase().replace('kilo','kg').replace('unidade','un.').replace('porção','porção');
const ctgItens = m => (m?m.secoes:[]).flatMap(s=>s.i.map(i=>Object.assign({sec:s.s},i)));
const ctgTem = v => !!v&&(v.f!=null||v.a!=null);
const ctgLojas = () => LOJAS.filter(l=>l.status!=='fechada'&&(P.veTudo||S.minhas.includes(l.id)));
const ctgModeloDe = l => (CTG.modelos||[]).find(m=>(m.lojas||[]).includes(l));
const ctgItensVal = () => (CTG.row&&CTG.row.itens)||{};

async function ctgCarregar(){
  if(!CTG.modelos){const {data,error}=await sb.from('contagem_modelos').select('*');if(error){toast('Não foi possível carregar a folha de contagem.');CTG.modelos=null;return false}CTG.modelos=data||[]}
  const [a,b]=await Promise.all([
    sb.from('contagens_loja').select('*').eq('loja_id',CTG.loja).eq('tipo',CTG.tipo).eq('data',CTG.data),
    sb.from('contagens_loja').select('id,loja_id,tipo,data,status,responsavel,obs,itens,fechada_em,updated_at').eq('loja_id',CTG.loja).order('data',{ascending:false}).limit(40)]);
  CTG.row=(a.data||[])[0]||null; CTG.hist=b.data||[];
  CTG.ant=CTG.hist.find(h=>h.status==='fechada'&&h.data<CTG.data)||CTG.hist.find(h=>h.status==='fechada'&&h.data===CTG.data&&h.tipo!==CTG.tipo)||null;
  CTG.sujo=new Set();
  return true;
}

async function renderContLoja(){
  const el=$('#cm-cont'), lojas=ctgLojas();
  if(!CTG.loja||!lojas.some(l=>l.id===CTG.loja)) CTG.loja=(lojas.find(l=>ctgModeloDe(l.id))||lojas.find(l=>l.id!=='brooklyn')||lojas[0]||{}).id||null;
  if(!CTG.data) CTG.data=isoHoje();
  if(!CTG.loja){el.innerHTML='<div class="card"><div class="empty">Nenhuma loja disponível para você.</div></div>';return}
  if(!(await ctgCarregar())){el.innerHTML='<div class="card"><div class="empty">Não foi possível carregar a folha de contagem. Tente de novo.</div></div>';return}
  const mod=ctgModeloDe(CTG.loja), r=CTG.row, fechada=r&&r.status==='fechada', pode=P.editar(CTG.loja), edita=pode&&!fechada;
  const itens=ctgItens(mod), V=ctgItensVal(), feitos=itens.filter(i=>ctgTem(V[i.k])).length;
  const top=`<div class="card ctg-top">
      <label class="f">Loja<select class="inp" id="ctgLoja">${optLojas(lojas,CTG.loja)}</select></label>
      <div class="f"><span>Tipo</span><div class="subnav" id="ctgTipo"><button data-t="semanal" class="${CTG.tipo==='semanal'?'on':''}">Semanal</button><button data-t="mensal" class="${CTG.tipo==='mensal'?'on':''}">Mensal</button></div></div>
      <label class="f">Data da contagem<input class="inp" type="date" id="ctgData" value="${CTG.data}"></label>
      <label class="f ctg-resp">Responsável<input class="inp" id="ctgResp" placeholder="Quem contou" value="${esc(r&&r.responsavel||'')}" ${edita?'':'disabled'}></label>
      <div class="ctg-st" id="ctgSt">${ctgStatusHtml()}</div>
    </div>`;
  if(!mod){
    el.innerHTML=top+`<div class="card mt"><div class="empty"><b>${esc(lojaNome(CTG.loja))}</b> terá uma folha de contagem própria, com o salão e os itens a mais da loja.<br>Assim que o modelo for enviado, ele aparece aqui.</div></div>`+ctgHistHtml();
    ctgLigar(null,[]);return}
  const secs=mod.secoes.map(s=>{const its=s.i,f=its.filter(i=>ctgTem(V[i.k])).length;return {s:s.s,obs:s.obs,its,f}});
  const pct=itens.length?Math.round(feitos/itens.length*100):0;
  const banner=fechada?`<div class="card mt ctg-fech"><div><span class="sem s-ok">Finalizada</span> em ${r.fechada_em?new Date(r.fechada_em).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):fmtD(r.data)}${r.responsavel?' · contada por <b>'+esc(r.responsavel)+'</b>':''}
      <div class="small muted">${P.gestor?'Para corrigir, reabra a contagem.':'Contagem travada. Se precisar corrigir, peça para a gestão reabrir.'}</div></div>${P.gestor&&pode?'<button class="btn" id="ctgReabrir">Reabrir para correção</button>':''}</div>`:
    !pode?`<div class="card mt"><div class="small muted">Você pode consultar esta contagem, mas não lançar nesta loja.</div></div>`:'';
  const prog=`<div class="ctg-bar" id="ctgBar">
      <div class="ctg-prog"><div class="ctg-pt"><b id="ctgPctN">${feitos}</b> de ${itens.length} itens contados <span class="muted" id="ctgPct">${pct}%</span></div><div class="ctg-pb"><i id="ctgPb" style="width:${pct}%"></i></div></div>
      <input class="inp ctg-busca" id="ctgBusca" type="search" placeholder="Buscar item" value="${esc(CTG.busca)}">
      <button class="btn sm ${CTG.pend?'on':''}" id="ctgPend" title="Mostrar só os itens ainda sem quantidade">Só pendentes</button>
      <div class="ctg-chips" id="ctgChips">${secs.map((s,k)=>`<button data-sec="${k}" class="${s.f===s.its.length?'ok':s.f?'meio':''}">${esc(s.s.charAt(0)+s.s.slice(1).toLowerCase())} <span>${s.f}/${s.its.length}</span></button>`).join('')}</div>
    </div>`;
  const ant=CTG.ant&&CTG.ant.itens||null;
  const antTxt=(i)=>{if(!ant)return '';const v=ant[i.k];if(!ctgTem(v))return '';return `antes: ${[v.f!=null?ctgFmt(v.f)+' '+ctgUn(i.f):'',v.a!=null&&i.a?ctgFmt(v.a)+' '+ctgUn(i.a):''].filter(Boolean).join(' + ')}`};
  const inp=(i,c,u)=>`<label class="ctg-in"><input class="inp" inputmode="decimal" autocomplete="off" data-k="${i.k}" data-c="${c}" value="${esc(ctgFmt((V[i.k]||{})[c]))}" ${edita?'':'disabled'} aria-label="${esc(i.n)} · ${esc(u)}"><em>${esc(ctgUn(u))}</em></label>`;
  const linha=i=>`<div class="ctg-it ${ctgTem(V[i.k])?'feito':''}" data-row="${i.k}" data-n="${esc(normTxt(i.n))}">
      <div class="ctg-nm"><b>${esc(i.n)}</b>${i.obs?`<span class="ctg-obs">${esc(i.obs)}</span>`:''}<span class="small muted ctg-ant">${esc(antTxt(i))}</span></div>
      <div class="ctg-q"><div class="ctg-cx"><span>Fechada</span>${inp(i,'f',i.f)}</div>${i.a?`<div class="ctg-cx"><span>Aberta</span>${inp(i,'a',i.a)}</div>`:'<div class="ctg-cx ctg-na"></div>'}</div>
    </div>`;
  const lista=secs.map((s,k)=>`<div class="card mt ctg-sec" id="ctgSec${k}" data-sec="${k}"><h3>${esc(s.s)} <small><span class="ctg-sf">${s.f}</span>/${s.its.length}${s.obs?' · '+esc(s.obs):''}</small></h3>
      <div class="ctg-head"><span>Item</span><span>Caixa fechada</span><span>Caixa aberta</span></div>${s.its.map(linha).join('')}<div class="empty ctg-vazio hidden">Nenhum item desta seção no filtro.</div></div>`).join('');
  const rodape=`<div class="card mt ctg-fim">
      <label class="f" style="flex:1;min-width:220px">Observações da contagem<input class="inp" id="ctgObs" placeholder="Avarias, itens em falta, ajustes" value="${esc(r&&r.obs||'')}" ${edita?'':'disabled'}></label>
      <div class="actions"><button class="btn" id="ctgPrint">Imprimir folha</button><button class="btn" id="ctgCsv">Exportar CSV</button>${edita?'<button class="btn pri" id="ctgFinal">Finalizar contagem</button>':''}</div>
    </div>`;
  el.innerHTML=top+banner+prog+lista+rodape+ctgHistHtml();
  ctgLigar(mod,itens);
  ctgFiltrar();
  $('#ctgBar').style.top=ctgTopo()+'px';
}

function ctgStatusHtml(){
  const r=CTG.row;
  if(CTG.salvando) return '<span class="sem s-neu">Salvando…</span>';
  if(CTG.sujo.size) return '<span class="sem s-warn">Alterações não salvas</span>';
  if(!r) return '<span class="sem s-neu">Nova contagem</span>';
  if(r.status==='fechada') return '<span class="sem s-ok">Finalizada</span>';
  return `<span class="sem s-neu">Rascunho salvo ${r.updated_at?new Date(r.updated_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):''}</span>`;
}
const ctgPintarSt = () => {const s=$('#ctgSt');if(s)s.innerHTML=ctgStatusHtml()};

function ctgHistHtml(){
  const h=CTG.hist, mod=ctgModeloDe(CTG.loja), tot=ctgItens(mod).length;
  return `<div class="card mt"><h3>Contagens de ${esc(lojaNome(CTG.loja))} <small>semanais e mensais · mais recentes primeiro</small></h3>
    ${h.length?`<div class="tbl-wrap" style="max-height:360px;overflow:auto"><table><tr><th>Data</th><th>Tipo</th><th>Situação</th><th>Responsável</th><th class="num">Itens contados</th><th></th></tr>
    ${h.map(x=>{const n=Object.values(x.itens||{}).filter(ctgTem).length;const atual=x.tipo===CTG.tipo&&x.data===CTG.data;
      return `<tr class="${atual?'ctg-atual':''}"><td><b>${fmtD(x.data)}</b></td><td>${x.tipo==='mensal'?'Mensal':'Semanal'}</td><td>${x.status==='fechada'?'<span class="sem s-ok">Finalizada</span>':'<span class="sem s-warn">Rascunho</span>'}</td><td>${esc(x.responsavel||'—')}</td><td class="num">${n}${tot?' / '+tot:''}</td>
      <td class="num">${atual?'<span class="small muted">aberta acima</span>':`<button class="btn sm" data-ctgab="${x.id}">Abrir</button>`} ${(x.status==='rascunho'&&P.excluir(x.loja_id))||(P.gestor&&P.excluir(x.loja_id))?`<button class="btn sm" data-ctgdel="${x.id}">Excluir</button>`:''}</td></tr>`}).join('')}</table></div>`
    :'<div class="empty">Nenhuma contagem lançada nesta loja ainda.</div>'}</div>`;
}

function ctgLigar(mod,itens){
  const el=$('#cm-cont');
  $('#ctgLoja').onchange=async()=>{await ctgSalvarJa();CTG.loja=$('#ctgLoja').value;renderContLoja()};
  $('#ctgData').onchange=async()=>{if(!$('#ctgData').value)return;await ctgSalvarJa();CTG.data=$('#ctgData').value;renderContLoja()};
  $$('#ctgTipo button').forEach(b=>b.onclick=async()=>{await ctgSalvarJa();CTG.tipo=b.dataset.t;renderContLoja()});
  el.querySelectorAll('[data-ctgab]').forEach(b=>b.onclick=async()=>{const x=CTG.hist.find(h=>h.id==b.dataset.ctgab);if(!x)return;await ctgSalvarJa();CTG.tipo=x.tipo;CTG.data=x.data;await renderContLoja();el.scrollIntoView({behavior:'smooth',block:'start'})});
  el.querySelectorAll('[data-ctgdel]').forEach(b=>b.onclick=()=>{const x=CTG.hist.find(h=>h.id==b.dataset.ctgdel);if(!x)return;
    modal(`<h3>Excluir contagem</h3><p>Excluir a contagem ${x.tipo} de <b>${fmtD(x.data)}</b> (${esc(lojaNome(x.loja_id))})? Esta ação não pode ser desfeita.</p>
      <div class="actions mt"><button class="btn" id="cdNo">Cancelar</button><button class="btn pri" id="cdOk">Excluir</button></div>`,m=>{
      m.querySelector('#cdNo').onclick=fecharModal;
      m.querySelector('#cdOk').onclick=async()=>{fecharModal();if(await dbw(sb.from('contagens_loja').delete().eq('id',x.id),'Contagem excluída.')){if(CTG.row&&CTG.row.id===x.id)CTG.row=null;renderContLoja()}}})});
  if(!mod) return;
  const r=CTG.row, edita=P.editar(CTG.loja)&&!(r&&r.status==='fechada');
  // digitação: valida, marca a linha, atualiza progresso e agenda o salvamento
  el.querySelectorAll('.ctg-in input').forEach(i=>{
    i.oninput=()=>{const v=ctgNum(i.value);i.classList.toggle('bad',Number.isNaN(v));if(Number.isNaN(v))return;
      const k=i.dataset.k,c=i.dataset.c;CTG.row=CTG.row||{itens:{},status:'rascunho'};const it=CTG.row.itens=CTG.row.itens||{};
      const o=Object.assign({},it[k]);o[c]=v;if(o.f==null&&o.a==null)delete it[k];else it[k]={f:o.f??null,a:o.a??null};
      CTG.sujo.add(k);ctgProgresso(itens,k);ctgAgendar()};
    i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const all=[...el.querySelectorAll('.ctg-in input:not(:disabled)')].filter(x=>x.offsetParent);const n=all[all.indexOf(i)+1];if(n){n.focus();n.select()}}};
    i.onfocus=()=>i.select();
  });
  const resp=$('#ctgResp'), obs=$('#ctgObs');
  [resp,obs].forEach(x=>x&&(x.oninput=()=>{if(!edita)return;CTG.row=CTG.row||{itens:{},status:'rascunho'};CTG.row[x===resp?'responsavel':'obs']=x.value;CTG.sujo.add('_meta');ctgAgendar()}));
  $('#ctgBusca').oninput=()=>{CTG.busca=$('#ctgBusca').value;ctgFiltrar()};
  $('#ctgPend').onclick=()=>{CTG.pend=!CTG.pend;$('#ctgPend').classList.toggle('on',CTG.pend);ctgFiltrar()};
  $$('#ctgChips button').forEach(b=>b.onclick=()=>{const s=$('#ctgSec'+b.dataset.sec);if(!s)return;const y=s.getBoundingClientRect().top+window.scrollY-($('#ctgBar').offsetHeight+ctgTopo()+8);window.scrollTo({top:y,behavior:'smooth'})});
  $('#ctgPrint').onclick=()=>ctgImprimir(mod);
  $('#ctgCsv').onclick=()=>{const V=ctgItensVal();csv(`contagem_${CTG.tipo}_${CTG.loja}_${CTG.data}.csv`,[['Data','Loja','Tipo','Seção','Item','Und. fechada','Qtd. fechada','Und. aberta','Qtd. aberta'],
    ...itens.map(i=>{const v=V[i.k]||{};return [fmtD(CTG.data),lojaNome(CTG.loja),CTG.tipo,i.sec,i.n,i.f,ctgFmt(v.f),i.a||'',ctgFmt(v.a)]})])};
  if($('#ctgFinal')) $('#ctgFinal').onclick=()=>ctgFinalizar(mod,itens);
  if($('#ctgReabrir')) $('#ctgReabrir').onclick=async()=>{
    if(await dbw(sb.from('contagens_loja').update({status:'rascunho'}).eq('id',CTG.row.id),'Contagem reaberta para correção.')) renderContLoja()};
}
const ctgTopo = () => {const s=document.querySelector('.side');return s&&getComputedStyle(s).position==='sticky'&&s.offsetWidth>=window.innerWidth-2?s.offsetHeight:0};

function ctgProgresso(itens,k){
  const V=ctgItensVal(), f=itens.filter(i=>ctgTem(V[i.k])).length, pct=itens.length?Math.round(f/itens.length*100):0;
  $('#ctgPctN').textContent=f; $('#ctgPct').textContent=pct+'%'; $('#ctgPb').style.width=pct+'%';
  const row=$('#cm-cont').querySelector(`[data-row="${k}"]`); if(row) row.classList.toggle('feito',ctgTem(V[k]));
  const sec=row&&row.closest('.ctg-sec'); if(sec){const ks=[...sec.querySelectorAll('[data-row]')].map(x=>x.dataset.row),n=ks.filter(x=>ctgTem(V[x])).length;
    sec.querySelector('.ctg-sf').textContent=n; const b=$(`#ctgChips button[data-sec="${sec.dataset.sec}"]`); if(b){b.querySelector('span').textContent=`${n}/${ks.length}`;b.className=n===ks.length?'ok':n?'meio':''}}
}
function ctgFiltrar(){
  const q=normTxt(CTG.busca), V=ctgItensVal();
  $$('#cm-cont .ctg-sec').forEach(s=>{let vis=0;s.querySelectorAll('[data-row]').forEach(r=>{const ok=(!q||r.dataset.n.includes(q))&&(!CTG.pend||!ctgTem(V[r.dataset.row]));r.classList.toggle('hidden',!ok);if(ok)vis++});
    s.querySelector('.ctg-vazio').classList.toggle('hidden',vis>0);s.classList.toggle('ctg-sec-off',!vis&&(!!q||CTG.pend))});
}

/* ---------- salvamento automático do rascunho ---------- */
function ctgAgendar(){clearTimeout(CTG.timer);ctgPintarSt();CTG.timer=setTimeout(()=>ctgSalvar(),1200)}
async function ctgSalvarJa(){clearTimeout(CTG.timer);if(CTG.sujo.size)await ctgSalvar()}
async function ctgSalvar(extra){
  if(CTG.salvando){CTG.timer=setTimeout(()=>ctgSalvar(extra),600);return false}
  const loja=CTG.loja,tipo=CTG.tipo,data=CTG.data,mod=ctgModeloDe(loja);if(!mod)return false;
  if(!CTG.sujo.size&&!extra) return true;
  CTG.salvando=true;ctgPintarSt();
  const sujo=[...CTG.sujo];CTG.sujo=new Set();
  try{
    // junta com o que já está no banco (outra pessoa pode estar contando outra seção ao mesmo tempo)
    const {data:cur,error:e1}=await sb.from('contagens_loja').select('*').eq('loja_id',loja).eq('tipo',tipo).eq('data',data);
    if(e1) throw e1;
    const srv=(cur||[])[0];
    if(srv&&srv.status==='fechada'&&!P.gestor){toast('Esta contagem já foi finalizada por outra pessoa.');CTG.salvando=false;renderContLoja();return false}
    const loc=CTG.row||{}, itens=Object.assign({},srv&&srv.itens||{});
    sujo.filter(k=>k!=='_meta').forEach(k=>{const v=(loc.itens||{})[k];if(ctgTem(v))itens[k]=v;else delete itens[k]});
    const o={loja_id:loja,modelo_id:mod.id,tipo,data,itens,
      responsavel:sujo.includes('_meta')?(String(loc.responsavel||'').trim()||null):(srv?srv.responsavel:(String(loc.responsavel||'').trim()||null)),
      obs:sujo.includes('_meta')?(String(loc.obs||'').trim()||null):(srv?srv.obs:(String(loc.obs||'').trim()||null)),
      status:srv?srv.status:'rascunho'};
    Object.assign(o,extra||{});
    const {data:salvo,error}=await sb.from('contagens_loja').upsert(o,{onConflict:'loja_id,tipo,data'}).select();
    if(error) throw error;
    // só atualiza a tela se o usuário ainda está na mesma contagem
    if(CTG.loja===loja&&CTG.tipo===tipo&&CTG.data===data){
      const nv=(salvo||[])[0]||o; const pend=CTG.sujo, li=(CTG.row&&CTG.row.itens)||{};
      CTG.row=Object.assign({},nv,{itens:Object.assign({},nv.itens)});
      pend.forEach(k=>{if(k==='_meta'){CTG.row.responsavel=loc.responsavel;CTG.row.obs=loc.obs}else if(ctgTem(li[k]))CTG.row.itens[k]=li[k];else delete CTG.row.itens[k]});
    }
    CTG.salvando=false;ctgPintarSt();return true;
  }catch(err){
    sujo.forEach(k=>CTG.sujo.add(k));CTG.salvando=false;ctgPintarSt();
    const m=err&&err.message||'';toast(/row-level|permission|42501/i.test(m)?'Sem permissão para lançar nesta loja.':/finalizada/i.test(m)?m:'Não foi possível salvar a contagem: '+m);
    return false;
  }
}

/* ---------- finalizar ---------- */
async function ctgFinalizar(mod,itens){
  const resp=String($('#ctgResp').value||'').trim();
  if(!resp){toast('Preencha quem fez a contagem.');$('#ctgResp').focus();return}
  if($('#cm-cont').querySelector('.ctg-in input.bad')){toast('Corrija as quantidades em vermelho (use só números).');return}
  const V=ctgItensVal(), falta=itens.filter(i=>!ctgTem(V[i.k]));
  const concluir=async zerar=>{
    fecharModal();
    if(zerar){CTG.row=CTG.row||{itens:{},status:'rascunho'};CTG.row.itens=CTG.row.itens||{};falta.forEach(i=>{CTG.row.itens[i.k]={f:0,a:null};CTG.sujo.add(i.k)})}
    CTG.row=CTG.row||{itens:{}};CTG.row.responsavel=resp;CTG.row.obs=$('#ctgObs').value;CTG.sujo.add('_meta');
    clearTimeout(CTG.timer);
    if(!(await ctgSalvar({status:'fechada'}))) return;
    toast('Contagem finalizada.');
    const Vf=ctgItensVal(), ant=CTG.ant&&CTG.ant.itens||{};
    const linhas=itens.map(i=>{const v=Vf[i.k]||{},a=ant[i.k]||{};return [CTG.data,lojaNome(CTG.loja),CTG.tipo==='mensal'?'Mensal':'Semanal',i.sec,i.n,i.f,v.f??null,i.a||'',v.a??null,a.f??null,a.a??null]});
    const zerados=itens.filter(i=>{const v=Vf[i.k]||{};return !(+v.f)&&!(+v.a)});
    filaDrive({tipo:'contagem_loja',loja_id:CTG.loja,ref:`ctg|${CTG.loja}|${CTG.tipo}|${CTG.data}`,mes:ymOf(CTG.data),aba:'Contagem de estoque',
      titulo:`Contagem ${CTG.tipo} · ${lojaNome(CTG.loja)} · ${fmtD(CTG.data)}`,
      colunas:['Data','Loja','Tipo','Seção','Item','Und. fechada','Qtd. fechada','Und. aberta','Qtd. aberta','Anterior fechada','Anterior aberta'],linhas,
      resumo:{'Itens na folha':itens.length,'Itens com estoque':itens.length-zerados.length,'Itens zerados':zerados.length,'Responsável':resp},
      destaques:[zerados.length?`${zerados.length} itens sem estoque: ${zerados.slice(0,12).map(i=>i.n).join(', ')}${zerados.length>12?'…':''}`:null,$('#ctgObs').value?'Observações: '+$('#ctgObs').value:null].filter(Boolean)});
    renderContLoja();
  };
  if(!falta.length){
    modal(`<h3>Finalizar contagem</h3><p>Todos os ${itens.length} itens foram contados. Depois de finalizar, só a gestão consegue alterar ou reabrir.</p>
      <div class="actions mt"><button class="btn" id="cfNo">Voltar</button><button class="btn pri" id="cfOk">Finalizar</button></div>`,m=>{m.querySelector('#cfNo').onclick=fecharModal;m.querySelector('#cfOk').onclick=()=>concluir(false)});
    return}
  const porSec={};falta.forEach(i=>(porSec[i.sec]=porSec[i.sec]||[]).push(i.n));
  modal(`<h3>Faltam ${falta.length} ${falta.length===1?'item':'itens'} sem quantidade</h3>
    <p class="small muted">Confira se esses itens estão mesmo zerados na loja. Depois de finalizar, só a gestão consegue alterar ou reabrir.</p>
    <div class="ctg-falta">${Object.entries(porSec).map(([s,ns])=>`<div><b>${esc(s)}</b> <span class="muted">(${ns.length})</span><div class="small muted">${ns.slice(0,8).map(esc).join(' · ')}${ns.length>8?' · …':''}</div></div>`).join('')}</div>
    <div class="actions mt"><button class="btn" id="cfVer">Voltar e conferir</button><button class="btn pri" id="cfZero">Finalizar considerando zero</button></div>`,m=>{
    m.querySelector('#cfVer').onclick=()=>{fecharModal();CTG.pend=true;$('#ctgPend').classList.add('on');ctgFiltrar();const p=$('#cm-cont .ctg-sec:not(.ctg-sec-off)');if(p)window.scrollTo({top:p.getBoundingClientRect().top+window.scrollY-($('#ctgBar').offsetHeight+ctgTopo()+8),behavior:'smooth'})};
    m.querySelector('#cfZero').onclick=()=>concluir(true)});
}

/* ---------- folha para imprimir (em branco ou preenchida) ---------- */
function ctgImprimir(mod){
  const V=ctgItensVal(), r=CTG.row;
  const w=window.open('','_blank');if(!w){toast('Libere pop-ups para imprimir.');return}
  w.document.write(`<html><head><title>Contagem ${esc(lojaNome(CTG.loja))} ${fmtD(CTG.data)}</title><style>body{font-family:Arial,sans-serif;margin:20px;color:#111}h1{font-size:18px;margin:0}h2{font-size:12px;margin:14px 0 4px;background:#eee;padding:5px 8px;text-transform:uppercase}table{width:100%;border-collapse:collapse;font-size:11px;page-break-inside:auto}tr{page-break-inside:avoid}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left}td.q{width:70px;text-align:right;font-weight:bold}td.u{width:80px;color:#444}.s{color:#555;font-size:12px;margin-top:4px}.o{font-weight:normal;text-transform:none;color:#555}</style></head><body>
    <h1>Fat Buddha · Contagem ${CTG.tipo} · ${esc(lojaNome(CTG.loja))}</h1>
    <div class="s">Data: ${fmtD(CTG.data)} · Responsável: ${esc(r&&r.responsavel||'____________________')}${r&&r.status==='fechada'?' · finalizada':''}</div>
    ${mod.secoes.map(s=>`<h2>${esc(s.s)}${s.obs?` <span class="o">(${esc(s.obs)})</span>`:''}</h2><table><tr><th>Item</th><th colspan="2">Caixa fechada</th><th colspan="2">Caixa aberta</th></tr>
      ${s.i.map(i=>{const v=V[i.k]||{};return `<tr><td>${esc(i.n)}${i.obs?` <i>(${esc(i.obs)})</i>`:''}</td><td class="u">${esc(i.f)}</td><td class="q">${ctgFmt(v.f)}</td><td class="u">${esc(i.a||'—')}</td><td class="q">${i.a?ctgFmt(v.a):''}</td></tr>`}).join('')}</table>`).join('')}
    ${r&&r.obs?`<div class="s"><b>Observações:</b> ${esc(r.obs)}</div>`:''}
    <script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();
}

// sai da tela com alteração pendente: tenta salvar antes
window.addEventListener('beforeunload',e=>{if(CTG.sujo.size){ctgSalvar();e.preventDefault();e.returnValue=''}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&CTG.sujo.size)ctgSalvarJa()});
