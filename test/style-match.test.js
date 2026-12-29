import test from 'node:test';
import assert from 'node:assert/strict';
import {pdfFontStyle,fontCSS,maskFromPixels} from '../public/style-match.js';
test('PDF font metadata retains bold and serif style',()=>{assert.deepEqual(pdfFontStyle({name:'ABCDEF+TimesNewRoman-BoldItalic'}),{family:'Times New Roman',weight:'700',italic:true,sourceName:'TimesNewRoman-BoldItalic',known:true});});
test('heavy and regular styles remain distinct',()=>{assert.equal(pdfFontStyle({name:'Arial-Black'}).weight,'900');assert.equal(pdfFontStyle({name:'Helvetica'}).weight,'400');assert.equal(pdfFontStyle({bold:true},{fontFamily:'sans-serif'}).weight,'700');});
test('font CSS retains bold, italic and family',()=>assert.equal(fontCSS({family:'Georgia',weight:'700',italic:true,fontSize:30}),'italic 700 30px "Georgia", serif'));
test('pixel mask locates foreground ink and excludes background',()=>{const data=new Uint8Array([255,255,255,255,0,0,0,255,255,255,255,255,255,255,255,255]);const m=maskFromPixels(data,2,2,[255,255,255]);assert.equal(m.x,1);assert.equal(m.y,0);assert.equal(m.bw,1);assert.equal(m.bh,1);});
