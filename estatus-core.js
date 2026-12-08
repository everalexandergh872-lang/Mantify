/* =====================================================================
   ESTATUS DE EQUIPOS · LÓGICA (sin pantalla ni base de datos)
   Todo cálculo del reporte vive aquí: pantalla, PDF y Excel usan estas
   mismas funciones, así los KPIs son idénticos en los tres.
   Funciona en el navegador (global ES) y en Node (pruebas).
   ===================================================================== */
const ES=(()=>{
  const ESTADOS=['OPERATIVO','STAND BY','INOPERATIVO'];
  const COLOR={'OPERATIVO':'2E9E52','STAND BY':'E8731A','INOPERATIVO':'D7333A',TOTAL:'14295A'};
  const CAT_AUX='AUXILIARES';
  const DEF_CATS=[
    ['EXCAVADORAS','EXCAVADORAS','E8731A'],['CARGADORES','CARGADORES FRONTALES','D7333A'],['TRACTORES','TRACTORES','E8731A'],
    ['VOLQUETES','VOLQUETES','E8731A'],['CISTERNAS','CISTERNAS DE AGUA','2F7FD0'],['PERSONAL','TRANSPORTE DE PERSONAL','17808A'],
    ['TRANSPORTE_EQ','TRANSPORTE DE EQUIPOS','2F7FD0'],['ZARANDAS','ZARANDAS','7A5AA6'],['ENERGIA','GENERACIÓN DE ENERGÍA','B7791F'],
    ['ILUMINACION','ILUMINACIÓN','C99700'],[CAT_AUX,'EQUIPOS AUXILIARES','4A5568']
  ].map((c,i)=>({id:c[0],nombre:c[1],color:c[2],orden:i+1}));
  const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  // tipo de equipo (FLOTA) → categoría. Incluye las variantes de nombre que ya usa Mantify.
  const DEF_MAP={};
  [['EXCAVADORAS','Excavadora'],['CARGADORES','Cargador Frontal'],['TRACTORES','Tractor','Tractor de Oruga'],['VOLQUETES','Volquete'],
   ['CISTERNAS','Cisterna de Agua'],['PERSONAL','Camioneta','Minibús','Micro Bus'],['TRANSPORTE_EQ','Tracto-Cama Baja','Carreta-Cama baja'],
   ['ZARANDAS','Zaranda','Zaranda Móvil'],['ENERGIA','Grupo Electrógeno','Generador'],['ILUMINACION','Torre de iluminación','Luminaria'],
   [CAT_AUX,'Motoniveladora','Rodillo','Rodillo Compactador','Telehandler','Telehander','Motobomba','Camión Minero']
  ].forEach(([c,...t])=>t.forEach(x=>DEF_MAP[norm(x)]=c));

  function config(doc){
    const d=doc||{},cats=(d.cats&&d.cats.length?d.cats:DEF_CATS).filter(c=>c&&/^[\w.\-|]+$/.test(c.id)).map(c=>({...c}));
    if(!cats.some(c=>c.id===CAT_AUX))cats.push({...DEF_CATS.find(c=>c.id===CAT_AUX)});
    cats.sort((a,b)=>(a.orden||0)-(b.orden||0));
    return{id:'general',empresa:d.empresa||'COANSA PERÚ',unidad:d.unidad||'UNIDAD MINERA TÍA MARÍA',logo:d.logo||'',cats,map:{...DEF_MAP,...(d.map||{})}};
  }
  const catOf=(tipo,cfg)=>{const id=cfg.map[norm(tipo)];return cfg.cats.some(c=>c.id===id)?id:CAT_AUX};
  const isDown=e=>e==='INOPERATIVO';
  // el estado "CON PARO" se retiró: lo guardado antes se lee como INOPERATIVO (conserva horas y motivo)
  const RETIRADO='CON PARO';
  const upItems=m=>{const f=i=>i&&i.estado===RETIRADO?{...i,estado:'INOPERATIVO'}:i;return Array.isArray(m)?m.map(f):Object.fromEntries(Object.entries(m||{}).map(([k,i])=>[k,f(i)]))};
  function upgrade(r){
    if(!r)return r;const o={...r};
    if(r.items)o.items=upItems(r.items);
    if(r.antesReapertura)o.antesReapertura=upItems(r.antesReapertura);
    if(r.resumen&&'paro' in r.resumen){const{paro,...k}=r.resumen;o.resumen={...k,inop:k.inop+paro}}
    return o;
  }
  function parseEstado(v){
    const k=norm(v);
    return{operativo:'OPERATIVO',standby:'STAND BY',inoperativo:'INOPERATIVO',conparo:'INOPERATIVO',conparohoy:'INOPERATIVO'}[k]||null;
  }
  function parseHrs(v){
    if(v===''||v==null)return '';
    const n=typeof v==='number'?v:Number(String(v).trim().replace(',','.'));
    return Number.isFinite(n)?Math.round(n*100)/100:NaN;
  }
  // pista (no regla): ubicaciones como "Stand by" o "Taller" en el maestro
  function sugerencia(ubic){const k=norm(ubic);return k==='standby'?'STAND BY':k.startsWith('taller')?'INOPERATIVO':''}

  const isActive=e=>!!e&&e.activo!==false&&!(Array.isArray(e.off)&&e.off.includes('est'));
  const codeKey=c=>String(c??'').trim().toUpperCase();
  const itemsOf=r=>Array.isArray(r&&r.items)?r.items:Object.values((r&&r.items)||{});
  const toMap=list=>Object.fromEntries(list.map(i=>[i.eid,i]));

  // lo que llega de la base se valida antes de pintarlo: un dato manipulado no entra a la pantalla
  const ID=/^[\w.\-|]+$/,num=v=>Number.isFinite(v);
  const SIG=/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/;
  const safeVb=v=>!!v&&typeof v.name==='string'&&typeof v.sig==='string'&&SIG.test(v.sig)&&/^\d{4}-\d\d-\d\d$/.test(v.date);
  function safeReport(r){
    if(!r||!/^\d{4}-\d\d-\d\d$/.test(r.fecha)||r.id!==r.fecha||!['BORRADOR','CERRADO'].includes(r.estado))return false;
    if((r.cats||[]).some(c=>!c||!ID.test(c.id)))return false;
    if(r.soloResumen)return!!r.resumen&&['total','op','sb','inop','hrs','disp'].every(k=>num(r.resumen[k]));
    if(r.vb&&!safeVb(r.vb))return false;
    return itemsOf(r).every(i=>i&&ID.test(i.eid)&&typeof i.codigo==='string'&&ESTADOS.includes(i.estado));
  }

  /* ---------- KPIs ---------- */
  function kpis(items){
    const k={total:0,op:0,sb:0,inop:0,hrs:0,disp:0},f={'OPERATIVO':'op','STAND BY':'sb','INOPERATIVO':'inop'};
    for(const i of items){
      if(!f[i.estado])throw new Error('Estado no válido en '+i.codigo+': '+i.estado);
      k.total++;k[f[i.estado]]++;
      if(isDown(i.estado))k.hrs+=Number(i.hrs)||0;
    }
    k.hrs=Math.round(k.hrs*100)/100;
    k.disp=disp(k.op,k.sb,k.total);
    return k;
  }
  function disp(op,sb,total){return total?Math.round((op+sb)/total*1000)/10:0}
  const pct=(n,t)=>(t?(n/t*100):0).toFixed(1)+'%';
  const resumen=r=>r.soloResumen?r.resumen:kpis(itemsOf(r));
  const catsFor=(r,cfg)=>(r&&r.cats&&r.cats.length?r.cats:cfg.cats);
  function byCategory(items,cats){
    const known=new Set(cats.map(c=>c.id)),L=[...cats].sort((a,b)=>(a.orden||0)-(b.orden||0));
    items.forEach(i=>{if(!known.has(i.categoria)){known.add(i.categoria);L.push({id:i.categoria,nombre:i.catNombre||i.categoria,color:'4A5568',orden:999})}});
    return L.map(cat=>{const l=items.filter(i=>i.categoria===cat.id).sort((a,b)=>a.codigo.localeCompare(b.codigo,'es',{numeric:true}));return{cat,items:l,k:kpis(l)}}).filter(g=>g.items.length);
  }
  function catSummary(k){
    return[[k.op,'op.'],[k.sb,'stand by'],[k.inop,'inop.']].filter(x=>x[0]).map(x=>x[0]+' '+x[1]).join(' · ');
  }

  /* ---------- Borrador del día ---------- */
  function lastClosed(reports,fecha){
    return reports.filter(r=>r.estado==='CERRADO'&&!r.soloResumen&&r.fecha<fecha).sort((a,b)=>b.fecha.localeCompare(a.fecha))[0]||null;
  }
  function snapshot(e,cfg){
    const categoria=catOf(e.category,cfg),c=cfg.cats.find(x=>x.id===categoria);
    return{eid:e.id,codigo:codeKey(e.code),equipo:String(e.category||'').trim(),categoria,catNombre:c?c.nombre:categoria,ubicacion:String(e.location||'').trim()};
  }
  function carry(prev){
    const down=isDown(prev.estado);
    return{estado:prev.estado,ubicacion:prev.ubicacion||'',hrs:down?prev.hrs:0,motivo:down?(prev.motivo||''):''};
  }
  function buildItems(fleet,prevItems,cfg){
    const byId={},byCode={};prevItems.forEach(i=>{byId[i.eid]=i;byCode[i.codigo]=i});
    const seen=new Set(),out=[];
    for(const e of fleet){
      if(!isActive(e))continue;
      const s=snapshot(e,cfg);if(!s.codigo||seen.has(s.codigo))continue;seen.add(s.codigo);
      const p=byId[e.id]||byCode[s.codigo];
      out.push(p?{...s,...carry(p)}:{...s,estado:'OPERATIVO',hrs:0,motivo:'',nuevo:true});
    }
    return out;
  }
  function buildDraft({fecha,fleet,reports,cfg,user,now}){
    if(!/^\d{4}-\d\d-\d\d$/.test(fecha||''))throw new Error('Indica la fecha del reporte.');
    if(reports.some(r=>r.fecha===fecha))throw Object.assign(new Error('Ya existe un reporte para esa fecha.'),{code:'EXISTE'});
    const prev=lastClosed(reports,fecha),items=buildItems(fleet,prev?itemsOf(prev):[],cfg);
    if(!items.length)throw new Error('No hay equipos activos en el maestro.');
    return{id:fecha,fecha,empresa:cfg.empresa,unidad:cfg.unidad,estado:'BORRADOR',creadoPor:user.name,creadoUid:user.uid,creadoEn:now||Date.now(),
      cerradoPor:'',cerradoUid:'',cerradoEn:0,observaciones:'',base:prev?prev.fecha:'',cats:cfg.cats.map(c=>({...c})),items:toMap(items)};
  }
  // cambios del maestro que todavía no están en un borrador (no toca estados ya capturados)
  function missingItems(report,fleet,cfg){
    const have=new Set(),codes=new Set();itemsOf(report).forEach(i=>{have.add(i.eid);codes.add(i.codigo)});
    return buildItems(fleet,[],cfg).filter(i=>!have.has(i.eid)&&!codes.has(i.codigo));
  }
  function setEstado(item,estado){
    if(!ESTADOS.includes(estado))throw new Error('Estado no válido: '+estado);
    if(!isDown(estado))return{...item,estado,hrs:0,motivo:isDown(item.estado)?'':item.motivo};
    return{...item,estado,hrs:isDown(item.estado)?item.hrs:''};
  }

  /* ---------- Validación, cierre y reapertura ---------- */
  function validate(report){
    const items=itemsOf(report),err=[],codes=new Set();
    if(!items.length)err.push({eid:'',codigo:'',msg:'El reporte no tiene equipos.'});
    for(const i of items){
      const add=msg=>err.push({eid:i.eid,codigo:i.codigo,msg});
      if(codes.has(i.codigo))add('Código repetido en el reporte');codes.add(i.codigo);
      if(!ESTADOS.includes(i.estado)){add('Estado no válido');continue}
      const h=parseHrs(i.hrs);
      if(isDown(i.estado)){
        if(!String(i.motivo||'').trim())add('Falta el motivo');
        if(h===''||Number.isNaN(h))add('Faltan las horas inoperativas');else if(h<0)add('Las horas inoperativas no pueden ser negativas');
      }else if(h!==0&&h!=='')add('Un equipo '+i.estado+' debe tener 0 horas inoperativas');
    }
    return err;
  }
  const isJefe=u=>!!u&&(u.role==='admin'||(u.role==='supervisor'&&/jefe/i.test(u.position||'')));
  const canClose=u=>!!u&&(u.role==='admin'||u.role==='supervisor');
  const canReopen=isJefe;
  // V°B° del cierre: quién puede figurar, y los datos que quedan congelados en el reporte
  const vbList=staff=>staff.filter(u=>u&&u.role==='supervisor'&&u.name&&u.active!==false)
    .sort((a,b)=>isJefe(b)-isJefe(a)||String(a.name).localeCompare(String(b.name)));
  function vbData(v,user,at){
    const x={uid:String(v.uid||''),name:String(v.name||'').trim(),pos:String(v.pos||''),date:v.date,sig:v.sig,por:user.name,porUid:user.uid,en:at};
    if(!x.name||!safeVb(x))throw new Error('El V°B° necesita nombre, fecha y la firma registrada.');
    return x;
  }
  const canEdit=(r,u)=>!!u&&!!r&&r.estado==='BORRADOR';
  function diff(a,b){
    const A={},B={},out=[];itemsOf(a).forEach(i=>A[i.codigo]=i);itemsOf(b).forEach(i=>B[i.codigo]=i);
    for(const c of [...new Set([...Object.keys(A),...Object.keys(B)])].sort()){
      const x=A[c],y=B[c];
      if(!x){out.push({codigo:c,tipo:'NUEVO',campos:[],antes:null,despues:y});continue}
      if(!y){out.push({codigo:c,tipo:'RETIRADO',campos:[],antes:x,despues:null});continue}
      const campos=['estado','hrs','motivo','ubicacion'].filter(k=>String(x[k]??'')!==String(y[k]??''));
      if(campos.length)out.push({codigo:c,tipo:'CAMBIO',campos,antes:x,despues:y});
    }
    return out;
  }
  function close(report,user,{now,auditId,vb}={}){
    if(!canClose(user))throw new Error('Solo un supervisor o el planner puede cerrar el día.');
    if(report.estado!=='BORRADOR')throw new Error('El reporte ya está cerrado.');
    const err=validate(report);
    if(err.length)throw Object.assign(new Error(err.length+' dato(s) por corregir antes de cerrar.'),{errores:err});
    const at=now||Date.now(),items=itemsOf(report).map(i=>{const x={...i,hrs:isDown(i.estado)?parseHrs(i.hrs):0,motivo:String(i.motivo||'').trim()};delete x.nuevo;return x});
    const r={...report,items:toMap(items),estado:'CERRADO',cerradoPor:user.name,cerradoUid:user.uid,cerradoEn:at};
    r.resumen=kpis(items);
    delete r.vb;if(vb)r.vb=vbData(vb,user,at);
    let audit=null;
    if(report.antesReapertura){
      const id=auditId||('ESA'+at);
      audit={id,reportId:r.id,accion:'RECIERRE',motivo:'',por:user.name,uid:user.uid,en:at,
        cambios:diff({items:report.antesReapertura},r).map(d=>({codigo:d.codigo,tipo:d.tipo,detalle:d.campos.map(k=>k+': '+(d.antes[k]??'')+' → '+(d.despues[k]??'')).join(' | ')}))};
      r.lastAudit=id;delete r.antesReapertura;
    }
    return{report:r,audit};
  }
  function reopen(report,user,motivo,{now,auditId}={}){
    if(!canReopen(user))throw new Error('Solo el planner o el jefe de mantenimiento puede reabrir un día cerrado.');
    if(report.estado!=='CERRADO')throw new Error('El reporte no está cerrado.');
    if(report.soloResumen)throw new Error('Este día se importó solo como resumen: no tiene detalle que editar.');
    if(!String(motivo||'').trim())throw new Error('Escribe el motivo de la reapertura.');
    const at=now||Date.now(),id=auditId||('ESA'+at);
    const audit={id,reportId:report.id,accion:'REAPERTURA',motivo:String(motivo).trim(),por:user.name,uid:user.uid,en:at,
      cerradoPor:report.cerradoPor,cerradoEn:report.cerradoEn,resumen:kpis(itemsOf(report))};
    const r={...report,estado:'BORRADOR',lastAudit:id,antesReapertura:JSON.parse(JSON.stringify(report.antesReapertura||report.items))};
    delete r.vb; // los datos van a cambiar: el V°B° se vuelve a dar al cerrar
    return{report:r,audit};
  }

  /* ---------- Historial ---------- */
  const closed=(reports,desde,hasta)=>reports.filter(r=>r.estado==='CERRADO'&&(!desde||r.fecha>=desde)&&(!hasta||r.fecha<=hasta)).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  function stats(list){
    const R=list.map(resumen),n=R.length;
    const r1=v=>Math.round(v*10)/10;
    return{dias:n,dispProm:n?r1(R.reduce((s,k)=>s+k.disp,0)/n):0,dispMin:n?Math.min(...R.map(k=>k.disp)):0,
      hrs:Math.round(R.reduce((s,k)=>s+k.hrs,0)*100)/100,inopProm:n?r1(R.reduce((s,k)=>s+k.inop,0)/n):0};
  }
  function timeline(list,codigo){
    const L=[],est={'OPERATIVO':0,'STAND BY':0,'INOPERATIVO':0},mot={};let hrs=0;
    for(const r of list){
      const i=itemsOf(r).find(x=>x.codigo===codigo);if(!i)continue;
      L.push({fecha:r.fecha,estado:i.estado,hrs:Number(i.hrs)||0,motivo:i.motivo||'',ubicacion:i.ubicacion||''});est[i.estado]++;
      if(isDown(i.estado)){hrs+=Number(i.hrs)||0;const m=String(i.motivo||'').trim();if(m){const k=norm(m);(mot[k]=mot[k]||{motivo:m,n:0}).n++}}
    }
    return{dias:L,porEstado:est,diasInop:est['INOPERATIVO'],hrs:Math.round(hrs*100)/100,motivos:Object.values(mot).sort((a,b)=>b.n-a.n)};
  }
  // columnas por categoría del historial: % de disponibilidad de cada una (vacío si ese día no tenía equipos)
  function historyTable(list,cfg){
    const names=cfg.cats.map(c=>c.nombre),used=new Set();
    const rows=list.map(r=>{
      const k=resumen(r),porCat={};
      if(!r.soloResumen)byCategory(itemsOf(r),catsFor(r,cfg)).forEach(g=>{porCat[g.cat.nombre]=g.k.disp;used.add(g.cat.nombre);if(!names.includes(g.cat.nombre))names.push(g.cat.nombre)});
      return{fecha:r.fecha,k,porCat,obs:r.observaciones||'',usuario:r.cerradoPor||''};
    });
    const cats=names.filter(n=>used.has(n));
    return{head:['Fecha','Total','Operativo','Stand By','Inoperativo','Hrs Inop.','% Disponib.',...cats,'Observaciones','Cerrado por'],cats,rows};
  }

  /* ---------- Importación (filas ya leídas del Excel: arreglo de arreglos) ---------- */
  const str=v=>v==null?'':String(v).trim();
  function findHeader(rows,need){
    for(let i=0;i<Math.min(rows.length,40);i++){const h=(rows[i]||[]).map(norm);if(need.every(n=>h.some(x=>x.startsWith(n))))return{i,h}}
    return null;
  }
  function parseEquipos(rows,fleet,newId){
    const hd=findHeader(rows,['codigo','flota']);
    if(!hd)throw new Error('No encuentro los encabezados FLOTA y CÓDIGO INTERNO.');
    const h=hd.h,col=(...n)=>{for(const k of n){const i=h.indexOf(k);if(i>=0)return i}return -1};
    const estados=h.map((x,i)=>x==='estado'?i:-1).filter(i=>i>=0);
    const ix={flota:col('flota','tipodeequipo','tipo'),code:col('codigointerno','codigo'),plate:col('placa'),serial:col('serie','seriedelequipo'),model:col('modelo'),
      brand:col('marca'),year:col('ano','anio'),prov:col('proveedor'),loc:col('ubicacion'),st:estados.length?estados[0]:-1,clase:col('clase')};
    if(ix.clase<0&&estados.length>1)ix.clase=estados[1]; // la segunda columna "ESTADO" del archivo en realidad es la CLASE
    if(ix.code<0||ix.flota<0)throw new Error('Faltan las columnas FLOTA o CÓDIGO INTERNO.');
    const byCode={};fleet.forEach(e=>byCode[codeKey(e.code)]=e);
    const ok=[],errores=[],avisos=[],seen={};let nuevos=0,actualizados=0;
    rows.slice(hd.i+1).forEach((r,n)=>{
      r=r||[];const fila=hd.i+n+2,g=i=>i<0?'':str(r[i]);
      if(!r.some((v,i)=>i!==0&&str(v)))return;
      const code=codeKey(g(ix.code));
      if(!code){errores.push({fila,msg:'falta el código'});return}
      if(seen[code]){errores.push({fila,msg:'código '+code+' duplicado (ya está en la fila '+seen[code]+')'});return}
      seen[code]=fila;
      const old=byCode[code],flota=g(ix.flota);
      if(!flota&&!old){errores.push({fila,msg:code+': falta la FLOTA (tipo de equipo)'});return}
      let year=g(ix.year).replace(/\.0+$/,'');
      if(year&&!/^(19|20)\d\d$/.test(year)){avisos.push({fila,msg:code+': año "'+year+'" no válido, se omite'});year=''}
      const st={operativo:'OPERATIVO',inoperativo:'INOPERATIVO',enmantenimiento:'EN_MANTENIMIENTO'}[norm(g(ix.st))];
      if(g(ix.st)&&!st)avisos.push({fila,msg:code+': estado "'+g(ix.st)+'" no reconocido, no se cambia'});
      const base=old||{id:newId(),code,brand:'S/D',model:'S/D',serialNumber:'S/D',category:flota,hours:0,status:'OPERATIVO',location:'',off:[]};
      const set={category:flota,plate:g(ix.plate).toUpperCase(),serialNumber:g(ix.serial),model:g(ix.model),brand:g(ix.brand),year,provider:g(ix.prov),location:g(ix.loc),status:st,clase:g(ix.clase)};
      const o={...base,code};for(const k in set)if(set[k])o[k]=set[k];
      ok.push(o);old?actualizados++:nuevos++;
    });
    return{ok,errores,avisos,nuevos,actualizados};
  }
  function isoDate(v){
    if(v instanceof Date)return Number.isNaN(+v)?'':v.toISOString().slice(0,10);
    if(typeof v==='number'&&v>30000&&v<80000)return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);
    const s=str(v);let m=/^(\d{4})-(\d\d)-(\d\d)/.exec(s);
    if(!m){const p=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);if(p)m=[0,p[3],p[2].padStart(2,'0'),p[1].padStart(2,'0')]}
    if(!m)return '';
    const iso=m[1]+'-'+m[2]+'-'+m[3],d=new Date(iso+'T00:00:00Z');
    return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===iso?iso:'';
  }
  function parseRegistro(rows,fleet,cfg){
    const hd=findHeader(rows,['codigo','estado']);
    if(!hd)return null;
    const col=n=>hd.h.findIndex(x=>x.startsWith(n));
    const ix={equipo:hd.h.indexOf('equipo'),code:col('codigo'),st:col('estado'),hrs:col('hrs'),mot:col('motivo'),loc:col('ubicacion')};
    let fecha='';
    for(const r of rows.slice(0,hd.i)){const p=(r||[]).findIndex(v=>norm(v)==='fecha');if(p>=0){fecha=isoDate((r||[]).slice(p+1).find(v=>str(v)!==''));if(fecha)break}}
    const byCode={};fleet.forEach(e=>byCode[codeKey(e.code)]=e);
    const items=[],errores=[],seen=new Set();
    rows.slice(hd.i+1).forEach((r,n)=>{
      r=r||[];const fila=hd.i+n+2,g=i=>i<0?'':str(r[i]),code=codeKey(g(ix.code));
      if(!code)return;
      if(seen.has(code)){errores.push({fila,msg:'código '+code+' duplicado'});return}
      seen.add(code);
      const estado=parseEstado(g(ix.st));
      if(!estado){errores.push({fila,msg:code+': estado "'+g(ix.st)+'" no válido'});return}
      const e=byCode[code],equipo=e?e.category:g(ix.equipo);
      if(!equipo){errores.push({fila,msg:code+': no está en el maestro y no tiene tipo de equipo'});return}
      const s=snapshot({id:e?e.id:'X-'+norm(code),code,category:equipo,location:g(ix.loc)},cfg); // la categoría sale del tipo, nunca de la fila
      let hrs=parseHrs(ix.hrs<0?'':r[ix.hrs]);
      if(Number.isNaN(hrs)){errores.push({fila,msg:code+': horas "'+g(ix.hrs)+'" no válidas'});hrs=''}
      items.push({...s,estado,hrs:isDown(estado)?hrs:0,motivo:g(ix.mot)});
    });
    return{fecha,items,errores};
  }
  function parseHistorial(rows){
    const hd=findHeader(rows,['fecha','total','operativo']);
    if(!hd)return null;
    const col=n=>hd.h.findIndex(x=>x.startsWith(n));
    const ix={fecha:col('fecha'),total:col('total'),op:col('operativo'),sb:col('standby'),inop:col('inoperativo'),paro:col('conparo'),hrs:col('hrs'),obs:col('observ')};
    const dias=[],errores=[],seen=new Set();
    rows.slice(hd.i+1).forEach((r,n)=>{
      r=r||[];const fila=hd.i+n+2,fecha=isoDate(r[ix.fecha]),num=i=>i<0?0:Number(r[i]||0);
      if(!fecha||str(r[ix.total])==='')return;
      const k={total:num(ix.total),op:num(ix.op),sb:num(ix.sb),inop:num(ix.inop)+num(ix.paro),hrs:num(ix.hrs)};
      if(Object.values(k).some(v=>!Number.isFinite(v)||v<0)){errores.push({fila,msg:fecha+': hay números no válidos'});return}
      if(k.op+k.sb+k.inop!==k.total){errores.push({fila,msg:fecha+': los estados no suman el total'});return}
      if(seen.has(fecha)){errores.push({fila,msg:fecha+': fecha repetida'});return}
      seen.add(fecha);k.disp=disp(k.op,k.sb,k.total);
      dias.push({fecha,resumen:k,observaciones:ix.obs<0?'':str(r[ix.obs])});
    });
    return{dias,errores};
  }

  return{upgrade,safeReport,ESTADOS,COLOR,DEF_CATS,DEF_MAP,CAT_AUX,norm,config,catOf,isDown,parseEstado,parseHrs,sugerencia,isActive,itemsOf,toMap,kpis,disp,pct,resumen,catsFor,byCategory,catSummary,
    lastClosed,buildDraft,buildItems,missingItems,setEstado,validate,isJefe,canClose,canReopen,vbList,canEdit,close,reopen,diff,closed,stats,timeline,historyTable,
    parseEquipos,parseRegistro,parseHistorial,isoDate};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ES;
