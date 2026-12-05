import {compressMP4,OBJECTIVE_MB} from './comprimir.js';
import {github,MAX_VIDEO_BYTES,MAX_VIDEO_MB} from './github.js';
const $ = id => document.getElementById(id);
$('video-limit').textContent='Sube un MP4 de hasta '+MAX_VIDEO_MB+' MB. El panel lo guardará con el nombre correcto.';
const days = Object.entries({lunes:'Lunes',martes:'Martes',miercoles:'Miércoles',jueves:'Jueves',viernes:'Viernes',sabado:'Sábado',domingo:'Domingo'});
const seasons = [['invierno','Invierno'],['verano','Verano']];
const source = 'https://raw.githubusercontent.com/antoniomunoztsdietista-png/fichas-tecnicas-tv/main/';
let compressedFile, compression;
let client, config, season, week=1, day='lunes', meal, busy=false;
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
async function refresh(){
  config = await (client ? client.config() : read('../config.json'));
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
  $('activate').disabled=!client||busy||season===config.menuActivo;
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
    const edit=node('button','Reemplazar vídeo');edit.disabled=!client||busy;
    edit.onclick=()=>{
      meal=value;
      $('upload').reset();compressedFile=null;$('compress').disabled=true;$('upload-status').textContent='';
      $('edit-heading').textContent=title+' · '+days.find(x=>x[0]===day)[1];
      $('dialog').showModal();
    };
    actions.append(powerPoint,movie,edit);article.append(node('h3',title),actions);return article;
  }));
}
function show(message){$('status').textContent=message;$('status').hidden=false;}
async function write(action,status){
  if(busy||!client) return;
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
    $('compress').disabled=!$('mp4').files[0]||Boolean(compressedFile);
    render();
  }
}
$('activate').onclick=()=>{
  const selected=season;
  if(!confirm('¿Activar '+name(selected)+' en la televisión?'))return;
  write(()=>client.activate(selected));
};
$('cancel').onclick=()=>{
  if(compression)compression.abort();
  else $('dialog').close();
};
$('mp4').onchange=()=>{
  compressedFile=null;
  $('compress').disabled=!$('mp4').files[0];
  $('upload-status').textContent='';
};
$('compress').onclick=async()=>{
  if(busy||compression)return;
  const source=$('mp4').files[0];
  if(!source || !/\.mp4$/i.test(source.name)){$('upload-status').textContent='Selecciona un MP4.';return;}
  if(source.size<OBJECTIVE_MB*1000*1000){
    $('upload-status').textContent='Este MP4 ya está por debajo de 20 MB.';return;
  }
  compression=new AbortController();
  const confirmButton=$('upload').querySelector('button[type=submit]');
  $('mp4').disabled=$('compress').disabled=confirmButton.disabled=true;
  $('cancel').textContent='Cancelar compresión';
  $('upload-status').textContent='Preparando la compresión…';
  let previous=-1;
  try{
    compressedFile=await compressMP4(source,fraction=>{
      const percent=Math.floor(fraction*100);
      if(percent!==previous){
        previous=percent;
        $('upload-status').textContent='Comprimiendo · '+percent+' %. Mantén esta pestaña visible.';
      }
    },compression.signal);
    $('upload-status').textContent='Vídeo comprimido: '+(compressedFile.size/1000000).toFixed(1)+' MB. Pulsa Publicar cambios para enviarlo a la TV.';
  }catch(error){$('upload-status').textContent=error.message;}
  finally{
    compression=null;
    $('mp4').disabled=confirmButton.disabled=false;
    $('compress').disabled=Boolean(compressedFile);
    $('cancel').textContent='Cancelar';
  }
};
$('dialog').addEventListener('cancel',e=>{if(busy||compression)e.preventDefault();});
$('upload').onsubmit=event=>{
  event.preventDefault();
  if(compression)return;
  const file=compressedFile||$('mp4').files[0];
  if(!file || !/\.mp4$/i.test(file.name)){$('upload-status').textContent='Selecciona un vídeo MP4.';return;}
  if(file.size>MAX_VIDEO_BYTES){$('upload-status').textContent='El vídeo debe ocupar como máximo '+MAX_VIDEO_MB+' MB.';return;}
  $('upload-status').textContent='Subiendo vídeo…';
  write(()=>client.replace(season,takeKey(meal),file),$('upload-status'));
};
$('access').onsubmit=async event=>{
  event.preventDefault();
  if(busy)return;
  const input=$('token');
  let candidate;
  busy=true;
  const connect=$('access').querySelector('button');
  connect.disabled=true;
  try {
    candidate=github(input.value.trim());
    input.value='';
    $('connection').textContent='Comprobando la clave…';
    const username=await candidate.connect();
    config=await candidate.config();
    client=candidate;
    season ||= config.menuActivo;
    $('access').hidden=true;
    $('disconnect').hidden=false;
    $('connection').textContent='Conectado como '+username+'.';
  }catch(error){
    input.value='';
    $('connection').textContent=error.message;
  }finally{
    busy=false;connect.disabled=false;
    if(config)render();
  }
};
$('disconnect').onclick=()=>{
  if(busy)return;
  client=null;
  $('access').hidden=false;
  $('disconnect').hidden=true;
  $('connection').textContent='Introduce tu clave para editar.';
  if(config)render();
};
refresh().then(()=>{
  if(!client&&!busy)$('connection').textContent='Introduce tu clave para reemplazar vídeos o cambiar la temporada.';
}).catch(error=>{if(!client&&!busy)$('connection').textContent=error.message;});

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
