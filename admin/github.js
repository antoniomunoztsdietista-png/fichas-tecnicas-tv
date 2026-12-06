const root='https://api.github.com';
const repo='/repos/antoniomunoztsdietista-png/fichas-tecnicas-tv';
export const MAX_PPTX_MB=30;
export const MAX_PPTX_BYTES=MAX_PPTX_MB*1024*1024;
const seasonValid=season=>season==='invierno'||season==='verano';
const toBase64=bytes=>{
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  let binary='';
  for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(binary);
};
const decode=content=>new TextDecoder().decode(Uint8Array.from(
  atob(content.replace(/\s/g,'')),char=>char.charCodeAt(0)));
const parts=path=>path.split('/').map(encodeURIComponent).join('/');

export function github(token){
  if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw new Error('Introduce un token granular de GitHub.');
  async function call(path,options={}){
    const res=await fetch(root+path,{cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      ...options,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
        'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'}});
    if(!res.ok){
      if(res.status===401)throw new Error('GitHub no acepta la clave. Puede haber caducado o estar revocada.');
      if(res.status===403||res.status===404)throw new Error('Revisa que la clave tenga acceso a fichas-tecnicas-tv y Contents: Read and write.');
      if(res.status===409||res.status===422)throw new Error('GitHub rechazó el cambio. Puede haber otra actualización en curso. Vuelve a intentarlo.');
      throw new Error('GitHub devolvió el error '+res.status+'.');
    }
    return res.json();
  }
  async function configuration(){
    const file=await call(repo+'/contents/config.json?ref=main');
    return {sha:file.sha,config:JSON.parse(decode(file.content))};
  }
  function save(path,sha,content,message){
    return call(repo+'/contents/'+parts(path),{method:'PUT',
      body:JSON.stringify({branch:'main',message,content,...(sha?{sha}:{})})});
  }
  return {
    async connect(){
      const [user,repository]=await Promise.all([call('/user'),call(repo)]);
      if(repository.permissions?.push===false)throw new Error('Esta cuenta no puede editar el repositorio.');
      return user.login;
    },
    async config(){return (await configuration()).config;},
    async activate(season) {
      if(!seasonValid(season))throw new Error('La temporada no es válida.');
      const current=await configuration();
      if(Object.keys(current.config.menus?.[season]||{}).length!==28)throw new Error('La temporada no está configurada.');
      if(current.config.menuActivo===season)return;
      current.config.menuActivo=season;
      const content=toBase64(new TextEncoder().encode(JSON.stringify(current.config,null,2)+'\n'));
      await save('config.json',current.sha,content,'Activar menú de '+season);
    },
    async replace(season,take,file){
      const match=/^semana-([12])\/(lunes|martes|miercoles|jueves|viernes|sabado|domingo)-(comida|cena)$/.exec(take);
      if(!seasonValid(season)||!match)throw new Error('La toma no es válida.');
      if(!file?.size||file.size>MAX_PPTX_BYTES||!/\.pptx$/i.test(file.name))throw new Error('Selecciona un PPTX válido de hasta '+MAX_PPTX_MB+' MB.');
      const bytes=new Uint8Array(await file.arrayBuffer());
      const packageNames=new TextDecoder('latin1').decode(bytes);
      if(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4||
        !packageNames.includes('ppt/presentation.xml')||!packageNames.includes('[Content_Types].xml')){
        throw new Error('El archivo no contiene una presentación PPTX válida.');
      }
      const [,week,day,meal]=match;
      const path='presentaciones/'+season+'/'+(week==='1'?'primera-semana':'segunda-semana')+'/'+day+'/'+meal+'/presentacion.pptx';
      const [current,tree]=await Promise.all([configuration(),call(repo+'/git/trees/main?recursive=1')]);
      if(current.config.menus?.[season]?.[take]?.pptx!==path||tree.truncated)throw new Error('No se pudo verificar la carpeta de la toma.');
      const sha=tree.tree.find(row=>row.type==='blob'&&row.path===path)?.sha;
      await save(path,sha,toBase64(bytes),'Actualizar PowerPoint '+season+' '+take);
    }
  };
}
