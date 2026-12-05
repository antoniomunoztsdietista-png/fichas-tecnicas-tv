const $ = id => document.getElementById(id);
const days = Object.entries({lunes:'Lunes',martes:'Martes',miercoles:'Miércoles',jueves:'Jueves',viernes:'Viernes',sabado:'Sábado',domingo:'Domingo'});
const seasons = [['invierno','Invierno'],['verano','Verano']];
const source = 'https://github.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/blob/main/';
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
    actions.append(link,preview,edit);article.append(node('h3',title),actions);return article;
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
  $('connection').textContent=endpoint?'Enlace de edición habilitado.':'Vista de fichas. Para publicar cambios, abre el enlace de edición.';
}).catch(async error=>{
  $('connection').textContent=error.message;
  if(endpoint){endpoint=null;await refresh().catch(()=>{});}
});
