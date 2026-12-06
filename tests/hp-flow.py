import asyncio, http.server, threading, functools, sys, json
from playwright.async_api import async_playwright
ROOT=__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
h=functools.partial(Q,directory=ROOT)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),h);threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    ctx=await b.new_context(viewport={'width':390,'height':800},accept_downloads=True)
    pg=await ctx.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    async def route(r):
      u=r.request.url
      if u.endswith('/index.html') or u.endswith('8765/'):
        import re
        t=open(ROOT+'/index.html',encoding='utf8').read();t=re.sub(r'\s+integrity="[^"]+"','',t)
        return await r.fulfill(body=t,content_type='text/html')
      if 'jspdf' in u: return await r.fulfill(path=ROOT+'/eqn/libs/jspdf.umd.min.js',content_type='text/javascript')
      if '127.0.0.1' in u: return await r.continue_()
      return await r.abort()
    await ctx.route('**/*',route)
    await pg.goto('http://127.0.0.1:8765/index.html');await pg.wait_for_timeout(1500)

    OK=[];BAD=[]
    def chk(name,cond,extra=''):
      (OK if cond else BAD).append(name); print(('PASS ' if cond else 'FAIL ')+name+(' '+str(extra) if (extra and not cond) else ''))
    async def ev(js): return await pg.evaluate(js)
    await ev("""(()=>{fleet=[{id:'f1',code:'CAT-D8-01',category:'TRACTOR',brand:'CAT',model:'D8',status:'ACTIVO',name:'D8',site:'Mina',hm:0},{id:'f2',code:'KOM-HD-02',category:'CAMIÓN',brand:'KOM',model:'HD',status:'ACTIVO',name:'HD',site:'Mina',hm:0}];
      staffList=[{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico',active:true},{uid:'t2',name:'Tec Dos',role:'tecnico',position:'Mecánico',active:true},
      {uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor',active:true},{uid:'s2',name:'Sup Dos',role:'supervisor',position:'Supervisor',active:true},
      {uid:'j1',name:'Jefe Mtto',role:'supervisor',position:'Jefe de Mantenimiento',active:true}]})()""")
    U={'t1':"{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico'}",'t2':"{uid:'t2',name:'Tec Dos',role:'tecnico',position:'Mecánico'}",
       's1':"{uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor'}",'s2':"{uid:'s2',name:'Sup Dos',role:'supervisor',position:'Supervisor'}",
       'j1':"{uid:'j1',name:'Jefe Mtto',role:'supervisor',position:'Jefe de Mantenimiento'}"}
    async def as_(u): await ev("me="+U[u]+";hpUnwatch();render()")
    SIG="'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='"
    H=lambda extra='': "({fleetId:'f1',equipoCod:'CAT-D8-01',flota:'TRACTOR',proveedor:'',area:'Taller',componente:'Motor',resp:'EMPRESA',turnoAp:'DIA',prioridad:'ALTA',fecha:'2026-11-30',hora:'08:00',horom:1000,motivo:'MCI',motOtro:'',sintoma:'Fuga de aceite',sistemas:['MOTOR'],sisOtro:'',descripcion:'Cambio de sello',recs:['Revisar torque'],obs:'',acts:{a1:{id:'a1',n:1,desc:'Drenar aceite',estado:'PENDIENTE'},a2:{id:'a2',n:2,desc:'Cambiar sello',estado:'PENDIENTE'}},tecs:[],firmas:{},relevos:{},"+extra+"})"
    # 1 apertura por técnico en bandeja
    await as_('t1')
    r=await ev("hpCreate("+H("modo:'BANDEJA',supUid:'',supName:'',supAcepto:false,status:'PENDIENTE_ASIGNACION'")+").then(h=>h.id)")
    chk('apertura técnico -> código HP-',str(r).startswith('HP-'),r); hid=r
    r2=await ev("hpCreate("+H("modo:'BANDEJA',supUid:'',supName:'',supAcepto:false,status:'PENDIENTE_ASIGNACION'")+").then(h=>h.id)")
    chk('correlativo distinto',r2!=hid and r2>hid,(hid,r2))
    chk('técnico no puede asumir', (await ev("isSup()"))==False)
    # 2 asumir + programar + firmar en un solo paso (sin firma del técnico)
    await as_('s1')
    bad=await ev(f"hpAsumirProg('{hid}',{{tecs:[],fecha:'2026-11-30',turno:'DIA'}},{SIG}).then(()=>hpById('{hid}').status)")
    chk('asumir sin técnico no avanza',bad=='PENDIENTE_ASIGNACION',bad)
    await ev(f"hpAsumirProg('{hid}',{{tecs:[{{uid:'t1',name:'Tec Uno'}},{{uid:'t1',name:'Tec Uno'}}],fecha:'2026-11-30',turno:'DIA'}},{SIG})")
    st=await ev(f"hpById('{hid}')"); chk('sup1 asume y programa -> EN_EJECUCION, técnicos sin duplicar',st['status']=='EN_EJECUCION' and st['supUid']=='s1' and len(st['tecs'])==1 and st['inicioReal'],st['status'])
    chk('firma del supervisor autoriza el inicio; el técnico no firma',await ev(f"!!hpById('{hid}').firmas.ini_sup && !hpById('{hid}').firmas.ini_tec"))
    await as_('s2'); await ev(f"hpAsumirProg('{hid}',{{tecs:[{{uid:'t2',name:'Tec Dos'}}],fecha:'2026-12-01',turno:'DIA'}},{SIG})")
    st=await ev(f"hpById('{hid}')"); chk('sup2 no puede quitársela',st['supUid']=='s1')
    await as_('t1'); await ev(f"hpAsumirProg('{r2}',{{tecs:[{{uid:'t1',name:'Tec Uno'}}],fecha:'2026-12-01',turno:'DIA'}},{SIG})")
    chk('técnico no puede asumir',(await ev(f"hpById('{r2}').status"))=='PENDIENTE_ASIGNACION')
    # 5 actividades
    await ev(f"hpSaveAct('{hid}',{{id:'a1',desc:'Drenar aceite',estado:'EJECUTADA',ini:'2026-11-30T08:10',fin:'2026-11-30T09:00',resp:{{uid:'t1',name:'Tec Uno'}},obs:'ok'}})")
    chk('act sin justificar NO_EJECUTADA rechazada',await ev(f"hpSaveAct('{hid}',{{id:'a9',desc:'x',estado:'NO_EJECUTADA'}})")==False)
    await ev(f"hpSaveAct('{hid}',{{id:'a2',desc:'Cambiar sello',estado:'PARCIAL',ini:'2026-11-30T09:10',obs:'falta torque'}})")
    await ev(f"hpSaveAct('{hid}',{{id:'a3',desc:'Limpieza adicional',estado:'EN_PROCESO',ini:'2026-11-30T09:30'}})")
    st=await ev(f"hpById('{hid}')"); chk('3 actividades, 1 añadida marcada extra',len(st['acts'])==3 and st['acts']['a3']['extra'],list(st['acts']))
    # fotos
    await ev("""(async()=>{const mk=(c)=>new Promise(r=>{const k=document.createElement('canvas');k.width=1600;k.height=900;const x=k.getContext('2d');x.fillStyle=c;x.fillRect(0,0,1600,900);k.toBlob(b=>r(new File([b],'f.jpg',{type:'image/jpeg'})),'image/jpeg')});
      window.__f=[await mk('#c33'),await mk('#3c3'),await mk('#33c')]})()""")
    await ev(f"hpWatchLocal=hpWatchLocal;hpW={{id:'{hid}',un:[]}}")
    await ev(f"hpAddPhotos('{hid}','a1','ANTES',[__f[0],__f[1]])")
    await ev(f"hpAddPhotos('{hid}','a1','DESPUES',[__f[2]])")
    await ev(f"hpAddPhotos('{hid}','a2','ANTES',__f)")
    n=await ev("hpD.fotos.length"); chk('6 fotos guardadas por separado',n==6,n)
    chk('fotos comprimidas (<900KB y 1280px)',await ev("hpD.fotos.every(f=>f.data.length<900000)"))
    chk('foto con fecha y usuario',await ev("hpD.fotos.every(f=>f.ts&&f.by&&f.byUid)"),await ev("hpD.fotos[0]"))
    await as_('t2'); b4=await ev("hpD.fotos.length"); await ev(f"hpAddPhotos('{hid}','a1','ANTES',[__f[0]])"); chk('técnico ajeno no sube fotos',await ev("hpD.fotos.length")==b4)
    # 6 relevo
    await as_('s1')
    rid=await ev(f"hpRelevoCrear('{hid}',{{condEquipo:'Parado, sello cambiado a medias',seguridad:'Bloqueo LOTO activo',obs:'',recom:'Torquear',sig:{SIG}}},[])")
    st=await ev(f"hpById('{hid}')"); chk('relevo -> EN_RELEVO',st['status']=='EN_RELEVO' and rid,st['status'])
    await as_('s1'); await ev(f"hpRelevoRecibir('{hid}','{rid}',{{tecs:[{{uid:'t2',name:'Tec Dos'}}],turno:'NOCHE',sig:{SIG}}})")
    chk('el mismo sup no recibe su relevo',(await ev(f"hpById('{hid}').status"))=='EN_RELEVO')
    await as_('s2'); await ev(f"hpRelevoRecibir('{hid}','{rid}',{{tecs:[{{uid:'t2',name:'Tec Dos'}}],turno:'NOCHE',sig:{SIG},obs:'recibido'}})")
    st=await ev(f"hpById('{hid}')"); chk('recibe -> EN_EJECUCION mismo código, sup2, turno NOCHE',st['status']=='EN_EJECUCION' and st['supUid']=='s2' and st['turno']=='NOCHE' and st['id']==hid,st)
    chk('historial relevo conservado',st['relevos'][rid]['estado']=='RECIBIDO' and st['relevos'][rid]['supSal']['uid']=='s1')
    # 7 cierre
    await as_('t2')
    await ev(f"hpSaveAct('{hid}',{{id:'a2',desc:'Cambiar sello',estado:'EJECUTADA',ini:'2026-11-30T21:00',fin:'2026-11-30T22:00',resp:{{uid:'t2',name:'Tec Dos'}}}})")
    await ev(f"hpSaveAct('{hid}',{{id:'a3',desc:'Limpieza adicional',estado:'NO_EJECUTADA',just:'Sin material'}})")
    await ev(f"hpSign('{hid}','fin_tec',{SIG},{{cierre:{{fecha:'2026-11-30',hora:'22:30',horom:1003,obs:'listo'}}}})")
    chk('culminar sin análisis de falla (correctivo) no avanza',(await ev(f"hpById('{hid}').status"))=='EN_EJECUCION')
    # interfaz de estado por actividad: Realizada / Parcial / No realizada, con la firma al final
    await ev(f"hpOpen('{hid}','eje')")
    tx=await ev("document.querySelector('#hpd').innerText")
    chk('Ejecución: avance en % y firma al final',('Avance de actividades' in tx) and ('Realizada' in tx) and tx.rfind('Culminar trabajos')>tx.rfind('ACTIVIDAD'),tx[:200])
    await ev(f"hpActSet('{hid}','a3','pa')")
    tx2=await ev("document.querySelector('#hpd').innerText")
    chk('Parcial pide un motivo antes de guardar',(await ev(f"hpById('{hid}').acts.a3.estado"))=='NO_EJECUTADA' and 'Elige un motivo' in tx2,tx2[-300:])
    await ev(f"hpActMot('{hid}','a3','Sin tiempo')")
    chk('el motivo guarda la actividad como Parcial',(await ev(f"hpById('{hid}').acts.a3.estado"))=='PARCIAL' and 'Sin tiempo' in (await ev(f"hpById('{hid}').acts.a3.just")))
    await ev(f"hpActSet('{hid}','a3','ok')")
    chk('Realizada deja la actividad ejecutada con inicio y término',(await ev(f"hpById('{hid}').acts.a3.estado"))=='EJECUTADA' and bool(await ev(f"hpById('{hid}').acts.a3.fin")))
    await ev(f"hpSaveAct('{hid}',{{id:'a3',desc:'Limpieza adicional',estado:'NO_EJECUTADA',fin:'',just:'Sin material'}})")
    AN="an:{causas:['DESGASTE NATURAL'],accion:'Cambio de sello y torque',pruebas:['SIN FUGAS','PRUEBA DE FUNCIONAMIENTO OK'],estFin:'OPERATIVO'}"
    await ev(f"hpSign('{hid}','fin_tec',{SIG},{{cierre:{{fecha:'2026-11-30',hora:'22:30',horom:1003,obs:'listo',{AN}}}}})")
    chk('análisis del técnico guardado',await ev(f"hpById('{hid}').cierre.an.estFin")=='OPERATIVO')
    st=await ev(f"hpById('{hid}')"); chk('técnico culmina -> PENDIENTE_VERIFICACION',st['status']=='PENDIENTE_VERIFICACION',st['status'])
    await as_('s2'); await ev(f"hpSign('{hid}','fin_sup',{SIG},{{verifOk:true,obs:'ok'}})")
    st=await ev(f"hpById('{hid}')"); chk('verificar y cerrar en una firma -> CERRADA con fecha y responsable',st['status']=='CERRADA' and st['cerradaAt'] and st['cerradaPor'],st['status'])
    st=await ev(f"hpById('{hid}')"); chk('cierra -> CERRADA con fecha',st['status']=='CERRADA' and st['cerradaAt'],st['status'])
    await ev(f"hpSaveAct('{hid}',{{id:'a1',desc:'cambio',estado:'EJECUTADA',ini:'2026-11-30T08:10',fin:'2026-11-30T09:00'}})")
    chk('hoja cerrada no admite cambios',(await ev(f"hpById('{hid}').acts.a1.desc"))=='Drenar aceite')
    nf=await ev("hpLsGet('hp_firmas').length"); chk('firmas guardadas (3 inicio/cierre + 2 relevo)=5',nf==5,nf)
    na=await ev("hpLsGet('hp_audit').length"); chk('auditoría registrada',na>=14,na)
    # backlog + hoja: reporte completo y backlog abierto si quedan actividades sin completar
    await ev("put('backlogs',{id:'bk1',num:'BK-0001',status:'EN_EJECUCION',fleetId:'f1',component:'Sello',system:'Motor',criticality:'P2',observationDate:'2026-11-28',actividad:'Drenar aceite\\nCambiar sello',reqs:[],log:[]})")
    await as_('t1'); h2=await ev("hpCreate("+H("modo:'BANDEJA',supUid:'',supName:'',supAcepto:false,status:'PENDIENTE_ASIGNACION',bkId:'bk1',bkNum:'BK-0001'")+").then(h=>h.id)")
    await as_('s1'); await ev(f"hpAsumirProg('{h2}',{{tecs:[{{uid:'t1',name:'Tec Uno'}}],fecha:'2026-12-01',turno:'DIA'}},{SIG})")
    await as_('t1')
    await ev(f"hpSaveAct('{h2}',{{id:'a1',desc:'Drenar aceite',estado:'EJECUTADA',ini:'2026-12-01T08:00',fin:'2026-12-01T09:00',resp:{{uid:'t1',name:'Tec Uno'}}}})")
    await ev(f"hpSaveAct('{h2}',{{id:'a2',desc:'Cambiar sello',estado:'NO_EJECUTADA',just:'Falta repuesto'}})")
    await ev(f"hpSign('{h2}','fin_tec',{SIG},{{cierre:{{fecha:'2026-12-01',hora:'12:00',horom:1010,obs:'',{AN}}}}})")
    await as_('s1'); await ev(f"hpSign('{h2}','fin_sup',{SIG},{{verifOk:true,obs:'ok'}})")
    hh=await ev(f"hpById('{h2}').status"); chk('hoja con pendientes se cierra',hh=='CERRADA',hh)
    bb=await ev("backlogs.find(b=>b.id==='bk1')")
    chk('backlog NO se cierra: sigue abierto con lo pendiente',bb['status']=='PLANIFICADO' and bb['actividad']=='Cambiar sello' and len(bb['pendActs'])==1 and bb['pendActs'][0]['motivo']=='Falta repuesto' and not bb.get('hpId'),bb)
    rp=await ev("sps.find(s=>s.hpId==='"+h2+"')")
    chk('reporte con análisis y pendientes',rp and rp['causas']==['DESGASTE NATURAL'] and rp['estFin']=='OPERATIVO' and len(rp['pend'])==1 and rp['tEf']==1,rp)
    await ev("loadedCols.add('hp_hojas')")
    await as_('j1'); tj=await ev("hpTodo().some(x=>x.k==='incomp'&&x.h.id==='"+h2+"')")
    chk('alerta al jefe por actividades sin completar',tj)
    await as_('s1'); ts=await ev("hpTodo().some(x=>x.k==='incomp')"); chk('el supervisor no recibe la alerta del jefe',not ts)
    await as_('j1'); await ev(f"hpJefeRev('{h2}','Falta repuesto, se reprograma')")
    chk('jefe revisa y desaparece la alerta de esa hoja',not await ev("hpTodo().some(x=>x.k==='incomp'&&x.h.id==='"+h2+"')"))
    await as_('j1'); await ev(f"hpOpen('{h2}','cie')"); tcj=(await ev("document.querySelector('#hpd').innerText")).lower()
    chk('jefe ve actividades sin completar con su motivo y el análisis',('actividades sin completar' in tcj) and ('falta repuesto' in tcj) and ('estado final del equipo' in tcj) and ('revisado por' in tcj),tcj[:300])
    chk('Cierre (jefe): resumen con contadores y lista de actividades',all(x in tcj for x in ['resumen del trabajo realizado','realizadas','no realizadas','avance','motivo: falta repuesto']),tcj[:400])
    blk=await ev(f"hpAnBlock(hpById('{h2}'),{{}},'t')"); chk('bloque de análisis con causa, acción, pruebas y estado final',all(x in blk for x in ['Causa raíz *','Acción realizada','Pruebas y verificación','Estado final del equipo *']))
    await ev("hide()")
    # apartados del detalle según perfil
    await as_('t2'); await ev(f"hpOpen('{hid}')")
    tt=await ev("[...document.querySelectorAll('#hpd .hp-s,#hpd .hp-tabs2 button')].map(b=>b.textContent.trim())")
    chk('técnico no ve Historial y sí Ejecución/Relevos(hay relevo)',not any('Historial' in x for x in tt) and any('Ejecución' in x for x in tt) and any('Relevos' in x for x in tt),tt)
    await ev("hpTab='prog';hpDetail()");tp=await ev("document.querySelector('#hpd').innerText")
    chk('técnico en Asignación: ve programación pero no actividades ni firmas de inicio','Programación y técnico' in tp and 'Actividades programadas' not in tp and 'Firmas de inicio' not in tp)
    await ev("hpTab='cie';hpDetail()");tc=await ev("document.querySelector('#hpd').innerText")
    chk('técnico en Cierre: ve validación y PDF (hoja cerrada), sin firmas ni verificación',('Validada y cerrada' in tc) and ('Previsualizar' in tc) and ('Firmas de conformidad' not in tc) and ('Verificación y cierre (supervisor)' not in tc),tc[:300])
    await as_('s2'); await ev(f"hpOpen('{hid}')")
    ts=await ev("[...document.querySelectorAll('#hpd .hp-s,#hpd .hp-tabs2 button')].map(b=>b.textContent.trim())")
    chk('supervisor ve Historial',any('Historial' in x for x in ts),ts)
    await ev("hide()")
    await as_('s2'); await ev(f"hpTab='eje';hpOpen('{hid}','eje')");te=await ev("document.querySelector('#hpd').innerText")
    chk('ejecución sin fotos del después','DESPUÉS' not in te.upper() and 'Foto' in te and 'Avance de actividades' in te,te[:200])
    # anulación: solo jefe
    await as_('s1'); await ev(f"hpAnular('{r2}','x')"); chk('supervisor común no anula',(await ev(f"hpById('{r2}').status"))=='PENDIENTE_ASIGNACION')
    await as_('j1'); await ev(f"hpAnular('{r2}','Duplicada')"); chk('jefe anula',(await ev(f"hpById('{r2}').status"))=='ANULADA')
    # PDF
    P=await ev(f"(async()=>{{const h=hpById('{hid}');const P=await hpPdf(h);const b=new Uint8Array(await P.blob.arrayBuffer());return {{pages:P.pages,name:P.name,size:b.length,b64:btoa(String.fromCharCode(...b.slice(0,8)))}}}})()")
    chk('PDF generado',P['pages']>=3 and P['size']>5000,P)
    pdf=await ev(f"(async()=>{{const P=await hpPdf(hpById('{hid}'));const b=new Uint8Array(await P.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}})()")
    import base64;open('/tmp/hp.pdf','wb').write(base64.b64decode(pdf)); print('PDF pages',P['pages'])
    # UI: panel y detalle en móvil
    await as_('j1'); await ev("tab('hp')"); await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/hp_panel.png',full_page=True)
    await ev(f"hpOpen('{hid}')"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/hp_det.png')
    await ev("hide()"); await ev("hpForm()"); await pg.wait_for_timeout(400)
    chk('form: equipo deshabilitado de opciones hasta elegir flota',await ev("$('hp-eq').options.length")==1)
    await pg.select_option('#hp-flota','CAMIÓN')
    chk('form: filtra equipos por flota',await ev("[...$('hp-eq').options].map(o=>o.text).join('|')")=='Selecciona el equipo|KOM-HD-02 · KOM HD')
    await pg.select_option('#hp-eq','f2'); await pg.screenshot(path='/tmp/hp_form.png')
    await ev("hide()"); await ev("openBack()"); await pg.wait_for_timeout(400)
    chk('backlog: equipo vacío hasta elegir la flota',await ev("$('bk-eq').options.length")==1)
    await pg.select_option('#bk-flota','CAMIÓN')
    chk('backlog: filtra equipos por flota',await ev("[...$('bk-eq').options].map(o=>o.text).join('|')")=='Selecciona el equipo|KOM-HD-02 · KOM HD')
    await pg.select_option('#bk-eq','f2'); chk('backlog: elige el equipo de la flota',await ev("document.querySelector('#modal select[name=fleetId]').value")=='f2')
    await ev("hide()"); await ev("openBackPre({code:'CAT-D8-01',component:'Sello'})"); await pg.wait_for_timeout(300)
    chk('backlog desde alerta: preselecciona flota y equipo',await ev("$('bk-flota').value")=='TRACTOR' and await ev("document.querySelector('#modal select[name=fleetId]').value")=='f1')
    print('SUMMARY',len(OK),'ok',len(BAD),'fail',BAD)
    print('PAGE ERRORS',[e for e in errs if 'ERR_FAILED' not in e and 'firebase' not in e])
    await b.close()
asyncio.run(main())
