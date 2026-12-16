# Flujo del responsable de repuestos en modo local (sin Firebase): V°B° → bandeja → En proceso → Atendido → WhatsApp
import asyncio, http.server, threading, functools, re, os, json, urllib.parse
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.environ.get('SHOTS','')
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8767),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
SIG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
def check(nombre,cond):
  print(('OK   ' if cond else 'FALLA'),nombre);assert cond,nombre
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();ctx=await b.new_context(viewport={'width':1100,'height':900},service_workers='block')
    pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    async def route(r):
      u=r.request.url
      if u.endswith('/index.html'):
        t=open(ROOT+'/index.html',encoding='utf8').read();t=re.sub(r'\s+integrity="[^"]+"','',t);return await r.fulfill(body=t,content_type='text/html')
      if '127.0.0.1' in u: return await r.continue_()
      return await r.abort()
    await ctx.route('**/*',route)
    await pg.goto('http://127.0.0.1:8767/index.html');await pg.wait_for_timeout(1500)
    ev=pg.evaluate
    check('corre sin Firebase',await ev("db===null"))
    await ev("""(()=>{const SIG='"""+SIG+"""';
      window.SUP={uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor',signature:SIG};
      window.REP={uid:'r1',name:'Rep Uno',role:'repuestos',position:'Repuestos'};
      me=SUP;hideLogin();
      fleet=[{id:'f1',code:'EX-IF-02',category:'Excavadora',brand:'CAT',model:'320'}];
      const ped=(num,prio,sent,items)=>({num,st:'ENVIADO',prio,sentAt:sent,date:sent.slice(0,10),sentBy:'Tec',items});
      const hoy=new Date().toISOString();
      const lib=(id,p)=>({id,libre:true,num:'REQUERIMIENTO',status:'ESPERA_REPUESTOS',fleetId:'f1',detectedBy:'Tec Uno',component:'x',log:[],reqs:[],ped:p});
      backlogs=[lib('L1',ped('PD-0001',0,hoy,[{m:'RADIADOR',np:'324-3221',c:'1',u:'PZA'}])),
        lib('L2',ped('PD-0002',3,hoy,[{m:'Perno',c:'20',u:'PZA'}])),
        {id:'B1',num:'BL-0009',status:'ESPERA_REPUESTOS',apr:'SUPERVISOR',fleetId:'f1',detectedBy:'Tec Uno',component:'Bomba',description:'d',criticality:'P2',log:[],reqs:[],observationDate:hoy.slice(0,10),ped:ped('PD-0003',1,'2026-01-05T10:00:00Z',[{m:'Kit de reparo',c:'1',u:'KIT'}])}];
    })()""")
    # V°B° por las dos vías
    for i in ('L1','L2'):
      await ev(f"pedSign('{i}')");await pg.wait_for_timeout(200);await ev(f"sigInit('{SIG}')");await pg.wait_for_timeout(200)
      await ev(f"pedSignOk('{i}')");await pg.wait_for_timeout(400)
    await ev("bkVb('B1','vbSup')");await pg.wait_for_timeout(400)
    st=await ev("['L1','L2','B1'].map(i=>pedFind(i).ped.st)")
    check('al firmar el V°B° los pedidos pasan solos a repuestos (pedido y backlog)',st==['REPUESTOS']*3)
    # bandeja de repuestos
    await ev("hide();me=REP;applyRole();tab('ped')");await pg.wait_for_timeout(500)
    txt=await ev("document.getElementById('v-ped').innerText")
    orden=re.findall(r'PD-000\d',txt)
    check('bandeja: vencido primero, luego por urgencia '+str(orden),orden==['PD-0003','PD-0001','PD-0002'])
    check('contador de nuevos = 3',(await ev("document.querySelector('#t-ped .ic').innerText")).strip().endswith('3'))
    check('contador en el menú lateral de escritorio',(await ev("(document.querySelector('#side .sbdg')||{}).innerText"))=='3')
    if OUT: await pg.screenshot(path=OUT+'/1-bandeja.png')
    # tomar
    await pg.click("#v-ped button[onclick=\"pedTomar('L1')\"]");await pg.fill('#pedt input[name=pgEta]','2026-12-20')
    await pg.click('#modal button:has-text("Tomar pedido")');await pg.wait_for_timeout(400)
    r=await ev("(p=>[p.st,p.eta,p.procBy,p.rcv.name])(pedFind('L1').ped)")
    check('En proceso con fecha; la firma del V°B° se conserva',r==['PROCESO','2026-12-20','Rep Uno','Sup Uno'])
    check('contador de nuevos baja a 2',(await ev("document.querySelector('#t-ped .ic').innerText")).strip().endswith('2'))
    if OUT: await pg.screenshot(path=OUT+'/2-en-proceso.png')
    await ev("pedDone('L2')");await pg.wait_for_timeout(200)
    check('no se puede atender sin tomar el pedido',await ev("pedFind('L2').ped.st")=='REPUESTOS')
    await ev("hide()")
    # atendido + WhatsApp
    await pg.click("#v-ped button[onclick=\"pedAtender('L1')\"]");await pg.click('#modal button:has-text("Atendido")');await pg.wait_for_timeout(500)
    check('Atendido',await ev("pedFind('L1').ped.st")=='ATENDIDO')
    href=await pg.get_attribute('#modal a[href*="whatsapp"]','href')
    msg=urllib.parse.unquote(href.split('text=')[1])
    check('el mensaje lleva equipo y repuestos','EX-IF-02' in msg and 'RADIADOR [324-3221] x 1 PZA' in msg)
    print('---- mensaje ----\n'+msg+'\n-----------------')
    if OUT: await pg.screenshot(path=OUT+'/3-aviso.png')
    await ev("hide()")
    # con Firebase: qué campos escribe cada acción (deben coincidir con firestore.rules)
    await ev("""window.W=[];db={collection:()=>({doc:id=>({update:c=>{W.push([id,Object.keys(c).sort(),c.status||'']);return Promise.resolve()},set:()=>{W.push([id,['SET']]);return Promise.resolve()}})})}""")
    await ev("pedTomar('B1')");await ev("pedTomarOk('B1')")
    await ev("pedFind('B1').ped.st='PROCESO';pedDone('B1')")
    w=await ev("W")
    check('tomar escribe solo campos permitidos',w[0][1]==sorted(['ped.eta','ped.st','ped.procAt','ped.procBy','reqs','log','updatedBy','updatedAt']))
    check('atendido escribe solo campos permitidos y pasa el backlog a Planificado',w[1][1]==sorted(['ped.st','ped.doneAt','ped.doneBy','ped.alert','reqs','log','status','updatedBy','updatedAt']) and w[1][2]=='PLANIFICADO')
    await ev("db=null;hide()")
    # supervisor de transporte: aprueba el backlog, pero no valida pedidos
    t=await ev("""(async()=>{const SIG='"""+SIG+"""';me={uid:'x1',name:'Trans Uno',role:'supervisor',position:'Supervisor de transporte',signature:SIG};
      staffList=[{uid:'x1',name:'Trans Uno',role:'supervisor',position:'Supervisor de transporte',active:true},{uid:'s1',name:'Sup Uno',role:'supervisor',position:'Supervisor de mantenimiento',active:true}];
      backlogs.push({id:'B2',num:'BL-0010',status:'ESPERA_REPUESTOS',apr:'SUPERVISOR',fleetId:'f1',component:'x',log:[],reqs:[],ped:{num:'PD-0004',st:'ENVIADO',items:[{m:'Faja'}]}});
      bkVb('B2','vbSup');await new Promise(r=>setTimeout(r,200));const b=pedFind('B2');
      return {apr:b.apr,st:b.ped.st,firma:!!(b.ped.rcv&&b.ped.rcv.sig),puede:pedCanSign(b),lista:pedValidadores().flatMap(g=>g[1].map(u=>u.name))}})()""")
    check('transporte aprueba el backlog y el pedido queda sin validar',t['apr']=='APROBADO' and t['st']=='ENVIADO' and not t['firma'] and not t['puede'])
    check('transporte no aparece como validador',t['lista']==['Sup Uno'])
    check('mantenimiento sí puede validarlo',await ev("(me=SUP,pedCanSign(pedFind('B2')))"))
    await ev("hide();me=REP")
    # anular desde la bandeja: pedido de backlog y requerimiento libre
    await ev("""(()=>{const ped=n=>({num:n,st:'REPUESTOS',rcv:{sig:'x'},sentAt:new Date().toISOString(),items:[{m:'Faja'}]});
      const base={status:'ESPERA_REPUESTOS',fleetId:'f1',component:'x',log:[],reqs:[{id:'PED',num:'PD-0005',st:'APROBADO'}]};
      document.getElementById('ped-alert')?.remove();backlogs.forEach(x=>{if(x.ped)delete x.ped.alert});
      backlogs.push({...base,id:'B5',num:'BL-0011',apr:'APROBADO',ped:ped('PD-0005')},{...base,id:'L6',libre:true,num:'REQUERIMIENTO',reqs:[],ped:ped('PD-0006')});pedF.st='ATENDER';tab('ped')})()""")
    await pg.wait_for_timeout(300)
    await pg.click("#v-ped button[onclick=\"pedRepAnular('B5')\"]");await pg.click('#modal button:has-text("Anular pedido")')
    check('sin motivo no se anula',await ev("pedFind('B5').ped.st")=='REPUESTOS')
    await pg.fill('#ped-anul','Pedido duplicado');await pg.click('#modal button:has-text("Anular pedido")');await pg.wait_for_timeout(300)
    r=await ev("(b=>[b.ped.st,b.status,b.reqs.length,b.ped.anulBy])(pedFind('B5'))")
    check('anula solo el pedido; el backlog queda Planificado',r==['ANULADO','PLANIFICADO',0,'Rep Uno'])
    await ev("pedRepAnular('L6')");await pg.fill('#ped-anul','Ya no se necesita');await pg.click('#modal button:has-text("Anular pedido")');await pg.wait_for_timeout(300)
    check('requerimiento libre queda anulado',await ev("(b=>b.ped.st+'/'+b.status)(pedFind('L6'))")=='ANULADO/ANULADO')
    t=await ev("document.getElementById('v-ped').innerText")
    check('salen de Por atender y aparece el filtro Anulados','PD-0005' not in t and 'PD-0006' not in t and 'Anulados 2' in t)
    if OUT:
      await ev("pedF.st='ANULADO';render()");await pg.wait_for_timeout(3000);await pg.screenshot(path=OUT+'/anulados.png')
    # eliminar: solo planner y jefe de mantenimiento
    n="""document.querySelectorAll('#v-ped button[onclick^="pedBorrar"]').length"""
    ver=lambda rol,cargo: ev("([r,c])=>{hide();document.getElementById('ped-alert')?.remove();me={uid:'z',name:'Z',role:r,position:c};pedF.st='';tab('ped');return "+n+"}",[rol,cargo])
    for rol,cargo in (('supervisor','Supervisor de mantenimiento'),('supervisor','Jefe de taller'),('admin','Administrador del sistema'),('repuestos','Responsable de repuestos')):
      if rol=='repuestos': await ev("me=REP;applyRole()")
      check('sin botón Eliminar: '+cargo,await ver(rol,cargo)==0)
    await ev("me=SUP;applyRole()")
    check('el planner ve Eliminar',await ver('admin','Planner de mantenimiento')>0)
    check('el jefe de mantenimiento ve Eliminar',await ver('supervisor','Jefe de mantenimiento')>0)
    await ev("pedBorrar('B1')");await pg.click('#modal button:has-text("Eliminar")');await pg.wait_for_timeout(300)
    check('pedido de backlog: se quita el requerimiento, el backlog queda',await ev("(b=>!!b&&!b.ped.num&&pedItemsOf(b).length===0&&!pedAll().some(x=>x.id==='B1'))(pedFind('B1'))"))
    await ev("pedBorrar('L2')");await pg.click('#modal button:has-text("Eliminar")');await pg.wait_for_timeout(300)
    check('requerimiento libre eliminado',await ev("!pedFind('L2')"))
    await ev("hide();me=REP;applyRole()")
    # celular
    await pg.set_viewport_size({'width':390,'height':844});await ev("pedF.st='';render()");await pg.wait_for_timeout(500)
    if OUT: await pg.screenshot(path=OUT+'/4-celular.png')
    check('sin errores de JavaScript '+str(errs),not errs)
    await b.close()
asyncio.run(main())
