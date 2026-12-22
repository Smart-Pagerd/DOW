/* ===== Operaciones y documentos ===== */
const OP_ESTADOS=['En coordinación','Por zarpar','En tránsito','Cerrado','Cancelado'];
const OP_CERRADOS=['Cerrado','Cancelado','Cerrada','Entregada','Entregado'];
const OP_DOC_TIPOS=['Cotización','Factura comercial','Packing List','BL naviera','House BL','Shipping Instruction','Confirmación de zarpe','Booking','Aviso de llegada','Certificado de origen','DUA / Aduana','Otro'];
const OP_MODALIDADES=['Importación marítima FCL','Importación marítima LCL','Exportación marítima FCL','Exportación marítima LCL','Importación aérea','Exportación aérea','Servicio aduanal'];
const OP_SINO=['Sí','No'];
/* columnas de la tabla, en el mismo orden del Control Mensual: [clave, título, tipo, opciones, ancho] */
const OP_COLS=[
  ['responsable','Responsable actual','text',null,120],['cliente','Cliente','text',null,175],['refProv','Referencia proveedor','text',null,140],
  ['apertura','Apertura (fecha y hora)','dt',null,180],['compromiso','Compromiso (automático)','auto',null,145],['estado','Etapa (automática)','est',null,140],
  ['meta','Meta de coordinación (automática)','auto',null,195],
  ['proximoPaso','Próximo paso','text',null,180],['confBooking','Confirmación Booking','dt',null,180],['etd','Salida confirmada (ETD)','date',null,170],
  ['zarpeReal','Zarpe real','date',null,150],['eta','Llegada estimada (ETA)','date',null,170],['entrega','Entrega al cliente','date',null,150],
  ['modalidad','Modalidad','sel',OP_MODALIDADES,230],['origen','Origen','text',null,150],['destino','Destino','text',null,150],
  ['shipsgo','Enlace ShipsGo','text',null,220],['bloqueo','Tipo de bloqueo','sel',['Sin bloqueo','Naviera','Proveedor','Cliente','Aduanas','Interno','Otro'],160],
  ['motivoBloqueo','Motivo del bloqueo','text',null,250],['referencia','BL / Guía','text',null,190],['contenedor','Contenedor','text',null,170],
  ['notas','Notas','text',null,300],['estadoCoord','Estado de coordinación','sel',['Salida por confirmar','Booking confirmado','Salida confirmada','Lista para embarque','Expediente cerrado'],210],
  ['cancelado','Cancelado','sel',OP_SINO,120],['cerradaEn','Fecha de cierre','date',null,150],['revisar','Revisar datos','text',null,140],['cotizActualizada','Cotización actualizada','sel',OP_SINO,170],
  ['cotizFecha','Fecha actualización cotización','date',null,210],['respAnterior','Responsable anterior','text',null,160]];
const OP_ID_W=130,OP_DOCS_W=56;
/* la tabla muestra solo estas columnas; todo lo demás está dentro de cada operación */
const OP_TABLE=['responsable','cliente','refProv','apertura','compromiso','estado','meta','proximoPaso','confBooking'];
const OP_SORTS=[['cerradaEn','Fecha de cierre'],['apertura','Fecha de apertura'],['createdAt','Orden en que se agregaron'],['etd','ETD (salida confirmada)'],['eta','ETA (llegada estimada)'],['zarpeReal','Zarpe real'],['compromiso','Compromiso'],['estado','Etapa'],['cliente','Cliente'],['responsable','Responsable'],['id','Referencia interna']];
const OP_SORT_DIR={apertura:-1,zarpeReal:-1,createdAt:1,etd:1,eta:1,compromiso:1,estado:1,cliente:1,responsable:1,id:1};
const OP_LS='dowie_ops',DOC_LS='dowie_docs',OP_SEEDED='dowie_seeded',OP_MAX=50*1024*1024;
let opTab='act';
let OPS=[],DOCS=[],opSort={k:'apertura',d:-1},opQ='',opEst='',opBound=false,opWarned=false,CUR_OP=null,opCur=null,opDocFilter='',impMode='file';

/*__OPS_PURE__*/
/* ---- importación desde Excel: reconocer columnas y valores ---- */
const OP_IMP_FIELDS=[['id','Referencia interna *']].concat(OP_COLS.map(c=>[c[0],c[1]]));
const OP_SYN=[
  ['id',/^(referencia interna|ref interna|id|id operacion|no operacion|n operacion|num operacion|numero operacion|numero de operacion|operacion|op|file|job|coordinacion|codigo|nro|no|numero|n)$/],
  ['refProv',/^(referencia proveedor|ref proveedor|referencia del proveedor|ref prov|referencia externa)$/],
  ['responsable',/^(responsable actual|responsable|coordinador|ejecutivo|asignado|encargado)$/],
  ['respAnterior',/^(responsable anterior)$/],
  ['entrega',/^(entrega al cliente|entrega|fecha de entrega)$/],
  ['cliente',/(cliente|consignatario|consignee|customer|importador|exportador|empresa|razon social)/],
  ['apertura',/^(apertura|fecha de apertura|apertura fecha y hora|fecha y hora de apertura)$/],
  ['compromiso',/^(compromiso|compromiso automatico|fecha compromiso)$/],
  ['estado',/^(etapa|etapa automatica|estatus|status|estado|situacion)$/],
  ['meta',/^(meta de coordinacion|meta)$/],
  ['proximoPaso',/^(proximo paso|siguiente paso|next step)$/],
  ['confBooking',/^(confirmacion booking|confirmacion de booking)$/],
  ['etd',/^(salida confirmada etd|salida confirmada|etd|zarpe estimado|fecha de salida|fecha de embarque)$/],
  ['zarpeReal',/^(zarpe real|zarpe|fecha de zarpe)$/],
  ['eta',/^(llegada estimada eta|llegada estimada|eta|arribo|fecha de llegada)$/],
  ['modalidad',/^(modalidad|servicio|tipo de servicio|tipo de operacion|tipo de carga|tipo)$/],
  ['origen',/(^origen|^pol$|puerto de carga|puerto origen|origin|port of loading|procedencia)/],
  ['destino',/(^destino|^pod$|puerto de descarga|puerto destino|destination|port of discharge)/],
  ['shipsgo',/shipsgo|rastreo|tracking/],
  ['bloqueo',/^(tipo de bloqueo|bloqueo)$/],
  ['motivoBloqueo',/^(motivo del bloqueo|motivo bloqueo)$/],
  ['referencia',/^(bl guia|bl|b l|guia|bl awb|awb|hbl|mbl|bl hbl|bl booking|conocimiento|bill of lading|referencia bl|referencia)$/],
  ['contenedor',/^(contenedor|container|contenedores)$/],
  ['notas',/(^nota|observacion|comentario|remark)/],
  ['estadoCoord',/^(estado de coordinacion|estado coordinacion)$/],
  ['cancelado',/^(cancelado|cancelada)$/],
  ['revisar',/^(revisar datos|revisar)$/],
  ['cotizActualizada',/^(cotizacion actualizada)$/],
  ['cotizFecha',/^(fecha actualizacion cotizacion|fecha de actualizacion de cotizacion)$/]];
const OP_DT=['apertura','compromiso','confBooking'],OP_DATE=['etd','zarpeReal','eta','entrega','cotizFecha'];
const opNorm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function opFieldOf(h){const n=opNorm(h);if(!n)return null;for(const[f,re] of OP_SYN)if(re.test(n))return f;return null}
const opP2=n=>String(n).padStart(2,'0');
const opIso=(y,m,d)=>(m>=1&&m<=12&&d>=1&&d<=31&&y>=1990&&y<=2100)?`${y}-${opP2(m)}-${opP2(d)}`:'';
const OP_MESES={ene:1,enero:1,jan:1,january:1,feb:2,febrero:2,february:2,mar:3,marzo:3,march:3,abr:4,abril:4,apr:4,april:4,may:5,mayo:5,jun:6,junio:6,june:6,jul:7,julio:7,july:7,ago:8,agosto:8,aug:8,august:8,sep:9,sept:9,septiembre:9,september:9,oct:10,octubre:10,october:10,nov:11,noviembre:11,november:11,dic:12,diciembre:12,dec:12,december:12};
/* devuelve {iso:'YYYY-MM-DD', time:'HH:MM'|''} */
function opDateParts(v){
  if(v==null||v==='')return null;
  if(v instanceof Date){if(isNaN(v))return null;const d=new Date(Math.round(v.getTime()/60000)*60000);return{iso:opIso(d.getFullYear(),d.getMonth()+1,d.getDate()),time:opP2(d.getHours())+':'+opP2(d.getMinutes())}}
  if(typeof v==='number'){if(v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+Math.round(v*864e5/60000)*60000);return{iso:opIso(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()),time:opP2(d.getUTCHours())+':'+opP2(d.getUTCMinutes())}}return null}
  const s=String(v).trim();let m,time='';
  const tm=s.match(/[T\s](\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|a\.?m\.?|p\.?m\.?)?\s*$/i);
  if(tm){let h=+tm[1];const ap=(tm[3]||'').toLowerCase();if(ap.startsWith('p')&&h<12)h+=12;if(ap.startsWith('a')&&h===12)h=0;time=opP2(h)+':'+tm[2]}
  if((m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))){const i=opIso(+m[1],+m[2],+m[3]);return i?{iso:i,time}:null}
  if((m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))){let a=+m[1],b=+m[2],y=+m[3];if(y<100)y+=2000;if(b>12&&a<=12)[a,b]=[b,a];const i=opIso(y,b,a);return i?{iso:i,time}:null}
  if((m=s.match(/^(\d{1,2})[\s\-\/]+(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\.?[\s\-\/,]+(?:de\s+)?(\d{2,4})/))){const mo=OP_MESES[opNorm(m[2])];if(mo){let y=+m[3];if(y<100)y+=2000;const i=opIso(y,mo,+m[1]);return i?{iso:i,time}:null}}
  return null;
}
const opParseDate=v=>{const p=opDateParts(v);return p?p.iso:''};
const opParseDT=v=>{const p=opDateParts(v);return p?p.iso+'T'+(p.time||'00:00'):''};
function opIdStr(v){if(v==null)return '';const s=String(v).trim();return /^\d+\.0+$/.test(s)?s.replace(/\.0+$/,''):s}
const opStr=v=>v==null?'':(v instanceof Date?opParseDate(v):String(v).replace(/\s+/g,' ').trim());
function opNormEtapa(v,def){
  const s=opStr(v);if(!s)return def||OP_ESTADOS[0];
  const n=opNorm(s);
  if(/cancel/.test(n))return 'Cancelado';
  if(/^cerrad|^closed|finaliz|^entreg/.test(n))return 'Cerrado';
  if(/^en transito|navegando|^transit|zarpo|embarcad/.test(n))return 'En tránsito';
  if(/por zarpar|zarpar|por embarcar/.test(n))return 'Por zarpar';
  if(/^en coordinacion|coordinacion|pendiente|^activ|abierta|^nueva/.test(n))return 'En coordinación';
  return s;
}
const opNormSiNo=v=>{const n=opNorm(v);return /^(si|s|yes|y|true|1)$/.test(n)?'Sí':/^(no|n|false|0)$/.test(n)?'No':opStr(v)};
/* hoja -> {headers,map,data}: busca la fila de títulos y relaciona las columnas */
function opImpPrep(sh){
  const rows=sh.rows||[];let best=-1,bs=0;
  for(let i=0;i<Math.min(rows.length,25);i++){
    const seen=new Set();(rows[i]||[]).forEach(c=>{const f=opFieldOf(c);if(f)seen.add(f)});
    if(seen.size>bs){bs=seen.size;best=i}
  }
  if(best<0)best=rows.findIndex(r=>(r||[]).some(c=>String(c==null?'':c).trim()!==''));
  if(best<0)return null;
  const headers=(rows[best]||[]).map(c=>String(c==null?'':c).trim()),map={};
  OP_IMP_FIELDS.forEach(([f])=>map[f]=-1);
  headers.forEach((h,ci)=>{const f=opFieldOf(h);if(f&&map[f]<0)map[f]=ci});
  if(map.id<0&&headers.length&&!opFieldOf(headers[0]))map.id=0;
  const data=rows.slice(best+1).filter(r=>(r||[]).some(c=>String(c==null?'':c).trim()!==''));
  return{name:sh.name,headers,map,data,score:bs,def:/cerrad|closed|hist|finaliz/i.test(sh.name)?'Cerrado':''};
}
/* aplica el mapa de columnas y devuelve las operaciones */
function opImpRows(sh,extraNotes){
  const used=new Set(Object.values(sh.map).filter(i=>i>=0)),out=[];let skipped=0;
  sh.data.forEach(r=>{
    const g=f=>sh.map[f]>=0?r[sh.map[f]]:'';
    const id=opIdStr(g('id'));
    if(!id){if(OP_COLS.some(([k])=>opStr(g(k))!==''))skipped++;return}
    const o={id};
    OP_COLS.forEach(([k])=>{
      const v=g(k);
      o[k]=OP_DT.includes(k)?opParseDT(v):OP_DATE.includes(k)?opParseDate(v):k==='estado'?opNormEtapa(v,sh.def):(k==='cancelado'||k==='cotizActualizada')?opNormSiNo(v):opStr(v);
    });
    if(extraNotes){
      const extra=[];
      sh.headers.forEach((h,ci)=>{if(!used.has(ci)&&h&&r[ci]!=null&&String(r[ci]).trim()!=='')extra.push(h+': '+opStr(r[ci]))});
      o.notas=[o.notas].concat(extra).filter(Boolean).join('\n');
    }
    out.push(o);
  });
  const by=new Map();
  out.forEach(o=>{const p=by.get(o.id);if(!p)by.set(o.id,o);else Object.keys(o).forEach(k=>{if(o[k]!=='')p[k]=o[k]})});
  return{rows:[...by.values()],skipped,dups:out.length-by.size};
}

/* ---- cálculo automático: compromiso (6 jornadas) y meta de coordinación ---- */
/* Reglas del Control Mensual: lunes a viernes, 08:30 a 17:30, meta de 54 horas laborables (6 jornadas), sin feriados */
const OP_WORK={start:8*60+30,end:17*60+30,days:6};
const OP_HOL=new Set(['2026-01-01','2026-01-05','2026-01-21','2026-01-26','2026-02-27','2026-04-03','2026-05-04','2026-06-04','2026-08-16','2026-09-24','2026-11-09','2026-12-25']);
const opDayKey=d=>`${d.getFullYear()}-${opP2(d.getMonth()+1)}-${opP2(d.getDate())}`;
const opIsWork=d=>d.getDay()!==0&&d.getDay()!==6&&!OP_HOL.has(opDayKey(d));
function opNextWork(d){const n=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1);while(!opIsWork(n))n.setDate(n.getDate()+1);return n}
const opDT2Parts=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);return m?{d:new Date(+m[1],+m[2]-1,+m[3]),min:(+(m[4]||0))*60+(+(m[5]||0))}:null};
function opCompromisoOf(apertura){
  const p=opDT2Parts(apertura);if(!p)return '';
  let day=p.d,t=p.min;const S=OP_WORK.start,E=OP_WORK.end;
  if(!opIsWork(day)||t>=E){day=opNextWork(day);t=S}else if(t<S)t=S;
  let rest=OP_WORK.days*(E-S);
  for(let guard=0;guard<400;guard++){
    const avail=E-t;
    if(rest<=avail){t+=rest;break}
    rest-=avail;day=opNextWork(day);t=S;
  }
  return `${opDayKey(day)}T${opP2(Math.floor(t/60))}:${opP2(t%60)}`;
}
const opDTnorm=s=>{const p=opDT2Parts(s);return p?`${opDayKey(p.d)}T${opP2(Math.floor(p.min/60))}:${opP2(p.min%60)}`:''};
function opMetaOf(o,now){
  if(o.cancelado==='Sí'||o.estado==='Cancelado')return 'Cancelado';
  const comp=opCompromisoOf(o.apertura);
  if(!comp)return 'Falta apertura';
  const bk=opDTnorm(o.confBooking);
  if(bk)return bk<=comp?'Confirmada en meta':'Confirmada fuera de meta';
  const n=now instanceof Date?now:new Date();
  return opDTnorm(`${opDayKey(n)}T${opP2(n.getHours())}:${opP2(n.getMinutes())}`)>comp?'Vencida':'En plazo';
}
/* recalcula los dos campos automáticos de una operación */
function opRecalc(o,now){o.compromiso=opCompromisoOf(o.apertura);o.meta=opMetaOf(o,now);return o}
const OP_AUTO=['compromiso','meta'];
const opDMY=s=>{const p=opDT2Parts(s);return p?`${opP2(p.d.getDate())}/${opP2(p.d.getMonth()+1)}/${p.d.getFullYear()}${/[T ]\d/.test(String(s))?' '+opP2(Math.floor(p.min/60))+':'+opP2(p.min%60):''}`:''};
const OP_META_CLS={'Confirmada en meta':'mt-ok','Confirmada fuera de meta':'mt-late','Vencida':'mt-bad','Cancelado':'mt-off','En plazo':'mt-wait','Falta apertura':'mt-off'};
/*__OPS_PURE_END__*/

/* ---- conversión fila <-> objeto ---- */
const opRow=o=>{const{id,createdAt,updatedAt,localOnly,...data}=o;return{id,data,created_at:createdAt||Date.now(),updated_at:updatedAt||Date.now()}};
const opFromRow=r=>Object.assign({},r.data||{},{id:r.id,createdAt:Number(r.created_at)||0,updatedAt:Number(r.updated_at)||0});
const docRow=d=>({id:d.id,operacion_id:d.opId,name:d.name,tipo:d.tipo,size:d.size,mime:d.mime||'',path:d.path,created_at:d.createdAt});
const docFromRow=r=>({id:r.id,opId:r.operacion_id,name:r.name,tipo:r.tipo,size:Number(r.size)||0,mime:r.mime||'',path:r.path,local:false,createdAt:Number(r.created_at)||0});
const opSafe=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.\-]+/g,'_').replace(/^_+|_+$/g,'')||'x';
const opById=id=>OPS.find(o=>String(o.id)===String(id));
const opSize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.round(n/1024)+' KB':n+' B';
const opDateTxt=ts=>{if(!ts)return '';const d=new Date(ts),p=n=>String(n).padStart(2,'0');return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`};
function opWarn(){if(opWarned)return;opWarned=true;toast('Guardado solo en este navegador: falta crear las tablas de operaciones en Supabase')}

/* tipo de documento a partir del nombre del archivo */
function opGuessTipo(name){
  const n=String(name);
  if(/shipping[\s_-]*instruction|^SI[\s_-]/i.test(n))return 'Shipping Instruction';
  if(/confirmaci[oó]n[\s_-]*(de[\s_-]*)?zarpe|zarpe/i.test(n))return 'Confirmación de zarpe';
  if(/house[\s_-]*bl|^BL[_-]DOP|\bHBL\b/i.test(n))return 'House BL';
  if(/cotizaci[oó]n|^CT[-_]|estimate|quot/i.test(n))return 'Cotización';
  if(/packing/i.test(n))return 'Packing List';
  if(/factura|invoice|commercial/i.test(n))return 'Factura comercial';
  if(/\bBL\b|bill[\s_-]*of[\s_-]*lading|\bMBL\b|conocimiento/i.test(n))return 'BL naviera';
  return 'Otro';
}

/* ---- almacenamiento local de archivos (IndexedDB) cuando no hay nube ---- */
const idbOpen=()=>new Promise((res,rej)=>{const r=indexedDB.open('dowie',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function idbRun(mode,fn){const db=await idbOpen();return new Promise((res,rej)=>{const t=db.transaction('files',mode),rq=fn(t.objectStore('files'));t.oncomplete=()=>res(rq&&rq.result);t.onerror=()=>rej(t.error)})}
const idbPut=(k,v)=>idbRun('readwrite',s=>s.put(v,k)),idbGet=k=>idbRun('readonly',s=>s.get(k)),idbDel=k=>idbRun('readwrite',s=>s.delete(k));

/* ---- Supabase Storage ---- */
const stPath=p=>p.split('/').map(encodeURIComponent).join('/');
async function stUpload(path,file){
  const r=await fetch(`${SB_URL}/storage/v1/object/documentos/${stPath(path)}`,{method:'POST',headers:Object.assign(SBH(),{'Content-Type':file.type||'application/octet-stream','x-upsert':'true'}),body:file});
  if(!r.ok)throw new Error('HTTP '+r.status);
}
async function stRemove(path){
  const r=await fetch(`${SB_URL}/storage/v1/object/documentos/${stPath(path)}`,{method:'DELETE',headers:SBH()});
  if(!r.ok)throw new Error('HTTP '+r.status);
}
async function docUrl(d,download){
  if(d.local){const f=await idbGet(d.id);return f?URL.createObjectURL(f):''}
  return `${SB_URL}/storage/v1/object/public/documentos/${stPath(d.path)}${download?'?download='+encodeURIComponent(d.name):''}`;
}
async function docOpen(d,download){
  const u=await docUrl(d,download);if(!u)return toast('No encontré el archivo en este navegador');
  const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';if(download&&d.local)a.download=d.name;
  document.body.appendChild(a);a.click();a.remove();
}

/* ---- carga y sincronización ---- */
async function opsLoad(){
  OPS=siLsGet(OP_LS);DOCS=siLsGet(DOC_LS);
  if(REMOTE){
    try{
      const[o,d]=await Promise.all([siFetch('operaciones','?select=*&order=updated_at.desc'),siFetch('documentos','?select=*&order=created_at.desc')]);
      const ro=o.map(opFromRow),rd=d.map(docFromRow);
      const pend=OPS.filter(x=>x.localOnly&&!ro.some(r=>String(r.id)===String(x.id)));
      OPS=ro.concat(pend);
      DOCS=rd.concat(DOCS.filter(x=>x.local));
      siLsSet(OP_LS,OPS);siLsSet(DOC_LS,DOCS);
      opsSync();
    }catch(e){toast('No se pudo conectar con la base de datos; se muestra la copia local')}
  }
}
async function opsSync(){
  /* lo guardado solo en este navegador se sube cuando la nube ya está lista */
  let changed=false;
  for(const o of OPS.filter(x=>x.localOnly)){try{await siUpsert('operaciones',opRow(o));o.localOnly=false;changed=true}catch(e){break}}
  for(const d of DOCS.filter(x=>x.local)){
    try{
      const f=await idbGet(d.id);if(!f)continue;
      d.path=`${opSafe(d.opId)}/${Date.now()}_${opSafe(d.name)}`;
      await stUpload(d.path,f);await siUpsert('documentos',docRow(d));
      d.local=false;await idbDel(d.id);changed=true;
    }catch(e){break}
  }
  if(changed){siLsSet(OP_LS,OPS);siLsSet(DOC_LS,DOCS);if(opBound)opsRender()}
}
const opTimers={};
function opQueue(o){
  o.updatedAt=Date.now();siLsSet(OP_LS,OPS);
  clearTimeout(opTimers[o.id]);
  opTimers[o.id]=setTimeout(async()=>{
    if(!REMOTE)return;
    try{await siUpsert('operaciones',opRow(o));o.localOnly=false}catch(e){o.localOnly=true;opWarn()}
    siLsSet(OP_LS,OPS);
  },500);
}


/* ---- lectura inteligente de documentos ---- */
const OP_READ_EXT=/\.(pdf|xlsx|xls|ods|csv)$/i,OP_READ_MAX=8*1024*1024;
let opDetState=[],opPending=null;
async function opAnalyze(file){
  if(!OP_READ_EXT.test(file.name)||file.size>OP_READ_MAX)return null;
  try{const A=intAnalyze(await siSheets(file),file.name);return A.text.trim()?A:null}catch(e){console.warn('No pude leer '+file.name,e);return null}
}
const opConfTxt=c=>c>=.7?'confianza alta':c>=.4?'confianza media':'confianza baja';
function opTipoOf(file,A){return A&&A.cls.tipo!=='Otro'&&A.cls.conf>=.3?A.cls.tipo:opGuessTipo(file.name)}
function opFactsHtml(F,tipo){
  const R=[];
  const add=(l,v)=>{if(v)R.push(`<tr><td>${l}</td><td>${v}</td></tr>`)};
  if(/BL/.test(tipo))add('BL / Guía',esc(F.bl));
  add('Booking',esc(F.booking));add('Cotización',esc(F.ct));add('Factura',esc(F.invoice));
  if(F.containers.length)add('Contenedores',F.containers.map(c=>c.ok?`${esc(c.no)} ✓`:`<span class="old" title="El dígito de control no coincide: puede haber un error de dedo">${esc(c.no)} ✗</span>`).join(', '));
  add('Buque / viaje',esc([F.vessel,F.voyage].filter(Boolean).join(' · ')));
  add('Ruta',esc([intPlace(F.pol),intPlace(F.pod)].filter(Boolean).join(' → ')));
  add('ETD',F.etd&&opDMY(F.etd));add('ETA',F.eta&&opDMY(F.eta));add('Zarpe (a bordo)',F.zarpe&&opDMY(F.zarpe));
  return R.join('');
}
function opDetShow(){
  const box=$('#opDet');if(!box)return;
  const L=opCur?opDetState.filter(x=>String(x.opId)===String(opCur.id)):[];
  box.innerHTML=L.map((it,n)=>{
    const P=intPatch(it.A.facts,it.tipo,opCur),F=it.A.facts;
    const other=intMatchOps(F,it.A.text,OPS.filter(o=>o.id!==opCur.id)).filter(m=>m.score>=9).slice(0,2);
    const bad=F.containers.filter(c=>!c.ok);
    const fv=(k,v)=>/^(etd|eta|zarpeReal)$/.test(k)?opDMY(v):v;
    const patchRows=P.map((p,i)=>`<tr><td>${esc(p.label)}</td><td>${p.old?`<span class="old">${esc(fv(p.k,p.old))}</span>`:''}<b>${esc(fv(p.k,p.val))}</b></td><td style="text-align:right"><button type="button" class="btn gh sm" data-det="${n}" data-p="${i}">${p.estado==='distinto'?'Reemplazar':p.estado==='agregar'?'Agregar':'Usar'}</button></td></tr>`).join('');
    return `<div class="det"><h4>Leí «${esc(it.name)}» → ${esc(it.tipo)}<span class="conf">${opConfTxt(it.A.cls.conf)}</span></h4>
      ${opFactsHtml(F,it.tipo)?`<table>${opFactsHtml(F,it.tipo)}</table>`:'<small class="muted">No encontré datos de operación en este archivo (números de BL, contenedor, buque…).</small>'}
      ${bad.length?`<p class="muted" style="margin:8px 0 0;color:#8a1c1c">El contenedor ${esc(bad.map(c=>c.no).join(', '))} no pasa la verificación del dígito de control: confirma que esté bien escrito.</p>`:''}
      ${other.length?`<p style="margin:8px 0 0;color:#8a1c1c">Ojo: estos datos también aparecen en ${other.map(m=>`<a data-open="${esc(m.op.id)}" style="cursor:pointer;text-decoration:underline">${esc(m.op.id)}</a> (${esc(m.why[0])})`).join(' y ')}. Puede ser un documento de otra operación.</p>`:''}
      ${P.length?`<p style="margin:10px 0 4px;font-weight:600">Puedo llenar estos campos de la operación:</p><table>${patchRows}</table><div class="act"><button type="button" class="btn sm" data-det="${n}" data-all="1">Llenar los campos vacíos</button><button type="button" class="btn gh sm" data-det="${n}" data-close="1">Cerrar</button></div>`:`<div class="act"><button type="button" class="btn gh sm" data-det="${n}" data-close="1">Cerrar</button></div>`}
    </div>`;
  }).join('');
}
function opDetApply(n,i,all){
  const it=opDetState.filter(x=>String(x.opId)===String(opCur.id))[n];if(!it)return;
  const P=intPatch(it.A.facts,it.tipo,opCur);
  (all?P.filter(p=>p.estado!=='distinto'):[P[i]]).forEach(p=>{if(p)opCur[p.k]=p.val});
  opRecalc(opCur);opCur.updatedAt=Date.now();opQueue(opCur);opDetail();toast('Datos aplicados a la operación');
}
function opNextRef(){return intNextId(OPS.map(o=>o.id))}
const opNamesKnown=()=>[...new Set(OPS.map(o=>o.cliente).concat((typeof SI_CLIENTS!=='undefined'?SI_CLIENTS:[]).map(c=>c.name)).filter(Boolean))];

/* zona "leer un documento": dice qué es, a qué operación pertenece y la adjunta */
async function opSmartRun(file){
  const out=$('#opSmartOut');if(!file)return;
  out.innerHTML=`<div class="mrow"><span>Leyendo «${esc(file.name)}»…</span></div>`;
  const A=await opAnalyze(file);
  if(!A){out.innerHTML=`<div class="mrow"><span>No pude leer el texto de «${esc(file.name)}» (¿es un escaneo o una imagen?). Ábrela desde la operación y súbela ahí.</span></div>`;return}
  opSmart={file,A,tipo:opTipoOf(file,A)};
  const M=intMatchOps(A.facts,A.text,OPS).slice(0,3),F=A.facts;
  const key=[F.bl&&'BL '+F.bl,F.booking&&'Booking '+F.booking,F.ct,F.containers[0]&&F.containers[0].no].filter(Boolean).join(' · ');
  out.innerHTML=`<div class="mrow"><span><b>${esc(opSmart.tipo)}</b><span class="conf">${opConfTxt(A.cls.conf)}</span><small>${esc(file.name)}${key?' · '+esc(key):''}</small></span></div>`+
  (M.length?M.map((m,i)=>`<div class="mrow"><span><b>${esc(m.op.id)}</b> · ${esc(m.op.cliente||'sin cliente')}<small>Coincide por: ${esc(m.why.join(', '))}</small></span><span><button type="button" class="btn sm" data-smart="attach" data-i="${i}">Adjuntar a esta operación</button> <button type="button" class="btn gh sm" data-open="${esc(m.op.id)}">Abrir</button></span></div>`).join('')
  :`<div class="mrow"><span>No encontré una operación con estos datos.<small>Puedes crear una nueva con lo que leí del documento.</small></span><button type="button" class="btn sm" data-smart="new">Crear operación con estos datos</button></div>`);
  opSmart.M=M;
}
let opSmart=null;
async function opSmartAttach(op){
  const s=opSmart;if(!s)return;
  const d=await docAdd(op.id,s.file,s.tipo);
  if(d){opDetState.push({opId:op.id,name:s.file.name,A:s.A,tipo:s.tipo});toast(`Adjuntado a ${op.id}`);opSmart=null;$('#opSmartOut').innerHTML='';go('op',op.id)}
}
function opSmartNew(){
  const s=opSmart;if(!s)return;
  opPending=s;const F=s.A.facts;
  $('#opNewPanel').classList.add('on');
  $('#opNewId').value=opNextRef();
  $('#opNewCliente').value=intClientIn(s.A.text,opNamesKnown());
  $('#opNewRefProv').value=F.ct||F.booking||'';
  $('#opNewPanel').scrollIntoView({behavior:'smooth',block:'center'});
  toast('Revisa los datos y crea la operación: el documento se adjuntará solo');
}

/* ---- documentos ---- */
async function docAdd(opId,file,tipo){
  if(file.size>OP_MAX){toast(`"${file.name}" supera los 50 MB`);return null}
  const id='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const d={id,opId:String(opId),name:file.name,tipo:tipo||opGuessTipo(file.name),size:file.size,mime:file.type||'',path:'',local:false,createdAt:Date.now()};
  let ok=false;
  if(REMOTE){
    try{d.path=`${opSafe(opId)}/${Date.now()}_${opSafe(file.name)}`;await stUpload(d.path,file);await siUpsert('documentos',docRow(d));ok=true}
    catch(e){ok=false;d.path=''}
  }
  if(!ok){d.local=true;await idbPut(id,file);if(REMOTE)opWarn()}
  DOCS.unshift(d);siLsSet(DOC_LS,DOCS);
  const o=opById(opId);if(o){o.updatedAt=Date.now();siLsSet(OP_LS,OPS)}
  return d;
}
async function docRemove(d){
  try{
    if(d.local)await idbDel(d.id);
    else if(REMOTE){await siDelete('documentos',d.id);try{await stRemove(d.path)}catch(e){}}
    DOCS=DOCS.filter(x=>x.id!==d.id);siLsSet(DOC_LS,DOCS);return true;
  }catch(e){toast('No se pudo eliminar el documento');return false}
}
/* los documentos que se descargan desde "Crear documento" se guardan solos en la operación activa */
async function opsAutoAttach(blob,name){
  if(!CUR_OP||!opById(CUR_OP))return;
  const f=new File([blob],name,{type:blob.type||''});
  const d=await docAdd(CUR_OP,f,opGuessTipo(name));
  if(d)toast(`Guardado también en la operación ${CUR_OP}`);
}
function opsClearCtx(){CUR_OP=null;opsCtx()}
function opsCtx(){
  document.querySelectorAll('.opchip').forEach(el=>{
    el.innerHTML=CUR_OP?`<span class="chip">Operación <b>${esc(CUR_OP)}</b><button type="button" data-clearop title="Quitar">×</button></span>`:'';
  });
  const b=$('#hubOp');
  if(b){
    b.style.display=CUR_OP?'flex':'none';
    b.innerHTML=CUR_OP?`<span>Los documentos que descargues se guardarán en la operación <b>${esc(CUR_OP)}</b>.</span><button type="button" class="btn gh sm" data-clearop>Quitar</button>`:'';
  }
}

/* ---- tabla de operaciones ---- */
const opClients=()=>(typeof siClients!=='undefined'?siClients:[]).map(c=>`<option value="${esc(c.name)}">`).join('');
const opEstIdx=v=>{const i=OP_ESTADOS.indexOf(v);return i<0?0:i};
function opSelOpts(opts,v){
  const list=v&&!opts.includes(v)?opts.concat([v]):opts;
  return '<option value=""></option>'+list.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
}
function opCell(o,c){
  const[k,,t,opts]=c,v=o[k]==null?'':o[k];
  if(t==='sel')return `<select data-k="${k}">${opSelOpts(opts,v)}</select>`;
  if(t==='est'){const l=OP_ESTADOS.includes(v)?OP_ESTADOS:OP_ESTADOS.concat(v?[v]:[]);return `<select class="est e${opEstIdx(v)}" data-k="${k}">${l.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`}
  if(t==='auto')return opAutoCell(o,k);
  if(t==='date')return `<input type="date" data-k="${k}" value="${esc(v)}">`;
  if(t==='dt')return `<input type="datetime-local" data-k="${k}" value="${esc(v)}">`;
  return `<input data-k="${k}" value="${esc(v)}" title="${esc(v)}"${k==='cliente'?' list="opClientList"':k==='responsable'||k==='respAnterior'?' list="opRespList"':''}>`;
}
function opAutoCell(o,k){
  if(k==='meta')return `<div class="auto"><span class="mchip ${OP_META_CLS[o.meta]||'mt-off'}" data-auto="meta" title="Se calcula solo: 6 jornadas desde la apertura">${esc(o.meta||'')}</span></div>`;
  return `<div class="auto" data-auto="${k}" title="Se calcula solo: 6 jornadas laborables desde la apertura">${esc(opDMY(o[k]))}</div>`;
}
function opRefreshAuto(root,o){
  opRecalc(o);
  const c=root.querySelector('[data-auto=compromiso]');if(c)c.textContent=opDMY(o.compromiso);
  const m=root.querySelector('[data-auto=meta]');if(m){m.textContent=o.meta;m.className='mchip '+(OP_META_CLS[o.meta]||'mt-off')}
}
const opIsClosed=o=>OP_CERRADOS.includes(o.estado)||o.cancelado==='Sí';
/* al cerrar se anota la fecha; al reabrir se borra */
function opStamp(o){if(opIsClosed(o)){if(!o.cerradaEn)o.cerradaEn=opDayKey(new Date())}else delete o.cerradaEn}
function opSetTab(t){opTab=t==='cer'?'cer':'act';opSort=opTab==='cer'?{k:'cerradaEn',d:-1}:{k:'apertura',d:-1};opEst='';const e=$('#opsEstado');if(e)e.value='';opsRender()}
const opDocCount=id=>DOCS.filter(d=>String(d.opId)===String(id)).length;
function opRows(){
  const q=opQ.trim().toLowerCase();
  const rows=OPS.filter(o=>{
    if(opIsClosed(o)!==(opTab==='cer'))return false;
    if(opEst&&o.estado!==opEst)return false;
    if(!q)return true;
    const hay=[o.id].concat(OP_COLS.map(c=>o[c[0]])).join(' ').toLowerCase();
    return hay.includes(q)||DOCS.some(d=>String(d.opId)===String(o.id)&&d.name.toLowerCase().includes(q));
  });
  const k=opSort.k,dir=opSort.d;
  const val=o=>k==='docs'?opDocCount(o.id):(o[k]==null?'':o[k]);
  rows.sort((a,b)=>{
    const va=val(a),vb=val(b),ea=va===''||va==null,eb=vb===''||vb==null;
    if(ea&&eb)return 0;if(ea)return 1;if(eb)return -1;   /* los vacíos siempre quedan al final */
    const c=(typeof va==='number'&&typeof vb==='number')?va-vb:String(va).localeCompare(String(vb),'es',{numeric:true});
    return c*dir;
  });
  return rows;
}
function opSortUi(){
  const s=$('#opsSort');if(s)s.value=OP_SORTS.some(x=>x[0]===opSort.k)?opSort.k:'';
  const d=$('#opsDir');if(d)d.textContent=opSort.d>0?'↑ Ascendente':'↓ Descendente';
}
function opsRender(){
  OPS.forEach(o=>opRecalc(o));
  const TC=(opTab==='cer'?OP_TABLE.flatMap(k=>k==='estado'?[k,'cerradaEn']:[k]):OP_TABLE).map(k=>OP_COLS.find(c=>c[0]===k));
  const nCer=OPS.filter(opIsClosed).length;
  document.querySelectorAll('#opsTabs [data-tab]').forEach(b=>{b.classList.toggle('on',b.dataset.tab===opTab);const n=b.querySelector('.cnt');if(n)n.textContent=b.dataset.tab==='cer'?nCer:OPS.length-nCer});
  const dl=$('#opClientList');if(dl)dl.innerHTML=opClients();
  const rl=$('#opRespList');if(rl)rl.innerHTML=[...new Set(OPS.flatMap(o=>[o.responsable,o.respAnterior]).filter(Boolean))].sort().map(n=>`<option value="${esc(n)}">`).join('');
  const rows=opRows(),arrow=k=>opSort.k===k?(opSort.d>0?' ▲':' ▼'):'';
  const W=[OP_ID_W].concat(TC.map(c=>c[4]||150)).concat([OP_DOCS_W]);
  $('#opsCols').innerHTML=W.map(w=>`<col style="width:${w}px">`).join('');
  document.querySelector('table.ops').style.width=W.reduce((a,b)=>a+b,0)+'px';
  $('#opsHead').innerHTML=`<tr><th data-sort="id">Referencia interna${arrow('id')}</th>${TC.map(c=>`<th data-sort="${c[0]}">${c[1]}${arrow(c[0])}</th>`).join('')}<th data-sort="docs" class="n">Docs${arrow('docs')}</th></tr>`;
  $('#opsBody').innerHTML=rows.length?rows.map(o=>`<tr data-id="${esc(o.id)}"><td class="id"><a data-open="${esc(o.id)}" title="${esc(o.id)}">${esc(o.id)}</a>${REMOTE&&o.localOnly?'<span class="loc" title="Solo en este navegador">●</span>':''}</td>${TC.map(c=>`<td>${opCell(o,c)}</td>`).join('')}<td class="n"><a data-open="${esc(o.id)}" class="dc">${opDocCount(o.id)}</a></td></tr>`).join(''):
    `<tr><td colspan="${TC.length+2}" class="empty">${OPS.length?'Ninguna operación coincide con la búsqueda.':'Aún no hay operaciones. Crea la primera con «Nueva operación» o impórtalas desde Excel.'}</td></tr>`;
  opSortUi();opSeedBar();
}
function opsBind(){
  if(opBound)return;opBound=true;
  $('#opsSearch').addEventListener('input',e=>{opQ=e.target.value;opsRender()});
  const sd=$('#opSmartDrop'),sf=$('#opSmartFile');
  sd.addEventListener('click',()=>sf.click());
  ['dragover','dragenter'].forEach(ev=>sd.addEventListener(ev,e=>{e.preventDefault();sd.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>sd.addEventListener(ev,e=>{e.preventDefault();sd.classList.remove('over')}));
  sd.addEventListener('drop',e=>opSmartRun(e.dataTransfer.files[0]));
  sf.addEventListener('change',()=>{opSmartRun(sf.files[0]);sf.value=''});
  $('#opSmartOut').addEventListener('click',e=>{
    const b=e.target.closest('[data-smart]'),a=e.target.closest('[data-open]');
    if(a&&!b){go('op',a.dataset.open);return}
    if(!b||!opSmart)return;
    if(b.dataset.smart==='attach'){const m=opSmart.M[+b.dataset.i];if(m)opSmartAttach(m.op)}else opSmartNew();
  });
  $('#opsEstado').innerHTML='<option value="">Todas las etapas</option>'+OP_ESTADOS.map(e=>`<option>${e}</option>`).join('');
  $('#opsTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)opSetTab(b.dataset.tab)});
  $('#opsEstado').addEventListener('change',e=>{opEst=e.target.value;opsRender()});
  $('#opsSort').innerHTML='<option value="" disabled>Columna…</option>'+OP_SORTS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
  $('#opsSort').addEventListener('change',e=>{const k=e.target.value;opSort={k,d:OP_SORT_DIR[k]||1};opsRender()});
  $('#opsDir').addEventListener('click',()=>{opSort={k:opSort.k,d:-opSort.d};opsRender()});
  $('#opsHead').addEventListener('click',e=>{
    const th=e.target.closest('[data-sort]');if(!th)return;
    const k=th.dataset.sort;opSort=opSort.k===k?{k,d:-opSort.d}:{k,d:1};opsRender();
  });
  $('#opsBody').addEventListener('click',e=>{const a=e.target.closest('[data-open]');if(a){e.preventDefault();go('op',a.dataset.open)}});
  const upd=e=>{
    const k=e.target.dataset.k;if(!k)return;
    const tr=e.target.closest('tr'),o=opById(tr.dataset.id);if(!o)return;
    o[k]=e.target.value;
    if(k==='estado')e.target.className='est e'+opEstIdx(e.target.value);
    if(['apertura','confBooking','estado','cancelado'].includes(k))opRefreshAuto(tr,o);
    const was=opIsClosed(o);
    if(k==='estado'||k==='cancelado')opStamp(o);
    opQueue(o);
    if((k==='estado'||k==='cancelado')&&e.type==='change'&&opIsClosed(o)!==(opTab==='cer')){toast(opIsClosed(o)?`Operación ${o.id} cerrada: pasó a «Cerradas»`:`Operación ${o.id} reabierta: volvió a «Activas»`);opsRender()}
  };
  $('#opsBody').addEventListener('input',upd);$('#opsBody').addEventListener('change',upd);
  $('#opsNew').addEventListener('click',()=>{const p=$('#opNewPanel');p.classList.toggle('on');if(p.classList.contains('on')){if(!$('#opNewId').value)$('#opNewId').value=opNextRef();$('#opNewId').focus()}});
  $('#opNewCancel').addEventListener('click',()=>{opPending=null;$('#opNewPanel').classList.remove('on')});
  $('#opNewGo').addEventListener('click',opCreate);
  $('#opNewId').addEventListener('keydown',e=>{if(e.key==='Enter')opCreate()});
  $('#opNewModalidad').innerHTML='<option value=""></option>'+OP_MODALIDADES.map(m=>`<option>${m}</option>`).join('');
  opImportBind();
  $('#opsSeedGo').addEventListener('click',opSeedOpen);
}
const opNowDT=()=>{const d=new Date();return `${d.getFullYear()}-${opP2(d.getMonth()+1)}-${opP2(d.getDate())}T${opP2(d.getHours())}:${opP2(d.getMinutes())}`};
async function opCreate(){
  const id=$('#opNewId').value.trim();
  if(!id)return toast('Escribe la referencia interna de la operación');
  if(opById(id))return toast(`Ya existe la operación ${id}`);
  const o={id,estado:OP_ESTADOS[0],apertura:opNowDT(),cliente:$('#opNewCliente').value.trim(),refProv:$('#opNewRefProv').value.trim(),modalidad:$('#opNewModalidad').value,createdAt:Date.now(),updatedAt:Date.now()};
  OP_COLS.forEach(([k])=>{if(o[k]===undefined)o[k]=''});
  OPS.unshift(o);siLsSet(OP_LS,OPS);
  if(REMOTE){try{await siUpsert('operaciones',opRow(o))}catch(e){o.localOnly=true;siLsSet(OP_LS,OPS);opWarn()}}
  ['opNewId','opNewCliente','opNewRefProv'].forEach(i=>$('#'+i).value='');$('#opNewPanel').classList.remove('on');
  toast(`Operación ${id} creada`);
  if(opPending){const p=opPending;opPending=null;const d=await docAdd(id,p.file,p.tipo);if(d)opDetState.push({opId:id,name:p.file.name,A:p.A,tipo:p.tipo});opSmart=null;$('#opSmartOut').innerHTML=''}
  go('op',id);
}
async function opsOpen(){
  opsBind();opsRender();
  await opsLoad();
  if(!OPS.length&&typeof OP_SEED!=='undefined'&&!localStorage.getItem(OP_SEEDED)){await opSeedRun('add',true)}
  opsRender();
}

/* ---- cargar las operaciones del Control Mensual (datos incluidos) ---- */
function opSeedBar(){
  const bar=$('#opsSeedBar');if(!bar)return;
  const ok=typeof OP_SEED!=='undefined'&&!localStorage.getItem(OP_SEEDED);
  bar.style.display=ok?'flex':'none';
  if(ok)$('#opsSeedTxt').innerHTML=`Hay <b>${OP_SEED.ops.length} operaciones</b> del Control Mensual listas para cargar en la tabla.`;
}
function opSeedOpen(){
  impMode='seed';
  $('#impTitle').textContent='Cargar operaciones del Control Mensual';
  $('#impBody').innerHTML=`<p class="muted" style="margin:0 0 14px">Se cargarán las <b>${OP_SEED.ops.length} operaciones</b> de <b>${esc(OP_SEED.source)}</b> con toda su información (cliente, referencias, fechas, etapa, modalidad, ruta, bloqueos, notas, cotización…).</p>
    <div class="imp-dup"><b>¿Cómo quieres cargarlas?</b>
      <label><input type="radio" name="seedMode" value="replace" checked> Que la tabla quede igual al Excel: quita las operaciones que no estén en el Excel (las que tienen documentos subidos se conservan)</label>
      <label><input type="radio" name="seedMode" value="add"> Solo agregar o actualizar estas operaciones, sin quitar nada</label></div>`;
  $('#impSummary').textContent=`${OP_SEED.ops.length} operaciones`;
  $('#impGo').disabled=false;$('#impGo').textContent='Cargar operaciones';
  $('#impModal').classList.add('on');
}
async function opSeedRun(mode,silent){
  const now=Date.now(),ids=new Set(OP_SEED.ops.map(o=>String(o.id)));
  let removed=0;
  if(mode==='replace'){
    const keep=OPS.filter(o=>ids.has(String(o.id))||DOCS.some(d=>String(d.opId)===String(o.id)));
    const gone=OPS.filter(o=>!keep.includes(o));
    if(REMOTE)for(const o of gone){try{await siDelete('operaciones',o.id)}catch(e){}}
    OPS=keep;removed=gone.length;
  }
  const touched=[];
  OP_SEED.ops.forEach((s,i)=>{
    const ex=opById(s.id);
    if(ex){Object.assign(ex,s,{updatedAt:now+i});touched.push(ex)}
    else{const n=Object.assign({createdAt:now+i,updatedAt:now+i},s);OPS.push(n);touched.push(n)}
  });
  siLsSet(OP_LS,OPS);
  if(REMOTE){try{await opBulk(touched);touched.forEach(o=>o.localOnly=false)}catch(e){touched.forEach(o=>o.localOnly=true);opWarn()}siLsSet(OP_LS,OPS)}
  try{localStorage.setItem(OP_SEEDED,OP_SEED.source)}catch(e){}
  $('#impModal').classList.remove('on');
  opSort={k:'createdAt',d:1};opsRender();
  toast(`${OP_SEED.ops.length} operaciones cargadas${removed?` (${removed} quitadas que no estaban en el Excel)`:''}`);
}

/* ---- importar operaciones desde Excel ---- */
let IMP=null;
const opDense=g=>{const out=[];for(let r=0;r<g.length;r++)out[r]=g[r]?Array.from(g[r],v=>v==null?'':v):[];return out};
async function opReadSheets(file){
  const buf=await file.arrayBuffer();
  if(/\.ods$/i.test(file.name)){
    await need('jszip');const z=await JSZip.loadAsync(buf);
    return siOdsParse(await z.file('content.xml').async('string')).map(s=>({name:s.name,rows:opDense(s.grid)}));
  }
  await need('xlsx');
  const wb=XLSX.read(buf,{type:'array',cellDates:true});
  return wb.SheetNames.map(n=>({name:n,rows:XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''})}));
}
async function opImportOpen(file){
  try{
    toast('Leyendo el archivo…');
    const sheets=(await opReadSheets(file)).map(opImpPrep).filter(s=>s&&s.data.length&&s.map.id>=0&&s.score>=3);
    if(!sheets.length)return toast('No encontré operaciones en ese archivo');
    /* por defecto solo la hoja que más se parece al registro (las demás suelen ser vistas repetidas) */
    let best=0;sheets.forEach((s,i)=>{if(s.score>sheets[best].score||(s.score===sheets[best].score&&s.data.length>sheets[best].data.length))best=i});
    sheets.forEach((s,i)=>s.on=i===best);
    IMP={file:file.name,sheets,cur:best,extra:false};
    impMode='file';
    $('#impTitle').textContent='Importar operaciones desde Excel';$('#impGo').textContent='Importar';
    $('#impModal').classList.add('on');opImpRender();
  }catch(e){console.error(e);toast(e.message||'No pude leer el archivo')}
}
function opImpAll(){
  const all=[];let skipped=0;
  IMP.sheets.filter(s=>s.on).forEach(s=>{const r=opImpRows(s,IMP.extra);r.rows.forEach(o=>{const p=all.find(x=>x.id===o.id);if(p){Object.keys(o).forEach(k=>{if(o[k]!=='')p[k]=o[k]})}else all.push(o)});skipped+=r.skipped});
  return{all,skipped};
}
function opImpRender(){
  const s=IMP.sheets[IMP.cur],{all,skipped}=opImpAll(),nuevas=all.filter(o=>!opById(o.id)).length;
  const cerr=all.filter(o=>OP_CERRADOS.includes(o.estado)).length;
  const sheetsUi=IMP.sheets.length>1?`<div class="imp-sheets"><b>Hojas a importar</b>${IMP.sheets.map((x,i)=>`<label><input type="checkbox" data-sheet="${i}"${x.on?' checked':''}> ${esc(x.name)} <span class="muted">(${x.data.length} filas)</span></label>`).join('')}<small class="muted">Marca solo las hojas que tengan operaciones distintas; las vistas que repiten otra hoja no hacen falta.</small></div>
    <div class="imp-sheet"><label>Relacionar las columnas de la hoja</label><select id="impSheet">${IMP.sheets.map((x,i)=>`<option value="${i}"${i===IMP.cur?' selected':''}>${esc(x.name)}</option>`).join('')}</select></div>`:'';
  const prev=opImpRows(s,IMP.extra).rows.slice(0,5);
  const unused=s.headers.filter((h,i)=>h&&!Object.values(s.map).includes(i));
  $('#impBody').innerHTML=`<p class="muted" style="margin:0 0 14px">Archivo: <b>${esc(IMP.file)}</b>. Revisa cómo se relacionaron las columnas y corrige lo que haga falta.</p>
    ${sheetsUi}
    <div class="imp-map">${OP_IMP_FIELDS.map(([f,l])=>`<div><label>${l}</label><select data-f="${f}"><option value="-1">— no importar —</option>${s.headers.map((h,i)=>h?`<option value="${i}"${s.map[f]===i?' selected':''}>${esc(h)}</option>`:'').join('')}</select></div>`).join('')}</div>
    ${unused.length?`<p class="muted" style="margin:12px 0 0">Columnas sin relacionar: ${esc(unused.join(', '))}. <label class="inl"><input type="checkbox" id="impExtra"${IMP.extra?' checked':''}> Guardarlas dentro de Notas</label></p>`:''}
    <p class="muted" style="margin:14px 0 6px">Vista previa (primeras ${prev.length} filas de esta hoja)</p>
    <div class="imp-prev"><table><thead><tr><th>Ref. interna</th><th>Cliente</th><th>Ref. proveedor</th><th>Etapa</th><th>Modalidad</th><th>Origen</th><th>Destino</th><th>ETD</th><th>ETA</th></tr></thead><tbody>${prev.map(o=>`<tr><td>${esc(o.id)}</td><td>${esc(o.cliente)}</td><td>${esc(o.refProv)}</td><td>${esc(o.estado)}</td><td>${esc(o.modalidad)}</td><td>${esc(o.origen)}</td><td>${esc(o.destino)}</td><td>${esc(o.etd)}</td><td>${esc(o.eta)}</td></tr>`).join('')||'<tr><td colspan="9" class="empty">Elige la columna de la referencia interna para ver las operaciones</td></tr>'}</tbody></table></div>
    <div class="imp-dup"><b>Si una operación ya existe en la tabla:</b>
      <label><input type="radio" name="impDup" value="update" checked> Actualizarla con los datos del archivo (no borra lo que el archivo deja vacío)</label>
      <label><input type="radio" name="impDup" value="skip"> Dejarla como está</label></div>`;
  $('#impSummary').textContent=`${all.length} operaciones · ${nuevas} nuevas · ${all.length-nuevas} ya existen · ${cerr} cerradas/canceladas${skipped?` · ${skipped} filas sin referencia (se omiten)`:''}`;
  $('#impGo').disabled=!all.length;
}
async function opBulk(list){
  for(let i=0;i<list.length;i+=200){
    const r=await fetch(siU('operaciones')+'?on_conflict=id',{method:'POST',headers:Object.assign(SBH(),{Prefer:'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify(list.slice(i,i+200).map(opRow))});
    if(!r.ok)throw new Error('HTTP '+r.status);
  }
}
async function opImportRun(){
  const mode=(document.querySelector('input[name=impDup]:checked')||{}).value||'update',{all}=opImpAll(),now=Date.now(),touched=[];
  let nNew=0,nUpd=0,nSkip=0;
  all.forEach((o,i)=>{
    const ex=opById(o.id);
    if(ex){
      if(mode==='skip'){nSkip++;return}
      Object.keys(o).forEach(k=>{
        if(k==='id'||o[k]==='')return;
        if(k==='notas'){if(!ex.notas)ex.notas=o.notas;else if(!ex.notas.includes(o.notas))ex.notas+='\n'+o.notas}
        else ex[k]=o[k];
      });
      ex.updatedAt=now+i;touched.push(ex);nUpd++;
    }else{
      const n=Object.assign({createdAt:now+i,updatedAt:now+i},o);OPS.push(n);touched.push(n);nNew++;
    }
  });
  siLsSet(OP_LS,OPS);
  $('#impModal').classList.remove('on');
  if(REMOTE&&touched.length){
    try{await opBulk(touched);touched.forEach(o=>o.localOnly=false)}catch(e){touched.forEach(o=>o.localOnly=true);opWarn()}
    siLsSet(OP_LS,OPS);
  }
  opSort={k:'createdAt',d:1};opsRender();
  toast(`Importación lista: ${nNew} nuevas, ${nUpd} actualizadas${nSkip?`, ${nSkip} omitidas`:''}`);
}
function opImportBind(){
  $('#opsImport').addEventListener('click',()=>$('#opImpFile').click());
  $('#opImpFile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)opImportOpen(f)});
  $('#impClose').addEventListener('click',()=>$('#impModal').classList.remove('on'));
  $('#impCancel').addEventListener('click',()=>$('#impModal').classList.remove('on'));
  $('#impGo').addEventListener('click',()=>{
    if(impMode==='seed')return opSeedRun((document.querySelector('input[name=seedMode]:checked')||{}).value||'replace');
    opImportRun();
  });
  $('#impBody').addEventListener('change',e=>{
    if(impMode!=='file'||!IMP)return;
    if(e.target.id==='impSheet'){IMP.cur=+e.target.value;opImpRender();return}
    if(e.target.id==='impExtra'){IMP.extra=e.target.checked;opImpRender();return}
    if(e.target.dataset.sheet!==undefined){IMP.sheets[+e.target.dataset.sheet].on=e.target.checked;opImpRender();return}
    const f=e.target.dataset.f;if(f){IMP.sheets[IMP.cur].map[f]=+e.target.value;opImpRender()}
  });
}

/* ---- detalle de una operación ---- */
const OP_GROUPS=[
  ['Identificación',['cliente','refProv','responsable','respAnterior','modalidad']],
  ['Seguimiento',['estado','cerradaEn','meta','estadoCoord','proximoPaso','bloqueo','motivoBloqueo','cancelado','revisar']],
  ['Fechas',['apertura','compromiso','confBooking','etd','zarpeReal','eta','entrega']],
  ['Ruta y carga',['origen','destino','shipsgo','referencia','contenedor']],
  ['Cotización',['cotizActualizada','cotizFecha']]];
const OP_ICON={pdf:'#c2410c',xls:'#15803d',xlsx:'#15803d',ods:'#15803d',csv:'#15803d',doc:'#1d4ed8',docx:'#1d4ed8',png:'#7c3aed',jpg:'#7c3aed',jpeg:'#7c3aed'};
function opFieldHtml(o,key){
  const c=OP_COLS.find(x=>x[0]===key),[k,l,t,opts]=c,v=o[k]==null?'':o[k];
  let inp;
  if(t==='auto'){const txt=k==='meta'?v:opDMY(v);return `<div><label>${l}</label><input disabled data-auto-f="${k}" value="${esc(txt)}" title="Se calcula solo, no se puede escribir"></div>`}
  if(t==='sel')inp=`<select data-f="${k}">${opSelOpts(opts,v)}</select>`;
  else if(t==='est')inp=`<select data-f="${k}">${(OP_ESTADOS.includes(v)||!v?OP_ESTADOS:OP_ESTADOS.concat([v])).map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`;
  else if(t==='date')inp=`<input type="date" data-f="${k}" value="${esc(v)}">`;
  else if(t==='dt')inp=`<input type="datetime-local" data-f="${k}" value="${esc(v)}">`;
  else inp=`<input data-f="${k}" value="${esc(v)}"${k==='cliente'?' list="opClientList2"':''}>`;
  return `<div><label>${l}</label>${inp}</div>`;
}
function opCloseBtn(){
  const b=$('#opCloseBtn');if(!b||!opCur)return;const c=opIsClosed(opCur);
  b.textContent=c?'Reabrir operación':'Cerrar operación';b.className='btn '+(c?'gh':'or');
}
function opToggleClose(){
  const o=opCur;if(!o)return;
  if(opIsClosed(o)){o.estado='En coordinación';if(o.cancelado==='Sí')o.cancelado='No';}
  else{if(!confirm(`¿Cerrar la operación ${o.id}? Pasará a «Cerradas» y dejará de aparecer en Activas, Inicio y el calendario. Podrás reabrirla cuando quieras.`))return;o.estado='Cerrado'}
  opStamp(o);opRecalc(o);opQueue(o);
  toast(opIsClosed(o)?`Operación ${o.id} cerrada`:`Operación ${o.id} reabierta`);
  opTab=opIsClosed(o)?'cer':'act';
  opDetail();
}
function opDetail(){
  const o=opCur;if(!o)return;
  opRecalc(o);
  $('#opTitle').textContent='Operación '+o.id;
  $('#opCrumb').textContent='Operación '+o.id;
  const st=$('#opStatus');st.textContent=o.estado||OP_ESTADOS[0];st.className='badge e'+opEstIdx(o.estado);
  opCloseBtn();
  $('#opRename').value=o.id;
  $('#opFields').innerHTML=OP_GROUPS.map(([t,keys])=>`<div class="wide grp">${t}</div>${keys.map(k=>opFieldHtml(o,k)).join('')}`).join('')+`<div class="wide grp">Notas</div><div class="wide"><textarea data-f="notas" rows="3">${esc(o.notas||'')}</textarea></div>`;
  $('#opClientList2').innerHTML=opClients();
  opDocs();opDetShow();
}
function opDocs(){
  const o=opCur;if(!o)return;
  const all=DOCS.filter(d=>String(d.opId)===String(o.id)).sort((a,b)=>b.createdAt-a.createdAt);
  const counts={};all.forEach(d=>counts[d.tipo]=(counts[d.tipo]||0)+1);
  $('#opDocCount').textContent=all.length;
  $('#opDocChips').innerHTML=all.length?`<button type="button" data-ft="" class="${opDocFilter?'':'on'}">Todos <span>${all.length}</span></button>`+Object.keys(counts).map(t=>`<button type="button" data-ft="${esc(t)}" class="${opDocFilter===t?'on':''}">${esc(t)} <span>${counts[t]}</span></button>`).join(''):'';
  const list=opDocFilter?all.filter(d=>d.tipo===opDocFilter):all;
  $('#opDocList').innerHTML=list.length?list.map(d=>{
    const ext=(d.name.split('.').pop()||'').toLowerCase();
    return `<div class="doc" data-id="${esc(d.id)}">
      <span class="ficon" style="background:${OP_ICON[ext]||'#475569'}">${esc((ext||'file').slice(0,4).toUpperCase())}</span>
      <div class="dname"><a data-act="open" title="Abrir">${esc(d.name)}</a><small>${esc(opDateTxt(d.createdAt))} · ${esc(opSize(d.size))}${REMOTE&&d.local?' · <span class="loc">solo en este navegador</span>':''}</small></div>
      <select data-act="tipo">${OP_DOC_TIPOS.map(t=>`<option${t===d.tipo?' selected':''}>${t}</option>`).join('')}</select>
      <div class="dact"><button type="button" class="btn gh sm" data-act="open">Abrir</button><button type="button" class="btn gh sm" data-act="dl">Descargar</button><button type="button" class="btn gh sm" data-act="del">Eliminar</button></div>
    </div>`;
  }).join(''):`<div class="empty">${all.length?'No hay documentos de este tipo.':'Todavía no hay documentos en esta operación. Súbelos arriba o créalos desde «Crear documento».'}</div>`;
}
async function opUploadFiles(files){
  if(!opCur||!files.length)return;
  const box=$('#opUp');box.classList.add('busy');
  let n=0;
  for(const f of files){
    if(DOCS.some(x=>String(x.opId)===String(opCur.id)&&x.name===f.name&&x.size===f.size)){toast(`«${f.name}» ya está en esta operación`);continue}
    const A=await opAnalyze(f),tipo=opTipoOf(f,A);
    const d=await docAdd(opCur.id,f,tipo);
    if(d){n++;opDocs();if(A)opDetState.push({opId:opCur.id,name:f.name,A,tipo})}
  }
  opDetShow();
  box.classList.remove('busy');
  if(n)toast(n===1?'Documento subido':`${n} documentos subidos`);
  opsRender();
}
/* cambia la referencia (ID) de la operación y mueve sus documentos a la nueva referencia */
async function opRename(oldId,raw){
  const n=String(raw||'').trim(),o=opById(oldId);
  if(!o||!n)return toast('Escribe la nueva referencia');
  if(n===String(oldId))return toast('Es la misma referencia');
  if(opById(n))return toast(`Ya existe una operación con la referencia ${n}`);
  const docs=DOCS.filter(d=>String(d.opId)===String(oldId));
  o.id=n;o.updatedAt=Date.now();docs.forEach(d=>d.opId=n);
  siLsSet(OP_LS,OPS);siLsSet(DOC_LS,DOCS);
  if(REMOTE){
    try{
      await siUpsert('operaciones',opRow(o));
      if(docs.some(d=>!d.local)){
        const r=await fetch(siU('documentos')+'?operacion_id=eq.'+encodeURIComponent(oldId),{method:'PATCH',headers:SBH(),body:JSON.stringify({operacion_id:n})});
        if(!r.ok)throw new Error('HTTP '+r.status);
      }
      await siDelete('operaciones',oldId);
    }catch(e){o.localOnly=true;siLsSet(OP_LS,OPS);opWarn()}
  }
  if(CUR_OP===String(oldId)){CUR_OP=n;opsCtx()}
  toast(`Referencia cambiada a ${n}`);
  go('op',n);
}
let opDetailBound=false;
function opDetailBind(){
  if(opDetailBound)return;opDetailBound=true;
  const f=$('#opFile'),d=$('#opUp');
  d.addEventListener('click',()=>f.click());
  ['dragover','dragenter'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>d.addEventListener(ev,e=>{e.preventDefault();d.classList.remove('over')}));
  d.addEventListener('drop',e=>opUploadFiles([...e.dataTransfer.files]));
  f.addEventListener('change',()=>{opUploadFiles([...f.files]);f.value=''});
  const upd=e=>{
    const k=e.target.dataset.f;if(!k||!opCur)return;
    opCur[k]=e.target.value;
    if(['apertura','confBooking','estado','cancelado'].includes(k)){opRecalc(opCur);const cm=document.querySelector('[data-auto-f=compromiso]'),mt=document.querySelector('[data-auto-f=meta]');if(cm)cm.value=opDMY(opCur.compromiso);if(mt)mt.value=opCur.meta}
    opQueue(opCur);
    if(k==='estado'||k==='cancelado'){opStamp(opCur);const ci=document.querySelector('[data-f=cerradaEn]');if(ci)ci.value=opCur.cerradaEn||'';opCloseBtn()}
    if(k==='estado'){const st=$('#opStatus');st.textContent=opCur.estado;st.className='badge e'+opEstIdx(opCur.estado)}
  };
  $('#opFields').addEventListener('input',upd);$('#opFields').addEventListener('change',upd);
  $('#opCloseBtn').addEventListener('click',opToggleClose);
  $('#opRenameBtn').addEventListener('click',()=>opCur&&opRename(opCur.id,$('#opRename').value));
  $('#opRename').addEventListener('keydown',e=>{if(e.key==='Enter'&&opCur)opRename(opCur.id,e.target.value)});
  $('#opDet').addEventListener('click',e=>{
    const b=e.target.closest('[data-det]'),a=e.target.closest('[data-open]');
    if(a&&!b){go('op',a.dataset.open);return}
    if(!b)return;const n=+b.dataset.det;
    if(b.dataset.close){const L=opDetState.filter(x=>String(x.opId)===String(opCur.id));opDetState=opDetState.filter(x=>x!==L[n]);opDetShow()}
    else if(b.dataset.all)opDetApply(n,0,true);else opDetApply(n,+b.dataset.p,false);
  });
  $('#opDocChips').addEventListener('click',e=>{const b=e.target.closest('[data-ft]');if(!b)return;opDocFilter=b.dataset.ft;opDocs()});
  $('#opDocList').addEventListener('click',async e=>{
    const b=e.target.closest('[data-act]');if(!b||b.tagName==='SELECT')return;
    const row=b.closest('.doc'),doc=DOCS.find(x=>x.id===row.dataset.id);if(!doc)return;
    if(b.dataset.act==='open')docOpen(doc,false);
    if(b.dataset.act==='dl')docOpen(doc,true);
    if(b.dataset.act==='del'){
      if(!b.dataset.sure){b.dataset.sure=1;b.textContent='¿Seguro?';setTimeout(()=>{b.dataset.sure='';b.textContent='Eliminar'},3000);return}
      if(await docRemove(doc)){opDocs();opsRender();toast('Documento eliminado')}
    }
  });
  $('#opDocList').addEventListener('change',async e=>{
    if(e.target.dataset.act!=='tipo')return;
    const doc=DOCS.find(x=>x.id===e.target.closest('.doc').dataset.id);if(!doc)return;
    doc.tipo=e.target.value;siLsSet(DOC_LS,DOCS);
    if(REMOTE&&!doc.local){try{await siUpsert('documentos',docRow(doc))}catch(er){toast('No se pudo guardar el tipo')}}
    opDocs();
  });
  $('#opCreateDoc').addEventListener('click',()=>{CUR_OP=String(opCur.id);opsCtx();go('hub')});
  $('#opDelete').addEventListener('click',async e=>{
    const b=e.currentTarget;
    if(!b.dataset.sure){b.dataset.sure=1;b.textContent='¿Eliminar la operación y sus documentos?';setTimeout(()=>{b.dataset.sure='';b.textContent='Eliminar operación'},4000);return}
    const id=opCur.id;
    for(const d of DOCS.filter(x=>String(x.opId)===String(id)))await docRemove(d);
    try{if(REMOTE)await siDelete('operaciones',id)}catch(er){}
    OPS=OPS.filter(x=>String(x.id)!==String(id));siLsSet(OP_LS,OPS);
    if(CUR_OP===String(id)){CUR_OP=null;opsCtx()}
    toast(`Operación ${id} eliminada`);go('ops');
  });
}
async function opsOpenOne(id){
  opDetailBind();
  if(!OPS.length)await opsLoad();
  opCur=opById(id);
  if(!opCur){toast('No encontré esa operación');return go('ops')}
  opDocFilter='';opDetail();
  if(REMOTE){await opsLoad();opCur=opById(id)||opCur;opDetail()}
}

OPEN.ops=opsOpen;OPEN.op=opsOpenOne;
document.addEventListener('click',e=>{if(e.target.closest('[data-clearop]'))opsClearCtx()});
opsCtx();
