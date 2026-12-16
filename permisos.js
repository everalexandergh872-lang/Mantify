/* =====================================================================
   VISIBILIDAD DE APARTADOS (la decide el planner / administrador en Admin)
   Muestra u oculta apartados a técnicos, supervisores, jefe de mantenimiento, gerente y responsable de repuestos.
   El planner siempre ve todo. Solo controla lo que se ve en pantalla.
   ===================================================================== */
const PERM_SEC=[['dash','📊','Dashboard'],['back','🔧','Backlogs'],['hp','🛑','Hojas de parada'],['rep','📝','Registro de intervenciones'],['ped','📦','Requerimientos'],['hr','⏱️','Control de horas'],['plan','📅','Planificación'],['pm','🗓️','Preventivos'],['gr','🛢️','Engrase'],['tr','🛞','Neumáticos'],['fal','⚠️','Fallas recurrentes'],['est','📋','Estatus de equipos'],['seg','🦺','Seguridad (MSDS y PETS)']];
const PERM_ROL=[['tecnico','Técnico'],['supervisor','Supervisor'],['jefe','Jefe de mantto.'],['gerente','Gerente'],['repuestos','Resp. de repuestos']];
// valores iniciales = lo que cada perfil veía antes de existir este panel
const PERM_DEF={dash:{tecnico:true,supervisor:true,jefe:true},back:{tecnico:true,supervisor:true,jefe:true},hp:{tecnico:true,supervisor:true,jefe:true},rep:{tecnico:true,supervisor:true,jefe:true},
  fal:{tecnico:false,supervisor:false,jefe:true},
  plan:{tecnico:false,supervisor:true,jefe:true},ped:{tecnico:false,supervisor:true,jefe:true,repuestos:true},pm:{tecnico:true,supervisor:true,jefe:true},gr:{tecnico:true,supervisor:true,jefe:true},tr:{tecnico:true,supervisor:true,jefe:true},hr:{tecnico:true,supervisor:true,jefe:true},
  est:{tecnico:true,supervisor:true,jefe:true},seg:{tecnico:true,supervisor:true,jefe:true}};
PERM_SEC.forEach(([k])=>PERM_DEF[k].gerente=true); // el gerente empieza viendo todos los apartados
let permCfg={};
const permGrupo=()=>/gerente/.test(String(me.position||'').toLowerCase())?'gerente':me.role==='repuestos'?'repuestos':me.role==='tecnico'?'tecnico':/jefe/.test(String(me.position||'').toLowerCase())?'jefe':'supervisor';
// Repuestos: Requerimientos es su apartado fijo
const permFijo=(k,g)=>g==='repuestos'&&k==='ped'?true:null;
const permVal=(k,g)=>{const f=permFijo(k,g);if(f!==null)return f;let v=(permCfg[k]||{})[g];if(typeof v!=='boolean'&&k==='tr'&&g!=='repuestos')v=(permCfg.gr||{})[g]; // Neumáticos hereda lo que ya tenía Engrase hasta que el planner lo cambie
  return typeof v==='boolean'?v:!!(PERM_DEF[k]||{})[g]};
const permVe=k=>!!me&&(me.role==='admin'||permVal(k,permGrupo()));
// Pestaña visible: Backlogs también se abre si solo se permiten las Fallas recurrentes (viven dentro)
const permTab=t=>t==='back'?permVe('back')||permVe('fal'):!PERM_SEC.some(s=>s[0]===t)||permVe(t);
// Primer apartado que puede abrir el perfil ("Equipos" queda siempre para el personal de mantenimiento)
const permInicio=()=>['dash','back','hp','rep','ped','hr','plan','pm','gr','tr','est','seg'].find(permTab)||'fleet';
/* Se guarda en staff/_permisos: las reglas ya publicadas dejan leerlo a todo el personal y escribirlo solo al planner.
   No lleva "uid", así que el directorio del personal lo ignora. */
const permDoc=()=>db.collection('staff').doc('_permisos');
function permListen(){
  permCfg={};
  if(!db||!me||me.uid==='local'){try{permCfg=JSON.parse(localStorage.getItem('permisos')||'{}')||{}}catch(_){permCfg={}}permApply();return}
  unsubs.push(permDoc().onSnapshot(d=>{permCfg=(d.exists&&d.data().perm)||{};permApply()},e=>console.warn('Visibilidad de apartados no disponible:',e&&e.code)));
}
function permApply(){
  if(!me)return;applyRole();
  if(!permTab(cur)){tab(permInicio());return}
  render();
}
function permSet(k,g,on){
  if(!isAdmin()||permFijo(k,g)!==null)return;
  permCfg={...permCfg,[k]:{...permCfg[k],[g]:!!on}};
  const s=PERM_SEC.find(x=>x[0]===k)[2],r=PERM_ROL.find(x=>x[0]===g)[1],ok=()=>toast((on?'👁️ Visible: ':'🚫 Oculto: ')+s+' · '+r);
  if(!db||me.uid==='local'){try{localStorage.setItem('permisos',JSON.stringify(permCfg))}catch(_){}ok();permApply();return}
  permDoc().set({perm:{[k]:{[g]:!!on}},updatedBy:me.name,updatedAt:Date.now()},{merge:true}).catch(e=>note('No se pudo guardar el permiso: '+e.message));
  ok();
}
function permCard(){
  return `<div class="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2"><div><h3 class="font-bold">🔐 Apartados visibles por perfil</h3><p class="text-xs text-slate-400">Marcado = lo ve. Desmarcado = oculto. Se guarda al instante. El planner siempre ve todo.</p></div>
   <div style="overflow-x:auto"><table class="w-full text-sm" style="border-collapse:collapse"><thead><tr class="text-xs text-slate-400"><th style="text-align:left;padding:.4rem .3rem">Apartado</th>${PERM_ROL.map(r=>`<th style="text-align:center;padding:.4rem .3rem">${r[1]}</th>`).join('')}</tr></thead><tbody>
   ${PERM_SEC.map(([k,ic,l])=>`<tr class="border-t border-slate-700"><td style="padding:.3rem">${ic} ${l}</td>${PERM_ROL.map(([g,r])=>`<td style="text-align:center"><label style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;cursor:pointer"><input type="checkbox" aria-label="${l} visible para ${r}" style="width:20px;height:20px" ${permVal(k,g)?'checked':''} ${permFijo(k,g)!==null?'disabled':''} onchange="permSet('${k}','${g}',this.checked)"></label></td>`).join('')}</tr>`).join('')}
   </tbody></table></div>
   <p class="text-[11px] text-slate-500">"Jefe de mantto." son los supervisores cuyo cargo dice "Jefe". "Gerente" son los usuarios cuyo cargo dice "Gerente" (con perfil Planner ven todo). "Resp. de repuestos" siempre ve Requerimientos y puede registrar los suyos; en lo demás solo consulta.</p></div>`;
}
