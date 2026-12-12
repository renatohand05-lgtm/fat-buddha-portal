/* ================= navegação, login e inicialização ================= */
const TITLES={manut:['Manutenção','Equipamento parado, tempo de conserto e gasto com manutenção, semana a semana'],agenda:['Minha agenda','Agenda privada · só quem você compartilhar vê e edita'],caixa:['Caixa e pagamentos','Meios de pagamento, fechamento de caixa, descontos, entregadores e atendentes · Colibri Cloud'],gd:['Gestão de Delivery','iFood · operação, funil, cardápio, campanhas, financeiro e oportunidades por loja'],painel:['Painel operacional','D-1, acumulado, projeção e meta por loja · produtividade · voz do cliente · bases'],ifood:['iFood','Vendas, tempo online, cancelamentos, nota e custos do iFood por loja'],notas:['Notas fiscais','Compras por fornecedor, classificação no DRE e compras do CMV'],geral:['Visão geral','Visão da diretoria: tendência da rede, comparação entre meses, expansão e indicadores'],loja:['Minha loja','Resultado da loja: dia, mês, projeção, pendências e alertas'],vendas:['Vendas','Venda diária, hora a hora e por canal'],metas:['Metas e indicadores','Metas do plano de gestão e semáforo por loja'],qualidade:['Qualidade','Visita de qualidade, vistoria diária de operações e notas do Google'],delivery:['Checklist de indicadores de delivery','Acompanhamento diário ou semanal por loja'],dre:['DRE por loja','Resultado operacional de cada loja no mês'],orc:['Orçamento de inaugurações','DRE orçado de uma nova loja, maturação, cenários e rede com 10 lojas'],rh:['Indicadores de RH','Quadro, turnover, absenteísmo, ocorrências, performance, nine box e sucessão'],cmv:['CMV por loja','CMV semanal, controle diário de bebidas, sobremesas e proteínas, perdas e produção do dia'],cc:['Cozinha central','Rupturas das lojas e estoque da cozinha central'],
  mix:['Produtos, canais e hora a hora','Curva de produtos, categorias, canais e venda por hora · MyDash (PDV Colibri) · atualiza todo dia às 05h40'],relsem:['Relatório semanal de operações','KPIs, vendas, qualidade, ruptura e log de ocorrências da planilha semanal · atualiza todo dia às 06h'],planos:['Planos de ação','Desvios dos checklists e indicadores, com responsável, prazo e verificação'],treino:['Treinamento','Guias das praças Wok e Fritadeira, receitas de produção e quiz da cozinha'],fichas:['Fichas técnicas','Todos os pratos e preparos: insumos, gramaturas, embalagens e montagem'],relatorios:['Relatórios','Relatórios gerenciais em PDF e CSV'],config:['Configurações','Lojas, metas, premissas, quadro, usuários e histórico']};
const RENDER={manut:renderManut,agenda:renderAgenda,caixa:renderCaixa,gd:renderGD,painel:renderPainel,ifood:renderIfood,notas:renderNotas,geral:renderGeral,loja:renderLoja,vendas:renderVendas,metas:renderMetas,dre:renderDRE,orc:renderOrc,rh:renderRH,cmv:renderCmvTab,cc:renderCC,qualidade:renderQualidade,delivery:()=>{buildDel();renderDelHist()},planos:renderPlanos,relsem:renderRelSem,mix:renderMix,treino:renderTreino,fichas:renderFichas,relatorios:renderRelatorios,config:renderConfig};
function abasPermitidas(){
  const p=P.papel;
  if(p==='colaborador') return ['cmv','cc','delivery','manut','treino','fichas'];
  const t=['geral','painel','loja','vendas','mix','caixa','ifood','gd','metas','relsem','cmv','cc','dre','notas','rh','qualidade','delivery','manut','treino','fichas','planos','relatorios'];
  if(P.veTudo) t.splice(t.indexOf('notas')+1,0,'orc');
  if(S.agendaOk) t.push('agenda');
  if(P.gestor) t.push('config');
  return t;
}
/* ---------- menu por grupos: cada item do menu reúne telas que antes eram abas separadas ---------- */
const naoColab=()=>P.papel!=='colaborador';
const GRUPOS=[
  {g:'geral',n:'Visão geral',it:[{t:'geral'}]},
  {g:'painel',n:'Painel operacional',loja:true,it:[{l:'Resultado',t:'painel',s:'res'},{l:'Metas e indicadores',t:'metas'},{l:'Relatório semanal',t:'relsem'},{l:'Comparativo de vendas',t:'painel',s:'comp'},{l:'Comp por produto',t:'painel',s:'cprod'},{l:'Produtividade',t:'painel',s:'prod'},{l:'Voz do cliente',t:'painel',s:'voz'},{l:'Bases de dados',t:'painel',s:'bases'}]},
  {g:'vendas',n:'Vendas e iFood',it:[{l:'Vendas',t:'vendas'},{l:'Produtos, canais e hora a hora',t:'mix'},{l:'Caixa e pagamentos',t:'caixa'},{l:'iFood',t:'ifood'}]},
  {g:'gd',n:'Gestão de Delivery',loja:true,it:[{t:'gd'}]},
  {g:'estoque',n:'Estoque e CMV',it:[{h:'Loja'},{l:'Resumo',t:'cmv',s:'res',ok:()=>P.gestor},{l:'CMV semanal',t:'cmv',s:'sem',ok:naoColab},{l:'Painel de CMV · entradas e saídas',t:'cmv',s:'ever',ok:()=>P.gestor},{l:'CMV pela contagem da planilha',t:'cmv',s:'plan',ok:()=>P.gestor},{l:'CMV pela contagem do EverLoja',t:'cmv',s:'evl',ok:()=>P.gestor},{l:'Contagem semanal e mensal',t:'cmv',s:'cont',ok:naoColab},{l:'Controle diário',t:'cmv',s:'ctl'},{l:'Perdas e desperdício',t:'cmv',s:'per'},{l:'Produção do dia',t:'cmv',s:'prod'},{l:'Pedido sugerido · hortifruti e ovos',t:'cmv',s:'ped'},
    {h:'Cozinha central'},{l:'Rupturas',t:'cc',s:'rup'},{l:'Estoque da cozinha central',t:'cc',s:'est',ok:naoColab},{l:'Contagem de estoque',t:'cc',s:'cont',ok:naoColab}]},
  {g:'financeiro',n:'Financeiro',it:[{l:'DRE por loja',t:'dre'},{l:'Notas fiscais',t:'notas'},{l:'Orçamento de inaugurações',t:'orc'}]},
  {g:'rh',n:'Indicadores de RH',it:[{t:'rh'}]},
  {g:'checklists',n:'Checklists',it:[{l:'Visita de qualidade',t:'qualidade',s:'visita'},{l:'Vistoria de operações',t:'qualidade',s:'oper'},{l:'Checklist de delivery',t:'delivery'}]},
  {g:'manut',n:'Manutenção',it:[{t:'manut'}]},
  {g:'cozinha',n:'Cozinha e treinamento',it:[{l:'Treinamento',t:'treino'},{l:'Fichas técnicas',t:'fichas'}]},
  {g:'agenda',n:'Minha agenda',it:[{t:'agenda'}]},
  {g:'planos',n:'Planos de ação',it:[{t:'planos'}]},{g:'relatorios',n:'Relatórios',it:[{t:'relatorios'}]},{g:'config',n:'Configurações',it:[{t:'config'}]}
];
const grupoDe=t=>GRUPOS.find(G=>G.it.some(i=>i.t===t))||GRUPOS.find(G=>G.g==='painel'&&t==='loja');
const subDe=t=>t==='painel'?PO.sub:t==='cmv'?cmSub:t==='cc'?ccSub:t==='qualidade'?qSub:null;
function setSub(t,v){if(v==null)return;if(t==='painel')PO.sub=v;else if(t==='cmv')cmSub=v;else if(t==='cc')ccSub=v;else if(t==='qualidade')qSub=v}
const itensDe=G=>{const ok=abasPermitidas();return G.it.filter(i=>i.h||(ok.includes(i.t)&&(!i.ok||i.ok())))};
const ULT={};
// navegação pelo menu e pela barra do grupo: mostra o logo girando sobre a área da tela enquanto ela monta
const goC=t=>typeof fbCarga==='function'?fbCarga(()=>go(t)):go(t);
function irItem(i){
  if(i.t==='painel'&&i.s==='res'&&PO.lojaSel&&PO.lojaSel!=='rede'){mlSel=PO.lojaSel;goC('loja');return}
  if(i.t==='painel'&&PO.lojaSel&&PO.lojaSel!=='rede'){PO.prLoja=PO.lojaSel;PO.vcLoja=PO.lojaSel}
  setSub(i.t,i.s);goC(i.t);
}
function goGrupo(g){const G=GRUPOS.find(x=>x.g===g), its=itensDe(G).filter(i=>!i.h);if(!its.length)return;
  const u=ULT[g]; if(u&&abasPermitidas().includes(u.t)){if(u.t==='loja'){mlSel=u.ml||mlSel;goC('loja');return}setSub(u.t,u.s);goC(u.t);return}
  irItem(its[0])}
function grupoBarra(t){
  const G=grupoDe(t), el=$('#grpBar'); if(!G){el.classList.add('hidden');return}
  const its=itensDe(G), reais=its.filter(i=>!i.h);
  ULT[G.g]={t,s:subDe(t),ml:t==='loja'?mlSel:null};
  $$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.g===G.g));
  if(reais.length<2&&!G.loja){el.classList.add('hidden');el.innerHTML='';return}
  const ativo=i=>(i.t===t||(t==='loja'&&i.t==='painel'&&i.s==='res'))&&(!i.s||t==='loja'||subDe(t)===i.s);
  let sel='';
  if(G.loja){const ls=poLojas();if(!PO.lojaSel)PO.lojaSel=ls.length===1?ls[0].id:'rede';if(t==='loja')PO.lojaSel=mlSel;
    sel=`<label class="grp-loja"><span>Visão</span><select class="inp" id="grpLoja">${ls.length>1?`<option value="rede">Rede · todas as lojas</option>`:''}${optLojas(ls,PO.lojaSel)}</select></label>`
    if(t==='painel'||t==='loja'||t==='metas'){if(PO.dia&&ymOf(PO.dia)!==S.mes)PO.dia='';
      if(t==='painel'||t==='metas'){const [pa,pb]=typeof poPerDatas==='function'?poPerDatas():['',''];
        sel+=`<label class="grp-loja" title="Mês escolhido, janeiro até hoje ou um período livre (data inicial e final), com o comp do ano anterior"><span>Período</span><select class="inp" id="grpPer"><option value="mes" ${!PO.per||PO.per==='mes'?'selected':''}>Mês</option><option value="ano" ${PO.per==='ano'?'selected':''}>Janeiro até ontem</option><option value="per" ${PO.per==='per'?'selected':''}>De / até (livre)</option></select></label>`;
        sel+=`<label class="grp-loja grp-dia" title="Data inicial: escolher uma data muda o Período para De / até"><span>De</span><input type="date" class="inp" id="grpDe" min="2025-01-01" max="${isoHoje()}" value="${pa}"></label><label class="grp-loja grp-dia"><span>Até</span><input type="date" class="inp" id="grpAte" min="2025-01-01" max="${isoHoje()}" value="${pb}"></label>`}
      if(t!=='metas'&&(t!=='painel'||!PO.per||PO.per==='mes')) sel+=`<label class="grp-loja grp-dia" title="Escolha qualquer dia desde janeiro para ver a venda desse dia, o acumulado e a projeção até ele. Vazio = ontem (D-1)."><span>Dia</span><input type="date" class="inp" id="grpDia" min="${isoHoje().slice(0,4)}-01-01" max="${isoHoje()}" value="${PO.dia||''}">${PO.dia?'<button class="btn sm" id="grpDiaX" title="Voltar para ontem (D-1)">D-1</button>':''}</label>`}}
  el.innerHTML=sel+(reais.length<2?'':`<div class="subnav grp-nav">${its.map((i,k)=>i.h?`<span class="grp-h">${esc(i.h)}</span>`:`<button data-k="${k}" class="${ativo(i)?'on':''}">${esc(i.l)}</button>`).join('')}</div>`);
  el.classList.remove('hidden');
  el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>irItem(its[+b.dataset.k]));
  const gp=$('#grpPer'); if(gp) gp.onchange=()=>{PO.per=gp.value;if(PO.per!=='mes')PO.dia='';goC(t)};
  const gde=$('#grpDe'), gat=$('#grpAte'); const svP=()=>{}; if(gde&&gat){gde.onchange=()=>{PO.de=gde.value;PO.per='per';PO.dia='';svP();goC(t)};gat.onchange=()=>{PO.ate=gat.value;PO.per='per';PO.dia='';svP();goC(t)}}
  const gd=$('#grpDia'); if(gd){const set=v=>{if(v&&ymOf(v)!==S.mes){S.mes=ymOf(v);S.mesEscolhido=true;CACHE={};const pm=$('#pMonth');if(pm)pm.value=S.mes}PO.dia=v&&ymOf(v)===S.mes?v:'';if(t==='loja'){const md=$('#mlDia');if(md)md.value=PO.dia}goC(t)};
    gd.onchange=()=>set(gd.value); const gx=$('#grpDiaX'); if(gx)gx.onclick=()=>set('')}
  const gl=$('#grpLoja'); if(gl){gl.value=PO.lojaSel;gl.onchange=()=>{PO.lojaSel=gl.value;const v=gl.value;
    if(t==='loja'||(t==='painel'&&PO.sub==='res')){if(v==='rede'){PO.sub='res';goC('painel')}else{mlSel=v;goC('loja')}}
    else if(t==='painel'){if(v!=='rede'){PO.prLoja=v;PO.vcLoja=v}else PO.vcLoja='';goC('painel')}
    else goC(t)}}
}
function go(t){
  const ok=abasPermitidas(); if(!ok.includes(t)) t=ok[0];
  if(P.gestor&&!IDX.manEvMeses&&['dre','geral','orc','loja','painel'].includes(t)&&typeof mnCarregar==='function') mnCarregar().catch(e=>console.warn('manutenção',e));
  // Painel operacional com uma loja escolhida: o resultado é a visão da loja (antiga Minha loja)
  if(t==='painel'||t==='loja'){if(!PO.lojaSel){const ls=poLojas();PO.lojaSel=ls.length===1?ls[0].id:'rede'}
    if(t==='painel'&&PO.sub==='res'&&PO.lojaSel!=='rede'&&ok.includes('loja')){mlSel=PO.lojaSel;t='loja'}}
  S.tab=t;
  $$('.tab').forEach(s=>s.classList.toggle('on',s.id==='tab-'+t));
  const G=grupoDe(t);
  $('#pTitle').textContent=G&&G.it.length>1?G.n:TITLES[t][0]; $('#pSub').textContent=TITLES[t][1];
  try{S.ultRender=RENDER[t]()}catch(e){S.ultRender=null;console.error(e);toast('Erro ao montar a tela: '+e.message)}
  try{grupoBarra(t)}catch(e){console.error(e)}
  try{poBasesPill()}catch(e){}
  if(t==='geral'||t==='loja') liveAtualizar();
  try{history.replaceState(null,'','#'+t)}catch(e){}
  window.scrollTo({top:0});
}
function aplicarLojas(){
  initVendas(); initMetas(); initCMV(); initDRE(); initCC(); initIfood(); initNotas(); initCont(); initCmvOp(); initRH(); initMov(); initOco(); initPlanos(); initChecklists(); initRelSem(); initMix(); initGoogle(); initOper(); initPainel();
  $('#foot').innerHTML=`Fat Buddha | Rice &amp; Deli<br>${OPER.length} loja${OPER.length===1?'':'s'} em operação${LOJAS.filter(l=>l.status==='inauguracao').map(l=>' · '+esc(l.nome)+(l.inauguracao?' em '+esc(l.inauguracao):'')).join('')}`;
  // visibilidade por permissão
  const tem=(sel,cond)=>$$(sel).forEach(e=>e.classList.toggle('hidden',!cond));
  tem('.only-edit',lojasEditaveis().length>0); tem('.only-op',lojasOperaveis().length>0); tem('.only-gestor',P.gestor); tem('.only-cc',P.editaCC);
  const nb=abasPermitidas(); $$('#nav button').forEach(b=>{const G=GRUPOS.find(x=>x.g===b.dataset.g);b.classList.toggle('hidden',!G||!itensDe(G).some(i=>!i.h))});
  $('#nav .grp').classList.toggle('hidden',!nb.some(t=>['planos','relatorios','config'].includes(t)));
  $$('#rhNav button').forEach(b=>b.classList.toggle('hidden',b.dataset.s==='oco'&&!LOJAS.some(l=>P.veOco(l.id))));
  if(P.papel==='colaborador'){ccSub='rup';$$('#ccNav button').forEach(b=>b.classList.toggle('hidden',b.dataset.s!=='rup'))}
}
function mesesOpcoes(){
  const hoje=ymOf(isoHoje()), datas=(S.db.vendas_diarias||[]).map(r=>r.data.slice(0,7)).concat((S.db.vendas_hora_mes||[]).map(r=>r.mes));
  let ini=datas.length?datas.reduce((a,b)=>a<b?a:b):addMes(hoje,-11); if(ini>addMes(hoje,-11)) ini=addMes(hoje,-11);
  const out=[]; for(let m=addMes(hoje,1);m>=ini;m=addMes(m,-1)) out.push(m); return out;
}
function initMes(){
  $('#pMonth').innerHTML=mesesOpcoes().map(m=>`<option value="${m}" ${m===S.mes?'selected':''}>${mesLongo(m)}</option>`).join('');
  $('#pMonth').onchange=()=>{S.mes=$('#pMonth').value;S.mesEscolhido=true;CACHE={};$('#vIni').value='';$('#vFim').value='';$('#mvMes').value=S.mes;go(S.tab)};
}
async function entrar(){
  // sessão lida do próprio navegador (sem ida ao servidor); perfil, lojas e agenda em paralelo
  let user=null; try{const {data:{session}}=await sb.auth.getSession(); user=session&&session.user}catch(e){}
  if(!user){const {data:{user:u}}=await sb.auth.getUser(); user=u} if(!user) return mostrarLogin();
  S.user=user;
  const [rp,rl,ra,cache]=await Promise.all([sb.from('perfis').select('*').eq('user_id',user.id).maybeSingle(), sb.from('perfil_lojas').select('loja_id').eq('user_id',user.id), sb.rpc('agenda_pode').then(r=>r,()=>({data:false})), cacheLer(user.id)]);
  const pf=rp.data; S.perfil=pf;
  if(!pf||!pf.papel||!pf.ativo){cacheLimpar();mostrarLogin('espera');return}
  S.minhas=(rl.data||[]).map(x=>x.loja_id); S.agendaOk=ra&&ra.data===true;
  // com cópia local, abre na hora e atualiza em segundo plano; sem cópia, espera a carga
  let atualizar=null;
  if(cache&&cache.db){Object.assign(S.db,cache.db); indexar(); atualizar=load().then(()=>{CACHE={}; const f=document.activeElement, digitando=f&&/INPUT|SELECT|TEXTAREA/.test(f.tagName)&&f.closest('main,#app'); if(!digitando&&RENDER[S.tab]){const y=scrollY; Promise.resolve(RENDER[S.tab]()).then(()=>scrollTo(0,y)).catch(()=>{})} try{pintarSino()}catch(e){}}).catch(e=>console.warn(e))}
  else await load();
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); if(typeof splashSai==='function') splashSai();
  const nome=pf.nome||user.email;
  $('#userBox').innerHTML=`<div class="av" title="Ver o resumo do dia" style="cursor:pointer" data-bvabrir="1">${esc(nome.trim()[0]||'?').toUpperCase()}</div><div><b>${esc(nome)}</b><span>${PAPEL_TXT[pf.papel]}</span></div><button id="btnSair" title="Sair">Sair</button>`;
  {const av=$('#userBox [data-bvabrir]'); if(av) av.onclick=()=>typeof boasVindas==='function'&&boasVindas(true)}
  $('#btnSair').onclick=async()=>{await cacheLimpar();await sb.auth.signOut();location.hash='';location.reload()};
  // abre no mês atual se ele já tem venda (dia a dia ou acumulado do caixa); senão, no último mês com venda
  {const mv=(S.db.vendas_diarias||[]).map(r=>ymOf(r.data)).concat((S.db.vendas_hora_mes||[]).map(r=>r.mes));
   if(!mv.includes(S.mes)){const ms=mv.filter(m=>m<=S.mes).sort();if(ms.length)S.mes=ms.at(-1)}}
  initPWA(); liveLigar(); $('#bell').onclick=()=>abrirAlertas(); pintarSino(); if(alertasVisiveis().some(a=>!a.resolvido&&!lidos().has(a.id)))$('#bell').classList.add('tem');
  initMes(); initOrc(); initConfig(); aplicarLojas();
  aplicarDemo();
  const start=(location.hash||'').slice(1); go(TITLES[start]?start:(P.papel==='gerente'?'loja':['regional','admin','consultor'].includes(P.papel)?'painel':abasPermitidas()[0]));
  setInterval(async()=>{await load(['alertas','alertas_lidos']);pintarSino()},5*60*1000);
  // mensagem de boas-vindas (uma vez por dia): espera os dados novos quando abriu pela cópia local
  if(typeof boasVindas==='function') Promise.resolve(atualizar).then(()=>setTimeout(()=>boasVindas(),600)).catch(()=>{});
  // gestão: já deixa os dados do CMV (compras, contagens, central, saídas) carregando em segundo plano e fecha as semanas novas
  // (só depois que a tela abriu e os dados novos chegaram, para não disputar com a primeira carga)
  const depois=fn=>Promise.resolve(atualizar).then(()=>new Promise(r=>(window.requestIdleCallback||setTimeout)(r,{timeout:3000}))).then(fn);
  if(P.gestor&&typeof evCarregar==='function') depois(()=>evCarregar().then(()=>typeof evSincSemanas==='function'&&evSincSemanas())).catch(()=>{});
  // gasto real com manutenção (EverLoja) alimenta a linha Manutenção do DRE e da Visão geral
  if(P.gestor&&typeof mnCarregar==='function') depois(()=>mnCarregar()).catch(()=>{});
}
async function mostrarLogin(modo){
  if(typeof splashSai==='function') splashSai();
  $('#app').classList.add('hidden'); $('#login').classList.remove('hidden');
  $('#fLogin').classList.toggle('hidden',modo==='espera'); $('#lgEspera').classList.toggle('hidden',modo!=='espera'); $('#fPrimeiro').classList.add('hidden');
  if(modo!=='espera'){const {data}=await sb.rpc('existe_admin'); if(data===false){$('#fLogin').classList.add('hidden');$('#fPrimeiro').classList.remove('hidden')}}
}
const msg=(t,ok)=>{const m=$('#lgMsg');m.textContent=t||'';m.classList.toggle('ok',!!ok)};
$('#fLogin').onsubmit=async e=>{e.preventDefault();msg('');$('#lgBtn').disabled=true;
  const {error}=await sb.auth.signInWithPassword({email:$('#lgEmail').value.trim(),password:$('#lgSenha').value});
  $('#lgBtn').disabled=false;
  if(error){msg(/confirm/i.test(error.message)?'Confirme seu e-mail antes de entrar (veja a caixa de entrada).':'E-mail ou senha incorretos.');return}
  entrar()};
$('#lgEsq').onclick=async()=>{const em=$('#lgEmail').value.trim();if(!em){msg('Digite seu e-mail acima e clique novamente.');return}
  const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});msg(error?error.message:'Se o e-mail estiver cadastrado, você receberá um link para criar nova senha. Se preferir, peça ao administrador para redefinir.',!error)};
$('#fPrimeiro').onsubmit=async e=>{e.preventDefault();msg('');
  const {data,error}=await sb.auth.signUp({email:$('#pmEmail').value.trim(),password:$('#pmSenha').value,options:{data:{nome:$('#pmNome').value.trim()},emailRedirectTo:location.origin+location.pathname}});
  if(error){msg(error.message);return}
  if(data.session) entrar(); else {msg('Conta criada. Confirme o e-mail recebido e depois entre com e-mail e senha.',true);$('#fPrimeiro').classList.add('hidden');$('#fLogin').classList.remove('hidden');$('#lgEmail').value=$('#pmEmail').value}};
$('#lgSair2').onclick=async()=>{await cacheLimpar();await sb.auth.signOut();location.reload()};
sb.auth.onAuthStateChange(async(ev)=>{
  if(ev==='PASSWORD_RECOVERY'){const s=await pedir('Crie sua senha','Senha de acesso ao portal',{tipo:'password',ajuda:'Mínimo de 8 caracteres. Depois, entre sempre com seu e-mail e esta senha.'});if(s&&s.length>=8){const {error}=await sb.auth.updateUser({password:s});toast(error?error.message:'Senha criada. Bem-vindo ao portal!')}else if(s!=null)toast('A senha precisa ter pelo menos 8 caracteres.')}
  if(ev==='SIGNED_OUT'){$('#app').classList.add('hidden');mostrarLogin()}
});
$$('#nav button').forEach(b=>b.onclick=()=>goGrupo(b.dataset.g));
$('#modal').addEventListener('keydown',e=>{if(e.key==='Escape')fecharModal()});
entrar();

/* ================= fundo animado ================= */
const MOVEL=document.documentElement.classList.contains('movel');
// digitando: o fundo para de desenhar para o teclado e a tela ficarem 100% para quem está preenchendo
const digitando=()=>{const a=document.activeElement;return !!a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable)};
/* modo leve automático: se o computador não der conta, tira o desfoque dos cartões e mantém o fundo animado */
if(!MOVEL)(function(){let n=0;const t0=performance.now();function f(){n++;const dt=performance.now()-t0;if(dt<1500)requestAnimationFrame(f);else if(n/dt*1000<28)document.body.classList.add('lite')}setTimeout(()=>requestAnimationFrame(f),800)})();
/* 1) brilhos grandes: desenhados em baixa resolução e ampliados (ficam suaves sem custo de blur) */
(function(){
  const cv=$('#bgc'), x=cv.getContext('2d'), S=8; let W,H;
  const B=[{c:'229,48,63',a:.62,r:.42,px:.78,py:.08,ax:.22,ay:.2,fx:.00011,fy:.00015,ph:0},
           {c:'242,179,61',a:.38,r:.38,px:.22,py:.95,ax:.3,ay:.18,fx:.00009,fy:.00013,ph:1.7},
           {c:'238,219,202',a:.18,r:.3,px:.6,py:.5,ax:.28,ay:.22,fx:.00013,fy:.0001,ph:3.1},
           {c:'179,18,31',a:.5,r:.34,px:.05,py:.4,ax:.25,ay:.25,fx:.00012,fy:.00008,ph:4.4},
           {c:'229,48,63',a:.3,r:.26,px:.45,py:.2,ax:.35,ay:.15,fx:.00017,fy:.00012,ph:2.3}];
  function rs(){W=Math.ceil(cv.clientWidth/S);H=Math.ceil(cv.clientHeight/S);cv.width=W;cv.height=H}
  let ult1=0;
  function fr(t){if(!MOVEL&&(digitando()||t-ult1<50)){requestAnimationFrame(fr);return}ult1=t;x.clearRect(0,0,W,H);x.globalCompositeOperation='lighter';const m=Math.max(W,H);
    for(const b of B){const cx=(b.px+Math.sin(t*b.fx+b.ph)*b.ax)*W, cy=(b.py+Math.cos(t*b.fy+b.ph)*b.ay)*H, r=m*b.r*(1+.15*Math.sin(t*.0003+b.ph));
      const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,`rgba(${b.c},${b.a})`);g.addColorStop(1,`rgba(${b.c},0)`);x.fillStyle=g;x.fillRect(0,0,W,H)}
    if(!MOVEL)requestAnimationFrame(fr)}
  // no celular o brilho é desenhado uma vez (parado): mesmo visual, sem gastar bateria
  let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{rs();if(MOVEL)fr(4000)},200)});rs();MOVEL?fr(4000):requestAnimationFrame(fr);
})();
/* 2) grãos de arroz, brasas e vapor subindo, com leve parallax do mouse */
if(!MOVEL)(function(){
  const cv=$('#fx'), x=cv.getContext('2d'); let W,H,G=[],E=[],V=[],mx=0,my=0,tx=0,ty=0,t=0;
  const dpr=Math.min(2,window.devicePixelRatio||1), R=Math.random;
  const sprite=(rgb,size,stop)=>{const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),h=size/2,gr=g.createRadialGradient(h,h,0,h,h,h);gr.addColorStop(0,`rgba(${rgb},1)`);gr.addColorStop(stop,`rgba(${rgb},.35)`);gr.addColorStop(1,`rgba(${rgb},0)`);g.fillStyle=gr;g.fillRect(0,0,size,size);return c};
  const SP={gold:sprite('255,190,90',64,.25),red:sprite('255,90,80',64,.25),vap:sprite('255,240,230',128,.4)};
  const grain=init=>({x:R()*W,y:init?R()*H:H+20,r:1.8+R()*2.8,s:.35+R()*.9,a:R()*6.28,va:(R()-.5)*.03,w:R()*6.28,ws:.01+R()*.02,o:.18+R()*.35,z:.4+R()*1.2,
    c:R()<.15?'242,179,61':(R()<.3?'229,48,63':'238,219,202')});
  const ember=init=>({x:R()*W,y:init?R()*H:H+10,r:1+R()*2.2,s:.8+R()*1.6,w:R()*6.28,o:.5+R()*.5,sp:R()<.5?SP.gold:SP.red,z:.8+R()*.8});
  const vapor=init=>({x:R()*W,y:init?R()*H:H+150,r:90+R()*140,s:.25+R()*.35,max:.05+R()*.06,w:R()*6.28});
  function rs(){W=cv.clientWidth;H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr;x.setTransform(dpr,0,0,dpr,0,0);
    G=Array.from({length:Math.round(W*H/14000)},()=>grain(true));E=Array.from({length:Math.round(W*H/40000)},()=>ember(true));V=Array.from({length:7},()=>vapor(true))}
  addEventListener('pointermove',e=>{tx=(e.clientX/W-.5);ty=(e.clientY/H-.5)});
  let ult2=0;
  // 30 quadros por segundo bastam para o movimento lento do fundo e deixam a tela livre para o resto
  function fr(now){if(digitando()||(now&&now-ult2<32)){requestAnimationFrame(fr);return}ult2=now||0;t+=2;mx+=(tx-mx)*.08;my+=(ty-my)*.08;x.clearRect(0,0,W,H);
    for(const v of V){v.y-=v.s*2;v.w+=.016;v.x+=Math.sin(v.w)*.4;if(v.y<-v.r)Object.assign(v,vapor(false));
      const life=Math.max(0,Math.min(1,1-v.y/H));x.globalAlpha=v.max*Math.sin(life*Math.PI)*1.6;x.drawImage(SP.vap,v.x-v.r,v.y-v.r,v.r*2,v.r*2)}
    x.globalAlpha=1;
    for(const p of G){p.y-=p.s*p.z*2;p.w+=p.ws*2;p.x+=Math.sin(p.w)*.6*p.z;p.a+=p.va*2;if(p.y<-20||p.x<-30||p.x>W+30)Object.assign(p,grain(false));
      const px=p.x-mx*40*p.z, py=p.y-my*30*p.z;
      x.setTransform(dpr*Math.cos(p.a),dpr*Math.sin(p.a),-dpr*Math.sin(p.a),dpr*Math.cos(p.a),px*dpr,py*dpr);
      x.beginPath();x.ellipse(0,0,p.r*1.9,p.r*.8,0,0,6.28);x.fillStyle=`rgba(${p.c},${p.o})`;x.fill()}
    x.setTransform(dpr,0,0,dpr,0,0);x.globalCompositeOperation='lighter';
    for(const e of E){e.y-=e.s*2;e.w+=.1;e.x+=Math.sin(e.w)*.8;if(e.y<-10)Object.assign(e,ember(false));
      const px=e.x-mx*60*e.z, py=e.y-my*40*e.z, s=e.r*10;x.globalAlpha=e.o*(.6+.4*Math.sin(t*.15+e.w*3));x.drawImage(e.sp,px-s/2,py-s/2,s,s)}
    x.globalAlpha=1;x.globalCompositeOperation='source-over';
    requestAnimationFrame(fr)}
  let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(rs,200)});rs();fr();
})();
/* celular: ao tocar num campo, ele fica visível acima do teclado (sem pular enquanto digita) */
if(MOVEL){
  document.addEventListener('focusin',e=>{const el=e.target;if(!el.matches||!el.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'))return;
    setTimeout(()=>{const vv=window.visualViewport,r=el.getBoundingClientRect(),h=vv?vv.height:innerHeight;if(r.top<70||r.bottom>h-16)el.scrollIntoView({block:'center',behavior:'smooth'})},320)});
}

/* Tela cheia de um quadro: qualquer botão [data-tela-cheia] abre o .card dele em tela cheia (Esc ou o botão fecha). */
(function(){
  // em tela cheia a tabela é ajustada para caber inteira na tela (sem rolar para o lado)
  const ajusta=()=>document.querySelectorAll('[data-tela-cheia]').forEach(b=>{const c=b.closest('.card'); if(!c) return; const on=document.fullscreenElement===c||c.classList.contains('tela-cheia');
    c.querySelectorAll('.tbl-wrap table').forEach(t=>{t.style.zoom=''; if(!on) return; const w=t.closest('.tbl-wrap'); const cs=getComputedStyle(c);
      const livreW=c.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-4;
      const livreH=window.innerHeight-w.getBoundingClientRect().top-90;
      const z=Math.min(livreW/t.scrollWidth, livreH>200?livreH/t.scrollHeight:9, 1.6); t.style.zoom=z.toFixed(3)})});
  const rot=()=>{document.querySelectorAll('[data-tela-cheia]').forEach(b=>{const c=b.closest('.card');const on=document.fullscreenElement===c||c.classList.contains('tela-cheia');b.textContent=on?'✕ Sair da tela cheia':'⛶ Tela cheia'}); requestAnimationFrame(()=>requestAnimationFrame(ajusta))};
  window.addEventListener('resize',()=>{if(document.fullscreenElement||document.querySelector('.card.tela-cheia')) ajusta()});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-tela-cheia]'); if(!b) return; const c=b.closest('.card'); if(!c) return;
    if(document.fullscreenElement){document.exitFullscreen();return}
    if(c.classList.contains('tela-cheia')){c.classList.remove('tela-cheia');document.body.style.overflow='';rot();return}
    const f=c.requestFullscreen||c.webkitRequestFullscreen;
    if(f){Promise.resolve(f.call(c)).catch(()=>{c.classList.add('tela-cheia');document.body.style.overflow='hidden';rot()})}
    else{c.classList.add('tela-cheia');document.body.style.overflow='hidden';rot()}
  });
  document.addEventListener('fullscreenchange',rot);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){const c=document.querySelector('.card.tela-cheia'); if(c){c.classList.remove('tela-cheia');document.body.style.overflow='';rot()}}});
})();
