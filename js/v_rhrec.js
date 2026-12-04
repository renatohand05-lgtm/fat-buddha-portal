/* =====================================================================
   RH · recrutamento e destaque do mês — espelho das planilhas do RH
   (RH - Funcionários, RH - Destaque do Mês e VAGAS FAT BUDDHA), atualizado todo dia
   ===================================================================== */
const RR_ALERTA = d => d==null?['—','neu']:d>20?['Crítica','bad']:d>10?['Atenção','warn']:['No prazo','ok'];
const RR_PRIO = p => !p?'':/URG/i.test(p)?'<span class="sem s-bad" style="min-width:0">Urgência máxima</span>':/ALTA/i.test(p)?'<span class="sem s-warn" style="min-width:0">Alta</span>':`<span class="tag">${esc(p)}</span>`;
const rrNome = u => u==='matriz'?'Matriz':lojaNome(u);
const RR_W={nivel:'nível',lider:'líder',junior:'júnior',jr:'júnior',producao:'produção',escritorio:'escritório',intermediario:'intermediário',expedicao:'expedição'};
/* "COZINHEIRO NIVEL A" → "Cozinheiro nível A"; nomes próprios ficam com iniciais maiúsculas */
const rrCap = (t,nome) => {if(!t)return '';let pv='';return String(t).trim().toLowerCase().split(/\s+/).map((w,i)=>{w=RR_W[w]||w;
  if(/^(i|ii|iii|iv)$/.test(w))w=w.toUpperCase();else if(/^[abcd]$/.test(w)&&/^(nível|líder)$/.test(pv))w=w.toUpperCase();else if(nome&&!/^(de|da|do|dos|das|e)$/.test(w)||i===0)w=w[0].toUpperCase()+w.slice(1);pv=w.toLowerCase();return w}).join(' ')};
/* unidades da seleção do RH (Matriz entra em "todas") */
function rrUnis(){const v=$('#rhLoja').value;return v==='todas'?LOJAS.map(l=>l.id).concat(P.veTudo?['matriz']:[]):[v]}
const rrVagas = () => (S.db.rh_vagas_rh||[]);
const rrAbertas = us => rrVagas().filter(v=>us.includes(v.unidade)&&!v.fechamento&&!/aviso/i.test(v.situacao||''));
const rrAviso = us => rrVagas().filter(v=>us.includes(v.unidade)&&/aviso/i.test(v.situacao||'')&&!v.fechamento);
const rrFechadas = us => rrVagas().filter(v=>us.includes(v.unidade)&&v.fechamento&&v.abertura&&v.fechamento>=v.abertura);
const rrDias = v => v.abertura&&v.abertura<=isoHoje()?diasEntre(v.abertura):0;

function rhRec(){
  const us=rrUnis(), ab=rrAbertas(us), av=rrAviso(us), fe=rrFechadas(us), cfgP=(cfg('rh_planilha')||{}), pn=cfgP.painel||{};
  const hoje=isoHoje(), em15=av.filter(v=>v.ultimo_dia&&v.ultimo_dia>=hoje&&diasEntre(hoje,v.ultimo_dia)<=15);
  const crit=ab.filter(v=>rrDias(v)>20), tmf=fe.filter(v=>diasEntre(v.abertura,v.fechamento)>0);
  const rs=(S.db.rh_recrutamento||[]).filter(r=>us.includes(r.unidade)), sem=uniq(rs.filter(r=>r.entrevistas!=null).map(r=>r.semana)).sort().slice(-4), r4=rs.filter(r=>sem.includes(r.semana));
  const ent=sum(r4,r=>r.entrevistas||0), tes=sum(r4,r=>r.testes||0), apr=sum(r4,r=>r.aprovados||0), adm=sum(r4,r=>r.admitidos||0);
  $('#rrKpis').innerHTML=
    kpi('Vagas abertas no RH',ab.length,'int',`${crit.length} há mais de 20 dias`)+
    kpi('Saem em até 15 dias',em15.length,'int',av.length?`${av.length} em aviso prévio`:'ninguém em aviso')+
    kpi('Média de dias em aberto',ab.length?sum(ab,rrDias)/ab.length:null,'int','dias, vagas abertas hoje')+
    kpi('Tempo médio de fechamento',tmf.length?sum(tmf,v=>diasEntre(v.abertura,v.fechamento))/tmf.length:null,'int',tmf.length?`dias · ${tmf.length} vagas fechadas`:'sem histórico')+
    kpi('Entrevistas · 4 semanas',r4.length?ent:null,'int',r4.length?`${tes} testes · ${adm} admitidos`:'sem registro semanal')+
    kpi('Aprovação nos testes',tes?apr/tes*100:null,'pct1',tes?`${apr} aprovados de ${tes} testes`:'sem testes no período',tes?apr/tes*100:null);
  animateKpis($('#rrKpis'));
  $('#rrAtual').textContent=cfgP.importado_em?`planilhas do RH · atualizado em ${fmtD(cfgP.importado_em.slice(0,10))} às ${cfgP.importado_em.slice(11,16)}`:'';

  // painel por loja (no formato da planilha de vagas)
  const lin=us.map(u=>{const a=rrAbertas([u]),w=rrAviso([u]),f=rrFechadas([u]).filter(v=>diasEntre(v.abertura,v.fechamento)>0),p=pn[u]||{};
    const atv=u==='matriz'?people().filter(x=>!x.loja_id).length:people().filter(x=>x.loja_id===u).length;
    return {u,cad:p.cadeiras??null,atv,av:w.length,ab:a.length,s15:w.filter(v=>v.ultimo_dia&&v.ultimo_dia>=hoje&&diasEntre(hoje,v.ultimo_dia)<=15).length,m20:a.filter(v=>rrDias(v)>20).length,
      md:a.length?sum(a,rrDias)/a.length:null,tf:f.length?sum(f,v=>diasEntre(v.abertura,v.fechamento))/f.length:null}}).filter(x=>x.cad!=null||x.ab||x.atv);
  $('#tRrPainel').innerHTML=lin.length?`<tr><th>Unidade</th><th class="num">Cadeiras no quadro</th><th class="num">Ativos no portal</th><th class="num">Em aviso</th><th class="num">Vagas abertas</th><th class="num">Saem em até 15 dias</th><th class="num">Abertas há +20 dias</th><th class="num">Média de dias em aberto</th><th class="num">Tempo médio de fechamento</th></tr>`+
    lin.map(x=>`<tr><td><b>${esc(rrNome(x.u))}</b></td><td class="num">${x.cad??'—'}</td><td class="num">${x.cad?`<span class="sem s-${x.atv>=x.cad?'ok':x.atv>=x.cad*.8?'warn':'bad'}" style="min-width:0">${x.atv}</span>`:x.atv}</td>
      <td class="num">${x.av||'—'}</td><td class="num"><b>${x.ab||'—'}</b></td><td class="num">${x.s15?`<span class="sem s-warn" style="min-width:0">${x.s15}</span>`:'—'}</td>
      <td class="num">${x.m20?`<span class="sem s-bad" style="min-width:0">${x.m20}</span>`:'—'}</td><td class="num">${x.md!=null?nf0.format(x.md)+' dias':'—'}</td><td class="num">${x.tf!=null?nf0.format(x.tf)+' dias':'—'}</td></tr>`).join('')
    :'<tr><td><div class="empty">Sem dados da planilha de vagas para esta seleção.</div></td></tr>';

  // vagas abertas e avisos
  const ord=v=>(/URG/i.test(v.prioridade||'')?0:/ALTA/i.test(v.prioridade||'')?1:2)*1000-rrDias(v);
  $('#tRrVagas').innerHTML=(ab.length||av.length)?`<tr><th>Unidade</th><th>Cargo</th><th>Área · turno</th><th>Aberta em</th><th class="num">Dias em aberto</th><th>Alerta</th><th>Prioridade</th><th>Observação</th></tr>`+
    av.sort((a,b)=>(a.ultimo_dia||'').localeCompare(b.ultimo_dia||'')).map(v=>{const f=v.ultimo_dia?diasEntre(hoje,v.ultimo_dia):null, ja=v.ultimo_dia&&v.ultimo_dia<hoje;
      return `<tr><td>${esc(rrNome(v.unidade))}</td><td><b>${esc(rrCap(v.cargo))}</b><div class="small muted">no lugar de ${esc(rrCap(v.nome,1))}</div></td><td class="small">${esc([rrCap(v.area),rrCap(v.turno)].filter(Boolean).join(' · '))}</td>
        <td>${v.ultimo_dia?`último dia ${fmtD(v.ultimo_dia)}`:'—'}</td><td class="num">—</td><td><span class="sem s-${ja?'bad':f<=15?'warn':'neu'}" style="min-width:0">${ja?'Saída já passou':'Em aviso · faltam '+f+' dia'+(f===1?'':'s')}</span></td><td>${RR_PRIO(v.prioridade)}</td><td class="small">${esc(v.obs||'')}</td></tr>`}).join('')+
    ab.sort((a,b)=>ord(a)-ord(b)).map(v=>{const d=rrDias(v),al=RR_ALERTA(d);
      return `<tr><td>${esc(rrNome(v.unidade))}</td><td><b>${esc(rrCap(v.cargo))}</b></td><td class="small">${esc([rrCap(v.area),rrCap(v.turno)].filter(Boolean).join(' · '))}</td>
        <td>${v.abertura?fmtD(v.abertura):'—'}</td><td class="num"><b>${d}</b></td><td><span class="sem s-${al[1]}" style="min-width:0">${al[0]}</span></td><td>${RR_PRIO(v.prioridade)}</td><td class="small">${esc(v.obs||'')}</td></tr>`}).join('')
    :'<tr><td><div class="empty">Nenhuma vaga aberta na planilha do RH para esta seleção.</div></td></tr>';

  // contratações recentes (vagas fechadas)
  const rec=fe.slice().sort((a,b)=>b.fechamento.localeCompare(a.fechamento)).filter(v=>v.nome&&diasEntre(v.abertura,v.fechamento)>0).slice(0,12);
  $('#tRrFech').innerHTML=rec.length?`<tr><th>Fechada em</th><th>Unidade</th><th>Quem entrou</th><th>Cargo</th><th class="num">Dias para fechar</th></tr>`+
    rec.map(v=>`<tr><td>${fmtD(v.fechamento)}</td><td>${esc(rrNome(v.unidade))}</td><td><b>${esc(rrCap(v.nome,1))}</b></td><td>${esc(rrCap(v.cargo))}</td><td class="num">${diasEntre(v.abertura,v.fechamento)}</td></tr>`).join('')
    :'<tr><td><div class="empty">Sem vagas fechadas com data de abertura.</div></td></tr>';

  // funil semanal
  const ws=uniq(rs.map(r=>r.semana)).sort().slice(-12), ag=k=>ws.map(w=>{const x=rs.filter(r=>r.semana===w&&r[k]!=null);return x.length?sum(x,r=>r[k]):null});
  if(ws.length) mk('cRrFunil',{type:'bar',data:{labels:ws.map(w=>fmtD(w).slice(0,5)),datasets:[
    {label:'Entrevistas',data:ag('entrevistas'),backgroundColor:'rgba(238,219,202,.55)',borderRadius:4},
    {label:'Testes',data:ag('testes'),backgroundColor:'rgba(242,179,61,.85)',borderRadius:4},
    {label:'Aprovados',data:ag('aprovados'),backgroundColor:'rgba(79,156,240,.9)',borderRadius:4},
    {label:'Admitidos',data:ag('admitidos'),backgroundColor:'rgba(63,197,142,.9)',borderRadius:4},
    {type:'line',label:'Vagas em aberto',data:ag('abertas'),borderColor:C.red,backgroundColor:C.red,borderWidth:2,pointRadius:3,tension:.3}]},
    options:{interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'}},scales:{y:{grid:{color:C.grid},border:{display:false},ticks:{precision:0}},x:xG}}});
  else noData('cRrFunil','Sem indicadores semanais de recrutamento nesta seleção.');
  const rw=ws.slice().reverse().map(w=>{const x=rs.filter(r=>r.semana===w),s=k=>x.some(r=>r[k]!=null)?sum(x,r=>r[k]||0):null;return {w,ab:s('abertas'),fe:s('fechadas'),en:s('entrevistas'),te:s('testes'),ap:s('aprovados'),ad:s('admitidos'),obs:x.map(r=>r.obs?(us.length>1?rrNome(r.unidade)+': ':'')+r.obs:'').filter(Boolean).join(' · ')}});
  const pc=(a,b)=>a!=null&&b?nf0.format(a/b*100)+'%':'—';
  $('#tRrSem').innerHTML=rw.length?`<tr><th>Semana (sexta)</th><th class="num">Vagas em aberto</th><th class="num">Fechadas</th><th class="num">Entrevistas</th><th class="num">Testes</th><th class="num">% comparecimento</th><th class="num">Aprovados</th><th class="num">% aprovação</th><th class="num">Admitidos</th><th>Observação</th></tr>`+
    rw.map(r=>`<tr><td>${fmtD(r.w)}</td><td class="num">${r.ab??'—'}</td><td class="num">${r.fe??'—'}</td><td class="num">${r.en??'—'}</td><td class="num">${r.te??'—'}</td><td class="num">${pc(r.te,r.en)}</td><td class="num">${r.ap??'—'}</td><td class="num">${pc(r.ap,r.te)}</td><td class="num">${r.ad??'—'}</td><td class="small">${esc(r.obs)}</td></tr>`).join('')
    :'<tr><td><div class="empty">Sem indicadores semanais.</div></td></tr>';
}

/* destaque do mês: card no Quadro de pessoal */
function rhDestaques(){
  const el=$('#rhDestaques'); if(!el) return;
  const us=rrUnis(), ds=(S.db.rh_destaques||[]).filter(d=>us.includes(d.unidade));
  if(!ds.length){el.innerHTML='<div class="empty">Nenhum destaque do mês registrado para esta seleção.</div>';return}
  const ms=uniq(ds.map(d=>d.mes)).sort().slice(-6), ult=ms.at(-1), uu=us.filter(u=>ds.some(d=>d.unidade===u));
  const cel=(u,m)=>{const d=ds.find(x=>x.unidade===u&&x.mes===m);return d?`<b>${esc(d.nome)}</b>`:'<span class="muted">—</span>'};
  el.innerHTML=`<div class="rr-dest">${uu.map(u=>{const d=ds.filter(x=>x.unidade===u).sort((a,b)=>b.mes.localeCompare(a.mes))[0], n=ds.filter(x=>x.unidade===u&&x.nome===d.nome).length;
      return `<div class="rr-d1"><span class="small muted">${esc(rrNome(u))} · ${mesTxt(d.mes)}</span><b>⭐ ${esc(d.nome)}</b>${n>1?`<span class="small muted">${n}× destaque no ano</span>`:''}</div>`}).join('')}</div>
    <div class="tbl-wrap mt"><table><tr><th>Unidade</th>${ms.map(m=>`<th>${mesTxt(m)}</th>`).join('')}</tr>${uu.map(u=>`<tr><td><b>${esc(rrNome(u))}</b></td>${ms.map(m=>`<td>${cel(u,m)}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="small muted" style="margin-top:8px">Vem da planilha "RH - Destaque do Mês"${ult<ymOf(isoHoje())?`; o último mês definido é ${mesTxt(ult)}`:''}.</p>`;
}
