/* =====================================================================
   ESTATUS DE EQUIPOS · Excel (ExcelJS)
   Layout del F-MT-32-TM (Registro + Resumen) e Historial. Sin macros y sin
   fórmulas: los valores se calculan con ES (estatus-core.js).
   ===================================================================== */
const ESXL=(()=>{
  const E=typeof ES!=='undefined'?ES:require('./estatus-core.js');
  const NAVY='FF14295A',W='FFFFFFFF',argb=h=>'FF'+String(h).replace('#','');
  const thin={style:'thin',color:{argb:'FFD5DCE6'}},B={top:thin,left:thin,bottom:thin,right:thin};
  const solid=c=>({type:'pattern',pattern:'solid',fgColor:{argb:c}});
  const date=f=>new Date(f+'T00:00:00Z');
  function title(ws,text,cols){ws.mergeCells(1,1,1,cols);const c=ws.getCell(1,1);c.value=text;c.font={bold:true,size:14,color:{argb:W}};c.fill=solid(NAVY);c.alignment={horizontal:'center',vertical:'middle'};ws.getRow(1).height=24}
  function header(ws,r,vals){vals.forEach((v,i)=>{const c=ws.getCell(r,i+1);c.value=v;c.font={bold:true,color:{argb:W}};c.fill=solid(NAVY);c.border=B;c.alignment={horizontal:'center',vertical:'middle',wrapText:true}})}
  function row(ws,r,vals){vals.forEach((v,i)=>{const c=ws.getCell(r,i+1);c.value=v;c.border=B;c.alignment={vertical:'middle',wrapText:true}})}
  const page=(ws,titles,land)=>{ws.pageSetup={paperSize:9,orientation:land?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:titles}};

  function dia(ExcelJS,report,cfgDoc){
    const cfg=E.config(cfgDoc),wb=new ExcelJS.Workbook(),items=E.itemsOf(report),k=E.kpis(items),groups=E.byCategory(items,E.catsFor(report,cfg));
    const ws=wb.addWorksheet('Registro',{views:[{state:'frozen',ySplit:6}]});
    [26,24,15,15,11,40,20].forEach((w,i)=>ws.getColumn(i+1).width=w);
    title(ws,'REGISTRO DIARIO DE ESTATUS DE EQUIPOS',7);
    ['Empresa:',report.empresa||cfg.empresa,'Unidad:',report.unidad||cfg.unidad,'Fecha:',date(report.fecha)].forEach((v,i)=>{const c=ws.getCell(2,i+1);c.value=v;if(i%2===0)c.font={bold:true}});
    ws.getCell('F2').numFmt='dd/mm/yyyy';ws.getCell('F2').alignment={horizontal:'left'};
    ws.getCell('A3').value='Estado del reporte: '+report.estado+(report.estado==='CERRADO'?' · cerrado por '+report.cerradoPor:'');
    ws.getCell('A4').value='Observaciones: '+(report.observaciones||'-');
    header(ws,6,['Categoría','Equipo','Código','Estado','Hrs Inop.','Motivo','Ubicación']);
    let r=7;
    groups.forEach(g=>g.items.forEach(i=>{
      row(ws,r,[g.cat.nombre,i.equipo,i.codigo,i.estado,E.isDown(i.estado)?Number(i.hrs)||0:0,i.motivo||'',i.ubicacion||'']);
      const c=ws.getCell(r,4);c.font={bold:true,color:{argb:argb(E.COLOR[i.estado])}};c.alignment={horizontal:'center',vertical:'middle'};r++;
    }));
    ws.autoFilter={from:{row:6,column:1},to:{row:Math.max(6,r-1),column:7}};page(ws,'6:6',true);

    const s=wb.addWorksheet('Resumen');
    [30,13,13,13,13,10,13,13].forEach((w,i)=>s.getColumn(i+1).width=w);
    title(s,'ESTATUS DE EQUIPOS · '+report.fecha.split('-').reverse().join('/'),8);
    header(s,3,['Indicador','Equipos','% del total']);
    [['TOTAL',k.total],['OPERATIVOS',k.op],['STAND BY',k.sb],['INOPERATIVOS',k.inop],['CON PARO',k.paro]].forEach(([l,n],i)=>{row(s,4+i,[l,n,k.total?n/k.total:0]);s.getCell(4+i,3).numFmt='0.0%'});
    row(s,9,['Disponibilidad (operativos + stand by)',k.disp/100]);s.getCell('B9').numFmt='0.0%';
    row(s,10,['Horas inoperativas del día',k.hrs]);
    header(s,12,['Categoría','Operativo','Stand By','Inoperativo','Con paro','Total','Hrs Inop.','% Disponib.']);
    let n=13;
    groups.forEach(g=>{row(s,n,[g.cat.nombre,g.k.op,g.k.sb,g.k.inop,g.k.paro,g.k.total,g.k.hrs,g.k.disp/100]);s.getCell(n,1).fill=solid(argb(g.cat.color));s.getCell(n,1).font={bold:true,color:{argb:W}};s.getCell(n,8).numFmt='0.0%';n++});
    row(s,n,['TOTAL',k.op,k.sb,k.inop,k.paro,k.total,k.hrs,k.disp/100]);s.getRow(n).font={bold:true};s.getCell(n,8).numFmt='0.0%';
    page(s,undefined,false);
    return wb;
  }
  function historial(ExcelJS,reports,cfgDoc){
    const cfg=E.config(cfgDoc),t=E.historyTable(reports,cfg),wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Historial',{views:[{state:'frozen',ySplit:6,xSplit:1}]});
    const n=t.head.length,st=E.stats(reports);
    t.head.forEach((h,i)=>ws.getColumn(i+1).width=i===0?14:h==='Observaciones'?44:h==='Cerrado por'?22:t.cats.includes(h)?18:13);
    title(ws,'HISTORIAL DE OPERATIVIDAD DE LA FLOTA',n);
    header(ws,3,['DÍAS REGISTRADOS','DISPONIBILIDAD PROMEDIO','DISPONIBILIDAD MÍNIMA','TOTAL HRS INOPERATIVAS','PROM. EQUIPOS INOPERATIVOS']);
    row(ws,4,[st.dias,st.dispProm/100,st.dispMin/100,st.hrs,st.inopProm]);ws.getCell('B4').numFmt='0.0%';ws.getCell('C4').numFmt='0.0%';ws.getRow(3).height=30;
    if(t.cats.length){ws.getCell('A5').value='Las columnas por categoría muestran su % de disponibilidad del día.';ws.getCell('A5').font={italic:true,size:9}}
    header(ws,6,t.head);ws.getRow(6).height=30;
    t.rows.forEach((x,j)=>{
      const r=7+j;
      row(ws,r,[date(x.fecha),x.k.total,x.k.op,x.k.sb,x.k.inop,x.k.paro,x.k.hrs,x.k.disp/100,...t.cats.map(c=>x.porCat[c]==null?null:x.porCat[c]/100),x.obs,x.usuario]);
      ws.getCell(r,1).numFmt='dd/mm/yyyy';for(let c=8;c<=8+t.cats.length;c++)ws.getCell(r,c).numFmt='0.0%';
    });
    page(ws,'6:6',true);
    return wb;
  }
  // convierte una hoja de ExcelJS en arreglo de filas (usa el resultado guardado de las fórmulas)
  function rows(ws){
    const cv=v=>{if(v==null)return '';if(v instanceof Date)return v;if(typeof v==='object'){if(v.richText)return v.richText.map(x=>x.text).join('');if(v.result!==undefined)return cv(v.result);if(v.text!=null)return cv(v.text);return ''}return v};
    const out=[],last=Math.min(ws.rowCount,3000);
    for(let r=1;r<=last;r++){const a=[],row=ws.getRow(r);for(let c=1;c<=Math.min(ws.columnCount,60);c++)a.push(cv(row.getCell(c).value));out.push(a)}
    return out;
  }
  return{dia,historial,rows};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ESXL;
