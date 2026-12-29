import {$,toast,download} from './app.js';
import {time,validRange,clamp,wav,trimChannel} from './engine.js';
export function initAudio(){
  let buffer=null,ctx=null,source=null,worker=null,cancelWorker=null,revision=0,cache=null,busy=false,name='audio',drag=null;
  const wave=$('#waveform'),w=wave.width,h=wave.height;
  const status=s=>$('#audio-status').textContent=s;
  function context(){return ctx??=new (window.AudioContext||window.webkitAudioContext)();}
  const controls=['audio-start','audio-end','full-range','play-original','play-processed','audio-export','noise','gain','fade','normalize','reset-audio'];
  function enable(){for(const id of controls)$('#'+id).disabled=!buffer||busy;$('#stop-audio').disabled=!source&&!worker;$('#audio-upload').disabled=busy;$('#audio-demo').disabled=busy;}
  function stop(){if(source){try{source.stop();}catch{}source=null;}if(worker){cancelWorker?.(Error('Processing cancelled.'));revision++;status('Processing cancelled.');}enable();}
  function draw(){
    const c=wave.getContext('2d');c.clearRect(0,0,w,h);c.fillStyle='#eef0f7';c.fillRect(0,0,w,h);
    c.strokeStyle='#d7d9e5';c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();
    if(!buffer)return;const a=buffer.getChannelData(0),start=Number($('#audio-start').value)||0,end=Number($('#audio-end').value)||0,d=buffer.duration,x1=start/d*w,x2=end/d*w;
    c.fillStyle='#dcd7fa';c.fillRect(x1,0,x2-x1,h);
    const step=Math.max(1,Math.floor(a.length/w));c.strokeStyle='#6954c9';c.lineWidth=1.5;c.beginPath();
    for(let x=0;x<w;x++){let min=0,max=0;for(let i=x*step;i<Math.min(a.length,(x+1)*step);i+=Math.max(1,Math.floor(step/20))){min=Math.min(min,a[i]);max=Math.max(max,a[i]);}c.moveTo(x,h/2-max*h*.45);c.lineTo(x,h/2-min*h*.45);}c.stroke();
    c.strokeStyle='#5542bc';c.lineWidth=2;c.beginPath();c.moveTo(x1,0);c.lineTo(x1,h);c.moveTo(x2,0);c.lineTo(x2,h);c.stroke();
    $('#range-readout').textContent=time(start)+' – '+time(end);$('#audio-mode').textContent='Original waveform';
  }
  function invalidate(){revision++;cache=null;draw();}
  function show(b,n){stop();buffer=b;name=n;$('#audio-name').textContent=n;$('#audio-metadata').textContent=b.numberOfChannels+' ch · '+Math.round(b.sampleRate/1000)+' kHz · '+time(b.duration);$('#audio-start').value=0;$('#audio-end').value=b.duration.toFixed(3);$('#audio-start').max=b.duration;$('#audio-end').max=b.duration;$('#wave-empty').hidden=true;invalidate();enable();status('Ready. Set the trim range and preview audio.');}
  async function load(f){if(!f||busy)return;if(f.size>100*1024*1024){toast('Choose an audio file under 100 MB.');return;}try{status('Decoding audio…');const b=await context().decodeAudioData(await f.arrayBuffer());if(b.duration>300)throw Error('For this release, choose audio up to 5 minutes.');show(b,f.name);}catch(e){toast('Unable to decode audio: '+e.message);status('Could not load audio.');}}
  $('#audio-upload').addEventListener('click',()=>$('#audio-file').click());$('#audio-file').addEventListener('change',e=>{load(e.target.files[0]);e.target.value='';});
  $('#audio-demo').addEventListener('click',()=>{try{const ac=context(),rate=ac.sampleRate,b=ac.createBuffer(1,rate*8,rate),a=b.getChannelData(0);let seed=1234;for(let i=0;i<a.length;i++){seed=(seed*1664525+1013904223)>>>0;const t=i/rate,noise=(seed/4294967296-.5)*.12;const envelope=Math.max(0,Math.sin(2.3*t))*(t>.6&&t<7.5?1:0);a[i]=noise+envelope*.34*Math.sin(2*Math.PI*(150*t+5*t*t));}show(b,'Synthetic test signal.wav');}catch(e){toast(e.message);}});
  const read=()=>({start:Number($('#audio-start').value),end:Math.min(buffer.duration,Number($('#audio-end').value)),noise:Number($('#noise').value)/100,gain:Number($('#gain').value)/100,fade:Number($('#fade').value),normalize:$('#normalize').checked});
  for(const id of ['audio-start','audio-end','noise','gain','fade','normalize'])$('#'+id).addEventListener('input',()=>{invalidate();$('#noise-value').textContent=$('#noise').value+'%';$('#gain-value').textContent=$('#gain').value+'%';$('#fade-value').textContent=$('#fade').value+' s';});
  $('#full-range').addEventListener('click',()=>{$('#audio-start').value=0;$('#audio-end').value=buffer.duration.toFixed(3);invalidate();});
  $('#reset-audio').addEventListener('click',()=>{$('#noise').value=55;$('#gain').value=100;$('#fade').value=.1;$('#normalize').checked=false;$('#noise-value').textContent='55%';$('#gain-value').textContent='100%';$('#fade-value').textContent='0.1 s';invalidate();});
  function pointer(e){return clamp((e.clientX-wave.getBoundingClientRect().left)/wave.getBoundingClientRect().width,0,1)*buffer.duration;}
  wave.addEventListener('pointerdown',e=>{if(!buffer||busy)return;drag=pointer(e);wave.setPointerCapture(e.pointerId);});
  wave.addEventListener('pointermove',e=>{if(drag===null)return;const x=pointer(e);$('#audio-start').value=Math.min(x,drag).toFixed(3);$('#audio-end').value=Math.max(x,drag).toFixed(3);draw();});
  wave.addEventListener('pointerup',()=>{if(drag!==null){drag=null;invalidate();}});wave.addEventListener('pointercancel',()=>{drag=null;invalidate();});
  function settings(){const s=read();if(!validRange(s.start,s.end,buffer.duration))throw Error('Choose a valid start and end time.');return s;}
  async function play(b){if(source){try{source.stop();}catch{}}const ac=context();await ac.resume();const node=ac.createBufferSource();source=node;node.buffer=b;node.connect(ac.destination);node.onended=()=>{if(source===node){source=null;enable();}};node.start();enable();}
  function original(){const s=settings(),arr=Array.from({length:buffer.numberOfChannels},(_,i)=>trimChannel(buffer.getChannelData(i),buffer.sampleRate,s.start,s.end));return wav(arr,buffer.sampleRate);}
  async function processed(){if(cache)return cache;const s=settings();if(s.end-s.start>180)throw Error('Trim to 3 minutes or less for noise reduction.');busy=true;enable();status('Processing audio locally…');
    const myRev=revision;const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());let result;
    try{result=await new Promise((resolve,reject)=>{const instance=new Worker(new URL('./audio-worker.js',import.meta.url),{type:'module'});worker=instance;cancelWorker=reject;instance.onmessage=e=>e.data.ok?resolve(e.data.buffer):reject(Error(e.data.error));instance.onerror=e=>reject(Error(e.message||'Audio worker failed'));instance.postMessage({channels,sampleRate:buffer.sampleRate,settings:s},channels.map(c=>c.buffer));});if(myRev!==revision)throw Error('Audio changed during processing.');cache=result;status('Edited audio ready.');return result;}
    finally{worker?.terminate();worker=null;cancelWorker=null;busy=false;enable();}}
  $('#play-original').addEventListener('click',async()=>{try{await play(await context().decodeAudioData(original()));}catch(e){toast(e.message);}});
  $('#play-processed').addEventListener('click',async()=>{try{await play(await context().decodeAudioData((await processed()).slice(0)));}catch(e){toast(e.message);}});
  $('#stop-audio').addEventListener('click',stop);$('#audio-export').addEventListener('click',async()=>{try{download(await processed(),name.replace(/\.[^.]+$/,'')+'-edited.wav','audio/wav');toast('WAV exported.');}catch(e){toast(e.message);}});draw();enable();return{stop};
}
