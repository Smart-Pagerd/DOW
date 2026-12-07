/* ===== Operaciones y documentos ===== */
const OP_ESTADOS=['En coordinación','Booking confirmado','En tránsito','En puerto','En aduana','Entregada','Cerrada'];
const OP_DOC_TIPOS=['Cotización','Factura comercial','Packing List','BL naviera','House BL','Shipping Instruction','Confirmación de zarpe','Otro'];
const OP_COLS=[
  ['cliente','Cliente','text'],['tipo','Tipo','sel',['Importación','Exportación']],['servicio','Servicio','sel',['LCL','FCL','Aéreo']],
  ['origen','Origen','text'],['destino','Destino','text'],['referencia','Referencia / BL','text'],['estado','Estado','est'],
  ['etd','ETD','date'],['eta','ETA','date'],['responsable','Responsable','text']];
const OP_W=[88,200,124,92,124,124,156,176,132,132,124,60];
const OP_LS='dowie_ops',DOC_LS='dowie_docs',OP_MAX=50*1024*1024;
let OPS=[],DOCS=[],opSort={k:'updatedAt',d:-1},opQ='',opEst='',opBound=false,opWarned=false,CUR_OP=null,opCur=null,opDocFilter='';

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
function opCell(o,c){
  const[k,,t,opts]=c,v=o[k]==null?'':o[k];
  if(t==='sel')return `<select data-k="${k}"><option value=""></option>${opts.map(x=>`<option${x===v?' selected':''}>${x}</option>`).join('')}</select>`;
  if(t==='est')return `<select class="est e${Math.max(0,OP_ESTADOS.indexOf(v))}" data-k="${k}">${OP_ESTADOS.map(x=>`<option${x===v?' selected':''}>${x}</option>`).join('')}</select>`;
  if(t==='date')return `<input type="date" data-k="${k}" value="${esc(v)}">`;
  return `<input data-k="${k}" value="${esc(v)}"${k==='cliente'?' list="opClientList"':''}>`;
}
function opDocCount(id){return DOCS.filter(d=>String(d.opId)===String(id)).length}
function opRows(){
  const q=opQ.trim().toLowerCase();
  const rows=OPS.filter(o=>{
    if(opEst&&o.estado!==opEst)return false;
    if(!q)return true;
    const hay=[o.id,o.cliente,o.tipo,o.servicio,o.origen,o.destino,o.referencia,o.estado,o.responsable].join(' ').toLowerCase();
    return hay.includes(q)||DOCS.some(d=>String(d.opId)===String(o.id)&&d.name.toLowerCase().includes(q));
  });
  const k=opSort.k,dir=opSort.d;
  rows.sort((a,b)=>{
    const va=k==='docs'?opDocCount(a.id):(a[k]==null?'':a[k]),vb=k==='docs'?opDocCount(b.id):(b[k]==null?'':b[k]);
    return (typeof va==='number'&&typeof vb==='number'?va-vb:String(va).localeCompare(String(vb),'es',{numeric:true}))*dir;
  });
  return rows;
}
function opsRender(){
  $('#opClientList').innerHTML=opClients();
  const rows=opRows(),arrow=k=>opSort.k===k?(opSort.d>0?' ▲':' ▼'):'';
  $('#opsCols').innerHTML=OP_W.map(w=>`<col style="width:${w}px">`).join('');
  document.querySelector('table.ops').style.width=OP_W.reduce((x,y)=>x+y,0)+'px';
  $('#opsHead').innerHTML=`<tr><th data-sort="id">ID${arrow('id')}</th>${OP_COLS.map(c=>`<th data-sort="${c[0]}">${c[1]}${arrow(c[0])}</th>`).join('')}<th data-sort="docs" class="n">Docs${arrow('docs')}</th></tr>`;
  $('#opsBody').innerHTML=rows.length?rows.map(o=>`<tr data-id="${esc(o.id)}"><td class="id"><a data-open="${esc(o.id)}">${esc(o.id)}</a>${REMOTE&&o.localOnly?'<span class="loc" title="Solo en este navegador">●</span>':''}</td>${OP_COLS.map(c=>`<td>${opCell(o,c)}</td>`).join('')}<td class="n"><a data-open="${esc(o.id)}" class="dc">${opDocCount(o.id)}</a></td></tr>`).join(''):
    `<tr><td colspan="${OP_COLS.length+2}" class="empty">${OPS.length?'Ninguna operación coincide con la búsqueda.':'Aún no hay operaciones. Crea la primera con «Nueva operación».'}</td></tr>`;
  $('#opsCount').textContent=`${rows.length} de ${OPS.length} operaciones`;
}
function opsBind(){
  if(opBound)return;opBound=true;
  $('#opsSearch').addEventListener('input',e=>{opQ=e.target.value;opsRender()});
  $('#opsEstado').innerHTML='<option value="">Todos los estados</option>'+OP_ESTADOS.map(e=>`<option>${e}</option>`).join('');
  $('#opsEstado').addEventListener('change',e=>{opEst=e.target.value;opsRender()});
  $('#opsHead').addEventListener('click',e=>{
    const th=e.target.closest('[data-sort]');if(!th)return;
    const k=th.dataset.sort;opSort=opSort.k===k?{k,d:-opSort.d}:{k,d:1};opsRender();
  });
  $('#opsBody').addEventListener('click',e=>{const a=e.target.closest('[data-open]');if(a){e.preventDefault();go('op',a.dataset.open)}});
  const upd=e=>{
    const k=e.target.dataset.k;if(!k)return;
    const tr=e.target.closest('tr'),o=opById(tr.dataset.id);if(!o)return;
    o[k]=e.target.value;
    if(k==='estado')e.target.className='est e'+Math.max(0,OP_ESTADOS.indexOf(e.target.value));
    opQueue(o);
  };
  $('#opsBody').addEventListener('input',upd);$('#opsBody').addEventListener('change',upd);
  $('#opsNew').addEventListener('click',()=>{const p=$('#opNewPanel');p.classList.toggle('on');if(p.classList.contains('on'))$('#opNewId').focus()});
  $('#opNewCancel').addEventListener('click',()=>$('#opNewPanel').classList.remove('on'));
  $('#opNewGo').addEventListener('click',opCreate);
  $('#opNewId').addEventListener('keydown',e=>{if(e.key==='Enter')opCreate()});
}
async function opCreate(){
  const id=$('#opNewId').value.trim();
  if(!id)return toast('Escribe el ID de la operación');
  if(opById(id))return toast(`Ya existe la operación ${id}`);
  const o={id,cliente:$('#opNewCliente').value.trim(),tipo:$('#opNewTipo').value,servicio:$('#opNewServicio').value,origen:'',destino:'',referencia:'',estado:OP_ESTADOS[0],etd:'',eta:'',responsable:'',notas:'',createdAt:Date.now(),updatedAt:Date.now()};
  OPS.unshift(o);siLsSet(OP_LS,OPS);
  if(REMOTE){try{await siUpsert('operaciones',opRow(o))}catch(e){o.localOnly=true;siLsSet(OP_LS,OPS);opWarn()}}
  ['opNewId','opNewCliente'].forEach(i=>$('#'+i).value='');$('#opNewPanel').classList.remove('on');
  toast(`Operación ${id} creada`);go('op',id);
}
async function opsOpen(){
  opsBind();opsRender();
  await opsLoad();opsRender();
}

/* ---- detalle de una operación ---- */
const OP_FIELDS=[['cliente','Cliente'],['tipo','Tipo',['Importación','Exportación']],['servicio','Servicio',['LCL','FCL','Aéreo']],['estado','Estado',OP_ESTADOS],['origen','Origen'],['destino','Destino'],['referencia','Referencia / BL'],['responsable','Responsable'],['etd','ETD','date'],['eta','ETA','date']];
const OP_ICON={pdf:'#c2410c',xls:'#15803d',xlsx:'#15803d',ods:'#15803d',csv:'#15803d',doc:'#1d4ed8',docx:'#1d4ed8',png:'#7c3aed',jpg:'#7c3aed',jpeg:'#7c3aed'};
function opDetail(){
  const o=opCur;if(!o)return;
  $('#opTitle').textContent='Operación '+o.id;
  $('#opCrumb').textContent='Operación '+o.id;
  const st=$('#opStatus');st.textContent=o.estado||OP_ESTADOS[0];st.className='badge e'+Math.max(0,OP_ESTADOS.indexOf(o.estado));
  $('#opFields').innerHTML=OP_FIELDS.map(([k,l,t])=>{
    const v=o[k]==null?'':o[k];
    const inp=Array.isArray(t)?`<select data-f="${k}">${k==='estado'?'':'<option value=""></option>'}${t.map(x=>`<option${x===v?' selected':''}>${x}</option>`).join('')}</select>`:`<input data-f="${k}" ${t==='date'?'type="date"':''} value="${esc(v)}"${k==='cliente'?' list="opClientList2"':''}>`;
    return `<div><label>${l}</label>${inp}</div>`;
  }).join('')+`<div class="wide"><label>Notas</label><textarea data-f="notas" rows="2">${esc(o.notas||'')}</textarea></div>`;
  $('#opClientList2').innerHTML=opClients();
  opDocs();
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
    const d=await docAdd(opCur.id,f);
    if(d){n++;opDocs()}
  }
  box.classList.remove('busy');
  if(n)toast(n===1?'Documento subido':`${n} documentos subidos`);
  opsRender();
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
    opCur[k]=e.target.value;opQueue(opCur);
    if(k==='estado'){const st=$('#opStatus');st.textContent=opCur.estado;st.className='badge e'+Math.max(0,OP_ESTADOS.indexOf(opCur.estado))}
  };
  $('#opFields').addEventListener('input',upd);$('#opFields').addEventListener('change',upd);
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
  $('#opCreateDoc').addEventListener('click',()=>{CUR_OP=opCur.id;opsCtx();go('hub')});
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
  /* actualiza desde la nube por si hay documentos nuevos */
  if(REMOTE){await opsLoad();opCur=opById(id)||opCur;opDetail()}
}

OPEN.ops=opsOpen;OPEN.op=opsOpenOne;
document.addEventListener('click',e=>{if(e.target.closest('[data-clearop]'))opsClearCtx()});
opsCtx();
