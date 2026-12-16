/* =====================================================================
   CONTROL DE HORAS (F-MT-12-TM · Control operativo de horas)
   Estructura de la hoja BD_REGISTRO del Excel, pero sobre los equipos que ya
   están cargados en Mantify (la flota es el maestro):
     Fecha · Mes · Semana del mes · Código · Equipo · Modelo ·
     Lectura inicial · Lectura final · Total · Ubicación · Observaciones
   Columnas del MAESTRO que no existen en la flota (H. programadas por día,
   unidad de control HRS/KM y si el equipo participa) se guardan por equipo en
   hr_equipos. Los registros viven en hr_registros (un registro por equipo y día).
   La lectura inicial se toma sola de la última lectura final del equipo.
   Al guardar, el horómetro del equipo en Mantify sube a la lectura final.
   ===================================================================== */
var hrRegs=[],hrCfg=[],hrRulesErr=false;
let hrF={tab:'dia',fecha:'',fl:'',pend:false,d1:'',d2:'',eq:'',mes:'',q:'',lim:150,per:'mes'};
const HR_TABS=[['dia','📅','Registro diario','Diario'],['pan','📈','Panel','Panel'],['bd','🗂️','Registros','Registros'],['mae','🚜','Maestro','Maestro']];
// Los técnicos solo ven el registro diario
const hrSoloDia=()=>!!me&&me.role==='tecnico';
const HR_KM=/camioneta|minib|pickup/i;

/* ---------- Maestro: equipos de Mantify + ajustes por equipo ---------- */
const hrCfgOf=fid=>hrCfg.find(x=>x.id===fid)||{};
const hrUni=e=>hrCfgOf(e.id).unidad||(HR_KM.test(e.category||'')?'KM':'HRS');
const hrHDia=e=>{const v=Number(hrCfgOf(e.id).hdia);return v>0?v:(hrUni(e)==='KM'?100:10)};
const hrOn=e=>hrCfgOf(e.id).activo!==false;
const hrByCode=(a,b)=>String(a.code).localeCompare(String(b.code),'es',{numeric:true});
const hrEqs=()=>fleet.filter(hrOn).sort(hrByCode);
const hrFlotas=()=>[...new Set(fleet.map(f=>String(f.category||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
const hrEqsFl=fl=>hrEqs().filter(e=>!fl||String(e.category||'').trim()===fl);

/* ---------- Cálculos ---------- */
const hrId=(fid,f)=>'HR_'+fid+'_'+f;
const hrSem=f=>Math.min(5,Math.floor((Number(String(f).slice(8,10))-1)/7)+1); // misma fórmula del Excel
const hrNum=v=>v===''||v==null||isNaN(Number(v))?null:Number(v);
const hrFmt=v=>v==null||v===''?'—':Number(v).toLocaleString('es-PE',{maximumFractionDigits:1});
const hrMes=f=>String(f).slice(0,7);
const hrMonthStart=()=>today().slice(0,8)+'01';
function hrPrevFinal(fid,fecha){let b=null;for(const r of hrRegs)if(r.fleetId===fid&&r.fecha<fecha&&r.final!=null&&(!b||r.fecha>b.fecha))b=r;return b?b.final:null}
// lectura inicial = última lectura final registrada; si el equipo aún no tiene registros, la lectura actual de Mantify
function hrIni(e,fecha){const p=hrPrevFinal(e.id,fecha);if(p!=null)return p;const h=Number(e.hours);return h>0?h:null}
const hrReg=(fid,fecha)=>hrRegs.find(r=>r.id===hrId(fid,fecha));
// el registro de ult. HR cargado solo no se edita. Queda libre si no hay dato, o si es una fecha anterior al primer registro del equipo
const hrFijo=(fid,fecha,ini)=>ini!=null&&(!!hrReg(fid,fecha)||hrPrevFinal(fid,fecha)!=null||!hrLastDate(fid));

/* ---------- Guardado (colecciones hr_registros y hr_equipos) ---------- */
function hrWrite(col,obj,arr,setArr){
  obj=clean(obj);if(!safeDoc(obj))return Promise.resolve(note('Dato no válido, no se guardó.'));
  const prev=arr.find(x=>x.id===obj.id);
  if(me&&me.uid!=='local'){obj.updatedBy=me.name;obj.updatedAt=Date.now();if(!prev)obj.createdBy=me.name}
  if(db)return db.collection(col).doc(obj.id).set(obj).catch(e=>{hrRulesErr=hrRulesErr||e.code==='permission-denied';note('No se pudo guardar: '+e.message)});
  const a=arr.slice(),i=a.findIndex(x=>x.id===obj.id);i>=0?a[i]=obj:a.push(obj);setArr(a);lsSet(col,a);render();return Promise.resolve();
}
const hrPut=o=>hrWrite('hr_registros',o,hrRegs,a=>hrRegs=a);
const hrPutCfg=o=>hrWrite('hr_equipos',o,hrCfg,a=>hrCfg=a);
function hrDelDoc(id){
  if(db)return db.collection('hr_registros').doc(id).delete().catch(e=>note('No se pudo eliminar: '+e.message));
  hrRegs=hrRegs.filter(x=>x.id!==id);lsSet('hr_registros',hrRegs);render();return Promise.resolve();
}
function hrRecord(e,fecha,ini,fin,ubic,obs){
  const i=hrNum(ini),f=hrNum(fin);
  return {id:hrId(e.id,fecha),fleetId:e.id,code:e.code,fecha,inicial:i,final:f,total:i!=null&&f!=null?Math.round((f-i)*10)/10:0,unidad:hrUni(e),ubicacion:String(ubic||'').trim(),obs:String(obs||'').trim()};
}
// el horómetro del equipo en Mantify solo sube (las reglas solo permiten actualizar "hours")
function hrSyncHours(list){
  list.forEach(r=>{const e=fleet.find(x=>x.id===r.fleetId);if(e&&r.final!=null&&r.final>(Number(e.hours)||0)&&r.fecha>=hrLastDate(e.id))put('fleet',{...e,hours:r.final})});
}
const hrLastDate=fid=>hrRegs.filter(r=>r.fleetId===fid).reduce((m,r)=>r.fecha>m?r.fecha:m,'');

/* ---------- Pantalla ---------- */
function hrGo(t){if(hrSoloDia())t='dia';hrF.tab=t;hrF.lim=150;renderHr()}
function hrSet(k,v){hrF[k]=v;if(k==='fl')hrF.eq='';hrF.lim=150;renderHr()}
function renderHr(){
  const el=$('v-hr');if(!el||!me)return;
  if(!hrF.fecha)hrF.fecha=today();if(!hrF.mes)hrF.mes=today().slice(0,7);if(!hrF.d1)hrF.d1=hrMonthStart();if(!hrF.d2)hrF.d2=today();
  const a=document.activeElement;
  if(a&&el.contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.dataset.hrg)return; // no pisar lo que se está escribiendo en la grilla del día
  if(hrSoloDia())hrF.tab='dia';
  const bar=hrSoloDia()?'':`<div class="subbar hr-tabs" style="--n:${HR_TABS.length}">${HR_TABS.map(([k,ic,l,sh])=>`<button type="button" onclick="hrGo('${k}')" aria-label="${l}" class="btn ${hrF.tab===k?'bg-amber-500 text-slate-950':'bg-slate-700'} !py-1"><span class="hr-ti">${ic}</span><span class="hr-tl"><span class="hr-lg">${l}</span><span class="hr-sh">${sh}</span></span></button>`).join('')}</div>`;
  const head=`<div class="pghead"><div class="flex items-center gap-3"><span class="pgic">⏱️</span><div><h2 class="text-xl font-bold">Control de horas</h2></div></div></div>`;
  const warn=hrRulesErr?`<div class="fsec" style="border-color:#f59e0b88"><b class="text-amber-400">Falta publicar las reglas de Firestore del control de horas.</b><p class="text-xs text-slate-400 mt-1">El planner debe publicar <span class="mono">firestore.rules</span> (Firebase Console → Firestore → Reglas, o <span class="mono">firebase deploy --only firestore:rules</span>). Hasta entonces no se pueden guardar ni ver registros.</p></div>`:'';
  const v=hrF.tab;
  el.innerHTML=bar+head+warn+(v==='bd'?hrBdView():v==='pan'?hrPanView():v==='res'?hrPanView():v==='mae'?hrMaeView():hrDiaView());
  hrMobile(el);document.body.classList.toggle('hr-day',!!el.querySelector('.hr-savebar'));
}
const hrFlSel=(fn,cur,all='Todas las flotas')=>`<select class="inp" onchange="${fn}(this.value)" aria-label="Flota"><option value="">${all}</option>${hrFlotas().map(f=>`<option value="${esc(f)}" ${f===cur?'selected':''}>${esc(f)}</option>`).join('')}</select>`;

/* ---- Registro diario: una fila por equipo (como se llena el Excel día a día) ---- */
function hrDiaView(){
  const fecha=hrF.fecha,L=hrEqsFl(hrF.fl),done=L.filter(e=>hrReg(e.id,fecha)),rows=L.filter(e=>!hrF.pend||!hrReg(e.id,fecha));
  const tot=L.reduce((t,e)=>{const r=hrReg(e.id,fecha);return t+(r&&r.unidad!=='KM'?r.total:0)},0);
  const kpis=`<div class="kgrid" style="margin-top:.75rem">${kpi('Equipos en control',L.length,hrF.fl||'Toda la flota','#e2e8f0','🚜')}${kpi('Con registro',done.length,fmtD(fecha),'#22c55e','✅')}${kpi('Pendientes',L.length-done.length,'sin lectura del día','#f59e0b','⏳')}${kpi('Horas del día',hrFmt(tot),'equipos con control en HRS','#60a5fa','⏱️')}</div>`;
  const filt=`<div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><div class="hp-f2" style="max-width:46rem;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))"><label class="hp-fl"><span>Fecha</span><input class="inp" type="date" value="${fecha}" max="${today()}" onchange="hrSet('fecha',this.value||today())"></label><label class="hp-fl"><span>Flota</span>${hrFlSel('hrSet.bind(null,\'fl\')',hrF.fl)}</label><label class="hp-fl" style="display:flex;align-items:end;gap:.4rem;padding-bottom:.5rem"><input type="checkbox" ${hrF.pend?'checked':''} onchange="hrSet('pend',this.checked)" style="width:18px;height:18px"> <span style="margin:0">Ver solo pendientes</span></label><button type="button" onclick="hrPlantilla()" class="btn bg-slate-700" style="align-self:end">📥 Descargar Excel</button></div></div>`;
  const body=rows.map((e,i)=>{
    const r=hrReg(e.id,fecha),ini=r?r.inicial:hrIni(e,fecha),u=hrUni(e),lbl=u==='KM'?'km':'h';
    return `<tr data-fid="${esc(e.id)}"><td class="nw"><b class="text-amber-400">${esc(e.code)}</b>${r?' <span class="text-emerald-400" title="Registrado">✔</span>':''}<span class="lsub">${esc(e.category||'')} · ${esc(e.brand||'')} ${esc(e.model||'')}</span></td>
     <td><input class="inp" data-hrg="1" name="ubic" value="${esc(r?r.ubicacion:(e.location||''))}" maxlength="60" style="min-width:8rem"></td>
     <td><input class="inp" ${hrFijo(e.id,fecha,ini)?'readonly tabindex="-1" title="Se carga automáticamente"':'data-hrg="1"'} name="ini" type="number" step="0.1" min="0" inputmode="decimal" value="${ini==null?'':ini}" oninput="hrCalc(this)" style="min-width:6.5rem"></td>
     <td><input class="inp" data-hrg="1" name="fin" type="number" step="0.1" min="0" inputmode="decimal" value="${r&&r.final!=null?r.final:''}" oninput="hrCalc(this)" style="min-width:6.5rem" placeholder="${u}"></td>
     <td class="num"><b class="hr-tot">${r?hrFmt(r.total):'—'}</b> <span class="text-xs text-slate-400">${lbl}</span></td>
     <td><input class="inp" data-hrg="1" name="obs" value="${esc(r?r.obs:'')}" maxlength="200" placeholder="Observaciones" style="min-width:10rem"></td></tr>`}).join('');
  const tbl=rows.length?`<div class="ltw" style="overflow-x:auto"><table class="ltbl"><thead><tr><th>Equipo</th><th>Ubicación</th><th>Registro de ult. HR</th><th>Horómetro actual</th><th>Total</th><th>Observaciones</th></tr></thead><tbody id="hr-grid">${body}</tbody></table></div>
   <p id="hr-err" class="text-xs text-red-400 hidden mt-2"></p>
   <div class="hr-savebar flex justify-between items-center gap-2 flex-wrap mt-3"><p class="text-xs text-slate-400">La lectura inicial se toma de la última lectura final del equipo. Solo se guardan las filas con lectura final.</p><button type="button" onclick="hrSaveDia()" class="btn bg-amber-500 text-slate-950">💾 Guardar registros del día</button></div>`
   :`<p class="text-sm text-slate-500">${L.length?'No hay equipos pendientes: todos tienen lectura de este día. ✅':'No hay equipos en control. Revisa la pestaña Maestro.'}</p>`;
  return kpis+filt+`<div class="dcard" style="margin-top:.75rem">${tbl}</div>`;
}
// Excel con el formato de Plantilla_horometros.xlsx: CÓDIGO · REGISTRO DE ULT. HR · HORÓMETRO ACTUAL (fecha y flota elegidas)
async function hrPlantilla(){
  try{
    await loadXL();
    const fecha=hrF.fecha,wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Hoja1'),thin={style:'thin'};
    ws.columns=[{width:15.90625},{width:37.81640625},{width:24.26953125}];
    const filas=[['CÓDIGO','REGISTRO DE ULT. HR','HORÓMETRO ACTUAL'],...hrEqsFl(hrF.fl).map(e=>{const r=hrReg(e.id,fecha);return [e.code,r?r.inicial:hrIni(e,fecha),r?r.final:null]})];
    while(filas.length<70)filas.push([null,null,null]); // la plantilla trae la cuadrícula hasta la fila 70
    filas.forEach((f,i)=>f.forEach((v,j)=>{
      const c=ws.getCell(i+1,j+1);c.value=v==null?null:v;c.font={name:'Calibri',size:11};c.border={top:thin,left:thin,bottom:thin,right:thin};
      if(!i){c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF9DC3E6'}};c.alignment={horizontal:'center',vertical:'middle',wrapText:true}}
    }));
    ws.getRow(1).height=25;
    const fl=hrF.fl?'_'+hrF.fl.replace(/\s+/g,'_'):'';
    fileOut(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'horometros_'+fecha+fl+'.xlsx','📊 Excel de horómetros listo');
  }catch(e){note('No se pudo generar el Excel: '+e.message)}
}
function hrCalc(inp){
  const tr=inp.closest('tr'),i=hrNum(tr.querySelector('[name=ini]').value),f=hrNum(tr.querySelector('[name=fin]').value),t=tr.querySelector('.hr-tot');
  t.textContent=i!=null&&f!=null?hrFmt(Math.round((f-i)*10)/10):'—';t.style.color=i!=null&&f!=null&&f<i?'#f87171':'';
}
function hrSaveDia(){
  const fecha=hrF.fecha,er=$('hr-err'),out=[],bad=[];
  document.querySelectorAll('#hr-grid tr').forEach(tr=>{
    const e=fleet.find(x=>x.id===tr.dataset.fid),v=n=>tr.querySelector('[name='+n+']').value;
    if(!e||v('fin')==='')return;
    const i=hrNum(v('ini')),f=hrNum(v('fin'));
    if(f==null||f<0||(i!=null&&i<0)){bad.push(e.code+': lectura no válida');return}
    if(i!=null&&f<i){bad.push(e.code+': la lectura final ('+f+') es menor a la inicial ('+i+')');return}
    out.push(hrRecord(e,fecha,v('ini'),v('fin'),v('ubic'),v('obs')));
  });
  const show=m=>{er.textContent=m;er.classList.remove('hidden');er.scrollIntoView({block:'center'})};
  if(bad.length)return show('Corrige antes de guardar → '+bad.join(' · '));
  if(!out.length)return show('Escribe al menos una lectura final.');
  Promise.all(out.map(hrPut)).then(()=>{hrSyncHours(out);toast('✅ '+out.length+' registro(s) guardado(s)')});
}

/* ---- Registros (BD_REGISTRO) ---- */
function hrBdList(){
  const q=nk(hrF.q);
  return hrRegs.filter(r=>r.fecha>=hrF.d1&&r.fecha<=hrF.d2&&(!hrF.eq||r.fleetId===hrF.eq)&&(!hrF.fl||String((fleet.find(f=>f.id===r.fleetId)||{}).category||'').trim()===hrF.fl)
    &&(!q||nk([r.code,r.ubicacion,r.obs,(fleet.find(f=>f.id===r.fleetId)||{}).model].join(' ')).includes(q)))
    .sort((a,b)=>b.fecha.localeCompare(a.fecha)||String(a.code).localeCompare(String(b.code),'es',{numeric:true}));
}
function hrBdView(){
  const L=hrBdList(),eqs=hrEqsFl(hrF.fl),sup=isSup();
  const filt=`<div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><div class="flex justify-between items-center gap-2 flex-wrap" style="margin-bottom:.6rem"><p class="font-semibold text-sm">🔎 Filtros</p><div class="flex gap-2 flex-wrap"><button type="button" onclick="hrForm()" class="btn bg-amber-500 text-slate-950 !py-1">＋ Registrar horas</button><button type="button" onclick="hrExport()" class="btn bg-slate-700 !py-1">📊 Exportar a Excel</button></div></div>
   <div class="hp-f2" style="grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))"><label class="hp-fl"><span>Desde</span><input class="inp" type="date" value="${hrF.d1}" onchange="hrSet('d1',this.value)"></label><label class="hp-fl"><span>Hasta</span><input class="inp" type="date" value="${hrF.d2}" onchange="hrSet('d2',this.value)"></label><label class="hp-fl"><span>Flota</span>${hrFlSel('hrSet.bind(null,\'fl\')',hrF.fl)}</label><label class="hp-fl"><span>Equipo</span><select class="inp" onchange="hrSet('eq',this.value)"><option value="">Todos los equipos</option>${eqs.map(e=>`<option value="${esc(e.id)}" ${e.id===hrF.eq?'selected':''}>${esc(e.code)}</option>`).join('')}</select></label><label class="hp-fl"><span>Buscar</span><input class="inp" placeholder="Código, ubicación, obs." value="${esc(hrF.q)}" oninput="hrF.q=this.value;clearTimeout(window._hrq);window._hrq=setTimeout(()=>{hrF.lim=150;hrBdRes()},200)"></label></div></div>`;
  return filt+`<div id="hr-res" class="mt-3">${hrBdTable(L,sup)}</div>`;
}
function hrBdRes(){const r=$('hr-res');if(r){r.innerHTML=hrBdTable(hrBdList(),isSup());hrMobile(r)}}
function hrBdTable(L,sup){
  if(!L.length)return `<div class="dcard"><p class="text-sm text-slate-500">Sin registros con estos filtros.</p></div>`;
  const hs=L.filter(r=>r.unidad!=='KM').reduce((t,r)=>t+(Number(r.total)||0),0),km=L.filter(r=>r.unidad==='KM').reduce((t,r)=>t+(Number(r.total)||0),0);
  const rows=L.slice(0,hrF.lim).map(r=>{const e=fleet.find(f=>f.id===r.fleetId)||{},lbl=r.unidad==='KM'?'km':'h';
    return `<tr><td class="nw">${fmtD(r.fecha)}</td><td class="nw">${esc(monL(hrMes(r.fecha)))}</td><td class="num">${hrSem(r.fecha)}</td><td class="nw"><b class="text-amber-400">${esc(r.code||e.code||'')}</b><span class="lsub">${esc(e.category||'')}</span></td><td>${esc(e.model||'')}</td><td class="num">${hrFmt(r.inicial)}</td><td class="num">${hrFmt(r.final)}</td><td class="num"><b>${hrFmt(r.total)}</b> <span class="text-xs text-slate-400">${lbl}</span></td><td>${esc(r.ubicacion||'')}</td><td class="text-xs">${esc(r.obs||'')}</td><td class="nw"><button type="button" class="lnk" onclick="hrForm('${r.id}')" title="Editar">✏️</button>${sup?` <button type="button" class="lnk" onclick="hrDel('${r.id}')" title="Eliminar">🗑</button>`:''}</td></tr>`}).join('');
  return `<div class="dcard"><p class="text-xs text-slate-400 mb-2">${L.length} registro(s) · <b>${hrFmt(hs)}</b> h${km?` · <b>${hrFmt(km)}</b> km`:''}</p><div class="ltw" style="overflow-x:auto"><table class="ltbl"><thead><tr><th>Fecha</th><th>Mes</th><th>Sem.</th><th>Equipo</th><th>Modelo</th><th>Reg. ult. HR</th><th>Horóm. actual</th><th>Total</th><th>Ubicación</th><th>Observaciones</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${L.length>hrF.lim?`<div class="flex justify-center mt-3"><button type="button" class="btn bg-slate-700" onclick="hrF.lim+=150;hrBdRes()">Ver más (${L.length-hrF.lim} restantes)</button></div>`:''}</div>`;
}
function hrDel(id){const r=hrRegs.find(x=>x.id===id);if(!r||!isSup())return;ask('¿Eliminar el registro de '+r.code+' del '+fmtD(r.fecha)+'?',()=>hrDelDoc(id).then(()=>toast('Registro eliminado')))}
function hrForm(id){
  const old=id?hrRegs.find(x=>x.id===id):null;if(id&&!old)return;
  const e0=old?fleet.find(f=>f.id===old.fleetId):null,fl0=e0?String(e0.category||'').trim():(hrF.fl||''),fecha=old?old.fecha:today();
  show(`<div class="flex justify-between items-start"><div><h3 class="font-bold text-lg">${old?'Editar registro de horas':'Registrar horas'}</h3><p class="text-xs text-slate-400">F-MT-12-TM · un registro por equipo y día</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <form onsubmit="hrFormSave(event,'${id||''}')" class="space-y-3 mt-3">
   <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Fecha *<input class="inp mt-1 font-normal" type="date" name="fecha" required max="${today()}" value="${fecha}" onchange="hrFormIni()" ${old?'readonly':''}></label>
    <label class="block text-xs text-slate-400 font-semibold">Flota<select class="inp mt-1 font-normal" name="fl" onchange="hrFormFl(this.value)" ${old?'disabled':''}><option value="">Seleccionar flota…</option>${hrFlotas().map(f=>`<option value="${esc(f)}" ${f===fl0?'selected':''}>${esc(f)}</option>`).join('')}</select></label></div>
   <label class="block text-xs text-slate-400 font-semibold">Equipo *<select class="inp mt-1 font-normal" name="fid" required onchange="hrFormIni()" ${old?'disabled':''}></select></label>
   <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Registro de ult. HR<input class="inp mt-1 font-normal" type="number" step="0.1" min="0" name="ini" ${old&&old.inicial!=null?'readonly':''} value="${old&&old.inicial!=null?old.inicial:''}" oninput="hrFormCalc()"></label>
    <label class="block text-xs text-slate-400 font-semibold">Horómetro actual *<input class="inp mt-1 font-normal" type="number" step="0.1" min="0" name="fin" required value="${old&&old.final!=null?old.final:''}" oninput="hrFormCalc()"></label></div>
   <p class="text-sm">Total: <b id="hrf-tot">—</b></p>
   <label class="block text-xs text-slate-400 font-semibold">Ubicación<input class="inp mt-1 font-normal" name="ubic" maxlength="60" value="${esc(old?old.ubicacion:'')}"></label>
   <label class="block text-xs text-slate-400 font-semibold">Observaciones<textarea class="inp mt-1 font-normal" name="obs" rows="2" maxlength="300">${esc(old?old.obs:'')}</textarea></label>
   <p id="hrf-err" class="text-xs text-red-400 hidden"></p>
   <div class="flex justify-end gap-2 pt-2"><button type="button" onclick="hide()" class="btn bg-slate-700">Cancelar</button><button type="submit" class="btn bg-amber-500 text-slate-950">💾 Guardar</button></div></form>`,'32rem');
  hrFormFl(fl0,old?old.fleetId:'',!!old);hrFormCalc();
}
function hrFormFl(fl,sel,keep){
  const s=document.querySelector('#modal [name=fid]');if(!s)return;
  const L=hrEqsFl(fl);if(sel&&!L.some(e=>e.id===sel)){const x=fleet.find(f=>f.id===sel);if(x)L.unshift(x)}
  s.innerHTML=`<option value="">${fl?'Seleccionar equipo…':'Primero elige la flota'}</option>`+L.map(e=>`<option value="${esc(e.id)}" ${e.id===sel?'selected':''}>${esc(e.code)} · ${esc(((e.brand||'')+' '+(e.model||'')).trim())}</option>`).join('');
  if(!keep)hrFormIni();
}
function hrFormIni(){ // al elegir equipo o fecha: lectura inicial y ubicación por defecto
  const m=$('modal'),fid=m.querySelector('[name=fid]').value,fecha=m.querySelector('[name=fecha]').value,e=fleet.find(f=>f.id===fid);
  if(!e||!fecha)return;
  const ex=hrReg(fid,fecha),ini=ex?ex.inicial:hrIni(e,fecha);
  const c=m.querySelector('[name=ini]');c.value=ini==null?'':ini;c.readOnly=hrFijo(fid,fecha,ini);
  const u=m.querySelector('[name=ubic]');if(!u.value)u.value=e.location||'';
  const f=m.querySelector('[name=fin]');if(ex&&f.value==='')f.value=ex.final==null?'':ex.final;
  hrFormCalc();
}
function hrFormCalc(){
  const m=$('modal'),i=hrNum(m.querySelector('[name=ini]').value),f=hrNum(m.querySelector('[name=fin]').value),t=$('hrf-tot');if(!t)return;
  const e=fleet.find(x=>x.id===m.querySelector('[name=fid]').value),u=e&&hrUni(e)==='KM'?'km':'h';
  t.textContent=i!=null&&f!=null?hrFmt(Math.round((f-i)*10)/10)+' '+u:'—';t.style.color=i!=null&&f!=null&&f<i?'#f87171':'';
}
function hrFormSave(ev,id){
  ev.preventDefault();const F=ev.target,f=Object.fromEntries(new FormData(F)),er=$('hrf-err'),old=id?hrRegs.find(x=>x.id===id):null;
  const fid=old?old.fleetId:f.fid,e=fleet.find(x=>x.id===fid),fecha=old?old.fecha:f.fecha;
  const bad=m=>{er.textContent=m;er.classList.remove('hidden')};
  if(!e)return bad('Elige el equipo.');
  const i=hrNum(f.ini),fin=hrNum(f.fin);
  if(fin==null||fin<0)return bad('Escribe una lectura final válida.');
  if(i!=null&&fin<i)return bad('La lectura final ('+fin+') es menor a la inicial ('+i+').');
  const rec=hrRecord(e,fecha,f.ini,f.fin,f.ubic,f.obs),go=()=>hrPut(rec).then(()=>{hrSyncHours([rec]);hide();toast('✅ Registro guardado')});
  if(!old&&hrReg(e.id,fecha))ask('Ya existe un registro de '+e.code+' del '+fmtD(fecha)+'. ¿Reemplazarlo?',go,'Reemplazar','bg-amber-500 text-slate-950');else go();
}
function hrExport(){
  const L=hrBdList().slice().reverse(),rows=[['Fecha','Mes','Semana del mes','Código equipo','Equipo','Modelo','Lectura inicial','Lectura final','Total','Unidad','Ubicación','Observaciones']];
  L.forEach(r=>{const e=fleet.find(f=>f.id===r.fleetId)||{};rows.push([r.fecha,hrMes(r.fecha)+'-01',hrSem(r.fecha),r.code||e.code||'',e.category||'',e.model||'',r.inicial==null?'':r.inicial,r.final==null?'':r.final,r.total,r.unidad==='KM'?'KM':'HRS',r.ubicacion||'',r.obs||''])});
  fileOut(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'}),'control_horas_'+today()+'.csv','📊 Archivo listo (abre con Excel)');
}

/* ---- Resumen mensual por equipo y semana ---- */



// Móvil: cada fila de tabla pasa a tarjeta; las celdas toman su rótulo del encabezado (CSS en styles.css, ≤639 px)
function hrMobile(el){
  el.querySelectorAll('table.ltbl').forEach(t=>{
    const hs=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim());
    if(hs.includes('S1')){t.classList.add('hr-scroll');return}
    if(t.querySelector('tbody#hr-grid'))t.classList.add('hr-gridt');
    t.classList.add('hr-cards');
    t.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{if(hs[i]&&!td.dataset.label)td.dataset.label=hs[i]}));
  });
}

/* ---- Panel: top 10 equipos, estatus por familia y horas por equipo ---- */
function hrSvgSerie(items,col){ // columnas por día o mes + línea de promedio
  const W=640,H=230,pl=34,pr=8,pt=14,pb=34,n=items.length,mx=Math.max(1,...items.map(x=>x.v)),gw=(W-pl-pr)/n,Y=v=>pt+(1-v/mx)*(H-pt-pb);
  const prom=items.reduce((t,x)=>t+x.v,0)/n,every=n>16?Math.ceil(n/12):1,lab=n<=12;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${[0,.5,1].map(f=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(mx*f)}" y2="${Y(mx*f)}" class="gl"/><text x="${pl-5}" y="${Y(mx*f)+3}" class="ax" text-anchor="end">${hrFmt(Math.round(mx*f))}</text>`).join('')}
   ${items.map((x,i)=>`<rect x="${pl+gw*i+gw*.15}" y="${Y(x.v)}" width="${gw*.7}" height="${Math.max(0,H-pb-Y(x.v))}" rx="2" fill="${col}"><title>${esc(x.t)}: ${hrFmt(x.v)} h</title></rect>${lab&&x.v?`<text x="${pl+gw*i+gw/2}" y="${Y(x.v)-4}" class="ax" text-anchor="middle">${hrFmt(x.v)}</text>`:''}${i%every===0?`<text x="${pl+gw*i+gw/2}" y="${H-pb+14}" class="ax" text-anchor="middle">${esc(x.l)}</text>`:''}`).join('')}
   <line x1="${pl}" x2="${W-pr}" y1="${Y(prom)}" y2="${Y(prom)}" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="5 4"/><text x="${W-pr}" y="${Y(prom)-4}" class="ax" text-anchor="end" style="fill:#f59e0b">prom. ${hrFmt(Math.round(prom*10)/10)} h</text></svg>`;
}
function hrPanView(){
  const mes=hrF.mes,per=hrF.per||'mes',anio=mes.slice(0,4);
  const inP=r=>per==='todo'||(per==='anio'?String(r.fecha).slice(0,4)===anio:hrMes(r.fecha)===mes);
  const pl=per==='todo'?'todo el historial':per==='anio'?'año '+anio:monL(mes);
  const regs=hrRegs.filter(inP);
  const L=hrEqsFl(hrF.fl).map(e=>{
    const rs=regs.filter(r=>r.fleetId===e.id),tot=Math.round(rs.reduce((t,r)=>t+(Number(r.total)||0),0)*10)/10,dias=rs.length,prog=hrHDia(e)*dias,sem=[0,0,0,0,0];
    if(per==='mes')rs.forEach(r=>{sem[hrSem(r.fecha)-1]+=Number(r.total)||0});
    return {e,tot,dias,prog,sem,uso:prog?Math.round(tot/prog*1000)/10:null,u:hrUni(e),fam:String(e.category||'').trim()||'Sin familia'};
  });
  const act=L.filter(x=>x.dias),hrsL=act.filter(x=>x.u!=='KM');
  const top=[...hrsL].sort((a,b)=>b.tot-a.tot).slice(0,10);
  const fams={};
  L.forEach(x=>{const f=fams[x.fam]||(fams[x.fam]={fam:x.fam,n:0,con:0,conH:0,tot:0,dias:0,prog:0,km:0,nkm:0});f.n++;if(x.dias)f.con++;if(x.u==='KM'){f.km+=x.tot;f.nkm++}else{f.tot+=x.tot;f.dias+=x.dias;f.prog+=x.prog;if(x.dias)f.conH++}});
  const FL=Object.values(fams).filter(f=>f.con).map(f=>({...f,tot:Math.round(f.tot*10)/10,prom:f.conH?Math.round(f.tot/f.conH*10)/10:0,uso:f.prog?Math.round(f.tot/f.prog*1000)/10:null})).sort((a,b)=>b.tot-a.tot);
  const cu=v=>v==null?'#94a3b8':v>=80?'#34d399':v>=50?'#fbbf24':'#f87171';
  const hs=hrsL.reduce((t,x)=>t+x.tot,0),km=act.filter(x=>x.u==='KM').reduce((t,x)=>t+x.tot,0);
  const usoL=hrsL.filter(x=>x.uso!=null),usoP=usoL.length?Math.round(usoL.reduce((t,x)=>t+x.uso,0)/usoL.length*10)/10:null;
  const kpis=`<div class="kgrid" style="margin-top:.75rem">${kpi('Horas trabajadas',hrFmt(hs),'equipos en HRS · '+pl,'#60a5fa','⏱️')}${km?kpi('Kilómetros',hrFmt(km),'equipos en KM','#a78bfa','🛣️'):''}${kpi('Equipos con registro',act.length,'de '+L.length+' en control','#22c55e','✅')}${kpi('Utilización promedio',usoP==null?'—':usoP+' %','horas reales / programadas','#f59e0b','📈')}</div>`;
  const filt=`<div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><div class="hp-f2" style="max-width:46rem"><label class="hp-fl"><span>Periodo</span><select class="inp" onchange="hrSet('per',this.value)"><option value="mes" ${per==='mes'?'selected':''}>Un mes</option><option value="anio" ${per==='anio'?'selected':''}>Año completo</option><option value="todo" ${per==='todo'?'selected':''}>Todo el historial</option></select></label>${per==='todo'?'':`<label class="hp-fl"><span>${per==='anio'?'Año (del mes elegido)':'Mes'}</span><input class="inp" type="month" value="${mes}" max="${today().slice(0,7)}" onchange="hrSet('mes',this.value||today().slice(0,7))"></label>`}<label class="hp-fl"><span>Familia</span>${hrFlSel('hrSet.bind(null,\'fl\')',hrF.fl,'Todas las familias')}</label></div></div>`;
  if(!act.length)return kpis+filt+`<div class="dcard" style="margin-top:.75rem"><p class="text-sm text-slate-500">Sin registros en ${esc(pl)}.</p></div>`;
  // evolución en el tiempo (solo equipos en HRS)
  const ids=new Set(hrsL.map(x=>x.e.id)),hRegs=regs.filter(r=>ids.has(r.fleetId));
  let serie=[];
  if(per==='mes'){const [y,m]=mes.split('-').map(Number),nd=new Date(y,m,0).getDate();for(let d=1;d<=nd;d++){const f=mes+'-'+String(d).padStart(2,'0');serie.push({l:String(d),t:fmtD(f),v:Math.round(hRegs.filter(r=>r.fecha===f).reduce((t,r)=>t+(Number(r.total)||0),0)*10)/10})}}
  else{let ms=[];if(per==='anio')for(let i=1;i<=12;i++)ms.push(anio+'-'+String(i).padStart(2,'0'));else{const all=[...new Set(hRegs.map(r=>hrMes(r.fecha)))].sort();ms=all.slice(-24)}
    serie=ms.map(m=>({l:monL(m),t:monL(m),v:Math.round(hRegs.filter(r=>hrMes(r.fecha)===m).reduce((t,r)=>t+(Number(r.total)||0),0)*10)/10}))}
  const medal=i=>i<3?['🥇','🥈','🥉'][i]+' ':(i+1)+'. ';
  const topH=top.length?hbars(top.map((x,i)=>({l:medal(i)+x.e.code,v:x.tot})),'#60a5fa',' h'):'<p class="text-sm text-slate-500">Sin equipos en HRS.</p>';
  const pal=['#60a5fa','#34d399','#f59e0b','#a78bfa','#f87171','#22d3ee','#fb923c','#e879f9','#a3e635','#94a3b8'];
  const fh=FL.filter(f=>f.tot>0),dn=fh.length?svgDonut(fh.slice(0,9).map((f,i)=>({l:f.fam,v:Math.round(f.tot),c:pal[i]})).concat(fh.length>9?[{l:'Otras',v:Math.round(fh.slice(9).reduce((t,f)=>t+f.tot,0)),c:pal[9]}]:[]),hrFmt(hs),'horas'):'<p class="text-sm text-slate-500">Sin horas.</p>';
  const bk=[['< 50 %',usoL.filter(x=>x.uso<50).length,'#f87171'],['50 – 80 %',usoL.filter(x=>x.uso>=50&&x.uso<80).length,'#fbbf24'],['≥ 80 %',usoL.filter(x=>x.uso>=80).length,'#34d399']].map(([l,v,c])=>({l,v,c}));
  const semT=[0,0,0,0,0];hrsL.forEach(x=>x.sem.forEach((v,i)=>semT[i]+=v));
  const semC=per==='mes'?svgCols(semT.map((v,i)=>({l:'S'+(i+1),v:Math.round(v*10)/10,c:'#60a5fa'}))):'';
  const famTbl=`<div class="ltw" style="overflow-x:auto"><table class="ltbl"><thead><tr><th>Familia</th><th>Equipos</th><th>Con registro</th><th>Horas</th><th>Prom. por equipo</th><th>Programadas</th><th>Utilización</th></tr></thead><tbody>${FL.map(f=>`<tr><td class="nw"><b class="text-amber-400">${esc(f.fam)}</b>${f.nkm?`<span class="lsub">${hrFmt(f.km)} km en ${f.nkm} equipo(s)</span>`:''}</td><td class="num">${f.n}</td><td class="num">${f.con}</td><td class="num"><b>${hrFmt(f.tot)}</b></td><td class="num">${hrFmt(f.prom)}</td><td class="num">${hrFmt(f.prog)}</td><td class="num"><b style="color:${cu(f.uso)}">${f.uso==null?'—':f.uso+' %'}</b></td></tr>`).join('')}</tbody></table></div>`;
  const all=[...L].sort((a,b)=>b.tot-a.tot||hrByCode(a.e,b.e)),wk=per==='mes';
  const eqTbl=`<div class="ltw" style="overflow-x:auto"><table class="ltbl"><thead><tr><th>#</th><th>Equipo</th><th>Familia</th><th>Unid.</th>${wk?[1,2,3,4,5].map(i=>`<th>Sem ${i}</th>`).join(''):''}<th>Total</th><th>Días</th><th>Programadas</th><th>Utilización</th></tr></thead><tbody>${all.map((x,i)=>`<tr${x.dias?'':' style="opacity:.55"'}><td class="num">${i+1}</td><td class="nw"><b class="text-amber-400">${esc(x.e.code)}</b><span class="lsub">${esc(x.e.model||'')}</span></td><td>${esc(x.fam)}</td><td>${x.u}</td>${wk?x.sem.map(v=>`<td class="num">${v?hrFmt(Math.round(v*10)/10):'·'}</td>`).join(''):''}<td class="num"><b>${x.dias?hrFmt(x.tot):'—'}</b></td><td class="num">${x.dias||'·'}</td><td class="num">${x.dias?hrFmt(x.prog):'—'}</td><td class="num"><b style="color:${cu(x.uso)}">${x.uso==null?'—':x.uso+' %'}</b></td></tr>`).join('')}</tbody></table></div>`;
  return kpis+filt+`<div class="dcard" style="margin-top:.75rem"><p class="font-semibold mb-2">📊 Horas trabajadas ${per==='mes'?'por día':'por mes'} · ${esc(pl)}</p>${hrSvgSerie(serie,'#60a5fa')}</div>
   <div class="dgrid2" style="margin-top:.75rem"><div class="dcard"><p class="font-semibold mb-2">🏆 Top 10 equipos con más horas</p>${topH}</div>
   <div class="dcard"><p class="font-semibold mb-2">Horas por familia</p>${dn}</div></div>
   <div class="dgrid2" style="margin-top:.75rem"><div class="dcard"><p class="font-semibold mb-2">Equipos por nivel de utilización</p><p class="text-xs text-slate-400 mb-2">Horas reales / horas programadas por día.</p>${svgCols(bk)}</div>
   ${semC?`<div class="dcard"><p class="font-semibold mb-2">Horas por semana del mes</p><p class="text-xs text-slate-400 mb-2">S1 = días 1-7 · S2 = 8-14 · S3 = 15-21 · S4 = 22-28 · S5 = 29 en adelante.</p>${semC}</div>`:''}</div>
   <div class="dcard" style="margin-top:.75rem"><p class="font-semibold mb-2">Estatus de horas por familia</p><p class="text-xs text-slate-400 mb-2">Utilización = horas / (H. programadas por día × días registrados). Verde ≥ 80 %, ámbar ≥ 50 %, rojo &lt; 50 %.</p>${famTbl}</div>
   <div class="dcard" style="margin-top:.75rem"><p class="font-semibold mb-2">Horas trabajadas por equipo (${all.length})</p><p class="text-xs text-slate-400 mb-2">Los equipos sin registro en el periodo aparecen atenuados al final.</p>${eqTbl}</div>`;
}

/* ---- Maestro: equipos de Mantify con sus ajustes de control de horas ---- */
function hrMaeView(){
  const sup=isSup(),q=nk(hrF.q),L=fleet.filter(e=>(!hrF.fl||String(e.category||'').trim()===hrF.fl)&&(!q||nk([e.code,e.category,e.brand,e.model,e.location].join(' ')).includes(q))).sort(hrByCode);
  const on=fleet.filter(hrOn).length;
  const filt=`<div class="bg-slate-800 border border-slate-700 rounded-xl p-3 mt-3"><div class="hp-f2" style="max-width:34rem"><label class="hp-fl"><span>Flota</span>${hrFlSel('hrSet.bind(null,\'fl\')',hrF.fl)}</label><label class="hp-fl"><span>Buscar</span><input class="inp" placeholder="Código, marca, modelo…" value="${esc(hrF.q)}" oninput="hrF.q=this.value;clearTimeout(window._hrq);window._hrq=setTimeout(renderHr,250)"></label></div><p class="text-xs text-slate-400 mt-2">El maestro son los equipos de Mantify (Equipos). Aquí solo defines si cada equipo entra al control de horas, su unidad (HRS o KM) y las horas programadas por día.${sup?'':' Solo el supervisor o el planner pueden modificarlos.'}</p></div>`;
  const dis=sup?'':'disabled';
  const rows=L.map(e=>{const c=hrCfgOf(e.id),u=hrUni(e);
    return `<tr><td class="nw"><b class="text-amber-400">${esc(e.code)}</b><span class="lsub">${esc(e.category||'')}</span></td><td>${esc(e.brand||'')}</td><td>${esc(e.model||'')}</td><td>${esc(e.location||e.project||'')}</td>
     <td><select class="inp" ${dis} style="min-width:6.5rem;width:100%" onchange="hrCfgSet('${esc(e.id)}','unidad',this.value)"><option ${u==='HRS'?'selected':''}>HRS</option><option ${u==='KM'?'selected':''}>KM</option></select></td>
     <td><input class="inp" type="number" min="0" step="0.5" ${dis} value="${hrHDia(e)}" onchange="hrCfgSet('${esc(e.id)}','hdia',this.value)" style="min-width:5rem"></td>
     <td class="num">${hrFmt(e.hours)}</td>
     <td style="text-align:center">${isAdmin()?`<button type="button" onclick="delFleet('${esc(e.id)}')" class="btn bg-red-500/20 text-red-300 !py-1" aria-label="Eliminar equipo ${esc(e.code)}">🗑 Eliminar</button>`:'<span class="text-slate-500">—</span>'}</td></tr>`}).join('');
  return filt+`<div class="dcard" style="margin-top:.75rem"><p class="text-xs text-slate-400 mb-2">${on} de ${fleet.length} equipos en control de horas</p><div class="ltw" style="overflow-x:auto"><table class="ltbl"><thead><tr><th>Equipo</th><th>Marca</th><th>Modelo</th><th>Proyecto / ubicación</th><th>Unidad</th><th>H. prog. por día</th><th>Lectura actual</th><th>Eliminar</th></tr></thead><tbody>${rows||'<tr><td colspan="8" class="text-sm text-slate-500">Sin equipos.</td></tr>'}</tbody></table></div></div>`;
}
function hrCfgSet(fid,k,v){
  if(!isSup())return;
  const c={...hrCfgOf(fid),id:fid,fleetId:fid};
  if(k==='hdia')c.hdia=Math.max(0,Number(v)||0);else if(k==='activo')c.activo=!!v;else c.unidad=v==='KM'?'KM':'HRS';
  hrPutCfg(c);
}
