/* =====================================================================
   HOJAS DE PARADA · PDF (formato SGG-FOR-MTTO-41) y envío del documento
   - Misma distribución que el Excel: encabezado, N° parada, código, responsable, turno, datos de parada,
     motivo, síntoma, sistema, tareas adicionales (estado), recomendaciones, observaciones y control de
     inicio y cierre con firmas y V°B°.
   - Después: datos complementarios de la gestión, registro de ejecución por actividad, historial de relevos y
     ANEXO FOTOGRÁFICO – EVIDENCIAS DE EJECUCIÓN (por actividad, ANTES / DESPUÉS, sin límite de fotos).
   Se carga ANTES de app.js: aquí solo hay declaraciones.
   ===================================================================== */
const hpMailMode=()=>(window.HP_MAIL&&window.HP_MAIL.mode)||'mailto';
const HP_AE_FILL={EJECUTADA:[198,239,206],PENDIENTE:[255,235,156],EN_PROCESO:[189,215,238],PARCIAL:[221,205,240],REPROGRAMADA:[252,213,180],NO_EJECUTADA:[255,199,206]};
const hpIsoD=t=>{if(!t)return '';const d=new Date(t),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};

// recuadro de firmas con nombre, cargo, fecha y hora
function hpSigBlock(K,cols){
  const {M,CW}=K,n=cols.length,w=1/n,N=HP.navy,W=[255,255,255];K.need(48);
  K.row(cols.map(c=>({v:c.h,w,fill:N,fc:W,b:true,al:'center',sz:6.8})),5.2);
  const yf=K.y(),hf=K.row(cols.map(c=>({v:c.sig?'':(c.pend||'PENDIENTE DE FIRMA'),w,al:'center',fc:[150,155,165],sz:6.6})),20);
  cols.forEach((c,i)=>{if(c.sig)K.fit(c.sig,M+i*CW/n+2,yf+1,CW/n-4,hf-2)});
  K.row(cols.map(c=>({v:(c.name||'')+(c.pos?' - '+c.pos:''),w,al:'center',sz:6.8,b:true})),5);
  K.row(cols.map(c=>({v:c.dt||'',w,al:'center',sz:6.6})),5);
}
// cuadrícula de fotos (2 por fila) con numeración, clasificación, descripción, fecha/hora y usuario
function hpPhotoGrid(K,list,ctr,defDesc){
  const {doc,CW,M,t}=K,w=CW/2,ih=62,ch=11.5;
  for(let i=0;i<list.length;i+=2){
    K.need(ih+ch+1.5);const y=K.y();
    [0,1].forEach(j=>{const p=list[i+j];if(!p)return;const x=M+j*w;ctr.n++;
      doc.setDrawColor(110,120,135);doc.setLineWidth(.2);doc.rect(x,y,w,ih);K.fit(p.data,x+2,y+2,w-4,ih-4);
      doc.setFillColor(...PDFC.lab);doc.rect(x,y+ih,w,ch,'FD');doc.setTextColor(...PDFC.tx);
      doc.setFont('helvetica','bold');doc.setFontSize(6.8);doc.text(t('FOTO '+String(ctr.n).padStart(2,'0')+'  |  '+(p.tipo==='RELEVO'?'RELEVO':p.tipo==='DESPUES'?'DESPUÉS':'ANTES')+(p.actN?'  |  ACTIVIDAD '+hpNn(p.actN):'')),x+2,y+ih+3.4);
      doc.setFont('helvetica','normal');doc.setFontSize(6.4);
      const ds=doc.splitTextToSize(t(p.desc||defDesc||''),w-4)[0]||'';doc.text(ds,x+2,y+ih+6.6);
      doc.text(t(hpTs(p.ts)+'  |  '+(p.by||'')),x+2,y+ih+9.6)});
    K.gap(ih+ch);
  }
}

function hpPdfBody(K,h,D,logo){
  const {lab,val,chk,doc,M,CW,t}=K,N=HP.navy,W=[255,255,255],e=hpEq(h),f=h.firmas||{},img=k=>hpSigImg(D.firmas,f[k]);
  const bar=(s)=>K.row([{v:s,w:1,fill:N,fc:W,b:true,al:'center',sz:7.6}],5.4);
  const th=(a,w)=>({v:a,w,fill:N,fc:W,b:true,al:'center',sz:7});
  const nb=w=>({v:'',w,nb:true});
  // Encabezado: logo | título | código, vigencia y versión
  const y0=K.y(),hh=K.row([{v:'',w:.24},{v:HP.tit,w:.52,b:true,al:'center',sz:9.6},{v:'',w:.24}],17);
  if(logo)K.fit(logo,M+2,y0+1.5,CW*.24-4,hh-3);
  const xr=M+CW*.76,wr=CW*.24;doc.setDrawColor(110,120,135);doc.setLineWidth(.2);
  [[HP.cod,1,8],['VIGENTE DESDE: '+HP.vig,0,6.6],['Versión: '+HP.ver,0,6.6]].forEach(([tx,b,fz],i)=>{const yy=y0+i*hh/3;doc.rect(xr,yy,wr,hh/3);doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(fz);doc.setTextColor(...PDFC.tx);doc.text(tx,xr+wr/2,yy+hh/6+1,{align:'center'})});
  K.gap(2);
  K.row([lab('FLOTA:',.1),val(h.flota||e.category||'',.3,'center'),nb(.3),{v:'N° PARADA',w:.14,lab:true,fc:[200,0,0],al:'center'},{v:h.num,w:.16,al:'center',b:true,fc:[200,0,0],sz:8.5}],6);
  K.row([lab('CÓDIGO:',.1),{...val(h.equipoCod||e.code,.3,'center'),b:true},nb(.1),lab('INDICAR PROVEEDOR:',.2),val(h.proveedor||'',.3,'center')],6);
  K.row([lab('RESPONSABLE:',.15),lab('EMPRESA',.12),chk(h.resp!=='PROVEEDOR',.05),lab('PROVEEDOR',.12),chk(h.resp==='PROVEEDOR',.05),nb(.06),lab('TURNO:',.1),lab('DIA',.08),chk(h.turnoAp!=='NOCHE',.05),lab('NOCHE',.08),chk(h.turnoAp==='NOCHE',.05),nb(.09)],6);
  K.gap(1.5);bar('DATOS DE PARADA');
  K.row([lab('FECHA',.12),val(fmtD(h.fecha),.2,'center'),nb(.04),lab('HORA',.1),val(h.hora||'',.16,'center'),nb(.04),lab('HORÓMETRO',.14),val(h.horom!==''&&h.horom!=null?fmtH(h.horom):'',.2,'center')],6.4);
  K.gap(1.5);bar('MOTIVO DE PARADA');
  K.row([lab('MOTIVO DE PARADA:',.16),...K.pairs(HP_MOT.slice(0,7),h.motivo,.08,.035),nb(.035)]);
  K.row([nb(.16),...K.pairs(HP_MOT.slice(7,9),h.motivo,.2,.04),lab('OTRO:',.08),chk(h.motivo==='OTRO',.04),val(h.motivo==='OTRO'?h.motOtro:'',.2),nb(.04)]);
  K.row([lab('SÍNTOMA (en caso de MCI, MCP, MANTTO. PREDICTIVO, MEJORATIVO):',.3),val(HP_SINT.includes(h.motivo)?h.sintoma:'',.7)],6);
  const sel=h.sistemas||[];
  for(let i=0;i<HP_SIS.length;i+=5){const it=HP_SIS.slice(i,i+5).map(x=>[x,x]),c=K.pairs(it,sel,.14,.04);while(c.length<10)c.push(nb(.09));K.row([i?{v:'',w:.1,lab:true}:lab('SISTEMA',.1),...c])}
  if(sel.includes('OTRO')&&h.sisOtro)K.row([lab('OTRO SISTEMA:',.1),val(h.sisOtro,.9)]);
  K.gap(2);
  // Tareas adicionales a ejecutar (con su estado)
  const acts=hpActs(h);
  K.row([th('ITEM',.07),th('TAREAS ADICIONALES A EJECUTAR',.73),th('ESTADO',.2)],5);
  const nA=Math.max(12,acts.length);
  for(let i=0;i<nA;i++){const a=acts[i],st=a?(a.estado||'PENDIENTE'):'';
    K.row([val(i+1,.07,'center'),val(a?(a.extra?'(Adicional) ':'')+a.desc:'',.73),{v:a?HP_AE[st].l:'',w:.2,al:'center',sz:6.6,fill:a?HP_AE_FILL[st]:null}],4.6)}
  K.gap(2);
  K.row([th('ITEM',.07),th('RECOMENDACIONES TÉCNICAS',.93)],5);
  const rc=h.recs||[],nR=Math.max(12,rc.length);
  for(let i=0;i<nR;i++)K.row([val(i+1,.07,'center'),val(rc[i]||'',.93)],4.6);
  K.gap(2);bar('OBSERVACIONES GENERALES');
  K.row([{...val(h.obs||'',1),top:1}],24);
  // Control de inicio y cierre
  K.need(130);K.gap(2);bar('CONTROL DE INICIO Y CIERRE DE LA ACTIVIDAD');K.gap(1.5);
  const c=h.cierre||{},itec=f.ini_tec,isup=f.ini_sup,ftec=f.fin_tec,fsup=f.fin_sup,gp=nb(.04);
  K.row([{v:'INICIO DE LA ACTIVIDAD – RESPONSABLE DE LA APERTURA',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.6},gp,{v:'CIERRE DE LA ACTIVIDAD – RESPONSABLE DE LA CONCLUSIÓN',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.6}],5.4);
  const two=(l1,a,l2,b,mh)=>K.row([lab(l1,.14),val(a,.34),gp,lab(l2,.14),val(b,.34)],mh||5.4);
  two('FECHA',fmtD(h.fecha),'FECHA DE CIERRE',c.fecha?fmtD(c.fecha):'');
  two('HORA',h.hora||'','HORA DE CIERRE',c.hora||'');
  two('HORÓMETRO',h.horom!==''&&h.horom!=null?fmtH(h.horom):'','HORÓMETRO FINAL',c.horom!==''&&c.horom!=null?fmtH(c.horom):'');
  two('RESPONSABLE',itec?itec.name:hpTecs(h),'RESPONSABLE',ftec?ftec.name:'');
  two('CARGO',itec?(itec.pos||hpRoleL(itec.role)):((h.tecs||[])[0]||{}).pos||'','CARGO',ftec?(ftec.pos||hpRoleL(ftec.role)):'');
  const y1=K.y(),hf=K.row([lab('FIRMA:',.14),{v:itec?'':'ESPACIO PARA FIRMA',w:.34,al:'center',fc:[150,155,165],sz:6.6},gp,lab('FIRMA:',.14),{v:ftec?'':'ESPACIO PARA FIRMA',w:.34,al:'center',fc:[150,155,165],sz:6.6}],22);
  if(itec&&img('ini_tec'))K.fit(img('ini_tec'),M+CW*.14+2,y1+1,CW*.34-4,hf-2);
  if(ftec&&img('fin_tec'))K.fit(img('fin_tec'),M+CW*.66+2,y1+1,CW*.34-4,hf-2);
  K.row([lab('FECHA Y HORA DE FIRMA',.14),val(itec?hpTs(itec.at):'',.34),gp,lab('FECHA Y HORA DE FIRMA',.14),val(ftec?hpTs(ftec.at):'',.34)],5.4);
  K.gap(2);
  K.row([{v:'V°B° JEFE / SUPERVISOR DE MANTENIMIENTO / INICIO',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.6},gp,{v:'V°B° JEFE / SUPERVISOR DE MANTENIMIENTO / CIERRE',w:.48,fill:N,fc:W,b:true,al:'center',sz:6.6}],5.4);
  two('NOMBRE',isup?isup.name:(h.supName||''),'NOMBRE',fsup?fsup.name:'');
  two('CARGO',isup?(isup.pos||hpRoleL(isup.role)):(h.supPos||''),'CARGO',fsup?(fsup.pos||hpRoleL(fsup.role)):'');
  const y2=K.y(),hf2=K.row([lab('FIRMA:',.14),{v:isup?'':'PENDIENTE DE V°B°',w:.34,al:'center',fc:[150,155,165],sz:6.6},gp,lab('FIRMA:',.14),{v:fsup?'':'PENDIENTE DE V°B°',w:.34,al:'center',fc:[150,155,165],sz:6.6}],22);
  if(isup&&img('ini_sup'))K.fit(img('ini_sup'),M+CW*.14+2,y2+1,CW*.34-4,hf2-2);
  if(fsup&&img('fin_sup'))K.fit(img('fin_sup'),M+CW*.66+2,y2+1,CW*.34-4,hf2-2);
  two('FECHA',isup?fmtD(hpIsoD(isup.at)):'','FECHA',fsup?fmtD(hpIsoD(fsup.at)):'');
  two('HORA',isup?hpTs(isup.at).slice(11):'','HORA',fsup?hpTs(fsup.at).slice(11):'');

  /* ---- Información complementaria de la gestión digital (fuera del formato original) ---- */
  K.need(70);K.gap(3);bar('DATOS COMPLEMENTARIOS DE LA GESTIÓN');
  const ap=h.apertura||{},v=h.verif||{};
  K.row([lab('ÁREA DE TRABAJO',.18),val(h.area||'',.32),lab('SISTEMA / COMPONENTE',.2),val(h.componente||'',.3)],5.6);
  K.row([lab('PRIORIDAD',.18),val(h.prioridad||'',.32,'center'),lab('ESTADO DE LA HOJA',.2),val(HP_ST[h.status].l,.3,'center')],5.6);
  K.row([lab('ABIERTA POR',.18),val((ap.name||'')+(ap.role?' ('+hpRoleL(ap.role)+')':''),.32),lab('FECHA Y HORA DE APERTURA',.2),val(hpTs(ap.at),.3,'center')],5.6);
  K.row([lab('SUPERVISOR RESPONSABLE',.18),val(h.supName||'',.32),lab('TÉCNICO(S) RESPONSABLE(S)',.2),val(hpTecs(h),.3)],5.6);
  K.row([lab('FECHA DE EJECUCIÓN',.18),val(h.fechaProg?fmtD(h.fechaProg):'',.32,'center'),lab('TURNO ASIGNADO',.2),val(h.turno||'',.3,'center')],5.6);
  K.row([lab('DESCRIPCIÓN DE LA ACTIVIDAD',.18),{...val(h.descripcion||'',.82),top:1}],12);
  if(h.obsSup)K.row([lab('OBSERVACIONES DEL SUPERVISOR',.18),{...val(h.obsSup,.82),top:1}],8);
  if(c.tecObs)K.row([lab('OBSERVACIONES DEL TÉCNICO (CIERRE)',.18),{...val(c.tecObs,.82),top:1}],8);
  if(v.obs)K.row([lab('OBSERVACIONES FINALES (SUPERVISOR)',.18),{...val(v.obs,.82),top:1}],8);
  if(h.status==='ANULADA'&&h.anulacion)K.row([lab('ANULACIÓN',.18),{...val(h.anulacion.motivo+' ('+h.anulacion.by+', '+hpTs(h.anulacion.at)+')',.82),top:1}],8);
  K.gap(2);
  K.need(30);bar('REGISTRO DE EJECUCIÓN POR ACTIVIDAD');
  K.row([th('N°',.06),th('DESCRIPCIÓN DEL TRABAJO',.28),th('RESPONSABLE',.14),th('INICIO',.13),th('TÉRMINO',.13),th('ESTADO',.1),th('OBSERVACIONES / JUSTIFICACIÓN',.16)],5);
  if(!acts.length)K.row([{v:'Sin actividades registradas',w:1,al:'center',sz:6.8}],5);
  acts.forEach((a,i)=>K.row([val(hpNn(i+1),.06,'center'),{...val((a.extra?'(AÑADIDA DURANTE LA EJECUCIÓN) ':'')+a.desc,.28),sz:6.4},{...val((a.resp||{}).name||'',.14),sz:6.4},{...val(hpDT(a.ini),.13,'center'),sz:6.4},{...val(hpDT(a.fin),.13,'center'),sz:6.4},{v:HP_AE[a.estado||'PENDIENTE'].l,w:.1,al:'center',sz:6,fill:HP_AE_FILL[a.estado||'PENDIENTE']},{...val([a.obs,a.just&&('Just.: '+a.just)].filter(Boolean).join(' | '),.16),sz:6.2}],5));
  K.gap(2);
  // Historial de relevos
  const R=hpRels(h);K.need(30);bar('HISTORIAL DE RELEVOS DE GUARDIA');
  if(!R.length)K.row([{v:'SIN RELEVOS DE GUARDIA REGISTRADOS',w:1,al:'center',sz:6.8}],5.4);
  R.forEach(r=>{
    K.need(80);K.gap(1);K.row([{v:'RELEVO N° '+r.n+'  |  '+hpTs(r.ts)+'  |  TURNO '+r.turnoSal+(r.turnoEnt?' → '+r.turnoEnt:'')+'  |  '+(r.estado==='RECIBIDO'?'RECIBIDO '+hpTs(r.recibidoAt):'PENDIENTE DE RECEPCIÓN'),w:1,fill:PDFC.lab,b:true,al:'left',sz:6.8}],5.4);
    K.row([lab('SUPERVISOR SALIENTE',.2),val(r.supSal.name,.3),lab('SUPERVISOR ENTRANTE',.2),val(r.supEnt?r.supEnt.name:'Pendiente',.3)],5.4);
    K.row([lab('TÉCNICOS SALIENTES',.2),val((r.tecsSal||[]).map(x=>x.name).join(', '),.3),lab('TÉCNICOS ENTRANTES',.2),val((r.tecsEnt||[]).map(x=>x.name).join(', '),.3)],5.4);
    const L=(k)=>(r.snap||[]).filter(a=>k.includes(a.estado)).map(a=>hpNn(a.n)+'. '+a.desc+(a.obs?' ('+a.obs+')':'')+(a.just?' [Just.: '+a.just+']':'')).join('\n');
    K.row([lab('ACTIVIDADES EJECUTADAS',.2),{...val(L(['EJECUTADA'])||'-',.8),top:1}],5.4);
    K.row([lab('PARCIALMENTE EJECUTADAS',.2),{...val(L(['PARCIAL','EN_PROCESO'])||'-',.8),top:1}],5.4);
    K.row([lab('ACTIVIDADES PENDIENTES',.2),{...val(L(['PENDIENTE','REPROGRAMADA','NO_EJECUTADA'])||'-',.8),top:1}],5.4);
    K.row([lab('CONDICIONES DEL EQUIPO',.2),{...val(r.condEquipo,.8),top:1}],5.4);
    K.row([lab('CONDICIONES DE SEGURIDAD',.2),{...val(r.seguridad,.8),top:1}],5.4);
    if(r.obs)K.row([lab('OBSERVACIONES',.2),{...val(r.obs,.8),top:1}],5.4);
    if(r.recom)K.row([lab('RECOMENDACIONES SIGUIENTE TURNO',.2),{...val(r.recom,.8),top:1}],5.4);
    if(r.obsEnt)K.row([lab('OBSERV. DE RECEPCIÓN',.2),{...val(r.obsEnt,.8),top:1}],5.4);
    hpSigBlock(K,[{h:'FIRMA SUPERVISOR SALIENTE',sig:hpSigImg(D.firmas,r.firmaSal),name:r.firmaSal&&r.firmaSal.name,pos:r.firmaSal&&r.firmaSal.pos,dt:r.firmaSal?hpTs(r.firmaSal.at):''},
      {h:'FIRMA SUPERVISOR ENTRANTE',sig:hpSigImg(D.firmas,r.firmaEnt),name:r.firmaEnt&&r.firmaEnt.name,pos:r.firmaEnt&&r.firmaEnt.pos,dt:r.firmaEnt?hpTs(r.firmaEnt.at):'',pend:'PENDIENTE DE RECEPCIÓN'}]);
  });

  /* ---- ANEXO FOTOGRÁFICO: por actividad, ANTES y DESPUÉS ---- */
  K.newPage();bar('ANEXO FOTOGRÁFICO – EVIDENCIAS DE EJECUCIÓN');K.gap(1.5);
  const ctr={n:0},F=D.fotos,SUB=(s,fill)=>K.row([{v:s,w:1,fill:fill||[235,240,247],b:true,al:'left',sz:7}],5.2);
  if(!acts.length&&!F.length)K.row([{v:'Sin evidencias fotográficas registradas',w:1,al:'center',sz:7}],6);
  acts.forEach((a,i)=>{
    const an=F.filter(x=>x.actId===a.id&&x.tipo==='ANTES'),de=F.filter(x=>x.actId===a.id&&x.tipo==='DESPUES');
    K.need(26);K.row([{v:'ACTIVIDAD '+hpNn(i+1)+': '+a.desc+(a.extra?'  (añadida durante la ejecución)':''),w:1,fill:PDFC.lab,b:true,al:'left',sz:7.2}],6);
    SUB('EVIDENCIAS ANTES ('+an.length+')');if(an.length)hpPhotoGrid(K,an,ctr,'Evidencia ANTES - actividad '+hpNn(i+1));else K.row([{v:'Sin fotografías ANTES',w:1,sz:6.6,fc:[130,135,145]}],4.6);
    SUB('EVIDENCIAS DESPUÉS ('+de.length+')');if(de.length)hpPhotoGrid(K,de,ctr,'Evidencia DESPUÉS - actividad '+hpNn(i+1));else K.row([{v:'Sin fotografías DESPUÉS',w:1,sz:6.6,fc:[130,135,145]}],4.6);
    K.gap(2);
  });
  R.forEach(r=>{const ph=F.filter(x=>x.relId===r.id);if(!ph.length)return;K.need(26);K.row([{v:'RELEVO N° '+r.n+': ESTADO ACTUAL DEL EQUIPO ('+ph.length+')',w:1,fill:PDFC.lab,b:true,al:'left',sz:7.2}],6);hpPhotoGrid(K,ph,ctr,'Estado del equipo al relevo N° '+r.n);K.gap(2)});
}

// Genera el PDF de una hoja (lee fotos y firmas de esa hoja)
async function hpPdf(h){
  const [D,logo]=await Promise.all([hpLoadAll(h.id),f40Logo()]);const K=pdfKit({s:1});if(!K)return null;
  hpPdfBody(K,h,D,logo);
  const {doc,W,t}=K,n=doc.getNumberOfPages(),e=hpEq(h);
  for(let p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(110,120,135);doc.text(t(HP.cod+'  |  '+h.num+'  |  '+(h.equipoCod||e.code)+'  |  '+HP_ST[h.status].l+'  |  Página '+p+' de '+n),W/2,292,{align:'center'})}
  return{blob:doc.output('blob'),name:String(HP.cod+'_'+h.num+'_'+(h.equipoCod||e.code)+'.pdf').replace(/[^A-Za-z0-9_.-]/g,'_'),pages:n};
}

/* ---------- Diálogo del documento: descargar, visualizar, compartir y enviar ---------- */
let hpPdfCur=null;
async function hpMakePdf(id){
  const h=hpById(id);if(!h)return;hpDetId=hpDetId===id?id:null;
  show(`<h3 class="font-bold text-lg">📄 Generando ${esc(h.num)}…</h3><p class="text-sm text-slate-400 mt-2">Armando el formato ${HP.cod} con firmas, historial de relevos y anexo fotográfico. Puede tardar unos segundos si hay muchas fotos.</p>`);
  let P=null;try{P=await hpPdf(h)}catch(e){console.error(e);note('No se pudo generar el PDF: '+((e&&e.message)||e));return}
  if(!P){hide();return}hpPdfCur={id,...P,url:URL.createObjectURL(P.blob)};hpSendDlg(id,true);
}
function hpSendDlg(id,ready){
  if(!ready||!hpPdfCur||hpPdfCur.id!==id){return hpMakePdf(id)}
  const h=hpById(id),P=hpPdfCur,D=hpDest(),canShare=(()=>{try{return !!(navigator.canShare&&navigator.canShare({files:[new File([P.blob],P.name,{type:'application/pdf'})]}))}catch(_){return false}})();
  const env=(h.envios||[]).slice().reverse();
  show(`<h3 class="font-bold text-emerald-400">📄 Hoja de parada lista</h3><p class="text-xs text-slate-400 mb-3">${esc(P.name)} · ${P.pages} página(s) · ${(P.blob.size/1048576).toFixed(1)} MB</p>
  <div class="grid gap-2"><a href="${P.url}" download="${esc(P.name)}" onclick="hpEnvio('${id}','descarga')" class="btn bg-amber-500 text-slate-950 text-center" style="text-decoration:none">⬇️ Descargar PDF</a>
   <a href="${P.url}" target="_blank" rel="noopener" class="btn bg-slate-700 text-center" style="text-decoration:none">🔍 Visualizar en una pestaña nueva</a>${canShare?`<button type="button" onclick="hpShare('${id}')" class="btn bg-emerald-500 text-slate-950">📲 Compartir (WhatsApp, correo…)</button>`:''}</div>
  <div class="fsec mt-3"><p class="font-semibold">✉️ Enviar por correo electrónico</p>
   ${D.length?`<p class="text-xs text-slate-400 mt-1">Destinatarios autorizados por la empresa:</p><div class="space-y-1 mt-1">${D.map(d=>`<label class="hp-rd" style="width:100%"><input type="checkbox" name="hpdest" value="${esc(d.email)}" data-n="${esc(d.name)}"><span>${esc(d.name)} <small class="mono">${esc(d.email)}</small></span></label>`).join('')}</div>`:'<p class="text-xs text-amber-400 mt-1">No hay destinatarios configurados. El jefe de mantenimiento o el planner pueden registrarlos en Hojas de parada → Destinatarios. Mientras tanto puedes escribir las direcciones abajo.</p>'}
   <label class="block text-xs text-slate-400 font-semibold mt-2">Otras direcciones (separadas por coma)<input id="hp-extra" class="inp mt-1 font-normal" placeholder="nombre@empresa.com" maxlength="300"></label>
   <label class="block text-xs text-slate-400 font-semibold mt-2">Mensaje<textarea id="hp-msg" class="inp mt-1 font-normal" rows="3" maxlength="800">${esc(hpMailBody(h))}</textarea></label>
   <button type="button" onclick="hpMail('${id}')" class="btn bg-sky-600 text-white w-full mt-2" style="background:#0284c7">✉️ ${hpMailMode()==='function'?'Enviar correo':'Preparar correo'}</button>
   <p class="text-[11px] text-slate-500 mt-1">${hpMailMode()==='function'?'El envío se hace desde el servidor y queda registrado.':'Se descarga el PDF y se abre tu aplicación de correo con los destinatarios y el mensaje; adjunta el archivo descargado. El envío queda registrado con fecha y hora.'}</p><p id="hp-mailerr" class="text-xs text-red-400 hidden"></p></div>
  ${env.length?`<p class="ilab mt-3">Historial de envíos</p><div class="space-y-1 mt-1">${env.slice(0,6).map(e=>`<p class="text-xs"><b>${hpTs(e.ts)}</b> · ${esc(e.by)} · ${esc({correo:'correo',compartir:'compartido',descarga:'descargado'}[e.via]||e.via)}${(e.dest||[]).length?' → '+esc(e.dest.map(d=>d.email).join(', ')):''}</p>`).join('')}</div>`:''}
  <div class="flex justify-end mt-3"><button type="button" onclick="${hpDetId===id?`hpOpen('${id}','cie')`:'hide()'}" class="btn bg-slate-800 border border-slate-600">Cerrar</button></div>`);
}
const hpMailBody=h=>['Hoja de parada '+h.num+' · '+HP.cod,'Equipo: '+(h.equipoCod||'')+(h.flota?' ('+h.flota+')':''),'Fecha de parada: '+fmtD(h.fecha)+' '+(h.hora||''),'Estado: '+HP_ST[h.status].l,'Supervisor: '+(h.supName||'-')+' · Técnico(s): '+(hpTecs(h)||'-'),'','Se adjunta el PDF de la hoja de parada.','','Enviado desde Mantify por '+(me?me.name:'')].join('\n');
const hpEnvio=(id,via,dest)=>hpRegEnvio(id,{via,dest:dest||[],pdf:hpPdfCur?hpPdfCur.name:''});
function hpShare(id){const P=hpPdfCur;if(!P)return;navigator.share({files:[new File([P.blob],P.name,{type:'application/pdf'})],title:P.name}).then(()=>hpEnvio(id,'compartir')).catch(()=>{})}
async function hpMail(id){
  const h=hpById(id),P=hpPdfCur;if(!h||!P)return;const err=m=>{const e=$('hp-mailerr');if(e){e.textContent=m;e.classList.remove('hidden')}else note(m)};
  const ck=[...document.querySelectorAll('input[name=hpdest]:checked')].map(i=>({name:i.dataset.n,email:i.value}));
  const ex=String(($('hp-extra')||{}).value||'').split(/[,;\s]+/).map(s=>s.trim().toLowerCase()).filter(Boolean),bad=ex.filter(x=>!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
  if(bad.length)return err('Dirección no válida: '+bad[0]);
  const dest=[...ck,...ex.filter(x=>!ck.some(c=>c.email===x)).map(x=>({name:'',email:x}))];if(!dest.length)return err('Elige al menos un destinatario o escribe una dirección.');
  const msg=String(($('hp-msg')||{}).value||'').trim(),subj=HP.cod+' · Hoja de parada '+h.num+' · '+(h.equipoCod||'');
  if(hpMailMode()==='function'){
    try{
      if(P.blob.size>7e6)return err('El PDF pesa '+(P.blob.size/1048576).toFixed(1)+' MB y supera el límite del envío automático (7 MB). Usa "Preparar correo" cambiando el modo en config.js, o comparte el archivo.');
      const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(P.blob)});
      await firebase.functions().httpsCallable('hpSendMail')({to:dest.map(d=>d.email),subject:subj,text:msg,filename:P.name,pdf:b64,hojaId:id});
      await hpEnvio(id,'correo',dest);toast('✉️ Correo enviado');hpOpen(id,'cie');
    }catch(e){console.error(e);err('No se pudo enviar el correo: '+((e&&e.message)||e)+'. Puedes descargar el PDF y enviarlo manualmente.')}
    return;
  }
  const a=document.createElement('a');a.href=P.url;a.download=P.name;document.body.appendChild(a);a.click();a.remove();
  await hpEnvio(id,'correo',dest);
  window.open('mailto:'+dest.map(d=>encodeURIComponent(d.email)).join(',')+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(msg+'\n\n(Adjunta el PDF descargado: '+P.name+')'),'_blank');
  toast('✉️ Correo preparado: adjunta el PDF descargado');hpSendDlg(id,true);
}
