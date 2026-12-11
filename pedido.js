/* =====================================================================
   SGIF-FOR-MTTO-03 · PEDIDO DE MATERIALES / REPUESTOS Y/O SERVICIOS (dentro del backlog)
   Flujo: Borrador → Enviado al supervisor → Atendido.
   Firmas: SOLICITADO POR y VB JEFE / SUPERVISOR DE MANTENIMIENTO (el pedido NO va a logística).
   V°B° Gerencia y V°B° Administración quedan ocultos hasta definir su flujo.
   El pedido REEMPLAZA a la antigua «Solicitud de partes». Se carga después de f40.js.
   ===================================================================== */
const P03={cod:'SGIF-FOR-MTTO-03',vig:'27/03/2025',ver:'0',tit:'SISTEMA DE GESTIÓN INVERSIONES FELÍCITA - PEDIDO DE MATERIALES / REPUESTOS Y/ O SERVICIOS'};
const PED_PRIO=[['1 día',[226,75,74]],['De 2 a 5 días',[239,159,39]],['De 5 a 10 días',[242,217,78]],['De 10 a 20 días',[99,153,34]]];
const PED_ST={BORRADOR:{l:'Borrador',c:'#94a3b8'},ENVIADO:{l:'Enviado al supervisor',c:'#f59e0b'},ATENDIDO:{l:'Atendido',c:'#10b981'}};
const PED_PRIO_DEF=b=>Math.max(0,PR_K.indexOf(b&&b.criticality));
// las reglas de la base no permiten modificar un backlog ya cerrado (COMPLETADO) ni anulado, salvo el planner
const pedCanWrite=b=>isAdmin()||(b.status!=='COMPLETADO'&&b.status!=='ANULADO');
// quien da el V°B° al pedido: Jefe / Supervisor de Mantenimiento (o el planner)
const esLogistica=()=>!!me&&(isAdmin()||me.role==='supervisor'||esJefe());
// ítems del pedido (convierte la antigua «solicitud de partes» si hace falta)
const pedItemsOf=b=>{const it=b&&b.ped&&Array.isArray(b.ped.items)?b.ped.items:(b&&b.parts||[]).map(x=>({m:x.d||'',np:x.np||'',mc:'',u:x.med||'',c:x.cant??'',o:'',f:''}));return it.filter(x=>x&&(x.m||x.np))};
// Catálogo: lo ya pedido o usado antes (descripción → N° de parte, marca, U/M) para autocompletar
function pedCat(){const m=new Map();const add=x=>{const k=nk(x.m);if(k)m.set(k,{m:x.m,np:x.np||'',mc:x.mc||'',u:x.u||''})};
  sps.forEach(s=>(s.mats||[]).forEach(add));backlogs.forEach(b=>pedItemsOf(b).forEach(add));return m}

/* ---------- PDF ---------- */
async function pedPdf(b){
  const logo=await f40Logo(),K=pdfKit();if(!K)return null;
  const {lab,val,doc,M,CW,S,W}=K,p=b.ped||{},pr=Number(p.prio)||0,e=eqOf(b.fleetId)||{},items=pedItemsOf(b),rc=p.rcv||{},el=b.elab||{};
  const y0=K.y(),h=K.row([{v:'',w:.24},{v:P03.tit,w:.52,b:true,al:'center',sz:9.2},{v:'',w:.24}],17);
  if(logo)K.fit(logo,M+2,y0+1.5,CW*.24-4,h-3);
  const xr=M+CW*.76,wr=CW*.24;doc.setDrawColor(110,120,135);doc.setLineWidth(.2);
  [[P03.cod,0,8],['VIGENTE DESDE: '+P03.vig,0,6.6],['Versión: '+P03.ver,0,6.6]].forEach(([tx,bd,fz],i)=>{const yy=y0+i*h/3;doc.rect(xr,yy,wr,h/3);doc.setFont('helvetica',bd?'bold':'normal');doc.setFontSize(fz*Math.max(S,.85));doc.setTextColor(20,24,33);doc.text(K.t(tx),xr+wr/2,yy+h/6+1.1,{align:'center'})});
  K.gap(2);
  const uso=(e.code||'')+(e.category?' / '+e.category:'')+((e.brand||e.model)?' · '+((e.brand||'')+' '+(e.model||'')).trim():'');
  K.row([lab('Proyecto:',.14),val(b.proyecto||'',.36),lab('Fecha de requerimiento:',.2),val(fmtD(p.date||today()),.3)],6);
  K.row([lab('Requerido por:',.14),val(el.name||b.detectedBy||'',.36),lab('Área solicitante:',.2),val(p.area||'',.3)],6);
  K.row([lab('Uso específico:',.14),val(uso,.36),lab('Centro de costos:',.2),val(e.code||'',.3)],6);
  const cells=[lab('Prioridad:',.12)];
  PED_PRIO.forEach((o,i)=>cells.push({v:o[0],w:.13,al:'center',sz:6.6},{v:i===pr?'X':'',w:.04,fill:o[1],b:true,al:'center',sz:8.5}));
  cells.push({v:'N° REQ.:',w:.1,lab:true,al:'center',fc:[200,0,0]},{v:p.num||'',w:.1,al:'center',b:true,fc:[200,0,0],sz:8.5});
  K.row(cells,6);K.gap(2);
  const hd=(v,w)=>({v,w,lab:true,al:'center',sz:7});
  K.row([hd('ÍTEM',.06),hd('DESCRIPCIÓN',.34),hd('Nº DE PARTE',.14),hd('MARCA',.12),hd('U/M',.07),hd('CANT.',.07),hd('OBSERVACIONES',.2)],6);
  K.pad(items,Math.max(20,items.length)).forEach((m,i)=>K.row([val(i+1,.06,'center'),val(m?m.m:'',.34),val(m?m.np:'',.14,'center'),val(m?m.mc:'',.12,'center'),val(m?m.u:'',.07,'center'),val(m?m.c:'',.07,'center'),val(m?m.o:'',.2)],5.2));
  K.row([K.lab('Observaciones:',.14),K.val(p.obs||'',.86)],12);
  K.row([{v:'Nota: Los requerimientos deben contar con datos precisos, para su mejor entendimiento.',w:1,sz:6.4,nb:true}],4.5);
  K.gap(3);
  pedSigs(K,[{h:'SOLICITADO POR :',name:el.name||b.detectedBy||'',pos:el.pos||pedPos(el.name||b.detectedBy),date:el.date||b.observationDate||'',sig:el.sig||''},{h:'VB JEFE / SUPERVISOR DE MANTENIMIENTO',name:rc.name||'',pos:rc.pos||'',date:rc.date||'',sig:rc.sig||''}]);
  const ph=items.map((m,i)=>({n:i+1,m,src:m&&m.f})).filter(x=>x.src);
  if(ph.length){ // ANEXO FOTOGRÁFICO: una foto de referencia por repuesto (2 por fila)
    K.newPage();K.row([{v:'ANEXO FOTOGRÁFICO',w:1,lab:true,al:'center',sz:9}],7);
    const w=CW/2,hh=7,ih=55,PADN=String;
    for(let i=0;i<ph.length;i+=2){K.need(hh+ih+.5)&&K.row([{v:'ANEXO FOTOGRÁFICO (cont.)',w:1,lab:true,al:'center',sz:9}],7);const yy=K.y();
      [0,1].forEach(j=>{const o=ph[i+j];if(!o)return;const x=M+j*w;
        doc.setFillColor(...PDFC.lab);doc.setDrawColor(...PDFC.bd);doc.setLineWidth(.2);doc.rect(x,yy,w,hh,'FD');doc.rect(x,yy+hh,w,ih);
        doc.setFont('helvetica','bold');doc.setFontSize(7.2);doc.setTextColor(...PDFC.tx);
        const tx=K.t('ITEM '+PADN(o.n).padStart(2,'0')+' · '+(o.m.m||'')+(o.m.np?' ['+o.m.np+']':'')),L=doc.splitTextToSize(tx,w-3).slice(0,2);
        L.forEach((ln,k)=>doc.text(ln,x+1.5,yy+(L.length>1?3+k*3:hh/2+1)));
        K.fit(o.src,x+2,yy+hh+2,w-4,ih-4)});
      K.skip(hh+ih)}
  }
  const n=doc.getNumberOfPages();
  for(let q=1;q<=n;q++){doc.setPage(q);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(110,120,135);doc.text(K.t(P03.cod+'  |  '+(p.num||'')+'  |  '+bkNo(b)+'  |  Página '+q+' de '+n),W/2,292,{align:'center'})}
  return {blob:doc.output('blob'),name:String(P03.cod+'_'+(p.num||'PD')+'_'+(e.code||'')+'.pdf').replace(/[^A-Za-z0-9_.-]/g,'_')};
}
// cargo de una persona (para el bloque de firmas)
const pedPos=n=>{try{const k=nk(n);if(!k)return '';if(me&&nk(me.name)===k&&me.position)return me.position;const x=(typeof staffList!=='undefined'?staffList:[]).find(u=>nk(u.name)===k);return x&&x.position||''}catch(_){return ''}};
// Bloque de firmas con la estructura del formato: encabezado azul + NOMBRE / CARGO / FIRMA / FECHA
function pedSigs(K,cols){
  const {doc,M,CW,t,S}=K,n=cols.length,gap=6,w=(CW-gap*(n-1))/n,hH=7*S,rH=6.5*S,sH=26*Math.max(S,.8),lw=w*.26,fill=[184,204,228],bd=[30,40,60];
  K.need(hH+3*rH+sH+2);let y=K.y();
  cols.forEach((c,i)=>{const x=M+i*(w+gap);let yy=y;
    doc.setDrawColor(...bd);doc.setLineWidth(.25);doc.setFillColor(...PDFC.sec);doc.rect(x,yy,w,hH,'FD');
    doc.setFont('helvetica','bold');doc.setFontSize(7.4*S);doc.setTextColor(255,255,255);doc.text(t(c.h),x+w/2,yy+hH/2+1.2*S,{align:'center'});yy+=hH;
    [['NOMBRE :',c.name,rH],['CARGO :',c.pos,rH],['FIRMA :','',sH],['FECHA :',c.date?fmtD(c.date):'',rH]].forEach(([l,v,h])=>{
      doc.setFillColor(...fill);doc.rect(x,yy,lw,h,'FD');doc.rect(x+lw,yy,w-lw,h);
      doc.setFont('helvetica','bold');doc.setFontSize(7*S);doc.setTextColor(...PDFC.tx);doc.text(l,x+1.5,yy+h/2+1,{baseline:'alphabetic'});
      if(l==='FIRMA :'){if(c.sig)K.fit(c.sig,x+lw+2,yy+1.5,w-lw-4,h-3)}
      else if(v){doc.setFont('helvetica','normal');doc.setFontSize(7.4*S);doc.text(doc.splitTextToSize(t(v),w-lw-3)[0]||'',x+lw+1.5,yy+h/2+1)}
      yy+=h});
  });
  K.skip(hH+3*rH+sH+2);
}

function pedMsg(b){
  const p=b.ped||{},L=pedItems(b),e=eqOf(b.fleetId)||{};
  return ['*PEDIDO DE MATERIALES / REPUESTOS · '+P03.cod+'*','N° '+(p.num||''),'Backlog: '+bkNo(b)+' · Equipo: '+(e.code||''),'Proyecto: '+(b.proyecto||''),'Requerido por: '+((b.elab||{}).name||b.detectedBy||''),
    'Prioridad: '+(PED_PRIO[Number(p.prio)||0]||PED_PRIO[0])[0],'Ítems: '+L.length+'\n'+L.slice(0,8).map((m,i)=>(i+1)+'. '+(m.m||'')+(m.np?' ['+m.np+']':'')+(m.c?' x '+m.c+' '+(m.u||''):'')).join('\n')+(L.length>8?'\n…':'')].join('\n');
}
const pedItems=pedItemsOf;

/* ---------- Tarjeta dentro del detalle del backlog ---------- */
function pedCard(b){
  const L=pedItemsOf(b),p=b.ped||{};if(!L.length&&!p.num)return '';
  const st=p.st&&PED_ST[p.st]?p.st:'BORRADOR',ord=['BORRADOR','ENVIADO','ATENDIDO'],cur=ord.indexOf(st),open=bkOpen(b);
  const step=(k,i)=>{const on=i===cur,done=i<cur,c=PED_ST[k].c;return `<div style="flex:1;min-width:7rem;padding:.4rem .5rem;border:1px solid ${done||on?c:'#334155'};background:${done||on?c+'22':'transparent'};color:${done||on?c:'#94a3b8'};font-size:12px;font-weight:${on?700:500}">${done?'✓ ':''}${PED_ST[k].l}</div>`};
  const eta=p.rcv&&p.rcv.eta?' · llegada estimada '+fmtD(p.rcv.eta):'';
  const wr=pedCanWrite(b);let act=`<button type="button" onclick="pedOpen('${b.id}')" class="btn bg-slate-700 !py-1">📄 PDF / compartir</button>`;
  if(wr&&st==='BORRADOR'&&L.length)act+=`<button type="button" onclick="pedSend('${b.id}')" class="btn bg-amber-500 text-slate-950 !py-1">📨 Enviar al supervisor</button>`;
  if(wr&&st==='ENVIADO'&&esLogistica())act+=(p.rcv&&p.rcv.sig?`<button type="button" onclick="pedDone('${b.id}')" class="btn bg-emerald-500 text-slate-950 !py-1">✅ Marcar atendido (repuestos recibidos)</button>`:(bkApr(b)==='SUPERVISOR'||bkApr(b)==='OBSERVADO'?'':`<button type="button" onclick="pedSign('${b.id}')" class="btn bg-violet-500/20 text-violet-300 !py-1">✍️ Dar V°B° y firmar (Jefe / Supervisor)</button>`));
  if(st==='ATENDIDO'&&open&&b.status!=='PROGRAMADO'&&b.status!=='EN_EJECUCION')act+=`<button type="button" onclick="bkMove('${b.id}','PROGRAMADO')" class="btn bg-cyan-500/20 text-cyan-300 !py-1">📅 Programar actividad</button>`;
  return `<div class="dcard"><div class="flex justify-between items-start gap-2 flex-wrap"><div><p class="font-semibold">📦 Pedido de materiales / repuestos <span class="mono text-xs text-slate-400">${esc(P03.cod)}</span></p><p class="text-xs text-slate-400">${p.num?'<b class="mono text-amber-400">'+esc(p.num)+'</b> · ':''}${esc(p.area||'')} · ${esc((PED_PRIO[Number(p.prio)||0]||PED_PRIO[0])[0])}${eta}</p></div></div>
  <div class="flex mt-2" style="gap:2px;flex-wrap:wrap">${ord.map(step).join('')}</div>
  ${st==='ENVIADO'&&!(p.rcv&&p.rcv.sig)?'<p class="text-xs text-amber-400 mt-2">⏳ Va junto con el backlog: se valida cuando el Jefe / Supervisor de Mantenimiento da su V°B°.</p>':''}
  ${st==='ATENDIDO'?`<p class="text-xs text-emerald-400 mt-2">✔ Repuestos atendidos${p.doneAt?' el '+fmtD(String(p.doneAt).slice(0,10)):''}. ${open?'Ya puedes programar la actividad.':''}</p>`:''}
  <div class="mt-2 text-sm">${L.slice(0,6).map((m,i)=>`<p style="display:flex;align-items:center;gap:.4rem">${m.f?`<img src="${esc(m.f)}" alt="" style="width:34px;height:34px;object-fit:cover;border-radius:.3rem;border:1px solid #475569;flex:none">`:''}<span>${i+1}. ${esc(m.m||'')}${m.np?' <span class="mono text-xs text-slate-400">['+esc(m.np)+']</span>':''}${m.mc?' · '+esc(m.mc):''}${m.c!==''&&m.c!=null?' · <b>'+esc(m.c)+'</b> '+esc(m.u||''):''}</span></p>`).join('')}${L.length>6?`<p class="text-xs text-slate-500">… y ${L.length-6} más en el PDF</p>`:''}</div>
  <div class="flex gap-2 flex-wrap mt-3">${act}</div></div>`;
}

/* ---------- Acciones ---------- */
function pedReq(b,st,eta){ // el pedido figura en la lista de «Repuestos y servicios» del backlog
  const p=b.ped||{},desc=pedItemsOf(b).map(m=>m.m).filter(Boolean).slice(0,3).join(', ');
  const r={id:'PED',type:'R',num:p.num,desc,provider:'Jefe / Supervisor de Mantenimiento',reqDate:(p.sentAt||'').slice(0,10)||today(),estDate:eta||'',st,doneDate:st==='ATENDIDO'?today():''};
  const reqs=(b.reqs||[]).filter(x=>x.id!=='PED'&&x.num!==p.num);reqs.unshift({...((b.reqs||[]).find(x=>x.id==='PED')||{}),...r});return reqs;
}
async function pedSend(id){
  let b=backlogs.find(x=>x.id===id);if(!b)return;if(!pedCanWrite(b)){note('Este backlog ya está cerrado: no se puede enviar un pedido nuevo.');return}if(!pedItemsOf(b).length){note('Agrega materiales o repuestos al pedido (editar backlog, sección 5).');return}
  const p={...(b.ped||{}),items:pedItemsOf(b)};
  if(!numOf('pd',p.num))p.num=(await takeNums('pd'))[0];
  p.st='ENVIADO';p.sentAt=new Date().toISOString();p.sentBy=me?me.name:'';p.date=p.date||today();
  const nb={...b,ped:p,parts:[],rqMain:b.rqMain||p.num,reqs:pedReq({...b,ped:p},'SOLICITADO',''),
    status:bkOpen(b)&&['REGISTRADO','PLANIFICADO','PROGRAMADO'].includes(b.status)?'ESPERA_REPUESTOS':b.status,
    log:bkLog(b,'Pedido '+p.num+' ('+P03.cod+') enviado al supervisor por '+(me?me.name:''))};
  put('backlogs',nb);toast('Pedido '+p.num+' enviado al supervisor / jefe de Mantenimiento');
  setTimeout(()=>pedOpen(id),300);
}
async function pedOpen(id){
  const b=backlogs.find(x=>x.id===id);if(!b)return;if(!pedItemsOf(b).length){note('El pedido no tiene materiales.');return}
  let bb=b;if(!numOf('pd',(b.ped||{}).num)&&pedCanWrite(b)){const n=(await takeNums('pd'))[0];bb={...b,ped:{...(b.ped||{}),items:pedItemsOf(b),num:n,date:(b.ped||{}).date||today()}};put('backlogs',bb)}
  const P=await pedPdf(bb);if(!P)return;
  const url=URL.createObjectURL(P.blob),p=bb.ped||{};let mail='';try{mail=localStorage.getItem('pedMail')||''}catch(_){}
  window._ped={id,blob:P.blob,name:P.name,url,text:pedMsg(bb),subj:P03.cod+' · '+(p.num||'')+' · '+(eqOf(bb.fleetId).code||'')};
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-emerald-400">📦 Pedido de materiales listo</h3><p class="text-xs text-slate-400">${esc(P.name)}</p></div><button type="button" onclick="hide();bkDetail('${id}')" class="text-slate-400 text-xl">✕</button></div>
  <p class="text-xs mt-2 ${p.st==='ENVIADO'||p.st==='ATENDIDO'?'text-emerald-400':'text-amber-400'}">${esc((PED_ST[p.st]||PED_ST.BORRADOR).l)}</p>
  <div class="mt-3">${pdfBtns({blob:P.blob,name:P.name,url},{text:window._ped.text})}</div>
  <div class="mt-3 pt-3 border-t border-slate-700 space-y-2"><label class="block text-xs text-slate-400 font-semibold">Correo del supervisor / jefe de Mantenimiento<input id="ped-mail" type="email" class="inp mt-1 font-normal" placeholder="supervisor@empresa.com" value="${esc(mail)}"></label>
   <button type="button" onclick="pedMail()" class="btn bg-violet-500/20 text-violet-300 w-full">✉️ Enviar por correo</button>
   <button type="button" onclick="hide();bkDetail('${id}')" class="btn bg-slate-800 border border-slate-600 w-full">← Volver al backlog</button></div>`,'30rem');
}
function pedMail(){
  const w=window._ped;if(!w)return;const el=$('ped-mail'),to=(el&&el.value||'').trim();
  if(!to||!/^\S+@\S+\.\S+$/.test(to)){toast('Escribe el correo del supervisor / jefe de Mantenimiento');return}
  try{localStorage.setItem('pedMail',to)}catch(_){}
  const a=document.createElement('a');a.href=w.url;a.download=w.name;document.body.appendChild(a);a.click();a.remove();
  window.location.href='mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent(w.subj)+'&body='+encodeURIComponent(w.text+'\n\nAdjunta el PDF descargado: '+w.name);
  toast('PDF descargado: adjúntalo en el correo');
}
// Jefe / Supervisor de Mantenimiento da el V°B° y firma el pedido
function pedSign(id){
  const b=backlogs.find(x=>x.id===id);if(!b||!esLogistica()||!pedCanWrite(b))return;
  show(`<div class="flex justify-between items-start"><div><span class="text-xs font-bold text-amber-400">${esc((b.ped||{}).num||'')} · ${esc(P03.cod)}</span><h3 class="text-lg font-bold">V°B° del pedido · Jefe / Supervisor de Mantenimiento</h3><p class="text-xs text-slate-400">${esc(bkNo(b))} · ${esc(eqOf(b.fleetId).code)} · ${pedItemsOf(b).length} ítem(s)</p></div><button type="button" onclick="bkDetail('${id}')" class="text-slate-400 text-xl">✕</button></div>
  <form id="pedf" onsubmit="return false" class="space-y-3 mt-3">
   <div class="g2">${field('pgName','Nombre',me.name,'readonly')}${field('pgPos','Cargo',me.position||'','readonly')}</div>
   ${field('pgEta','Fecha estimada de llegada',((b.ped||{}).rcv||{}).eta||'','','date')}
   <label class="block text-xs text-slate-400 font-semibold">Observaciones<textarea maxlength="1000" name="note" rows="2" class="inp mt-1 font-normal"></textarea></label>
   ${sigBox('Firma del Jefe / Supervisor de Mantenimiento')}<p id="pedmsg" class="text-xs text-red-400 hidden"></p>
   <div class="flex justify-end gap-2 pt-2"><button type="button" onclick="bkDetail('${id}')" class="btn bg-slate-800 border border-slate-600">Cancelar</button><button type="button" onclick="pedSignOk('${id}')" class="btn bg-emerald-500 text-slate-950">✍️ Firmar V°B°</button></div></form>`,'34rem');
  sigInit(mySig());
}
function pedSignOk(id){
  const b=backlogs.find(x=>x.id===id),F=$('pedf');if(!b||!F||!esLogistica())return;
  if(!sig.drawn){const m=$('pedmsg');m.textContent='Falta tu firma. Regístrala en tu perfil para que se cargue sola.';m.classList.remove('hidden');return}
  const eta=F.pgEta.value||'',rcv={name:me.name,pos:me.position||'',uid:me.uid,date:today(),sig:sigData(),eta,note:(F.note.value||'').trim()};
  const p={...(b.ped||{}),rcv};
  put('backlogs',{...b,ped:p,reqs:pedReq({...b,ped:p},'APROBADO',eta),log:bkLog(b,'Pedido '+(p.num||'')+' V°B° y firma del supervisor / jefe: '+me.name+(eta?' · llegada estimada '+fmtD(eta):''))});
  toast('V°B° firmado');setTimeout(()=>bkDetail(id),150);
}
// Repuestos recibidos: el pedido queda Atendido y se avisa al solicitante para programar la actividad
function pedDone(id){
  const b=backlogs.find(x=>x.id===id);if(!b||!esLogistica()||!pedCanWrite(b))return;const p={...(b.ped||{}),st:'ATENDIDO',doneAt:new Date().toISOString(),doneBy:me.name};
  const reqs=pedReq({...b,ped:p},'ATENDIDO',(p.rcv||{}).eta||'');
  const nb={...b,ped:p,reqs,status:b.status==='ESPERA_REPUESTOS'&&!reqs.some(rqPend)?'PLANIFICADO':b.status,log:bkLog(b,'Pedido '+(p.num||'')+' atendido (repuestos recibidos) · se avisa al solicitante para programar la actividad')};
  put('backlogs',nb);
  const who=(b.elab||{}).name||b.detectedBy||'solicitante',e=eqOf(b.fleetId)||{};
  const text='*Repuestos recibidos · '+P03.cod+'*\nPedido '+(p.num||'')+' atendido.\nBacklog '+bkNo(b)+' · '+(e.code||'')+' · '+(b.component||'')+'\nYa puedes programar la actividad en Mantify.';
  show(`<h3 class="font-bold text-emerald-400">✔ Pedido ${esc(p.num||'')} atendido</h3><p class="text-sm mt-2">El backlog ${esc(bkNo(b))} ya puede programarse. Avisa a <b>${esc(who)}</b>:</p>
   <div class="grid gap-2 mt-3"><a class="btn bg-emerald-500 text-slate-950 text-center" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">📲 Avisar por WhatsApp</a>
   <button type="button" onclick="bkDetail('${id}')" class="btn bg-slate-800 border border-slate-600">← Volver al backlog</button></div>`,'26rem');
}
