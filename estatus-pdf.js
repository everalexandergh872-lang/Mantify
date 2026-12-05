/* =====================================================================
   ESTATUS DE EQUIPOS · PDF A4 vertical (jsPDF)
   Diseño de la hoja "Reporte": cabecera azul marino, franja ámbar, 5 KPI,
   barras apiladas por categoría y tarjetas de detalle en 2 columnas.
   Los números salen de ES (estatus-core.js).
   ===================================================================== */
const ESPDF=(()=>{
  const E=typeof ES!=='undefined'?ES:require('./estatus-core.js');
  const NAVY=[20,41,90],AMB=[240,180,0],GRIS=[110,118,132],LIN=[220,225,233],W=[255,255,255],INK=[25,32,48],ROJO=[200,30,40];
  const rgb=h=>[0,2,4].map(i=>parseInt(String(h||'4A5568').replace('#','').slice(i,i+2),16)||0);
  const tint=c=>c.map(v=>Math.round(v+(255-v)*.86));
  // las fuentes base de PDF solo cubren Latin-1
  const safe=s=>String(s??'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/→/g,'->').replace(/[^\x20-\x7E -ÿ\n]/g,'?');
  const fecha=f=>f.split('-').reverse().join('/');
  const PW=210,PH=297,M=10,CW=PW-2*M,BOT=PH-11,GAP=4,KW=(CW-GAP)/2;
  const COLS=[['EQUIPO',20.5],['CÓDIGO',15],['ESTADO',16.5],['HRS INOP.',7.5],['MOTIVO',19],['UBICACIÓN',14.5]];

  function build(report,cfgDoc,{jsPDF,logo}={}){
    const cfg=E.config(cfgDoc),J=jsPDF||window.jspdf.jsPDF,d=new J({unit:'mm',format:'a4',orientation:'portrait',compress:true});
    const items=E.itemsOf(report),k=E.kpis(items),groups=E.byCategory(items,E.catsFor(report,cfg));
    let y=M;
    const fill=(c,x,yy,w,h)=>{d.setFillColor(...c);d.rect(x,yy,w,h,'F')};
    const T=(s,x,yy,{size=8,bold=false,color=INK,align='left',max}={})=>{
      d.setFont('helvetica',bold?'bold':'normal');d.setFontSize(size);d.setTextColor(...color);s=safe(s);
      if(max){let z=size;while(z>4.2&&d.getTextWidth(s)>max){z-=.2;d.setFontSize(z)}}
      d.text(s,x,yy,{align});
    };
    const bar=(titulo)=>{fill(NAVY,M,y,CW,6);T(titulo,M+2.5,y+4.2,{size:8.5,bold:true,color:W});y+=7.5};

    /* cabecera */
    fill(NAVY,M,y,CW,23);fill(W,M,y,40,23);
    if(logo){try{const p=d.getImageProperties(logo),s=Math.min(36/p.width,19/p.height),w=p.width*s,h=p.height*s;d.addImage(logo,M+(40-w)/2,y+(23-h)/2,w,h)}catch(_){}}
    const cx=M+40+(CW-40-38)/2;
    T('R E P O R T E   D I A R I O',cx,y+6.5,{size:7.5,bold:true,color:W,align:'center'});
    T('ESTATUS DE EQUIPOS',cx,y+13.8,{size:17,bold:true,color:W,align:'center'});
    T((report.empresa||cfg.empresa)+'  ·  '+(report.unidad||cfg.unidad),cx,y+19.5,{size:7,color:[200,210,232],align:'center',max:CW-82});
    T('FECHA',PW-M-4,y+8,{size:7,bold:true,color:AMB,align:'right'});
    T(fecha(report.fecha),PW-M-4,y+14,{size:12,bold:true,color:W,align:'right'});
    if(report.estado!=='CERRADO')T('BORRADOR (sin cerrar)',PW-M-4,y+19.5,{size:6.5,bold:true,color:AMB,align:'right'});
    y+=23;fill(AMB,M,y,CW,1.8);y+=4.5;

    /* KPI */
    bar('RESUMEN DE FLOTA  ·  '+k.total+' EQUIPOS');
    const kw=CW/5;
    [['TOTAL',k.total,E.COLOR.TOTAL],['OPERATIVOS',k.op,E.COLOR['OPERATIVO']],['INOPERATIVOS',k.inop,E.COLOR['INOPERATIVO']],['CON PARO',k.paro,E.COLOR['CON PARO']],['STAND BY',k.sb,E.COLOR['STAND BY']]]
      .forEach(([l,n,c],i)=>{const x=M+i*kw,col=rgb(c);fill(col,x+.4,y,kw-.8,13);T(String(n),x+kw/2,y+9,{size:20,bold:true,color:W,align:'center'});
        T(l,x+kw/2,y+17,{size:7,bold:true,color:col,align:'center'});T('equipos · '+E.pct(n,k.total),x+kw/2,y+20.8,{size:6.2,color:GRIS,align:'center'})});
    y+=25.5;
    T('Disponibilidad de flota (operativos + stand by): '+k.disp.toFixed(1)+'%   ·   Horas inoperativas del día: '+k.hrs.toFixed(1)+' h',PW/2,y,{size:7.8,bold:true,color:NAVY,align:'center'});
    y+=4;

    /* barras apiladas: cada etiqueta se dibuja en la misma fila que su barra */
    bar('ESTADO POR CATEGORÍA');
    const rowH=Math.min(5.6,62/Math.max(groups.length,1)),x0=M+46,bw=CW-46-10,max=Math.max(1,...groups.map(g=>g.k.total));
    groups.forEach(g=>{
      T(g.cat.nombre,x0-2,y+rowH/2+.9,{size:6.4,bold:true,align:'right',max:43});
      let x=x0;
      [['op','OPERATIVO'],['sb','STAND BY'],['inop','INOPERATIVO'],['paro','CON PARO']].forEach(([f,s])=>{
        const n=g.k[f];if(!n)return;const w=bw*n/max;fill(rgb(E.COLOR[s]),x,y+.6,w,rowH-1.3);
        if(w>4)T(String(n),x+w/2,y+rowH/2+.8,{size:5.8,bold:true,color:W,align:'center'});x+=w;
      });
      T(String(g.k.total),x+1.5,y+rowH/2+.9,{size:6.4,bold:true,color:GRIS});
      y+=rowH;
    });
    y+=3;let lx=M+46;
    [['Operativo','OPERATIVO'],['Stand by','STAND BY'],['Inoperativo','INOPERATIVO'],['Con paro','CON PARO']].forEach(([l,s])=>{fill(rgb(E.COLOR[s]),lx,y-2.2,2.6,2.6);T(l,lx+4,y,{size:6.4,color:GRIS});lx+=27});
    y+=4;

    /* tarjetas */
    const HEAD=5.8,SUB=5.2,LH=2.35;
    const measure=i=>{
      d.setFont('helvetica','normal');d.setFontSize(5.7);
      const down=E.isDown(i.estado),cells=[i.equipo,i.codigo,i.estado,down?String(Number(i.hrs)||0):'-',i.motivo||'-',i.ubicacion||'-'];
      const lines=cells.map((v,c)=>c===2?[v]:d.splitTextToSize(safe(v),COLS[c][1]-1.6));
      return{i,lines,h:Math.max(4.6,Math.max(...lines.map(l=>l.length))*LH+2.1)};
    };
    const cardH=rows=>HEAD+SUB+rows.reduce((s,r)=>s+r.h,0);
    function card(c,x,yy){
      const col=rgb(c.cat.color);fill(col,x,yy,KW,HEAD);
      T(c.cat.nombre+(c.cont?' (cont.)':''),x+2,yy+4,{size:7,bold:true,color:W,max:KW*.55});
      T(E.catSummary(c.k),x+KW-2,yy+4,{size:6.2,bold:true,color:W,align:'right',max:KW*.42});
      yy+=HEAD;fill([243,245,249],x,yy,KW,SUB);
      let cx2=x;COLS.forEach(([n,w],ci)=>{if(n==='HRS INOP.'){T('HRS',cx2+w/2,yy+2.3,{size:4.8,bold:true,color:GRIS,align:'center'});T('INOP.',cx2+w/2,yy+4.4,{size:4.8,bold:true,color:GRIS,align:'center'})}else T(n,cx2+(ci===2?w/2:.9),yy+3.4,{size:5,bold:true,color:GRIS,align:ci===2?'center':'left'});cx2+=w});
      yy+=SUB;
      c.rows.forEach(r=>{
        let px=x;
        r.lines.forEach((ls,ci)=>{
          const w=COLS[ci][1];
          if(ci===2){const sc=rgb(E.COLOR[r.i.estado]);d.setFillColor(...tint(sc));d.roundedRect(px+.6,yy+.75,w-1.2,3.3,1.2,1.2,'F');T(r.i.estado,px+w/2,yy+3.1,{size:5.3,bold:true,color:sc,align:'center',max:w-2})}
          else ls.forEach((s,n)=>T(s,px+(ci===3?w/2:.9),yy+3.1+n*LH,{size:5.7,bold:ci===1,color:ci===1?NAVY:INK,align:ci===3?'center':'left'}));
          px+=w;
        });
        yy+=r.h;d.setDrawColor(...LIN);d.setLineWidth(.15);d.line(x,yy,x+KW,yy);
      });
    }
    // una categoría más alta que una página completa (muy raro) se parte en tramos; las demás nunca se cortan
    const FULL=BOT-M-8,cards=[];
    groups.forEach(g=>{
      let rows=[],cont=false;
      g.items.map(measure).forEach(r=>{if(rows.length&&cardH(rows)+r.h>FULL){cards.push({cat:g.cat,k:g.k,rows,cont});rows=[];cont=true}rows.push(r)});
      cards.push({cat:g.cat,k:g.k,rows,cont});
    });
    const pairs=[];for(let i=0;i<cards.length;i+=2)pairs.push(cards.slice(i,i+2));
    const pairH=p=>Math.max(...p.map(c=>cardH(c.rows)));
    if(pairs.length&&y+7.5+pairH(pairs[0])>BOT){d.addPage();y=M}
    bar('DETALLE POR CATEGORÍA');
    pairs.forEach(p=>{
      const h=pairH(p);
      if(y+h>BOT){d.addPage();y=M;bar('DETALLE POR CATEGORÍA (cont.)')}
      p.forEach((c,i)=>card(c,M+i*(KW+GAP),y));
      y+=h+GAP;
    });

    /* observaciones, resumen y alerta */
    d.setFont('helvetica','normal');d.setFontSize(7);
    let obs=report.observaciones?d.splitTextToSize(safe('Observaciones: '+report.observaciones),CW-4):[];
    const end=9+(k.inop?7:0);
    if(y+end+(obs.length?obs.length*3.2+3:0)>BOT){d.addPage();y=M}
    while(obs.length){
      const n=Math.max(1,Math.floor((BOT-y-end-3)/3.2)),part=obs.slice(0,n);obs=obs.slice(n);
      part.forEach((s,i)=>T(s,M+2,y+3+i*3.2,{size:7}));y+=part.length*3.2+3;
      if(obs.length){d.addPage();y=M}
    }
    fill(NAVY,M,y,CW,8);
    T('RESUMEN TOTAL: '+k.total+' EQUIPOS',M+3,y+5.3,{size:8.5,bold:true,color:AMB});
    T('OPERATIVOS '+k.op+'    INOPERATIVOS '+k.inop+'    CON PARO '+k.paro+'    STAND BY '+k.sb,PW-M-3,y+5.2,{size:7,bold:true,color:W,align:'right'});
    y+=8;
    if(k.inop){y+=5.5;T('ATENCIÓN: '+k.inop+' EQUIPO(S) INOPERATIVO(S)',PW/2,y,{size:9.5,bold:true,color:ROJO,align:'center'})}

    /* cajetín V°B° (al final del reporte) */
    const vb=report.estado==='CERRADO'?report.vb:null;
    const VW=110,VH=11,SH=27,RH=7,LW=31,vx=(PW-VW)/2,vTot=VH+SH+RH*2;
    y+=6;if(y+vTot+5>BOT){d.addPage();y=M}
    const LAV=[221,228,241],BORDE=[112,122,138];
    fill(LAV,vx,y,VW,VH);fill(LAV,vx,y+VH+SH,LW,RH*2);
    d.setDrawColor(...BORDE);d.setLineWidth(.35);d.rect(vx,y,VW,vTot);
    [VH,VH+SH,VH+SH+RH].forEach(h=>d.line(vx,y+h,vx+VW,y+h));d.line(vx+LW,y+VH+SH,vx+LW,y+vTot);
    T('V°B° Supervisor / Jefe de Área',PW/2,y+7,{size:9.5,bold:true,align:'center'});
    if(vb){try{const p=d.getImageProperties(vb.sig),s=Math.min((VW-8)/p.width,(SH-3)/p.height),w=p.width*s,h=p.height*s;d.addImage(vb.sig,(PW-w)/2,y+VH+(SH-h)/2,w,h)}catch(e){console.warn(e);T('(no se pudo cargar la firma)',PW/2,y+VH+SH/2,{size:7,color:ROJO,align:'center'})}}
    T('NOMBRE:',vx+2.5,y+VH+SH+4.8,{size:8.5,bold:true});T('FECHA:',vx+2.5,y+VH+SH+RH+4.8,{size:8.5,bold:true});
    if(vb){T(vb.name,vx+LW+2.5,y+VH+SH+4.8,{size:8.5,max:VW-LW-5});T(fecha(vb.date),vx+LW+2.5,y+VH+SH+RH+4.8,{size:8.5})}
    y+=vTot;
    if(vb&&vb.porUid!==vb.uid)T('Firma registrada insertada al cierre por '+vb.por,PW/2,y+3.5,{size:5.8,color:GRIS,align:'center',max:VW});

    const n=d.getNumberOfPages();
    for(let p=1;p<=n;p++){d.setPage(p);
      T(report.estado==='CERRADO'?'Cerrado por '+report.cerradoPor:'Borrador: los datos pueden cambiar',M,PH-5,{size:6,color:GRIS});
      T('Página '+p+' de '+n,PW-M,PH-5,{size:6,color:GRIS,align:'right'});}
    return d;
  }
  const fileName=r=>'F-MT-32-TM_Estatus_de_Equipos_'+r.fecha+(r.estado==='CERRADO'?'':'_BORRADOR')+'.pdf';
  return{build,fileName};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ESPDF;
