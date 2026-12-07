/* =====================================================================
   SGIF-FOR-MTTO-40 · REPORTE DE MANTENIMIENTO
   - PDF del registro de intervención con la estructura del formato
     (encabezado, inicio / fin, clasificación, trabajos, observaciones,
     materiales, firmas y anexos fotográficos al final).
   - Envío por WhatsApp al terminar el registro y al dar el V°B°.
   - V°B° del supervisor asignado (firma precargada de su perfil).
   Se carga ANTES de app.js: aquí solo hay declaraciones.
   ===================================================================== */
const F40={cod:'SGIF-FOR-MTTO-40',vig:'05/07/2025',ver:'00',tit:'SISTEMA DE GESTIÓN INVERSIONES FELÍCITA - REPORTE DE MANTENIMIENTO',navy:[0,33,71]};
const F40_ST={PENDIENTE:{l:'⏳ V°B° pendiente',c:'#f59e0b'},APROBADO:{l:'✔ V°B° aprobado',c:'#10b981'},OBSERVADO:{l:'↩️ Observado',c:'#ef4444'}};
const f40Chip=s=>{const v=s&&s.vb;if(!v||!F40_ST[v.st])return '';const c=F40_ST[v.st];return ` <span class="bdg" style="color:${c.c};background:${c.c}1f;border-color:${c.c}55" title="${esc(v.name||'')}">${c.l}</span>`};

/* ---------- Logo del formato (se convierte a dataURL una sola vez) ---------- */
let f40LogoData=null;
async function f40Logo(){
  if(f40LogoData!==null)return f40LogoData;
  try{const r=await fetch('img/sgif-logo.png');if(!r.ok)throw 0;const b=await r.blob();
    f40LogoData=await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result||''));fr.onerror=()=>res('');fr.readAsDataURL(b)})}
  catch(_){f40LogoData=''}
  return f40LogoData;
}

/* ---------- PDF ---------- */
function f40Body(K,s,logo){
  const {lab,val,chk,doc,M,CW,S}=K,N=F40.navy,W=[255,255,255],e=fleet.find(x=>x.id===s.fleetId)||{code:s.cod};
  const bar=(...cols)=>K.row(cols.map(([v,w,nb])=>nb?{v:'',w,nb:true}:{v,w,fill:N,fc:W,b:true,al:'center',sz:7.4}),5.2);
  const same=(a,b)=>stNorm(a)===stNorm(b);
  // Encabezado: logo | título | código, vigencia y versión
  const y0=K.y(),h=K.row([{v:'',w:.24},{v:F40.tit,w:.52,b:true,al:'center',sz:9.6},{v:'',w:.24}],17);
  if(logo)K.fit(logo,M+2,y0+1.5,CW*.24-4,h-3);
  const xr=M+CW*.76,wr=CW*.24;doc.setDrawColor(110,120,135);doc.setLineWidth(.2);
  [[F40.cod,1,8],['VIGENTE DESDE: '+F40.vig,0,6.6],['Versión: '+F40.ver,0,6.6]].forEach(([tx,b,fz],i)=>{const yy=y0+i*h/3;doc.rect(xr,yy,wr,h/3);doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(fz*Math.max(S,.85));doc.setTextColor(20,24,33);doc.text(K.t(tx),xr+wr/2,yy+h/6+1.1,{align:'center'})});
  K.gap(2);
  K.row([lab('CÓDIGO:',.1),{...val(s.cod||e.code,.18,'center'),b:true},lab('FLOTA:',.09),val(s.flota||'',.27,'center'),{v:'N° DE REPORTE:',w:.16,lab:true,fc:[200,0,0]},{v:s.num||'',w:.2,al:'center',b:true,fc:[200,0,0],sz:8.5}],6);
  K.gap(2);
  bar(['INICIO DE INTERVENCIÓN',.5],['FIN DE INTERVENCIÓN',.5]);
  K.row([lab('FECHA Y HORA DE PARADA',.25),val(fxDT(s.fp),.25,'center'),lab('FECHA Y HORA DE SALIDA',.25),val(fxDT(s.fs),.25,'center')],6);
  K.row([lab('HORÓMETRO O KILOMETRAJE',.25),val(s.hp!==''&&s.hp!=null?fmtH(s.hp):'',.25,'center'),lab('HORÓMETRO O KILOMETRAJE',.25),val(s.hs!==''&&s.hs!=null?fmtH(s.hs):'',.25,'center')],6);
  K.gap(2);
  // Clasificación (marcar con X)
  const tipo=F40_TIPO.includes(s.tipo)?s.tipo:'OTROS';
  K.row([lab('TIPO DE PARADA',.2),...K.pairs([['PLANIFICADA','PLANIFICADA'],['NO PLANIFICADA','NO PLANIFICADA'],['OTROS','OTROS']],tipo,.16,.04),{v:'',w:.2,nb:true}]);
  const inMot=['PM1','PM2','PM3','PM4','MCI','MCP','ENGRASE','PREDICTIVO','MEJORATIVO'].includes(s.motivo),motO=inMot?'':(s.motOtro||FX_MOT_L(s.motivo)||'');
  K.row([lab('MOTIVO DE PARADA',.2),...K.pairs([['PM1','MP1'],['PM2','MP2'],['PM3','MP3'],['PM4','MP4'],['MCI','MCI'],['MCP','MCP']],s.motivo,.0933,.04)]);
  K.row([{v:'',w:.2,lab:true},...K.pairs([['ENGRASE','LUBRICACIÓN'],['PREDICTIVO','MANTTO. PREDICTIVO'],['MEJORATIVO','MANTTO. MEJORATIVO']],s.motivo,.16,.04),lab('OTRO:',.06),chk(!inMot,.04),val(s.motivo==='OTROS'?(s.motOtro||''):motO,.1)]);
  const sys=(s.sistemas&&s.sistemas.length?s.sistemas:(s.sistema?[s.sistema]:[])).map(x=>x==='HYD'?'HIDRÁULICO':x),fuera=sys.filter(x=>!F40_SIS.includes(x)),sysM=fuera.length?sys.concat(['OTROS']):sys;
  for(let i=0;i<F40_SIS.length;i+=5){const it=F40_SIS.slice(i,i+5).map(x=>[x,F40_SIS_L[x]||x]),c=K.pairs(it,sysM,.12,.04);while(c.length<10)c.push({v:'',w:.08,nb:true});K.row([i?{v:'',w:.2,lab:true}:lab('SISTEMA',.2),...c])}
  const sOtro=[...fuera,s.sisOtro].filter(Boolean).join(' · ');if(sOtro)K.row([lab('OTRO / COMPONENTE:',.2),val(sOtro,.8)]);
  K.gap(1.5);
  K.row([lab('TIEMPO REAL DE LA INTERVENCIÓN (H)',.3),{...val(s.tEf!==''&&s.tEf!=null?s.tEf:s.t,.12,'center'),b:true},lab('LUGAR DE INTERVENCIÓN',.22),val(s.lugar||'',.36,'center')],6);
  const rp=F40_PAR.find(x=>same(x,s.rpar));
  K.row([lab('RESPONSABLE DE LA PARADA',.2),...K.pairs(F40_PAR,rp||'',.16,.04)]);
  if(!rp&&s.rpar)K.row([lab('OTRO (PARADA):',.2),val(s.rpar,.8)]);
  const rd=['CAMABAJA','LOGÍSTICA','MANTENIMIENTO'].find(x=>same(x,s.rdem));
  K.row([lab('RESPONSABLE DE LA DEMORA',.2),...K.pairs(['CAMABAJA','LOGÍSTICA','MANTENIMIENTO'],rd||'',.13,.04),lab('OTRO:',.07),chk(!rd&&!!s.rdem,.04),val(rd?'':(same(s.rdem,'OTRO')?'':s.rdem||''),.18)]);
  K.row([lab('PROYECTO',.2),val(s.frente||'',.8)],6);
  K.gap(2);
  // Trabajos realizados
  bar(['DETALLES DE TRABAJOS REALIZADOS DURANTE LA INTERVENCIÓN MECÁNICA',1]);
  K.row([{v:'ITEM',w:.08,fill:N,fc:W,b:true,al:'center'},{v:'DESCRIPCIÓN DE LA TAREA',w:.92,fill:N,fc:W,b:true,al:'center'}]);
  const tar=(s.tareas&&s.tareas.some(x=>x.d)?s.tareas.map(x=>x.d).filter(Boolean):String(s.desc||'').split('\n').map(x=>x.trim()).filter(Boolean));
  K.pad(tar,12).forEach((d,i)=>K.row([val(i+1,.08,'center'),val(d||'',.92)],4.4));
  K.gap(2);
  bar(['OBSERVACIONES GENERALES',1]);
  const obsT=s.obs||(s.pend&&s.pend.length?s.pend.map(r=>r.d).filter(Boolean).join('\n'):'');
  K.row([{...val(obsT,1),top:1}],13);
  K.gap(2);
  bar(['MATERIALES Y/O REPUESTOS EMPLEADOS EN LA INTERVENCIÓN',1]);
  const hd=(v,w)=>({v,w,fill:N,fc:W,b:true,al:'center'});
  K.row([hd('ITEM',.08),hd('MATERIALES',.46),hd('CANTIDAD',.12),hd('UND',.1),hd('OBSERVACIONES',.24)]);
  K.pad(s.mats||[],10).forEach((m,i)=>K.row([val(i+1,.08,'center'),val(m?m.m+(m.np?' ['+m.np+']':'')+(m.mc?' · '+m.mc:''):'',.46),val(m?m.c:'',.12,'center'),val(m?m.u:'',.1,'center'),val(m?m.o:'',.24)],4.4));
  K.gap(3);
  // Firmas (antes de las evidencias fotográficas, como en el formato)
  const ej=s.ejec||{name:s.resp,date:(s.fs||'').slice(0,10)},vb=s.vb||{},rv=s.rev&&s.rev.name?s.rev:{},ok=vb.st==='APROBADO'||(!s.vb&&rv.name&&s.src!=='hoja');
  const sv=ok?{name:vb.name||rv.name,pos:vb.pos||rv.pos||'',date:vb.date||rv.date,sig:vb.sig||rv.sig}:{name:vb.name||'',pos:vb.pos||'',date:'',sig:''};
  K.need(48*S);
  const gp={v:'',w:.04,nb:true};
  K.row([{v:'ELABORADO POR: RESPONSABLE DE LA INTERVENCIÓN',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.8},gp,{v:'V°B° JEFE / SUPERVISOR DE MANTENIMIENTO',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.8}],5.4);
  const two=(l,a,b,mh)=>K.row([lab(l,.11),val(a,.37),gp,lab(l,.11),val(b,.37)],mh||5.4);
  two('NOMBRE:',ej.name||s.resp||'',sv.name);
  two('CARGO:',ej.pos||f40Pos(ej.name||s.resp),sv.pos);
  const yf=K.y(),hf=K.row([lab('FIRMA:',.11),{v:'',w:.37},gp,lab('FIRMA:',.11),{v:ok?'':(vb.st==='OBSERVADO'?'OBSERVADO - '+(vb.note||''):(vb.name?'PENDIENTE DE V°B°':'')),w:.37,al:'center',fc:vb.st==='OBSERVADO'?[200,0,0]:[150,155,165],sz:6.6}],21);
  if(ej.sig)K.fit(ej.sig,M+CW*.11+1.5,yf+1,CW*.37-3,hf-2);
  if(ok&&sv.sig)K.fit(sv.sig,M+CW*.63+1.5,yf+1,CW*.37-3,hf-2);
  two('FECHA:',ej.date?fmtD(ej.date):'',sv.date?fmtD(sv.date):'____ / ____ / ________');
}
async function f40Pdf(s){
  const logo=await f40Logo();let K=null;
  // el formato entra en una hoja (se compacta si hace falta); los anexos fotográficos van después
  for(const sc of [1,.95,.9,.85,.8,.75,.7]){K=pdfKit({s:sc});if(!K)return null;f40Body(K,s,logo);if(K.pages()===1)break}
  const fot=s.conFotos!==false?(s.fotos&&s.fotos.length?s.fotos:(s.photos||[]).map(x=>({src:x,et:'',d:''}))):[];
  if(fot.length){K.newPage();K.row([{v:'ANEXOS - EVIDENCIA FOTOGRÁFICA',w:1,fill:F40.navy,fc:[255,255,255],b:true,al:'center',sz:7.6}],5.4);K.gap(1);K.photos(fot,true)}
  const {doc,W,t}=K,n=doc.getNumberOfPages(),st=(F40_ST[(s.vb||{}).st]||{}).l||'';
  for(let p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(110,120,135);doc.text(t(F40.cod+'  |  '+(s.num||'')+'  |  '+s.cod+(st?'  |  '+st.replace(/^\S+\s/,''):'')+'  |  Página '+p+' de '+n),W/2,292,{align:'center'})}
  return {blob:doc.output('blob'),name:String(F40.cod+'_'+(s.num||'RP')+'_'+(s.cod||'')+'.pdf').replace(/[^A-Za-z0-9_.-]/g,'_')};
}

/* ---------- Enviar por WhatsApp ---------- */
function f40Msg(s){
  const v=s.vb||{},vs=v.st==='APROBADO'?'APROBADO por '+v.name+' el '+fmtD(v.date):v.st==='OBSERVADO'?'OBSERVADO por '+v.name+': '+(v.note||''):v.name?'PENDIENTE ('+v.name+')':'-';
  return ['*REPORTE DE MANTENIMIENTO · '+F40.cod+'*','N° '+(s.num||''),'Equipo: '+s.cod+' ('+(s.flota||'')+')','Motivo: '+FX_MOT_L(s.motivo)+(s.motOtro?' - '+s.motOtro:'')+' · '+(s.tipo||''),
    'Sistema: '+((s.sistemas||[]).join(', ')||s.sistema||''),'Parada: '+fxDT(s.fp)+' → Salida: '+fxDT(s.fs),'Tiempo real: '+(s.tEf!==''&&s.tEf!=null?s.tEf:s.t)+' h · '+(s.lugar||''),
    'Trabajos: '+String(s.desc||'').split('\n').filter(Boolean).slice(0,3).join('; ')+(String(s.desc||'').split('\n').filter(Boolean).length>3?'…':''),
    'Responsable: '+(s.resp||''),'V°B° Supervisor: '+vs].join('\n');
}
// abre el PDF del registro (por id o el registro recién guardado) con las opciones de envío
async function f40Open(idOrRec,msg){
  const s=typeof idOrRec==='object'?idOrRec:sps.find(x=>x.id===idOrRec);if(!s)return;
  const P=await f40Pdf(s);if(!P)return;
  const url=URL.createObjectURL(P.blob),text=f40Msg(s);;
  const v=s.vb||{},stc=F40_ST[v.st];
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-emerald-400">📄 Reporte de mantenimiento listo</h3><p class="text-xs text-slate-400">${esc(P.name)}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  ${msg?`<p class="text-sm text-slate-200 mt-2">${esc(msg)}</p>`:''}
  ${stc?`<p class="text-xs mt-2" style="color:${stc.c}">${stc.l}${v.name?' · '+esc(v.name):''}${v.st==='OBSERVADO'&&v.note?' · '+esc(v.note):''}</p>`:''}
  <div class="mt-3">${pdfBtns({blob:P.blob,name:P.name,url},{text:text})}</div>
  <div class="grid gap-2 mt-2">
   ${(s.mats||[]).some(x=>x.m)?`<button type="button" onclick="pedOpen('${s.id}')" class="btn bg-slate-700">📦 Pedido de materiales (MTTO-03)</button>`:''}
   ${f40CanVal(s)?`<button type="button" onclick="f40Val('${s.id}')" class="btn bg-violet-500/20 text-violet-300">🛡️ Dar V°B° ahora</button>`:''}
   <button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600">Cerrar</button></div>`,'30rem');
}


/* ---------- Asignar supervisor para el V°B° (reportes que aún no tienen supervisor asignado o fueron observados) ---------- */
function f40AsigHtml(s,after){
  const v=s.vb||{},stc=F40_ST[v.st],sups=f40Sups();
  if(v.st==='APROBADO')return `<p class="text-xs mt-3" style="color:${stc.c}">${stc.l} · ${esc(v.name||'')}</p>`;
  const canVal=f40CanVal(s),canAsig=isAdmin()||esJefe();
  if(!canVal&&!canAsig)return ''; // solo el supervisor asignado, el Jefe de Mantenimiento, el planner y el admin ven este apartado
  const sel=sups.some(u=>u.name===v.name)?v.name:'';
  return `<div class="dcard mt-3" id="f40a"><p class="text-sm font-semibold text-amber-400">🛡️ V°B° del supervisor</p>
  ${stc?`<p class="text-xs mt-1" style="color:${stc.c}">${stc.l}${v.name?' · '+esc(v.name):''}${v.st==='OBSERVADO'&&v.note?' · '+esc(v.note):''}</p>`:'<p class="text-xs text-slate-400 mt-1">Este reporte aún no está asignado a ningún supervisor.</p>'}
  ${canVal?`<button type="button" onclick="f40Val('${s.id}')" class="btn bg-emerald-500 text-slate-950 mt-2">✅ Validar reporte (V°B°)</button>`:''}
  ${!canAsig?'':sups.length?`<label class="block text-xs text-slate-400 font-semibold mt-2">Supervisor que valida<select id="f40as" class="inp mt-1 font-normal"><option value="">— elegir supervisor —</option>${sups.map(u=>`<option value="${esc(u.name)}" data-uid="${esc(u.uid||'')}" data-pos="${esc(u.position||'')}" ${u.name===sel?'selected':''}>${esc(u.name)}${u.position?' · '+esc(u.position):''}</option>`).join('')}</select></label>
  <p id="f40am" class="text-xs text-red-400 hidden mt-1"></p>
  <button type="button" onclick="f40Asig('${s.id}','${after}')" class="btn bg-violet-500/20 text-violet-300 mt-2">${v.st==='PENDIENTE'?'🔁 Reasignar supervisor':'📨 Enviar a V°B° del supervisor'}</button>`:'<p class="text-xs text-slate-400 mt-2">No hay supervisores disponibles para asignar.</p>'}</div>`;
}
function f40Asig(id,after){
  const s=sps.find(x=>x.id===id),el=$('f40as');if(!s||!el)return;
  if(!el.value){const m=$('f40am');m.textContent='Elige al supervisor que validará el reporte.';m.classList.remove('hidden');return}
  const o=el.selectedOptions[0],ov=s.vb||{};
  const vb={st:'PENDIENTE',name:el.value,uid:o.dataset.uid||'',pos:o.dataset.pos||f40Pos(el.value),date:'',sig:'',note:'',sent:Date.now(),prev:ov.st==='OBSERVADO'?{note:ov.note||'',by:ov.name||'',date:ov.date||''}:(ov.prev||null)};
  put('stops',{...s,vb,rev:null});
  try{localStorage.setItem('f40Sup',el.value)}catch(_){}
  note('✔ Reporte '+(s.num||'')+' enviado a V°B° de '+el.value+'.');
  if(after&&after.startsWith('bk:'))bkRep(after.slice(3));else if(after==='sv')openStopView(id);else f40Open(id)
}

/* ---------- V°B° del supervisor asignado ---------- */
// valida el supervisor elegido en el registro, el Jefe de Mantenimiento o el planner; nadie valida un reporte que registró él mismo
const esJefe=()=>!!me&&me.role==='supervisor'&&permGrupo()==='jefe';
const f40Asignado=s=>!!me&&!!s&&!!s.vb&&(s.vb.uid?s.vb.uid===me.uid:nk(s.vb.name)===nk(me.name));
function f40CanVal(s){
  // sin supervisor asignado: solo el Jefe de Mantenimiento, el planner o el admin pueden dar el V°B°
  if(me&&isSup()&&s&&!s.vb&&s.status!=='ABIERTA'&&!(s.rev&&s.rev.name&&s.src!=='hoja'))return isAdmin()||(esJefe()&&s.respUid!==me.uid);
  if(!me||!isSup()||!s||!s.vb||s.vb.st!=='PENDIENTE')return false;if(isAdmin())return true;
  if(s.respUid===me.uid)return false;
  return esJefe()||f40Asignado(s);
}
// "mis pendientes": los del Jefe asignados a otros van en su tarjeta aparte
const f40Pend=()=>sps.filter(s=>!!s.vb&&f40CanVal(s)&&(!esJefe()||f40Asignado(s))).sort((a,b)=>(a.fs||'').localeCompare(b.fs||''));
function f40SupCard(s){
  return `<div class="bg-slate-800 border border-slate-700 rounded-xl p-4"><div class="flex justify-between items-start gap-2"><div class="min-w-0"><span class="mono text-xs text-slate-400">${esc(s.num||'')} · ${esc(F40.cod)}</span><p class="font-bold"><span class="text-amber-400">${esc(s.cod)}</span> <span class="text-xs text-slate-400">${esc(s.flota||'')}</span></p></div>${stBadge(s.motivo)}</div>
  <p class="text-sm mt-2 text-slate-200" style="white-space:pre-line">${esc(String(s.desc||'').split('\n').slice(0,3).join('\n'))}</p>
  <p class="text-xs mt-2 text-slate-400">Registró <b class="text-slate-200">${esc(s.resp)}</b> · ${fxDT(s.fp)} → ${fxDT(s.fs)} · <b class="text-slate-200">${esc(s.tEf!==''&&s.tEf!=null?s.tEf:s.t)} h</b>${s.vb&&s.vb.prev?' · <span class="text-red-300">corregido tras observación</span>':''}</p>
  <div class="flex justify-end gap-2 mt-3"><button onclick="f40Open('${s.id}')" class="btn bg-slate-700 !py-1">📄 PDF</button><button onclick="f40Val('${s.id}')" class="btn bg-amber-500 text-slate-950 !py-1">🔎 Revisar y dar V°B°</button></div></div>`;
}
function f40Sec(){const L=f40Pend();return L.length?`<h4 class="text-xs text-slate-400 uppercase">Reportes de mantenimiento (${F40.cod}) · ${L.length}</h4><div class="grid gap-3 md:grid-cols-2">${L.map(f40SupCard).join('')}</div>`:''}
function f40Dash(){const L=f40Pend();if(!L.length)return '';
  return dCard('🛡️ Reportes por V°B° ('+L.length+')',L.slice(0,5).map(s=>dRow(`<b class="mono">${esc(s.num||'')}</b> · <b class="text-amber-400">${esc(s.cod)}</b> ${stBadge(s.motivo)}<p class="text-xs text-slate-400">${esc(s.resp)} · ${fxDT(s.fs)}</p>`,`<button onclick="f40Val('${s.id}')" class="btn bg-amber-500 text-slate-950 !py-1">V°B°</button>`)).join(''),`<button onclick="tab('sup')" class="btn bg-slate-700 !py-1">Supervisor</button>`)}
/* ---------- Jefe de Mantenimiento: V°B° pendientes de otros supervisores (puede firmarlos) ---------- */
function vbOtros(){
  if(!esJefe())return [];
  const L=[],add=(d,num,eq,quien,det,ver,firma)=>L.push({d:d||'',num,eq,quien:quien||'Sin supervisor asignado',det,ver,firma});
  sps.filter(s=>s.vb&&s.vb.st==='PENDIENTE'&&!f40Asignado(s)).forEach(s=>{const c=f40CanVal(s);add((s.fs||'').slice(0,10),s.num,s.cod,s.vb.name,'Reporte · '+(s.resp||''),c?`f40Val('${s.id}')`:`f40Open('${s.id}')`,c)});
  backlogs.filter(b=>b.status!=='ANULADO'&&bkApr(b)==='SUPERVISOR'&&!bkAsignado(b)).forEach(b=>add(b.observationDate,bkNo(b),eqOf(b.fleetId).code,(b.vbAsig||{}).name,'Backlog · '+(b.component||''),`bkDetail('${b.id}')`,bkCanVb(b)));
  (loadedCols.has('hp_hojas')?hojas:[]).filter(h=>h.supUid&&h.supUid!==me.uid&&(h.status==='PENDIENTE_VERIFICACION'||(['ASIGNADA','PENDIENTE_INICIO'].includes(h.status)&&!(h.firmas||{}).ini_sup)))
    .forEach(h=>add(h.fecha,h.num,h.equipoCod||hpEq(h).code,h.supName,'Hoja de parada · '+(h.status==='PENDIENTE_VERIFICACION'?'falta verificar el cierre':'falta autorizar el inicio'),`hpOpen('${h.id}')`,true));
  return L.sort((a,b)=>a.d.localeCompare(b.d)); // lo más antiguo primero
}
let vbOtrosAll=false;
function vbOtrosMore(){vbOtrosAll=!vbOtrosAll;render()}
function vbOtrosHtml(){
  const L=vbOtros();if(!L.length)return '';
  return dCard('👁️ V°B° pendientes de otros supervisores ('+L.length+')',(vbOtrosAll?L:L.slice(0,5)).map(x=>dRow(`<b class="mono">${esc(x.num||'')}</b> · <b class="text-amber-400">${esc(x.eq||'')}</b><p class="text-xs text-slate-400">${esc(x.det)}${x.d?' · '+fmtD(x.d):''}</p><p class="text-xs text-slate-300">⏳ Falta: <b>${esc(x.quien)}</b></p>`,`<button onclick="${x.ver}" class="btn ${x.firma?'bg-amber-500 text-slate-950':'bg-slate-700'} !py-1">${x.firma?'✍️ Revisar y firmar':'👁️ Ver'}</button>`)).join('')+(L.length>5?`<button type="button" onclick="vbOtrosMore()" class="btn bg-slate-700 !py-1">${vbOtrosAll?'Ver menos':'Ver los '+L.length}</button>`:''));
}
function f40Val(id){
  const s=sps.find(x=>x.id===id);if(!s)return;if(!f40CanVal(s)){note(s.vb&&s.vb.st!=='PENDIENTE'?'Este reporte ya no está pendiente de V°B°.':'Solo el supervisor asignado ('+((s.vb||{}).name||'-')+') o el planner pueden dar el V°B° de este reporte.');return}
  const row=(l,v)=>`<div><span class="text-slate-400 block">${l}</span>${esc(v===''||v==null?'–':v)}</div>`,ej=s.ejec||{};
  show(`<div class="flex justify-between items-start"><div><span class="text-xs font-bold text-amber-400">${esc(s.num||'')} · ${esc(F40.cod)}</span><h3 class="text-lg font-bold">${esc(s.cod)} · ${esc(s.flota||'')}</h3><p class="text-xs text-slate-400">${stBadge(s.motivo)} ${esc(s.tipo||'')}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <div class="grid grid-cols-2 gap-2 text-xs bg-slate-900 p-3 rounded-lg my-3">${row('Parada',fxDT(s.fp)+' · '+fmtH(s.hp))}${row('Salida',fxDT(s.fs)+' · '+fmtH(s.hs))}${row('Tiempo real (h)',s.tEf!==''&&s.tEf!=null?s.tEf:s.t)}${row('Lugar',s.lugar)}${row('Sistema',(s.sistemas||[]).join(', ')||s.sistema)}${row('Proyecto',s.frente)}${row('Resp. parada',s.rpar)}${row('Resp. demora',s.rdem)}</div>
  <p class="text-xs text-slate-400 uppercase mb-1">Trabajos realizados</p><ol class="text-sm bg-slate-900/50 p-3 rounded-lg border border-slate-700" style="list-style:decimal;padding-left:1.6rem">${(s.tareas||[]).filter(x=>x.d).map(x=>`<li>${esc(x.d)}</li>`).join('')||`<li>${esc(s.desc||'–')}</li>`}</ol>
  ${s.obs?`<p class="text-xs text-slate-400 uppercase mt-3 mb-1">Observaciones generales</p><p class="text-sm" style="white-space:pre-line">${esc(s.obs)}</p>`:''}
  ${(s.mats||[]).length?`<p class="text-xs text-slate-400 uppercase mt-3 mb-1">Materiales / repuestos</p>${s.mats.map((m,i)=>`<p class="text-sm">${i+1}. ${esc(m.m)}${m.c?' · '+esc(m.c)+' '+esc(m.u||''):''}${m.o?' <span class="text-slate-400">('+esc(m.o)+')</span>':''}</p>`).join('')}`:''}
  ${(s.photos||[]).length?`<div class="flex flex-wrap gap-2 mt-3">${s.photos.map(p=>`<img src="${esc(p)}" alt="Evidencia" class="w-20 h-20 object-cover rounded border border-slate-600">`).join('')}</div>`:''}
  <div class="bg-slate-900/50 border border-slate-700 rounded-lg p-2 mt-3 text-xs"><b>Elaborado por:</b> ${esc(ej.name||s.resp)}${ej.pos?' · '+esc(ej.pos):''} · ${fmtD(ej.date)}${ej.sig?`<img src="${esc(ej.sig)}" alt="Firma del responsable" style="height:3rem;max-width:100%;object-fit:contain" class="bg-white rounded mt-1">`:'<p class="text-amber-400">Sin firma</p>'}</div>
  <button type="button" onclick="f40Open('${s.id}')" class="btn bg-slate-700 !py-1 mt-3">📄 Ver PDF del formato</button>
  <form id="f40f" onsubmit="return false" class="space-y-3 mt-4 pt-3 border-t border-slate-700"><p class="text-sm text-amber-400 font-semibold">V°B° Jefe / Supervisor de mantenimiento</p>${s.vb&&esJefe()&&!f40Asignado(s)?`<p class="text-xs text-slate-300">Firmas como Jefe de Mantenimiento en lugar de <b>${esc((s.vb||{}).name||'-')}</b>.</p>`:''}
    <div class="g2">${field('vbName','Nombre',me.name,'readonly')}${field('vbPos','Cargo',me.position||(s.vb||{}).pos||'','readonly')}</div>
    <label class="block text-xs text-slate-400 font-semibold">Observaciones <span class="font-normal">(obligatorio si lo devuelves)</span><textarea maxlength="2000" name="note" rows="2" class="inp mt-1 font-normal"></textarea></label>
    ${sigBox('Firma del supervisor (V°B°)')}
    <p id="f40msg" class="text-xs text-red-400 hidden"></p>
    <div class="flex justify-end gap-2 pt-3 border-t border-slate-700" style="position:sticky;bottom:-1rem;background:#1e293b;padding-bottom:1rem;margin-top:.75rem;z-index:5">
      <button type="button" onclick="f40Decide('${s.id}','no')" class="btn bg-red-500/20 text-red-400">↩️ Observar</button>
      <button type="button" onclick="f40Decide('${s.id}','ok')" class="btn bg-emerald-500 text-slate-950">✅ Dar V°B°</button></div></form>`,'40rem');
  sigInit(mySig());
}
function f40Decide(id,how){
  const s=sps.find(x=>x.id===id),F=$('f40f');if(!s||!F)return;const err=m=>{const p=$('f40msg');p.textContent=m;p.classList.remove('hidden');p.scrollIntoView({block:'center'})};
  if(!f40CanVal(s)){err('Este reporte ya no está pendiente de tu V°B°.');return}
  const note_=(F.note.value||'').trim(),d=today();
  if(how==='ok'){
    if(!sig.drawn){err('Falta tu firma para dar el V°B°. Regístrala en tu perfil para que se cargue sola.');return}
    const sg=sigData(),vb={...s.vb,st:'APROBADO',name:me.name,uid:me.uid,pos:me.position||(s.vb||{}).pos||'',date:d,sig:sg,note:note_};
    const rec={...s,vb,rev:{name:me.name,pos:vb.pos,date:d,sig:sg}};put('stops',rec);
    // el backlog de origen se cierra recién con esta firma
    const bk=backlogs.find(x=>x.repId===s.id||x.id===s.bkRef);
    const raw=bkRaw.find(x=>bk&&x.id===bk.id)||bk;
    // si el backlog ya figura cerrado en la base (reportes antiguos) no se vuelve a escribir: solo cambia el estado del reporte
    if(bk&&raw&&raw.status==='PENDIENTE_VALIDACION'&&bk.repId===s.id)put('backlogs',{...bk,status:'COMPLETADO',viaRep:false,supName:me.name,supPos:me.position||'',supDate:d,supNotes:note_,supSignature:sg,log:bkLog(bk,'V°B° del reporte '+(s.num||'')+' por '+me.name+' · backlog cerrado')});
    hide();
    f40Open(rec,'✔ V°B° dado al reporte '+(s.num||'')+'. Envía el PDF aprobado por WhatsApp.');
  }else{
    if(!note_){err('Escribe en Observaciones qué debe corregir el responsable.');return}
    const rec={...s,vb:{...s.vb,st:'OBSERVADO',name:me.name,uid:me.uid,pos:me.position||(s.vb||{}).pos||'',date:d,sig:'',note:note_},rev:null};put('stops',rec);hide();
    f40Open(rec,'↩️ Reporte '+(s.num||'')+' observado. Avísale a '+(s.resp||'el responsable')+' por WhatsApp para que lo corrija.');
  }
}
