// Habwah web — SPA game logic. Data via HabwahDB (js/cloud.js).
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=(s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=(p="id")=>p+"-"+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const app=$("#app");
let S=null;                 // persisted state
let view="home";
let setup=null;             // setup selections
let game=null;              // active game
let current=null;           // current question cell
let timer={sec:0,id:null,running:false};
let adminTab="questions", adminCat="all", adminSearch="";
let qState=null; // ephemeral special-mechanic state for current cell
// Lovable merge: theme, activation codes/balance, played tracking
// ── Migration: placeholders & wrong seed images ─────────────────
// Old demo-AI placeholders («سؤال X رقم N — عدّله هنا») in existing
// cloud/local state are replaced with real bank questions (same
// category + points, by occurrence), preserving id and user media.
// Edited (non-placeholder) questions are never touched. Category
// images that are exact old picsum seed URLs become designed art.
const PLACEHOLDER_RE=/^\s*سؤال\s+.+?\s+رقم\s*(\d+)\s*[—–-]\s*عدّله هنا\s*$/;
const OLD_SEED_IMG_RE=/^https:\/\/picsum\.photos\/seed\/habwah-[^/]+\/640\/400$/;
let _migrating=false,_migrationSaveQueued=false;
function bankForCategory(cat){
  const bank=window.HABWAH_QUESTION_BANK||{};
  if(cat&&bank[cat.id])return bank[cat.id];
  const seedCat=(window.HABWAH_SEED.categories||[]).find(c=>cat&&c.name===cat.name);
  if(seedCat&&bank[seedCat.id])return bank[seedCat.id];
  return bank.generic||[];
}
function migrateState(){
  if(!S||_migrating)return false;
  _migrating=true;let changed=false;
  try{
    const seedQ={};(window.HABWAH_SEED.questions||[]).forEach(q=>seedQ[q.id]=q);
    S.categories.forEach(c=>{if(c.image&&OLD_SEED_IMG_RE.test(c.image)){c.image="";changed=true;}});
    const seen={};
    S.questions.forEach(q=>{
      if(q.qImage&&OLD_SEED_IMG_RE.test(q.qImage)){
        q.qImage=(seedQ[q.id]&&seedQ[q.id].qImage)||"";changed=true;}
      if(q.aImage&&OLD_SEED_IMG_RE.test(q.aImage)){q.aImage="";changed=true;}
      if(!PLACEHOLDER_RE.test(String(q.text||"")))return;
      const cat=catById(q.categoryId);
      const bank=bankForCategory(cat);
      const samePoints=bank.filter(b=>b.points===q.points);
      const pool=samePoints.length?samePoints:bank;
      if(!pool.length)return;
      const key=q.categoryId+":"+q.points;
      const occ=seen[key]||0;seen[key]=occ+1;
      const b=pool[occ%pool.length];
      q.text=b.text;q.answer=b.answer;
      if(b.name!==undefined)q.name=b.name;
      if(b.items!==undefined)q.items=[...b.items];
      if(b.letter!==undefined)q.letter=b.letter;
      if(b.kind!==undefined)q.kind=b.kind;
      if(b.missing!==undefined)q.missing=b.missing;
      if(cat&&(cat.id==="wala"||catType(cat)==="wala"||catType(cat)==="blur")
         &&(!q.qImage||OLD_SEED_IMG_RE.test(q.qImage))&&window.HABWAH_SECRET_IMG)
        q.qImage=window.HABWAH_SECRET_IMG(b.emoji||"❓",b.name||b.answer);
      changed=true;
    });
  }finally{_migrating=false;}
  if(changed&&!_migrationSaveQueued){_migrationSaveQueued=true;
    setTimeout(()=>{_migrationSaveQueued=false;save();},0);}
  return changed;
}
// Designed category art: rich gradient + big icon (never a wrong photo)
const CAT_ART={football:["#0a7a3d","#063f3a"],wala:["#7c3aed","#2b1d6e"],
 general:["#f59e0b","#b45309"],history:["#92400e","#451a03"],geo:["#0284c7","#0c4a6e"],
 screen:["#be123c","#500724"],science:["#0d9488","#134e4a"],food:["#ea580c","#7c2d12"],
 letters:["#2563eb","#172554"],blur:["#64748b","#1e293b"],order:["#db2777","#500724"],
 nodots:["#65a30d","#365314"],wordtypes:["#0891b2","#164e63"],lista:["#d97706","#451a03"],
 "wala-football":["#0a7a3d","#2b1d6e"],restaurants:["#e63329","#7c2d12"],prophets:["#0d9488","#134e4a"]};
function catArt(c,cls,light){
  if(c&&c.image)return `<img class="${cls||""}" src="${esc(c.image)}" alt="">`;
  if(light)return `<span class="cat-art cat-art-light ${cls||""}" aria-hidden="true"><i>${esc(c?c.icon||"❓":"❓")}</i></span>`;
  const pal=(c&&CAT_ART[c.id])||["#4b2bb3","#24165c"];
  return `<span class="cat-art ${cls||""}" style="background:radial-gradient(circle at 78% 18%,#ffffff3d,transparent 42%),linear-gradient(145deg,${pal[0]},${pal[1]})" aria-hidden="true"><i>${esc(c?c.icon||"❓":"❓")}</i></span>`;
}
// Fullscreen toggle (game + setup)
function fsBtn(compact){return compact
  ?`<button type="button" class="fs-btn fs-compact" data-fs data-fs-compact="1" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button>`
  :`<button type="button" class="fs-btn" data-fs aria-label="ملء الشاشة">⛶ ملء الشاشة</button>`;}
async function toggleFullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch(e){toast("المتصفح منع ملء الشاشة — جرّب تدوير الجوال أو زر المتصفح");}
  syncFsButtons();
}
function syncFsButtons(){
  const on=!!document.fullscreenElement;
  $$("[data-fs]").forEach(b=>{const compact=b.dataset.fsCompact;
    b.textContent=compact?"⛶":(on?"⛶ خروج من ملء الشاشة":"⛶ ملء الشاشة");
    b.setAttribute("aria-label",on?"خروج من ملء الشاشة":"ملء الشاشة");
    if(compact)b.title=on?"خروج من ملء الشاشة":"ملء الشاشة";});
}
document.addEventListener("fullscreenchange",syncFsButtons);
document.addEventListener("click",e=>{
  if(e.target.closest("[data-fs]"))toggleFullscreen();});
function ensureState(){S.activation=S.activation||{enabled:false,codes:[]};S.played=S.played||[];
  S.profile=S.profile||{firstName:"",lastName:"",phone:"",country:"+966",avatar:""};
  S.reports=S.reports||[];
  // Seed v2: merge newly added categories (ولا كلمة كروية/مطاعم السعودية/
  // قصص الأنبياء) into existing cloud/local state once, without wiping data
  if(!S.seedV2&&window.HABWAH_SEED){let added=false;
    ["wala-football","restaurants","prophets"].forEach(id=>{
      const sc=window.HABWAH_SEED.categories.find(c=>c.id===id);
      if(sc&&!S.categories.some(c=>c.id===id)){S.categories.push({...sc});added=true;
        window.HABWAH_SEED.questions.filter(q=>q.categoryId===id).forEach(q=>{
          if(!S.questions.some(x=>x.id===q.id))S.questions.push({...q});});}});
    S.seedV2=true;
    if(added&&!_migrationSaveQueued){_migrationSaveQueued=true;
      setTimeout(()=>{_migrationSaveQueued=false;save();},0);}}
  // One-time merge of special categories into existing cloud/local state
  const seed=window.HABWAH_SEED;
  if(seed){seed.categories.forEach(sc=>{const ex=S.categories.find(c=>c.id===sc.id);
    if(ex){ex.type=ex.type||sc.type;ex.group=ex.group||sc.group;}
    else if(!S.specialV1){S.categories.push({...sc});
      seed.questions.filter(q=>q.categoryId===sc.id).forEach(q=>{
        if(!S.questions.some(x=>x.id===q.id))S.questions.push({...q});});}});
    S.specialV1=true;}
  S.categories.forEach(c=>{c.type=c.type||"standard";c.group=c.group||"عامة";});
  migrateState();}
const SPECIAL_LABELS={wala:"ولا كلمة 🤫",letters:"حروف 🔤",blur:"وضح شوي 🌫️",order:"ترتيب 🔢",
  nodots:"بدون نقاط ✒️",wordtypes:"جماد نبات إنسان 🧩",lista:"اللستة 📋"};
function catType(c){return (c&&c.type)||"standard";}
function qType(q,c){return (q&&q.type)||catType(c||(q&&catById(q.categoryId)));}
function stripDots(t){const m={"ب":"ٮ","ت":"ٮ","ث":"ٮ","ن":"ٮ","ي":"ى","ج":"ح","خ":"ح","ذ":"د","ز":"ر",
  "ش":"س","ض":"ص","ظ":"ط","غ":"ع","ف":"ڡ","ق":"ٯ","ة":"ه","ؤ":"و","ئ":"ى"};
  return String(t||"").replace(/[بتثنيجخذزشضظغفقؤئة]/g,ch=>m[ch]||ch)
    .replace(/[ًٌٍَُِّْٰ]/g,"");}
function activeCode(){try{return localStorage.getItem("habwa-active-code")||"";}catch(e){return"";}}
function codeRec(){ensureState();return S.activation.codes.find(c=>c.code===activeCode());}
function balance(){const r=codeRec();return r?r.remaining:null;}
function gateCheck(replay){
  ensureState();if(!S.activation.enabled||replay)return true;
  const r=codeRec();
  if(!r){openActivation();toast("أدخل كود التفعيل لبدء لعبة جديدة");return false;}
  if(r.remaining<=0){toast("انتهى رصيد الألعاب الجديدة — يمكنك إعادة ألعابك السابقة");return false;}
  return true;
}
function openActivation(){
  openModal(`<img class="hero-logo" src="assets/logo-orange.png" alt="حبوة"><h2>تفعيل حبوة</h2>
  <p class="muted">أدخل كود التفعيل لبدء لعبة جديدة. إعادة الألعاب السابقة مجانية.</p>
  <input id="actCode" placeholder="HABWA-…" style="text-align:center">
  <div class="row" style="justify-content:center;margin-top:1rem">
  <button class="btn-primary" id="actBtn">تفعيل</button>
  <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>
  <p><a href="https://wa.me/966558400522" target="_blank" rel="noreferrer" style="color:var(--teal)">تواصل مع الإدارة للحصول على كود</a></p>`);
  $("#actBtn").onclick=()=>{const code=$("#actCode").value.trim();
    const r=S.activation.codes.find(c=>c.code===code);
    if(!r)return toast("كود التفعيل غير صحيح");
    if(r.remaining<=0)return toast("انتهت استخدامات هذا الكود");
    try{localStorage.setItem("habwa-active-code",code);}catch(e){}
    closeModal();toast("تم التفعيل بنجاح! مرحباً بك في حبوة");renderHome();};
}
function applyTheme(t){
  const resolved=t==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):t;
  document.documentElement.classList.toggle("light",resolved==="light");
  document.documentElement.style.colorScheme=resolved;
  const b=$("#themeBtn");if(b)b.textContent=resolved==="light"?"☀️":"🌙";
}
function initTheme(){
  let t="dark";try{t=localStorage.getItem("habwa-theme")||"dark";}catch(e){}
  applyTheme(t);
  const b=$("#themeBtn");if(b)b.onclick=()=>{
    const cur=document.documentElement.classList.contains("light")?"light":"dark";
    const next=cur==="light"?"dark":"light";
    try{localStorage.setItem("habwa-theme",next);}catch(e){}
    applyTheme(next);};
}
function mediaField(name,label,kind){
  return`<label>${label}<span class="upload-row"><input name="${name}" dir="ltr" placeholder="رابط أو ارفع من الجهاز">
  <button type="button" class="upload-btn" data-upload="${name}" data-kind="${kind}">⬆️ رفع</button></span></label>`;
}
function bindUploads(root){
  $$("[data-upload]",root||document).forEach(btn=>btn.onclick=()=>{
    const input=document.createElement("input");input.type="file";
    input.accept=btn.dataset.kind==="image"?"image/*":btn.dataset.kind==="video"?"video/*":"audio/*";
    input.onchange=()=>{const f=input.files[0];if(!f)return;
      if(btn.dataset.kind!=="image"&&f.size>700000)
        return toast("الملف كبير للمزامنة السحابية — ارفعه لرابط خارجي والصق الرابط");
      const reader=new FileReader();
      reader.onload=()=>{const target=btn.closest("form").elements[btn.dataset.upload];
        if(btn.dataset.kind==="image"){
          const img=new Image();img.onload=()=>{const c=document.createElement("canvas");
            const scale=Math.min(1,1000/Math.max(img.width,img.height));
            c.width=img.width*scale;c.height=img.height*scale;
            c.getContext("2d").drawImage(img,0,0,c.width,c.height);
            target.value=c.toDataURL("image/jpeg",.82);toast("تم رفع الصورة ✓");};
          img.src=reader.result;
        }else{target.value=reader.result;toast("تم رفع الملف ✓");}};
      reader.readAsDataURL(f);};
    input.click();});
}


function toast(msg,ms){const t=$("#toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),ms||3200);}
async function save(){try{await HabwahDB.save();}catch(e){toast(e.message);}}
const catById=(id)=>S.categories.find(c=>c.id===id);
const qsOf=(catId)=>S.questions.filter(q=>q.categoryId===catId);
function mediaHTML(url,kind,label){
  if(!url)return"";
  if(kind==="video")return`<video class="media" controls src="${esc(url)}" aria-label="${label}"></video>`;
  if(kind==="audio")return`<audio controls src="${esc(url)}" aria-label="${label}" style="display:block;margin:.8rem auto"></audio>`;
  return`<img class="media" src="${esc(url)}" alt="${label}" loading="lazy">`;
}
function qMedia(q,prefix){return mediaHTML(q[prefix+"Image"],"image","صورة")+mediaHTML(q[prefix+"Video"],"video","فيديو")+mediaHTML(q[prefix+"Audio"],"audio","صوت");}

// ── QR reveal (ولا كلمة) ─────────────────────────────────────────
// ولا كلمة: الصورة/الاسم سرّيان — لا يظهران على شاشة السؤال أبداً،
// فقط الباركود مع التعليمات. تظهر الصورة والاسم في صفحة QR بعد
// المسح، وعلى شاشة الإجابة فقط.
function isWalaQuestion(q,c){
  const cat=c||(q&&catById(q.categoryId));
  return !!cat&&(catType(cat)==="wala"||qType(q,cat)==="wala"
    ||String(cat.name||"").includes("ولا كلمة"));
}
function revealURL(q){
  // الصورة السرية قد تكون محفوظة كصورة سؤال أو صورة إجابة
  const p=new URLSearchParams({reveal:"1",name:q.name||"",text:q.text||"",
    img:q.qImage||q.aImage||"",video:q.qVideo||q.aVideo||"",audio:q.qAudio||q.aAudio||""});
  return location.href.split("#")[0].split("?")[0]+"?"+p.toString();
}
function qrImageURL(q,size){
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size||320}x${size||320}&margin=8&data=${encodeURIComponent(revealURL(q))}`;
}
const WALA_INSTRUCTIONS=`<p class="muted">🤫 محتوى سري: اختاروا شخصاً واحداً فقط ليمسح الباركود بجوالـه، وهو الوحيد المسموح له برؤية الصورة والاسم — دون أن ينطق ولا كلمة! بقية اللاعبين يخمّنون من تمثيله.</p>`;
function showQR(q){
  if(!isWalaQuestion(q)){toast("الـQR لفئات ولا كلمة فقط");return;}
  const url=revealURL(q);
  // لا نطبع الرابط نصياً: عنوانه يحمل الاسم والصورة ويكشف السر على الشاشة المشتركة
  openModal(`<h2>📱 امسح QR من أي جوال</h2>
    <img class="qr" src="${qrImageURL(q)}" alt="QR code">
    ${WALA_INSTRUCTIONS}
    <div class="row" style="justify-content:center"><button class="btn-teal" id="copyReveal">نسخ الرابط</button>
    <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
  $("#copyReveal").onclick=async()=>{try{await navigator.clipboard.writeText(url);toast("تم نسخ رابط QR");}catch(e){toast("تعذّر النسخ");}};
}
let modalOpen=false,modalPushed=false,justClosedModal=false;
function openModal(html){$("#modalCard").innerHTML=html;$("#modal").classList.remove("hidden");
  if(!modalOpen){modalOpen=true;modalPushed=true;
    try{history.pushState({view:view,modal:true},"",location.pathname);histDepth++;}catch(e){modalPushed=false;}}}
window.closeModal=(fromPop)=>{$("#modal").classList.add("hidden");
  const wasOpen=modalOpen;modalOpen=false;
  if(wasOpen&&!fromPop&&modalPushed){modalPushed=false;justClosedModal=true;history.back();}
  else modalPushed=false;};
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});

function renderReveal(params){
  const name=params.get("name")||"",text=params.get("text")||"";
  app.innerHTML=`<section class="reveal">
    ${params.get("img")?`<img src="${esc(params.get("img"))}" alt="${esc(name||text)}">`:""}
    ${mediaHTML(params.get("video"),"video","فيديو")}${mediaHTML(params.get("audio"),"audio","صوت")}
    ${name?`<div class="name">${esc(name)}</div>`:""}
    ${text?`<p class="qtext">${esc(text)}</p>`:""}
    <p class="muted">حبوة 🤫 ولا كلمة</p>
    <button class="btn-ghost" data-nav="home">الرجوع لحبوة</button></section>`;
}

// ── Navigation + History (device/browser back stays in the app) ──
let histDepth=0;
function nav(v,opts){
  opts=opts||{};const prev=view;view=v;stopTimer();
  document.body.classList.toggle("game-mode",["board","question","answer","winner"].includes(v));
  document.body.classList.toggle("q-mode",["question","answer"].includes(v));
  ({home:renderHome,setup:renderSetup,board:renderBoard,question:renderQuestion,
    answer:renderAnswer,winner:renderWinner,admin:renderAdmin,history:renderHistory,
    account:renderAccount}[v]||renderHome)();
  window.scrollTo(0,0);
  try{
    if(opts.replace)history.replaceState({view:v},"",location.pathname);
    else if(!opts.fromPop&&prev!==v){history.pushState({view:v},"",location.pathname);histDepth++;}
  }catch(e){}}
function goBack(){if(histDepth>0)history.back();else nav("home");}
window.addEventListener("popstate",e=>{
  histDepth=Math.max(0,histDepth-1);
  const st=e.state||{view:"home"};
  if(justClosedModal){justClosedModal=false;return;}
  if(modalOpen&&!st.modal){closeModal(true);modalPushed=false;
    if(st.view===view)return;}
  if(st.modal)return;
  const v=st.view||"home";
  if(v==="reveal")return;
  // Skip stale question/answer entries (already awarded / no game)
  if(((v==="question"||v==="answer")&&(!game||!current))||(v==="board"&&!game)){
    if(histDepth>0){history.back();return;}
    nav("home",{fromPop:true});return;}
  nav(v,{fromPop:true});
});
document.addEventListener("click",e=>{
  if(e.target.closest("[data-back]"))goBack();});
document.addEventListener("click",e=>{const b=e.target.closest("[data-nav]");
  if(b){const m=$("#mainMenu");if(m)m.classList.add("hidden");nav(b.dataset.nav);}});
const menuBtn=$("#menuBtn");
if(menuBtn)menuBtn.onclick=()=>{const m=$("#mainMenu");const open=m.classList.toggle("hidden")===false;
  menuBtn.setAttribute("aria-expanded",String(open));};
$("#tvBtn").onclick=async()=>{document.body.classList.toggle("tv");
  try{if(document.body.classList.contains("tv"))await document.documentElement.requestFullscreen();
      else if(document.fullscreenElement)await document.exitFullscreen();}catch(e){}
  toast(document.body.classList.contains("tv")?"وضع التلفزيون: عرض أفقي كبير — اضغط الزر مجدداً للخروج":"خرجت من وضع التلفزيون");};

// ── Home (Seen Jeem-style layout, Habwah branding) ──────────────
let homeCatIdx=0;
const HOME_EXPLAIN=[
 {name:"ولا كلمة",type:"wala",desc:"شخص واحد يمسح الباركود ويرى الصورة والاسم سراً، ويمثّل لفريقه دون أن ينطق ولا كلمة، والبقية يخمّنون."},
 {name:"وضح شوي",type:"blur",desc:"صورة مموهة قيمتها 600، وكل «وضحلي أكثر» توضح الصورة أكثر وتنقص القيمة 200."},
 {name:"بدون نقاط",type:"nodots",desc:"نص عربي بدون نقاط على الحروف، اقرأه صح وخمّن المقصود."},
 {name:"جماد / حيوان / نبات",type:"wordtypes",desc:"كلمة ناقصها حرف، مع نوعها: جماد أو حيوان أو نبات أو إنسان. أكمل الحرف والكلمة."},
 {name:"ترتيب",type:"order",desc:"أربعة عناصر مبعثرة، رتّبها بالترتيب الصحيح قبل ما يخلص وقتكم."},
 {name:"حروف",type:"letters",desc:"سؤال إجابته تبدأ بحرف محدد يظهر مضيئاً في شبكة الحروف."},
 {name:"اللستة",type:"lista",desc:"عندكم 30 ثانية تذكرون أكبر عدد من الإجابات الصحيحة بـ3600 نقطة، والقائمة تظهر في الإجابة."},
 {name:"ولا كلمة كروية",type:"wala",desc:"شخص واحد يمسح الباركود ويرى اسم اللاعب سراً، ويمثّله لفريقه دون أن ينطق ولا كلمة."},
 {name:"مطاعم السعودية",type:"standard",desc:"خمّن اسم المطعم السعودي من الوجبة أو التلميح، من البيك إلى شاورمر."},
 {name:"قصص الأنبياء",type:"standard",desc:"أسئلة من قصص الأنبياء عليهم السلام ومعجزاتهم وأقوامهم."},
 {name:"تحدي اللاعبين",type:"football",desc:"أسئلة كرة قدم ولاعبين: من يعرف أكثر عن الملاعب والبطولات والنجوم؟"},
 {name:"خمن الفنان",type:"screen",desc:"أسئلة أفلام ومسلسلات وفنانين: خمّن العمل أو الفنان من التلميحات."}
];
function explainCat(item){
  return S.categories.find(c=>c.name===item.name)
    ||S.categories.find(c=>catType(c)===item.type)
    ||S.categories.find(c=>c.id===item.type)||S.categories[0];
}
function renderHome(){
  ensureState();
  const item=HOME_EXPLAIN[homeCatIdx%HOME_EXPLAIN.length];
  const cat=explainCat(item);
  const activationOn=S.activation&&S.activation.enabled;
  const arc=[
    ["games","ألعاب حبوة","arc-teal",""],
    ["ramadan","رمضانيات","arc-black",""],
    ["tournament","إنشاء بطولة","arc-white","🏆"],
    ["create","إنشاء لعبة","arc-red arc-tall","+"],
    ["worldcup","كأس العالم","arc-green",""],
    ["kids","حبوة كيدز","arc-yellow",""],
    ["students","حبوة STUDENTS","arc-blue",""]];
  const faqs=[
    ["كيف أنشئ لعبة؟","اضغط «إنشاء لعبة»، اختر ٦ فئات (كل فريق يختار ٣)، حدّد معلومات الفرق ووسائل المساعدة، وابدأ اللعب."],
    ["هل فيه تجربة مجانية؟","لعبتك الأولى علينا. بعدها تقدر تفعّل كود لعب أو باقة من زر التفعيل إذا كانت مفعّلة عندك."],
    ["هل تتكرر الأسئلة؟","حبوة تتتبع الأسئلة اللي لعبتها وتفضّل الأسئلة الجديدة كل ما أمكن."],
    ["أقدر أكمل لعبة بديتها؟","ايه، اللعبة الجارية محفوظة وتقدر تستأنفها من «ألعابي»."],
    ["هل فيه نصف نقاط؟","لا، نقاط السؤال كاملة للفريق اللي يجاوب صح: ٢٠٠ أو ٤٠٠ أو ٦٠٠."],
    ["إجابة السنة قريبة، تنحسب؟","إذا كانت الإجابة سنة وفرقها سنة واحدة (±١) تنحسب صح باتفاق الفريقين."],
    ["لقيت خطأ في سؤال، وش أسوي؟","اضغط زر VAR في شاشة السؤال، ويوصلك البلاغ في لوحة التحكم عشان تعدّل السؤال."],
    ["أقدر أختار أي سؤال؟","ايه، الفريق صاحب الدور يختار أي خلية متاحة في اللوحة، حتى من فئات الخصم."],
    ["كم وقت الإجابة؟","الفريق صاحب الدور عنده ٦٠ ثانية، وإذا ما جاوب يقدر الفريق الثاني يسرق الإجابة خلال ١٠ ثواني."]];
  app.innerHTML=`<div class="sj-home">
  <section class="sj-hero">
    <div class="sj-confetti" aria-hidden="true">${Array.from({length:26},(_,i)=>
      `<i style="inset-inline-start:${(i*37)%100}%;top:${(i*53)%88}%;transform:rotate(${(i*29)%70-35}deg)"></i>`).join("")}</div>
    <img class="sj-hero-logo" src="assets/logo-white.png" alt="حبوة">
    <h1 class="sj-slogan">السؤال علينا… والجواب عليكم</h1>
    <p class="sj-hero-sub">٦ فئات، ٣٦ سؤال، ومعاهم ٣ وسائل مساعدة</p>
    ${activationOn?`<div class="balance-card"><span>رصيد الألعاب الجديدة</span><strong>${balance()??"—"}</strong><button id="actOpen">كود التفعيل</button></div>`:""}
  </section>
  <section class="sj-arc-wrap" aria-label="أقسام حبوة">
    <div class="sj-arc">${arc.map(([id,label,cls,mark])=>`
      <button class="sj-arc-card ${cls}" data-home-action="${id}">
        ${mark?`<span class="sj-arc-mark">${mark}</span>`:""}<span>${label}</span></button>`).join("")}
    </div>
  </section>
  <section class="sj-section sj-intro">
    <h2>حبوة</h2>
    <p>لعبة مسابقات جماعية لفريقين، فيها فئات كثيرة وأسئلة متنوعة تناسب الكبار والطلاب والصغار.
    اختاروا فئاتكم، تنافسوا على ٣٦ سؤال، واستخدموا وسائل المساعدة بذكاء عشان تفوزون.</p>
    <div class="sj-video-frame">
      <button class="sj-video-play" id="videoPlay" aria-label="شرح اللعبة">▶</button>
      <span>شرح لعبة حبوة</span>
    </div>
    <button class="sj-btn-red sj-btn-wide" id="buyPlay">${activationOn?"اشتر باقة والعب":"إنشاء لعبة"}</button>
  </section>
  <section class="sj-section sj-explain">
    <h2>شرح الفئات</h2>
    <p class="sj-section-sub">تعرّف على الفئات الخاصة قبل ما تبدأ اللعب</p>
    <div class="sj-slider">
      <button class="sj-arrow" id="explainPrev" aria-label="الفئة السابقة">›</button>
      <figure class="sj-explain-card">
        ${catArt(cat,"sj-explain-art")}
        <figcaption>${esc(item.name)}</figcaption>
      </figure>
      <button class="sj-arrow" id="explainNext" aria-label="الفئة التالية">‹</button>
    </div>
    <div class="sj-dots">${HOME_EXPLAIN.map((_,i)=>
      `<span class="${i===homeCatIdx%HOME_EXPLAIN.length?"on":""}"></span>`).join("")}</div>
    <button class="sj-btn-red" id="explainStart">ابدأ الشرح</button>
  </section>
  <section class="sj-section sj-lifelines-sec">
    <h2>وسائل المساعدة</h2>
    <p class="sj-section-sub">كل فريق يختار ٣ وسائل من ٥ قبل بداية اللعبة</p>
    <div class="sj-life-list">${HABWAH_LIFELINES.map(l=>`
      <article class="sj-life-row">
        <span class="sj-life-icon" style="background:${l.color}">${l.icon}</span>
        <div><strong>${l.name}</strong><p>${l.desc}</p></div>
        <span class="sj-life-when">${l.when}</span>
      </article>`).join("")}</div>
  </section>
  <section class="sj-section sj-gift">
    <div class="sj-gift-art" aria-hidden="true"><span class="gift-box"><i></i></span></div>
    <h2>اهدي أحبابك</h2>
    <p>اهدي من تحب كود تفعيل يلعب فيه حبوة مع أهله وأصدقائه، وخلّي التحدي يوصلهم منك.</p>
    <button class="sj-btn-red" id="giftPlayBtn">اهدي كود لعب</button>
  </section>
  <section class="sj-section sj-faq">
    <h2>الأسئلة الشائعة</h2>
    ${faqs.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join("")}
  </section>
  <section class="sj-section sj-closing">
    <h2>جاهزين تلعبون؟</h2>
    <p>لعبتك الأولى علينا، جرّبها الحين</p>
    <button class="sj-btn-red sj-btn-wide" id="closingCreate">إنشاء لعبة</button>
  </section>
  <footer class="sj-footer">
    <img class="sj-footer-logo" src="assets/logo-orange.png" alt="حبوة">
    <nav><button data-nav="home">العب</button><button data-nav="history">ألعابي</button>
    <button data-nav="admin">لوحة التحكم</button>
    <a href="https://wa.me/966558400522" target="_blank" rel="noreferrer">تواصل معنا</a></nav>
    <small>© حبوة — لعبة مسابقات عربية للجوال والتلفزيون</small>
  </section>
  </div>`;
  const create=()=>{if(gateCheck(false))startSetup();};
  const themed=(ids,msg,filter)=>{
    if(!gateCheck(false))return;
    const preset=(ids||[]).filter(id=>catById(id)&&qsOf(id).length>=6);
    startSetup(preset);
    if(filter&&setup){setup.filter=filter;renderSetup();}
    if(msg)toast(msg);};
  $$("[data-home-action]").forEach(b=>b.onclick=()=>{
    const a=b.dataset.homeAction;
    if(a==="create")create();
    else if(a==="games")nav("history");
    else if(a==="tournament"){
      openModal(`<h2>🏆 إنشاء بطولة</h2>
        <p class="muted">أنشئ لعبة بطولة بين فريقين بـ٦ فئات و٣٦ سؤال، والفائز صاحب أعلى مجموع.</p>
        <div class="row" style="justify-content:center">
        <button class="btn-primary" id="tourStart">ابدأ البطولة</button>
        <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
      $("#tourStart").onclick=()=>{closeModal();if(!gateCheck(false))return;
        startSetup();if(setup){setup.gameName="بطولة حبوة";renderSetup();}};}
    else if(a==="ramadan")themed(["general","history","food"],"رمضانيات: اختر بقية فئاتك","خاصة");
    else if(a==="worldcup")themed(["football","general"],"كأس العالم: بدينا لك بكرة القدم، أكمل اختيار الفئات");
    else if(a==="kids")themed(["wordtypes","letters","general"],"حبوة كيدز: فئات خفيفة للصغار، أكمل الاختيار");
    else if(a==="students")themed(["science","history","geo","general"],"حبوة STUDENTS: أكمل اختيار الفئات");
  });
  $("#buyPlay").onclick=()=>{if(activationOn)openActivation();else create();};
  $("#closingCreate").onclick=create;
  $("#giftPlayBtn").onclick=()=>openActivation();
  $("#videoPlay").onclick=()=>{
    openModal(`<h2>شرح لعبة حبوة</h2>
      <p class="muted">٦ فئات و٣٦ سؤال لفريقين، وكل فريق يختار ٣ وسائل مساعدة.
      الفريق صاحب الدور يختار أي سؤال من اللوحة، وعنده ٦٠ ثانية للإجابة،
      وإذا ما جاوب يقدر الخصم يسرق الإجابة خلال ١٠ ثواني.</p>
      <div class="row" style="justify-content:center">
      <button class="btn-primary" id="videoCreate">إنشاء لعبة</button>
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
    $("#videoCreate").onclick=()=>{closeModal();create();};};
  $("#explainPrev").onclick=()=>{homeCatIdx=(homeCatIdx-1+HOME_EXPLAIN.length)%HOME_EXPLAIN.length;renderHome();
    document.querySelector(".sj-explain").scrollIntoView();};
  $("#explainNext").onclick=()=>{homeCatIdx=(homeCatIdx+1)%HOME_EXPLAIN.length;renderHome();
    document.querySelector(".sj-explain").scrollIntoView();};
  $("#explainStart").onclick=()=>{
    openModal(`${catArt(cat,"media cat-art-modal")}
      <h2>${esc(item.name)}</h2><p class="muted" style="font-size:1.1rem;line-height:1.8">${esc(item.desc)}</p>
      <div class="row" style="justify-content:center">
      <button class="btn-primary" id="explainCreate">العب بهذه الفئة</button>
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
    $("#explainCreate").onclick=()=>{closeModal();
      if(!gateCheck(false))return;startSetup(cat?[cat.id]:[]);};};
  const ao=$("#actOpen");if(ao)ao.onclick=openActivation;
}

// ── Setup ────────────────────────────────────────────────────────
function startSetup(presetCats,replay){
  setup={replay:!!replay,gameName:"",cats:presetCats?[...presetCats]:[],lifelines:["double","call","pit"],
    filter:"الكل",search:"",
    teams:[{name:"الفريق الأول",players:""},{name:"الفريق الثاني",players:""}]};
  nav("setup");
}
function setupCatCard(c){
  const sel=setup.cats.includes(c.id),special=catType(c)!=="standard";
  const pickIdx=setup.cats.indexOf(c.id);
  const pickLabel=sel?(pickIdx<3?"الفريق الأول":"الفريق الثاني"):"";
  return `<button class="setup-cat ${sel?"selected":""}" data-cat="${c.id}" data-name="${esc(c.name)}"
      aria-pressed="${sel}">
    <span class="setup-cat-img">${catArt(c,"setup-cat-art")}
      ${sel?`<span class="setup-check">✓</span><span class="setup-pick-team ${pickIdx<3?"t1":"t2"}">${pickLabel}</span>`:""}
      ${special?`<span class="setup-type-badge">${esc(SPECIAL_LABELS[catType(c)]||"خاصة")}</span>`:""}</span>
    <span class="setup-cat-strip">${esc(c.icon||"")} ${esc(c.name)}</span>
    <span class="setup-cat-meta">${qsOf(c.id).length} سؤال · ${esc(c.group||"عامة")}</span>
  </button>`;
}
function renderSetup(){
  if(!setup)startSetup();
  setup.filter=setup.filter||"الكل";setup.search=setup.search||"";
  const groups=[...new Set(["الكل",...S.categories.map(c=>c.group||"عامة"),"خاصة"])];
  const visible=S.categories.filter(c=>{
    const f=setup.filter;
    const okF=f==="الكل"||(f==="خاصة"?catType(c)!=="standard":(c.group||"عامة")===f);
    return okF&&c.name.includes(setup.search);});
  const byGroup={};
  visible.forEach(c=>{(byGroup[c.group||"عامة"]=byGroup[c.group||"عامة"]||[]).push(c);});
  app.innerHTML=`<div class="setup-page">
  <div class="setup-head">
    <button type="button" class="back-btn" data-back>› رجوع</button>
    <h1>إنشاء لعبة</h1>
    <h2>اختر فئاتكم — كل فريق ٣ فئات <span class="setup-count">${setup.cats.length}/6</span></h2>
    <span class="muted setup-head-hint">أول ٣ للفريق الأول، والثلاث اللي بعدها للفريق الثاني</span>
    ${fsBtn()}
  </div>
  <div class="setup-tools">
    <div class="setup-filters" role="tablist">${groups.map(g=>
      `<button data-filter="${esc(g)}" class="${setup.filter===g?"active":""}">${esc(g)}</button>`).join("")}</div>
    <input id="catSearch" type="search" placeholder="🔎 ابحث عن فئة…" value="${esc(setup.search)}">
    <button id="randomCats" class="btn-teal">🎲 اختيار عشوائي</button>
  </div>
  ${Object.entries(byGroup).map(([g,list])=>`
    <h3 class="setup-group-title">${esc(g)}</h3>
    <div class="setup-cats">${list.map(setupCatCard).join("")}</div>`).join("")
    ||'<p class="muted">لا فئات مطابقة للبحث/التصفية</p>'}
  <div class="setup-pinbar">
    <strong>الفئات المختارة: ${setup.cats.length}/6</strong>
    <span class="setup-pin-names">${setup.cats.map(id=>esc(catById(id)?catById(id).name:"")).join(" · ")||"لم تختر بعد"}</span>
    <button class="btn-primary" id="setupNext" ${setup.cats.length===6?"":"disabled"}>التالي: معلومات الفرق ←</button>
  </div>
  <h2 class="section-title" id="teamsStep">2) حدّد معلومات الفرق</h2>
  <label class="game-name-field">اسم اللعبة<input id="gameName" value="${esc(setup.gameName||"")}" placeholder="مثال: تحدي الجمعة"></label>
  <div class="grid two" style="margin-top:1rem">${setup.teams.map((t,i)=>`
    <section class="card ${i===0?"team-a":"team-b"}"><h3>${i===0?"🟢 الفريق الأول":"🔴 الفريق الثاني"}</h3>
    <div class="setup-team-lives">${setup.lifelines.map(id=>{const l=lifeById(id);
      return `<span title="${l.name}" style="background:${l.color}">${l.icon}</span>`;}).join("")}</div>
    <label>اسم الفريق<input data-team="${i}" data-field="name" value="${esc(t.name)}"></label>
    <label style="margin-top:.7rem">اللاعبون (اسم في كل سطر)<textarea data-team="${i}" data-field="players" placeholder="لاعب 1&#10;لاعب 2">${esc(t.players)}</textarea></label></section>`).join("")}</div>
  <h2 class="section-title">3) اختر 3 وسائل مساعدة <span class="muted">(${setup.lifelines.length}/3)</span></h2>
  <div class="grid cats">${HABWAH_LIFELINES.map(l=>`
    <button class="card lifeline ${setup.lifelines.includes(l.id)?"selected":""}" data-life="${l.id}">
    <span class="icon sj-life-icon" style="background:${l.color}">${l.icon}</span><strong>${l.name}</strong>
    <p class="muted">${l.desc}</p><span class="sj-life-when">${l.when}</span></button>`).join("")}</div>
  <div class="cta"><button class="btn-primary sj-start-wide" id="startBtn">ابدأ اللعب</button></div></div>`;
  const nextBtn=$("#setupNext");
  if(nextBtn)nextBtn.onclick=()=>{syncTeams();
    const t=$("#teamsStep");if(t)t.scrollIntoView({behavior:"smooth",block:"start"});};
  function syncTeams(){$$("[data-team]").forEach(inp=>setup.teams[+inp.dataset.team][inp.dataset.field]=inp.value);
    const gn=$("#gameName");if(gn)setup.gameName=gn.value;}
  $$("[data-cat]").forEach(b=>b.onclick=()=>{const id=b.dataset.cat;syncTeams();
    if(setup.cats.includes(id))setup.cats=setup.cats.filter(x=>x!==id);
    else if(setup.cats.length<6)setup.cats.push(id);else return toast("اخترت 6 فئات بالفعل");
    renderSetup();});
  $$("[data-filter]").forEach(b=>b.onclick=()=>{syncTeams();setup.filter=b.dataset.filter;renderSetup();});
  $("#catSearch").oninput=e=>{setup.search=e.target.value.trim();
    $$("[data-cat]").forEach(b=>b.style.display=b.dataset.name.includes(setup.search)?"":"none");};
  $("#randomCats").onclick=()=>{syncTeams();
    const pool=S.categories.filter(c=>qsOf(c.id).length>=6);
    if(pool.length<6)return toast("تحتاج 6 فئات على الأقل فيها 6 أسئلة");
    setup.cats=[...pool].sort(()=>Math.random()-.5).slice(0,6).map(c=>c.id);
    toast("تم اختيار 6 فئات عشوائياً 🎲");renderSetup();};
  $$("[data-life]").forEach(b=>b.onclick=()=>{const id=b.dataset.life;syncTeams();
    if(setup.lifelines.includes(id))setup.lifelines=setup.lifelines.filter(x=>x!==id);
    else if(setup.lifelines.length<3)setup.lifelines.push(id);else return toast("اختر 3 وسائل فقط");
    renderSetup();});
  $("#startBtn").onclick=()=>{syncTeams();
    if(setup.cats.length!==6)return toast("اختر 6 فئات أولاً");
    if(setup.lifelines.length!==3)return toast("اختر 3 وسائل مساعدة");
    if(setup.teams.some(t=>!t.name.trim()))return toast("اكتب اسمي الفريقين");
    if(!gateCheck(setup.replay))return;
    const lacking=setup.cats.filter(id=>qsOf(id).length<6);
    if(lacking.length)return toast("فئات تحتاج 6 أسئلة على الأقل: "+lacking.map(id=>catById(id).name).join("، "));
    newGame();};
}
function pickQuestions(catId){
  ensureState();
  const all=qsOf(catId);
  const fresh=all.filter(q=>!S.played.includes(q.id));
  const pool=fresh.length>=6?fresh:all;const cells=[];
  const ladder=catType(catById(catId))==="lista"?[3600,3600,3600,3600,3600,3600]:[200,200,400,400,600,600];
  ladder.forEach(points=>{
    let i=pool.findIndex(q=>q.points===points&&!cells.some(c=>c.qid===q.id));
    if(i<0)i=pool.findIndex(q=>!cells.some(c=>c.qid===q.id));
    const q=pool[i];cells.push({qid:q.id,points,used:false});});
  return cells;
}
function newGame(){
  game={id:uid("game"),name:(setup.gameName||"").trim(),date:new Date().toISOString(),cats:[...setup.cats],
    teams:setup.teams.map(t=>({name:t.name.trim(),players:t.players.split("\n").map(s=>s.trim()).filter(Boolean),
      score:0,lifelines:[...setup.lifelines],usedLifelines:[]})),
    board:Object.fromEntries(setup.cats.map(id=>[id,pickQuestions(id)])),
    turn:Math.random()<.5?0:1,pitArmed:false,finished:false};
  ensureState();
  game.board&&Object.values(game.board).flat().forEach(c=>{if(!S.played.includes(c.qid))S.played.push(c.qid);});
  if(S.activation.enabled&&!setup.replay){const r=codeRec();if(r&&r.remaining>0)r.remaining--;}
  S.currentGame=game;save();nav("board");
  toast("دور "+game.teams[game.turn].name);
}

// ── Board / score ────────────────────────────────────────────────
const LIFE_ALIAS={deduct:"trap"};
function lifeById(id){return HABWAH_LIFELINES.find(x=>x.id===(LIFE_ALIAS[id]||id))||HABWAH_LIFELINES[0];}
function lifeIcons(team){return team.lifelines.map(id=>{
  const l=lifeById(id);
  return`<span class="${team.usedLifelines.includes(id)?"off":""}" title="${l.name}">${l.icon}</span>`;}).join("");}
function scorebar(){
  if(!game)return"";
  return`<div class="scorebar">${game.teams.map((t,i)=>`
    <div class="score ${i===0?"a":"b"} ${game.turn===i?"turn":""}">
      <strong>${esc(t.name)}</strong>
      <span class="score-ctrl"><button data-adj="${i}:-100" aria-label="نقص نقاط ${esc(t.name)}">−</button><span class="pts">${t.score}</span><button data-adj="${i}:100" aria-label="زيادة نقاط ${esc(t.name)}">+</button></span>
      <span class="life-icons">${lifeIcons(t)}</span></div>`).join("")}
    <div class="mid" style="align-self:center">🎯 دور ${esc(game.teams[game.turn].name)}</div></div>`;
}
function bindScorebar(){$$("[data-adj]").forEach(b=>b.onclick=()=>{
  const[i,d]=b.dataset.adj.split(":");game.teams[+i].score+=+d;persistGame();
  if(view==="board")renderBoard();else if(view==="question")renderQuestion();});}
function persistGame(){S.currentGame=game;save();}
function sjCell(catId,cell,i){
  return `<button class="sj-cell ${cell.used?"used":""}" data-cell="${catId}:${i}" ${cell.used?"disabled":""} aria-label="${cell.points} نقطة">${cell.points}</button>`;
}
// Board lifeline circles (Seen Jeem style): gray outline icons,
// used = faded, الحفرة armed = orange ring; الحفرة tappable on board
function boardLifeIcons(t,i){
  return t.lifelines.map(id=>{
    const l=lifeById(id),used=t.usedLifelines.includes(id);
    const armed=id==="pit"&&game.pitArmed&&game.turn===i&&!used;
    const tappable=id==="pit"&&game.turn===i&&!used;
    return `<button type="button" class="sj2-life ${used?"off":""} ${armed?"armed":""}" style="--life:${l.color}"
      ${tappable?`data-pit-toggle="1" aria-pressed="${!!game.pitArmed}"`:`aria-disabled="true" tabindex="-1"`}
      title="${esc(l.name)}${used?" (مستخدمة)":armed?" (مفعّلة: صح = تكسب وتنخصم من خصمك)":""}"
      aria-label="${esc(l.name)}${used?" مستخدمة":""}">${l.icon}</button>`;}).join("");
}
function sjTeamArea(t,i){
  const isTurn=game.turn===i;
  return `<div class="sj2-team ${i===0?"a":"b"} ${isTurn?"turn":""}" aria-label="${esc(t.name)}">
    <div class="sj2-team-row">
      <span class="sj2-team-pill">${esc(t.name)}</span>
      <span class="sj2-lives-label">وسائل المساعدة</span>
    </div>
    <div class="sj2-team-row">
      <span class="sj2-score-pill">
        <button data-adj="${i}:-100" aria-label="نقص نقاط ${esc(t.name)}">−</button>
        <span class="sj2-pts">${t.score}</span>
        <button data-adj="${i}:100" aria-label="زيادة نقاط ${esc(t.name)}">+</button>
      </span>
      <span class="sj2-life-icons">${boardLifeIcons(t,i)}</span>
    </div>
  </div>`;
}
function gameTopControls(opts){
  opts=opts||{};
  return `<nav class="sj2-controls" aria-label="تحكم اللعبة">
    ${fsBtn(true)}
    <button type="button" id="endGame"><span class="sj2-ico">➜</span> انتهاء اللعبة</button>
    <button type="button" id="backBoardTop" ${opts.onBoard?"disabled":""}><span class="sj2-ico">▦</span> الرجوع للوحة</button>
    <button type="button" id="exitBoard"><span class="sj2-ico">⎋</span> الخروج</button>
  </nav>`;
}
function bindGameTopControls(onBack){
  const end=$("#endGame");if(end)end.onclick=()=>{
    if(confirm("إنهاء اللعبة وعرض الفائز؟")){stopTimer();finishGame();}};
  const back=$("#backBoardTop");if(back&&onBack)back.onclick=onBack;
  const exit=$("#exitBoard");if(exit)exit.onclick=()=>{stopTimer();nav("home");};
}
function renderBoard(){
  if(!game){nav("home");return;}
  const turnTeam=game.teams[game.turn];
  app.innerHTML=`<div class="sj-wrap sj2">
    <header class="sj2-top">
      <div class="sj2-top-start">
        <img class="sj2-logo" src="assets/logo-orange.png" alt="حبوة">
        <button type="button" class="sj2-turn-pill" id="swapTurn" title="تبديل الدور">
          <span class="sj2-shuffle" aria-hidden="true">🔀</span> دور فريق : ${esc(turnTeam.name)}</button>
      </div>
      <div class="sj2-game-name">${esc(game.name||"حبوة")}</div>
      ${gameTopControls({onBoard:true})}
    </header>
    <div class="sj-board">${game.cats.map(catId=>{const c=catById(catId);
      const cells=game.board[catId];
      // وحدة الفئة: بطاقة عمودية فاتحة في المنتصف وكبسولات نقاط يميناً ويساراً
      const right=[0,2,4],left=[1,3,5],special=catType(c)!=="standard";
      return `<section class="sj-unit" aria-label="${esc(c.name)}">
        <div class="sj-unit-cells">${right.map(i=>sjCell(catId,cells[i],i)).join("")}</div>
        <div class="sj-cat">${catArt(c,"sj-cat-art",true)}
          ${special?`<span class="sj-cat-badge" title="${esc(SPECIAL_LABELS[catType(c)]||"فئة خاصة")}">✦</span>`:""}
          <span class="sj-cat-name${c.name.length>12?" long":""}">${esc(c.name)}</span></div>
        <div class="sj-unit-cells">${left.map(i=>sjCell(catId,cells[i],i)).join("")}</div>
      </section>`;}).join("")}</div>
    <footer class="sj2-teams">${sjTeamArea(game.teams[0],0)}${sjTeamArea(game.teams[1],1)}</footer>
  </div>`;
  bindScorebar();
  $$("[data-cell]").forEach(b=>b.onclick=()=>{const[catId,i]=b.dataset.cell.split(":");
    current={catId,index:+i,...game.board[catId][+i]};nav("question");});
  $("#swapTurn").onclick=()=>{game.turn=1-game.turn;game.pitArmed=false;persistGame();renderBoard();};
  $$("[data-pit-toggle]").forEach(b=>b.onclick=()=>{
    game.pitArmed=!game.pitArmed;persistGame();
    toast(game.pitArmed?"🕳️ الحفرة مفعّلة: صح = +لك −لخصمك":"🕳️ أُلغيت الحفرة");
    renderBoard();});
  bindGameTopControls(null);
}
function stopTimer(){if(timer.id)clearInterval(timer.id);timer={sec:0,id:null,running:false};}
function fmt(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}

// ── Question / answer ────────────────────────────────────────────
const AR_LETTERS="ابتثجحخدذرزسشصضطظعغفقكلمنهوي".split("");
function initQState(q,c){
  const key=current.catId+":"+current.index+":"+current.qid;
  if(qState&&qState.key===key)return qState;
  const type=isWalaQuestion(q,c)?"wala":qType(q,c);
  qState={key,type,phase:"intro",value:current.points,blurLevel:0,
    order:(q.items||[]).map((_,i)=>i).sort(()=>Math.random()-.5),
    started:false,checked:[],remaining:type==="wala"?90:type==="lista"?30:0};
  if(type==="blur")qState.value=600;
  return qState;
}
function ringHTML(sec,total,label){
  const r=54,circ=2*Math.PI*r,frac=total?Math.max(0,sec/total):0;
  return `<div class="count-ring" role="timer" aria-label="${label||"العد التنازلي"}">
    <svg viewBox="0 0 120 120"><circle class="ring-bg" cx="60" cy="60" r="${r}"/>
    <circle class="ring-fg" id="ringFg" cx="60" cy="60" r="${r}"
      stroke-dasharray="${circ}" stroke-dashoffset="${circ*(1-frac)}"/></svg>
    <span class="ring-sec" id="ringSec">${sec}</span></div>`;
}
function startCountdown(total,denom){
  stopTimer();qState.remaining=total;denom=denom||total;
  timer={sec:total,running:true,mode:"down",id:setInterval(()=>{
    if(!timer.running)return;
    qState.remaining=Math.max(0,qState.remaining-1);timer.sec=qState.remaining;
    const el=$("#ringSec"),fg=$("#ringFg"),tp=$("#timer");
    if(el)el.textContent=qState.remaining;
    if(tp)tp.textContent=fmt(qState.remaining);
    if(fg){const circ=2*Math.PI*54;fg.style.strokeDashoffset=circ*(1-qState.remaining/denom);}
    if(qState.remaining<=0){stopTimer();toast("⏰ انتهى الوقت!");}},1000)};
}
function specialBody(q,c){
  const t=qState.type;
  if(t==="wala"){
    if(qState.phase==="intro")return `
      <div class="wala-card"><h2>🤫 ولا كلمة</h2>${WALA_INSTRUCTIONS}
      <img class="qr qr-inline qr-big" src="${qrImageURL(q,420)}" alt="QR code — امسح بالجوال">
      <p class="muted">شخص واحد فقط يمسح الباركود ويرى الصورة والاسم سراً، ثم يمثّل دون كلام.</p>
      <div class="row" style="justify-content:center"><button class="btn-ready" id="walaReady">✅ جاهز</button><button class="btn-teal" id="qrBtn">📱 QR ولا كلمة</button></div></div>`;
    return `<div class="wala-card"><h2>🤫 ولا كلمة — مثّلوا الآن!</h2>
      ${ringHTML(qState.remaining,90,"عدّاد ولا كلمة")}
      <p class="muted">الممثّل لا ينطق ولا كلمة… والبقية يخمّنون.</p>
      <div class="row" style="justify-content:center">
        <button id="walaReset">↺ إعادة العدّاد</button>
        <button id="walaBack">↩️ رجوع للباركود</button></div></div>`;
  }
  if(t==="letters"){
    const first=(q.letter||String(q.answer||"").trim()[0]||"").replace(/[ًٌٍَُِّْ]/g,"");
    return `<p class="qtext">${esc(q.text)}</p>
      <p class="muted">الإجابة تبدأ بحرف <strong class="letters-first">${esc(first)}</strong></p>
      <div class="letters-diamond" aria-label="حروف اللغة العربية">${AR_LETTERS.map(ch=>
        `<span class="letter-tile ${ch===first?"highlight":""}"><i><b>${ch}</b></i></span>`).join("")}</div>
      ${qMedia(q,"q")}`;
  }
  if(t==="blur"){
    const levels=[{blur:22,value:600},{blur:12,value:400},{blur:5,value:200}];
    const lv=levels[qState.blurLevel];
    qState.value=lv.value;
    const src=q.qImage||c.image||"";
    return `<p class="qtext">${esc(q.text)}</p>
      <div class="blur-ladder">${levels.map((l,i)=>
        `<span class="${i===qState.blurLevel?"active":i<qState.blurLevel?"spent":""}">${l.value}</span>`).join("")}</div>
      ${src?`<img class="media blur-img" src="${esc(src)}" alt="صورة مموهة" style="filter:blur(${lv.blur}px)">`:""}
      <p class="muted">القيمة الحالية: <strong>${lv.value} نقطة</strong></p>
      <button class="btn-teal" id="blurMore" ${qState.blurLevel>=2?"disabled":""}>🌫️ وضحلي أكثر (−200)</button>`;
  }
  if(t==="order"){
    const items=q.items||[];
    return `<p class="qtext">${esc(q.text)}</p>
      <p class="muted">رتّب العناصر الأربعة بالسحب، أو بأزرار ↑ ↓</p>
      <div class="order-grid">${qState.order.map((itemIdx,pos)=>`
        <div class="order-item" draggable="true" data-pos="${pos}">
          <span class="order-num">${pos+1}</span><strong>${esc(items[itemIdx]||"")}</strong>
          <span class="order-move"><button data-move="${pos}:-1" ${pos===0?"disabled":""} aria-label="تقديم">↑</button>
          <button data-move="${pos}:1" ${pos===qState.order.length-1?"disabled":""} aria-label="تأخير">↓</button></span>
        </div>`).join("")}</div>
      <button class="btn-ghost" id="passTurn">🔄 مرّر الدور للفريق الآخر</button>`;
  }
  if(t==="nodots"){
    return `<p class="muted">✒️ اقرأ النص بدون نقاط:</p>
      <p class="qtext nodots-text" dir="rtl">${esc(stripDots(q.text))}</p>${qMedia(q,"q")}`;
  }
  if(t==="wordtypes"){
    const word=String(q.answer||"").replace(/\s/g,"");
    const missing=q.missing>=0?q.missing:Math.floor(word.length/2);
    return `<span class="kind-badge">${esc(q.kind||"كلمة")}</span>
      <p class="qtext">${esc(q.text)}</p>
      <div class="word-tiles" dir="rtl">${[...word].map((ch,i)=>
        `<span class="word-tile ${i===missing?"missing":""}">${i===missing?"؟":esc(ch)}</span>`).join("")}</div>
      <p class="muted">ما الحرف الناقص؟ وما الكلمة كاملة؟</p>${qMedia(q,"q")}`;
  }
  if(t==="lista"){
    if(!qState.started)return `<div class="wala-card"><h2>📋 اللستة</h2>
      <p class="qtext sj-q-text">${esc(q.text)}</p>
      <p class="muted">عندكم 30 ثانية لذكر أكبر عدد من الإجابات الصحيحة — الخلية بـ3600 نقطة.
      المضيف يعلّم على الإجابات الصحيحة أثناء اللعب.</p>
      <div class="row" style="justify-content:center">
        <button class="btn-ready" id="listaStart">▶️ ابدأ 30 ثانية</button>
      </div></div>`;
    return `<div class="wala-card lista-play"><h2>📋 اللستة — اذكروا بسرعة!</h2>
      <p class="qtext sj-q-text">${esc(q.text)}</p>
      ${ringHTML(qState.remaining,30,"عدّاد اللستة")}
      <div class="lista-check">${(q.items||[]).map((it,i)=>`
        <label class="lista-item ${qState.checked.includes(i)?"on":""}">
          <input type="checkbox" data-lista-check="${i}" ${qState.checked.includes(i)?"checked":""}>
          <span>${esc(it)}</span></label>`).join("")}</div>
      <p class="muted">صح: <strong id="listaCount">${qState.checked.length}</strong> / ${(q.items||[]).length}</p></div>`;
  }
  return `<p class="qtext sj-q-text">${esc(q.text)}</p>${qMedia(q,"q")}`;
}
function answerSeconds(){
  try{const v=+localStorage.getItem("habwa-answer-sec");return [30,60,90].includes(v)?v:60;}
  catch(e){return 60;}}
function startAnswerTimer(total,phase){
  stopTimer();
  timer={sec:total,running:true,mode:"down",phase:phase||"answer",id:setInterval(()=>{
    if(!timer.running)return;
    timer.sec=Math.max(0,timer.sec-1);
    const el=$("#timer");if(el)el.textContent=fmt(timer.sec);
    if(timer.sec<=0){const ph=timer.phase;stopTimer();
      toast(ph==="steal"?"⏰ انتهت ثواني السرقة!":"⏰ انتهى الوقت! يقدر الخصم يسرق الإجابة");}},1000)};}

// ── Question/answer frame (Seen Jeem layout, Habwah branding) ────
function sjGameTop(){
  const cur=game.teams[game.turn];
  return `<header class="sj2-top">
    <div class="sj2-top-start">
      <img class="sj2-logo" src="assets/logo-orange.png" alt="حبوة">
      <span class="sj2-turn-pill sj2-turn-static"><span class="sj2-shuffle" aria-hidden="true">🔀</span> دور فريق : ${esc(cur.name)}</span>
    </div>
    <div class="sj2-game-name">${esc(game.name||"حبوة")}</div>
    ${gameTopControls()}
  </header>`;
}
function sidebarLifeIcons(t,i,interactive){
  const isCur=game.turn===i;
  return t.lifelines.map(id=>{
    const l=lifeById(id);
    const used=t.usedLifelines.includes(id)||t.usedLifelines.includes(LIFE_ALIAS[id]||"");
    const armed=id==="pit"&&game.pitArmed&&isCur&&!used;
    const usable=interactive&&isCur&&id!=="pit"&&!used;
    return `<button type="button" class="sj2-life ${used?"off":""} ${armed?"armed":""}"
      style="--life:${l.color}" ${usable?`data-use-life="${id}"`:`aria-disabled="true" tabindex="-1"`}
      title="${esc(l.name)}${used?" (مستخدمة)":armed?" (مفعّلة)":""}"
      aria-label="${esc(l.name)}${used?" مستخدمة":""}">${l.icon}</button>`;}).join("");
}
function teamSidebar(interactive,extra){
  return `<aside class="sj-q-side" aria-label="الفرق ووسائل المساعدة">
    ${game.teams.map((t,i)=>{const isCur=game.turn===i;return `
    <section class="sj-q-team ${isCur?"cur":""}">
      <div class="sj-q-team-name">${esc(t.name)}</div>
      <div class="sj-q-score">${t.score}</div>
      <div class="sj-q-lives"><span class="sj-q-lives-label">وسائل<br>المساعدة</span>
        <span class="sj2-life-icons">${sidebarLifeIcons(t,i,interactive)}</span></div>
    </section>`;}).join("")}
    ${extra||""}
  </aside>`;
}
function openVarReport(q,c){
  openModal(`<h2>🚩 VAR — إبلاغ عن خطأ في السؤال</h2>
    <p class="muted">${esc(c.name)} · ${current.points} نقطة</p>
    <p class="qtext" style="font-size:1.25rem">${esc(q.text)}</p>
    <label>وش الخطأ؟<textarea id="varNote" placeholder="مثال: الإجابة الصحيحة هي…"></textarea></label>
    <div class="row" style="justify-content:center;margin-top:1rem">
      <button class="btn-primary" id="varSend">إرسال البلاغ</button>
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
  $("#varSend").onclick=async()=>{
    ensureState();
    S.reports.unshift({id:uid("var"),date:new Date().toISOString(),qid:q.id,
      category:c.name,points:current.points,text:q.text,answer:q.answer,
      note:($("#varNote").value||"").trim()});
    await save();closeModal();toast("تم إرسال بلاغ VAR ✓ يظهر في لوحة التحكم");};
}
function renderQuestion(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);if(!q){toast("السؤال محذوف");nav("board");return;}
  const c=catById(current.catId),opp=game.teams[1-game.turn],cur=game.teams[game.turn];
  initQState(q,c);
  const t=qState.type,wala=t==="wala";
  const showValue=t==="blur"?qState.value:current.points;
  const countdown=(wala&&qState.phase==="playing")||(t==="lista"&&qState.started);
  const timerText=countdown?fmt(qState.remaining)
    :fmt(timer.id&&timer.phase?timer.sec:answerSeconds());
  const phaseText=timer.phase==="steal"
    ?"⚡ سرقة الإجابة: دور "+opp.name
    :(wala?"ولا كلمة: مثّلوا دون كلام":t==="lista"?"اللستة: اذكروا أكبر عدد":"دور "+cur.name+" للإجابة");
  app.innerHTML=`<div class="sj-qpage">
  ${sjGameTop()}
  <div class="sj-q-main">
    <section class="sj-q-frame" aria-label="السؤال">
      <button type="button" class="sj-var-pill" id="reportBtn" title="إبلاغ عن خطأ في السؤال">VAR</button>
      <div class="sj-timer-pill">
        <button type="button" id="timerToggle" aria-label="إيقاف/استئناف المؤقّت">⏸</button>
        <span id="timer" role="timer">${timerText}</span>
        <button type="button" id="timerReset" aria-label="إعادة المؤقّت">↺</button>
      </div>
      <span class="sj-points-pill">${showValue} نقطة${game.pitArmed?" · 🕳️":""}</span>
      <div class="sj-q-body">${specialBody(q,c)}</div>
      <span class="sj-cat-pill">${esc(c.name)}</span>
      <button type="button" class="sj-answer-pill" id="showAnswer">الإجابة</button>
    </section>
    ${teamSidebar(true,`
      <div class="sj-q-side-extra">
        <p class="sj-q-phase" id="timerPhase">${esc(phaseText)}</p>
        ${wala||t==="lista"?"":`<div class="sj-steal-row"><button id="stealBtn" class="sj-steal-btn">⚡ سرقة الإجابة (١٠ ثواني)</button>
        <label class="timer-setting">الوقت
          <select id="answerSec">${[30,60,90].map(v=>`<option value="${v}" ${v===answerSeconds()?"selected":""}>${v}ث</option>`).join("")}</select></label></div>`}
        ${qState.trapBy!==undefined&&qState.trapBy!==null?`<p class="sj-q-trap">🪤 الفخ مفعّل: السؤال عند ${esc(opp.name)} — إذا ما جاوب صح يخسر ${showValue} نقطة</p>`:""}
      </div>`)}
  </div></div>`;
  if(!wala&&t!=="lista"&&!timer.id)startAnswerTimer(answerSeconds(),"answer");
  const toggle=$("#timerToggle");
  if(toggle)toggle.onclick=()=>{timer.running=!timer.running;
    toggle.textContent=timer.running?"⏸":"▶";};
  const reset=$("#timerReset");
  if(reset)reset.onclick=()=>{
    if(wala&&qState.phase==="playing"){renderQuestion();startCountdown(90);}
    else if(t==="lista"&&qState.started){renderQuestion();startCountdown(30);}
    else{startAnswerTimer(answerSeconds(),"answer");renderQuestion();}};
  const steal=$("#stealBtn");
  if(steal)steal.onclick=()=>{startAnswerTimer(10,"steal");renderQuestion();
    toast("⚡ ١٠ ثواني لسرقة الإجابة: "+opp.name);};
  const secSel=$("#answerSec");
  if(secSel)secSel.onchange=e=>{try{localStorage.setItem("habwa-answer-sec",e.target.value);}catch(err){}
    startAnswerTimer(answerSeconds(),"answer");renderQuestion();};
  bindGameTopControls(()=>{qState=null;stopTimer();
    if(histDepth>0)history.back();else nav("board");});
  $("#reportBtn").onclick=()=>openVarReport(q,c);
  $("#showAnswer").onclick=()=>nav("answer");
  // ولا كلمة
  const qrB=$("#qrBtn");if(qrB)qrB.onclick=()=>showQR(q);
  const ready=$("#walaReady");if(ready)ready.onclick=()=>{
    qState.phase="playing";renderQuestion();startCountdown(90);};
  const wReset=$("#walaReset");if(wReset)wReset.onclick=()=>{renderQuestion();startCountdown(90);};
  const wBack=$("#walaBack");if(wBack)wBack.onclick=()=>{stopTimer();qState.phase="intro";renderQuestion();};
  // وضح شوي
  const blurMore=$("#blurMore");if(blurMore)blurMore.onclick=()=>{
    if(qState.blurLevel<2){qState.blurLevel++;renderQuestion();}};
  // ترتيب
  $$("[data-move]").forEach(b=>b.onclick=()=>{const[pos,d]=b.dataset.move.split(":").map(Number);
    const j=pos+d;if(j<0||j>=qState.order.length)return;
    [qState.order[pos],qState.order[j]]=[qState.order[j],qState.order[pos]];renderQuestion();});
  $$(".order-item").forEach(el=>{
    el.ondragstart=e=>e.dataTransfer.setData("text/plain",el.dataset.pos);
    el.ondragover=e=>e.preventDefault();
    el.ondrop=e=>{e.preventDefault();const from=+e.dataTransfer.getData("text/plain"),to=+el.dataset.pos;
      const[moved]=qState.order.splice(from,1);qState.order.splice(to,0,moved);renderQuestion();};});
  const pass=$("#passTurn");if(pass)pass.onclick=()=>{
    game.turn=1-game.turn;persistGame();toast("الدور الآن: "+game.teams[game.turn].name);renderQuestion();};
  // اللستة (بدون QR — المضيف يعلّم على الإجابات)
  const listaStart=$("#listaStart");if(listaStart)listaStart.onclick=()=>{
    qState.started=true;renderQuestion();startCountdown(30);};
  $$("[data-lista-check]").forEach(cb=>cb.onchange=()=>{
    const i=+cb.dataset.listaCheck;
    qState.checked=cb.checked?[...new Set([...qState.checked,i])]
      :qState.checked.filter(x=>x!==i);
    const el=$("#listaCount");if(el)el.textContent=qState.checked.length;
    cb.closest(".lista-item").classList.toggle("on",cb.checked);});
  $$("[data-use-life]").forEach(b=>b.onclick=()=>{const id=b.dataset.useLife;
    cur.usedLifelines.push(id);persistGame();
    if(id==="trap"||id==="deduct"){qState.trapBy=game.turn;
      toast("🪤 الفخ: السؤال عند "+opp.name);}
    else if(id==="bench")toast("🪑 استريح: لاعب من "+opp.name+" خارج السؤال");
    else if(id==="double")toast("↔️ جاوب جوابين: فرصتين للإجابة");
    else if(id==="call")toast("📞 اتصال بصديق: اتصلوا بصديقكم الآن");
    else toast("تم تفعيل وسيلة المساعدة");
    renderQuestion();});
  // استئناف العدّاد عند العودة من شاشة الإجابة
  if(!timer.id&&qState.remaining>0){
    if(wala&&qState.phase==="playing")startCountdown(qState.remaining,90);
    else if(t==="lista"&&qState.started)startCountdown(qState.remaining,30);}
}
function answerSpecial(q,c){
  const t=qType(q,c);
  if(t==="order"){
    const items=q.items||[],user=qState?qState.order:items.map((_,i)=>i);
    return `<div class="order-compare">
      <div><h3>ترتيبكم</h3>${user.map((itemIdx,pos)=>
        `<p class="${itemIdx===pos?"ok":"bad"}">${pos+1}. ${esc(items[itemIdx]||"")} ${itemIdx===pos?"✓":"✗"}</p>`).join("")}</div>
      <div><h3>الترتيب الصحيح</h3>${items.map((it,pos)=>
        `<p>${pos+1}. ${esc(it)}</p>`).join("")}</div></div>`;
  }
  if(t==="lista")return `<div class="lista-answer-list">${(q.items||[]).map(it=>
    `<span class="lista-answer-item">${esc(it)}</span>`).join("")}</div>`;
  if(t==="blur")return q.qImage?`<img class="media" src="${esc(q.qImage)}" alt="الصورة واضحة">`:"";
  if(t==="nodots")return `<p class="muted">النص الأصلي بالنقاط:</p>`;
  if(t==="wordtypes"){
    const word=String(q.answer||"").replace(/\s/g,"");
    return `<span class="kind-badge">${esc(q.kind||"كلمة")}</span>
      <div class="word-tiles" dir="rtl">${[...word].map(ch=>
        `<span class="word-tile">${esc(ch)}</span>`).join("")}</div>`;
  }
  if(t==="letters"){
    const first=(q.letter||String(q.answer||"").trim()[0]||"");
    return `<p class="muted">الحرف الأول: <strong class="letters-first">${esc(first)}</strong></p>`;
  }
  return "";
}
function renderAnswer(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);
  const c=catById(current.catId);initQState(q,c);
  // شاشة الإجابة هي مكان ظهور الصورة والاسم؛ في ولا كلمة الصورة السرية
  // قد تكون محفوظة كصورة سؤال، فنعرضها هنا إن لم توجد صورة إجابة
  const wala=isWalaQuestion(q,c);
  const answerMedia=qMedia(q,"a")||(wala?qMedia(q,"q"):"");
  const awardMode=!!qState.awardMode;
  app.innerHTML=`<div class="sj-qpage">
  ${sjGameTop()}
  <div class="sj-q-main">
    <section class="sj-q-frame" aria-label="الإجابة">
      <div class="sj-q-body sj-a-body">
      ${awardMode?`
        <h2 class="sj-award-title">من أجاب صح؟</h2>
        <div class="sj-award-grid">${game.teams.map((t,i)=>`
          <button type="button" class="sj-award-team ${i===game.turn?"cur":""}" data-winner="${i}">
            ${esc(t.name)}<span>${t.score} نقطة</span></button>`).join("")}</div>
        <button type="button" class="sj-award-none" data-winner="-1">لا أحد</button>`
      :`${answerSpecial(q,c)}
        <p class="qtext sj-q-text">${esc(q.answer)}</p>
        ${q.name&&q.name!==q.answer?`<p class="sj-answer-name">${esc(q.name)}</p>`:""}
        ${answerMedia}`}
      </div>
      <button type="button" class="sj-backq-pill" id="backQ">ارجع للسؤال <span aria-hidden="true">›</span></button>
      ${awardMode?"":`<button type="button" class="sj-answer-pill" id="whoBtn">أي فريق ؟</button>`}
    </section>
    ${teamSidebar(false)}
  </div></div>`;
  bindGameTopControls(()=>{qState=null;stopTimer();
    if(histDepth>=2)history.go(-2);else nav("board");});
  $("#backQ").onclick=()=>{qState.awardMode=false;goBack();};
  const who=$("#whoBtn");
  if(who)who.onclick=()=>{qState.awardMode=true;renderAnswer();};
  $$("[data-winner]").forEach(b=>b.onclick=()=>award(+b.dataset.winner));
}
function award(teamIndex){
  const cell=game.board[current.catId][current.index];cell.used=true;
  const basePts=(qState&&qState.type==="blur")?qState.value:current.points;
  if(teamIndex>=0){
    game.teams[teamIndex].score+=basePts;
    let msg=`+${basePts} لـ${game.teams[teamIndex].name}`;
    if(game.pitArmed&&teamIndex===game.turn){
      game.teams[1-game.turn].score-=basePts;
      msg+=` · 🕳️ الحفرة: −${basePts} من ${game.teams[1-game.turn].name}`;}
    toast(msg);
  }else if(qState&&qState.trapBy!==undefined&&qState.trapBy!==null){
    const loser=1-qState.trapBy;
    game.teams[loser].score-=basePts;
    toast(`🪤 الفخ نجح: −${basePts} من ${game.teams[loser].name}`);
  }
  if(game.pitArmed){const t=game.teams[game.turn];
    if(!t.usedLifelines.includes("pit"))t.usedLifelines.push("pit");}
  game.pitArmed=false;game.turn=1-game.turn;current=null;qState=null;persistGame();
  const done=Object.values(game.board).flat().every(c=>c.used);
  if(done)finishGame();else nav("board");
}
function finishGame(){
  if(!game)return;game.finished=true;
  const[a,b]=game.teams,winner=a.score===b.score?null:(a.score>b.score?a:b);
  S.history.unshift({id:game.id,date:game.date,cats:game.cats,
    teams:game.teams.map(t=>({name:t.name,score:t.score})),
    winner:winner?winner.name:"تعادل"});
  S.currentGame=null;save();nav("winner");
}
function renderWinner(){
  if(!game){nav("home");return;}
  const[a,b]=game.teams,winner=a.score===b.score?null:(a.score>b.score?a:b);
  const colors=["#ffc21c","#ff7a1a","#ff4d8d","#00c2a8","#2ea6ff"];
  app.innerHTML=`<div class="confetti">${Array.from({length:60},(_,i)=>
    `<i style="left:${Math.random()*100}%;background:${colors[i%5]};animation-delay:${Math.random()}s"></i>`).join("")}</div>
  <section class="winner"><div class="trophy">🏆</div>
    <h1>${winner?"فاز "+esc(winner.name)+" 🎉":"تعادل!"}</h1>
    <div class="grid two">${game.teams.map((t,i)=>`
      <article class="card ${i===0?"team-a":"team-b"}"><h2>${winner===t?"👑 ":""}${esc(t.name)}</h2>
      <p style="font-size:3rem;font-weight:900">${t.score}</p></article>`).join("")}</div>
    <div class="cta">${fsBtn()}<button class="btn-primary" id="againBtn">🔁 العب مرة ثانية</button>
    <button class="btn-ghost" data-nav="home">الخروج</button></div></section>`;
  $("#againBtn").onclick=()=>startSetup(game.cats,true);
}

// ── History ──────────────────────────────────────────────────────
function renderHistory(){
  app.innerHTML=`<div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button><h1 class="section-title">ألعابي</h1></div><p class="muted">تقدر تعيد أي لعبة لعبتها، بدون خصم من الرصيد</p>
  ${S.currentGame&&!S.currentGame.finished?`<section class="card"><strong>لعبة جارية</strong>
    <p class="muted">${S.currentGame.teams.map(t=>esc(t.name)+" "+t.score).join(" × ")}</p>
    <button class="btn-primary" id="resumeBtn">▶️ استئناف</button></section>`:""}
  <div class="grid two" style="margin-top:1rem">${S.history.map(h=>`
    <article class="card"><div class="row">${h.cats.map(id=>{const c=catById(id);
      return c?`<span title="${esc(c.name)}">${esc(c.icon||"❓")}</span>`:"";}).join(" ")}</div>
      <p>${h.teams.map(t=>esc(t.name)+" <strong>"+t.score+"</strong>").join(" × ")}</p>
      <p class="muted">${new Date(h.date).toLocaleString("ar")} · الفائز: ${esc(h.winner)}</p>
      <button data-replay="${h.id}">🔁 إعادة لعب</button></article>`).join("")||'<p class="muted">لا ألعاب سابقة بعد</p>'}</div>`;
  const r=$("#resumeBtn");if(r)r.onclick=()=>{game=S.currentGame;nav("board");};
  $$("[data-replay]").forEach(b=>b.onclick=()=>{const h=S.history.find(x=>x.id===b.dataset.replay);
    startSetup(h.cats.filter(id=>catById(id)),true);});
}

// ── Admin ────────────────────────────────────────────────────────
function renderAdmin(){
  ensureState();
  const tabs=[["questions","❓ الأسئلة"],["categories","🗂️ الفئات"],["bulk","📦 استيراد جماعي"],
              ["ai","🤖 توليد AI"],["codes","🎟️ أكواد التفعيل"],
              ["reports","🚩 بلاغات VAR"+(S.reports.length?" ("+S.reports.length+")":"")],
              ["cloud","☁️ السحابة والنسخ"]];
  app.innerHTML=`<div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button><h1 class="section-title">لوحة التحكم</h1></div>
  <div class="tabs">${tabs.map(([id,label])=>`
    <button data-tab="${id}" class="${adminTab===id?"active":""}">${label}</button>`).join("")}</div>
  <div id="adminBody"></div>`;
  $$("[data-tab]").forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin();});
  setTimeout(()=>bindUploads(),0);
  ({questions:adminQuestions,categories:adminCategories,bulk:adminBulk,ai:adminAI,codes:adminCodes,reports:adminReports,cloud:adminCloud}[adminTab]||adminQuestions)();
}
function catOptions(sel){return S.categories.map(c=>
  `<option value="${c.id}" ${c.id===sel?"selected":""}>${esc(c.icon||"")} ${esc(c.name)}</option>`).join("");}
function adminQuestions(){
  const list=S.questions.filter(q=>(adminCat==="all"||q.categoryId===adminCat)&&
    (q.text+q.answer+(q.name||"")).includes(adminSearch));
  $("#adminBody").innerHTML=`
  <section class="card"><h3 id="qFormTitle">➕ إضافة سؤال</h3>
    <form id="qForm"><input type="hidden" name="id">
    <div class="grid two">
      <label>الفئة<select name="categoryId">${catOptions()}</select></label>
      <label>النقاط<select name="points">${[200,400,600].map(p=>`<option>${p}</option>`).join("")}</select></label>
      <label>السؤال<input name="text" required placeholder="نص السؤال"></label>
      <label>الإجابة<input name="answer" required placeholder="نص الإجابة"></label>
      <label>الاسم في QR (ولا كلمة)<input name="name" placeholder="مثال: اسم اللاعب"></label>
      <label>نوع خاص (اتركه فارغاً ليتبع الفئة)<select name="type">
        <option value="">حسب الفئة</option>
        ${Object.entries(SPECIAL_LABELS).map(([v,l])=>`<option value="${v}">${l}</option>`).join("")}
        <option value="standard">عادي</option></select></label>
      <label>عناصر ترتيب/لستة (عنصر في كل سطر)<textarea name="itemsText" placeholder="العنصر الأول&#10;الثاني&#10;الثالث&#10;الرابع"></textarea></label>
      <label>حروف: الحرف الأول<input name="letter" maxlength="2" placeholder="ر"></label>
      <label>جماد/نبات/إنسان: النوع<select name="kind"><option value="">—</option>
        <option>جماد</option><option>نبات</option><option>إنسان</option></select></label>
      <label>الحرف الناقص (رقم موضعه بدءاً من 0)<input name="missing" type="number" min="-1" value="-1"></label>
      ${mediaField("qImage","صورة السؤال","image")}
      ${mediaField("qVideo","فيديو السؤال","video")}
      ${mediaField("qAudio","صوت السؤال","audio")}
      ${mediaField("aImage","صورة الإجابة","image")}
      ${mediaField("aVideo","فيديو الإجابة","video")}
      ${mediaField("aAudio","صوت الإجابة","audio")}
    </div>
    <div class="row" style="margin-top:1rem"><button class="btn-primary" type="submit">💾 حفظ السؤال</button>
    <button type="button" class="btn-ghost" id="qReset">مسح</button></div></form></section>
  <div class="row" style="margin:1rem 0">
    <select id="adminCat" style="max-width:260px"><option value="all">كل الفئات</option>${catOptions(adminCat)}</select>
    <input id="adminSearch" type="search" placeholder="🔎 بحث في الأسئلة…" value="${esc(adminSearch)}" style="max-width:320px">
    <span class="muted">${list.length} سؤال</span></div>
  <section class="card" style="overflow:auto"><table><thead><tr>
    <th>الفئة</th><th>النقاط</th><th>السؤال</th><th>الإجابة</th><th>وسائط</th><th></th></tr></thead>
    <tbody>${list.slice(0,300).map(q=>`<tr>
      <td>${esc(catById(q.categoryId)?.name||"—")}</td><td>${q.points}</td>
      <td>${esc(q.text)}${q.name?`<br><span class="muted">QR: ${esc(q.name)}</span>`:""}</td>
      <td>${esc(q.answer)}</td>
      <td>${[q.qImage&&"🖼️",q.qVideo&&"🎬",q.qAudio&&"🔊",q.aImage&&"🖼️✓"].filter(Boolean).join(" ")||"—"}</td>
      <td><div class="row"><button data-edit-q="${q.id}">✏️</button>
      ${isWalaQuestion(q)?`<button data-qr-q="${q.id}">📱 QR</button>`:""}<button data-del-q="${q.id}">🗑️</button></div></td></tr>`).join("")}
    </tbody></table>${list.length>300?'<p class="muted">يعرض أول 300 — استخدم البحث/التصفية</p>':""}</section>`;
  $("#adminCat").onchange=e=>{adminCat=e.target.value;adminQuestions();};
  $("#adminSearch").oninput=e=>{adminSearch=e.target.value;
    clearTimeout(e.target._h);e.target._h=setTimeout(()=>{adminQuestions();
      const el=$("#adminSearch");el.focus();el.setSelectionRange(el.value.length,el.value.length);},350);};
  $("#qReset").onclick=()=>adminQuestions();
  $("#qForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));f.points=+f.points;
    f.items=(f.itemsText||"").split("\n").map(x=>x.trim()).filter(Boolean);delete f.itemsText;
    f.missing=parseInt(f.missing,10);if(isNaN(f.missing))f.missing=-1;
    if(!f.type)f.type=catType(catById(f.categoryId));
    if(f.id){Object.assign(S.questions.find(q=>q.id===f.id),f);toast("تم تحديث السؤال");}
    else{f.id=uid("q");S.questions.push(f);toast("تمت إضافة السؤال");}
    await save();adminQuestions();};
  $$("[data-edit-q]").forEach(b=>b.onclick=()=>{const q=S.questions.find(x=>x.id===b.dataset.editQ);
    const form=$("#qForm");Object.entries(q).forEach(([k,v])=>{if(form.elements[k])form.elements[k].value=v??"";});
    if(form.elements.itemsText)form.elements.itemsText.value=(q.items||[]).join("\n");
    $("#qFormTitle").textContent="✏️ تعديل سؤال";window.scrollTo(0,0);});
  $$("[data-qr-q]").forEach(b=>b.onclick=()=>showQR(S.questions.find(x=>x.id===b.dataset.qrQ)));
  $$("[data-del-q]").forEach(b=>b.onclick=async()=>{if(!confirm("حذف هذا السؤال؟"))return;
    S.questions=S.questions.filter(x=>x.id!==b.dataset.delQ);await save();adminQuestions();});
}
function adminCategories(){
  $("#adminBody").innerHTML=`
  <section class="card"><h3>➕ إضافة فئة</h3><form id="catForm"><div class="grid two">
    <label>الاسم<input name="name" required placeholder="مثال: ولا كلمة"></label>
    <label>أيقونة<input name="icon" placeholder="🤫"></label>
    <label>المجموعة<input name="group" placeholder="عامة / خاصة / أطفال" value="عامة"></label>
    <label>نوع الفئة<select name="type"><option value="standard">عادية</option>
      ${Object.entries(SPECIAL_LABELS).map(([v,l])=>`<option value="${v}">${l}</option>`).join("")}</select></label>
    ${mediaField("image","صورة الفئة","image")}</div>
    <button class="btn-primary" style="margin-top:1rem">💾 حفظ الفئة</button></form></section>
  <div class="grid cats" style="margin-top:1rem">${S.categories.map(c=>`
    <article class="card cat-card">${catArt(c,"cat-card-art")}
    <div class="body"><strong>${esc(c.icon||"")} ${esc(c.name)}</strong><br>
    <span class="muted">${qsOf(c.id).length} سؤال</span>
    <div class="row" style="justify-content:center;margin-top:.6rem">
      <button data-cat-qs="${c.id}">الأسئلة</button><button data-del-cat="${c.id}">🗑️ حذف</button></div>
    </div></article>`).join("")}</div>`;
  $("#catForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));f.id=uid("cat");
    S.categories.push(f);await save();toast("تمت إضافة الفئة");adminCategories();};
  $$("[data-cat-qs]").forEach(b=>b.onclick=()=>{adminCat=b.dataset.catQs;adminTab="questions";renderAdmin();});
  $$("[data-del-cat]").forEach(b=>b.onclick=async()=>{
    if(!confirm("حذف الفئة وكل أسئلتها؟"))return;
    S.categories=S.categories.filter(c=>c.id!==b.dataset.delCat);
    S.questions=S.questions.filter(q=>q.categoryId!==b.dataset.delCat);
    await save();adminCategories();});
}
function parseBulk(raw,fallbackCat){
  raw=raw.trim();if(!raw)return[];
  if(raw.startsWith("[")||raw.startsWith("{")){
    const data=JSON.parse(raw);const arr=Array.isArray(data)?data:(data.questions||[]);
    return arr.map(r=>({category:r.category||r.categoryId||fallbackCat,points:+r.points||200,
      text:r.text||r.question||"",answer:r.answer||"",name:r.name||"",
      qImage:r.qImage||r.image||"",qVideo:r.qVideo||r.video||"",qAudio:r.qAudio||r.audio||"",
      aImage:r.aImage||"",aVideo:r.aVideo||"",aAudio:r.aAudio||""})).filter(r=>r.text&&r.answer);}
  // أسطر: فئة|نقاط|سؤال|إجابة|رابط صورة|اسم QR  (الفئة والنقاط اختيارية)
  return raw.split("\n").filter(l=>l.trim()&&!l.trim().startsWith("#")).map(line=>{const p=line.split("|").map(s=>s.trim());
    // صيغة Lovable: فئة | سؤال | إجابة | نقاط | صورة سؤال | صورة إجابة
    if(p.length>=4&&isNaN(+p[1])&&!isNaN(+p[3]))
      return{category:p[0]||fallbackCat,points:+p[3]||200,text:p[1],answer:p[2],qImage:p[4]||"",aImage:p[5]||"",name:p[0]==="ولا كلمة"?p[1]:""};
    // ولا كلمة: فئة | الكلمة | نقاط
    if(p.length===3&&!isNaN(+p[2]))
      return{category:p[0]||fallbackCat,points:+p[2]||200,text:"ولا كلمة",answer:p[1],name:p[1],qImage:""};
    if(p.length>=4)return{category:p[0]||fallbackCat,points:+p[1]||200,text:p[2],answer:p[3],qImage:p[4]||"",name:p[5]||""};
    if(p.length>=2)return{category:fallbackCat,points:200,text:p[0],answer:p[1],qImage:p[2]||"",name:""};
    return null;}).filter(r=>r&&r.text&&r.answer);
}
async function importRows(rows){
  let added=0,skipped=0;
  const seen=new Set(S.questions.map(q=>q.categoryId+"|"+q.text.trim()));
  for(const r of rows){
    let cat=S.categories.find(c=>c.id===r.category||c.name===r.category);
    if(!cat){cat={id:uid("cat"),name:String(r.category||"فئة جديدة"),icon:"❓",image:""};S.categories.push(cat);}
    const key=cat.id+"|"+r.text.trim();
    if(seen.has(key)){skipped++;continue;}seen.add(key);
    S.questions.push({id:uid("q"),categoryId:cat.id,type:r.type||catType(cat),
      items:r.items||[],letter:r.letter||"",kind:r.kind||"",missing:r.missing??-1,
      points:catType(cat)==="lista"?3600:([200,400,600].includes(r.points)?r.points:200),
      text:r.text,answer:r.answer,name:r.name||"",qImage:r.qImage||"",qVideo:r.qVideo||"",
      qAudio:r.qAudio||"",aImage:r.aImage||"",aVideo:r.aVideo||"",aAudio:r.aAudio||""});
    added++;}
  await save();return{added,skipped};
}
function adminBulk(){
  $("#adminBody").innerHTML=`<section class="card"><h3>📦 استيراد جماعي — آلاف الأسئلة مرة واحدة</h3>
  <p class="muted">الصق JSON أو أسطراً بصيغة: <code>فئة|نقاط|سؤال|إجابة|رابط صورة|اسم QR</code> أو <code>فئة | سؤال | إجابة | نقاط | صورة سؤال | صورة إجابة</code> أو ولا كلمة: <code>ولا كلمة | الكلمة | نقاط</code>
  أو <code>سؤال|إجابة</code>. تُكشف التكرارات تلقائياً وتُنشأ الفئات الناقصة.</p>
  <label>الفئة الافتراضية<select id="bulkCat">${catOptions()}</select></label>
  <label style="margin-top:.8rem">البيانات<textarea id="bulkText" dir="auto" placeholder="كرة قدم|200|كم عدد لاعبي الفريق؟|11 لاعباً"></textarea></label>
  <label style="margin-top:.8rem">أو ملف JSON/نصي<input type="file" id="bulkFile" accept=".json,.txt,.csv"></label>
  <div class="row" style="margin-top:1rem"><button class="btn-primary" id="bulkBtn">⬆️ استيراد الآن</button>
  <span id="bulkResult" class="muted"></span></div></section>`;
  $("#bulkFile").onchange=async e=>{const f=e.target.files[0];if(f)$("#bulkText").value=await f.text();};
  $("#bulkBtn").onclick=async()=>{try{
      const rows=parseBulk($("#bulkText").value,$("#bulkCat").value);
      if(!rows.length)return toast("لا أسئلة صالحة في النص");
      const{added,skipped}=await importRows(rows);
      $("#bulkResult").textContent=`أُضيف ${added} سؤالاً، وتُخطي ${skipped} مكرراً. المجموع الآن ${S.questions.length}.`;
      toast("اكتمل الاستيراد الجماعي");
    }catch(e){toast("خطأ في الصيغة: "+e.message);}};
}
function demoRows(cat,count){
  const bank=bankForCategory(cat);
  const seed=(window.HABWAH_SEED.questions||[]).filter(q=>q.categoryId===(cat&&cat.id))
    .map(q=>({points:q.points,text:q.text,answer:q.answer}));
  const pool=[...bank,...seed];
  return Array.from({length:count},(_,i)=>{const b=pool[i%pool.length];
    return {points:b.points,text:b.text,answer:b.answer};});
}
function adminAI(){
  $("#adminBody").innerHTML=`<section class="card"><h3>🤖 توليد أسئلة بالذكاء الاصطناعي</h3>
  <p class="muted">${window.HabwahAI?"متصل بمزوّد AI عبر HabwahAI hook.":
    "وضع تجريبي: يولّد قوالب قابلة للتحرير للمراجعة. لربط AI حقيقي عرّف window.HabwahAI أو دالة Vercel /api/ai (انظر README) — المفتاح يبقى في الخادم."}</p>
  <div class="grid two"><label>الفئة<select id="aiCat">${catOptions()}</select></label>
  <label>العدد<input id="aiCount" type="number" min="1" max="200" value="12"></label></div>
  <button class="btn-primary" id="aiBtn" style="margin-top:1rem">✨ توليد للمراجعة</button>
  <label style="margin-top:1rem">النتيجة (راجع وعدّل ثم احفظ)<textarea id="aiOut"></textarea></label>
  <button class="btn-teal" id="aiSave" style="margin-top:.8rem">💾 حفظ المعتمد</button>
  <button class="btn-ghost" id="aiAll" style="margin-top:.8rem">✨ توليد أسئلة كل الفئات بالـAI</button></section>`;
  $("#aiBtn").onclick=async()=>{const catId=$("#aiCat").value,count=+$("#aiCount").value||12;
    const cat=catById(catId);$("#aiBtn").disabled=true;$("#aiBtn").textContent="⏳ جاري التوليد…";
    try{let rows;
      if(window.HabwahAI)rows=await window.HabwahAI.generate({category:cat,count});
      else rows=demoRows(cat,count);
      $("#aiOut").value=rows.map(r=>`${cat.name}|${r.points||200}|${r.text}|${r.answer}`).join("\n");
      toast("راجع الأسئلة ثم اضغط حفظ المعتمد");
    }catch(e){toast("فشل التوليد: "+e.message);}
    $("#aiBtn").disabled=false;$("#aiBtn").textContent="✨ توليد للمراجعة";};
  $("#aiAll").onclick=async()=>{const count=+$("#aiCount").value||12;let lines=[];
    for(const cat of S.categories){let rows;
      if(window.HabwahAI)rows=await window.HabwahAI.generate({category:cat,count});
      else rows=demoRows(cat,count);
      lines.push(...rows.map(r=>`${cat.name}|${r.points||200}|${r.text}|${r.answer}`));}
    $("#aiOut").value=lines.join("\n");toast("راجع أسئلة كل الفئات ثم احفظ المعتمد");};
  $("#aiSave").onclick=async()=>{const rows=parseBulk($("#aiOut").value,$("#aiCat").value);
    const{added,skipped}=await importRows(rows);toast(`حُفظ ${added} سؤالاً (${skipped} مكرر)`);};
}
function adminCodes(){
  ensureState();
  $("#adminBody").innerHTML=`<section class="card"><h3>🎟️ إدارة التراخيص وأكواد التفعيل</h3>
  <p class="muted">عند بدء لعبة جديدة تُخصم محاولة واحدة من رصيد الكود. إعادة الألعاب السابقة مجانية.
  التفعيل اختياري: إذا كان مطفأً يلعب الجميع بدون كود.</p>
  <label class="row"><input type="checkbox" id="actEnabled" ${S.activation.enabled?"checked":""} style="width:auto">
  تفعيل شرط الكود لبدء لعبة جديدة</label>
  <form id="codeForm" style="margin-top:1rem"><div class="grid two">
    <label>كود التفعيل<input name="code" required placeholder="HABWA-اسم_العميل"></label>
    <label>عدد المحاولات<input name="uses" type="number" min="1" value="10"></label></div>
    <button class="btn-primary" style="margin-top:1rem">➕ إضافة كود تفعيل جديد</button></form>
  <h4>أكواد التفعيل الحالية (${S.activation.codes.length})</h4>
  ${S.activation.codes.map(c=>`<div class="row spread" style="border-bottom:1px solid #ffffff1c;padding:.6rem 0">
    <span><strong dir="ltr">${esc(c.code)}</strong> · المتبقي ${c.remaining} من ${c.uses}</span>
    <span class="row"><button data-copy-code="${esc(c.code)}">نسخ الكود</button>
    <button data-del-code="${esc(c.code)}">🗑️ حذف الكود</button></span></div>`).join("")||'<p class="muted">لا توجد أكواد تفعيل. أضف كوداً جديداً من الأعلى.</p>'}
  </section>
  <section class="card" style="margin-top:1rem"><h3>📜 الأسئلة الملعوبة</h3>
  <p class="muted">${S.played.length} سؤال استُخدم سابقاً — تُفضّل الأسئلة الجديدة عند إنشاء لعبة.</p>
  <button id="resetPlayed">تصفير سجل الأسئلة الملعوبة</button></section>`;
  $("#actEnabled").onchange=async e=>{S.activation.enabled=e.target.checked;await save();
    toast(S.activation.enabled?"تم تفعيل شرط الكود":"أُلغي شرط الكود — اللعب مفتوح");};
  $("#codeForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));const code=f.code.trim();
    if(code.length<4)return toast("كود التفعيل يجب أن يكون 4 أحرف على الأقل");
    if(S.activation.codes.some(c=>c.code===code))return toast("هذا الكود موجود مسبقاً");
    S.activation.codes.push({code,uses:+f.uses||1,remaining:+f.uses||1});
    await save();toast("تمت إضافة الكود: "+code);adminCodes();};
  $$("[data-copy-code]").forEach(b=>b.onclick=async()=>{
    try{await navigator.clipboard.writeText(b.dataset.copyCode);toast("تم نسخ الكود");}catch(e){toast(b.dataset.copyCode);}});
  $$("[data-del-code]").forEach(b=>b.onclick=async()=>{
    if(!confirm("حذف الكود؟ من فعّل به سيبقى مفعّلاً حتى يمسح بيانات المتصفح."))return;
    S.activation.codes=S.activation.codes.filter(c=>c.code!==b.dataset.delCode);
    await save();adminCodes();});
  $("#resetPlayed").onclick=async()=>{S.played=[];await save();toast("تم تصفير السجل");adminCodes();};
}
function adminReports(){
  ensureState();
  $("#adminBody").innerHTML=`<section class="card"><h3>🚩 بلاغات VAR (${S.reports.length})</h3>
  <p class="muted">بلاغات أخطاء الأسئلة من زر VAR في شاشة السؤال. عدّل السؤال من تبويب الأسئلة ثم احذف البلاغ.</p>
  ${S.reports.map(r=>`<div class="var-report">
    <div class="row spread"><strong>${esc(r.category||"")} · ${r.points||""} نقطة</strong>
    <span class="muted">${new Date(r.date).toLocaleString("ar")}</span></div>
    <p>${esc(r.text||"")}</p>
    <p class="muted">الإجابة الحالية: ${esc(r.answer||"")}</p>
    ${r.note?`<p>📝 ${esc(r.note)}</p>`:""}
    <div class="row"><button data-report-edit="${esc(r.qid||"")}">✏️ تعديل السؤال</button>
    <button data-report-del="${esc(r.id)}">🗑️ حذف البلاغ</button></div></div>`).join("")
    ||'<p class="muted">لا بلاغات بعد</p>'}
  ${S.reports.length?'<button id="reportsClear" style="margin-top:1rem">مسح كل البلاغات</button>':""}
  </section>`;
  $$("[data-report-del]").forEach(b=>b.onclick=async()=>{
    S.reports=S.reports.filter(r=>r.id!==b.dataset.reportDel);
    await save();renderAdmin();});
  $$("[data-report-edit]").forEach(b=>b.onclick=()=>{
    adminTab="questions";adminSearch="";adminCat="all";renderAdmin();
    setTimeout(()=>{const btn=document.querySelector(`[data-edit-q="${b.dataset.reportEdit}"]`);
      if(btn)btn.click();else toast("السؤال غير موجود (ربما حُذف)");},60);});
  const clear=$("#reportsClear");
  if(clear)clear.onclick=async()=>{if(!confirm("مسح كل بلاغات VAR؟"))return;
    S.reports=[];await save();renderAdmin();};
}
function adminCloud(){
  $("#adminBody").innerHTML=`<section class="card"><h3>☁️ البيانات والسحابة</h3>
  <p>المزوّد الحالي: <strong>${esc(HabwahDB.adapter.name)}</strong> ·
  ${S.categories.length} فئة · ${S.questions.length} سؤال · ${S.history.length} لعبة سابقة</p>
  <p class="muted">متصل بـ Firebase: سجّل دخول Google من الشريط العلوي لتُحفظ البيانات
  في Firestore ‏(<code>habwah_web/state</code>) وتتزامن عند كل حفظ. بدون تسجيل دخول
  أو عند انقطاع النت يعمل التطبيق من النسخة المحلية ويزامن لاحقاً.
  الوسائط تُحفظ روابطها على الأسئلة.</p>
  <div class="row"><button class="btn-teal" id="exportBtn">⬇️ تصدير نسخة احتياطية JSON</button>
  <label class="btn-ghost" style="padding:.7rem 1.1rem;border-radius:14px;cursor:pointer">⬆️ استيراد نسخة
    <input type="file" id="importFile" accept=".json" hidden></label>
  <button id="resetBtn" style="background:#5c1220">↺ إعادة البيانات التجريبية</button></div></section>`;
  $("#exportBtn").onclick=()=>{const blob=new Blob([JSON.stringify(S,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);
    a.download="habwah-backup.json";a.click();URL.revokeObjectURL(a.href);};
  $("#importFile").onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());
      if(!Array.isArray(data.categories)||!Array.isArray(data.questions))throw new Error("صيغة غير صحيحة");
      S=data;HabwahDB.state=S;await save();toast("تم استيراد النسخة الاحتياطية");renderAdmin();
    }catch(err){toast("فشل الاستيراد: "+err.message);}};
  $("#resetBtn").onclick=async()=>{if(!confirm("استبدال كل البيانات بالتجريبية؟"))return;
    S=await HabwahDB.reset().then(()=>HabwahDB.state);toast("تمت الإعادة");renderAdmin();};
}

// ── Header account + Firebase auth UI ────────────────────────────
let accountTab="profile";
function googleUser(detail){
  if(detail&&detail.user)return detail.user;
  return HabwahDB.user?{displayName:HabwahDB.user.displayName||"",
    email:HabwahDB.user.email||"",photoURL:HabwahDB.user.photoURL||""}:null;
}
function profileName(user){
  ensureState();const pr=S.profile||{};
  const edited=[pr.firstName,pr.lastName].filter(Boolean).join(" ").trim();
  return edited||(user&&(user.displayName||user.email))||"ضيف حبوة";
}
function avatarHTML(user,cls){
  ensureState();const src=(S.profile&&S.profile.avatar)||(user&&user.photoURL)||"";
  if(src)return `<img class="${cls||"hdr-avatar"}" src="${esc(src)}" alt="">`;
  return `<span class="${cls||"hdr-avatar"} hdr-avatar-fallback" aria-hidden="true">👤</span>`;
}
function renderAuth(detail){
  const area=$("#authArea"),badge=$("#cloudBadge");
  if(!area)return;
  const user=googleUser(detail);
  const status=detail?detail.status:HabwahDB.status;
  if(badge)badge.textContent=user?"☁️ متزامن":"☁️ محلي";
  if(user){
    area.innerHTML=`<div class="hdr-account">
      <button type="button" id="accountMenuBtn" class="hdr-account-btn" aria-haspopup="menu" aria-expanded="false">
        ${avatarHTML(user)}<span class="hdr-name">${esc(profileName(user))}</span>
      </button>
      <div id="accountMenu" class="account-menu hidden" role="menu">
        <button data-nav="account" role="menuitem">حسابي</button>
        <button data-nav="history" role="menuitem">ألعابي</button>
        <button data-nav="admin" role="menuitem">لوحة التحكم</button>
        <button class="mobile-only-action" data-header-action="gift" role="menuitem">🎁 قسم الهدايا</button>
        <button class="mobile-only-action" data-header-action="buy" role="menuitem">اشتر لعبة جديدة</button>
        <button class="mobile-only-action" data-header-action="sar" role="menuitem">SAR · العملة</button>
        <button id="signOutBtn" role="menuitem"><span aria-hidden="true">⎋</span> خروج</button>
      </div></div>`;
    const btn=$("#accountMenuBtn"),menu=$("#accountMenu");
    btn.onclick=e=>{e.stopPropagation();
      const open=menu.classList.toggle("hidden")===false;
      btn.setAttribute("aria-expanded",String(open));};
    $("#signOutBtn").onclick=async()=>{
      menu.classList.add("hidden");
      try{await HabwahDB.signOut();toast("تم تسجيل الخروج — البيانات محفوظة محلياً");}
      catch(e){toast("تعذّر تسجيل الخروج");}
      renderAuth();};
  }else{
    area.innerHTML=`<div class="hdr-signin">
      <button type="button" id="signInBtn" class="hdr-signin-btn">تسجيل الدخول</button>
      <span class="hdr-signin-sep" aria-hidden="true">|</span>
      <button type="button" id="signUpBtn" class="hdr-signin-btn">إنشاء حساب جديد</button>
      <span class="hdr-sync-note">${status==="offline"?"يعمل محلياً":""}</span></div>`;
    const doSignIn=async()=>{
      const btns=$$(".hdr-signin-btn");btns.forEach(b=>b.disabled=true);
      try{await HabwahDB.signIn();toast("تم تسجيل الدخول والمزامنة مع Firebase ☁️");}
      catch(e){console.warn(e);const code=(e&&e.code)||"unknown";
        toast(`تعذّر تسجيل الدخول (${code}) — التطبيق يعمل محلياً`,7000);}
      renderAuth();};
    $("#signInBtn").onclick=doSignIn;
    $("#signUpBtn").onclick=doSignIn;
  }
}
document.addEventListener("click",e=>{
  const menu=$("#accountMenu");
  if(menu&&!menu.classList.contains("hidden")&&!e.target.closest(".hdr-account"))
    menu.classList.add("hidden");
  if(e.target.closest("#accountMenu [data-nav]")&&menu)menu.classList.add("hidden");
});
// Header pills: buy / gifts / SAR → activation flow (or create game)
function headerPills(){
  const buy=$("#buyBtn"),gift=$("#giftBtn"),sar=$("#sarBtn");
  const doBuy=()=>{ensureState();
    if(S.activation.enabled)openActivation();
    else if(gateCheck(false))startSetup();};
  const doActivation=()=>openActivation();
  if(buy)buy.onclick=doBuy;
  if(gift)gift.onclick=doActivation;
  if(sar)sar.onclick=doActivation;
  // Mobile copies live in the hamburger/avatar dropdowns (the pills
  // themselves are hidden on narrow screens); delegate so the
  // dynamically-rendered account menu works too.
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-header-action]");if(!b)return;
    const accountMenu=$("#accountMenu");if(accountMenu)accountMenu.classList.add("hidden");
    const mainMenu=$("#mainMenu");if(mainMenu)mainMenu.classList.add("hidden");
    const menuBtn=$("#menuBtn");if(menuBtn)menuBtn.setAttribute("aria-expanded","false");
    if(b.dataset.headerAction==="buy")doBuy();else doActivation();});
}
window.addEventListener("habwah-auth",e=>{
  renderAuth(e.detail);
  if(e.detail&&e.detail.state&&S){S=HabwahDB.state;ensureState();
    if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
    if(["home","admin","history","account"].includes(view))nav(view);}});

// ── حسابي (account page: name editing, avatar, phone) ───────────
function renderAccount(){
  ensureState();
  const user=googleUser(null),pr=S.profile;
  const countries=[["+966","Saudi Arabia (+966)"],["+965","Kuwait (+965)"],
    ["+971","UAE (+971)"],["+974","Qatar (+974)"],["+973","Bahrain (+973)"],
    ["+968","Oman (+968)"],["+20","Egypt (+20)"],["+962","Jordan (+962)"]];
  app.innerHTML=`<div class="account-page">
  <div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button></div>
  <section class="account-card">
    <div class="account-head">
      <h1>حسابي</h1>
      <div class="account-tabs" role="tablist">
        <button data-acct-tab="password" class="${accountTab==="password"?"active":""}" role="tab">تغيير كلمة المرور</button>
        <button data-acct-tab="profile" class="${accountTab==="profile"?"active":""}" role="tab">حساب تعريفي</button>
      </div>
    </div>
    ${user?"":`<div class="account-signin-note">
      <p>أنت غير مسجّل دخول. تقدر تعدّل اسمك محلياً، أو سجّل دخول Google عشان يتزامن حسابك سحابياً.</p>
      <button class="btn-primary" id="acctSignIn">تسجيل دخول Google</button></div>`}
    ${accountTab==="password"?`
    <div class="account-password">
      <p>تسجيل دخولك في حبوة يتم بحساب Google، فما فيه كلمة مرور خاصة بحبوة.
      لتغيير كلمة مرور حسابك ادخل إعدادات أمان Google:</p>
      <a class="btn-primary account-google-link" href="https://myaccount.google.com/security"
        target="_blank" rel="noreferrer">إعدادات أمان Google</a>
    </div>`:`
    <form id="profileForm" class="account-form">
      <div class="account-avatar-wrap">
        ${avatarHTML(user,"account-avatar")}
        <button type="button" id="avatarBtn" class="avatar-cam" aria-label="تغيير الصورة">📷</button>
        <input type="file" id="avatarFile" accept="image/*" hidden>
        <strong class="account-display-name">${esc(profileName(user))}</strong>
        ${user&&user.email?`<span class="muted" dir="ltr">${esc(user.email)}</span>`:""}
      </div>
      <div class="account-fields">
        <label>الاسم الأول<input name="firstName" value="${esc(pr.firstName||"")}" placeholder="الاسم الأول" autocomplete="given-name"></label>
        <label>الاسم الأخير<input name="lastName" value="${esc(pr.lastName||"")}" placeholder="الاسم الأخير" autocomplete="family-name"></label>
        <label>رقم الجوال<input name="phone" value="${esc(pr.phone||"")}" placeholder="5xxxxxxxx" inputmode="tel" autocomplete="tel-national"></label>
        <label>الدولة<select name="country">${countries.map(([code,label])=>
          `<option value="${code}" ${pr.country===code?"selected":""}>${label}</option>`).join("")}</select></label>
      </div>
      <div class="account-save-row">
        <button class="btn-primary" type="submit">💾 حفظ</button>
        <span class="muted">رصيد الألعاب: ${balance()??"—"} · ${S.categories.length} فئة · ${S.questions.length} سؤال</span>
      </div>
    </form>`}
  </section></div>`;
  $$("[data-acct-tab]").forEach(b=>b.onclick=()=>{accountTab=b.dataset.acctTab;renderAccount();});
  const si=$("#acctSignIn");
  if(si)si.onclick=async()=>{si.disabled=true;
    try{await HabwahDB.signIn();toast("تم تسجيل الدخول والمزامنة ☁️");}
    catch(e){toast("تعذّر تسجيل الدخول — تقدر تعدّل محلياً");}
    renderAuth();renderAccount();};
  const form=$("#profileForm");
  if(form){
    let pendingAvatar=pr.avatar||"";
    $("#avatarBtn").onclick=()=>$("#avatarFile").click();
    $("#avatarFile").onchange=e=>{
      const f=e.target.files[0];if(!f)return;
      const reader=new FileReader();
      reader.onload=()=>{const img=new Image();
        img.onload=()=>{const c=document.createElement("canvas");
          const side=Math.min(img.width,img.height),out=256;
          c.width=out;c.height=out;
          c.getContext("2d").drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,out,out);
          pendingAvatar=c.toDataURL("image/jpeg",.82);
          const av=$(".account-avatar");
          if(av&&av.tagName==="IMG")av.src=pendingAvatar;
          else renderAccountAvatarPreview(pendingAvatar);
          toast("تم اختيار الصورة — اضغط حفظ");};
        img.src=reader.result;};
      reader.readAsDataURL(f);};
    function renderAccountAvatarPreview(src){
      const wrap=$(".account-avatar-wrap");if(!wrap)return;
      const old=$(".account-avatar",wrap);
      const img=document.createElement("img");
      img.className="account-avatar";img.src=src;img.alt="";
      if(old)old.replaceWith(img);}
    form.onsubmit=async e=>{e.preventDefault();
      const f=Object.fromEntries(new FormData(form));
      S.profile={firstName:(f.firstName||"").trim(),lastName:(f.lastName||"").trim(),
        phone:(f.phone||"").trim(),country:f.country||"+966",avatar:pendingAvatar};
      await save();renderAuth();renderAccount();
      toast("تم حفظ حسابك ✓");};
  }
}

// ── Boot ─────────────────────────────────────────────────────────
(async function boot(){
  S=await HabwahDB.init();ensureState();initTheme();
  renderAuth();headerPills();
  const params=new URLSearchParams(location.search);
  if(params.get("reveal")){document.body.classList.add("game-mode");
    // Seed a home entry beneath the deep link: back → Habwah home
    try{history.replaceState({view:"home"},"",location.pathname);
      history.pushState({view:"reveal"},"",location.pathname+location.search);histDepth=1;}catch(e){}
    view="reveal";renderReveal(params);return;}
  if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
  nav("home",{replace:true});
})();
})();
