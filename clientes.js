/* DOWIE · Clientes: empresa, dueño, cédula, RNC, dirección, correo y teléfono */
let cliEdit=null,cliBound=false,cliQ='';
const cliLabel={name:'Empresa',owner:'Nombre del dueño',cedula:'Cédula',rnc:'RNC',address:'Dirección',email:'Correo',phone:'Teléfono'};
const cliSlug=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const cliFold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

function cliRows(){
  const q=cliFold(cliQ).trim(),dg=q.replace(/\D/g,'');
  return cliAll().filter(c=>{
    if(!q)return true;
    return CLI_F.some(k=>cliFold(c[k]).includes(q))||(dg.length>=4&&CLI_F.some(k=>String(c[k]||'').replace(/\D/g,'').includes(dg)));
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
function cliRender(){
  const L=cliRows(),cell=(v,cls)=>`<td${cls?` class="${cls}"`:''}>${v?esc(v):'<span class="nil">—</span>'}</td>`;
  $('#cliBody').innerHTML=L.length?L.map(c=>`<tr data-id="${esc(c.id)}" style="cursor:pointer" title="Clic para editar">${cell(c.name,'c-n')}${cell(c.owner)}${cell(c.cedula)}${cell(c.rnc)}${cell(c.address,'c-a')}${cell(c.email)}${cell(c.phone)}<td><button type="button" class="btn gh sm" data-edit="${esc(c.id)}">Editar</button></td></tr>`).join('')
   :`<tr><td colspan="8" class="empty">${cliAll().length?'Ningún cliente coincide con la búsqueda.':'Aún no hay clientes. Agrega el primero con «Nuevo cliente».'}</td></tr>`;
  $('#cliCount').textContent=cliAll().length+' clientes';
}
function cliOpen(id){
  const c=id?siClients.find(x=>x.id===id):null;cliEdit=c?c.id:null;
  $('#cliPTitle').textContent=c?'Editar cliente':'Nuevo cliente';
  const v=c||{};
  [['cliName','name'],['cliOwner','owner'],['cliCedula','cedula'],['cliRnc','rnc'],['cliPhone','phone'],['cliEmail','email'],['cliAddress','address']].forEach(([i,k])=>$('#'+i).value=v[k]||'');
  $('#cliDel').style.display=c?'':'none';
  $('#cliPanel').classList.add('on');$('#cliPanel').scrollIntoView({behavior:'smooth',block:'start'});$('#cliName').focus();
}
function cliClose(){$('#cliPanel').classList.remove('on');cliEdit=null}
async function cliSaveForm(){
  const name=$('#cliName').value.trim().toUpperCase();
  if(!name)return toast('Escribe el nombre de la empresa');
  const dup=siClients.find(c=>c.id!==cliEdit&&cliSlug(c.name)===cliSlug(name)&&!siLsGet(CLI_DEL).includes(c.id));
  if(dup)return toast(`Ya existe el cliente ${dup.name}`);
  const old=cliEdit?siClients.find(x=>x.id===cliEdit):null;
  let id=cliEdit||cliSlug(name)||'cliente'+Date.now().toString(36);
  if(!cliEdit&&siClients.some(c=>c.id===id))id+='-'+Date.now().toString(36).slice(-3);
  const c=cliC(id,name,$('#cliRnc').value.trim(),{owner:$('#cliOwner').value.trim().toUpperCase(),cedula:$('#cliCedula').value.trim(),address:$('#cliAddress').value.trim(),email:$('#cliEmail').value.trim(),phone:$('#cliPhone').value.trim()});
  /* guardar: local siempre; nube si hay Supabase */
  const i=siClients.findIndex(x=>x.id===id);if(i>=0)siClients[i]=c;else siClients.push(c);
  const ex=siLsGet(SI_LSC).filter(x=>x.id!==id);ex.push(c);siLsSet(SI_LSC,ex);
  siLsSet(CLI_DEL,siLsGet(CLI_DEL).filter(x=>x!==id));
  if(REMOTE){
    try{await siUpsert('clientes',Object.assign({},c,{created_at:(old&&old.created_at)||Date.now()}))}
    catch(e){
      try{await siUpsert('clientes',{id:c.id,name:c.name,rnc:c.rnc,created_at:Date.now()});toast('Guardado, pero los datos nuevos solo quedaron en este navegador: falta ejecutar supabase-clientes.sql en Supabase')}
      catch(e2){toast('Guardado solo en este navegador (no hubo conexión con Supabase)')}
      cliClose();cliRender();renderCtClients();if(siLoaded)siRender();return;
    }
  }
  toast('Cliente guardado');cliClose();cliRender();renderCtClients();if(siLoaded)siRender();
}
async function cliDelete(){
  const c=siClients.find(x=>x.id===cliEdit);if(!c)return;
  if(!confirm(`¿Eliminar a ${c.name}? Las cotizaciones y SI ya guardados no cambian.`))return;
  siClients=siClients.filter(x=>x.id!==c.id);
  siLsSet(SI_LSC,siLsGet(SI_LSC).filter(x=>x.id!==c.id));
  siLsSet(CLI_DEL,siLsGet(CLI_DEL).concat(c.id));
  if(REMOTE){try{await siDelete('clientes',c.id)}catch(e){}}
  toast('Cliente eliminado');cliClose();cliRender();renderCtClients();if(siLoaded)siRender();
}
function cliCsv(){
  const q=v=>'"'+String(v||'').replace(/"/g,'""')+'"';
  const rows=[CLI_F.map(k=>q(cliLabel[k])).join(',')].concat(cliRows().map(c=>CLI_F.map(k=>q(c[k])).join(',')));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.download='Clientes_DOWIE.csv';document.body.appendChild(a);a.click();a.remove();
}
function cliBind(){
  if(cliBound)return;cliBound=true;
  $('#cliNew').onclick=()=>cliOpen(null);
  $('#cliCancel').onclick=cliClose;$('#cliSave').onclick=cliSaveForm;$('#cliDel').onclick=cliDelete;$('#cliCsv').onclick=cliCsv;
  $('#cliSearch').addEventListener('input',e=>{cliQ=e.target.value;cliRender()});
  $('#cliBody').addEventListener('click',e=>{const r=e.target.closest('tr[data-id]');if(r)cliOpen(r.dataset.id)});
  $('#cliPanel').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')cliSaveForm()});
}
OPEN.cli=()=>{cliBind();cliRender()};
