// Approximate typography from PDF font metadata or rendered pixels.
export const FAMILIES=['Arial','Arial Black','Helvetica','Georgia','Times New Roman','Verdana','Courier New','Trebuchet MS','Impact'];
export function pdfFontStyle(font={},style={}){
  const name=String(font.name||font.psName||style.fontFamily||'').replace(/^[A-Z]{6}\+/,'');
  const key=(name+' '+(font.fallbackName||'')+' '+(style.fontFamily||'')).toLowerCase();
  let family='Arial';
  if(/arial.?black/.test(key))family='Arial Black';
  else if(/impact/.test(key))family='Impact';
  else if(/courier|mono|consolas|menlo/.test(key))family='Courier New';
  else if(/georgia/.test(key))family='Georgia';
  else if(/times|garamond|baskerville|palatino|\bserif\b/.test(key)&&!/sans.serif/.test(key))family='Times New Roman';
  else if(/verdana|tahoma/.test(key))family='Verdana';
  else if(/trebuchet/.test(key))family='Trebuchet MS';
  else if(/helvetica/.test(key))family='Helvetica';
  const weight=font.black||/black|heavy|extra.?bold|ultra.?bold|extrabold|ultrabold/.test(key)?'900':font.bold||/bold|demi|semibold/.test(key)?'700':'400';
  const italic=Boolean(font.italic||/italic|oblique/.test(key));
  const known=Boolean(font.name||font.psName||font.bold||font.black||font.italic);
  return {family,weight,italic,sourceName:name,known};
}
export function fontCSS({family='Arial',weight='400',italic=false,fontSize=24}){
  const safe=FAMILIES.includes(family)?family:'Arial';
  return (italic?'italic ':'')+weight+' '+fontSize+'px "'+safe+'", '+(/Times|Georgia/.test(safe)?'serif':safe==='Courier New'?'monospace':'sans-serif');
}
export function maskFromPixels(data,w,h,bg,threshold=40){
  const mask=new Uint8Array(w*h);let x0=w,y0=h,x1=-1,y1=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x),diff=Math.abs(data[i]-bg[0])+Math.abs(data[i+1]-bg[1])+Math.abs(data[i+2]-bg[2]);
    if(data[i+3]>100&&diff>threshold){mask[y*w+x]=1;x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);count++;}
  }
  if(!count)return null;
  const bw=x1-x0+1,bh=y1-y0+1;
  return {mask,w,h,x:x0,y:y0,bw,bh,density:count/(bw*bh)};
}
function gridMask(m,gw=100,gh=36){
  const a=new Float32Array(gw*gh);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
    let sum=0;
    for(let dy of [.25,.75])for(let dx of [.25,.75]){
      const sx=Math.min(m.x+m.bw-1,m.x+Math.floor((x+dx)*m.bw/gw)),sy=Math.min(m.y+m.bh-1,m.y+Math.floor((y+dy)*m.bh/gh));
      sum+=m.mask[sy*m.w+sx];
    }a[y*gw+x]=sum/4;
  }return a;
}
function compare(a,b,ga,gb){
  let overlap=0,total=0;for(let i=0;i<ga.length;i++){overlap+=Math.min(ga[i],gb[i]);total+=Math.max(ga[i],gb[i]);}
  const aspect=Math.abs(Math.log((a.bw/a.bh)/(b.bw/b.bh)));
  return (total?overlap/total:0)-.10*Math.min(aspect,2)-.35*Math.abs(a.density-b.density);
}
export function matchPixels(ctx,r,bg,preferred=null){
  const x=Math.max(0,Math.floor(r.x)),y=Math.max(0,Math.floor(r.y)),w=Math.min(ctx.canvas.width-x,Math.ceil(r.w)),h=Math.min(ctx.canvas.height-y,Math.ceil(r.h));
  if(!r.text?.trim()||w<7||h<7||r.text.length>110)return null;
  const observed=maskFromPixels(ctx.getImageData(x,y,w,h).data,w,h,bg,55);if(!observed||observed.bh<5||observed.density>.83)return null;
  const grid=gridMask(observed),c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
  // A known PDF face gets priority; raster OCR uses a range of common faces.
  const families=preferred?.known?[preferred.family]:FAMILIES.filter(f=>f!=='Helvetica');
  const weights=preferred?.known&&preferred.weight!=='400'?[preferred.weight]:['400','700','900'];
  const italics=preferred?.known?[preferred.italic]:[false,true];
  let best=null;
  for(const family of families)for(const weight of weights)for(const italic of italics){
    const f={family,weight,italic,fontSize:64};g.font=fontCSS(f);
    const metrics=g.measureText(r.text),cw=Math.ceil(metrics.width)+30;
    if(cw>8500)continue;c.width=Math.max(48,cw);c.height=110;g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.font=fontCSS(f);g.fillStyle='#000';g.textBaseline='alphabetic';g.fillText(r.text,12,80);
    if(weight==='900'&&family!=='Arial Black'&&family!=='Impact'){g.strokeStyle='#000';g.lineJoin='round';g.lineWidth=64*.033;g.strokeText(r.text,12,80);}
    const b=maskFromPixels(g.getImageData(0,0,c.width,c.height).data,c.width,c.height,[255,255,255],80);if(!b)continue;
    const score=compare(observed,b,grid,gridMask(b)),fontSize=64*observed.bh/b.bh;
    if(!best||score>best.score)best={family,weight,italic,fontSize,baseline:y+observed.y+(80-b.y)*fontSize/64,anchorX:x+observed.x-(b.x-12)*fontSize/64,score};
  }
  return best&&best.score>.16?best:null;
}
