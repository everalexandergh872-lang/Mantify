/* =====================================================================
   VISIBILIDAD DE APARTADOS (la decide el planner / administrador en Admin)
   Muestra u oculta apartados a técnicos, supervisores y jefe de mantenimiento.
   El planner siempre ve todo. Solo controla lo que se ve en pantalla.
   ===================================================================== */
const PERM_SEC=[['fal','⚠️','Fallas recurrentes'],['plan','📅','Planificación'],['ped','📦','Requerimientos'],['pm','🗓️','Preventivos'],['gr','🛢️','Engrase'],['tr','🛞','Neumáticos'],['hr','⏱️','Control de horas'],['est','📋','Estatus de equipos'],['seg','🦺','Seguridad (MSDS y PETS)']];
const PERM_ROL=[['tecnico','Técnico'],['supervisor','Supervisor'],['jefe','Jefe de mantto.']];
// valores iniciales = lo que cada perfil veía antes de existir este panel
const PERM_DEF={fal:{tecnico:false,supervisor:false,jefe:true},
  plan:{tecnico:false,supervisor:true,jefe:true},ped:{tecnico:false,supervisor:true,jefe:true},pm:{tecnico:true,supervisor:true,jefe:true},gr:{tecnico:true,supervisor:true,jefe:true},tr:{tecnico:true,supervisor:true,jefe:true},hr:{tecnico:true,supervisor:true,jefe:true},
  est:{tecnico:true,supervisor:true,jefe:true},seg:{tecnico:true,supervisor:true,jefe:true}};
let permCfg={};
const permGrupo=()=>me.role==='tecnico'?'tecnico':/jefe/.test(String(me.position||'').toLowerCase())?'jefe':'supervisor';
const permVal=(k,g)=>{let v=(permCfg[k]||{})[g];if(typeof v!=='boolean'&&k==='tr')v=(permCfg.gr||{})[g]; // Neumáticos hereda lo que ya tenía Engrase hasta que el planner lo cambie
  return typeof v==='boolean'?v:!!(PERM_DEF[k]||{})[g]};
const permVe=k=>!!me&&(me.role==='admin'||(me.role==='repuestos'?k==='ped':permVal(k,permGrupo())));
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
  if((cur==='plan'||cur==='pm'||cur==='gr'||cur==='tr'||cur==='hr'||cur==='est'||cur==='seg'||cur==='ped')&&!permVe(cur)){tab('dash');return}
  render();
}
function permSet(k,g,on){
  if(!isAdmin())return;
  permCfg={...permCfg,[k]:{...permCfg[k],[g]:!!on}};
  const s=PERM_SEC.find(x=>x[0]===k)[2],r=PERM_ROL.find(x=>x[0]===g)[1],ok=()=>toast((on?'👁️ Visible: ':'🚫 Oculto: ')+s+' · '+r);
  if(!db||me.uid==='local'){try{localStorage.setItem('permisos',JSON.stringify(permCfg))}catch(_){}ok();permApply();return}
  permDoc().set({perm:{[k]:{[g]:!!on}},updatedBy:me.name,updatedAt:Date.now()},{merge:true}).catch(e=>note('No se pudo guardar el permiso: '+e.message));
  ok();
}
function permCard(){
  return `<div class="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2"><div><h3 class="font-bold">🔐 Apartados visibles por perfil</h3><p class="text-xs text-slate-400">Marcado = lo ve. Desmarcado = oculto. Se guarda al instante. El planner siempre ve todo.</p></div>
   <div style="overflow-x:auto"><table class="w-full text-sm" style="border-collapse:collapse"><thead><tr class="text-xs text-slate-400"><th style="text-align:left;padding:.4rem .3rem">Apartado</th>${PERM_ROL.map(r=>`<th style="text-align:center;padding:.4rem .3rem">${r[1]}</th>`).join('')}</tr></thead><tbody>
   ${PERM_SEC.map(([k,ic,l])=>`<tr class="border-t border-slate-700"><td style="padding:.3rem">${ic} ${l}</td>${PERM_ROL.map(([g,r])=>`<td style="text-align:center"><label style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;cursor:pointer"><input type="checkbox" aria-label="${l} visible para ${r}" style="width:20px;height:20px" ${permVal(k,g)?'checked':''} onchange="permSet('${k}','${g}',this.checked)"></label></td>`).join('')}</tr>`).join('')}
   </tbody></table></div>
   <p class="text-[11px] text-slate-500">"Jefe de mantto." son los supervisores cuyo cargo dice "Jefe".</p></div>`;
}
