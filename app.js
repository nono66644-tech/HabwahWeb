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

function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),3200);}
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
function revealURL(q){
  const p=new URLSearchParams({reveal:"1",name:q.name||"",text:q.text||"",img:q.qImage||"",video:q.qVideo||"",audio:q.qAudio||""});
  return location.href.split("#")[0].split("?")[0]+"?"+p.toString();
}
function showQR(q){
  const url=revealURL(q);
  const qr=`https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(url)}`;
  openModal(`<h2>📱 امسح QR من أي جوال</h2>
    <img class="qr" src="${qr}" alt="QR code">
    <p class="muted">يفتح صفحة تعرض صورة السؤال واسمه كبيرة. على نفس الشبكة أو من أي مكان بعد النشر سحابياً.</p>
    <p style="word-break:break-all" dir="ltr">${esc(url)}</p>
    <div class="row" style="justify-content:center"><button class="btn-teal" id="copyReveal">نسخ الرابط</button>
    <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
  $("#copyReveal").onclick=async()=>{try{await navigator.clipboard.writeText(url);toast("تم نسخ رابط QR");}catch(e){toast("انسخ الرابط يدوياً");}};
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
    <div style="font-size:3rem">🎉</div><h1>حبوة</h1>
    <p>6 فئات · 36 سؤالاً · فريقان · 3 وسائل مساعدة<br>لعبة مسابقات عربية للجوال والتلفزيون</p>
    <div class="cta"><button class="btn-primary" id="newGame">▶️ إنشاء لعبة</button>
    <button class="btn-teal" data-nav="history">🎮 ألعابي</button>
    <button class="btn-ghost" data-nav="admin">🛠️ لوحة التحكم</button></div></section>
    <h2 class="section-title">الفئات</h2>
    <div class="grid cats">${S.categories.map(c=>`
      <article class="card cat-card">${c.image?`<img src="${esc(c.image)}" alt="">`:""}
      <div class="body"><strong>${esc(c.icon||"")} ${esc(c.name)}</strong><br>
      <span class="muted">${qsOf(c.id).length} سؤال</span></div></article>`).join("")}</div>
    <h2 class="section-title">وسائل المساعدة</h2>
    <div class="grid cats">${HABWAH_LIFELINES.map(l=>`
      <article class="card lifeline"><span class="icon">${l.icon}</span><strong>${l.name}</strong>
      <p class="muted">${l.desc}</p></article>`).join("")}</div>`;
  $("#newGame").onclick=()=>startSetup();
}

// ── Setup ────────────────────────────────────────────────────────
function startSetup(presetCats){
  setup={cats:presetCats?[...presetCats]:[],lifelines:["double","call","pit"],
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
    const lacking=setup.cats.filter(id=>qsOf(id).length<6);
    if(lacking.length)return toast("فئات تحتاج 6 أسئلة على الأقل: "+lacking.map(id=>catById(id).name).join("، "));
    newGame();};
}
function pickQuestions(catId){
  const pool=[...qsOf(catId)];const cells=[];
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
function renderBoard(){
  if(!game){nav("home");return;}
  const pitTeam=game.teams[game.turn];
  const canPit=pitTeam.lifelines.includes("pit")&&!pitTeam.usedLifelines.includes("pit");
  app.innerHTML=`<div class="row spread"><h1 class="section-title" style="margin:0">لوحة الأسئلة</h1>
    <div class="row"><button id="swapTurn">🔀 تبديل الدور</button>
    ${canPit?`<button id="pitBtn" class="${game.pitArmed?"btn-primary":""}">🕳️ الحفرة ${game.pitArmed?"مفعّلة":""}</button>`:""}
    <button id="endGame">🏁 إنهاء اللعبة</button></div></div>
    <p class="muted">دور <strong>${esc(pitTeam.name)}</strong> — اختر فئة وقيمة. الحفرة تُفعّل من اللوحة قبل فتح السؤال.</p>
    <div class="board">${game.cats.map(catId=>{const c=catById(catId);return`
      <section class="board-cat"><div class="head">${c.image?`<img src="${esc(c.image)}" alt="">`:""}
      <h3>${esc(c.icon||"")} ${esc(c.name)}</h3></div>
      <div class="cells">${game.board[catId].map((cell,i)=>`
        <button class="cell ${cell.used?"used":""}" data-cell="${catId}:${i}" ${cell.used?"disabled":""}>${cell.points}</button>`).join("")}
      </div></section>`;}).join("")}</div>${scorebar()}`;
  bindScorebar();
  $$("[data-cell]").forEach(b=>b.onclick=()=>{const[catId,i]=b.dataset.cell.split(":");
    current={catId,index:+i,...game.board[catId][+i]};nav("question");});
  $("#swapTurn").onclick=()=>{game.turn=1-game.turn;game.pitArmed=false;persistGame();renderBoard();};
  const pit=$("#pitBtn");if(pit)pit.onclick=()=>{game.pitArmed=!game.pitArmed;persistGame();renderBoard();};
  $("#endGame").onclick=()=>finishGame();
}
function stopTimer(){if(timer.id)clearInterval(timer.id);timer={sec:0,id:null,running:false};}
function fmt(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}

// ── Question / answer ────────────────────────────────────────────
function renderQuestion(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);if(!q){toast("السؤال محذوف");nav("board");return;}
  const c=catById(current.catId),opp=game.teams[1-game.turn];
  app.innerHTML=`<div class="row spread"><button id="backBoard">↩️ العودة للوحة</button>
    <span class="muted">${esc(c.icon||"")} ${esc(c.name)}</span>
    <button id="reportBtn">🚩 إبلاغ عن خطأ</button></div>
  <section class="card question-card" style="margin-top:1rem">
    <span class="points-badge">${current.points} نقطة${game.pitArmed?" · 🕳️ حفرة ×2":""}</span>
    <div class="timer" id="timer">00:00</div>
    <div class="row" style="justify-content:center">
      <button id="timerToggle">⏸️ إيقاف</button><button id="timerReset">↺ تصفير</button>
      <button id="qrBtn" class="btn-teal">📱 QR ولا كلمة</button></div>
    ${qMedia(q,"q")}<p class="qtext">${esc(q.text)}</p>
    ${q.name?`<p class="muted">الاسم يظهر في صفحة QR عند المسح</p>`:""}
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
  $("#qrBtn").onclick=()=>showQR(q);
  $("#showAnswer").onclick=()=>nav("answer");
  $$("[data-use-life]").forEach(b=>b.onclick=()=>{opp.usedLifelines.push(b.dataset.useLife);
    persistGame();toast("تم تفعيل وسيلة المساعدة");renderQuestion();});
}
function renderAnswer(){
  if(!game||!current){nav("board");return;}
  const q=S.questions.find(x=>x.id===current.qid);
  app.innerHTML=`<section class="card question-card">
    <span class="points-badge">${current.points} نقطة</span>
    ${qMedia(q,"a")}<p class="qtext">${esc(q.answer)}</p>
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
  $("#againBtn").onclick=()=>startSetup(game.cats);
}

// ── History ──────────────────────────────────────────────────────
function renderHistory(){
  app.innerHTML=`<h1 class="section-title">ألعابي</h1>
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
    startSetup(h.cats.filter(id=>catById(id)));});
}

// ── Admin ────────────────────────────────────────────────────────
function renderAdmin(){
  const tabs=[["questions","❓ الأسئلة"],["categories","🗂️ الفئات"],["bulk","📦 استيراد جماعي"],
              ["ai","🤖 توليد AI"],["cloud","☁️ السحابة والنسخ"]];
  app.innerHTML=`<h1 class="section-title">لوحة التحكم</h1>
  <div class="tabs">${tabs.map(([id,label])=>`
    <button data-tab="${id}" class="${adminTab===id?"active":""}">${label}</button>`).join("")}</div>
  <div id="adminBody"></div>`;
  $$("[data-tab]").forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin();});
  ({questions:adminQuestions,categories:adminCategories,bulk:adminBulk,ai:adminAI,cloud:adminCloud}[adminTab])();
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
      <label>صورة السؤال (رابط)<input name="qImage" dir="ltr" placeholder="https://…"></label>
      <label>فيديو السؤال (رابط)<input name="qVideo" dir="ltr" placeholder="https://…mp4"></label>
      <label>صوت السؤال (رابط)<input name="qAudio" dir="ltr" placeholder="https://…mp3"></label>
      <label>صورة الإجابة (رابط)<input name="aImage" dir="ltr" placeholder="https://…"></label>
      <label>فيديو الإجابة (رابط)<input name="aVideo" dir="ltr" placeholder="https://…mp4"></label>
      <label>صوت الإجابة (رابط)<input name="aAudio" dir="ltr" placeholder="https://…mp3"></label>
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
    <label>صورة الفئة (رابط)<input name="image" dir="ltr" placeholder="https://…"></label></div>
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
  return raw.split("\n").map(line=>{const p=line.split("|").map(s=>s.trim());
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
  <p class="muted">الصق JSON أو أسطراً بصيغة: <code>فئة|نقاط|سؤال|إجابة|رابط صورة|اسم QR</code>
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
  <button class="btn-teal" id="aiSave" style="margin-top:.8rem">💾 حفظ المعتمد</button></section>`;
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
  $("#aiSave").onclick=async()=>{const rows=parseBulk($("#aiOut").value,$("#aiCat").value);
    const{added,skipped}=await importRows(rows);toast(`حُفظ ${added} سؤالاً (${skipped} مكرر)`);};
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
  }catch(e){console.warn(e);toast("تعذّر تسجيل الدخول — التطبيق يعمل محلياً");}
  btn.disabled=false;renderAuth();};
window.addEventListener("habwah-auth",e=>{
  renderAuth(e.detail);
  if(e.detail&&e.detail.state&&S){S=HabwahDB.state;
    if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
    if(["home","admin","history"].includes(view))nav(view);}});

// ── Boot ─────────────────────────────────────────────────────────
(async function boot(){
  S=await HabwahDB.init();
  renderAuth();
  const params=new URLSearchParams(location.search);
  if(params.get("reveal")){renderReveal(params);return;}
  if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
  nav("home");
})();
})();
