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
// Lovable merge: theme, activation codes/balance, played tracking
function ensureState(){S.activation=S.activation||{enabled:false,codes:[]};S.played=S.played||[];}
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
  openModal(`<img class="hero-logo" src="logo.png" alt=""><h2>تفعيل حبوة</h2>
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
  return !!cat&&(cat.id==="wala"||String(cat.name||"").includes("ولا كلمة"));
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
  const url=revealURL(q);
  // لا نطبع الرابط نصياً: عنوانه يحمل الاسم والصورة ويكشف السر على الشاشة المشتركة
  openModal(`<h2>📱 امسح QR من أي جوال</h2>
    <img class="qr" src="${qrImageURL(q)}" alt="QR code">
    ${WALA_INSTRUCTIONS}
    <div class="row" style="justify-content:center"><button class="btn-teal" id="copyReveal">نسخ الرابط</button>
    <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
  $("#copyReveal").onclick=async()=>{try{await navigator.clipboard.writeText(url);toast("تم نسخ رابط QR");}catch(e){toast("تعذّر النسخ");}};
}
function openModal(html){$("#modalCard").innerHTML=html;$("#modal").classList.remove("hidden");}
window.closeModal=()=>$("#modal").classList.add("hidden");
$("#modal").addEventListener("click",e=>{if(e.target.id==="modal")closeModal();});

function renderReveal(params){
  const name=params.get("name")||"",text=params.get("text")||"";
  app.innerHTML=`<section class="reveal">
    ${params.get("img")?`<img src="${esc(params.get("img"))}" alt="${esc(name||text)}">`:""}
    ${mediaHTML(params.get("video"),"video","فيديو")}${mediaHTML(params.get("audio"),"audio","صوت")}
    ${name?`<div class="name">${esc(name)}</div>`:""}
    ${text?`<p class="qtext">${esc(text)}</p>`:""}
    <p class="muted">حبوة 🤫 ولا كلمة</p></section>`;
}

// ── Navigation ───────────────────────────────────────────────────
function nav(v){view=v;stopTimer();
  ({home:renderHome,setup:renderSetup,board:renderBoard,question:renderQuestion,
    answer:renderAnswer,winner:renderWinner,admin:renderAdmin,history:renderHistory}[v]||renderHome)();
  window.scrollTo(0,0);}
document.addEventListener("click",e=>{const b=e.target.closest("[data-nav]");if(b)nav(b.dataset.nav);});
$("#tvBtn").onclick=async()=>{document.body.classList.toggle("tv");
  try{if(document.body.classList.contains("tv"))await document.documentElement.requestFullscreen();
      else if(document.fullscreenElement)await document.exitFullscreen();}catch(e){}
  toast(document.body.classList.contains("tv")?"وضع التلفزيون: عرض أفقي كبير — اضغط الزر مجدداً للخروج":"خرجت من وضع التلفزيون");};

// ── Home ─────────────────────────────────────────────────────────
function renderHome(){
  app.innerHTML=`<section class="hero">
    <img class="hero-logo" src="logo.png" alt="حبوة"><h1>حبوة</h1>
    <p>6 فئات · 36 سؤالاً · فريقان · 3 وسائل مساعدة<br>لعبة مسابقات عربية للجوال والتلفزيون</p>
    <div class="cta"><button class="btn-primary" id="newGame">▶️ إنشاء لعبة</button>
    <button class="btn-teal" data-nav="history">🎮 ألعابي</button>
    <button class="btn-ghost" data-nav="admin">🛠️ لوحة التحكم</button></div>
    ${S.activation&&S.activation.enabled?`<div class="balance-card"><span>رصيد الألعاب الجديدة</span><strong>${balance()??"—"}</strong><button id="actOpen">كود التفعيل</button></div>`:""}
    </section>
    <h2 class="section-title">الفئات</h2>
    <div class="grid cats">${S.categories.map(c=>`
      <article class="card cat-card">${c.image?`<img src="${esc(c.image)}" alt="">`:""}
      <div class="body"><strong>${esc(c.icon||"")} ${esc(c.name)}</strong><br>
      <span class="muted">${qsOf(c.id).length} سؤال</span></div></article>`).join("")}</div>
    <h2 class="section-title">وسائل المساعدة</h2>
    <div class="grid cats">${HABWAH_LIFELINES.map(l=>`
      <article class="card lifeline"><span class="icon">${l.icon}</span><strong>${l.name}</strong>
      <p class="muted">${l.desc}</p></article>`).join("")}</div>`;
  $("#newGame").onclick=()=>{if(gateCheck(false))startSetup();};
  const ao=$("#actOpen");if(ao)ao.onclick=openActivation;
}

// ── Setup ────────────────────────────────────────────────────────
function startSetup(presetCats,replay){
  setup={replay:!!replay,cats:presetCats?[...presetCats]:[],lifelines:["double","call","pit"],
    teams:[{name:"الفريق الأول",players:""},{name:"الفريق الثاني",players:""}]};
  nav("setup");
}
function renderSetup(){
  if(!setup)startSetup();
  app.innerHTML=`<h1 class="section-title">إنشاء لعبة</h1>
  <h2>1) اختر 6 فئات <span class="muted">(${setup.cats.length}/6)</span></h2>
  <input id="catSearch" type="search" placeholder="🔎 ابحث عن فئة…" style="max-width:420px;margin-bottom:1rem">
  <div class="grid cats" id="catGrid">${S.categories.map(c=>`
    <button class="card cat-card ${setup.cats.includes(c.id)?"selected":""}" data-cat="${c.id}" data-name="${esc(c.name)}">
    <span class="check">✓ مختارة</span>${c.image?`<img src="${esc(c.image)}" alt="">`:""}
    <span class="body" style="display:block"><strong>${esc(c.icon||"")} ${esc(c.name)}</strong><br>
    <span class="muted">${qsOf(c.id).length} سؤال</span></span></button>`).join("")}</div>
  <h2 class="section-title">2) الفريقان</h2>
  <div class="grid two">${setup.teams.map((t,i)=>`
    <section class="card ${i===0?"team-a":"team-b"}"><h3>${i===0?"🟢":"🔴"} فريق ${i+1}</h3>
    <label>اسم الفريق<input data-team="${i}" data-field="name" value="${esc(t.name)}"></label>
    <label style="margin-top:.7rem">اللاعبون (اسم في كل سطر)<textarea data-team="${i}" data-field="players" placeholder="لاعب 1&#10;لاعب 2">${esc(t.players)}</textarea></label></section>`).join("")}</div>
  <h2 class="section-title">3) اختر 3 وسائل مساعدة <span class="muted">(${setup.lifelines.length}/3)</span></h2>
  <div class="grid cats">${HABWAH_LIFELINES.map(l=>`
    <button class="card lifeline ${setup.lifelines.includes(l.id)?"selected":""}" data-life="${l.id}">
    <span class="icon">${l.icon}</span><strong>${l.name}</strong><p class="muted">${l.desc}</p></button>`).join("")}</div>
  <div class="cta"><button class="btn-primary" id="startBtn">🚀 ابدأ اللعبة</button></div>`;
  $$("[data-cat]").forEach(b=>b.onclick=()=>{const id=b.dataset.cat;
    if(setup.cats.includes(id))setup.cats=setup.cats.filter(x=>x!==id);
    else if(setup.cats.length<6)setup.cats.push(id);else return toast("اخترت 6 فئات بالفعل");
    renderSetup();});
  $("#catSearch").oninput=e=>{const v=e.target.value.trim();
    $$("[data-cat]").forEach(b=>b.style.display=b.dataset.name.includes(v)?"":"none");};
  $$("[data-life]").forEach(b=>b.onclick=()=>{const id=b.dataset.life;
    if(setup.lifelines.includes(id))setup.lifelines=setup.lifelines.filter(x=>x!==id);
    else if(setup.lifelines.length<3)setup.lifelines.push(id);else return toast("اختر 3 وسائل فقط");
    syncTeams();renderSetup();});
  function syncTeams(){$$("[data-team]").forEach(inp=>setup.teams[+inp.dataset.team][inp.dataset.field]=inp.value);}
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
  [200,200,400,400,600,600].forEach(points=>{
    let i=pool.findIndex(q=>q.points===points&&!cells.some(c=>c.qid===q.id));
    if(i<0)i=pool.findIndex(q=>!cells.some(c=>c.qid===q.id));
    const q=pool[i];cells.push({qid:q.id,points,used:false});});
  return cells;
}
function newGame(){
  game={id:uid("game"),date:new Date().toISOString(),cats:[...setup.cats],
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
function lifeIcons(team){return team.lifelines.map(id=>{
  const l=HABWAH_LIFELINES.find(x=>x.id===id);
  return`<span class="${team.usedLifelines.includes(id)?"off":""}" title="${l.name}">${l.icon}</span>`;}).join("");}
function scorebar(){
  if(!game)return"";
  return`<div class="scorebar">${game.teams.map((t,i)=>`
    <div class="score ${i===0?"a":"b"} ${game.turn===i?"turn":""}">
      <strong>${esc(t.name)}</strong><span class="pts">${t.score}</span>
      <button data-adj="${i}:100" aria-label="زيادة">+</button><button data-adj="${i}:-100" aria-label="نقص">−</button>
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
function sjSidePanel(t,i){
  const isTurn=game.turn===i;
  return `<aside class="sj-side ${i===0?"sj-blue":"sj-red"} ${isTurn?"turn":""}" aria-label="${esc(t.name)}">
    <div class="sj-team-name">${esc(t.name)}</div>
    <div class="sj-scorebox">
      <button data-adj="${i}:100" aria-label="زيادة نقاط ${esc(t.name)}">+</button>
      <span class="sj-pts">${t.score}</span>
      <button data-adj="${i}:-100" aria-label="نقص نقاط ${esc(t.name)}">−</button>
    </div>
    <div class="sj-lives"><span class="sj-lives-label">وسائل المساعدة</span>
      <span class="sj-life-icons">${lifeIcons(t)}</span></div>
  </aside>`;
}
function renderBoard(){
  if(!game){nav("home");return;}
  const pitTeam=game.teams[game.turn];
  const canPit=pitTeam.lifelines.includes("pit")&&!pitTeam.usedLifelines.includes("pit");
  app.innerHTML=`<div class="sj-wrap">
    ${sjSidePanel(game.teams[0],0)}
    <div class="sj-main">
      <div class="sj-toolbar">
        <span class="sj-logo"><img src="logo.png" alt="">حبوة</span>
        <span class="sj-turn-badge">دور فريق : ${esc(pitTeam.name)}
          <button id="swapTurn" title="تبديل الدور" aria-label="تبديل الدور">🔀</button></span>
        <span class="sj-controls">
          ${canPit?`<button id="pitBtn" class="${game.pitArmed?"armed":""}">🕳️ الحفرة${game.pitArmed?" مفعّلة":""}</button>`:""}
          <button id="endGame">إنهاء اللعبة ⏻</button>
          <button id="exitBoard">الخروج ⎋</button>
        </span>
      </div>
      <div class="sj-board">${game.cats.map(catId=>{const c=catById(catId);
        const cells=game.board[catId];
        const top=[0,2,4],bottom=[1,3,5];
        return `<section class="sj-col">
          ${top.map(i=>sjCell(catId,cells[i],i)).join("")}
          <div class="sj-cat">${c.image?`<img src="${esc(c.image)}" alt="">`:`<span class="sj-cat-icon">${esc(c.icon||"❓")}</span>`}
            <span class="sj-cat-name">${esc(c.name)}</span></div>
          ${bottom.map(i=>sjCell(catId,cells[i],i)).join("")}
        </section>`;}).join("")}</div>
    </div>
    ${sjSidePanel(game.teams[1],1)}
  </div>`;
  bindScorebar();
  $$("[data-cell]").forEach(b=>b.onclick=()=>{const[catId,i]=b.dataset.cell.split(":");
    current={catId,index:+i,...game.board[catId][+i]};nav("question");});
  $("#swapTurn").onclick=()=>{game.turn=1-game.turn;game.pitArmed=false;persistGame();renderBoard();};
  const pit=$("#pitBtn");if(pit)pit.onclick=()=>{game.pitArmed=!game.pitArmed;persistGame();renderBoard();};
  $("#endGame").onclick=()=>{if(confirm("إنهاء اللعبة وعرض الفائز؟"))finishGame();};
  $("#exitBoard").onclick=()=>nav("home");
}
function stopTimer(){if(timer.id)clearInterval(timer.id);timer={sec:0,id:null,running:false};}
function fmt(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}

// ── Question / answer ────────────────────────────────────────────
function renderQuestion(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);if(!q){toast("السؤال محذوف");nav("board");return;}
  const c=catById(current.catId),opp=game.teams[1-game.turn];
  const wala=isWalaQuestion(q,c);
  // ولا كلمة: لا صورة ولا اسم ولا نص سؤال على الشاشة — الباركود والتعليمات فقط
  const questionBody=wala
    ?`<img class="qr qr-inline" src="${qrImageURL(q,360)}" alt="QR code — امسح بالجوال">
      ${WALA_INSTRUCTIONS}`
    :`${qMedia(q,"q")}<p class="qtext">${esc(q.text)}</p>`;
  app.innerHTML=`<div class="row spread"><button id="backBoard">↩️ العودة للوحة</button>
    <span class="muted">${esc(c.icon||"")} ${esc(c.name)}</span>
    <button id="reportBtn">🚩 إبلاغ عن خطأ</button></div>
  <section class="card question-card" style="margin-top:1rem">
    <span class="points-badge">${current.points} نقطة${game.pitArmed?" · 🕳️ حفرة ×2":""}</span>
    <div class="timer" id="timer">00:00</div>
    <div class="row" style="justify-content:center">
      <button id="timerToggle">⏸️ إيقاف</button><button id="timerReset">↺ تصفير</button>
      ${wala?"":`<button id="qrBtn" class="btn-teal">📱 QR ولا كلمة</button>`}</div>
    ${questionBody}
    <button class="btn-primary" id="showAnswer">👀 الإجابة</button></section>
  <section class="card" style="margin-top:1rem"><strong>وسائل مساعدة ${esc(opp.name)} (المنافس):</strong>
    <span class="life-icons">${lifeIcons(opp)}</span>
    <div class="row" style="margin-top:.6rem">${opp.lifelines.filter(id=>id!=="pit").map(id=>{
      const l=HABWAH_LIFELINES.find(x=>x.id===id),used=opp.usedLifelines.includes(id);
      return`<button data-use-life="${id}" ${used?"disabled":""}>${l.icon} ${l.name}</button>`;}).join("")}</div></section>
  ${scorebar()}`;
  bindScorebar();
  timer={sec:0,running:true,id:setInterval(()=>{if(timer.running){timer.sec++;
    const el=$("#timer");if(el)el.textContent=fmt(timer.sec);}},1000)};
  $("#timerToggle").onclick=e=>{timer.running=!timer.running;e.target.textContent=timer.running?"⏸️ إيقاف":"▶️ استئناف";};
  $("#timerReset").onclick=()=>{timer.sec=0;$("#timer").textContent="00:00";};
  $("#backBoard").onclick=()=>nav("board"); // لا تستهلك الخلية ولا يتغير الدور
  $("#reportBtn").onclick=()=>toast("تم تسجيل البلاغ — عدّل السؤال من لوحة التحكم");
  const qrBtn=$("#qrBtn");if(qrBtn)qrBtn.onclick=()=>showQR(q);
  $("#showAnswer").onclick=()=>nav("answer");
  $$("[data-use-life]").forEach(b=>b.onclick=()=>{opp.usedLifelines.push(b.dataset.useLife);
    persistGame();toast("تم تفعيل وسيلة المساعدة");renderQuestion();});
}
function renderAnswer(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);
  // شاشة الإجابة هي مكان ظهور الصورة والاسم؛ في ولا كلمة الصورة السرية
  // قد تكون محفوظة كصورة سؤال، فنعرضها هنا إن لم توجد صورة إجابة
  const wala=isWalaQuestion(q,catById(current.catId));
  const answerMedia=qMedia(q,"a")||(wala?qMedia(q,"q"):"");
  app.innerHTML=`<section class="card question-card">
    <span class="points-badge">${current.points} نقطة</span>
    ${answerMedia}<p class="qtext">${esc(q.answer)}</p>
    ${q.name?`<p class="name" style="font-size:1.6rem;font-weight:900">${esc(q.name)}</p>`:""}
    <div class="row" style="justify-content:center"><button id="backQ">↩️ عودة للسؤال</button>
    <button class="btn-primary" id="whoBtn">🏆 أي فريق؟</button></div></section>`;
  $("#backQ").onclick=()=>nav("question");
  $("#whoBtn").onclick=()=>{
    app.innerHTML=`<h1 class="section-title" style="text-align:center">من أجاب صح؟</h1>
    <div class="grid two">${game.teams.map((t,i)=>`
      <button class="card ${i===0?"team-a":"team-b"}" data-winner="${i}" style="font-size:1.6rem;padding:2rem">
      ${i===0?"🟢":"🔴"} ${esc(t.name)}<br><span class="muted">${t.score} نقطة</span></button>`).join("")}</div>
    <div class="cta"><button class="btn-ghost" data-winner="-1">لا أحد</button></div>`;
    $$("[data-winner]").forEach(b=>b.onclick=()=>award(+b.dataset.winner));};
}
function award(teamIndex){
  const cell=game.board[current.catId][current.index];cell.used=true;
  if(teamIndex>=0){
    let pts=current.points*(game.pitArmed?2:1);
    game.teams[teamIndex].score+=pts;
    const t=game.teams[teamIndex];
    if(t.lifelines.includes("deduct")&&!t.usedLifelines.includes("deduct")&&teamIndex!==game.turn){
      // وسيلة الخصم تُستخدم يدوياً من اللوحة عبر +/- عند الحاجة
    }
    toast(`+${pts} لـ${t.name}`);
  }
  if(game.pitArmed){const t=game.teams[game.turn];
    if(!t.usedLifelines.includes("pit"))t.usedLifelines.push("pit");}
  game.pitArmed=false;game.turn=1-game.turn;current=null;persistGame();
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
    <div class="cta"><button class="btn-primary" id="againBtn">🔁 العب مرة ثانية</button>
    <button class="btn-ghost" data-nav="home">الخروج</button></div></section>`;
  $("#againBtn").onclick=()=>startSetup(game.cats,true);
}

// ── History ──────────────────────────────────────────────────────
function renderHistory(){
  app.innerHTML=`<h1 class="section-title">ألعابي</h1><p class="muted">تقدر تعيد أي لعبة لعبتها، بدون خصم من الرصيد</p>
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
  const tabs=[["questions","❓ الأسئلة"],["categories","🗂️ الفئات"],["bulk","📦 استيراد جماعي"],
              ["ai","🤖 توليد AI"],["codes","🎟️ أكواد التفعيل"],["cloud","☁️ السحابة والنسخ"]];
  app.innerHTML=`<h1 class="section-title">لوحة التحكم</h1>
  <div class="tabs">${tabs.map(([id,label])=>`
    <button data-tab="${id}" class="${adminTab===id?"active":""}">${label}</button>`).join("")}</div>
  <div id="adminBody"></div>`;
  $$("[data-tab]").forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin();});
  setTimeout(()=>bindUploads(),0);
  ({questions:adminQuestions,categories:adminCategories,bulk:adminBulk,ai:adminAI,codes:adminCodes,cloud:adminCloud}[adminTab])();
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
      <button data-qr-q="${q.id}">📱 QR</button><button data-del-q="${q.id}">🗑️</button></div></td></tr>`).join("")}
    </tbody></table>${list.length>300?'<p class="muted">يعرض أول 300 — استخدم البحث/التصفية</p>':""}</section>`;
  $("#adminCat").onchange=e=>{adminCat=e.target.value;adminQuestions();};
  $("#adminSearch").oninput=e=>{adminSearch=e.target.value;
    clearTimeout(e.target._h);e.target._h=setTimeout(()=>{adminQuestions();
      const el=$("#adminSearch");el.focus();el.setSelectionRange(el.value.length,el.value.length);},350);};
  $("#qReset").onclick=()=>adminQuestions();
  $("#qForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));f.points=+f.points;
    if(f.id){Object.assign(S.questions.find(q=>q.id===f.id),f);toast("تم تحديث السؤال");}
    else{f.id=uid("q");S.questions.push(f);toast("تمت إضافة السؤال");}
    await save();adminQuestions();};
  $$("[data-edit-q]").forEach(b=>b.onclick=()=>{const q=S.questions.find(x=>x.id===b.dataset.editQ);
    const form=$("#qForm");Object.entries(q).forEach(([k,v])=>{if(form.elements[k])form.elements[k].value=v??"";});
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
    ${mediaField("image","صورة الفئة","image")}</div>
    <button class="btn-primary" style="margin-top:1rem">💾 حفظ الفئة</button></form></section>
  <div class="grid cats" style="margin-top:1rem">${S.categories.map(c=>`
    <article class="card cat-card">${c.image?`<img src="${esc(c.image)}" alt="">`:""}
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
    S.questions.push({id:uid("q"),categoryId:cat.id,points:[200,400,600].includes(r.points)?r.points:200,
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
      else rows=Array.from({length:count},(_,i)=>({points:[200,400,600][i%3],
        text:`سؤال ${cat.name} رقم ${i+1} — عدّله هنا`,answer:"الإجابة هنا"}));
      $("#aiOut").value=rows.map(r=>`${cat.name}|${r.points||200}|${r.text}|${r.answer}`).join("\n");
      toast("راجع الأسئلة ثم اضغط حفظ المعتمد");
    }catch(e){toast("فشل التوليد: "+e.message);}
    $("#aiBtn").disabled=false;$("#aiBtn").textContent="✨ توليد للمراجعة";};
  $("#aiAll").onclick=async()=>{const count=+$("#aiCount").value||12;let lines=[];
    for(const cat of S.categories){let rows;
      if(window.HabwahAI)rows=await window.HabwahAI.generate({category:cat,count});
      else rows=Array.from({length:count},(_,i)=>({points:[200,400,600][i%3],
        text:`سؤال ${cat.name} رقم ${i+1} — عدّله هنا`,answer:"الإجابة هنا"}));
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

// ── Firebase auth UI ─────────────────────────────────────────────
function renderAuth(detail){
  const btn=$("#authBtn"),st=$("#authStatus"),badge=$("#cloudBadge");
  if(!btn)return;
  const user=detail?detail.user:(HabwahDB.user?{
    displayName:HabwahDB.user.displayName||"",email:HabwahDB.user.email||""}:null);
  const status=detail?detail.status:HabwahDB.status;
  if(user){btn.textContent="تسجيل الخروج";
    st.textContent="👤 "+(user.displayName||user.email||"مسجّل");
    badge.textContent="☁️ Firebase · متزامن";}
  else{btn.textContent="تسجيل دخول Google";
    st.textContent=status==="offline"?"غير متصل — يعمل محلياً":"غير مسجّل — يعمل محلياً";
    badge.textContent="☁️ Firebase · محلي مؤقتاً";}
}
$("#authBtn").onclick=async()=>{
  const btn=$("#authBtn");btn.disabled=true;
  try{
    if(HabwahDB.user){await HabwahDB.signOut();toast("تم تسجيل الخروج — البيانات محفوظة محلياً");}
    else{await HabwahDB.signIn();toast("تم تسجيل الدخول والمزامنة مع Firebase ☁️");}
  }catch(e){console.warn(e);const code=(e&&e.code)||"unknown";const msg=(e&&e.message)||String(e);
    toast(`تعذّر تسجيل الدخول (${code}): ${msg} — التطبيق يعمل محلياً`,9000);}
  btn.disabled=false;renderAuth();};
window.addEventListener("habwah-auth",e=>{
  renderAuth(e.detail);
  if(e.detail&&e.detail.state&&S){S=HabwahDB.state;
    if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
    if(["home","admin","history"].includes(view))nav(view);}});

// ── Profile / contact (Lovable) ──────────────────────────────────
const profileBtn=$("#profileBtn");
if(profileBtn)profileBtn.onclick=()=>{
  ensureState();const u=HabwahDB.user;
  openModal(`<img class="hero-logo" src="logo.png" alt=""><h2>الملف الشخصي</h2>
  <p>${u?"👤 "+esc(u.displayName||u.email||"مسجّل دخول"):"غير مسجّل — سجّل دخول Google للمزامنة السحابية"}</p>
  <p class="muted">رصيد الألعاب الجديدة: <strong>${balance()??"—"}</strong>
  ${activeCode()?"· الكود: <span dir='ltr'>"+esc(activeCode())+"</span>":""}</p>
  <p class="muted">${S.categories.length} فئة · ${S.questions.length} سؤال · ${S.history.length} لعبة سابقة</p>
  <div class="row" style="justify-content:center">
  <a class="btn-teal" style="padding:.8rem 1.4rem;border-radius:14px;text-decoration:none" href="https://wa.me/966558400522" target="_blank" rel="noreferrer">💬 تواصل معنا</a>
  <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);};

// ── Boot ─────────────────────────────────────────────────────────
(async function boot(){
  S=await HabwahDB.init();ensureState();initTheme();
  renderAuth();
  const params=new URLSearchParams(location.search);
  if(params.get("reveal")){renderReveal(params);return;}
  if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
  nav("home");
})();
})();
