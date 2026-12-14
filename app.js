
import {run,openPDF,canvasPage,formFields} from './engine.js';
const data=[
['merge','Merge PDF','Organize','Join PDFs in your chosen order.','↗','Ready',2,99],
['split','Split PDF','Organize','Extract selected pages into a new document.','✂','Ready',1,1],
['compress','Compress PDF','Optimize','Trade image quality for smaller size; produces an image-only PDF.','↓','Limited',1,1],
['word','PDF to Word','Convert','Editable DOCX from selectable text, not exact layout.','W','Limited',1,1],
['ppt','PDF to PowerPoint','Convert','One image slide per PDF page.','P','Ready',1,1],
['excel','PDF to Excel','Convert','Extract selectable text with approximate column detection.','X','Limited',1,1],
['wordpdf','Word to PDF','Convert','Export DOCX text to PDF; original styling is not preserved.','W','Limited',1,1,'.docx'],
['pptpdf','PowerPoint to PDF','Convert','Export editable PPTX slide text, not full slide rendering.','P','Limited',1,1,'.pptx'],
['excelpdf','Excel to PDF','Convert','Export spreadsheet values from all sheets, without charts or styling.','X','Limited',1,1,'.xlsx,.xls,.csv'],
['edit','Edit PDF','Edit','Add text, an image, shape, highlight or a freehand mark. Existing text is not altered.','✎','Ready',1,1],
['pdfjpg','PDF to JPG','Convert','Download rendered pages individually or as a ZIP.','▧','Ready',1,1],
['jpgpdf','JPG to PDF','Convert','Combine JPG and PNG images; choose paper and margins.','▧','Ready',1,99,'.jpg,.jpeg,.png'],
['sign','Sign PDF','Edit','Draw, type or upload a visual signature. Not a certificate signature.','✍','Ready',1,1],
['watermark','Watermark PDF','Edit','Add text or an image with position, rotation and opacity.','◇','Ready',1,1],
['rotate','Rotate PDF','Organize','Rotate chosen pages by 90°, 180° or 270°.','↻','Ready',1,1],
['html','HTML to PDF','Convert','Print sanitized pasted HTML; external resources are not loaded.','⌘','Limited',0,0],
['unlock','Unlock PDF','Protect','Remove encryption with the correct password and authorization.','⌑','Ready',1,1],
['protect','Protect PDF','Protect','Encrypt a PDF with a password using QPDF AES-256.','▣','Ready',1,1],
['organize','Organize PDF','Organize','Reorder, extract, duplicate and remove pages from one PDF.','▤','Ready',1,1],
['pdfa','PDF to PDF/A','Optimize','Validated archival export needs an archival conversion and validation engine.','A','Unavailable'],
['repair','Repair PDF','Optimize','Attempt to recover a damaged PDF with QPDF; results vary.','⚒','Limited',1,1],
['pagenum','Page Numbers','Edit','Set position, font, size, color and starting number.','#','Ready',1,1],
['scan','Scan to PDF','Convert','Take document photos or select images to combine into PDF.','◎','Ready',1,99,'.jpg,.jpeg,.png'],
['ocr','OCR PDF','Optimize','Add an English searchable text layer to scanned pages.','◎','Limited',1,1],
['compare','Compare PDF','Organize','Compare extracted text side by side. Image changes are not detected.','⇄','Limited',2,2],
['redact','Redact PDF','Protect','Black out selected rectangles and export a new image-only PDF.','▨','Ready',1,1],
['crop','Crop PDF','Edit','Apply a margin to selected pages. Cropping is not redaction.','⌗','Ready',1,1],
['forms','PDF Forms','Edit','Fill text fields, checkboxes and dropdowns, or add a text field.','☷','Ready',1,1],
['summary','AI Summarizer','AI','A tested local AI model is not included. No files are sent to an AI service.','✦','Unavailable'],
['translate','Translate PDF','AI','A tested translation engine is not included. No files are sent to a translation service.','↔','Unavailable'],
['markdown','PDF to Markdown','Convert','Turn selectable text into page sections, approximate headings and simple tables.','M','Limited',1,1],
].map(([id,title,cat,desc,icon,state,min,max,ext])=>({id,title,cat,desc,icon,state,min,max,ext:ext||'.pdf'}));
const $=id=>document.getElementById(id),node=(tag,txt,cl)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cl)x.className=cl;return x};
const build='2026-12-local-1';
let tool=null,files=[],cat='All',op=null,view=null,rev=0,uploads=0,previewSeq=0,dragPage=-1,boxes=[],pageOrder=[],objUrls=[],ink=null;
const unavailable=t=>t.state==='Unavailable';
const categories=['All','Organize','Convert','Edit','Optimize','Protect','AI'];
const filters=$('filters'),grid=$('grid'),picker=$('files'),controls=$('settings'),pv=$('previewCanvas');
function button(text,fn,cl='outline'){const b=node('button',text,cl);b.type='button';b.addEventListener('click',fn);return b}
function status(msg,err=false){$('status').textContent=msg;$('status').toggleAttribute('data-error',err)}
function htmlSafe(x){return String(x).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function cards(){
 const q=$('search').value.trim().toLowerCase();
 const matched=data.filter(t=>(cat==='All'||t.cat===cat)&&[t.title,t.desc,t.cat].join(' ').toLowerCase().includes(q));
 grid.replaceChildren();$('toolCount').textContent=matched.length+' of '+data.length+' tools';
 if(!matched.length)grid.append(node('p','No matching tools.'));
 for(const t of matched){const a=node('a',undefined,'card');a.href='./?tool='+t.id;a.append(node('span',t.icon,'icon'),node('strong',t.title),node('small',t.desc),node('span',({Ready:'Browser tool',Limited:'Browser · limited',Unavailable:'Not available'})[t.state],'pill '+t.state.toLowerCase()));a.firstChild.setAttribute('aria-hidden','true');a.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();navigate(t)}};grid.append(a)}
 for(const b of filters.children)b.setAttribute('aria-pressed',String(b.textContent===cat));
}
for(const name of categories)filters.append(button(name,()=>{cat=name;cards()}));
$('search').addEventListener('input',cards);
function clearOutput(){objUrls.forEach(x=>URL.revokeObjectURL(x));objUrls=[];$('results').replaceChildren()}
function cancel(){if(op){op.abort();op=null;$('progress').hidden=true;$('cancel').hidden=true;$('run').disabled=unavailable(tool);status('Cancelled. No new output was downloaded.')}}
function clearView(){
 previewSeq++;if(view){view.destroy().catch(()=>{});view=null}
 $('thumbs').replaceChildren();$('previewBox').hidden=true;$('previewStatus').textContent='';pv.width=pv.height=0;
}
function reset(){
 rev++;uploads++;cancel();clearView();clearOutput();files=[];boxes=[];pageOrder=[];ink=null;picker.value='';drawFiles();
 if(tool){settings();status('')}
}
function navigate(t,{push=true}={}){
 reset();tool=t;
 if(push){const u=new URL(location.href);if(t){u.searchParams.set('tool',t.id);u.hash=''}else{u.searchParams.delete('tool');u.hash='tools'}history.pushState({},'',u)}
 $('workspace').hidden=!t;$('tools').hidden=Boolean(t);
 document.title=t?t.title+' | PDFMATE':'PDFMATE — PDF work, made simple.';
 if(!t)return;
 $('toolTitle').textContent=t.title;$('toolDesc').textContent=t.desc;$('toolCategory').textContent=t.cat+' / '+({Ready:'Browser tool',Limited:'Limited conversion',Unavailable:'Not available'})[t.state];
 $('inputs').hidden=unavailable(t);$('drop').hidden=!t.max;$('run').hidden=unavailable(t);$('reset').hidden=unavailable(t);
 $('run').disabled=unavailable(t);$('formats').textContent=t.max?(t.max===1?'One ':'One or more ')+t.ext.replaceAll(',',' / '):'';
 picker.accept=t.ext;picker.multiple=t.max>1;if(t.id==='scan')picker.setAttribute('capture','environment');else picker.removeAttribute('capture');
 settings();
 if(unavailable(t))status('No processing or upload controls are available for this tool.');
 $('workspace').scrollIntoView({block:'start'});$('toolTitle').focus({preventScroll:true});
}
function fromUrl(){navigate(data.find(x=>x.id===new URL(location.href).searchParams.get('tool'))||null,{push:false})}
$('back').onclick=()=>{navigate(null);$('tools').scrollIntoView()};$('reset').onclick=reset;$('cancel').onclick=cancel;window.addEventListener('popstate',fromUrl);
function field(id,title,type='text',value='',choices=[]){
 const l=node('label',title),input=node(type==='select'?'select':type==='textarea'?'textarea':'input');input.id='f-'+id;if(input.tagName==='INPUT')input.type=type;
 for(const [val,txt] of choices){const x=node('option',txt);x.value=val;input.append(x)}if(type==='checkbox')input.checked=value===true;else if(type!=='file')input.value=value;
 if(type==='file')input.accept='.jpg,.jpeg,.png';if(type==='password'){input.autocomplete='new-password';input.spellcheck=false;input.maxLength=80}
 l.append(input);controls.append(l);return input;
}
function nums(id,title,value){return field(id,title,'number',value)}
function note(s){controls.append(node('p',s,'tool-note'))}
function pen(){
 const group=node('div',undefined,'marker');group.append(node('strong','Draw a mark or signature'));
 const canvas=node('canvas',undefined,'signature');canvas.width=450;canvas.height=128;group.append(canvas);controls.append(group);let down=false;
 const ctx=canvas.getContext('2d');ctx.lineWidth=4.5;ctx.strokeStyle='#22203a';ctx.lineCap='round';ctx.lineJoin='round';
 function xy(e){const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);down=true;ctx.beginPath();const [x,y]=xy(e);ctx.moveTo(x,y);ctx.lineTo(x+.01,y+.01);ctx.stroke();ink=canvas};
 canvas.onpointermove=e=>{if(down){ctx.lineTo(...xy(e));ctx.stroke()}};
 canvas.onpointerup=canvas.onpointercancel=()=>{down=false};group.append(button('Clear drawing',()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ink=null}));
}
function positions(){nums('x','From left (%)',14);nums('y','From top (%)',20)}
function styleFields(defaultColor='#231643'){field('font','Font','select','Helvetica',[['Helvetica','Sans'],['TimesRoman','Serif'],['Courier','Mono']]);nums('size','Size (pt)',18);field('color','Color','color',defaultColor)}
function settings(){
 controls.replaceChildren();if(!tool||unavailable(tool))return;
 const id=tool.id;const pages=(required=false)=>field('pages',required?'Pages (example: 3,1-2)':'Pages (blank = all)');
 if(id==='split')pages(true);if(id==='rotate'){pages();field('rotation','Clockwise','select','90',[['90','90°'],['180','180°'],['270','270°']])}
 if(id==='crop'){pages();nums('margin','Margin on all sides (pt)',20)}
 if(id==='compress')field('quality','Quality','select','.63',[['.8','Higher quality'],['.63','Balanced'],['.42','Smaller file']]);
 if(['jpgpdf','scan'].includes(id)){field('paper','Paper','select','a4',[['a4','A4'],['letter','US Letter'],['image','Image size']]);field('orientation','Orientation','select','auto',[['auto','Auto'],['portrait','Portrait'],['landscape','Landscape']]);nums('padding','Margin (pt)',18)}
 if(['pdfjpg','ppt'].includes(id))field('imageScale','Image quality','select','1.5',[['1','Standard'],['1.5','High'],['2','Very high']]);
 if(id==='html')field('html','Paste HTML (text, headings, lists, tables)','textarea');
 if(id==='unlock'||id==='protect'){field('password',id==='unlock'?'Current PDF password':'New PDF password','password');if(id==='unlock')field('authorize','I own this document or am authorized to unlock it','checkbox')}
 if(id==='repair')note('Recovery is best effort. Keep the original and check the result visually.');
 if(id==='ocr')note('English OCR. This downloads language data on first use; your pages remain on your device.');
 if(id==='pagenum'){pages();nums('start','Start number',1);field('position','Vertical position','select','bottom',[['top','Top'],['bottom','Bottom']]);field('align','Alignment','select','center',[['left','Left'],['center','Center'],['right','Right']]);styleFields()}
 if(['edit','sign','watermark'].includes(id)){
  if(id==='watermark'){pages();nums('angle','Rotation (degrees)',35);const a=nums('opacity','Opacity (0–1)',.3);a.step='.1'}else nums('target','Page',1);
  if(id==='edit')field('markType','Mark type','select','text',[['text','Text / image / drawing'],['rectangle','Solid rectangle'],['highlight','Highlight']]);
  field('text',id==='sign'?'Type signature (optional)':'Text (optional)');field('markFile','Or add JPG/PNG (optional)','file');
  positions();styleFields(id==='edit'?'#895cf6':'#231643');if(id!=='watermark'){pen();note('Click a point on the preview to set the position. Uploaded images take precedence over drawings and text.')}
 }
 if(id==='organize'){note('Drag pages or use the arrow buttons. Removing a page here only changes the exported copy.');const ordered=node('ol');ordered.id='pageOrder';controls.append(ordered)}
 if(id==='redact'){note('Drag a rectangle over the private area in the preview. Change page to select more areas. Apply every needed rectangle before exporting.');const b=button('Undo last rectangle',()=>{boxes.pop();drawPreview()});controls.append(b)}
 if(id==='forms'){nums('target','Page for new field',1);field('newField','New text field name (optional)');const l=node('div');l.id='formFields';l.className='tool-note';controls.append(l)}
}
function byteLabel(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function drawFiles(){const ul=$('filelist');ul.replaceChildren();files.forEach((f,i)=>{
 const row=node('li',f.name+' · '+byteLabel(f.size));row.draggable=files.length>1;
 row.ondragstart=e=>e.dataTransfer.setData('application/pdfmate-index',String(i));
 row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();e.stopPropagation();const a=e.dataTransfer.getData('application/pdfmate-index');if(a!==''&&Number(a)!==i)moveFile(+a,i)};
 if(i>0)row.append(button('↑',()=>moveFile(i,i-1)));
 if(i<files.length-1)row.append(button('↓',()=>moveFile(i,i+1)));
 row.append(button('Remove',()=>{files.splice(i,1);drawFiles();initPreview()}));ul.append(row)
 })}
function moveFile(i,j){if(files[i])files.splice(j,0,files.splice(i,1)[0]);drawFiles();initPreview()}
async function fileType(f,t){
 const b=new Uint8Array(await f.slice(0,1024).arrayBuffer());const start=String.fromCharCode(...b);const ext='.'+f.name.split('.').at(-1).toLowerCase();
 if(!t.ext.split(',').includes(ext))return false;
 if(ext==='.pdf')return t.id==='repair'||start.includes('%PDF-');
 if(['.jpg','.jpeg'].includes(ext))return b[0]===255&&b[1]===216;
 if(ext==='.png')return b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71;
 if(['.docx','.pptx','.xlsx'].includes(ext))return b[0]===80&&b[1]===75;
 if(ext==='.xls')return b[0]===208&&b[1]===207;
 return ext==='.csv';
}
async function add(list){
 if(!tool||unavailable(tool)||op)return;const seq=++uploads,t=tool;
 try{const next=[];for(const f of list){if(!f.size)throw Error('Empty file: '+f.name);if(!await fileType(f,t))throw Error('Unsupported or invalid file: '+f.name);next.push(f)}
 if(seq!==uploads||t!==tool)return;if(files.length+next.length>t.max){if(t.max===1&&next.length===1)files=[];else throw Error('Too many files for this tool.')}
 files.push(...next);drawFiles();status('');clearOutput();await initPreview()
 }catch(e){if(seq===uploads)status(e.message,true)}
}
picker.onchange=e=>{add([...e.target.files]);picker.value=''};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add([...e.dataTransfer.files])};
function drawOrder(){
 const l=$('pageOrder');if(!l)return;l.replaceChildren();
 pageOrder.forEach((p,i)=>{const entry=node('li','Page '+(p+1),'page-item');entry.draggable=true;
 entry.ondragstart=e=>{dragPage=i;e.dataTransfer.setData('text/plain',String(i))};
 entry.ondragover=e=>e.preventDefault();entry.ondrop=e=>{e.preventDefault();if(dragPage>=0&&dragPage!==i){pageOrder.splice(i,0,pageOrder.splice(dragPage,1)[0]);dragPage=-1;drawOrder()}};
 entry.ondragend=()=>dragPage=-1;
 if(i)entry.append(button('↑',()=>{[pageOrder[i-1],pageOrder[i]]=[pageOrder[i],pageOrder[i-1]];drawOrder()}));
 if(i+1<pageOrder.length)entry.append(button('↓',()=>{[pageOrder[i+1],pageOrder[i]]=[pageOrder[i],pageOrder[i+1]];drawOrder()}));
 entry.append(button('Duplicate',()=>{pageOrder.splice(i+1,0,p);drawOrder()}),button('Remove',()=>{pageOrder.splice(i,1);drawOrder()}));l.append(entry)
 })}
async function showFields(file,seq){
 const target=$('formFields');if(!target)return;target.replaceChildren();
 try{const fields=await formFields(file);if(seq!==rev)return;let count=0;
 for(const f of fields){if(!['PDFTextField','PDFCheckBox','PDFDropdown'].includes(f.type))continue;count++;const l=node('label',f.name),x=node(f.type==='PDFDropdown'?'select':'input');x.dataset.formname=f.name;
 if(f.type==='PDFDropdown'){for(const opt of f.choices){const y=node('option',opt);y.value=opt;x.append(y)}if(f.value)x.value=f.value}else if(f.type==='PDFCheckBox'){x.type='checkbox';x.checked=f.value}else x.value=f.value;l.append(x);target.append(l)}
 if(!count)target.append(node('p','No supported fields. You can add a text field above.'));
 }catch{if(seq===rev)target.textContent='Could not inspect form fields.'}
}
async function initPreview(){
 const seq=++rev,t=tool;clearView();boxes=[];pageOrder=[];drawOrder();
 if(!files[0]||t.ext!=='.pdf'||['protect','unlock','repair'].includes(t.id))return;
 const file=files[0];$('previewBox').hidden=false;$('previewStatus').textContent='Loading preview…';
 if(t.id==='forms')showFields(file,seq);
 try{const d=await openPDF(file);if(rev!==seq){await d.destroy();return}view=d;
 $('previewPage').max=d.numPages;$('previewPage').value=1;
 if(t.id==='organize'){pageOrder=Array.from({length:d.numPages},(_,i)=>i);drawOrder()}
 await drawPreview();if(rev!==seq)return;
 // Small previews for the first six pages; the page picker can navigate the entire document.
 for(let n=1;n<=Math.min(d.numPages,6);n++){if(rev!==seq)return;const thumb=await canvasPage(d,n,.12);if(rev!==seq)return;const b=button(String(n),()=>{$('previewPage').value=n;drawPreview()});b.setAttribute('aria-label','Preview page '+n);b.prepend(thumb.canvas);$('thumbs').append(b)}
 }catch(e){if(rev===seq)$('previewStatus').textContent='Preview unavailable: '+e.message}
}
let pstart=null;
function coords(e){const r=pv.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))}}
let background=null;
function drawBoxes(extra){
 if(!background)return;const ctx=pv.getContext('2d');ctx.clearRect(0,0,pv.width,pv.height);ctx.drawImage(background,0,0);
 ctx.fillStyle='#000';for(const b of [...boxes,...(extra?[extra]:[])])if(b.page===+$('previewPage').value)ctx.fillRect(b.x*pv.width,b.y*pv.height,b.w*pv.width,b.h*pv.height);
}
function box(a,b){return{page:a.page,x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}}
pv.onpointerdown=e=>{if(!view||!background||op)return;
 if(tool.id==='redact'){pstart={...coords(e),page:+$('previewPage').value};pv.setPointerCapture(e.pointerId);e.preventDefault()}
 else if(['edit','sign','watermark'].includes(tool.id)){const {x,y}=coords(e);$('f-x').value=Math.round(x*100);$('f-y').value=Math.round(y*100);if($('f-target'))$('f-target').value=$('previewPage').value;$('previewStatus').textContent='Position set from the displayed page. Check placement on rotated PDFs.'}
};
pv.onpointermove=e=>{if(pstart)drawBoxes(box(pstart,coords(e)))};
pv.onpointerup=e=>{if(!pstart)return;const b=box(pstart,coords(e));pstart=null;if(b.w>.006&&b.h>.006)boxes.push(b);drawBoxes();$('previewStatus').textContent=boxes.length+' redaction rectangles selected.'};
pv.onpointercancel=()=>{pstart=null;drawBoxes()};
async function drawPreview(){
 if(!view)return;const v=view,seq=++previewSeq,n=Math.max(1,Math.min(v.numPages,+$('previewPage').value||1));$('previewPage').value=n;
 try{const p=await canvasPage(v,n,1);if(seq!==previewSeq||v!==view)return;background=p.canvas;pv.width=p.canvas.width;pv.height=p.canvas.height;pv.toggleAttribute('data-mark',['redact','edit','sign','watermark'].includes(tool.id));drawBoxes();
 $('previewStatus').textContent='Page '+n+' of '+v.numPages+(tool.id==='redact'?' · Drag to mark a redaction.':'');
 }catch(e){if(seq===previewSeq)$('previewStatus').textContent='Could not render this page.'}
}
$('previewPage').onchange=drawPreview;
function options(){
 const o={boxes:[...boxes],order:[...pageOrder],form:Object.create(null)};
 for(const x of controls.querySelectorAll('input,select,textarea')){
 if(x.dataset.formname!==undefined)o.form[x.dataset.formname]=x.type==='checkbox'?x.checked:x.value;
 else if(x.id.startsWith('f-'))o[x.id.slice(2)]=x.type==='file'?x.files[0]:x.type==='checkbox'?x.checked:x.value;
 }return o;
}
function results(r){
 for(const f of r.files||[]){const u=URL.createObjectURL(f.blob);objUrls.push(u);const a=node('a','Download '+f.name,'primary');a.download=f.name;a.href=u;$('results').append(a)}
 if(r.compare){const wrap=node('div',undefined,'compare');for(const s of r.compare){const article=node('article'),pre=node('pre');article.append(node('strong',s.name));for(const [line,changed] of s.data)if(changed)pre.append(node('mark',line||' '));else pre.append(document.createTextNode(line+'\n'));article.append(pre);wrap.append(article)}$('results').append(wrap)}
 if(r.printHTML){
  const fr=node('iframe',undefined,'printframe');fr.title='Sanitized document print preview';fr.setAttribute('sandbox','allow-same-origin allow-modals');fr.srcdoc=r.printHTML;const b=button('Print / Save as PDF',()=>{fr.contentWindow.focus();fr.contentWindow.print()},'primary');b.disabled=true;fr.onload=()=>{b.disabled=false};$('results').append(fr,b)
 }
}
$('run').onclick=async()=>{
 if(!tool||unavailable(tool)||op)return;
 const t=tool,controller=new AbortController();op=controller;clearOutput();
 $('run').disabled=true;$('cancel').hidden=false;$('progress').hidden=false;$('progress').removeAttribute('value');status('Preparing the tool…');
 const c={signal:controller.signal,check:()=>controller.signal.throwIfAborted(),progress:(n,max)=>{if(op!==controller)return;$('progress').max=Math.max(max,1);$('progress').value=n;status('Processing '+n+' of '+max+'…')}};
 try{
  if(files.length<t.min||files.length>t.max)throw Error(t.min===t.max?'Select '+t.min+' file'+(t.min===1?'':'s')+'.':'Select at least '+t.min+' files.');
  const o=options();if(t.id==='organize'&&!o.order.length)throw Error('Keep at least one page in the document.');
  if(t.id==='redact'&&!o.boxes.length)throw Error('Mark at least one rectangle in the preview.');
  if(ink)o.ink=await new Promise((res,rej)=>ink.toBlob(b=>b?b.arrayBuffer().then(res,rej):rej(Error('Drawing could not be read.')),'image/png'));
  const r=await run(t.id,[...files],o,c);c.check();if(op!==controller)return;results(r);
  status(r.notice||(r.files?.length?'Done. Your download is ready.':'No download was created.'));
 }catch(e){if(op===controller)status(e.name==='PasswordException'?'This PDF needs a password. Use Unlock PDF first.':e.message||'Processing failed.',true);}
 finally{if(op===controller){op=null;$('progress').hidden=true;$('cancel').hidden=true;$('run').disabled=unavailable(tool);if($('f-password'))$('f-password').value=''}}
};
window.addEventListener('pagehide',()=>{clearOutput();clearView()});
cards();fromUrl();document.documentElement.dataset.release=build;

