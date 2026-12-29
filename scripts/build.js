import {cp,mkdir,rm} from 'node:fs/promises';
const dest='dist';
await rm(dest,{recursive:true,force:true});
await cp('public',dest,{recursive:true});
await mkdir(dest+'/vendor',{recursive:true});
const copy=async(from,to)=>cp('node_modules/'+from,dest+'/vendor/'+to,{recursive:true});
await copy('pdfjs-dist/build/pdf.mjs','pdf.mjs');
await copy('pdfjs-dist/build/pdf.worker.mjs','pdf.worker.mjs');
await copy('pdfjs-dist/cmaps','cmaps');
await copy('pdfjs-dist/standard_fonts','standard_fonts');
await copy('pdf-lib/dist/pdf-lib.min.js','pdf-lib.min.js');
await copy('tesseract.js/dist/tesseract.min.js','tesseract.min.js');
await copy('tesseract.js/dist/worker.min.js','worker.min.js');
await copy('tesseract.js-core','tesseract-core');
await mkdir(dest+'/vendor/tessdata',{recursive:true});
await copy('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','tessdata/eng.traineddata.gz');
for (const [pkg,name] of [['pdfjs-dist','pdfjs'],['pdf-lib','pdf-lib'],['tesseract.js','tesseract'],['tesseract.js-core','tesseract-core']]){
  try{await copy(pkg+'/LICENSE',name+'-LICENSE');}catch{}
}
console.log('Built EditForge AI in dist/');
