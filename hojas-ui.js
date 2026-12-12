/* =====================================================================
   HOJAS DE PARADA · pantallas (SGG-FOR-MTTO-41)
   Panel con indicadores y filtros · Mi bandeja · Bandeja general · Relevos ·
   Destinatarios · Formulario de apertura · Detalle por etapas · Firmas · Actividades · Evidencias · Relevo.
   Se carga ANTES de app.js: aquí solo hay declaraciones.
   ===================================================================== */
let hpF={v:'panel',q:'',eq:'',cod:'',sup:'',tec:'',turno:'',st:'',pr:'',d1:'',d2:''},hpDetId=null,hpTab='res',hpLim=40,hpEv=null,hpBusy=false,hpPend={};
const hpTabs=[['res','📋 Resumen'],['prog','🗓️ Asignación'],['eje','🛠️ Ejecución'],['rel','🔄 Relevos'],['cie','✅ Cierre y PDF'],['his','🕘 Historial']];
// Apartados según la etapa de la hoja y el perfil: cada quien ve solo lo que le sirve (los demás datos siguen en el Resumen)
function hpTabsFor(h){
  const run=['EN_EJECUCION','EN_RELEVO','PENDIENTE_VERIFICACION','FINALIZADA','CERRADA'].includes(h.status);
  return hpTabs.filter(([k])=>k==='res'||k==='prog'||k==='cie'
    ||(k==='eje'&&run)
    ||(k==='rel'&&(hpRels(h).length>0||(hpSupAct(h)&&['EN_EJECUCION','EN_RELEVO'].includes(h.status))))
    ||(k==='his'&&isAdmin())); // Historial y auditoría: solo planner / administrador
}
// apartado donde esta persona tiene algo pendiente en esta hoja (se marca con un punto)
const HP_TODO_TAB={incomp:'cie',prog:'prog',ini_sup:'prog',ejec:'eje',relevo:'rel',verif:'cie',cierra:'cie'};
const hpPendTab=h=>{const t=hpTodo().find(x=>x.h.id===h.id&&HP_TODO_TAB[x.k]);return t?HP_TODO_TAB[t.k]:''};
const hpI=(l,x)=>`<div><p class="ilab">${l}</p><p>${x===''||x==null?'—':x}</p></div>`;
const hpBt=(t,fn,c,x)=>`<button type="button" onclick="${fn}" class="btn ${c||'bg-slate-700'} !py-1" ${x||''}>${t}</button>`;
const hpPrB=k=>k?`<span class="bdg" style="color:#fff;background:${HP_PR_C[k]||'#64748b'};border-color:${HP_PR_C[k]||'#64748b'}">${esc(k)}</span>`:'';
const hpAeB=k=>{const s=HP_AE[k]||HP_AE.PENDIENTE;return `<span class="bdg" style="color:${s.c};background:${s.c}1f;border-color:${s.c}66">${esc(s.l)}</span>`};
const hpTurnoL=h=>h.turno||h.turnoAp||'';
const hpErrBox=id=>`<p id="${id}" class="text-xs text-red-400 hidden" role="alert"></p>`;
const hpShowErr=(id,m)=>{const e=$(id);if(e){e.textContent=m;e.classList.remove('hidden');try{e.scrollIntoView({block:'nearest'})}catch(_){}}else note(m)};

/* ======================== Entrada principal (pestaña) ======================== */
function hpRenderAll(){ // lo llama render() de app.js en cada cambio de datos
  hpBadge();hpNotify();
  if(cur==='hp')renderHp();
  if(hpDetId&&!$('modal').classList.contains('hidden'))hpRefreshOpen();
}
function hpRefreshOpen(){
  if($('hpev')&&hpEv){const a=document.activeElement;if(a&&a.closest&&a.closest('#hpev')&&a.tagName==='INPUT'&&a.type==='text')return;hpEvDlg(hpEv.id,hpEv.aid,true)}
  else if($('hpd')&&hpDetId)hpDetail(true);
}
function hpOnHide(){window.bkBackId=null;hpDetId=null;hpEv=null;hpUnwatch()} // hide() de app.js lo llama al cerrar el modal
function hpGo(v){hpF.v=v;hpLim=40;if(cur!=='hp')tab('hp');else renderHp()}

function hpFiltered(){
  const q=nk(hpF.q),eq=nk(hpF.eq),cod=nk(hpF.cod);
  return hojas.filter(hpCanSee).filter(h=>{const e=hpEq(h);
    if(h.status==='BORRADOR'&&!hpMine(h))return false; // el borrador de otra persona aún no es una hoja
    if(hpF.st==='PEND'){if(!hpOpenSt(h)||h.status==='BORRADOR')return false}else if(hpF.st&&h.status!==hpF.st)return false;if(hpF.pr&&h.prioridad!==hpF.pr)return false;if(hpF.turno&&hpTurnoL(h)!==hpF.turno)return false;
    if(hpF.sup&&h.supUid!==hpF.sup)return false;if(hpF.tec&&(h.tecs||[]).every(t=>t.uid!==hpF.tec))return false;
    if(hpF.d1&&(h.fecha||'')<hpF.d1)return false;if(hpF.d2&&(h.fecha||'')>hpF.d2)return false;
    if(eq&&![e.category,e.brand,e.model,h.flota,(e.brand||'')+(e.model||''),h.equipoCod,e.code].some(v=>nk(v).includes(eq)))return false;
    if(cod&&!nk(h.equipoCod||e.code).includes(cod))return false;
    return !q||[h.num,h.descripcion,h.area,h.componente,h.equipoCod,h.supName,hpTecs(h),h.proveedor].some(v=>nk(v).includes(q))})
   .sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')||String(b.num).localeCompare(String(a.num)));
}
function hpSet(k,v,keep){hpF[k]=v;hpLim=40;if(keep){clearTimeout(window._hpq);window._hpq=setTimeout(hpRenderRes,200)}else renderHp()}
function hpClear(){hpF={...hpF,q:'',eq:'',cod:'',sup:'',tec:'',turno:'',st:'',pr:'',d1:'',d2:''};renderHp()}

function renderHp(){
  const el=$('v-hp');if(!el||!me)return;
  const todo=hpTodo().filter(x=>!['ejec','borrador'].includes(x.k)).length,sup=isSup(),jefe=hpJefe();
  const subs=[['panel',hpRole()==='tecnico'?'📄 Todas las hojas':'📊 Panel'],['mi','📥 Mi bandeja'+(todo?' ('+todo+')':'')],...(sup?[['bandeja','🌐 Libres ('+hojas.filter(h=>h.status==='PENDIENTE_ASIGNACION'&&!h.supUid).length+')']]:[]),['relevos','🔄 Relevos'],...(jefe?[['cfg','⚙️ Destinatarios']]:[])];
  const bar=`<div class="subbar">${subs.map(([k,l])=>`<button type="button" onclick="hpGo('${k}')" class="btn ${hpF.v===k?'bg-amber-500 text-slate-950':'bg-slate-700'} !py-1" style="white-space:nowrap">${l}</button>`).join('')}</div>`;
  const warn=hpRulesErr?`<div class="fsec" style="border-color:#f59e0b88"><b class="text-amber-400">Falta publicar las reglas de Firestore de las hojas de parada.</b><p class="text-xs text-slate-400 mt-1">El planner debe publicar <span class="mono">firestore.rules</span> (Firebase Console → Firestore → Reglas, o <span class="mono">firebase deploy --only firestore:rules</span>). Hasta entonces no se pueden ver ni crear hojas.</p></div>`:'';
  const head=warn+`<div class="pghead"><div class="flex items-center gap-3 min-w-0"><span class="pgic">🛑</span><div class="min-w-0"><h2 class="text-xl font-bold">Hojas de parada</h2><p class="text-xs text-slate-400">${HP.cod} · Versión ${HP.ver} · vigente desde ${HP.vig}</p></div></div>
    <div class="flex gap-2 flex-wrap"><button onclick="hpForm()" class="btn bg-amber-500 text-slate-950">＋ Nueva hoja de parada</button>${hpF.v==='panel'&&hpRole()!=='tecnico'?`<button onclick="hpExportCsv()" class="btn bg-slate-700">📊 Excel</button>`:''}</div></div>`;
  if(db&&!loadedCols.has('hp_hojas')){el.innerHTML=bar+head+'<p class="text-sm text-slate-400">Cargando hojas de parada…</p>';return}
  const v=hpF.v;
  el.innerHTML=bar+head+(v==='mi'?hpMiView():v==='bandeja'&&sup?hpBandejaView():v==='relevos'?hpRelevosView():v==='cfg'&&jefe?hpCfgView():hpPanelView());
}
const hpNF=()=>{const n=['q','eq','cod','sup','tec','turno','st','pr','d1','d2'].filter(k=>hpF[k]).length;return n?n+' activo'+(n>1?'s':''):''};
function hpRenderRes(){const r=$('hp-res');if(r)r.innerHTML=hpResHtml();const f=$('hp-nf');if(f)f.textContent=hpNF()}

/* ======================== Panel: indicadores, filtros y tabla ======================== */
function hpPanelView(){
  if(hpRole()==='tecnico')return `<div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><input class="inp" placeholder="Buscar por equipo (código, marca o modelo)" value="${esc(hpF.eq)}" oninput="hpSet('eq',this.value,1)" aria-label="Buscar por equipo"></div><p class="text-xs text-slate-400 mt-2">Todas las hojas de parada, en cualquier estado: puedes verlas y descargar el PDF. Solo se modifican mientras no estén asignadas.</p><div id="hp-res" class="mt-2">${hpResHtml()}</div>`;
  const all=hojas.filter(hpCanSee).filter(h=>h.status!=='BORRADOR'||hpMine(h)),c=k=>all.filter(h=>h.status===k).length,o=(v,t,cu)=>`<option value="${esc(v)}" ${cu===v?'selected':''}>${esc(t)}</option>`;
  const pend=all.filter(h=>hpOpenSt(h)&&h.status!=='BORRADOR').length,sin=c('PENDIENTE_ASIGNACION'),cer=c('CERRADA');
  const k=(l,v,sub,col,ic,st)=>kpi(l,v,hpF.st===st?'✔ Filtro activo':sub,col,ic,`hpSet('st','${st}')`);
  const sups=techList().filter(u=>u.role==='supervisor'||u.role==='admin'),tecs=techList().filter(u=>u.role!=='admin');
  const chips=['PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO','EN_EJECUCION','EN_RELEVO','PENDIENTE_VERIFICACION','FINALIZADA'].map(s=>{const n=c(s),S=HP_ST[s];return `<button type="button" class="hp-chip${hpF.st===s?' on':''}${n?'':' zero'}" style="--hc:${S.c}" onclick="hpSet('st','${hpF.st===s?'':s}')" title="${esc(S.d)}">${S.i} ${esc(S.l)} <b>${n}</b></button>`}).join('');
  const fl=(t,x)=>`<label class="hp-fl"><span>${t}</span>${x}</label>`;
  return `<div class="kgrid" style="margin-top:.75rem">${k('Total de hojas',all.length,all.filter(h=>h.status==='ANULADA').length+' anuladas · clic para ver todas','#e2e8f0','🛑','')}${k('Cerradas',cer,c('FINALIZADA')+' finalizadas por cerrar','#22c55e','✅','CERRADA')}${k('Pendientes',pend,'Abiertas, sin cerrar','#fb923c','⏳','PEND')}${k('Sin asignar',sin,'Libres, por asumir','#f59e0b','🙋','PENDIENTE_ASIGNACION')}</div>
  <div class="hp-chips"><span class="hp-chips-t">Detalle de pendientes</span>${chips}</div>
  <div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><div class="flex justify-between items-center gap-2 flex-wrap" style="margin-bottom:.6rem"><p class="font-semibold text-sm">🔎 Filtros <span id="hp-nf" class="hp-nf">${hpNF()}</span></p><button type="button" class="btn bg-slate-700 !py-1" onclick="hpClear()">✖ Limpiar filtros</button></div>
   <div class="hp-fg">
    <div class="hp-fgrp"><p class="hp-fgt">Búsqueda</p>${fl('Texto',`<input class="inp" placeholder="N°, descripción, área, componente…" value="${esc(hpF.q)}" oninput="hpSet('q',this.value,1)" aria-label="Buscar">`)}<div class="hp-f2">${fl('Estado',`<select class="inp" onchange="hpSet('st',this.value)" aria-label="Estado">${o('','Todos',hpF.st)}${o('PEND','Pendientes (abiertas)',hpF.st)}${HP_ST_K.map(s=>o(s,HP_ST[s].l,hpF.st)).join('')}</select>`)}${fl('Prioridad',`<select class="inp" onchange="hpSet('pr',this.value)" aria-label="Prioridad">${o('','Todas',hpF.pr)}${HP_PR.map(s=>o(s,s,hpF.pr)).join('')}</select>`)}</div></div>
    <div class="hp-fgrp"><p class="hp-fgt">Fecha y turno</p><div class="hp-f2">${fl('Desde',`<input class="inp" type="date" value="${esc(hpF.d1)}" onchange="hpSet('d1',this.value)" aria-label="Fecha desde">`)}${fl('Hasta',`<input class="inp" type="date" value="${esc(hpF.d2)}" onchange="hpSet('d2',this.value)" aria-label="Fecha hasta">`)}</div>${fl('Turno',`<select class="inp" onchange="hpSet('turno',this.value)" aria-label="Turno">${o('','Todos',hpF.turno)}${o('DIA','Día',hpF.turno)}${o('NOCHE','Noche',hpF.turno)}</select>`)}</div>
    <div class="hp-fgrp"><p class="hp-fgt">Equipo</p>${fl('Flota, marca o modelo',`<input class="inp" placeholder="Ej. Excavadora, Caterpillar" value="${esc(hpF.eq)}" oninput="hpSet('eq',this.value,1)" aria-label="Equipo">`)}${fl('Código de equipo',`<input class="inp" placeholder="Ej. EX-IF-02" value="${esc(hpF.cod)}" oninput="hpSet('cod',this.value,1)" aria-label="Código de equipo">`)}</div>
    <div class="hp-fgrp"><p class="hp-fgt">Personal</p>${fl('Supervisor',`<select class="inp" onchange="hpSet('sup',this.value)" aria-label="Supervisor">${o('','Todos',hpF.sup)}${sups.map(u=>o(u.uid,u.name,hpF.sup)).join('')}</select>`)}${fl('Técnico',`<select class="inp" onchange="hpSet('tec',this.value)" aria-label="Técnico">${o('','Todos',hpF.tec)}${tecs.map(u=>o(u.uid,u.name,hpF.tec)).join('')}</select>`)}</div>
   </div></div>
  <div id="hp-res" class="mt-3">${hpResHtml()}</div>`;
}
function hpActsRow(h){ // botones de acción según permisos y estado
  const L=[hpBt('👁️',`hpOpen('${h.id}')`,'','title="Ver"')],id=h.id;
  if(hpCanEdit(h))L.push(hpBt('✏️',`hpForm('${id}')`,'','title="Editar"'));
  if(hpCanClaim(h))L.push(hpBt(h.supUid===me.uid?'✔ Aceptar':'🙋 Asumir',`hpClaimGo('${id}')`,'bg-emerald-500/20 text-emerald-400','title="Asumir la responsabilidad"'));
  if(hpCanAssignSup(h))L.push(hpBt('👤',`hpAssignDlg('${id}')`,'','title="Asignar supervisor"'));
  if(hpCanProg(h)&&h.status!=='EN_EJECUCION'&&h.supAcepto)L.push(hpBt('🗓️',`hpProgDlg('${id}')`,'','title="Programar"'));
  if(hpCanWork(h)&&h.status==='EN_EJECUCION')L.push(hpBt('🛠️',`hpOpen('${id}','eje')`,'bg-emerald-500/20 text-emerald-400','title="Registrar ejecución"'));
  if(hpSupAct(h)&&h.status==='EN_EJECUCION')L.push(hpBt('🔄',`hpRelevoDlg('${id}')`,'','title="Generar relevo de guardia"'));
  if(hpSupAct(h)&&h.status==='FINALIZADA')L.push(hpBt('✅ Cerrar',`hpCerrarAsk('${id}')`,'bg-emerald-500/20 text-emerald-400','title="Cerrar la hoja"'));
  if(h.status==='PENDIENTE_VERIFICACION'&&hpSupAct(h))L.push(hpBt('🔍',`hpOpen('${id}','cie')`,'bg-violet text-white','title="Verificar y cerrar"'));
  if(hpCanPdf(h))L.push(hpBt('📄',`hpMakePdf('${id}')`,'','title="Exportar PDF"'));
  if(hpCanDelete(h))L.push(hpBt('🗑️',`hpDeleteAsk('${id}')`,'bg-red-500/20 text-red-400','title="Eliminar hoja"'));
  return L.join('');
}
function hpResHtml(){
  const l=hpFiltered(),lim=l.slice(0,hpLim),more=l.length>hpLim?`<button onclick="hpLim+=40;renderHp()" class="btn bg-slate-700 w-full mt-2">Ver más (${l.length-hpLim} restantes)</button>`:'';
  if(!l.length)return `<p class="text-sm text-slate-500">${hojas.length?'Ninguna hoja coincide con los filtros.':'Aún no hay hojas de parada. Usa "＋ Nueva hoja de parada" para aperturar la primera.'}</p>`;
  const tbl=`<div class="lap-only"><div class="ltw"><table class="ltbl"><thead><tr><th>Código</th><th>Fecha</th><th>Equipo</th><th>Descripción</th><th>Supervisor</th><th>Técnico</th><th>Turno</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${lim.map(h=>{const e=hpEq(h);
    return `<tr class="clk" onclick="if(!event.target.closest('button'))hpOpen('${h.id}')"><td class="nw"><b class="mono text-amber-400">${esc(h.num)}</b><span class="lsub">${hpPrB(h.prioridad)}</span></td><td class="nw">${fmtD(h.fecha)}<span class="lsub">${esc(h.hora||'')}</span></td><td class="nw"><b>${esc(h.equipoCod||e.code)}</b><span class="lsub">${esc(h.flota||e.category||'')}</span></td><td style="max-width:20rem"><span class="lsub" style="white-space:normal">${esc(String(h.descripcion||'').slice(0,140))}</span></td><td>${esc(h.supName||'—')}${h.supUid&&!h.supAcepto?'<span class="lsub text-amber-400">sin aceptar</span>':''}</td><td>${esc(hpTecs(h)||'—')}</td><td class="nw">${esc(hpTurnoL(h)||'—')}${h.fechaProg?`<span class="lsub">${fmtD(h.fechaProg)}</span>`:''}</td><td>${hpStBadge(h.status)}</td><td><div class="lact">${hpActsRow(h)}</div></td></tr>`}).join('')}</tbody></table></div></div>`;
  const cards=`<div class="mob-only grid gap-3 md:grid-cols-2">${lim.map(h=>{const e=hpEq(h),s=HP_ST[h.status]||{c:'#334155'};
    return `<div class="bkcard" style="border-left:4px solid ${s.c}" onclick="if(!event.target.closest('button'))hpOpen('${h.id}')"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><span class="mono text-xs text-slate-400">${esc(h.num)} · ${fmtD(h.fecha)} ${esc(h.hora||'')}</span><p class="font-bold"><span class="text-amber-400">${esc(h.equipoCod||e.code)}</span> <span class="text-xs text-slate-400">${esc(h.flota||e.category||'')}</span></p></div>${hpPrB(h.prioridad)}</div>
      <p class="text-xs text-slate-400 clamp2 mt-1">${esc(h.descripcion||'')}</p><div class="flex gap-1 flex-wrap items-center mt-2">${hpStBadge(h.status)}${hpTurnoL(h)?`<span class="chipm">${esc(hpTurnoL(h))}</span>`:''}</div>
      <p class="text-xs text-slate-400 mt-1">Sup.: ${esc(h.supName||'—')} · Téc.: ${esc(hpTecs(h)||'—')}</p><div class="cact flex gap-1 justify-end mt-3 flex-wrap">${hpActsRow(h)}</div></div>`}).join('')}</div>`;
  return `<p class="text-xs text-slate-400 mb-2">${l.length} hoja(s)</p>`+tbl+cards+more;
}
function hpExportCsv(){if(hpRole()==='tecnico')return note('La exportación está disponible solo para supervisor, jefe o planner.');
  const rows=[['Código','Fecha parada','Hora','Equipo','Flota','Proveedor','Responsable','Turno','Motivo','Prioridad','Área','Descripción','Supervisor','Técnicos','Fecha programada','Estado','Actividades','Ejecutadas','Fotos','Relevos','Fecha cierre']];
  hpFiltered().forEach(h=>{const a=hpActs(h);rows.push([h.num,h.fecha,h.hora,h.equipoCod,h.flota,h.proveedor,h.resp,hpTurnoL(h),HP_MOT_L(h.motivo)+(h.motOtro?' - '+h.motOtro:''),h.prioridad,h.area,h.descripcion,h.supName,hpTecs(h),h.fechaProg,HP_ST[h.status].l,a.length,a.filter(x=>x.estado==='EJECUTADA').length,'',hpRels(h).length,(h.cierre||{}).fecha||''])});
  fileOut(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'}),'hojas_de_parada_'+today()+'.csv','📊 Archivo listo (abre con Excel)');
}

/* ======================== Mi bandeja · Bandeja general · Relevos · Destinatarios ======================== */
function hpCard(h,extra){
  const e=hpEq(h);
  return `<div class="bkcard" style="border-left:4px solid ${(HP_ST[h.status]||{}).c}" onclick="if(!event.target.closest('button'))hpOpen('${h.id}')"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><span class="mono text-xs text-slate-400">${esc(h.num)} · ${fmtD(h.fecha)}</span><p class="font-bold"><span class="text-amber-400">${esc(h.equipoCod||e.code)}</span> <span class="text-xs text-slate-400">${esc(h.flota||'')}</span></p></div>${hpPrB(h.prioridad)}</div>
   <p class="text-xs text-slate-400 clamp2 mt-1">${esc(h.descripcion||'')}</p><div class="flex gap-1 flex-wrap items-center mt-2">${hpStBadge(h.status)}</div><p class="text-[11px] text-slate-500 mt-1">Abierta por <b>${esc(hpOpenBy(h)||'—')}</b>${hpCloseBy(h)?' · Cerrada por <b>'+esc(hpCloseBy(h))+'</b>':''}</p>${extra||''}</div>`;
}
function hpMiView(){
  const T=hpTodo(),act=T.filter(x=>!['ejec','borrador','bandeja'].includes(x.k)),eje=T.filter(x=>x.k==='ejec'),bor=T.filter(x=>x.k==='borrador');
  const row=x=>hpCard(x.h,`<p class="text-sm mt-2"><b>${esc(x.t)}</b></p><div class="cact flex gap-1 justify-end mt-2">${hpBt(x.cta,x.k==='acepta'?`hpClaimGo('${x.h.id}')`:x.k==='prog'?`hpProgDlg('${x.h.id}')`:x.k==='ini_sup'?(((x.h.firmas||{}).ini_sup)?`hpIniciarGo('${x.h.id}')`:`hpSignDlg('${x.h.id}','ini_sup')`):x.k==='relevo'?`hpRecvDlg('${x.h.id}')`:x.k==='verif'||x.k==='incomp'?`hpOpen('${x.h.id}','cie')`:x.k==='cierra'?`hpCerrarAsk('${x.h.id}')`:x.k==='borrador'?`hpForm('${x.h.id}')`:`hpOpen('${x.h.id}','${x.k==='ejec'?'eje':'res'}')`,'bg-amber-500 text-slate-950')}</div>`);
  const sec=(t,l)=>l.length?`<p class="font-semibold mt-4 mb-2">${t} (${l.length})</p><div class="grid gap-3 md:grid-cols-2">${l.map(row).join('')}</div>`:'';
  const mine=hojas.filter(h=>hpOpenSt(h)&&(hpIsSup(h)||hpIsTec(h)||hpMine(h))&&!T.some(x=>x.h.id===h.id));
  return `<p class="text-xs text-slate-400 mt-3">Lo que requiere tu acción como ${hpRoleL(hpRole()).toLowerCase()}. Los avisos nuevos también aparecen como mensaje al abrir la aplicación.</p>${sec('⚡ Requieren tu acción',act)}${sec('🛠️ En ejecución',eje)}${sec('📝 Borradores',bor)}${mine.length?`<p class="font-semibold mt-4 mb-2">Mis otras hojas abiertas (${mine.length})</p><div class="grid gap-3 md:grid-cols-2">${mine.map(h=>hpCard(h)).join('')}</div>`:''}
  ${!act.length&&!eje.length&&!bor.length&&!mine.length?'<div class="dcard"><p class="text-sm text-slate-400">No tienes hojas de parada pendientes. 🎉</p></div>':''}`;
}
function hpBandejaView(){
  const L=hojas.filter(h=>h.status==='PENDIENTE_ASIGNACION'),libre=L.filter(h=>!h.supUid),asig=L.filter(h=>h.supUid);
  const row=h=>hpCard(h,`<p class="text-xs text-slate-400 mt-1">Abierta por ${esc((h.apertura||{}).name||'')} · ${hpTs((h.apertura||{}).at)}</p><div class="cact flex gap-1 justify-end mt-2">${hpCanClaim(h)?hpBt('🙋 Asumir responsabilidad',`hpClaimGo('${h.id}')`,'bg-emerald-500 text-slate-950'):''}${hpCanAssignSup(h)?hpBt('👤 Asignar supervisor',`hpAssignDlg('${h.id}')`):''}</div>`);
  return `<p class="text-xs text-slate-400 mt-3">Hojas publicadas para todos los supervisores. La primera persona que la asume se queda con ella: el sistema impide que dos supervisores la tomen a la vez.</p>
  <p class="font-semibold mt-3 mb-2">🌐 Sin supervisor (${libre.length})</p>${libre.length?`<div class="grid gap-3 md:grid-cols-2">${libre.map(row).join('')}</div>`:'<p class="text-sm text-slate-500">No hay hojas esperando en la bandeja general.</p>'}
  ${asig.length?`<p class="font-semibold mt-4 mb-2">Asignadas, esperando aceptación (${asig.length})</p><div class="grid gap-3 md:grid-cols-2">${asig.map(h=>hpCard(h,`<p class="text-xs text-slate-400 mt-1">Asignada a <b>${esc(h.supName)}</b></p>${hpCanClaim(h)?`<div class="cact flex gap-1 justify-end mt-2">${hpBt('✔ Aceptar',`hpClaimGo('${h.id}')`,'bg-emerald-500 text-slate-950')}</div>`:''}`)).join('')}</div>`:''}`;
}
function hpRelevosView(){
  const pend=hojas.filter(h=>h.status==='EN_RELEVO'&&hpCanSee(h)),hist=[];
  hojas.filter(hpCanSee).forEach(h=>hpRels(h).forEach(r=>hist.push({h,r})));hist.sort((a,b)=>(b.r.ts||0)-(a.r.ts||0));
  const rcv=h=>hpRels(h).find(r=>r.estado==='PENDIENTE');
  return `<p class="font-semibold mt-3 mb-2">🔄 Pendientes de continuidad (${pend.length})</p>${pend.length?`<div class="grid gap-3 md:grid-cols-2">${pend.map(h=>{const r=rcv(h);return hpCard(h,`<p class="text-xs text-slate-400 mt-1">Entrega ${esc(r?r.supSal.name:'')} · turno ${esc(r?r.turnoSal:'')} · ${r?r.ejec+' ejecutadas, '+r.parc+' parciales, '+r.pend+' pendientes':''}</p><div class="cact flex gap-1 justify-end mt-2">${hpBt('Ver relevo',`hpOpen('${h.id}','rel')`)}${r&&isSup()&&r.supSal.uid!==me.uid?hpBt('✍️ Recibir',`hpRecvDlg('${h.id}')`,'bg-amber-500 text-slate-950'):''}</div>`)}).join('')}</div>`:'<p class="text-sm text-slate-500">No hay relevos esperando recepción.</p>'}
  <p class="font-semibold mt-4 mb-2">Historial de relevos (${hist.length})</p>${hist.length?`<div class="ltw"><table class="ltbl"><thead><tr><th>Hoja</th><th>N°</th><th>Fecha</th><th>Entrega</th><th>Recibe</th><th>Resumen</th><th>Estado</th></tr></thead><tbody>${hist.slice(0,100).map(({h,r})=>`<tr class="clk" onclick="hpOpen('${h.id}','rel')"><td class="nw"><b class="mono text-amber-400">${esc(h.num)}</b></td><td>${r.n}</td><td class="nw">${hpTs(r.ts)}</td><td>${esc(r.supSal.name)}<span class="lsub">turno ${esc(r.turnoSal)}</span></td><td>${esc(r.supEnt?r.supEnt.name:'—')}</td><td class="text-xs">${r.ejec} ejec. · ${r.parc} parc. · ${r.pend} pend.</td><td><span class="bdg" style="color:${r.estado==='RECIBIDO'?'#10b981':'#a78bfa'};border-color:currentColor">${r.estado==='RECIBIDO'?'Recibido':'Pendiente'}</span></td></tr>`).join('')}</tbody></table></div>`:'<p class="text-sm text-slate-500">Aún no hay relevos.</p>'}`;
}
// Registros anteriores de "Órdenes de trabajo": se conservan completos y solo se pueden consultar
function hpCfgView(){
  const L=hpDest();
  return `<div class="dcard"><p class="font-semibold">✉️ Destinatarios autorizados para el envío de hojas</p><p class="text-xs text-slate-400">Los define la empresa. El sistema no trae ninguno por defecto ni inventa direcciones: solo se podrá enviar a las personas que registres aquí o a las direcciones que escriba quien envía.</p>
   ${L.length?`<div class="space-y-1 mt-3">${L.map((d,i)=>`<div class="flex justify-between items-center gap-2 text-sm py-1 border-b border-slate-700"><div class="min-w-0"><b>${esc(d.name)}</b> <span class="text-xs text-slate-400">${esc(d.cargo||'')}</span><br><span class="mono text-xs">${esc(d.email)}</span></div>${hpBt('✕',`hpDestDel(${i})`,'bg-red-500/20 text-red-400')}</div>`).join('')}</div>`:'<p class="text-sm text-slate-500 mt-3">Aún no hay destinatarios configurados.</p>'}
   <form onsubmit="hpDestAdd(event)" class="g3 mt-3" style="align-items:end"><label class="block text-xs text-slate-400 font-semibold">Nombre<input class="inp mt-1 font-normal" name="n" maxlength="80" required></label><label class="block text-xs text-slate-400 font-semibold">Correo<input class="inp mt-1 font-normal" name="e" type="email" maxlength="120" required></label><label class="block text-xs text-slate-400 font-semibold">Cargo (opcional)<input class="inp mt-1 font-normal" name="c" maxlength="80"></label><button class="btn bg-amber-500 text-slate-950">＋ Agregar destinatario</button></form></div>
  <div class="dcard"><p class="font-semibold">🔌 Integración de correo</p><p class="text-xs text-slate-400">Estado actual: <b>${esc(hpMailMode()==='function'?'envío automático por Cloud Function':'preparación del documento (el correo se abre en tu aplicación de correo con el PDF listo para adjuntar)')}</b>. Para activar el envío automático, sigue las instrucciones de <span class="mono">functions/hp-mail.example.js</span> y cambia <span class="mono">window.HP_MAIL</span> en <span class="mono">config.js</span>. Mientras tanto el resto de la aplicación funciona normalmente.</p></div>`;
}
function hpDestAdd(ev){ev.preventDefault();const f=new FormData(ev.target),e=String(f.get('e')||'').trim().toLowerCase(),n=String(f.get('n')||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return note('Escribe un correo válido.');if(hpDest().some(d=>d.email===e))return note('Ese correo ya está en la lista.');
  hpSaveDest([...hpDest(),{id:uid('d'),name:n,email:e,cargo:String(f.get('c')||'').trim()}])}
function hpDestDel(i){const d=hpDest()[i];if(!d)return;ask('¿Quitar a '+d.name+' de los destinatarios?',()=>hpSaveDest(hpDest().filter((_,j)=>j!==i)),'Quitar')}
function hpDashCard(){ // tarjeta del Inicio
  if(!me||!loadedCols.has('hp_hojas'))return '';const T=hpTodo().filter(x=>!['borrador'].includes(x.k));if(!T.length)return '';
  const act=T.filter(x=>x.k!=='ejec');
  return `<div class="dcard" style="border-color:rgba(245,158,11,.55)"><div class="flex justify-between items-center gap-2"><div><p class="font-semibold">🛑 Hojas de parada (${T.length})</p><p class="text-xs text-slate-400">${act.length?act.length+' requieren tu acción':'Tienes hojas en ejecución'}</p></div><button onclick="hpGo('mi')" class="btn bg-slate-700 !py-1">Mi bandeja</button></div>
   ${T.slice(0,4).map(x=>`<div class="flex justify-between items-center gap-2 text-sm border-t border-slate-700 mt-2" style="padding-top:.6rem"><div class="min-w-0"><b class="mono">${esc(x.h.num)}</b> · <b class="text-amber-400">${esc(x.h.equipoCod||hpEq(x.h).code)}</b><p class="text-xs text-slate-400">${esc(x.t)}</p></div>${hpBt('Abrir',`hpOpen('${x.h.id}')`,'bg-amber-500 text-slate-950')}</div>`).join('')}</div>`;
}

/* ======================== Formulario de apertura / edición (SGG-FOR-MTTO-41) ======================== */
const hpRow=(name,v,id,x)=>name!=='act'?`<div class="flex gap-2 mt-1 hp-r" ${id?`data-id="${esc(id)}"`:''}><input class="inp" name="${name}" maxlength="400" value="${esc(v||'')}" placeholder="Describe el trabajo…"><button type="button" class="btn bg-red-500/20 !py-1" aria-label="Quitar" onclick="this.closest('.hp-r').remove()">✕</button></div>`
 :`<div class="hp-r mt-2" ${id?`data-id="${esc(id)}"`:''} style="border:1px solid #334155;border-radius:.7rem;padding:.55rem"><div class="flex gap-2"><input class="inp" name="act" maxlength="400" value="${esc(v||'')}" placeholder="Describe el trabajo…"><button type="button" class="btn bg-red-500/20 !py-1" aria-label="Quitar" onclick="this.closest('.hp-r').remove()">✕</button></div>
 <input class="inp mt-1" name="actObs" maxlength="400" value="${esc((x&&x.obsPrev)||'')}" placeholder="Observación: qué se encontró o qué hay que hacer (opcional)">
 <div class="flex gap-2 items-center flex-wrap mt-1"><label class="btn bg-amber-500 text-slate-950 !py-1" style="display:inline-flex;align-items:center;cursor:pointer">📷 Fotos del ANTES<input type="file" accept="image/*" multiple style="display:none" onchange="hpRowPh(this)"></label><span class="text-xs text-slate-400 hp-phn">${id&&typeof hpD!=='undefined'&&hpD.id===id?'':''}</span></div><div class="hp-ph hp-rph mt-1"></div></div>`;
async function hpRowPh(inp){
  const row=inp.closest('.hp-r'),files=[...inp.files];inp.value='';if(!files.length)return;const n=row.querySelector('.hp-phn');n.textContent='Procesando…';
  row._ph=(row._ph||[]).concat(await hpPhotoFiles(files));hpRowPhDraw(row);
}
function hpRowPhDraw(row){
  const ph=row._ph||[];row.querySelector('.hp-phn').textContent=ph.length?ph.length+' foto(s) por guardar':'';
  row.querySelector('.hp-rph').innerHTML=ph.map((p,i)=>`<div><img src="${p.data}" alt="Foto ${i+1}"><button type="button" class="text-[11px] text-red-400" onclick="const r=this.closest('.hp-r');r._ph.splice(${i},1);hpRowPhDraw(r)">Quitar</button></div>`).join('');
}
function hpAddRow(box,name){const b=$(box);b.insertAdjacentHTML('beforeend',hpRow(name,''));const i=b.querySelectorAll('input');i[i.length-1].focus()}
function hpFormMot(){const m=(document.querySelector('#hpf [name=mot]:checked')||{}).value||'';$('hp-sint').style.display=HP_SINT.includes(m)?'':'none';$('hp-motot').style.display=m==='OTRO'?'':'none'}
const hpFlotas=()=>[...new Set(fleet.map(e=>e.category).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
// al elegir la flota, el selector de equipos muestra solo los equipos de esa flota
function hpFormFlota(fl){const s=$('hp-eq');if(!s)return;const L=fleet.filter(e=>(e.category||'')===fl).sort((a,b)=>String(a.code).localeCompare(String(b.code)));
  s.innerHTML='<option value="">'+(fl?(L.length?'Selecciona el equipo':'Esta flota no tiene equipos'):'Primero elige la flota')+'</option>'+L.map(e=>`<option value="${esc(e.id)}">${esc(e.code)} · ${esc(e.brand||'')} ${esc(e.model||'')}</option>`).join('');s.value=''}
function hpFormEq(fid){const e=fleet.find(x=>x.id===fid)||{};const hm=document.querySelector('#hpf [name=horom]');if(hm&&!hm.value&&e.hours!=null&&e.hours!=='')hm.value=e.hours}
function hpFormModo(){const el=$('hp-supsel');if(!el)return;const m=(document.querySelector('#hpf [name=modo]:checked')||{}).value;el.style.display=m==='SUP'?'':'none'}
// ¿Quién aperturó? Cada persona abre con su propia firma; el planner puede elegir a otra persona del personal y se precarga la firma que ella tiene registrada
const hpSigOf=uid=>uid===me.uid?mySig():((usersList.find(u=>u.uid===uid)||{}).signature||'');
function hpAperPick(){
  const mine=`<b>${esc(me.name)}</b> · ${esc(me.position||hpRoleL(hpRole()))} <span class="chipm">${esc(hpRoleL(hpRole()))}</span>`;
  if(!isAdmin()||!usersList.length)return `<p class="text-sm">${mine}</p>`;
  const L=usersList.filter(u=>u.active!==false&&u.uid!==me.uid&&u.role!=='admin').sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
  return `<label class="block text-xs text-slate-400 font-semibold">¿Quién aperturó la hoja? *<select class="inp mt-1 font-normal" name="aperUid" onchange="hpAperSel(this.value)"><option value="${esc(me.uid)}">Yo · ${esc(me.name)} (${esc(hpRoleL(hpRole()))})${mySig()?'':' — sin firma registrada'}</option>${L.map(u=>`<option value="${esc(u.uid)}">${esc(u.name)} · ${esc(u.position||'')} (${esc(hpRoleL(hpRoleOf(u)))})${u.signature?'':' — sin firma registrada'}</option>`).join('')}</select></label>`;
}
function hpAperSel(uid){
  const u=uid===me.uid?me:(usersList.find(x=>x.uid===uid)||{}),sg=hpSigOf(uid);sigInit(sg);
  const n=$('hp-aper-note');if(n)n.innerHTML=uid===me.uid?'Firma con tu firma registrada. Es obligatoria para aperturar la hoja; el borrador no la pide.':sg?`Se usa la firma registrada de <b>${esc(u.name)}</b>. Quedará anotado que la hoja fue registrada por ti a su nombre.`:`<span class="text-amber-400"><b>${esc(u.name)}</b> no tiene firma registrada: regístrala en Admin (✏️) para poder aperturar a su nombre.</span>`;
}
function hpForm(id,opt){
  opt=opt||{};const h=id?hpById(id):null;if(id&&!h)return;
  if(h&&!hpCanEdit(h))return note('Esta hoja ya está asignada: solo se puede ver, no modificar.');
  const pre=!h||hpPre(h),sup=isSup(),n=hpNow(),v=h||{fecha:n.fecha,hora:n.hora,resp:'EMPRESA',turnoAp:new Date().getHours()>=7&&new Date().getHours()<19?'DIA':'NOCHE',prioridad:'MEDIA',modo:sup?'AUTO':'BANDEJA'};
  const progs=h?hpActs(h):[],curEq=fleet.find(e=>e.id===v.fleetId)||{},eqs=[...fleet].sort((a,b)=>String(a.code).localeCompare(String(b.code),'es',{numeric:true}));
  const ro=(x)=>!pre&&!opt.special?'disabled':'';
  const sups=techList().filter(u=>u.role==='supervisor'||u.role==='admin');
  const radio=(nm,val,lab,chk)=>`<label class="hp-rd"><input type="radio" name="${nm}" value="${esc(val)}" ${chk?'checked':''} ${nm==='mot'?'onchange="hpFormMot()"':nm==='modo'?'onchange="hpFormModo()"':''}><span>${esc(lab)}</span></label>`;
  // Sin asignación inicial: la hoja queda como trabajo libre; cualquier supervisor/jefe/planner la asume, designa al técnico y ambos firman el inicio
  const asig=!h||(h.status==='BORRADOR')?`<div class="fsec"><div class="fsec-h"><span>8</span>Responsable de la apertura</div>
      <div class="hp-op">${hpAperPick()}<p class="text-[11px] text-slate-500 mb-2" id="hp-aper-note">Firma con tu firma registrada. Es obligatoria para aperturar la hoja; el borrador no la pide. Al aperturar, la hoja queda <b>libre</b>: todos los supervisores, el jefe y el planner la ven en Hojas de parada y un supervisor la asume.</p>${sigBox('Firma del responsable de la apertura',1)}</div></div>`:'';
  show(`<div class="flex justify-between items-start"><div><h3 class="font-bold text-lg">${opt.special?'🔐 Modificación especial':h?'✏️ Editar':'＋ Nueva'} hoja de parada</h3><p class="text-xs text-slate-400">${HP.cod} · ${h?esc(h.num):'el código correlativo se asigna al guardar ('+fmtNum('hp',numMax('hp')+1)+')'}</p></div><button type="button" onclick="${h?`hpOpen('${h.id}')`:'tryHide()'}" class="btn bg-slate-700 !py-1" aria-label="Cerrar">✕</button></div>
  <form id="hpf" onsubmit="hpFormSave(event,'${id||''}',${opt.special?1:0})" class="space-y-3 mt-3">
   ${opt.special?`<div class="fsec" style="border-color:#f59e0b88"><label class="block text-xs text-amber-400 font-semibold">Motivo de la modificación especial *<textarea class="inp mt-1 font-normal" name="motEsp" rows="2" maxlength="300" placeholder="Queda registrado en la auditoría" required></textarea></label></div>`:''}
   <div class="fsec"><div class="fsec-h"><span>1</span>Datos generales</div><div class="g2">
     <label class="block text-xs text-slate-400 font-semibold">Flota *<select id="hp-flota" class="inp mt-1 font-normal" name="flotaSel" onchange="hpFormFlota(this.value)" ${ro()} required><option value="">Selecciona la flota</option>${hpFlotas().map(f=>`<option value="${esc(f)}" ${f===(curEq.category||v.flota||'')?'selected':''}>${esc(f)}</option>`).join('')}</select></label>
     <label class="block text-xs text-slate-400 font-semibold">Equipo / código *<select id="hp-eq" class="inp mt-1 font-normal" name="fleetId" onchange="hpFormEq(this.value)" ${ro()} required><option value="">${curEq.category||v.flota?'Selecciona el equipo':'Primero elige la flota'}</option>${eqs.filter(e=>(e.category||'')===(curEq.category||v.flota||'')).map(e=>`<option value="${esc(e.id)}" ${e.id===v.fleetId?'selected':''}>${esc(e.code)} · ${esc(e.brand||'')} ${esc(e.model||'')}</option>`).join('')}</select></label>
     <label class="block text-xs text-slate-400 font-semibold">N° de parada<input class="inp mt-1 font-normal mono" value="${esc(h?h.num:fmtNum('hp',numMax('hp')+1))}" readonly><span class="block text-[11px] text-slate-500 font-normal mt-1">${h?'Correlativo fijo de la hoja':'Se asigna solo y en secuencia al guardar (si otro usuario toma este número antes, se usa el siguiente)'}</span></label>
     <label class="block text-xs text-slate-400 font-semibold">Indicar proveedor<input class="inp mt-1 font-normal" name="proveedor" maxlength="120" value="${esc(v.proveedor||'')}"></label>
     <label class="block text-xs text-slate-400 font-semibold">Área de trabajo<input class="inp mt-1 font-normal" name="area" maxlength="120" value="${esc(v.area||'')}" placeholder="Taller, frente, tajo…"></label>
     <input type="hidden" name="componente" value="${esc(v.componente||'')}"></div>
     <div class="g3 mt-2"><div><p class="text-xs text-slate-400 font-semibold">Responsable</p><div class="flex gap-3 mt-1">${radio('resp','EMPRESA','Empresa',v.resp!=='PROVEEDOR')}${radio('resp','PROVEEDOR','Proveedor',v.resp==='PROVEEDOR')}</div></div>
      <div><p class="text-xs text-slate-400 font-semibold">Turno</p><div class="flex gap-3 mt-1">${radio('turnoAp','DIA','Día',v.turnoAp!=='NOCHE')}${radio('turnoAp','NOCHE','Noche',v.turnoAp==='NOCHE')}</div></div>
      <label class="block text-xs text-slate-400 font-semibold">Prioridad<select class="inp mt-1 font-normal" name="prioridad">${HP_PR.map(p=>`<option ${p===v.prioridad?'selected':''}>${p}</option>`).join('')}</select></label></div></div>
   <div class="fsec"><div class="fsec-h"><span>2</span>Datos de parada</div><div class="g3">
     <label class="block text-xs text-slate-400 font-semibold">Fecha *<input class="inp mt-1 font-normal" type="date" name="fecha" value="${esc(v.fecha||'')}" ${ro()} required></label>
     <label class="block text-xs text-slate-400 font-semibold">Hora *<input class="inp mt-1 font-normal" type="time" name="hora" value="${esc(v.hora||'')}" ${ro()} required></label>
     <label class="block text-xs text-slate-400 font-semibold">Horómetro<input class="inp mt-1 font-normal" type="number" step="any" min="0" inputmode="decimal" name="horom" value="${esc(v.horom??'')}" ${ro()}></label></div>
     <p class="text-[11px] text-slate-500 mt-1">La fecha y hora de apertura de la hoja se registran solas (${h?hpTs((h.apertura||{}).at):'al guardar'}) junto con quien la abre.</p></div>
   <div class="fsec"><div class="fsec-h"><span>3</span>Motivo de parada</div><div class="flex gap-2 flex-wrap">${HP_MOT.map(([k,l])=>radio('mot',k,l,v.motivo===k)).join('')}</div>
     <label id="hp-motot" class="block text-xs text-slate-400 font-semibold mt-2" style="display:${v.motivo==='OTRO'?'':'none'}">Otro (indicar)<input class="inp mt-1 font-normal" name="motOtro" maxlength="160" value="${esc(v.motOtro||'')}"></label>
     <label id="hp-sint" class="block text-xs text-slate-400 font-semibold mt-2" style="display:${HP_SINT.includes(v.motivo)?'':'none'}">Síntoma (en caso de MCI, MCP, mantto. predictivo o mejorativo)<input class="inp mt-1 font-normal" name="sintoma" maxlength="300" value="${esc(v.sintoma||'')}"></label>
     <p class="text-xs text-slate-400 font-semibold mt-3">Sistema</p><div class="flex gap-2 flex-wrap mt-1">${HP_SIS.map(s=>`<label class="hp-rd"><input type="checkbox" name="sis" value="${esc(s)}" ${(v.sistemas||[]).includes(s)?'checked':''}><span>${esc(s)}</span></label>`).join('')}</div>
     <label class="block text-xs text-slate-400 font-semibold mt-2">Otro sistema (si marcaste OTRO)<input class="inp mt-1 font-normal" name="sisOtro" maxlength="120" value="${esc(v.sisOtro||'')}"></label></div>
   <div class="fsec"><div class="fsec-h"><span>4</span>Descripción de la actividad o intervención</div><textarea class="inp" name="descripcion" rows="3" maxlength="1500" placeholder="Qué se va a intervenir y por qué">${esc(v.descripcion||'')}</textarea></div>
   <div class="fsec"><div class="fsec-h"><span>5</span>Tareas programadas a ejecutar</div>${pre?`<div id="hp-fa">${(progs.length?progs:[{}]).map(a=>hpRow('act',a.desc,a.id,a)).join('')}</div><button type="button" class="btn bg-slate-700 !py-1 mt-2" onclick="hpAddRow('hp-fa','act')">＋ Agregar actividad</button>`:'<p class="text-xs text-slate-400">Las actividades se gestionan en la pestaña Ejecución una vez iniciada la hoja.</p>'}</div>
   <div class="fsec"><div class="fsec-h"><span>6</span>Recomendaciones técnicas</div><div id="hp-fr">${((v.recs&&v.recs.length)?v.recs:['']).map(r=>hpRow('rec',r)).join('')}</div><button type="button" class="btn bg-slate-700 !py-1 mt-2" onclick="hpAddRow('hp-fr','rec')">＋ Agregar recomendación</button></div>
   <div class="fsec"><div class="fsec-h"><span>7</span>Observaciones generales</div><textarea class="inp" name="obs" rows="3" maxlength="2000">${esc(v.obs||'')}</textarea></div>
   ${asig}${hpErrBox('hp-ferr')}
   <div class="flex justify-end gap-2 pt-3 border-t border-slate-700 flex-wrap" style="position:sticky;bottom:-1rem;background:#1e293b;padding-bottom:1rem;margin-top:.75rem;z-index:5"><button type="button" onclick="${h?`hpOpen('${h.id}')`:'tryHide()'}" class="btn bg-slate-700">Cancelar</button>
     ${!h||h.status==='BORRADOR'?`<button type="button" class="btn bg-slate-600 text-white" onclick="const f=$('hpf');f._d=1;f.noValidate=true;f.requestSubmit()">💾 Guardar borrador</button><button type="submit" class="btn bg-amber-500 text-slate-950" onclick="this.form._d=0;this.form.noValidate=false">Aperturar hoja</button>`:`<button class="btn bg-amber-500 text-slate-950">Guardar cambios</button>`}</div></form>`,'52rem');
  hpFormMot();hpFormModo();if(!h||h.status==='BORRADOR')sigInit(mySig());
}
async function hpFormSave(ev,id,special){
  ev.preventDefault();if(hpBusy)return;const form=ev.target,f=new FormData(form),draft=!!form._d,g=k=>String(f.get(k)??'').trim(),old=id?hpById(id):null;
  const err=m=>hpShowErr('hp-ferr',m);
  if(old&&!hpCanEdit(old))return err('Esta hoja ya está asignada: solo se puede ver, no modificar.');
  const fid=g('fleetId')||(old?old.fleetId:'');if(!fid)return err('Selecciona el equipo.');
  const mot=g('mot'),sis=f.getAll('sis'),acts=[...form.querySelectorAll('#hp-fa .hp-r')].map(r=>({id:r.dataset.id||'',d:r.querySelector('input').value.trim(),o:((r.querySelector('[name=actObs]')||{}).value||'').trim(),ph:r._ph||[]})).filter(x=>x.d),recs=f.getAll('rec').map(x=>String(x).trim()).filter(Boolean);
  const modo=(!old||old.status==='BORRADOR')?'BANDEJA':(old?old.modo:'BANDEJA'); // la apertura siempre deja la hoja libre (sin supervisor asignado)
  if(!draft){
    if((!old||hpPre(old)||special)&&(!g('fecha')||!g('hora')))return err('Indica la fecha y la hora de la parada.');
    if(!mot)return err('Selecciona el motivo de parada.');
    if(mot==='OTRO'&&!g('motOtro'))return err('Indica cuál es el otro motivo de parada.');
    if(HP_SINT.includes(mot)&&!g('sintoma'))return err('El formato pide el SÍNTOMA para este motivo de parada.');
    if(!sis.length)return err('Selecciona al menos un sistema.');
    if(sis.includes('OTRO')&&!g('sisOtro'))return err('Indica cuál es el otro sistema.');
    if(!g('descripcion'))return err('Describe la actividad o intervención.');
    if((!old||hpPre(old))&&!acts.length)return err('Registra al menos una actividad programada.');
    if(modo==='SUP'&&!g('supUid')&&(!old||old.status==='BORRADOR'))return err('Selecciona el supervisor al que se asignará.');
  }
  if(special&&!g('motEsp'))return err('Escribe el motivo de la modificación especial.');
  const needSig=!draft&&(!old||old.status==='BORRADOR');
  let opener=null;const aperUid=g('aperUid');
  if(needSig&&aperUid&&aperUid!==me.uid){ // apertura a nombre de otra persona (solo planner): exige la firma que esa persona tiene registrada, nunca una dibujada
    if(!isAdmin())return err('Solo el planner puede registrar la apertura a nombre de otra persona.');
    const u=usersList.find(x=>x.uid===aperUid&&x.active!==false);if(!u)return err('No se encontró a la persona que aperturó la hoja.');
    if(!u.signature)return err(u.name+' no tiene firma registrada: regístrala en Admin para aperturar a su nombre.');
    if(sig.dirty||sig.src!==u.signature)return err('Para aperturar a nombre de '+u.name+' se usa su firma registrada: vuelve a elegirla en la lista.');
    opener={uid:u.uid,name:u.name,pos:u.position||'',role:hpRoleOf(u)};
  }
  if(needSig&&!sig.drawn)return err('Falta la firma del responsable de la apertura: usa la firma registrada o dibújala en el recuadro blanco.');
  const apSig=needSig?sigData():'';
  const base={...hpFromEquipo(fid),proveedor:g('proveedor'),area:g('area'),componente:g('componente'),resp:g('resp')||'EMPRESA',turnoAp:g('turnoAp')||'DIA',prioridad:g('prioridad')||'MEDIA',
    ...( (!old||hpPre(old)||special)?{fecha:g('fecha'),hora:g('hora'),horom:g('horom')===''?'':Number(g('horom'))}:{}),motivo:mot,motOtro:mot==='OTRO'?g('motOtro'):'',sintoma:HP_SINT.includes(mot)?g('sintoma'):'',
    sistemas:sis,sisOtro:sis.includes('OTRO')?g('sisOtro'):'',descripcion:g('descripcion'),recs,obs:g('obs')};
  // aviso de posible duplicado: otra hoja abierta para el mismo equipo
  const dup=hojas.find(x=>x.id!==id&&x.fleetId===fid&&hpOpenSt(x)&&x.status!=='BORRADOR');
  const go=async()=>{hpBusy=true;try{
    if(!old){
      let sup=null;if(modo==='SUP')sup=techList().find(u=>u.uid===g('supUid'));else if(modo==='AUTO'&&isSup())sup=me;
      if(sup&&sup.uid===me.uid&&isSup()){sup={uid:me.uid,name:me.name,position:me.position||''}}
      const acc=!!sup&&(modo==='AUTO'||sup.uid===me.uid),acts_={},phQ=[];acts.forEach((a,i)=>{const aid=uid('a');acts_[aid]={id:aid,n:i+1,desc:a.d,obsPrev:a.o,estado:'PENDIENTE',extra:false,addedBy:me.name,addedUid:me.uid,addedAt:Date.now()};a.ph.forEach(p=>phQ.push({...p,actId:aid,actN:i+1,tipo:'ANTES'}))});
      const h={...base,acts:acts_,modo:sup?(acc?'AUTO':'SUP'):'BANDEJA',supUid:sup?sup.uid:'',supName:sup?sup.name:'',supPos:sup?(sup.position||''):'',supAcepto:acc,tecs:[],firmas:{},relevos:{}};
      h.status=draft?'BORRADOR':hpPreStatus(h);
      const r=await hpRun(hpCreate(h,apSig,opener));if(!r)return;if(phQ.length)await hpRun(hpWritePhotos(r.id,phQ,r));toast('✅ '+r.num+(draft?' guardada como borrador':' aperturada'));hpOpen(r.id);
    }else{
      let extraF;const phQ=[];const patch={...base};const diff=Object.keys(base).filter(k=>JSON.stringify(base[k])!==JSON.stringify(old[k]??(Array.isArray(base[k])?[]:'')));
      if(hpPre(old)){ // actividades programadas: actualizar, agregar y quitar (solo antes de iniciar)
        const keep=new Set(acts.filter(a=>a.id).map(a=>a.id));
        hpActs(old).forEach(a=>{if(!keep.has(a.id)&&!hpD.fotos.some(x=>x.actId===a.id)){patch['acts.'+a.id]=null;diff.push('actividad '+hpNn(hpActIdx(old,a))+' quitada')}});
        let nn=Math.max(0,...hpActs(old).map(a=>a.n||0));
        acts.forEach(a=>{if(a.id&&(old.acts||{})[a.id]){const o_=old.acts[a.id];if(o_.desc!==a.d||(o_.obsPrev||'')!==a.o){patch['acts.'+a.id]={...o_,desc:a.d,obsPrev:a.o};diff.push('actividad editada')}a.ph.forEach(p=>phQ.push({...p,actId:a.id,actN:o_.n||0,tipo:'ANTES'}))}else{const aid=uid('a');patch['acts.'+aid]={id:aid,n:++nn,desc:a.d,obsPrev:a.o,estado:'PENDIENTE',extra:!hpPre(old),addedBy:me.name,addedUid:me.uid,addedAt:Date.now()};diff.push('actividad agregada');a.ph.forEach(p=>phQ.push({...p,actId:aid,actN:nn,tipo:'ANTES'}))}});
      }
      if(old.status==='BORRADOR'){ // se apertura desde borrador
        let sup=null;if(modo==='SUP')sup=techList().find(u=>u.uid===g('supUid'));else if(modo==='AUTO'&&isSup())sup=me;
        const acc=!!sup&&(modo==='AUTO'||sup.uid===me.uid);Object.assign(patch,{modo:sup?(acc?'AUTO':'SUP'):'BANDEJA',supUid:sup?sup.uid:'',supName:sup?sup.name:'',supPos:sup?(sup.position||''):'',supAcepto:acc});
        if(!draft)patch.status=hpPreStatus({...old,...patch,supUid:patch.supUid,supAcepto:patch.supAcepto});
        if(apSig){const now=Date.now(),fid=id+'__apertura__'+now,op=opener||{uid:me.uid,name:me.name,pos:me.position||'',role:hpRole()},por=op.uid!==me.uid?{por:me.name,porUid:me.uid}:{};
          patch['firmas.apertura']={uid:op.uid,name:op.name,pos:op.pos||'',role:op.role,at:now,fid,...por};
          extraF=[{col:'hp_firmas',data:clean({id:fid,hojaId:old.id,num:old.num,key:'apertura',uid:op.uid,name:op.name,pos:op.pos||'',role:op.role,ts:now,data:apSig,...por})}]}
      }
      const det=(special?'MODIFICACIÓN ESPECIAL ('+g('motEsp')+') · ':'')+(old.status==='BORRADOR'&&!draft?'Aperturó la hoja desde borrador · ':'')+(diff.length?'Cambió: '+[...new Set(diff)].join(', '):'Sin cambios en los datos');
      const r=await hpRun(hpSave(id,patch,special?'MODIF_ESPECIAL':old.status==='BORRADOR'&&!draft?'APERTURA':'EDITA',det,extraF));if(r===null)return;if(phQ.length)await hpRun(hpWritePhotos(id,phQ));toast('✅ Cambios guardados');hpOpen(id);
    }}finally{hpBusy=false}};
  if(dup&&!old)ask('Ya hay una hoja abierta para este equipo ('+dup.num+' · '+HP_ST[dup.status].l+'). ¿Crear otra de todas formas?',go,'Crear otra','bg-amber-500 text-slate-950');else go();
}

/* ======================== Detalle por etapas ======================== */
function hpOpen(id,tabk){
  const h=hpById(id);if(!h)return note('No se encontró la hoja de parada.');
  if(!hpCanSee(h))return note('No tienes acceso a esta hoja de parada.');
  if(hpDetId!==id||tabk)hpTab=tabk||hpTab;if(hpDetId!==id&&!tabk)hpTab=hpPendTab(h)||'res';
  if(hpDetId!==id)hpPend={};
  hpDetId=id;hpEv=null;hpWatch(id);hpDetail();
}
const HP_STEPS=['Apertura','Asignación y programación','Ejecución','Verificación y cierre'];
const HP_STEP_AT={BORRADOR:0,PENDIENTE_ASIGNACION:1,PENDIENTE_PROGRAMACION:1,ASIGNADA:2,PENDIENTE_INICIO:2,EN_EJECUCION:2,EN_RELEVO:2,PENDIENTE_VERIFICACION:3,FINALIZADA:3,CERRADA:4,ANULADA:-1};
// La barra de pasos también es la navegación: cada paso abre su apartado y dice quién actúa en él
const HP_STEP_TAB=['res','prog','eje','cie'],HP_STEP_WHO=['','Supervisor','Técnico','Supervisor y jefe'];
const hpTabBtn=(k,l,pend)=>`<button type="button" onclick="hpTab='${k}';hpDetail()" class="btn ${hpTab===k?'bg-amber-500 text-slate-950':'bg-slate-700'} !py-1" style="white-space:nowrap">${l}${pend===k&&hpTab!==k?' <span style="color:#f59e0b" title="Tienes algo pendiente aquí">●</span>':''}</button>`;
function hpStepper(h,tabsV,pend){
  const at=HP_STEP_AT[h.status],tv=tabsV||hpTabsFor(h);
  if(at<0)return `<p class="text-sm text-slate-400 mt-2">🚫 Hoja anulada${h.anulacion?': '+esc(h.anulacion.motivo):''}</p><div class="subbar mt-2">${tv.map(([k,l])=>hpTabBtn(k,l,pend)).join('')}</div>`;
  return `<div class="hp-step mt-2">${HP_STEPS.map((s,i)=>{const k=HP_STEP_TAB[i],ok=tv.some(t=>t[0]===k);
    return `<div class="hp-s ${i<at?'done':i===at?'cur':''}${hpTab===k?' sel':''}" ${ok?`role="button" tabindex="0" onclick="hpTab='${k}';hpDetail()" onkeydown="if(event.key==='Enter')this.click()"`:''}>${i<at?'✔ ':''}${s}${pend===k&&hpTab!==k?' <span style="color:#f59e0b" title="Tienes algo pendiente aquí">●</span>':''}${HP_STEP_WHO[i]?`<small>${HP_STEP_WHO[i]}</small>`:''}</div>`}).join('')}</div>`;
}
function hpNext(h){ // qué sigue y quién lo hace
  const f=h.firmas||{},id=h.id,B=(t,fn,c)=>hpBt(t,fn,c||'bg-amber-500 text-slate-950'),L=[];
  const who=(n,t)=>`<p class="text-sm">${t}</p>`;
  switch(h.status){
    case 'BORRADOR':if(hpMine(h)||hpJefe())L.push(['Esta hoja es un borrador. Complétala y aperturala para iniciar el flujo.',hpCanEdit(h)||hpMine(h)?B('✏️ Completar y aperturar',`hpForm('${id}')`):'']);break;
    case 'PENDIENTE_ASIGNACION':L.push([h.supUid?`Asignada a <b>${esc(h.supName)}</b>: debe aceptarla y programarla (técnico, fecha y turno) en un solo paso.`:'Está en la bandeja general: un supervisor debe asumirla y programarla en un solo paso.',(hpCanClaim(h)?B(h.supUid===me.uid?'✔ Aceptar y programar':'🙋 Asumir y programar',`hpClaimGo('${id}')`):'')+(hpCanAssignSup(h)?B('👤 Asignar supervisor',`hpAssignDlg('${id}')`,'bg-slate-700'):'')+(h.supUid===me.uid||(hpJefe()&&h.supUid)?B('↩️ Devolver a bandeja',`hpReleaseDlg('${id}')`,'bg-slate-700'):'')]);break;
    case 'PENDIENTE_PROGRAMACION':L.push([`<b>${esc(h.supName)}</b> debe designar técnico(s), fecha y turno.`,hpCanProg(h)?B('🗓️ Programar',`hpProgDlg('${id}')`):'']);break;
    case 'ASIGNADA':case 'PENDIENTE_INICIO':{
      const errs=hpStartErrors(h),has=!!f.ini_sup;
      L.push([errs.length?esc(errs[0]):has?'Autorizada por el supervisor: ya puede iniciarse la ejecución.':'Falta la firma de autorización del supervisor para iniciar.',(!errs.length&&has&&(hpSupAct(h)||hpIsTec(h))?B('▶ Iniciar ejecución',`hpIniciarGo('${id}')`):'')+(!errs.length&&!has&&hpSupAct(h)?B('✍️ Firmar autorización (supervisor)',`hpSignDlg('${id}','ini_sup')`):'')]);break}
    case 'EN_EJECUCION':break; // sin recuadro: el apartado Ejecución muestra el avance y la firma; el relevo está en «Relevos»
    case 'EN_RELEVO':{const r=hpRels(h).find(x=>x.estado==='PENDIENTE');L.push([`Relevo N° ${r?r.n:''} entregado por <b>${esc(r?r.supSal.name:'')}</b>: falta que el supervisor entrante lo reciba.`,r&&isSup()&&r.supSal.uid!==me.uid?B('✍️ Recibir relevo',`hpRecvDlg('${id}')`):'']);break}
    case 'PENDIENTE_VERIFICACION':if(hpTab==='cie'&&hpRole()!=='tecnico')break;L.push(['El técnico culminó los trabajos. El supervisor verifica actividades y evidencias; con su firma la hoja queda cerrada.',hpSupAct(h)?B('🔍 Verificar y cerrar',`hpSignDlg('${id}','fin_sup')`)+B('↩️ Devolver a ejecución',`hpReturnDlg('${id}')`,'bg-slate-700'):'']);break;
    case 'FINALIZADA':if(hpTab==='cie'&&hpRole()!=='tecnico')break;L.push(['Hoja verificada y firmada. Falta cerrarla.',hpSupAct(h)?B('✅ Cerrar hoja',`hpCerrarAsk('${id}')`,'bg-emerald-500 text-slate-950'):'']);break;
    case 'CERRADA':break; // la hoja cerrada ya se ve en la insignia de estado y en el resumen
  }
  return L.map(([t,b])=>`<div class="dcard" style="border-color:${(HP_ST[h.status]||{}).c}88;margin-top:.6rem"><p class="text-sm"><b>Siguiente paso:</b> ${t}</p>${b?`<div class="flex gap-1 flex-wrap mt-2">${b}</div>`:''}</div>`).join('');
}
function hpDetail(keep){
  const h=hpById(hpDetId);if(!h){hide();return}
  const m=$('modal'),sc=keep&&m.firstElementChild?m.firstElementChild.scrollTop:0,e=hpEq(h);
  const tabsV=hpTabsFor(h);if(!tabsV.some(t=>t[0]===hpTab))hpTab='res';const pend=hpPendTab(h);
  const body=hpTab==='prog'?hpTabProg(h):hpTab==='eje'?hpTabEje(h):hpTab==='rel'?hpTabRel(h):hpTab==='cie'?hpTabCie(h):hpTab==='his'?hpTabHis(h):hpTabRes(h);
  show(`<div id="hpd"><div class="flex justify-between items-center mb-2">${window.bkBackId?'<button type="button" onclick="bkBackGo()" class="text-sm text-slate-400">← Volver al backlog</button>':'<button type="button" onclick="hide()" class="text-sm text-slate-400">← Volver</button>'}<button type="button" onclick="hide()" aria-label="Cerrar" class="text-slate-400 text-xl leading-none px-2">✕</button></div><div class="flex justify-between items-start gap-2"><div class="min-w-0"><p class="ilab">Hoja de parada · ${HP.cod}</p><p class="text-xl font-bold mono">${esc(h.num)} ${hpStBadge(h.status)}</p><p class="text-sm"><b class="text-amber-400">${esc(h.equipoCod||e.code)}</b> <span class="text-slate-400">${esc(h.flota||e.category||'')} ${esc(e.brand||'')} ${esc(e.model||'')}</span> ${hpPrB(h.prioridad)}</p></div></div>
   ${hpStepper(h,tabsV,pend)}${h.status==='ANULADA'?'':`<div class="flex gap-1 flex-wrap mt-2 hp-tabs2">${tabsV.filter(([k])=>k==='rel'||k==='his').map(([k,l])=>hpTabBtn(k,l,pend)).join('')}</div>`}${hpNext(h)}
   <div class="mt-3">${body}</div></div>`,'60rem');
  if(sc&&m.firstElementChild)m.firstElementChild.scrollTop=sc;
}
const hpSigCard=(h,k,title)=>{const meta=(h.firmas||{})[k],img=meta?hpSigImg(hpD.firmas,meta):'';
  return `<div class="bg-slate-900/50 border border-slate-700 rounded-lg p-3 hp-sig"><p class="text-[11px] text-slate-400 font-semibold">${title}</p>${meta?`${img?`<img src="${esc(img)}" alt="Firma de ${esc(meta.name)}" class="mt-1">`:'<p class="text-xs text-slate-500 mt-1">Cargando firma…</p>'}<p class="text-xs mt-1"><b>${esc(meta.name)}</b>${meta.pos?' · '+esc(meta.pos):''}</p><p class="text-[11px] text-slate-400">${hpTs(meta.at)}</p>${meta.por?`<p class="text-[11px] text-slate-500">Registrada por ${esc(meta.por)}</p>`:''}`:`<p class="text-xs text-amber-400 mt-2">⏳ Pendiente de firma</p>`}</div>`};
const hpBkOf=h=>h&&h.bkId?(typeof backlogs!=='undefined'?backlogs.find(x=>x.id===h.bkId):null)||null:null; // backlog del que nació la hoja
// Previsualiza el PDF del backlog de origen y permite volver a la hoja (informativo)
async function hpBkPdf(id){
  const h=hpById(id),b=hpBkOf(h);if(!b)return note('No se encontró el backlog de origen de esta hoja.');
  const prev=window.fileOut;
  window.fileOut=(blob,name,title)=>{window.fileOut=prev;const url=URL.createObjectURL(blob);
    show(`<h3 class="font-bold text-emerald-400 mb-1">${title}</h3><p class="text-xs text-slate-400 mb-1">${esc(name)}</p><p class="text-xs text-slate-500 mb-3">Backlog de origen de la hoja ${esc(h.num)} (informativo).</p>${pdfBtns({blob,name,url})}
    <div class="flex justify-end mt-3"><button type="button" onclick="hpOpen('${id}')" class="btn bg-slate-800 border border-slate-600">Volver a la hoja</button></div>`)};
  try{await makePdfBk(b.id)}catch(e){console.error(e);note('No se pudo generar el PDF del backlog.')}finally{window.fileOut=prev}
}
function hpTabRes(h){
  const a=h.apertura||{},acts=hpActs(h);
  return `<div class="dcard"><div class="igrid">${hpI('Código / N° parada',esc(h.num))}${hpI('Equipo',esc(h.equipoCod))}${hpI('Flota',esc(h.flota))}${hpI('Proveedor',esc(h.proveedor))}
   ${hpI('Responsable',esc(h.resp))}${hpI('Turno (apertura)',esc(h.turnoAp))}${hpI('Fecha de parada',fmtD(h.fecha))}${hpI('Hora',esc(h.hora))}${hpI('Horómetro',h.horom!==''&&h.horom!=null?fmtH(h.horom):'')}
   ${hpI('Motivo de parada',esc(HP_MOT_L(h.motivo)+(h.motOtro?' - '+h.motOtro:'')))}${hpI('Síntoma',esc(h.sintoma))}${hpI('Prioridad',esc(h.prioridad))}${hpI('Área de trabajo',esc(h.area))}${hpI('Sistema / componente',esc(h.componente))}
   ${hpI('Sistemas',esc((h.sistemas||[]).map(s=>s==='OTRO'&&h.sisOtro?'OTRO: '+h.sisOtro:s).join(', ')))}${hpI('Abierta por',esc(a.name||'')+(a.role?' ('+hpRoleL(a.role)+')':''))}${hpI('Apertura',hpTs(a.at))}
   ${hpI('Supervisor responsable',h.supUid?esc(h.supName)+(!h.supAcepto?' (sin aceptar)':''):'Libre · sin asumir')}${hpI('Técnico(s)',esc(hpTecs(h)))}${hpI('Fecha / turno asignado',h.fechaProg?fmtD(h.fechaProg)+' · '+esc(h.turno||''):'')}${hpI('Estado',hpStBadge(h.status))}${hpCloseBy(h)?hpI('Cerrada por',esc(hpCloseBy(h))):''}${hpCloseParts(h).length?hpI('Cierre',hpTs((hpCloseParts(h).slice(-1)[0]||{}).at)):''}</div></div>
  <div class="dcard"><p class="ilab">Descripción de la actividad o intervención</p><p class="text-sm whitespace-pre-wrap">${esc(h.descripcion||'—')}</p>${hpBkOf(h)?`<div class="mt-3">${hpBt('📄 Ver PDF del backlog '+esc(h.bkNum||bkNo(hpBkOf(h))),`hpBkPdf('${h.id}')`)}<p class="text-xs text-slate-500 mt-1">Solo informativo: para tener una idea general de la falla reportada.</p></div>`:''}${h.obs?`<p class="ilab mt-3">Observaciones generales</p><p class="text-sm whitespace-pre-wrap">${esc(h.obs)}</p>`:''}${h.obsSup?`<p class="ilab mt-3">Observaciones del supervisor</p><p class="text-sm whitespace-pre-wrap">${esc(h.obsSup)}</p>`:''}</div>
  <div class="dcard"><p class="ilab">Actividades (${acts.length})</p>${acts.length?`<ol class="mt-1" style="list-style:none;padding:0">${acts.map((x,i)=>`<li class="text-sm py-1 border-b border-slate-700 flex justify-between gap-2"><span><b class="mono">${hpNn(i+1)}</b> ${esc(x.desc)}${x.extra?' <span class="chipm" style="color:#fbbf24;border-color:#fbbf2466">añadida en ejecución</span>':''}</span>${hpAeB(x.estado||'PENDIENTE')}</li>`).join('')}</ol>`:'<p class="text-sm text-slate-500">Sin actividades.</p>'}
   ${(h.recs||[]).length?`<p class="ilab mt-3">Recomendaciones técnicas</p><ol class="mt-1" style="list-style:decimal;padding-left:1.2rem">${h.recs.map(r=>`<li class="text-sm">${esc(r)}</li>`).join('')}</ol>`:''}</div>
  <div class="flex gap-2 flex-wrap mt-3">${hpCanEdit(h)?hpBt('✏️ Editar datos',`hpForm('${h.id}')`):''}${hpCanDelete(h)?hpBt('🗑️ Eliminar hoja',`hpDeleteAsk('${h.id}')`,'bg-red-500/20 text-red-400'):''}${hpJefe()&&!hpCanEdit(h)&&h.status!=='ANULADA'?hpBt('🔐 Modificación especial',`hpForm('${h.id}',{special:1})`):''}${hpCanAnular(h)?hpBt('🚫 Anular',`hpAnularDlg('${h.id}')`,'bg-red-500/20 text-red-400'):''}${hpCanPdf(h)?hpBt('📄 PDF',`hpMakePdf('${h.id}')`):''}</div>`;
}
function hpTabProg(h){
  const acts=hpActs(h),pre=hpPre(h);
  return `<div class="dcard"><p class="font-semibold">👤 Asignación del supervisor</p><div class="igrid mt-2">${hpI('Modo de asignación',esc({SUP:'Asignada directamente',AUTO:'El supervisor que apertura gestiona y ejecuta',BANDEJA:'Bandeja general'}[h.modo]||'—'))}${hpI('Supervisor responsable',esc(h.supName)||'Sin asignar')}${hpI('Aceptación',h.supUid?(h.supAcepto?'✔ Aceptada '+hpTs(h.supAt):'⏳ Pendiente'):'—')}</div>
    <div class="flex gap-1 flex-wrap mt-3">${hpCanClaim(h)?hpBt(h.supUid===me.uid?'✔ Aceptar':'🙋 Asumir',`hpClaimGo('${h.id}')`,'bg-emerald-500 text-slate-950'):''}${hpCanAssignSup(h)?hpBt('👤 Asignar supervisor',`hpAssignDlg('${h.id}')`):''}${(h.supUid===me.uid||(hpJefe()&&h.supUid))&&['PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO'].includes(h.status)?hpBt('↩️ Devolver a bandeja',`hpReleaseDlg('${h.id}')`):''}</div></div>
  <div class="dcard"><div class="flex justify-between items-start gap-2"><p class="font-semibold">🗓️ Programación y técnico</p>${hpCanProg(h)&&h.supAcepto?hpBt(h.fechaProg?'✏️ Actualizar':'🗓️ Programar',`hpProgDlg('${h.id}')`):''}</div>
    <div class="igrid mt-2">${hpI('Técnico responsable',esc(hpTecs(h))||'Sin designar')}${hpI('Fecha de ejecución',h.fechaProg?fmtD(h.fechaProg):'')}${hpI('Turno',esc(h.turno||''))}${hpI('Estado',hpStBadge(h.status))}</div>${h.obsSup?`<p class="ilab mt-3">Observaciones del supervisor</p><p class="text-sm whitespace-pre-wrap">${esc(h.obsSup)}</p>`:''}</div>
  ${hpRole()==='tecnico'?'':`  <div class="dcard"><div class="flex justify-between items-start gap-2"><p class="font-semibold">📝 Actividades programadas (${acts.length})</p>${pre&&(hpSupAct(h)||hpMine(h))?hpBt('＋ Actividad',`hpActDlg('${h.id}','')`):''}</div>
    ${acts.length?acts.map((a,i)=>`<div class="flex justify-between items-center gap-2 text-sm py-2 border-b border-slate-700"><span class="min-w-0"><b class="mono">${hpNn(i+1)}</b> ${esc(a.desc)}${a.obsPrev?`<br><span class="text-xs text-slate-400">${esc(a.obsPrev)}</span>`:''}<br><span class="text-xs">${hpBt('📷 Fotos del antes ('+hpPhotosOf(a,'ANTES').length+')',`hpEvDlg('${h.id}','${a.id}')`)}</span></span>${pre&&(hpSupAct(h)||hpMine(h))?`<span class="flex gap-1">${hpBt('✏️',`hpActDlg('${h.id}','${a.id}')`)}${hpBt('🗑️',`hpActDelAsk('${h.id}','${a.id}')`,'bg-red-500/20 text-red-400')}</span>`:''}</div>`).join(''):'<p class="text-sm text-slate-500 mt-2">Aún no hay actividades programadas.</p>'}</div>`}`;
}
function hpPhotosOf(a,t){return hpD.id===hpDetId?hpD.fotos.filter(f=>f.actId===a.id&&f.tipo===t):[]}
// Estado de cada actividad en tres opciones; los demás estados (en proceso, reprogramada) siguen disponibles en «Editar»
const HP_AE_K={EJECUTADA:'ok',PARCIAL:'pa',NO_EJECUTADA:'no'},HP_AE_MOT=['Falta repuesto','Falta herramienta','Sin tiempo','Otro'];
function hpTabEje(h){
  const acts=hpActs(h),run=['EN_EJECUCION','EN_RELEVO','PENDIENTE_VERIFICACION','FINALIZADA','CERRADA'].includes(h.status),can=hpCanWork(h)&&hpOpenSt(h)&&h.status==='EN_EJECUCION',lock=['PENDIENTE_VERIFICACION','FINALIZADA','CERRADA'].includes(h.status);
  const tot=acts.length,ok=acts.filter(a=>a.estado==='EJECUTADA').length,pct=tot?Math.round(ok*100/tot):0;
  const card=(a,i)=>{const an=hpPhotosOf(a,'ANTES'),mine=a.resp&&a.resp.uid===(me||{}).uid,real=HP_AE_K[a.estado]||'',sel=hpPend[a.id]||real;
    const B=(k,l,c)=>`<button type="button" class="btn ${c} !py-1" style="${sel===k?'box-shadow:0 0 0 2px currentColor;font-weight:700':'opacity:.65'}" ${can?`onclick="hpActSet('${h.id}','${a.id}','${k}')"`:'disabled'}>${l}</button>`;
    const mot=can&&(sel==='pa'||sel==='no')?`<div class="flex gap-1 flex-wrap mt-2">${HP_AE_MOT.map(m=>`<button type="button" class="btn !py-1 ${real===sel&&String(a.just||'').indexOf(m)===0?'bg-sky-500/30 text-sky-300':'bg-slate-700'}" style="border-radius:999px;font-size:12px" onclick="hpActMot('${h.id}','${a.id}','${m}')">${m}</button>`).join('')}</div>
      <input id="hpmd-${a.id}" class="inp mt-2" maxlength="300" placeholder="${sel==='pa'?'Qué quedó pendiente (opcional)':'Detalle (opcional)'}">${real===sel&&a.just?'':'<p class="text-xs mt-1" style="color:#fbbf24">Elige un motivo para guardar.</p>'}`:'';
    return `<div class="hp-act" style="${mine?'border-color:#f59e0b88':''}"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><span class="mono text-xs text-slate-400">ACTIVIDAD ${hpNn(i+1)}${a.extra?' · <span style="color:#fbbf24">AÑADIDA DURANTE LA EJECUCIÓN por '+esc(a.addedBy||'')+'</span>':''}</span><p class="font-semibold">${esc(a.desc)}</p></div>${hpAeB(a.estado||'PENDIENTE')}</div>
     ${a.obsPrev?`<p class="text-xs mt-2"><b class="text-amber-400">Indicado al registrar:</b> ${esc(a.obsPrev)}</p>`:''}
     ${can?`<div class="flex gap-1 flex-wrap mt-3">${B('ok','✔ Realizada','bg-emerald-500/20 text-emerald-400')}${B('pa','◐ Parcial','bg-amber-500/20 text-amber-400')}${B('no','✖ No realizada','bg-red-500/20 text-red-400')}</div>${mot}`:''}
     ${a.obs?`<p class="text-xs mt-2"><b class="text-slate-400">Observaciones:</b> ${esc(a.obs)}</p>`:''}${a.just?`<p class="text-xs mt-1" style="color:#fca5a5"><b>Justificación:</b> ${esc(a.just)}</p>`:''}
     ${an.length?`<div class="hp-ph mt-2">${an.slice(0,6).map(f=>`<img src="${esc(f.data)}" alt="${f.tipo}" onclick="hpPhotoView('${f.id}')" loading="lazy">`).join('')}</div>`:''}
     <div class="flex justify-between items-center gap-2 flex-wrap mt-3"><span class="text-xs text-slate-400">${esc((a.resp||{}).name||'Sin responsable')}${a.ini?' · '+hpDT(a.ini):''}${a.fin?' → '+hpDT(a.fin).slice(-5):''}</span>
      <span class="flex gap-1">${can?hpBt('✏️ Editar',`hpActDlg('${h.id}','${a.id}')`):''}${an.length||hpCanEvid(h)?hpBt(an.length?'📷 Fotos ('+an.length+')':'📷 Foto (opcional)',`hpEvDlg('${h.id}','${a.id}')`):''}</span></div></div>`};
  // la firma va al final: el técnico responde primero cada actividad
  const sinResp=acts.filter(a=>!['EJECUTADA','PARCIAL','NO_EJECUTADA','REPROGRAMADA'].includes(a.estado||'PENDIENTE'));
  const falta=sinResp.length?sinResp.map(a=>'Responde la actividad '+hpNn(hpActIdx(h,a))+' (realizada, parcial o no realizada).'):hpActErrors(h);
  const firma=h.status!=='EN_EJECUCION'?'':hpIsTec(h)?`<div class="dcard" style="border-color:#10b98188"><p class="font-semibold">✍️ Firmar y culminar</p>${falta.length?`<p class="text-xs mt-1 text-slate-400">Para firmar te falta:</p><ul class="text-xs mt-1" style="list-style:disc;padding-left:1.2rem;color:#fbbf24">${falta.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="text-xs mt-1" style="color:#4ade80">Todas las actividades están respondidas. Ya puedes firmar.</p>'}<div class="mt-3">${hpBt('🏁 Culminar trabajos y firmar',`hpSignDlg('${h.id}','fin_tec')`,'bg-emerald-500 text-slate-950')}</div></div>`:`<div class="dcard"><p class="text-sm text-slate-400">Esperando que el técnico firme su trabajo.</p></div>`;
  return `<div class="dcard"><div class="flex justify-between items-baseline gap-2"><p class="font-semibold">Avance de actividades</p><span class="text-2xl font-bold" style="color:#34d399">${pct} %</span></div>
    <div style="height:8px;border-radius:4px;background:rgba(148,163,184,.25);margin-top:.4rem"><div style="height:8px;border-radius:4px;width:${pct}%;background:#10b981"></div></div>
    <p class="text-xs text-slate-400 mt-1">${ok} de ${tot} actividades ejecutadas</p>
    ${lock?'<p class="text-xs mt-2" style="color:#fbbf24">🔒 Enviada a validación: las actividades ya no se pueden modificar.</p>':''}
    ${!run?'<p class="text-xs text-amber-400 mt-2">La ejecución se habilita cuando el supervisor y el técnico firman el inicio.</p>':''}
    ${h.devuelta&&h.status==='EN_EJECUCION'?`<p class="text-xs mt-2" style="color:#fca5a5">↩️ Devuelta por ${esc(h.devuelta.by)}: ${esc(h.devuelta.motivo)}</p>`:''}</div>
   <div class="space-y-2 mt-2">${acts.length?acts.map(card).join(''):'<p class="text-sm text-slate-500">Sin actividades registradas.</p>'}</div>
   ${can?`<div class="dcard mt-2"><div class="flex gap-1 flex-wrap">${hpBt('＋ Actividad adicional',`hpActDlg('${h.id}','')`,'bg-amber-500 text-slate-950')}</div></div>`:''}
   ${firma}`;
}
function hpTabRel(h){
  const R=hpRels(h),open=R.find(r=>r.estado==='PENDIENTE');
  return `<div class="dcard"><div class="flex justify-between items-start gap-2 flex-wrap"><div><p class="font-semibold">🔄 Relevos de guardia</p><p class="text-xs text-slate-400">La hoja conserva un único código y todo el historial de turnos. No se genera una hoja nueva por cada relevo.</p></div>
   <div class="flex gap-1 flex-wrap">${hpSupAct(h)&&h.status==='EN_EJECUCION'?hpBt('🔄 GENERAR RELEVO DE GUARDIA',`hpRelevoDlg('${h.id}')`,'bg-amber-500 text-slate-950'):''}${open&&isSup()&&open.supSal.uid!==me.uid?hpBt('✍️ Recibir relevo',`hpRecvDlg('${h.id}')`,'bg-amber-500 text-slate-950'):''}</div></div></div>
  ${R.length?R.slice().reverse().map(r=>hpRelevoCard(h,r)).join(''):'<p class="text-sm text-slate-500 mt-2">Esta hoja aún no tiene relevos.</p>'}`;
}
function hpRelevoCard(h,r){
  const ph=hpD.id===h.id?hpD.fotos.filter(f=>f.relId===r.id):[],st=a=>(HP_AE[a.estado]||{}).l;
  return `<div class="dcard"><div class="flex justify-between items-start gap-2"><p class="font-semibold">Relevo N° ${r.n} · ${hpTs(r.ts)}</p><span class="bdg" style="color:${r.estado==='RECIBIDO'?'#10b981':'#a78bfa'};border-color:currentColor">${r.estado==='RECIBIDO'?'✔ Recibido':'⏳ Pendiente de recepción'}</span></div>
   <div class="igrid mt-2">${hpI('Entrega (turno '+esc(r.turnoSal)+')',esc(r.supSal.name))}${hpI('Recibe',esc(r.supEnt?r.supEnt.name:'—'))}${hpI('Turno entrante',esc(r.turnoEnt||''))}${hpI('Técnicos entrantes',esc((r.tecsEnt||[]).map(t=>t.name).join(', ')))}</div>
   <p class="text-xs mt-2"><b>${r.ejec}</b> ejecutadas · <b>${r.parc}</b> parciales/en proceso · <b>${r.pend}</b> pendientes</p>
   <div class="mt-2 text-xs space-y-1">${(r.snap||[]).map(a=>`<div class="flex justify-between gap-2 border-b border-slate-700 py-1"><span><b class="mono">${hpNn(a.n)}</b> ${esc(a.desc)}${a.obs?` <span class="text-slate-400">· ${esc(a.obs)}</span>`:''}</span><span style="white-space:nowrap">${esc(st(a))}</span></div>`).join('')}</div>
   <p class="ilab mt-3">Condiciones actuales del equipo</p><p class="text-sm whitespace-pre-wrap">${esc(r.condEquipo)}</p><p class="ilab mt-2">Condiciones de seguridad relevantes</p><p class="text-sm whitespace-pre-wrap">${esc(r.seguridad)}</p>
   ${r.obs?`<p class="ilab mt-2">Observaciones</p><p class="text-sm whitespace-pre-wrap">${esc(r.obs)}</p>`:''}${r.recom?`<p class="ilab mt-2">Recomendaciones para el siguiente turno</p><p class="text-sm whitespace-pre-wrap">${esc(r.recom)}</p>`:''}${r.obsEnt?`<p class="ilab mt-2">Observaciones del supervisor entrante</p><p class="text-sm whitespace-pre-wrap">${esc(r.obsEnt)}</p>`:''}
   ${ph.length?`<p class="ilab mt-2">Fotografías del estado actual (${ph.length})</p><div class="hp-ph mt-1">${ph.map(f=>`<img src="${esc(f.data)}" alt="Relevo" onclick="hpPhotoView('${f.id}')" loading="lazy">`).join('')}</div>`:(r.nFotos?`<p class="text-xs text-slate-500 mt-2">${r.nFotos} foto(s) cargándose…</p>`:'')}
   <div class="g2 mt-3">${(()=>{const sg=(m,t)=>`<div class="bg-slate-900/50 border border-slate-700 rounded-lg p-3 hp-sig"><p class="text-[11px] text-slate-400 font-semibold">${t}</p>${m?`<img src="${esc(hpSigImg(hpD.firmas,m))}" alt="Firma" class="mt-1"><p class="text-xs mt-1"><b>${esc(m.name)}</b></p><p class="text-[11px] text-slate-400">${hpTs(m.at)}</p>`:'<p class="text-xs text-amber-400 mt-2">⏳ Pendiente</p>'}</div>`;return sg(r.firmaSal,'Supervisor saliente')+sg(r.firmaEnt,'Supervisor entrante')})()}</div></div>`;
}
// Todos los perfiles descargan y comparten el PDF en cualquier estado de la hoja (el pie de página indica el estado)
const hpCanPdf=h=>!!h;
function hpTabCieTec(h){
  const st=h.status,sup=esc(h.supName||'el supervisor');let est;
  if(st==='CERRADA')est=`<p class="text-sm" style="color:#4ade80">✅ <b>Validada y cerrada</b> por ${esc(hpCloseBy(h)||h.cerradaPor||h.supName||'el supervisor')}${h.cerradaAt?' · '+hpTs(h.cerradaAt):''}.</p>`;
  else if(st==='PENDIENTE_VERIFICACION'||st==='FINALIZADA')est=`<p class="text-sm">⏳ <b>Pendiente de validación</b> por <b>${sup}</b>.</p>`;
  else if(st==='ANULADA')est='<p class="text-sm text-slate-400">🚫 Hoja anulada.</p>';
  else est=`<p class="text-sm text-slate-400">Aún no se culminan los trabajos. Cuando los culmines (apartado Ejecución), la hoja quedará pendiente de validación por <b>${sup}</b>.</p>`;
  const devu=h.devuelta&&st==='EN_EJECUCION'?`<p class="text-xs mt-2" style="color:#fca5a5">↩️ Devuelta por ${esc(h.devuelta.by)}: ${esc(h.devuelta.motivo)}</p>`:'';
  return `<div class="dcard"><p class="font-semibold">🔍 Validación del cierre</p><div class="mt-2">${est}${devu}</div></div>
  <div class="dcard"><p class="font-semibold">📄 Documento</p><p class="text-xs text-slate-400">Puedes previsualizar el PDF, descargarlo o enviarlo por WhatsApp.${st==='CERRADA'?'':' Saldrá con el estado actual de la hoja.'}</p><div class="flex gap-1 flex-wrap mt-3">${hpBt('📄 Previsualizar · Descargar · WhatsApp',`hpMakePdf('${h.id}')`,'bg-amber-500 text-slate-950')}</div></div>`;
}
function hpTabCie(h){
  if(hpRole()==='tecnico')return hpTabCieTec(h);
  const inc=hpIncomp(h),an=hpAnalisis(h),run=['PENDIENTE_VERIFICACION','FINALIZADA','CERRADA'].includes(h.status);
  const c=h.cierre||{},v=h.verif||{},errs=hpActErrors(h),f=h.firmas||{},acts=hpActs(h);
  // Resumen ordenado del trabajo realizado (supervisor, jefe y planner): contadores, una línea por actividad y datos del cierre
  const nOk=acts.filter(a=>a.estado==='EJECUTADA').length,nPa=acts.filter(a=>a.estado==='PARCIAL').length,nNo=acts.filter(a=>['NO_EJECUTADA','REPROGRAMADA'].includes(a.estado)).length,nSr=acts.length-nOk-nPa-nNo,pct=acts.length?Math.round(nOk*100/acts.length):0;
  const dur=a=>{const m=a.ini&&a.fin?Math.round((new Date(a.fin)-new Date(a.ini))/60000):NaN;return m>=0?(m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min'):''};
  const hh=x=>String(x||'').slice(11,16),dd=x=>String(x||'').slice(0,10);
  const K=(l,x,col)=>`<div style="background:rgba(148,163,184,.14);border-radius:.6rem;padding:.5rem .7rem"><p class="text-xs text-slate-400">${l}</p><p class="text-xl font-bold"${col?` style="color:${col}"`:''}>${x}</p></div>`;
  const row=(a,i)=>{const t=a.ini&&a.fin?(dd(a.ini)===dd(a.fin)?hh(a.ini)+' a '+hh(a.fin):hpDT(a.ini)+' a '+hpDT(a.fin))+(dur(a)?' · '+dur(a):''):a.ini?'Inició '+hpDT(a.ini):'';
    return `<div class="flex justify-between items-start gap-2 py-2" style="border-top:1px solid rgba(148,163,184,.25)"><div class="min-w-0"><p class="text-sm"><b class="mono text-slate-400">${hpNn(i+1)}</b> ${esc(a.desc)}${a.extra?' <span class="chipm" style="color:#fbbf24;border-color:#fbbf2466">añadida en ejecución</span>':''}</p>${t?`<p class="text-xs text-slate-400">${t}</p>`:''}${a.just?`<p class="text-xs" style="color:#fca5a5">Motivo: ${esc(a.just)}</p>`:''}${a.obs&&a.estado!=='EJECUTADA'&&a.obs!==a.just?`<p class="text-xs text-slate-400">Observación: ${esc(a.obs)}</p>`:''}</div>${hpAeB(a.estado||'PENDIENTE')}</div>`};
  const inc2=run&&inc.length?`<div class="mt-2 p-2" style="border:1px solid rgba(245,158,11,.55);background:rgba(245,158,11,.06);border-radius:.6rem"><p class="text-sm font-semibold" style="color:#fbbf24">⚠ Actividades sin completar (${inc.length})</p><p class="text-xs text-slate-400">${h.bkId?'El backlog sigue abierto con lo pendiente. ':''}Los motivos registrados por el técnico están en la lista.</p>
   ${h.jefeRev?`<p class="text-xs mt-2" style="color:#4ade80">✔ Revisado por ${esc(h.jefeRev.by)} · ${hpTs(h.jefeRev.at)}${h.jefeRev.obs?' · '+esc(h.jefeRev.obs):''}</p>`:hpJefe()&&h.status==='CERRADA'?`<form onsubmit="hpJefeRevGo(event,'${h.id}')" class="mt-2 space-y-2"><input class="inp" name="o" maxlength="500" placeholder="Comentario del jefe (opcional)">${hpBt('✔ Marcar como revisado',`this.form.requestSubmit()`,'bg-emerald-500 text-slate-950')}</form>`:''}</div>`:'';
  const pr=(an.pruebas||[]).length,causa=[...(an.causas||[]),an.causaOtro].filter(Boolean).join(', ');
  const cierre=run&&an.estFin?`<div class="igrid mt-3 pt-3" style="border-top:1px solid rgba(148,163,184,.25)">${hpI('Estado final del equipo',esc(an.estFin))}${hpI('Causa raíz',esc(causa||'—'))}${hpI('Acción realizada',esc(an.accion||'—'))}${hpI('Pruebas de cierre',pr?pr+' verificadas':'—')}</div>`:'';
  const det=(pr||c.tecObs)?`<details class="mt-2"><summary class="text-xs text-sky-400" style="cursor:pointer">Ver pruebas y observaciones del técnico</summary>${pr?`<p class="text-xs text-slate-400 mt-2">${esc((an.pruebas||[]).join(' · '))}</p>`:''}${c.tecObs?`<p class="text-xs mt-2"><b class="text-slate-400">Observaciones del técnico:</b> ${esc(c.tecObs)}</p>`:''}</details>`:'';
  const resumen=`<div class="dcard"><div class="flex justify-between items-start gap-2 flex-wrap"><div><p class="font-semibold">Resumen del trabajo realizado</p><p class="text-xs text-slate-400">${c.fecha?'Culminado por '+esc(c.name||'')+' · '+fmtD(c.fecha)+' '+esc(c.hora||'')+(c.horom!==''&&c.horom!=null?' · Horómetro final '+fmtH(c.horom):''):'Aún no se registra la culminación del técnico.'}</p></div>${hpStBadge(h.status)}</div>
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:.5rem;margin-top:.75rem">${K('Realizadas',nOk,'#34d399')}${K('Parciales',nPa,'#fbbf24')}${K('No realizadas',nNo,'#f87171')}${nSr?K('Sin cerrar',nSr):''}${K('Avance',pct+' %')}</div>
   <p class="text-sm font-semibold mt-3">Actividades</p>${acts.length?acts.map(row).join(''):'<p class="text-sm text-slate-500">Sin actividades registradas.</p>'}
   ${inc2}${cierre}${det}
   ${h.status==='EN_EJECUCION'?(errs.length?`<div class="mt-2 text-xs" style="color:#fbbf24"><p class="font-semibold">Antes de culminar:</p>${errs.slice(0,8).map(e=>`<p>• ${esc(e)}</p>`).join('')}</div>`:'<p class="text-xs text-emerald-400 mt-2">✔ Todas las actividades están resueltas.</p>'):''}
   ${hpIsTec(h)&&h.status==='EN_EJECUCION'?`<div class="mt-3">${hpBt('🏁 Culminar trabajos y firmar',`hpSignDlg('${h.id}','fin_tec')`,'bg-emerald-500 text-slate-950')}</div>`:''}</div>`;
  return resumen+`
  <div class="dcard"><p class="font-semibold">🔍 Verificación y cierre (supervisor)</p>${v.at?`<div class="igrid mt-2">${hpI('Verificado por',esc(v.name))}${hpI('Fecha y hora',hpTs(v.at))}</div>${v.obs?`<p class="ilab mt-2">Observaciones finales</p><p class="text-sm whitespace-pre-wrap">${esc(v.obs)}</p>`:''}`:'<p class="text-sm text-slate-400 mt-1">Pendiente de verificación.</p>'}
   <div class="flex gap-1 flex-wrap mt-3">${h.status==='PENDIENTE_VERIFICACION'&&hpSupAct(h)?hpBt('🔍 Verificar y cerrar',`hpSignDlg('${h.id}','fin_sup')`,'bg-amber-500 text-slate-950')+hpBt('↩️ Devolver a ejecución',`hpReturnDlg('${h.id}')`):''}${h.status==='FINALIZADA'&&hpSupAct(h)?hpBt('✅ Cerrar hoja',`hpCerrarAsk('${h.id}')`,'bg-emerald-500 text-slate-950'):''}${hpCanAnular(h)?hpBt('🚫 Anular hoja',`hpAnularDlg('${h.id}')`,'bg-red-500/20 text-red-400'):''}</div></div>
  <div class="dcard"><p class="font-semibold">📄 Documento y envío</p><p class="text-xs text-slate-400">PDF con el formato ${HP.cod}, historial de relevos y anexo fotográfico por actividad.</p>
   <div class="flex gap-1 flex-wrap mt-3">${hpBt('📄 Generar PDF',`hpMakePdf('${h.id}')`,'bg-amber-500 text-slate-950')}${hpBt('✉️ Enviar / compartir',`hpSendDlg('${h.id}')`)}</div>
   ${(h.envios||[]).length?`<p class="ilab mt-3">Documentos enviados</p><div class="space-y-1 mt-1">${h.envios.slice().reverse().map(e=>`<p class="text-xs"><b>${hpTs(e.ts)}</b> · ${esc(e.by)} · ${esc({correo:'correo',compartir:'compartido',descarga:'descargado'}[e.via]||e.via)}${(e.dest||[]).length?' → '+esc(e.dest.map(d=>d.email||d.name).join(', ')):''}</p>`).join('')}</div>`:'<p class="text-xs text-slate-500 mt-2">Aún no se registra ningún envío.</p>'}</div>`;
}
function hpTabHis(h){
  const A=hpD.id===h.id?hpD.audit.slice().reverse():[];
  return `<div class="dcard"><p class="font-semibold">🕘 Historial cronológico y auditoría</p><p class="text-xs text-slate-400">Cada cambio importante queda registrado con quién, cuándo y qué.</p>
   ${A.length?`<div class="hp-tl mt-3">${A.map(a=>`<div><p class="text-xs text-slate-400">${hpTs(a.ts)} · <b>${esc(a.name)}</b> <span class="chipm">${esc(hpRoleL(a.role))}</span></p><p class="text-sm">${esc(a.det)}</p></div>`).join('')}</div>`:'<p class="text-sm text-slate-500 mt-2">Cargando historial…</p>'}</div>`;
}

/* ======================== Acciones con diálogo ======================== */
async function hpIniciarGo(id){const r=await hpIniciar(id);if(r)toast('▶ Hoja en ejecución');hpOpen(id,'eje')}
// Asumir/aceptar + programar + firmar, todo en una ventana
function hpClaimGo(id){
  const h=hpById(id);if(!h||!hpCanClaim(h))return note('No puedes asumir esta hoja en su estado actual.');
  const errs=hpStartErrors({...h,supUid:me.uid,supAcepto:true,tecs:[{uid:'x'}],fechaProg:'x',turno:'DIA'});
  if(errs.length)return note(errs[0]+' Agrégala en la pestaña Programación y vuelve a asumir la hoja.');
  const P=pickList();
  show(`<h3 class="font-bold text-lg">${h.supUid===me.uid?'✔ Aceptar':'🙋 Asumir'} y programar</h3><p class="text-xs text-slate-400">${esc(h.num)} · al firmar asumes la responsabilidad, programas la hoja y autorizas el inicio: pasa directo a EN EJECUCIÓN. El técnico no necesita firmar.</p>
  <form onsubmit="hpClaimProgGo(event,'${id}')" class="space-y-3 mt-3"><div class="fsec"><p class="text-xs text-slate-400 font-semibold">Técnico(s) responsable(s) *</p><div class="flex gap-2 flex-wrap mt-1">${P.length?P.map(u=>`<label class="hp-rd"><input type="checkbox" name="t" value="${esc(u.uid)}"><span>${esc(u.name)}<small> ${esc(u.role==='supervisor'?'(sup.)':'')}</small></span></label>`).join(''):'<p class="text-xs text-amber-400">No hay personal en el directorio. El planner debe registrar a los técnicos en Admin.</p>'}</div></div>
  <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Fecha de ejecución *<input class="inp mt-1 font-normal" type="date" name="f" value="${esc(h.fechaProg||today())}" required></label>
   <div><p class="text-xs text-slate-400 font-semibold">Turno *</p><div class="flex gap-3 mt-2"><label class="hp-rd"><input type="radio" name="tu" value="DIA" ${hpNow().hora>='07:00'&&hpNow().hora<'19:00'?'checked':''}><span>Día</span></label><label class="hp-rd"><input type="radio" name="tu" value="NOCHE" ${hpNow().hora>='07:00'&&hpNow().hora<'19:00'?'':'checked'}><span>Noche</span></label></div></div></div>
  <label class="block text-xs text-slate-400 font-semibold">Observaciones del supervisor<textarea class="inp mt-1 font-normal" name="o" rows="2" maxlength="800">${esc(h.obsSup||'')}</textarea></label>${sigBox('Tu firma (autorización de inicio)')}${hpErrBox('hp-perr')}${btns(`hpOpen('${id}')`,'Firmar y poner en ejecución','bg-emerald-500')}</form>`);
  sigInit(mySig());
}
async function hpClaimProgGo(ev,id){
  ev.preventDefault();if(hpBusy)return;const f=new FormData(ev.target),P=pickList(),tecs=f.getAll('t').map(u=>P.find(x=>x.uid===u)).filter(Boolean).map(u=>({uid:u.uid,name:u.name,pos:u.position||''}));
  if(!tecs.length)return hpShowErr('hp-perr','Designa al menos un técnico responsable.');
  if(!sig.drawn)return hpShowErr('hp-perr','Falta tu firma: dibújala con el dedo o el mouse en el recuadro blanco.');
  const fecha=f.get('f'),turno=f.get('tu'),clash=hojas.filter(x=>x.id!==id&&hpOpenSt(x)&&x.fechaProg===fecha&&x.turno===turno&&(x.tecs||[]).some(t=>tecs.some(n=>n.uid===t.uid))),sd=sigData();
  const go=async()=>{if(hpBusy)return;hpBusy=true;try{const r=await hpAsumirProg(id,{tecs,fecha,turno,obs:f.get('o')},sd);if(r){toast('✔ Hoja asumida y en ejecución');hpOpen(id,'eje')}}finally{hpBusy=false}};
  if(clash.length)ask('Posible duplicidad: '+clash.map(x=>x.num).join(', ')+' ya tiene(n) asignado a un mismo técnico en esa fecha y turno. ¿Continuar de todos modos?',go,'Continuar','bg-amber-500 text-slate-950');else go();
}
function hpAssignDlg(id){
  const h=hpById(id);if(!h||!hpCanAssignSup(h))return note('Solo el jefe de mantenimiento puede asignar supervisores.');
  const S=techList().filter(u=>u.role==='supervisor'||u.role==='admin');
  show(`<h3 class="font-bold text-lg">👤 Asignar supervisor</h3><p class="text-xs text-slate-400">${esc(h.num)} · el supervisor recibirá la hoja en su bandeja y deberá aceptarla.</p>
  <form onsubmit="hpAssignGo(event,'${id}')" class="space-y-3 mt-3"><select class="inp" name="s" required><option value="">Selecciona el supervisor</option>${S.map(u=>`<option value="${esc(u.uid)}" ${u.uid===h.supUid?'selected':''}>${esc(u.name)}${u.position?' · '+esc(u.position):''}</option>`).join('')}</select>${hpErrBox('hp-aerr')}${btns(`hpOpen('${id}')`,'Asignar')}</form>`);
}
async function hpAssignGo(ev,id){ev.preventDefault();const s=new FormData(ev.target).get('s');if(!s)return hpShowErr('hp-aerr','Elige un supervisor.');const r=await hpAssignSup(id,s);if(r)toast('👤 Supervisor asignado');hpOpen(id)}
function hpReleaseDlg(id){show(`<h3 class="font-bold text-lg">↩️ Devolver a la bandeja general</h3><p class="text-xs text-slate-400">La hoja volverá a estar disponible para todos los supervisores.</p><form onsubmit="hpReleaseGo(event,'${id}')" class="space-y-3 mt-3"><label class="block text-xs text-slate-400 font-semibold">Motivo (opcional)<input class="inp mt-1 font-normal" name="m" maxlength="200"></label>${btns(`hpOpen('${id}')`,'Devolver')}</form>`)}
async function hpReleaseGo(ev,id){ev.preventDefault();const r=await hpRelease(id,new FormData(ev.target).get('m'));if(r)toast('↩️ Hoja devuelta a la bandeja');hpOpen(id)}
function hpProgDlg(id){
  const h=hpById(id);if(!h||!hpCanProg(h))return note('Solo el supervisor responsable o el jefe pueden programar.');
  if(!h.supAcepto)return note('La hoja debe tener un supervisor que haya aceptado la responsabilidad.');
  const P=pickList(),sel=new Set((h.tecs||[]).map(t=>t.uid));
  show(`<h3 class="font-bold text-lg">🗓️ Programar hoja de parada</h3><p class="text-xs text-slate-400">${esc(h.num)} · el técnico verá la hoja en su bandeja y recibirá un aviso.</p>
  <form onsubmit="hpProgGo(event,'${id}')" class="space-y-3 mt-3"><div class="fsec"><p class="text-xs text-slate-400 font-semibold">Técnico(s) responsable(s) *</p><div class="flex gap-2 flex-wrap mt-1">${P.length?P.map(u=>`<label class="hp-rd"><input type="checkbox" name="t" value="${esc(u.uid)}" ${sel.has(u.uid)?'checked':''}><span>${esc(u.name)}<small> ${esc(u.role==='supervisor'?'(sup.)':'')}</small></span></label>`).join(''):'<p class="text-xs text-amber-400">No hay personal en el directorio. El planner debe registrar a los técnicos en Admin.</p>'}</div></div>
  <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Fecha de ejecución *<input class="inp mt-1 font-normal" type="date" name="f" value="${esc(h.fechaProg||today())}" required></label>
   <div><p class="text-xs text-slate-400 font-semibold">Turno *</p><div class="flex gap-3 mt-2"><label class="hp-rd"><input type="radio" name="tu" value="DIA" ${h.turno!=='NOCHE'?'checked':''}><span>Día</span></label><label class="hp-rd"><input type="radio" name="tu" value="NOCHE" ${h.turno==='NOCHE'?'checked':''}><span>Noche</span></label></div></div></div>
  <label class="block text-xs text-slate-400 font-semibold">Observaciones del supervisor<textarea class="inp mt-1 font-normal" name="o" rows="3" maxlength="800">${esc(h.obsSup||'')}</textarea></label>${hpErrBox('hp-perr')}${btns(`hpOpen('${id}')`,'Guardar programación')}</form>`);
}
async function hpProgGo(ev,id){
  ev.preventDefault();const f=new FormData(ev.target),P=pickList(),tecs=f.getAll('t').map(u=>P.find(x=>x.uid===u)).filter(Boolean).map(u=>({uid:u.uid,name:u.name,pos:u.position||''}));
  if(!tecs.length)return hpShowErr('hp-perr','Designa al menos un técnico responsable.');
  const fecha=f.get('f'),turno=f.get('tu'),clash=hojas.filter(x=>x.id!==id&&hpOpenSt(x)&&x.fechaProg===fecha&&x.turno===turno&&(x.tecs||[]).some(t=>tecs.some(n=>n.uid===t.uid)));
  const go=async()=>{const r=await hpSaveProg(id,{tecs,fecha,turno,obs:f.get('o')});if(r)toast('🗓️ Programación guardada');hpOpen(id)};
  if(clash.length)ask('Posible duplicidad: '+clash.map(x=>x.num).join(', ')+' ya tiene(n) asignado a un mismo técnico en esa fecha y turno. ¿Asignar de todos modos?',go,'Asignar','bg-amber-500 text-slate-950');else go();
}

/* ---- Firmas (dedo / mouse; firma del perfil precargada y bloqueada, se puede borrar y firmar de nuevo) ---- */
// Análisis de falla y estado final del equipo (técnico al culminar; el supervisor lo revisa y puede corregir)
function hpAnBlock(h,an,tit){
  an=an||{};const cor=hpEsCorrectivo(h),inc=hpIncomp(h);
  return `<div class="fsec"><p class="text-xs text-slate-400 font-semibold mb-2">${tit}</p>
   ${inc.length?`<p class="text-xs mb-2" style="color:#fbbf24">⚠ ${inc.length} actividad(es) sin completar: el backlog seguirá abierto con lo pendiente y se avisará al jefe de mantenimiento.</p>`:''}
   <p class="text-xs text-slate-400 font-semibold">Causa raíz${cor?' *':''}</p>${fxOpts('causa',RP_CAUSA,an.causas||[],'checkbox')}
   <label class="block text-xs text-slate-400 font-semibold mt-2">Otra causa<input class="inp mt-1 font-normal" name="causaOtro" maxlength="200" value="${esc(an.causaOtro||'')}"></label>
   <label class="block text-xs text-slate-400 font-semibold mt-2">Acción realizada / para evitar que se repita${cor?' *':''}<textarea class="inp mt-1 font-normal" name="accion" rows="2" maxlength="1500">${esc(an.accion||'')}</textarea></label>
   <p class="text-xs text-slate-400 font-semibold mt-2">Pruebas y verificación</p>${fxOpts('pru',RP_PRU,an.pruebas||[],'checkbox')}
   <p class="text-xs text-slate-400 font-semibold mt-2">Estado final del equipo *</p>${fxOpts('estFin',FX_EQST,an.estFin||'','radio')}</div>`;
}
const hpAnRead=(form,f)=>({causas:fxVals(form,'causa'),causaOtro:f.get('causaOtro'),accion:f.get('accion'),pruebas:fxVals(form,'pru'),estFin:f.get('estFin')});
function hpSignDlg(id,key){
  const h=hpById(id);if(!h)return;const n=hpNow(),c=h.cierre||{};
  let extra='';
  if(key==='fin_tec'){const errs=hpActErrors(h);if(errs.length)return note(errs[0]+(errs.length>1?' (y '+(errs.length-1)+' más)':''));
    extra=`<div class="fsec"><p class="text-xs text-slate-400 font-semibold mb-2">Datos de cierre (CIERRE DE LA ACTIVIDAD)</p><div class="g3"><label class="block text-xs text-slate-400 font-semibold">Fecha de cierre *<input class="inp mt-1 font-normal" type="date" name="cf" value="${esc(c.fecha||n.fecha)}" required></label><label class="block text-xs text-slate-400 font-semibold">Hora de cierre *<input class="inp mt-1 font-normal" type="time" name="ch" value="${esc(c.hora||n.hora)}" required></label><label class="block text-xs text-slate-400 font-semibold">Horómetro final<input class="inp mt-1 font-normal" type="number" step="any" min="0" name="cm" value="${esc(c.horom??'')}" placeholder="${h.horom!==''&&h.horom!=null?'≥ '+h.horom:''}"></label></div><label class="block text-xs text-slate-400 font-semibold mt-2">Observaciones del técnico<textarea class="inp mt-1 font-normal" name="co" rows="2" maxlength="800">${esc(c.tecObs||'')}</textarea></label></div>`;}
  if(key==='fin_sup'){
    extra=`<div class="fsec"><p class="text-xs text-slate-400">Actividades: ${hpActs(h).filter(a=>a.estado==='EJECUTADA').length} ejecutadas de ${hpActs(h).length} · fotos: ${hpD.fotos.length}</p><label class="hp-rd mt-2"><input type="checkbox" name="vok" required><span>Verifiqué las actividades realizadas y revisé las fotos del antes y las observaciones</span></label><label class="block text-xs text-slate-400 font-semibold mt-2">Observaciones finales<textarea class="inp mt-1 font-normal" name="vo" rows="2" maxlength="800"></textarea></label></div>`;}
  if(key==='fin_tec')extra+=hpAnBlock(h,(h.cierre||{}).an,'Análisis de falla y estado final del equipo (para el reporte de intervención)');
  if(key==='fin_sup')extra=hpAnBlock(h,hpAnalisis(h),'Análisis de falla y estado final · llenado por el técnico: revísalo y corrígelo si hace falta')+extra;
  show(`<h3 class="font-bold text-lg">✍️ ${esc(HP_FIRMAS[key])}</h3><p class="text-xs text-slate-400">${esc(h.num)} · firma <b>${esc(me.name)}</b>. Quedan registrados tu usuario, la fecha y la hora.</p>
  <form onsubmit="hpSignGo(event,'${id}','${key}')" class="space-y-3 mt-3">${extra}${sigBox('Tu firma')}${hpErrBox('hp-serr')}${btns(`hpOpen('${id}')`,key==='fin_sup'?'Firmar y cerrar la hoja':'Firmar y confirmar','bg-emerald-500')}</form>`);
  sigInit(mySig());
}
async function hpSignGo(ev,id,key){
  ev.preventDefault();if(hpBusy)return;if(!sig.drawn)return hpShowErr('hp-serr','Falta tu firma: dibújala con el dedo o el mouse en el recuadro blanco.');
  const f=new FormData(ev.target),x={};
  if(key==='fin_tec')x.cierre={fecha:f.get('cf'),hora:f.get('ch'),horom:String(f.get('cm')??'').trim(),obs:f.get('co'),an:hpAnRead(ev.target,f)};
  if(key==='fin_sup'){x.verifOk=!!f.get('vok');x.obs=f.get('vo');x.an=hpAnRead(ev.target,f)}
  hpBusy=true;try{const r=await hpSign(id,key,sigData(),x);if(r){toast(key==='fin_sup'?'✅ Hoja verificada y cerrada':'✍️ Firma registrada');hpOpen(id,key==='fin_tec'||key==='fin_sup'?'cie':key==='ini_sup'?'eje':'prog')}}finally{hpBusy=false}
}
function hpReturnDlg(id){show(`<h3 class="font-bold text-lg">↩️ Devolver a ejecución</h3><p class="text-xs text-slate-400">El técnico deberá corregir y volver a culminar.</p><form onsubmit="hpReturnGo(event,'${id}')" class="space-y-3 mt-3"><label class="block text-xs text-slate-400 font-semibold">Motivo *<textarea class="inp mt-1 font-normal" name="m" rows="3" maxlength="500" required></textarea></label>${btns(`hpOpen('${id}','cie')`,'Devolver')}</form>`)}
async function hpJefeRevGo(ev,id){ev.preventDefault();const r=await hpJefeRev(id,new FormData(ev.target).get('o'));if(r)toast('✔ Aviso revisado');hpDetail(true)}
async function hpReturnGo(ev,id){ev.preventDefault();const r=await hpReturn(id,new FormData(ev.target).get('m'));if(r)toast('↩️ Devuelta a ejecución');hpOpen(id,'eje')}
function hpCerrarAsk(id){
  const h=hpById(id);if(!h)return;
  ask('¿Cerrar la hoja '+h.num+'? Después ya no se podrán registrar cambios.',async()=>{const r=await hpCerrar(id);if(r)toast('✅ Hoja cerrada');hpOpen(id,'cie')},'Cerrar hoja','bg-emerald-500 text-slate-950');
}
function hpDeleteAsk(id){const h=hpById(id);if(!h||!hpCanDelete(h))return;
  ask('¿Eliminar definitivamente la hoja '+h.num+' ('+(h.equipoCod||'')+')? Se borran también sus fotos, firmas y auditoría. Esta acción no se puede deshacer.',async()=>{
    if(hpBusy)return;hpBusy=true;try{const r=await hpRun(hpDelete(id));if(r){hpUnwatch();hide();toast('🗑️ Hoja '+h.num+' eliminada');render()}}finally{hpBusy=false}},'Eliminar hoja')}
function hpAnularDlg(id){show(`<h3 class="font-bold text-lg">🚫 Anular hoja de parada</h3><p class="text-xs text-slate-400">La hoja y su historial se conservan, pero queda anulada.</p><form onsubmit="hpAnularGo(event,'${id}')" class="space-y-3 mt-3"><label class="block text-xs text-slate-400 font-semibold">Motivo de la anulación *<textarea class="inp mt-1 font-normal" name="m" rows="3" maxlength="500" required></textarea></label>${btns(`hpOpen('${id}')`,'Anular hoja','bg-red-500')}</form>`)}
async function hpAnularGo(ev,id){ev.preventDefault();const r=await hpAnular(id,new FormData(ev.target).get('m'));if(r)toast('🚫 Hoja anulada');hpOpen(id)}

/* ---- Actividades ---- */
const hpDtL=s=>s||'';
function hpActDlg(id,aid){
  const h=hpById(id);if(!h)return;const a=aid?(h.acts||{})[aid]:null,pre=hpPre(h),P=[...(h.tecs||[])];
  if(h.supUid&&!P.some(t=>t.uid===h.supUid))P.push({uid:h.supUid,name:h.supName});
  const v=a||{estado:'PENDIENTE',resp:(h.tecs||[])[0]||null};
  show(`<h3 class="font-bold text-lg">${a?'✏️ Actividad '+hpNn(hpActIdx(h,a)):'＋ '+(pre?'Actividad programada':'Actividad adicional')}</h3><p class="text-xs text-slate-400">${esc(h.num)}${!a&&!pre?' · quedará registrada como AÑADIDA DURANTE LA EJECUCIÓN':''}</p>
  <form onsubmit="hpActGo(event,'${id}','${aid||''}')" class="space-y-3 mt-3"><label class="block text-xs text-slate-400 font-semibold">Descripción del trabajo *<textarea class="inp mt-1 font-normal" name="d" rows="2" maxlength="500" required>${esc(v.desc||'')}</textarea></label>
   <label class="block text-xs text-slate-400 font-semibold">Observación inicial (qué se encontró o qué hay que hacer)<textarea class="inp mt-1 font-normal" name="op" rows="2" maxlength="500">${esc(v.obsPrev||'')}</textarea></label>
   ${pre&&!a?'':`<div class="g2"><label class="block text-xs text-slate-400 font-semibold">Responsable de ejecución<select class="inp mt-1 font-normal" name="r"><option value="">—</option>${P.map(t=>`<option value="${esc(t.uid)}" ${v.resp&&v.resp.uid===t.uid?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
   <label class="block text-xs text-slate-400 font-semibold">Estado de ejecución<select class="inp mt-1 font-normal" name="e" onchange="$('hp-just').style.display=['NO_EJECUTADA','REPROGRAMADA','PARCIAL','PENDIENTE','EN_PROCESO'].includes(this.value)?'':'none'">${Object.keys(HP_AE).map(k=>`<option value="${k}" ${k===(v.estado||'PENDIENTE')?'selected':''}>${HP_AE[k].l}</option>`).join('')}</select></label>
   <label class="block text-xs text-slate-400 font-semibold">Inicio (fecha y hora)<input class="inp mt-1 font-normal" type="datetime-local" name="i" value="${esc(hpDtL(v.ini))}"></label>
   <label class="block text-xs text-slate-400 font-semibold">Término (fecha y hora)<input class="inp mt-1 font-normal" type="datetime-local" name="f" value="${esc(hpDtL(v.fin))}"></label></div>
   <label class="block text-xs text-slate-400 font-semibold">Observaciones<textarea class="inp mt-1 font-normal" name="o" rows="2" maxlength="800">${esc(v.obs||'')}</textarea></label>
   <label id="hp-just" class="block text-xs text-slate-400 font-semibold" style="display:${v.estado&&v.estado!=='EJECUTADA'?'':'none'}">Justificación (obligatoria si queda pendiente, parcial, reprogramada o no ejecutada)<textarea class="inp mt-1 font-normal" name="j" rows="2" maxlength="800">${esc(v.just||'')}</textarea></label>`}
   ${hpErrBox('hp-actr')}${btns(`hpOpen('${id}','${pre?'prog':'eje'}')`,'Guardar actividad')}</form>`);
}
async function hpActGo(ev,id,aid){
  ev.preventDefault();if(hpBusy)return;const f=new FormData(ev.target),h=hpById(id),old=aid?(h.acts||{})[aid]:null,g=k=>String(f.get(k)??'').trim();
  const rid=g('r'),pr=rid?[...(h.tecs||[]),{uid:h.supUid,name:h.supName}].find(t=>t.uid===rid):null;
  const a={...(old||{}),id:aid||uid('a'),desc:g('d'),obsPrev:g('op')};
  if(f.has('e')){a.estado=g('e');a.resp=pr?{uid:pr.uid,name:pr.name}:null;a.ini=g('i');a.fin=g('f');a.obs=g('o');a.just=g('j')}
  hpBusy=true;try{const r=await hpSaveAct(id,a);if(r===false){const e=hpActNorm(h,a);hpShowErr('hp-actr',e[0]||'No se pudo guardar.');return}hpOpen(id,hpPre(h)?'prog':'eje')}finally{hpBusy=false}
}
async function hpActQuick(id,aid,k){
  const h=hpById(id),a=(h.acts||{})[aid];if(!a)return;const n=hpNow();const r=await hpSaveAct(id,k==='ini'?{...a,ini:a.ini||n.dt,estado:a.estado==='PENDIENTE'?'EN_PROCESO':a.estado,resp:a.resp||(h.tecs||[]).find(t=>t.uid===me.uid)||null}:{...a,ini:a.ini||n.dt,fin:n.dt,estado:'EJECUTADA',just:a.just||'',resp:a.resp||(h.tecs||[]).find(t=>t.uid===me.uid)||null});
  if(r===false)hpActDlg(id,aid);
}
async function hpActSet(id,aid,k){ // Realizada se guarda al instante; Parcial / No realizada piden un motivo
  const h=hpById(id),a=h&&(h.acts||{})[aid];if(!a)return;
  if(k==='ok'){delete hpPend[aid];return hpActQuick(id,aid,'fin')}
  hpPend[aid]=k;hpDetail(true);
}
async function hpActMot(id,aid,m){
  const h=hpById(id),a=h&&(h.acts||{})[aid];if(!a)return;
  const k=hpPend[aid]||(a.estado==='PARCIAL'?'pa':'no'),n=hpNow(),el=$('hpmd-'+aid),det=el?el.value.trim():'';
  const r=await hpSaveAct(id,{...a,estado:k==='pa'?'PARCIAL':'NO_EJECUTADA',ini:k==='pa'?(a.ini||n.dt):a.ini||'',fin:'',just:m+(det?' · '+det:''),obs:k==='pa'?(det||a.obs||m):a.obs||'',resp:a.resp||(h.tecs||[]).find(t=>t.uid===me.uid)||null});
  if(r!==false)delete hpPend[aid];
}
function hpActDelAsk(id,aid){const a=(hpById(id).acts||{})[aid];ask('¿Quitar la actividad "'+String(a.desc).slice(0,60)+'"?',()=>hpDelAct(id,aid).then(()=>hpOpen(id,'prog')),'Quitar')}
function hpObsDlg(id){const h=hpById(id);show(`<h3 class="font-bold text-lg">✏️ Observaciones generales</h3><p class="text-xs text-slate-400">${esc(h.num)}</p><form onsubmit="hpObsGo(event,'${id}')" class="space-y-3 mt-3"><textarea class="inp" name="o" rows="6" maxlength="2000">${esc(h.obs||'')}</textarea>${btns(`hpOpen('${id}','eje')`,'Guardar')}</form>`)}
async function hpObsGo(ev,id){ev.preventDefault();const o=String(new FormData(ev.target).get('o')||'').trim();await hpRun(hpSave(id,{obs:o},'OBS','Actualizó las observaciones generales'));hpOpen(id,'eje')}

/* ---- Evidencias fotográficas por actividad (solo fotos del ANTES, sin límite) ---- */
function hpEvDlg(id,aid,keep){
  const h=hpById(id),a=h&&(h.acts||{})[aid];if(!a)return;hpEv={id,aid};hpDetId=id;hpWatch(id);
  const can=hpCanEvid(h),ph=t=>hpD.fotos.filter(f=>f.actId===aid&&f.tipo===t);
  const sec=(t,l)=>`<div class="fsec"><div class="flex justify-between items-center gap-2 flex-wrap"><p class="font-semibold">${l} (${ph(t).length})</p>${can?`<div class="flex gap-1"><label class="btn bg-amber-500 text-slate-950 !py-1" style="display:inline-flex;align-items:center;cursor:pointer">📸 Cámara<input type="file" accept="image/*" capture="environment" style="display:none" onchange="hpPick(this,'${id}','${aid}','${t}')"></label><label class="btn bg-slate-700 !py-1" style="display:inline-flex;align-items:center;cursor:pointer">🖼️ Galería<input type="file" accept="image/*" multiple style="display:none" onchange="hpPick(this,'${id}','${aid}','${t}')"></label></div>`:''}</div>
    <div class="hp-ph mt-2">${ph(t).map(f=>`<div><img src="${esc(f.data)}" alt="${t}" onclick="hpPhotoView('${f.id}')" loading="lazy"><input class="inp mt-1" style="font-size:11px;padding:.25rem .4rem" placeholder="Descripción" value="${esc(f.desc||'')}" maxlength="200" ${can?`onchange="hpPhotoDesc('${f.id}',this.value)"`:'readonly'}><p class="text-[10px] text-slate-400">${hpTs(f.ts)} · ${esc(f.by)}</p>${can&&(f.byUid===me.uid||hpSupAct(h))?`<button type="button" class="text-[11px] text-red-400" onclick="hpPhotoDelAsk('${f.id}')">Quitar</button>`:''}</div>`).join('')||'<p class="text-xs text-slate-500">Sin fotografías.</p>'}</div></div>`;
  const m=$('modal'),sc=keep&&m.firstElementChild?m.firstElementChild.scrollTop:0;
  show(`<div id="hpev"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><h3 class="font-bold text-lg">📷 Evidencias · actividad ${hpNn(hpActIdx(h,a))}</h3><p class="text-xs text-slate-400">${esc(h.num)} · ${esc(a.desc)}</p></div>${hpBt('✕ Volver',`hpOpen('${id}','${hpPre(h)?'prog':'eje'}')`)}</div>
   <p class="text-[11px] text-slate-400 mt-2">Fotos del ANTES: muestran lo observado antes de intervenir. Las puede cargar quien registra la hoja, el supervisor o el técnico, sin esperar aceptación. Cada foto guarda fecha, hora y quien la cargó.</p>
   <div id="hp-up" class="text-xs text-amber-400 mt-1"></div><div class="space-y-2 mt-2">${a.obsPrev?`<div class="fsec"><p class="ilab">Observación</p><p class="text-sm whitespace-pre-wrap">${esc(a.obsPrev)}</p></div>`:''}${sec('ANTES','FOTOS DEL ANTES')}</div></div>`,'52rem');
  if(sc&&m.firstElementChild)m.firstElementChild.scrollTop=sc;
}
async function hpPick(inp,id,aid,tipo){
  const files=[...inp.files];inp.value='';if(!files.length)return;const up=$('hp-up');if(up)up.textContent='Procesando '+files.length+' foto(s)…';
  try{await hpAddPhotos(id,aid,tipo,files)}finally{const u=$('hp-up');if(u)u.textContent=''}
}
function hpPhotoDelAsk(fid){ask('¿Quitar esta fotografía?',()=>hpPhotoDel(fid).then(()=>{if(hpEv)hpEvDlg(hpEv.id,hpEv.aid,true)}),'Quitar')}
function hpPhotoView(fid){
  const f=hpD.fotos.find(x=>x.id===fid);if(!f)return;const d=document.createElement('div');d.id='hp-pv';d.style.cssText='position:fixed;inset:0;z-index:65;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1rem';
  d.innerHTML=`<img src="${esc(f.data)}" alt="Evidencia" style="max-width:100%;max-height:78vh;object-fit:contain;border-radius:.5rem"><p style="color:#e2e8f0;font-size:13px;margin-top:.6rem;text-align:center"><b>${esc(f.tipo==='RELEVO'?'RELEVO':'ACTIVIDAD '+hpNn(f.actN)+' · ANTES')}</b> · ${hpTs(f.ts)} · ${esc(f.by)}${f.desc?'<br>'+esc(f.desc):''}</p><button type="button" class="btn bg-slate-700 mt-3" id="hp-pvx">Cerrar</button>`;
  d.onclick=e=>{if(e.target===d||e.target.id==='hp-pvx')d.remove()};document.body.appendChild(d);
}

/* ---- Relevo de guardia ---- */
function hpRelevoDlg(id){
  const h=hpById(id);if(!h||!hpSupAct(h)||h.status!=='EN_EJECUCION')return note('El relevo lo genera el supervisor responsable cuando la hoja está EN EJECUCIÓN.');
  const A=hpActs(h),c=k=>A.filter(a=>k.includes(a.estado||'PENDIENTE')),pend=A.filter(a=>!['EJECUTADA','PARCIAL','EN_PROCESO'].includes(a.estado||'PENDIENTE'));
  hpRelPh=[];
  const list=(t,L)=>`<div class="bg-slate-900/50 border border-slate-700 rounded-lg p-2"><p class="text-[11px] text-slate-400 font-semibold">${t} (${L.length})</p>${L.length?L.map(a=>`<p class="text-xs">• <b class="mono">${hpNn(hpActIdx(h,a))}</b> ${esc(a.desc)}${a.obs?' — '+esc(a.obs):''}</p>`).join(''):'<p class="text-xs text-slate-500">—</p>'}</div>`;
  show(`<h3 class="font-bold text-lg">🔄 Generar relevo de guardia</h3><p class="text-xs text-slate-400">${esc(h.num)} · turno ${esc(h.turno||'')} saliente · el relevo queda en el historial de esta misma hoja.</p>
  <form onsubmit="hpRelevoGo(event,'${id}')" class="space-y-3 mt-3"><div class="g3">${list('Ejecutadas',c(['EJECUTADA']))}${list('Parciales / en proceso',c(['PARCIAL','EN_PROCESO']))}${list('Pendientes',pend)}</div>
   <p class="text-[11px] text-slate-500">Las listas se arman solas con el estado de cada actividad. Si algo no está bien, corrige el estado en la pestaña Ejecución antes de generar el relevo.</p>
   <label class="block text-xs text-slate-400 font-semibold">Condiciones actuales del equipo *<textarea class="inp mt-1 font-normal" name="ce" rows="2" maxlength="800" required></textarea></label>
   <label class="block text-xs text-slate-400 font-semibold">Condiciones de seguridad relevantes *<textarea class="inp mt-1 font-normal" name="se" rows="2" maxlength="800" required></textarea></label>
   <label class="block text-xs text-slate-400 font-semibold">Observaciones<textarea class="inp mt-1 font-normal" name="ob" rows="2" maxlength="800"></textarea></label>
   <label class="block text-xs text-slate-400 font-semibold">Recomendaciones para el siguiente turno<textarea class="inp mt-1 font-normal" name="re" rows="2" maxlength="800"></textarea></label>
   <div class="fsec"><p class="text-xs text-slate-400 font-semibold">Fotografías del estado actual (opcional, sin límite)</p><div class="flex gap-1 mt-1"><label class="btn bg-amber-500 text-slate-950 !py-1" style="display:inline-flex;align-items:center;cursor:pointer">📸 Cámara<input type="file" accept="image/*" capture="environment" style="display:none" onchange="hpRelPick(this)"></label><label class="btn bg-slate-700 !py-1" style="display:inline-flex;align-items:center;cursor:pointer">🖼️ Galería<input type="file" accept="image/*" multiple style="display:none" onchange="hpRelPick(this)"></label></div><div id="hp-relph" class="hp-ph mt-2"></div></div>
   ${sigBox('Firma del supervisor saliente')}${hpErrBox('hp-rerr')}${btns(`hpOpen('${id}','rel')`,'Firmar y entregar relevo')}</form>`,'52rem');
  sigInit(mySig());
}
let hpRelPh=[];
async function hpRelPick(inp){const fs=[...inp.files];inp.value='';const ph=await hpPhotoFiles(fs);hpRelPh.push(...ph);hpRelPhRender()}
function hpRelPhRender(){const e=$('hp-relph');if(e)e.innerHTML=hpRelPh.map((p,i)=>`<div class="relative"><img src="${esc(p.data)}" alt="Foto ${i+1}"><button type="button" class="absolute -top-1 -right-1 bg-red-600 rounded-full w-5 h-5 text-xs" onclick="hpRelPh.splice(${i},1);hpRelPhRender()" aria-label="Quitar">×</button></div>`).join('')}
async function hpRelevoGo(ev,id){
  ev.preventDefault();if(hpBusy)return;const f=new FormData(ev.target),g=k=>String(f.get(k)||'').trim();
  if(!sig.drawn)return hpShowErr('hp-rerr','Falta la firma del supervisor saliente.');
  hpBusy=true;try{const r=await hpRelevoCrear(id,{condEquipo:g('ce'),seguridad:g('se'),obs:g('ob'),recom:g('re'),sig:sigData()},hpRelPh);if(r){hpRelPh=[];toast('🔄 Relevo generado; esperando al supervisor entrante');hpOpen(id,'rel')}}finally{hpBusy=false}
}
function hpRecvDlg(id){
  const h=hpById(id),r=h&&hpRels(h).find(x=>x.estado==='PENDIENTE');if(!r)return note('No hay un relevo pendiente de recepción.');
  if(!isSup())return note('Solo un supervisor o el jefe puede recibir el relevo.');if(r.supSal.uid===me.uid)return note('El relevo debe recibirlo un supervisor distinto del que lo entrega.');
  hpWatch(id);const P=pickList(),nt=r.turnoSal==='DIA'?'NOCHE':'DIA';
  show(`<h3 class="font-bold text-lg">✍️ Recibir relevo de guardia</h3><p class="text-xs text-slate-400">${esc(h.num)} · entrega ${esc(r.supSal.name)} (turno ${esc(r.turnoSal)}). Al firmar asumes la hoja y continúa EN EJECUCIÓN.</p>
  <div class="mt-3">${hpRelevoCard(h,r)}</div>
  <form onsubmit="hpRecvGo(event,'${id}','${r.id}')" class="space-y-3 mt-3"><div class="fsec"><p class="text-xs text-slate-400 font-semibold">Técnico(s) del nuevo turno *</p><div class="flex gap-2 flex-wrap mt-1">${P.map(u=>`<label class="hp-rd"><input type="checkbox" name="t" value="${esc(u.uid)}"><span>${esc(u.name)}</span></label>`).join('')||'<p class="text-xs text-amber-400">No hay personal en el directorio.</p>'}</div>
   <div class="flex gap-3 mt-3 items-center"><span class="text-xs text-slate-400 font-semibold">Turno entrante *</span><label class="hp-rd"><input type="radio" name="tu" value="DIA" ${nt==='DIA'?'checked':''}><span>Día</span></label><label class="hp-rd"><input type="radio" name="tu" value="NOCHE" ${nt==='NOCHE'?'checked':''}><span>Noche</span></label></div></div>
   <label class="block text-xs text-slate-400 font-semibold">Observaciones de recepción<textarea class="inp mt-1 font-normal" name="o" rows="2" maxlength="800"></textarea></label>
   ${sigBox('Firma del supervisor entrante')}${hpErrBox('hp-verr')}${btns(`hpOpen('${id}','rel')`,'Firmar y recibir relevo','bg-emerald-500')}</form>`,'52rem');
  sigInit(mySig());
}
async function hpRecvGo(ev,id,rid){
  ev.preventDefault();if(hpBusy)return;const f=new FormData(ev.target),P=pickList(),tecs=f.getAll('t').map(u=>P.find(x=>x.uid===u)).filter(Boolean).map(u=>({uid:u.uid,name:u.name,pos:u.position||''}));
  if(!tecs.length)return hpShowErr('hp-verr','Designa al menos un técnico para el nuevo turno.');if(!sig.drawn)return hpShowErr('hp-verr','Falta tu firma de recepción.');
  hpBusy=true;try{const r=await hpRelevoRecibir(id,rid,{tecs,turno:f.get('tu'),obs:f.get('o'),sig:sigData()});if(r){toast('✔ Relevo recibido: la hoja continúa en ejecución');hpOpen(id,'eje')}}finally{hpBusy=false}
}
