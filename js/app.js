// Habwah web — SPA game logic. Data via HabwahDB (js/cloud.js).
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=(s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Only http(s) and raster/media data URLs may render as src (blocks
// javascript:/data:text/html/data:image/svg+xml script carriers).
const safeURL=(u)=>{const v=String(u||"").trim();
  // Relative assets/ paths are the Android bundle's localised image
  // URLs (sync-www.py); without this they rendered as broken images.
  return !v.includes("..")&&/^(https?:\/\/|assets\/[a-z0-9._\-\/]+$|data:image\/(png|jpe?g|webp|gif);|data:video\/(mp4|webm);|data:audio\/[a-z0-9.+-]+;)/i.test(v)?v:"";};
// Old ولا كلمة/وضح شوي seed images are inline SVG data URLs (emoji +
// name). safeURL rightly blocks SVG src, so render those as a styled
// card from the extracted text instead — never as raw markup.
const secretCardParts=(u)=>{const v=String(u||"").trim();
  if(!/^data:image\/svg\+xml/i.test(v))return null;
  try{const svg=decodeURIComponent(v.slice(v.indexOf(",")+1));
    const texts=[...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m=>m[1].trim()).filter(Boolean);
    return texts.length?{emoji:texts[0],name:texts[1]||""}:null;}catch(e){return null;}};
const secretCardHTML=(u,cls)=>{const p=secretCardParts(u);if(!p)return "";
  return `<div class="media secret-card ${cls||""}" role="img" aria-label="${esc(p.name)}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;min-height:220px;border-radius:24px;background:linear-gradient(135deg,#2b1d6e,#0a7a5c);color:#fff;padding:1.2rem"><span style="font-size:7rem;line-height:1">${esc(p.emoji)}</span>${p.name?`<span style="font-size:2.2rem;font-weight:900">${esc(p.name)}</span>`:""}</div>`;};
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
 general:["#f5600b","#b42509"],history:["#921d0e","#450803"],geo:["#0284c7","#0c4a6e"],
 screen:["#be123c","#500724"],science:["#0d9488","#134e4a"],food:["#ea1d0c","#7c1213"],
 letters:["#2563eb","#172554"],blur:["#64748b","#1e293b"],order:["#db2777","#500724"],
 nodots:["#65a30d","#365314"],wordtypes:["#0891b2","#164e63"],lista:["#d93f06","#450803"],
 "wala-football":["#0a7a3d","#2b1d6e"],restaurants:["#e63329","#7c1213"],prophets:["#0d9488","#134e4a"]};
function catArt(c,cls,light){
  if(c&&c.image)return `<img class="${cls||""}" src="${esc(safeURL(c.image))}" alt="">`;
  if(light)return `<span class="cat-art cat-art-light ${cls||""}" aria-hidden="true"><i>${esc(c?c.icon||"❓":"❓")}</i></span>`;
  const pal=(c&&CAT_ART[c.id])||["#4b2bb3","#24165c"];
  return `<span class="cat-art ${cls||""}" style="background:radial-gradient(circle at 78% 18%,#ffffff3d,transparent 42%),linear-gradient(145deg,${pal[0]},${pal[1]})" aria-hidden="true"><i>${esc(c?c.icon||"❓":"❓")}</i></span>`;
}
// Fullscreen toggle (game + setup). In the Android app this drives
// native immersive mode (status + navigation bars hidden); on the web
// it uses the Fullscreen API.
let immersiveOn=false;
function setImmersive(on){
  immersiveOn=!!on;
  try{
    if(window.HabwahAndroid&&window.HabwahAndroid.setImmersive)
      window.HabwahAndroid.setImmersive(immersiveOn);
  }catch(e){}
  syncFsButtons();
}
function fsBtn(compact){return compact
  ?`<button type="button" class="fs-btn fs-compact" data-fs data-fs-compact="1" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button>`
  :`<button type="button" class="fs-btn" data-fs aria-label="ملء الشاشة">⛶ ملء الشاشة</button>`;}
async function toggleFullscreen(){
  if(window.HabwahAndroid&&window.HabwahAndroid.setImmersive){
    setImmersive(!immersiveOn);return;
  }
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch(e){toast("المتصفح منع ملء الشاشة — جرّب تدوير الجوال أو زر المتصفح");}
  syncFsButtons();
}
function syncFsButtons(){
  const on=immersiveOn||!!document.fullscreenElement;
  $$("[data-fs]").forEach(b=>{const compact=b.dataset.fsCompact;
    b.textContent=compact?"⛶":(on?"⛶ خروج من ملء الشاشة":"⛶ ملء الشاشة");
    b.setAttribute("aria-label",on?"خروج من ملء الشاشة":"ملء الشاشة");
    if(compact)b.title=on?"خروج من ملء الشاشة":"ملء الشاشة";});
}
document.addEventListener("fullscreenchange",syncFsButtons);
document.addEventListener("click",e=>{
  if(e.target.closest("[data-fs]"))toggleFullscreen();});
const TERMS_VERSION="2026-12-21";
function currentUser(){return (HabwahDB.userInfo)||null;}
function isOwner(){return !!(HabwahDB.isOwner);}
function guestTrialUsed(){try{return localStorage.getItem("habwah_guest_trial_used")==="1";}catch(e){return false;}}
function trialLeft(){
  if(!S)return 0;
  if(isOwner())return Infinity;
  ensureTrial();
  if(!currentUser()&&guestTrialUsed())return 0;
  return Math.max(0,Number(S.trialGamesLeft)||0);
}
function ensureTrial(){
  if(!S||isOwner())return; // owner state untouched by trial bookkeeping
  if(!S.trial||typeof S.trial!=="object")S.trial={used:false,gamesLeft:1};
  if(S.trial.gamesLeft===undefined)S.trial.gamesLeft=S.trial.used?0:1;
  // Top-level entitlement fields are authoritative (Firestore rules
  // diff/validate them); nested copies stay in sync for old clients.
  if(typeof S.trialGamesLeft!=="number")
    S.trialGamesLeft=Math.min(1,Math.max(0,Number(S.trial.gamesLeft)||0));
  if(typeof S.creditGames!=="number")
    S.creditGames=Math.max(0,Number(S.credit&&S.credit.games)||0);
  if(!Array.isArray(S.redeemedCodes))S.redeemedCodes=[];
  if(!currentUser()&&guestTrialUsed())S.trialGamesLeft=0;
  S.trial.gamesLeft=S.trialGamesLeft;S.trial.used=S.trialGamesLeft<=0;
  S.credit=S.credit||{games:0};S.credit.games=S.creditGames;
}
function trialNoticeHTML(){
  if(isOwner())return "";
  if(HabwahDB.bootPending&&HabwahDB.provisionalUser)return "";
  const left=trialLeft(),bal=balance();
  if(left>0)return `<div class="trial-badge" role="status">🎁 لعبتك التجريبية المجانية متاحة — أسئلة اللعبة التجريبية ثابتة وتتكرر</div>`;
  if(bal&&bal>0)return `<div class="trial-badge credit" role="status">رصيد الألعاب: ${bal}</div>`;
  return `<div class="trial-badge used" role="status">انتهت اللعبة التجريبية المجانية — فعّل كود لعب للاستمرار</div>`;
}
function ensureState(){if(!S)return;S.activation=S.activation||{enabled:false,codes:[]};S.played=S.played||[];S.playedPrints=S.playedPrints||[];
  // Keep lists inside Firestore-rules caps so saves never start failing.
  if(Array.isArray(S.history)&&S.history.length>100)S.history=S.history.slice(0,100);
  if(Array.isArray(S.played)&&S.played.length>4000)S.played=S.played.slice(-4000);
  if(Array.isArray(S.reports)&&S.reports.length>100)S.reports=S.reports.slice(0,100);
  // Local activation codes are owner-legacy only. A non-owner/guest
  // injecting codes into own state/localStorage/import must gain nothing.
  if(!isOwner()){S.activation.codes=[];S.activation.enabled=false;}
  S.profile=S.profile||{firstName:"",lastName:"",phone:"",country:"+966",avatar:""};
  if(!isOwner())S.credit=S.credit||{games:0};
  ensureTrial();
  S.reports=S.reports||[];
  const frozenContent=!!currentUser()&&!isOwner();
  if(frozenContent)return;
  // Public overlay active: owner-published content is authoritative
  // for guests too — never resurrect deleted seed categories or
  // migrate placeholder text over the owner's published questions.
  if(!isOwner()&&HabwahDB.publicContent)return;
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
function codeRec(){if(!isOwner())return null;ensureState();
  return S.activation.codes.find(c=>c.code===activeCode());}
function creditGames(){if(!S)return 0;ensureState();return Math.max(0,Number(S.creditGames)||0);}
function balance(){const r=codeRec();const local=r?r.remaining:0;
  const total=creditGames()+local;return total>0?total:(r?0:null);}
function gateCheck(){
  ensureState();
  if(HabwahDB.bootPending&&HabwahDB.provisionalUser){
    toast("جارٍ تسجيل دخولك… لحظة وابدأ اللعب");return false;}
  // Every NEW game start goes through this gate — including
  // «العب مرة ثانية» and history replay. Replaying an old board
  // is still a new game and must consume trial/credit/code.
  // (Resuming an unfinished currentGame is different: that game
  // was already paid for when it started.)
  // habwah.pages.dev requires sign-in before playing (user decision 2026-12-21);
  // the Vercel link keeps guest trial play.
  if(!currentUser()&&/(^|\.)pages\.dev$/i.test(location.hostname)){
    openAuth("signup","سجّل دخولك أو أنشئ حسابك عشان تبدأ اللعب، ولعبتك التجريبية المجانية بانتظارك.");
    return false;
  }
  if(isOwner())return true;
  const u=currentUser();
  if(trialLeft()>0&&u&&(u.providerIds||[]).includes("password")&&!u.emailVerified){
    openModal(`<h2>📧 أكّد بريدك أولاً</h2>
    <p class="muted">عشان تبدأ لعبتك التجريبية المجانية، أكّد بريدك الإلكتروني من رسالة التحقق اللي أرسلناها إلى
    <strong dir="ltr">${esc(u.email||"")}</strong>. إذا ما وصلتك، أعد إرسالها:</p>
    <div class="row" style="justify-content:center">
    <button class="btn-primary" id="gateResend">إعادة إرسال رسالة التحقق</button>
    <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
    $("#gateResend").onclick=async e=>{e.target.disabled=true;
      try{await HabwahDB.resendVerification();toast("أرسلنا رسالة تحقق جديدة إلى بريدك 📧");}
      catch(err){toast(authErrorArabic(err));e.target.disabled=false;}};
    return false;
  }
  if(trialLeft()>0)return true;
  if(balance()>0)return true;
  if(!currentUser()){
    openAuth("signup","انتهت لعبتك التجريبية المجانية. أنشئ حسابك عشان تكمل، أو فعّل كود لعب.");
    return false;
  }
  openActivation("انتهت لعبتك التجريبية المجانية. فعّل كود لعب أو اهدي نفسك كود من قسم الهدايا عشان تكمل اللعب.");
  return false;
}
function consumeGameCredit(){
  if(isOwner())return "owner";
  if(trialLeft()>0){
    S.trialGamesLeft=Math.max(0,(Number(S.trialGamesLeft)||0)-1);
    S.trial.gamesLeft=S.trialGamesLeft;S.trial.used=S.trialGamesLeft<=0;
    if(!currentUser()){try{localStorage.setItem("habwah_guest_trial_used","1");}catch(e){}}
    return "trial";
  }
  if(creditGames()>0){S.creditGames--;S.credit.games=S.creditGames;return "credit";}
  const r=codeRec();
  if(r&&r.remaining>0){r.remaining--;return "code";}
  return "none";
}
const HABWAH_PACKAGES=[
  {id:"one",name:"لعبة واحدة",games:1,price:9},
  {id:"five",name:"5 ألعاب",games:5,price:35},
  {id:"ten",name:"10 ألعاب",games:10,price:59}];
const HABWAH_WHATSAPP="966558400522";
function packageWhatsAppURL(pkg,gift){
  const user=currentUser();
  const clean=v=>String(v||"").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,80);
  const who=user?("\nالاسم: "+clean(profileName(user))+"\nالبريد: "+clean(user.email||"—")):"";
  const msg=(gift?"السلام عليكم، أبغى أهدي باقة حبوة: ":"السلام عليكم، أبغى أشتري باقة حبوة: ")
    +pkg.name+" بـ"+pkg.price+" ر.س"+who
    +"\nأرسلوا لي تفاصيل الدفع وكود التفعيل، شكراً.";
  return "https://wa.me/"+HABWAH_WHATSAPP+"?text="+encodeURIComponent(msg);
}
function openPackages(gift){
  ensureState();
  openModal(`<img class="hero-logo" src="assets/logo-orange.png" alt="حبوة">
  <h2>${gift?"🎁 قسم الهدايا":"اشتر لعبة جديدة"}</h2>
  ${trialNoticeHTML()}
  <p class="muted">${gift?"اختر باقة واهدها لمن تحب، ويستلم كود تفعيل يلعب فيه.":"اختر باقتك، والدفع يدوي عبر واتساب ويوصلك كود التفعيل."}
  الأسعار بالريال السعودي.</p>
  <div class="packages-grid">${HABWAH_PACKAGES.map(pkg=>`
    <article class="package-card">
      <strong>${esc(pkg.name)}</strong>
      <span class="package-price">${pkg.price} ر.س</span>
      <span class="muted">${pkg.games} ${pkg.games===1?"لعبة":"ألعاب"} كاملة</span>
      <a class="btn-primary package-buy" href="${packageWhatsAppURL(pkg,gift)}"
        target="_blank" rel="noreferrer">${gift?"إهداء عبر واتساب":"شراء عبر واتساب"}</a>
    </article>`).join("")}</div>
  <div class="row" style="justify-content:center;margin-top:1rem">
    <button class="btn-teal" id="pkgRedeem">عندي كود تفعيل</button>
    <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>
  <p class="muted"><button type="button" class="link-btn" data-nav="terms">الشروط والأحكام</button></p>`);
  $("#pkgRedeem").onclick=()=>openActivation();
}
function openActivation(msg){
  openModal(`<img class="hero-logo" src="assets/logo-orange.png" alt="حبوة"><h2>تفعيل حبوة</h2>
  <p class="muted">${esc(msg||"أدخل كود التفعيل لبدء لعبة جديدة. إعادة لعبة سابقة تستهلك لعبة من رصيدك مثل أي لعبة جديدة.")}</p>
  <input id="actCode" placeholder="HABWA-…" style="text-align:center" autocomplete="off">
  <div class="row" style="justify-content:center;margin-top:1rem">
  <button class="btn-primary" id="actBtn">تفعيل</button>
  <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>
  <p><button type="button" class="link-btn" id="actPackages">اشتر باقة عبر واتساب</button>
  · <a href="https://wa.me/${HABWAH_WHATSAPP}" target="_blank" rel="noreferrer" style="color:var(--teal)">تواصل مع الإدارة</a></p>`);
  $("#actPackages").onclick=()=>openPackages(false);
  $("#actBtn").onclick=async()=>{
    const code=$("#actCode").value.trim();
    if(!code)return toast("أدخل كود التفعيل");
    const btn=$("#actBtn");btn.disabled=true;btn.textContent="جارٍ التحقق…";
    const done=async(text)=>{await save();closeModal();toast(text);renderAuth();renderHome();};
    // 1) Shared owner-issued code (signed-in users)
    if(currentUser()){
      try{
        const res=await HabwahDB.redeemSharedCode(code);
        ensureState();
        if(typeof res.creditGames==="number"){S.creditGames=res.creditGames;}
        else S.creditGames=(Number(S.creditGames)||0)+res.games;
        if(Array.isArray(res.redeemedCodes))S.redeemedCodes=res.redeemedCodes;
        else if(!S.redeemedCodes.includes(res.code))S.redeemedCodes.push(res.code);
        S.credit.games=S.creditGames;
        return done("تم التفعيل بنجاح! أُضيف "+res.games+" لعبة لرصيدك");
      }catch(e){
        if(e&&e.code==="code-used"){btn.disabled=false;btn.textContent="تفعيل";
          return toast("هذا الكود مستخدم من قبل");}
        if(e&&e.code==="code-disabled"){btn.disabled=false;btn.textContent="تفعيل";
          return toast("هذا الكود موقوف — تواصل مع الإدارة");}
        // code-not-found / permission-denied → try local codes below
        if(e&&e.code==="permission-denied")console.warn("Shared codes rules not published yet");
      }
    }
    // 2) Local code: owner legacy only (non-owner local codes are a
    // self-minting loophole and are stripped in ensureState).
    const r=isOwner()?S.activation.codes.find(c=>c.code===code):null;
    btn.disabled=false;btn.textContent="تفعيل";
    if(!r)return toast(currentUser()
      ?"كود التفعيل غير صحيح"
      :"كود التفعيل غير صحيح — سجّل دخولك أولاً عشان يرتبط الكود بحسابك");
    if(r.remaining<=0)return toast("انتهت استخدامات هذا الكود");
    try{localStorage.setItem("habwa-active-code",code);}catch(e){}
    return done("تم التفعيل بنجاح! رصيدك: "+r.remaining+" لعبة");
  };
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
  return`<label>${label}<span class="upload-row"><input name="${name}" dir="ltr" placeholder="${kind==="video"?"رابط يوتيوب أو MP4 — أو ارفع من الجهاز":"رابط أو ارفع من الجهاز"}">
  <button type="button" class="upload-btn" data-upload="${name}" data-kind="${kind}">⬆️ رفع</button></span>${kind==="video"?`<span class="muted">يقبل رابط يوتيوب (watch / youtu.be / shorts) كمقطع قصير بوقت البدء والنهاية، مثال: <span dir="ltr">watch?v=ID&amp;t=120&amp;end=125</span> (5 ثوانٍ)، أو رابط MP4/WebM مباشر</span>`:""}</label>`;
}
function bindUploads(root){
  $$("[data-upload]",root||document).forEach(btn=>btn.onclick=()=>{
    const input=document.createElement("input");input.type="file";
    input.accept=btn.dataset.kind==="image"?"image/*":btn.dataset.kind==="video"?"video/*":"audio/*";
    input.onchange=()=>{const f=input.files[0];if(!f)return;
      if(btn.dataset.kind==="image"&&(!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)||f.size>8000000))
        return toast("اختر صورة PNG/JPG/WebP بحجم أقل من 8MB");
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
let _saveFailToastAt=0;
async function save(){
  try{
    // Admin edits may mutate question fields in place; flag so
    // owner background sync re-hashes and publishes to everyone.
    if(view==="admin"&&HabwahDB.adapter)HabwahDB.adapter._adminDirty=true;
    const ok=await HabwahDB.save();
    if(ok===false&&currentUser()&&Date.now()-_saveFailToastAt>15000){
      _saveFailToastAt=Date.now();
      toast("⚠️ تعذّرت المزامنة السحابية — تأكد من الإنترنت، ولن تبدأ لعبة جديدة حتى تنجح المزامنة",5000);}
    return ok!==false;
  }catch(e){toast(e.message);return false;}
}
const catById=(id)=>S.categories.find(c=>c.id===id);
const qsOf=(catId)=>S.questions.filter(q=>q.categoryId===catId);
// YouTube page URLs (watch / youtu.be / shorts / embed) can't play in
// a <video> tag — convert to a privacy-enhanced embed iframe. The
// iframe src is CONSTRUCTED here from a validated 11-char video id
// only, so no arbitrary iframe/URL injection is possible.
function youtubeClip(url){
  const v=safeURL(url);if(!v)return null;
  let u;try{u=new URL(v);}catch(e){return null;}
  const host=u.hostname.toLowerCase().replace(/^(www\.|m\.)/,"");
  let id="";
  if(host==="youtu.be")id=u.pathname.split("/").filter(Boolean)[0]||"";
  else if(host==="youtube.com"||host==="youtube-nocookie.com"){
    if(u.pathname==="/watch")id=u.searchParams.get("v")||"";
    else{const m=u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);if(m)id=m[1];}
  }else return null;
  if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
  // Timestamps: t=90 / t=90s / t=1m30s / t=1h2m3s / start=90.
  // Short clips: end=125 / e=2m5s, or a t=120-125 / t=2m-2m5s range.
  const parseTime=(value)=>{
    const m=String(value||"").trim().match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    if(!m||(!m[1]&&!m[2]&&!m[3]))return 0;
    const seconds=(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0);
    return seconds<=86400?seconds:0;
  };
  let start=0,end=0;
  const t=u.searchParams.get("t")||"";
  if(t.includes("-")){
    const [rangeStart,rangeEnd]=t.split("-",2);
    start=parseTime(rangeStart);end=parseTime(rangeEnd);
  }else start=parseTime(t||u.searchParams.get("start")||"");
  const explicitEnd=u.searchParams.get("end")||u.searchParams.get("e")||"";
  if(explicitEnd)end=parseTime(explicitEnd);
  if(!(end>start))end=0;
  const params=new URLSearchParams({autoplay:"0",rel:"0",controls:"0",
    modestbranding:"1",playsinline:"1",disablekb:"1",fs:"0",iv_load_policy:"3"});
  if(start>0||end)params.set("start",String(start));
  if(end)params.set("end",String(end));
  return{id,start,end,
    embed:`https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`};
}
function youtubeEmbedURL(url){const c=youtubeClip(url);return c?c.embed:"";}
// True short-clip player: a YouTube URL with an end time must LOOK
// like a 5-second clip, not a full video. Show a thumbnail + play
// button; on tap play with controls=0 (no timeline/title to click
// through to YouTube), then swap back to a replay thumbnail so the
// viewer can never scrub into the full video.
function ytClipThumbHTML(id,start,end,label,replay,thumb){
  const text=replay?"↻ إعادة المقطع":"▶ شاهد المقطع";
  // Never show YouTube's own thumbnail: it often reveals the answer
  // (face/scene) before play. Only the question's safe image may be
  // used, and never a ytimg thumbnail of this same video.
  const safe=safeURL(thumb||"");
  const img=(safe&&!safe.includes("i.ytimg.com/vi/"+id+"/"))
    ?`<img src="${esc(safe)}" alt="" loading="lazy" onerror="this.remove()">`:"";
  return`<button type="button" class="yt-clip-btn" aria-label="${esc(text)}">
    ${img}<span class="yt-clip-play">${esc(text)}</span></button>`;
}
// من سجل الهدف question clip: YouTube is muted (commentary would name
// the scorer) and a synthesized crowd ambience loops instead. The
// answer clip has no goal flag, so it plays in colour with its sound.
let _crowdAudio=null;
function startCrowd(){
  try{
    if(!_crowdAudio){_crowdAudio=new Audio("assets/crowd-cheer.mp3");
      _crowdAudio.loop=true;_crowdAudio.preload="auto";_crowdAudio.volume=.55;}
    _crowdAudio.currentTime=0;
    const played=_crowdAudio.play();
    if(played&&played.catch)played.catch(()=>{});
  }catch(e){}
}
function stopCrowd(){
  if(_crowdAudio)try{_crowdAudio.pause();_crowdAudio.currentTime=0;}catch(e){}
}
function ytClipFullBtnHTML(){
  return`<button type="button" class="yt-clip-full" aria-label="تكبير الفيديو">⛶</button>`;
}
// ── Short-clip player with hidden preload ────────────────────────
// The iframe is created (cued at start, muted for goal clips) as
// soon as the question renders, hidden behind the opaque play
// button. On tap we seekTo(start)+playVideo() and reveal the frame
// ONLY when YouTube reports PLAYING — so the white loading screen,
// the big pause overlay and the title/channel chrome are never
// seen, and buffering can no longer eat the clip (the goal always
// arrives). Stop/end pause+seek back and reuse the same player,
// so replay is instant too.
function ytApi(){
  if(window.YT&&YT.Player)return Promise.resolve();
  if(!window._habwahYTApi){
    window._habwahYTApi=new Promise(resolve=>{
      const prev=window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady=()=>{if(prev)prev();resolve();};
      const s=document.createElement("script");
      s.src="https://www.youtube.com/iframe_api";
      s.onerror=()=>resolve();document.head.appendChild(s);});
  }
  return window._habwahYTApi;
}
function clipBtnText(box,text){
  const el=box.querySelector(".yt-clip-play");if(el)el.textContent=text;
}
function finishClip(box,replay){
  box._wantPlay=false;box._stopping=true;
  clearTimeout(box._ytTimer);clearInterval(box._crowdWatch);
  stopCrowd();
  box.classList.remove("playing");
  clipBtnText(box,replay?"↻ إعادة المقطع":"▶ شاهد المقطع");
  try{const p=box._ytPlayer;
    if(p&&p.pauseVideo){p.pauseVideo();p.seekTo(+box.dataset.start,true);}
  }catch(e){}
  setTimeout(()=>{box._stopping=false;},600);
}
function preloadClip(box){
  if(!box||box._ytPreload||!box.dataset.id)return;
  box._ytPreload=true;
  const{id,start,end,label,goal}=box.dataset;
  const params=new URLSearchParams({autoplay:"0",start,end,
    controls:"0",rel:"0",modestbranding:"1",playsinline:"1",
    disablekb:"1",fs:"0",iv_load_policy:"3",enablejsapi:"1"});
  if(location.origin&&location.origin!=="null")params.set("origin",location.origin);
  if(goal)params.set("mute","1");
  const frame=document.createElement("iframe");
  frame.className="yt-clip-frame";
  frame.id="ytclip-"+Math.random().toString(36).slice(2,10);
  frame.src=`https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
  frame.title=label||"مقطع فيديو";
  frame.setAttribute("allow","accelerometer; autoplay; encrypted-media; picture-in-picture");
  frame.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
  const shield=document.createElement("span");
  shield.className="yt-clip-shield";shield.setAttribute("aria-hidden","true");
  const stop=document.createElement("button");
  stop.type="button";stop.className="yt-clip-stop";
  stop.setAttribute("aria-label","إيقاف المقطع");stop.textContent="⏹ إيقاف";
  box.prepend(frame);box.append(shield,stop);
  ytApi().then(()=>{try{
    if(!window.YT||!YT.Player||!box.isConnected)return;
    box._ytPlayer=new YT.Player(frame.id,{events:{
      onReady:e=>{box._ytReady=true;
        try{if(goal)e.target.mute();e.target.seekTo(+start,true);e.target.pauseVideo();}catch(err){}
        if(box._wantPlay)startClip(box);},
      onStateChange:e=>{
        if(e.data===1){ // PLAYING: only now reveal
          box.classList.add("playing");
          clearTimeout(box._ytLoadTimer);
          clearTimeout(box._ytTimer);
          box._ytTimer=setTimeout(()=>finishClip(box,true),
            ((+end)-(+start)+12)*1000);
          if(goal){startCrowd();
            clearInterval(box._crowdWatch);
            box._crowdWatch=setInterval(()=>{
              if(!box.isConnected){clearInterval(box._crowdWatch);stopCrowd();}
            },500);}
        }else if(e.data===0){finishClip(box,true);} // ENDED
        else if(e.data===2&&box._wantPlay&&!box._stopping){
          // Unexpected pause (buffering/autoplay policy): resume so
          // the pause overlay never sits on screen.
          setTimeout(()=>{try{
            if(box._wantPlay&&box.isConnected)box._ytPlayer.playVideo();
          }catch(err){}},350);
        }
      }}});
  }catch(err){}});
}
function startClip(box){
  box._wantPlay=true;box._stopping=false;
  if(box._ytReady&&box._ytPlayer){
    try{
      if(box.dataset.goal)box._ytPlayer.mute();
      else if(box._ytPlayer.unMute)box._ytPlayer.unMute();
      box._ytPlayer.seekTo(+box.dataset.start,true);
      box._ytPlayer.playVideo();
    }catch(e){}
  }else{
    clipBtnText(box,"جارٍ تحميل المقطع…");
    preloadClip(box);
    clearTimeout(box._ytLoadTimer);
    box._ytLoadTimer=setTimeout(()=>{
      if(box._wantPlay&&!box.classList.contains("playing")){
        box._wantPlay=false;clipBtnText(box,"▶ شاهد المقطع");}
    },12000);
  }
}
function scanClips(root){
  (root||document).querySelectorAll(".yt-clip[data-id]").forEach(preloadClip);
}
if(window.MutationObserver){
  new MutationObserver(muts=>{
    for(const m of muts)for(const n of m.addedNodes)
      if(n.nodeType===1){if(n.matches&&n.matches(".yt-clip[data-id]"))preloadClip(n);
        if(n.querySelectorAll)scanClips(n);}
  }).observe(document.documentElement,{childList:true,subtree:true});
}
document.addEventListener("click",e=>{
  const full=e.target.closest(".yt-clip-full");
  const stop=e.target.closest(".yt-clip-stop");
  const btn=e.target.closest(".yt-clip-btn");
  const box=(full||stop||btn)&&e.target.closest(".yt-clip");
  if(!box)return;
  if(full){
    if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});return;}
    if(box.classList.contains("yt-clip-enlarged")){
      box.classList.remove("yt-clip-enlarged");
      full.setAttribute("aria-label","تكبير الفيديو");return;}
    const enlarge=()=>{box.classList.add("yt-clip-enlarged");
      full.setAttribute("aria-label","تصغير الفيديو");};
    if(box.requestFullscreen){
      const req=box.requestFullscreen();
      if(req&&req.catch)req.catch(enlarge);
    }else enlarge();
    return;
  }
  if(stop){finishClip(box,true);return;}
  if(btn)startClip(box);
});
function mediaHTML(url,kind,label,cls,thumb){
  if(!url)return"";
  if(kind==="video"){
    const yt=youtubeClip(url);
    // goal-bw is set by qMedia for the من سجل الهدف QUESTION video
    // only; the answer video gets no class/flag (colour + sound).
    const goal=/(^|\s)goal-bw(\s|$)/.test(cls||"");
    if(yt&&yt.end)return`<div class="media yt-clip ${cls||""}" data-id="${yt.id}" data-start="${yt.start}" data-end="${yt.end}" data-label="${esc(label||"مقطع فيديو")}" data-thumb="${esc(safeURL(thumb||""))}"${goal?' data-goal="1"':""}>${ytClipThumbHTML(yt.id,yt.start,yt.end,label,false,thumb)}${goal?ytClipFullBtnHTML():""}</div>`;
    if(yt)return`<div class="media yt-clip ${cls||""}"><iframe class="yt-clip-frame" src="${esc(yt.embed+(goal?"&mute=1":""))}" title="${esc(label||"فيديو يوتيوب")}" loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>${goal?'<span class="goal-threshold" aria-hidden="true"></span>':""}${goal?ytClipFullBtnHTML():""}</div>`;
    const src=safeURL(url);if(!src)return"";
    return`<video class="media ${cls||""}" controls${goal?" muted":""} src="${esc(src)}" aria-label="${label}"></video>`;}
  if(kind==="audio")return`<audio controls src="${esc(safeURL(url))}" aria-label="${label}" style="display:block;margin:.8rem auto"></audio>`;
  const card=secretCardHTML(url,cls);if(card)return card;
  if(!safeURL(url))return"";
  return`<img class="media ${cls||""}" src="${esc(safeURL(url))}" alt="${label}" loading="lazy">`;
}
function qMedia(q,prefix){const img=q[prefix+"Video"]?"":mediaHTML(q[prefix+"Image"],"image","صورة",(prefix==="q"&&q.type==="ai")?"ai-stylized":"");const bw=(prefix==="q"&&(q.categoryId==="goal-scorer"||q.type==="goal"))?"goal-bw":"";return img+mediaHTML(q[prefix+"Video"],"video","فيديو",bw,q[prefix+"Image"])+mediaHTML(q[prefix+"Audio"],"audio","صوت");}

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
  const img=q.aImage||q.qImage||"";
  const card=secretCardParts(img);
  const p=new URLSearchParams({reveal:"1",name:q.answer||q.name||"",text:q.text||"",
    img:(/^https?:\/\//.test(img)&&img.length<300)?img:"",
    emoji:card?card.emoji:(q.emoji||"")});
  return location.href.split("#")[0].split("?")[0]+"?"+p.toString();
}
let _qrPromise=null;
function ensureQR(){
  if(typeof qrcode==="function")return Promise.resolve(true);
  if(!_qrPromise)_qrPromise=new Promise(resolve=>{
    const sc=document.createElement("script");
    sc.src="js/qrcode.js?v=20261226perf2";sc.defer=true;
    sc.onload=()=>resolve(typeof qrcode==="function");
    sc.onerror=()=>{_qrPromise=null;resolve(false);};
    document.head.appendChild(sc);});
  return _qrPromise;
}
function qrImageURL(q,size){
  if(typeof qrcode!=="function"){
    ensureQR().then(ok=>{if(ok&&view==="question")renderQuestion();});
    return "";}
  // يُولَّد الباركود محلياً في المتصفح (js/qrcode.js): رابط الكشف يحمل
  // الاسم والصورة السرّيين، فلا يُرسل لأي خدمة خارجية أبداً.
  try{
    const qr=qrcode(0,"M");
    qr.addData(revealURL(q));
    qr.make();
    const target=size||320;
    const cell=Math.max(2,Math.floor(target/(qr.getModuleCount()+8)));
    return qr.createDataURL(cell,cell*4);
  }catch(e){return "";}
}
const WALA_INSTRUCTIONS=`<p class="muted">🤫 محتوى سري: اختاروا شخصاً واحداً فقط ليمسح الباركود بجوالـه، وهو الوحيد المسموح له برؤية الصورة والاسم — دون أن ينطق ولا كلمة! بقية اللاعبين يخمّنون من تمثيله.</p>`;
async function showQR(q){
  if(!isWalaQuestion(q)){toast("الـQR لفئات ولا كلمة فقط");return;}
  await ensureQR();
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
  const found=(S.questions||[]).find(q=>q.answer===name&&q.text===text)||(S.questions||[]).find(q=>q.answer===name);
  const img=params.get("img")||(found&&(found.aImage||found.qImage))||"";
  const emoji=params.get("emoji")||(found&&found.emoji)||"";
  const card=secretCardHTML(img)||(emoji&&!safeURL(img)?secretCardHTML("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(`<svg><text>${emoji}</text><text>${name}</text></svg>`)):"");
  app.innerHTML=`<section class="reveal">
    ${card||(safeURL(img)?`<img src="${esc(safeURL(img))}" alt="${esc(name||text)}">`:"")}
    ${mediaHTML(params.get("video"),"video","فيديو")}${mediaHTML(params.get("audio"),"audio","صوت")}
    ${name?`<div class="name">${esc(name)}</div>`:""}
    ${text?`<p class="qtext">${esc(text)}</p>`:""}
    <p class="muted">حبوة 🤫 ولا كلمة</p>
    <button class="btn-ghost" data-nav="home">الرجوع لحبوة</button></section>`;
}


const LISTA_VALUES=[100,200,300,400,500,600,700,800,-200,-300];
function listaValLabel(i){return Math.abs(LISTA_VALUES[i])+(LISTA_VALUES[i]>0?"+":"-");}
const LISTA_ORDER=[0,4,1,5,2,6,3,7,8,9];
function renderJudge(roomId){
  document.body.classList.add("game-mode");
  app.innerHTML=`<section class="lista-judge-screen"><div class="lj-frame">
    <p class="lj-status" id="judgeStatus">جاري الاتصال بالمضيف…</p><div id="judgeBody"></div>
  </div></section>`;
  let room=null,tick=null,judgeStartedAt=0;
  const teamBlock=(i)=>{
    const turn=room.turn===i,eye=`<span class="lj-eye ${turn?"on":""}" aria-hidden="true">👁</span>`;
    const plus=`<button type="button" class="lj-adj" data-judge-adj="${i}:100" aria-label="زيادة نقاط ${esc(room.teams[i])}">+</button>`;
    const minus=`<button type="button" class="lj-adj" data-judge-adj="${i}:-100" aria-label="إنقاص نقاط ${esc(room.teams[i])}">−</button>`;
    const score=`<strong class="lj-score">${room.scores[i]}</strong>`;
    return `<div class="lj-team ${turn?"turn":""}">
      <div class="lj-team-name">${esc(room.teams[i])}</div>
      <div class="lj-score-row">${i===0?eye+plus+score+minus:plus+score+minus+eye}</div></div>`;};
  HabwahDB.listenListaRoom(roomId,async(r,err)=>{
    if(err||!r){$("#judgeStatus").textContent="تعذّر الاتصال — تأكد من الرابط والإنترنت";return;}
    room=r;
    if(!room.judgeConnected)try{await HabwahDB.updateListaRoom(roomId,{judgeConnected:true});}catch(e){}
    const revealed={};(room.revealed||[]).forEach(x=>revealed[x.i]=x);
    const allShown=(room.items||[]).every((_,i)=>revealed[i]);
    $("#judgeStatus").innerHTML=`<span class="lj-dot"></span>`+(room.phase==="waiting"
      ?"متصل كحكم — بانتظار بدء المضيف":room.phase==="ended"?"انتهى السؤال":"متصل كحكم");
    $("#judgeBody").innerHTML=`
      <div class="lj-top">${teamBlock(0)}
        <div class="lj-timer-wrap">
          <div class="lj-timer"><button type="button" id="judgeTimerReset" aria-label="إعادة مؤقّت الدور">↺</button>
            <span id="judgeTimer">00:30</span><span aria-hidden="true">⏸</span></div>
          <div class="lj-elapsed" id="judgeElapsed">00:00</div>
          <button type="button" class="lj-wrong" id="judgeWrong" ${room.phase!=="playing"?"disabled":""}>
            <span aria-hidden="true">⇄</span> الإجابة خاطئة وانتقال الدور</button>
        </div>${teamBlock(1)}
      </div>
      <p class="lj-question">${esc(room.text)}</p>
      <div class="lj-answers">${LISTA_ORDER.map(i=>{const it=room.items[i];if(it===undefined)return"";
        return `<button type="button" data-judge-reveal="${i}"
          class="lj-answer ${i>=8?"neg":""} ${revealed[i]?"on":""}"
          ${revealed[i]||room.phase!=="playing"?"disabled":""}>
          <span class="lj-num">${i+1}</span><span class="lj-name">${esc(it)}</span>
          <span class="lj-val">${listaValLabel(i)}</span></button>`;}).join("")}</div>
      <div class="lj-foot">
        <button type="button" class="lj-all" id="judgeRevealAll" ${room.phase!=="playing"||allShown?"disabled":""}>إظهار كل الإجابات</button>
        <button type="button" class="lj-end" id="judgeEnd" ${room.phase!=="playing"||!allShown?"disabled":""}>انهاء السؤال</button>
      </div>`;
    const paintTimer=()=>{
      const t=$("#judgeTimer"),e=$("#judgeElapsed");if(!t||!room)return;
      const left=room.phase==="playing"&&room.deadline
        ?Math.max(0,Math.ceil((room.deadline-Date.now())/1000)):30;
      t.textContent=fmt(left);
      if(room.phase==="playing"&&!judgeStartedAt)judgeStartedAt=room.startedAt||Date.now();
      if(e)e.textContent=fmt(judgeStartedAt?Math.max(0,Math.floor((Date.now()-judgeStartedAt)/1000)):0);};
    paintTimer();clearInterval(tick);tick=setInterval(paintTimer,500);
    const save=async(patch)=>{try{await HabwahDB.updateListaRoom(roomId,patch);}
      catch(e){toast("تعذّر الإرسال — حاول مرة ثانية");}};
    $$("[data-judge-reveal]").forEach(b=>b.onclick=()=>{
      const i=+b.dataset.judgeReveal;
      const scores=room.scores.slice();scores[room.turn]+=LISTA_VALUES[i];
      // الجواب الصح (أي خانة مكشوفة) ينقل الدور للفريق الثاني ويصفّر مؤقّته
      save({revealed:[...(room.revealed||[]),{i,team:room.turn}],scores,
        turn:1-room.turn,deadline:Date.now()+30000});});
    $$("[data-judge-adj]").forEach(b=>b.onclick=()=>{
      const[i,d]=b.dataset.judgeAdj.split(":").map(Number);
      const scores=room.scores.slice();scores[i]+=d;save({scores});});
    const wrong=$("#judgeWrong");if(wrong)wrong.onclick=()=>
      save({turn:1-room.turn,deadline:Date.now()+30000});
    const reset=$("#judgeTimerReset");if(reset)reset.onclick=()=>{
      if(room.phase==="playing")save({deadline:Date.now()+30000});};
    const all=$("#judgeRevealAll");if(all)all.onclick=()=>{
      const rev=[...(room.revealed||[])];
      room.items.forEach((_,i)=>{if(!revealed[i])rev.push({i,team:room.turn,shown:true});});
      save({revealed:rev});};
    const end=$("#judgeEnd");if(end)end.onclick=()=>save({phase:"ended"});
  }).catch(()=>{$("#judgeStatus").textContent="تعذّر الاتصال بالسحابة";});
}
// ── Navigation + History (device/browser back stays in the app) ──
let histDepth=0;
function nav(v,opts){
  opts=opts||{};
  // Admin is owner-only (popo66644@gmail.com): guests/non-owners never
  // reach renderAdmin via menu, hash, history or direct nav() calls.
  if(v==="admin"&&!isOwner()){
    toast("لوحة التحكم للمالك فقط");
    if(!currentUser())openAuth("signin","سجّل دخولك بحساب المالك عشان تدخل لوحة التحكم.");
    v="home";
  }
  const prev=view;view=v;stopTimer();
  document.body.classList.toggle("game-mode",["board","question","answer","winner"].includes(v));
  document.body.classList.toggle("q-mode",["question","answer"].includes(v));
  // Board/question/answer/winner run truly fullscreen in the app:
  // native immersive hides status + navigation bars so nothing clips.
  setImmersive(["board","question","answer","winner"].includes(v));
  ({home:renderHome,setup:renderSetup,board:renderBoard,question:renderQuestion,
    answer:renderAnswer,winner:renderWinner,admin:renderAdmin,history:renderHistory,
    account:renderAccount,auth:renderAuthPage,terms:()=>renderLegal("terms"),
    privacy:()=>renderLegal("privacy")}[v]||renderHome)();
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
  if(b){const m=$("#mainMenu");if(m)m.classList.add("hidden");
    if(modalOpen){closeModal();setTimeout(()=>nav(b.dataset.nav),60);}
    else nav(b.dataset.nav);}});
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
 {name:"ولا كلمة",catId:"wala",desc:"شخص واحد يمسح الباركود ويرى الصورة والاسم سراً، ويمثّل لفريقه دون أن ينطق ولا كلمة، والبقية يخمّنون."},
 {name:"وضح شوي",catId:"blur",desc:"صورة مموهة قيمتها 600، وكل «وضحلي أكثر» توضح الصورة أكثر وتنقص القيمة 200."},
 {name:"بدون نقاط",catId:"nodots",desc:"نص عربي بدون نقاط على الحروف، اقرأه صح وخمّن المقصود."},
 {name:"جماد نبات إنسان",catId:"wordtypes",desc:"صفوف كلمات ناقصها حروف، مع نوع كل كلمة: إنسان أو حيوان أو جماد أو نبات أو بلاد. خمّن الكلمات من الحروف الظاهرة."},
 {name:"ترتيب",catId:"order",desc:"أربعة عناصر مبعثرة، رتّبها بالترتيب الصحيح قبل ما يخلص وقتكم."},
 {name:"حروف",catId:"letters-general",desc:"سؤال إجابته تبدأ بحرف محدد يظهر مضيئاً في شبكة الحروف."},
 {name:"اللستة",catId:"lista",desc:"عندكم 30 ثانية تذكرون أكبر عدد من الإجابات الصحيحة بـ3600 نقطة، والقائمة تظهر في الإجابة."},
 {name:"ولا كلمة كروية",catId:"wala-football",desc:"شخص واحد يمسح الباركود ويرى اسم اللاعب سراً، ويمثّله لفريقه دون أن ينطق ولا كلمة."},
 {name:"مطاعم الرياض",catId:"riyadh-restaurants",image:"https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f2/Herfy_Meal.jpg/1280px-Herfy_Meal.jpg",desc:"خمّن اسم المطعم من الوجبة أو التلميح، من البيك إلى شاورمر."},
 {name:"السيرة النبوية",catId:"seerah",image:"https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Quba_Mosque_%282024%29.jpg/960px-Quba_Mosque_%282024%29.jpg",desc:"أسئلة من السيرة النبوية: أحداثها وشخصياتها وغزواتها."},
 {name:"كأس العالم",catId:"world-cup",image:"https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/FIFA_World_Cup_Trophy_photo_by_Djuradj_Vujcic.jpg/960px-FIFA_World_Cup_Trophy_photo_by_Djuradj_Vujcic.jpg",desc:"أسئلة كأس العالم: المنتخبات واللاعبين والنهائيات والأرقام."},
 {name:"باب الحارة",catId:"bab-alhara",image:"assets/bab-audit-20261226/200-02-q.jpg",desc:"أسئلة صعبة من باب الحارة: الشخصيات والمشاهد والأحداث."}
];
function explainCat(item){
  // Exact category only. The old type fallback matched the first
  // "standard" category (الهلال stadium) for مطاعم/قصص الأنبياء and
  // categories[0] (ولا كلمة) for تحدي اللاعبين/خمن الفنان.
  return catById(item.catId)||null;
}
function explainArt(item,cat,cls){
  if(item.image)return `<img class="${cls||""}" src="${esc(safeURL(item.image))}" alt="${esc(item.name)}">`;
  return catArt(cat,cls);
}
function renderHome(){
  ensureState();
  const item=HOME_EXPLAIN[homeCatIdx%HOME_EXPLAIN.length];
  const cat=explainCat(item);
  const activationOn=S.activation&&S.activation.enabled;
  const faqs=[
    ["كيف أنشئ لعبة؟","اضغط «إنشاء لعبة»، اختر ٦ فئات (كل فريق يختار ٣)، حدّد معلومات الفرق ووسائل المساعدة، وابدأ اللعب."],
    ["هل فيه تجربة مجانية؟","ايه، لكل حساب لعبة تجريبية مجانية وحدة، وأسئلة اللعبة التجريبية ثابتة وتتكرر. بعدها تفعّل كود لعب أو باقة عشان تكمل."],
    ["هل تتكرر الأسئلة؟","حبوة تتتبع الأسئلة اللي لعبتها وتفضّل الأسئلة الجديدة كل ما أمكن."],
    ["أقدر أكمل لعبة بديتها؟","ايه، اللعبة الجارية محفوظة وتقدر تستأنفها من «ألعابي»."],
    ["هل فيه نصف نقاط؟","لا، نقاط السؤال كاملة للفريق اللي يجاوب صح: ٢٠٠ أو ٤٠٠ أو ٦٠٠."],
    ["إجابة السنة قريبة، تنحسب؟","إذا كانت الإجابة سنة وفرقها سنة واحدة (±١) تنحسب صح باتفاق الفريقين."],
    ["لقيت خطأ في سؤال، وش أسوي؟","اضغط زر VAR في شاشة السؤال، ويوصل البلاغ لمالك حبوة عشان يعدّل السؤال."],
    ["أقدر أختار أي سؤال؟","ايه، الفريق صاحب الدور يختار أي خلية متاحة في اللوحة، حتى من فئات الخصم."],
    ["كم وقت الإجابة؟","الفريق صاحب الدور عنده ٦٠ ثانية، وإذا ما جاوب يقدر الفريق الثاني يسرق الإجابة خلال ١٠ ثواني."]];
  app.innerHTML=`<div class="sj-home">
  <section class="sj-hero">
    <div class="sj-confetti" aria-hidden="true">${Array.from({length:26},(_,i)=>
      `<i style="inset-inline-start:${(i*37)%100}%;top:${(i*53)%88}%;transform:rotate(${(i*29)%70-35}deg)"></i>`).join("")}</div>
    <img class="sj-hero-logo" src="assets/logo-white.png" alt="حبوة">
    <h1 class="sj-slogan">هنا تُولد هيبة الأبطال</h1>
    <p class="sj-hero-sub">٦ فئات، ٣٦ سؤال، ومعاهم ٣ وسائل مساعدة</p>
    ${trialNoticeHTML()}
    ${activationOn&&isOwner()?`<div class="balance-card"><span>رصيد الألعاب الجديدة</span><strong>${balance()??"—"}</strong><button id="actOpen">كود التفعيل</button></div>`:""}
  </section>
  <section class="sj-arc-wrap" aria-label="إنشاء لعبة">
    <button class="sj-create-big" data-home-action="create">
      <span class="sj-create-plus" aria-hidden="true">+</span>
      <span class="sj-create-label">إنشاء لعبة</span>
      <span class="sj-create-sub">٦ فئات • ٣٦ سؤال • فريق ضد فريق</span>
    </button>
  </section>
  <section class="sj-section sj-intro">
    <h2>حبوة</h2>
    <p>لعبة مسابقات جماعية لفريقين، فيها فئات كثيرة وأسئلة متنوعة تناسب الكبار والطلاب والصغار.
    اختاروا فئاتكم، تنافسوا على ٣٦ سؤال، واستخدموا وسائل المساعدة بذكاء عشان تفوزون.</p>
    <button class="sj-btn-red sj-btn-wide" id="buyPlay">${(!isOwner()&&trialLeft()<=0&&!(balance()>0))?"اشتر باقة والعب":(!isOwner()&&trialLeft()>0?"إنشاء لعبة — تجريبية مجانية":"إنشاء لعبة")}</button>
  </section>
  <section class="sj-section sj-explain">
    <h2>شرح الفئات</h2>
    <p class="sj-section-sub">تعرّف على الفئات الخاصة قبل ما تبدأ اللعب</p>
    <div class="sj-slider">
      <button class="sj-arrow" id="explainPrev" aria-label="الفئة السابقة">›</button>
      <figure class="sj-explain-card">
        ${explainArt(item,cat,"sj-explain-art")}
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
    ${isOwner()?'<button data-nav="admin">لوحة التحكم</button>':""}
    <button data-nav="terms">الشروط والأحكام</button>
    <button data-nav="privacy">سياسة الخصوصية</button>
    <a href="https://wa.me/966558400522" target="_blank" rel="noreferrer">تواصل معنا</a></nav>
    <small>© حبوة — لعبة مسابقات عربية للجوال والتلفزيون</small>
  </section>
  </div>`;
  const create=()=>{if(gateCheck())startSetup();};
  const themed=(ids,msg,filter)=>{
    if(!gateCheck())return;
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
      $("#tourStart").onclick=()=>{closeModal();if(!gateCheck())return;
        startSetup();if(setup){setup.gameName="بطولة حبوة";renderSetup();}};}
    else if(a==="ramadan")themed(["general","history","food"],"رمضانيات: اختر بقية فئاتك","خاصة");
    else if(a==="worldcup")themed(["football","general"],"كأس العالم: بدينا لك بكرة القدم، أكمل اختيار الفئات");
    else if(a==="kids")themed(["wordtypes","letters","general"],"حبوة كيدز: فئات خفيفة للصغار، أكمل الاختيار");
    else if(a==="students")themed(["science","history","geo","general"],"حبوة STUDENTS: أكمل اختيار الفئات");
  });
  $("#buyPlay").onclick=()=>create();
  $("#closingCreate").onclick=create;
  $("#giftPlayBtn").onclick=()=>openPackages(true);
  $("#explainPrev").onclick=()=>{homeCatIdx=(homeCatIdx-1+HOME_EXPLAIN.length)%HOME_EXPLAIN.length;renderHome();
    document.querySelector(".sj-explain").scrollIntoView();};
  $("#explainNext").onclick=()=>{homeCatIdx=(homeCatIdx+1)%HOME_EXPLAIN.length;renderHome();
    document.querySelector(".sj-explain").scrollIntoView();};
  $("#explainStart").onclick=()=>{
    openModal(`${explainArt(item,cat,"media cat-art-modal")}
      <h2>${esc(item.name)}</h2><p class="muted" style="font-size:1.1rem;line-height:1.8">${esc(item.desc)}</p>
      <div class="row" style="justify-content:center">
      <button class="btn-primary" id="explainCreate">العب بهذه الفئة</button>
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
    $("#explainCreate").onclick=()=>{closeModal();
      if(!gateCheck())return;startSetup(cat?[cat.id]:[]);};};
  const ao=$("#actOpen");if(ao)ao.onclick=openActivation;
}

// ── Setup ────────────────────────────────────────────────────────
function startSetup(presetCats,replay,replayBoard,lockedCats){
  setup={replay:!!replay,replayBoard:replayBoard||null,lockedCats:!!lockedCats,
    replayCats:replay&&presetCats?[...presetCats]:null,gameName:"",cats:presetCats?[...presetCats]:[],lifelines:["double","call","pit"],
    filter:"الكل",search:"",
    teams:[{name:"الفريق الأول",players:""},{name:"الفريق الثاني",players:""}]};
  nav("setup");
}
function catRemaining(c){
  const fresh=qsOf(c.id).filter(q=>!isPlayed(q));
  const games=catType(c)==="lista"?Math.floor(fresh.length/6)
    :Math.min(...[200,400,600].map(pt=>Math.floor(fresh.filter(q=>q.points===pt).length/2)));
  return {questions:fresh.length,games:Math.max(0,games)};
}
function catExhausted(c){
  // Trial-funded starts use fixed trial questions, exact replay
  // reuses its board: neither is blocked by fresh-question counts.
  if(setup&&setup.replay&&setup.replayCats&&setup.replayCats.includes(c.id))return false;
  if(!isOwner()&&trialLeft()>0)return false;
  return catRemaining(c).games<1;
}
function catDesc(c){
  const item=HOME_EXPLAIN.find(x=>x.catId===c.id);
  if(item)return item.desc;
  if(catType(c)!=="standard")return "فئة خاصة: "+(SPECIAL_LABELS[catType(c)]||c.name);
  return "أسئلة "+c.name+" بنقاط 200 و400 و600، سؤالان من كل قيمة في اللعبة.";
}
function setupCatCard(c){
  const sel=setup.cats.includes(c.id),special=catType(c)!=="standard";
  const pickIdx=setup.cats.indexOf(c.id);
  const pickLabel=sel?(pickIdx<3?"الفريق الأول":"الفريق الثاني"):"";
  const rem=catRemaining(c),exhausted=!sel&&catExhausted(c);
  return `<div class="setup-cat-wrap ${sel?"selected":""} ${exhausted?"exhausted":""}" data-name="${esc(c.name)}">
    <button type="button" class="setup-cat ${sel?"selected":""}" data-cat="${esc(c.id)}" data-name="${esc(c.name)}"
      aria-pressed="${sel}" ${exhausted?"disabled":""}>
    <span class="setup-cat-img">${catArt(c,"setup-cat-art")}
      ${sel?`<span class="setup-check">✓</span><span class="setup-pick-team ${pickIdx<3?"t1":"t2"}">${pickLabel}</span>`:""}
      ${special?`<span class="setup-type-badge">${esc(SPECIAL_LABELS[catType(c)]||"خاصة")}</span>`:""}
      <span class="setup-games-badge">${exhausted?"خلصت أسئلتها":"باقي "+rem.games+" لعبة"}</span></span>
    <span class="setup-cat-strip">${esc(c.icon||"")} ${esc(c.name)}</span>
    <span class="setup-cat-meta">${rem.questions} سؤال باقي لك · ${esc(c.group||"عامة")}</span>
    </button>
    <button type="button" class="setup-cat-info" data-cat-info="${esc(c.id)}" aria-label="معلومات عن ${esc(c.name)}">i</button>
  </div>`;
}
function renderSetup(){
  if(!setup)startSetup();
  const lockedCats=!!setup.lockedCats;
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
    <h1>${lockedCats?"إعادة اللعبة":"إنشاء لعبة"}</h1>
    <h2>${lockedCats?"فئات اللعبة":"اختر فئاتكم"} <span class="setup-count">${setup.cats.length}/6</span></h2>
    <span class="muted setup-head-hint">${lockedCats?"نفس فئات اللعبة الست، وما تتغير":"٣ لفريقك و٣ للمنافس، ٦ فئات بـ٣٦ سؤال — أول ٣ للفريق الأول، والثلاث اللي بعدها للفريق الثاني"}</span>
    <div class="setup-team-counts"><span class="t1">الفريق الأول: ${Math.min(3,setup.cats.length)}/3</span><span class="t2">الفريق الثاني: ${Math.max(0,setup.cats.length-3)}/3</span></div>
    ${trialNoticeHTML()}
    ${fsBtn()}
  </div>
  ${lockedCats?`<div class="hist-chips" aria-label="فئات اللعبة">${setup.cats.map(id=>{const c=catById(id);return c?`<span class="hist-chip">${esc(c.icon||"❓")} ${esc(c.name)}</span>`:"";}).join("")}</div>`:`
  <div class="setup-tools">
    <div class="setup-filters" role="tablist">${groups.map(g=>
      `<button data-filter="${esc(g)}" class="${setup.filter===g?"active":""}">${esc(g)}</button>`).join("")}</div>
    <input id="catSearch" type="search" placeholder="🔎 ابحث عن فئة…" value="${esc(setup.search)}">
    <button id="randomCats" class="btn-teal">🎲 اختيار عشوائي</button>
  </div>
  ${Object.entries(byGroup).map(([g,list])=>`
    <section class="setup-group"><h3 class="setup-group-title">${esc(g)}</h3>
    <div class="setup-cats">${list.map(setupCatCard).join("")}</div></section>`).join("")
    ||'<p class="muted">لا فئات مطابقة للبحث/التصفية</p>'}
  <div class="setup-pinbar">
    <strong>الفئات المختارة: ${setup.cats.length}/6</strong>
    <span class="setup-pin-names">${setup.cats.map(id=>esc(catById(id)?catById(id).name:"")).join(" · ")||"لم تختر بعد"}</span>
    <button class="btn-primary" id="setupNext" ${setup.cats.length===6?"":"disabled"}>التالي: معلومات الفرق ←</button>
  </div>`}
  <h2 class="section-title" id="teamsStep">${lockedCats?"1":"2"}) حدّد معلومات الفرق</h2>
  <label class="game-name-field">اسم اللعبة<input id="gameName" value="${esc(setup.gameName||"")}" placeholder="مثال: تحدي الجمعة"></label>
  <div class="grid two" style="margin-top:1rem">${setup.teams.map((t,i)=>`
    <section class="card ${i===0?"team-a":"team-b"}"><h3>${i===0?"🟢 الفريق الأول":"🔴 الفريق الثاني"}</h3>
    <div class="setup-team-lives">${setup.lifelines.map(id=>{const l=lifeById(id);
      return `<span title="${l.name}" style="background:${l.color}">${l.icon}</span>`;}).join("")}</div>
    <label>اسم الفريق<input data-team="${i}" data-field="name" value="${esc(t.name)}"></label>
    <label style="margin-top:.7rem">اللاعبون (اسم في كل سطر)<textarea data-team="${i}" data-field="players" placeholder="لاعب 1&#10;لاعب 2">${esc(t.players)}</textarea></label></section>`).join("")}</div>
  <h2 class="section-title">${lockedCats?"2":"3"}) اختر 3 وسائل مساعدة <span class="muted">(${setup.lifelines.length}/3)</span></h2>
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
  $$("[data-cat-info]").forEach(b=>b.onclick=()=>{
    const c=catById(b.dataset.catInfo);if(!c)return;
    const rem=catRemaining(c);
    openModal(`<h2>${esc(c.icon||"")} ${esc(c.name)}</h2>
      <p class="muted" style="font-size:1.05rem;line-height:1.8">${esc(catDesc(c))}</p>
      <p class="muted">باقي لك ${rem.questions} سؤال · يكفي ${rem.games} لعبة</p>
      <div class="row" style="justify-content:center">
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);});
  const catSearch=$("#catSearch");if(catSearch)catSearch.oninput=e=>{setup.search=e.target.value.trim();
    $$(".setup-cat-wrap").forEach(w=>w.style.display=w.dataset.name.includes(setup.search)?"":"none");
    $$(".setup-group").forEach(g=>{
      const any=[...g.querySelectorAll(".setup-cat-wrap")].some(w=>w.style.display!=="none");
      g.style.display=any?"":"none";});};
  const randomCats=$("#randomCats");if(randomCats)randomCats.onclick=()=>{syncTeams();
    const pool=S.categories.filter(c=>qsOf(c.id).length>=6&&!catExhausted(c));
    if(pool.length<6)return toast("تحتاج 6 فئات على الأقل فيها 6 أسئلة");
    setup.cats=[...pool].sort(()=>Math.random()-.5).slice(0,6).map(c=>c.id);
    toast("تم اختيار 6 فئات عشوائياً 🎲");renderSetup();};
  $$("[data-life]").forEach(b=>b.onclick=()=>{const id=b.dataset.life;syncTeams();
    if(setup.lifelines.includes(id))setup.lifelines=setup.lifelines.filter(x=>x!==id);
    else if(setup.lifelines.length<3)setup.lifelines.push(id);else return toast("اختر 3 وسائل فقط");
    renderSetup();});
  $("#startBtn").onclick=async()=>{syncTeams();
    if(setup.cats.length!==6)return toast("اختر 6 فئات أولاً");
    if(setup.lifelines.length!==3)return toast("اختر 3 وسائل مساعدة");
    if(setup.teams.some(t=>!t.name.trim()))return toast("اكتب اسمي الفريقين");
    if(!gateCheck())return;
    // Exact replay reuses its stored board, so fresh-question
    // availability must not block it. If categories were changed
    // in setup it is a normal new game and needs fresh questions.
    const exactReplay=!!(!setup.lockedCats&&setup.replay&&setup.replayBoard&&setup.replayCats
      &&setup.cats.length===setup.replayCats.length
      &&setup.cats.every(id=>setup.replayCats.includes(id)
        &&Array.isArray(setup.replayBoard[id])&&setup.replayBoard[id].length));
    const lacking=exactReplay?[]:setup.cats.filter(id=>{const f=qsOf(id).filter(q=>!isPlayed(q));
      return catType(catById(id))==="lista"?f.length<6:[200,400,600].some(pt=>f.filter(q=>q.points===pt).length<2);});
    if(lacking.length)return toast("خلصت أسئلة هالفئات عندك وما تتكرر: "+lacking.map(id=>catById(id).name).join("، ")+(setup.lockedCats?"":" — اختر فئات ثانية"));
    const btn=$("#startBtn");btn.disabled=true;btn.textContent="جارٍ التأكد من حسابك…";
    const started=await newGame();
    if(!started){btn.disabled=false;btn.textContent="ابدأ اللعب";}};
}
function qPrint(q){const norm=t=>String(t||"").replace(/[\u064B-\u0652\u0640]/g,"").replace(/[إأآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[^\u0621-\u064Aa-zA-Z0-9 ]/g," ").replace(/\s+/g," ").trim().toLowerCase();return norm(q.text)+"|"+norm(q.answer);}
function isPlayed(q){return S.played.includes(q.id)||(S.playedPrints||[]).includes(qPrint(q));}
function pickQuestions(catId){
  ensureState();
  const all=qsOf(catId);
  const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  // No repeats: prefer questions this account has never seen, per
  // points tier. A question only returns after every question in
  // its tier has been played.
  // NEVER repeat: a played question is gone for this account,
  // owner included, as if it does not exist.
  const fresh=all.filter(q=>!isPlayed(q));
  const cells=[];
  const ladder=catType(catById(catId))==="lista"?[3600,3600,3600,3600,3600,3600]:[200,200,400,400,600,600];
  ladder.forEach(points=>{
    const pool=shuffle(fresh.filter(q=>q.points===points&&!cells.some(c=>c.qid===q.id)));
    const q=pool[0];if(q)cells.push({qid:q.id,points,used:false});});
  return cells;
}
// wordtypes v158 rows: items = ["النوع|الكلمة|مواضع الحروف الناقصة", ...]
function wordtypeRows(q){
  const items=(q&&q.items)||[];
  if(!items.length||!String(items[0]).includes("|"))return [];
  return items.map(it=>{
    const parts=String(it).split("|");
    return {kind:parts[0]||"",word:parts[1]||"",
      missing:String(parts[2]||"").split(",").filter(x=>x!=="").map(Number)};
  }).filter(r=>r.word);
}
function qById(id){
  if(game&&game.trialQuestions&&game.trialQuestions[id])return game.trialQuestions[id];
  return S.questions.find(x=>x.id===id)
    ||(window.HABWAH_SEED.questions||[]).find(x=>x.id===id)
    // Pre-v158 wordtypes questions purged by exact-replace: kept
    // only so ongoing/history boards referencing them still play.
    ||(window.HABWAH_LEGACY_QUESTIONS||[]).find(x=>x.id===id);
}
// Trial game: SAME fixed seed questions for every account/device, so
// a second account gains nothing. Deterministic ids per category.
function pickTrialQuestions(catId){
  const cat=catById(catId);
  const seedCat=(window.HABWAH_SEED.categories||[]).find(c=>c.id===catId||(cat&&c.name===cat.name));
  const seedQs=seedCat?window.HABWAH_SEED.questions.filter(q=>q.categoryId===seedCat.id):[];
  const own=qsOf(catId).slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const pool=seedQs.length>=6?seedQs:own;
  const ladder=catType(cat)==="lista"?[3600,3600,3600,3600,3600,3600]:[200,200,400,400,600,600];
  const cells=[],fixed={};
  ladder.forEach(points=>{
    let q=pool.find(x=>x.points===points&&!cells.some(c=>c.qid===x.id));
    if(!q)q=pool.find(x=>!cells.some(c=>c.qid===x.id));
    if(!q)return;
    cells.push({qid:q.id,points,used:false});
    fixed[q.id]=JSON.parse(JSON.stringify(q));
  });
  return {cells,fixed};
}
async function newGame(){
  game={id:uid("game"),name:(setup.gameName||"").trim(),date:new Date().toISOString(),cats:[...setup.cats],
    teams:setup.teams.map(t=>({name:t.name.trim(),players:t.players.split("\n").map(s=>s.trim()).filter(Boolean),
      score:0,lifelines:[...setup.lifelines],usedLifelines:[]})),
    board:{},turn:Math.random()<.5?0:1,pitArmed:false,finished:false};
  ensureState();
  // Replay is a NEW game for entitlement purposes: it consumes
  // trial/credit/code exactly like a fresh game (owner exempt).
  const creditKind=consumeGameCredit();
  if(!["trial","credit","code","owner"].includes(creditKind)){
    // Fail closed even if entitlement changed after gateCheck
    // (double tap / another tab / stale setup screen).
    game=null;gateCheck();return false;
  }
  game.trial=creditKind==="trial";
  const exactReplay=!!(!setup.lockedCats&&setup.replay&&setup.replayBoard&&setup.replayCats
    &&setup.cats.length===setup.replayCats.length
    &&setup.cats.every(id=>setup.replayCats.includes(id)
      &&Array.isArray(setup.replayBoard[id])&&setup.replayBoard[id].length));
  if(exactReplay&&creditKind!=="trial"){
    // Paid/owner replay = SAME questions as the original game.
    // A trial-funded start always gets the fixed trial questions,
    // so a stored/imported paid board can never ride the trial.
    setup.cats.forEach(id=>{
      game.board[id]=setup.replayBoard[id].map(c=>({qid:c.qid,points:c.points,used:false}));});
  }else if(game.trial){
    game.trialQuestions={};
    setup.cats.forEach(id=>{const t=pickTrialQuestions(id);
      game.board[id]=t.cells;Object.assign(game.trialQuestions,t.fixed);});
  }else{
    setup.cats.forEach(id=>{game.board[id]=pickQuestions(id);});
  }
  game.board&&Object.values(game.board).flat().forEach(c=>{if(!S.played.includes(c.qid))S.played.push(c.qid);const qq=qById(c.qid);if(qq){const pr=qPrint(qq);if(!S.playedPrints.includes(pr))S.playedPrints.push(pr);}});
  S.currentGame=game;
  // Fail closed: signed-in non-owner game starts only after the
  // entitlement consumption is confirmed in Firestore. Local-only
  // mode must never grant a game (trial would not persist).
  if(currentUser()&&!isOwner()){
    try{
      await HabwahDB.startGameCloud(creditKind);
    }catch(e){
      // Roll back local consumption; cloud is source of truth.
      if(creditKind==="trial"){S.trialGamesLeft=Math.min(1,(Number(S.trialGamesLeft)||0)+1);
        S.trial.gamesLeft=S.trialGamesLeft;S.trial.used=S.trialGamesLeft<=0;}
      if(creditKind==="credit"){S.creditGames=(Number(S.creditGames)||0)+1;S.credit.games=S.creditGames;}
      if(creditKind==="code"){const r=codeRec();if(r)r.remaining++;}
      S.currentGame=null;game=null;
      const used=e&&(e.code==="trial-used"||e.code==="no-credit"||e.code==="entitlement-mismatch");
      openModal(`<h2>⚠️ ما قدرنا نبدأ اللعبة</h2>
      <p class="muted">${used
        ?"انتهت لعبتك التجريبية أو رصيدك في حسابك السحابي. فعّل كود لعب أو اشتر باقة عشان تكمل."
        :"تعذّرت المزامنة السحابية لحسابك، فما بدأنا اللعبة عشان ما يضيع حقك. تأكد من الإنترنت وحاول مرة ثانية."}</p>
      <div class="row" style="justify-content:center">
      <button class="btn-primary" id="startFailRetry">حاول مرة ثانية</button>
      <button class="btn-ghost" onclick="closeModal()">إغلاق</button></div>`);
      $("#startFailRetry").onclick=async()=>{
        closeModal();
        const ok=await HabwahDB.syncNow().catch(()=>false);
        ensureState();renderSetup();
        toast(ok?"تمت المزامنة ✓ جرّب تبدأ اللعب الحين":"لسا تعذّرت المزامنة — تأكد من الإنترنت");};
      return false;
    }
  }else{
    await save();
  }
  nav("board");
  toast("دور "+game.teams[game.turn].name);
  return true;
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
      <span class="score-ctrl"><button data-adj="${i}:-100" aria-label="نقص نقاط ${esc(t.name)}">−</button><span class="pts">${esc(t.score)}</span><button data-adj="${i}:100" aria-label="زيادة نقاط ${esc(t.name)}">+</button></span>
      <span class="life-icons">${lifeIcons(t)}</span></div>`).join("")}
    <div class="mid" style="align-self:center">🎯 دور ${esc(game.teams[game.turn].name)}</div></div>`;
}
function bindScorebar(){$$("[data-adj]").forEach(b=>b.onclick=()=>{
  const[i,d]=b.dataset.adj.split(":");game.teams[+i].score+=+d;persistGame();
  if(view==="board")renderBoard();else if(view==="question")renderQuestion();});}
function persistGame(){S.currentGame=game;save();}
function sjCell(catId,cell,i){
  if(!cell)return `<button class="sj-cell used" disabled aria-hidden="true">—</button>`;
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
        <span class="sj2-pts">${esc(t.score)}</span>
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
function askConfirm(msg){return new Promise(res=>{const d=document.createElement("div");d.className="confirm-overlay";d.innerHTML=`<div class="confirm-box" role="alertdialog"><p>${esc(msg)}</p><div class="row" style="justify-content:center"><button class="btn-primary" id="cfYes">نعم، أكّد</button><button id="cfNo">إلغاء</button></div></div>`;document.body.appendChild(d);d.querySelector("#cfYes").onclick=()=>{d.remove();res(true)};d.querySelector("#cfNo").onclick=()=>{d.remove();res(false)};});}
function bindGameTopControls(onBack){
  const end=$("#endGame");if(end)end.onclick=async()=>{
    if(await askConfirm("إنهاء اللعبة وعرض الفائز؟")){stopTimer();finishGame();}};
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
    <div class="sj-board">${(game.cats||[]).map(catId=>{const c=catById(catId)||{id:catId,name:catId,icon:"❓",type:"standard"};
      const cells=(game.board&&game.board[catId])||[];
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
    started:false,checked:[],remaining:type==="wala"?90:type==="lista"?30:0,
    listaRoom:null,listaPhase:"waiting",revealed:{},applied:{},judgeConnected:false,listaUnsub:null,listaError:"",listaTurn:null,deadline:0};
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

function listaSlotsHTML(q,revealed){
  const items=(q.items||[]).slice(0,10);
  return `<div class="lj-answers lista-host-slots">${LISTA_ORDER.map(i=>{
    if(items[i]===undefined)return"";const r=revealed&&revealed[i];
    return `<div class="lj-answer ${i>=8?"neg":""} ${r?"on team"+r.team:""}">
      <span class="lj-num">${i+1}</span>
      <span class="lj-name">${r?esc(items[i]):"؟؟؟"}</span>
      <span class="lj-val">${listaValLabel(i)}</span></div>`;}).join("")}</div>`;
}
function judgeURL(roomId){return location.href.split("#")[0].split("?")[0]+"?judge="+roomId;}
function judgeQR(roomId,size){
  if(typeof qrcode!=="function"){
    ensureQR().then(ok=>{if(ok&&view==="question")renderQuestion();});
    return "";}
  try{const qr=qrcode(0,"M");qr.addData(judgeURL(roomId));qr.make();
    const cell=Math.max(2,Math.floor((size||320)/(qr.getModuleCount()+8)));
    return qr.createDataURL(cell,cell*4);}catch(e){return "";}
}
async function ensureListaRoom(q){
  if(qState.listaRoom||qState.listaCreating)return;
  qState.listaCreating=true;
  try{
    const {id}=await HabwahDB.createListaRoom({qid:q.id,text:q.text,
      items:(q.items||[]).slice(0,10),teams:game.teams.map(t=>t.name),
      scores:game.teams.map(t=>t.score),turn:game.turn,deadline:0});
    qState.listaRoom=id;
    qState.listaUnsub=await HabwahDB.listenListaRoom(id,(room,err)=>{
      if(err||!room||!qState||qState.listaRoom!==id)return;
      qState.judgeConnected=!!room.judgeConnected;
      qState.listaPhase=room.phase;qState.deadline=room.deadline||0;
      (room.revealed||[]).forEach(r=>{qState.revealed[r.i]=r;});
      if(Array.isArray(room.scores)&&room.scores.length===2){
        game.teams[0].score=room.scores[0];game.teams[1].score=room.scores[1];persistGame();}
      if(room.startedAt)qState.listaStartedAt=room.startedAt;
      if(room.phase==="playing"){
        qState.started=true;
        if(typeof room.turn==="number"&&room.turn!==game.turn){
          game.turn=room.turn;persistGame();}
        qState.remaining=Math.max(0,Math.ceil(((room.deadline||0)-Date.now())/1000))||30;
      }
      if(view==="question")renderQuestion();
      if(room.phase==="ended"&&view==="question")nav("answer");
    });
  }catch(e){qState.listaError="تعذّر إنشاء غرفة الحكم — تأكد من الإنترنت أو العب يدوياً من هذه الشاشة.";}
  qState.listaCreating=false;
  if(view==="question")renderQuestion();
}
function listaManualReveal(q,i){
  if(qState.revealed[i])return;
  qState.revealed[i]={i,team:game.turn};
  game.teams[game.turn].score+=LISTA_VALUES[i];
  game.turn=1-game.turn;qState.remaining=30;qState.deadline=0;
  persistGame();renderQuestion();
}

function startListaTimer(q){
  stopTimer();
  timer={sec:qState.remaining,running:true,mode:"down",phase:"lista",id:setInterval(async()=>{
    if(!timer.running||!qState)return;
    if(qState.deadline)qState.remaining=Math.max(0,Math.ceil((qState.deadline-Date.now())/1000));
    else qState.remaining=Math.max(0,qState.remaining-1);
    timer.sec=qState.remaining;
    const tp=$("#timer");if(tp)tp.textContent=fmt(qState.remaining);
    const el=$("#listaElapsed");
    if(el&&qState.listaStartedAt)el.textContent=fmt(Math.max(0,Math.floor((Date.now()-qState.listaStartedAt)/1000)));
    if(qState.remaining<=0&&qState.listaPhase==="playing"){
      game.turn=1-game.turn;qState.deadline=Date.now()+30000;qState.remaining=30;
      persistGame();toast("⏰ انتهى الوقت — الدور: "+game.teams[game.turn].name);
      if(qState.listaRoom)try{await HabwahDB.updateListaRoom(qState.listaRoom,
        {turn:game.turn,deadline:qState.deadline,scores:game.teams.map(t=>t.score)});}catch(e){}
      if(view==="question")renderQuestion();
    }},500)};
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
        `<span class="letter-tile ${ch===first?"highlight":""}"><i><b>${ch}</b></i></span>`).join("")}</div>`;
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
    const rows=wordtypeRows(q);
    if(rows.length)return `<div class="wt-rows">${rows.map(r=>`
      <div class="wt-row"><span class="kind-badge wt-kind">${esc(r.kind)}</span>
      <div class="word-tiles wt-tiles" dir="rtl">${[...r.word].map((ch,i)=>
        `<span class="word-tile ${r.missing.includes(i)?"missing":""}">${r.missing.includes(i)?"":esc(ch)}</span>`).join("")}</div></div>`).join("")}</div>`;
    // Legacy single-word question (ongoing/history games from before v158).
    const word=String(q.answer||"").replace(/\s/g,"");
    const missing=q.missing>=0?q.missing:Math.floor(word.length/2);
    return `<span class="kind-badge">${esc(q.kind||"كلمة")}</span>
      <p class="qtext">${esc(q.text)}</p>
      <div class="word-tiles" dir="rtl">${[...word].map((ch,i)=>
        `<span class="word-tile ${i===missing?"missing":""}">${i===missing?"؟":esc(ch)}</span>`).join("")}</div>
      <p class="muted">ما الحرف الناقص؟ وما الكلمة كاملة؟</p>${qMedia(q,"q")}`;
  }
  if(t==="lista"){
    if(!qState.started){
      ensureListaRoom(q);
      return `<div class="wala-card lista-intro"><h2>📋 اللستة</h2>
      <p class="qtext sj-q-text">${esc(q.text)}</p>
      <p class="muted">اختاروا حكماً محايداً يمسح الباركود بجوالـه، وهو وحده يرى الإجابات ويكشفها.
      10 خانات: +100 إلى +800 وخانتان سالبتان −200 و−300. لكل فريق 30 ثانية بالتناوب.</p>
      ${qState.listaRoom?`<img class="qr qr-inline" src="${judgeQR(qState.listaRoom,300)}" alt="QR الحكم">
      <p class="muted">${qState.judgeConnected?"✅ الحكم متصل — اضغط ابدأ":"⏳ بانتظار مسح الحكم للباركود…"}</p>`
      :`<p class="muted">${esc(qState.listaError||"جاري إنشاء غرفة الحكم…")}</p>`}
      <div class="row" style="justify-content:center">
        <button class="btn-ready" id="listaStart" ${qState.judgeConnected?"":"disabled"}>▶️ ابدأ</button>
        <button class="btn-teal" id="listaManual">اللعب يدوياً بدون حكم</button>
      </div></div>`;
    }
    return `<div class="wala-card lista-play"><h2>📋 اللستة</h2>
      <p class="qtext sj-q-text">${esc(q.text)}</p>
      <p class="muted">دور: <strong>${esc(game.teams[game.turn].name)}</strong> · ${qState.listaRoom?(qState.judgeConnected?"✅ الحكم متصل":"⏳ الحكم غير متصل"):"وضع يدوي"}</p>
      ${listaSlotsHTML(q,qState.revealed)}
      ${qState.listaRoom?"":`<div class="lista-manual">${(q.items||[]).slice(0,10).map((it,i)=>
        `<button data-lista-reveal="${i}" ${qState.revealed[i]?"disabled":""}>${i+1}. ${esc(it)} (${LISTA_VALUES[i]>0?"+":""}${LISTA_VALUES[i]})</button>`).join("")}
        <button class="btn-teal" id="listaWrong">الإجابة خاطئة وانتقال الدور</button></div>`}
      </div>`;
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
      <div class="sj-q-score">${esc(t.score)}</div>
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
    await save();closeModal();toast("تم إرسال بلاغ VAR ✓ يوصل لمالك حبوة");};
}
// ── اللستة: شاشة المضيف (باركود الحكم + التعليمات، ثم الخانات) ──
function renderListaQuestion(q,c){
  if(!qState.started)ensureListaRoom(q);
  const teamBar=(i)=>{
    const t=game.teams[i],turn=game.turn===i;
    const eye=`<span class="lh-eye ${turn?"on":""}" aria-hidden="true">👁</span>`;
    const name=`<span class="lh-team-name">${esc(t.name)}</span>`;
    const score=`<span class="lh-score">${t.score}</span>`;
    return `<div class="lh-team ${turn?"turn":""}">${i===0?eye+name+score:score+name+eye}</div>`;};
  const elapsed=qState.listaStartedAt
    ?fmt(Math.max(0,Math.floor((Date.now()-qState.listaStartedAt)/1000))):"00:00";
  const intro=`
    <div class="lh-intro">
      <ol class="lh-steps">
        <li><span>1</span>اختر شخص محايد (حكم) لتصوير الباركود</li>
        <li><span>2</span>يمكنكم اختيار شخص من الفريقين لا يشارك بالجواب</li>
        <li><span>3</span>هذا الشخص الذي سيقوم باختيار الجواب وإظهاره في اللعبة</li>
        <li><span>4</span>بعد تصوير الباركود اضغط ابدأ</li>
      </ol>
      <div class="lh-qr-col">
        <div class="lh-qr-circle">${qState.listaRoom
          ?`<img src="${judgeQR(qState.listaRoom,340)}" alt="باركود الحكم">`
          :`<p class="lh-qr-wait">${esc(qState.listaError||"جاري إنشاء غرفة الحكم…")}</p>`}</div>
        <span class="lh-q-pill">السؤال</span>
        <p class="lh-life-note">يوجد وسيلة مساعدة إظهار حرف يمكن<br>للفريق صاحب السؤال استخدامها</p>
        <button type="button" class="lh-letter" id="listaLetter" ${qState.listaHint?"disabled":""}>🚫 اكشف حرف</button>
        ${qState.listaHint?`<p class="lh-hint">${esc(qState.listaHint)}</p>`:""}
        <p class="lh-judge-state">${qState.judgeConnected?"🟢 الحكم متصل":"⏳ بانتظار مسح الحكم للباركود…"}</p>
      </div>
    </div>
    <button type="button" class="lh-start" id="listaStart" ${qState.judgeConnected?"":"disabled"}>ابدأ</button>
    <button type="button" class="lh-manual-link" id="listaManual">اللعب يدوياً بدون حكم</button>`;
  const playing=`
    <p class="lj-question lh-question">${esc(q.text)}</p>
    ${listaSlotsHTML(q,qState.revealed)}
    ${qState.listaRoom?"":`<div class="lj-answers lh-manual-grid">${LISTA_ORDER.map(i=>{
      const it=(q.items||[])[i];if(it===undefined)return"";
      return `<button type="button" data-lista-reveal="${i}" ${qState.revealed[i]?"disabled":""}
        class="lj-answer ${i>=8?"neg":""} ${qState.revealed[i]?"on":""}">
        <span class="lj-num">${i+1}</span><span class="lj-name">${esc(it)}</span>
        <span class="lj-val">${listaValLabel(i)}</span></button>`;}).join("")}</div>
      <button type="button" class="lj-wrong lh-wrong" id="listaWrong">⇄ الإجابة خاطئة وانتقال الدور</button>`}
    <div class="lh-play-foot">
      <button type="button" class="lh-letter" id="listaLetter" ${qState.listaHint?"disabled":""}>🚫 اكشف حرف</button>
      ${qState.listaHint?`<span class="lh-hint">${esc(qState.listaHint)}</span>`:""}
      <span class="lh-judge-state">${qState.listaRoom?(qState.judgeConnected?"🟢 الحكم متصل":"⏳ الحكم غير متصل"):"وضع يدوي"}</span>
      <button type="button" class="lh-answer-btn" id="showAnswer">الإجابة</button>
    </div>`;
  app.innerHTML=`<div class="lista-host-page">
    <header class="lh-top">
      <div class="lh-top-start">
        <img class="sj2-logo" src="assets/logo-orange.png" alt="حبوة">
        <span class="lh-judge-pill"><span class="lj-dot ${qState.judgeConnected?"":"off"}"></span>باركود الحكم <span aria-hidden="true">▦</span></span>
      </div>
      <div class="sj2-game-name">${esc(game.name||"حبوة")}</div>
      ${gameTopControls()}
    </header>
    <div class="lh-scores">${teamBar(0)}
      <div class="lh-timer-wrap">
        <div class="lj-timer lh-timer"><button type="button" id="timerToggle" aria-label="إيقاف/استئناف المؤقّت">${timer.running?"⏸":"▶"}</button>
          <span id="timer" role="timer">${fmt(qState.started?qState.remaining:30)}</span></div>
        <div class="lj-elapsed" id="listaElapsed">${elapsed}</div>
      </div>${teamBar(1)}
    </div>
    <section class="lh-frame" aria-label="اللستة">
      <span class="lh-cat-pill">${esc(c.name)}</span>
      ${qState.started?playing:intro}
    </section>
  </div>`;
  bindGameTopControls(()=>{qState=null;stopTimer();
    if(histDepth>0)history.back();else nav("board");});
  const toggle=$("#timerToggle");
  if(toggle)toggle.onclick=async()=>{
    if(!qState.started)return;
    timer.running=!timer.running;toggle.textContent=timer.running?"⏸":"▶";
    if(timer.running){qState.deadline=Date.now()+qState.remaining*1000;
      if(qState.listaRoom)try{await HabwahDB.updateListaRoom(qState.listaRoom,{deadline:qState.deadline});}catch(e){}}
  };
  const letter=$("#listaLetter");
  if(letter)letter.onclick=()=>{
    const i=(q.items||[]).slice(0,8).findIndex((_,j)=>!qState.revealed[j]);
    if(i<0)return;
    const first=String(q.items[i]).replace(/^(ال)/,"").trim()[0]||"";
    qState.listaHint="إجابة تبدأ بحرف: "+first;renderQuestion();};
  const start=$("#listaStart");
  if(start)start.onclick=async()=>{
    qState.listaStartedAt=Date.now();
    qState.deadline=Date.now()+30000;qState.remaining=30;
    // NOTE: do not send startedAt — published Firestore rules reject unknown
    // fields (hasOnly), which silently kept the judge in "waiting" phase.
    if(qState.listaRoom)try{await HabwahDB.updateListaRoom(qState.listaRoom,
      {phase:"playing",turn:game.turn,deadline:qState.deadline,
       scores:game.teams.map(t=>t.score)});}
    catch(e){toast("تعذّر بدء اللستة عند الحكم — تأكد من الإنترنت واضغط ابدأ مرة ثانية");
      renderQuestion();return;}
    qState.started=true;qState.listaPhase="playing";
    renderQuestion();startListaTimer(q);};
  const manual=$("#listaManual");
  if(manual)manual.onclick=()=>{
    qState.listaRoom=null;qState.started=true;qState.listaPhase="playing";
    qState.listaStartedAt=Date.now();qState.deadline=0;qState.remaining=30;
    renderQuestion();startListaTimer(q);};
  $$("[data-lista-reveal]").forEach(b=>b.onclick=()=>listaManualReveal(q,+b.dataset.listaReveal));
  const wrong=$("#listaWrong");
  if(wrong)wrong.onclick=()=>{
    game.turn=1-game.turn;qState.remaining=30;qState.deadline=0;
    persistGame();renderQuestion();};
  const ans=$("#showAnswer");if(ans)ans.onclick=()=>nav("answer");
  if(qState.started&&!timer.id)startListaTimer(q);
}
function renderQuestion(){
  if(!game||!current){nav("board");return;}
  const q=qById(current.qid);if(!q){toast("السؤال محذوف");nav("board");return;}
  const c=catById(current.catId),opp=game.teams[1-game.turn],cur=game.teams[game.turn];
  initQState(q,c);
  const t=qState.type,wala=t==="wala";
  if(t==="lista"){renderListaQuestion(q,c);return;}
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
    else if(t==="lista"&&qState.started){qState.deadline=Date.now()+30000;qState.remaining=30;renderQuestion();startListaTimer(q);}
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
  // اللستة مع الحكم
  const listaStart=$("#listaStart");if(listaStart)listaStart.onclick=async()=>{
    qState.started=true;qState.listaPhase="playing";
    qState.deadline=Date.now()+30000;qState.remaining=30;
    if(qState.listaRoom)try{await HabwahDB.updateListaRoom(qState.listaRoom,
      {phase:"playing",turn:game.turn,deadline:qState.deadline,
       scores:game.teams.map(t=>t.score)});}catch(e){}
    renderQuestion();startListaTimer(q);};
  const listaManual=$("#listaManual");if(listaManual)listaManual.onclick=()=>{
    qState.listaRoom=null;qState.started=true;qState.remaining=30;
    renderQuestion();startListaTimer(q);};
  $$("[data-lista-reveal]").forEach(b=>b.onclick=()=>listaManualReveal(q,+b.dataset.listaReveal));
  const listaWrong=$("#listaWrong");if(listaWrong)listaWrong.onclick=()=>{
    game.turn=1-game.turn;qState.remaining=30;persistGame();renderQuestion();startListaTimer(q);};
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
    else if(t==="lista"&&qState.started)startListaTimer(q);}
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
  if(t==="lista"){const all={};(q.items||[]).slice(0,10).forEach((_,i)=>{
      all[i]=(qState&&qState.revealed[i])||{i,team:0};});
    return listaSlotsHTML(q,all);}
  if(t==="blur")return q.qImage?`<img class="media" src="${esc(q.qImage)}" alt="الصورة واضحة">`:"";
  if(t==="nodots")return `<p class="muted">النص الأصلي بالنقاط:</p>`;
  if(t==="wordtypes"){
    const rows=wordtypeRows(q);
    if(rows.length)return `<div class="wt-rows">${rows.map(r=>`
      <div class="wt-row"><span class="kind-badge wt-kind">${esc(r.kind)}</span>
      <div class="word-tiles wt-tiles" dir="rtl">${[...r.word].map((ch,i)=>
        `<span class="word-tile ${r.missing.includes(i)?"filled":""}">${esc(ch)}</span>`).join("")}</div></div>`).join("")}</div>`;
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
  const q=qById(current.qid);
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
            ${esc(t.name)}<span>${esc(t.score)} نقطة</span></button>`).join("")}</div>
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
  if(qState&&qState.type==="lista"){
    if(qState.listaUnsub)try{qState.listaUnsub();}catch(e){}
    toast("انتهت اللستة — النقاط انحسبت أثناء اللعب");
  }else if(teamIndex>=0){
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
  S.history.unshift({id:game.id,name:game.name||"",date:game.date,cats:game.cats,board:game.board,trial:!!game.trial,
    teams:game.teams.map(t=>({name:t.name,score:t.score})),
    winner:winner?winner.name:"تعادل"});
  S.currentGame=null;save();nav("winner");
}
function renderWinner(){
  if(!game){nav("home");return;}
  const[a,b]=game.teams,winner=a.score===b.score?null:(a.score>b.score?a:b);
  const colors=["#ffc21c","#ff3d1a","#ff4d8d","#00c2a8","#2ea6ff"];
  app.innerHTML=`<div class="confetti">${Array.from({length:60},(_,i)=>
    `<i style="left:${Math.random()*100}%;background:${colors[i%5]};animation-delay:${Math.random()}s"></i>`).join("")}</div>
  <section class="winner"><div class="trophy">🏆</div>
    <h1>${winner?"فاز "+esc(winner.name)+" 🎉":"تعادل!"}</h1>
    <div class="grid two">${game.teams.map((t,i)=>`
      <article class="card ${i===0?"team-a":"team-b"}"><h2>${winner===t?"👑 ":""}${esc(t.name)}</h2>
      <p class="winner-score">${esc(t.score)}</p></article>`).join("")}</div>
    <div class="cta">${fsBtn()}<button class="btn-primary" id="againBtn">🔁 العب مرة ثانية</button>
    <button class="btn-ghost" data-nav="home">الخروج</button></div></section>`;
  $("#againBtn").onclick=()=>{if(!gateCheck())return;startSetup(game.cats,true,game.board);};
}


// Resume must never fail silently. A guest's saved game can reference
// public-content categories that are not in the local seed state yet
// (content.json overlay still loading / cache cleared), which used to
// make renderBoard throw on c.name and leave the history page as-is.
function mergePublicContentForGame(){
  const pub=window.HabwahDB&&HabwahDB.publicContent;
  if(!pub||isOwner())return;
  const catIds=new Set((S.categories||[]).map(c=>c.id));
  (pub.categories||[]).forEach(c=>{if(!catIds.has(c.id))S.categories.push({...c});});
  const qIds=new Set((S.questions||[]).map(q=>q.id));
  (pub.questions||[]).forEach(q=>{if(!qIds.has(q.id))S.questions.push({...q});});
}
async function resumeCurrentGame(){
  try{
    ensureState();
    const g=S.currentGame;
    if(!g||g.finished){toast("ما فيه لعبة جارية للاستئناف");renderHistory();return;}
    mergePublicContentForGame();
    if((g.cats||[]).some(id=>!catById(id))){
      // Overlay may not have arrived yet; fetch it, then merge again
      // (refreshPublicContent defers applying during a game, so the
      // explicit merge above/below is what unblocks the board).
      try{await HabwahDB.refreshPublicContent(false);}catch(e){}
      mergePublicContentForGame();
    }
    // Normalize possibly partial/legacy saved games.
    g.teams=Array.isArray(g.teams)?g.teams.slice(0,2):[];
    while(g.teams.length<2)g.teams.push({name:g.teams.length?"الفريق الثاني":"الفريق الأول",players:[],score:0,lifelines:[],usedLifelines:[]});
    g.teams.forEach((t,i)=>{t.name=t.name||(i?"الفريق الثاني":"الفريق الأول");
      t.score=Number(t.score)||0;
      if(!Array.isArray(t.lifelines))t.lifelines=[];
      if(!Array.isArray(t.usedLifelines))t.usedLifelines=[];});
    g.turn=g.turn===1?1:0;
    g.board=g.board&&typeof g.board==="object"?g.board:{};
    g.cats=(Array.isArray(g.cats)?g.cats:[]).filter(id=>Array.isArray(g.board[id])&&g.board[id].length);
    if(!g.cats.length){
      toast("تعذّر استئناف اللعبة: بيانات اللوحة ناقصة. ابدأ لعبة جديدة من الرئيسية.",5000);
      return;
    }
    game=g;S.currentGame=g;current=null;qState=null;
    nav("board");
  }catch(e){
    console.warn("Habwah resume failed:",e);
    toast("تعذّر استئناف اللعبة الحين — حدّث الصفحة وحاول مرة ثانية.",5000);
  }
}

// ── History ──────────────────────────────────────────────────────
let histSearch="";
function historyCardHTML(h,playCount,searchText){
  const chips=(h.cats||[]).map(id=>{const c=catById(id);
    return c?`<span class="hist-chip">${esc(c.icon||"❓")} ${esc(c.name)}</span>`
      :`<span class="hist-chip">❓ فئة محذوفة</span>`;}).join("");
  return `<article class="card hist-card" data-search="${esc(searchText)}">
    <div class="hist-card-head"><strong class="hist-name">${esc(h.name||"لعبة حبوة")}</strong>
    <span class="muted">عدد مرات اللعب: ${playCount}</span></div>
    <div class="hist-chips">${chips}</div>
    <p class="hist-meta">${(h.teams||[]).map(t=>esc(t.name)+" <strong>"+esc(t.score)+"</strong>").join(" × ")}
    ${h.winner?` · الفائز: ${esc(h.winner)}`:""}
    ${h.date?` · ${esc(new Date(h.date).toLocaleString("ar"))}`:""}</p>
    <button type="button" class="btn-primary hist-play" data-replay="${esc(h.id)}">العب</button>
  </article>`;
}
function renderHistory(){
  ensureState();
  const sig=h=>[...(h.cats||[])].sort().join(",");
  const counts={};S.history.forEach(h=>{counts[sig(h)]=(counts[sig(h)]||0)+1;});
  const cur=S.currentGame&&!S.currentGame.finished?S.currentGame:null;
  const curSearch=cur?((cur.name||"")+" "+(cur.cats||[]).map(id=>catById(id)?catById(id).name:"").join(" ")): "";
  app.innerHTML=`<div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button><h1 class="section-title">ألعابي</h1></div>
  <p class="muted">إعادة أي لعبة تستهلك لعبة من التجريبية أو رصيدك مثل لعبة جديدة — الاستئناف للعبة الجارية بس بدون خصم</p>
  <input id="histSearch" type="search" placeholder="🔎 ابحث باسم الفئة…" value="${esc(histSearch)}" class="hist-search">
  <div class="hist-list" style="margin-top:1rem">
  ${cur?`<article class="card hist-card hist-current" data-search="${esc(curSearch)}">
    <div class="hist-card-head"><strong class="hist-name">${esc(cur.name||"لعبة حبوة")}</strong>
    <span class="hist-live-badge">لعبة جارية</span></div>
    <div class="hist-chips">${(cur.cats||[]).map(id=>{const c=catById(id);
      return c?`<span class="hist-chip">${esc(c.icon||"❓")} ${esc(c.name)}</span>`:"";}).join("")}</div>
    <p class="hist-meta">${(cur.teams||[]).map(t=>esc(t.name||"فريق")+" <strong>"+(Number(t.score)||0)+"</strong>").join(" × ")}</p>
    <div class="row hist-actions"><button type="button" class="btn-primary hist-play" id="resumeBtn">▶️ استمرار</button>
    <button type="button" class="btn-ghost hist-play" id="restartCurBtn">🔁 إعادة</button></div>
  </article>`:""}
  ${S.history.map(h=>historyCardHTML(h,counts[sig(h)]||1,
      (h.name||"")+" "+(h.cats||[]).map(id=>catById(id)?catById(id).name:"").join(" "))).join("")
    ||(cur?"":'<p class="muted">لا ألعاب سابقة بعد</p>')}
  <p class="muted hist-empty hidden">لا ألعاب مطابقة للبحث</p>
  </div>`;
  const applySearch=()=>{
    let any=false;
    $$(".hist-card").forEach(card=>{
      const show=!histSearch||(card.dataset.search||"").includes(histSearch);
      card.style.display=show?"":"none";if(show)any=true;});
    const empty=$(".hist-empty");if(empty)empty.classList.toggle("hidden",any);};
  const search=$("#histSearch");
  if(search)search.oninput=e=>{histSearch=e.target.value.trim();applySearch();};
  applySearch();
  const r=$("#resumeBtn");if(r)r.onclick=()=>resumeCurrentGame();
  const rc=$("#restartCurBtn");if(rc)rc.onclick=()=>{if(!gateCheck())return;
    const g=S.currentGame;if(!g)return;
    const cats=[...new Set((g.cats||[]).filter(id=>catById(id)))];
    if(cats.length!==6)return toast("ما نقدر نعيد هاللعبة لأن فئاتها ناقصة");
    startSetup(cats,true,null,true);};
  $$("[data-replay]").forEach(b=>b.onclick=()=>{if(!gateCheck())return;
    const h=S.history.find(x=>x.id===b.dataset.replay);if(!h)return;
    const cats=[...new Set((h.cats||[]).filter(id=>catById(id)))];
    if(cats.length!==6)return toast("ما نقدر نعيد هاللعبة لأن فئاتها ناقصة");
    startSetup(cats,true,null,true);});
}

// ── Admin ────────────────────────────────────────────────────────
function renderAdmin(){
  if(!isOwner()){toast("لوحة التحكم للمالك فقط");renderHome();return;}
  ensureState();
  const tabs=[["questions","🗂️ أقسام الفئات"],["bulk","📦 استيراد جماعي"],
              ["ai","🤖 توليد AI"],["codes","🎟️ أكواد التفعيل"],
              ["reports","🚩 بلاغات VAR"+(S.reports.length?" ("+S.reports.length+")":"")],
              ["cloud","☁️ السحابة والنسخ"]];
  app.innerHTML=`<div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button><h1 class="section-title">لوحة التحكم</h1></div>
  <section class="card" id="publishBar" style="display:flex;gap:.8rem;align-items:center;justify-content:space-between;flex-wrap:wrap">
    ${publishBarHTML()}
  </section>
  <div class="tabs">${tabs.map(([id,label])=>`
    <button data-tab="${id}" class="${adminTab===id?"active":""}">${label}</button>`).join("")}</div>
  <div id="adminBody"></div>`;
  $$("[data-tab]").forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin();});
  bindPublishBtn();
  setTimeout(()=>bindUploads(),0);
  ({questions:adminQuestions,categories:adminCategories,bulk:adminBulk,ai:adminAI,codes:adminCodes,reports:adminReports,cloud:adminCloud}[adminTab]||adminQuestions)();
}
function publishBarHTML(){
  const pm=HabwahDB.publicMeta;
  const pmDate=pm&&pm.updatedAt
    ?new Date(pm.updatedAt).toLocaleString("ar-SA",{dateStyle:"medium",timeStyle:"short"}):"";
  const text=pm&&pm.status==="published"
    ?`🌍 منشور للكل ✓ آخر نشر: ${esc(pmDate)} · إصدار ${esc(pm.version)} · ${esc(pm.categories)} فئة / ${esc(pm.questions)} سؤال — أي تعديل هنا يوصل كل الحسابات والضيوف تلقائياً`
    :pm&&pm.status==="error"
    ?`⚠️ النشر للكل متعذّر الحين (${esc(pm.error||"")}) — تعديلاتك محفوظة بحسابك، جرّب النشر مرة ثانية`
    :`🌍 لسا ما نُشر المحتوى للكل — انشره عشان فئاتك وأسئلتك توصل كل الحسابات والضيوف`;
  return `<span>${text}</span>
    <button type="button" class="btn-primary" id="publishAllBtn">🌍 نشر للكل الآن</button>`;
}
function bindPublishBtn(){
  const btn=$("#publishAllBtn");if(!btn)return;
  btn.onclick=async()=>{
    btn.disabled=true;btn.textContent="جارٍ النشر للكل…";
    try{
      await save();
      const meta=await HabwahDB.publishPublicContent(true);
      toast("تم النشر للكل ✓ إصدار "+meta.version);
    }catch(err){
      toast(err&&err.code==="content-too-large"
        ?"المحتوى أكبر من حد النشر (100 فئة / 3000 سؤال)"
        :"تعذّر النشر للكل — تأكد من الإنترنت وحاول مرة ثانية");
    }
    updatePublishBar();};
}
function updatePublishBar(){
  const bar=$("#publishBar");if(!bar)return;
  bar.innerHTML=publishBarHTML();bindPublishBtn();
}
function catOptions(sel){return S.categories.map(c=>
  `<option value="${c.id}" ${c.id===sel?"selected":""}>${esc(c.icon||"")} ${esc(c.name)}</option>`).join("");}
// ── Admin: category sections (each category separate) ────────────
// Overview = one card per category. Opening a card shows ONLY that
// category: its image/settings, add-question form prefilled with it,
// search + points filter inside it, and its questions as cards with
// image/video previews, edit/delete/QR.
let adminCatSearch="", adminPoints="all", adminEditingCat=null;
function adminMediaBadges(q){
  return [q.qImage&&"🖼️ صورة سؤال",q.qVideo&&"🎬 فيديو سؤال",q.qAudio&&"🔊 صوت سؤال",
    q.aImage&&"🖼️ صورة إجابة",q.aVideo&&"🎬 فيديو إجابة",q.aAudio&&"🔊 صوت إجابة"]
    .filter(Boolean).map(t=>`<span class="admin-badge">${t}</span>`).join(" ");
}
function adminThumb(q){
  const img=q.qImage||q.aImage;
  if(img)return `<img class="admin-q-thumb" src="${esc(safeURL(img))}" alt="" loading="lazy"
    onerror="this.outerHTML='<span class=admin-q-thumb-ph>🖼️</span>'">`;
  if(q.qVideo||q.aVideo)return `<span class="admin-q-thumb-ph">🎬</span>`;
  if(q.qAudio||q.aAudio)return `<span class="admin-q-thumb-ph">🔊</span>`;
  return `<span class="admin-q-thumb-ph">❓</span>`;
}
function adminQuestions(){
  // No category open yet → category sections overview.
  if(adminCat==="all"||!catById(adminCat))return adminCategorySections();
  return adminCategorySection(catById(adminCat));
}
function adminCategorySections(){
  const term=adminCatSearch.trim();
  const cats=S.categories.filter(c=>!term||c.name.includes(term)||(c.group||"").includes(term));
  $("#adminBody").innerHTML=`
  <section class="card admin-cat-head">
    <h3>🗂️ أقسام الفئات — كل فئة لحالها</h3>
    <p class="muted">اختر فئة (مثل باب الحارة أو ولا كلمة) عشان تعدّل أسئلتها وصورها وفيديوهاتها وتضيف عليها براحتك، بدون ما تختلط بباقي الفئات.</p>
    <div class="row">
      <input id="adminCatSearch" type="search" placeholder="🔎 بحث عن فئة…" value="${esc(adminCatSearch)}" style="max-width:340px">
      <span class="muted">${cats.length} فئة · ${S.questions.length} سؤال</span>
      <button type="button" class="btn-primary" id="adminAddCatBtn" style="padding:.6rem 1.4rem">➕ فئة جديدة</button>
    </div>
  </section>
  <div id="adminNewCat"></div>
  <div class="grid cats admin-cat-grid">${cats.map(c=>{const qs=qsOf(c.id);
    const by=p=>qs.filter(q=>+q.points===p).length;
    const media=qs.filter(q=>q.qImage||q.aImage).length;
    const vids=qs.filter(q=>q.qVideo||q.aVideo).length;
    return `<article class="card cat-card admin-cat-card">${catArt(c,"cat-card-art")}
    <div class="body"><strong>${esc(c.icon||"")} ${esc(c.name)}</strong><br>
    <span class="muted">${esc(c.group||"عامة")}${catType(c)!=="standard"?" · "+esc(SPECIAL_LABELS[catType(c)]||"خاصة"):""}</span><br>
    <span class="muted">${qs.length} سؤال · 200×${by(200)} · 400×${by(400)} · 600×${by(600)}</span><br>
    <span class="muted">🖼️ ${media} بصورة${vids?" · 🎬 "+vids+" بفيديو":""}</span>
    <div class="row" style="justify-content:center;margin-top:.6rem">
      <button type="button" class="btn-primary" data-open-cat="${esc(c.id)}" style="padding:.55rem 1.3rem">فتح القسم ✏️</button>
    </div></div></article>`;}).join("")||'<p class="muted">ما فيه فئة بهالاسم</p>'}</div>`;
  const search=$("#adminCatSearch");
  search.oninput=e=>{adminCatSearch=e.target.value;
    clearTimeout(e.target._h);e.target._h=setTimeout(()=>{adminCategorySections();
      const el=$("#adminCatSearch");el.focus();
      el.setSelectionRange(el.value.length,el.value.length);},300);};
  $$("[data-open-cat]").forEach(b=>b.onclick=()=>{
    adminCat=b.dataset.openCat;adminSearch="";adminPoints="all";adminEditingCat=null;
    adminQuestions();window.scrollTo(0,0);});
  $("#adminAddCatBtn").onclick=()=>{
    $("#adminNewCat").innerHTML=adminCatFormHTML(null);
    bindAdminCatForm(null);bindUploads($("#adminNewCat"));
    $("#adminNewCat").scrollIntoView({behavior:"smooth"});};
}
function adminCatFormHTML(c){
  return `<section class="card" style="margin:1rem 0"><h3>${c?"✏️ تعديل فئة: "+esc(c.name):"➕ إضافة فئة جديدة"}</h3>
  <form id="catForm"><div class="grid two">
    <label>الاسم<input name="name" required placeholder="مثال: ولا كلمة" value="${esc(c?c.name:"")}"></label>
    <label>أيقونة<input name="icon" placeholder="🤫" value="${esc(c?c.icon||"":"")}"></label>
    <label>المجموعة<input name="group" placeholder="عامة / خاصة / أطفال" value="${esc(c?c.group||"عامة":"عامة")}"></label>
    <label>نوع الفئة<select name="type">
      <option value="standard" ${c&&catType(c)==="standard"?"selected":""}>عادية</option>
      ${Object.entries(SPECIAL_LABELS).map(([v,l])=>
        `<option value="${v}" ${c&&catType(c)===v?"selected":""}>${l}</option>`).join("")}</select></label>
    ${mediaField("image","صورة الفئة","image")}</div>
    ${c&&c.image?`<p class="muted">الصورة الحالية:</p><img class="admin-cat-preview" src="${esc(safeURL(c.image))}" alt="">`:""}
    <div class="row" style="margin-top:1rem">
      <button class="btn-primary">💾 ${c?"حفظ تعديل الفئة":"حفظ الفئة"}</button>
      <button type="button" class="btn-ghost" id="catFormCancel">إلغاء</button></div>
  </form></section>`;
}
function bindAdminCatForm(c){
  const form=$("#catForm");if(!form)return;
  if(c&&form.elements.image)form.elements.image.value=c.image||"";
  $("#catFormCancel").onclick=()=>{adminEditingCat=null;adminQuestions();};
  form.onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));
    if(c){Object.assign(c,f);toast("تم تحديث الفئة ✓");}
    else{f.id=uid("cat");S.categories.push(f);adminCat=f.id;toast("تمت إضافة الفئة ✓");}
    adminEditingCat=null;await save();adminQuestions();};
}
function adminCategorySection(c){
  const all=qsOf(c.id);
  const term=adminSearch.trim();
  const list=all.filter(q=>(adminPoints==="all"||+q.points===+adminPoints)&&
    (!term||(q.text+" "+q.answer+" "+(q.name||"")).includes(term)))
    .slice().sort((a,b)=>(+a.points)-(+b.points));
  const by=p=>all.filter(q=>+q.points===p).length;
  $("#adminBody").innerHTML=`
  <section class="card admin-cat-head">
    <div class="row spread">
      <button type="button" class="back-btn" id="adminBackCats">› كل الفئات</button>
      <div class="row">
        <button type="button" id="adminEditCat">✏️ تعديل الفئة وصورتها</button>
        <button type="button" id="adminDelCat">🗑️ حذف الفئة</button>
      </div>
    </div>
    <div class="admin-cat-title">${catArt(c,"admin-cat-art")}
      <div><h3>${esc(c.icon||"")} ${esc(c.name)}</h3>
      <p class="muted">${esc(c.group||"عامة")}${catType(c)!=="standard"?" · "+esc(SPECIAL_LABELS[catType(c)]||"خاصة"):""}
      · ${all.length} سؤال (200×${by(200)} · 400×${by(400)} · 600×${by(600)})
      · 🖼️ ${all.filter(q=>q.qImage||q.aImage).length} بصورة
      · 🎬 ${all.filter(q=>q.qVideo||q.aVideo).length} بفيديو</p></div>
    </div>
    <div class="row" style="margin-top:.6rem">
      <label style="flex:1;min-width:220px">الانتقال لفئة ثانية
        <select id="adminCatJump">${catOptions(c.id)}</select></label>
    </div>
  </section>
  <div id="adminEditCatBox">${adminEditingCat===c.id?adminCatFormHTML(c):""}</div>
  <section class="card" style="margin-top:1rem"><h3 id="qFormTitle">➕ إضافة سؤال في «${esc(c.name)}»</h3>
    <form id="qForm"><input type="hidden" name="id">
    <div class="grid two">
      <label>الفئة<select name="categoryId">${catOptions(c.id)}</select></label>
      <label>النقاط<select name="points">${[200,400,600,3600].map(p=>`<option>${p}</option>`).join("")}</select></label>
      <label>السؤال<input name="text" required placeholder="نص السؤال"></label>
      <label>الإجابة<input name="answer" required placeholder="نص الإجابة"></label>
      <label>الاسم في QR (ولا كلمة)<input name="name" placeholder="مثال: اسم اللاعب"></label>
      <label>نوع خاص (اتركه فارغاً ليتبع الفئة)<select name="type">
        <option value="">حسب الفئة</option>
        ${Object.entries(SPECIAL_LABELS).map(([v,l])=>`<option value="${v}">${l}</option>`).join("")}
        <option value="standard">عادي</option></select></label>
      <label>عناصر ترتيب/لستة، أو كلمات جماد نبات إنسان بصيغة: النوع|الكلمة|مواضع الحروف الناقصة (سطر لكل كلمة)<textarea name="itemsText" placeholder="العنصر الأول&#10;الثاني&#10;حيوان|حصان|0,3"></textarea></label>
      <label>حروف: الحرف الأول<input name="letter" maxlength="2" placeholder="ر"></label>
      <label>جماد/نبات/إنسان: النوع<input name="kind" list="kindList" placeholder="إنسان / حيوان / جماد / نبات / بلاد"><datalist id="kindList">
        <option value="إنسان"></option><option value="حيوان"></option><option value="جماد"></option><option value="نبات"></option><option value="بلاد"></option></datalist></label>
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
    <input id="adminSearch" type="search" placeholder="🔎 بحث داخل «${esc(c.name)}»…" value="${esc(adminSearch)}" style="max-width:340px">
    <div class="tabs" style="margin:0">${[["all","الكل"],[200,"200"],[400,"400"],[600,"600"],[3600,"3600"]]
      .map(([v,l])=>`<button type="button" data-points="${v}" class="${String(adminPoints)===String(v)?"active":""}">${l}</button>`).join("")}</div>
    <span class="muted">${list.length} من ${all.length} سؤال</span></div>
  <div class="admin-q-list">${list.map(q=>`
    <article class="card admin-q-card">${adminThumb(q)}
      <div class="admin-q-main">
        <div class="row"><span class="admin-badge admin-pts">${esc(q.points)} نقطة</span>${adminMediaBadges(q)}
        ${q.name?`<span class="admin-badge">QR: ${esc(q.name)}</span>`:""}</div>
        <p class="admin-q-text">${esc(q.text)}</p>
        <p class="muted">الإجابة: <strong>${esc(q.answer)}</strong></p>
        ${(q.items&&q.items.length)?`<p class="muted">${q.items.map(esc).join(" · ")}</p>`:""}
      </div>
      <div class="admin-q-actions">
        <button type="button" data-edit-q="${esc(q.id)}">✏️ تعديل</button>
        ${isWalaQuestion(q,c)?`<button type="button" data-qr-q="${esc(q.id)}">📱 QR</button>`:""}
        <button type="button" data-del-q="${esc(q.id)}">🗑️ حذف</button>
      </div>
    </article>`).join("")||'<section class="card"><p class="muted">ما فيه أسئلة مطابقة هنا — أضف سؤالاً من النموذج فوق.</p></section>'}
  </div>`;
  bindUploads($("#adminBody"));
  if(adminEditingCat===c.id)bindAdminCatForm(c);
  $("#adminBackCats").onclick=()=>{adminCat="all";adminSearch="";adminPoints="all";
    adminEditingCat=null;adminQuestions();window.scrollTo(0,0);};
  $("#adminCatJump").onchange=e=>{adminCat=e.target.value;adminSearch="";
    adminPoints="all";adminEditingCat=null;adminQuestions();window.scrollTo(0,0);};
  $("#adminEditCat").onclick=()=>{adminEditingCat=adminEditingCat===c.id?null:c.id;
    adminQuestions();
    const box=$("#adminEditCatBox");if(box)box.scrollIntoView({behavior:"smooth"});};
  $("#adminDelCat").onclick=async()=>{
    if(!await askConfirm("حذف فئة «"+c.name+"» وكل أسئلتها ("+all.length+")؟"))return;
    S.categories=S.categories.filter(x=>x.id!==c.id);
    S.questions=S.questions.filter(q=>q.categoryId!==c.id);
    adminCat="all";adminEditingCat=null;await save();toast("تم حذف الفئة");adminQuestions();};
  $$("[data-points]").forEach(b=>b.onclick=()=>{
    adminPoints=b.dataset.points==="all"?"all":+b.dataset.points;adminQuestions();});
  $("#adminSearch").oninput=e=>{adminSearch=e.target.value;
    clearTimeout(e.target._h);e.target._h=setTimeout(()=>{adminQuestions();
      const el=$("#adminSearch");el.focus();
      el.setSelectionRange(el.value.length,el.value.length);},350);};
  $("#qReset").onclick=()=>adminQuestions();
  $("#qForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));f.points=+f.points;
    f.items=(f.itemsText||"").split("\n").map(x=>x.trim()).filter(Boolean);delete f.itemsText;
    f.missing=parseInt(f.missing,10);if(isNaN(f.missing))f.missing=-1;
    if(!f.type)f.type=catType(catById(f.categoryId));
    if(f.id){const old=S.questions.find(q=>q.id===f.id);
      if(old)Object.assign(old,f);toast("تم تحديث السؤال ✓");}
    else{f.id=uid("q");S.questions.push(f);toast("تمت إضافة السؤال في «"+c.name+"» ✓");}
    adminCat=f.categoryId;await save();adminQuestions();};
  $$("[data-edit-q]").forEach(b=>b.onclick=()=>{
    const q=S.questions.find(x=>x.id===b.dataset.editQ);if(!q)return;
    const form=$("#qForm");
    Object.entries(q).forEach(([k,v])=>{if(form.elements[k])form.elements[k].value=v??"";});
    if(form.elements.itemsText)form.elements.itemsText.value=(q.items||[]).join("\n");
    $("#qFormTitle").textContent="✏️ تعديل سؤال في «"+c.name+"»";
    form.scrollIntoView({behavior:"smooth"});
    if(form.elements.text)form.elements.text.focus();});
  $$("[data-qr-q]").forEach(b=>b.onclick=()=>showQR(S.questions.find(x=>x.id===b.dataset.qrQ)));
  $$("[data-del-q]").forEach(b=>b.onclick=async()=>{
    const q=S.questions.find(x=>x.id===b.dataset.delQ);
    if(!await askConfirm("حذف هذا السؤال؟\n"+(q?q.text:"")))return;
    S.questions=S.questions.filter(x=>x.id!==b.dataset.delQ);
    await save();toast("تم حذف السؤال");adminQuestions();});
}
function adminCategories(){
  adminCat="all";adminTab="questions";renderAdmin();
}
function parseBulk(raw,fallbackCat){
  raw=raw.trim();if(!raw)return[];
  if(raw.startsWith("[")||raw.startsWith("{")){
    const data=JSON.parse(raw);const arr=Array.isArray(data)?data:(data.questions||[]);
    return arr.map(r=>({category:r.category||r.categoryId||fallbackCat,points:+r.points||200,
      text:r.text||r.question||"",answer:r.answer||"",name:r.name||"",
      qImage:r.qImage||r.image||"",qVideo:r.qVideo||r.video||"",qAudio:r.qAudio||r.audio||"",
      aImage:r.aImage||"",aVideo:r.aVideo||"",aAudio:r.aAudio||"",letter:r.letter||"",type:r.type||"",items:r.items||[],kind:r.kind||"",categoryImage:r.categoryImage||"",categoryIcon:r.categoryIcon||""})).filter(r=>r.text&&r.answer);}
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
  const seen=new Set(S.questions.map(q=>q.categoryId+"|"+qPrint(q)));
  for(const r of rows){
    let cat=S.categories.find(c=>c.id===r.category||c.name===r.category);
    if(!cat){cat={id:uid("cat"),name:String(r.category||"فئة جديدة"),icon:r.categoryIcon||"❓",image:r.categoryImage||"",type:r.type||"standard"};S.categories.push(cat);}
    if(r.categoryImage&&!cat.image)cat.image=r.categoryImage;if(r.categoryIcon)cat.icon=r.categoryIcon;
    const key=cat.id+"|"+qPrint(r);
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
function genCode(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols, no look-alikes
  const buf=new Uint32Array(12);crypto.getRandomValues(buf);
  let out="HABWA-";
  for(let i=0;i<12;i++)out+=chars[buf[i]%chars.length]; // 60 bits entropy
  return out;
}
function codeDate(v){
  if(!v)return "—";
  const d=v.seconds?new Date(v.seconds*1000):new Date(v);
  return isNaN(d)?"—":d.toLocaleString("ar");
}
function adminCodes(){
  ensureState();
  if(!isOwner()){
    $("#adminBody").innerHTML=`<section class="card"><h3>🎟️ رصيد الألعاب</h3>
    ${trialNoticeHTML()}
    <p>رصيدك الحالي: <strong>${balance()??0}</strong> لعبة.
    أكواد التفعيل يصدرها مالك حبوة بعد الشراء عبر واتساب، وتُسترد مرة وحدة وترتبط بحسابك.</p>
    <div class="row"><button class="btn-primary" id="myRedeem">تفعيل كود</button>
    <button class="btn-teal" id="myPackages">شراء باقة</button></div></section>
    <section class="card" style="margin-top:1rem"><h3>📜 الأسئلة الملعوبة</h3>
    <p class="muted">${S.played.length} سؤال استُخدم سابقاً.</p>
    <button id="resetPlayed">تصفير سجل الأسئلة الملعوبة</button></section>`;
    $("#myRedeem").onclick=()=>openActivation();
    $("#myPackages").onclick=()=>openPackages(false);
    $("#resetPlayed").onclick=async()=>{S.played=[];await save();toast("تم تصفير السجل");adminCodes();};
    return;
  }
  $("#adminBody").innerHTML=`<section class="card"><h3>🎟️ أكواد التفعيل المشتركة (المالك)</h3>
  <p class="muted">ولّد كوداً حسب الباقة وارسله للعميل بعد الدفع اليدوي عبر واتساب.
  الكود يُسترد مرة وحدة من حساب العميل ويضيف ألعاب الباقة لرصيده.
  الباقات: ${HABWAH_PACKAGES.map(x=>esc(x.name)+" "+x.price+" ر.س").join(" · ")}.</p>
  <form id="sharedCodeForm"><div class="grid two">
    <label>الباقة<select name="games">${HABWAH_PACKAGES.map(x=>
      `<option value="${x.games}">${esc(x.name)} — ${x.price} ر.س</option>`).join("")}</select></label>
    <label>الكود (اتركه فاضياً للتوليد التلقائي)<input name="code" placeholder="HABWA-XXXXXXXXXXXX" autocomplete="off"></label></div>
    <button class="btn-primary" style="margin-top:1rem">➕ توليد كود تفعيل</button></form>
  <div id="sharedCodesList" style="margin-top:1rem"><p class="muted">جارٍ تحميل الأكواد المشتركة…</p></div>
  </section>
  <section class="card" style="margin-top:1rem"><h3>أكواد محلية قديمة (${S.activation.codes.length})</h3>
  <label class="row"><input type="checkbox" id="actEnabled" ${S.activation.enabled?"checked":""} style="width:auto">
  تفعيل شرط الكود المحلي (وضع قديم)</label>
  ${S.activation.codes.map(c=>`<div class="row spread" style="border-bottom:1px solid #ffffff1c;padding:.6rem 0">
    <span><strong dir="ltr">${esc(c.code)}</strong> · المتبقي ${c.remaining} من ${c.uses}</span>
    <span class="row"><button data-copy-code="${esc(c.code)}">نسخ الكود</button>
    <button data-del-code="${esc(c.code)}">🗑️ حذف الكود</button></span></div>`).join("")
    ||'<p class="muted">لا أكواد محلية.</p>'}
  </section>
  <section class="card" style="margin-top:1rem"><h3>📜 الأسئلة الملعوبة</h3>
  <p class="muted">${S.played.length} سؤال استُخدم سابقاً — تُفضّل الأسئلة الجديدة عند إنشاء لعبة.</p>
  <button id="resetPlayed">تصفير سجل الأسئلة الملعوبة</button></section>`;
  const renderShared=(codes,err)=>{
    const box=$("#sharedCodesList");if(!box)return;
    if(err){box.innerHTML=`<p class="muted">تعذّر تحميل الأكواد المشتركة (${esc(err.code||err.message||"")}) —
      غالباً قواعد Firestore للأكواد لم تُنشر بعد. الأكواد المحلية تحت ما زالت تعمل.</p>`;return;}
    box.innerHTML=`<h4>الأكواد المشتركة (${codes.length})</h4>`+(codes.map(c=>`
      <div class="row spread" style="border-bottom:1px solid #ffffff1c;padding:.6rem 0;flex-wrap:wrap;gap:.5rem">
      <span><strong dir="ltr">${esc(c.code)}</strong> · ${c.games} لعبة ·
      ${c.status==="redeemed"?`✅ مسترد بواسطة ${esc(c.redeemedEmail||c.redeemedBy||"")} · ${codeDate(c.redeemedAt)}`
        :c.status==="disabled"?"⛔ موقوف":"🟢 غير مستخدم"}</span>
      <span class="row"><button data-copy-code="${esc(c.code)}">نسخ الكود</button>
      ${c.status==="unused"?`<button data-disable-shared="${esc(c.code)}">إيقاف</button>
      <button data-del-shared="${esc(c.code)}">🗑️ حذف</button>`:""}</span></div>`).join("")
      ||'<p class="muted">لا أكواد مشتركة بعد.</p>');
    bindCodeButtons();
  };
  const loadShared=async()=>{
    try{renderShared(await HabwahDB.listSharedCodes());}
    catch(e){renderShared(null,e);}};
  const bindCodeButtons=()=>{
    $$("[data-copy-code]").forEach(b=>b.onclick=async()=>{
      try{await navigator.clipboard.writeText(b.dataset.copyCode);toast("تم نسخ الكود");}
      catch(e){toast(b.dataset.copyCode);}});
    $$("[data-del-shared]").forEach(b=>b.onclick=async()=>{
      if(!await askConfirm("حذف الكود غير المستخدم؟"))return;
      try{await HabwahDB.deleteSharedCode(b.dataset.delShared);toast("تم حذف الكود");loadShared();}
      catch(e){toast("تعذّر الحذف: "+(e.code||e.message));}});
    $$("[data-disable-shared]").forEach(b=>b.onclick=async()=>{
      try{await HabwahDB.disableSharedCode(b.dataset.disableShared);toast("تم إيقاف الكود");loadShared();}
      catch(e){toast("تعذّر الإيقاف: "+(e.code||e.message));}});
  };
  bindCodeButtons();loadShared();
  $("#sharedCodeForm").onsubmit=async e=>{e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));
    const code=(f.code||"").trim().toUpperCase()||genCode();
    if(!/^[A-Z0-9-]{10,32}$/.test(code))return toast("الكود لازم يكون 10 أحرف/أرقام على الأقل");
    try{
      await HabwahDB.createSharedCode(code,+f.games||1);
      toast("تم توليد الكود: "+code);
      try{await navigator.clipboard.writeText(code);}catch(_){}
      loadShared();
    }catch(err){
      toast(err&&err.code==="code-exists"?"هذا الكود موجود مسبقاً"
        :"تعذّر توليد الكود ("+((err&&err.code)||"")+") — تأكد من نشر قواعد Firestore");
    }};
  $("#actEnabled").onchange=async e=>{S.activation.enabled=e.target.checked;await save();
    toast(S.activation.enabled?"تم تفعيل شرط الكود المحلي":"أُلغي شرط الكود المحلي");};
  $$("[data-del-code]").forEach(b=>b.onclick=async()=>{
    if(!await askConfirm("حذف الكود المحلي؟"))return;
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
  if(clear)clear.onclick=async()=>{if(!await askConfirm("مسح كل بلاغات VAR؟"))return;
    S.reports=[];await save();renderAdmin();};
}
function adminCloud(){
  $("#adminBody").innerHTML=`<section class="card"><h3>☁️ البيانات والسحابة</h3>
  <p>المزوّد الحالي: <strong>${esc(HabwahDB.adapter.name)}</strong> ·
  ${S.categories.length} فئة · ${S.questions.length} سؤال · ${S.history.length} لعبة سابقة</p>
  <p class="muted">متصل بـ Firebase: بياناتك تُحفظ في Firestore في مستند حسابك
  ‏(<code>${isOwner()?"habwah_web/state":"habwah_users/حسابك"}</code>) وتتزامن عند كل حفظ.
  كل حساب مستقل عن غيره. بدون تسجيل دخول أو عند انقطاع النت يعمل التطبيق من
  النسخة المحلية الخاصة بحسابك ويزامن لاحقاً. الوسائط تُحفظ روابطها على الأسئلة.</p>
  <div class="row"><button class="btn-teal" id="exportBtn">⬇️ تصدير نسخة احتياطية JSON</button>
  <label class="btn-ghost" style="padding:.7rem 1.1rem;border-radius:14px;cursor:pointer">⬆️ استيراد نسخة
    <input type="file" id="importFile" accept=".json" hidden></label>
  <button id="resetBtn" style="background:#5c1220">↺ إعادة البيانات التجريبية</button></div></section>`;
  $("#exportBtn").onclick=()=>{const blob=new Blob([JSON.stringify(S,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);
    a.download="habwah-backup.json";a.click();URL.revokeObjectURL(a.href);};
  $("#importFile").onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());
      if(!Array.isArray(data.categories)||!Array.isArray(data.questions))throw new Error("صيغة غير صحيحة");
      if(!isOwner()){ // imported backup must never mint trial/credit/codes
        ensureState();
        data.trialGamesLeft=S.trialGamesLeft;data.creditGames=S.creditGames;
        data.redeemedCodes=S.redeemedCodes;data.trial=S.trial;data.credit=S.credit;
        data.activation={enabled:false,codes:[]};}
      S=data;HabwahDB.state=S;ensureState();await save();toast("تم استيراد النسخة الاحتياطية");renderAdmin();
    }catch(err){toast("فشل الاستيراد: "+err.message);}};
  $("#resetBtn").onclick=async()=>{if(!await askConfirm("استبدال كل البيانات بالتجريبية؟"))return;
    S=await HabwahDB.reset().then(()=>HabwahDB.state);toast("تمت الإعادة");renderAdmin();};
}

// ── Header account + Firebase auth UI ────────────────────────────
// Registration/sign-in: Google + email/password (verification message
// goes to email). No phone OTP; phone is an optional profile field.
let accountTab="profile";
let authState={mode:"signin",msg:"",name:"",email:"",phone:"",country:"+966",terms:false,done:""};
function googleUser(detail){
  if(detail&&detail.user)return detail.user;
  return currentUser();
}
function profileName(user){
  ensureState();const pr=S.profile||{};
  const edited=[pr.firstName,pr.lastName].filter(Boolean).join(" ").trim();
  return edited||(user&&(user.displayName||user.email||user.phoneNumber))||"ضيف حبوة";
}
function avatarHTML(user,cls){
  ensureState();const src=safeURL((S.profile&&S.profile.avatar)||(user&&user.photoURL)||"");
  if(src)return `<img class="${cls||"hdr-avatar"}" src="${esc(src)}" alt="">`;
  return `<span class="${cls||"hdr-avatar"} hdr-avatar-fallback" aria-hidden="true">👤</span>`;
}
function termsAcceptedLocal(){
  try{return localStorage.getItem("habwah_terms_accepted")===TERMS_VERSION;}catch(e){return false;}
}
function markTermsAcceptedLocal(){
  try{localStorage.setItem("habwah_terms_accepted",TERMS_VERSION);}catch(e){}
}
async function recordTermsAcceptance(){
  markTermsAcceptedLocal();
  ensureState();
  if(S.profile.termsVersion!==TERMS_VERSION){
    S.profile.termsVersion=TERMS_VERSION;
    S.profile.termsAcceptedAt=new Date().toISOString();
    await save();
  }
}
function termsExtra(){return {termsVersion:TERMS_VERSION,termsAcceptedAt:new Date().toISOString()};}
function authErrorArabic(e){
  const code=(e&&e.code)||"";
  const map={
    "auth/email-already-in-use":"هذا البريد مسجّل من قبل — سجّل دخولك أو استعد كلمة المرور",
    "auth/invalid-email":"صيغة البريد الإلكتروني غير صحيحة",
    "auth/weak-password":"كلمة المرور ضعيفة — "+PASSWORD_HINT,
    "auth/user-not-found":"ما لقينا حساب بهذا البريد — أنشئ حساباً جديداً",
    "auth/wrong-password":"كلمة المرور غير صحيحة",
    "auth/invalid-credential":"البريد أو كلمة المرور غير صحيحة",
    "auth/too-many-requests":"محاولات كثيرة — انتظر شوي وحاول مرة ثانية",
    "auth/popup-closed-by-user":"أُغلقت نافذة تسجيل الدخول قبل إكمالها",
    "auth/popup-blocked":"المتصفح منع النافذة المنبثقة — اسمح بها وحاول مرة ثانية",
    "auth/network-request-failed":"تعذّر الاتصال — تأكد من الإنترنت وحاول مرة ثانية",
    "auth/operation-not-allowed":"تسجيل الدخول بالبريد غير مفعّل بعد من الإدارة",
    "auth/requires-recent-login":"لأمان حسابك سجّل دخولك مرة ثانية ثم أعد المحاولة"};
  return map[code]||("تعذّرت العملية"+(code?" ("+code+")":"")+" — حاول مرة ثانية");
}
function renderVerifyBanner(user){
  let bar=$("#verifyBanner");
  const need=user&&(user.providerIds||[]).includes("password")&&!user.emailVerified;
  if(!need){if(bar)bar.remove();return;}
  if(!bar){
    bar=document.createElement("div");bar.id="verifyBanner";bar.className="verify-banner";
    const header=document.querySelector(".topbar");
    header.after(bar);
  }
  bar.innerHTML=`<span>📧 بريدك غير مؤكّد بعد — أرسلنا رسالة تحقق إلى
    <strong dir="ltr">${esc(user.email||"")}</strong>. أكّد بريدك عشان تبدأ لعبتك التجريبية المجانية وما يضيع حسابك.</span>
    <button type="button" id="resendVerifyBtn">إعادة إرسال رسالة التحقق</button>`;
  $("#resendVerifyBtn").onclick=async e=>{
    e.target.disabled=true;
    try{await HabwahDB.resendVerification();
      toast("أرسلنا رسالة تحقق جديدة إلى بريدك 📧");}
    catch(err){toast(authErrorArabic(err));e.target.disabled=false;}};
}
function renderAuth(detail){
  const area=$("#authArea"),badge=$("#cloudBadge");
  if(!area)return;
  const user=googleUser(detail);
  const sync=detail?detail.syncStatus:HabwahDB.syncStatus;
  if(badge)badge.textContent=!user?(HabwahDB.publicContent?"☁️ زائر":"👤 زائر")
    :sync==="local-only"?"☁️ محلي فقط":sync==="synced"?"☁️ متزامن":"☁️ حسابي";
  const buy=$("#buyBtn");
  if(buy)buy.innerHTML=(!isOwner()&&trialLeft()>0)
    ?`لعبة تجريبية مجانية<span class="buy-plus" aria-hidden="true">🎁</span>`
    :`اشتر لعبة جديدة<span class="buy-plus" aria-hidden="true">+</span>`;
  const adminMenuBtn=$("#adminMenuBtn");
  if(adminMenuBtn)adminMenuBtn.classList.toggle("hidden",!isOwner());
  renderVerifyBanner(user);
  if(user){
    area.innerHTML=`<div class="hdr-account">
      <button type="button" id="accountMenuBtn" class="hdr-account-btn" aria-haspopup="menu" aria-expanded="false">
        ${avatarHTML(user)}<span class="hdr-name">${esc(profileName(user))}</span>
      </button>
      <div id="accountMenu" class="account-menu hidden" role="menu">
        <button data-nav="account" role="menuitem">حسابي</button>
        <button data-nav="history" role="menuitem">ألعابي</button>
        ${isOwner()?'<button data-nav="admin" role="menuitem">لوحة التحكم</button>':""}
        <button class="mobile-only-action" data-header-action="gift" role="menuitem">🎁 قسم الهدايا</button>
        <button class="mobile-only-action" data-header-action="buy" role="menuitem">اشتر لعبة جديدة</button>
        <button class="mobile-only-action" data-header-action="sar" role="menuitem">SAR · العملة</button>
        <button data-nav="terms" role="menuitem">الشروط والأحكام</button>
        <button data-nav="privacy" role="menuitem">سياسة الخصوصية</button>
        <button id="signOutBtn" role="menuitem"><span aria-hidden="true">⎋</span> خروج</button>
      </div></div>`;
    const btn=$("#accountMenuBtn"),menu=$("#accountMenu");
    btn.onclick=e=>{e.stopPropagation();
      const open=menu.classList.toggle("hidden")===false;
      btn.setAttribute("aria-expanded",String(open));};
    $("#signOutBtn").onclick=async()=>{
      menu.classList.add("hidden");
      try{await HabwahDB.signOut();toast("تم تسجيل الخروج");}
      catch(e){toast("تعذّر تسجيل الخروج");}
      setup=null;game=null;current=null;
      renderAuth();nav("home");};
  }else{
    area.innerHTML=`<div class="hdr-signin">
      <button type="button" id="signInBtn" class="hdr-signin-btn">تسجيل الدخول</button>
      <span class="hdr-signin-sep" aria-hidden="true">|</span>
      <button type="button" id="signUpBtn" class="hdr-signin-btn">إنشاء حساب جديد</button></div>`;
    $("#signInBtn").onclick=()=>openAuth("signin");
    $("#signUpBtn").onclick=()=>openAuth("signup");
  }
}
document.addEventListener("click",e=>{
  const menu=$("#accountMenu");
  if(menu&&!menu.classList.contains("hidden")&&!e.target.closest(".hdr-account"))
    menu.classList.add("hidden");
  if(e.target.closest("#accountMenu [data-nav]")&&menu)menu.classList.add("hidden");
});
function openAuth(mode,msg){
  authState.mode=mode||"signin";
  if(authState.mode==="signup")authState.terms=false;
  authState.msg=msg||"";
  authState.done="";
  if(view==="auth")renderAuthPage();else nav("auth");
}
function passwordStrength(pw){
  pw=String(pw||"");
  let score=0;
  if(pw.length>=10)score++;
  if(pw.length>=14)score++;
  if(/[a-z]/.test(pw)&&/[A-Z]/.test(pw))score++;
  if(/\d/.test(pw))score++;
  if(/[^A-Za-z0-9]/.test(pw))score++;
  if(/^(.)\1+$/.test(pw)||/^(123456|password|qwerty|111111|000000)/i.test(pw))score=0;
  return score; // 0..5
}
function passwordOk(pw){
  pw=String(pw||"");
  return pw.length>=10&&/[a-z]/.test(pw)&&/[A-Z]/.test(pw)&&/\d/.test(pw)
    &&/[^A-Za-z0-9]/.test(pw)&&passwordStrength(pw)>=3;
}
const PASSWORD_HINT="اختر كلمة مرور قوية ما استخدمتها قبل: 10 أحرف على الأقل، فيها حرف كبير وحرف صغير ورقم ورمز. إذا حذّرك المتصفح إن كلمة المرور مسرّبة، غيّرها فوراً ولا تستخدمها هنا.";
function bindPasswordTools(root){
  $$("[data-pw-toggle]",root||document).forEach(btn=>{
    btn.onclick=()=>{
      const input=btn.closest("label").querySelector("input[type=password],input[data-pw]");
      if(!input)return;
      input.type=input.type==="password"?"text":"password";
      input.dataset.pw="1";
      btn.textContent=input.type==="password"?"👁️ إظهار":"🙈 إخفاء";
    };});
  $$("[data-pw-meter]",root||document).forEach(input=>{
    const meter=input.closest("label").querySelector(".pw-meter i");
    const label=input.closest("label").querySelector(".pw-meter-label");
    const update=()=>{
      const sc=passwordStrength(input.value);
      if(meter){meter.style.width=(sc*20)+"%";
        meter.style.background=sc<=1?"#e63329":sc<=2?"#f5600b":sc<=3?"#eab308":"#00a651";}
      if(label)label.textContent=!input.value?"":sc<=1?"ضعيفة جداً":sc<=2?"ضعيفة":sc<=3?"متوسطة":sc<=4?"قوية":"قوية جداً";
    };
    input.addEventListener("input",update);update();
  });
}
function renderAuthPage(){
  ensureState();
  const signup=authState.mode==="signup";
  // Terms checkbox only for email signup. Google sign-in is one tap:
  // continuing implies acceptance (linked note under the button).
  const needTerms=signup;
  app.innerHTML=`<div class="auth-page">
  <div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button></div>
  <section class="auth-card">
    <img class="auth-logo" src="assets/logo-orange.png" alt="حبوة">
    <h1>${signup?"إنشاء حساب جديد":"تسجيل الدخول"}</h1>
    <div class="account-tabs auth-tabs" role="tablist">
      <button data-auth-mode="signup" class="${signup?"active":""}" role="tab">إنشاء حساب</button>
      <button data-auth-mode="signin" class="${signup?"":"active"}" role="tab">تسجيل الدخول</button>
    </div>
    ${authState.done?`<div class="auth-done" role="status">${authState.done}
      <div class="row" style="justify-content:center;margin-top:1rem">
      <button class="btn-primary" id="authDonePlay">ابدأ اللعب</button>
      <button class="btn-ghost" id="authDoneResend">إعادة إرسال رسالة التحقق</button></div></div>`:""}
    ${authState.msg?`<p class="auth-msg" role="status">${esc(authState.msg)}</p>`:""}
    <button type="button" id="googleAuthBtn" class="google-btn">
      <span class="google-g" aria-hidden="true">G</span> ${signup?"إنشاء حساب بـ Google":"تسجيل الدخول بـ Google"}</button>
    <p class="muted google-terms-note">بالمتابعة عبر Google أنت توافق على
      <button type="button" class="link-btn" data-nav="terms">الشروط والأحكام</button>
      و<button type="button" class="link-btn" data-nav="privacy">سياسة الخصوصية</button></p>
    <div class="auth-divider"><span>أو بالبريد الإلكتروني</span></div>
    <form id="authForm" class="auth-form" novalidate>
      ${signup?`<label>الاسم<input name="name" value="${esc(authState.name)}"
        placeholder="اسمك" autocomplete="name" required></label>`:""}
      <label>البريد الإلكتروني<input name="email" type="email" dir="ltr"
        value="${esc(authState.email)}" placeholder="you@example.com"
        autocomplete="email" required></label>
      <label>كلمة المرور<span class="pw-row"><input name="password" type="password" dir="ltr"
        placeholder="••••••••" autocomplete="${signup?"new-password":"current-password"}"
        ${signup?'data-pw-meter="1"':""} required>
        <button type="button" class="pw-toggle" data-pw-toggle>👁️ إظهار</button></span>
        ${signup?`<span class="pw-meter"><i></i></span>
        <span class="pw-meter-label muted"></span>
        <span class="muted pw-hint">${PASSWORD_HINT}</span>`:""}</label>
      ${signup?`<label>تأكيد كلمة المرور<input name="password2" type="password" dir="ltr"
        placeholder="••••••••" autocomplete="new-password" required></label>
      <label>رقم الجوال (اختياري)<span class="phone-row">
        <select name="country" aria-label="مفتاح الدولة">
          ${["+966","+965","+971","+974","+973","+968","+20","+962"].map(c=>
            `<option value="${c}" ${authState.country===c?"selected":""}>${c}</option>`).join("")}
        </select>
        <input name="phone" value="${esc(authState.phone)}" placeholder="5xxxxxxxx"
          inputmode="tel" autocomplete="tel-national"></span></label>`:""}
      ${needTerms?`<label class="terms-check">
        <input type="checkbox" id="termsCheck" ${authState.terms?"checked":""}>
        <span>أوافق على <button type="button" class="link-btn" data-nav="terms">الشروط والأحكام</button>
        و<button type="button" class="link-btn" data-nav="privacy">سياسة الخصوصية</button></span></label>`:""}
      <p class="auth-error" id="authError" role="alert"></p>
      <button class="btn-primary auth-submit" type="submit">
        ${signup?"إنشاء الحساب":"تسجيل الدخول"}</button>
      ${signup?"":`<button type="button" class="link-btn" id="forgotBtn">نسيت كلمة المرور؟</button>`}
    </form>
    <p class="muted auth-note">${signup
      ?"بعد إنشاء الحساب تجيك رسالة تحقق على بريدك الإلكتروني. لكل حساب لعبة تجريبية مجانية وحدة، وأسئلتها ثابتة وتتكرر."
      :"تقدر تلعب كضيف بدون حساب، ولك لعبة تجريبية مجانية."}</p>
  </section></div>`;
  const errBox=$("#authError");
  const fail=(m)=>{errBox.textContent=m;};
  bindPasswordTools(app);
  const termsOk=()=>!needTerms||($("#termsCheck")&&$("#termsCheck").checked);
  const syncForm=()=>{
    const f=$("#authForm");if(!f)return;
    const d=Object.fromEntries(new FormData(f));
    authState.name=d.name||authState.name;
    authState.email=d.email||"";
    authState.phone=d.phone||"";
    authState.country=d.country||authState.country;
    const tc=$("#termsCheck");if(tc)authState.terms=tc.checked;
  };
  $$("[data-auth-mode]").forEach(b=>b.onclick=()=>{
    syncForm();authState.mode=b.dataset.authMode;authState.msg="";authState.done="";
    renderAuthPage();});
  $("#authForm").addEventListener("input",syncForm);
  $$("#authForm [data-nav]").forEach(b=>b.addEventListener("click",syncForm,true));
  const tc=$("#termsCheck");
  if(tc)tc.onchange=()=>{authState.terms=tc.checked;};
  $("#googleAuthBtn").onclick=async e=>{
    syncForm();
    e.target.disabled=true;
    try{
      await HabwahDB.signIn(termsExtra());
      await recordTermsAcceptance();
      toast("تم تسجيل الدخول والمزامنة ☁️");
      renderAuth();nav("home");
    }catch(err){fail(authErrorArabic(err));e.target.disabled=false;}
  };
  const forgot=$("#forgotBtn");
  if(forgot)forgot.onclick=async()=>{
    syncForm();
    const email=(authState.email||"").trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return fail("اكتب بريدك الإلكتروني أولاً عشان نرسل لك رابط استعادة كلمة المرور");
    forgot.disabled=true;
    try{await HabwahDB.resetPassword(email);
      authState.msg="أرسلنا رسالة استعادة كلمة المرور إلى بريدك 📧";renderAuthPage();}
    catch(err){fail(authErrorArabic(err));forgot.disabled=false;}
  };
  const donePlay=$("#authDonePlay");
  if(donePlay)donePlay.onclick=()=>nav("home");
  const doneResend=$("#authDoneResend");
  if(doneResend)doneResend.onclick=async()=>{
    doneResend.disabled=true;
    try{await HabwahDB.resendVerification();toast("أرسلنا رسالة تحقق جديدة إلى بريدك 📧");}
    catch(err){toast(authErrorArabic(err));doneResend.disabled=false;}};
  $("#authForm").onsubmit=async e=>{
    e.preventDefault();syncForm();
    const d=Object.fromEntries(new FormData(e.target));
    const email=String(d.email||"").trim(),password=String(d.password||"");
    if(signup&&!String(d.name||"").trim())return fail("اكتب اسمك");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("صيغة البريد الإلكتروني غير صحيحة");
    if(signup&&!passwordOk(password))return fail(PASSWORD_HINT);
    if(!signup&&password.length<6)return fail("كلمة المرور لازم تكون 6 أحرف على الأقل");
    if(signup&&password!==String(d.password2||""))return fail("كلمتا المرور غير متطابقتين");
    if(!termsOk())return fail("لازم توافق على الشروط والأحكام وسياسة الخصوصية أولاً");
    const btn=$(".auth-submit");btn.disabled=true;
    btn.textContent=signup?"جارٍ إنشاء الحساب…":"جارٍ تسجيل الدخول…";
    try{
      if(signup){
        const res=await HabwahDB.registerEmail({name:String(d.name).trim(),email,password,
          phone:String(d.phone||"").trim(),country:d.country||"+966",...termsExtra()});
        await recordTermsAcceptance();
        renderAuth();
        authState.done=res.verificationSent
          ?"✅ تم إنشاء حسابك! أرسلنا رسالة تحقق إلى بريدك الإلكتروني — افتحها واضغط رابط التحقق. لعبتك التجريبية المجانية جاهزة، وأسئلتها ثابتة وتتكرر."
          :"✅ تم إنشاء حسابك! تعذّر إرسال رسالة التحقق الحين — اضغط إعادة الإرسال. لعبتك التجريبية المجانية جاهزة.";
        authState.msg="";renderAuthPage();
      }else{
        await HabwahDB.signInEmail({email,password,
          ...(needTerms?termsExtra():{})});
        if(needTerms)await recordTermsAcceptance();
        toast("تم تسجيل الدخول والمزامنة ☁️");
        renderAuth();nav("home");
      }
    }catch(err){
      fail(authErrorArabic(err));
      btn.disabled=false;
      btn.textContent=signup?"إنشاء الحساب":"تسجيل الدخول";
    }
  };
}
// Header pills: buy / gifts / SAR → packages (manual WhatsApp payment)
function headerPills(){
  const buy=$("#buyBtn"),gift=$("#giftBtn"),sar=$("#sarBtn");
  if(buy)buy.onclick=()=>openPackages(false);
  if(gift)gift.onclick=()=>openPackages(true);
  if(sar)sar.onclick=()=>openPackages(false);
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-header-action]");if(!b)return;
    const accountMenu=$("#accountMenu");if(accountMenu)accountMenu.classList.add("hidden");
    const mainMenu=$("#mainMenu");if(mainMenu)mainMenu.classList.add("hidden");
    const menuBtn=$("#menuBtn");if(menuBtn)menuBtn.setAttribute("aria-expanded","false");
    if(b.dataset.headerAction==="gift")openPackages(true);
    else openPackages(false);});
}
window.addEventListener("habwah-auth",e=>{
  renderAuth(e.detail);
  if(e.detail&&e.detail.publicMeta&&view==="admin"&&isOwner()
     &&!(e.detail.state))updatePublishBar();
  if(e.detail&&e.detail.state&&S){
    S=HabwahDB.state;ensureState();
    if(e.detail.accountChanged){
      setup=null;current=null;
      game=(S.currentGame&&!S.currentGame.finished)?S.currentGame:null;
      if(["board","question","answer","setup","winner"].includes(view))nav("home");
      else if(["home","admin","history","account"].includes(view))nav(view);
    }else if(e.detail.publicContentChanged){
      // Owner published new content: refresh selection/home, never
      // disturb a game in progress (adapter defers during games).
      if(setup&&Array.isArray(setup.cats))
        setup.cats=setup.cats.filter(id=>catById(id));
      if(["home","setup","history","account"].includes(view))nav(view);
    }else if(["home","admin","history","account"].includes(view))nav(view);
  }
  if(e.detail&&e.detail.syncStatus==="local-only"&&e.detail.user)
    toast("حسابك يعمل محلياً الحين — المزامنة السحابية غير مفعّلة بعد",5000);
});

// ── الشروط والأحكام + سياسة الخصوصية ─────────────────────────────
function renderLegal(which){
  const privacy=which==="privacy";
  const contact=`<a href="https://wa.me/${HABWAH_WHATSAPP}" target="_blank" rel="noreferrer">واتساب تواصل معنا</a>`;
  const termsBody=`
  <h2>1) التعريفات</h2>
  <p>«حبوة» لعبة مسابقات عربية جماعية لفريقين تُقدَّم عبر موقع إلكتروني، و«المستخدم» كل من يزور الموقع أو ينشئ حساباً أو يلعب، و«المالك» مشغّل حبوة وصاحب حقوقها، و«الكود» كود التفعيل الرقمي الذي يمنح رصيد ألعاب، و«اللعبة التجريبية» اللعبة المجانية الواحدة لكل حساب.</p>
  <h2>2) وصف الخدمة</h2>
  <p>تتيح حبوة إنشاء مباريات أسئلة بين فريقين بفئات ووسائل مساعدة، وإدارة أسئلة وفئات خاصة بالمستخدم من لوحة التحكم، وشراء رصيد ألعاب عبر أكواد تفعيل رقمية. لكل حساب جديد لعبة تجريبية مجانية واحدة، وأسئلة اللعبة التجريبية ثابتة وتتكرر لكل الحسابات والأجهزة، وبعدها يتطلب إنشاء لعبة جديدة رصيداً عبر كود تفعيل.</p>
  <h2>3) الحساب ومسؤوليات المستخدم</h2>
  <p>يلتزم المستخدم بتقديم معلومات صحيحة عند التسجيل، والحفاظ على سرية كلمة المرور وبيانات الدخول، وهو مسؤول عن كل نشاط يتم من حسابه. لكل شخص حساب واحد، ولا يجوز إنشاء حسابات متعددة للتحايل على حدود اللعبة التجريبية أو العروض. التسجيل متاح بالبريد الإلكتروني مع رسالة تحقق، أو بحساب Google. رقم الجوال اختياري ولا يُستخدم للتحقق.</p>
  <h2>4) الاستخدام المقبول</h2>
  <p>يُحظر الغش أو التلاعب بالنتائج أو الرصيد أو الأكواد، وإساءة الاستخدام أو تعطيل الخدمة أو محاولة الوصول غير المصرح به، ونشر أو رفع محتوى مخالف لأنظمة المملكة العربية السعودية أو منتهك لحقوق الغير، ونسخ أسئلة حبوة أو وسائطها أو علامتها وإعادة نشرها أو بيعها دون إذن كتابي من المالك.</p>
  <h2>5) المحتوى والملكية الفكرية</h2>
  <p>اسم حبوة وشعارها وتصميمها وأسئلتها الجاهزة مملوكة للمالك. المحتوى الذي يرفعه المستخدم (أسئلة وصور ووسائط) يبقى ملكاً له، ويمنح حبوة ترخيصاً غير حصري لعرضه داخل اللعبة وتخزينه ومزامنته لغرض تشغيل حسابه. يتحمل المستخدم مسؤولية امتلاكه حق استخدام ما يرفعه.</p>
  <h2>6) الشراء وأكواد التفعيل والدفع اليدوي</h2>
  <p>الباقات الحالية: لعبة واحدة 9 ر.س، و5 ألعاب 35 ر.س، و10 ألعاب 59 ر.س. الأسعار بالريال السعودي وتشمل ضريبة القيمة المضافة متى انطبقت. الدفع حالياً يدوي عبر واتساب: يختار المستخدم الباقة، ويتواصل عبر ${contact}، وبعد تأكيد الدفع يُسلَّم كود التفعيل رقمياً عبر واتساب أو البريد. الكود يُسترد مرة واحدة ويرتبط بالحساب الذي استرده، ويضيف رصيد الألعاب المعلن في باقته. إعادة لعب الألعاب السابقة لا تستهلك رصيداً ما لم يُعلن خلاف ذلك.</p>
  <h2>7) الاسترداد والاستبدال</h2>
  <p>وفق نظام التجارة الإلكترونية السعودي ولائحته: إذا كان الكود معيباً أو غير مطابق للباقة المشتراة أو لم يُسلَّم، يحق للمستخدم طلب إصلاح الخلل أو استبدال الكود أو استرداد المبلغ بحسب الحال. بعد استرداد الكود واستهلاك رصيده لا يُسترد المبلغ إلا إذا أوجب النظام ذلك. تُقدَّم طلبات الاسترداد عبر ${contact} مع إثبات الشراء ورقم الكود، وتُعالج خلال المدد النظامية، ويُعاد المبلغ بوسيلة الدفع نفسها ما أمكن.</p>
  <h2>8) الألعاب المجانية والعروض</h2>
  <p>اللعبة التجريبية والعروض والهدايا خاضعة لشروطها المعلنة، ولا تُستبدل نقداً، ويجوز تعديلها أو إيقافها مستقبلاً دون أثر رجعي على رصيد مدفوع لم يُستهلك.</p>
  <h2>9) توفر الخدمة والتغييرات</h2>
  <p>تُقدَّم الخدمة كما هي وبحدود الإمكان، وقد تتوقف مؤقتاً للصيانة أو لأسباب خارجة عن السيطرة. يجوز تطوير المزايا والفئات والأسئلة وتعديلها، مع الحفاظ على الرصيد المدفوع غير المستهلك أو تعويضه بما يعادله.</p>
  <h2>10) الإيقاف والإنهاء</h2>
  <p>يجوز إيقاف أو إنهاء حساب يخالف هذه الشروط أو الأنظمة، مع إشعار المستخدم متى أمكن. يستطيع المستخدم طلب حذف حسابه وبياناته عبر ${contact}، مع الاحتفاظ بما يوجب النظام الاحتفاظ به.</p>
  <h2>11) حدود المسؤولية</h2>
  <p>إلى الحد الذي تسمح به أنظمة المملكة، لا تتحمل حبوة المسؤولية عن أضرار غير مباشرة أو فقدان بيانات ناتج عن أجهزة المستخدم أو اتصاله أو خدمات أطراف ثالثة. لا يحدّ هذا البند من أي حق مقرر للمستهلك نظاماً ولا من المسؤولية عن الغش أو الخطأ الجسيم.</p>
  <h2>12) الخصوصية</h2>
  <p>تعالج حبوة بيانات الحساب واللعب وفق <button type="button" class="link-btn" data-nav="privacy">سياسة الخصوصية</button> وبما يتوافق مع نظام حماية البيانات الشخصية السعودي.</p>
  <h2>13) استخدام الأطفال</h2>
  <p>استخدام الأطفال للخدمة يكون بعلم ولي الأمر وإشرافه، وولي الأمر مسؤول عن عمليات الشراء التي تتم من حساب الطفل أو جهازه.</p>
  <h2>14) تعديل الشروط</h2>
  <p>يجوز تعديل هذه الشروط، ويُنشر التعديل في هذه الصفحة مع تاريخ التحديث، ويُشعَر المستخدمون بالتغييرات الجوهرية بوسيلة مناسبة قبل سريانها متى أمكن. استمرار الاستخدام بعد السريان يعد قبولاً.</p>
  <h2>15) القانون الحاكم والاختصاص</h2>
  <p>تخضع هذه الشروط لأنظمة المملكة العربية السعودية، وتختص محاكم المملكة بالنظر في أي نزاع ينشأ عنها، بعد محاولة الحل الودي عبر ${contact}.</p>
  <h2>16) التواصل</h2>
  <p>للاستفسارات والطلبات: ${contact}.</p>`;
  const privacyBody=`
  <h2>1) البيانات التي نجمعها</h2>
  <p>بيانات الحساب: الاسم والبريد الإلكتروني وصورة الملف الشخصي ورقم الجوال الاختياري الذي تدخله بنفسك. بيانات اللعب: الفئات والأسئلة التي تنشئها، وألعابك ونتائجك ورصيدك وأكوادك المستردة، وقبولك للشروط. لا نجمع بيانات دفع بطاقات؛ الدفع اليدوي عبر واتساب يتم خارج الموقع.</p>
  <h2>2) أغراض المعالجة</h2>
  <p>تشغيل حسابك ومزامنة بياناتك بين أجهزتك، وتمكين اللعب ولوحة التحكم، وتسليم الأكواد والرصيد، والدعم الفني، ومنع إساءة الاستخدام، والوفاء بالالتزامات النظامية. الأساس النظامي هو تنفيذ العقد معك وموافقتك والمصلحة المشروعة والالتزامات النظامية بحسب الحال.</p>
  <h2>3) المشاركة والمعالجون</h2>
  <p>تُخزَّن البيانات لدى مزودي خدمة سحابية (مثل Firebase من Google) لتشغيل تسجيل الدخول وقاعدة البيانات، ولا تُباع بياناتك الشخصية. لا نشاركها مع أطراف أخرى إلا بموافقتك أو لمتطلب نظامي أو لحماية الحقوق.</p>
  <h2>4) الاحتفاظ والحذف</h2>
  <p>نحتفظ ببياناتك طوال نشاط حسابك، وبعد طلب الحذف نحذفها أو نجهّلها خلال مدة معقولة، عدا ما يوجب النظام الاحتفاظ به (مثل سجلات الشراء). نسخ المتصفح المحلية على جهازك يمكنك مسحها من إعدادات المتصفح.</p>
  <h2>5) حقوقك</h2>
  <p>وفق نظام حماية البيانات الشخصية السعودي، لك حق العلم والوصول إلى بياناتك وطلب تصحيحها أو حذفها أو تقييد معالجتها والاعتراض عليها وسحب موافقتك حيث تكون المعالجة مبنية عليها، دون إخلال بمشروعية ما تم قبل السحب. لممارسة حقوقك تواصل عبر ${contact}، ونرد خلال المدد النظامية.</p>
  <h2>6) الأمان</h2>
  <p>نطبق تدابير تقنية وتنظيمية مناسبة، منها عزل بيانات كل حساب عن غيره وقصر الوصول على صاحب الحساب. حافظ على سرية كلمة مرورك ولا تشاركها.</p>
  <h2>7) الأطفال</h2>
  <p>حسابات الأطفال واستخدامهم يكون بعلم ولي الأمر، ويستطيع ولي الأمر طلب الوصول لبيانات الطفل أو حذفها عبر ${contact}.</p>
  <h2>8) التحديثات والتواصل</h2>
  <p>قد نحدّث هذه السياسة وننشر النسخة الجديدة هنا مع تاريخ التحديث. للاستفسارات: ${contact}. راجع أيضاً <button type="button" class="link-btn" data-nav="terms">الشروط والأحكام</button>.</p>`;
  app.innerHTML=`<div class="legal-page">
  <div class="page-head"><button type="button" class="back-btn" data-back>› رجوع</button></div>
  <article class="legal-card">
    <h1>${privacy?"سياسة الخصوصية":"الشروط والأحكام"}</h1>
    <p class="legal-updated">آخر تحديث: 21 ديسمبر 2026 · الإصدار ${TERMS_VERSION}</p>
    ${privacy?privacyBody:termsBody}
    <div class="row" style="justify-content:center;margin-top:1.6rem">
      <button class="btn-primary" data-back>رجوع</button>
      <button class="btn-ghost" data-nav="${privacy?"terms":"privacy"}">${privacy?"الشروط والأحكام":"سياسة الخصوصية"}</button>
    </div>
  </article></div>`;
}

// ── حسابي (account page: name editing, avatar, phone, password) ──
function renderAccount(){
  ensureState();
  const user=currentUser(),pr=S.profile;
  const providers=(user&&user.providerIds)||[];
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
      <p>أنت غير مسجّل دخول. تقدر تعدّل اسمك محلياً، أو سجّل دخولك عشان يتزامن حسابك سحابياً.</p>
      <button class="btn-primary" id="acctSignIn">تسجيل الدخول / إنشاء حساب</button></div>`}
    ${accountTab==="password"?`
    <div class="account-password">
      ${!user?`<p>سجّل دخولك أولاً عشان تغيّر كلمة المرور.</p>
        <button class="btn-primary" id="acctSignIn2">تسجيل الدخول</button>`
      :providers.includes("password")?`
        <form id="passwordForm" class="auth-form" style="text-align:start">
          <label>كلمة المرور الحالية<input name="current" type="password" dir="ltr"
            autocomplete="current-password" required></label>
          <label>كلمة المرور الجديدة<span class="pw-row"><input name="next" type="password" dir="ltr"
            autocomplete="new-password" data-pw-meter="1" required>
            <button type="button" class="pw-toggle" data-pw-toggle>👁️ إظهار</button></span>
            <span class="pw-meter"><i></i></span>
            <span class="pw-meter-label muted"></span>
            <span class="muted pw-hint">${PASSWORD_HINT}</span></label>
          <label>تأكيد كلمة المرور الجديدة<input name="next2" type="password" dir="ltr"
            autocomplete="new-password" required></label>
          <p class="auth-error" id="passwordError" role="alert"></p>
          <button class="btn-primary" type="submit">تغيير كلمة المرور</button>
        </form>`
      :`<p>تسجيل دخولك في حبوة يتم بحساب Google، فما فيه كلمة مرور خاصة بحبوة.
        لتغيير كلمة مرور حسابك ادخل إعدادات أمان Google:</p>
        <a class="btn-primary account-google-link" href="https://myaccount.google.com/security"
          target="_blank" rel="noreferrer">إعدادات أمان Google</a>`}
    </div>`:`
    <form id="profileForm" class="account-form">
      <div class="account-avatar-wrap">
        ${avatarHTML(user,"account-avatar")}
        <button type="button" id="avatarBtn" class="avatar-cam" aria-label="تغيير الصورة">📷</button>
        <input type="file" id="avatarFile" accept="image/*" hidden>
        <strong class="account-display-name">${esc(profileName(user))}</strong>
        ${user&&user.email?`<span class="muted" dir="ltr">${esc(user.email)}</span>`:""}
        ${user&&providers.includes("password")&&!user.emailVerified
          ?`<span class="muted">📧 البريد غير مؤكّد بعد</span>`:""}
        ${isOwner()?`<span class="muted">👑 حساب المالك — لعب غير محدود</span>`:trialNoticeHTML()}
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
        <span class="muted">رصيد الألعاب: ${isOwner()?"غير محدود":(balance()??0)} · ${S.categories.length} فئة · ${S.questions.length} سؤال</span>
      </div>
      <p class="muted account-legal-links">
        <button type="button" class="link-btn" data-nav="terms">الشروط والأحكام</button> ·
        <button type="button" class="link-btn" data-nav="privacy">سياسة الخصوصية</button>
        ${pr.termsVersion?`· وافقت على الإصدار ${esc(pr.termsVersion)}`:""}</p>
    </form>`}
  </section></div>`;
  $$("[data-acct-tab]").forEach(b=>b.onclick=()=>{accountTab=b.dataset.acctTab;renderAccount();});
  const si=$("#acctSignIn")||$("#acctSignIn2");
  if(si)si.onclick=()=>openAuth("signin");
  bindPasswordTools(app);
  const pwForm=$("#passwordForm");
  if(pwForm)pwForm.onsubmit=async e=>{
    e.preventDefault();
    const d=Object.fromEntries(new FormData(pwForm));
    const err=$("#passwordError");
    if(!passwordOk(String(d.next||""))){err.textContent=PASSWORD_HINT;return;}
    if(d.next!==d.next2){err.textContent="كلمتا المرور غير متطابقتين";return;}
    const btn=pwForm.querySelector("button[type=submit]");btn.disabled=true;
    try{
      await HabwahDB.changePassword(String(d.current||""),String(d.next||""));
      toast("تم تغيير كلمة المرور ✓");accountTab="profile";renderAccount();
    }catch(ex){err.textContent=authErrorArabic(ex);btn.disabled=false;}
  };
  const form=$("#profileForm");
  if(form){
    let pendingAvatar=pr.avatar||"";
    $("#avatarBtn").onclick=()=>$("#avatarFile").click();
    $("#avatarFile").onchange=e=>{
      const f=e.target.files[0];if(!f)return;
      if(!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)||f.size>8000000)
        return toast("اختر صورة PNG/JPG/WebP بحجم أقل من 8MB");
      const reader=new FileReader();
      reader.onload=()=>{const img=new Image();
        img.onload=()=>{const c=document.createElement("canvas");
          const side=Math.min(img.width,img.height),out=256;
          c.width=out;c.height=out;
          c.getContext("2d").drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,out,out);
          pendingAvatar=c.toDataURL("image/jpeg",.82);
          const av=$(".account-avatar");
          if(av&&av.tagName==="IMG")av.src=pendingAvatar;
          else{
            const wrap=$(".account-avatar-wrap");
            const imgEl=document.createElement("img");
            imgEl.className="account-avatar";imgEl.src=pendingAvatar;imgEl.alt="";
            if(av)av.replaceWith(imgEl);
          }
          toast("تم اختيار الصورة — اضغط حفظ");};
        img.src=reader.result;};
      reader.readAsDataURL(f);};
    form.onsubmit=async e=>{e.preventDefault();
      const f=Object.fromEntries(new FormData(form));
      S.profile={...S.profile,firstName:(f.firstName||"").trim(),lastName:(f.lastName||"").trim(),
        phone:(f.phone||"").trim(),country:f.country||"+966",avatar:pendingAvatar};
      await save();renderAuth();renderAccount();
      toast("تم حفظ حسابك ✓");};
  }
}


// ── Boot ─────────────────────────────────────────────────────────
(async function boot(){
  S=await HabwahDB.init();ensureState();initTheme();
  // Owner edits reach everyone: refresh global content on focus
  // and every minute (adapter throttles + defers during games).
  const refreshPublic=()=>{if(!document.hidden)
    HabwahDB.refreshPublicContent(false).catch(()=>{});};
  window.addEventListener("focus",refreshPublic);
  document.addEventListener("visibilitychange",refreshPublic);
  renderAuth();headerPills();
  const params=new URLSearchParams(location.search);
  if(params.get("judge")){view="judge";renderJudge(params.get("judge"));return;}
  if(params.get("reveal")){document.body.classList.add("game-mode");
    // Seed a home entry beneath the deep link: back → Habwah home
    try{history.replaceState({view:"home"},"",location.pathname);
      history.pushState({view:"reveal"},"",location.pathname+location.search);histDepth=1;}catch(e){}
    view="reveal";renderReveal(params);return;}
  if(S.currentGame&&!S.currentGame.finished)game=S.currentGame;
  nav("home",{replace:true});
  const idle=window.requestIdleCallback||(fn=>setTimeout(fn,2500));
  idle(()=>ensureQR(),{timeout:4000});
})();
})();
