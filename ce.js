/* ===== Confirmación de zarpe ===== */
const CE_MONTHS=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const CE_FIELDS={ref:'ceRef',client:'ceClient',origin:'ceOrigin',dest:'ceDest',date:'ceDate',time:'ceTime',eta:'ceEta'};
const CE={ref:'',client:'',origin:'',dest:'',date:'',time:'',eta:''};
const ceLogo=new Image();
ceLogo.onload=()=>ceRender();
ceLogo.src=LOGO;

const ceDate=iso=>{
  if(!iso)return '';
  const p=iso.split('-').map(Number);
  return p.length===3&&p[1]>=1&&p[1]<=12?`${p[2]} de ${CE_MONTHS[p[1]-1]} de ${p[0]}`:'';
};
const ceClean=n=>String(n||'').replace(/[\s,]+(?:SRL|S\.R\.L\.?|SA|S\.A\.?|INC\.?|LLC|EIRL|SAS)\.?$/i,'').trim();

/* texto del mensaje (para copiar y para la tarjeta) */
function ceParts(c){
  const ref=c.ref||'[REFERENCIA]',cli=ceClean(c.client)||'[CLIENTE]';
  let carga=`Nos complace anunciarles el zarpe exitoso de su carga con la referencia ${ref}`;
  carga+=c.origin?`, debidamente embarcada en ${c.origin}`:'';
  carga+=c.dest?` con destino a ${c.dest}.`:'.';
  const etd=c.date?`${ceDate(c.date)}${c.time?` a las ${c.time} hrs.`:''}`:'[FECHA Y HORA DE ZARPE]';
  return{
    saludo:`Estimado equipo de ${cli},`,
    carga,corta:`Nos complace anunciarles el zarpe exitoso de su carga con la referencia ${ref}.`,etd,
    eta:c.eta?ceDate(c.eta):'',
    cierre:'Quedamos atentos a cualquier consulta.'
  };
}
function ceText(c){
  const p=ceParts(c);
  return `${p.saludo}\n\n${p.carga}\n\nETD: ${p.etd}${p.eta?`\nETA: ${p.eta}`:''}\n\n${p.cierre}\nCordialmente,\nDOWIE | DOP DIVISAS · PARTNERS`;
}

/* tarjeta (canvas) */
function ceWrap(x,text,maxW){
  const out=[];
  String(text).split('\n').forEach(par=>{
    let line='';
    par.split(/\s+/).forEach(w=>{
      const t=line?line+' '+w:w;
      if(line&&x.measureText(t).width>maxW){out.push(line);line=w}else line=t;
    });
    out.push(line);
  });
  return out;
}
function ceDraw(cv,c){
  const W=1240,x=cv.getContext('2d'),F='"Segoe UI",Arial,sans-serif';
  const BL='#1b5fb8',OR='#f7991c',INK='#1d2733',SOFT='#3a4656',MU='#7a8699',LINE='#e3e8ef';
  const L=100,TW=W-2*L,p=ceParts(c),colW=(TW-60)/2,hasRoute=!!(c.origin||c.dest);

  /* 1) medir */
  x.font=`400 32px ${F}`;
  const lines=ceWrap(x,p.corta,TW);
  x.font=`700 40px ${F}`;
  const etdL=c.date?ceWrap(x,ceDate(c.date),colW):['—'],etaL=c.eta?ceWrap(x,ceDate(c.eta),colW):['Por confirmar'];
  const nDate=Math.max(etdL.length,etaL.length);
  const yRef=262,yMsg=yRef+130,yPar=yMsg+58,yDiv1=yPar+(lines.length-1)*48+56;
  const yRoute=yDiv1+56,yDiv2=hasRoute?yRoute+190:yDiv1;
  const yDate=yDiv2+56,yClose=yDate+86+(nDate-1)*50+112;
  const H=Math.max(1200,yClose+50+90+84);
  cv.width=W;cv.height=H;

  /* 2) fondo y marca de agua */
  x.fillStyle='#fff';x.fillRect(0,0,W,H);
  if(ceLogo.complete&&ceLogo.naturalWidth){
    const w=980,h=w*ceLogo.naturalHeight/ceLogo.naturalWidth;
    x.save();x.globalAlpha=.06;x.drawImage(ceLogo,(W-w)/2,(H-h)/2+60,w,h);x.restore();
  }

  /* 3) encabezado */
  if(ceLogo.complete&&ceLogo.naturalWidth){
    const w=250,h=w*ceLogo.naturalHeight/ceLogo.naturalWidth;
    x.drawImage(ceLogo,L,70,w,h);
  }
  x.textBaseline='alphabetic';x.textAlign='right';
  x.fillStyle=BL;x.font=`700 30px ${F}`;x.fillText('CONFIRMACIÓN DE ZARPE',W-L,112);
  x.textAlign='left';
  x.fillStyle=LINE;x.fillRect(L,170,TW,2);
  x.fillStyle=OR;x.fillRect(L,169,110,4);

  /* 4) referencia */
  x.fillStyle=MU;x.font=`700 22px ${F}`;x.fillText('REFERENCIA',L,yRef);
  x.fillStyle=INK;x.font=`700 56px ${F}`;x.fillText(c.ref||'[REFERENCIA]',L,yRef+66);

  /* 5) mensaje */
  x.fillStyle=INK;x.font=`700 36px ${F}`;x.fillText(p.saludo,L,yMsg+16);
  x.fillStyle=SOFT;x.font=`400 32px ${F}`;
  lines.forEach((l,i)=>x.fillText(l,L,yPar+16+i*48));
  x.fillStyle=LINE;x.fillRect(L,yDiv1,TW,2);

  /* 6) ruta */
  if(hasRoute){
    const ly=yRoute+54;
    x.fillStyle=MU;x.font=`700 22px ${F}`;
    x.fillText('ZARPE',L,yRoute+10);x.textAlign='right';x.fillText('DESTINO',W-L,yRoute+10);x.textAlign='left';
    x.fillStyle=OR;x.beginPath();x.arc(L+9,ly,9,0,Math.PI*2);x.fill();
    x.strokeStyle=BL;x.lineWidth=3;x.beginPath();x.moveTo(L+30,ly);x.lineTo(W-L-30,ly);x.stroke();
    x.fillStyle=BL;x.beginPath();x.moveTo(W-L-28,ly-11);x.lineTo(W-L,ly);x.lineTo(W-L-28,ly+11);x.closePath();x.fill();
    const place=(t,ax,y0)=>{
      const parts=String(t||'').split(',').map(v=>v.trim()).filter(Boolean),city=parts[0]||'—',rest=parts.slice(1).join(', ');
      let px=40;x.font=`700 ${px}px ${F}`;
      while(px>24&&x.measureText(city).width>TW/2-40){px-=2;x.font=`700 ${px}px ${F}`}
      x.textAlign=ax;x.fillStyle=INK;x.fillText(city,ax==='left'?L:W-L,y0);
      if(rest){x.font=`400 26px ${F}`;x.fillStyle=MU;x.fillText(rest,ax==='left'?L:W-L,y0+38)}
    };
    place(c.origin,'left',yRoute+120);place(c.dest,'right',yRoute+120);x.textAlign='left';
    x.fillStyle=LINE;x.fillRect(L,yDiv2,TW,2);
  }

  /* 7) fechas */
  const col=(cx,label,color,ls,sub)=>{
    x.fillStyle=color;x.font=`700 22px ${F}`;x.fillText(label,cx,yDate);
    x.fillStyle=ls[0]==='Por confirmar'?MU:INK;x.font=`700 40px ${F}`;
    ls.forEach((l,i)=>x.fillText(l,cx,yDate+58+i*50));
    x.fillStyle=color===OR?'#b86d00':BL;x.font=`600 30px ${F}`;
    x.fillText(sub,cx,yDate+58+(ls.length-1)*50+50);
  };
  col(L,'ETD · ZARPE',BL,etdL,c.date?(c.time?`${c.time} hrs.`:'Hora por confirmar'):'');
  col(L+colW+60,'ETA · LLEGADA',OR,etaL,c.eta?'Fecha estimada':'');

  /* 8) cierre y pie */
  x.fillStyle=MU;x.font=`400 28px ${F}`;x.fillText(p.cierre,L,yClose);
  x.fillStyle=INK;x.font=`700 28px ${F}`;x.fillText('Cordialmente,',L,yClose+44);
  const cw=x.measureText('Cordialmente, ').width;x.fillStyle=BL;x.fillText('Equipo DOWIE',L+cw,yClose+44);
  x.fillStyle=LINE;x.fillRect(L,H-120,TW,2);
  x.fillStyle=MU;x.textAlign='center';x.font=`700 22px ${F}`;x.fillText('DOWIE | DOP DIVISAS · PARTNERS',W/2,H-72);
  x.font=`400 22px ${F}`;x.fillText('dopdivisas@gmail.com   •   809-592-0826',W/2,H-38);
  x.textAlign='left';
}
function ceRender(){const cv=document.getElementById('ceCv');if(cv)ceDraw(cv,CE)}

/* interfaz */
function ceClients(){
  const sel=$('#ceSel');if(!sel||typeof siClients==='undefined')return;
  const cur=sel.value;
  sel.innerHTML='<option value="">— Elegir de la lista (o escribir abajo) —</option>'+siClients.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  sel.value=cur;
}
function ceReadForm(){Object.keys(CE_FIELDS).forEach(k=>{CE[k]=$('#'+CE_FIELDS[k]).value.trim()})}
function ceMissing(){
  const m=[];
  if(!CE.ref)m.push('Referencia');if(!CE.client)m.push('Cliente');if(!CE.origin)m.push('Lugar de zarpe');
  if(!CE.dest)m.push('Destino');if(!CE.date)m.push('Fecha de zarpe');if(!CE.time)m.push('Hora');
  return m;
}
function ceOk(){const m=ceMissing();if(!m.length)return true;toast('Falta: '+m.join(', '));return false}
const ceName=ext=>'Confirmacion_Zarpe_'+(CE.ref||'DOWIE').replace(/[^\w-]+/g,'_')+'.'+ext;
function ceBlob(){return new Promise(res=>$('#ceCv').toBlob(res,'image/png'))}

function ceBind(){
  Object.values(CE_FIELDS).forEach(id=>$('#'+id).addEventListener('input',()=>{ceReadForm();ceRender()}));
  $('#ceSel').onchange=()=>{
    const c=siClients.find(x=>x.id===$('#ceSel').value);if(!c)return;
    $('#ceClient').value=ceClean(c.name);ceReadForm();ceRender();
  };
  $('#cePng').onclick=async()=>{if(!ceOk())return;try{siSave(await ceBlob(),ceName('png'));toast('Imagen descargada')}catch(e){toast('No se pudo generar la imagen')}};
  $('#cePdf').onclick=async()=>{
    if(!ceOk())return;
    try{
      await need('jspdf');
      const cv=$('#ceCv'),pw=595.28,ph=pw*cv.height/cv.width;
      const doc=new window.jspdf.jsPDF({unit:'pt',format:[pw,ph],orientation:ph>pw?'p':'l'});
      doc.addImage(cv.toDataURL('image/jpeg',.95),'JPEG',0,0,pw,ph);
      doc.save(ceName('pdf'));toast('PDF descargado');
    }catch(e){toast(e.message||'No se pudo generar el PDF')}
  };
  $('#ceCopy').onclick=async()=>{
    if(!ceOk())return;const t=ceText(CE);
    try{await navigator.clipboard.writeText(t)}
    catch(e){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(er){}a.remove()}
    toast('Mensaje copiado');
  };
  if(navigator.canShare){
    const b=$('#ceShare');b.style.display='';
    b.onclick=async()=>{
      if(!ceOk())return;
      try{
        const f=new File([await ceBlob()],ceName('png'),{type:'image/png'});
        if(navigator.canShare({files:[f]}))await navigator.share({files:[f],text:ceText(CE)});else toast('Tu dispositivo no permite compartir imágenes desde aquí');
      }catch(e){if(e&&e.name!=='AbortError')toast('No se pudo compartir')}
    };
  }
}
let ceLoaded=false;
function ceOpen(){if(!ceLoaded){ceLoaded=true;ceBind();ceClients();ceReadForm()}ceRender()}
$('#tCE').onclick=()=>{tab(3);ceOpen()};
