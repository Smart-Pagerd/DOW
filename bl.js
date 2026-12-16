/* ===== House BL ===== */
const BL_FORWARDER='DOWIE - DOMINICAN WORLDWIDE IMPEX SUA S.R.L.';
const BL_NOTIFY=['DOMINICAN WORLDWIDE IMPEX','CALLE 17, SD VILLA CARMEN, SANTO DOMINGO, SANTO DOMINGO 11901','CONTACTS: ELVIS SUAREZ','TEL: 809-592-0826','EMAIL: DOPDIVISAS@GMAIL.COM','RNC: 133368862'].join('\n');
const blBlank=()=>({id:null,blNo:'',booking:'---',exportRefs:'',forwarder:BL_FORWARDER,
  shipper:'',consignee:'',alsoNotify:'',notify:BL_NOTIFY,placeDate:'',originals:'',
  carrierBooking:'',carrierBl:'',masterRef:'',preCarriage:'',placeReceipt:'',vessel:'',voyage:'',pol:'',pod:'',placeDelivery:'',finalDest:'',moveType:'',
  marks:'',packages:'',gw:'',cbm:'',goods:'',
  terms:'',freightCharges:'',paymentTerms:'',currency:'USD',payableAt:'',date:''});

/* ---- lectura del BL de la naviera (cuadrícula de texto de PDF) ---- */
function blParse(grid){
  const cells=[];
  grid.forEach((row,r)=>(row||[]).forEach((v,c)=>{if(v!==undefined&&v!==null&&String(v).trim()!=='')cells.push({r,c,v:String(v).replace(/\s+/g,' ').trim()})}));
  const LB={
    shipper:/^Shipper\b/i,consignee:/^Consignee\b/i,notify:/^Notify\s*Party\b/i,
    booking:/^Booking\s*No/i,bl:/^B\/L\s*No/i,pre:/Pre-?Carriage/i,receipt:/Place\s+of\s+Receipt/i,
    pol:/^Port\s+of\s+Loading/i,pod:/^Port\s+of\s+Discharge/i,delivery:/Place\s+of\s+Delivery/i,
    vessel:/^Vessel\b/i,voyage:/^Voyage/i,issue:/^Place\s+and\s+date\s+of\s+issue/i,shipped:/^Shipped\s+on\s+Board/i,
    marks:/^(?:Marks\s*&?\s*(?:Nos|Numbers)|Container\s*No\.?\s*&?\s*Seal)/i,qty:/^(?:Quantity|No\.?\s*of\s*(?:Containers|Packages))/i,desc:/^Description\s+of\s+(?:Goods|Packages)/i,gw:/^Gross\s*Weight/i,meas:/^Measurement/i,
    parts:/^PARTICULARS/i,total:/^Total\s+Number/i,freight:/^Freight\s*&\s*Charges/i,
    other:/^(?:Ex\.?\s*Rate|Prepaid\s+at|Payable\s+at|Revenue\s+Tons|Total\s+Prepaid|No\.\s*of\s+Original)/i};
  const isLabel=c=>Object.keys(LB).some(k=>LB[k].test(c.v));
  const find=re=>cells.find(c=>re.test(c.v));
  const below=(lab,tol,rows)=>{
    if(!lab)return '';
    const c=cells.filter(x=>x.r>lab.r&&x.r<=lab.r+(rows||2)&&Math.abs(x.c-lab.c)<=(tol||30)).sort((a,b)=>a.r-b.r||Math.abs(a.c-lab.c)-Math.abs(b.c-lab.c))[0];
    return c&&!isLabel(c)?c.v:'';
  };
  const bk=find(LB.booking),split=bk?bk.c-10:300;
  const block=lab=>{
    const out=[];if(!lab)return out;
    for(let r=lab.r+1;r<lab.r+40;r++){
      const row=cells.filter(x=>x.r===r&&x.c<split&&x.c<=lab.c+40);
      if(!row.length)continue;
      if(row.some(isLabel))break;
      row.sort((a,b)=>a.c-b.c).forEach(c=>out.push(c.v));
    }
    return out;
  };
  const out={shipper:block(find(LB.shipper)),consignee:block(find(LB.consignee)),notify:block(find(LB.notify))};
  /* agente de entrega ("For delivery of goods please apply to") */
  const fd=find(/^For delivery of goods/i);out.agent=[];
  if(fd)for(let r=fd.r;r<fd.r+25;r++){
    const row=cells.filter(x=>x.r===r&&x.c>=split&&x.c<=fd.c+40);
    if(!row.length)continue;
    if(r>fd.r&&row.some(isLabel))break;
    row.sort((a,b)=>a.c-b.c).forEach(c=>out.agent.push(c.v));
  }
  out.booking=below(bk,30,2);out.bl=below(find(LB.bl),30,2);
  out.preCarriage=below(find(LB.pre));out.placeReceipt=below(find(LB.receipt));
  out.pol=below(find(LB.pol));out.pod=below(find(LB.pod));out.placeDelivery=below(find(LB.delivery));
  out.vessel=below(find(LB.vessel));out.voyage=below(find(LB.voyage));
  out.issue=below(find(LB.issue));out.shipped=below(find(LB.shipped));
  /* tabla de particulares */
  const hm=find(LB.marks),hq=find(LB.qty),hd=find(LB.desc),hg=find(LB.gw),hx=find(LB.meas);
  out.marks=[];out.qty='';out.desc=[];out.gw='';out.cbm='';
  if(hm&&hq&&hd&&hg&&hx){
    const ends=cells.filter(c=>c.r>hm.r&&(LB.total.test(c.v)||LB.freight.test(c.v)||/^(?:SAY\s*:|Freight\s+Charges|Received\s+by|Signed\s+for)/i.test(c.v))).map(c=>c.r);
    const endRow=ends.length?Math.min(...ends):hm.r+60,b1=hq.c-6,b2=(hq.c+hd.c)/2,b3=hg.c-15,b4=hx.c-10;
    const SKIP=/^(?:COPY|ORIGINAL|DRAFT|MARKS\s*&\s*NUMBERS|OR\s+PACKAGES|\(\s*KGS\s*\)|\(\s*CBM\s*\))$/i;
    for(let r=hm.r+1;r<endRow;r++){
      const row=cells.filter(x=>x.r===r).sort((a,b)=>a.c-b.c);
      row.forEach(c=>{
        if(SKIP.test(c.v))return;
        if(c.c<b1)out.marks.push(c.v);
        else if(c.c<b2)out.qty=(out.qty?out.qty+' ':'')+c.v;
        else if(c.c<b3)out.desc.push(c.v);
        else if(c.c<b4){if(!out.gw)out.gw=c.v}
        else if(!out.cbm)out.cbm=c.v;
      });
    }
  }
  const say=find(/^SAY\s*:/i);out.say=say?say.v:'';
  const fr=find(/FREIGHT\s+(COLLECT|PREPAID)/i);out.freight=fr?(fr.v.match(/COLLECT|PREPAID/i)||[''])[0].toUpperCase():'';
  out.carrier=(find(/Signed for the carrier,?\s*(.+)/i)||{v:''}).v.replace(/^Signed for the carrier,?\s*/i,'');
  return out;
}

/* ---- armar los campos del BL de DOWIE ---- */
const blUp=s=>String(s==null?'':s).toUpperCase();
function blParty(lines){
  const L=(lines||[]).map(x=>String(x).trim()).filter(Boolean);
  if(!L.length)return '';
  const name=L[0],addr=[],rest=[];
  let inRest=false;
  L.slice(1).forEach(l=>{
    if(inRest||/^(?:CONTACTS?|PHONE|TEL|RNC|EMAIL|E-MAIL|ATTN)\b/i.test(l)){
      inRest=true;
      rest.push(l.replace(/^CONTACTS?\s*:?\s*/i,'CONTACTS: ').replace(/^(?:PHONE|TEL)\.?\s*:?\s*/i,'TEL: ').replace(/^RNC\s*:?\s*/i,'RNC: ').replace(/^E-?MAIL\s*:?\s*/i,'EMAIL: '));
    }else addr.push(l);
  });
  const a=addr.join(' ').replace(/,(?=\S)/g,', ').replace(/\s+/g,' ').trim();
  return [name,a].concat(rest).filter(Boolean).map(blUp).join('\n');
}
function blBuild(p){
  const B=blBlank();
  B.shipper=blParty(p.shipper);B.consignee=blParty(p.consignee);
  if(p.agent&&p.agent.length){
    const head=/^For delivery/i.test(p.agent[0])?p.agent.slice(1):p.agent;
    B.alsoNotify='FOR DELIVERY OF GOODS PLEASE APPLY TO:\n'+blParty(head);
  }
  B.carrierBooking=p.booking||'';B.carrierBl=p.bl||'';B.masterRef=blUp(p.booking||p.bl||'');
  B.preCarriage=blUp(p.preCarriage);B.pol=blUp(p.pol);B.pod=blUp(p.pod);
  B.placeReceipt=blUp(p.placeReceipt||p.pol);B.placeDelivery=blUp(p.placeDelivery||p.pod);
  B.vessel=blUp(p.vessel);B.voyage=blUp(p.voyage);
  const dr=/DOMINICAN|DOMINICANA/i.test(p.consignee.join(' ')),pdl=B.placeDelivery;
  B.finalDest=pdl?(dr&&!/DOMINICAN/.test(pdl)?pdl+', DOMINICAN REPUBLIC':pdl):'';
  const desc=p.desc.slice(),mv=desc.join(' ').match(/\b(CY|CFS)\s*[-\/]\s*(CY|CFS)\b/i);
  B.moveType=mv?mv[1].toUpperCase()+'-'+mv[2].toUpperCase():'';
  /* contenedores: cada línea "FDCU0045068/FX51894609/40'HQ/20 PACKAGES/..." (suelen venir atravesadas) */
  const CRE=/\b[A-Z]{4}\d{7}\b[^\/]*\/[^\/]*\/(\d{2})\s*'?\s*(HQ|HC|GP|DC|OT|FR|RF)\b/i,groups={};
  let nCont=0;
  p.marks.forEach(l=>{const m=l.match(CRE);if(m){const k=m[1]+"'"+m[2].toUpperCase();groups[k]=(groups[k]||0)+1;nCont++}});
  const isHdr=l=>/SHIPPER'?S\s+LOAD/i.test(l)||/^\(\d+\s*X\s*\d+'?\s*\w+\)\s*CONTAINERS?\s*S\.?T\.?C/i.test(l);
  const hdrOld=desc.filter(isHdr).map(blUp);
  const goods=desc.filter(l=>!isHdr(l)&&!/^(?:CY|CFS)\s*[-\/]\s*(?:CY|CFS)$/i.test(l)&&!/^\d+\s*'?\s*(?:HQ|HC|GP|DC|OT|FR|RF)\s*\*\s*\d+$/i.test(l)).map(blUp);
  const cn=desc.join(' ').match(/(\d+)\s*'?\s*(?:HQ|HC|GP|DC|OT|FR|RF)\s*\*\s*(\d+)/i);
  const g=["SHIPPER'S LOAD,COUNT & SEAL"];
  if(nCont){
    g.push('('+Object.keys(groups).map(k=>groups[k]+'X'+k).join(' + ')+') '+(nCont>1?'CONTAINERS':'CONTAINER')+' S.T.C.');
  }else if(hdrOld.length>1){g.length=0;hdrOld.forEach(l=>g.push(l))}
  else if(cn){const cs=p.marks.join(' ').match(/(\d{2})\s*'?\s*(HQ|HC|GP|DC|OT|FR|RF)\b/i);if(cs)g.push(`(${cn[2]}X${cs[1]}'${cs[2].toUpperCase()}) CONTAINER S.T.C.`)}
  g.push('');
  B.goods=g.concat(goods).concat(p.say?['',blUp(p.say).replace(/^SAY\s*:\s*/,'SAY: ')]:[]).join('\n');
  /* una palabra larga que la naviera partió en dos renglones se vuelve a unir (ej. ...CARE + LC) */
  const mk=p.marks.map(blUp),mm=[];
  for(let i=0;i<mk.length;i++){
    if(i+1<mk.length&&/^[A-Z0-9]{18,}$/.test(mk[i])&&/^[A-Z]{1,3}$/.test(mk[i+1])){mm.push(mk[i]+mk[i+1]);i++}else mm.push(mk[i]);
  }
  B.marks=mm.join('\n');
  B.packages=blUp(p.qty).replace(/^(\d+)\s*([A-Z])/,'$1 $2');
  B.gw=blUp(p.gw);B.cbm=blUp(p.cbm);
  B.terms=p.freight||'';
  B.payableAt=B.terms==='PREPAID'?'ORIGIN':B.terms==='COLLECT'?'DESTINATION':'';
  return B;
}
function blFromPages(pages){return blBuild(blParse(siPdfGrid(pages,1.5)))}

/* ---- valores que se escriben en el PDF ---- */
const BL_MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
function blDateTxt(iso){const p=String(iso||'').split('-').map(Number);return p.length===3&&p[1]?`${BL_MON[p[1]-1]} ${p[2]}, ${p[0]}`:''}
function blValues(B){
  const place=(B.placeDate||'').trim()||('SANTO DOMINGO, D.R.'+(B.date?'\n'+blDateTxt(B.date):''));
  const vv=[B.vessel,B.voyage].map(s=>String(s||'').trim()).filter(Boolean).join(' / ');
  const terms=B.terms?'FREIGHT '+B.terms:'';
  return{
    bl_number:B.blNo,shipper:B.shipper,booking_no:B.booking,export_refs:B.exportRefs,forwarder:B.forwarder,
    consignee:B.consignee,also_notify:B.alsoNotify,notify_party:B.notify,place_date_issue:place,number_originals:B.originals,
    master_bl:B.masterRef,pre_carriage:B.preCarriage,place_receipt:B.placeReceipt,vessel_voyage:vv,port_loading:B.pol,
    port_discharge:B.pod,place_delivery:B.placeDelivery,final_destination:B.finalDest,move_type:B.moveType,
    container_marks:B.marks,packages:B.packages,goods_description:B.goods,gross_weight:B.gw,measurement:B.cbm,
    freight_charges:(B.freightCharges||'').trim()||terms,freight_payable_at:B.payableAt,
    payment_terms:(B.paymentTerms||'').trim()||B.terms,currency:B.currency
  };
}
/* [x, y, ancho, alto, tamaño base, varias líneas] — posiciones del formato de DOWIE */
const BL_F={
  bl_number:[415.0,786.9,160.3,23.0,10,0],shipper:[20.0,711.9,320.4,46.0,6,1],booking_no:[344.4,737.9,125.2,20.0,8,0],
  export_refs:[473.6,737.9,101.7,20.0,7,0],forwarder:[344.4,711.9,230.9,10.0,5,0],consignee:[20.0,645.9,320.4,50.0,6,1],
  also_notify:[344.4,645.9,230.9,50.0,6,1],notify_party:[20.0,579.9,320.4,50.0,6,1],place_date_issue:[344.4,606.9,108.7,23.0,6,1],
  number_originals:[457.1,606.9,118.2,23.0,7,0],master_bl:[344.4,579.9,230.9,11.0,6,0],pre_carriage:[20.0,545.9,135.8,18.0,6,1],
  place_receipt:[159.8,545.9,135.8,18.0,6,1],vessel_voyage:[299.6,545.9,135.9,18.0,6,1],port_loading:[439.5,545.9,135.8,18.0,6,1],
  port_discharge:[20.0,511.9,135.8,18.0,6,1],place_delivery:[159.8,511.9,135.8,18.0,6,1],final_destination:[299.6,511.9,135.9,18.0,6,1],
  move_type:[439.5,511.9,135.8,18.0,6,1],container_marks:[20.0,271.9,152.6,201.0,5,1],packages:[176.6,271.9,63.1,201.0,7,1],
  goods_description:[243.7,271.9,191.8,201.0,7,1],gross_weight:[439.5,271.9,79.8,201.0,7,1],measurement:[523.3,271.9,52.0,201.0,6,1],
  freight_charges:[20.0,222.9,135.8,20.0,7,1],freight_payable_at:[159.8,222.9,135.8,20.0,7,1],payment_terms:[299.6,222.9,135.9,20.0,7,1],currency:[439.5,222.9,135.8,20.0,7,1]};
const blSan=s=>blUp(s).replace(/[\uFF0C]/g,',').replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7E\xA1-\xFF\n]/g,'?');
/* acomoda el texto en el recuadro: reduce la letra y parte líneas si hace falta */
function blLayout(font,text,w,h,base,multi){
  const maxW=w-6,wrap=size=>{
    const lines=[];
    String(text).split('\n').forEach(par=>{
      let cur='';
      par.split(/\s+/).filter(Boolean).forEach(word=>{
        const t=cur?cur+' '+word:word;
        if(font.widthOfTextAtSize(t,size)<=maxW){cur=t;return}
        if(cur)lines.push(cur);
        cur=word;
        while(font.widthOfTextAtSize(cur,size)>maxW&&cur.length>1){
          let i=cur.length-1;while(i>1&&font.widthOfTextAtSize(cur.slice(0,i),size)>maxW)i--;
          lines.push(cur.slice(0,i));cur=cur.slice(i);
        }
      });
      lines.push(cur);
    });
    return lines;
  };
  if(!multi&&!String(text).includes('\n'))for(let s=base;s>=5;s-=.5)if(font.widthOfTextAtSize(String(text),s)<=maxW)return{size:s,lines:[String(text)],lh:s*1.18};
  for(let s=base;s>=3.5;s-=.25){
    const lines=wrap(s),lh=s*1.18;
    if(lines.length*lh<=h-3)return{size:s,lines,lh};
  }
  const s=3.5;return{size:s,lines:wrap(s),lh:s*1.18};
}
function blB64(b){const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
async function blPdfBytes(B){
  await need('pdflib');await need('blassets');
  const{PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.load(blB64(BL_TEMPLATE));
  const font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const page=doc.getPages()[0],ink=rgb(.082,.133,.22),V=blValues(B);
  Object.keys(BL_F).forEach(k=>{
    const t=blSan(V[k]).replace(/\s+$/,'');if(!t.trim())return;
    const[x,y,w,h,base,multi]=BL_F[k],L=blLayout(font,t,w,h,base,!!multi);
    const block=L.lines.length*L.lh;
    let by=multi&&h>40?y+h-2-L.size:y+(h+block)/2-L.size*.86;
    L.lines.forEach(line=>{if(line)page.drawText(line,{x:x+3,y:by,size:L.size,font,color:ink});by-=L.lh});
  });
  if(B.terms==='PREPAID'){
    page.drawRectangle({x:297.1,y:256.4,width:280.6,height:14,color:rgb(1,.635294,.101961)});
    const t='FREIGHT PREPAID',tw=bold.widthOfTextAtSize(t,7);
    page.drawText(t,{x:437.46-tw/2,y:260.8898,size:7,font:bold,color:rgb(.039216,.180392,.380392)});
  }
  return doc.save();
}
function blName(B){return 'BL_'+String(B.blNo||'DOWIE').replace(/[^\w-]+/g,'_')+'.pdf'}

/* ---- interfaz ---- */
let BLS=blBlank(),blEditId=null,blCat=[],blBusy=false,blLoaded=false;
const BL_SECS=[
 ['Datos del BL',[['blNo','B/L No. (DOWIE) *'],['booking','Booking No.'],['exportRefs','Export references'],['placeDate','Place & date of issue'],['originals','No. of originals']]],
 ['Partes',[['shipper','Shipper / Exporter *',1,'ta',4],['consignee','Consignee *',1,'ta',6],['alsoNotify','Also notify / Instrucciones',1,'ta',6],['notify','Notify party',1,'ta',7],['forwarder','Freight forwarder',1]]],
 ['Transporte',[['@master'],['preCarriage','Pre-carriage by'],['placeReceipt','Place of receipt'],['vessel','Vessel'],['voyage','Voyage'],['pol','Port of loading *'],['pod','Port of discharge *'],['placeDelivery','Place of delivery'],['finalDest','Final destination'],['moveType','Type of move']]],
 ['Carga',[['marks','Marks / Containers / Seals',1,'ta',8],['packages','No. & kind of pkgs.'],['gw','Gross weight'],['cbm','Measurement'],['goods','Description of packages and goods',1,'ta',10]]]
];
function blBuildForm(){
  const fld=([p,l,w,t,rows])=>{
    if(p==='@master')return '<div class="wide"><label>Master B/L / Carrier reference</label><div class="cl"><input data-p="masterRef"><select id="blMasterSrc" style="flex:0 0 250px"></select></div></div>';
    const ph=p==='placeDate'?' placeholder="Automático: SANTO DOMINGO, D.R. + fecha"':'';
    const i=t==='ta'?`<textarea data-p="${p}" rows="${rows||3}"></textarea>`:`<input data-p="${p}"${ph}>`;
    return `<div${w?' class="wide"':''}><label>${l}</label>${i}</div>`;
  };
  $('#blForm').innerHTML=BL_SECS.map(([t,f])=>`<div class="card"><h3>${t}</h3><div class="g2 si">${f.map(fld).join('')}</div></div>`).join('');
}
function blRender(){
  document.querySelectorAll('#blEditor [data-p]').forEach(el=>{el.value=siGet(BLS,el.dataset.p)});
  document.querySelectorAll('#blTerms button').forEach(b=>b.classList.toggle('on',b.dataset.v===BLS.terms));
  const fc=document.querySelector('#blEditor [data-p=freightCharges]'),pt=document.querySelector('#blEditor [data-p=paymentTerms]');
  if(fc)fc.placeholder='Automático: '+(BLS.terms?'FREIGHT '+BLS.terms:'FREIGHT COLLECT');
  if(pt)pt.placeholder='Automático: '+(BLS.terms||'COLLECT');
  const sel=$('#blMasterSrc');
  if(sel){
    const o=[['',' Escribir a mano']];
    if(BLS.carrierBooking)o.push(['booking','Booking: '+BLS.carrierBooking]);
    if(BLS.carrierBl)o.push(['bl','B/L No.: '+BLS.carrierBl]);
    sel.innerHTML=o.map(([v,l])=>`<option value="${v}">${esc(l.trim())}</option>`).join('');
    sel.value=BLS.masterRef&&BLS.masterRef===blUp(BLS.carrierBooking)?'booking':BLS.masterRef&&BLS.masterRef===blUp(BLS.carrierBl)?'bl':'';
  }
}
function blNextNo(){
  const d=new Date(),p=n=>String(n).padStart(2,'0'),pre='DOP'+String(d.getFullYear()).slice(2)+p(d.getMonth()+1)+p(d.getDate());
  const used=blCat.filter(r=>String(r.blNo||'').startsWith(pre)).length;
  return pre+p(used+1);
}
function blStart(B){
  BLS=B||blBlank();blEditId=null;BLS.date=today();BLS.blNo=BLS.blNo||blNextNo();
  if(!BLS.terms){BLS.terms='COLLECT';BLS.payableAt='DESTINATION'}
  $('#blEditor').classList.add('on');blRender();
  $('#blEditor').scrollIntoView({behavior:'smooth',block:'start'});
}
async function blReadPdf(file){
  await need('pdfjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,pages=[];
  for(let p=1;p<=pdf.numPages;p++){
    const tc=await(await pdf.getPage(p)).getTextContent();
    pages.push(tc.items.map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width})));
  }
  return pages;
}
async function blHandle(file){
  if(blBusy)return;
  if(!/\.pdf$/i.test(file.name))return toast('Sube el BL de la naviera en PDF');
  blBusy=true;const st=[...document.querySelectorAll('#blSteps .st')];
  $('#blSteps').classList.add('on');st.forEach(s=>s.className='st');st[0].classList.add('act');
  try{
    const pages=await blReadPdf(file);
    if(!pages.some(p=>p.length))throw new Error('Este PDF no tiene texto (parece un escaneo). Súbelo con texto o llena los datos a mano.');
    st[0].className='st done';st[1].classList.add('act');await siWait(350);
    const grid=siPdfGrid(pages,1.5),cls=intClassify(intText(grid),file.name);
    if(!/BL/.test(cls.tipo)&&cls.conf>=.5)throw new Error(`Este PDF parece un «${cls.tipo}», no el BL de la naviera.`);
    const B=blBuild(blParse(grid));
    const badCt=intContainers([B.marks,B.packages,B.goods].join(' ')).filter(c=>!c.ok).map(c=>c.no);
    st[1].className='st done';st[2].classList.add('act');await siWait(350);
    st[2].className='st done';blStart(B);
    toast(badCt.length?`El contenedor ${badCt.join(', ')} no pasa la verificación del dígito de control: revisa que esté bien escrito.`:B.shipper||B.consignee?'Revisa los datos y descarga el House BL':'No reconocí este BL; llena los datos a mano');
    setTimeout(()=>$('#blSteps').classList.remove('on'),1500);
  }catch(e){console.error(e);toast(e.message||'No pude leer el BL');st.forEach(s=>s.className='st')}
  blBusy=false;
}
function blOk(){
  if(BLS.blNo)return true;
  toast('Falta el B/L No.');
  return false;
}
async function blDownload(B){
  try{
    const bytes=await blPdfBytes(B);
    siSave(new Blob([bytes],{type:'application/pdf'}),blName(B));toast('PDF descargado');
  }catch(e){console.error(e);toast(e.message||'No se pudo generar el PDF')}
}
/* ---- historial ---- */
const BL_LS='dowie_bls';
async function blLoad(){
  blCat=siLsGet(BL_LS);blList();
  if(!REMOTE)return;
  try{
    const rows=await siFetch('house_bls','?select=*&order=created_at.desc');
    blCat=rows.map(r=>({id:r.id,blNo:r.bl_no,consignee:r.consignee,date:r.date,data:r.data,createdAt:Number(r.created_at)||0}));
    siLsSet(BL_LS,blCat);blList();
  }catch(e){toast('No se pudo conectar con la base de datos; se muestra la copia local')}
}
function blList(){
  $('#blList').innerHTML=blCat.length?blCat.map(r=>`<div class="card item" data-id="${esc(r.id)}"><div><b>${esc(r.blNo||'Sin número')}</b><small>${esc((r.consignee||'').split('\n')[0]||'Sin consignatario')} · ${esc(siDmy(r.date))}</small></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="pdf">PDF</button><button class="btn gh sm" data-a="edit">Editar</button><button class="btn gh sm" data-a="dup">Duplicar</button><button class="btn gh sm" data-a="del">Eliminar</button></div></div>`).join(''):'<div class="card empty">No hay BL guardados.</div>';
}
async function blSaveRec(){
  if(!blOk())return;
  const id=blEditId||'bl'+Date.now().toString(36),old=blCat.find(x=>x.id===id),now=Date.now();
  BLS.id=id;
  const rec={id,bl_no:BLS.blNo,consignee:BLS.consignee||'',date:BLS.date||null,data:JSON.parse(JSON.stringify(BLS)),created_at:old?old.createdAt:now,updated_at:now};
  let remoteOk=true;
  if(REMOTE){try{await siUpsert('house_bls',rec)}catch(e){remoteOk=false}}
  const o={id,blNo:rec.bl_no,consignee:rec.consignee,date:rec.date,data:rec.data,createdAt:rec.created_at};
  const i=blCat.findIndex(x=>x.id===id);if(i>=0)blCat[i]=o;else blCat.unshift(o);
  siLsSet(BL_LS,blCat);blEditId=id;blList();
  toast(remoteOk?'Guardado en el historial':'Guardado solo en este navegador: falta crear la tabla house_bls en Supabase');
}
function blBind(){
  $('#blEditor').addEventListener('input',e=>{const p=e.target.dataset.p;if(p){siSet(BLS,p,e.target.value);if(p==='masterRef')blRender()}});
  $('#blEditor').addEventListener('change',e=>{
    if(e.target.id==='blMasterSrc'){
      const v=e.target.value;BLS.masterRef=v==='booking'?blUp(BLS.carrierBooking):v==='bl'?blUp(BLS.carrierBl):BLS.masterRef;blRender();
    }
  });
  $('#blTerms').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const prevAuto=BLS.terms==='PREPAID'?'ORIGIN':BLS.terms==='COLLECT'?'DESTINATION':'';
    BLS.terms=b.dataset.v;
    if(!BLS.payableAt||BLS.payableAt===prevAuto)BLS.payableAt=BLS.terms==='PREPAID'?'ORIGIN':'DESTINATION';
    blRender();
  };
  $('#blPdf').onclick=()=>{if(blOk())blDownload(BLS)};
  $('#blSave').onclick=blSaveRec;
  const d=$('#blDrop'),f=$('#blFile');
  d.onclick=()=>f.click();
  ['dragover','dragenter'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.remove('over')}));
  d.addEventListener('drop',e=>{if(e.dataTransfer.files[0])blHandle(e.dataTransfer.files[0])});
  f.onchange=()=>{if(f.files[0])blHandle(f.files[0]);f.value=''};
  $('#blBlankBtn').onclick=()=>blStart(null);
  $('#blList').addEventListener('click',async e=>{
    const b=e.target.closest('[data-a]');if(!b)return;
    const r=blCat.find(x=>x.id===b.closest('.item').dataset.id);if(!r)return;
    const d2=Object.assign(blBlank(),r.data);
    if(b.dataset.a==='pdf')blDownload(d2);
    if(b.dataset.a==='edit'){BLS=d2;blEditId=r.id;$('#blEditor').classList.add('on');blRender();$('#blEditor').scrollIntoView({behavior:'smooth'})}
    if(b.dataset.a==='dup'){BLS=d2;blEditId=null;BLS.blNo=blNextNo();BLS.date=today();$('#blEditor').classList.add('on');blRender();$('#blEditor').scrollIntoView({behavior:'smooth'});toast('Copia lista; revisa y guarda')}
    if(b.dataset.a==='del'){
      if(!b.dataset.sure){b.dataset.sure=1;b.textContent='¿Seguro?';setTimeout(()=>{b.dataset.sure='';b.textContent='Eliminar'},3000);return}
      try{if(REMOTE)await siDelete('house_bls',r.id);blCat=blCat.filter(x=>x!==r);siLsSet(BL_LS,blCat);blList();toast('Eliminado')}catch(er){toast('No se pudo eliminar')}
    }
  });
}
function blOpen(){if(!blLoaded){blLoaded=true;blBuildForm();blBind();BLS.date=today();blRender()}blLoad()}
OPEN.bl=()=>blOpen();
