const decoder = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
const code = str => new TextEncoder().encode(str);
const escape = text => text.replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function header(length, values) {
  const block = new Uint8Array(length);
  const view = new DataView(block.buffer);
  for (const [offset, value, width] of values) {
    if(width === 4) view.setUint32(offset, value, true);
    else view.setUint16(offset, value, true);
  }
  return block;
}
function zip(entries) {
  const parts = [], directory = [];
  let offset = 0, centralSize = 0;
  for(const [name, {data,crc,size,method}] of Object.entries(entries)){
    const filename=code(name);
    const local=header(30,[[0,0x04034b50,4],[4,20],[8,method],[14,crc,4],[18,data.length,4],[22,size,4],[26,filename.length]]);
    const central=header(46,[[0,0x02014b50,4],[4,20],[6,20],[10,method],[16,crc,4],[20,data.length,4],[24,size,4],[28,filename.length],[42,offset,4]]);
    parts.push(local,filename,data);directory.push(central,filename);
    offset+=local.length+filename.length+data.length;
    centralSize+=central.length+filename.length;
  }
  const count=Object.keys(entries).length;
  return new Blob([...parts,...directory,header(22,[[0,0x06054b50,4],[8,count],[10,count],[12,centralSize,4],[16,offset,4]])],
    {type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL='http://schemas.openxmlformats.org/package/2006/relationships';
const pos=(x,y,w,h)=>'<a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm>';
function box(id,text,x,y,w,h,size,bold=false){
 const paras=text.split('\n').map(line=>'<a:p><a:r><a:rPr lang="es-ES" sz="'+size+'" b="'+Number(bold)+'"><a:solidFill><a:srgbClr val="'+(bold?'FFFFFF':'E6F2EA')+'"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>'+escape(line)+'</a:t></a:r></a:p>').join('');
 return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="Texto '+id+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>'+pos(x,y,w,h)+'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>'+paras+'</p:txBody></p:sp>';
}
function picture(rect){
 const [x,y,w,h]=rect.map(n=>Math.round(n*9525));
 return '<p:pic><p:nvPicPr><p:cNvPr id="5" name="Foto"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="Foto"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+pos(x,y,w,h)+'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
}
const frame = page => {
 const width=page.image?505:1140;
 const ratio=page.image?Math.min(570/page.width,425/page.height):0;
 const w=page.width*ratio,h=page.height*ratio;
 return {width,photo:[630+(570-w)/2,205+(425-h)/2,w,h]};
};
function slide(page,index,seconds){
 const {width,photo}=frame(page);
 return '<p:sld xmlns:p="'+P+'" xmlns:a="'+A+'" xmlns:r="'+R+'"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="102E29"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'+
 box(2,page.title,650000,650000,10900000,1200000,4200,true)+
 box(3,page.body,650000,1850000,Math.round(width*9525),4200000,2700)+
 box(4,'Página '+index,650000,6180000,9000000,600000,1600)+
 (page.image?picture(photo):'')+'</p:spTree></p:cSld><p:transition advClick="0" advTm="'+(seconds*1000)+'"/></p:sld>';
}
export async function makePowerPoint(model, template){
 const entries=Object.fromEntries(Object.entries(template).map(([name,[crc,size,data]])=>[name,{size,crc,data:decoder(data),method:8}]));
 function set(name,data){entries[name]={data,crc:crc32(data),size:data.length,method:0};}
 for(const [i,page] of model.pages.entries()){
   const n=i+1;
   set('ppt/slides/slide'+n+'.xml',code(slide(page,n,model.seconds)));
   let relations='<Relationship Id="Layout" Type="'+R+'/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>';
   if(page.image){
     set('ppt/media/ficha'+n+'.jpg',decoder(page.image.split(',')[1]));
     relations+='<Relationship Id="Foto" Type="'+R+'/image" Target="../media/ficha'+n+'.jpg"/>';
   }
   set('ppt/slides/_rels/slide'+n+'.xml.rels',code('<Relationships xmlns="'+REL+'">'+relations+'</Relationships>'));
 }
 return zip(entries);
}
function shrinkLine(ctx,text,width){
 for(let size=54;size>=24;size-=2){ctx.font='bold '+size+'px Arial';if(ctx.measureText(text).width<=width)break;}
}
function drawBody(ctx,text,width){
 ctx.font='34px Arial';let y=223;
 for(const paragraph of text.split('\n')){
   let line='';
   for(const word of paragraph.split(/\s+/)){
     const next=line?line+' '+word:word;
     if(line&&ctx.measureText(next).width>width){
       if(y>630)return;
       ctx.fillText(line,70,y,width);y+=43;line=word;
     }else line=next;
   }
   if(y>630)return;
   ctx.fillText(line,70,y,width);y+=43;
 }
}
export async function renderPage(canvas,page,index){
 const ctx=canvas.getContext('2d');
 const {width,photo}=frame(page);
 const image=page.image?await loadImage(page.image):null;
 ctx.fillStyle='#102e29';ctx.fillRect(0,0,1280,720);
 ctx.fillStyle='#fff';shrinkLine(ctx,page.title,1140);ctx.fillText(page.title,70,128,1140);
 ctx.fillStyle='#e6f2ea';drawBody(ctx,page.body,width);
 if(image)ctx.drawImage(image,...photo);
 ctx.font='22px Arial';ctx.fillText('Página '+index,70,683);
}
export function loadImage(url){
 return new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('No se pudo leer la imagen.'));image.src=url;
 });
}
export async function makeVideo(model,progress){
 const type=['video/mp4;codecs=avc1.42001f','video/mp4;codecs=avc1','video/mp4'].find(
  candidate=>globalThis.MediaRecorder?.isTypeSupported(candidate));
 if(!type)throw new Error('Este navegador no puede generar vídeo MP4. Prueba en Chrome o Edge de escritorio.');
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
 const pages=[];
 for(const [i,page] of model.pages.entries()){
  const pageCanvas=document.createElement('canvas');pageCanvas.width=1280;pageCanvas.height=720;
  await renderPage(pageCanvas,page,i+1);pages.push(pageCanvas);
 }
 const ctx=canvas.getContext('2d');
 ctx.drawImage(pages[0],0,0);
 const stream=canvas.captureStream(12);
 try{
  return await new Promise((resolve,reject)=>{
   const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:550000});
   const chunks=[];let timer;
   recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
   recorder.onerror=()=>{clearInterval(timer);reject(new Error('No se pudo generar el vídeo.'));};
   recorder.onstop=()=>{clearInterval(timer);resolve(new Blob(chunks,{type:'video/mp4'}));};
   recorder.start();
   const started=performance.now(),duration=model.seconds*pages.length;
   timer=setInterval(()=>{
    const elapsed=(performance.now()-started)/1000;
    if(elapsed>=duration){recorder.stop();return;}
    progress(Math.min(duration,Math.floor(elapsed)),duration);
    ctx.drawImage(pages[Math.floor(elapsed/model.seconds)],0,0);
   },83);
  });
 }finally{stream.getTracks().forEach(track=>track.stop());}
}
