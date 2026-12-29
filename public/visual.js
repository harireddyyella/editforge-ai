import {$,toast,download,loadScript,canvasBlob} from './app.js';
import {bounds,rect,clamp} from './engine.js';
import {pdfFontStyle,fontCSS,matchPixels} from './style-match.js';
let pdfjsPromise,pdfLibPromise,ocrPromise;
async function pdfjs(){return pdfjsPromise??=import('./vendor/pdf.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;return m;}).catch(e=>{pdfjsPromise=null;throw e;});}
async function pdfLib(){return pdfLibPromise??=loadScript('pdf-lib.min.js').then(()=>window.PDFLib).catch(e=>{pdfLibPromise=null;throw e;});}
async function ocrLib(){return ocrPromise??=loadScript('tesseract.min.js').then(()=>window.Tesseract).catch(e=>{ocrPromise=null;throw e;});}
const newCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const page=(base,regions=[],size={w:base.width,h:base.height})=>({base,regions,size,edits:[],redo:[]});
const rgbToHex=a=>'#'+a.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('');
function sample(ctx,r){
  const c=ctx.canvas,w=c.width,h=c.height,points=[];
  for(let j=0;j<12;j++){const x=r.x+(j+.5)*r.w/12,y=r.y+(j+.5)*r.h/12;points.push([x,r.y-3],[x,r.y+r.h+3],[r.x-3,y],[r.x+r.w+3,y]);}
  const read=(x,y)=>[...ctx.getImageData(Math.floor(clamp(x,0,w-1)),Math.floor(clamp(y,0,h-1)),1,1).data].slice(0,3);
  const colors=points.map(([x,y])=>read(x,y)),median=[0,1,2].map(k=>{const a=colors.map(c=>c[k]).sort((x,y)=>x-y);return a[Math.floor(a.length/2)];});
  return {bg:rgbToHex(median),top:rgbToHex(read(r.x+r.w/2,r.y-3)),bottom:rgbToHex(read(r.x+r.w/2,r.y+r.h+3)),rgb:median};
}
function contrastColor(ctx,r,bg){
  const b=bounds(r,ctx.canvas.width,ctx.canvas.height);
  if(b.w<2||b.h<2)return '#172b4d';
  const im=ctx.getImageData(Math.floor(b.x),Math.floor(b.y),Math.max(1,Math.floor(b.w)),Math.max(1,Math.floor(b.h))).data;
  let best=0,chosen=[23,43,77];
  for(let i=0;i<im.length;i+=16){const d=Math.abs(im[i]-bg[0])+Math.abs(im[i+1]-bg[1])+Math.abs(im[i+2]-bg[2]);if(d>best){best=d;chosen=[im[i],im[i+1],im[i+2]];}}
  return rgbToHex(chosen);
}
function renderPage(p,canvas){
  canvas.width=p.base.width;canvas.height=p.base.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(p.base,0,0);
  for(const edit of p.edits){
    const r=edit.region,filled=bounds(r,canvas.width,canvas.height,Math.max(1,Math.round(r.h*.06)));
    if(edit.mode==='blend'){const grad=ctx.createLinearGradient(0,filled.y,0,filled.y+Math.max(1,filled.h));grad.addColorStop(0,edit.top);grad.addColorStop(1,edit.bottom);ctx.fillStyle=grad;}else ctx.fillStyle=edit.background;
    ctx.fillRect(filled.x,filled.y,filled.w,filled.h);
    if(edit.text.trim()){ctx.save();ctx.beginPath();ctx.rect(filled.x,filled.y,filled.w,filled.h);ctx.clip();ctx.fillStyle=edit.color;ctx.font=fontCSS({family:edit.font,weight:edit.weight,italic:edit.italic,fontSize:edit.fontSize});ctx.textBaseline='alphabetic';const lines=edit.text.split('\n'),lh=edit.fontSize*1.12;const baseline=Number.isFinite(edit.baseline)?edit.baseline:r.y+r.h*.79,anchor=Number.isFinite(edit.anchorX)?edit.anchorX:r.x;const maxWidth=Math.max(1,filled.x+filled.w-anchor);lines.forEach((line,i)=>{const yy=baseline+(i-(lines.length-1)/2)*lh;ctx.fillText(line,anchor,yy,maxWidth);if(edit.weight==='900'&&edit.font!=='Arial Black'&&edit.font!=='Impact'){ctx.strokeStyle=edit.color;ctx.lineJoin='round';ctx.lineWidth=edit.fontSize*.033;ctx.strokeText(line,anchor,yy,maxWidth);}});ctx.restore();}
  }return canvas;
}
function exampleImage(){
  const c=newCanvas(960,590),ctx=c.getContext('2d');ctx.fillStyle='#f8f5ee';ctx.fillRect(0,0,960,590);ctx.fillStyle='#243c37';ctx.fillRect(0,0,960,24);
  ctx.fillStyle='#dce6d5';ctx.fillRect(626,70,265,445);ctx.fillStyle='#bbcbb6';ctx.fillRect(656,104,205,410);ctx.fillStyle='#537269';ctx.beginPath();ctx.arc(762,272,86,0,Math.PI*2);ctx.fill();ctx.fillStyle='#edf1db';ctx.fillRect(690,342,145,111);
  const data=[['CREATIVE WORKSHOP',56,110,22,'700','#527366'],['Make room',55,244,74,'700','#243c37'],['for ideas.',55,331,74,'700','#243c37'],['Design • Learn • Create',58,414,28,'400','#52625a'],['Saturday, 10:00 AM',58,481,26,'700','#243c37']];
  const regions=data.map(([text,x,y,size,weight,color])=>{ctx.font=weight+' '+size+'px Arial';ctx.fillStyle=color;ctx.fillText(text,x,y);return {text,x:x-2,y:y-size*.84,w:ctx.measureText(text).width+5,h:size*1.04,fontSize:size,weight,family:'Arial',italic:false,baseline:y,anchorX:x,known:true};});
  return page(c,regions);
}
async function renderPdfFile(file){
  const lib=await pdfjs(),raw=new Uint8Array(await file.arrayBuffer());
  const task=lib.getDocument({data:raw,isEvalSupported:false,fontExtraProperties:true,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href});
  const doc=await task.promise;const pages=[];
  try{if(doc.numPages>15)throw Error('For this release, use PDFs of up to 15 pages.');for(let i=1;i<=doc.numPages;i++){
    const pg=await doc.getPage(i),natural=pg.getViewport({scale:1}),scale=Math.min(2,1700/Math.max(natural.width,natural.height)),view=pg.getViewport({scale}),c=newCanvas(Math.ceil(view.width),Math.ceil(view.height));
    await pg.render({canvasContext:c.getContext('2d'),viewport:view,background:'white'}).promise;
    const text=await pg.getTextContent(),regions=[];
    for(const item of text.items){if(typeof item.str!=='string'||!item.str.trim()||!item.transform)continue;
      const m=lib.Util.transform(view.transform,item.transform),height=Math.hypot(m[2],m[3])||item.height*scale||10,w=item.width*scale,sty=text.styles[item.fontName]||{},ascent=typeof sty.ascent==='number'?sty.ascent:0.8;
      if(Math.abs(m[1])>Math.abs(m[0])*.2||w<1)continue;
      const r=bounds({x:m[4]-1,y:m[5]-height*ascent-1,w:w+2,h:height*1.18},c.width,c.height);
      if(r.w>2&&r.h>2){let font={};try{font=pg.commonObjs.get(item.fontName)||{};}catch{}const style=pdfFontStyle(font,sty);regions.push({...r,text:item.str,fontSize:height,baseline:m[5],anchorX:m[4],...style});}
    }
    pages.push(page(c,regions,{w:natural.width,h:natural.height}));pg.cleanup();
  }}finally{await doc.destroy();}
  return pages;
}
async function pdfExample(){
  const lib=await pdfLib(),doc=await lib.PDFDocument.create(),font=await doc.embedFont(lib.StandardFonts.Helvetica),bold=await doc.embedFont(lib.StandardFonts.HelveticaBold),p=doc.addPage([595,842]);
  p.drawRectangle({x:44,y:704,width:507,height:78,color:lib.rgb(.92,.93,.98)});
  p.drawText('PROJECT NOTES',{x:65,y:748,size:24,font:bold,color:lib.rgb(.21,.19,.47)});
  p.drawText('Workshop plan',{x:64,y:664,size:22,font:bold});p.drawText('Date: 15 January 2027',{x:64,y:618,size:16,font});p.drawText('Topic: Creative problem solving',{x:64,y:580,size:16,font});p.drawText('Room: Studio 4',{x:64,y:542,size:16,font});p.drawText('This is a fictional sample document.',{x:64,y:467,size:13,font});
  const bytes=await doc.save();return new File([bytes],'sample-notes.pdf',{type:'application/pdf'});
}
export function initVisual(){
  const state={image:{pages:[],index:0,name:''},pdf:{pages:[],index:0,name:''}};let mode='image',selected=null,tool='select',busy=false,drag=null,token=0;
  const current=()=>state[mode],active=()=>current().pages[current().index],canvas=$('#visual-canvas'),holder=$('#canvas-holder'),regions=$('#regions');
  const status=msg=>$('#visual-status').textContent=msg;
  const controls=['replacement','font-family','font-size','font-weight','font-italic','text-color','bg-color','bg-mode','apply-text','clear-region'];
  function enable(on){for(const id of controls)$('#'+id).disabled=!on||busy;}
  function busySet(v){busy=v;for(const id of ['visual-upload','visual-demo','visual-empty-upload','visual-empty-demo','detect','visual-export','undo','redo','previous-page','next-page','remove-page','select-tool','region-tool'])$('#'+id).disabled=v;updateControls();}
  function updateControls(){const p=active();$('#visual-export').disabled=busy||!p;$('#export-page').disabled=busy||!p;$('#detect').disabled=busy||!p;$('#undo').disabled=busy||!p?.edits.length;$('#redo').disabled=busy||!p?.redo.length;$('#previous-page').disabled=busy||current().index===0;$('#next-page').disabled=busy||current().index>=current().pages.length-1;$('#remove-page').disabled=busy||current().pages.length<=1;enable(Boolean(selected&&p));}
  function drawRegions(){regions.replaceChildren();const p=active();if(!p)return;for(const r of p.regions){if(tool!=='select')break;const b=document.createElement('button');b.className='region'+(r===selected?' active':'');b.style.left=r.x/p.base.width*100+'%';b.style.top=r.y/p.base.height*100+'%';b.style.width=r.w/p.base.width*100+'%';b.style.height=r.h/p.base.height*100+'%';const edited=[...p.edits].reverse().find(e=>e.region===r);const label=edited?.text||r.text||'Text region';b.title=label;b.setAttribute('aria-label','Edit text: '+label);b.addEventListener('click',()=>{if(!busy)select(r);});regions.append(b);}
    if(selected&&!p.regions.includes(selected)){const el=document.createElement('div');el.className='region custom';el.style.left=selected.x/p.base.width*100+'%';el.style.top=selected.y/p.base.height*100+'%';el.style.width=selected.w/p.base.width*100+'%';el.style.height=selected.h/p.base.height*100+'%';regions.append(el);}}
  function draw(){const p=active();$('#visual-empty').hidden=Boolean(p);holder.hidden=!p;$('#page-tools').hidden=mode!=='pdf'||!p;$('#image-format').hidden=mode==='pdf';$('#export-page').hidden=mode!=='pdf';$('#export-page').disabled=busy||!p;
    if(p){renderPage(p,canvas);drawRegions();$('#visual-info').textContent=current().name+' · '+p.base.width+' × '+p.base.height;$('#page-count').textContent=(current().index+1)+' / '+current().pages.length;}
    else{$('#visual-info').textContent='No file loaded';regions.replaceChildren();}
    updateControls();
  }
  function select(r){selected=r;const ctx=canvas.getContext('2d',{willReadFrequently:true}),s=sample(ctx,r),latest=[...active().edits].reverse().find(e=>e.region===r);
    if(!latest&&!r.styleChecked){const guess=matchPixels(ctx,r,s.rgb,r.known?r:null);if(guess){if(!r.known){r.family=guess.family;r.weight=guess.weight;r.italic=guess.italic;r.fontSize=guess.fontSize;r.baseline=guess.baseline;r.anchorX=guess.anchorX;}else {if(r.weight==='400'&&guess.weight!=='400'&&guess.score>.57&&!/regular|roman|book|normal/i.test(r.sourceName||'')){r.weight=guess.weight;}if(!Number.isFinite(r.fontSize))r.fontSize=guess.fontSize;}}r.styleChecked=true;r.matched=Boolean(guess);}$('#replacement').value=latest?.text??r.text??'';$('#font-size').value=Math.round(clamp(latest?.fontSize??r.fontSize??r.h*.84,6,500));$('#font-family').value=latest?.font||r.family||'Arial';$('#font-weight').value=latest?.weight||r.weight||'400';$('#font-italic').checked=latest?.italic??r.italic??false;$('#text-color').value=latest?.color??contrastColor(ctx,r,s.rgb);$('#bg-color').value=latest?.background??s.bg;$('#bg-mode').value=latest?.mode||'sample';$('#selection-help').textContent='Selected '+(r.text?'“'+r.text.slice(0,80)+'”':'custom region')+'. '+(r.known?'PDF/sample font style matched.':r.matched?'Original style estimated from pixels.':'Adjust the style manually.');drawRegions();updateControls();}
  function clear(){selected=null;$('#replacement').value='';$('#selection-help').textContent='Detect text, select a region, or draw a custom region.';updateControls();}
  function setTool(t){tool=t;for(const [id,v] of [['select-tool','select'],['region-tool','region']]){$('#'+id).classList.toggle('selected',t===v);$('#'+id).setAttribute('aria-pressed',String(t===v));}holder.style.cursor=t==='region'?'crosshair':'default';drawRegions();}
  function setMode(next){if(mode===next)return;mode=next;token++;busySet(false);clear();setTool('select');
    $('#visual-kicker').textContent=next==='pdf'?'PDF WORKSPACE':'IMAGE WORKSPACE';$('#visual-title').textContent=next==='pdf'?'Edit text in PDFs.':'Edit text in images.';
    $('#visual-description').textContent=next==='pdf'?'Select existing PDF text or recognize a scan. Replace text and export pages.':'Select text, replace it, and refine the appearance.';
    $('#visual-empty h2').textContent=next==='pdf'?'Drop PDFs here':'Drop an image here';$('#visual-empty p').textContent=next==='pdf'?'PDF · select multiple files to combine':'PNG, JPEG or WebP';
    $('#visual-file').accept=next==='pdf'?'application/pdf,.pdf':'image/png,image/jpeg,image/webp';$('#visual-file').multiple=next==='pdf';
    $('#visual-note').textContent=next==='pdf'?'Exports a flattened image-based PDF. Original text is visually replaced, but vector text, links and forms are not retained.':'Text is covered and redrawn. Original typeface, weight and size are estimated automatically; adjust them if needed.';
    $('#visual-format').textContent=next==='pdf'?'PDF output · flattened pages':'Image output · '+($('#image-format').value==='image/jpeg'?'JPG':'PNG');status('Ready to edit');draw();}
  async function loadFiles(fileList){const files=[...fileList];if(busy||!files.length)return;const targetMode=mode,myToken=++token;busySet(true);status('Opening file…');
    try{let pages=[];if(files.some(f=>f.size>35*1024*1024))throw Error('Use files smaller than 35 MB.');
      if(targetMode==='pdf'){for(const f of files){status('Rendering '+f.name+'…');pages.push(...await renderPdfFile(f));if(pages.length>15)throw Error('Combined PDFs are limited to 15 pages.');}}
      else{const img=await createImageBitmap(files[0]);const scale=Math.min(1,2600/Math.max(img.width,img.height)),c=newCanvas(Math.round(img.width*scale),Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();pages=[page(c)];}
      if(myToken!==token)return;state[targetMode]={pages,index:0,name:files.length===1?files[0].name:'combined.pdf'};clear();setTool('select');draw();status('File ready. '+(pages[0].regions.length?'Select a detected text region.':'Choose Detect text or Region.'));}catch(e){if(myToken===token){toast(e.message||'Unable to open file');status('Could not open file.');}}finally{if(myToken===token)busySet(false);}
  }
  async function demo(){if(busy)return;if(mode==='image'){state.image={pages:[exampleImage()],index:0,name:'Workshop example.png'};clear();setTool('select');draw();status('Sample loaded. Select highlighted text to edit.');}
    else{try{const file=await pdfExample();if(mode==='pdf')await loadFiles([file]);}catch(e){toast('Could not load PDF example: '+e.message);}}}
  for(const id of ['visual-upload','visual-empty-upload'])$('#'+id).addEventListener('click',()=>$('#visual-file').click());
  for(const id of ['visual-demo','visual-empty-demo'])$('#'+id).addEventListener('click',demo);
  $('#visual-file').addEventListener('change',e=>{loadFiles(e.target.files);e.target.value='';});
  const stage=$('#canvas-stage');stage.addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('dragover');});stage.addEventListener('dragleave',()=>stage.classList.remove('dragover'));stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('dragover');loadFiles(e.dataTransfer.files);});
  $('#select-tool').addEventListener('click',()=>setTool('select'));$('#region-tool').addEventListener('click',()=>{setTool('region');status('Drag over the text area you want to replace.');});
  function point(e){const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*canvas.width/b.width,y:(e.clientY-b.top)*canvas.height/b.height};}
  holder.addEventListener('pointerdown',e=>{if(tool!=='region'||busy||!active())return;e.preventDefault();drag=point(e);holder.setPointerCapture(e.pointerId);});
  holder.addEventListener('pointermove',e=>{if(!drag)return;const q=point(e);selected=rect(drag.x,drag.y,q.x,q.y,canvas.width,canvas.height);drawRegions();});
  holder.addEventListener('pointerup',e=>{if(!drag)return;const q=point(e),r=rect(drag.x,drag.y,q.x,q.y,canvas.width,canvas.height);drag=null;if(r.w>4&&r.h>4)select({...r,text:''});else{clear();drawRegions();}});
  holder.addEventListener('pointercancel',()=>{drag=null;clear();drawRegions();});
  $('#detect').addEventListener('click',async()=>{if(busy||!active())return;const p=active(),myToken=++token;let worker;busySet(true);status('Loading local OCR model…');
    try{const lib=await ocrLib();worker=await lib.createWorker('eng',1,{workerPath:new URL('./vendor/worker.min.js',import.meta.url).href,corePath:new URL('./vendor/tesseract-core',import.meta.url).href,langPath:new URL('./vendor/tessdata',import.meta.url).href,logger:m=>{if(myToken===token)status(m.status+' '+Math.round((m.progress||0)*100)+'%');}});
      const scan=newCanvas(p.base.width,p.base.height);renderPage(p,scan);const result=await worker.recognize(scan,{}, {blocks:true});const list=[];
      for(const b of result.data.blocks||[])for(const para of b.paragraphs||[])for(const line of para.lines||[]){const q=line.bbox;if(line.text?.trim()&&q)list.push({x:q.x0,y:q.y0,w:q.x1-q.x0,h:q.y1-q.y0,text:line.text.trim()});}
      if(myToken!==token)return;for(const region of list){const original=p.regions.find(o=>o.known&&o.text.trim()===region.text.trim()&&Math.abs(o.x-region.x)<Math.max(10,o.h)&&Math.abs(o.y-region.y)<Math.max(10,o.h));if(original){Object.assign(region,{family:original.family,weight:original.weight,italic:original.italic,known:true,fontSize:original.fontSize,baseline:original.baseline,anchorX:original.anchorX,sourceName:original.sourceName});}}p.regions=list;clear();setTool('select');draw();status(list.length?'Found '+list.length+' text lines. Select one to edit.':'No text recognized; draw a region manually.');
    }catch(e){if(myToken===token){toast('OCR error: '+e.message);status('OCR unavailable. Region selection still works.');}}finally{if(worker){await worker.terminate().catch(()=>{});}if(myToken===token)busySet(false);}
  });
  function apply(remove=false){if(!selected||busy||!active())return;const r=selected,p=active(),ctx=canvas.getContext('2d',{willReadFrequently:true}),s=sample(ctx,r),modeValue=$('#bg-mode').value,fontSize=clamp(Number($('#font-size').value)||20,6,500);
    p.edits.push({region:r,text:remove?'':$('#replacement').value,color:$('#text-color').value,background:modeValue==='solid'?$('#bg-color').value:s.bg,top:s.top,bottom:s.bottom,font:$('#font-family').value,weight:$('#font-weight').value,italic:$('#font-italic').checked,fontSize,baseline:r.baseline,anchorX:r.anchorX,mode:modeValue});p.redo=[];if(!p.regions.includes(r))p.regions.push(r);draw();status(remove?'Text area cleared.':'Replacement applied.');}
  $('#apply-text').addEventListener('click',()=>apply(false));$('#clear-region').addEventListener('click',()=>apply(true));$('#undo').addEventListener('click',()=>{const p=active();if(p?.edits.length){p.redo.push(p.edits.pop());clear();draw();status('Undo complete.');}});$('#redo').addEventListener('click',()=>{const p=active();if(p?.redo.length){p.edits.push(p.redo.pop());clear();draw();status('Redo complete.');}});
  $('#previous-page').addEventListener('click',()=>{if(current().index>0){current().index--;clear();draw();}});$('#next-page').addEventListener('click',()=>{if(current().index<current().pages.length-1){current().index++;clear();draw();}});$('#remove-page').addEventListener('click',()=>{if(current().pages.length>1&&confirm('Remove this page from the exported PDF?')){current().pages.splice(current().index,1);current().index=Math.min(current().index,current().pages.length-1);clear();draw();status('Page removed from draft.');}});
  async function exportFile(singlePage=false){const p=active(),target=mode,st=current(),myToken=token;if(!p||busy)return;busySet(true);status('Preparing export…');try{
    if(target==='image'){const c=newCanvas(p.base.width,p.base.height);renderPage(p,c);const format=$('#image-format').value,ext=format==='image/jpeg'?'jpg':'png';download(await canvasBlob(c,format),st.name.replace(/\.[^.]+$/,'')+'-edited.'+ext,format);}
    else{const lib=await pdfLib(),doc=await lib.PDFDocument.create();for(const pp of (singlePage?[p]:st.pages)){const c=newCanvas(pp.base.width,pp.base.height);renderPage(pp,c);const png=await doc.embedPng(new Uint8Array(await (await canvasBlob(c)).arrayBuffer())),out=doc.addPage([pp.size.w,pp.size.h]);out.drawImage(png,{x:0,y:0,width:pp.size.w,height:pp.size.h});}download(await doc.save(),st.name.replace(/\.[^.]+$/,'')+(singlePage?'-page-'+(st.index+1):'-edited')+'.pdf','application/pdf');}
    if(myToken===token)status('Export ready.');toast('Edited file exported.');
  }catch(e){toast('Export failed: '+e.message);}finally{if(myToken===token)busySet(false);}}
  $('#image-format').addEventListener('change',()=>{$('#visual-format').textContent='Image output · '+($('#image-format').value==='image/jpeg'?'JPG':'PNG');});
  $('#visual-export').addEventListener('click',()=>exportFile(false));$('#export-page').addEventListener('click',()=>exportFile(true));
  // Start with an editable, fictional example to make the workflow immediately clear.
  state.image={pages:[exampleImage()],index:0,name:'Workshop example.png'};draw();status('Example loaded. Select a highlighted text region or open your own image.');return {setMode};
}
