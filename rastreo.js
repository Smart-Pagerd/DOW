/* DOWIE · ShipsGo: seguimiento de contenedores y carga aérea con avisos */
const RS_LS='dowie_rs',RS_NOTIF='dowie_rs_notif';
let RS=[],rsEditId=null,rsBound=false,rsQ='';
/*__RS_PURE__*/
const rsDay=s=>{const m=String(s||'').match(/^(\d{4})-(\d\d)-(\d\d)/);return m?Date.UTC(+m[1],+m[2]-1,+m[3])/864e5:null};
const rsToday=(d)=>{d=d||new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5};
/* alertas de un seguimiento: [{k:'eta'|'tarde'|'parado',n:'warn'|'err',t}] */
function rsEval(r,today){
  if(r.llegado)return [];
  const A=[],eta=rsDay(r.eta),mv=rsDay(r.ultimoMov);
  const before=r.diasAntes===''||r.diasAntes==null?4:+r.diasAntes,stall=r.diasEstancado===''||r.diasEstancado==null?3:+r.diasEstancado;
  if(eta!==null){
    const d=eta-today;
    if(d<0)A.push({k:'tarde',n:'err',t:`El ETA pasó hace ${-d} día${-d===1?'':'s'} y aún no está marcado como llegado`});
    else if(d===0)A.push({k:'eta',n:'warn',t:'Llega hoy'});
    else if(d<=before)A.push({k:'eta',n:'warn',t:`Llega en ${d} día${d===1?'':'s'}`});
  }
  if(mv!==null&&stall>0){
    const s=today-mv;
    if(s>=stall)A.push({k:'parado',n:'err',t:`Sin movimiento hace ${s} día${s===1?'':'s'}`});
  }
  return A;
}
/*__RS_PURE_END__*/
const rsLsGet=()=>{try{return JSON.parse(localStorage.getItem(RS_LS)||'[]')}catch(e){return[]}};
const rsLsSet=v=>{try{localStorage.setItem(RS_LS,JSON.stringify(v))}catch(e){}};
const rsRow=r=>({id:r.id,data:r,created_at:r.createdAt||Date.now(),updated_at:r.updatedAt||Date.now()});
async function rsLoad(){
  RS=rsLsGet();
  if(!REMOTE)return;
  try{
    const rows=await siFetch('rastreos','?select=*&order=created_at.desc');
    const remote=rows.map(x=>Object.assign({},x.data,{id:x.id,createdAt:x.created_at,updatedAt:x.updated_at}));
    const loc=RS.filter(r=>r.localOnly&&!remote.some(x=>x.id===r.id));
    RS=remote.concat(loc);rsLsSet(RS);
  }catch(e){console.warn('Rastreos: sin conexión con Supabase',e)}
}
async function rsSave(r){
  r.updatedAt=Date.now();if(!r.createdAt)r.createdAt=r.updatedAt;
  const i=RS.findIndex(x=>x.id===r.id);if(i>=0)RS[i]=r;else RS.unshift(r);
  rsLsSet(RS);
  if(REMOTE){try{await siUpsert('rastreos',rsRow(r));r.localOnly=false}catch(e){r.localOnly=true;toast('Guardado solo en este navegador: falta ejecutar supabase-rastreo.sql en Supabase')}rsLsSet(RS)}
}
function rsAfterDays(n){return n===null?'':n<0?`hace ${-n} d`:n===0?'hoy':`en ${n} d`}
function rsDmy(s){const m=String(s||'').match(/^(\d{4})-(\d\d)-(\d\d)/);return m?`${m[3]}/${m[2]}/${m[1]}`:''}
function rsRows(){
  const q=String(rsQ||'').toLowerCase().trim(),t=rsToday();
  return RS.filter(r=>!q||[r.url,r.numero,r.opId,r.estado,r.ubicacion,r.notas].join(' ').toLowerCase().includes(q))
   .map(r=>({r,al:rsEval(r,t)}))
   .sort((a,b)=>(b.al.length&&1)-(a.al.length&&1)||(a.r.llegado?1:0)-(b.r.llegado?1:0)||String(a.r.eta||'9').localeCompare(String(b.r.eta||'9')));
}
function rsRender(){
  const t=rsToday(),L=rsRows();
  const all=RS.filter(r=>!r.llegado).flatMap(r=>rsEval(r,t).map(a=>({r,a})));
  $('#rsAlerts').innerHTML=all.length?`<div class="card rsbox"><h3>Requieren atención (${all.length})</h3><ul class="chk">${all.map(x=>`<li class="${x.a.n}" data-id="${esc(x.r.id)}"><i>${x.a.n==='err'?'✕':'!'}</i><span><b>${esc(x.r.numero||x.r.opId||'Seguimiento')}</b>${x.r.opId&&x.r.numero?' · '+esc(x.r.opId):''}: ${esc(x.a.t)}</span></li>`).join('')}</ul></div>`:'';
  $('#rsBody').innerHTML=L.length?L.map(({r,al})=>{
    const eta=rsDay(r.eta),mv=rsDay(r.ultimoMov);
    const dot=r.llegado?'<span class="mchip mt-ok">Llegó</span>':al.some(a=>a.n==='err')?'<span class="mchip mt-bad">Atención</span>':al.length?'<span class="mchip mt-late">Próximo</span>':'<span class="mchip mt-ok">En ruta</span>';
    return `<tr data-id="${esc(r.id)}" style="cursor:pointer">
      <td>${dot}</td><td class="c-n">${esc(r.numero||'—')}<small>${esc(r.tipo||'')}</small></td><td>${r.opId?`<a data-op="${esc(r.opId)}" style="cursor:pointer;text-decoration:underline">${esc(r.opId)}</a>`:'<span class="nil">—</span>'}</td>
      <td>${esc(r.estado||'—')}<small>${esc(r.ubicacion||'')}</small></td>
      <td>${r.eta?esc(rsDmy(r.eta)):'<span class="nil">—</span>'}<small>${eta!==null?rsAfterDays(eta-t):''}</small></td>
      <td>${r.ultimoMov?esc(rsDmy(r.ultimoMov)):'<span class="nil">—</span>'}<small>${mv!==null?rsAfterDays(mv-t):''}</small></td>
      <td>${al.map(a=>`<div class="rsal ${a.n}">${esc(a.t)}</div>`).join('')||'<span class="nil">—</span>'}</td>
      <td style="white-space:nowrap">${r.url?`<a class="btn gh sm" href="${esc(r.url)}" target="_blank" rel="noopener">Abrir en ShipsGo</a> `:''}<button type="button" class="btn gh sm" data-edit="${esc(r.id)}">Editar</button></td></tr>`}).join('')
   :`<tr><td colspan="8" class="empty">${RS.length?'Nada coincide con la búsqueda.':'Aún no hay seguimientos. Pega un enlace de ShipsGo con «Nuevo seguimiento».'}</td></tr>`;
  $('#rsCount').textContent=RS.filter(r=>!r.llegado).length+' en ruta · '+RS.filter(r=>r.llegado).length+' llegados';
  rsNotify(all);
}
/* aviso del navegador (solo mientras la página está abierta; una vez al día por alerta) */
function rsNotify(all){
  if(!('Notification' in window)||Notification.permission!=='granted')return;
  let seen={};try{seen=JSON.parse(localStorage.getItem(RS_NOTIF)||'{}')}catch(e){}
  const today=new Date().toISOString().slice(0,10);let ch=false;
  all.forEach(x=>{const k=x.r.id+'|'+x.a.k;if(seen[k]!==today){seen[k]=today;ch=true;try{new Notification('DOWIE · '+(x.r.numero||x.r.opId||'Seguimiento'),{body:x.a.t})}catch(e){}}});
  if(ch)try{localStorage.setItem(RS_NOTIF,JSON.stringify(seen))}catch(e){}
}
const RS_FIELDS=[['rsUrl','url'],['rsNum','numero'],['rsTipo','tipo'],['rsOp','opId'],['rsEstado','estado'],['rsUbic','ubicacion'],['rsEta','eta'],['rsMov','ultimoMov'],['rsAntes','diasAntes'],['rsStall','diasEstancado'],['rsNotas','notas']];
function rsOpen(id){
  const r=id?RS.find(x=>x.id===id):null;rsEditId=r?r.id:null;
  const v=r||{tipo:'Marítimo',diasAntes:4,diasEstancado:3};
  $('#rsPTitle').textContent=r?'Editar seguimiento':'Nuevo seguimiento';
  RS_FIELDS.forEach(([i,k])=>$('#'+i).value=v[k]==null?'':v[k]);
  $('#rsLleg').checked=!!v.llegado;
  $('#rsDel').style.display=r?'':'none';
  $('#rsOpList').innerHTML=(typeof OPS!=='undefined'?OPS:[]).map(o=>`<option value="${esc(o.id)}">${esc(o.cliente||'')}</option>`).join('');
  $('#rsPanel').classList.add('on');$('#rsPanel').scrollIntoView({behavior:'smooth',block:'start'});$('#rsUrl').focus();
}
function rsClose(){$('#rsPanel').classList.remove('on');rsEditId=null}
/* al pegar el enlace: saca el número de contenedor y busca la operación a la que pertenece */
function rsFromUrl(){
  const u=$('#rsUrl').value.trim();if(!u)return;
  let txt=u;try{txt=decodeURIComponent(u)}catch(e){}
  const c=typeof intContainers==='function'?intContainers(txt.replace(/[\/=&?_-]+/g,' ')):[];
  if(c.length&&!$('#rsNum').value)$('#rsNum').value=c[0].no;
  const num=$('#rsNum').value.trim();
  if(num&&!$('#rsOp').value&&typeof OPS!=='undefined'){
    const hit=OPS.find(o=>String(o.contenedor||'').toUpperCase().includes(num.toUpperCase())||String(o.referencia||'').toUpperCase()===num.toUpperCase());
    if(hit){$('#rsOp').value=hit.id;if(!$('#rsEta').value&&hit.eta)$('#rsEta').value=String(hit.eta).slice(0,10);toast(`Es de la operación ${hit.id}`)}
  }
}
async function rsSaveForm(){
  const url=$('#rsUrl').value.trim();
  if(!url&&!$('#rsNum').value.trim())return toast('Pega el enlace de ShipsGo o escribe el número');
  if(url&&!/^https?:\/\//i.test(url))return toast('El enlace debe empezar con https://');
  const old=rsEditId?RS.find(x=>x.id===rsEditId):null;
  const r=Object.assign({},old||{},{id:rsEditId||'rs-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)});
  RS_FIELDS.forEach(([i,k])=>{r[k]=$('#'+i).value.trim()});
  r.numero=r.numero.toUpperCase();r.llegado=$('#rsLleg').checked;
  r.diasAntes=r.diasAntes===''?4:Math.max(0,+r.diasAntes||0);r.diasEstancado=r.diasEstancado===''?3:Math.max(0,+r.diasEstancado||0);
  if(old&&(old.ultimoMov!==r.ultimoMov||old.ubicacion!==r.ubicacion||old.estado!==r.estado))r.avisos={};
  await rsSave(r);toast('Seguimiento guardado');rsClose();rsRender();
}
async function rsDelete(){
  const r=RS.find(x=>x.id===rsEditId);if(!r||!confirm('¿Eliminar este seguimiento?'))return;
  RS=RS.filter(x=>x.id!==r.id);rsLsSet(RS);
  if(REMOTE){try{await siDelete('rastreos',r.id)}catch(e){}}
  toast('Seguimiento eliminado');rsClose();rsRender();
}
function rsBind(){
  if(rsBound)return;rsBound=true;
  $('#rsNew').onclick=()=>rsOpen(null);$('#rsCancel').onclick=rsClose;$('#rsSave').onclick=rsSaveForm;$('#rsDel').onclick=rsDelete;
  $('#rsUrl').addEventListener('change',rsFromUrl);$('#rsNum').addEventListener('change',rsFromUrl);
  $('#rsSearch').addEventListener('input',e=>{rsQ=e.target.value;rsRender()});
  $('#rsBody').addEventListener('click',e=>{
    const op=e.target.closest('[data-op]');if(op){go('op',op.dataset.op);return}
    if(e.target.closest('a[href]'))return;
    const tr=e.target.closest('tr[data-id]');if(tr)rsOpen(tr.dataset.id);
  });
  $('#rsAlerts').addEventListener('click',e=>{const li=e.target.closest('li[data-id]');if(li)rsOpen(li.dataset.id)});
  const nb=$('#rsPerm');
  if(!('Notification' in window))nb.style.display='none';
  else{const up=()=>{nb.textContent=Notification.permission==='granted'?'Avisos del navegador: activados':'Activar avisos del navegador';nb.disabled=Notification.permission==='granted'};up();
    nb.onclick=async()=>{try{await Notification.requestPermission()}catch(e){}up();rsRender()}}
}
OPEN.rs=async()=>{rsBind();RS=rsLsGet();rsRender();await rsLoad();rsRender()};
