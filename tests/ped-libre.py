import asyncio, http.server, threading, functools, re, os
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8766),functools.partial(Q,directory=ROOT));threading.Thread(target=srv.serve_forever,daemon=True).start()
SIG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();ctx=await b.new_context(viewport={'width':1100,'height':900})
    pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    async def route(r):
      u=r.request.url
      if u.endswith('/index.html'):
        t=open(ROOT+'/index.html',encoding='utf8').read();t=re.sub(r'\s+integrity="[^"]+"','',t);return await r.fulfill(body=t,content_type='text/html')
      if 'jspdf' in u: return await r.fulfill(path=ROOT+'/eqn/libs/jspdf.umd.min.js',content_type='text/javascript')
      if '127.0.0.1' in u: return await r.continue_()
      return await r.abort()
    await ctx.route('**/*',route)
    await pg.goto('http://127.0.0.1:8766/index.html');await pg.wait_for_timeout(1500)
    ev=pg.evaluate
    await ev("me={uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico',signature:'"+SIG+"'};fleet=[{id:'f1',code:'CAT-D8-01',category:'TRACTOR',brand:'CAT',model:'D8'}];staffList=[{uid:'t1',name:'Tec Uno',role:'tecnico',position:'Mecánico',active:true,signature:'"+SIG+"'}];pedLibForm()")
    await pg.wait_for_timeout(500)
    await pg.fill('#modal input[name=proyecto]','Virrila');await pg.fill('#modal input[name=uso]','Campamento');await pg.fill('#modal input[name=cc]','CAMP-01')
    await ev("(()=>{RW.plparts.a[0]={m:'Cable 3x2.5',np:'X1',mc:'INDECO',u:'M',c:'50',o:'',f:''};rwRender('plparts');sigInit('"+SIG+"')})()")
    await pg.click('#modal button[value=send]');await pg.wait_for_timeout(1500)
    r=await ev("({lib:pedLibres.length,inBack:backlogs.filter(x=>x.libre).length,st:(pedFind(backlogs.concat(pedLibres).find(x=>x.libre).id).ped||{}).st,num:(backlogs.concat(pedLibres).find(x=>x.libre).ped||{}).num})")
    print('RESULT',r)
    pdf=await ev("pedPdf(backlogs.concat(pedLibres).find(x=>x.libre)).then(P=>P&&P.blob.size)");print('PDF bytes',pdf)
    await ev("tab('ped')");await pg.wait_for_timeout(500)
    print('LIST', (await ev("document.getElementById('v-ped').innerText"))[:300].replace('\n',' | '))
    print('ERRS',errs)
    await b.close()
asyncio.run(main())
