/* =====================================================================
   SEGURIDAD · Hojas de seguridad (MSDS) y PETS
   Colecciones: seg_docs (datos de cada documento) y seg_partes (el archivo
   cortado en partes, porque Firestore admite máx. 1 MB por documento).
   Se carga ANTES de app.js: aquí solo hay declaraciones.
   ===================================================================== */
const SEG_MAX=10*1048576,SEG_PARTE=700000;
// El tipo del archivo sale SIEMPRE de la extensión (nunca de lo guardado): así nada se abre como página web
const SEG_MIME={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'};
const SEG_TIPO={
  MSDS:{tab:'🧪 Hojas de seguridad (MSDS)',uno:'hoja de seguridad',nom:'Producto / sustancia',cod:'Código interno',ext:'Fabricante / proveedor',fecha:'Fecha de la hoja'},
  PETS:{tab:'📘 PETS',uno:'PETS',nom:'Nombre del procedimiento',cod:'Código (ej. PETS-MTTO-001)',ext:'Versión',fecha:'Fecha de aprobación'}};
let segDocs=[],segTipo='MSDS',segQ='',segOn=false,segUnsub=null,segErr='',segBusy=false;
const segLocal=()=>!db||!me||me.uid==='local';
const segJefe=()=>isAdmin()||(!!me&&me.role==='supervisor'&&/jefe/i.test(String(me.position||'')));
const segExt=n=>(String(n||'').split('.').pop()||'').toLowerCase();
const segTam=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const segFail=e=>note('No se pudo completar: '+(e&&e.code==='permission-denied'?'no tienes permiso o faltan publicar las reglas de Firestore (firestore.rules).':(e&&e.message)||e));

/* ---------- Datos ---------- */
function segStart(){
  if(segOn||!me)return;segOn=true;
  if(segLocal()){segDocs=lsGet('seg_docs').filter(safeDoc);return}
  segUnsub=db.collection('seg_docs').onSnapshot(s=>{segErr='';segDocs=s.docs.map(d=>d.data()).filter(safeDoc);segPaint()},
    e=>{console.error(e);segErr=e.code==='permission-denied'?'Falta publicar las reglas nuevas de Firestore (firestore.rules) en la consola de Firebase.':'No se pudieron cargar los documentos ('+(e.code||e.message)+').';if(cur==='seg')renderSeg()});
}
function segStop(){if(segUnsub)segUnsub();segUnsub=null;segOn=false;segDocs=[];segErr='';segQ=''}
const segPartId=(f,i)=>f+'_'+i;
async function segSubir(fileId,buf){
  const n=Math.ceil(buf.length/SEG_PARTE);
  for(let i=0;i<n;i++){
    const trozo=buf.subarray(i*SEG_PARTE,(i+1)*SEG_PARTE),id=segPartId(fileId,i);
    if(segLocal()){let s='';for(let j=0;j<trozo.length;j+=32768)s+=String.fromCharCode.apply(null,trozo.subarray(j,j+32768));localStorage.setItem('seg_p_'+id,btoa(s))}
    else await db.collection('seg_partes').doc(id).set({id,d:firebase.firestore.Blob.fromUint8Array(trozo)});
    const b=$('seg-ok');if(b)b.textContent='Subiendo… '+Math.round((i+1)/n*100)+'%';
  }
  return n;
}
async function segBorrarPartes(fileId,n){
  for(let i=0;i<n;i++){const id=segPartId(fileId,i);
    if(segLocal())localStorage.removeItem('seg_p_'+id);else await db.collection('seg_partes').doc(id).delete()}
}
async function segLeer(d){
  const trozos=await Promise.all(Array.from({length:d.partes},async(_,i)=>{
    const id=segPartId(d.fileId,i);
    if(segLocal()){const s=localStorage.getItem('seg_p_'+id);if(s==null)throw new Error('El archivo no está completo.');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
    const x=await db.collection('seg_partes').doc(id).get();if(!x.exists)throw new Error('El archivo no está completo.');
    return x.data().d.toUint8Array();
  }));
  return new Blob(trozos,{type:SEG_MIME[segExt(d.archivo)]||'application/octet-stream'});
}
function segSaveDoc(d){
  if(segLocal()){const i=segDocs.findIndex(x=>x.id===d.id);i>=0?segDocs[i]=d:segDocs.push(d);lsSet('seg_docs',segDocs);return Promise.resolve()}
  return db.collection('seg_docs').doc(d.id).set(d);
}

/* ---------- Pantalla ---------- */
function renderSeg(){
  const el=$('v-seg');if(!el)return;
  if(!permVe('seg')){el.innerHTML=dEmpty('El planner no ha habilitado Seguridad para tu perfil.');return}
  segStart();
  const T=SEG_TIPO[segTipo];
  // si la pantalla ya está armada no se rehace, para no perder lo escrito en el buscador
  if(el.dataset.k!==segTipo+'|'+me.role+'|'+segErr||!$('seg-list')){
    el.dataset.k=segTipo+'|'+me.role+'|'+segErr;
    el.innerHTML=`<div class="pghead"><div class="flex items-center gap-3"><span class="pgic">🦺</span><div><h2 class="text-xl font-bold">Seguridad</h2><p class="text-xs text-slate-400">Hojas de seguridad (MSDS) y procedimientos escritos de trabajo seguro (PETS)</p></div></div>
      ${sup(`<button type="button" class="btn bg-amber-500 text-slate-950" onclick="segOpen()">+ Cargar ${esc(T.uno)}</button>`)}</div>
    <div class="flex gap-2 flex-wrap">${Object.entries(SEG_TIPO).map(([k,t])=>`<button type="button" class="btn ${segTipo===k?'bg-amber-500 text-slate-950':'bg-slate-700'}" onclick="segTipo='${k}';segQ='';renderSeg()">${t.tab}</button>`).join('')}</div>
    ${segErr?`<p class="text-sm text-amber-400">⚠️ ${esc(segErr)}</p>`:''}
    <input class="inp" type="search" placeholder="Buscar por nombre, código, área…" value="${esc(segQ)}" oninput="segQ=this.value;segPaint()">
    <div id="seg-list" class="grid gap-3 md:grid-cols-2"></div>`;
  }
  segPaint();
}
function segPaint(){
  const el=$('seg-list');if(!el||cur!=='seg')return;
  const q=segQ.trim().toLowerCase(),T=SEG_TIPO[segTipo];
  const l=segDocs.filter(d=>d.tipo===segTipo&&(!q||[d.nombre,d.codigo,d.extra,d.area].some(v=>String(v||'').toLowerCase().includes(q))))
    .sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre)));
  const en30=new Date(Date.now()+30*864e5).toISOString().slice(0,10);
  el.innerHTML=l.map(d=>`<div class="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2" style="word-break:break-word">
    <div>${d.codigo?`<span class="mono text-xs text-slate-400">${esc(d.codigo)}</span> `:''}<b class="text-amber-400">${esc(d.nombre)}</b>
      ${d.vence&&d.vence<today()?' <span class="bdg bg-red-500/10 text-red-400 border-red-500/30">REVISIÓN VENCIDA</span>':d.vence&&d.vence<=en30?' <span class="bdg bg-amber-500/10 text-amber-400 border-amber-500/30">POR VENCER</span>':''}</div>
    <p class="text-xs text-slate-400" style="line-height:1.6">${[d.area&&'Área: '+esc(d.area),d.extra&&T.ext+': '+esc(d.extra),d.fecha&&T.fecha+': '+fmtD(d.fecha),d.vence&&'Próxima revisión: '+fmtD(d.vence)].filter(Boolean).join(' · ')}</p>
    <p class="text-xs text-slate-500">📎 ${esc(d.archivo)} · ${segTam(d.tam)} · ${esc(d.por||'')}</p>
    <div class="flex gap-2 justify-end"><button type="button" class="btn bg-emerald-500/20 text-emerald-400 !py-1" onclick="segVer('${d.id}')">📄 Abrir</button>${sup(`<button type="button" class="btn bg-slate-700 !py-1" onclick="segOpen('${d.id}')" aria-label="Editar">✏️</button>`)}${segJefe()?`<button type="button" class="btn bg-red-500/20 !py-1" onclick="segDel('${d.id}')" aria-label="Eliminar">🗑️</button>`:''}</div></div>`).join('')
    ||dEmpty(q?'Sin resultados para esa búsqueda.':'Todavía no hay documentos cargados.');
}

/* ---------- Acciones ---------- */
function segOpen(id){
  if(!isSup())return;
  const d=segDocs.find(x=>x.id===id)||{tipo:segTipo},T=SEG_TIPO[d.tipo];
  show(`<div class="flex justify-between items-start"><h3 class="font-bold">${id?'✏️ Editar':'+ Cargar'} ${esc(T.uno)}</h3><button type="button" onclick="hide()" class="text-slate-400 text-xl">✕</button></div>
  <form onsubmit="segGuardar(event,'${id?d.id:''}','${d.tipo}')" class="space-y-3 mt-3">
    ${field('nombre',T.nom,d.nombre||'','required')}
    <div class="grid grid-cols-2 gap-2">${field('codigo',T.cod,d.codigo||'')}${field('area','Área',d.area||'')}</div>
    ${field('extra',T.ext,d.extra||'')}
    <div class="grid grid-cols-2 gap-2">${field('fecha',T.fecha,d.fecha||'','','date')}${field('vence','Próxima revisión',d.vence||'','','date')}</div>
    <label class="block text-xs text-slate-400 font-semibold">Archivo (PDF, Word, Excel o imagen · máx. 10 MB)<input class="inp mt-1 font-normal" type="file" name="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" ${id?'':'required'}></label>
    ${id?`<p class="text-xs text-slate-500">Actual: ${esc(d.archivo)}. Elige otro solo si quieres reemplazarlo.</p>`:''}
    <div class="flex justify-end gap-2 pt-3 border-t border-slate-700"><button type="button" onclick="hide()" class="btn bg-slate-700">Cancelar</button><button id="seg-ok" class="btn bg-amber-500 text-slate-950">Guardar</button></div></form>`,'32rem');
}
async function segGuardar(ev,id,tipo){
  ev.preventDefault();if(segBusy||!isSup())return;
  const f=ev.target,old=segDocs.find(x=>x.id===id),file=f.file.files[0],v=n=>f.elements[n].value.trim();
  if(!v('nombre'))return toast('Escribe el nombre');
  if(!file&&!old)return toast('Elige el archivo');
  if(file&&!SEG_MIME[segExt(file.name)])return toast('Tipo de archivo no permitido');
  if(file&&(!file.size||file.size>SEG_MAX))return toast('El archivo debe pesar máximo 10 MB');
  if(file&&!segLocal()&&!navigator.onLine)return toast('Para subir archivos necesitas conexión');
  segBusy=true;const btn=$('seg-ok');btn.disabled=true;
  let nuevo=null;
  try{
    let arch=old?{archivo:old.archivo,tam:old.tam,fileId:old.fileId,partes:old.partes}:null;
    if(file){
      const buf=new Uint8Array(await file.arrayBuffer()),fileId=uid('SF');
      nuevo={fileId,n:Math.ceil(buf.length/SEG_PARTE)};
      arch={archivo:file.name.slice(-120),tam:file.size,fileId,partes:await segSubir(fileId,buf)};
    }
    await segSaveDoc(clean({id:id||uid('SG'),tipo,nombre:v('nombre'),codigo:v('codigo'),area:v('area'),extra:v('extra'),fecha:v('fecha'),vence:v('vence'),...arch,por:me.name,updatedAt:Date.now()}));
    nuevo=null;
    if(file&&old)segBorrarPartes(old.fileId,old.partes).catch(e=>console.warn(e));
    hide();toast('✔ Documento guardado');segPaint();
  }catch(e){console.error(e);if(nuevo)segBorrarPartes(nuevo.fileId,nuevo.n).catch(()=>{});segFail(e)}
  finally{segBusy=false;btn.disabled=false;btn.textContent='Guardar'}
}
async function segVer(id){
  const d=segDocs.find(x=>x.id===id);if(!d)return;
  toast('Abriendo archivo…');
  // Planner y Jefe de mantenimiento: descargan y comparten. Técnicos y supervisores: solo visualizan.
  try{const blob=await segLeer(d);if(segJefe())fileOut(blob,d.archivo,esc(d.nombre));else await segVisor(blob,d)}
  catch(e){console.error(e);note(navigator.onLine?'No se pudo abrir: '+e.message:'Sin conexión: solo se abren los archivos que ya abriste antes en este equipo.')}
}
/* ---------- Visor de solo lectura (sin descargar, compartir ni imprimir) ----------
   No se usa el visor de PDF del navegador porque trae sus propios botones de descarga:
   las páginas se dibujan como imagen dentro de Mantify con PDF.js. */
let segV=null,segPdfLib=null;
function segPdf(){
  if(!segPdfLib)segPdfLib=new Promise((ok,no)=>{const s=document.createElement('script');s.src='libs/pdfjs/pdf.min.js';
    s.onload=()=>{pdfjsLib.GlobalWorkerOptions.workerSrc='libs/pdfjs/pdf.worker.min.js';ok(pdfjsLib)};
    s.onerror=()=>{segPdfLib=null;s.remove();no(new Error('No se pudo cargar el visor. Revisa tu conexión.'))};document.head.appendChild(s)});
  return segPdfLib;
}
function segOnHide(){
  const v=segV;if(!v)return;segV=null;
  if(v.obs)v.obs.disconnect();if(v.task)v.task.destroy();if(v.url)URL.revokeObjectURL(v.url);
  clearTimeout(v.t);window.removeEventListener('resize',segAjustar);
  v.box.innerHTML='';
}
async function segVisor(blob,d){
  const pdf=blob.type==='application/pdf',img=blob.type.startsWith('image/');
  segOnHide();
  show(`<div class="seg-bar"><div class="seg-tit"><h3 class="font-bold text-emerald-400">${esc(d.nombre)}</h3><p class="text-xs text-slate-400">👁️ Solo lectura <span id="seg-pg"></span></p></div>
    ${pdf||img?`<div class="seg-zm"><button type="button" class="btn bg-slate-700 !py-1" onclick="segZoom(-1)" aria-label="Alejar">➖</button><span id="seg-zoom" class="text-xs text-slate-400 mono">100%</span><button type="button" class="btn bg-slate-700 !py-1" onclick="segZoom(1)" aria-label="Acercar">➕</button></div>`:''}
    <button type="button" onclick="hide()" class="btn bg-slate-700 seg-x" aria-label="Cerrar"><span class="seg-x-t">Cerrar</span><span class="seg-x-i">✕</span></button></div>
    <div id="seg-visor" class="seg-visor" oncontextmenu="return false" ondragstart="return false"></div>`,'60rem');
  $('modal').firstElementChild.classList.add('seg-doc'); // en celular ocupa toda la pantalla
  const box=$('seg-visor'),v=segV={box,z:1};
  if(!pdf&&!img){box.innerHTML='<p class="text-sm text-amber-400 p-4">Este archivo es de Word o Excel y no se puede visualizar aquí. Pide al planner o al jefe de mantenimiento que lo suba en PDF.</p>';return}
  segGestos(v);window.addEventListener('resize',segAjustar);
  if(img){v.url=URL.createObjectURL(blob);box.innerHTML=`<img src="${v.url}" alt="${esc(d.nombre)}" draggable="false">`;return}
  box.innerHTML='<p class="text-sm text-slate-400 p-4">Cargando…</p>';
  try{
    const lib=await segPdf(),data=new Uint8Array(await blob.arrayBuffer());
    if(segV!==v)return; // se cerró mientras cargaba
    v.task=lib.getDocument({data,isEvalSupported:false,standardFontDataUrl:'libs/pdfjs/standard_fonts/'});
    const doc=await v.task.promise,pags=[];
    for(let i=1;i<=doc.numPages;i++)pags.push(await doc.getPage(i));
    if(segV!==v)return;
    v.pags=pags;segDibujar();
  }catch(e){if(segV===v){console.error(e);box.innerHTML='<p class="text-sm text-amber-400 p-4">No se pudo mostrar este PDF (puede estar dañado o protegido con contraseña).</p>'}}
}
// ancho de la página al 100 %: todo el espacio disponible del visor
const segAncho=v=>{const s=getComputedStyle(v.box);return Math.max(200,v.box.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight))};
function segDibujar(){
  const v=segV;if(!v||!v.pags)return;
  v.base=segAncho(v);v.box.innerHTML='';
  v.pags.forEach((p,i)=>{const s=p.getViewport({scale:1}),h=document.createElement('div');h.className='seg-pag';h.dataset.i=i;
    h.style.width=v.base*v.z+'px';h.style.aspectRatio=s.width+' / '+s.height;v.box.appendChild(h)});
  segNitidez();segNumero();
}
// dibuja solo las páginas cercanas a la pantalla y libera las demás (los celulares tienen poca memoria para esto)
function segNitidez(){
  const v=segV;if(!v||!v.pags)return;
  if(v.obs)v.obs.disconnect();
  v.obs=new IntersectionObserver(es=>es.forEach(x=>{
    if(segV!==v)return;
    const h=x.target,vieja=h.firstChild;
    if(!x.isIntersecting){if(vieja){vieja.width=0;vieja.remove();delete h.dataset.px}return}
    const p=v.pags[+h.dataset.i],base=p.getViewport({scale:1});
    const px=Math.round(Math.min(v.base*v.z*Math.min(window.devicePixelRatio||1,3),2800));
    if(+h.dataset.px===px)return;h.dataset.px=px;
    const vp=p.getViewport({scale:px/base.width}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
    // la imagen anterior se queda hasta que la nueva está lista, para que no parpadee al hacer zoom
    p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise.then(()=>{if(+h.dataset.px===px)h.replaceChildren(c)}).catch(e=>console.warn(e));
  }),{root:v.box,rootMargin:'300px'});
  v.box.querySelectorAll('.seg-pag').forEach(h=>v.obs.observe(h));
}
function segNumero(){
  const v=segV,el=$('seg-pg');if(!v||!v.pags||!el)return;
  const medio=v.box.getBoundingClientRect().top+v.box.clientHeight/2,hs=v.box.querySelectorAll('.seg-pag');
  let n=1;hs.forEach((h,i)=>{if(h.getBoundingClientRect().top<=medio)n=i+1});
  el.textContent='· pág. '+n+' de '+hs.length;
}
// cambia el zoom dejando quieto el punto (x,y) del visor; por defecto, el centro
function segPonerZoom(z,x,y){
  const v=segV;if(!v)return;z=Math.min(4,Math.max(.5,z));if(z===v.z)return;
  const b=v.box,img=b.querySelector('img');if(x===undefined){x=b.clientWidth/2;y=b.clientHeight/2}
  const r=z/v.z,izq=(b.scrollLeft+x)*r-x,arr=(b.scrollTop+y)*r-y;v.z=z;
  if(img)img.style.width=z*100+'%';else b.querySelectorAll('.seg-pag').forEach(h=>h.style.width=v.base*z+'px');
  b.scrollLeft=izq;b.scrollTop=arr;$('seg-zoom').textContent=Math.round(z*100)+'%';
  clearTimeout(v.t);v.t=setTimeout(segNitidez,200);
}
function segZoom(paso){if(segV)segPonerZoom(Math.round((segV.z+paso*.25)*4)/4)}
// al girar el celular o cambiar el tamaño de la ventana
function segAjustar(){const v=segV;if(v&&v.pags&&Math.abs(segAncho(v)-v.base)>20)segDibujar()}
// pellizco con dos dedos y doble toque para acercar
function segGestos(v){
  const b=v.box;let d0=0,z0=1,toque=0,tx=0,ty=0,ini=null;
  const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  const punto=(x,y)=>{const r=b.getBoundingClientRect();return[x-r.left,y-r.top]};
  b.addEventListener('scroll',segNumero,{passive:true});
  b.addEventListener('touchstart',e=>{const t=e.touches;
    if(t.length===2){d0=dist(t);z0=v.z;ini=null;toque=0}else ini=t.length===1?[t[0].clientX,t[0].clientY]:null},{passive:true});
  b.addEventListener('touchmove',e=>{const t=e.touches;
    if(t.length!==2||!d0)return;e.preventDefault();
    segPonerZoom(z0*dist(t)/d0,...punto((t[0].clientX+t[1].clientX)/2,(t[0].clientY+t[1].clientY)/2))},{passive:false});
  b.addEventListener('touchend',e=>{
    if(e.touches.length<2)d0=0;
    const c=e.changedTouches[0];
    if(!ini||e.touches.length||Math.hypot(c.clientX-ini[0],c.clientY-ini[1])>10){ini=null;return}
    const doble=Date.now()-toque<300&&Math.hypot(c.clientX-tx,c.clientY-ty)<40;
    toque=doble?0:Date.now();tx=c.clientX;ty=c.clientY;ini=null;
    if(doble){e.preventDefault();segPonerZoom(v.z>1?1:2.5,...punto(c.clientX,c.clientY))}},{passive:false});
  b.addEventListener('gesturestart',e=>e.preventDefault()); // iPhone: que no amplíe toda la app
}
function segDel(id){
  const d=segDocs.find(x=>x.id===id);if(!d||!segJefe())return;
  ask(`¿Eliminar "${d.nombre}" y su archivo? No se puede deshacer.`,async()=>{
    try{
      if(segLocal()){segDocs=segDocs.filter(x=>x.id!==id);lsSet('seg_docs',segDocs)}else await db.collection('seg_docs').doc(id).delete();
      segPaint();await segBorrarPartes(d.fileId,d.partes);
    }catch(e){segFail(e)}
  });
}
