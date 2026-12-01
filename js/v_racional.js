/* =====================================================================
   Racional de escalas (planilha RACIONAL_DE_ESCALAS): cobertura mínima por
   função e turno, gerente coringa, líder excedente na cozinha, diárias de
   freela necessárias e quadro ideal × atual. Parâmetros em config.escala_racional.
   ===================================================================== */
const RC_F={coz:'Cozinha',lid:'Liderança',exp:'Expedição',ger:'Gerente'}, RC_T={D:'Diurno',N:'Noturno'};
const RC_DIAS=['seg','ter','qua','qui','sex','sab','dom'], RC_DC={dom:'Dom',seg:'Seg',ter:'Ter',qua:'Qua',qui:'Qui',sex:'Sex',sab:'Sáb'};
const RC_CFG=()=>Object.assign({minimos:{},ideal:{},gerente_turno:'N',intermediario_turno:'D',coringa:['lid','exp','coz'],diaria_freela:0},cfg('escala_racional')||{});
const rcMin=(loja)=>{const m=RC_CFG().minimos[loja];return m||{coz:{D:2,N:3},lid:{D:1,N:1},exp:{D:1,N:1}}};

// função da linha da escala no racional
function rcFunc(l){const c=esColab(l.colaborador_id),t=esNorm((l.funcao||'')+' '+(c?(c.cargo_folha||c.cargo||''):'')+' '+(l.posicao||''));
  if(/freelancer/i.test(l.vinculo||''))return null;
  if(/coordenador.*exped/.test(t))return 'exp';
  const k=esCat(l);if(k==='Líder')return 'lid';if(k==='Gerente')return 'ger';
  if(l.setor==='Cozinha')return 'coz';if(l.setor==='Expedição')return 'exp';return null}
// turnos que a pessoa cobre no dia: D (entra antes das 12h, inclui intermediário) e/ou N (entra a partir das 12h ou fica até a noite numa dobra)
function rcTurnos(l,t,f){const C=RC_CFG();if(f==='ger')return [C.gerente_turno||'N'];
  if(t.ini<12*60){const r=[C.intermediario_turno||'D'];if(/\(D\)/i.test(t.raw||'')||t.fim>=22*60)r.push('N');return [...new Set(r)]}return ['N']}

// cobertura de um dia (chave wNdia) e as faltas depois de aplicar as regras do racional
function rcDia(e,ls,k,cen){
  const M=rcMin(e.unidade),C=RC_CFG(),cnt={coz:{D:0,N:0},lid:{D:0,N:0},exp:{D:0,N:0},ger:{D:0,N:0}};
  ls.forEach(l=>{if(cen==='atual'&&l.vinculo==='Vaga aberta')return;const f=rcFunc(l);if(!f)return;const raw=(l.dias||{})[k],t=esTurno(raw);if(t.t!=='trab')return;t.raw=raw;rcTurnos(l,t,f).forEach(T=>cnt[f][T]++)});
  const out={};
  ['D','N'].forEach(T=>{let coz=cnt.coz[T],lid=cnt.lid[T],exp=cnt.exp[T],ger=cnt.ger[T];
    const mL=(M.lid||{})[T]||0,mE=(M.exp||{})[T]||0,mC=(M.coz||{})[T]||0;
    if(lid>mL){coz+=lid-mL;lid=mL}                         // líder excedente conta como cozinha
    const v={lid:()=>mL-lid,exp:()=>mE-exp,coz:()=>mC-coz};
    (C.coringa||['lid','exp','coz']).forEach(f=>{while(ger>0&&v[f]()>0){ger--;if(f==='lid')lid++;else if(f==='exp')exp++;else coz++}}); // gerente coringa
    out[T]={raw:{coz:cnt.coz[T],lid:cnt.lid[T],exp:cnt.exp[T],ger:cnt.ger[T]},coz,lid,exp,min:{coz:mC,lid:mL,exp:mE},
      fCoz:Math.max(0,mC-coz),fExp:Math.max(0,mE-exp),semLider:lid<mL}});
  return out}
function rcSemana(e,ls,w,cen){const dias=RC_DIAS.map(d=>({d,k:`w${w}${d}`,r:rcDia(e,ls,`w${w}${d}`,cen)}));
  const tot=dias.reduce((a,x)=>{['D','N'].forEach(T=>{a.coz+=x.r[T].fCoz;a.exp+=x.r[T].fExp;a.sl+=x.r[T].semLider?1:0});return a},{coz:0,exp:0,sl:0});
  return {dias,tot}}
function rcCiclo(e,ls,cen){const ws=[1,2,3,4].map(w=>rcSemana(e,ls,w,cen).tot),m=k=>ws.reduce((a,x)=>a+x[k],0)/4;return {coz:m('coz'),exp:m('exp'),sl:m('sl'),ws}}
const rcN=v=>Number.isInteger(v)?String(v):v.toFixed(1).replace('.',',');

// ---------- card da loja: cobertura da semana escolhida ----------
function rcCardHtml(e,ls,w,sem){
  if(!esC4(e)||!RC_CFG().minimos[e.unidade])return '';
  const cen=ES.rcen||'atual',S_=rcSemana(e,ls,w,cen),C=RC_CFG(),di=+C.diaria_freela||0,tot=S_.tot.coz+S_.tot.exp;
  const cic=rcCiclo(e,ls,cen),mes=(cic.coz+cic.exp)*52/12;
  const dt=d=>sem?esAddD(sem,RC_DIAS.indexOf(d)):null;
  const cel=(x,f,T)=>{const v=x.r[T][f],m=x.r[T].min[f],raw=x.r[T].raw[f],b=v<m;return `<td class="num rc-c ${b?'bad':v>m?'mais':'ok'}" title="${raw} escalados${f!=='lid'&&v!==raw?' (com gerente/líder cobrindo)':''} · mínimo ${m}">${v}<small>/${m}</small></td>`};
  const linhas=[['coz','D'],['coz','N'],['lid','D'],['lid','N'],['exp','D'],['exp','N']].map(([f,T])=>`<tr><th>${RC_F[f]} <small>${RC_T[T].toLowerCase()}</small></th>${S_.dias.map(x=>cel(x,f,T)).join('')}</tr>`).join('');
  const fr=S_.dias.map(x=>{const c=x.r.D.fCoz+x.r.N.fCoz,ex=x.r.D.fExp+x.r.N.fExp;return `<td class="num ${c+ex?'rc-fr':''}">${c+ex?`<b>${c+ex}</b><small>${[c?c+' coz.':'',ex?ex+' exp.':''].filter(Boolean).join(' · ')}</small>`:'—'}</td>`}).join('');
  const sl=S_.dias.map(x=>{const t=['D','N'].filter(T=>x.r[T].semLider);return `<td class="num ${t.length?'rc-sl':''}">${t.length?t.map(T=>T==='D'?'dia':'noite').join(' + '):'—'}</td>`}).join('');
  return `<div class="card mt rc-card"><h3>Racional de cobertura <small>mínimo por função e turno · gerente cobre liderança, depois expedição e cozinha · líder a mais conta como cozinha</small>
    <span class="subnav rc-cen" id="rcCen"><button data-c="atual" class="${cen==='atual'?'on':''}" title="Só quem já está contratado">Equipe de hoje</button><button data-c="ideal" class="${cen==='ideal'?'on':''}" title="Com as vagas da escala preenchidas">Com as vagas preenchidas</button></span></h3>
    <div class="rc-kpi"><div><b>${tot}</b><span>diárias de freela na semana</span><small>${S_.tot.coz} cozinha · ${S_.tot.exp} expedição</small></div>
      <div><b>${rcN(mes)}</b><span>diárias por mês (média do rodízio)</span><small>${di?'≈ '+brl(mes*di)+' por mês':'defina o valor da diária'}</small></div>
      <div class="${S_.tot.sl?'bad':''}"><b>${S_.tot.sl}</b><span>turnos sem líder na semana</span><small>${S_.tot.sl?'nem o gerente cobre':'liderança coberta'}</small></div>
      ${di?`<div><b>${brl(tot*di)}</b><span>custo de freela na semana</span><small>diária de ${brl(di)}</small></div>`:''}</div>
    <div class="tbl-wrap"><table class="rc-t rc-sem"><tr><th></th>${S_.dias.map(x=>`<th class="num">${RC_DC[x.d]}${sem?`<small>${esDM(dt(x.d))}</small>`:''}</th>`).join('')}</tr>${linhas}
      <tr class="rc-tot"><th>Freelas necessários</th>${fr}</tr><tr class="rc-tot"><th>Turno sem líder</th>${sl}</tr></table></div>
    <p class="small muted mt">Diurno = quem entra antes das 12h (inclui o intermediário); noturno = quem entra a partir das 12h. O gerente conta no turno ${C.gerente_turno==='D'?'diurno':'noturno'}. Freelancers já escalados não entram na conta: o número mostra quantas diárias a escala precisa.</p></div>`;
}

// ---------- visão da rede: quadro ideal × atual e freelas por loja ----------
function rcQuadro(loja){const r={coz:0,lid:0,exp:0,ger:0};(S.db.colaboradores||[]).filter(c=>c.loja_id===loja&&!c.desligamento).forEach(c=>{const t=esNorm((c.cargo_folha||'')+' '+(c.cargo||''));
  const f=/coordenador.*exped/.test(t)?'exp':/lider|chefe/.test(t)?'lid':/gerente/.test(t)?'ger':/cozinh|cozinheiro/.test(t)?'coz':/exped/.test(t)?'exp':null;if(f)r[f]++});return r}
function rcRedeHtml(){
  const C=RC_CFG(),lj=LOJAS.filter(l=>C.ideal[l.id]&&(P.gestor||P.veTudo||S.minhas.includes(l.id)));if(!lj.length)return '';
  let tA=0,tB=0,tV=0;
  const rows=lj.map(l=>{const id=C.ideal[l.id],q=rcQuadro(l.id),gap=Object.keys(id).reduce((a,f)=>a+Math.max(0,id[f]-(q[f]||0)),0);tV+=gap;
    const esc_=(S.db.escalas||[]).filter(z=>z.unidade===l.id&&esC4(z)),vg=esc_.find(z=>['vigente','planejada'].includes(z.tipo)&&!/42h/.test(z.nome))||esc_.find(z=>['vigente','planejada'].includes(z.tipo)),pr=esc_.find(z=>/42h/.test(z.nome)&&z.tipo!=='arquivada');
    const f=(z,c)=>{if(!z)return null;const r=rcCiclo(z,esLinhas(z.id),c);return r.coz+r.exp},a=f(pr||vg,'atual'),b=f(pr||vg,'ideal');tA+=a||0;tB+=b||0;
    const cel=f_=>{const d=id[f_]-(q[f_]||0);return `<td class="num">${q[f_]||0}<small>/${id[f_]}</small>${d>0?`<em class="rc-gap">−${d}</em>`:''}</td>`};
    return `<tr><td><b>${esc(l.nome)}</b></td>${['coz','lid','exp','ger'].map(cel).join('')}<td class="num"><b>${gap}</b></td><td class="num">${a==null?'—':rcN(a)}</td><td class="num">${b==null?'—':rcN(b)}</td></tr>`}).join('');
  return `<div class="card mt rc-rede"><h3>Racional da rede <small>quadro ideal × equipe de hoje e diárias de freela por semana (média das 4 semanas do rodízio, escala 42h)</small>${P.gestor?'<button class="btn sm" id="rcPar">Parâmetros</button>':''}</h3>
    <div class="tbl-wrap"><table class="rc-t"><tr><th>Loja</th><th class="num">Cozinha</th><th class="num">Liderança</th><th class="num">Expedição</th><th class="num">Gerente</th><th class="num">A contratar</th><th class="num">Freelas/sem.<small>equipe de hoje</small></th><th class="num">Freelas/sem.<small>vagas preenchidas</small></th></tr>${rows}
      <tr class="rc-tot"><th>Rede</th><td colspan="4"></td><td class="num"><b>${tV}</b></td><td class="num"><b>${rcN(tA)}</b></td><td class="num"><b>${rcN(tB)}</b></td></tr></table></div>
    <p class="small muted mt">Número/ideal por função (cozinha inclui cozinheiros e auxiliares). ${esc(C.notas||'')}${+C.diaria_freela?` Diária de freela: ${brl(+C.diaria_freela)}.`:' Valor da diária de freela ainda não definido.'}</p></div>`;
}
function rcParametros(){
  const C=JSON.parse(JSON.stringify(RC_CFG())),lj=LOJAS.filter(l=>C.ideal[l.id]||C.minimos[l.id]);
  const inp=(p,v)=>`<input class="inp rc-in" type="number" min="0" step="1" data-p="${p}" value="${v??''}">`;
  modal(`<h3>Parâmetros do racional de escalas</h3>
    <label class="f" style="max-width:240px">Valor da diária de freela (R$)<input class="inp" id="rcDi" type="number" min="0" step="1" value="${+C.diaria_freela||''}"></label>
    <h4 class="mt">Mínimo de pessoas por turno</h4><div class="tbl-wrap"><table class="rc-t"><tr><th>Loja</th><th>Cozinha dia</th><th>Cozinha noite</th><th>Líder dia</th><th>Líder noite</th><th>Expedição dia</th><th>Expedição noite</th></tr>
    ${lj.map(l=>{const m=C.minimos[l.id]||{coz:{},lid:{},exp:{}};return `<tr><td>${esc(l.nome)}</td>${['coz','lid','exp'].map(f=>['D','N'].map(T=>`<td>${inp(`m.${l.id}.${f}.${T}`,(m[f]||{})[T])}</td>`).join('')).join('')}</tr>`}).join('')}</table></div>
    <h4 class="mt">Quadro ideal</h4><div class="tbl-wrap"><table class="rc-t"><tr><th>Loja</th><th>Cozinha</th><th>Liderança</th><th>Expedição</th><th>Gerente</th></tr>
    ${lj.map(l=>{const q=C.ideal[l.id]||{};return `<tr><td>${esc(l.nome)}</td>${['coz','lid','exp','ger'].map(f=>`<td>${inp(`q.${l.id}.${f}`,q[f])}</td>`).join('')}</tr>`}).join('')}</table></div>
    <div class="actions mt"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="rcOk">Salvar</button></div>`,b=>{
    b.querySelector('#rcOk').onclick=async()=>{C.diaria_freela=Math.max(0,+b.querySelector('#rcDi').value||0);
      b.querySelectorAll('[data-p]').forEach(i=>{const [t,l,f,T]=i.dataset.p.split('.'),v=Math.max(0,Math.round(+i.value||0));
        if(t==='m'){C.minimos[l]=C.minimos[l]||{};C.minimos[l][f]=C.minimos[l][f]||{};C.minimos[l][f][T]=v}else{C.ideal[l]=C.ideal[l]||{};C.ideal[l][f]=v}});
      if(await dbw(sb.from('config').upsert({chave:'escala_racional',valor:C}),'Parâmetros salvos.')){fecharModal();await load(['config','vagas','quadro_previsto']);rhEscalas()}}});
}
function rcLigar(){
  $$('#rcCen button').forEach(b=>b.onclick=()=>{ES.rcen=b.dataset.c;rhEscalas()});
  const p=$('#rcPar');if(p)p.onclick=rcParametros;
}
