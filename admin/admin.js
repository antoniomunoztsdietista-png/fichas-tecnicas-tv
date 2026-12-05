import {loadImage,makePowerPoint,makeVideo} from './ficha.mjs';
const $ = id => document.getElementById(id);
const days = Object.entries({lunes:'Lunes',martes:'Martes',miercoles:'Miércoles',jueves:'Jueves',viernes:'Viernes',sabado:'Sábado',domingo:'Domingo'});
const seasons = [['invierno','Invierno'],['verano','Verano']];
const source = 'https://raw.githubusercontent.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/main/';
const settings = new URLSearchParams(location.hash.slice(1));
let endpoint = settings.get('servicio');
let key = settings.get('enlace');
let config, season, week = 1, day = 'lunes', meal, busy = false;
let editorContext, editing = false, template;
if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.workers\.dev\/?$/i.test(endpoint || '') ||
    !/^[a-f0-9]{32,128}$/i.test(key || '')) endpoint = null;
const name = code => seasons.find(([item]) => item === code)?.[1] || code;
const node = (tag,text) => {const e=document.createElement(tag);e.textContent=text;return e;};

async function read(path, options) {
  const response = await fetch(path,{cache:'no-store',redirect:'error',...options});
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Error HTTP '+response.status);
  }
  return response.json();
}
function request(path, options={}) {
  return read(endpoint.replace(/\/$/,'')+path,{...options,headers:{
    ...options.headers,'X-Panel-Key':key
  }});
}
async function refresh(){
  config = await (endpoint ? request('/estado') : read('../config.json'));
  season ||= config.menuActivo;
  render();
}
function choices(id, items, selected, setter) {
  $(id).replaceChildren(...items.map(([value,label])=>{
    const button = node('button',label);
    button.type='button';
    button.setAttribute('aria-pressed',String(value === selected));
    button.onclick=()=>{setter(value);render();};
    return button;
  }));
}
function takeKey(value){ return 'semana-'+week+'/'+day+'-'+value; }
function render(){
  $('active').textContent='Menú en GitHub: '+name(config.menuActivo);
  $('activate').textContent='Activar '+name(season);
  $('activate').disabled=!endpoint||busy||season===config.menuActivo;
  choices('seasons',seasons,season,value=>season=value);
  choices('weeks',[[1,'Primera semana'],[2,'Segunda semana']],week,value=>week=value);
  choices('days',days,day,value=>day=value);
  $('takes').replaceChildren(...['comida','cena'].map(value=>{
    const title = value === 'comida' ? 'Comida' : 'Cena';
    const entry = config.menus[season][takeKey(value)];
    const article=node('article','');
    const actions=node('div',''); actions.className='actions';
    const link=node('a','PowerPoint');link.className='file-link';
    link.href=source+entry.pptx;link.target='_blank';link.rel='noopener';
    const preview=node('button','Ver vídeo publicado');
    preview.onclick=()=>{
      if(article.querySelector('video')) return;
      const video=document.createElement('video');video.controls=true;
      video.playsInline=true;video.src='../'+entry.mp4+'?vista='+Date.now();
      article.append(video);
    };
    const edit=node('button','Reemplazar ficha');edit.disabled=!endpoint||busy;
    edit.onclick=()=>{
      meal=value;
      $('upload').reset();$('upload-status').textContent='';
      $('edit-heading').textContent=title+' · '+days.find(x=>x[0]===day)[1];
      $('dialog').showModal();
    };
    const build=node('button','Editar ficha');build.onclick=()=>openEditor(value,title);
    const remove=node('button','Retirar vídeo');remove.disabled=!endpoint||busy;
    remove.onclick=()=>{
      if(!confirm('¿Retirar el vídeo de '+title+'? La tele mostrará un aviso hasta que publiques otro.'))return;
      write(()=>request('/retirar',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({season,take:takeKey(value)})}));
    };
    actions.append(build,link,preview,edit,remove);article.append(node('h3',title),actions);return article;
  }));
}
function show(message){$('status').textContent=message;$('status').hidden=false;}
async function write(action,status){
  if(busy||!endpoint) return;
  busy=true;render();
  for(const control of $('upload').querySelectorAll('button,input')) control.disabled=true;
  try {
    await action();
    $('dialog').close();
    show('Cambios guardados. GitHub publicará la actualización en la TV.');
    await refresh().catch(()=>{});
  } catch(error) {
    if(status) status.textContent=error.message;
    else show(error.message);
  } finally {
    busy=false;
    for(const control of $('upload').querySelectorAll('button,input')) control.disabled=false;
    render();
  }
}
$('activate').onclick=()=>{
  const selected=season;
  if(!confirm('¿Activar '+name(selected)+' en la televisión?')) return;
  write(()=>request('/temporada',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({season:selected})}));
};
$('cancel').onclick=()=>$('dialog').close();
$('dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('upload').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData();
  data.set('season',season);data.set('take',takeKey(meal));
  const files=['mp4','pptx'].map(ext=>[ext,$(ext).files[0]]).filter(([,file])=>file);
  if(!files.length){$('upload-status').textContent='Selecciona al menos un archivo.';return;}
  if(files.some(([,file])=>file.size>20*1024*1024)){
    $('upload-status').textContent='Cada archivo debe ocupar como máximo 20 MB.';return;
  }
  for(const [ext,file] of files) data.set(ext,file);
  $('upload-status').textContent='Subiendo archivos…';
  write(()=>request('/ficha',{method:'POST',body:data}),$('upload-status'));
};
refresh().then(()=>{
  $('connection').textContent=endpoint?'Enlace de edición habilitado.':'Editor habilitado. Puedes guardar borradores y descargar fichas. Para publicar en la TV hace falta conectar el servicio de publicación.';
}).catch(async error=>{
  $('connection').textContent=error.message;
  if(endpoint){endpoint=null;await refresh().catch(()=>{});}
});

function editorKey(context){
  return 'ficha-tv:'+context.season+'/'+context.take;
}
async function openEditor(value,title){
  if(editing)return;
  const context={season,take:takeKey(value),title};
  editing=true;
  const local=localStorage.getItem(editorKey(context));
  let model;
  if(local){try{model=JSON.parse(local);}catch{localStorage.removeItem(editorKey(context));}}
  if(!model){
    const entry=config.menus[context.season][context.take];
    model=await read('../'+entry.mp4.replace(/\.mp4$/,'.editor.json')).catch(()=>null);
  }
  editorContext=context;
  model ||= {seconds:60,pages:[{title,body:''},{title,body:''}]};
  $('seconds').value=model.seconds;
  $('editor-heading').textContent='Editar '+title+' · '+days.find(x=>x[0]===day)[1];
  $('editor-note').textContent=endpoint?'':'La publicación todavía necesita que se active el servicio de edición.';
  $('publish-editor').disabled=!endpoint;
  $('pages').replaceChildren(...model.pages.map((page,index)=>{
    const fieldset=node('fieldset','');
    fieldset.append(node('legend','Página '+(index+1)));
    const input=node('input','');input.value=page.title;input.maxLength=80;input.className='page-title';
    const body=node('textarea','');body.value=page.body;body.maxLength=450;body.className='page-body';
    const file=node('input','');file.type='file';file.accept='image/*';
    const photo=node('img','');photo.alt='Foto de la ficha';photo.hidden=!page.image;
    if(page.image)photo.src=page.image;
    photo.dataset.width=page.width||0;photo.dataset.height=page.height||0;
    const remove=node('button','Quitar foto');remove.type='button';remove.disabled=!page.image;
    remove.onclick=()=>{photo.removeAttribute('src');photo.hidden=true;remove.disabled=true;file.value='';};
    file.onchange=async()=>{
      if(!file.files[0])return;
      const url=URL.createObjectURL(file.files[0]);
      try{
        const image=await loadImage(url);
        const ratio=Math.min(1,1000/Math.max(image.naturalWidth,image.naturalHeight));
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
        canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
        const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        photo.src=canvas.toDataURL('image/jpeg',.84);photo.hidden=false;
        photo.dataset.width=canvas.width;photo.dataset.height=canvas.height;remove.disabled=false;
      }catch(error){$('editor-note').textContent=error.message;}finally{URL.revokeObjectURL(url);}
    };
    for(const [labelText,element] of [['Título',input],['Texto',body],['Foto',file]]){
      const label=node('label',labelText);label.append(element);fieldset.append(label);
    }
    fieldset.append(photo,remove);
    return fieldset;
  }));
  editing=false;
  $('editor').showModal();
}
function modelFromForm(){
  if(!$('edit-form').reportValidity())throw new Error('Introduce un tiempo válido.');
  return {seconds:Number($('seconds').value),pages:[...$('pages').children].map(fieldset=>{
    const photo=fieldset.querySelector('img');
    return {title:fieldset.querySelector('.page-title').value,body:fieldset.querySelector('.page-body').value,
      image:photo.getAttribute('src')||null,width:Number(photo.dataset.width),height:Number(photo.dataset.height)};
  })};
}
function storeDraft(model){
  try{localStorage.setItem(editorKey(editorContext),JSON.stringify(model));return true;}
  catch{return false;}
}
function download(blob,filename){
  const href=URL.createObjectURL(blob),link=node('a','');link.href=href;link.download=filename;
  link.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
async function runEditor(action){
  if(editing)return;
  editing=true;
  const controls=[...$('edit-form').querySelectorAll('button,input,textarea')];
  const states=controls.map(control=>control.disabled);
  try{
    const model=modelFromForm();
    controls.forEach(control=>control.disabled=true);
    await action(model);
  }catch(error){$('editor-note').textContent=error.message;}
  finally{editing=false;controls.forEach((control,i)=>control.disabled=states[i]);}
}
async function ppt(model){
  template ||= await read('plantilla-pptx.json');
  return makePowerPoint(model,template);
}
function video(model){
  return makeVideo(model,(now,total)=>{
    $('editor-note').textContent='Generando MP4 · '+now+' de '+total+' segundos. Mantén esta pestaña abierta.';
  });
}
$('editor').addEventListener('cancel',e=>{if(editing)e.preventDefault();});
$('close-editor').onclick=()=>$('editor').close();
$('save-draft').onclick=()=>runEditor(async model=>{
  $('editor-note').textContent=storeDraft(model)?'Borrador guardado en este navegador.':'No se pudo guardar en el navegador. Descarga los archivos para conservarlos.';
});
$('download-pptx').onclick=()=>runEditor(async model=>{
  download(await ppt(model),'presentacion.pptx');$('editor-note').textContent='PowerPoint generado.';
});
$('download-video').onclick=()=>runEditor(async model=>{
  download(await video(model),'presentacion.mp4');$('editor-note').textContent='Vídeo generado.';
});
$('edit-form').onsubmit=event=>{
  event.preventDefault();
  if(!endpoint)return;
  runEditor(async model=>{
    storeDraft(model);
    const powerPoint=await ppt(model),mp4=await video(model);
    const form=new FormData();
    form.set('season',editorContext.season);form.set('take',editorContext.take);
    form.set('pptx',powerPoint,'presentacion.pptx');form.set('mp4',mp4,'presentacion.mp4');
    form.set('model',JSON.stringify(model));
    $('editor-note').textContent='Publicando ficha…';
    await request('/ficha',{method:'POST',body:form});
    localStorage.removeItem(editorKey(editorContext));
    $('editor').close();show('Ficha guardada. GitHub publicará la actualización en la TV.');
  });
};
