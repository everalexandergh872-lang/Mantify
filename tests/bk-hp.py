import asyncio, http.server, threading, functools, re
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8766),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
SIG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); ctx=await b.new_context(viewport={'width':900,'height':1000}); pg=await ctx.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    async def route(r):
      u=r.request.url
      if u.endswith('/index.html') or u.endswith('8766/'):
        t=open(ROOT+'/index.html',encoding='utf8').read();t=re.sub(r'\s+integrity="[^"]+"','',t);return await r.fulfill(body=t,content_type='text/html')
      if 'jspdf' in u: return await r.fulfill(path=ROOT+'/eqn/libs/jspdf.umd.min.js',content_type='text/javascript')
      if '127.0.0.1' in u: return await r.continue_()
      return await r.abort()
    await ctx.route('**/*',route)
    await pg.goto('http://127.0.0.1:8766/index.html');await pg.wait_for_timeout(1500)
    ev=pg.evaluate; R=[]
    def chk(n,c,x=''): R.append(c); print(('PASS ' if c else 'FAIL ')+n+('' if c else ' '+str(x)))
    await ev("""(()=>{fleet=[{id:'f1',code:'TR-IF-01',category:'TRACTOR',brand:'Caterpillar',model:'D6TXL',status:'ACTIVO',hours:768}];
      me={uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico'};staffList=[{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico',active:true}];
      window.fleetIn=()=>fleet;})()""")
    await ev("openBack('')"); await pg.wait_for_timeout(300)
    chk('casilla visible',await ev("!!document.querySelector('#modal input[name=genHp]')"))
    chk('casilla desmarcada por defecto',await ev("!document.querySelector('#modal input[name=genHp]').checked"))
    # elegir condición que implica parada -> se autocompleta
    await ev("document.querySelector('#modal input[name=condicion]').click()")
    chk('condición de parada marca la casilla',await ev("document.querySelector('#modal input[name=genHp]').checked"))
    await ev("""(()=>{const F=document.querySelector('#modal form'),s=(n,v)=>{const e=F.querySelector('[name='+n+']');e.value=v};
      s('component','Manguera de combustible de filtro');s('system','Sistema de combustible');s('subsystem','Filtro de combustible');s('description','Fuga de combustible');
      s('actividad','Retirar manguera dañada\\nInstalar manguera nueva\\nPurgar el sistema');s('obsRec','Revisar abrazaderas');s('durH','2');s('hh','4');s('detectedBy','Tec Uno');
      F.querySelector('input[name=evento][value*="Parada"]').click();
      })()""")
    await ev("rwInit('bkparts',[{np:'1R-0750',d:'Filtro de combustible',cant:2,med:'u'}],[{k:'np',ph:'N',f:1},{k:'d',ph:'D',f:3},{k:'cant',ph:'C',f:.6,t:'number'},{k:'med',ph:'M',f:.8}],3)")
    await ev("sigInit('%s')"%SIG)
    await ev("document.querySelector('#modal form').requestSubmit()"); await pg.wait_for_timeout(1500)
    bk=await ev("backlogs[backlogs.length-1]"); chk('backlog guardado con hpId',bool(bk and bk.get('hpId')),bk and {k:bk.get(k) for k in ('hpId','num')})
    hj=await ev("hojas[hojas.length-1]")
    chk('hoja BORRADOR vinculada',hj and hj['status']=='BORRADOR' and hj['bkId']==bk['id'],hj and hj['status'])
    chk('equipo y horómetro',hj['equipoCod']=='TR-IF-01' and hj['horom']==768,(hj['equipoCod'],hj['horom']))
    chk('sistema mapeado a MOTOR',hj['sistemas']==['MOTOR'],hj['sistemas'])
    chk('3 actividades desde "actividad"',len(hj['acts'])==3,len(hj['acts']))
    chk('recomendación',hj['recs']==['Revisar abrazaderas'],hj['recs'])
    chk('repuestos en observaciones','1R-0750' in hj['obs'] and 'Filtro de combustible × 2 u' in hj['obs'],hj['obs'])
    chk('recursos en observaciones','duración 2 h' in hj['obs'] and 'HH total 4' in hj['obs'],hj['obs'])
    chk('sin firma ni técnicos (libres)',hj['firmas']=={} and hj['tecs']==[] and hj['supUid']=='')
    chk('prioridad',hj['prioridad'] in ('ALTA','MEDIA','BAJA'),hj['prioridad'])
    print('motivo:',hj['motivo'],'| prioridad:',hj['prioridad'],'| componente:',hj['componente'])
    await pg.wait_for_timeout(600)
    chk('se abrió el formulario de la hoja',await ev("!!document.querySelector('#hpf')"))
    await ev("hide()")
    # reabrir el backlog: ya no ofrece la casilla, sino el enlace
    await ev("openBack(backlogs[backlogs.length-1].id)");await pg.wait_for_timeout(300)
    chk('al editar muestra enlace y no casilla',await ev("!document.querySelector('#modal input[name=genHp]')&&/ya tiene la hoja/.test(document.querySelector('#modal').innerText)"))
    # sin marcar la casilla no se crea hoja
    n0=await ev("hojas.length"); await ev("hide();openBack('')");await pg.wait_for_timeout(300)
    await ev("""(()=>{const F=document.querySelector('#modal form'),s=(n,v)=>{F.querySelector('[name='+n+']').value=v};s('component','Otro');s('system','Motor');s('description','x');s('detectedBy','Tec Uno')})()""")
    await ev("sigInit('%s')"%SIG); await ev("document.querySelector('#modal form').requestSubmit()");await pg.wait_for_timeout(1200)
    chk('sin casilla no crea hoja',await ev("hojas.length")==n0)
    chk('sin errores de JS',not errs,errs)
    print('RESULT',sum(R),'/',len(R)); await b.close()
asyncio.run(main())
