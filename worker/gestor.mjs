const ORIGIN = 'https://antoniomunoztsdietista-png.github.io';
const REPO = 'https://api.github.com/repos/antoniomunoztsdietista-png/fichas-tecnicas-tv';
const MAX = 20 * 1024 * 1024;
const SEASONS = new Set(['invierno','verano']);
const TAKE = /^semana-([12])\/(lunes|martes|miercoles|jueves|viernes|sabado|domingo)-(comida|cena)$/;

class HttpError extends Error {
  constructor(status, message){super(message);this.status=status;}
}
const headers = {
  'Access-Control-Allow-Origin':ORIGIN,
  'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type,X-Panel-Key',
  'Cache-Control':'no-store',
  'Content-Type':'application/json; charset=utf-8',
  'X-Content-Type-Options':'nosniff'
};
const response = (data,status=200) => Response.json(data,{status,headers});
function matchKey(input, secret) {
  if(!secret || !input || !/^[a-f0-9]{32,128}$/.test(secret) || input.length!==secret.length) return false;
  let difference=0;
  for(let i=0;i<secret.length;i++) difference|=input.charCodeAt(i)^secret.charCodeAt(i);
  return difference===0;
}
async function github(env,path,method='GET',body){
  const res = await fetch(REPO+path,{
    method,redirect:'error',
    headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GITHUB_TOKEN,
      'User-Agent':'fichas-tecnicas-tv','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},
    body:body===undefined?undefined:JSON.stringify(body)
  });
  if(!res.ok){
    if(res.status===409||res.status===422) throw new HttpError(409,'Hubo otro cambio o GitHub rechazó el guardado. Vuelve a intentarlo.');
    throw new HttpError(502,'GitHub no pudo completar la operación. Código '+res.status+'.');
  }
  return res.json();
}
async function snapshot(env){
  const parent=(await github(env,'/git/ref/heads/main')).object.sha;
  const file=await github(env,'/contents/config.json?ref='+parent);
  const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),char=>char.charCodeAt(0));
  return {parent,config:JSON.parse(new TextDecoder().decode(bytes))};
}
function paths(season,take) {
  const match=TAKE.exec(take);
  if(!SEASONS.has(season)||!match)throw new HttpError(400,'La carpeta de destino no es válida.');
  const [,week,day,meal]=match;
  return 'presentaciones/'+season+'/'+(week==='1'?'primera-semana':'segunda-semana')+'/'+day+'/'+meal+'/presentacion.';
}
async function encoded(file,ext) {
  if(!(file instanceof File) || !file.size || file.size>MAX || !file.name.toLowerCase().endsWith('.'+ext)){
    throw new HttpError(400,'Selecciona un archivo '+ext.toUpperCase()+' válido de hasta 20 MB.');
  }
  const bytes=new Uint8Array(await file.arrayBuffer());
  const good=ext==='pptx'? bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4:
    bytes[4]===102&&bytes[5]===116&&bytes[6]===121&&bytes[7]===112;
  if(!good)throw new HttpError(400,'El contenido del archivo no corresponde a '+ext.toUpperCase()+'.');
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  let binary='';
  for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(binary);
}
async function save(env,parent,entries,message){
  const git=await github(env,'/git/commits/'+parent);
  const tree=await github(env,'/git/trees','POST',{base_tree:git.tree.sha,tree:entries});
  const commit=await github(env,'/git/commits','POST',{message,tree:tree.sha,parents:[parent]});
  await github(env,'/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
}
async function handle(request,env){
  const {pathname}=new URL(request.url);
  if(request.headers.get('Origin')!==ORIGIN)return response({error:'Origen no autorizado.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!env.GITHUB_TOKEN||!env.PANEL_KEY)return response({error:'El servicio de publicación aún no está configurado.'},503);
  if(!matchKey(request.headers.get('X-Panel-Key'),env.PANEL_KEY))return response({error:'El enlace de edición no es válido.'},403);
  if(request.method==='GET'&&pathname==='/estado')return response((await snapshot(env)).config);
  if(request.method!=='POST'||!['/temporada','/ficha','/retirar'].includes(pathname))return response({error:'Operación desconocida.'},404);
  const length=Number(request.headers.get('Content-Length'));
  if(!Number.isSafeInteger(length)||length<=0||length>(pathname==='/ficha'?2*MAX+2097152:2048)){
    return response({error:'El tamaño de la solicitud supera el límite.'},413);
  }
  const {parent,config}=await snapshot(env);
  if(pathname==='/temporada'){
    const {season}=await request.json();
    if(!SEASONS.has(season)||Object.keys(config.menus?.[season]||{}).length!==28) {
      return response({error:'El menú no está disponible.'},400);
    }
    if(config.menuActivo===season)return response({ok:true});
    config.menuActivo=season;
    await save(env,parent,[{path:'config.json',mode:'100644',type:'blob',
      content:JSON.stringify(config,null,2)+'\n'}],'Activar menú de '+season);
    return response({ok:true});
  }
  if(pathname==='/retirar'){
    const {season,take}=await request.json();
    const prefix=paths(season,take);
    if(!config.menus?.[season]?.[take])return response({error:'La toma no está configurada.'},400);
    const lookup=await fetch(REPO+'/contents/'+prefix+'mp4?ref='+parent,{
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GITHUB_TOKEN,
        'User-Agent':'fichas-tecnicas-tv'},redirect:'error'
    });
    if(lookup.status===404)return response({ok:true});
    if(!lookup.ok)throw new HttpError(502,'No se pudo comprobar el vídeo.');
    await lookup.body?.cancel();
    await save(env,parent,[{path:prefix+'mp4',mode:'100644',type:'blob',sha:null}],
      'Retirar vídeo '+season+' '+take);
    return response({ok:true});
  }
  const files=await request.formData();
  const season=files.get('season'),take=files.get('take');
  const prefix=paths(season,take);
  if(!config.menus?.[season]?.[take])return response({error:'La toma no está configurada.'},400);
  const modelText=files.get('model');
  let model;
  if(modelText!==null){
    if(typeof modelText!=='string'||modelText.length>1800000||!files.has('mp4')||!files.has('pptx')){
      throw new HttpError(400,'El borrador no cumple los límites del editor.');
    }
    model=JSON.parse(modelText);
    if(!Number.isInteger(model?.seconds)||model.seconds<5||model.seconds>60||
      !Array.isArray(model.pages)||model.pages.length!==2||!model.pages.every(page=>
        typeof page?.title==='string'&&page.title.length<=80&&typeof page.body==='string'&&page.body.length<=450&&
        (page.image===null||(typeof page.image==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(page.image)&&
          Number.isInteger(page.width)&&page.width>0&&page.width<=1000&&Number.isInteger(page.height)&&page.height>0&&page.height<=1000)))){
      throw new HttpError(400,'Las páginas de la ficha no son válidas.');
    }
  }
  const entries=[];
  for(const ext of ['pptx','mp4']){
    if(!files.has(ext))continue;
    const content=await encoded(files.get(ext),ext);
    const blob=await github(env,'/git/blobs','POST',{encoding:'base64',content});
    entries.push({path:prefix+ext,mode:'100644',type:'blob',sha:blob.sha});
  }
  if(!entries.length)return response({error:'Selecciona algún archivo.'},400);
  if(model){
    entries.push({path:prefix+'editor.json',mode:'100644',type:'blob',content:JSON.stringify(model)+'\n'});
  }else if(files.has('pptx')){
    const draft=await fetch(REPO+'/contents/'+prefix+'editor.json?ref='+parent,{
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GITHUB_TOKEN,
        'User-Agent':'fichas-tecnicas-tv'},redirect:'error'
    });
    if(draft.ok){
      await draft.body?.cancel();
      entries.push({path:prefix+'editor.json',mode:'100644',type:'blob',sha:null});
    }else if(draft.status!==404)throw new HttpError(502,'No se pudo comprobar el borrador anterior.');
  }
  await save(env,parent,entries,'Actualizar ficha '+season+' '+take);
  return response({ok:true});
}
export default {
  async fetch(request,env) {
    try{return await handle(request,env);}
    catch(error){
      if(error instanceof HttpError)return response({error:error.message},error.status);
      if(error instanceof SyntaxError||error instanceof TypeError)return response({error:'La solicitud no se pudo procesar.'},400);
      return response({error:'No se pudo completar la publicación.'},502);
    }
  }
};
