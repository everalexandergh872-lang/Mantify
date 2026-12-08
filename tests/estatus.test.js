// Estatus de equipos · pruebas unitarias:  node --test tests/estatus.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const ES=require('../estatus-core.js');
const cfg=ES.config(null);
const plan={id:'a',uid:'a',name:'Planner',role:'admin'},jefe={uid:'j',name:'Jefe',role:'supervisor',position:'Jefe de mantenimiento'},
  sup={uid:'s',name:'Sup',role:'supervisor',position:'Supervisor'},tec={uid:'t',name:'Tec',role:'tecnico'};
const eq=(id,code,category,location='Lastre',x={})=>({id,code,category,location,brand:'M',model:'X',serialNumber:'S',status:'OPERATIVO',...x});
const fleet=[eq('f1','EX-01','Excavadora'),eq('f2','VO-01','Volquete'),eq('f3','CA-01','Camioneta','Stand by'),eq('f4','MB-01','Minibús')];
const draft=(fecha='2026-12-01',reports=[],fl=fleet)=>ES.buildDraft({fecha,fleet:fl,reports,cfg,user:tec,now:1});
const down=(r,eid,estado='INOPERATIVO',hrs=5,motivo='Fuga')=>{r.items[eid]={...ES.setEstado(r.items[eid],estado),hrs,motivo};return r};

test('KPIs: los estados suman el total y la disponibilidad es (op+stand by)/total',()=>{
  const I=['OPERATIVO','OPERATIVO','STAND BY','INOPERATIVO','INOPERATIVO','OPERATIVO'].map((estado,n)=>({codigo:'E'+n,estado,hrs:ES.isDown(estado)?2.25:0}));
  const k=ES.kpis(I);
  assert.deepEqual([k.total,k.op,k.sb,k.inop],[6,3,1,2]);
  assert.equal(k.op+k.sb+k.inop,k.total);
  assert.equal(k.disp,66.7);assert.equal(k.hrs,4.5);
  assert.equal(ES.kpis([]).disp,0);
  assert.throws(()=>ES.kpis([{codigo:'Z',estado:'OTRO'}]));
});

test('Validaciones: motivo y horas obligatorios si está inoperativo',()=>{
  const r=draft();r.items.f1=ES.setEstado(r.items.f1,'INOPERATIVO');
  assert.deepEqual(ES.validate(r).map(e=>e.msg),['Falta el motivo','Faltan las horas inoperativas']);
  r.items.f1.motivo='  ';r.items.f1.hrs=-1;
  assert.deepEqual(ES.validate(r).map(e=>e.msg),['Falta el motivo','Las horas inoperativas no pueden ser negativas']);
  down(r,'f1','INOPERATIVO',0,'Neumático');assert.equal(ES.validate(r).length,0,'0 horas es válido');
  r.items.f2.hrs=3;assert.match(ES.validate(r)[0].msg,/0 horas/);
  const back=ES.setEstado(down(draft(),'f1').items.f1,'STAND BY');assert.deepEqual([back.hrs,back.motivo],[0,'']);
});

test('Un solo reporte por fecha',()=>{
  const r=draft();assert.throws(()=>draft(r.fecha,[r]),e=>e.code==='EXISTE');
});

test('Copia del día anterior',()=>{
  const d1=draft('2026-12-01');down(d1,'f2','INOPERATIVO',8,'Motor');d1.items.f1={...ES.setEstado(d1.items.f1,'STAND BY'),ubicacion:'Virrila',motivo:'sin frente'};
  const c1=ES.close(d1,sup,{now:2}).report;
  const abierto=down(draft('2026-12-02',[c1]),'f4');
  const fl=[...fleet.filter(e=>e.id!=='f3'),eq('f3','CA-01','Camioneta','x',{off:['est']}),eq('f5','TR-01','Tractor','Taller')];
  const d3=draft('2026-12-03',[c1,abierto],fl);
  assert.equal(d3.base,'2026-12-01','copia el último CERRADO, no un borrador');
  assert.deepEqual([d3.items.f2.estado,d3.items.f2.hrs,d3.items.f2.motivo],['INOPERATIVO',8,'Motor']);
  assert.deepEqual([d3.items.f1.estado,d3.items.f1.ubicacion,d3.items.f1.hrs,d3.items.f1.motivo],['STAND BY','Virrila',0,'']);
  assert.equal(d3.items.f3,undefined,'inactivo fuera');
  assert.deepEqual([d3.items.f5.estado,d3.items.f5.ubicacion,d3.items.f5.nuevo],['OPERATIVO','Taller',true]);
  assert.equal(draft('2026-11-30',[c1]).base,'','un día anterior no copia del futuro');
});

test('El sugerido por ubicación no cambia el estado',()=>{
  assert.equal(draft().items.f3.estado,'OPERATIVO');assert.equal(ES.sugerencia('Stand by'),'STAND BY');assert.equal(ES.sugerencia('Taller'),'INOPERATIVO');
});

test('Cierre: valida, congela la copia y el maestro ya no lo altera',()=>{
  const fl=fleet.map(e=>({...e})),r=draft('2026-12-01',[],fl);
  assert.throws(()=>ES.close(r,tec),/supervisor/);
  r.items.f1=ES.setEstado(r.items.f1,'INOPERATIVO');assert.throws(()=>ES.close(r,sup),e=>e.errores.length===2);
  down(r,'f1','INOPERATIVO','1,5');const c=ES.close(r,sup,{now:9}).report;
  assert.deepEqual([c.estado,c.cerradoPor,c.cerradoEn,c.items.f1.hrs,c.resumen.inop,c.resumen.disp],['CERRADO','Sup',9,1.5,1,75]);
  fl[0].code='CAMBIADO';fl[0].category='Volquete';fl[0].location='Otro';cfg.cats[0].nombre='X';
  assert.deepEqual([c.items.f1.codigo,c.items.f1.categoria,c.items.f1.ubicacion,c.cats[0].nombre],['EX-01','EXCAVADORAS','Lastre','EXCAVADORAS']);
  cfg.cats[0].nombre='EXCAVADORAS';
  assert.equal(ES.canEdit(c,plan),false);assert.throws(()=>ES.close(c,plan),/ya está cerrado/);
});

test('Reapertura: solo planner o jefe, con motivo y auditoría; el recierre registra cambios',()=>{
  const c=ES.close(draft(),sup,{now:2}).report;
  assert.throws(()=>ES.reopen(c,sup,'x'),/jefe/);assert.throws(()=>ES.reopen(c,tec,'x'),/jefe/);assert.throws(()=>ES.reopen(c,jefe,' '),/motivo/);
  const o=ES.reopen(c,jefe,'Error de captura',{now:3,auditId:'A1'});
  assert.deepEqual([o.report.estado,o.report.lastAudit,o.audit.accion,o.audit.por,o.audit.motivo],['BORRADOR','A1','REAPERTURA','Jefe','Error de captura']);
  down(o.report,'f2','INOPERATIVO',2,'Frenos');
  const again=ES.close(o.report,sup,{now:4,auditId:'A2'});
  assert.equal(again.audit.accion,'RECIERRE');assert.deepEqual(again.audit.cambios.map(x=>x.codigo),['VO-01']);
  assert.equal(again.report.antesReapertura,undefined);
});

test('Mapeo de categorías por tipo (nunca por posición)',()=>{
  const m={'Excavadora':'EXCAVADORAS','Cargador Frontal':'CARGADORES','Tractor':'TRACTORES','Tractor de Oruga':'TRACTORES','Volquete':'VOLQUETES','Cisterna de Agua':'CISTERNAS',
    'Camioneta':'PERSONAL','Minibús':'PERSONAL','Tracto-Cama Baja':'TRANSPORTE_EQ','Carreta-Cama baja':'TRANSPORTE_EQ','Zaranda':'ZARANDAS','Grupo electrógeno':'ENERGIA','Torre de iluminación':'ILUMINACION',
    'Motoniveladora':'AUXILIARES','Rodillo Compactador':'AUXILIARES','Telehander':'AUXILIARES','Motobomba':'AUXILIARES','Camión Minero':'AUXILIARES','Cosa nueva':'AUXILIARES'};
  for(const[t,c]of Object.entries(m))assert.equal(ES.catOf(t,cfg),c,t);
  assert.equal(ES.catOf('MINIBUS',cfg),'PERSONAL');
  assert.equal(ES.catOf('Motobomba',ES.config({map:{motobomba:'VOLQUETES'}})),'VOLQUETES','editable');
  const p=ES.parseRegistro([['Fecha:','04/12/2026'],['Categoría','Equipo','Código','Estado','Hrs Inop.','Motivo','Ubicación'],['VOLQUETES','Excavadora','EX-01','Operativo','','','']],fleet,cfg);
  assert.equal(p.items[0].categoria,'EXCAVADORAS');assert.equal(p.fecha,'2026-12-04');
});

test('Importar equipos: segunda columna ESTADO = clase, duplicados y actualización',()=>{
  const H=['ITEM','FLOTA','CÓDIGO INTERNO','PLACA','SERIE','MODELO','MARCA','AÑO','PROVEEDOR','UBICACIÓN','ESTADO','ESTADO'];
  const p=ES.parseEquipos([H,[1,'Volquete','VO-01','ABC','S1','FMX','Volvo',2023,'IF','Riego','Operativo','Línea Blanca'],[2,'Tractor','TR-09','','','D8','Cat','','','','','Línea Amarilla'],[3,'Tractor','tr-09'],[4,'','ZZ-1'],[5,'Tractor','']],fleet,()=>'N1');
  assert.deepEqual([p.ok.length,p.nuevos,p.actualizados,p.errores.map(e=>e.fila)],[2,1,1,[4,5,6]]);
  assert.deepEqual([p.ok[0].id,p.ok[0].clase,p.ok[0].location],['f2','Línea Blanca','Riego']);
});

test('Historial: lectura, indicadores y línea de tiempo',()=>{
  const p=ES.parseHistorial([['Fecha','Total','Operativo','Stand By','Inoperativo','Con paro','Hrs Inop.','% Disponib.','Observaciones'],[new Date('2026-12-01T00:00:00Z'),10,8,1,1,0,4,0.9,'ok'],['02/12/2026',10,8,1,0,0,0,0,''],['31/02/2026',1,1,0,0,0,0,1,'']]);
  assert.equal(p.dias.length,1);assert.equal(p.dias[0].resumen.disp,90);assert.equal(p.errores.length,1);
  const a=ES.close(down(draft('2026-12-01'),'f1','INOPERATIVO',4,'Motor'),sup).report,b=ES.close(draft('2026-12-02',[a]),sup).report;
  const s=ES.stats(ES.closed([b,a]));assert.deepEqual([s.dias,s.dispProm,s.dispMin,s.hrs,s.inopProm],[2,75,75,8,1]);
  const t=ES.timeline([a,b],'EX-01');assert.deepEqual([t.diasInop,t.hrs,t.motivos[0].n],[2,8,2]);
});

test('Datos manipulados no entran',()=>{
  const r=draft();assert.ok(ES.safeReport(r));
  r.items.f1.estado='<img>';assert.equal(ES.safeReport(r),false);
});

test('V°B° del cierre: se congela con quién lo insertó y se borra al reabrir',()=>{
  const sig='data:image/png;base64,iVBORw0KGgo=',vb={uid:'j',name:'Jefe',date:'2026-12-01',sig};
  const c=ES.close(draft(),sup,{now:2,vb}).report;
  assert.deepEqual([c.vb.name,c.vb.por,c.vb.porUid],['Jefe','Sup','s']);
  assert.ok(ES.safeReport(c));
  assert.ok(!ES.safeReport({...c,vb:{...c.vb,sig:'x" onerror="a'}}));
  assert.throws(()=>ES.close(draft(),sup,{vb:{...vb,sig:''}}));
  assert.equal(ES.reopen(c,jefe,'error',{now:3}).report.vb,undefined);
  assert.equal(ES.close(draft(),sup,{now:2}).report.vb,undefined);
  assert.deepEqual(ES.vbList([{...sup,active:true},{...jefe},plan,tec]).map(u=>u.uid),['j','s']);
});

test('Estado retirado "CON PARO": lo guardado se lee como INOPERATIVO y ya no se puede asignar',()=>{
  const r=draft();r.items.f1={...r.items.f1,estado:'CON PARO',hrs:3,motivo:'Motor'};
  const u=ES.upgrade(r);assert.ok(ES.safeReport(u));
  assert.deepEqual([u.items.f1.estado,u.items.f1.hrs,u.items.f1.motivo,r.items.f1.estado],['INOPERATIVO',3,'Motor','CON PARO']);
  assert.deepEqual(ES.upgrade({resumen:{total:3,op:1,sb:0,inop:1,paro:1,hrs:2,disp:33.3}}).resumen,{total:3,op:1,sb:0,inop:2,hrs:2,disp:33.3});
  assert.throws(()=>ES.setEstado(u.items.f1,'CON PARO'));
  const h=ES.parseHistorial([['Fecha','Total','Operativo','Stand By','Inoperativo','Con paro','Hrs Inop.'],['02/12/2026',10,7,1,1,1,4]]);
  assert.equal(h.dias[0].resumen.inop,2);
});
