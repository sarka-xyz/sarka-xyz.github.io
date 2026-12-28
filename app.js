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
let posts = [];

const demoPosts = [
  {id:'sample-1',title:'Blog Article Title',body:'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',created_at:new Date().toISOString(),is_published:true},
  {id:'sample-2',title:'Blog Article Title (Version w photo)',body:'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',created_at:new Date(Date.now()-86400000*8).toISOString(),image_url:null,image_url_2:null,placeholder_images:2,is_published:true}
];

function renderPosts(items){
  postList.replaceChildren();
  $('#empty-state').hidden=items.length>0;
  for(const [index,post] of items.entries()){
    if(index){const divider=document.createElement('div');divider.className='entry-divider';divider.setAttribute('aria-hidden','true');const star=document.createElement('span');star.className='asset-box';const image=document.createElement('img');image.src='assets/Star.svg';image.alt='';star.append(image);divider.append(star);postList.append(divider);}
    const article=document.createElement('article');article.className='post';
    const heading=document.createElement('h2');heading.textContent=post.title;
    const copy=document.createElement('div');copy.className='post-copy';copy.textContent=post.body;
    article.append(heading);
    const sources=[post.image_url,post.image_url_2].filter(Boolean);
    if(sources.length||post.placeholder_images){const media=document.createElement('div');media.className='post-media-set';for(const source of sources){const image=document.createElement('img');image.className='post-media';image.src=source;image.alt='';image.loading='lazy';media.append(image);}for(let n=sources.length;n<(post.placeholder_images||0);n++){const placeholder=document.createElement('div');placeholder.className='post-placeholder';media.append(placeholder);}article.append(media);}
    article.append(copy);postList.append(article);
  }
}
async function loadPublicPosts(){
  if(!supabase){renderPosts(demoPosts);return;}
  const {data,error}=await supabase.from('journal_posts').select('id,title,body,image_url,image_url_2,created_at,is_published').eq('is_published',true).order('created_at',{ascending:false});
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
function resetForm(){form.reset();form.elements.id.value='';showMessage($('#post-message'),'');document.querySelectorAll('.admin-entry').forEach(button=>button.classList.remove('active'));}
async function loadAdminPosts(){
  const list=$('#admin-post-list');list.replaceChildren();
  const {data,error}=await supabase.from('journal_posts').select('*').order('updated_at',{ascending:false});
  if(error){showMessage($('#post-message'),error.message,'error');return;}
  for(const post of data||[]){const button=document.createElement('button');button.type='button';button.className='admin-entry';button.innerHTML='';const title=document.createElement('span');title.textContent=post.title;const status=document.createElement('span');status.textContent=post.is_published?'Published':'Draft';button.append(title,status);button.addEventListener('click',()=>editPost(post,button));list.append(button);}
}
function editPost(post,button){form.elements.id.value=post.id;form.elements.title.value=post.title;form.elements.body.value=post.body;form.elements.image_url.value=post.image_url||'';form.elements.image_url_2.value=post.image_url_2||'';document.querySelectorAll('.admin-entry').forEach(item=>item.classList.remove('active'));button.classList.add('active');showMessage($('#post-message'),'');}
async function savePost(publish){
  if(!form.reportValidity())return;
  const {data:{user}}=await supabase.auth.getUser();
  const payload={title:form.elements.title.value.trim(),body:form.elements.body.value.trim(),image_url:form.elements.image_url.value.trim()||null,image_url_2:form.elements.image_url_2.value.trim()||null,is_published:publish,updated_at:new Date().toISOString(),author_id:user.id};
  const id=form.elements.id.value;
  const query=id?supabase.from('journal_posts').update(payload).eq('id',id):supabase.from('journal_posts').insert(payload);
  const {error}=await query;
  if(error){showMessage($('#post-message'),error.message,'error');return;}
  showMessage($('#post-message'),publish?'Published.':'Draft saved.','success');
  await loadAdminPosts();await loadPublicPosts();
}

$('#open-editor').addEventListener('click',openDialog);
$('#close-editor').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',(event)=>{if(event.target===dialog)dialog.close();});
$('#new-post').addEventListener('click',resetForm);
$('#save-draft').addEventListener('click',()=>savePost(false));
$('#publish-post').addEventListener('click',()=>savePost(true));
$('#login-form').addEventListener('submit',async(event)=>{event.preventDefault();if(!supabase)return;const data=new FormData(event.currentTarget);const {error}=await supabase.auth.signInWithPassword({email:data.get('email'),password:data.get('password')});if(error){showMessage($('#login-message'),error.message,'error');return;}showMessage($('#login-message'),'');await syncSession();});
$('#sign-out').addEventListener('click',async()=>{await supabase.auth.signOut();form.reset();await syncSession();});
loadPublicPosts();
