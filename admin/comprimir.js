export const OBJECTIVE_MB=20;
const target=(OBJECTIVE_MB-2)*1000*1000;

export function compressionPlan(duration,width,height){
  if(!Number.isFinite(duration)||duration<=0||width<2||height<2)throw new Error('No se pudo determinar la duración o el tamaño del vídeo.');
  const scale=Math.min(1,1280/width,720/height);
  const bitrate=Math.min(2000000,Math.floor(target*8/duration));
  if(bitrate<60000)throw new Error('El vídeo es demasiado largo para comprimirlo a 20 MB desde el panel.');
  return {width:Math.max(2,2*Math.floor(width*scale/2)),height:Math.max(2,2*Math.floor(height*scale/2)),bitrate};
}

export async function compressMP4(file,progress,signal){
  const media='video/mp4;codecs=';
  const mime=['avc1.42001f','avc1.4d001f','avc1'].map(codec=>media+codec)
    .find(type=>globalThis.MediaRecorder?.isTypeSupported(type));
  if(!mime||!HTMLCanvasElement.prototype.captureStream){
    throw new Error('Este navegador no puede comprimir en MP4 H.264. Prueba en Chrome o Edge de escritorio.');
  }
  const video=document.createElement('video');
  video.muted=true;
  video.playsInline=true;
  video.preload='auto';
  const url=URL.createObjectURL(file);
  let stream,recorder,timer,watchdog;
  const abort=()=>new DOMException('Compresión cancelada.','AbortError');
  try{
    if(signal.aborted)throw abort();
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('El vídeo tardó demasiado en abrirse.')),15000);
      function end(fn,value){
        clearTimeout(timeout);
        signal.removeEventListener('abort',cancel);
        video.onloadeddata=video.onerror=null;
        fn(value);
      }
      const cancel=()=>end(reject,abort());
      signal.addEventListener('abort',cancel,{once:true});
      video.onloadeddata=()=>end(resolve);
      video.onerror=()=>end(reject,new Error('No se pudo abrir el MP4.'));
      video.src=url;
    });
    const plan=compressionPlan(video.duration,video.videoWidth,video.videoHeight);
    const canvas=document.createElement('canvas');
    canvas.width=plan.width;canvas.height=plan.height;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    stream=canvas.captureStream(12);
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:plan.bitrate});
    const result=await new Promise((resolve,reject)=>{
      const chunks=[];
      let lastTime=-1,lastProgress=Date.now();
      function end(fn,value){
        clearInterval(timer);clearInterval(watchdog);
        signal.removeEventListener('abort',cancel);
        video.onended=video.onerror=null;
        fn(value);
      }
      const cancel=()=>end(reject,abort());
      signal.addEventListener('abort',cancel,{once:true});
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onerror=()=>end(reject,new Error('El navegador no pudo grabar el vídeo comprimido.'));
      recorder.onstop=()=>end(resolve,new Blob(chunks,{type:'video/mp4'}));
      video.onended=()=>{if(recorder.state!=='inactive')recorder.stop();};
      video.onerror=()=>end(reject,new Error('La reproducción del vídeo se interrumpió.'));
      try{
        recorder.start(1500);
        timer=setInterval(()=>{
          if(video.currentTime!==lastTime){
            lastTime=video.currentTime;lastProgress=Date.now();
          }
          if(video.readyState>=2)ctx.drawImage(video,0,0,canvas.width,canvas.height);
          progress(Math.min(.99,video.currentTime/video.duration));
        },83);
        watchdog=setInterval(()=>{
          if(Date.now()-lastProgress>20000)end(reject,new Error('La compresión se detuvo. Mantén esta pestaña visible y vuelve a intentarlo.'));
        },5000);
        video.play().catch(()=>end(reject,new Error('No se pudo iniciar el vídeo para comprimirlo.')));
      }catch(error){end(reject,error);}
    });
    if(!result.size||result.size>=OBJECTIVE_MB*1000*1000){
      throw new Error('El resultado no ha quedado por debajo de 20 MB. Se conserva el vídeo original.');
    }
    return new File([result],file.name.replace(/\.mp4$/i,'-comprimido.mp4'),{type:'video/mp4'});
  }finally{
    clearInterval(timer);clearInterval(watchdog);
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    stream?.getTracks().forEach(track=>track.stop());
    video.pause();
    video.removeAttribute('src');video.load();
    URL.revokeObjectURL(url);
  }
}
