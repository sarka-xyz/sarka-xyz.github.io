import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const configured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_ANON_KEY.includes('YOUR-SUPABASE');
let supabase = null;
if (configured) {
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (error) {
    console.error('Could not load the journal service.', error);
  }
}
const $ = (selector) => document.querySelector(selector);
const postList = $('#post-list');
const dialog = $('#editor-dialog');
const loginView = $('#login-view');
const adminView = $('#admin-view');
const form = $('#post-form');
const editor = $('#entry-editor');
const fontSelect = $('#font-family');
const deleteButton = $('#delete-post');

const demoPosts = [
  {id:'sample-1',title:'Blog Article Title',body:'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',created_at:new Date().toISOString(),is_published:true},
  {id:'sample-2',title:'Blog Article Title (Version w photo)',body:'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',created_at:new Date(Date.now()-86400000*8).toISOString(),image_url:null,image_url_2:null,placeholder_images:2,is_published:true}
];

function extractAudio(markup){
  const match=(markup||'').match(/\[\[FEYMI_AUDIO:([^\]]+)\]\]/);
  let url='';
  if(match){try{url=decodeURIComponent(match[1]);}catch{url='';}}
  return {body:(markup||'').replace(/\[\[FEYMI_AUDIO:[^\]]+\]\]/g,''),audioUrl:url==='undefined'?'':url};
}
function extractPublishedAt(markup){
  const match=(markup||'').match(/\[\[FEYMI_PUBLISHED_AT:([^\]]+)\]\]/);
  let publishedAt='';
  if(match){try{publishedAt=decodeURIComponent(match[1]);}catch{publishedAt='';}}
  return {body:(markup||'').replace(/\[\[FEYMI_PUBLISHED_AT:[^\]]+\]\]/g,''),publishedAt};
}
function extractPostNumber(markup){
  const match=(markup||'').match(/\[\[FEYMI_POST_NO:(\d+)\]\]/);
  return {body:(markup||'').replace(/\[\[FEYMI_POST_NO:\d+\]\]/g,''),postNumber:match?Number(match[1]):null};
}
function postTimestamp(post){
  const {publishedAt}=extractPublishedAt(post.body||'');
  const timestamp=Date.parse(publishedAt||post.created_at||'');
  return Number.isFinite(timestamp)?timestamp:0;
}
function calculatePostNumbers(items){
  const oldestFirst=(items||[]).filter(post=>post.is_published).slice().sort((a,b)=>postTimestamp(a)-postTimestamp(b));
  const numbers=new Map();
  const used=new Set();
  for(const post of oldestFirst){
    const {postNumber}=extractPostNumber(post.body||'');
    if(Number.isInteger(postNumber)&&postNumber>0){numbers.set(post.id,postNumber);used.add(postNumber);}
  }
  let nextNumber=1;
  for(const post of oldestFirst){
    if(numbers.has(post.id))continue;
    while(used.has(nextNumber))nextNumber++;
    numbers.set(post.id,nextNumber);
    used.add(nextNumber);
    nextNumber++;
  }
  return numbers;
}
function extractPhotoCaptions(markup){
  const match=(markup||'').match(/\[\[FEYMI_CAPTIONS:([^\]]+)\]\]/);
  let captions=[];
  if(match){try{const parsed=JSON.parse(decodeURIComponent(match[1]));if(Array.isArray(parsed))captions=parsed.slice(0,2).map(value=>typeof value==='string'?value:'');}catch{captions=[];}}
  return {body:(markup||'').replace(/\[\[FEYMI_CAPTIONS:[^\]]+\]\]/g,''),captions};
}
function extractPhotoLayout(markup){
  const defaults=[{x:0,y:0,size:100},{x:0,y:0,size:100}];
  const match=(markup||'').match(/\[\[FEYMI_LAYOUT:([^\]]+)\]\]/);
  if(!match)return {body:markup||'',layouts:defaults};
  let layouts=defaults;
  try{
    const parsed=JSON.parse(decodeURIComponent(match[1]));
    if(Array.isArray(parsed))layouts=defaults.map((fallback,index)=>{
      const item=parsed[index]||{};
      const number=(value,defaultValue,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(value))?Number(value):defaultValue));
      return {x:number(item.x,0,-50,50),y:number(item.y,0,-50,50),size:number(item.size,100,60,150)};
    });
  }catch{layouts=defaults;}
  return {body:(markup||'').replace(/\[\[FEYMI_LAYOUT:[^\]]+\]\]/g,''),layouts};
}
function sanitizeHTML(markup){
  const parsed = new DOMParser().parseFromString(markup || '', 'text/html');
  const allowed = new Set(['A','B','STRONG','I','EM','U','P','DIV','BR','UL','OL','LI','IMG']);
  function copy(node){
    if(node.nodeType===Node.TEXT_NODE) return document.createTextNode(node.textContent);
    if(node.nodeType!==Node.ELEMENT_NODE) return document.createDocumentFragment();
    if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG'].includes(node.tagName)) return document.createDocumentFragment();
    let output=allowed.has(node.tagName)?document.createElement(node.tagName.toLowerCase()):document.createDocumentFragment();
    if(node.tagName==='A'){
      try{
        const href=new URL(node.getAttribute('href')||'',window.location.href);
        if(['http:','https:','mailto:'].includes(href.protocol)){
          output.setAttribute('href',href.href);
          if(node.hasAttribute('download'))output.setAttribute('download',node.getAttribute('download')||'');
          else if(href.protocol!=='mailto:'){output.setAttribute('target','_blank');output.setAttribute('rel','noopener noreferrer');}
        }else output=document.createDocumentFragment();
      }catch{output=document.createDocumentFragment();}
    }
    if(node.tagName==='IMG'){
      try{
        const src=new URL(node.getAttribute('src')||'',window.location.href);
        if(src.protocol==='https:'){
          output.setAttribute('src',src.href);
          output.setAttribute('alt',node.getAttribute('alt')||'');
          output.className='inline-entry-image';
          output.loading='lazy';
        }else output=document.createDocumentFragment();
      }catch{output=document.createDocumentFragment();}
    }
    for(const child of node.childNodes) output.append(copy(child));
    return output;
  }
  const safe=document.createElement('div');
  for(const child of parsed.body.childNodes) safe.append(copy(child));
  return safe.innerHTML;
}
function formatAudioTime(seconds){
  if(!Number.isFinite(seconds))return '0:00';
  const whole=Math.floor(seconds);
  return `${Math.floor(whole/60)}:${String(whole%60).padStart(2,'0')}`;
}
function makeAudioPlayer(url,title){
  const player=document.createElement('div');player.className='entry-audio-player';
  const audio=document.createElement('audio');audio.className='audio-source';audio.preload='metadata';audio.src=url;audio.setAttribute('aria-label',`Audio for ${title}`);
  const toggle=document.createElement('button');toggle.type='button';toggle.className='audio-toggle';toggle.textContent='▶';toggle.setAttribute('aria-label','Play audio');
  const panel=document.createElement('div');panel.className='audio-panel';
  const label=document.createElement('div');label.className='audio-label';label.textContent='LISTEN';
  const controls=document.createElement('div');controls.className='audio-controls';
  const current=document.createElement('span');current.className='audio-time';current.textContent='0:00';
  const seek=document.createElement('input');seek.className='audio-seek';seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.setAttribute('aria-label',`Seek in audio for ${title}`);
  const duration=document.createElement('span');duration.className='audio-time';duration.textContent='0:00';
  controls.append(current,seek,duration);panel.append(label,controls);player.append(audio,toggle,panel);
  function sync(){
    const total=Number.isFinite(audio.duration)?audio.duration:0;
    current.textContent=formatAudioTime(audio.currentTime);
    duration.textContent=formatAudioTime(total);
    const progress=total?Math.min(100,audio.currentTime/total*100):0;
    seek.value=String(total?Math.round(audio.currentTime/total*1000):0);
    seek.style.setProperty('--audio-progress',`${progress}%`);
  }
  toggle.addEventListener('click',()=>{if(audio.paused){audio.play().catch(()=>{label.textContent='AUDIO UNAVAILABLE';});}else audio.pause();});
  audio.addEventListener('play',()=>{toggle.textContent='Ⅱ';toggle.setAttribute('aria-label','Pause audio');});
  audio.addEventListener('pause',()=>{toggle.textContent='▶';toggle.setAttribute('aria-label','Play audio');});
  audio.addEventListener('ended',()=>{audio.currentTime=0;sync();});
  audio.addEventListener('timeupdate',sync);audio.addEventListener('loadedmetadata',sync);
  audio.addEventListener('error',()=>{label.textContent='AUDIO UNAVAILABLE';});
  seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration)){audio.currentTime=(Number(seek.value)/1000)*audio.duration;sync();}});
  return player;
}
let activePhotos=[];let activePhotoIndex=0;
const photoViewer=$('#photo-viewer');
function showViewerPhoto(){
  if(!activePhotos.length)return;
  const item=activePhotos[activePhotoIndex];
  $('#photo-viewer-image').src=item.url;
  $('#photo-viewer-image').alt=item.caption||`Photo ${activePhotoIndex+1} of ${activePhotos.length}`;
  const caption=$('#photo-viewer-caption');
  caption.textContent=item.caption||'';caption.hidden=!item.caption;
  $('#photo-viewer-count').textContent=activePhotos.length>1?`${String(activePhotoIndex+1).padStart(2,'0')} / ${String(activePhotos.length).padStart(2,'0')}`:'';
  $('#photo-prev').hidden=activePhotos.length<2;$('#photo-next').hidden=activePhotos.length<2;
}
function openPhotoViewer(items,index){
  activePhotos=items;activePhotoIndex=index;showViewerPhoto();photoViewer.showModal();
}
$('#photo-close').addEventListener('click',()=>photoViewer.close());
$('#photo-prev').addEventListener('click',()=>{activePhotoIndex=(activePhotoIndex-1+activePhotos.length)%activePhotos.length;showViewerPhoto();});
$('#photo-next').addEventListener('click',()=>{activePhotoIndex=(activePhotoIndex+1)%activePhotos.length;showViewerPhoto();});
photoViewer.addEventListener('keydown',event=>{if(event.key==='ArrowRight'&&activePhotos.length>1){activePhotoIndex=(activePhotoIndex+1)%activePhotos.length;showViewerPhoto();}if(event.key==='ArrowLeft'&&activePhotos.length>1){activePhotoIndex=(activePhotoIndex-1+activePhotos.length)%activePhotos.length;showViewerPhoto();}});
photoViewer.addEventListener('click',event=>{if(event.target===photoViewer)photoViewer.close();});
function renderPosts(items){
  postList.replaceChildren();
  $('#empty-state').hidden=items.length>0;
  const postNumbers=calculatePostNumbers(items);
  const newestFirst=[...items].sort((a,b)=>postTimestamp(b)-postTimestamp(a));
  for(const [index,post] of newestFirst.entries()){
    if(index){const divider=document.createElement('div');divider.className='entry-divider';divider.setAttribute('aria-hidden','true');const star=document.createElement('span');star.className='asset-box';const image=document.createElement('img');image.src='assets/Star.svg';image.alt='';star.append(image);divider.append(star);postList.append(divider);}
    const article=document.createElement('article');article.className='post';
    const heading=document.createElement('h2');heading.textContent=post.title;
    const {body:withoutPostNumber}=extractPostNumber(post.body||'');const {body:withoutPublishedAt,publishedAt}=extractPublishedAt(withoutPostNumber);const {body:withoutAudio,audioUrl}=extractAudio(withoutPublishedAt);const {body:withoutCaptions,captions}=extractPhotoCaptions(withoutAudio);const {body:cleanBody,layouts}=extractPhotoLayout(withoutCaptions);
    const copy=document.createElement('div');const font=['garamond','iosevka'].includes(post.font_family)?post.font_family:'default';copy.className=`post-copy font-${font}`;copy.innerHTML=sanitizeHTML(cleanBody);
    article.append(heading);
    const dateValue=publishedAt||post.created_at;
    if(dateValue){
      const date=new Date(dateValue);
      if(!Number.isNaN(date.getTime())){
        const meta=document.createElement('p');
        meta.className='post-meta';
        const number=document.createElement('span');
        number.className='post-number';
        number.textContent=String(postNumbers.get(post.id)||index+1).padStart(3,'0');
        const time=document.createElement('time');
        time.dateTime=date.toISOString();
        time.textContent=new Intl.DateTimeFormat('en',{day:'numeric',month:'long',year:'numeric'}).format(date);
        time.setAttribute('aria-label',`Originally published ${time.textContent}`);
        meta.append(number,document.createTextNode(' '),time);
        meta.setAttribute('aria-label',`Entry ${number.textContent}, originally published ${time.textContent}`);
        article.append(meta);
      }
    }
    if(audioUrl)article.append(makeAudioPlayer(audioUrl,post.title));
    const sources=[post.image_url,post.image_url_2].filter(Boolean);
    if(sources.length){const photos=sources.map((url,i)=>({url,caption:captions[i]||''}));const media=document.createElement('div');media.className=`post-media-set gallery-count-${photos.length}`;photos.forEach((photo,i)=>{const button=document.createElement('button');const layout=layouts[i]||{x:0,y:0,size:100};button.type='button';button.className=`gallery-photo gallery-photo-${i+1}`;button.style.setProperty('--photo-x',`${layout.x}%`);button.style.setProperty('--photo-y',`${layout.y}%`);button.style.setProperty('--photo-scale',String(layout.size/100));button.setAttribute('aria-label',photo.caption?`Open photo: ${photo.caption}`:`Open photo ${i+1} of ${photos.length}`);const image=document.createElement('img');image.className='post-media';image.src=photo.url;image.alt=photo.caption||'';image.loading='lazy';button.append(image);button.addEventListener('click',()=>openPhotoViewer(photos,i));media.append(button);});article.append(media);}
    article.append(copy);postList.append(article);
  }
}
async function loadPublicPosts(){
  if(!supabase){renderPosts(demoPosts);return;}
  const {data,error}=await supabase.from('journal_posts').select('id,title,body,image_url,image_url_2,font_family,created_at,is_published').eq('is_published',true).order('created_at',{ascending:false});
  if(error){$('#empty-state').hidden=false;$('#empty-state').textContent='The journal could not load right now.';return;}
  renderPosts(data||[]);
}
function showMessage(node,message,type=''){node.textContent=message;node.className=`form-message ${type}`;}
function openDialog(){dialog.showModal();syncSession();}
async function syncSession(){
  if(!supabase){loginView.hidden=false;adminView.hidden=true;showMessage($('#login-message'),'Connect the site to Supabase first. Setup steps are in README.md.','error');return;}
  const {data:{session}}=await supabase.auth.getSession();
  loginView.hidden=!!session;adminView.hidden=!session;
  if(session){$('#signed-in-as').textContent=session.user.email;await loadAdminPosts();if(!form.elements.id.value)resetForm();}
}
let activePublishedAt=null;
let activePostNumber=null;
function resetForm(){form.reset();activePublishedAt=null;activePostNumber=null;syncLayoutOutputs();form.elements.id.value='';editor.innerHTML='';editor.className='entry-editor font-default';deleteButton.hidden=true;showMessage($('#post-message'),'');document.querySelectorAll('.admin-entry').forEach(button=>button.classList.remove('active'));}
async function loadAdminPosts(){
  const list=$('#admin-post-list');list.replaceChildren();
  const {data,error}=await supabase.from('journal_posts').select('*').order('updated_at',{ascending:false});
  if(error){showMessage($('#post-message'),error.message,'error');return;}
  const postNumbers=calculatePostNumbers(data||[]);
  for(const post of data||[]){
    post.post_number=postNumbers.get(post.id)||null;
    const {postNumber}=extractPostNumber(post.body||'');
    if(post.is_published&&!postNumber&&post.post_number){
      const numberedBody=`${post.body||''}[[FEYMI_POST_NO:${String(post.post_number).padStart(3,'0')}]]`;
      const {error:numberSaveError}=await supabase.from('journal_posts').update({body:numberedBody}).eq('id',post.id);
      if(!numberSaveError)post.body=numberedBody;
    }
    const button=document.createElement('button');button.type='button';button.className='admin-entry';button.innerHTML='';const title=document.createElement('span');title.textContent=post.title;const status=document.createElement('span');status.textContent=post.is_published?'Published':'Draft';button.append(title,status);button.addEventListener('click',()=>editPost(post,button));list.append(button);}
}
function editPost(post,button){const {body:withoutPostNumber,postNumber}=extractPostNumber(post.body||'');activePostNumber=postNumber||post.post_number||null;const {body:withoutPublishedAt,publishedAt}=extractPublishedAt(withoutPostNumber);activePublishedAt=publishedAt||(post.is_published?post.created_at:null);const {body:withoutAudio,audioUrl}=extractAudio(withoutPublishedAt);const {body:withoutCaptions,captions}=extractPhotoCaptions(withoutAudio);const {body:cleanBody,layouts}=extractPhotoLayout(withoutCaptions);form.elements.id.value=post.id;form.elements.title.value=post.title;editor.innerHTML=sanitizeHTML(cleanBody);form.elements.audio_url.value=audioUrl;form.elements.image_caption.value=captions[0]||'';form.elements.image_caption_2.value=captions[1]||'';form.elements.image_x.value=layouts[0].x;form.elements.image_y.value=layouts[0].y;form.elements.image_size.value=layouts[0].size;form.elements.image_2_x.value=layouts[1].x;form.elements.image_2_y.value=layouts[1].y;form.elements.image_2_size.value=layouts[1].size;syncLayoutOutputs();fontSelect.value=['garamond','iosevka'].includes(post.font_family)?post.font_family:'default';editor.className=`entry-editor font-${fontSelect.value}`;deleteButton.hidden=false;form.elements.image_url.value=post.image_url||'';form.elements.image_url_2.value=post.image_url_2||'';document.querySelectorAll('.admin-entry').forEach(item=>item.classList.remove('active'));button.classList.add('active');showMessage($('#post-message'),'');}
async function savePost(publish){
  const formatted=sanitizeHTML(editor.innerHTML);
  const audioUrl=form.elements.audio_url.value.trim();
  if(audioUrl){try{const parsed=new URL(audioUrl);if(parsed.protocol!=='https:')throw new Error('https');}catch{showMessage($('#post-message'),'Use a direct HTTPS audio link.','error');return;}}
  if(!editor.innerText.trim()&&!editor.querySelector('img')){showMessage($('#post-message'),'Please write an entry first.','error');return;}
  const captions=[form.elements.image_caption.value.trim(),form.elements.image_caption_2.value.trim()];const audioMarker=audioUrl?`[[FEYMI_AUDIO:${encodeURIComponent(audioUrl)}]]`:'';const captionMarker=captions.some(Boolean)?`[[FEYMI_CAPTIONS:${encodeURIComponent(JSON.stringify(captions))}]]`:'';const layouts=[{x:Number(form.elements.image_x.value),y:Number(form.elements.image_y.value),size:Number(form.elements.image_size.value)},{x:Number(form.elements.image_2_x.value),y:Number(form.elements.image_2_y.value),size:Number(form.elements.image_2_size.value)}];const layoutMarker=layouts.some(layout=>layout.x!==0||layout.y!==0||layout.size!==100)?`[[FEYMI_LAYOUT:${encodeURIComponent(JSON.stringify(layouts))}]]`:'';let postNumber=activePostNumber;
  if(publish&&!postNumber){
    const {data:publishedEntries,error:numberError}=await supabase.from('journal_posts').select('id,body,created_at,is_published').eq('is_published',true);
    if(numberError){showMessage($('#post-message'),numberError.message,'error');return;}
    const currentNumbers=calculatePostNumbers(publishedEntries||[]);
    postNumber=Math.max(0,...currentNumbers.values())+1;
  }
  const postNumberMarker=postNumber?`[[FEYMI_POST_NO:${String(postNumber).padStart(3,'0')}]]`:'';
  const publicationDate=activePublishedAt||(publish?new Date().toISOString():null);const publicationMarker=publicationDate?`[[FEYMI_PUBLISHED_AT:${encodeURIComponent(publicationDate)}]]`:'';const storedBody=`${formatted}${audioMarker}${captionMarker}${layoutMarker}${postNumberMarker}${publicationMarker}`;
  form.elements.body.value=storedBody;
  if(!form.reportValidity())return;
  const {data:{user}}=await supabase.auth.getUser();
  const payload={title:form.elements.title.value.trim(),body:storedBody,font_family:fontSelect.value,image_url:form.elements.image_url.value.trim()||null,image_url_2:form.elements.image_url_2.value.trim()||null,is_published:publish,updated_at:new Date().toISOString(),author_id:user.id};
  const id=form.elements.id.value;
  const query=id?supabase.from('journal_posts').update(payload).eq('id',id):supabase.from('journal_posts').insert(payload);
  const {error}=await query;
  if(error){showMessage($('#post-message'),error.message,'error');return;}
  if(publicationDate)activePublishedAt=publicationDate;
  if(postNumber)activePostNumber=postNumber;
  showMessage($('#post-message'),publish?'Published.':'Draft saved.','success');
  await loadAdminPosts();await loadPublicPosts();
}

$('#open-editor').addEventListener('click',openDialog);
$('#close-editor').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',(event)=>{if(event.target===dialog)dialog.close();});
$('#new-post').addEventListener('click',resetForm);
function syncLayoutOutputs(){
  document.querySelectorAll('[data-range-output]').forEach(output=>{
    const input=form.elements.namedItem(output.dataset.rangeOutput);
    if(input)output.textContent=`${input.value}%`;
  });
}
document.querySelectorAll('.photo-layout-controls input[type="range"]').forEach(input=>input.addEventListener('input',syncLayoutOutputs));
syncLayoutOutputs();

fontSelect.addEventListener('change',()=>{editor.className=`entry-editor font-${fontSelect.value}`;editor.focus();});
document.querySelectorAll('[data-command]').forEach(button=>{button.addEventListener('mousedown',event=>event.preventDefault());button.addEventListener('click',()=>{editor.focus();document.execCommand(button.dataset.command,false,null);});});
deleteButton.addEventListener('click',async()=>{const id=form.elements.id.value;if(!id)return;if(!window.confirm('Delete this entry permanently? This cannot be undone.'))return;const {error}=await supabase.from('journal_posts').delete().eq('id',id);if(error){showMessage($('#post-message'),error.message,'error');return;}resetForm();await loadAdminPosts();await loadPublicPosts();});
$('#add-link').addEventListener('mousedown',event=>event.preventDefault());
$('#add-link').addEventListener('click',()=>{
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||!editor.contains(selection.anchorNode)){
    showMessage($('#post-message'),'Select the words you want to link first.','error');editor.focus();return;
  }
  const input=window.prompt('Paste the link for the selected words:');
  if(!input)return;
  const value=input.trim();
  let parsed;
  try{parsed=new URL(/^(https?:|mailto:)/i.test(value)?value:`https://${value}`);}catch{showMessage($('#post-message'),'Enter a valid web link or email link.','error');return;}
  if(!['http:','https:','mailto:'].includes(parsed.protocol)){showMessage($('#post-message'),'Enter a valid web link or email link.','error');return;}
  editor.focus();document.execCommand('createLink',false,parsed.href);
  showMessage($('#post-message'),'Link added.','success');
});
$('#add-inline-image').addEventListener('mousedown',event=>event.preventDefault());
$('#add-inline-image').addEventListener('click',()=>{
  const selection=window.getSelection();
  const savedRange=selection&&selection.rangeCount&&editor.contains(selection.anchorNode)?selection.getRangeAt(0).cloneRange():null;
  const input=window.prompt('Paste a direct HTTPS image or GIF link:');
  if(!input)return;
  const value=input.trim();
  let parsed;
  try{parsed=new URL(/^https:\/\//i.test(value)?value:`https://${value}`);}catch{showMessage($('#post-message'),'Enter a valid HTTPS image link.','error');return;}
  if(parsed.protocol!=='https:'){showMessage($('#post-message'),'Use an HTTPS image link.','error');return;}
  const image=document.createElement('img');
  image.src=parsed.href;
  image.alt='';
  image.className='inline-entry-image';
  editor.focus();
  if(savedRange){
    selection.removeAllRanges();
    selection.addRange(savedRange);
    savedRange.deleteContents();
    savedRange.insertNode(image);
    savedRange.setStartAfter(image);
    savedRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(savedRange);
  }else editor.append(image);
  showMessage($('#post-message'),'Image added to the entry.','success');
});
$('#add-download-link').addEventListener('mousedown',event=>event.preventDefault());
$('#add-download-link').addEventListener('click',()=>{
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||!editor.contains(selection.anchorNode)){
    showMessage($('#post-message'),'Select the words you want to use as the download link first.','error');editor.focus();return;
  }
  const input=window.prompt('Paste the direct PDF file URL:');
  if(!input)return;
  const value=input.trim();
  let parsed;
  try{parsed=new URL(/^(https?:)/i.test(value)?value:`https://${value}`);}catch{showMessage($('#post-message'),'Enter a valid PDF URL.','error');return;}
  if(!['http:','https:'].includes(parsed.protocol)){showMessage($('#post-message'),'Enter a valid PDF URL.','error');return;}
  editor.focus();document.execCommand('createLink',false,parsed.href);
  const current=window.getSelection()?.anchorNode;
  const selectedElement=current?.nodeType===Node.ELEMENT_NODE?current:current?.parentElement;
  const link=selectedElement?.closest('a');
  if(link){link.setAttribute('download','');link.removeAttribute('target');link.removeAttribute('rel');}
  showMessage($('#post-message'),'Download link added.','success');
});
$('#save-draft').addEventListener('click',()=>savePost(false));
$('#publish-post').addEventListener('click',()=>savePost(true));
$('#login-form').addEventListener('submit',async(event)=>{event.preventDefault();if(!supabase)return;const data=new FormData(event.currentTarget);const {error}=await supabase.auth.signInWithPassword({email:data.get('email'),password:data.get('password')});if(error){showMessage($('#login-message'),error.message,'error');return;}showMessage($('#login-message'),'');await syncSession();});
$('#sign-out').addEventListener('click',async()=>{await supabase.auth.signOut();form.reset();await syncSession();});
const wordmarkWrap=$('.wordmark-wrap');
if(wordmarkWrap){
  let targetAngle=0;
  let currentAngle=0;
  let animationFrame=0;
  const initialScrollY=window.scrollY;
  const maxScrollForTilt=1800;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const paintAngle=()=>{
    animationFrame=0;
    const difference=targetAngle-currentAngle;
    currentAngle=Math.abs(difference)<0.05?targetAngle:currentAngle+difference*0.22;
    wordmarkWrap.style.setProperty('--wordmark-tilt',`${currentAngle}deg`);
    if(Math.abs(targetAngle-currentAngle)>=0.05)animationFrame=requestAnimationFrame(paintAngle);
  };
  const updateWordmark=()=>{
    const scrolled=window.scrollY-initialScrollY;
    targetAngle=Math.max(0,Math.min(45,(scrolled/maxScrollForTilt)*45));
    if(reducedMotion.matches){
      currentAngle=targetAngle;
      wordmarkWrap.style.setProperty('--wordmark-tilt',`${currentAngle}deg`);
    }else if(!animationFrame)animationFrame=requestAnimationFrame(paintAngle);
  };
  window.addEventListener('scroll',updateWordmark,{passive:true});
  reducedMotion.addEventListener('change',updateWordmark);
}
loadPublicPosts();
