/* DOWIE · Inicio y calendario: qué pasa cada día (operaciones, ShipsGo y notas propias) */
const CAL_LS='dowie_cal';
let CAL_NOTES=[],calLoaded=false,calBound=false;
const calView={y:0,m:0,sel:''};
const calMounts=[];
/*__CAL_PURE__*/
const CAL_MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const CAL_DIA=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const calP2=n=>String(n).padStart(2,'0');
const calIso=(y,m,d)=>`${y}-${calP2(m+1)}-${calP2(d)}`;
const calToday=(now)=>{now=now||new Date();return calIso(now.getFullYear(),now.getMonth(),now.getDate())};
const calNum=iso=>{const m=String(iso||'').match(/^(\d{4})-(\d\d)-(\d\d)/);return m?Date.UTC(+m[1],+m[2]-1,+m[3])/864e5:null};
const calDate=s=>{const m=String(s||'').match(/^(\d{4}-\d\d-\d\d)/);return m?m[1]:''};
const calTime=s=>{const m=String(s||'').match(/[T\s](\d{1,2}):(\d{2})/);return m?calP2(m[1])+':'+m[2]:''};
const calLong=iso=>{const n=calNum(iso);if(n===null)return '';const d=new Date(n*864e5);return `${CAL_DIA[d.getUTCDay()]} ${d.getUTCDate()} de ${CAL_MES[d.getUTCMonth()]}`};
const calShort=iso=>{const n=calNum(iso);if(n===null)return '';const d=new Date(n*864e5);return `${d.getUTCDate()} ${CAL_MES[d.getUTCMonth()].slice(0,3)}`};
/* tipo → [etiqueta, color] */
const CAL_KIND={
  compromiso:['Compromiso','or'],booking:['Booking confirmado','bl'],etd:['Salida (ETD)','bl'],zarpe:['Zarpe real','bl'],
  eta:['Llegada (ETA)','ok'],entrega:['Entrega al cliente','ok'],track:['Llegada según ShipsGo','ok'],nota:['Nota','gr']
};
const calClosed=o=>/^(Cerrado|Cancelado)$/i.test(o.estado||'')||/^s[ií]$/i.test(o.cancelado||'');
/* todos los eventos con fecha */
function calEvents(ops,rs,notes){
  const E=[];
  (ops||[]).forEach(o=>{
    if(calClosed(o))return;
    const who=o.cliente||'Sin cliente',add=(k,date,time,sub)=>{const d=calDate(date);if(d)E.push({date:d,time:time||calTime(date),kind:k,t:o.id,sub:sub||who,op:o.id})};
    if(!o.confBooking){const c=typeof opCompromisoOf==='function'?opCompromisoOf(o.apertura):'';if(c)add('compromiso',c,'',who)}
    if(o.confBooking)add('booking',o.confBooking);
    add('etd',o.etd,'');add('zarpe',o.zarpeReal,'');add('eta',o.eta,'');add('entrega',o.entrega,'');
  });
  (rs||[]).forEach(r=>{
    if(r.llegado||!calDate(r.eta))return;
    const op=r.opId&&(ops||[]).find(o=>o.id===r.opId);
    if(op&&calDate(op.eta)===calDate(r.eta))return;
    E.push({date:calDate(r.eta),time:'',kind:'track',t:r.numero||r.opId||'Seguimiento',sub:r.opId||'ShipsGo',rs:r.id,op:r.opId||''});
  });
  (notes||[]).forEach(n=>{if(calDate(n.fecha))E.push({date:calDate(n.fecha),time:n.hora||'',kind:'nota',t:n.titulo,sub:n.opId||'',note:n.id,op:n.opId||''})});
  return E.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'99').localeCompare(b.time||'99')||a.kind.localeCompare(b.kind));
}
/* lo que requiere atención hoy */
function calAttention(ops,rs,today,now){
  const A=[],t=calNum(today);
  (ops||[]).forEach(o=>{
    if(calClosed(o))return;
    const c=!o.confBooking&&typeof opCompromisoOf==='function'?opCompromisoOf(o.apertura):'';
    const cd=calDate(c);
    if(cd){
      const d=calNum(cd)-t;
      const late=typeof opMetaOf==='function'&&opMetaOf(o,now||new Date())==='Vencida';
      if(late||d<0)A.push({n:'err',t:`Compromiso vencido sin confirmar booking`,sub:`${o.id} · ${o.cliente||''}`.replace(/ · $/,''),op:o.id,w:0});
      else if(d===0)A.push({n:'warn',t:`Compromiso de hoy${calTime(c)?' a las '+calTime(c):''}`,sub:`${o.id} · ${o.cliente||''}`.replace(/ · $/,''),op:o.id,w:1});
      else if(d===1)A.push({n:'warn',t:`Compromiso de mañana${calTime(c)?' a las '+calTime(c):''}`,sub:`${o.id} · ${o.cliente||''}`.replace(/ · $/,''),op:o.id,w:2});
    }
    const ed=calDate(o.eta);
    if(ed&&!o.entrega&&calNum(ed)<t)A.push({n:'warn',t:`El ETA (${calShort(ed)}) ya pasó y la operación sigue abierta`,sub:`${o.id} · ${o.cliente||''}`.replace(/ · $/,''),op:o.id,w:3});
  });
  (rs||[]).forEach(r=>{
    if(typeof rsEval!=='function')return;
    rsEval(r,t).forEach(a=>A.push({n:a.n,t:a.t,sub:`ShipsGo · ${r.numero||r.opId||'Seguimiento'}`,rs:r.id,w:a.n==='err'?1:2}));
  });
  return A.sort((a,b)=>a.w-b.w);
}
/*__CAL_PURE_END__*/

/* ---------- datos ---------- */
const calLsGet=()=>{try{return JSON.parse(localStorage.getItem(CAL_LS)||'[]')}catch(e){return[]}};
const calLsSet=v=>{try{localStorage.setItem(CAL_LS,JSON.stringify(v))}catch(e){}};
async function calLoad(){
  CAL_NOTES=calLsGet();
  const jobs=[];
  if(typeof opsLoad==='function'&&!OPS.length)jobs.push(opsLoad().catch(()=>{}));
  if(typeof rsLoad==='function')jobs.push(rsLoad().catch(()=>{}));
  if(REMOTE)jobs.push(siFetch('eventos','?select=*&order=created_at.desc').then(rows=>{
    const remote=rows.map(x=>Object.assign({},x.data,{id:x.id}));
    CAL_NOTES=remote.concat(CAL_NOTES.filter(n=>n.localOnly&&!remote.some(x=>x.id===n.id)));calLsSet(CAL_NOTES);
  }).catch(()=>{}));
  await Promise.all(jobs);
  calLoaded=true;
}
async function calSaveNote(n){
  CAL_NOTES.unshift(n);calLsSet(CAL_NOTES);
  if(REMOTE){try{await siUpsert('eventos',{id:n.id,data:n,created_at:Date.now(),updated_at:Date.now()});n.localOnly=false}catch(e){n.localOnly=true;toast('Nota guardada solo en este navegador: falta ejecutar el SQL de Supabase (tabla eventos)')}calLsSet(CAL_NOTES)}
}
async function calDelNote(id){
  CAL_NOTES=CAL_NOTES.filter(n=>n.id!==id);calLsSet(CAL_NOTES);
  if(REMOTE){try{await siDelete('eventos',id)}catch(e){}}
}
const calAll=()=>calEvents(typeof OPS!=='undefined'?OPS:[],typeof RS!=='undefined'?RS:[],CAL_NOTES);

/* ---------- componente calendario ---------- */
const CAL_CHEV=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
function calMount(root,opts){
  const m={root,compact:!!(opts&&opts.compact)};
  root.innerHTML=`<div class="cal${m.compact?' compact':''}">
    <div class="cal-h"><b class="cal-t" aria-live="polite"></b>
      <div class="cal-nav"><button type="button" class="ib" data-c="prev" aria-label="Mes anterior">${CAL_CHEV('M15 6l-6 6 6 6')}</button><button type="button" class="btn gh sm" data-c="today">Hoy</button><button type="button" class="ib" data-c="next" aria-label="Mes siguiente">${CAL_CHEV('M9 6l6 6-6 6')}</button></div></div>
    <div class="cal-w" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
    <div class="cal-g" role="grid"></div>
    <div class="cal-leg" aria-hidden="true"><span><i class="k-or"></i>Compromiso</span><span><i class="k-bl"></i>Salidas</span><span><i class="k-ok"></i>Llegadas</span><span><i class="k-gr"></i>Notas</span></div>
    <div class="cal-d"></div></div>`;
  root.addEventListener('click',e=>calClick(m,e));
  root.addEventListener('keydown',e=>calKey(m,e));
  root.addEventListener('submit',e=>{e.preventDefault();calAddNote(m)});
  calMounts.push(m);calDraw(m);
  return m;
}
function calDraw(m){
  const root=m.root;if(!root.isConnected&&!root.id)return;
  const today=calToday(),ev=calAll(),by={};
  ev.forEach(e=>(by[e.date]=by[e.date]||[]).push(e));
  const y=calView.y,mo=calView.m,first=new Date(y,mo,1),lead=(first.getDay()+6)%7,days=new Date(y,mo+1,0).getDate();
  root.querySelector('.cal-t').textContent=`${CAL_MES[mo]} ${y}`;
  let h='';
  for(let i=0;i<42;i++){
    const d=new Date(y,mo,1-lead+i),iso=calIso(d.getFullYear(),d.getMonth(),d.getDate()),L=by[iso]||[];
    const ks=[...new Set(L.map(e=>CAL_KIND[e.kind][1]))].slice(0,3);
    const cls=['cd'];if(d.getMonth()!==mo)cls.push('out');if(iso===today)cls.push('today');if(iso===calView.sel)cls.push('sel');
    h+=`<button type="button" class="${cls.join(' ')}" data-d="${iso}" role="gridcell" tabindex="${iso===calView.sel?0:-1}" aria-label="${esc(calLong(iso))}${L.length?', '+L.length+(L.length===1?' evento':' eventos'):''}"${iso===calView.sel?' aria-selected="true"':''}><span class="n">${d.getDate()}</span><span class="dots">${ks.map(k=>`<i class="k-${k}"></i>`).join('')}</span></button>`;
  }
  root.querySelector('.cal-g').innerHTML=h;
  calDetail(m,by);
}
function calDetail(m,by){
  const iso=calView.sel,box=m.root.querySelector('.cal-d');
  if(!iso){box.innerHTML='';return}
  const L=(by||{})[iso]||[];
  box.innerHTML=`<h4>${esc(calLong(iso))}${iso===calToday()?' <span class="tag">hoy</span>':''}</h4>
    ${L.length?`<ul class="cal-l">${L.map(e=>{const k=CAL_KIND[e.kind];return `<li><span class="kd k-${k[1]}"></span><div><b>${esc(e.kind==='nota'?e.t:k[0])}</b><small>${e.time?esc(e.time)+' · ':''}${e.kind==='nota'?'Nota':esc(e.t)}${e.sub&&e.kind!=='nota'?' · '+esc(e.sub):e.sub?' · '+esc(e.sub):''}</small></div>${e.note?`<button type="button" class="ib" data-del="${esc(e.note)}" aria-label="Quitar nota">${CAL_CHEV('M6 6l12 12M18 6L6 18')}</button>`:e.rs?`<button type="button" class="lnk" data-rs="${esc(e.rs)}">Ver</button>`:e.op?`<button type="button" class="lnk" data-op="${esc(e.op)}">Abrir</button>`:''}</li>`}).join('')}</ul>`:'<p class="muted" style="margin:6px 0 10px">No hay nada programado este día.</p>'}
    <form class="cal-f" autocomplete="off"><input name="t" placeholder="Nueva nota" aria-label="Nota" maxlength="120"><input name="h" type="time" aria-label="Hora (opcional)"><button class="btn sm" type="submit">Agregar</button></form>`;
}
function calRedrawAll(){calMounts.forEach(calDraw);calBadge()}
function calClick(m,e){
  const c=e.target.closest('[data-c]');
  if(c){
    if(c.dataset.c==='today'){const n=new Date();calView.y=n.getFullYear();calView.m=n.getMonth();calView.sel=calToday()}
    else{const d=new Date(calView.y,calView.m+(c.dataset.c==='next'?1:-1),1);calView.y=d.getFullYear();calView.m=d.getMonth();calView.sel=''}
    calMounts.forEach(calDraw);return;
  }
  const d=e.target.closest('.cd');
  if(d){
    calView.sel=calView.sel===d.dataset.d?'':d.dataset.d;
    const dt=new Date(calNum(d.dataset.d)*864e5);
    if(dt.getUTCMonth()!==calView.m){calView.y=dt.getUTCFullYear();calView.m=dt.getUTCMonth()}
    calMounts.forEach(calDraw);return;
  }
  const del=e.target.closest('[data-del]');
  if(del){calDelNote(del.dataset.del).then(calRedrawAll);return}
  const op=e.target.closest('[data-op]'),rs=e.target.closest('[data-rs]');
  if(op){calPopClose();go('op',op.dataset.op)}else if(rs){calPopClose();go('rs')}
}
function calKey(m,e){
  const cell=e.target.closest('.cd');if(!cell)return;
  const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(!step)return;
  e.preventDefault();
  const n=calNum(cell.dataset.d)+step,d=new Date(n*864e5);
  calView.sel=calIso(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());calView.y=d.getUTCFullYear();calView.m=d.getUTCMonth();
  calMounts.forEach(calDraw);
  const f=m.root.querySelector(`.cd[data-d="${calView.sel}"]`);if(f)f.focus();
}
async function calAddNote(m){
  const f=m.root.querySelector('.cal-f'),t=f.t.value.trim();
  if(!t||!calView.sel){f.t.focus();return}
  await calSaveNote({id:'ev-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),fecha:calView.sel,hora:f.h.value||'',titulo:t});
  calRedrawAll();
}

/* ---------- botón de la esquina (siempre visible) ---------- */
function calBadge(){
  const b=$('#calCount');if(!b)return;
  const t=calToday(),n=calAll().filter(e=>e.date===t).length;
  b.textContent=n||'';b.style.display=n?'':'none';
  const dt=$('#calDay');if(dt)dt.textContent=calShort(t);
}
function calPopOpen(){
  const p=$('#calPop');p.classList.add('on');$('#calBtn').setAttribute('aria-expanded','true');
  if(!calView.sel)calView.sel=calToday();
  calMounts.forEach(calDraw);
}
function calPopClose(){const p=$('#calPop');if(!p)return;p.classList.remove('on');$('#calBtn').setAttribute('aria-expanded','false')}
function calBind(){
  if(calBound)return;calBound=true;
  const n=new Date();calView.y=n.getFullYear();calView.m=n.getMonth();calView.sel=calToday();
  calMount($('#calPopBody'),{compact:true});
  $('#calBtn').addEventListener('click',e=>{e.stopPropagation();$('#calPop').classList.contains('on')?calPopClose():calPopOpen()});
  document.addEventListener('click',e=>{if(!e.target.closest('#calPop')&&!e.target.closest('#calBtn'))calPopClose()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')calPopClose()});
  calBadge();
}

/* ---------- pantalla de inicio ---------- */
function calGreeting(){const h=new Date().getHours();return h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches'}
function homeRender(){
  const ops=typeof OPS!=='undefined'?OPS:[],rs=typeof RS!=='undefined'?RS:[],today=calToday(),t=calNum(today),now=new Date();
  const active=ops.filter(o=>!calClosed(o));
  const ev=calAll(),wk=ev.filter(e=>{const d=calNum(e.date)-t;return d>=0&&d<=6});
  const att=calAttention(ops,rs,today,now);
  $('#homeHi').textContent=`${calGreeting()}`;
  $('#homeDate').textContent=calLong(today)+' de '+now.getFullYear();
  const gl=[[active.length,'operaciones activas','ops'],[wk.filter(e=>e.kind==='compromiso').length,'compromisos esta semana','ops'],[wk.filter(e=>e.kind==='eta'||e.kind==='track').length,'llegadas esta semana','rs'],[att.length,att.length===1?'cosa por atender':'cosas por atender','']];
  $('#homeGlance').innerHTML=gl.map(g=>`<${g[2]?'button type="button" data-go="'+g[2]+'"':'div'} class="gl"><b>${g[0]}</b><span>${g[1]}</span></${g[2]?'button':'div'}>`).join('');
  $('#homeAtt').innerHTML=att.length?`<ul class="att">${att.slice(0,8).map(a=>`<li class="${a.n}"><button type="button" ${a.op?`data-op="${esc(a.op)}"`:`data-rs="${esc(a.rs||'')}"`}><i>${a.n==='err'?'✕':'!'}</i><span><b>${esc(a.t)}</b><small>${esc(a.sub)}</small></span></button></li>`).join('')}</ul>${att.length>8?`<p class="muted" style="margin:8px 0 0">Y ${att.length-8} más.</p>`:''}`
    :'<p class="empty-ok">Nada urgente por ahora.</p>';
  const days={};wk.forEach(e=>(days[e.date]=days[e.date]||[]).push(e));
  const keys=Object.keys(days).sort();
  $('#homeAgenda').innerHTML=keys.length?keys.map(k=>{
    const d=calNum(k)-t,lab=d===0?'Hoy':d===1?'Mañana':calLong(k);
    return `<div class="ag"><h4>${lab}${d>1?'':` <small>${esc(calShort(k))}</small>`}</h4><ul class="cal-l">${days[k].map(e=>{const kd=CAL_KIND[e.kind];return `<li><span class="kd k-${kd[1]}"></span><div><b>${esc(e.kind==='nota'?e.t:kd[0])}</b><small>${e.time?esc(e.time)+' · ':''}${e.kind==='nota'?'Nota':esc(e.t)}${e.sub&&e.kind!=='nota'?' · '+esc(e.sub):''}</small></div>${e.op?`<button type="button" class="lnk" data-op="${esc(e.op)}">Abrir</button>`:e.rs?`<button type="button" class="lnk" data-rs="${esc(e.rs)}">Ver</button>`:''}</li>`}).join('')}</ul></div>`}).join('')
    :'<p class="empty-ok">No hay eventos en los próximos 7 días.</p>';
}
let homeBound=false;
function homeBind(){
  if(homeBound)return;homeBound=true;
  const n=new Date();if(!calView.y){calView.y=n.getFullYear();calView.m=n.getMonth()}
  calMount($('#homeCal'),{compact:true});
  $('#vHome').addEventListener('click',e=>{
    const op=e.target.closest('#homeAtt [data-op],#homeAgenda [data-op]'),rs=e.target.closest('#homeAtt [data-rs],#homeAgenda [data-rs]');
    if(op)go('op',op.dataset.op);else if(rs)go('rs');
  });
}
OPEN.home=async()=>{
  homeBind();calBind();
  if(!calView.sel)calView.sel=calToday();
  homeRender();calMounts.forEach(calDraw);
  await calLoad();
  homeRender();calRedrawAll();
};
document.addEventListener('DOMContentLoaded',async()=>{calBind();await calLoad();calRedrawAll();if($('#vHome').classList.contains('on'))homeRender()});
