/* =====================================================================
   ESTATUS DE EQUIPOS · PANTALLAS Y DATOS
   Colecciones: es_reportes (un documento por fecha, con la copia de cada
   equipo), es_config (general) y es_auditoria. El maestro es "fleet".
   Se carga ANTES de app.js: aquí solo hay declaraciones.
   ===================================================================== */
let esReps=[],esCfgDoc=null,esAud=[],esUnsubs=[],esOn=false,esAudOn=false,esLim=120,esErr='',esPend=false,esImp=null;
let esSub='rep',esFecha='',esModo='cap',esF={q:'',cat:'',st:''},esH={desde:'',hasta:''},esEq='',esCmp={a:'',b:''};
const esCfg=()=>ES.config(esCfgDoc);
const esRep=f=>esReps.find(r=>r.fecha===(f||esFecha));
const esLocal=()=>!db||!me||me.uid==='local';
const esFd=f=>fmtD(f);

/* ---------- Datos ---------- */
function esStart(){
  if(esOn||!me)return;esOn=true;
  if(esLocal()){esReps=lsGet('es_reportes').map(ES.upgrade).filter(ES.safeReport);esCfgDoc=lsGet('es_config')[0]||null;esAud=lsGet('es_auditoria').filter(safeDoc);return}
  const fail=e=>{console.error(e);esErr=e.code==='permission-denied'?'Falta publicar las reglas nuevas de Firestore (firestore.rules) en la consola de Firebase.':'No se pudieron cargar los datos ('+(e.code||e.message)+').';esRefresh()};
  esUnsubs.push(db.collection('es_reportes').orderBy('fecha','desc').limit(esLim).onSnapshot(s=>{esErr='';esReps=s.docs.map(d=>ES.upgrade(d.data())).filter(ES.safeReport);esRefresh()},fail));
  esUnsubs.push(db.collection('es_config').doc('general').onSnapshot(d=>{esCfgDoc=d.exists?d.data():null;esRefresh()},fail));
}
function esAudStart(){
  if(esAudOn||esLocal()||!isSup())return;esAudOn=true;
  esUnsubs.push(db.collection('es_auditoria').orderBy('en','desc').limit(200).onSnapshot(s=>{esAud=s.docs.map(d=>d.data()).filter(safeDoc);esRefresh()},e=>console.warn(e)));
}
function esStop(){esUnsubs.forEach(f=>{try{f()}catch(_){}});esUnsubs=[];esOn=esAudOn=false;esReps=[];esCfgDoc=null;esAud=[];esFecha='';esErr=''}
function esMore(){esLim+=365;const keep=esSub;esStop();esSub=keep;esStart();renderEs()}
function esSaveLocal(){lsSet('es_reportes',esReps);lsSet('es_config',esCfgDoc?[esCfgDoc]:[]);lsSet('es_auditoria',esAud)}
function esPutLocal(r){const i=esReps.findIndex(x=>x.id===r.id);i>=0?esReps[i]=r:esReps.push(r);esReps.sort((a,b)=>b.fecha.localeCompare(a.fecha))}
const esFail=e=>note('No se pudo guardar: '+(e&&e.code==='permission-denied'?'no tienes permiso o faltan publicar las reglas de Firestore.':(e&&e.message)||e));

/* Crea el documento solo si la fecha está libre (un reporte por fecha) */
async function esCreate(r){
  r=clean(r);
  if(esLocal()){if(esReps.some(x=>x.id===r.id))return false;esPutLocal(r);esSaveLocal();return true}
  const ref=db.collection('es_reportes').doc(r.id);
  return db.runTransaction(async t=>{if((await t.get(ref)).exists)return false;t.set(ref,r);return true});
}
/* Guarda equipo por equipo: dos personas capturando a la vez no se pisan */
function esSaveItems(r,list){
  list=list.map(clean);list.forEach(i=>r.items[i.eid]=i);
  if(esLocal()){esSaveLocal();return}
  const a=[];list.forEach(i=>a.push(new firebase.firestore.FieldPath('items',i.eid),i));
  db.collection('es_reportes').doc(r.id).update(...a,'updatedAt',Date.now(),'updatedBy',me.name).catch(esFail);
}
function esSaveObs(v){
  const r=esRep();if(!ES.canEdit(r,me))return;r.observaciones=clean(String(v).slice(0,1000));
  if(esLocal()){esSaveLocal();return}
  db.collection('es_reportes').doc(r.id).update({observaciones:r.observaciones,updatedAt:Date.now(),updatedBy:me.name}).catch(esFail);
}
/* Cierre y reapertura: se leen los datos vigentes y se escribe junto con su auditoría */
async function esTransition(fecha,fn){
  if(esLocal()){const out=fn(esRep(fecha));esPutLocal(clean(out.report));if(out.audit)esAud.unshift(clean(out.audit));esSaveLocal();return}
  if(!navigator.onLine)throw new Error('Para cerrar o reabrir un día necesitas conexión.');
  await db.waitForPendingWrites();
  const ref=db.collection('es_reportes').doc(fecha);
  await db.runTransaction(async t=>{
    const s=await t.get(ref);if(!s.exists)throw new Error('El reporte ya no existe.');
    const raw=s.data(),out=fn(ES.upgrade(raw));
    if(raw.estado==='CERRADO')out.report.items=raw.items; // reabrir: las reglas exigen no tocar lo capturado
    t.set(ref,clean(out.report));if(out.audit)t.set(db.collection('es_auditoria').doc(out.audit.id),clean(out.audit));
  });
}

/* ---------- Acciones ---------- */
async function esNew(){
  const f=($('es-newd')||{}).value||today();
  if(f>today()){note('No se puede crear un reporte con fecha futura.');return}
  const abrir=()=>ask('Ya existe un reporte para el '+esFd(f)+'. ¿Abrir el existente?',()=>esOpen(f),'Abrir','bg-amber-500 text-slate-950');
  if(esRep(f))return abrir();
  if(!fleet.length){note('Primero carga el maestro de equipos (Configuración → Importar lista de equipos).');return}
  try{
    // la lista en pantalla es parcial: se consulta el último cierre anterior a la fecha
    let reps=esReps;
    if(!esLocal()&&!ES.lastClosed(reps,f)){const q=await db.collection('es_reportes').where('fecha','<',f).orderBy('fecha','desc').limit(30).get();reps=reps.concat(q.docs.map(d=>ES.upgrade(d.data())).filter(ES.safeReport))}
    const r=ES.buildDraft({fecha:f,fleet,reports:reps,cfg:esCfg(),user:me});
    if(!await esCreate(r))return abrir();
    toast(r.base?'Borrador creado a partir del cierre del '+esFd(r.base):'Borrador creado: todos los equipos como OPERATIVO');
    esOpen(f);
  }catch(e){e.code==='EXISTE'?abrir():esFail(e)}
}
function esOpen(f){esSub='rep';esFecha=f;esModo=(esRep(f)||{}).estado==='CERRADO'?'prev':'cap';esF={q:'',cat:'',st:''};if(cur!=='est')tab('est');else renderEs();window.scrollTo(0,0)}
function esItem(eid,k,v){
  const r=esRep();if(!ES.canEdit(r,me))return;const i=r.items[eid];if(!i)return;
  let n;
  if(k==='estado')n=ES.setEstado(i,v);
  else if(k==='hrs'){const h=ES.parseHrs(v);if(Number.isNaN(h)||h<0){note('Las horas deben ser un número mayor o igual a 0.');renderEs();return}n={...i,hrs:h}}
  else n={...i,[k]:String(v).slice(0,300)};
  delete n.nuevo;esSaveItems(r,[n]);
  if(k==='estado')esPaint();else{esKpiPaint();const el=document.querySelector('[data-es="'+CSS.escape(eid)+'"]');if(el)el.classList.toggle('es-bad',ES.validate({items:[n]}).length>0)}
}
function esSync(){
  const r=esRep();if(!ES.canEdit(r,me))return;
  const add=ES.missingItems(r,fleet,esCfg());
  if(!add.length){toast('El borrador ya tiene todos los equipos activos');return}
  esSaveItems(r,add);toast(add.length+' equipo(s) agregado(s) como OPERATIVO');renderEs();
}
function esClose(){
  const r=esRep();if(!r||!ES.canClose(me))return;
  const err=ES.validate(r);
  if(err.length){esShowErr(err);return}
  const k=ES.kpis(ES.itemsOf(r)),L=esVbList();
  const yo=L.find(u=>u.uid===me.uid&&u.sig);
  show(`<h3 class="font-bold mb-2">🔒 Cerrar el ${esFd(r.fecha)}</h3><p class="text-xs text-slate-400 mb-3">${k.total} equipos · ${k.op} operativos · ${k.sb} stand by · ${k.inop} inoperativos · disponibilidad ${k.disp.toFixed(1)}%. Después de cerrar no se podrá editar.</p>
  <label class="block text-xs text-slate-400 font-semibold">V°B° Supervisor / Jefe de área
  <select id="es-vb" class="inp mt-1 font-normal" onchange="esVbPaint()"><option value="">Sin firma digital (cajetín en blanco)</option>${L.map(u=>`<option value="${esc(u.uid)}" ${u.sig?'':'disabled'} ${yo&&u.uid===yo.uid?'selected':''}>${esc(u.name)}${u.position?' · '+esc(u.position):''}${u.sig?'':' (sin firma registrada)'}</option>`).join('')}</select></label>
  <div id="es-vbbox" class="mt-2"></div>
  <p class="text-[11px] text-slate-500 mt-2">La firma se toma del perfil de cada persona (su nombre arriba a la derecha, o Admin → Personal → ✏️).</p>
  <p id="es-vberr" class="text-xs text-red-400 hidden mt-2"></p>
  <div class="flex justify-end gap-2 mt-4"><button type="button" class="btn bg-slate-700" onclick="hide()">Cancelar</button><button type="button" id="es-vbgo" class="btn bg-emerald-500 text-slate-950" onclick="esCloseDo('${r.fecha}')">Cerrar día</button></div>`,'30rem');
  esVbPaint();
}
/* ---------- V°B° del cierre ---------- */
function esVbList(){
  const full=isAdmin()&&usersList.length;
  const L=techList().map(u=>{const x=full?usersList.find(y=>y.uid===u.uid):staffList.find(y=>y.uid===u.uid);return{...u,sig:(x&&(x.signature||x.sig))||(u.uid===me.uid?mySig():'')}});
  return ES.vbList(L);
}
const esVbSel=()=>esVbList().find(u=>u.uid===($('es-vb')||{}).value&&u.sig);
function esVbPaint(){
  const u=esVbSel(),el=$('es-vbbox');if(!el)return;
  el.innerHTML=u?`<div class="bg-slate-900/50 border border-slate-700 rounded-lg p-3"><img src="${esc(u.sig)}" alt="Firma" style="height:5rem;max-width:100%;object-fit:contain" class="bg-white rounded mx-auto block"><p class="text-sm text-center mt-1"><b>${esc(u.name)}</b> · ${esFd(today())}</p>${u.uid===me.uid?'':`<label class="flex gap-2 text-xs mt-2 items-start"><input type="checkbox" id="es-vbok"><span>Confirmo que ${esc(u.name)} revisó este reporte y autorizó usar su firma. Quedará registrado que la inserté yo.</span></label>`}</div>`:'';
}
async function esCloseDo(fecha){
  const er=m=>{const p=$('es-vberr');p.textContent=m;p.classList.remove('hidden')},u=esVbSel();
  if(u&&u.uid!==me.uid&&!($('es-vbok')||{}).checked){er('Marca la confirmación de autorización para usar su firma.');return}
  $('es-vbgo').disabled=true;
  try{
    const vb=u?{uid:u.uid,name:u.name,pos:u.position,date:today(),sig:await esSigSmall(u.sig)}:null;
    await esTransition(fecha,x=>ES.close(x,me,{auditId:uid('ESA'),vb}));hide();esModo='prev';toast('Día cerrado y guardado en el historial');renderEs();
  }catch(e){hide();e.errores?esShowErr(e.errores):esFail(e)}
}
// la copia de la firma que se guarda en cada reporte se reduce para no inflar el historial
function esSigSmall(src){
  return new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=Math.min(700,i.width);c.height=Math.max(1,Math.round(c.width*i.height/i.width));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/png'))};i.onerror=()=>no(new Error('No se pudo leer la firma registrada.'));i.src=src});
}
function esShowErr(err){
  show(`<h3 class="font-bold text-red-400 mb-2">No se puede cerrar: ${err.length} dato(s) por corregir</h3><div class="space-y-1 text-sm">${err.map(e=>`<p><b class="text-amber-400">${esc(e.codigo)}</b> ${esc(e.msg)}</p>`).join('')}</div>
  <div class="flex justify-end gap-2 mt-4"><button type="button" class="btn bg-slate-700" onclick="hide()">Cerrar</button><button type="button" class="btn bg-amber-500 text-slate-950" onclick="hide();esModo='cap';esF={q:'',cat:'',st:'ERR'};renderEs()">Ver solo los que faltan</button></div>`,'30rem');
}
function esReopen(){
  if(!ES.canReopen(me))return;
  show(`<h3 class="font-bold mb-2">↩️ Reabrir el ${esFd(esFecha)}</h3><p class="text-xs text-slate-400 mb-2">Queda registrado en la auditoría con tu nombre.</p>
  <form onsubmit="esReopenDo(event)"><label class="block text-xs text-slate-400 font-semibold">Motivo *<textarea class="inp mt-1 font-normal" name="motivo" rows="3" maxlength="500" required></textarea></label>${btns('hide()','Reabrir')}</form>`,'28rem');
}
async function esReopenDo(ev){
  ev.preventDefault();const m=new FormData(ev.target).get('motivo'),f=esFecha;
  try{await esTransition(f,x=>ES.reopen(x,me,m,{auditId:uid('ESA')}));hide();esModo='cap';renderEs();toast('Reporte reabierto')}catch(e){esFail(e)}
}
function esDelete(){
  const r=esRep();if(!r||!isAdmin()||r.estado!=='BORRADOR'||r.antesReapertura)return;
  ask('¿Eliminar el borrador del '+esFd(r.fecha)+'?',()=>{
    if(esLocal()){esReps=esReps.filter(x=>x.id!==r.id);esSaveLocal()}else db.collection('es_reportes').doc(r.id).delete().catch(esFail);
    esFecha='';renderEs();
  });
}

/* ---------- PDF y Excel ---------- */
async function esLogo(){const c=esCfg();return c.logo||await f40Logo()}
async function esPdf(fecha){
  const r=esRep(fecha);if(!r||r.soloResumen)return;
  try{const d=ESPDF.build(r,esCfgDoc,{logo:await esLogo()});fileOut(d.output('blob'),ESPDF.fileName(r),'📄 PDF listo')}catch(e){console.error(e);note('No se pudo generar el PDF: '+e.message)}
}
async function esXlsx(kind){
  try{
    await loadXL();let wb,name;
    if(kind==='hist'){const l=ES.closed(esReps,esH.desde,esH.hasta);if(!l.length){note('No hay cierres en ese rango.');return}wb=ESXL.historial(ExcelJS,l,esCfgDoc);name='Historial_Estatus_de_Equipos_'+today()+'.xlsx'}
    else{const r=esRep();if(!r||r.soloResumen)return;wb=ESXL.dia(ExcelJS,r,esCfgDoc);name='F-MT-32-TM_Estatus_de_Equipos_'+r.fecha+(r.estado==='CERRADO'?'':'_BORRADOR')+'.xlsx'}
    fileOut(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name,'📊 Excel listo');
  }catch(e){console.error(e);note('No se pudo exportar: '+e.message)}
}

/* ---------- Importar ---------- */
async function esReadXl(file){
  if(!/\.(xlsx|xlsm)$/i.test(file.name)||file.size>10e6)throw new Error('Solo archivos .xlsx o .xlsm de hasta 10 MB.');
  const b=await file.arrayBuffer(),s=new Uint8Array(b,0,2);if(s[0]!==0x50||s[1]!==0x4B)throw new Error('El archivo no es un Excel válido.');
  await loadXL();const wb=new ExcelJS.Workbook();await wb.xlsx.load(b);return wb; // las macros se ignoran: nunca se ejecutan
}
const esIssues=(a,c)=>a.slice(0,15).map(e=>`<p class="${c}">${e.fila?'Fila '+e.fila+': ':''}${esc(e.msg)}</p>`).join('')+(a.length>15?`<p class="text-slate-400">… y ${a.length-15} más</p>`:'');
function esImportOpen(kind){
  if(kind==='eq'?!isAdmin():!ES.isJefe(me))return;esImp=null;
  show(`<h3 class="font-bold mb-1">📥 ${kind==='eq'?'Importar lista de equipos':'Importar días anteriores (F-MT-32-TM)'}</h3>
  <p class="text-xs text-slate-400 mb-2">${kind==='eq'?'Hoja "Equipos". Los códigos existentes se actualizan; los nuevos se agregan.':'Lee las hojas "Registro" (un día con detalle) e "Historial" (totales por fecha). Las fechas que ya tienen reporte no se tocan.'}</p>
  <input type="file" accept=".xlsx,.xlsm" onchange="esImportRead('${kind}',this.files[0])">
  <div id="es-imp" class="mt-3 text-xs space-y-1"></div>
  <div class="flex justify-end gap-2 mt-3 pt-3 border-t border-slate-700"><button type="button" class="btn bg-slate-700" onclick="hide()">Cancelar</button><button type="button" id="es-impgo" class="btn bg-amber-500 text-slate-950" disabled style="opacity:.5" onclick="esImportDo()">Importar</button></div>`,'36rem');
}
async function esImportRead(kind,file){
  const out=$('es-imp'),go=$('es-impgo');if(!file||!out)return;esImp=null;go.disabled=true;go.style.opacity='.5';out.innerHTML='<p>Leyendo…</p>';
  try{
    const wb=await esReadXl(file),ws=n=>wb.worksheets.find(w=>ES.norm(w.name)===n);
    if(kind==='eq'){
      const s=ws('equipos')||wb.worksheets[0],p=ES.parseEquipos(ESXL.rows(s),fleet,()=>uid('F'));
      esImp={kind,list:p.ok};
      out.innerHTML=`<p class="text-emerald-400 font-semibold">${p.ok.length} equipo(s) listos: ${p.nuevos} nuevo(s) y ${p.actualizados} a actualizar</p>${p.errores.length?`<p class="text-red-400 font-semibold">${p.errores.length} fila(s) con error (no se importan)</p>${esIssues(p.errores,'text-red-400')}`:''}${esIssues(p.avisos,'text-amber-400')}
      <div style="max-height:14rem;overflow:auto"><table class="es-t"><tr><th>Código</th><th>Flota</th><th>Marca y modelo</th><th>Clase</th><th>Ubicación</th></tr>${p.ok.map(e=>`<tr><td><b>${esc(e.code)}</b></td><td>${esc(e.category)}</td><td>${esc(e.brand+' '+e.model)}</td><td>${esc(e.clase||'')}</td><td>${esc(e.location||'')}</td></tr>`).join('')}</table></div>`;
    }else{
      const rg=ws('registro'),hs=ws('historial'),R=rg?ES.parseRegistro(ESXL.rows(rg),fleet,esCfg()):null,H=hs?ES.parseHistorial(ESXL.rows(hs)):null;
      if(!R&&!H)throw new Error('No encuentro las hojas Registro o Historial con sus encabezados.');
      esImp={kind,R,H};esImportPreview();return;
    }
    if(esImp.list.length){go.disabled=false;go.style.opacity='1'}
  }catch(e){out.innerHTML=`<p class="text-red-400">${esc(e.message)}</p>`}
}
function esImportPlan(fechaReg){
  const{R,H}=esImp,cfg=esCfg(),now=Date.now(),list=[],skip=[];
  const base=f=>({id:f,fecha:f,empresa:cfg.empresa,unidad:cfg.unidad,creadoPor:me.name,creadoUid:me.uid,creadoEn:now,importado:true,base:'',cats:cfg.cats.map(c=>({...c}))});
  let draft=false;
  const hist=(H&&H.dias)||[];
  if(R&&R.items.length&&fechaReg&&fechaReg<=today()){
    const old=esRep(fechaReg);
    if(old&&!old.soloResumen)skip.push(fechaReg);
    else{
      const h=hist.find(d=>d.fecha===fechaReg);
      let r={...base(fechaReg),estado:'BORRADOR',observaciones:h?h.observaciones:'',items:ES.toMap(R.items),cerradoPor:'',cerradoUid:'',cerradoEn:0};
      draft=ES.validate(r).length>0||R.errores.length>0; // con datos incompletos entra como borrador para corregirlo
      if(!draft)r=ES.close(r,me,{now}).report;
      list.push(r);
    }
  }
  hist.forEach(d=>{
    if(list.some(r=>r.fecha===d.fecha)||d.fecha>today())return;
    if(esRep(d.fecha)){if(!skip.includes(d.fecha))skip.push(d.fecha);return}
    list.push({...base(d.fecha),estado:'CERRADO',soloResumen:true,resumen:d.resumen,observaciones:d.observaciones,items:{},cerradoPor:me.name,cerradoUid:me.uid,cerradoEn:now});
  });
  return{list,skip,draft};
}
function esImportPreview(fecha){
  const{R,H}=esImp,f=fecha!==undefined?fecha:(R&&R.fecha)||'',p=esImportPlan(f),go=$('es-impgo');esImp.list=p.list;
  const err=[...((R&&R.errores)||[]),...((H&&H.errores)||[])];
  $('es-imp').innerHTML=`${R&&R.items.length?`<label class="block font-semibold text-slate-400">Fecha de la hoja Registro<input type="date" class="inp mt-1" max="${today()}" value="${f}" onchange="esImportPreview(this.value)"></label><p>${R.items.length} equipo(s) en Registro${p.draft?' · <span class="text-amber-400">faltan datos: entrará como BORRADOR</span>':''}</p>`:''}
  ${H?`<p>${H.dias.length} día(s) en Historial (solo totales)</p>`:''}
  <p class="text-emerald-400 font-semibold">${p.list.length} reporte(s) por importar</p>
  ${p.skip.length?`<p class="text-slate-400">Ya existen y se omiten: ${p.skip.map(esFd).join(', ')}</p>`:''}${err.length?`<p class="text-red-400 font-semibold">${err.length} error(es)</p>${esIssues(err,'text-red-400')}`:''}`;
  go.disabled=!p.list.length;go.style.opacity=p.list.length?'1':'.5';
}
async function esImportDo(){
  const p=esImp;if(!p||!p.list||!p.list.length)return;const go=$('es-impgo');go.disabled=true;
  try{
    if(p.kind==='eq'){await putMany('fleet',p.list);hide();note('Se importaron '+p.list.length+' equipo(s).');return}
    const L=p.list.map(clean);
    if(esLocal()){L.forEach(esPutLocal);esSaveLocal()}
    else for(let i=0;i<L.length;i+=100){const b=db.batch();L.slice(i,i+100).forEach(r=>b.set(db.collection('es_reportes').doc(r.id),r));await b.commit()}
    hide();note('Se importaron '+L.length+' reporte(s).');renderEs();
  }catch(e){esFail(e)}
}

/* ---------- Vistas ---------- */
function esRefresh(){
  if(cur!=='est')return;
  const a=document.activeElement;
  if(a&&a.closest&&a.closest('#v-est')&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){esPend=true;return} // no borrar lo que se está escribiendo
  renderEs();
}
document.addEventListener('focusout',()=>{if(esPend)setTimeout(()=>{esPend=false;esRefresh()},200)});
function esGo(s){esSub=s;if(s==='rep')esFecha='';renderEs()}
function renderEs(){
  const el=$('v-est');if(!el)return;
  if(!permVe('est')){el.innerHTML=dEmpty('El planner no ha habilitado Estatus de equipos para tu perfil.');return}
  esStart();
  if(!isSup()&&(esSub==='cfg'))esSub='rep';
  const tabs=[['rep','📋 Reporte'],['hist','📈 Historial'],['eq','🚜 Por equipo'],['cmp','⚖️ Comparar'],...(isSup()?[['cfg','⚙️ Configuración']]:[])];
  el.innerHTML=`<div class="pghead"><div class="flex items-center gap-3"><span class="pgic">📋</span><div><h2 class="text-xl font-bold">Estatus de equipos</h2><p class="text-xs text-slate-400">${esc(esCfg().empresa)} · ${esc(esCfg().unidad)}</p></div></div></div>
  <div class="es-tabs">${tabs.map(([k,l])=>`<button type="button" class="btn ${esSub===k?'bg-amber-500 text-slate-950':'bg-slate-700'}" onclick="esGo('${k}')">${l}</button>`).join('')}</div>
  ${esErr?`<p class="text-sm text-amber-400">⚠️ ${esc(esErr)}</p>`:''}<div id="es-body"></div>`;
  ({rep:esViewRep,hist:esViewHist,eq:esViewEq,cmp:esViewCmp,cfg:esViewCfg})[esSub]($('es-body'));
}
const esChip=s=>`<span class="es-pill" style="--c:#${ES.COLOR[s]}">${s}</span>`;
function esKpiHtml(k){
  return `<div class="es-kpis">${[['TOTAL',k.total,'TOTAL'],['OPERATIVOS',k.op,'OPERATIVO'],['INOPERATIVOS',k.inop,'INOPERATIVO'],['STAND BY',k.sb,'STAND BY']].map(([l,n,c])=>`<div><b style="background:#${ES.COLOR[c]}">${n}</b><span style="color:#${c==='TOTAL'?'94a3b8':ES.COLOR[c]}">${l}</span><small>${ES.pct(n,k.total)}</small></div>`).join('')}</div>
  <p class="text-sm text-center font-semibold">Disponibilidad ${k.disp.toFixed(1)}% · Horas inoperativas ${k.hrs.toFixed(1)} h</p>`;
}
function esViewRep(el){
  const r=esFecha&&esRep();
  if(!r){
    const t=esRep(today());
    el.innerHTML=`<div class="dcard"><p class="font-semibold mb-2">Nuevo reporte del día</p><div class="flex gap-2 flex-wrap items-center"><input type="date" id="es-newd" class="inp" style="max-width:12rem" value="${today()}" max="${today()}"><button type="button" class="btn bg-amber-500 text-slate-950" onclick="esNew()">➕ Nuevo reporte del día</button>${t?`<button type="button" class="btn bg-slate-700" onclick="esOpen('${t.fecha}')">Abrir el de hoy</button>`:''}</div><p class="text-xs text-slate-400 mt-2">Copia el último día cerrado. Los equipos nuevos del maestro entran como OPERATIVO.</p></div>
    <div class="dcard"><p class="font-semibold mb-2">Últimos reportes</p>${esReps.slice(0,10).map(x=>{const k=ES.resumen(x);return `<button type="button" class="es-line" onclick="${x.soloResumen?`esGo('hist')`:`esOpen('${x.fecha}')`}"><b>${esFd(x.fecha)}</b><span class="bdg ${x.estado==='CERRADO'?'bg-emerald-500/10 text-emerald-400 border-emerald-500/30':'bg-amber-500/10 text-amber-400 border-amber-500/30'}">${x.estado}</span><span class="text-xs text-slate-400">${k.total} equipos · ${k.disp.toFixed(1)}% disp.${x.soloResumen?' · solo resumen':''}</span></button>`}).join('')||dEmpty('Todavía no hay reportes.')}</div>`;
    return;
  }
  if(r.soloResumen){el.innerHTML=`<div class="dcard"><button type="button" class="btn bg-slate-700" onclick="esGo('hist')">‹ Volver</button><p class="mt-2 font-semibold">${esFd(r.fecha)} · importado solo como resumen</p>${esKpiHtml(r.resumen)}<p class="text-sm mt-2">${esc(r.observaciones)}</p></div>`;return}
  const open=r.estado==='BORRADOR',cap=open&&esModo==='cap';
  const aud=esAud.filter(a=>a.reportId===r.id);if(isSup())esAudStart();
  el.innerHTML=`<div class="flex gap-2 flex-wrap items-center es-bar"><button type="button" class="btn bg-slate-700" onclick="esGo('rep')">‹</button><b>${esFd(r.fecha)}</b><span class="bdg ${open?'bg-amber-500/10 text-amber-400 border-amber-500/30':'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'}">${r.estado}</span>
    ${open?`<button type="button" class="btn ${cap?'bg-amber-500 text-slate-950':'bg-slate-700'}" onclick="esModo='cap';renderEs()">✏️ Captura</button><button type="button" class="btn ${cap?'bg-slate-700':'bg-amber-500 text-slate-950'}" onclick="esModo='prev';renderEs()">👁️ Vista previa</button><button type="button" class="btn bg-slate-700" onclick="esSync()" title="Agregar equipos nuevos del maestro">🔄 Equipos nuevos</button>`:''}
    <button type="button" class="btn bg-slate-700" onclick="esPdf()">📄 PDF</button><button type="button" class="btn bg-slate-700" onclick="esXlsx('dia')">📊 Excel</button>
    ${open&&ES.canClose(me)?'<button type="button" class="btn bg-emerald-500 text-slate-950" onclick="esClose()">🔒 Cerrar día y guardar en historial</button>':''}
    ${!open&&ES.canReopen(me)?'<button type="button" class="btn bg-slate-700" onclick="esReopen()">↩️ Reabrir</button>':''}
    ${open&&isAdmin()&&!r.antesReapertura?'<button type="button" class="btn bg-red-500/20 text-red-400" onclick="esDelete()">🗑️</button>':''}</div>
  <p class="text-xs text-slate-400 mt-1">${open?(r.base?'Copiado del cierre del '+esFd(r.base):'Primer reporte')+' · los cambios se guardan solos':'Cerrado por '+esc(r.cerradoPor)+' · '+new Date(r.cerradoEn).toLocaleString('es-PE')+(r.vb?' · V°B° '+esc(r.vb.name):' · sin V°B° digital')}</p>
  <div id="es-kpi">${esKpiHtml(ES.kpis(ES.itemsOf(r)))}</div>
  ${cap?`<div class="es-filters"><input class="inp" type="search" placeholder="Buscar código…" value="${esc(esF.q)}" oninput="esF.q=this.value;esPaint()">
    <select class="inp" onchange="esF.cat=this.value;esPaint()"><option value="">Todas las categorías</option>${ES.byCategory(ES.itemsOf(r),ES.catsFor(r,esCfg())).map(g=>`<option value="${esc(g.cat.id)}" ${esF.cat===g.cat.id?'selected':''}>${esc(g.cat.nombre)}</option>`).join('')}</select>
    <select class="inp" onchange="esF.st=this.value;esPaint()"><option value="">Todos los estados</option>${ES.ESTADOS.map(s=>`<option ${esF.st===s?'selected':''}>${s}</option>`).join('')}<option value="ERR" ${esF.st==='ERR'?'selected':''}>⚠️ Con datos faltantes</option></select></div>`:''}
  <div id="es-list"></div>
  <div class="dcard"><label class="block text-xs text-slate-400 font-semibold">Observaciones del día${open?`<textarea class="inp mt-1 font-normal" rows="2" maxlength="1000" onchange="esSaveObs(this.value)">${esc(r.observaciones)}</textarea>`:`<p class="text-sm font-normal text-slate-300 mt-1">${esc(r.observaciones||'-')}</p>`}</label></div>
  ${aud.length?`<div class="dcard"><p class="font-semibold mb-1">🧾 Auditoría</p>${aud.map(a=>`<p class="text-xs mt-1"><b>${esc(a.accion)}</b> · ${esc(a.por)} · ${new Date(a.en).toLocaleString('es-PE')}${a.motivo?' · '+esc(a.motivo):''}</p>${(a.cambios||[]).map(c=>`<p class="text-xs text-slate-400">${esc(c.codigo)} ${esc(c.tipo)} ${esc(String(c.detalle).replaceAll('CON PARO','INOPERATIVO'))}</p>`).join('')}`).join('')}</div>`:''}`;
  esPaint();
}
function esKpiPaint(){const r=esRep(),e=$('es-kpi');if(r&&e)e.innerHTML=esKpiHtml(ES.kpis(ES.itemsOf(r)))}
function esPaint(){
  const r=esRep(),el=$('es-list');if(!r||!el)return;esKpiPaint();
  const cap=r.estado==='BORRADOR'&&esModo==='cap',cats=ES.catsFor(r,esCfg()),all=ES.byCategory(ES.itemsOf(r),cats);
  if(!cap){el.innerHTML=esPreview(all);return}
  const q=ES.norm(esF.q),L=ES.itemsOf(r).filter(i=>(!q||ES.norm(i.codigo).includes(q))&&(!esF.cat||i.categoria===esF.cat)&&(!esF.st||(esF.st==='ERR'?ES.validate({items:[i]}).length:i.estado===esF.st)));
  el.innerHTML=ES.byCategory(L,cats).map(g=>`<div class="es-group"><h3 style="background:#${esc(g.cat.color)}">${esc(g.cat.nombre)}<span>${g.items.length}</span></h3>${g.items.map(i=>{
    const down=ES.isDown(i.estado),bad=ES.validate({items:[i]}).length>0,id=esc(i.eid),sug=i.nuevo?ES.sugerencia(i.ubicacion):'';
    return `<div class="es-row${bad?' es-bad':''}" data-es="${id}"><div class="es-code"><b>${esc(i.codigo)}</b><small>${esc(i.equipo)}${i.nuevo?' · nuevo':''}</small>${sug?`<small class="text-amber-400">💡 sugerido: ${sug}</small>`:''}</div>
    <div class="es-chips">${ES.ESTADOS.map(s=>`<button type="button" aria-pressed="${i.estado===s}" class="${i.estado===s?'on':''}" style="--c:#${ES.COLOR[s]}" onclick="esItem('${id}','estado','${s}')">${s}</button>`).join('')}</div>
    <input class="inp es-hrs" type="number" min="0" step="0.5" inputmode="decimal" aria-label="Horas inoperativas ${esc(i.codigo)}" placeholder="Hrs${down?' *':''}" value="${down?esc(i.hrs):0}" ${down?'':'disabled'} onchange="esItem('${id}','hrs',this.value)">
    <input class="inp es-mot" maxlength="300" aria-label="Motivo ${esc(i.codigo)}" placeholder="Motivo${down?' (obligatorio)':''}" value="${esc(i.motivo)}" onchange="esItem('${id}','motivo',this.value)">
    <input class="inp es-loc" maxlength="80" aria-label="Ubicación ${esc(i.codigo)}" placeholder="Ubicación" value="${esc(i.ubicacion)}" onchange="esItem('${id}','ubicacion',this.value)"></div>`}).join('')}</div>`).join('')||dEmpty('Ningún equipo coincide con el filtro.');
}
function esPreview(groups){
  const max=Math.max(1,...groups.map(g=>g.k.total));
  return `<div class="dcard"><p class="font-semibold mb-2">Estado por categoría</p>${groups.map(g=>`<div class="es-chart"><span>${esc(g.cat.nombre)}</span><div>${[['op','OPERATIVO'],['sb','STAND BY'],['inop','INOPERATIVO']].map(([f,s])=>g.k[f]?`<i title="${s}: ${g.k[f]}" style="width:${g.k[f]/max*100}%;background:#${ES.COLOR[s]}">${g.k[f]}</i>`:'').join('')}</div></div>`).join('')}</div>
  <div class="es-cards">${groups.map(g=>`<div class="es-card"><h3 style="background:#${esc(g.cat.color)}">${esc(g.cat.nombre)}<span>${ES.catSummary(g.k)}</span></h3><div style="overflow-x:auto"><table class="es-t"><tr><th>Equipo</th><th>Código</th><th>Estado</th><th>Hrs inop.</th><th>Motivo</th><th>Ubicación</th></tr>${g.items.map(i=>`<tr><td>${esc(i.equipo)}</td><td><b>${esc(i.codigo)}</b></td><td>${esChip(i.estado)}</td><td>${ES.isDown(i.estado)?esc(i.hrs):'-'}</td><td>${esc(i.motivo||'-')}</td><td>${esc(i.ubicacion||'-')}</td></tr>`).join('')}</table></div></div>`).join('')}</div>`;
}
function esTrend(list){
  const L=list.slice(-30);if(!L.length)return dEmpty('Sin cierres.');
  const R=L.map(ES.resumen),min=Math.max(0,Math.floor((Math.min(...R.map(k=>k.disp))-5)/10)*10),W=640,H=180,x=i=>40+(L.length===1?290:i*580/(L.length-1)),y=v=>10+(100-v)/(100-min||1)*140;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Tendencia de disponibilidad">${[100,(100+min)/2,min].map(v=>`<line x1="40" x2="620" y1="${y(v)}" y2="${y(v)}" stroke="#64748b" stroke-opacity=".35"/><text x="34" y="${y(v)+3}" font-size="10" text-anchor="end" fill="#94a3b8">${v}%</text>`).join('')}
  <polyline fill="none" stroke="#2E9E52" stroke-width="2.5" points="${R.map((k,i)=>x(i)+','+y(k.disp)).join(' ')}"/>${R.map((k,i)=>`<circle cx="${x(i)}" cy="${y(k.disp)}" r="4" fill="#2E9E52" style="cursor:pointer" onclick="esOpen('${L[i].fecha}')"><title>${esFd(L[i].fecha)}: ${k.disp}% · ${k.inop} inoperativos</title></circle>`).join('')}
  ${L.map((r,i)=>i%Math.ceil(L.length/8)===0?`<text x="${x(i)}" y="172" font-size="10" text-anchor="middle" fill="#94a3b8">${r.fecha.slice(8)}/${r.fecha.slice(5,7)}</text>`:'').join('')}</svg>`;
}
function esRange(){return `<div class="flex gap-2 flex-wrap items-center text-xs text-slate-400">Desde <input type="date" class="inp" style="width:10.5rem" value="${esH.desde}" onchange="esH.desde=this.value;renderEs()"> Hasta <input type="date" class="inp" style="width:10.5rem" value="${esH.hasta}" onchange="esH.hasta=this.value;renderEs()">${!esLocal()&&esReps.length>=esLim?'<button type="button" class="btn bg-slate-700" onclick="esMore()">Cargar más antiguos</button>':''}</div>`}
function esViewHist(el){
  const l=ES.closed(esReps,esH.desde,esH.hasta),s=ES.stats(l);
  el.innerHTML=`${esRange()}<div class="flex gap-2 flex-wrap mt-2"><button type="button" class="btn bg-slate-700" onclick="esXlsx('hist')">📊 Exportar historial</button>${ES.isJefe(me)?`<button type="button" class="btn bg-slate-700" onclick="esImportOpen('hist')">📥 Importar días anteriores</button>`:''}</div>
  <div class="kgrid mt-2">${kpi('Días registrados',s.dias,'cierres','#60a5fa','📅')}${kpi('Disponibilidad promedio',s.dispProm.toFixed(1)+'%','mínima '+s.dispMin.toFixed(1)+'%','#34d399','📈')}${kpi('Horas inoperativas',s.hrs,'total del rango','#f87171','⏱️')}${kpi('Inoperativos',s.inopProm,'promedio de equipos por día','#f59e0b','🚜')}</div>
  <div class="dcard"><p class="font-semibold mb-1">Disponibilidad (últimos 30 cierres)</p>${esTrend(l)}</div>
  <div class="dcard" style="overflow-x:auto">${l.length?`<table class="es-t"><tr><th>Fecha</th><th>Total</th><th>Operat.</th><th>Stand by</th><th>Inop.</th><th>Hrs inop.</th><th>% Disp.</th><th>Observaciones</th><th>Cerró</th><th></th></tr>${[...l].reverse().map(r=>{const k=ES.resumen(r);return `<tr><td><button type="button" class="lnk font-semibold" onclick="esOpen('${r.fecha}')">${esFd(r.fecha)}</button></td><td>${k.total}</td><td>${k.op}</td><td>${k.sb}</td><td>${k.inop}</td><td>${k.hrs}</td><td><b>${k.disp.toFixed(1)}%</b></td><td>${esc(r.observaciones||'')}</td><td>${esc(r.cerradoPor||'')}</td><td>${r.soloResumen?'<small>solo resumen</small>':`<button type="button" class="btn bg-slate-700 !py-1" onclick="esPdf('${r.fecha}')">📄</button>`}</td></tr>`}).join('')}</table>`:dEmpty('No hay días cerrados en ese rango.')}</div>`;
}
function esViewEq(el){
  const l=ES.closed(esReps,esH.desde,esH.hasta).filter(r=>!r.soloResumen),codes=[...new Set(l.flatMap(r=>ES.itemsOf(r).map(i=>i.codigo)))].sort();
  if(!codes.includes(esEq))esEq=codes[0]||'';
  const t=ES.timeline(l,esEq);
  el.innerHTML=`${esRange()}${codes.length?`<select class="inp mt-2" style="max-width:16rem" onchange="esEq=this.value;renderEs()">${codes.map(c=>`<option ${c===esEq?'selected':''}>${esc(c)}</option>`).join('')}</select>
  <div class="kgrid mt-2">${kpi('Días registrados',t.dias.length,'en cierres','#60a5fa','📅')}${kpi('Días inoperativo',t.diasInop,'días','#f87171','🛑')}${kpi('Horas inoperativas',t.hrs,'acumuladas','#f59e0b','⏱️')}${kpi('Stand by',t.porEstado['STAND BY'],'días','#fb923c','⏸️')}</div>
  <div class="dcard"><p class="font-semibold mb-2">Línea de tiempo</p><div class="es-tl">${t.dias.map(d=>`<button type="button" style="background:#${ES.COLOR[d.estado]}" title="${esFd(d.fecha)}: ${d.estado}${d.motivo?' · '+esc(d.motivo):''}" aria-label="${esFd(d.fecha)} ${d.estado}" onclick="esOpen('${d.fecha}')"></button>`).join('')}</div></div>
  <div class="dcard"><p class="font-semibold mb-1">Motivos más frecuentes</p>${t.motivos.slice(0,10).map(m=>`<p class="text-sm">${m.n}× ${esc(m.motivo)}</p>`).join('')||dEmpty('Sin paradas registradas.')}</div>
  <div class="dcard" style="overflow-x:auto"><table class="es-t"><tr><th>Fecha</th><th>Estado</th><th>Hrs inop.</th><th>Motivo</th><th>Ubicación</th></tr>${[...t.dias].reverse().map(d=>`<tr><td>${esFd(d.fecha)}</td><td>${esChip(d.estado)}</td><td>${d.hrs}</td><td>${esc(d.motivo||'-')}</td><td>${esc(d.ubicacion||'-')}</td></tr>`).join('')}</table></div>`:dEmpty('Todavía no hay días cerrados con detalle.')}`;
}
function esViewCmp(el){
  const l=ES.closed(esReps).filter(r=>!r.soloResumen);
  if(l.length<2){el.innerHTML=dEmpty('Se necesitan al menos dos días cerrados con detalle.');return}
  if(!l.some(r=>r.fecha===esCmp.a))esCmp.a=l[l.length-2].fecha;if(!l.some(r=>r.fecha===esCmp.b))esCmp.b=l[l.length-1].fecha;
  const A=l.find(r=>r.fecha===esCmp.a),B=l.find(r=>r.fecha===esCmp.b),a=ES.resumen(A),b=ES.resumen(B),d=ES.diff(A,B);
  const S=k=>`<select class="inp" style="max-width:11rem" onchange="esCmp.${k}=this.value;renderEs()">${[...l].reverse().map(r=>`<option value="${r.fecha}" ${r.fecha===esCmp[k]?'selected':''}>${esFd(r.fecha)}</option>`).join('')}</select>`;
  const val=i=>i?`${esChip(i.estado)} ${ES.isDown(i.estado)?esc(i.hrs)+' h · ':''}${esc(i.motivo||'')} <small class="text-slate-400">${esc(i.ubicacion||'')}</small>`:'—';
  el.innerHTML=`<div class="flex gap-2 items-center flex-wrap">${S('a')} vs ${S('b')}</div>
  <div class="dcard" style="overflow-x:auto"><table class="es-t"><tr><th>Indicador</th><th>${esFd(A.fecha)}</th><th>${esFd(B.fecha)}</th><th>Diferencia</th></tr>${[['Total','total'],['Operativos','op'],['Stand by','sb'],['Inoperativos','inop'],['Hrs inop.','hrs'],['% Disponib.','disp']].map(([n,k])=>{const x=Math.round((b[k]-a[k])*100)/100;return `<tr><td>${n}</td><td>${a[k]}</td><td>${b[k]}</td><td><b>${x>0?'+':''}${x}</b></td></tr>`}).join('')}</table></div>
  <div class="dcard" style="overflow-x:auto"><p class="font-semibold mb-1">${d.length} equipo(s) con cambios</p>${d.length?`<table class="es-t"><tr><th>Código</th><th>${esFd(A.fecha)}</th><th>${esFd(B.fecha)}</th></tr>${d.map(x=>`<tr><td><b>${esc(x.codigo)}</b></td><td>${val(x.antes)}</td><td>${val(x.despues)}</td></tr>`).join('')}</table>`:''}</div>`;
}
/* ---------- Configuración (planner y supervisores) ---------- */
function esCfgSave(patch){
  if(!isSup())return;const c=esCfg(),n=clean({...c,...patch,id:'general',map:{...((esCfgDoc||{}).map||{}),...(patch.map||{})}});
  esCfgDoc=n;if(esLocal())esSaveLocal();else db.collection('es_config').doc('general').set(n).catch(esFail);
  renderEs();
}
function esCatSet(id,k,v){const c=esCfg().cats;const x=c.find(y=>y.id===id);if(!x)return;if(k==='color')v=v.replace('#','').toUpperCase();if(k==='orden')v=Number(v)||0;if(k==='nombre'&&!String(v).trim())return renderEs();x[k]=k==='nombre'?String(v).trim().toUpperCase().slice(0,40):v;esCfgSave({cats:c})}
function esCatAdd(){const c=esCfg().cats;c.push({id:uid('C'),nombre:'NUEVA CATEGORÍA',color:'4A5568',orden:Math.max(...c.map(x=>x.orden))+1});esCfgSave({cats:c})}
function esLogoSet(file){
  if(!file)return;if(!/^image\/(png|jpeg|webp)$/.test(file.type)){note('Usa una imagen PNG o JPG.');return}
  const img=new Image(),url=URL.createObjectURL(file);
  img.onload=()=>{const s=Math.min(1,500/img.width,250/img.height),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);esCfgSave({logo:c.toDataURL('image/png')})};
  img.onerror=()=>note('No se pudo leer la imagen.');img.src=url;
}
function esViewCfg(el){
  const c=esCfg(),types={};
  [...fleet.map(e=>String(e.category||'').trim()),'Excavadora','Cargador Frontal','Tractor','Volquete','Cisterna de Agua','Camioneta','Minibús','Tracto-Cama Baja','Carreta-Cama baja','Zaranda','Grupo Electrógeno','Torre de iluminación'].forEach(t=>{if(t&&!types[ES.norm(t)])types[ES.norm(t)]=t});
  el.innerHTML=`<div class="dcard space-y-2"><p class="font-semibold">Encabezado del reporte</p><label class="block text-xs text-slate-400 font-semibold">Empresa<input class="inp mt-1" maxlength="60" value="${esc(c.empresa)}" onchange="esCfgSave({empresa:this.value.trim()})"></label><label class="block text-xs text-slate-400 font-semibold">Unidad minera<input class="inp mt-1" maxlength="60" value="${esc(c.unidad)}" onchange="esCfgSave({unidad:this.value.trim()})"></label>
  <p class="text-xs text-slate-400">Logo ${c.logo?'propio':'predeterminado'}</p><img src="${esc(c.logo||'img/sgif-logo.png')}" alt="Logo del reporte" style="max-height:60px;background:#fff;padding:4px;border-radius:6px"><div class="flex gap-2 flex-wrap"><input type="file" accept="image/png,image/jpeg,image/webp" onchange="esLogoSet(this.files[0])">${c.logo?`<button type="button" class="btn bg-slate-700" onclick="esCfgSave({logo:''})">Usar el predeterminado</button>`:''}</div><p class="text-[11px] text-slate-500">Se aplica a los reportes nuevos; los ya creados conservan empresa y unidad.</p></div>
  <div class="dcard" style="overflow-x:auto"><p class="font-semibold mb-1">Categorías del reporte</p><table class="es-t"><tr><th>Orden</th><th>Nombre</th><th>Color</th></tr>${c.cats.map(x=>`<tr><td><input class="inp" type="number" style="width:4.5rem" value="${x.orden}" onchange="esCatSet('${esc(x.id)}','orden',this.value)"></td><td><input class="inp" style="min-width:13rem" value="${esc(x.nombre)}" onchange="esCatSet('${esc(x.id)}','nombre',this.value)"></td><td><input type="color" value="#${esc(x.color)}" onchange="esCatSet('${esc(x.id)}','color',this.value)"></td></tr>`).join('')}</table><button type="button" class="btn bg-slate-700 mt-2" onclick="esCatAdd()">+ Categoría</button></div>
  <div class="dcard" style="overflow-x:auto"><p class="font-semibold mb-1">Tipo de equipo → categoría</p><table class="es-t">${Object.entries(types).sort((a,b)=>a[1].localeCompare(b[1],'es')).map(([k,t])=>`<tr><td>${esc(t)}</td><td><select class="inp" onchange="esCfgSave({map:{'${k}':this.value}})">${c.cats.map(x=>`<option value="${esc(x.id)}" ${ES.catOf(t,c)===x.id?'selected':''}>${esc(x.nombre)}</option>`).join('')}</select></td></tr>`).join('')}</table></div>
  <div class="dcard"><p class="font-semibold mb-1">Maestro de equipos</p><p class="text-xs text-slate-400 mb-2">${fleet.length} equipo(s) en Mantify, ${fleet.filter(ES.isActive).length} activos en este reporte. Para excluir uno, desmarca "Estatus de equipos" en su formulario (apartado Equipos).</p>${isAdmin()?`<button type="button" class="btn bg-slate-700" onclick="esImportOpen('eq')">📥 Importar lista de equipos</button>`:''}</div>`;
}
