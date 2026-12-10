/* =====================================================================
   SGG-FOR-MTTO-41 · HOJAS DE PARADA  (reemplaza el apartado "Órdenes de trabajo")
   Núcleo del módulo: datos, permisos, flujo de estados y persistencia.
   - hojas.js     → este archivo (reglas del flujo y acceso a Firestore)
   - hojas-ui.js  → pantallas (panel, bandejas, formulario, detalle, firmas, fotos, relevos)
   - hojas-pdf.js → PDF con el formato SGG-FOR-MTTO-41, anexo fotográfico y envío
   Se carga ANTES de app.js: aquí solo hay declaraciones (todo se ejecuta después de iniciar sesión).

   Colecciones de Firestore (todas con prefijo hp_):
     hp_hojas/{HP-0001}  hoja de parada: datos del formato, asignación, programación, actividades (mapa acts),
                         metadatos de firmas, relevos (mapa relevos), cierre y registros de envío.
     hp_fotos/{id}       una fotografía por documento (hojaId + actividad + ANTES/DESPUES/RELEVO, fecha y usuario).
     hp_firmas/{id}      imagen de cada firma (inmutable: nunca se sobrescribe ni se borra).
     hp_audit/{id}       auditoría: un documento por cada cambio importante.
     hp_config/destinatarios  destinatarios autorizados para el envío del PDF (los define la empresa).
   ===================================================================== */
const HP={cod:'SGG-FOR-MTTO-41',vig:'29/09/2025',ver:'00',tit:'SISTEMA DE GESTIÓN INVERSIONES FELÍCITA - HOJA DE PARADA',navy:[0,33,71]};

/* ---------- Estados de la hoja (11, en el orden pedido) ---------- */
const HP_ST={
  BORRADOR:{l:'Borrador',c:'#94a3b8',i:'📝',d:'Aún no se aperturó'},
  PENDIENTE_ASIGNACION:{l:'Libre · por asumir',c:'#f59e0b',i:'⏳',d:'Trabajo libre: cualquier supervisor, jefe o planner puede asumirlo'},
  PENDIENTE_PROGRAMACION:{l:'Pendiente de programación',c:'#fb923c',i:'🗓️',d:'El supervisor debe designar técnicos, fecha y turno'},
  ASIGNADA:{l:'Asignada',c:'#60a5fa',i:'👷',d:'Técnico y programación definidos'},
  PENDIENTE_INICIO:{l:'Pendiente de inicio',c:'#38bdf8',i:'✍️',d:'Falta alguna firma de inicio'},
  EN_EJECUCION:{l:'En ejecución',c:'#10b981',i:'🛠️',d:'Trabajos en curso'},
  EN_RELEVO:{l:'En relevo de guardia',c:'#a78bfa',i:'🔄',d:'Esperando que el supervisor entrante reciba el relevo'},
  PENDIENTE_VERIFICACION:{l:'Pendiente de verificación',c:'#c084fc',i:'🔍',d:'El supervisor debe verificar y cerrar con su firma'},
  FINALIZADA:{l:'Finalizada',c:'#2dd4bf',i:'🏁',d:'Verificada y firmada; falta cerrar la hoja'},
  CERRADA:{l:'Cerrada',c:'#22c55e',i:'✅',d:'Hoja cerrada'},
  ANULADA:{l:'Anulada',c:'#64748b',i:'🚫',d:'Hoja anulada'}
};
const HP_ST_K=Object.keys(HP_ST);
const hpOpenSt=h=>!!h&&!['CERRADA','ANULADA'].includes(h.status);
// Cuando el técnico envía a validación, las actividades y sus fotos quedan bloqueadas; solo se editan si el supervisor devuelve la hoja a ejecución
const hpActLocked=h=>!!h&&['PENDIENTE_VERIFICACION','FINALIZADA'].includes(h.status);
const hpPre=h=>!!h&&['BORRADOR','PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO'].includes(h.status);
const hpStBadge=k=>{const s=HP_ST[k]||{l:k,c:'#94a3b8'};return `<span class="bdg" style="color:${s.c};background:${s.c}1f;border-color:${s.c}66">${esc(s.l)}</span>`};

/* ---------- Listas del formato SGG-FOR-MTTO-41 ---------- */
const HP_MOT=[['MP1','MP1'],['MP2','MP2'],['MP3','MP3'],['MP4','MP4'],['MCI','MCI'],['MCP','MCP'],['ENGRASE','ENGRASE'],['PREDICTIVO','MANTTO. PREDICTIVO'],['MEJORATIVO','MANTTO. MEJORATIVO'],['OTRO','OTRO']];
const HP_MOT_L=k=>(HP_MOT.find(x=>x[0]===k)||[k,k||''])[1];
const HP_SINT=['MCI','MCP','PREDICTIVO','MEJORATIVO']; // el formato pide SÍNTOMA solo en estos motivos
const HP_SIS=['MOTOR','TRANSMISIÓN','DIFERENCIAL','MANDOS FINALES','BASTIDOR','HYD','NEUMÁTICO','DIRECCIÓN','ELECTRÓNICO','ELÉCTRICO','TREN DE RODAMIENTO','IMPLEMENTOS','LLANTAS','ENGRASE','SUSPENSIÓN','CABINA','A/C','TODOS','OTRO'];
// Estados de cada tarea: los 5 del formato (ESTADO) + "No ejecutada" (exige justificación)
const HP_AE={
  PENDIENTE:{l:'Pendiente',c:'#f59e0b'},
  EN_PROCESO:{l:'En proceso',c:'#60a5fa'},
  EJECUTADA:{l:'Ejecutada',c:'#10b981'},
  PARCIAL:{l:'Parcial - pasa a noche',c:'#a78bfa'},
  REPROGRAMADA:{l:'Reprogramada',c:'#fb923c'},
  NO_EJECUTADA:{l:'No ejecutada',c:'#ef4444'}
};
const HP_PR=['ALTA','MEDIA','BAJA'];
const HP_PR_C={ALTA:'#ef4444',MEDIA:'#f59e0b',BAJA:'#60a5fa'};
const HP_FIRMAS={ // quién firma cada recuadro del bloque "CONTROL DE INICIO Y CIERRE"
  apertura:'Apertura · responsable de la apertura',ini_tec:'Inicio · recepción y conformidad (técnico)',ini_sup:'V°B° Jefe / Supervisor · inicio',
  fin_tec:'Cierre · responsable de la conclusión (técnico)',fin_sup:'V°B° Jefe / Supervisor · cierre'};

/* ---------- Datos en memoria ---------- */
let hpRulesErr=false,hojas=[],hpCfg=[],hpD={id:'',fotos:[],firmas:[],audit:[]},hpW=null;
const hpById=id=>hojas.find(h=>h.id===id);
const hpActs=h=>Object.values((h&&h.acts)||{}).filter(Boolean).sort((a,b)=>(a.n||0)-(b.n||0)||(a.addedAt||0)-(b.addedAt||0));
const hpActIdx=(h,a)=>hpActs(h).findIndex(x=>x.id===a.id)+1;
const hpNn=n=>String(n).padStart(2,'0');
const hpRels=h=>Object.values((h&&h.relevos)||{}).filter(Boolean).sort((a,b)=>(a.n||0)-(b.n||0));
const hpTecs=h=>((h&&h.tecs)||[]).map(t=>t.name).filter(Boolean).join(', ');
const hpEq=h=>{const e=fleet.find(x=>x.id===h.fleetId);return e||{code:h.equipoCod||'N/A',category:h.flota||'',brand:'',model:''}};
const hpErr=m=>{const e=new Error(m);e.hp=true;return e};
const hpNow=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return{fecha:today(),hora:p(d.getHours())+':'+p(d.getMinutes()),dt:today()+'T'+p(d.getHours())+':'+p(d.getMinutes())}};
const hpDT=s=>s?fmtD(String(s).slice(0,10))+(String(s).length>10?' '+String(s).slice(11,16):''):'';
const hpTs=t=>{if(!t)return '';const d=new Date(t),p=n=>String(n).padStart(2,'0');return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes())};

/* ---------- Perfiles ---------- */
// Técnico · Supervisor (rol "supervisor") · Jefe de mantenimiento (planner/administrador, o supervisor cuyo cargo dice "Jefe")
const hpRole=()=>!me?'':(isAdmin()||(me.role==='supervisor'&&/jefe/i.test(me.position||'')))?'jefe':me.role==='supervisor'?'supervisor':'tecnico';
const hpRoleOf=u=>!u?'':(u.role==='admin'||(u.role==='supervisor'&&/jefe/i.test(u.position||'')))?'jefe':u.role==='supervisor'?'supervisor':'tecnico';
const hpRoleL=r=>({jefe:'Jefe de mantenimiento',supervisor:'Supervisor',tecnico:'Técnico'}[r]||r||'');
const hpJefe=()=>hpRole()==='jefe';
const hpMine=h=>!!me&&!!h&&!!h.apertura&&h.apertura.uid===me.uid;
const hpIsSup=h=>!!me&&!!h&&!!h.supUid&&h.supUid===me.uid;
const hpIsTec=h=>!!me&&!!h&&(h.tecs||[]).some(t=>t.uid===me.uid);
const hpSupAct=h=>!!h&&isSup()&&(hpJefe()||hpIsSup(h)); // actúa como supervisor responsable (o jefe)
// Todo el personal con sesión puede ver cada hoja para descargar el PDF y enviarlo (las acciones de edición siguen restringidas por perfil)
const hpCanSee=h=>!!h&&!!me;
const hpCanWork=h=>!!h&&(hpIsTec(h)||hpSupAct(h)); // registra actividades y fotos
const hpCanEvid=h=>!!h&&hpOpenSt(h)&&!hpActLocked(h)&&(hpCanWork(h)||(hpMine(h)&&hpPre(h))); // fotos ANTES: también quien registra la hoja, sin esperar al técnico
// Hoja asignada = ya tiene supervisor o técnicos, o avanzó más allá de la apertura. El borrador nunca cuenta como asignado.
const hpAsignada=h=>!!h&&h.status!=='BORRADOR'&&(!!h.supUid||(h.tecs||[]).length>0||h.status!=='PENDIENTE_ASIGNACION');
// Se modifica solo mientras NO esté asignada (quien la abrió o el jefe/planner); asignada = solo lectura para todos
const hpCanEdit=h=>!!h&&hpOpenSt(h)&&!hpAsignada(h)&&(hpJefe()||hpMine(h));
// Quién abrió y quién cerró la hoja (siempre visible en lista, detalle y PDF)
const hpOpenBy=h=>{const a=(h.firmas||{}).apertura||h.apertura||{};return a.name?a.name+(a.role?' ('+hpRoleL(a.role)+')':''):''};
const hpCloseParts=h=>{if(!h||!['PENDIENTE_VERIFICACION','FINALIZADA','CERRADA'].includes(h.status))return [];const f=h.firmas||{},L=[];
  if(f.fin_tec)L.push({n:f.fin_tec.name,r:'Técnico',at:f.fin_tec.at});if(f.fin_sup||h.cerradaPor)L.push({n:(f.fin_sup||{}).name||h.cerradaPor,r:'Supervisor',at:(f.fin_sup||{}).at||h.cerradaAt});return L};
const hpCloseBy=h=>hpCloseParts(h).map(x=>x.n+' ('+x.r+')').join(' · ');
const hpCanDelete=h=>!!h&&!!me&&hpJefe(); // planner o jefe de mantenimiento
const hpCanAnular=h=>!!h&&hpOpenSt(h)&&(hpJefe()||(hpMine(h)&&h.status==='BORRADOR'));
const hpCanAssignSup=h=>!!h&&hpJefe()&&['PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO'].includes(h.status);
const hpCanClaim=h=>!!h&&isSup()&&h.status==='PENDIENTE_ASIGNACION'&&(!h.supUid||h.supUid===me.uid||hpJefe());
const hpCanProg=h=>!!h&&hpSupAct(h)&&['PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO','EN_EJECUCION'].includes(h.status);

/* ---------- Persistencia (Firestore o modo local) ---------- */
const hpOnline=()=>!!db&&!!me&&me.uid!=='local';
const hpRef=id=>db.collection('hp_hojas').doc(id);
const hpLsGet=k=>lsGet(k),hpLsSet=(k,v)=>lsSet(k,v);
// aplica un parche con claves "a.b.c" sobre una copia del objeto (mismo comportamiento que Firestore update)
function hpApply(o,patch){
  const r=JSON.parse(JSON.stringify(o));
  Object.keys(patch).forEach(k=>{const p=k.split('.');let t=r;for(let i=0;i<p.length-1;i++){if(t[p[i]]==null||typeof t[p[i]]!=='object')t[p[i]]={};t=t[p[i]]}
    const v=patch[k];if(v&&v.__union){const a=Array.isArray(t[p[p.length-1]])?t[p[p.length-1]]:[];t[p[p.length-1]]=[...a,v.__union]}else t[p[p.length-1]]=v});
  return r;
}
const hpUnion=x=>({__union:x});
function hpDbPatch(patch){ // convierte marcadores de arrayUnion para Firestore
  const o={};Object.keys(patch).forEach(k=>{const v=patch[k];o[k]=v&&v.__union?firebase.firestore.FieldValue.arrayUnion(v.__union):v});return o;
}
function hpAuditDoc(h,acc,det,x){return clean({id:uid('u'),hojaId:h.id,num:h.num,ts:Date.now(),uid:me.uid,name:me.name,role:hpRole(),acc,det:String(det||''),...(x||{})})}
function hpLocalSave(id,patch,audit,extra){
  const i=hojas.findIndex(h=>h.id===id);if(i<0)throw hpErr('La hoja no existe.');
  hojas[i]=hpApply(hojas[i],patch);hpLsSet('hp_hojas',hojas);
  if(audit){const a=hpLsGet('hp_audit');a.push(audit);hpLsSet('hp_audit',a)}
  (extra||[]).forEach(x=>{const a=hpLsGet(x.col);a.push(x.data);hpLsSet(x.col,a)});
}
// Escritura sin transacción (sirve sin conexión: se envía al reconectar). Para datos de trabajo: actividades, observaciones, datos del formato.
async function hpSave(id,patch,acc,det,extra){
  const h=hpById(id);if(!h)throw hpErr('La hoja no existe.');
  patch=clean({...patch,updatedAt:Date.now(),updatedBy:me.name});const au=acc?hpAuditDoc(h,acc,det):null;
  if(hpOnline()){
    const b=db.batch();b.update(hpRef(id),hpDbPatch(patch));if(au)b.set(db.collection('hp_audit').doc(au.id),au);
    (extra||[]).forEach(x=>b.set(db.collection(x.col).doc(x.data.id),x.data));
    return b.commit();
  }
  hpLocalSave(id,patch,au,extra);render();
}
// Cambio de estado o de responsable: se valida contra la versión del SERVIDOR dentro de una transacción
// (así dos personas no pueden asumir, firmar o cambiar la misma hoja a la vez). Requiere conexión.
async function hpTx(id,fn){
  if(hpOnline()){
    const ref=hpRef(id);
    try{
      return await db.runTransaction(async t=>{
        const d=await t.get(ref);if(!d.exists)throw hpErr('La hoja ya no existe.');
        const h=d.data(),r=fn(h);
        const patch=clean({...r.patch,updatedAt:Date.now(),updatedBy:me.name});
        t.update(ref,hpDbPatch(patch));
        if(r.audit)t.set(db.collection('hp_audit').doc(r.audit.id),clean({...r.audit,hojaId:h.id,num:h.num,ts:Date.now(),uid:me.uid,name:me.name,role:hpRole()}));
        (r.extra||[]).forEach(x=>t.set(db.collection(x.col).doc(x.data.id),x.data));
        return r;
      });
    }catch(e){
      if(e&&e.hp)throw e;
      const c=e&&e.code;if(c==='unavailable'||c==='failed-precondition'||/offline|network/i.test(String(e&&e.message)))throw hpErr('Esta acción necesita conexión a internet para validarse contra el servidor. Inténtalo cuando tengas señal (lo demás puedes seguir registrándolo sin conexión).');
      if(c==='permission-denied')throw hpErr('No tienes permiso para realizar esta acción (las reglas de Firestore la rechazaron). Si es un cambio reciente, pide al planner publicar las reglas actualizadas.');
      throw e;
    }
  }
  const h=hpById(id);if(!h)throw hpErr('La hoja no existe.');
  const r=fn(JSON.parse(JSON.stringify(h)));
  hpLocalSave(id,clean({...r.patch,updatedAt:Date.now(),updatedBy:me.name}),r.audit?hpAuditDoc(h,r.audit.acc,r.audit.det,(({id,acc,det,...x})=>x)(r.audit)):null,r.extra);render();return r;
}
async function hpRun(p){try{return await p}catch(e){console.error(e);note(e&&e.hp?e.message:'No se pudo completar la acción: '+((e&&e.message)||e));return null}}
const hpAu=(acc,det,x)=>({id:uid('u'),acc,det:String(det||''),...(x||{})});

/* ---------- Estado previo a la ejecución (se calcula, no se escribe a mano) ---------- */
function hpPreStatus(h){
  if(!h.supUid||!h.supAcepto)return 'PENDIENTE_ASIGNACION';
  if(!((h.tecs||[]).length&&h.fechaProg&&h.turno))return 'PENDIENTE_PROGRAMACION';
  return 'ASIGNADA'; // el inicio lo autoriza la firma del supervisor; el técnico ya no firma
}
// requisitos para poder firmar el inicio de la actividad
function hpStartErrors(h){
  const e=[];
  if(!h.supUid||!h.supAcepto)e.push('Falta un supervisor responsable que haya aceptado la hoja.');
  if(!(h.tecs||[]).length)e.push('Falta designar al técnico responsable.');
  if(!h.fechaProg||!h.turno)e.push('Falta la fecha y el turno de ejecución.');
  if(!hpActs(h).length)e.push('Falta al menos una actividad programada.');
  return e;
}
// Análisis de falla y estado final del equipo: lo llena el técnico al culminar y el supervisor lo revisa (queda el del supervisor)
const hpEsCorrectivo=h=>!!h&&['MCI','MCP'].includes(h.motivo);
const hpAnalisis=h=>((h&&h.verif&&h.verif.an)||(h&&h.cierre&&h.cierre.an)||{});
const hpIncomp=h=>hpActs(h).filter(a=>(a.estado||'PENDIENTE')!=='EJECUTADA');
function hpAnClean(h,a){
  a=a||{};const c=(a.causas||[]).filter(x=>RP_CAUSA.includes(x)),o={causas:c,causaOtro:String(a.causaOtro||'').trim().slice(0,200),accion:String(a.accion||'').trim().slice(0,1500),pruebas:(a.pruebas||[]).filter(x=>RP_PRU.includes(x)),estFin:a.estFin};
  if(!FX_EQST.includes(o.estFin))throw hpErr('Indica el estado final del equipo.');
  if(hpEsCorrectivo(h)){
    if(!o.causas.length&&!o.causaOtro)throw hpErr('En un correctivo (MCI / MCP) indica la causa raíz.');
    if(!o.accion)throw hpErr('En un correctivo (MCI / MCP) escribe la acción realizada o para evitar que se repita.');
  }
  return o;
}
// requisitos para culminar (técnico) o cerrar: ninguna actividad incompleta sin justificación
function hpActErrors(h){
  const e=[];
  hpActs(h).forEach(a=>{const n=hpNn(hpActIdx(h,a)),st=a.estado||'PENDIENTE';
    if(st!=='EJECUTADA'&&!String(a.just||'').trim())e.push('Actividad '+n+' ('+HP_AE[st].l+'): escribe la justificación.');
    if(st==='EJECUTADA'&&(!a.ini||!a.fin))e.push('Actividad '+n+': registra fecha y hora de inicio y de término.')});
  return e;
}

/* ---------- Creación y numeración ---------- */
async function hpCreate(h,apSig,opener){
  const num=(await takeNums('hp'))[0];h={...h,id:num,num};
  const ap={at:Date.now(),uid:me.uid,name:me.name,pos:me.position||'',role:hpRole()};
  // firma del responsable de la apertura (la registrada en su perfil): queda como hp_firmas con clave 'apertura'.
  // El planner puede registrar la apertura a nombre de otra persona con la firma que ella tiene registrada (queda anotado quién lo registró).
  let fx=null;if(apSig){const op=opener||{uid:me.uid,name:me.name,pos:me.position||'',role:hpRole()},por=op.uid!==me.uid?{por:me.name,porUid:me.uid}:{},fid=num+'__apertura__'+ap.at;
    fx=clean({id:fid,hojaId:num,num,key:'apertura',uid:op.uid,name:op.name,pos:op.pos||'',role:op.role,ts:ap.at,data:apSig,...por});
    h={...h,firmas:{...(h.firmas||{}),apertura:{uid:op.uid,name:op.name,pos:op.pos||'',role:op.role,at:ap.at,fid,...por}}}}
  h={...h,apertura:ap,createdAt:Date.now(),createdBy:me.name,updatedAt:Date.now(),updatedBy:me.name};
  h=clean(h);const au=hpAuditDoc(h,'CREA','Hoja '+num+' creada ('+HP_ST[h.status].l+')');
  if(hpOnline()){
    const ref=hpRef(num);
    try{await db.runTransaction(async t=>{const d=await t.get(ref);if(d.exists)throw hpErr('DUP');t.set(ref,h);t.set(db.collection('hp_audit').doc(au.id),au);if(fx)t.set(db.collection('hp_firmas').doc(fx.id),fx)})}
    catch(e){
      if(e&&e.hp&&e.message==='DUP')throw hpErr('El código '+num+' ya existe (otro usuario lo creó al mismo tiempo). Vuelve a guardar para tomar el siguiente número.');
      if(e&&e.code==='permission-denied')throw hpErr('No tienes permiso para crear hojas de parada. Pide al planner publicar las reglas de Firestore actualizadas.');
      // sin conexión: se guarda en la cola local de Firestore y se envía al reconectar (el código es el id del documento: no se duplica)
      const b=db.batch();b.set(ref,h);b.set(db.collection('hp_audit').doc(au.id),au);if(fx)b.set(db.collection('hp_firmas').doc(fx.id),fx);await b.commit();
    }
  }else{if(hojas.some(x=>x.id===num))throw hpErr('El código '+num+' ya existe.');hojas.push(h);hpLsSet('hp_hojas',hojas);const a=hpLsGet('hp_audit');a.push(au);hpLsSet('hp_audit',a);if(fx){const fs=hpLsGet('hp_firmas');fs.push(fx);hpLsSet('hp_firmas',fs)}render()}
  return h;
}
// el formato pide el código del equipo y la flota: se completan solos desde la flota registrada
function hpFromEquipo(fid){const e=fleet.find(x=>x.id===fid)||{};return{fleetId:fid||'',equipoCod:e.code||'',flota:e.category||''}}

/* ---------- Acciones de flujo ---------- */
// Asume la responsabilidad (acepta si fue asignada a ti; si está en la bandeja general, el primero que la toma se queda con ella)
async function hpClaim(id){
  return hpRun(hpTx(id,h=>{
    if(!isSup())throw hpErr('Solo un supervisor o el jefe de mantenimiento puede asumir una hoja.');
    if(h.status!=='PENDIENTE_ASIGNACION')throw hpErr('La hoja ya no está pendiente de asignación (estado actual: '+(HP_ST[h.status]||{}).l+').');
    if(h.supUid&&h.supUid!==me.uid&&!hpJefe())throw hpErr('Esta hoja ya está asignada a '+(h.supName||'otro supervisor')+'. Solo el jefe de mantenimiento puede reasignarla.');
    const n={...h,supUid:me.uid,supName:me.name,supPos:me.position||'',supAcepto:true};
    return{patch:{supUid:me.uid,supName:me.name,supPos:me.position||'',supAcepto:true,supAt:Date.now(),status:hpPreStatus(n)},
      audit:hpAu(h.supUid?'ACEPTA':'ASUME',(h.supUid?'Aceptó la responsabilidad de la hoja':'Asumió la hoja desde la bandeja general')+' · '+me.name)};
  }));
}
// Asume (o acepta) la hoja y la programa en UN solo paso: la firma del supervisor autoriza el inicio y la hoja pasa a EN EJECUCIÓN
async function hpAsumirProg(id,d,sigData){
  return hpRun(hpTx(id,h=>{
    if(!isSup())throw hpErr('Solo un supervisor o el jefe de mantenimiento puede asumir una hoja.');
    if(h.status!=='PENDIENTE_ASIGNACION')throw hpErr('La hoja ya no está pendiente de asignación (estado actual: '+(HP_ST[h.status]||{}).l+').');
    if(h.supUid&&h.supUid!==me.uid&&!hpJefe())throw hpErr('Esta hoja ya está asignada a '+(h.supName||'otro supervisor')+'. Solo el jefe de mantenimiento puede reasignarla.');
    const seen=new Set(),tecs=(d.tecs||[]).filter(t=>t&&t.uid&&!seen.has(t.uid)&&seen.add(t.uid));
    if(!tecs.length)throw hpErr('Designa al menos un técnico responsable.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha||''))throw hpErr('Indica la fecha de ejecución.');
    if(!['DIA','NOCHE'].includes(d.turno))throw hpErr('Indica el turno de ejecución.');
    const now=Date.now(),nw=hpNow(),n={...h,supUid:me.uid,supName:me.name,supPos:me.position||'',supAcepto:true,tecs,fechaProg:d.fecha,turno:d.turno};
    const e=hpStartErrors(n);if(e.length)throw hpErr(e[0]);
    const fid=id+'__ini_sup__'+now;
    return{patch:{supUid:me.uid,supName:me.name,supPos:me.position||'',supAcepto:true,supAt:now,tecs,fechaProg:d.fecha,turno:d.turno,obsSup:String(d.obs||'').trim(),
        'firmas.ini_sup':{uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),at:now,fid},inicioReal:{at:now,fecha:nw.fecha,hora:nw.hora},status:'EN_EJECUCION'},
      audit:hpAu('ASUME_PROGRAMA',(h.supUid?'Aceptó':'Asumió')+' la hoja, programó '+hpDT(d.fecha)+' · turno '+d.turno+' · técnico(s): '+tecs.map(t=>t.name).join(', ')+' y firmó la autorización: la hoja pasa a EN EJECUCIÓN · '+me.name,{firma:'ini_sup'}),
      extra:[{col:'hp_firmas',data:clean({id:fid,hojaId:h.id,num:h.num,key:'ini_sup',uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),ts:now,data:sigData})}]};
  }));
}
// Hojas antiguas que ya tienen la autorización del supervisor pero seguían esperando al técnico: se inician sin más firmas
async function hpIniciar(id){
  return hpRun(hpTx(id,h=>{
    if(!(hpSupAct(h)||hpIsTec(h)))throw hpErr('Solo el supervisor o el técnico asignado pueden iniciar la hoja.');
    if(!['ASIGNADA','PENDIENTE_INICIO'].includes(h.status))throw hpErr('La hoja no está lista para iniciar.');
    if(!(h.firmas||{}).ini_sup)throw hpErr('Falta la firma de autorización del supervisor.');
    const e=hpStartErrors(h);if(e.length)throw hpErr(e[0]);const nw=hpNow();
    return{patch:{status:'EN_EJECUCION',inicioReal:{at:Date.now(),fecha:nw.fecha,hora:nw.hora}},audit:hpAu('INICIA','Inició la ejecución (autorizada por el supervisor) · '+me.name)};
  }));
}
// El supervisor devuelve la hoja a la bandeja general (solo antes de iniciar)
async function hpRelease(id,motivo){
  return hpRun(hpTx(id,h=>{
    if(!(hpJefe()||h.supUid===me.uid))throw hpErr('Solo el supervisor responsable o el jefe pueden devolver la hoja a la bandeja.');
    if(!['PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO'].includes(h.status))throw hpErr('La hoja ya inició; usa el relevo de guardia para cambiar de supervisor.');
    return{patch:{supUid:'',supName:'',supPos:'',supAcepto:false,modo:'BANDEJA','firmas.ini_sup':null,status:'PENDIENTE_ASIGNACION'},audit:hpAu('LIBERA','Devolvió la hoja a la bandeja general'+(motivo?' · '+motivo:''))};
  }));
}
// El jefe asigna (o reasigna) el supervisor responsable
async function hpAssignSup(id,supUid){
  const s=techList().find(u=>u.uid===supUid);
  return hpRun(hpTx(id,h=>{
    if(!hpJefe())throw hpErr('Solo el jefe de mantenimiento asigna supervisores.');
    if(!s||!(s.role==='supervisor'||s.role==='admin'))throw hpErr('Elige un supervisor de la lista.');
    if(!['PENDIENTE_ASIGNACION','PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO'].includes(h.status))throw hpErr('La hoja ya inició; el cambio de supervisor se hace con un relevo de guardia.');
    return{patch:{supUid:s.uid,supName:s.name,supPos:s.position||'',supAcepto:false,modo:'SUP','firmas.ini_sup':null,status:'PENDIENTE_ASIGNACION'},audit:hpAu('ASIGNA_SUP','Asignó la hoja al supervisor '+s.name+(h.supName&&h.supUid!==s.uid?' (antes: '+h.supName+')':''))};
  }));
}
// Técnicos, fecha y turno de ejecución (el supervisor puede actualizarlos cuando sea necesario)
async function hpSaveProg(id,d){
  return hpRun(hpTx(id,h=>{
    if(!hpSupAct(h))throw hpErr('Solo el supervisor responsable o el jefe pueden programar la hoja.');
    if(!['PENDIENTE_PROGRAMACION','ASIGNADA','PENDIENTE_INICIO','EN_EJECUCION'].includes(h.status))throw hpErr('La hoja no admite cambios de programación en su estado actual.');
    const seen=new Set(),tecs=(d.tecs||[]).filter(t=>t&&t.uid&&!seen.has(t.uid)&&seen.add(t.uid));
    if(!tecs.length)throw hpErr('Designa al menos un técnico responsable.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha||''))throw hpErr('Indica la fecha de ejecución.');
    if(!['DIA','NOCHE'].includes(d.turno))throw hpErr('Indica el turno de ejecución.');
    const n={...h,tecs,fechaProg:d.fecha,turno:d.turno},patch={tecs,fechaProg:d.fecha,turno:d.turno,obsSup:String(d.obs||'').trim()};
    const ft=(h.firmas||{}).ini_tec;
    if(ft&&!tecs.some(t=>t.uid===ft.uid))patch['firmas.ini_tec']=null; // el técnico que firmó ya no está asignado: debe firmar el nuevo
    if(h.status!=='EN_EJECUCION')patch.status=hpPreStatus({...n,firmas:{...(h.firmas||{}),ini_tec:patch['firmas.ini_tec']===null?null:(h.firmas||{}).ini_tec}});
    const was=(h.tecs||[]).map(t=>t.name).join(', ');
    return{patch,audit:hpAu('PROGRAMA','Programó: '+hpDT(d.fecha)+' · turno '+d.turno+' · técnico(s): '+tecs.map(t=>t.name).join(', ')+(was&&was!==tecs.map(t=>t.name).join(', ')?' (antes: '+was+')':''))};
  }));
}
// Firma: guarda la imagen en hp_firmas (inmutable) y el dato en la hoja, dentro de la misma transacción
async function hpSign(id,key,sigData,x){
  x=x||{};
  const r=await hpSignTx(id,key,sigData,x);
  if(r&&key==='fin_sup')await hpAfterClose(id); // verificar y cerrar es una sola firma
  return r;
}
async function hpSignTx(id,key,sigData,x){
  return hpRun(hpTx(id,h=>{
    const f=h.firmas||{},now=Date.now(),me_={uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),at:now};
    const need=(ok,m)=>{if(!ok)throw hpErr(m)};
    let patch={},st=h.status,det='';
    if(key==='ini_tec'){
      need(hpIsTec(h),'Solo el técnico asignado puede firmar la recepción y conformidad.');need(['ASIGNADA','PENDIENTE_INICIO'].includes(h.status),'La hoja no está lista para iniciar (estado: '+(HP_ST[h.status]||{}).l+').');
      const e=hpStartErrors(h);need(!e.length,e[0]);need(!f.ini_tec,'La firma del técnico ya fue registrada.');
      det='Firmó recepción y conformidad para ejecutar el trabajo';
    }else if(key==='ini_sup'){
      need(hpSupAct(h),'Solo el supervisor responsable (o el jefe) puede firmar la autorización de inicio.');need(['ASIGNADA','PENDIENTE_INICIO'].includes(h.status),'La hoja no está lista para iniciar (estado: '+(HP_ST[h.status]||{}).l+').');
      const e=hpStartErrors(h);need(!e.length,e[0]);need(!f.ini_sup,'La autorización del supervisor ya fue registrada.');
      det='Firmó la autorización e inicio de la actividad';
    }else if(key==='fin_tec'){
      need(hpIsTec(h),'Solo el técnico asignado puede registrar la culminación.');need(h.status==='EN_EJECUCION','La hoja no está en ejecución.');
      const e=hpActErrors(h);need(!e.length,e[0]);need(!f.fin_tec,'La firma de cierre del técnico ya fue registrada.');
      const c=x.cierre||{};need(c.fecha&&c.hora,'Indica la fecha y la hora de cierre.');
      const ini=String(h.fecha||'')+'T'+String(h.hora||'00:00'),fin=c.fecha+'T'+c.hora;
      need(!h.fecha||fin>=ini,'La fecha y hora de cierre no pueden ser anteriores a las de la parada ('+hpDT(ini)+').');
      if(c.horom!==''&&c.horom!=null&&h.horom!==''&&h.horom!=null)need(Number(c.horom)>=Number(h.horom),'El horómetro final debe ser mayor o igual al inicial ('+h.horom+').');
      patch.cierre={fecha:c.fecha,hora:c.hora,horom:c.horom===''?'':Number(c.horom),tecObs:String(c.obs||'').trim(),an:hpAnClean(h,c.an),uid:me.uid,name:me.name,at:now};
      st='PENDIENTE_VERIFICACION';det='Registró la culminación de los trabajos y firmó el cierre';
    }else if(key==='fin_sup'){
      need(hpSupAct(h),'Solo el supervisor responsable (o el jefe) puede firmar la verificación.');need(h.status==='PENDIENTE_VERIFICACION','La hoja no está pendiente de verificación.');
      need(x.verifOk,'Confirma que verificaste las actividades y revisaste las evidencias fotográficas.');need(!f.fin_sup,'La firma de verificación ya fue registrada.');
      patch.verif={obs:String(x.obs||'').trim(),an:hpAnClean(h,x.an||hpAnalisis(h)),uid:me.uid,name:me.name,at:now};patch.cerradaAt=now;patch.cerradaPor=me.name;st='CERRADA';det='Verificó las actividades y evidencias, firmó y cerró la hoja';
    }else throw hpErr('Firma no válida.');
    const fid=id+'__'+key+'__'+now;
    patch['firmas.'+key]={...me_,fid};
    if(['ini_tec','ini_sup'].includes(key)){
      const go=key==='ini_sup'||!!f.ini_sup; // basta la autorización del supervisor
      st=go?'EN_EJECUCION':'PENDIENTE_INICIO';if(go){patch.inicioReal={at:now,fecha:hpNow().fecha,hora:hpNow().hora};det+=' · la hoja pasa a EN EJECUCIÓN'}
    }
    patch.status=st;
    return{patch,audit:hpAu('FIRMA_'+key.toUpperCase(),det+' · '+me.name,{firma:key}),
      extra:[{col:'hp_firmas',data:clean({id:fid,hojaId:h.id,num:h.num,key,uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),ts:now,data:sigData})}]};
  }));
}
// El supervisor devuelve la hoja a ejecución si falta algo en la verificación
// El jefe marca como revisado el aviso de actividades sin completar (queda su comentario)
async function hpJefeRev(id,obs){
  return hpRun(hpTx(id,h=>{
    if(!hpJefe())throw hpErr('Solo el jefe de mantenimiento o el planner revisan este aviso.');
    return{patch:{jefeRev:{by:me.name,uid:me.uid,at:Date.now(),obs:String(obs||'').trim().slice(0,500)}},audit:hpAu('REVISA_INCOMP','Revisó las actividades sin completar'+(obs?' · '+String(obs).trim().slice(0,200):'')+' · '+me.name)};
  }));
}
async function hpReturn(id,motivo){
  return hpRun(hpTx(id,h=>{
    if(!hpSupAct(h)||h.status!=='PENDIENTE_VERIFICACION')throw hpErr('Solo el supervisor responsable puede devolver una hoja pendiente de verificación.');
    if(!String(motivo||'').trim())throw hpErr('Escribe el motivo de la devolución.');
    return{patch:{status:'EN_EJECUCION','firmas.fin_tec':null,devuelta:{motivo:String(motivo).trim(),by:me.name,at:Date.now()}},audit:hpAu('DEVUELVE','Devolvió la hoja a ejecución: '+motivo)};
  }));
}
async function hpCerrar(id){
  const r=await hpRun(hpTx(id,h=>{
    if(!hpSupAct(h))throw hpErr('Solo el supervisor responsable o el jefe pueden cerrar la hoja.');
    if(h.status!=='FINALIZADA')throw hpErr('Solo se cierra una hoja FINALIZADA (verificada y con ambas firmas de cierre).');
    const f=h.firmas||{};if(!f.fin_tec||!f.fin_sup)throw hpErr('Faltan firmas de cierre.');
    return{patch:{status:'CERRADA',cerradaAt:Date.now(),cerradaPor:me.name},audit:hpAu('CIERRA','Cerró la hoja de parada')};
  }));
  if(r)await hpAfterClose(id);
  return r;
}
// la hoja cerrada cierra el backlog o el preventivo de origen y genera su reporte
async function hpAfterClose(id){
  try{await bkOnHojaCerrada(id);await pmOnHojaCerrada(id)}catch(e){console.error(e);note('La hoja se cerró, pero no se pudo cerrar el backlog o preventivo vinculado: '+((e&&e.message)||e))}
}
// Eliminar una hoja de parada (solo el planner): borra la hoja con sus fotos, firmas y auditoría. No se puede deshacer.
async function hpDelete(id){
  const h=hpById(id);if(!h)throw hpErr('La hoja no existe.');
  if(!hpCanDelete(h))throw hpErr('Solo el planner o el jefe de mantenimiento pueden eliminar hojas de parada.');
  if(hpOnline()){
    const refs=[];
    for(const c of ['hp_fotos','hp_firmas','hp_audit']){const sn=await db.collection(c).where('hojaId','==',id).get();sn.forEach(d=>refs.push(d.ref))}
    refs.push(hpRef(id)); // la hoja al final: si algo falla a medias, la hoja sigue existiendo y se puede reintentar
    try{for(let i=0;i<refs.length;i+=400){const b=db.batch();refs.slice(i,i+400).forEach(r=>b.delete(r));await b.commit()}}
    catch(e){if(e&&e.code==='permission-denied')throw hpErr('Las reglas de Firestore no permiten eliminar hojas. El planner debe publicar las reglas actualizadas (firestore.rules).');throw e}
  }else{
    hojas=hojas.filter(x=>x.id!==id);hpLsSet('hp_hojas',hojas);
    ['hp_fotos','hp_firmas','hp_audit'].forEach(k=>hpLsSet(k,hpLsGet(k).filter(x=>x.hojaId!==id)));
    render();
  }
  return true;
}
async function hpAnular(id,motivo){
  return hpRun(hpTx(id,h=>{
    if(!(hpJefe()||(hpMine(h)&&h.status==='BORRADOR')))throw hpErr('Solo el jefe de mantenimiento puede anular una hoja.');
    if(!hpOpenSt(h))throw hpErr('La hoja ya está '+(HP_ST[h.status]||{}).l.toLowerCase()+'.');
    if(!String(motivo||'').trim())throw hpErr('Escribe el motivo de la anulación.');
    return{patch:{status:'ANULADA',anulacion:{motivo:String(motivo).trim(),by:me.name,at:Date.now(),desde:h.status}},audit:hpAu('ANULA','Anuló la hoja (estaba '+(HP_ST[h.status]||{}).l+'): '+motivo)};
  }));
}

/* ---------- Relevo de guardia ---------- */
async function hpRelevoCrear(id,d,photos){
  const rid=uid('r');
  const r=await hpRun(hpTx(id,h=>{
    if(!hpSupAct(h))throw hpErr('Solo el supervisor responsable del turno saliente puede generar el relevo.');
    if(h.status!=='EN_EJECUCION')throw hpErr('Solo se genera relevo en una hoja EN EJECUCIÓN.');
    const open=hpRels(h).find(x=>x.estado==='PENDIENTE');if(open)throw hpErr('Ya existe un relevo pendiente de recepción.');
    const acts=hpActs(h),n=hpRels(h).length+1,now=Date.now();
    const snap=acts.map((a,i)=>({n:i+1,id:a.id,desc:a.desc,estado:a.estado||'PENDIENTE',obs:a.obs||'',just:a.just||'',resp:(a.resp||{}).name||''}));
    const rel={id:rid,n,ts:now,turnoSal:h.turno||'',fechaSal:hpNow().fecha,supSal:{uid:me.uid,name:me.name,pos:me.position||''},tecsSal:(h.tecs||[]).map(t=>({uid:t.uid,name:t.name})),
      snap,condEquipo:String(d.condEquipo||'').trim(),seguridad:String(d.seguridad||'').trim(),obs:String(d.obs||'').trim(),recom:String(d.recom||'').trim(),
      ejec:snap.filter(a=>a.estado==='EJECUTADA').length,parc:snap.filter(a=>a.estado==='PARCIAL'||a.estado==='EN_PROCESO').length,pend:snap.filter(a=>!['EJECUTADA','PARCIAL','EN_PROCESO'].includes(a.estado)).length,
      nFotos:(photos||[]).length,estado:'PENDIENTE',firmaSal:{uid:me.uid,name:me.name,pos:me.position||'',at:now,fid:id+'__rel_'+rid+'_sal__'+now}};
    if(!rel.condEquipo||!rel.seguridad)throw hpErr('Describe las condiciones actuales del equipo y las condiciones de seguridad relevantes.');
    return{patch:{['relevos.'+rid]:rel,status:'EN_RELEVO'},audit:hpAu('RELEVO_GENERA','Generó el relevo N° '+n+' (turno '+(h.turno||'')+' saliente) · '+rel.ejec+' ejecutadas, '+rel.parc+' parciales, '+rel.pend+' pendientes',{relId:rid}),
      extra:[{col:'hp_firmas',data:clean({id:rel.firmaSal.fid,hojaId:h.id,num:h.num,key:'rel_'+rid+'_sal',uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),ts:now,data:d.sig})}]};
  }));
  if(r&&photos&&photos.length)await hpWritePhotos(id,photos.map(p=>({...p,tipo:'RELEVO',relId:rid,actId:'',actN:0})));
  return r?rid:null;
}
async function hpRelevoRecibir(id,relId,d){
  return hpRun(hpTx(id,h=>{
    const rel=((h.relevos)||{})[relId];
    if(!rel||rel.estado!=='PENDIENTE')throw hpErr('Este relevo ya fue recibido o no existe.');
    if(h.status!=='EN_RELEVO')throw hpErr('La hoja no está en relevo de guardia.');
    if(!isSup())throw hpErr('Solo un supervisor (o el jefe) puede recibir el relevo.');
    if(rel.supSal.uid===me.uid)throw hpErr('El relevo debe recibirlo un supervisor distinto del que lo entrega.');
    const seen=new Set(),tecs=(d.tecs||[]).filter(t=>t&&t.uid&&!seen.has(t.uid)&&seen.add(t.uid));
    if(!tecs.length)throw hpErr('Designa al menos un técnico para el nuevo turno.');
    if(!['DIA','NOCHE'].includes(d.turno))throw hpErr('Indica el turno entrante.');
    const now=Date.now(),fid=id+'__rel_'+relId+'_ent__'+now;
    return{patch:{['relevos.'+relId+'.estado']:'RECIBIDO',['relevos.'+relId+'.supEnt']:{uid:me.uid,name:me.name,pos:me.position||''},['relevos.'+relId+'.firmaEnt']:{uid:me.uid,name:me.name,pos:me.position||'',at:now,fid},
        ['relevos.'+relId+'.turnoEnt']:d.turno,['relevos.'+relId+'.tecsEnt']:tecs.map(t=>({uid:t.uid,name:t.name})),['relevos.'+relId+'.obsEnt']:String(d.obs||'').trim(),['relevos.'+relId+'.recibidoAt']:now,
        supUid:me.uid,supName:me.name,supPos:me.position||'',supAcepto:true,tecs,turno:d.turno,fechaProg:hpNow().fecha,status:'EN_EJECUCION'},
      audit:hpAu('RELEVO_RECIBE','Recibió el relevo N° '+rel.n+' de '+rel.supSal.name+' · nuevo turno '+d.turno+' · técnico(s): '+tecs.map(t=>t.name).join(', '),{relId}),
      extra:[{col:'hp_firmas',data:clean({id:fid,hojaId:h.id,num:h.num,key:'rel_'+relId+'_ent',uid:me.uid,name:me.name,pos:me.position||'',role:hpRole(),ts:now,data:d.sig})}]};
  }));
}

/* ---------- Actividades (se escriben por actividad: dos personas pueden registrar actividades distintas a la vez) ---------- */
function hpActNorm(h,a){
  const e=[],st=a.estado||'PENDIENTE';
  if(!String(a.desc||'').trim())e.push('Escribe la descripción del trabajo.');
  if(a.ini&&a.fin&&a.fin<a.ini)e.push('La fecha y hora de término no pueden ser anteriores a las de inicio.');
  if(st==='EJECUTADA'&&(!a.ini||!a.fin))e.push('Una actividad ejecutada necesita fecha y hora de inicio y de término.');
  if((st==='EN_PROCESO'||st==='PARCIAL')&&!a.ini)e.push('Indica la fecha y hora de inicio.');
  if(['NO_EJECUTADA','REPROGRAMADA'].includes(st)&&!String(a.just||'').trim())e.push('Escribe la justificación.');
  if(st==='PARCIAL'&&!String(a.obs||'').trim()&&!String(a.just||'').trim())e.push('Indica en Observaciones qué parte quedó pendiente.');
  return e;
}
async function hpSaveAct(id,a){
  const h=hpById(id);if(!h)return;
  if(!(hpCanWork(h)||(hpMine(h)&&hpPre(h))))return note('No tienes permiso para registrar actividades en esta hoja.');
  if(!hpOpenSt(h))return note('La hoja está '+HP_ST[h.status].l.toLowerCase()+' y ya no admite cambios.');
  if(hpActLocked(h))return note('La hoja ya fue enviada a validación: las actividades no se pueden modificar. Si hay que corregir algo, el supervisor la devuelve a ejecución.');
  const old=(h.acts||{})[a.id],isNew=!old,e=hpActNorm(h,a);if(e.length){note(e[0]);return false}
  const n=a.n||(Math.max(0,...hpActs(h).map(x=>x.n||0))+1);
  const extra=!!a.extra||(isNew&&!hpPre(h)); // añadida durante la ejecución
  const act={...(old||{}),...a,n,extra,estado:a.estado||'PENDIENTE',...(isNew?{addedBy:me.name,addedUid:me.uid,addedAt:Date.now()}:{}),updBy:me.name,updAt:Date.now()};
  const r=await hpRun(hpSave(id,{['acts.'+a.id]:act},isNew?'ACT_NUEVA':'ACT_EDITA',(isNew?'Registró la actividad ':'Actualizó la actividad ')+hpNn(n)+' ('+HP_AE[act.estado].l+'): '+act.desc.slice(0,120)+(extra&&isNew?' · AÑADIDA DURANTE LA EJECUCIÓN':'')));
  return r===null?false:true;
}
async function hpDelAct(id,aid){
  const h=hpById(id),a=h&&(h.acts||{})[aid];if(!a)return;
  if(!(hpPre(h)&&(hpSupAct(h)||hpMine(h))))return note('Solo se pueden quitar actividades programadas antes de iniciar. Si ya no se hará, márcala "No ejecutada" con su justificación.');
  if(hpD.fotos.some(f=>f.actId===aid))return note('La actividad tiene fotografías; no se puede quitar.');
  return hpRun(hpSave(id,{['acts.'+aid]:null},'ACT_QUITA','Quitó la actividad programada: '+a.desc.slice(0,120)));
}

/* ---------- Fotografías: un documento por foto (hojaId + actividad + ANTES/DESPUÉS) ---------- */
function hpCompress(file,max=1280,q=.74){
  return new Promise(res=>{const i=new Image();i.onload=()=>{const k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.width*k));c.height=Math.max(1,Math.round(i.height*k));
    c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(i.src);let o=c.toDataURL('image/jpeg',q),t=q;
    while(o.length>900000&&t>.35){t-=.1;o=c.toDataURL('image/jpeg',t)}res(o)};i.onerror=()=>res(null);i.src=URL.createObjectURL(file)});
}
async function hpPhotoFiles(files){ // convierte archivos a fotos comprimidas, sin límite de cantidad
  const out=[],bad=[];
  for(const f of files){if(!/^image\//.test(f.type)||f.size>40e6){bad.push(f.name);continue}const d=await hpCompress(f);if(d)out.push({data:d,name:String(f.name||'').slice(0,60)});else bad.push(f.name)}
  if(bad.length)note('No se pudieron leer estas imágenes: '+bad.slice(0,5).join(', '));
  return out;
}
async function hpWritePhotos(hid,list,hOv){
  const h=hpById(hid)||hOv;if(!h||!list.length)return;const now=Date.now(),docs=list.map((p,i)=>clean({id:uid('f'),hojaId:hid,num:h.num,actId:p.actId||'',actN:p.actN||0,tipo:p.tipo,relId:p.relId||'',desc:String(p.desc||'').trim(),data:p.data,byUid:me.uid,by:me.name,ts:now+i,orig:p.name||''}));
  if(db&&me.uid!=='local'){for(let i=0;i<docs.length;i+=8){const b=db.batch();docs.slice(i,i+8).forEach(d=>b.set(db.collection('hp_fotos').doc(d.id),d));await b.commit()}}
  else{const a=hpLsGet('hp_fotos');a.push(...docs);try{hpLsSet('hp_fotos',a)}catch(_){}hpWatchLocal()}
  const au=hpAuditDoc(h,'FOTO','Cargó '+docs.length+' foto(s) '+(docs[0].tipo==='RELEVO'?'del relevo':docs[0].tipo+' de la actividad '+hpNn(docs[0].actN)));
  if(hpOnline())db.collection('hp_audit').doc(au.id).set(au).catch(()=>{});else{const a=hpLsGet('hp_audit');a.push(au);hpLsSet('hp_audit',a)}
}
async function hpAddPhotos(hid,actId,tipo,files){
  const h=hpById(hid),a=h&&(h.acts||{})[actId];if(!h||!a)return;
  if(!hpCanEvid(h))return note('No tienes permiso para cargar fotografías en esta hoja o ya está cerrada.');
  const ph=await hpPhotoFiles(files);if(!ph.length)return;
  await hpRun(hpWritePhotos(hid,ph.map(p=>({...p,actId,actN:hpActIdx(h,a),tipo}))));
}
async function hpPhotoDesc(fid,v){
  const f=hpD.fotos.find(x=>x.id===fid);if(!f)return;v=String(v||'').trim().slice(0,200);f.desc=v;
  if(hpOnline())db.collection('hp_fotos').doc(fid).update({desc:v}).catch(e=>note('No se pudo guardar la descripción: '+e.message));
  else{const a=hpLsGet('hp_fotos'),i=a.findIndex(x=>x.id===fid);if(i>=0){a[i].desc=v;hpLsSet('hp_fotos',a)}}
}
async function hpPhotoDel(fid){
  const f=hpD.fotos.find(x=>x.id===fid),h=f&&hpById(f.hojaId);if(!f||!h)return;
  if(!hpOpenSt(h)||!(f.byUid===me.uid||hpSupAct(h)))return note('Solo quien cargó la foto, el supervisor responsable o el jefe pueden quitarla (y solo mientras la hoja esté abierta).');
  const au=hpAuditDoc(h,'FOTO_QUITA','Quitó una foto '+f.tipo+(f.actN?' de la actividad '+hpNn(f.actN):'')+' cargada por '+f.by);
  if(hpOnline()){const b=db.batch();b.delete(db.collection('hp_fotos').doc(fid));b.set(db.collection('hp_audit').doc(au.id),au);await hpRun(b.commit())}
  else{hpLsSet('hp_fotos',hpLsGet('hp_fotos').filter(x=>x.id!==fid));const a=hpLsGet('hp_audit');a.push(au);hpLsSet('hp_audit',a);hpWatchLocal()}
}

/* ---------- Datos de la hoja abierta: fotos, firmas y auditoría (se leen solo de esa hoja) ---------- */
function hpWatch(id){
  if(hpW&&hpW.id===id)return;hpUnwatch();hpD={id,fotos:[],firmas:[],audit:[]};hpW={id,un:[]};
  if(hpOnline()){
    [['hp_fotos','fotos'],['hp_firmas','firmas'],['hp_audit','audit']].forEach(([c,k])=>{
      hpW.un.push(db.collection(c).where('hojaId','==',id).onSnapshot(s=>{if(!hpW||hpW.id!==id)return;hpD[k]=s.docs.map(d=>d.data());hpD[k].sort((a,b)=>(a.ts||0)-(b.ts||0));hpRefreshOpen()},e=>console.warn(c,e&&e.code)))});
  }else hpWatchLocal();
}
function hpWatchLocal(){if(!hpW)return;const id=hpW.id;hpD={id,fotos:hpLsGet('hp_fotos').filter(x=>x.hojaId===id),firmas:hpLsGet('hp_firmas').filter(x=>x.hojaId===id),audit:hpLsGet('hp_audit').filter(x=>x.hojaId===id)};['fotos','firmas','audit'].forEach(k=>hpD[k].sort((a,b)=>(a.ts||0)-(b.ts||0)));hpRefreshOpen()}
function hpUnwatch(){if(hpW)hpW.un.forEach(u=>{try{u()}catch(_){}});hpW=null;hpD={id:'',fotos:[],firmas:[],audit:[]}}
// lectura puntual (para el PDF de cualquier hoja, aunque no esté abierta)
async function hpLoadAll(id){
  if(hpOnline()){const g=async c=>(await db.collection(c).where('hojaId','==',id).get()).docs.map(d=>d.data());
    const [fotos,firmas,audit]=await Promise.all([g('hp_fotos'),g('hp_firmas'),g('hp_audit')]);[fotos,firmas,audit].forEach(a=>a.sort((x,y)=>(x.ts||0)-(y.ts||0)));return{fotos,firmas,audit}}
  const f=k=>hpLsGet(k).filter(x=>x.hojaId===id).sort((a,b)=>(a.ts||0)-(b.ts||0));return{fotos:f('hp_fotos'),firmas:f('hp_firmas'),audit:f('hp_audit')};
}
// imagen de una firma de la hoja (por su fid)
const hpSigImg=(firmas,meta)=>{const f=meta&&firmas.find(x=>x.id===meta.fid);return f?f.data:''};

/* ---------- Bandejas, avisos y notificaciones ---------- */
// Pendientes de acción de la persona conectada (de aquí salen la bandeja, el aviso emergente y los contadores)
function hpTodo(){
  if(!me||!loadedCols.has('hp_hojas'))return[];const L=[],add=(h,k,t,cta)=>L.push({h,k,t,cta,key:h.id+'|'+k});
  hojas.forEach(h=>{
    // alerta al jefe de mantenimiento: hoja cerrada con actividades sin completar (ver los motivos)
    if(hpJefe()&&h.status==='CERRADA'&&!h.jefeRev&&hpIncomp(h).length)add(h,'incomp',hpIncomp(h).length+' actividad(es) sin completar en '+(h.equipoCod||'')+': revisa por qué no se cumplieron','Ver motivos');
    if(!hpOpenSt(h))return;const f=h.firmas||{};
    if(isSup()){
      if(h.status==='PENDIENTE_ASIGNACION'&&h.supUid===me.uid)add(h,'acepta','Te asignaron esta hoja: acéptala y prográmala (técnico, fecha y turno)','Aceptar y programar');
      else if(h.status==='PENDIENTE_ASIGNACION'&&!h.supUid)add(h,'bandeja',hpJefe()?'Sin supervisor: asigna uno o publícala':'En la bandeja general: puedes asumirla','Ver');
      if(hpIsSup(h)&&h.status==='PENDIENTE_PROGRAMACION')add(h,'prog','Designa técnicos, fecha y turno','Programar');
      if(hpIsSup(h)&&['ASIGNADA','PENDIENTE_INICIO'].includes(h.status))add(h,'ini_sup',f.ini_sup?'Autorizada: inicia la ejecución':'Firma la autorización de inicio',f.ini_sup?'Iniciar':'Firmar');
      if(h.status==='EN_RELEVO'&&hpRels(h).some(r=>r.estado==='PENDIENTE'&&r.supSal.uid!==me.uid))add(h,'relevo','Relevo de guardia pendiente de recepción','Recibir');
      if(hpIsSup(h)&&h.status==='PENDIENTE_VERIFICACION')add(h,'verif','Verifica las actividades y firma: la hoja se cierra con esa firma','Verificar y cerrar');
      if(hpIsSup(h)&&h.status==='FINALIZADA')add(h,'cierra','Finalizada: ciérrala','Cerrar');
    }
    if(hpIsTec(h)){
      if(h.status==='EN_EJECUCION')add(h,'ejec','En ejecución: registra actividades y fotos','Registrar');
    }
    if(h.status==='BORRADOR'&&hpMine(h))add(h,'borrador','Borrador sin aperturar','Completar');
  });
  return L;
}
function hpBadge(){
  const n=hpTodo().filter(x=>!['ejec','borrador'].includes(x.k)).length;
  const t=$('t-hp');if(t)t.innerHTML='<span class="ic">🛑'+(n?`<span class="bdg" style="border-width:1px;background:#d97706;color:#fff;border-color:#d97706;position:absolute;top:-6px;left:60%;font-size:10px;padding:0 5px;line-height:15px">${n}</span>`:'')+'</span><span class="lbl"><span class="m-hide">Hojas de parada</span><span class="m-only">Paradas</span></span>';
  return n;
}
function hpNotify(){
  if(!me||me.uid==='local'||!loadedCols.has('hp_hojas'))return;
  const keys=hpTodo().filter(x=>!['ejec','borrador'].includes(x.k)).map(x=>x.key),sk='hpSeen_'+me.uid;let seen=null;
  try{seen=JSON.parse(localStorage.getItem(sk)||'null')}catch(_){}
  if(Array.isArray(seen)){const nw=keys.filter(k=>!seen.includes(k));
    if(nw.length){const x=hpTodo().find(y=>y.key===nw[0]);toast(nw.length===1?'🛑 '+x.h.num+': '+x.t:'🛑 Tienes '+nw.length+' pendientes nuevos en Hojas de parada.')}}
  try{localStorage.setItem(sk,JSON.stringify(keys))}catch(_){}
}

/* ---------- Destinatarios autorizados para el envío (los define la empresa; no hay ninguno por defecto) ---------- */
const hpDest=()=>{const d=hpCfg.find(x=>x.id==='destinatarios');return (d&&d.list)||[]};
async function hpSaveDest(list){
  if(!(hpJefe()))return note('Solo el jefe de mantenimiento o el planner configuran los destinatarios.');
  const o=clean({id:'destinatarios',list,updatedBy:me.name,updatedAt:Date.now()});
  if(hpOnline())return hpRun(db.collection('hp_config').doc('destinatarios').set(o));
  const a=hpLsGet('hp_config').filter(x=>x.id!=='destinatarios');a.push(o);hpLsSet('hp_config',a);hpCfg=a;render();
}
async function hpRegEnvio(id,e){
  const h=hpById(id);if(!h)return;const rec={id:uid('e'),ts:Date.now(),by:me.name,byUid:me.uid,...e};
  return hpRun(hpSave(id,{envios:hpUnion(rec)},'ENVIO','Documento '+(e.via==='correo'?'preparado/enviado por correo':e.via==='compartir'?'compartido':'descargado')+(e.dest&&e.dest.length?' · '+e.dest.map(d=>d.email||d.name).join(', '):'')));
}
