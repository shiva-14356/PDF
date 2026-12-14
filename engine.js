
const CDN='https://cdn.jsdelivr.net/npm/';
const locations={
 lib:[CDN+'pdf-lib@1.17.1/dist/pdf-lib.min.js','PDFLib'],
 zip:[CDN+'jszip@3.10.1/dist/jszip.min.js','JSZip'],
 doc:[CDN+'docx@9.5.1/dist/index.iife.js','docx'],
 docin:[CDN+'mammoth@1.11.0/mammoth.browser.min.js','mammoth'],
 ppt:[CDN+'pptxgenjs@3.12.0/dist/pptxgen.bundle.js','PptxGenJS'],
 xlsx:['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX'],
 ocr:[CDN+'tesseract.js@5.1.1/dist/tesseract.min.js','Tesseract']
};
const pending=new Map();
export const pdfModule=CDN+'pdfjs-dist@4.10.38/build/pdf.min.mjs';
const qbase=CDN+'@melandlabs/qpdf-wasm@0.1.0/';
function shared(key,fn){if(!pending.has(key))pending.set(key,Promise.resolve().then(fn).catch(e=>{pending.delete(key);throw e}));return pending.get(key)}
function load(key){return shared(key,()=>new Promise((resolve,reject)=>{const [src,id]=locations[key];if(window[id])return resolve(window[id]);const el=document.createElement('script');el.src=src;const retry=()=>{clearTimeout(timer);el.remove();reject(Error('Could not load the '+key+' engine. Check your connection and retry.'))};const timer=setTimeout(retry,18000);el.onload=()=>{clearTimeout(timer);if(window[id])resolve(window[id]);else retry()};el.onerror=retry;document.head.append(el)}))}
function reader(){return shared('reader',async()=>{const lib=await import(pdfModule);lib.GlobalWorkerOptions.workerSrc=CDN+'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return lib})}
export async function openPDF(file){
 const lib=await reader();
 const data=new Uint8Array(await file.arrayBuffer());
 const task=lib.getDocument({data,isEvalSupported:false,enableXfa:false,stopAtErrors:true,cMapUrl:CDN+'pdfjs-dist@4.10.38/cmaps/',cMapPacked:true,standardFontDataUrl:CDN+'pdfjs-dist@4.10.38/standard_fonts/'});
 try{return await task.promise}catch(e){await task.destroy().catch(()=>{});throw e}
}
export async function canvasPage(pdf,n,scale=1.4,signal){
 signal?.throwIfAborted();
 const page=await pdf.getPage(n);
 const original=page.getViewport({scale:1});
 const v=page.getViewport({scale:Math.min(scale,3200/Math.max(original.width,original.height))});
 const canvas=document.createElement('canvas');
 canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);
 const job=page.render({canvasContext:canvas.getContext('2d'),viewport:v,background:'#ffffff'});
 const cancel=()=>job.cancel();signal?.addEventListener('abort',cancel,{once:true});
 try{await job.promise;signal?.throwIfAborted();return {canvas,w:original.width,h:original.height}}finally{signal?.removeEventListener('abort',cancel);page.cleanup()}
}
const out=(name,bytes,mime='application/pdf')=>({name,blob:new Blob([bytes],{type:mime})});
const one=(name,bytes,mime)=>({files:[out(name,bytes,mime)]});
const bounded=(v,min,max)=>Math.max(min,Math.min(max,Number(v)));
const imageBytes=async(c,type='image/jpeg',quality=.86)=>new Uint8Array(await new Promise((res,rej)=>c.toBlob(b=>b?b.arrayBuffer().then(res,rej):rej(Error('Image rendering failed.')),type,quality)));
export function pageNumbers(raw,total,{blank=true,dups=false}={}){
 if(!raw.trim()){if(blank)return Array.from({length:total},(_,i)=>i);throw Error('Choose at least one page.')}
 const result=[];const seen=new Set();
 for(const part of raw.split(',')){const m=part.trim().match(/^([1-9]\d*)(?:\s*-\s*([1-9]\d*))?$/);if(!m)throw Error('Use page numbers like 1, 3–5 (with a hyphen).');const a=+m[1],b=m[2]?+m[2]:a;if(a>b||b>total)throw Error('Page selection is outside this document.');for(let i=a;i<=b;i++){if(dups||!seen.has(i))result.push(i-1);seen.add(i)}}
 return result;
}
function linesFrom(items){
 const lines=[];let line=[],lastY=null;
 for(const it of items){if(!it.str?.trim()){if(it.hasEOL&&line.length){lines.push(line);line=[]}continue}
 const y=it.transform[5];if(line.length&&(Math.abs(y-lastY)>Math.max(2,it.height*.4))){lines.push(line);line=[]}
 line.push({str:it.str,x:it.transform[4],y,w:it.width,size:it.height});lastY=y;
 if(it.hasEOL){lines.push(line);line=[]}}
 if(line.length)lines.push(line);return lines;
}
function rowParts(row){
 const sorted=[...row].sort((a,b)=>a.x-b.x);let parts=[],str='',edge=-Infinity;
 for(const x of sorted){if(str&&x.x-edge>Math.max(10,x.size*1.15)){parts.push(str.trim());str=''}
 str+=(str&&x.x-edge>1.8&&!str.endsWith(' ')?' ':'')+x.str;edge=x.x+x.w}if(str.trim())parts.push(str.trim());return parts;
}
async function textPages(file,c){
 return read(file,async p=>{const result=[];for(let i=1;i<=p.numPages;i++){c.check();const page=await p.getPage(i);const rows=linesFrom((await page.getTextContent()).items);const sizes=rows.flat().map(x=>x.size).sort((a,b)=>a-b);const median=sizes[(sizes.length/2)|0]||12;result.push({rows:rows.map(rowParts),rich:rows.map(r=>({cells:rowParts(r),heading:r[0].size>median*1.35})),w:page.getViewport({scale:1}).width});page.cleanup();c.progress(i,p.numPages)}return result});
}
async function read(file,fn){const p=await openPDF(file);try{return await fn(p)}finally{await p.destroy().catch(()=>{})}}
function normalizeLatin(s){return String(s).normalize('NFC').replace(/\t/g,'    ').replace(/\u00a0/g,' ').replace(/[\x00-\x09\x0b-\x1f]/g,'');}
function safeDraw(page,text,options){
 const str=normalizeLatin(text);try{page.drawText(str,options)}catch(e){if(/encode/i.test(e.message))throw Error('This PDF text tool cannot draw some characters in the selected font. No PDF was exported.');throw e}
}
function rgb(L,hex){const s=hex.replace('#','');return L.rgb(...[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255))}
async function layoutPDF(L,sections){
 const d=await L.PDFDocument.create(),font=await d.embedFont(L.StandardFonts.Helvetica),bold=await d.embedFont(L.StandardFonts.HelveticaBold);
 let p,y;const report=()=>{p=d.addPage([595,842]);y=800};report();
 for(const {heading,lines,newPage} of sections){
  if(newPage&&y<799)report();
  if(heading){if(y<70)report();safeDraw(p,heading,{x:40,y,size:15,font:bold,color:L.rgb(.25,.14,.5),maxWidth:515,lineHeight:17});y-=28}
  for(const raw of lines){
   const text=normalizeLatin(raw);let row='';
   for(const token of text.split(/(\s+)/)){
    for(const char of token){const test=row+char;let width;try{width=font.widthOfTextAtSize(test,10)}catch{throw Error('This text conversion only supports characters covered by the PDF standard font.')}
     if(width>515&&row){if(y<45)report();safeDraw(p,row,{x:40,y,size:10,font});y-=14;row=char.trimStart()}else row=test;}
   }
   if(y<45)report();if(row.trim())safeDraw(p,row,{x:40,y,size:10,font});y-=14;
  }y-=12;
 }
 return d.save();
}
async function zipArchive(entries){const Z=await load('zip');const zip=new Z();for(const e of entries)zip.file(e.name,e.blob);return {name:'pdf-images.zip',blob:await zip.generateAsync({type:'blob'})}}
async function embedImage(doc,file){
 const bytes=await file.arrayBuffer();const head=new Uint8Array(bytes,0,Math.min(8,bytes.byteLength));
 if(head[0]===137&&head[1]===80)return doc.embedPng(bytes);
 if(head[0]===255&&head[1]===216)return doc.embedJpg(bytes);
 throw Error('Choose a JPG or PNG. Other formats like HEIC are not supported.');
}
async function qpdf(id,file,o){
 const Q=await shared('qpdf',()=>import(qbase+'+esm'));const q=await Q.createQpdf({locateFile:()=>qbase+'qpdf.wasm',print:()=>{},printErr:()=>{}});
 const pass=o.password||'';q.FS.writeFile('/in.pdf',new Uint8Array(await file.arrayBuffer()));
 let args;
 if(id==='protect'){if(pass.length<8||pass.length>80)throw Error('Use a password with 8–80 characters.');const owner=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');args=['--encrypt',pass,owner,'256','--','/in.pdf','/out.pdf']}
 else if(id==='unlock'){if(!o.authorize||!pass)throw Error('Enter the correct password and confirm permission.');const a=['--password='+pass];const state=q.callMain([...a,'--requires-password','/in.pdf']);if(state===2)throw Error('QPDF did not identify a password-encrypted PDF.');if(state!==3)throw Error('That password did not unlock the file.');args=[...a,'--decrypt','/in.pdf','/out.pdf']}
 else args=['/in.pdf','/out.pdf'];
 try{const code=q.callMain(args);if(code!==0&&code!==3)throw Error(id==='repair'?'QPDF could not repair this document.':'QPDF could not process this PDF.');const bytes=q.FS.readFile('/out.pdf');if(bytes.length<20)throw Error('QPDF did not create an output.');return {...one(id==='protect'?'protected.pdf':id==='unlock'?'unlocked.pdf':'repaired.pdf',bytes),notice:code===3?'QPDF recovered the document with warnings. Verify every page before relying on it.':''}}
 finally{for(const path of ['/in.pdf','/out.pdf'])try{q.FS.unlink(path)}catch{}}
}
export async function formFields(file){
 const L=await load('lib'),d=await L.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});
 return d.getForm().getFields().map(f=>({name:f.getName(),type:f instanceof L.PDFTextField?'PDFTextField':f instanceof L.PDFCheckBox?'PDFCheckBox':f instanceof L.PDFDropdown?'PDFDropdown':'unsupported',value:f instanceof L.PDFTextField?f.getText()||'':f instanceof L.PDFCheckBox?f.isChecked():f instanceof L.PDFDropdown?f.getSelected()[0]||'':'',choices:f instanceof L.PDFDropdown?f.getOptions():[]}));
}
export async function run(id,files,o,c){
 const f=files[0];const single=()=>{if(files.length!==1)throw Error('Select exactly one file.')};const progress=(i,n)=>{c.check();c.progress(i,n)};
 if(id==='html'){
  const src=o.html.trim();if(!src)throw Error('Paste HTML content first.');
  // A template is inert; rebuild only whitelisted structure, never attributes or scripts.
  const inert=document.createElement('template');inert.innerHTML=src;
  const tags=new Set('h1 h2 h3 h4 h5 h6 p div section article strong b i em u ul ol li br hr table thead tbody tfoot tr td th pre code blockquote'.split(' '));
  const clean=(n,target)=>{if(n.nodeType===3){target.append(document.createTextNode(n.textContent));return}if(n.nodeType!==1||['script','style','template','iframe','object','svg','math','img','video','audio','link','meta','form'].includes(n.localName))return;const el=tags.has(n.localName)?document.createElement(n.localName):target;for(const child of n.childNodes)clean(child,el);if(el!==target)target.append(el)};
  const wrap=document.createElement('div');for(const n of inert.content.childNodes)clean(n,wrap);if(!wrap.textContent.trim())throw Error('No supported text content was found.');
  const safe='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>PDFMATE print</title><style>body{font:14pt system-ui;margin:26px}table{border-collapse:collapse}td,th{border:1px solid #888;padding:6px}pre{white-space:pre-wrap}</style>'+wrap.innerHTML;
  return{printHTML:safe,notice:'Choose Print, then select Save as PDF. Scripts, external images and custom CSS were removed.'}
 }
 if(['protect','unlock','repair'].includes(id)){single();return qpdf(id,f,o)}
 if(['word','excel','markdown','compare'].includes(id)){
  if(id==='compare'){
   if(files.length!==2)throw Error('Select exactly two PDFs.');
   const a=await textPages(f,c),b=await textPages(files[1],c);const aa=a.flatMap((p,i)=>['[Page '+(i+1)+']',...p.rows.map(r=>r.join(' '))]),bb=b.flatMap((p,i)=>['[Page '+(i+1)+']',...p.rows.map(r=>r.join(' '))]);
   if(!(a.some(p=>p.rows.length)||b.some(p=>p.rows.length)))throw Error('No selectable text. Scans need OCR first.');
   const norm=s=>s.trim().replace(/\s+/g,' ');const left=new Set(aa.map(norm)),right=new Set(bb.map(norm));
   return{...one('text-comparison.txt','FILE A\n'+aa.map(x=>(right.has(norm(x))?'  ':'- ')+x).join('\n')+'\n\nFILE B\n'+bb.map(x=>(left.has(norm(x))?'  ':'+ ')+x).join('\n'),'text/plain;charset=utf-8'),compare:[{name:f.name,data:aa.map(s=>[s,!right.has(norm(s))])},{name:files[1].name,data:bb.map(s=>[s,!left.has(norm(s))])}],notice:'Highlights show lines found in only one file. Moves, duplicates and image-only differences are not detected.'}
  }
  single();const pages=await textPages(f,c);if(!pages.some(p=>p.rows.length))throw Error('No selectable text found. Run OCR first.');
  if(id==='word'){const D=await load('doc');const children=[];for(let i=0;i<pages.length;i++){if(i)children.push(new D.Paragraph({children:[new D.PageBreak()]}));for(const r of pages[i].rich)children.push(new D.Paragraph({text:r.cells.join('  '),...(r.heading?{heading:D.HeadingLevel.HEADING_2}:{})}))}return{files:[{name:'pdf-text.docx',blob:await D.Packer.toBlob(new D.Document({sections:[{children}]}))}],notice:'Editable DOCX created from selectable text. Images and exact layout are not preserved.'}}
  if(id==='excel'){
   const X=await load('xlsx'),wb=X.utils.book_new();for(let i=0;i<pages.length;i++)X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(pages[i].rows),'Page '+(i+1));return{...one('pdf-data.xlsx',X.write(wb,{bookType:'xlsx',type:'array'}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),notice:'Columns are inferred from visual spacing. Check the extracted cells.'}
  }
  const escape=s=>s.replace(/[\\|]/g,'\\$&');
  const md=pages.map((p,i)=>{const out=['## Page '+(i+1),''];for(let n=0;n<p.rich.length;n++){const r=p.rich[n];const group=[];if(r.cells.length>1){for(let j=n;j<p.rich.length&&p.rich[j].cells.length===r.cells.length;j++)group.push(p.rich[j].cells)}if(group.length>1){out.push('| '+group[0].map(escape).join(' | ')+' |','| '+group[0].map(()=> '---').join(' | ')+' |',...group.slice(1).map(g=>'| '+g.map(escape).join(' | ')+' |'),'');n+=group.length-1}else out.push((r.heading?'### ':'')+r.cells.join(' '),'')}return out.join('\n')}).join('\n\n');
  return {...one('document.md',md,'text/markdown;charset=utf-8'),notice:'Heading and table detection are approximate.'};
 }
 const L=await load('lib'),make=()=>L.PDFDocument.create(),parse=file=>file.arrayBuffer().then(b=>L.PDFDocument.load(b,{updateMetadata:false}));
 if(id==='wordpdf'){single();const D=await load('docin');const d=await D.extractRawText({arrayBuffer:await f.arrayBuffer()});if(!d.value.trim())throw Error('This DOCX has no extractable text.');return{...one('word-text.pdf',await layoutPDF(L,[{lines:d.value.split(/\r?\n/)}])),notice:'Text-only PDF. Original styling, images and layout are not preserved.'}}
 if(id==='excelpdf'){single();const X=await load('xlsx');const b=X.read(await f.arrayBuffer());const sections=b.SheetNames.map(name=>({heading:name,newPage:true,lines:X.utils.sheet_to_json(b.Sheets[name],{header:1,raw:false}).map(row=>row.map(x=>x??'').join('  |  '))}));if(!sections.length)throw Error('No spreadsheet tabs found.');return{...one('workbook-values.pdf',await layoutPDF(L,sections)),notice:'Exports sheet values, not original charts, formulas or layout.'}}
 if(id==='pptpdf'){single();const ZIP=await load('zip');const zip=await ZIP.loadAsync(await f.arrayBuffer());const names=Object.keys(zip.files).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>+a.match(/\d+/)[0]-+b.match(/\d+/)[0]);if(!names.length)throw Error('No PPTX slides found.');const sections=[];for(let i=0;i<names.length;i++){const x=new DOMParser().parseFromString(await zip.file(names[i]).async('string'),'application/xml');const paragraphs=[...x.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','p')];sections.push({heading:'Slide '+(i+1),newPage:true,lines:paragraphs.map(p=>[...p.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join('')).filter(Boolean)})}if(!sections.some(p=>p.lines.length))throw Error('The slides contain no editable text.');return{...one('slides-text.pdf',await layoutPDF(L,sections)),notice:'Text-only slide export. Images, theme, layout and animations are not rendered.'}}
 if(id==='merge'){if(files.length<2)throw Error('Add two or more PDFs.');const d=await make();for(let i=0;i<files.length;i++){const x=await parse(files[i]);(await d.copyPages(x,x.getPageIndices())).forEach(p=>d.addPage(p));progress(i+1,files.length)}return one('merged.pdf',await d.save())}
 if(id==='jpgpdf'||id==='scan'){const d=await make();for(let i=0;i<files.length;i++){
  const img=await embedImage(d,files[i]);let [w,h]=o.paper==='letter'?[612,792]:o.paper==='a4'?[595.28,841.89]:[img.width*.75,img.height*.75];if(o.orientation==='landscape'&&h>w||o.orientation==='portrait'&&w>h)[w,h]=[h,w];const pad=bounded(o.padding||0,0,72);if(w<=2*pad||h<=2*pad)throw Error('Margin is too large for this page size.');const ratio=Math.min((w-2*pad)/img.width,(h-2*pad)/img.height);d.addPage([w,h]).drawImage(img,{x:(w-img.width*ratio)/2,y:(h-img.height*ratio)/2,width:img.width*ratio,height:img.height*ratio});progress(i+1,files.length)}
  return one(id==='scan'?'scan.pdf':'images.pdf',await d.save())
 }
 if(['compress','pdfjpg','ppt','ocr','redact'].includes(id)){
  single();return read(f,async p=>{
   const d=await make(),entries=[];let ppt,ocr;
   if(id==='ppt'){const P=await load('ppt');ppt=new P();ppt.layout='LAYOUT_WIDE'}
   const font=id==='ocr'?await d.embedFont(L.StandardFonts.Helvetica):null;
   if(id==='ocr'){const T=await load('ocr');ocr=await T.createWorker(o.ocrLang||'eng',1,{workerPath:CDN+'tesseract.js@5.1.1/dist/worker.min.js',corePath:CDN+'tesseract.js-core@5.1.1',langPath:'https://tessdata.projectnaptha.com/4.0.0',cacheMethod:'none'})}
   const stop=()=>{if(ocr)ocr.terminate().catch(()=>{})};
   c.signal.addEventListener('abort',stop,{once:true});
   try{for(let i=1;i<=p.numPages;i++){
    c.check();const {canvas,w,h}=await canvasPage(p,i,id==='compress'?1.25:id==='ocr'||id==='redact'?1.85:Number(o.imageScale||1.5),c.signal);
    if(id==='redact'){const boxes=o.boxes.filter(b=>b.page===i);const ctx=canvas.getContext('2d');ctx.fillStyle='#000';for(const b of boxes){const x=Math.max(0,Math.floor(b.x*canvas.width)-2),y=Math.max(0,Math.floor(b.y*canvas.height)-2);ctx.fillRect(x,y,Math.ceil((b.w+b.x)*canvas.width)-x+2,Math.ceil((b.h+b.y)*canvas.height)-y+2)}}
    const type=id==='redact'?'image/png':'image/jpeg';const bytes=await imageBytes(canvas,type,id==='compress'?Number(o.quality):.9);
    if(id==='pdfjpg')entries.push(out('page-'+i+'.jpg',bytes,type));
    else if(id==='ppt'){const b=canvas.toDataURL(type,.9), ratio=Math.min(13.333/w,7.5/h),sw=w*ratio,sh=h*ratio;ppt.addSlide().addImage({data:b,x:(13.333-sw)/2,y:(7.5-sh)/2,w:sw,h:sh})}
    else{
     const pg=d.addPage([w,h]);const im=type==='image/png'?await d.embedPng(bytes):await d.embedJpg(bytes);pg.drawImage(im,{x:0,y:0,width:w,height:h});
     if(id==='ocr'){const res=await ocr.recognize(canvas);c.check();const sx=w/canvas.width,sy=h/canvas.height;
      for(const word of res.data.words||[]){const b=word.bbox,size=Math.max(1,(b.y1-b.y0)*sy*.9);try{pg.drawText(word.text,{x:b.x0*sx,y:h-b.y1*sy,size,font,opacity:0})}catch{}}
     }
    }
    canvas.width=canvas.height=0;progress(i,p.numPages);
   }}finally{c.signal.removeEventListener('abort',stop);if(ocr)await ocr.terminate().catch(()=>{})}
   if(id==='pdfjpg')return{files:entries.length===1?entries:[await zipArchive(entries),...entries]};
   if(id==='ppt')return{files:[{name:'pdf-slides.pptx',blob:await ppt.write({outputType:'blob'})}],notice:'Slides contain images of the original pages.'};
   const bytes=await d.save();
   if(id==='compress'&&bytes.length>=f.size)return{files:[],notice:'This document is already smaller than the rasterized result. The original has not been altered.'};
   return{...one(id==='compress'?'compressed.pdf':id==='ocr'?'searchable.pdf':'redacted.pdf',bytes),notice:id==='compress'?'Smaller image-based PDF created. Searchable text, links and forms are not preserved.':id==='ocr'?'Searchable English text layer added where OCR recognized words. Proofread important text.':'A new PDF was built from redacted page images. Original text, metadata, links and attachments are not copied. Check visually before sharing.'};
  })
 }
 single();const d=await parse(f),pages=d.getPages(),sel=()=>pageNumbers(o.pages||'',pages.length),pidx=()=>{const n=Number(o.target||1);if(!Number.isInteger(n)||n<1||n>pages.length)throw Error('Invalid page number.');return n-1};
 const textFont=async()=>d.embedFont(L.StandardFonts[o.font||'Helvetica']||L.StandardFonts.Helvetica);
 if(id==='split'||id==='organize'){
  const doc=await make(),order=id==='organize'&&o.order?.length?o.order:pageNumbers(o.pages||'',pages.length,{blank:id==='organize',dups:id==='organize'});
  if(!order.length)throw Error('Choose at least one page.');
  for(const i of order){const [p]=await doc.copyPages(d,[i]);doc.addPage(p);c.check()}return one(id==='split'?'extracted.pdf':'organized.pdf',await doc.save());
 }
 if(id==='rotate'){for(const i of sel())pages[i].setRotation(L.degrees((pages[i].getRotation().angle+Number(o.rotation))%360));}
 else if(id==='crop'){const m=bounded(o.margin,0,600);for(const i of sel()){const p=pages[i],box=p.getCropBox();if(box.width<=m*2||box.height<=m*2)throw Error('Margins exceed a selected page.');p.setCropBox(box.x+m,box.y+m,box.width-2*m,box.height-2*m)}}
 else if(id==='forms'){
  const form=d.getForm();for(const field of form.getFields()){const value=o.form?.[field.getName()];if(value===undefined)continue;if(field instanceof L.PDFTextField)field.setText(value);if(field instanceof L.PDFCheckBox)value?field.check():field.uncheck();if(field instanceof L.PDFDropdown&&value)field.select(value)}
  if(o.newField?.trim()){if(form.getFields().some(f=>f.getName()===o.newField.trim()))throw Error('A field with that name already exists.');const p=pages[pidx()],b=p.getCropBox(),x=b.x+b.width*.14,y=b.y+b.height*.8;form.createTextField(o.newField.trim()).addToPage(p,{x,y,width:b.width*.65,height:Math.min(27,b.height*.1),borderColor:L.rgb(.45,.28,.73),borderWidth:1})}
  else if(!form.getFields().length)throw Error('No supported fields found. Enter a field name to create one.');
 }
 else if(id==='edit'||id==='sign'||id==='watermark'||id==='pagenum'){
  const font=await textFont(),size=bounded(o.size||16,6,160),col=rgb(L,o.color||'#231643'),op=bounded(o.opacity??1,0,1);
  const image=o.markFile?await embedImage(d,o.markFile):o.ink?await d.embedPng(o.ink):null;
  const apply=id==='edit'||id==='sign'?[pidx()]:sel();
  for(let j=0;j<apply.length;j++){const p=pages[apply[j]],b=p.getCropBox(),x=b.x+b.width*bounded(o.x??14,0,95)/100,y=b.y+b.height*(1-bounded(o.y??20,0,95)/100);
   if(id==='pagenum'){const s=String(Number(o.start||1)+j),left=o.align==='left',right=o.align==='right';const px=left?b.x+18:right?b.x+b.width-18-font.widthOfTextAtSize(s,size):b.x+(b.width-font.widthOfTextAtSize(s,size))/2;safeDraw(p,s,{x:px,y:o.position==='top'?b.y+b.height-size-15:b.y+15,size,font,color:col})}
   else if(image){const w=Math.min(b.width*.7,Math.max(20,size*4),b.x+b.width-x);const h=Math.min(w*image.height/image.width,y-b.y);if(w<=0||h<=0)throw Error('Move the image inside the page.');const iw=h*image.width/image.height;p.drawImage(image,{x,y:y-h,width:iw,height:h,opacity:op,rotate:L.degrees(Number(o.angle||0))})}
   else if(id==='edit'&&['rectangle','highlight'].includes(o.markType)){p.drawRectangle({x,y:y-size,width:Math.min(5*size,b.x+b.width-x),height:size,color:col,opacity:o.markType==='highlight'?Math.min(op,.4):op})}
   else {const str=o.text?.trim();if(!str)throw Error('Enter text, draw a mark or select an image.');safeDraw(p,str,{x,y:y-size,size,font,color:col,opacity:op,maxWidth:Math.max(20,b.x+b.width-x),lineHeight:size*1.25,rotate:L.degrees(Number(o.angle||0))})}
  }
 }else throw Error('This tool is not available in this release.');
 return one(({pagenum:'page-numbers',sign:'signed',edit:'annotated',crop:'cropped',rotate:'rotated',watermark:'watermarked',forms:'form'})[id]+'.pdf',await d.save());
}

