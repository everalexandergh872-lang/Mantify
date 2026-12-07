/* =====================================================================
   SGIF-FOR-MTTO-03 · PEDIDO DE MATERIALES / REPUESTOS Y/O SERVICIOS
   Se genera desde los materiales del punto 17 del reporte de mantenimiento.
   Firmas visibles: Solicitante y Logística. V°B° Gerencia y V°B° Administración
   quedan ocultos por ahora (se activarán cuando se defina el flujo).
   Se carga DESPUÉS de f40.js (usa su logo y sus helpers).
   ===================================================================== */
const P03={cod:'SGIF-FOR-MTTO-03',vig:'27/03/2025',ver:'0',tit:'SISTEMA DE GESTIÓN INVERSIONES FELÍCITA - PEDIDO DE MATERIALES / REPUESTOS Y/ O SERVICIOS'};
const pedItems=s=>(s.mats||[]).filter(x=>x&&x.m);
async function pedPdf(s){
  const logo=await f40Logo(),K=pdfKit();if(!K)return null;
  const {lab,val,doc,M,CW,S,W}=K,p=s.ped||{},pr=Number(p.prio)||0;
  const y0=K.y(),h=K.row([{v:'',w:.24},{v:P03.tit,w:.52,b:true,al:'center',sz:9.2},{v:'',w:.24}],17);
  if(logo)K.fit(logo,M+2,y0+1.5,CW*.24-4,h-3);
  const xr=M+CW*.76,wr=CW*.24;doc.setDrawColor(110,120,135);doc.setLineWidth(.2);
  [[P03.cod,0,8],['VIGENTE DESDE: '+P03.vig,0,6.6],['Versión: '+P03.ver,0,6.6]].forEach(([tx,b,fz],i)=>{const yy=y0+i*h/3;doc.rect(xr,yy,wr,h/3);doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(fz*Math.max(S,.85));doc.setTextColor(20,24,33);doc.text(K.t(tx),xr+wr/2,yy+h/6+1.1,{align:'center'})});
  K.gap(2);
  const e=(typeof fleet!=='undefined'&&fleet.find(x=>x.id===s.fleetId))||{};
  const fecha=fmtD((s.fs||s.fp||'').slice(0,10)||today());
  K.row([lab('Proyecto:',.14),val(s.frente||'',.36),lab('Fecha de requerimiento:',.2),val(fecha,.3)],6);
  K.row([lab('Requerido por:',.14),val(s.resp||'',.36),lab('Área solicitante:',.2),val(p.area||'',.3)],6);
  K.row([lab('Uso específico:',.14),val((s.cod||e.code||'')+(s.flota?' / '+s.flota:'')+((e.brand||e.model)?' · '+((e.brand||'')+' '+(e.model||'')).trim():''),.36),lab('Centro de costos:',.2),val(s.cod||e.code||p.cc||'',.3)],6);
  const cells=[lab('Prioridad:',.12)];
  PED_PRIO.forEach((o,i)=>{cells.push({v:o[0],w:.13,al:'center',sz:6.6},{v:i===pr?'X':'',w:.04,fill:o[1],b:true,al:'center',sz:8.5})});
  cells.push({v:'N° REQ.:',w:.1,lab:true,al:'center',fc:[200,0,0]},{v:p.num||'',w:.1,al:'center',b:true,fc:[200,0,0],sz:8.5});
  K.row(cells,6);
  K.gap(2);
  const hd=(v,w)=>({v,w,lab:true,al:'center',sz:7});
  K.row([hd('ÍTEM',.06),hd('DESCRIPCIÓN',.34),hd('Nº DE PARTE',.14),hd('MARCA',.12),hd('U/M',.07),hd('CANT.',.07),hd('OBSERVACIONES',.2)],6);
  K.pad(pedItems(s),Math.max(15,pedItems(s).length)).forEach((m,i)=>K.row([val(i+1,.06,'center'),val(m?m.m:'',.34),val(m?m.np:'',.14,'center'),val(m?m.mc:'',.12,'center'),val(m?m.u:'',.07,'center'),val(m?m.c:'',.07,'center'),val(m?m.o:'',.2)],5.2));
  K.gap(4);
  const ej=s.ejec||{};
  K.sigs([{h:'Solicitante',name:ej.name||s.resp||'',date:ej.date||(s.fs||'').slice(0,10),sig:ej.sig||''},{h:'Logística',name:'',date:'',sig:''}]);
  const n=doc.getNumberOfPages();
  for(let q=1;q<=n;q++){doc.setPage(q);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(110,120,135);doc.text(K.t(P03.cod+'  |  '+(p.num||'')+'  |  '+(s.num||'')+'  |  Página '+q+' de '+n),W/2,292,{align:'center'})}
  return {blob:doc.output('blob'),name:String(P03.cod+'_'+(p.num||'PD')+'_'+(s.cod||'')+'.pdf').replace(/[^A-Za-z0-9_.-]/g,'_')};
}
function pedMsg(s){
  const p=s.ped||{},L=pedItems(s);
  return ['*PEDIDO DE MATERIALES / REPUESTOS · '+P03.cod+'*','N° '+(p.num||''),'Reporte: '+(s.num||'')+' · Equipo: '+(s.cod||'')+(s.flota?' ('+s.flota+')':''),'Proyecto: '+(s.frente||''),'Requerido por: '+(s.resp||''),
    'Prioridad: '+(PED_PRIO[Number(p.prio)||0]||PED_PRIO[0])[0],'Ítems: '+L.length+'\n'+L.slice(0,8).map((m,i)=>(i+1)+'. '+m.m+(m.np?' ['+m.np+']':'')+(m.c?' x '+m.c+' '+(m.u||''):'')).join('\n')+(L.length>8?'\n…':'')].join('\n');
}
function pedMark(id){const s=sps.find(x=>x.id===id);if(!s)return;put('stops',{...s,ped:{...(s.ped||{}),st:'ENVIADO',sent:Date.now()}})}
async function pedOpen(id){
  let s=sps.find(x=>x.id===id);if(!s)return;
  if(!pedItems(s).length){note('Este reporte no tiene materiales en el punto 17. Edita el reporte y agrégalos.');return}
  if(!numOf('pd',(s.ped||{}).num)){const n=(await takeNums('pd'))[0];s={...s,ped:{...(s.ped||{}),num:n,prio:(s.ped||{}).prio??PED_PRIO_DEF(s)}};put('stops',s)}
  const P=await pedPdf(s);if(!P)return;
  const url=URL.createObjectURL(P.blob),p=s.ped||{};let mail='';try{mail=localStorage.getItem('pedMail')||''}catch(_){}
  window._ped={id,blob:P.blob,name:P.name,url,text:pedMsg(s),subj:P03.cod+' · '+(p.num||'')+' · '+(s.cod||'')};
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-emerald-400">📦 Pedido de materiales listo</h3><p class="text-xs text-slate-400">${esc(P.name)}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <p class="text-xs mt-2 ${p.st==='ENVIADO'?'text-emerald-400':'text-amber-400'}">${p.st==='ENVIADO'?'✔ Enviado a Logística'+(p.sent?' · '+fmtD(new Date(p.sent).toISOString().slice(0,10)):''):'⏳ Pendiente de enviar a Logística'}</p>
  <p class="text-xs text-slate-400 mt-1">Firmas: Solicitante (firma del técnico del reporte) y Logística.</p>
  <div class="mt-3">${pdfBtns({blob:P.blob,name:P.name,url},{text:window._ped.text,onShare:()=>pedMark(id)})}</div>
  <div class="mt-3 pt-3 border-t border-slate-700 space-y-2"><label class="block text-xs text-slate-400 font-semibold">Correo de Logística<input id="ped-mail" type="email" class="inp mt-1 font-normal" placeholder="logistica@empresa.com" value="${esc(mail)}"></label>
   <button type="button" onclick="pedMail()" class="btn bg-violet-500/20 text-violet-300 w-full">✉️ Enviar por correo</button>
   <button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600 w-full">Cerrar</button></div>`,'30rem');
}
function pedMail(){
  const w=window._ped;if(!w)return;const el=$('ped-mail'),to=(el&&el.value||'').trim();
  if(!to||!/^\S+@\S+\.\S+$/.test(to)){toast('Escribe el correo de Logística');return}
  try{localStorage.setItem('pedMail',to)}catch(_){}
  const a=document.createElement('a');a.href=w.url;a.download=w.name;document.body.appendChild(a);a.click();a.remove();
  window.location.href='mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent(w.subj)+'&body='+encodeURIComponent(w.text+'\n\nAdjunta el PDF descargado: '+w.name);
  pedMark(w.id);toast('PDF descargado: adjúntalo en el correo');
}
