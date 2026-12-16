/* DOWIE · Análisis inteligente de documentos
   Funciones puras (sin DOM): reconocer qué documento es, sacar sus datos clave, validarlos y
   relacionarlos con las operaciones. Las usan el módulo de Operaciones y el de Shipping Instruction. */

/* ---------- utilidades ---------- */
const intNorm=s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const intCompact=s=>intNorm(s).replace(/ /g,'');
const intPad=n=>String(n).padStart(2,'0');
const INT_MON={JAN:1,ENE:1,FEB:2,MAR:3,APR:4,ABR:4,MAY:5,JUN:6,JUL:7,AUG:8,AGO:8,SEP:9,SET:9,OCT:10,NOV:11,DEC:12,DIC:12};

/* fecha en cualquier formato habitual → AAAA-MM-DD ('' si no es una fecha creíble) */
function intDate(v){
  if(v==null||v==='')return '';
  const ok=(y,m,d)=>{
    if(y<100)y+=2000;
    if(y<2000||y>2100||m<1||m>12||d<1||d>31)return '';
    const t=new Date(Date.UTC(y,m-1,d));
    return t.getUTCMonth()===m-1?`${y}-${intPad(m)}-${intPad(d)}`:'';
  };
  if(typeof v==='number'){
    if(v>36000&&v<62000){const t=new Date(Math.round((v-25569)*86400000));return ok(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate())}
    return '';
  }
  const s=String(v).trim();let m;
  if((m=s.match(/\b(20\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})\b/)))return ok(+m[1],+m[2],+m[3]);
  if((m=s.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})\b/))){
    let a=+m[1],b=+m[2];
    if(b>12&&a<=12){const t=a;a=b;b=t}   /* 11/25/2026 → mes/día */
    return ok(+m[3],b,a);                 /* por defecto día/mes (formato dominicano) */
  }
  if((m=s.match(/\b(\d{1,2})[\s\-\/.]*([A-Za-zÁÉ]{3})[A-Za-z]*[\s\-\/.,]*(\d{2}|\d{4})\b/))){
    const mo=INT_MON[m[2].toUpperCase().replace('Á','A').replace('É','E')];if(mo)return ok(+m[3],mo,+m[1]);
  }
  if((m=s.match(/\b([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/))){
    const mo=INT_MON[m[1].toUpperCase()];if(mo)return ok(+m[3],mo,+m[2]);
  }
  return '';
}

/* ---------- contenedores (ISO 6346) ---------- */
function intIso6346(code){
  const c=String(code).toUpperCase();
  if(!/^[A-Z]{4}\d{7}$/.test(c))return false;
  const A='0123456789A?BCDEFGHIJK?LMNOPQRSTU?VWXYZ';   /* 11, 22, 33 no se usan */
  let sum=0;
  for(let i=0;i<10;i++){const v=A.indexOf(c[i]);if(v<0)return false;sum+=v*Math.pow(2,i)}
  return (sum%11)%10===+c[10];
}
/* busca contenedores en un texto; ok=false cuando el dígito de control no cuadra (posible error de dedo) */
function intContainers(text){
  const out=[],seen={};
  const re=/\b([A-Z]{3}[UJZ])[\s\-]?(\d{6})[\s\-\/]?(\d)\b/g;let m;
  const t=String(text).toUpperCase();
  while((m=re.exec(t))){
    const no=m[1]+m[2]+m[3];
    if(seen[no])continue;seen[no]=1;
    out.push({no,ok:intIso6346(no)});
  }
  return out;
}

/* ---------- qué documento es ---------- */
const INT_SIG={
  'BL naviera':[[/BILL\s+OF\s+LADING/i,3],[/\bB\/?L\s*(?:NO|NUMBER|#)/i,3],[/PARTICULARS\s+FURNISHED\s+BY\s+SHIPPER/i,3],[/PORT\s+OF\s+LOADING/i,1.5],[/NOTIFY\s+PARTY/i,1.5],[/SHIPPED\s+ON\s+BOARD/i,1.5],[/FREIGHT\s+(?:PREPAID|COLLECT)/i,1],[/\bVESSEL\b/i,.5],[/\bVOYAGE\b/i,.5]],
  'Shipping Instruction':[[/SHIPPING\s+INSTRUCTIONS?/i,4],[/EMBARCADOR\s*\/\s*SHIPPER/i,4],[/TIPO\s+DE\s+SERVICIO/i,2],[/MERCANC[IÍ]A\s+PELIGROSA/i,2],[/CONSIGNATARIO\s*\/\s*CONSIGNEE/i,1.5]],
  'Cotización':[[/PROPUESTA\s+DE\s+SERVICIO/i,5],[/CARGOS\s+(?:DE|EN)\s+ORIGEN/i,3],[/\bCT-?\d{6,}\b/i,2],[/ESTIMATE|COTIZACI[OÓ]N|QUOTATION/i,2],[/VIGENCIA|VALID\s+UNTIL/i,1.5],[/APLICACI[OÓ]N/i,1]],
  'Packing List':[[/PACKING\s*LIST|LISTA\s+DE\s+EMPAQUE/i,5],[/\bCTNS?\b|\bCARTONS?\b|\bPKGS?\b|\bPALLETS?\b/i,1.5],[/\bG\.?\s*W\.?\b|GROSS\s*WEIGHT/i,1.5],[/\bN\.?\s*W\.?\b|NET\s*WEIGHT/i,1.5],[/\bCBM\b|MEASUREMENT|VOLUME/i,1.5]],
  'Factura comercial':[[/COMMERCIAL\s+INVOICE|FACTURA\s+COMERCIAL|PROFORMA\s+INVOICE/i,5],[/\bINVOICE\b|\bFACTURA\b/i,3],[/\b(?:INVOICE|FACTURA)\s*(?:NO|N[º°]|NUMBER|#)/i,2],[/\bRNC\b|TAX\s*ID|\bNCF\b/i,1],[/ITEM\s*NO|DESCRIPTION|DESCRIPCI[OÓ]N/i,1],[/UNIT\s*PRICE|PRECIO\s*UNIT|\bPRICE\b/i,2],[/\bAMOUNT\b|TOTAL\s*(?:USD|US\$)|IMPORTE/i,1.5],[/\bTOTAL\b/i,.5]],
  'Confirmación de zarpe':[[/CONFIRMACI[OÓ]N\s+DE\s+ZARPE/i,7]],
  'Booking':[[/BOOKING\s+(?:CONFIRMATION|ADVICE|CONFIRMACI[OÓ]N)/i,6],[/CUT-?\s*OFF|CIERRE\s+DOCUMENTAL/i,2],[/\bETD\b/i,1],[/BOOKING\s*(?:NO|NUMBER|#)/i,1]],
  'Aviso de llegada':[[/ARRIVAL\s+NOTICE|AVISO\s+DE\s+LLEGADA/i,7],[/\bETA\b/i,1],[/DEMURRAGE|SOBRESTAD[IÍ]A/i,1]],
  'Certificado de origen':[[/CERTIFICATE\s+OF\s+ORIGIN|CERTIFICADO\s+DE\s+ORIGEN|\bEUR\.?\s*1\b/i,6]],
  'DUA / Aduana':[[/DECLARACI[OÓ]N\s+(?:[UÚ]NICA|ADUANERA)|\bDUA\b|\bDGA\b|DIRECCI[OÓ]N\s+GENERAL\s+DE\s+ADUANAS/i,6]]
};
const INT_NAME={
  'Shipping Instruction':/shipping[\s_-]*instruction|^SI[\s_-]/i,'Confirmación de zarpe':/zarpe/i,'House BL':/house[\s_-]*bl|^BL[_-]DOP|\bHBL\b/i,
  'Cotización':/cotizaci[oó]n|^CT[-_]|estimate|quot/i,'Packing List':/packing/i,'Factura comercial':/factura|invoice|commercial/i,
  'BL naviera':/\bBL\b|bill[\s_-]*of[\s_-]*lading|\bMBL\b|conocimiento/i,'Booking':/booking/i,'Aviso de llegada':/arrival|aviso/i,
  'Certificado de origen':/origen|origin|eur[\s_-]?1/i,'DUA / Aduana':/\bdua\b|aduana|dga/i
};
/* devuelve {tipo, conf (0-1), pistas[], alt} */
function intClassify(text,name){
  const sc={};const why={};
  Object.keys(INT_SIG).forEach(t=>{
    let s=0;const w=[];
    INT_SIG[t].forEach(([re,p])=>{if(re.test(text)){s+=p;w.push(re.source.slice(0,28))}});
    sc[t]=s;why[t]=w;
  });
  /* House BL de DOWIE: es un BL cuyo número es DOP… o que lleva el reenviador DOWIE */
  const house=/\bDOP\d{6,}\b/.test(text)||/DOWIE\s*-\s*DOMINICAN\s+WORLDWIDE/i.test(text);
  if(sc['BL naviera']>=4&&house){sc['House BL']=sc['BL naviera']+4;why['House BL']=why['BL naviera'].concat(['DOP…']);sc['BL naviera']=0}
  /* una factura con tabla de precios no es un packing aunque diga "packing" en una hoja */
  if(sc['Factura comercial']>=5&&sc['Packing List']<7)sc['Packing List']=Math.max(0,sc['Packing List']-2);
  const nm=String(name||'');
  Object.keys(INT_NAME).forEach(t=>{if(INT_NAME[t].test(nm))sc[t]=(sc[t]||0)+3});
  const rank=Object.keys(sc).sort((a,b)=>sc[b]-sc[a]);
  const best=rank[0],top=sc[best],second=sc[rank[1]]||0;
  if(top<4)return{tipo:'Otro',conf:0,pistas:[],alt:''};
  const conf=Math.max(.2,Math.min(1,(top/10)*(top>=second*1.4?1:.7)));
  return{tipo:best,conf:+conf.toFixed(2),pistas:why[best]||[],alt:second>=4?rank[1]:''};
}

/* ---------- datos clave del documento ---------- */
function intCells(grid){
  const cells=[];
  (grid||[]).forEach((row,r)=>(row||[]).forEach((v,c)=>{
    if(v===undefined||v===null||String(v).trim()==='')return;
    cells.push({r,c,v:typeof v==='number'?v:String(v).replace(/\s+/g,' ').trim(),t:String(v).replace(/\s+/g,' ').trim()});
  }));
  return cells;
}
function intText(grids){
  const L=[];
  (Array.isArray(grids)&&grids.length&&grids[0]&&grids[0].grid?grids.map(s=>s.grid):[grids]).forEach(g=>{
    (g||[]).forEach(row=>{const t=(row||[]).filter(v=>v!==undefined&&v!==null&&String(v).trim()!=='').map(v=>String(v).replace(/\s+/g,' ').trim()).join('  |  ');if(t)L.push(t)});
  });
  return L.join('\n');
}
/* valor de una etiqueta: misma celda tras ":" · celda de la derecha · celda de abajo */
function intLabel(cells,fuzzy,re,valRe){
  const tol=fuzzy?30:1;
  const okv=t=>t&&(!valRe||(typeof valRe==="function"?valRe(t):valRe.test(t)));
  for(const c of cells.filter(x=>re.test(x.t))){
    const m=c.t.match(re),same=c.t.slice(m.index+m[0].length).replace(/^[\s:：#.\-]+/,'').trim();
    if(okv(same))return same;
    const right=cells.filter(x=>x.r===c.r&&x.c>c.c).sort((a,b)=>a.c-b.c)[0];
    if(right&&okv(right.t)&&!/[:：]\s*$/.test(right.t))return right.t;
    const down=cells.filter(x=>x.r>c.r&&x.r<=c.r+2&&Math.abs(x.c-c.c)<=tol).sort((a,b)=>a.r-b.r||Math.abs(a.c-c.c)-Math.abs(b.c-c.c));
    for(const d of down)if(okv(d.t))return d.t;
  }
  return '';
}
const intPortOk=t=>t.length>2&&t.length<60&&!/^\(?\d+\)|PORT\s+OF|COMBINED|PLACE\s+OF|MARKS|TYPE\s+OF|SEAL|CONTAINER|VESSEL|\*|:\s*$/i.test(t);
const INT_ID=/^[A-Z0-9][A-Z0-9\-\/]{5,24}$/i;
const intHasDigit=s=>/\d/.test(s);
function intFacts(grids,tipo){
  const list=Array.isArray(grids)&&grids.length&&grids[0]&&grids[0].grid?grids:[{grid:grids}];
  const F={bl:'',booking:'',containers:[],vessel:'',voyage:'',pol:'',pod:'',etd:'',eta:'',zarpe:'',invoice:'',ct:'',shipper:'',consignee:'',refs:[]};
  const all=[];
  list.forEach(s=>{
    const g=s.grid||[],cells=intCells(g),fz=!!g.fuzzy;
    cells.forEach(c=>all.push(c.t));
    const L=(re,vre)=>intLabel(cells,fz,re,vre);
    const idv=t=>INT_ID.test(t)&&intHasDigit(t);
    if(!F.bl){const v=L(/\b(?:HOUSE\s+)?B\/?L\s*(?:NO|NUMBER|NUM|#)\b\.?|BILL\s+OF\s+LADING\s+(?:NO|NUMBER)\b\.?/i,idv);if(v)F.bl=v.toUpperCase()}
    if(!F.booking){const v=L(/\bBOOKING\s*(?:NO|NUMBER|NUM|REF|#)\b\.?/i,idv);if(v)F.booking=v.toUpperCase()}
    if(!F.vessel){const v=L(/^VESSEL(?:\s*\/\s*VOYAGE)?\b[\s:]*/i,t=>/[A-Z]{3}/i.test(t)&&!/VOYAGE|PORT|COMBINED/i.test(t));if(v)F.vessel=v.toUpperCase()}
    if(!F.voyage){const v=L(/^VOYAGE(?:\s*NO\.?)?\b[\s:]*/i,t=>/\d/.test(t)&&t.length<16);if(v)F.voyage=v.toUpperCase()}
    if(!F.pol){const v=L(/PORT\s+OF\s+(?:LOADING|SHIPPING)|PUERTO\s+DE\s+CARGA|\bPOL\b/i,intPortOk);if(v)F.pol=v.toUpperCase()}
    if(!F.pod){const v=L(/PORT\s+OF\s+(?:DISCHARGE|DESTINATION)|PUERTO\s+DE\s+DESCARGA|\bPOD\b/i,intPortOk);if(v)F.pod=v.toUpperCase()}
    if(!F.etd){const v=L(/\bETD\b|ESTIMATED\s+(?:TIME\s+OF\s+)?DEPARTURE|SAILING\s+DATE|FECHA\s+DE\s+ZARPE/i,t=>!!intDate(t));if(v)F.etd=intDate(v)}
    if(!F.eta){const v=L(/\bETA\b|ESTIMATED\s+(?:TIME\s+OF\s+)?ARRIVAL|FECHA\s+DE\s+LLEGADA/i,t=>!!intDate(t));if(v)F.eta=intDate(v)}
    if(!F.zarpe){const v=L(/SHIPPED\s+ON\s+BOARD|LADEN\s+ON\s+BOARD|ON\s+BOARD\s+DATE/i,t=>!!intDate(t));if(v)F.zarpe=intDate(v)}
    if(!F.invoice){const v=L(/\bINVOICE\s*(?:NO|NUMBER|NUM|#)\b\.?|\bFACTURA\s*(?:NO|N[º°]|NUM)\b\.?/i,idv);if(v)F.invoice=v.toUpperCase()}
  });
  const text=all.join('\n');
  F.containers=intContainers(text);
  const ct=text.match(/\bCT-?(\d{6,})\b/i);if(ct)F.ct='CT-'+ct[1];
  /* número de BL por patrón si la etiqueta no apareció: el BL de DOWIE */
  if(!F.bl){const d=text.match(/\bDOP\d{6,}\b/);if(d)F.bl=d[0]}
  /* sin etiqueta: los números de tipo naviera suelen traer 4 letras de línea + dígitos */
  F.refs=[F.bl,F.booking,F.ct,F.invoice].filter(Boolean);
  return F;
}

/* lectura completa: tipo + datos + texto */
function intAnalyze(grids,name){
  const text=intText(grids);
  const cls=intClassify(text,name);
  const facts=intFacts(grids,cls.tipo);
  return{text,cls,facts};
}

/* ---------- relacionar con operaciones ---------- */
function intMatchOps(facts,text,ops){
  const cmp=intCompact,tx=cmp(text||'');
  const idsOf=o=>[o.referencia,o.refProv,o.shipsgo].join(' ').split(/[\s,;\/]+/).map(cmp).filter(x=>x.length>=5);
  return ops.map(o=>{
    let s=0;const why=[];
    const mine=(o.contenedor||'').toUpperCase().split(/[\s,;\/]+/).filter(Boolean);
    facts.containers.forEach(c=>{if(mine.includes(c.no)){s+=10;why.push('contenedor '+c.no)}});
    const ids=idsOf(o);
    [['BL',facts.bl],['booking',facts.booking],['CT',facts.ct],['factura',facts.invoice]].forEach(([k,v])=>{
      const x=cmp(v||'');if(x.length>=5&&ids.includes(x)){s+=k==='factura'?5:9;why.push(k+' '+v)}
    });
    /* el número de la operación escrito dentro del documento */
    if(o.id&&tx.includes(cmp(o.id))&&cmp(o.id).length>=6){s+=10;why.push('referencia '+o.id)}
    /* el cliente aparece en el documento */
    const cl=intNorm(o.cliente||'');
    if(cl.length>=4){
      const t=intNorm(text||'');
      if(t.includes(cl)){s+=3;why.push('cliente '+o.cliente)}
    }
    return{op:o,score:s,why};
  }).filter(r=>r.score>=5).sort((a,b)=>b.score-a.score||String(b.op.apertura||'').localeCompare(String(a.op.apertura||'')));
}

/* qué campos de la operación se pueden llenar con lo leído (sin pisar lo que ya hay) */
function intPlace(s){return String(s||'').split(/[,\/(]/)[0].replace(/\s+/g,' ').trim().toUpperCase()}
function intPatch(facts,tipo,op){
  const P=[];
  const put=(k,label,val)=>{
    val=String(val||'').trim();if(!val)return;
    const cur=String(op[k]||'').trim();
    if(!cur)P.push({k,label,val,estado:'nuevo'});
    else if(intCompact(cur)!==intCompact(val)&&!intCompact(cur).includes(intCompact(val)))P.push({k,label,val,old:cur,estado:'distinto'});
  };
  const isBl=/BL/.test(tipo);
  if(isBl||tipo==='Booking'||tipo==='Aviso de llegada'){
    if(isBl)put('referencia','BL / Guía',facts.bl);
    if(facts.containers.length){
      const cur=String(op.contenedor||''),add=facts.containers.map(c=>c.no).filter(n=>!cur.toUpperCase().includes(n));
      if(!cur.trim())put('contenedor','Contenedor',facts.containers.map(c=>c.no).join(', '));
      else if(add.length)P.push({k:'contenedor',label:'Contenedor',val:cur+', '+add.join(', '),old:cur,estado:'agregar'});
    }
    if(tipo!=='Aviso de llegada')put('origen','Origen',intPlace(facts.pol));
    put('destino','Destino',intPlace(facts.pod));
    put('etd','Salida confirmada (ETD)',facts.etd);
    put('eta','Llegada estimada (ETA)',facts.eta);
    if(isBl)put('zarpeReal','Zarpe real',facts.zarpe);
  }
  return P;
}

/* ---------- validaciones del Shipping Instruction ---------- */
/* devuelve [{n:'err'|'warn'|'info', t:texto, k:campo}] */
function siCheck(S,clients){
  const A=[],add=(n,t,k)=>A.push({n,t,k:k||''});
  const num=v=>{const x=parseFloat(String(v).replace(/,/g,''));return isNaN(x)?null:x};
  const sh=S.shipper||{},cn=S.cnee||{},sp=S.ship||{},cg=S.cargo||{};
  if(!sh.name)add('err','Falta el embarcador (shipper).','shipper.name');
  if(!sh.address)add('warn','Falta la dirección del embarcador.','shipper.address');
  if(!cn.name)add('err','Falta el consignatario (CNEE).','cnee.name');
  if(!sp.pol)add('warn','Falta el puerto de carga (POL).','ship.pol');
  if(!sp.pod)add('warn','Falta el puerto de descarga (POD).','ship.pod');
  if(sp.pol&&sp.pod&&intCompact(sp.pol)===intCompact(sp.pod))add('err','El puerto de carga y el de descarga son el mismo.','ship.pod');
  if(!sp.inco)add('info','No se detectó el INCOTERM.','ship.inco');
  if(!S.svc)add('warn','Falta elegir LCL o FCL.','ship.svc');
  if(S.svc==='FCL'&&!cg.equip)add('warn','FCL: indica el tipo de contenedor (20\', 40\', 40HQ…).','cargo.equip');
  const gw=num(cg.gw),cbm=num(cg.cbm),pcs=num(cg.pieces);
  if(gw===null)add('warn','Falta el peso bruto.','cargo.gw');
  if(cbm===null)add('warn','Falta el volumen (CBM).','cargo.cbm');
  if(pcs===null&&!cg.pieces)add('warn','Faltan los bultos.','cargo.pieces');
  if(!cg.desc)add('warn','Falta la descripción de la mercancía.','cargo.desc');
  if(gw!==null&&cbm!==null&&cbm>0){
    const d=gw/cbm;
    if(d>1200)add('warn',`Densidad muy alta (${Math.round(d)} kg/CBM): revisa si el peso o el volumen están bien.`,'cargo.cbm');
    else if(d<20)add('warn',`Densidad muy baja (${Math.round(d)} kg/CBM): revisa si el volumen está en CBM y no en cm³ o pies³.`,'cargo.cbm');
  }
  if(S.svc==='LCL'&&cbm!==null&&cbm>30)add('warn',`LCL con ${cbm} CBM: normalmente más de 15 CBM conviene FCL.`,'ship.svc');
  if(S.svc==='FCL'&&cbm!==null&&cbm>0&&cbm<10)add('info',`FCL con solo ${cbm} CBM: ¿seguro que no es LCL?`,'ship.svc');
  if(gw!==null&&pcs&&gw/pcs>1500)add('info','Cada bulto pesa más de 1,500 kg: confirma que no son pallets o piezas sueltas.','cargo.pieces');
  if(gw!==null&&gw>28500&&/20/.test(cg.equip||''))add('warn','El peso supera lo que carga normalmente un contenedor de 20\'.','cargo.gw');
  if(gw!==null&&gw>26500&&/40/.test(cg.equip||'')&&!/HQ|HC/i.test(cg.equip||''))add('info','Peso alto para un 40\' (límite habitual ≈ 26,500 kg de carga).','cargo.gw');
  /* RNC del consignatario contra la lista de clientes */
  const m=(clients||[]).find(c=>c&&c.name&&cn.name&&intNorm(c.name)===intNorm(cn.name));
  if(m&&m.rnc&&cn.rnc&&intCompact(m.rnc)!==intCompact(cn.rnc))add('warn',`El RNC (${cn.rnc}) no coincide con el de la lista de clientes (${m.rnc}).`,'cnee.rnc');
  if(m&&!m.rnc&&!cn.rnc)add('info','Este cliente no tiene RNC guardado: agrégalo y se llenará solo.','cnee.rnc');
  if(cn.rnc&&/[A-Za-zÁÉÍÓÚáéíóú]{3,}/.test(cn.rnc))add('warn',`El RNC / Tax ID del consignatario ("${cn.rnc}") parece un nombre, no un número.`,'cnee.rnc');
  if(sh.tax&&/[A-Za-zÁÉÍÓÚáéíóú]{4,}/.test(sh.tax))add('warn',`El Tax ID del embarcador ("${sh.tax}") parece texto, no un número.`,'shipper.tax');
  if(cn.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cn.email.trim()))add('warn','El correo del consignatario no parece válido.','cnee.email');
  if(sh.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sh.email.trim()))add('warn','El correo del embarcador no parece válido.','shipper.email');
  if(cn.phone&&String(cn.phone).replace(/\D/g,'').length<7)add('warn','El teléfono del consignatario es muy corto.','cnee.phone');
  if(S.ship&&sp.etd&&/^\d{4}-\d\d-\d\d$/.test(sp.etd)&&sp.etd<new Date().toISOString().slice(0,10))add('warn','El ETD requerido ya pasó.','ship.etd');
  if(sp.ready&&sp.etd&&sp.ready>sp.etd)add('warn','La carga está lista después del ETD requerido.','ship.ready');
  return A;
}

/* nombre de cliente conocido que aparece dentro del texto (el más largo) */
function intClientIn(text,names){
  const t=' '+intNorm(text)+' ';let best='';
  (names||[]).forEach(n=>{const k=intNorm(n);if(k.length>=4&&t.includes(' '+k+' ')&&k.length>intNorm(best).length)best=n});
  return best;
}
/* siguiente referencia interna con el formato de las existentes (DOW-000042) */
function intNextId(ids){
  let pre='DOW-',w=6;const nums=[];
  (ids||[]).forEach(id=>{const m=String(id).match(/^(.*?)(\d+)$/);if(m){nums.push(+m[2]);pre=m[1];w=m[2].length}});
  if(!nums.length)return '';
  /* un número muy alejado del resto (p. ej. un DOW-000500 mal escrito) no cuenta */
  nums.sort((a,b)=>a-b);
  while(nums.length>2&&nums[nums.length-1]>3*nums[nums.length-2]+10)nums.pop();
  return pre+String(nums[nums.length-1]+1).padStart(w,'0');
}
