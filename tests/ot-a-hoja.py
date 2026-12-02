import asyncio, http.server, threading, functools, re, os
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8767),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
SIG="'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport={'width':1000,'height':1000}); pg=await ctx.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    async def route(r):
      u=r.request.url
      if u.endswith('/index.html') or u.endswith('8767/'):
        t=open(ROOT+'/index.html',encoding='utf8').read();t=re.sub(r'\s+integrity="[^"]+"','',t);return await r.fulfill(body=t,content_type='text/html')
      if 'jspdf' in u: return await r.fulfill(path=ROOT+'/eqn/libs/jspdf.umd.min.js',content_type='text/javascript')
      if '127.0.0.1' in u: return await r.continue_()
      return await r.abort()
    await ctx.route('**/*',route)
    await pg.goto('http://127.0.0.1:8767/index.html');await pg.wait_for_timeout(1500)
    ev=pg.evaluate; R=[]
    def chk(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' '+str(x)))
    await ev("""(()=>{fleet=[{id:'f1',code:'TR-IF-01',category:'TRACTOR',brand:'Caterpillar',model:'D6TXL',status:'ACTIVO',hours:768}];
      staffList=[{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico',active:true},{uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor',active:true},{uid:'s2',name:'Sup Dos',role:'supervisor',position:'Supervisor',active:true}];
      window.fleetIn=()=>fleet;})()""")
    U={'t1':"{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico'}",'s1':"{uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor'}",'s2':"{uid:'s2',name:'Sup Dos',role:'supervisor',position:'Supervisor'}"}
    async def as_(u): await ev("me="+U[u]+";hpUnwatch();render()")
    async def vida(hid,tec='t1',tn='Tec Uno'):
      await as_('s1'); await ev(f"hpClaim('{hid}')")
      await ev(f"hpSaveProg('{hid}',{{tecs:[{{uid:'{tec}',name:'{tn}'}}],fecha:'2026-12-02',turno:'DIA'}})")
      await as_(tec); await ev(f"hpSign('{hid}','ini_tec',{SIG})")
      await as_('s1'); await ev(f"hpSign('{hid}','ini_sup',{SIG})")
      for a in await ev(f"Object.keys(hpById('{hid}').acts)"):
        await ev(f"hpSaveAct('{hid}',{{id:'{a}',desc:hpById('{hid}').acts['{a}'].desc,estado:'EJECUTADA',ini:'2026-12-02T08:10',fin:'2026-12-02T09:00',resp:{{uid:'{tec}',name:'{tn}'}}}})")
      await as_(tec); await ev(f"hpSign('{hid}','fin_tec',{SIG},{{cierre:{{fecha:'2026-12-02',hora:'10:00',horom:770,obs:'listo'}}}})")
      await as_('s1'); await ev(f"hpSign('{hid}','fin_sup',{SIG},{{verifOk:true,obs:'ok'}})")
      await ev(f"hpCerrar('{hid}')"); await pg.wait_for_timeout(500)
    # ---------- BACKLOG ----------
    await as_('t1')
    await ev("""backlogs.push({id:'BKL-1',num:'BL-0001',fleetId:'f1',observationDate:'2026-12-01',detectedBy:'Tec Uno',component:'Manguera',system:'Sistema de combustible',description:'Fuga',actividad:'Cambiar manguera\\nPurgar sistema',criticality:'P1',workType:'Correctivo / Falla / Observación',condicion:'En operación – requiere parada programada',status:'REGISTRADO',apr:'APROBADO',vbSup:{name:'Sup Uno',date:'2026-12-01'},parts:[{np:'1R-0750',d:'Filtro',cant:2,med:'u'}],reqs:[],log:[]})""")
    await as_('t1'); await ev("bkGenHp('BKL-1')"); await pg.wait_for_timeout(300)
    chk('técnico no genera la hoja desde el backlog',not await ev("backlogs[0].hpId"))
    await as_('s1'); await ev("bkGenHp('BKL-1')"); await pg.wait_for_timeout(500)
    bk=await ev("backlogs[0]"); chk('backlog vinculado a hoja y PLANIFICADO',bool(bk.get('hpId')) and bk['status']=='PLANIFICADO',(bk.get('hpId'),bk['status']))
    hj=await ev("hojas[0]"); chk('hoja BORRADOR con 2 actividades y bkId',hj['status']=='BORRADOR' and len(hj['acts'])==2 and hj['bkId']=='BKL-1',hj['status'])
    chk('hoja trae repuestos en observaciones','1R-0750' in hj['obs'])
    html=await ev("bkDetail('BKL-1');document.getElementById('modal').innerText")
    chk('detalle del backlog sin «OT» y con hoja',not re.search(r'\bOT\b',html) and 'Hoja de parada' in html,re.findall(r'.{20}\bOT\b.{20}',html))
    chk('no ofrece «Cerrar con reporte» si tiene hoja','Cerrar con reporte' not in html)
    await ev("hide()")
    # ábrir y llevar la hoja hasta cerrarla
    await ev("hpSave(hojas[0].id,{status:'PENDIENTE_ASIGNACION',supUid:'',supAcepto:false,'apertura.uid':'s1'})"); 
    await vida(hj['id'])
    st=await ev(f"hpById('{hj['id']}').status"); chk('hoja CERRADA',st=='CERRADA',st)
    bk=await ev("backlogs[0]"); chk('backlog cerrado (COMPLETADO) al cerrar la hoja',bk['status']=='COMPLETADO',bk['status'])
    chk('backlog con reporte vinculado',bool(bk.get('repId')) and bk.get('repNum','').startswith('RP-'),bk.get('repNum'))
    rp=await ev("sps[sps.length-1]"); chk('reporte generado con hoja, equipo y tareas',rp['hpNum']==hj['num'] and rp['cod']=='TR-IF-01' and len(rp['tareas'])==2 and rp['status']=='CERRADA',rp)
    chk('horómetro del equipo actualizado',await ev("fleet[0].hours")==770)
    # ---------- PREVENTIVO ----------
    await as_('s1')
    await ev("""(()=>{const f=document.createElement('form');f.innerHTML='<input name=fleetId value=f1><input name=plan value="PM1 250 h"><input name=scheduledDate value=2026-12-01><input name=scheduledHours value=760><input name=responsible value="Tec Uno"><input name=durH value=4><textarea name=acts>Cambiar aceite\\nRevisar filtros</textarea><textarea name=notes></textarea><button>ok</button>';document.body.appendChild(f);window.__f=f})()""")
    await ev("savePm({preventDefault(){},target:window.__f},'')"); await pg.wait_for_timeout(600)
    pm=await ev("pms[pms.length-1]"); chk('preventivo genera hoja',bool(pm.get('hpId')) and pm['hpNum'].startswith('HP-'),pm)
    h2=await ev(f"hpById('{pm['hpId']}')"); chk('hoja del PM con motivo MP1 y 2 actividades y pmId',h2['motivo']=='MP1' and len(h2['acts'])==2 and h2['pmId']==pm['id'],(h2['motivo'],len(h2['acts'])))
    await ev(f"hpSave('{pm['hpId']}',{{status:'PENDIENTE_ASIGNACION','apertura.uid':'s1'}})")
    await vida(pm['hpId'])
    pm=await ev("pms[pms.length-1]"); chk('preventivo COMPLETADO al cerrar su hoja',pm['status']=='COMPLETADO' and len(pm['acts'])==2 and pm['acts'][0]['res']=='OK',pm['status'])
    # ---------- sin rastro de OT en la interfaz ----------
    await as_('s1')
    for tabn in ['back','pm','rep','dash','hp']:
      try:
        await ev(f"tab('{tabn}')");await pg.wait_for_timeout(300)
        txt=await ev("document.body.innerText"); mal=re.findall(r'.{25}\b(?:OT|Mis OT|Órdenes? de trabajo|Aperturar OT)\b.{25}',txt)
        chk('sin «OT» visible en '+tabn,not mal,mal[:2])
      except Exception as e: chk('tab '+tabn,False,e)
    chk('sin errores de JS',not errs,errs[:3])
    print('RESULT',sum(R),'/',len(R)); await b.close()
asyncio.run(main())
