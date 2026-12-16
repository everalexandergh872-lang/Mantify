/* =====================================================================
   SGIF-FOR-MTTO-03 · PEDIDO DE MATERIALES / REPUESTOS Y/O SERVICIOS (dentro del backlog)
   Flujo: Borrador → Por V°B° del supervisor → Enviado a repuestos (automático al firmar) → En proceso → Atendido.
   Firmas: SOLICITADO POR y VB JEFE / SUPERVISOR DE MANTENIMIENTO (el pedido NO va a logística).
   V°B° Gerencia y V°B° Administración quedan ocultos hasta definir su flujo.
   El pedido REEMPLAZA a la antigua «Solicitud de partes». Se carga después de f40.js.
   ===================================================================== */
const P03={cod:'SGIF-FOR-MTTO-03',vig:'27/03/2025',ver:'0',tit:'SISTEMA DE GESTIÓN INVERSIONES FELÍCITA - PEDIDO DE MATERIALES / REPUESTOS Y/ O SERVICIOS'};
const PED_PRIO=[['1 día',[226,75,74]],['De 2 a 5 días',[239,159,39]],['De 5 a 10 días',[242,217,78]],['De 10 a 20 días',[99,153,34]]];
const PED_ST={BORRADOR:{l:'Borrador',c:'#94a3b8'},ENVIADO:{l:'Por V°B° del supervisor',c:'#f59e0b'},APROBADO:{l:'Aprobado por el supervisor',c:'#3b82f6'},REPUESTOS:{l:'Enviado a repuestos',c:'#8b5cf6'},PROCESO:{l:'En proceso',c:'#06b6d4'},ATENDIDO:{l:'Atendido',c:'#10b981'},ANULADO:{l:'Anulado',c:'#f97316'}};
const PED_ORD=['BORRADOR','ENVIADO','APROBADO','REPUESTOS','PROCESO','ATENDIDO'],PED_DIAS=[1,5,10,20];
// etapa real del pedido: ENVIADO + firma del supervisor = APROBADO (aún no enviado a repuestos)
const pedStage=p=>{p=p||{};const st=PED_ST[p.st]?p.st:'BORRADOR';return st==='ENVIADO'&&p.rcv&&p.rcv.sig?'APROBADO':st};
const PED_PRIO_DEF=b=>Math.max(0,PR_K.indexOf(b&&b.criticality));
// las reglas de la base no permiten modificar un backlog ya cerrado (COMPLETADO) ni anulado, salvo el planner
const pedCanWrite=b=>isAdmin()||(b.status!=='COMPLETADO'&&b.status!=='ANULADO');
// quien da el V°B° al pedido: Jefe / Supervisor de Mantenimiento (o el planner)
const esLogistica=()=>!!me&&(isAdmin()||me.role==='supervisor'||esJefe());
// atienden el pedido el responsable de repuestos y, como respaldo, el supervisor / jefe
const pedPuedeAtender=()=>isRep()||esLogistica();
// al firmarse el V°B° el pedido pasa solo a la bandeja del responsable de repuestos
const pedConVb=(p,rcv)=>({...p,rcv,st:'REPUESTOS',repAt:new Date().toISOString(),repBy:rcv.name,eta:'',procAt:'',procBy:''});
// Guarda SOLO los campos que cambian: el responsable de repuestos no puede reescribir el resto del registro (ver firestore.rules)
function pedPatch(b,campos){
  const c=clean({...campos,updatedBy:me.name,updatedAt:Date.now()});
  if(db)return db.collection('backlogs').doc(b.id).update(c).catch(e=>note('No se pudo guardar: '+e.message));
  const n=JSON.parse(JSON.stringify(b)); // modo local (sin Firebase)
  Object.keys(c).forEach(k=>{const ks=k.split('.'),fin=ks.pop();let o=n;ks.forEach(x=>o=o[x]=o[x]||{});o[fin]=c[k]});
  return put('backlogs',n);
}
// eliminan requerimientos solo el planner y el jefe de mantenimiento (jefe de equipos)
const pedPuedeBorrar=()=>!!me&&((me.role==='admin'&&/planner/i.test(me.position||''))||(me.role==='supervisor'&&/jefe de (mantenimiento|mantto|equipos)/i.test(me.position||'')));
// los supervisores de transporte no validan pedidos
const esSupTransporte=u=>!!u&&u.role==='supervisor'&&/transporte/i.test(u.position||'');
// requerimiento libre con validador elegido: solo esa persona (o el planner) da el V°B°
const pedCanSign=b=>esLogistica()&&!esSupTransporte(me)&&(isAdmin()||!((b||{}).ped||{}).vbUid||b.ped.vbUid===me.uid);
// quiénes se pueden elegir como validador, agrupados por rol
function pedValidadores(){
  const L=techList().filter(u=>u.uid&&!esSupTransporte(u)&&(u.role==='supervisor'||(u.role==='admin'&&/gerente/i.test(u.position||''))));
  const g=u=>/gerente/i.test(u.position||'')?'Gerente':/jefe/i.test(u.position||'')?'Jefe de mantto.':'Supervisor';
  return ['Supervisor','Jefe de mantto.','Gerente'].map(t=>[t,L.filter(u=>g(u)===t)]).filter(x=>x[1].length);
}
function pedVbSel(p){
  const G=pedValidadores();if(!G.length)return ''; // sin directorio del personal: firma cualquier supervisor / jefe, como antes
  const last=(()=>{try{return localStorage.getItem('pedVb')||''}catch(_){return ''}})(),sel=p.vbUid||(G.some(x=>x[1].some(u=>u.uid===last))?last:'');
  return `<label class="block text-xs text-slate-400 font-semibold">¿Quién valida el requerimiento? *<select class="inp mt-1 font-normal" name="vbUid"><option value="">— elegir —</option>${G.map(([t,L])=>`<optgroup label="${t}">${L.map(u=>`<option value="${esc(u.uid)}" data-name="${esc(u.name)}" ${u.uid===sel?'selected':''}>${esc(u.name)}${u.position?' · '+esc(u.position):''}</option>`).join('')}</optgroup>`).join('')}</select></label><p class="text-[11px] text-slate-500">Solo la persona elegida (o el planner) podrá dar el V°B°.</p>`;
}
// ítems del pedido (convierte la antigua «solicitud de partes» si hace falta)
const pedItemsOf=b=>{const it=b&&b.ped&&Array.isArray(b.ped.items)?b.ped.items:(b&&b.parts||[]).map(x=>({m:x.d||'',np:x.np||'',mc:'',u:x.med||'',c:x.cant??'',o:'',f:''}));return it.filter(x=>x&&(x.m||x.np))};
// Catálogo: lo ya pedido o usado antes (descripción → N° de parte, marca, U/M) para autocompletar
function pedCat(){const m=new Map();const add=x=>{const k=nk(x.m);if(k)m.set(k,{m:x.m,np:x.np||'',mc:x.mc||'',u:x.u||''})};
  sps.forEach(s=>(s.mats||[]).forEach(add));backlogs.forEach(b=>pedItemsOf(b).forEach(add));return m}

/* ---------- PDF ---------- */
async function pedPdf(b){
  const logo=await f40Logo(),K=pdfKit();if(!K)return null;
  const {lab,val,doc,M,CW,S,W}=K,p=b.ped||{},pr=Number(p.prio)||0,e=(b.libre&&!b.fleetId)?{}:(eqOf(b.fleetId)||{}),items=pedItemsOf(b),rc=p.rcv||{},el=b.elab||{};
  const y0=K.y(),h=K.row([{v:'',w:.24},{v:P03.tit,w:.52,b:true,al:'center',sz:9.2},{v:'',w:.24}],17);
  if(logo)K.fit(logo,M+2,y0+1.5,CW*.24-4,h-3);
  const xr=M+CW*.76,wr=CW*.24;doc.setDrawColor(110,120,135);doc.setLineWidth(.2);
  [[P03.cod,0,8],['VIGENTE DESDE: '+P03.vig,0,6.6],['Versión: '+P03.ver,0,6.6]].forEach(([tx,bd,fz],i)=>{const yy=y0+i*h/3;doc.rect(xr,yy,wr,h/3);doc.setFont('helvetica',bd?'bold':'normal');doc.setFontSize(fz*Math.max(S,.85));doc.setTextColor(20,24,33);doc.text(K.t(tx),xr+wr/2,yy+h/6+1.1,{align:'center'})});
  K.gap(2);
  const uso0=(e.code||'')+(e.category?' / '+e.category:'')+((e.brand||e.model)?' · '+((e.brand||'')+' '+(e.model||'')).trim():''),uso=b.libre?(b.uso||uso0):uso0;
  K.row([lab('Proyecto:',.14),val(b.proyecto||'',.36),lab('Fecha de requerimiento:',.2),val(fmtD(p.date||today()),.3)],6);
  K.row([lab('Requerido por:',.14),val(el.name||b.detectedBy||'',.36),lab('Área solicitante:',.2),val(p.area||'',.3)],6);
  K.row([lab('Uso específico:',.14),val(uso,.36),lab('Centro de costos:',.2),val(b.libre?(b.cc||e.code||''):(e.code||''),.3)],6);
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
  return {blob:doc.output('blob'),name:String(P03.cod+'_'+(p.num||'PD')+'_'+(e.code||'')+'.pdf').replace(/[^A-Za-z0-9_.-]/g,'_')};
}
// cargo de una persona (para el bloque de firmas)
const pedPos=n=>{try{const k=nk(n);if(!k)return '';if(me&&nk(me.name)===k&&me.position)return me.position;const x=(typeof staffList!=='undefined'?staffList:[]).find(u=>nk(u.name)===k);return x&&x.position||''}catch(_){return ''}};
// Bloque de firmas con la estructura del formato: encabezado azul + NOMBRE / CARGO / FIRMA / FECHA
function pedSigs(K,cols){
  const {doc,M,CW,t,S}=K,n=cols.length,gap=6,w=(CW-gap*(n-1))/n,hH=7*S,rH=6.5*S,sH=26*Math.max(S,.8),lw=w*.26,fill=[184,204,228],bd=[30,40,60];
  K.need(hH+3*rH+sH+2);let y=K.y();
  cols.forEach((c,i)=>{const x=M+i*(w+gap);let yy=y;
    doc.setDrawColor(...bd);doc.setLineWidth(.25);doc.setFillColor(...PDFC.lab);doc.rect(x,yy,w,hH,'FD');
    doc.setFont('helvetica','bold');doc.setFontSize(7.4*S);doc.setTextColor(...PDFC.tx);doc.text(t(c.h),x+w/2,yy+hH/2+1.2*S,{align:'center'});yy+=hH;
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
  return ['*PEDIDO DE MATERIALES / REPUESTOS · '+P03.cod+'*','N° '+(p.num||''),(b.libre?'Requerimiento libre'+(b.cc?' · '+b.cc:''):'Backlog: '+bkNo(b)+' · Equipo: '+(e.code||'')),'Proyecto: '+(b.proyecto||''),'Requerido por: '+((b.elab||{}).name||b.detectedBy||''),
    'Prioridad: '+(PED_PRIO[Number(p.prio)||0]||PED_PRIO[0])[0],'Ítems: '+L.length+'\n'+L.slice(0,8).map((m,i)=>(i+1)+'. '+(m.m||'')+(m.np?' ['+m.np+']':'')+(m.c?' x '+m.c+' '+(m.u||''):'')).join('\n')+(L.length>8?'\n…':'')].join('\n');
}
const pedItems=pedItemsOf;

/* ---------- Tarjeta dentro del detalle del backlog ---------- */
function pedCard(b){
  const L=pedItemsOf(b),p=b.ped||{};if(!L.length&&!p.num)return '';
  const st=pedStage(p),ord=PED_ORD,cur=ord.indexOf(st),open=bkOpen(b);
  const step=(k,i)=>{const on=i===cur,done=i<cur,c=PED_ST[k].c;return `<div style="flex:1;min-width:6rem;padding:.4rem .5rem;border:1px solid ${done||on?c:'#334155'};background:${done||on?c+'22':'transparent'};color:${done||on?c:'#94a3b8'};font-size:12px;font-weight:${on?700:500}">${done?'✓ ':''}${PED_ST[k].l}</div>`};
  const fEta=p.eta||(p.rcv||{}).eta,eta=fEta?' · llegada estimada '+fmtD(fEta):'';
  const wr=pedCanWrite(b);let act=`<button type="button" onclick="pedOpen('${b.id}')" class="btn bg-slate-700 !py-1">📄 PDF / compartir</button>`;
  if(wr&&st==='BORRADOR'&&L.length)act+=`<button type="button" onclick="pedSend('${b.id}')" class="btn bg-amber-500 text-slate-950 !py-1">📨 Enviar ${p.vbName?'a validar':'al supervisor'}</button>`;
  if(wr&&st==='APROBADO'&&esLogistica())act+=`<button type="button" onclick="pedToRep('${b.id}')" class="btn bg-violet-500 text-white !py-1">📤 Enviar a repuestos</button>`;
  if(wr&&st==='ENVIADO'&&pedCanSign(b)&&bkApr(b)!=='SUPERVISOR'&&bkApr(b)!=='OBSERVADO')act+=`<button type="button" onclick="pedSign('${b.id}')" class="btn bg-blue-500/20 text-blue-300 !py-1">✍️ Dar V°B° y firmar</button>`;
  if(wr&&st==='REPUESTOS'&&isRep())act+=`<button type="button" onclick="pedTomar('${b.id}')" class="btn bg-blue-500 text-white !py-1">▶ Tomar pedido</button>`;
  if(wr&&((st==='PROCESO'&&pedPuedeAtender())||(st==='REPUESTOS'&&esLogistica())))act+=`<button type="button" onclick="pedAtender('${b.id}')" class="btn bg-emerald-500 text-slate-950 !py-1">✅ Marcar atendido (repuestos recibidos)</button>`;
  if(wr&&isRep()&&pedPorAtender(b))act+=`<button type="button" onclick="pedRepAnular('${b.id}')" class="btn !py-1" style="background:#f9731626;color:#f97316;border:1px solid #f9731666">🚫 Anular pedido</button>`;
  if(st==='ATENDIDO'&&open&&!b.libre&&b.status!=='PROGRAMADO'&&b.status!=='EN_EJECUCION')act+=`<button type="button" onclick="bkMove('${b.id}','PROGRAMADO')" class="btn bg-cyan-500/20 text-cyan-300 !py-1">📅 Programar actividad</button>`;
  return `<div class="dcard"><div class="flex justify-between items-start gap-2 flex-wrap"><div><p class="font-semibold">📦 Pedido de materiales / repuestos <span class="mono text-xs text-slate-400">${esc(P03.cod)}</span></p><p class="text-xs text-slate-400">${p.num?'<b class="mono text-amber-400">'+esc(p.num)+'</b> · ':''}${esc(p.area||'')} · ${esc((PED_PRIO[Number(p.prio)||0]||PED_PRIO[0])[0])}${eta}</p></div></div>
  <div class="flex mt-2" style="gap:2px;flex-wrap:wrap">${ord.map(step).join('')}</div>
  ${st==='APROBADO'?`<p class="text-xs mt-2" style="color:#60a5fa">✔ V°B° de ${esc((p.rcv||{}).name||'')}${(p.rcv||{}).date?' el '+fmtD(p.rcv.date):''}. Ya puedes enviarlo al responsable de repuestos.</p>`:''}
  ${st==='REPUESTOS'?`<p class="text-xs mt-2" style="color:#a78bfa">📤 Enviado a repuestos${p.repAt?' el '+fmtD(String(p.repAt).slice(0,10)):''}${p.repBy?' por '+esc(p.repBy):''}. El responsable de repuestos le hace seguimiento.</p>`:''}
  ${st==='PROCESO'?`<p class="text-xs mt-2" style="color:#06b6d4">⚙️ En proceso${p.procBy?' · lo gestiona '+esc(p.procBy):''}${p.procAt?' desde el '+fmtD(String(p.procAt).slice(0,10)):''}.</p>`:''}
  ${st==='ENVIADO'&&!(p.rcv&&p.rcv.sig)?'<p class="text-xs text-amber-400 mt-2">⏳ '+(b.libre?'Se valida':'Va junto con el backlog: se valida')+' cuando '+(p.vbName?esc(p.vbName):'el Jefe / Supervisor de Mantenimiento')+' da su V°B°.</p>':''}
  ${st==='ANULADO'?`<p class="text-xs mt-2" style="color:#f97316">🚫 Pedido anulado${p.anulBy?' por '+esc(p.anulBy):''}${p.anulAt?' el '+fmtD(String(p.anulAt).slice(0,10)):''}${p.anulNota?': '+esc(p.anulNota):''}</p>`:''}
  ${st==='ATENDIDO'?`<p class="text-xs text-emerald-400 mt-2">✔ Repuestos atendidos${p.doneAt?' el '+fmtD(String(p.doneAt).slice(0,10)):''}. ${open&&!b.libre?'Ya puedes programar la actividad.':''}</p>`:''}
  <div class="mt-2 text-sm">${L.slice(0,6).map((m,i)=>`<p style="display:flex;align-items:center;gap:.4rem">${m.f?`<img src="${esc(m.f)}" alt="" style="width:34px;height:34px;object-fit:cover;border-radius:.3rem;border:1px solid #475569;flex:none">`:''}<span>${i+1}. ${esc(m.m||'')}${m.np?' <span class="mono text-xs text-slate-400">['+esc(m.np)+']</span>':''}${m.mc?' · '+esc(m.mc):''}${m.c!==''&&m.c!=null?' · <b>'+esc(m.c)+'</b> '+esc(m.u||''):''}</span></p>`).join('')}${L.length>6?`<p class="text-xs text-slate-500">… y ${L.length-6} más en el PDF</p>`:''}</div>
  <div class="flex gap-2 flex-wrap mt-3">${act}</div></div>`;
}

/* ---------- Acciones ---------- */
function pedReq(b,st,eta){ // el pedido figura en la lista de «Repuestos y servicios» del backlog
  const p=b.ped||{},desc=pedItemsOf(b).map(m=>m.m).filter(Boolean).slice(0,3).join(', ');
  const r={id:'PED',type:'R',num:p.num,desc,provider:p.vbName||'Jefe / Supervisor de Mantenimiento',reqDate:(p.sentAt||'').slice(0,10)||today(),estDate:eta||'',st,doneDate:st==='ATENDIDO'?today():''};
  const reqs=(b.reqs||[]).filter(x=>x.id!=='PED'&&x.num!==p.num);reqs.unshift({...((b.reqs||[]).find(x=>x.id==='PED')||{}),...r});return reqs;
}
async function pedSend(id,obj){
  let b=obj||pedFind(id);if(!b)return;if(!pedCanWrite(b)){note('Este backlog ya está cerrado: no se puede enviar un pedido nuevo.');return}if(!pedItemsOf(b).length){note('Agrega materiales o repuestos al pedido (editar backlog, sección 5).');return}
  const p={...(b.ped||{}),items:pedItemsOf(b)};
  if(!numOf('pd',p.num))p.num=(await takeNums('pd'))[0];
  p.st='ENVIADO';p.sentAt=new Date().toISOString();p.sentBy=me?me.name:'';p.date=p.date||today();
  const nb={...b,ped:p,parts:[],rqMain:b.rqMain||p.num,reqs:pedReq({...b,ped:p},'SOLICITADO',''),
    status:bkOpen(b)&&['REGISTRADO','PLANIFICADO','PROGRAMADO'].includes(b.status)?'ESPERA_REPUESTOS':b.status,
    log:bkLog(b,'Pedido '+p.num+' ('+P03.cod+') enviado '+(p.vbName?'a '+p.vbName+' para su V°B°':'al supervisor')+' por '+(me?me.name:''))};
  put('backlogs',nb);toast('Pedido '+p.num+' enviado '+(p.vbName?'a '+p.vbName:'al supervisor / jefe de Mantenimiento'));
  setTimeout(()=>pedOpen(id),300);
}
async function pedOpen(id){
  const b=pedFind(id);if(!b)return;if(!pedItemsOf(b).length){note('El pedido no tiene materiales.');return}
  let bb=b;if(!numOf('pd',(b.ped||{}).num)&&pedCanWrite(b)){const n=(await takeNums('pd'))[0];bb={...b,ped:{...(b.ped||{}),items:pedItemsOf(b),num:n,date:(b.ped||{}).date||today()}};put('backlogs',bb)}
  const P=await pedPdf(bb);if(!P)return;
  const url=URL.createObjectURL(P.blob),p=bb.ped||{};let mail='';try{mail=localStorage.getItem('pedMail')||''}catch(_){}
  window._ped={id,blob:P.blob,name:P.name,url,text:pedMsg(bb),subj:P03.cod+' · '+(p.num||'')+' · '+(eqOf(bb.fleetId).code||'')};
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-emerald-400">📦 Pedido de materiales listo</h3><p class="text-xs text-slate-400">${esc(P.name)}</p></div><button type="button" onclick="hide();pedBack('${id}')" class="text-slate-400 text-xl">✕</button></div>
  <p class="text-xs mt-2 ${p.st==='ENVIADO'||p.st==='ATENDIDO'?'text-emerald-400':'text-amber-400'}">${esc((PED_ST[p.st]||PED_ST.BORRADOR).l)}</p>
  <div class="mt-3">${pdfBtns({blob:P.blob,name:P.name,url},{text:window._ped.text})}</div>
  <div class="mt-3 pt-3 border-t border-slate-700 space-y-2"><label class="block text-xs text-slate-400 font-semibold">Correo del supervisor / jefe de Mantenimiento<input id="ped-mail" type="email" class="inp mt-1 font-normal" placeholder="supervisor@empresa.com" value="${esc(mail)}"></label>
   <button type="button" onclick="pedMail()" class="btn bg-violet-500/20 text-violet-300 w-full">✉️ Enviar por correo</button>
   <button type="button" onclick="hide();pedBack('${id}')" class="btn bg-slate-800 border border-slate-600 w-full">← Volver</button></div>`,'30rem');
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
  const b=pedFind(id);if(!b||!pedCanSign(b)||!pedCanWrite(b))return;
  show(`<div class="flex justify-between items-start"><div><span class="text-xs font-bold text-amber-400">${esc((b.ped||{}).num||'')} · ${esc(P03.cod)}</span><h3 class="text-lg font-bold">V°B° del pedido</h3><p class="text-xs text-slate-400">${esc(bkNo(b))} · ${esc(eqOf(b.fleetId).code)} · ${pedItemsOf(b).length} ítem(s)</p></div><button type="button" onclick="pedBack('${id}')" class="text-slate-400 text-xl">✕</button></div>
  <form id="pedf" onsubmit="return false" class="space-y-3 mt-3">
   <div class="g2">${field('pgName','Nombre',me.name,'readonly')}${field('pgPos','Cargo',me.position||'','readonly')}</div>
   ${field('pgEta','Fecha estimada de llegada',((b.ped||{}).rcv||{}).eta||'','','date')}
   <label class="block text-xs text-slate-400 font-semibold">Observaciones<textarea maxlength="1000" name="note" rows="2" class="inp mt-1 font-normal"></textarea></label>
   ${sigBox('Firma del V°B°')}<p id="pedmsg" class="text-xs text-red-400 hidden"></p>
   <div class="flex justify-end gap-2 pt-2"><button type="button" onclick="pedBack('${id}')" class="btn bg-slate-800 border border-slate-600">Cancelar</button><button type="button" onclick="pedSignOk('${id}')" class="btn bg-emerald-500 text-slate-950">✍️ Firmar V°B°</button></div></form>`,'34rem');
  sigInit(mySig());
}
function pedSignOk(id){
  const b=pedFind(id),F=$('pedf');if(!b||!F||!pedCanSign(b))return;
  if(!sig.drawn){const m=$('pedmsg');m.textContent='Falta tu firma. Regístrala en tu perfil para que se cargue sola.';m.classList.remove('hidden');return}
  const eta=F.pgEta.value||'',rcv={name:me.name,pos:me.position||'',uid:me.uid,date:today(),sig:sigData(),eta,note:(F.note.value||'').trim()};
  const p=pedConVb(b.ped||{},rcv);
  put('backlogs',{...b,ped:p,reqs:pedReq({...b,ped:p},'APROBADO',eta),log:bkLog(b,'Pedido '+(p.num||'')+' V°B° y firma de '+me.name+(eta?' · llegada estimada '+fmtD(eta):'')+' · enviado al responsable de repuestos')});
  toast('V°B° firmado · pedido enviado a repuestos');setTimeout(()=>pedBack(id),150);
}
// El responsable de repuestos toma el pedido (En proceso) y anota o corrige la fecha estimada de llegada
const pedPorAtender=b=>['REPUESTOS','PROCESO'].includes(pedStage(b.ped))&&b.status!=='ANULADO';
function pedTomar(id){
  const b=pedFind(id);if(!b||!isRep()||!pedCanWrite(b))return;
  if(!pedPorAtender(b)){note('Este pedido ya no está por atender.');return}
  const p=b.ped,nuevo=pedStage(p)==='REPUESTOS';
  show(`<div class="flex justify-between items-start"><div><span class="text-xs font-bold text-amber-400">${esc(p.num||'')}</span><h3 class="text-lg font-bold">${nuevo?'Tomar pedido':'Fecha de llegada'}</h3><p class="text-xs text-slate-400">${pedItemsOf(b).length} ítem(s)${nuevo?' · pasará a «En proceso»':''}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <form id="pedt" onsubmit="return false" class="space-y-3 mt-3">${field('pgEta','Fecha estimada de llegada (opcional)',p.eta||(p.rcv||{}).eta||'','','date')}
   <div class="flex justify-end gap-2 pt-2"><button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600">Cancelar</button><button type="button" onclick="pedTomarOk('${id}')" class="btn bg-blue-500 text-white">${nuevo?'▶ Tomar pedido':'Guardar fecha'}</button></div></form>`,'26rem');
}
function pedTomarOk(id){
  const b=pedFind(id),F=$('pedt');if(!b||!F||!isRep()||!pedCanWrite(b))return;
  if(!pedPorAtender(b)){hide();return}
  const eta=F.pgEta.value||'',nuevo=pedStage(b.ped)==='REPUESTOS';
  const p={...b.ped,eta,...(nuevo?{st:'PROCESO',procAt:new Date().toISOString(),procBy:me.name}:{})};
  const campos={'ped.eta':eta,reqs:pedReq({...b,ped:p},'APROBADO',eta||(p.rcv||{}).eta||''),
    log:bkLog(b,'Pedido '+(p.num||'')+(nuevo?' en proceso · lo toma '+me.name:' · fecha de llegada actualizada')+(eta?' · llegada estimada '+fmtD(eta):''))};
  if(nuevo)Object.assign(campos,{'ped.st':p.st,'ped.procAt':p.procAt,'ped.procBy':p.procBy});
  hide();toast(nuevo?'Pedido '+(p.num||'')+' en proceso':'Fecha guardada');
  pedPatch(b,campos);
}
// Repuestos recibidos: el pedido queda Atendido y se avisa al solicitante para programar la actividad
function pedDone(id){
  const b=pedFind(id);if(!b||!pedPuedeAtender()||!pedCanWrite(b))return;
  const desde=isRep()?['PROCESO']:['REPUESTOS','PROCESO','ENVIADO'];
  if(!desde.includes((b.ped||{}).st)||!((b.ped||{}).rcv||{}).sig){note(isRep()?'Primero toma el pedido.':'El pedido debe estar aprobado y enviado a repuestos.');return}
  const p={...(b.ped||{}),st:'ATENDIDO',doneAt:new Date().toISOString(),doneBy:me.name};
  const reqs=pedReq({...b,ped:p},'ATENDIDO',p.eta||(p.rcv||{}).eta||'');
  p.alert={at:p.doneAt,by:me.name,byUid:me.uid,seen:{}};
  const status=b.status==='ESPERA_REPUESTOS'&&!reqs.some(rqPend)?'PLANIFICADO':b.status;
  const nb={...b,ped:p,reqs,status,log:bkLog(b,'Pedido '+(p.num||'')+' atendido (repuestos recibidos) · se avisa al solicitante para programar la actividad')};
  pedPatch(b,{'ped.st':p.st,'ped.doneAt':p.doneAt,'ped.doneBy':p.doneBy,'ped.alert':p.alert,reqs,log:nb.log,...(status!==b.status?{status}:{})});
  pedAvisoShow(id,nb);
}

// El responsable de repuestos anula un pedido de su bandeja (el backlog, si lo hay, sigue abierto)
function pedRepAnular(id){
  const b=pedFind(id);if(!b||!isRep()||!pedCanWrite(b))return;
  if(!pedPorAtender(b)){note('Solo se anulan pedidos que están por atender.');return}
  show(`<div class="flex justify-between items-start"><div><span class="text-xs font-bold text-amber-400">${esc(b.ped.num||'')}</span><h3 class="text-lg font-bold">Anular pedido</h3><p class="text-xs text-slate-400">${b.libre?'El requerimiento quedará como anulado.':'Se anula solo el pedido; el backlog sigue abierto.'} No se puede deshacer.</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <textarea id="ped-anul" rows="3" maxlength="500" class="inp mt-3" placeholder="Motivo de la anulación"></textarea><p id="ped-anul-e" class="text-xs text-red-400 hidden">Escribe el motivo.</p>
  <div class="flex justify-end gap-2 mt-3"><button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600">Cancelar</button><button type="button" onclick="pedRepAnularOk('${id}')" class="btn bg-orange-500 text-slate-950">🚫 Anular pedido</button></div>`,'26rem');
}
function pedRepAnularOk(id){
  const b=pedFind(id),T=$('ped-anul');if(!b||!T||!isRep()||!pedCanWrite(b))return;
  if(!pedPorAtender(b)){hide();return}
  const nota=T.value.trim();if(!nota){$('ped-anul-e').classList.remove('hidden');return}
  const p=b.ped,reqs=(b.reqs||[]).filter(x=>x.id!=='PED'&&x.num!==p.num);
  const status=b.libre?'ANULADO':b.status==='ESPERA_REPUESTOS'&&!reqs.some(rqPend)?'PLANIFICADO':b.status;
  hide();toast('🚫 Pedido '+(p.num||'')+' anulado');
  pedPatch(b,{'ped.st':'ANULADO','ped.anulAt':new Date().toISOString(),'ped.anulBy':me.name,'ped.anulNota':nota,reqs,
    log:bkLog(b,'Pedido '+(p.num||'')+' anulado por '+me.name+': '+nota),...(status!==b.status?{status}:{})});
}

/* ---------- Enviar el pedido aprobado al responsable de repuestos ---------- */
function pedToRep(id){
  const b=pedFind(id);if(!b||!esLogistica()||!pedCanWrite(b))return;
  if(pedStage(b.ped)!=='APROBADO'){note('El pedido debe tener primero el V°B° del supervisor.');return}
  const p={...b.ped,st:'REPUESTOS',repAt:new Date().toISOString(),repBy:me.name};
  put('backlogs',{...b,ped:p,reqs:pedReq({...b,ped:p},'APROBADO',(p.rcv||{}).eta||''),log:bkLog(b,'Pedido '+(p.num||'')+' enviado al responsable de repuestos por '+me.name)});
  toast('📤 Pedido '+(p.num||'')+' enviado al responsable de repuestos');setTimeout(()=>pedBack(id),150);
}

/* ---------- Requerimientos (el responsable de repuestos registra los suyos y consulta los demás) ---------- */
let pedF={st:null,q:''}; // st null = vista inicial según el perfil
const pedFecha=x=>x?fmtD(String(x).slice(0,10)):'';
const pedAll=()=>pedList().filter(b=>b.ped&&b.ped.num&&pedStage(b.ped)!=='BORRADOR'&&pedItemsOf(b).length);
function pedDias(p){ // días desde que se envió; vence según la prioridad del pedido
  const d0=(p.sentAt||'').slice(0,10);if(!d0)return null;const n=Math.max(0,Math.round((new Date(today())-new Date(d0))/864e5)),lim=PED_DIAS[Number(p.prio)||0];
  return {n,lim,vence:n>lim};
}
function renderPed(){
  const el=$('v-ped');if(!el)return;
  const all=pedAll(),q=nk(pedF.q),rd=isRep();
  if(pedF.st===null)pedF.st=rd?'ATENDER':'';
  const cnt=k=>all.filter(b=>pedStage(b.ped)===k).length;
  const cerrado=b=>['ATENDIDO','ANULADO'].includes(pedStage(b.ped));
  const vencido=b=>{const d=pedDias(b.ped);return d&&d.vence?1:0};
  const list=all.filter(b=>(!pedF.st||(pedF.st==='PEND'?pedPend(b):pedF.st==='ATENDER'?pedPorAtender(b):pedStage(b.ped)===pedF.st))&&(!q||nk([b.ped.num,bkNo(b),eqOf(b.fleetId).code,eqOf(b.fleetId).category,b.component,b.uso,b.cc,b.detectedBy,b.proyecto,pedItemsOf(b).map(m=>m.m+' '+m.np).join(' ')].join(' ')).includes(q)))
    .sort((a,b)=>{const ra=cerrado(a),rb=cerrado(b);if(ra!==rb)return ra?1:-1;if(rd){const x=pedPorAtender(a),y=pedPorAtender(b);if(x!==y)return x?-1:1;
      // por atender: primero los vencidos, luego los más urgentes y, a igualdad, el más antiguo
      if(x)return vencido(b)-vencido(a)||(Number(a.ped.prio)||0)-(Number(b.ped.prio)||0)||String(a.ped.sentAt||'').localeCompare(String(b.ped.sentAt||''))}return String(b.ped.sentAt||'').localeCompare(String(a.ped.sentAt||''))});
  const chip=(k,l,n,c)=>`<button type="button" onclick="pedF.st='${k}';renderPed()" class="btn !py-1 ${pedF.st===k?'bg-amber-500 text-slate-950':'bg-slate-700'}" style="white-space:nowrap;justify-content:center;font-size:12px;min-height:36px;padding-left:.35rem;padding-right:.35rem">${l} <b>${n}</b></button>`;
  const stp=p=>{const cur=PED_ORD.indexOf(pedStage(p)),L={ENVIADO:'V°B°',APROBADO:'Aprobado',REPUESTOS:'Repuestos',PROCESO:'En proceso',ATENDIDO:'Atendido'};return `<div style="display:flex;gap:4px;margin-top:.6rem">${PED_ORD.slice(1).map((k,i)=>{const on=i+1===cur,dn=i+1<cur||(on&&k==='ATENDIDO'),c=PED_ST[k].c;return `<div title="${PED_ST[k].l}" style="flex:1;min-width:0;text-align:center"><div style="height:6px;border-radius:3px;background:${dn||on?c:'#94a3b844'}"></div><p style="font-size:11px;margin-top:.2rem;white-space:nowrap;color:${dn||on?c:'#94a3b8'};font-weight:${on?700:500}">${dn?'✓ ':''}${L[k]}</p></div>`}).join('')}</div>`};
  const btn=(b,fn,lab,cl)=>`<button type="button" onclick="${fn}('${b.id}')" class="btn ${cl} !py-1" style="justify-content:center;text-align:center;width:100%">${lab}</button>`;
  const anular=b=>`<button type="button" onclick="pedRepAnular('${b.id}')" class="btn !py-1" style="justify-content:center;text-align:center;width:100%;background:#f9731626;color:#f97316;border:1px solid #f9731666">🚫 Anular</button>`;
  const repBtns=(b,stg)=>b.status==='ANULADO'||stg==='ANULADO'?'<span class="bdg" style="color:#f87171;background:#ef44441f;border-color:#ef444466">🚫 ANULADO</span>'
    :stg==='ATENDIDO'?btn(b,'pedAvisoShow','📲 Avisar por WhatsApp','bg-emerald-500/20 text-emerald-400')
    :!pedCanWrite(b)?''
    :stg==='REPUESTOS'?btn(b,'pedTomar','▶ Tomar pedido','bg-blue-500 text-white')+anular(b)
    :stg==='PROCESO'?btn(b,'pedAtender','✅ Atendido','bg-emerald-500 text-slate-950')+btn(b,'pedTomar','📅 Fecha de llegada','bg-slate-700')+anular(b):'';
  const card=b=>{
    const p=b.ped,e=b.fleetId?eqOf(b.fleetId):{},stg=pedStage(p),S=PED_ST[stg],L=pedItemsOf(b),dd=cerrado(b)?null:pedDias(p),pr=PED_PRIO[Number(p.prio)||0]||PED_PRIO[0];
    const ev=[['📨 Enviado',pedFecha(p.sentAt)+(p.sentBy?' · '+p.sentBy:'')],['✔ V°B° supervisor',p.rcv&&p.rcv.sig?(pedFecha(p.rcv.date)+' · '+(p.rcv.name||'')):''],['📤 A repuestos',pedFecha(p.repAt)+(p.repBy?' · '+p.repBy:'')],['⚙️ En proceso',pedFecha(p.procAt)+(p.procBy?' · '+p.procBy:'')],['✅ Atendido',pedFecha(p.doneAt)+(p.doneBy?' · '+p.doneBy:'')],['🚫 Anulado',pedFecha(p.anulAt)+(p.anulBy?' · '+p.anulBy:'')+(p.anulNota?' · '+p.anulNota:'')]].filter(x=>x[1].trim()&&x[1].trim()!=='·');
    return `<div class="dcard" style="border-color:${S.c}77"><div class="flex justify-between items-start gap-2"><p class="font-semibold min-w-0"><b class="mono text-amber-400">${esc(p.num)}</b> <span class="text-xs text-slate-400">· ${esc(bkNo(b))}</span></p><span class="bdg" style="flex:none;color:${S.c};background:${S.c}1f;border-color:${S.c}66">${S.l}</span></div>
      <p class="text-sm mt-1">${esc(b.libre?(b.cc||b.uso||'Requerimiento libre'):e.code)} <span class="text-xs text-slate-400">${esc(e.category||'')}${b.proyecto?' · '+esc(b.proyecto):''}</span></p><p class="text-xs text-slate-400">Solicita: ${esc((b.elab||{}).name||b.detectedBy||'')}${p.area?' · '+esc(p.area):''}</p>${p.vbName&&stg==='ENVIADO'?`<p class="text-xs text-amber-400">Valida: ${esc(p.vbName)}</p>`:''}
      <div class="flex flex-wrap text-[11px] mt-1" style="column-gap:.75rem"><span style="color:rgb(${pr[1].join(',')})">● ${esc(pr[0])}</span>${dd?`<span class="${dd.vence?'text-red-400':'text-slate-400'}">${dd.vence?'⏰ ':''}Día ${dd.n} de ${dd.lim}${dd.vence?' · excedido':''}</span>`:''}${(p.eta||(p.rcv||{}).eta)&&!cerrado(b)?`<span class="text-slate-400">Llegada est. ${fmtD(p.eta||p.rcv.eta)}</span>`:''}</div>
      ${stp(p)}
      ${rd?`<div class="text-sm mt-2">${L.slice(0,3).map(m=>`<div style="display:flex;justify-content:space-between;gap:.75rem;padding:.2rem 0;border-top:1px dashed #94a3b866"><span class="min-w-0">${esc(m.m||m.np||'')}</span>${m.c!==''&&m.c!=null?`<b style="flex:none">${esc(m.c)} ${esc(m.u||'')}</b>`:''}</div>`).join('')}${L.length>3?`<p class="text-xs text-slate-400">… y ${L.length-3} más</p>`:''}</div>`:''}
      <details class="mt-2"><summary class="text-xs text-slate-300" style="cursor:pointer;min-height:32px;display:flex;align-items:center">📋 ${L.length} ítem${L.length>1?'s':''} y fechas</summary>
       <div class="mt-1 text-sm">${L.map((m,i)=>`<div style="display:flex;gap:.5rem;align-items:center;padding:.25rem 0;border-top:1px dashed #334155">${m.f?`<img src="${esc(m.f)}" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:.3rem;border:1px solid #475569;flex:none">`:'<span style="width:46px;flex:none"></span>'}<div class="min-w-0"><p>${i+1}. ${esc(m.m||'')}${m.c!==''&&m.c!=null?' · <b>'+esc(m.c)+'</b> '+esc(m.u||''):''}</p><p class="text-[11px] text-slate-400">${[m.np?'N° parte '+esc(m.np):'',m.mc?esc(m.mc):'',m.o?esc(m.o):''].filter(Boolean).join(' · ')}</p></div></div>`).join('')}</div>
       ${p.obs?`<p class="text-xs text-slate-300 mt-2">📝 ${esc(p.obs)}</p>`:''}
       <div class="mt-2 text-xs text-slate-400" style="display:grid;gap:.15rem">${ev.map(([l,v])=>`<span>${l}: <b class="text-slate-200">${esc(v)}</b></span>`).join('')}</div></details>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:.5rem;margin-top:.5rem"><button type="button" onclick="pedVerPdf('${b.id}')" class="btn bg-slate-700 !py-1" style="justify-content:center;text-align:center;width:100%">📄 Ver PDF</button>${rd?repBtns(b,stg):(b.libre&&b.status==='ANULADO'?'<span class="bdg" style="color:#f87171;background:#ef44441f;border-color:#ef444466">🚫 ANULADO</span>':b.libre?(stg==='ATENDIDO'?`<button type="button" onclick="pedAvisoShow('${b.id}')" class="btn bg-emerald-500/20 text-emerald-300 !py-1" style="justify-content:center;text-align:center;width:100%">📲 Compartir aviso</button>`:`<button type="button" onclick="pedAtender('${b.id}')" class="btn bg-emerald-500 text-slate-950 !py-1" style="justify-content:center;text-align:center;width:100%">✅ Atendido</button>`):`<button type="button" onclick="bkDetail('${b.id}')" class="btn bg-slate-700 !py-1">🔧 Ver backlog</button>`)}${b.libre&&stg==='ENVIADO'&&b.status!=='ANULADO'&&pedCanWrite(b)&&pedCanSign(b)?`<button type="button" onclick="pedSign('${b.id}')" class="btn bg-blue-500/20 text-blue-300 !py-1" style="justify-content:center;text-align:center;width:100%">✍️ Dar V°B°</button>`:''}${!rd&&b.libre&&b.status!=='ANULADO'&&pedCanWrite(b)&&esLogistica()?`<button type="button" onclick="pedLibAnular('${b.id}')" class="btn !py-1" style="justify-content:center;text-align:center;width:100%;background:#f9731626;color:#fdba74;border:1px solid #f9731666">🚫 Anular</button>`:''}${pedPuedeBorrar()&&(b.libre||pedCanWrite(b))?`<button type="button" onclick="pedBorrar('${b.id}')" class="btn bg-red-500/20 text-red-300 !py-1" style="justify-content:center;text-align:center;width:100%">🗑 Eliminar</button>`:''}</div></div>`;
  };
  const venc=all.filter(b=>{const d=cerrado(b)?null:pedDias(b.ped);return d&&d.vence}).length;
  el.innerHTML=`<div class="flex justify-between items-end gap-2 flex-wrap"><div><h2 class="text-lg font-bold">🚚 Requerimientos</h2><p class="text-xs text-slate-400">Pedidos de materiales y repuestos (${esc(P03.cod)}) y su estado actual</p></div><div class="flex gap-2 items-center flex-wrap">${venc?`<span class="bdg" style="color:#f87171;background:#ef44441f;border-color:#ef444466">⏰ ${venc} fuera de plazo</span>`:''}<button type="button" onclick="pedLibForm()" class="btn bg-amber-500 text-slate-950 !py-1">➕ Agregar requerimiento</button></div></div>
   <div class="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-2"><input class="inp" type="search" placeholder="Buscar pedido, equipo o repuesto…" value="${esc(pedF.q)}" oninput="pedF.q=this.value;renderPedKeep()" id="qped">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(6.5rem,1fr));gap:.35rem">${rd?chip('ATENDER','Por atender',all.filter(pedPorAtender).length)+chip('REPUESTOS','Nuevos',cnt('REPUESTOS'))+chip('PROCESO','En proceso',cnt('PROCESO'))+chip('ATENDIDO','Atendidos',cnt('ATENDIDO'))+chip('ENVIADO','Por V°B°',cnt('ENVIADO'))+(cnt('ANULADO')?chip('ANULADO','Anulados',cnt('ANULADO')):'')+chip('','Todos',all.length)
      :chip('','Todos',all.length)+chip('REPUESTOS','En repuestos',cnt('REPUESTOS'))+chip('PROCESO','En proceso',cnt('PROCESO'))+chip('PEND','Pendientes',all.filter(pedPend).length)+chip('ENVIADO','Por V°B°',cnt('ENVIADO'))+chip('APROBADO','Aprobados',cnt('APROBADO'))+chip('ATENDIDO','Atendidos',cnt('ATENDIDO'))+(cnt('ANULADO')?chip('ANULADO','Anulados',cnt('ANULADO')):'')}</div></div>
   <div class="grid gap-3 md:grid-cols-2">${list.map(card).join('')||(rd&&pedF.st==='ATENDER'&&!pedF.q?'<p class="text-sm text-slate-500 md:col-span-2">No tienes pedidos por atender. Aparecen aquí apenas el supervisor firma su V°B°.</p>':'')||'<p class="text-sm text-slate-500 md:col-span-2">No hay pedidos en esta vista todavía. Aparecen cuando el técnico envía un backlog con su pedido de materiales o se crea un requerimiento libre.</p>'}</div>`;
}
function renderPedKeep(){const a=document.activeElement,pos=a&&a.selectionStart;renderPed();const i=$('qped');if(i&&a&&a.id==='qped'){i.focus();try{i.setSelectionRange(pos,pos)}catch(_){}}}
async function pedVerPdf(id){
  const b=pedFind(id);if(!b||!b.ped||!b.ped.num)return;
  const P=await pedPdf(b);if(!P)return;const url=URL.createObjectURL(P.blob);
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold">📄 Pedido ${esc(b.ped.num)}</h3><p class="text-xs text-slate-400">${esc(P.name)}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div><div class="mt-3">${pdfBtns({blob:P.blob,name:P.name,url},{text:pedMsg(b)})}</div>`,'48rem');
}


/* ---------- Requerimiento libre: mismo formato SGIF-FOR-MTTO-03, sin backlog ni equipo obligatorio ----------
   Se guarda en la colección de backlogs con libre:true (no aparece en Backlogs, tablero ni reportes) y sigue el mismo flujo:
   Borrador → Por V°B° del supervisor → Aprobado → Enviado a repuestos → Atendido. */
var pedLibres=[];
const pedList=()=>[...backlogs,...pedLibres];
function pedFind(id){return backlogs.find(x=>x.id===id)||pedLibres.find(x=>x.id===id)}
function pedBack(id){const b=pedFind(id);if(b&&b.libre)pedLibDetail(id);else bkDetail(id)}
function pedLibForm(id){
  const old=id?pedLibres.find(x=>x.id===id):null;if(id&&!old)return;
  const b=old||{},p=b.ped||{};
  if(old&&pedStage(p)!=='BORRADOR'){note('Solo se puede editar mientras está en borrador.');return}
  const flotas=[...new Set(fleet.map(f=>String(f.category||'').trim()).filter(Boolean))].sort((a,c)=>a.localeCompare(c)),fl0=b.fleetId?String((eqOf(b.fleetId)||{}).category||'').trim():'',proj=[...new Set(pedList().map(x=>x.proyecto).filter(Boolean))];
  show(`<div class="flex justify-between items-start"><div><h3 class="font-bold text-lg">${old?'Editar requerimiento libre':'Nuevo requerimiento libre'}</h3><p class="text-xs text-slate-400">${esc(P03.cod)} · no necesita backlog</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <form onsubmit="pedLibSave(event,'${id||''}')" class="space-y-4 mt-3">
   ${fsec(1,'Datos del requerimiento',`<div class="g2">${field('proyecto','Proyecto',b.proyecto||'','list="dl-plproy" autocomplete="off"')}${field('date','Fecha de requerimiento *',p.date||today(),`required max="${today()}"`,'date')}</div>
     <datalist id="dl-plproy">${proj.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
     <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Requerido por *<input class="inp mt-1 font-normal" name="detectedBy" required maxlength="80" list="dl-solic" autocomplete="off" value="${esc(b.detectedBy||me.name)}" oninput="clearTimeout(window._bks);window._bks=setTimeout(()=>bkSigName(this.value),350)"></label>${stList('dl-solic',techList().map(u=>u.name))}
      <label class="block text-xs text-slate-400 font-semibold">Área solicitante<select class="inp mt-1 font-normal" name="area">${['','MANTENIMIENTO','OPERACIONES','LOGÍSTICA','SEGURIDAD'].map(o=>`<option ${o===(p.area||'MANTENIMIENTO')?'selected':''}>${o}</option>`).join('')}</select></label></div>
     <div class="g2"><label class="block text-xs text-slate-400 font-semibold">Flota<select class="inp mt-1 font-normal" name="flota" onchange="pedLibFlota(this.value)"><option value="">Seleccionar flota…</option>${flotas.map(c=>`<option value="${esc(c)}" ${c===fl0?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="block text-xs text-slate-400 font-semibold">Equipo<select class="inp mt-1 font-normal" name="fleetId"></select></label></div>
     ${field('cc','Centro de costos',b.cc||'','placeholder="Escribe el centro de costos" autocomplete="off"')}`)}
   ${fsec(2,'Pedido de materiales / repuestos · SGIF-FOR-MTTO-03',`<div id="rw-plparts"></div>
     <datalist id="dl-um">${['PZA','UND','GLN','LT','KG','M','JGO','CJA','PAR','SERV'].map(x=>`<option value="${x}">`).join('')}</datalist>
     <label class="block text-xs text-slate-400 font-semibold" style="margin-top:.6rem">Prioridad del pedido<select class="inp mt-1 font-normal" name="prio">${PED_PRIO.map((o,i)=>`<option value="${i}" ${String(i)===String(p.prio??0)?'selected':''}>${o[0]}</option>`).join('')}</select></label>
     <label class="block text-xs text-slate-400 font-semibold" style="margin-top:.6rem">Observaciones del pedido<textarea maxlength="1000" name="obs" rows="2" class="inp mt-1 font-normal" placeholder="Datos precisos para su mejor entendimiento (aplicación, medidas, urgencia, etc.)">${esc(p.obs||'')}</textarea></label>
     <p class="text-xs text-slate-400" style="margin-top:.5rem">📷 Agrega una foto de referencia por cada ítem: sale en el <b>Anexo fotográfico</b> del PDF. Los requerimientos deben contar con datos precisos, para su mejor entendimiento.</p>`)}
   ${fsec(3,'Firma y validación',`${pedVbSel(p)}${sigBox('Firma del solicitante')}<p class="text-[11px] text-slate-500">La firma se carga sola según el nombre escrito en «Requerido por».</p>`)}
   <p id="pl-err" class="text-xs text-red-400 hidden"></p>
   <div class="flex justify-end gap-2 pt-3 border-t border-slate-700 flex-wrap" style="position:sticky;bottom:-1rem;background:#1e293b;padding-bottom:1rem;margin-top:.75rem;z-index:5"><button type="button" onclick="hide()" class="btn bg-slate-700">Cancelar</button><button type="submit" value="save" class="btn bg-slate-600 text-white">💾 Guardar borrador</button><button type="submit" value="send" class="btn bg-amber-500 text-slate-950">📨 Guardar y enviar a validar</button></div></form>`,'48rem');
  pedLibFlota(fl0,b.fleetId);
  rwInit('plparts',pedItemsOf(b),[{k:'m',ph:'Descripción',f:2.4},{k:'np',ph:'N° de parte',f:1.1},{k:'mc',ph:'Marca',f:1},{k:'u',ph:'U/M',f:.7,list:'dl-um'},{k:'c',ph:'Cant.',f:.7,t:1},{k:'o',ph:'Observaciones',f:1.5},{k:'f',ph:'Foto',photo:1}],2);RW.plparts.card=true;RW.plparts.max=20;
  const s0=b.elab&&b.elab.sig&&nk(b.elab.name)===nk(b.detectedBy)?b.elab.sig:'';if(s0)sigInit(s0);else bkSigName(b.detectedBy||me.name);
}
// al elegir la flota se listan solo los equipos de esa flota
function pedLibFlota(fl,sel){const el=document.querySelector('#modal select[name=fleetId]');if(!el)return;
  const L=fl?[...fleet].filter(f=>String(f.category||'').trim()===fl).sort((a,c)=>String(a.code).localeCompare(String(c.code))):[];
  el.innerHTML=`<option value="">${fl?'Seleccionar equipo…':'Primero elige la flota'}</option>`+L.map(f=>`<option value="${esc(f.id)}" ${f.id===sel?'selected':''}>${esc(f.code)} · ${esc(f.brand||'')} ${esc(f.model||'')}</option>`).join('');el.disabled=!fl}
async function pedLibSave(ev,id){
  ev.preventDefault();const F=ev.target,f=Object.fromEntries(new FormData(F)),er=$('pl-err'),old=(id&&pedLibres.find(x=>x.id===id))||{},send=!!(ev.submitter&&ev.submitter.value==='send');
  const bad=m=>{er.textContent=m;er.classList.remove('hidden');er.scrollIntoView({block:'center'})};
  const items=rwGet('plparts').filter(x=>x.m||x.np);
  if(!items.length)return bad('Agrega al menos un material, repuesto o servicio al pedido.');
  const name=(f.detectedBy||'').trim();if(!name)return bad('Indica quién requiere el pedido.');
  if(!sig.drawn)return bad('Falta la firma del solicitante: escribe su nombre (si tiene firma registrada se carga sola) o firma en el recuadro.');
  const vs=F.vbUid,vbUid=vs?vs.value:((old.ped||{}).vbUid||''),vbName=vs?(vbUid?vs.selectedOptions[0].dataset.name:''):((old.ped||{}).vbName||'');
  if(vs&&send&&!vbUid)return bad('Elige quién validará el requerimiento.');
  try{if(vbUid)localStorage.setItem('pedVb',vbUid)}catch(_){}
  const date=f.date||today(),n={...old,id:id||'REQL-'+Date.now().toString().slice(-8),libre:true,num:'REQUERIMIENTO',status:old.status||'REGISTRADO',criticality:'P2',workType:BK_TYPE[0],component:'Requerimiento libre',system:'',description:'Requerimiento libre (SGIF-FOR-MTTO-03)',
    fleetId:f.fleetId||'',proyecto:(f.proyecto||'').trim(),uso:old.uso||'',cc:(f.cc||'').trim(),detectedBy:name,observationDate:date,
    elab:{name,date,sig:sigData()},solUid:old.solUid||(me&&me.uid)||'',parts:[],reqs:old.reqs||[],
    ped:{...(old.ped||{}),st:(old.ped||{}).st||'BORRADOR',date,area:f.area||'',prio:Number(f.prio)||0,obs:(f.obs||'').trim(),vbUid,vbName,items}};
  n.log=bkLog(old,id?'Requerimiento libre editado':'Requerimiento libre creado por '+(me?me.name:''));
  if(docBig(n))return bad('El requerimiento tiene demasiadas fotos o muy pesadas. Quita alguna e intenta otra vez.');
  F.querySelectorAll('button[type=submit]').forEach(x=>x.disabled=true);
  await put('backlogs',n);
  if(send){toast('Requerimiento guardado');pedSend(n.id,n)}else{toast('📝 Borrador guardado');pedLibDetail(n.id,n)}
}
function pedLibDetail(id,obj){
  const b=obj||pedFind(id);if(!b)return;const p=b.ped||{},stg=pedStage(p);
  show(`<div class="flex justify-between items-start gap-2"><div><h3 class="font-bold text-lg">Requerimiento <span class="mono text-amber-400">${esc(p.num||'')}</span></h3><p class="text-xs text-slate-400">${esc(P03.cod)}${b.proyecto?' · '+esc(b.proyecto):''}${b.uso?' · '+esc(b.uso):''}${b.cc?' · CC: '+esc(b.cc):''}</p><p class="text-xs text-slate-400">Requerido por ${esc(b.detectedBy||'')}${p.area?' · '+esc(p.area):''}</p></div><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <div class="mt-3">${pedCard(b)}</div>
  <div class="flex gap-2 flex-wrap mt-3">${stg==='BORRADOR'&&pedCanWrite(b)?`<button type="button" onclick="pedLibForm('${b.id}')" class="btn bg-slate-700">✏️ Editar</button>`:''}<button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600">Cerrar</button></div>`,'40rem');
}
function pedBorrar(id){
  const b=pedFind(id);if(!b||!pedPuedeBorrar()||(!b.libre&&!pedCanWrite(b)))return;
  const num=(b.ped||{}).num||'';
  ask('¿Eliminar el requerimiento '+num+'? '+(b.libre?'':'El backlog '+bkNo(b)+' no se borra. ')+'Esta acción no se puede deshacer.',()=>{
    if(!pedPuedeBorrar())return;
    if(b.libre)del('backlogs',id);
    else{ // pedido dentro de un backlog: se quita solo el requerimiento
      const reqs=(b.reqs||[]).filter(x=>x.id!=='PED'&&x.num!==num);
      const status=b.status==='ESPERA_REPUESTOS'&&!reqs.some(rqPend)?'PLANIFICADO':b.status;
      pedPatch(b,{ped:{items:[]},parts:[],reqs,rqMain:b.rqMain===num?'':b.rqMain||'',log:bkLog(b,'Requerimiento '+num+' eliminado por '+me.name),...(status!==b.status?{status}:{})});
    }
    hide();toast('🗑 Requerimiento '+num+' eliminado');
  });
}


/* ---------- Atendido: aviso llamativo a supervisores + WhatsApp ---------- */
function pedAtender(id){
  const b=pedFind(id);if(!b)return;const p=b.ped||{},stg=pedStage(p);
  if(!pedPuedeAtender()){note('Solo el responsable de repuestos, el supervisor o el jefe pueden marcar el requerimiento como atendido.');return}
  if(stg==='ATENDIDO'){pedAvisoShow(id);return}
  if(isRep()&&stg!=='PROCESO'){note('Primero toma el pedido.');return}
  if(!['APROBADO','REPUESTOS','PROCESO'].includes(stg)){note('El requerimiento aún no tiene V°B° del supervisor.');return}
  ask('¿Marcar el requerimiento '+(p.num||'')+' como ATENDIDO (repuestos recibidos)? Se alertará a los supervisores.',()=>pedDone(id),'Atendido','bg-emerald-500 text-slate-950');
}
function pedAvisoText(b){
  const p=b.ped||{},uso=b.uso||b.cc||'',who=(b.elab||{}).name||b.detectedBy||'',f=fmtD((p.doneAt||new Date().toISOString()).slice(0,10));
  const e=b.fleetId?eqOf(b.fleetId):null,equipo=e&&e.code!=='N/A'?e.code+(e.category?' · '+e.category:''):'',L=pedItemsOf(b);
  const lista=L.slice(0,15).map((m,i)=>(i+1)+'. '+(m.m||'')+(m.np?' ['+m.np+']':'')+(m.c!==''&&m.c!=null?' x '+m.c+' '+(m.u||''):'')).join('\n')+(L.length>15?'\n… y '+(L.length-15)+' más':'');
  return '✅ *REQUERIMIENTO ATENDIDO*\n━━━━━━━━━━━━━━\n📋 Pedido: '+(p.num||'')+'\n'+(equipo?'🚜 Equipo: '+equipo+'\n':'')+(uso?'🔖 Uso específico: '+uso+'\n':'')+(b.proyecto?'🏢 Proyecto: '+b.proyecto+'\n':'')+'👤 Solicitado por: '+who+'\n📅 Atendido el: '+f+(lista?'\n🔩 Repuestos:\n'+lista:'')+'\n━━━━━━━━━━━━━━\n📌 Estado: Los repuestos ya se encuentran disponibles en almacén. Por favor, coordinar su recojo.';
}
function pedAvisoShow(id,obj){
  const b=obj||pedFind(id);if(!b||!b.ped)return;const p=b.ped,text=pedAvisoText(b);
  show(`<div style="text-align:center;padding:.5rem .25rem">
   <div style="font-size:54px;line-height:1;animation:pedpulse 1s infinite">📦✅</div>
   <h3 class="font-bold text-xl mt-2" style="color:#34d399">¡PEDIDO ATENDIDO!</h3>
   <p class="text-sm mt-1">Requerimiento <b class="mono text-amber-400">${esc(p.num||'')}</b> · repuestos recibidos</p>
   <p class="text-xs text-slate-400 mt-1">Se alertó a los supervisores dentro de Mantify. Compártelo también por WhatsApp:</p>
   <div class="grid gap-2 mt-4"><a class="btn bg-emerald-500 text-slate-950 text-center" style="text-decoration:none;font-size:1.05rem" target="_blank" rel="noopener" href="${pedWaUrl(text)}">📲 Compartir por WhatsApp</a>
   <button type="button" onclick="hide()" class="btn bg-slate-800 border border-slate-600">Cerrar</button></div></div>`,'26rem');
}
const _pedSeen=new Set();
function pedAlertCheck(){
  if(!me||typeof backlogs==='undefined'||document.getElementById('ped-alert'))return;
  const mine=n=>n&&(n===me.name);
  const b=backlogs.find(x=>{const a=x.ped&&x.ped.alert;if(!a||_pedSeen.has(x.id)||(a.seen||{})[me.uid]||a.byUid===me.uid)return false;
    if(Date.now()-new Date(a.at).getTime()>3*864e5)return false;
    return isSup()||mine((x.elab||{}).name)||mine(x.detectedBy)});
  if(!b)return;
  if(!document.getElementById('ped-alert-css')){const st=document.createElement('style');st.id='ped-alert-css';st.textContent='@keyframes pedpulse{0%,100%{transform:scale(1)}50%{transform:scale(1.18)}}@keyframes pedglow{0%,100%{box-shadow:0 0 0 0 #34d39988,0 10px 40px #000a}50%{box-shadow:0 0 0 14px #34d39900,0 10px 40px #000a}}';document.head.appendChild(st)}
  const p=b.ped,text=pedAvisoText(b),d=document.createElement('div');d.id='ped-alert';
  d.style.cssText='position:fixed;inset:0;z-index:95;background:#000c;display:flex;align-items:center;justify-content:center;padding:1rem';
  d.innerHTML=`<div style="max-width:26rem;width:100%;border-radius:1rem;border:2px solid #34d399;background:linear-gradient(160deg,#064e3b,#0f172a);padding:1.25rem;text-align:center;animation:pedglow 1.4s infinite">
   <div style="font-size:60px;line-height:1;animation:pedpulse 1s infinite">🚨📦</div>
   <h3 style="font-size:1.35rem;font-weight:800;color:#6ee7b7;margin-top:.5rem">¡REQUERIMIENTO ATENDIDO!</h3>
   <p style="margin-top:.4rem;font-size:.95rem">Llegaron los repuestos del pedido <b class="mono" style="color:#fbbf24">${esc(p.num||'')}</b></p>
   <p style="font-size:.8rem;color:#a7f3d0;margin-top:.25rem">${esc(b.cc||b.uso||'')}${b.proyecto?' · '+esc(b.proyecto):''}<br>Solicitó: ${esc((b.elab||{}).name||b.detectedBy||'')}<br>Atendido por ${esc(p.alert.by||'')}</p>
   <div style="display:grid;gap:.5rem;margin-top:1rem"><a class="btn bg-emerald-500 text-slate-950 text-center" style="text-decoration:none" target="_blank" rel="noopener" href="${pedWaUrl(text)}">📲 Compartir por WhatsApp</a>
   <button type="button" id="ped-alert-ok" class="btn bg-slate-800 border border-slate-600">Entendido</button></div></div>`;
  document.body.appendChild(d);
  try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(_){}
  try{const C=new (window.AudioContext||window.webkitAudioContext)(),o=C.createOscillator(),g=C.createGain();o.connect(g);g.connect(C.destination);o.frequency.value=880;g.gain.value=.15;o.start();o.stop(C.currentTime+.25)}catch(_){}
  document.getElementById('ped-alert-ok').onclick=()=>{_pedSeen.add(b.id);d.remove();
    try{pedPatch(b,{['ped.alert.seen.'+me.uid]:new Date().toISOString()})}catch(_){}
    setTimeout(pedAlertCheck,300)};
}

// Enlace de WhatsApp: en iPhone/Android abre la app directo (conserva bien los emojis); en PC usa api.whatsapp.com
function pedWaUrl(text){
  const t=encodeURIComponent(text);
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)?'whatsapp://send?text='+t:'https://api.whatsapp.com/send?text='+t;
}

function pedLibAnular(id){
  const b=pedFind(id);if(!b||!esLogistica())return;
  ask('¿Anular el requerimiento '+((b.ped||{}).num||'')+'? Quedará marcado como ANULADO.',()=>{put('backlogs',{...b,status:'ANULADO',log:bkLog(b,'Requerimiento '+((b.ped||{}).num||'')+' anulado por '+me.name)});toast('🚫 Requerimiento anulado')},'Anular','bg-orange-500 text-slate-950');
}

// contador de pedidos nuevos en el menú del responsable de repuestos
function pedNuevos(){return isRep()?pedAll().filter(b=>pedStage(b.ped)==='REPUESTOS'&&b.status!=='ANULADO').length:0}
function pedBadge(){
  const ic=document.querySelector('#t-ped .ic');if(!ic)return;
  const n=pedNuevos();
  ic.innerHTML='🚚'+(n?`<span class="bdg" style="border-width:1px;background:#7e22ce;color:#fff;border-color:#7e22ce;position:absolute;top:-6px;left:60%;font-size:10px;padding:0 5px;line-height:15px">${n}</span>`:'');
  ic.style.position='relative';
}
const pedPend=b=>!['ATENDIDO','ANULADO'].includes(pedStage(b.ped))&&b.status!=='ANULADO';
