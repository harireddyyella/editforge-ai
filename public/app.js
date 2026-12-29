import {initVisual} from './visual.js';
import {initAudio} from './audio.js';
import {initVideo} from './video.js';
export const $=s=>document.querySelector(s);
let timer;
export function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),5000);}
export function download(data,name,type){const blob=data instanceof Blob?data:new Blob([data],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
export function loadScript(name){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./vendor/'+name,import.meta.url).href;script.onload=resolve;script.onerror=()=>reject(Error('Could not load '+name));document.head.append(script);});}
export function canvasBlob(c,type='image/png',quality=.92){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Export failed')),type,quality));}
const visual=initVisual(),audio=initAudio(),video=initVideo();
for(const b of document.querySelectorAll('[data-studio]'))b.addEventListener('click',()=>{const mode=b.dataset.studio;for(const other of document.querySelectorAll('[data-studio]')){other.classList.toggle('active',other===b);other.setAttribute('aria-pressed',other===b);}$('#visual-studio').hidden=!['image','pdf'].includes(mode);$('#audio-studio').hidden=mode!=='audio';$('#video-studio').hidden=mode!=='video';if(mode==='image'||mode==='pdf')visual.setMode(mode);if(mode!=='audio')audio.stop();if(mode!=='video')video.stop();});
