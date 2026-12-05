const $ = id => document.getElementById(id);
const days = Object.entries({lunes:'Lunes',martes:'Martes',miercoles:'Miércoles',jueves:'Jueves',viernes:'Viernes',sabado:'Sábado',domingo:'Domingo'});
const seasons = [['invierno','Invierno'],['verano','Verano']];
const source = 'https://raw.githubusercontent.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/main/';
const settings = new URLSearchParams(location.hash.slice(1));
let endpoint = settings.get('servicio');
let key = settings.get('enlace');
let config, season, week = 1, day = 'lunes', meal, busy = false;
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
  $('active').textContent='Temporada seleccionada para la TV: '+name(config.menuActivo);
  $('activate').textContent=season===config.menuActivo?'Temporada activa':'Activar '+name(season);
  $('activate').disabled=!endpoint||busy||season===config.menuActivo;
  choices('seasons',seasons,season,value=>season=value);
  choices('weeks',[[1,'Primera semana'],[2,'Segunda semana']],week,value=>week=value);
  choices('days',days,day,value=>day=value);
  $('takes').replaceChildren(...['comida','cena'].map(value=>{
    const title = value === 'comida' ? 'Comida' : 'Cena';
    const entry = config.menus[season][takeKey(value)];
    const article=node('article','');
    const actions=node('div',''); actions.className='actions';
    const powerPoint=node('button','Descargar PowerPoint');
    powerPoint.onclick=()=>downloadFile(powerPoint,source+entry.pptx,'presentacion.pptx');
    const movie=node('button','Descargar vídeo');
    movie.onclick=()=>downloadFile(movie,'../'+entry.mp4,'presentacion.mp4');
    const edit=node('button','Reemplazar vídeo');edit.disabled=!endpoint||busy;
    edit.onclick=()=>{
      meal=value;
      $('upload').reset();$('upload-status').textContent='';
      $('edit-heading').textContent=title+' · '+days.find(x=>x[0]===day)[1];
      $('dialog').showModal();
    };
    actions.append(powerPoint,movie,edit);article.append(node('h3',title),actions);return article;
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
  if(!confirm('¿Activar '+name(selected)+' en la televisión?'))return;
  write(()=>request('/temporada',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({season:selected})}));
};
$('cancel').onclick=()=>$('dialog').close();
$('dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('upload').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData();
  data.set('season',season);data.set('take',takeKey(meal));
  const file=$('mp4').files[0];
  if(!file || !/\.mp4$/i.test(file.name)){$('upload-status').textContent='Selecciona un vídeo MP4.';return;}
  if(file.size>20*1024*1024){$('upload-status').textContent='El vídeo debe ocupar como máximo 20 MB.';return;}
  data.set('mp4',file);
  $('upload-status').textContent='Subiendo vídeo…';
  write(()=>request('/ficha',{method:'POST',body:data}),$('upload-status'));
};
refresh().then(()=>{
  $('connection').textContent=endpoint?'Enlace de edición habilitado.':'Puedes descargar los archivos. Para reemplazar vídeos o cambiar la temporada, abre el enlace de edición.';
}).catch(async error=>{
  $('connection').textContent=error.message;
  if(endpoint){endpoint=null;await refresh().catch(()=>{});}
});

async function downloadFile(button,url,filename){
  button.disabled=true;
  try {
    const response=await fetch(url,{cache:'no-store',redirect:'error'});
    if(!response.ok)throw new Error('El archivo no está disponible.');
    const content=await response.blob();
    const href=URL.createObjectURL(content);
    const link=node('a','');
    link.href=href;link.download=filename;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }catch(error){show('No se pudo descargar '+filename+'. '+error.message);}
  finally{button.disabled=false;}
}
