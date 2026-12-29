export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function rect(x,y,x2,y2,w,h){const left=clamp(Math.min(x,x2),0,w),top=clamp(Math.min(y,y2),0,h);return {x:left,y:top,w:clamp(Math.max(x,x2),0,w)-left,h:clamp(Math.max(y,y2),0,h)-top};}
export function bounds(r,w,h,pad=0){return rect(r.x-pad,r.y-pad,r.x+r.w+pad,r.y+r.h+pad,w,h);}
export function time(t){const n=Math.max(0,Math.floor(t||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
export function validRange(start,end,duration){const a=Number(start),b=Number(end);return Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&b<=duration+.001;}
export function trimChannel(samples,sampleRate,start,end){return samples.slice(Math.max(0,Math.floor(start*sampleRate)),Math.min(samples.length,Math.round(end*sampleRate)));}
export function fft(re,im,inverse=false){
  const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let len=2;len<=n;len*=2){const a=(inverse?2:-2)*Math.PI/len,wr0=Math.cos(a),wi0=Math.sin(a);for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,vr=re[v]*wr-im[v]*wi,vi=re[v]*wi+im[v]*wr;re[v]=re[u]-vr;im[v]=im[u]-vi;re[u]+=vr;im[u]+=vi;const next=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=next;}}}if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
export function reduceNoise(samples,strength=.5){
  if(!strength||samples.length<1024)return samples.slice();
  const n=1024,hop=512,win=Float64Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
  const frames=[];for(let p=-hop;p<samples.length;p+=hop){let e=0;for(let j=0;j<n;j++){const s=samples[p+j]||0;e+=s*s;}frames.push({p,e});}
  const quiet=[...frames].sort((a,b)=>a.e-b.e).slice(0,Math.max(1,Math.ceil(frames.length*.15))),noise=new Float64Array(n),re=new Float64Array(n),im=new Float64Array(n);
  function spectrum(p){im.fill(0);for(let j=0;j<n;j++)re[j]=(samples[p+j]||0)*win[j];fft(re,im);}
  for(const f of quiet){spectrum(f.p);for(let j=0;j<n;j++)noise[j]+=Math.hypot(re[j],im[j])/quiet.length;}
  const out=new Float32Array(samples.length),weight=new Float32Array(samples.length);
  for(const f of frames){spectrum(f.p);for(let j=0;j<n;j++){const mag=Math.hypot(re[j],im[j]);const g=Math.max(1-.92*strength,1-strength*1.75*noise[j]/(mag+1e-9));re[j]*=g;im[j]*=g;}fft(re,im,true);for(let j=0;j<n;j++){const k=f.p+j;if(k>=0&&k<samples.length){out[k]+=re[j]*win[j];weight[k]+=win[j]*win[j];}}}
  for(let i=0;i<out.length;i++)out[i]=weight[i]>1e-8?out[i]/weight[i]:samples[i];return out;
}
export function processChannels(channels,sampleRate,{start=0,end,noise=.55,gain=1,fade=.1,normalize=false}={}){
  const out=channels.map(c=>reduceNoise(trimChannel(c,sampleRate,start,end??c.length/sampleRate),clamp(noise,0,1)));
  let peak=0;for(const c of out)for(let i=0;i<c.length;i++){const f=Math.min(1,i/Math.max(1,fade*sampleRate),(c.length-1-i)/Math.max(1,fade*sampleRate));c[i]*=gain*(fade>0?f:1);peak=Math.max(peak,Math.abs(c[i]));}
  if(normalize&&peak>0)for(const c of out)for(let i=0;i<c.length;i++)c[i]*=.98/peak;
  return out;
}
export function wav(channels,sampleRate){
  if(!channels.length||!channels[0].length||channels.some(c=>c.length!==channels[0].length))throw Error('Invalid channels');
  const n=channels.length,length=channels[0].length,bytes=length*n*2,b=new ArrayBuffer(44+bytes),v=new DataView(b);
  const str=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i));};
  str(0,'RIFF');v.setUint32(4,36+bytes,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*n*2,true);v.setUint16(32,n*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes,true);
  let p=44;for(let i=0;i<length;i++)for(let c=0;c<n;c++){const s=clamp(channels[c][i],-1,1);v.setInt16(p,s<0?s*32768:s*32767,true);p+=2;}return b;
}
