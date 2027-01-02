// ── Habwah data layer ─────────────────────────────────────────────
// Per-user accounts: owner (popo66644@gmail.com) keeps the legacy
// Firestore doc `habwah_web/state` unchanged; every other signed-in
// user gets an independent doc `habwah_users/{uid}` seeded fresh.
// Guests play from a separate local cache. Registration: Google or
// email/password with an email verification message. No phone OTP.
// Local caches are keyed per account so switching accounts on one
// browser never leaks or overwrites another account's data.
(function(){
window.HABWAH_CLOUD={
  provider:"firebase", // "local" | "firebase" | "supabase" | "vercel"
  firebase:{
    apiKey:"AIzaSyAXCqyN032mAN2V0-QHJMIQSgSGavP1rjc",
    authDomain:"habwah-new.firebaseapp.com",
    projectId:"habwah-new",
    storageBucket:"habwah-new.firebasestorage.app",
    messagingSenderId:"703998494602",
    appId:"1:703998494602:web:7d999f188afc9b77d0aa73"
  },
  supabase:{url:"",anonKey:""},
  vercel:{apiBase:"/api"} // e.g. Vercel Functions + Postgres/KV/Blob
};

const OWNER_EMAIL="popo66644@gmail.com";
const LEGACY_KEY="habwah_web_v1";
const GUEST_KEY="habwah_web_v1_guest";
const KEY_PREFIX="habwah_web_v1_";
const PENDING_PREFIX="habwah_web_pending_sync_";
const OWNER_COLLECTION="habwah_web";
const OWNER_DOC="state";
const USERS_COLLECTION="habwah_users";
const CODES_COLLECTION="habwah_codes";
const LISTA_COLLECTION="habwah_lista";
// Global content: owner-published categories/questions every client
// (guest, new, existing non-owner) reads. Owner admin edits must
// reach everyone — per-user docs stay frozen by rules, so public
// content is an overlay layer, never written into habwah_users docs.
const PUBLIC_COLLECTION="habwah_public";
const PUBLIC_DOC="content";
const PUBLIC_KEY="habwah_public_content_v1";
// Static public content served with the site (content.json) so
// question reads never burn Firestore quota; bump on content update.
const STATIC_CONTENT_VERSION=164;
// One-time owner migration, revision 125: static v128 rewrites
// the four newest categories' image URLs to habwah.pages.dev
// (their assets were never uploaded to Vercel), so the owner doc
// (stamp 124, content/publish 127) must exact-replace from the
// static v128 release (39 categories / 1278 questions), stamp
// ownerExactContentVersion=125, and force-publish at version
// >=129 so no stale v127 publish can win again. The stamp is a
// migration revision, not a content version: contentVersion
// tracks the static/published version separately. After the
// stamp, owner edits/deletions behave normally and the static
// v128 release is never re-applied over them.
const OWNER_EXACT_CONTENT_VERSION=1006; // v146 bab count purge
const OWNER_EXACT_STATIC_VERSION=164; // static release applied exactly
const OWNER_PUBLISH_VERSION_FLOOR=165; // force-publish overwrites stale overlay
// Categories whose question set was REPLACED wholesale in a static
// release (categoryId -> static version of the replacement). A
// union merge must never resurrect pre-replacement questions from
// a stale owner doc / public overlay (باب الحارة showed 75 =
// 48 new + 27 unplayed old). Until a state/overlay carries the
// exactReplaceApplied marker for the listed version, that
// category is exact-replaced from the static release and every
// non-static question in it is purged. After the marker lands
// (owner state + published meta), normal owner admin additions
// to the category behave normally again. Add future wholesale
// category replacements here with their static version.
const STATIC_EXACT_REPLACE_CATEGORIES={"ai-football":163,"ai-guess":163,"alhilal":163,"animated-films":163,"bab-alhara":163,"brands":163,"capitals":163,"cars":163,"general-knowledge":163,"geography":163,"goal-scorer":163,"guess-picture":163,"history":163,"islamic-knowledge":163,"letters-general":163,"letters-religious":163,"lista":163,"order":163,"player-number":163,"premier-league":163,"quran":163,"riyadh-restaurants":163,"saudi-arabia":163,"saudi-dialects":163,"saudi-league":163,"saudi-national":163,"seerah":163,"serie-a":163,"spacetoon":163,"supermarket":163,"transfers":163,"wala":163,"wordtypes":163,"blur":161,"who-player":164};
// Owner edits auto-publish to Firestore (version+1); clients load
// static content.json first, then check the Firestore meta version
// at most once per device per 6h and only fetch chunks if newer.
// Quota/offline errors keep the static content.
const PUBLIC_CHECK_KEY="habwah_public_version_check_v1";
const PUBLIC_CHECK_MS=6*60*60*1000;
function publicCheckDue(){
  try{const t=Number(localStorage.getItem(PUBLIC_CHECK_KEY))||0;
    return Date.now()-t>=PUBLIC_CHECK_MS;}catch(e){return true;}
}
function markPublicCheck(){
  try{localStorage.setItem(PUBLIC_CHECK_KEY,String(Date.now()));}catch(e){}
}
// A Firestore overlay only supersedes the bundled static release if
// it was published AFTER that release. An owner publish made from a
// stale owner doc (old content, higher version number) predates the
// static release timestamp and must never outrank it; genuine owner
// edits published after the release still win normally.
function overlaySupersedesStatic(overlay,staticPub){
  if(!overlay||!staticPub)return false;
  if((Number(overlay.version)||0)<=(Number(staticPub.version)||0))return false;
  const oTs=Number(overlay.updatedAtMillis)||0;
  const sTs=Number(staticPub.updatedAtMillis)||0;
  if(!sTs)return true;
  return oTs>sTs;
}
function metaUpdatedMillis(meta){
  const u=meta&&meta.updatedAt;
  if(u&&typeof u.toMillis==="function")return u.toMillis();
  return Number(meta&&meta.updatedAtMillis)||0;
}
const SDK="https://www.gstatic.com/firebasejs/10.12.5/";
const clone=(v)=>JSON.parse(JSON.stringify(v));
const emailOf=(u)=>String((u&&u.email)||"").trim().toLowerCase();
const isOwnerUser=(u)=>!!u&&emailOf(u)===OWNER_EMAIL&&u.emailVerified===true; // verified owner only, matches Firestore rules
function profileFromUser(user,extra){
  const name=String((extra&&extra.displayName)||(user&&user.displayName)||"").trim();
  const parts=name.split(/\s+/).filter(Boolean);
  return {firstName:parts[0]||"",lastName:parts.slice(1).join(" "),
    phone:String((extra&&extra.phone)||(user&&user.phoneNumber)||""),
    country:(extra&&extra.country)||"+966",
    avatar:(user&&user.photoURL)||"",
    email:(user&&user.email)||"",
    termsVersion:(extra&&extra.termsVersion)||"",
    termsAcceptedAt:(extra&&extra.termsAcceptedAt)||""};
}
function seedState(user,extra){
  const base={categories:clone(window.HABWAH_SEED.categories),
    questions:clone(window.HABWAH_SEED.questions),history:[],currentGame:null,
    profile:profileFromUser(user,extra),
    activation:{enabled:false,codes:[]},played:[],reports:[],
    trial:{used:false,gamesLeft:1}};
  // Top-level entitlement fields (rules-validated) for non-owners.
  // Owner legacy doc shape is left exactly as before.
  if(!isOwnerUser(user))Object.assign(base,
    {trialGamesLeft:1,creditGames:0,redeemedCodes:[],credit:{games:0}});
  return base;
}
function validState(s){return s&&Array.isArray(s.categories)&&Array.isArray(s.questions);}
function normalize(s){const out=clone(s);out.history=out.history||[];
  out.currentGame=out.currentGame||null;delete out.updatedAt;delete out.updatedBy;return out;}
// Make a non-owner state exactly match Firestore rules consistent():
// top-level entitlements + nested copies in sync, no local codes,
// list caps. (Root cause of local-only: seedState lacked credit{},
// so every first cloud create was permission-denied.)
function normalizeEntitlements(state,user){
  if(!state||isOwnerUser(user))return state;
  const trialRaw=typeof state.trialGamesLeft==="number"?state.trialGamesLeft
    :(state.trial&&typeof state.trial.gamesLeft==="number"?state.trial.gamesLeft:1);
  state.trialGamesLeft=Math.min(1,Math.max(0,Math.trunc(trialRaw)||0));
  const creditRaw=typeof state.creditGames==="number"?state.creditGames
    :(state.credit&&typeof state.credit.games==="number"?state.credit.games:0);
  state.creditGames=Math.min(10000,Math.max(0,Math.trunc(creditRaw)||0));
  if(!Array.isArray(state.redeemedCodes))state.redeemedCodes=[];
  state.redeemedCodes=state.redeemedCodes.slice(0,1000);
  state.trial={used:state.trialGamesLeft<=0,gamesLeft:state.trialGamesLeft};
  state.credit={games:state.creditGames};
  state.activation={enabled:false,codes:[]};
  // Rules consistent() type-checks these lists when present; a
  // malformed local cache must not make every cloud write fail.
  state.history=Array.isArray(state.history)?state.history.slice(0,100):[];
  state.played=Array.isArray(state.played)?state.played.slice(-4000):[];
  state.playedPrints=Array.isArray(state.playedPrints)
    ?state.playedPrints.slice(-4000):[];
  state.reports=Array.isArray(state.reports)?state.reports.slice(0,100):[];
  if(!Array.isArray(state.categories)||!Array.isArray(state.questions)){
    state.categories=clone(window.HABWAH_SEED.categories);
    state.questions=clone(window.HABWAH_SEED.questions);
  }
  if(!state.profile||typeof state.profile!=="object"||Array.isArray(state.profile))
    state.profile=profileFromUser(user);
  if(state.currentGame===undefined)state.currentGame=null;
  return state;
}
// A brand-new habwah_users/{uid} doc must pass rules validCreate():
// seed-sized content (<=25 categories / <=200 questions — NEVER the
// public overlay, currently 35/1128), credit 0, no redeemed codes.
// Used on every path that may create the doc (first load, trial
// start, sync retry) so a missing doc can always be created.
function makeCreateValid(state,user){
  if(!state||isOwnerUser(user))return state;
  state.categories=clone(window.HABWAH_SEED.categories);
  state.questions=clone(window.HABWAH_SEED.questions);
  state.creditGames=0;state.credit={games:0};
  state.redeemedCodes=[];
  return normalizeEntitlements(state,user);
}
function cacheKeyForUser(user){
  if(!user)return GUEST_KEY;
  if(isOwnerUser(user))return LEGACY_KEY;
  return KEY_PREFIX+user.uid;
}
function pendingKeyForUser(user){return PENDING_PREFIX+(user?user.uid:"guest");}
function statePathForUser(user){
  if(!user)return null;
  return isOwnerUser(user)?[OWNER_COLLECTION,OWNER_DOC]:[USERS_COLLECTION,user.uid];
}
function readLocal(key){
  try{const raw=localStorage.getItem(key);if(!raw)return null;
    const s=JSON.parse(raw);return validState(s)?normalize(s):null;}catch(e){return null;}
}
function writeLocal(key,state){
  try{localStorage.setItem(key,JSON.stringify(state));return true;}catch(e){return false;}
}
function validQuestion(q){
  return !!q&&typeof q.id==="string"&&typeof q.categoryId==="string";
}
function validPublic(d){
  // Meta doc (sharded: questions in chunk docs, questions:[] here)
  // or legacy single doc (questions inline, no chunks field).
  if(!d||!Array.isArray(d.categories)||!Array.isArray(d.questions))return false;
  const chunks=d.chunks===undefined?0:d.chunks;
  if(!Number.isInteger(chunks)||chunks<0||chunks>100)return false;
  if(d.questionCount!==undefined
     &&(!Number.isInteger(d.questionCount)||d.questionCount<0
        ||d.questionCount>10000))return false;
  return d.categories.length<=200&&d.questions.length<=10000
    &&(chunks===0||d.questions.length===0)
    &&d.categories.every(c=>c&&typeof c.id==="string"&&typeof c.name==="string")
    &&d.questions.every(validQuestion);
}
function validChunk(d){
  return !!d&&Array.isArray(d.questions)&&d.questions.length<=1000
    &&d.questions.every(validQuestion);
}
// Split questions into chunks whose serialized JSON stays under
// ~700KB (Firestore doc limit is 1MiB), max 1000 questions each.
const CHUNK_MAX_BYTES=700*1024;
function byteLen(str){
  try{return new TextEncoder().encode(str).length;}
  catch(e){return unescape(encodeURIComponent(str)).length;}
}
function splitQuestions(questions){
  const chunks=[];let cur=[],size=2;
  for(const q of questions){
    const qSize=byteLen(JSON.stringify(q))+1;
    if(cur.length&&(size+qSize>CHUNK_MAX_BYTES||cur.length>=1000)){
      chunks.push(cur);cur=[];size=2;}
    cur.push(q);size+=qSize;
  }
  if(cur.length||!chunks.length)chunks.push(cur);
  return chunks;
}
function contentHash(categories,questions){
  const s=JSON.stringify([categories,questions]);let h=5381;
  for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;
  return s.length+":"+h.toString(36);
}
// Exact-replace safeguard (see STATIC_EXACT_REPLACE_CATEGORIES).
function exactMarker(obj,catId){
  const m=obj&&obj.exactReplaceApplied;
  const fromMap=(m&&typeof m==="object"&&Number(m[catId]))||0;
  // Published overlay marker rides on the category record itself:
  // Firestore rules validMeta() hasOnly() rejects extra meta fields.
  const cat=obj&&Array.isArray(obj.categories)
    ?obj.categories.find(c=>c&&c.id===catId):null;
  return Math.max(fromMap,(cat&&Number(cat.exactReplaceVersion))||0);
}
function stampExactCategoryMarkers(target){
  if(!target||!Array.isArray(target.categories))return;
  for(const catId of Object.keys(STATIC_EXACT_REPLACE_CATEGORIES)){
    const need=STATIC_EXACT_REPLACE_CATEGORIES[catId];
    if(exactMarker(target,catId)<need)continue;
    const cat=target.categories.find(c=>c&&c.id===catId);
    if(cat)cat.exactReplaceVersion=need;
  }
}
function exactReplacePending(obj){
  return Object.keys(STATIC_EXACT_REPLACE_CATEGORIES).some(catId=>
    exactMarker(obj,catId)<STATIC_EXACT_REPLACE_CATEGORIES[catId]);
}
// Replace each listed category (record + questions) in `target`
// with the static release's, purging every non-static question.
// No-op for categories whose marker already landed, and when the
// static source is older than the replacement version. Sets the
// marker on target when `mark` (owner state / publish), never on
// a read-only overlay copy. Returns true if content changed.
function applyExactReplaceCategories(target,staticPub,mark){
  if(!target||!staticPub||staticPub.source!=="static"
     ||!Array.isArray(target.categories)||!Array.isArray(target.questions)
     ||!Array.isArray(staticPub.categories)
     ||!Array.isArray(staticPub.questions))return false;
  let changed=false;
  for(const catId of Object.keys(STATIC_EXACT_REPLACE_CATEGORIES)){
    const need=STATIC_EXACT_REPLACE_CATEGORIES[catId];
    if((Number(staticPub.version)||0)<need)continue;
    if(exactMarker(target,catId)>=need)continue;
    const staticCat=staticPub.categories.find(c=>c&&c.id===catId);
    const staticQs=staticPub.questions.filter(q=>q&&q.categoryId===catId);
    if(!staticCat||!staticQs.length)continue;
    const before=contentHash(
      target.categories.filter(c=>c&&c.id===catId),
      target.questions.filter(q=>q&&q.categoryId===catId));
    const newCat=clone(staticCat);
    if(mark)newCat.exactReplaceVersion=need;
    target.categories=target.categories.filter(c=>!c||c.id!==catId)
      .concat([newCat]);
    target.questions=target.questions.filter(q=>!q||q.categoryId!==catId)
      .concat(clone(staticQs));
    const after=contentHash([staticCat],staticQs);
    if(before!==after)changed=true;
    if(mark){
      if(!target.exactReplaceApplied
         ||typeof target.exactReplaceApplied!=="object")
        target.exactReplaceApplied={};
      target.exactReplaceApplied[catId]=need;
    }
  }
  return changed;
}
// Owner state lives in his own legacy doc, so the public overlay
// was never applied to him. See OWNER_EXACT_CONTENT_VERSION above:
// first migration is an exact replace from the STATIC release
// only (a Firestore-sourced public copy may be the stale v124 and
// must neither block nor pollute the migration). Everything else
// in the owner state — profile, played/playedPrints, history,
// settings and a still-valid current game — is preserved as-is.
// Returns "migrated" for the exact replace, true for a later
// union merge of a newer release, false for no change.
function validCurrentGame(g,categories,questions){
  if(!g||typeof g!=="object"||Array.isArray(g))return false;
  if(!Array.isArray(g.cats)||!g.cats.length)return false;
  if(!g.board||typeof g.board!=="object"||Array.isArray(g.board))return false;
  if(!Array.isArray(g.teams)||g.teams.length!==2
     ||g.teams.some(t=>!t||typeof t!=="object"))return false;
  const catIds=new Set(categories.map(c=>c&&c.id));
  const qIds=new Set(questions.map(q=>q&&q.id));
  // Pre-replacement questions kept as reference only (data.js) so an
  // ongoing game board referencing them is never invalidated by an
  // exact-replace purge.
  (window.HABWAH_LEGACY_QUESTIONS||[]).forEach(q=>{if(q&&q.id)qIds.add(q.id);});
  const trial=(g.trialQuestions&&typeof g.trialQuestions==="object")
    ?g.trialQuestions:{};
  return g.cats.every(id=>typeof id==="string"&&catIds.has(id)
    &&Array.isArray(g.board[id])&&g.board[id].length>0
    &&g.board[id].every(cell=>cell&&typeof cell.qid==="string"
      &&(qIds.has(cell.qid)||!!trial[cell.qid])));
}
function mergePublicIntoOwner(state,pub){
  if(!state||!pub||!Array.isArray(pub.categories)
     ||!Array.isArray(pub.questions)||!pub.categories.length
     ||!pub.questions.length)return false;
  const pubVersion=Number(pub.version)||0;
  const stamp=Number(state.ownerExactContentVersion)||0;
  if(stamp<OWNER_EXACT_CONTENT_VERSION){
    // Exact migration only from the static v123 release (or a
    // later static release). A Firestore copy may be the stale
    // duplicate publish and must never be the migration source.
    if(pub.source!=="static"||pubVersion<OWNER_EXACT_STATIC_VERSION)
      return false;
    if(stamp>=1005){
      // v146 is a category purge, not a content rewrite: replace
      // only the listed categories, restore any missing static
      // items, and leave every other category / owner addition /
      // played history untouched.
      applyExactReplaceCategories(state,pub,true);
      guardPublishAgainstStale(state,pub);
      if(state.currentGame
         &&!validCurrentGame(state.currentGame,state.categories,state.questions))
        state.currentGame=null;
      state.ownerExactContentVersion=OWNER_EXACT_CONTENT_VERSION;
      if(pubVersion>(Number(state.contentVersion)||0))
        state.contentVersion=pubVersion;
      return "migrated";
    }
    state.categories=clone(pub.categories);
    state.questions=clone(pub.questions);
    if(state.currentGame
       &&!validCurrentGame(state.currentGame,state.categories,state.questions))
      state.currentGame=null;
    state.ownerExactContentVersion=OWNER_EXACT_CONTENT_VERSION;
    applyExactReplaceCategories(state,pub,true);
    // Until the force-publish lands (>=129) this state is based
    // on the static release version, whatever stale version the
    // duplicate doc claimed.
    state.contentVersion=pubVersion;
    return "migrated";
  }
  // Wholesale-replaced category purge: a migrated owner whose
  // state/overlay still carries pre-replacement questions (union
  // merge resurrected them) exact-replaces that category from
  // the static release, whatever version numbers say, then
  // force-publishes so the overlay is purged for everyone.
  if(pub.source==="static"&&exactReplacePending(state)){
    const changed=applyExactReplaceCategories(state,pub,true);
    if(state.currentGame
       &&!validCurrentGame(state.currentGame,state.categories,state.questions))
      state.currentGame=null;
    if(pubVersion>(Number(state.contentVersion)||0))
      state.contentVersion=pubVersion;
    return "migrated"; // persist marker + force-publish purge
  }
  // Never union-merge a contaminated overlay (no exact marker)
  // back into the owner state; wait for the static purge above.
  if(pub.source!=="static"&&exactReplacePending(state)
     &&exactReplacePending(pub))return false;
  // Already migrated: ignore the whole stale duplicate era.
  // A migrated owner reloading before his >=126 publish lands
  // (contentVersion still 128) must not union-merge the duplicate
  // 124/125 public copy back into his exact state.
  if(pubVersion<OWNER_PUBLISH_VERSION_FLOOR)return false;
  // Never re-apply the same/older release over owner edits or
  // deletions. Compare content versions only —
  // the migration stamp (125) must not block a future static
  // release that happens to share its number.
  const ownVersion=Number(state.contentVersion)||0;
  if(pubVersion<=ownVersion)return false;
  const before=contentHash(state.categories||[],state.questions||[]);
  const mergeById=(pubList,ownList)=>{
    const pubIds=new Set(pubList.map(x=>x&&x.id));
    return clone(pubList).concat(
      clone(ownList||[]).filter(x=>x&&!pubIds.has(x.id)));
  };
  state.categories=mergeById(pub.categories,state.categories);
  state.questions=mergeById(pub.questions,state.questions);
  state.contentVersion=pubVersion;
  return contentHash(state.categories,state.questions)!==before;
}
// Manual/auto publish guard: publishing from a stale owner state
// must never wipe newer static categories/questions. Union-merge
// any static item missing from the owner state back in before
// publish (owner's own edits to existing items win). Returns true
// if anything was restored.
function guardPublishAgainstStale(state,staticPub){
  if(!state||!staticPub||!Array.isArray(staticPub.categories)
     ||!Array.isArray(staticPub.questions))return false;
  let changed=false;
  const restore=(ownList,staticList)=>{
    const own=Array.isArray(ownList)?ownList:[];
    const ids=new Set(own.map(x=>x&&x.id));
    const missing=staticList.filter(x=>x&&!ids.has(x.id));
    if(missing.length)changed=true;
    return own.concat(clone(missing));
  };
  // Purge pre-replacement questions first: restoring missing
  // static items alone would publish old+new together (75).
  if(applyExactReplaceCategories(state,staticPub,true))changed=true;
  state.categories=restore(state.categories,staticPub.categories);
  state.questions=restore(state.questions,staticPub.questions);
  return changed;
}
// True while the exact migration has not happened yet, or it has
// happened but its >=129 publish has not landed yet.
function ownerMigrationPending(state){
  if(!state)return false;
  if((Number(state.ownerExactContentVersion)||0)
     <OWNER_EXACT_CONTENT_VERSION)return true;
  if(exactReplacePending(state))return true;
  return (Number(state.contentVersion)||0)<OWNER_PUBLISH_VERSION_FLOOR;
}
function readPublicCache(){
  try{const raw=localStorage.getItem(PUBLIC_KEY);if(!raw)return null;
    const d=JSON.parse(raw);return validPublic(d)?d:null;}catch(e){return null;}
}
function writePublicCache(d){
  try{if(d)localStorage.setItem(PUBLIC_KEY,JSON.stringify(d));
    else localStorage.removeItem(PUBLIC_KEY);}catch(e){}
}
// Provisional sign-in hint (uid/email/name only, never credentials):
// lets boot paint the right account's cached homepage instantly while
// Firebase Auth + the account doc load in the background. It grants
// nothing: isOwner/admin/writes still require the real Firebase user.
const AUTH_HINT_KEY="habwah_auth_hint_v1";
function readAuthHint(){
  try{const d=JSON.parse(localStorage.getItem(AUTH_HINT_KEY)||"null");
    return d&&d.uid&&d.email?d:null;}catch(e){return null;}
}
function writeAuthHint(user){
  try{if(user)localStorage.setItem(AUTH_HINT_KEY,JSON.stringify(
      {uid:user.uid,email:user.email||"",emailVerified:!!user.emailVerified,
       displayName:user.displayName||"",photoURL:user.photoURL||""}));
    else localStorage.removeItem(AUTH_HINT_KEY);}catch(e){}
}
const LocalAdapter={
  name:"local",
  async load(){return readLocal(GUEST_KEY)||seedState(null);},
  async save(state){writeLocal(GUEST_KEY,state);return true;}
};

const FirebaseAdapter={
  name:"firebase",
  user:null,
  status:"loading", // loading | signed-in | signed-out | local-only | offline | error
  syncStatus:"loading",
  _sdk:null,_auth:null,_db:null,_initPromise:null,_authReady:null,
  _loadedUid:undefined,_queue:Promise.resolve(),_pendingProfile:null,
  // Public-content overlay state. _frozen: original categories/
  // questions of each non-owner/guest doc+cache, restored on every
  // write so rules contentFrozen always passes.
  _public:readPublicCache(),_publicMeta:null,_publicFetchedAt:0,
  _staticPublic:null,_publishForce:false,
  _publicPromise:null,_frozen:{},_publishTimer:null,_publishing:null,
  _ownerCloudLoaded:false,_publicPendingApply:false,_bootPending:false,_provisionalUser:null,
  _ownerSyncTimer:null,_ownerLocalTimer:null,_ownerSyncDirty:false,_ownerSyncing:null,_ownerContentHash:null,_ownerHashKey:null,

  get isOwner(){return isOwnerUser(this.user);},
  _userInfo(user){
    if(!user)return null;
    const providers=(user.providerData||[]).map(p=>p&&p.providerId).filter(Boolean);
    return {uid:user.uid,displayName:user.displayName||"",email:user.email||"",
      photoURL:user.photoURL||"",phoneNumber:user.phoneNumber||"",
      emailVerified:!!user.emailVerified,providerIds:providers,
      isOwner:isOwnerUser(user)};
  },
  _emit(extra){
    const detail=Object.assign({status:this.status,syncStatus:this.syncStatus,
      user:this._userInfo(this.user)},extra||{});
    try{window.dispatchEvent(new CustomEvent("habwah-auth",{detail}));}catch(e){}
  },
  _setStatus(status){this.status=status;this._emit();},
  get publicContent(){return this._public;},
  get publicMeta(){
    if(!this._public&&!this._publicMeta)return null;
    const p=this._public||{};
    return Object.assign({version:p.version||0,
      updatedAt:p.updatedAtMillis||null,
      categories:(p.categories||[]).length,questions:(p.questions||[]).length,
      hash:p.hash||null},this._publicMeta||{});
  },
  _publicRef(){return this._sdk.fsMod.doc(this._db,PUBLIC_COLLECTION,PUBLIC_DOC);},
  _chunkRef(i){return this._sdk.fsMod.doc(this._db,PUBLIC_COLLECTION,"chunk_"+i);},
  // Content source for owner sync: before the exact migration the
  // static release wins even over a newer cached/Firestore copy
  // (stale v127); after it, the normal public copy applies.
  _ownerContentSource(state){
    if(state&&((Number(state.ownerExactContentVersion)||0)
       <OWNER_EXACT_CONTENT_VERSION||exactReplacePending(state))){
      if(this._staticPublic)return this._staticPublic;
      if(this._public&&this._public.source==="static")return this._public;
      return null; // wait for static; never migrate from Firestore
    }
    return this._public;
  },
  // Read meta + all chunks, assembled. Returns null if unpublished,
  // throws/returns {invalid:true} on malformed content.
  // Meta doc only (1 read): version check without chunk reads.
  async _readPublicMeta(){
    const snap=await this._sdk.fsMod.getDoc(this._publicRef());
    if(!snap.exists())return null;
    const d=snap.data();
    return validPublic(d)?d:{invalid:true};
  },
  async _readPublic(meta){
    const d=meta||await this._readPublicMeta();
    if(!d||d.invalid)return d;
    let questions=d.questions;
    const chunks=d.chunks||0;
    if(chunks>0){
      const snaps=await Promise.all(
        Array.from({length:chunks},(_,i)=>
          this._sdk.fsMod.getDoc(this._chunkRef(i+1))));
      questions=[];
      for(const cs of snaps){
        if(!cs.exists()||!validChunk(cs.data()))return {invalid:true};
        questions=questions.concat(cs.data().questions);
      }
      if(questions.length>10000)return {invalid:true};
      if(d.questionCount!==undefined&&questions.length!==d.questionCount)
        return {invalid:true};
    }
    return {categories:d.categories,questions,version:Number(d.version)||0,
      chunks,updatedAt:d.updatedAt,
      exactReplaceApplied:Object.fromEntries(
        Object.keys(STATIC_EXACT_REPLACE_CATEGORIES)
          .map(catId=>[catId,exactMarker(d,catId)]))};
  },
  _frozenKey(user){return user?user.uid:"guest";},
  _captureFrozen(user,state){
    if(!state||isOwnerUser(user))return;
    this._frozen[this._frozenKey(user)]=
      {categories:clone(state.categories||[]),questions:clone(state.questions||[])};
  },
  // Replace overlay content with the doc's original frozen content
  // before any cloud/local-cache write for non-owners and guests.
  _stripOverlay(snapshot,user){
    if(!snapshot||isOwnerUser(user))return snapshot;
    const f=this._frozen[this._frozenKey(user)];
    // A frozen baseline identical to the public overlay is
    // contamination (overlay captured as if it were the doc's own
    // content): writing it back breaks validCreate caps and the
    // content freeze. Seed content is the safe baseline instead.
    const contaminated=f&&this._public
      &&contentHash(f.categories,f.questions)===this._public.hash;
    if(f&&!contaminated){snapshot.categories=clone(f.categories);snapshot.questions=clone(f.questions);}
    else if(this._public){
      // No frozen baseline known: seed content is the only safe
      // create-valid content (caps 25/200 in rules validCreate).
      snapshot.categories=clone(window.HABWAH_SEED.categories);
      snapshot.questions=clone(window.HABWAH_SEED.questions);
    }
    return snapshot;
  },
  _applyOverlay(state,user){
    if(!state||isOwnerUser(user)||!this._public)return state;
    state.categories=clone(this._public.categories);
    state.questions=clone(this._public.questions);
    return state;
  },
  async _fetchPublic(force){
    const now=Date.now();
    if(!force&&this._publicPromise)return this._publicPromise;
    if(!force&&now-this._publicFetchedAt<30000&&this._publicFetchedAt)
      return this._public;
    this._publicPromise=(async()=>{
      try{
        // Static content first: zero Firestore reads. Fall through
        // to the Firestore public docs only if it is unavailable.
        try{
          const res=await fetch("content.json?v="+STATIC_CONTENT_VERSION,
            {});
          if(res.ok){
            const d=await res.json();
            if(validPublic(d)&&d.questions.length){
              this._publicFetchedAt=Date.now();
              let next={categories:d.categories,questions:d.questions,
                version:Number(d.version)||STATIC_CONTENT_VERSION,
                updatedAtMillis:d.updatedAtMillis||null,source:"static",
                hash:contentHash(d.categories,d.questions)};
              // Record the static release before any newer cached
              // overlay replaces it: owner migration needs v128
              // even when a stale Firestore v124 outranks it.
              this._staticPublic=next;
              // Keep a cached Firestore overlay only if it was
              // published after this static release (see
              // overlaySupersedesStatic): a stale owner publish
              // with a higher version number must not win.
              const prevHash=this._public?this._public.hash:null;
              const prevVersion=this._public?this._public.version:null;
              if(overlaySupersedesStatic(this._public,next))
                next=this._public;
              // Purge pre-replacement questions from a
              // contaminated overlay (no exact marker) before
              // anyone plays from it; marker-carrying overlays
              // (clean publish / later owner additions) pass.
              if(next!==this._staticPublic
                 &&applyExactReplaceCategories(next,this._staticPublic,false))
                next.hash=contentHash(next.categories,next.questions);
              this._public=next;if(prevHash!==next.hash)writePublicCache(next);
              this._publicMeta={status:"published",error:null,
                source:next.source||"static"};
              // Throttled Firestore version check (meta only).
              // Bypass the throttle while the cached copy predates
              // the exact-migration publish floor: clients holding
              // the stale v127 publish must pick up
              // the exact >=129 publish on next load, not in 6h.
              if(publicCheckDue()
                 ||(next.version||0)<OWNER_PUBLISH_VERSION_FLOOR){
                markPublicCheck(); // mark first: quota errors throttle too
                try{
                  await this._init();
                  const meta=await this._readPublicMeta();
                  if(meta&&!meta.invalid
                     &&overlaySupersedesStatic(
                       {version:Number(meta.version)||0,
                        updatedAtMillis:metaUpdatedMillis(meta)},
                       this._staticPublic)
                     &&(Number(meta.version)||0)>(next.version||0)){
                    const full=await this._readPublic(meta);
                    if(full&&!full.invalid&&full.questions.length){
                      const millis=full.updatedAt
                        &&typeof full.updatedAt.toMillis==="function"
                        ?full.updatedAt.toMillis():null;
                      next={categories:full.categories,
                        questions:full.questions,version:full.version,
                        updatedAtMillis:millis,source:"firestore",
                        exactReplaceApplied:full.exactReplaceApplied||null,
                        hash:contentHash(full.categories,full.questions)};
                      if(applyExactReplaceCategories(
                           next,this._staticPublic,false))
                        next.hash=contentHash(next.categories,next.questions);
                      this._public=next;writePublicCache(next);
                      this._publicMeta={status:"published",error:null,
                        source:"firestore"};
                    }
                  }
                }catch(e){/* quota/offline: keep static/cached content */}
              }
              const changed=prevHash!==next.hash
                ||prevVersion!==next.version;
              return {content:next,changed};
            }
          }
        }catch(e){/* static unavailable: Firestore fallback below */}
        if(this._public&&!publicCheckDue()
           &&(this._public.version||0)>=OWNER_PUBLISH_VERSION_FLOOR){
          this._publicFetchedAt=Date.now();
          return {content:this._public,changed:false};
        }
        markPublicCheck();
        await this._init();
        const d=await this._readPublic();
        this._publicFetchedAt=Date.now();
        if(d&&!d.invalid){
          const millis=d.updatedAt&&typeof d.updatedAt.toMillis==="function"
            ?d.updatedAt.toMillis():null;
          const next={categories:d.categories,questions:d.questions,
            version:d.version,updatedAtMillis:millis,source:"firestore",
            exactReplaceApplied:d.exactReplaceApplied||null,
            hash:contentHash(d.categories,d.questions)};
          const changed=!this._public||this._public.hash!==next.hash
            ||this._public.version!==next.version;
          this._public=next;writePublicCache(next);
          this._publicMeta={status:"published",error:null};
          return {content:next,changed};
        }
        if(!d){
          // Never published yet (or removed): seed fallback.
          const changed=!!this._public;
          this._public=null;writePublicCache(null);
          this._publicMeta={status:"unpublished",error:null};
          return {content:null,changed};
        }
        this._publicMeta={status:"error",error:"invalid-public-content"};
        return {content:this._public,changed:false};
      }catch(e){
        // Rules not published yet / offline: keep cached overlay.
        this._publicFetchedAt=Date.now();
        this._publicMeta={status:this._public?"published":"unpublished",
          error:(e&&e.code)||"fetch-failed"};
        return {content:this._public,changed:false};
      }finally{this._publicPromise=null;}
    })();
    return this._publicPromise;
  },
  // Refresh public content (focus/interval/manual). Applies overlay
  // to the live state unless a game is in progress (board question
  // ids must keep resolving); deferred apply happens on next save
  // after the game ends, or next load.
  async refreshPublicContent(force){
    const liveState=window.HabwahDB&&window.HabwahDB.state;
    const ownerNeedsMerge=this.isOwner&&liveState
      &&(ownerMigrationPending(liveState)
        ||(this._public&&(Number(this._public.version)||0)
          >(Number(liveState.contentVersion)||0)));
    if(!force&&!ownerNeedsMerge&&this._lastPublicFetch
       &&Date.now()-this._lastPublicFetch<600000)return false;
    this._lastPublicFetch=Date.now();
    const before=this._public?this._public.hash:null;
    const res=await this._fetchPublic(force);
    const after=this._public?this._public.hash:null;
    const state=window.HabwahDB&&window.HabwahDB.state;
    const ownerStillNeedsMerge=this.isOwner&&state
      &&(ownerMigrationPending(state)
        ||(this._public&&(Number(this._public.version)||0)
          >(Number(state.contentVersion)||0)));
    if(before===after&&!this._publicPendingApply
       &&!ownerStillNeedsMerge)return false;
    if(!state)return true;
    if(state.currentGame&&!state.currentGame.finished){
      this._publicPendingApply=true;return true;
    }
    this._publicPendingApply=false;
    if(this.isOwner){
      // Owner: merge newer public content into his own state
      // (never a blind overlay replace — his admin edits stay),
      // then persist; save() only re-publishes if the merged
      // content still differs from public (owner-only extras).
      const merged=mergePublicIntoOwner(state,this._ownerContentSource(state));
      if(merged){
        this._emit({state,publicContentChanged:true});
        this.save(state).catch(()=>{});
        if(merged==="migrated")this._schedulePublish(state,true);
      }else if(ownerMigrationPending(state)
               &&(Number(state.ownerExactContentVersion)||0)
                 >=OWNER_EXACT_CONTENT_VERSION){
        // Migrated earlier but the >=129 publish never landed.
        this._schedulePublish(state,true);
      }
      return true;
    }
    this._applyOverlay(state,this.user);
    this._emit({state,publicContentChanged:true});
    return true;
  },
  // Owner only: publish current categories+questions for everyone.
  // Reads the live public doc first for version monotonicity and to
  // skip no-op publishes. Only content fields — never profile,
  // history, entitlements, codes or reports.
  async publishPublicContent(state,force){
    if(!this.isOwner)
      throw Object.assign(new Error("owner-only"),{code:"owner-only"});
    if(this._publishing)return this._publishing;
    this._publishing=(async()=>{
      await this._init();
      // Never publish a stale owner doc over a newer static
      // release: merge the static content in first (static
      // source only — Firestore-sourced public content is the
      // owner's own earlier publish and must not revert edits).
      try{await this._fetchPublic(false);}catch(e){}
      if(this._staticPublic){
        mergePublicIntoOwner(state,this._staticPublic);
        guardPublishAgainstStale(state,this._staticPublic);
      }else if(exactReplacePending(state)){
        // Publishing now could re-contaminate the overlay with
        // pre-replacement questions; wait for the static release.
        throw Object.assign(new Error("exact-replace-pending"),
          {code:"exact-replace-pending"});
      }
      stampExactCategoryMarkers(state);
      const categories=clone(state.categories||[]);
      const questions=clone(state.questions||[]);
      if(categories.length>200||questions.length>10000)
        throw Object.assign(new Error("content-too-large"),
          {code:"content-too-large"});
      const hash=contentHash(categories,questions);
      let version=0,oldChunks=0;
      try{
        // Meta only: reading all chunks (1.1MB) on every publish
        // was a major owner delay. Hash compare uses the copy we
        // already hold when its version matches the live meta.
        const meta=await this._readPublicMeta();
        if(meta&&!meta.invalid){
          version=Number(meta.version)||0;oldChunks=meta.chunks||0;
          const known=this._public&&this._public.version===version
            ?this._public:null;
          if(version>=OWNER_PUBLISH_VERSION_FLOOR
             &&!exactReplacePending(meta)
             &&known&&known.hash===hash){
            if(version>(Number(state.contentVersion)||0))
              state.contentVersion=version;
            this._publicMeta={status:"published",error:null};
            this._emit({publicMeta:this.publicMeta});
            return this.publicMeta;
          }
        }
      }catch(e){
        if(e&&e.code==="permission-denied")throw e; // rules not live yet
        console.warn("Habwah public version read:",e);
      }
      // Sharded publish: chunk docs first (each <700KB), then the
      // meta doc pointing at them. Readers only follow meta, so a
      // publish interrupted before meta never exposes a half set
      // under a new version.
      const parts=splitQuestions(questions);
      // Version floor: a publish must always outrank the static
      // release clients already have, otherwise clients keep the
      // static content and the owner's edit never reaches them
      // (Firestore versions historically lagged content.json).
      const newVersion=Math.max(version,STATIC_CONTENT_VERSION,
        Number(state.contentVersion)||0,
        OWNER_PUBLISH_VERSION_FLOOR-1)+1;
      const stamp={version:newVersion,
        updatedAt:this._sdk.fsMod.serverTimestamp(),
        updatedBy:this.user.uid};
      await Promise.all(parts.map((qs,i)=>
        this._sdk.fsMod.setDoc(this._chunkRef(i+1),
          Object.assign({questions:qs},stamp))));
      await this._sdk.fsMod.setDoc(this._publicRef(),Object.assign({
        categories,questions:[],chunks:parts.length,
        questionCount:questions.length},stamp));
      // Best-effort cleanup of stale chunks from a larger publish.
      for(let i=parts.length+1;i<=oldChunks;i++){
        try{await this._sdk.fsMod.deleteDoc(this._chunkRef(i));}
        catch(e){console.warn("Habwah stale chunk cleanup:",e);}
      }
      state.contentVersion=newVersion;
      this._public={categories,questions,version:newVersion,
        updatedAtMillis:Date.now(),hash,source:"firestore",
        exactReplaceApplied:clone(state.exactReplaceApplied||{})};
      this._publicFetchedAt=Date.now();
      writePublicCache(this._public);
      this._publicMeta={status:"published",error:null};
      this._emit({publicMeta:this.publicMeta});
      return this.publicMeta;
    })();
    try{return await this._publishing;}
    catch(e){
      this._publicMeta={status:"error",error:(e&&e.code)||"publish-failed"};
      this._emit({publicMeta:this.publicMeta});
      throw e;
    }finally{this._publishing=null;}
  },
  _schedulePublish(state,force){
    if(!this.isOwner)return;
    if(force)this._publishForce=true;
    clearTimeout(this._publishTimer);
    this._publishTimer=setTimeout(()=>{
      const live=(window.HabwahDB&&window.HabwahDB.state)||state;
      const forcePublish=this._publishForce;this._publishForce=false;
      this.publishPublicContent(live,forcePublish)
        .catch(e=>console.warn("Habwah publish for all failed:",e));
    },800);
  },
  _enqueue(fn){
    const run=this._queue.then(fn,fn);
    this._queue=run.then(()=>{},()=>{});
    return run;
  },
  async _init(){
    if(this._sdk)return this._sdk;
    if(this._initPromise)return this._initPromise;
    const cfg=window.HABWAH_CLOUD.firebase;
    this._initPromise=(async()=>{
      let appMod,authMod,fsMod;
      const override=window.HABWAH_FIREBASE_SDK_OVERRIDE;
      if(override){({appMod,authMod,fsMod}=override);}
      else{
        [appMod,authMod,fsMod]=await Promise.all([
          import(SDK+"firebase-app.js"),
          import(SDK+"firebase-auth.js"),
          import(SDK+"firebase-firestore.js")]);
      }
      const app=appMod.initializeApp({
        apiKey:cfg.apiKey,authDomain:cfg.authDomain,projectId:cfg.projectId,
        storageBucket:cfg.storageBucket,messagingSenderId:cfg.messagingSenderId,
        appId:cfg.appId});
      this._auth=authMod.getAuth(app);
      this._db=cfg.databaseId?fsMod.getFirestore(app,cfg.databaseId)
                              :fsMod.getFirestore(app);
      this._sdk={appMod,authMod,fsMod,app};
      this._authReady=new Promise(resolve=>{
        let first=true;
        authMod.onAuthStateChanged(this._auth,user=>{
          const prevUid=this.user?this.user.uid:null;
          this.user=user||null;writeAuthHint(user||null);
          if(first){first=false;resolve(user||null);}
          else if(prevUid!==(user?user.uid:null)){
            // Account switch / sign-out: load that account's own state.
            this._activate(user||null).catch(e=>console.warn("Habwah account switch:",e));
          }else{
            this.status=user?"signed-in":"signed-out";this._emit();
          }
        },err=>{console.warn("Firebase auth:",err);
          this._setStatus("error");if(first){first=false;resolve(null);}});
      });
      return this._sdk;
    })();
    try{return await this._initPromise;}
    catch(e){this._initPromise=null;this._setStatus("offline");throw e;}
  },
  _stateRef(user){
    const path=statePathForUser(user||this.user);
    return this._sdk.fsMod.doc(this._db,path[0],path[1]);
  },
  async _waitAuth(ms){
    const timeout=new Promise(r=>setTimeout(()=>r(undefined),ms));
    return Promise.race([this._init().then(()=>this._authReady),timeout]);
  },
  _applyPendingProfile(state,user){
    const extra=this._pendingProfile;
    if(!extra||!state)return state;
    state.profile=Object.assign({},profileFromUser(user,extra),state.profile||{});
    if(extra.displayName&&!state.profile.firstName){
      const p=profileFromUser(user,extra);
      state.profile.firstName=p.firstName;state.profile.lastName=p.lastName;}
    if(extra.phone&&!state.profile.phone)state.profile.phone=extra.phone;
    if(extra.country)state.profile.country=extra.country;
    if(extra.termsVersion&&state.profile.termsVersion!==extra.termsVersion){
      state.profile.termsVersion=extra.termsVersion;
      state.profile.termsAcceptedAt=extra.termsAcceptedAt||new Date().toISOString();}
    if(user&&user.email)state.profile.email=user.email;
    if(user&&user.photoURL&&!state.profile.avatar)state.profile.avatar=user.photoURL;
    return state;
  },
  _ownerHash(state){
    // Cache by array identity+lengths: play saves reuse the same
    // arrays, so hashing 1.1MB per save is avoided. Admin edits
    // replace/push/splice arrays (identity or length changes);
    // in-place field edits are caught because save() clears the
    // cache whenever the admin tab is the caller via _ownerDirty.
    const key=(state.categories||[]).length+":"+(state.questions||[]).length;
    if(this._ownerHashKey===key&&this._ownerCatsRef===state.categories
       &&this._ownerQsRef===state.questions&&this._ownerContentHash)
      return this._ownerContentHash;
    const h=contentHash(state.categories||[],state.questions||[]);
    this._ownerHashKey=key;this._ownerCatsRef=state.categories;
    this._ownerQsRef=state.questions;this._ownerContentHash=h;
    return h;
  },
  // Coalesced background owner sync: UI never waits on Firestore.
  // Latest live state wins; one sync in flight, rerun once if
  // dirtied meanwhile. Content differing from public publishes
  // first (publish-to-all preserved), then the light doc pushes.
  _scheduleOwnerSync(){
    this._ownerSyncDirty=true;
    clearTimeout(this._ownerSyncTimer);
    this._ownerSyncTimer=setTimeout(()=>this._runOwnerSync(),600);
  },
  async _runOwnerSync(){
    if(this._ownerSyncing)return this._ownerSyncing;
    this._ownerSyncing=(async()=>{
      while(this._ownerSyncDirty){
        this._ownerSyncDirty=false;
        const state=window.HabwahDB&&window.HabwahDB.state;
        const user=this.user;
        if(!state||!isOwnerUser(user))break;
        try{
          if(!this._sdk)await this._init();
          const hash=this._ownerHash(state);
          const needsPublish=ownerMigrationPending(state)||!this._public
            ||this._public.hash!==hash;
          if(needsPublish){
            await this.publishPublicContent(state,ownerMigrationPending(state));
            this._ownerContentPublishedHash=this._ownerHash(state);
          }else this._ownerContentPublishedHash=hash;
          await this._push(state,user);
          this._ownerCloudLoaded=true;
          if(this.syncStatus!=="synced"){this.syncStatus="synced";this.status="signed-in";this._emit();}
        }catch(e){
          console.warn("Habwah owner background sync:",e);
          const denied=e&&e.code==="permission-denied";
          this.syncStatus=denied?"local-only":"offline";
          this.status=denied?"local-only":"signed-in";
          try{localStorage.setItem(pendingKeyForUser(user),"1");}catch(_){}
          this._emit();
          break;
        }
      }
    })();
    try{return await this._ownerSyncing;}
    finally{this._ownerSyncing=null;}
  },
  async _push(state,user){
    const target=user||this.user;
    if(!target)throw new Error("not-signed-in");
    const {fsMod}=this._sdk;
    const clean=normalizeEntitlements(
      this._stripOverlay(clone(state),target),target);
    // Owner doc light: once content is published for everyone
    // (habwah_public chunks + static), the legacy owner doc must
    // not carry all 1890 questions again — at ~1.1MB JSON it
    // exceeds Firestore's 1MiB doc limit and every save crawled
    // or failed. Content hydrates back from public/static on
    // load; profile/played/history/currentGame stay in the doc.
    if(isOwnerUser(target)&&this._ownerContentPublishedHash
       &&this._ownerContentPublishedHash===this._ownerHash(state)){
      clean.categories=[];clean.questions=[];
      clean.ownerContentLight=true;
      clean.ownerContentHash=this._ownerContentPublishedHash;
    }
    await fsMod.setDoc(this._stateRef(target),Object.assign(clean,{
      updatedAt:fsMod.serverTimestamp(),updatedBy:target.uid}));
    try{localStorage.removeItem(pendingKeyForUser(target));}catch(e){}
  },
  // Load state for exactly this user (or guest). Never falls back to
  // another account's doc/cache.
  async _loadForUser(user){
    const key=cacheKeyForUser(user);
    const local=readLocal(key);
    // Fetch global content in parallel; cached overlay applies
    // immediately, fresh copy within a short wait.
    // Content hydrates in the background (cached overlay applies
    // now, fresh copy emits publicContentChanged): never block the
    // homepage on the 1.2MB content.json fetch/parse.
    const publicFetch=this._fetchPublic(false).catch(()=>null);
    const waitPublic=async()=>{publicFetch.then(
      ()=>this.refreshPublicContent(false)).catch(()=>{});};
    if(!user){
      this.syncStatus="local";this.status="signed-out";
      const guest=local||seedState(null);
      this._captureFrozen(null,guest);
      await waitPublic();
      return this._applyOverlay(guest,null);
    }
    try{
      const snap=await this._sdk.fsMod.getDoc(this._stateRef(user));
      if(snap.exists()&&validState(snap.data())){
        const cloud=this._applyPendingProfile(normalize(snap.data()),user);
        this._captureFrozen(user,cloud);
        writeLocal(key,cloud);
        try{localStorage.removeItem(pendingKeyForUser(user));}catch(e){}
        this.syncStatus="synced";this.status="signed-in";
        if(isOwnerUser(user)){
          this._ownerCloudLoaded=true;
          await waitPublic();
          // Light owner doc: content lives in public/static.
          // Hydrate from public copy, else full local cache.
          if(cloud.ownerContentLight&&(!cloud.questions||!cloud.questions.length)){
            const src=this._ownerContentSource(cloud)||this._staticPublic;
            if(src&&src.questions&&src.questions.length){
              cloud.categories=clone(src.categories);
              cloud.questions=clone(src.questions);
            }else if(local&&local.questions&&local.questions.length){
              cloud.categories=local.categories;cloud.questions=local.questions;
            }
            if(cloud.ownerContentHash)
              this._ownerContentPublishedHash=cloud.ownerContentHash;
          }
          // Newer public release (static content.json or a
          // publish from another device) merges into the owner
          // state so he sees the same categories as everyone;
          // persist the merge to his doc. Publish back only if
          // merged content still differs from public (owner-only
          // extras / first publish) — never republish a stale
          // doc over a newer release.
          const merged=mergePublicIntoOwner(cloud,this._ownerContentSource(cloud));
          if(merged){
            writeLocal(key,cloud);
            this._push(cloud,user).catch(e=>
              console.warn("Habwah owner content merge sync:",e));
          }
          if(merged==="migrated"||ownerMigrationPending(cloud)
             ||!this._public
             ||this._public.hash!==contentHash(cloud.categories,cloud.questions))
            this._schedulePublish(cloud,merged==="migrated"
              ||ownerMigrationPending(cloud));
          return cloud;
        }
        await waitPublic();
        return this._applyOverlay(cloud,user);
      }
      // No cloud doc yet.
      let initial;
      if(isOwnerUser(user)){
        // Owner: exactly the legacy behavior — seed his existing doc
        // from his legacy local cache / seed data. Nothing changes.
        initial=local||seedState(user,this._pendingProfile);
      }else{
        // New independent account: his own local cache if he already
        // played local-only, otherwise a fresh seed. Never guest or
        // owner data.
        initial=local||seedState(user,this._pendingProfile);
        initial=this._applyPendingProfile(initial,user);
        // First cloud doc must pass validCreate: seed-sized content
        // (never the public overlay), no minted credit/codes from a
        // tampered local cache. Trial entitlement is preserved.
        initial.trialGamesLeft=Math.min(1,Math.max(0,
          Number(initial.trialGamesLeft??(initial.trial&&initial.trial.gamesLeft))||0));
        makeCreateValid(initial,user);
      }
      this._captureFrozen(user,initial);
      writeLocal(key,initial);
      try{
        await this._push(initial,user);
        this.syncStatus="synced";
        if(isOwnerUser(user))this._ownerCloudLoaded=true;
      }catch(e){
        console.warn("Habwah first sync deferred:",e);
        this.syncStatus=(e&&e.code==="permission-denied")?"local-only":"offline";
        try{localStorage.setItem(pendingKeyForUser(user),"1");}catch(_){}
      }
      this.status=this.syncStatus==="local-only"?"local-only":"signed-in";
      if(isOwnerUser(user)){
        await waitPublic();
        const merged=mergePublicIntoOwner(initial,this._ownerContentSource(initial));
        if(merged){
          writeLocal(key,initial);
          this._push(initial,user).then(()=>{this._ownerCloudLoaded=true;})
            .catch(e=>console.warn("Habwah owner content merge sync:",e));
        }
        if(this._ownerCloudLoaded&&(merged==="migrated"
           ||ownerMigrationPending(initial)||!this._public
           ||this._public.hash!==contentHash(initial.categories,initial.questions)))
          this._schedulePublish(initial,merged==="migrated"
            ||ownerMigrationPending(initial));
        return initial;
      }
      await waitPublic();
      return this._applyOverlay(initial,user);
    }catch(e){
      console.warn("Habwah cloud load, using this account's local cache:",e);
      const denied=e&&e.code==="permission-denied";
      this.syncStatus=denied?"local-only":"offline";
      this.status=denied?"local-only":"signed-in";
      const fallback=local||seedState(user,this._pendingProfile);
      // Overlay-sized local content is not this account's frozen
      // baseline; capturing it would poison every later write.
      if(!isOwnerUser(user)
         &&(fallback.categories.length>25||fallback.questions.length>200)){
        fallback.categories=clone(window.HABWAH_SEED.categories);
        fallback.questions=clone(window.HABWAH_SEED.questions);
      }
      this._captureFrozen(user,fallback);
      await waitPublic();
      if(isOwnerUser(user)){
        // Merge newer public content into the cached owner state
        // so new categories show even offline; the fallback is
        // still never auto-published (may be stale).
        mergePublicIntoOwner(fallback,this._ownerContentSource(fallback));
        writeLocal(key,fallback);
        return fallback;
      }
      writeLocal(key,fallback);
      return this._applyOverlay(fallback,user);
    }
  },
  _activate(user,force){
    return this._enqueue(async()=>{
      const uid=user?user.uid:null;
      if(!force&&this._loadedUid===uid&&window.HabwahDB&&window.HabwahDB.state){
        this._emit();return window.HabwahDB.state;
      }
      const state=await this._loadForUser(user);
      this._loadedUid=uid;
      this._pendingProfile=null;
      if(window.HabwahDB)window.HabwahDB.state=state;
      this._emit({state,accountChanged:true});
      return state;
    });
  },
  async load(){
    if(!this._flushHooked){this._flushHooked=true;
      const flush=()=>{const st=window.HabwahDB&&window.HabwahDB.state;
        if(st&&isOwnerUser(this.user))writeLocal(LEGACY_KEY,st);};
      document.addEventListener("visibilitychange",()=>{
        if(document.visibilityState==="hidden")flush();});
      window.addEventListener("beforeunload",flush);}
    // Instant boot: paint from this account's local cache (owner
    // legacy cache for popo, per-uid cache, or guest cache) while
    // Firebase SDK/Auth and the account doc — the owner's doc
    // carries all questions/history, so it is the slow part —
    // load in the background and hydrate via accountChanged.
    const hint=readAuthHint();
    this._provisionalUser=hint;
    this._bootPending=true;
    const hintUser=hint?{uid:hint.uid,email:hint.email,
      emailVerified:!!hint.emailVerified}:null;
    const key=cacheKeyForUser(hintUser);
    let state=readLocal(key)||seedState(hintUser,
      hint?{displayName:hint.displayName}:null);
    this._captureFrozen(hintUser,state);
    if(!isOwnerUser(hintUser))state=this._applyOverlay(state,hintUser);
    this.syncStatus="local";this.status=hint?"loading":"signed-out";
    this._fetchPublic(false)
      .then(()=>this.refreshPublicContent(false)).catch(()=>{});
    (async()=>{
      try{
        await this._init();
        const user=await this._authReady;
        this.user=user||null;
        if(user||hint)await this._activate(user||null);
        else{this.status="signed-out";this.syncStatus="local";this._emit();}
      }catch(e){
        console.warn("Firebase background boot, cached state kept:",e);
        this.syncStatus="offline";this.status="offline";this._emit();
      }finally{this._bootPending=false;this._provisionalUser=null;this._emit();}
    })();
    return state;
  },
  async save(state){
    const user=this.user;
    const key=cacheKeyForUser(user);
    if(isOwnerUser(user)){
      // Optimistic owner save: starting a game / deleting a
      // question must not wait on cloning+stringifying ~1.1MB,
      // a whole-doc Firestore write, and a full publish.
      // Local cache write is debounced/coalesced (flushed on
      // hide/unload below); cloud sync+publish run coalesced
      // in the background. In-place admin field edits clear
      // the hash cache so publish-to-all still triggers.
      if(this._adminDirty){this._ownerContentHash=null;this._adminDirty=false;}
      clearTimeout(this._ownerLocalTimer);
      this._ownerLocalTimer=setTimeout(()=>{
        const live=(window.HabwahDB&&window.HabwahDB.state)||state;
        writeLocal(key,live);
      },400);
      this._scheduleOwnerSync();
      if(this._publicPendingApply&&(!state.currentGame||state.currentGame.finished)){
        this._publicPendingApply=false;
        const merged=mergePublicIntoOwner(state,this._ownerContentSource(state));
        if(merged){this._emit({state,publicContentChanged:true});
          this._scheduleOwnerSync();}
      }
      return true;
    }
    const snapshot=normalizeEntitlements(
      this._stripOverlay(clone(state),user),user);
    writeLocal(key,snapshot);
    if(!user){
      if(this._publicPendingApply&&(!state.currentGame||state.currentGame.finished)){
        this._publicPendingApply=false;this._applyOverlay(state,null);
        this._emit({state,publicContentChanged:true});}
      return true;
    }
    return this._enqueue(async()=>{
      // If the account switched while queued, do not write the old
      // account's state into the new account's doc.
      if((this.user?this.user.uid:null)!==user.uid)return false;
      try{
        if(!this._sdk)await this._init();
        await this._push(snapshot,user);
        if(this.syncStatus!=="synced"){this.syncStatus="synced";this.status="signed-in";this._emit();}
        // Owner content edits reach everyone automatically.
        if(isOwnerUser(user)){
          this._ownerCloudLoaded=true;
          if(ownerMigrationPending(state)||!this._public||this._public.hash
             !==contentHash(state.categories,state.questions))
            this._schedulePublish(state,ownerMigrationPending(state));
        }
        if(this._publicPendingApply
           &&(!state.currentGame||state.currentGame.finished)){
          this._publicPendingApply=false;
          if(isOwnerUser(user)){
            const merged=mergePublicIntoOwner(state,this._ownerContentSource(state));
            if(merged){
              writeLocal(key,state);
              this._emit({state,publicContentChanged:true});
              if(merged==="migrated"){
                this._schedulePublish(state,true);
                this.save(state).catch(()=>{});
              }
            }
          }else{
            this._applyOverlay(state,user);
            this._emit({state,publicContentChanged:true});
          }
        }
        return true;
      }catch(e){
        console.warn("Habwah save failed (kept in this account's local cache):",e);
        const denied=e&&e.code==="permission-denied";
        this.syncStatus=denied?"local-only":"offline";
        this.status=denied?"local-only":"signed-in";
        try{localStorage.setItem(pendingKeyForUser(user),"1");}catch(_){}
        this._emit();
        return false;
      }
    });
  },
  // Push current state and confirm cloud entitlements. Fail-closed
  // helper for game start: resolves true only if cloud write/read
  // succeeded; on permission-denied, adopts cloud content +
  // entitlements (trial = min(local,cloud) so a locally-consumed
  // trial is never resurrected) and retries once.
  async syncNow(state){
    const user=this.user;
    if(!user)return true;
    if(isOwnerUser(user))return this.save(state);
    return this._enqueue(async()=>{
      if((this.user?this.user.uid:null)!==user.uid)return false;
      try{
        if(!this._sdk)await this._init();
        await this._push(normalizeEntitlements(clone(state),user),user);
        this.syncStatus="synced";this.status="signed-in";this._emit();
        return true;
      }catch(e1){
        try{
          const snap=await this._sdk.fsMod.getDoc(this._stateRef(user));
          if(snap.exists()&&validState(snap.data())){
            const cloud=normalize(snap.data());
            const localTrial=typeof state.trialGamesLeft==="number"?state.trialGamesLeft:1;
            const cloudTrial=typeof cloud.trialGamesLeft==="number"?cloud.trialGamesLeft
              :(cloud.trial&&typeof cloud.trial.gamesLeft==="number"?cloud.trial.gamesLeft:1);
            // Cloud content is frozen by rules; adopt it as the
            // write baseline, keep public overlay for display.
            // Entitlements from cloud, except trial never goes up.
            this._captureFrozen(user,cloud);
            state.creditGames=typeof cloud.creditGames==="number"?cloud.creditGames
              :Math.max(0,Number(cloud.credit&&cloud.credit.games)||0);
            state.redeemedCodes=Array.isArray(cloud.redeemedCodes)?cloud.redeemedCodes:[];
            state.trialGamesLeft=Math.min(localTrial,cloudTrial);
            normalizeEntitlements(state,user);
            await this._push(clone(state),user);
            this.syncStatus="synced";this.status="signed-in";
            writeLocal(cacheKeyForUser(user),
              this._stripOverlay(clone(state),user));
            this._applyOverlay(state,user);
            this._emit({state});
            return true;
          }
          // No cloud doc yet (first sync was denied/deferred):
          // create it now with a validCreate-safe snapshot instead
          // of failing forever. Only when no credit/codes would be
          // lost — a create can never carry minted credit.
          const localCredit=typeof state.creditGames==="number"
            ?state.creditGames:0;
          if(!snap.exists()&&localCredit===0
             &&!(Array.isArray(state.redeemedCodes)&&state.redeemedCodes.length)){
            const fresh=makeCreateValid(clone(state),user);
            this._captureFrozen(user,fresh);
            await this._push(fresh,user);
            this.syncStatus="synced";this.status="signed-in";
            writeLocal(cacheKeyForUser(user),clone(fresh));
            this._applyOverlay(state,user);
            this._emit({state});
            return true;
          }
        }catch(e2){console.warn("Habwah syncNow reconcile failed:",e2);}
        const denied=e1&&e1.code==="permission-denied";
        this.syncStatus=denied?"local-only":"offline";
        this.status=denied?"local-only":"signed-in";
        this._emit();
        return false;
      }
    });
  },
  // Atomically consume one entitlement AND persist the started game
  // (full state snapshot) in one Firestore transaction. Throws if
  // cloud entitlement is insufficient or write is denied — caller
  // must NOT start the game (fail closed, no local-only free games).
  async startGameCloud(state,kind){
    const user=this.user;
    if(!user||isOwnerUser(user))return true;
    await this._init();
    const {fsMod}=this._sdk;
    const snapshot=normalizeEntitlements(
      this._stripOverlay(clone(state),user),user);
    return this._enqueue(async()=>{
      if((this.user?this.user.uid:null)!==user.uid)
        throw Object.assign(new Error("account-switched"),{code:"account-switched"});
      await fsMod.runTransaction(this._db,async(tx)=>{
        const ref=this._stateRef(user);
        const snap=await tx.get(ref);
        if(snap.exists()){
          const cloud=snap.data();
          const cloudTrial=typeof cloud.trialGamesLeft==="number"?cloud.trialGamesLeft
            :(cloud.trial&&typeof cloud.trial.gamesLeft==="number"?cloud.trial.gamesLeft:1);
          const cloudCredit=typeof cloud.creditGames==="number"?cloud.creditGames
            :Math.max(0,Number(cloud.credit&&cloud.credit.games)||0);
          if(kind==="trial"&&cloudTrial<1)
            throw Object.assign(new Error("trial-used"),{code:"trial-used"});
          if(kind==="credit"&&cloudCredit<1)
            throw Object.assign(new Error("no-credit"),{code:"no-credit"});
          // Snapshot must be exactly cloud entitlement minus one.
          if(snapshot.trialGamesLeft!==cloudTrial-(kind==="trial"?1:0)
             ||snapshot.creditGames!==cloudCredit-(kind==="credit"?1:0))
            throw Object.assign(new Error("entitlement-mismatch"),{code:"entitlement-mismatch"});
          snapshot.redeemedCodes=Array.isArray(cloud.redeemedCodes)?cloud.redeemedCodes:[];
          snapshot.categories=cloud.categories;snapshot.questions=cloud.questions;
          this._captureFrozen(user,snapshot);
          normalizeEntitlements(snapshot,user);
        }else{
          // First doc created by starting the trial: force a
          // validCreate-safe snapshot (seed content, credit 0, no
          // redeemed codes) — the live state carries the public
          // overlay (35 categories/1128 questions), which rules
          // reject on create.
          if(kind!=="trial"||snapshot.trialGamesLeft!==0)
            throw Object.assign(new Error("state-not-ready"),{code:"state-not-ready"});
          makeCreateValid(snapshot,user);
          this._captureFrozen(user,snapshot);
        }
        tx.set(ref,Object.assign(snapshot,{
          updatedAt:fsMod.serverTimestamp(),updatedBy:user.uid}));
      });
      this.syncStatus="synced";this.status="signed-in";
      writeLocal(cacheKeyForUser(user),clone(snapshot));
      try{localStorage.removeItem(pendingKeyForUser(user));}catch(e){}
      this._emit();
      return true;
    });
  },
  async _afterAuth(user,extra){
    this.user=user;
    if(extra)this._pendingProfile=extra;
    const state=await this._activate(user,true);
    return {user:this._userInfo(user),state};
  },
  async signIn(extra){ // Google
    const {authMod}=await this._init();
    const provider=new authMod.GoogleAuthProvider();
    const cred=await authMod.signInWithPopup(this._auth,provider);
    const out=await this._afterAuth(cred.user,extra);
    return out.user;
  },
  async registerEmail({name,email,password,phone,country,termsVersion,termsAcceptedAt}){
    const {authMod}=await this._init();
    const cred=await authMod.createUserWithEmailAndPassword(this._auth,email,password);
    const user=cred.user;
    if(name&&authMod.updateProfile){
      try{await authMod.updateProfile(user,{displayName:name});}catch(e){console.warn(e);}
    }
    let verificationSent=false,verificationError=null;
    try{
      await authMod.sendEmailVerification(user);
      verificationSent=true;
    }catch(e){verificationError=e;console.warn("sendEmailVerification:",e);}
    const out=await this._afterAuth(user,{displayName:name,phone,country,
      termsVersion,termsAcceptedAt});
    return {user:out.user,verificationSent,verificationError};
  },
  async signInEmail({email,password,termsVersion,termsAcceptedAt}){
    const {authMod}=await this._init();
    const cred=await authMod.signInWithEmailAndPassword(this._auth,email,password);
    const out=await this._afterAuth(cred.user,
      termsVersion?{termsVersion,termsAcceptedAt}:null);
    return out.user;
  },
  async resetPassword(email){
    const {authMod}=await this._init();
    await authMod.sendPasswordResetEmail(this._auth,email);
    return true;
  },
  async resendVerification(){
    const {authMod}=await this._init();
    if(!this.user)throw new Error("not-signed-in");
    await authMod.sendEmailVerification(this.user);
    return true;
  },
  async changePassword(currentPassword,newPassword){
    const {authMod}=await this._init();
    if(!this.user||!this.user.email)throw new Error("not-signed-in");
    const cred=authMod.EmailAuthProvider.credential(this.user.email,currentPassword);
    await authMod.reauthenticateWithCredential(this.user,cred);
    await authMod.updatePassword(this.user,newPassword);
    return true;
  },

  _codeRef(code){return this._sdk.fsMod.doc(this._db,CODES_COLLECTION,String(code).trim());},
  async createSharedCode(code,games){
    if(!this.isOwner)throw Object.assign(new Error("owner-only"),{code:"owner-only"});
    if(!/^[A-Z0-9-]{10,32}$/.test(String(code).trim()))
      throw Object.assign(new Error("code-too-short"),{code:"code-too-short"});
    if(![1,5,10].includes(Number(games)))
      throw Object.assign(new Error("bad-package"),{code:"bad-package"});
    await this._init();
    const ref=this._codeRef(code);
    const snap=await this._sdk.fsMod.getDoc(ref);
    if(snap.exists())throw Object.assign(new Error("code-exists"),{code:"code-exists"});
    await this._sdk.fsMod.setDoc(ref,{games:Number(games)||1,status:"unused",
      createdBy:this.user.uid,createdByEmail:this.user.email||"",
      createdAt:this._sdk.fsMod.serverTimestamp(),
      redeemedBy:"",redeemedEmail:"",redeemedAt:null});
    return {code:String(code).trim(),games:Number(games)||1,status:"unused"};
  },
  async listSharedCodes(){
    if(!this.isOwner)throw Object.assign(new Error("owner-only"),{code:"owner-only"});
    await this._init();
    const {fsMod}=this._sdk;
    const snap=await fsMod.getDocs(fsMod.collection(this._db,CODES_COLLECTION));
    const out=[];
    snap.forEach(d=>out.push(Object.assign({code:d.id},d.data())));
    out.sort((a,b)=>String(b.code).localeCompare(String(a.code)));
    return out;
  },
  async deleteSharedCode(code){
    if(!this.isOwner)throw Object.assign(new Error("owner-only"),{code:"owner-only"});
    await this._init();
    await this._sdk.fsMod.deleteDoc(this._codeRef(code));
    return true;
  },
  async disableSharedCode(code){
    if(!this.isOwner)throw Object.assign(new Error("owner-only"),{code:"owner-only"});
    await this._init();
    await this._sdk.fsMod.updateDoc(this._codeRef(code),{status:"disabled"});
    return true;
  },
  // Redeem exactly one shared code doc (get by code, never list).
  // ONE transaction updates the code AND the buyer's entitlement
  // fields, so a code can never burn without credit (or vice versa)
  // and double-redeem is impossible. Firestore rules validate the
  // credit increase against this code via getAfter().
  async redeemSharedCode(code){
    if(!this.user)throw Object.assign(new Error("not-signed-in"),{code:"not-signed-in"});
    await this._init();
    const {fsMod}=this._sdk;
    const clean=String(code).trim().toUpperCase();
    const ref=this._codeRef(clean);
    let games=0,newCredit=null,newRedeemed=null;
    await fsMod.runTransaction(this._db,async(tx)=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw Object.assign(new Error("code-not-found"),{code:"code-not-found"});
      const data=snap.data();
      if(data.status==="redeemed")throw Object.assign(new Error("code-used"),{code:"code-used"});
      if(data.status!=="unused")throw Object.assign(new Error("code-disabled"),{code:"code-disabled"});
      games=Number(data.games)||1;
      if(this.isOwner){
        tx.update(ref,{status:"redeemed",redeemedBy:this.user.uid,
          redeemedEmail:this.user.email||"",redeemedAt:fsMod.serverTimestamp()});
        return;
      }
      const userRef=this._stateRef(this.user);
      const userSnap=await tx.get(userRef);
      if(!userSnap.exists())
        throw Object.assign(new Error("state-not-ready"),{code:"state-not-ready"});
      const st=userSnap.data();
      const redeemed=Array.isArray(st.redeemedCodes)?st.redeemedCodes:[];
      if(redeemed.includes(clean))
        throw Object.assign(new Error("code-used"),{code:"code-used"});
      const oldCredit=typeof st.creditGames==="number"?st.creditGames
        :Math.max(0,Number(st.credit&&st.credit.games)||0);
      const trial=typeof st.trialGamesLeft==="number"?st.trialGamesLeft
        :Math.min(1,Math.max(0,Number(st.trial&&st.trial.gamesLeft)||0));
      newCredit=oldCredit+games;
      newRedeemed=[...redeemed,clean];
      tx.update(ref,{status:"redeemed",redeemedBy:this.user.uid,
        redeemedEmail:this.user.email||"",redeemedAt:fsMod.serverTimestamp()});
      tx.update(userRef,{creditGames:newCredit,trialGamesLeft:trial,
        redeemedCodes:newRedeemed,
        credit:{games:newCredit},trial:{used:trial<=0,gamesLeft:trial},
        activation:{enabled:false,codes:[]},
        updatedAt:fsMod.serverTimestamp(),updatedBy:this.user.uid});
    });
    return {code:clean,games,creditGames:newCredit,redeemedCodes:newRedeemed};
  },

  _listaRef(id){return this._sdk.fsMod.doc(this._db,LISTA_COLLECTION,String(id));},
  async createListaRoom(data){
    if(!this._sdk)await this._init();
    const id=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join("");
    const room=Object.assign({},data,{v:1,seq:1,phase:"waiting",revealed:[],
      judgeConnected:false,createdAt:Date.now(),updatedAt:Date.now()});
    await this._sdk.fsMod.setDoc(this._listaRef(id),room);
    return {id,room};
  },
  async listenListaRoom(id,cb){
    if(!this._sdk)await this._init();
    return this._sdk.fsMod.onSnapshot(this._listaRef(id),
      snap=>cb(snap.exists()?snap.data():null),
      err=>cb(null,err));
  },
  async updateListaRoom(id,patch){
    if(!this._sdk)await this._init();
    const {fsMod}=this._sdk,ref=this._listaRef(id);
    await fsMod.runTransaction(this._db,async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw new Error("lista-room-missing");
      const cur=snap.data();
      tx.update(ref,Object.assign({},patch,{seq:(cur.seq||0)+1,updatedAt:Date.now()}));
    });
  },
  async signOut(){
    if(!this._sdk){
      this.user=null;this.syncStatus="local";this.status="signed-out";
      const state=readLocal(GUEST_KEY)||seedState(null);
      this._captureFrozen(null,state);
      this._applyOverlay(state,null);
      this._loadedUid=null;
      if(window.HabwahDB)window.HabwahDB.state=state;
      this._emit({state,accountChanged:true});
      return;
    }
    await this._sdk.authMod.signOut(this._auth);
    this.user=null;
    // Auth listener also fires; _activate dedupes by uid.
    await this._activate(null);
  }
};

function notConfigured(name){return{name,
  async load(){throw new Error(name+" غير مهيأ بعد — املأ HABWAH_CLOUD في js/cloud.js (انظر README)");},
  async save(){throw new Error(name+" غير مهيأ بعد — املأ HABWAH_CLOUD في js/cloud.js (انظر README)");}};}
const SupabaseAdapter=notConfigured("supabase");
const VercelAdapter=notConfigured("vercel");

const adapters={local:LocalAdapter,firebase:FirebaseAdapter,supabase:SupabaseAdapter,vercel:VercelAdapter};
window.HabwahDB={
  adapter:adapters[window.HABWAH_CLOUD.provider]||LocalAdapter,
  state:null,
  OWNER_EMAIL,
  get user(){return this.adapter.user||null;},
  get userInfo(){return this.adapter._userInfo?this.adapter._userInfo(this.adapter.user):null;},
  get isOwner(){return isOwnerUser(this.adapter.user);},
  get status(){return this.adapter.status||"local";},
  get bootPending(){return !!this.adapter._bootPending;},
  get provisionalUser(){return this.adapter._provisionalUser||null;},
  get syncStatus(){return this.adapter.syncStatus||"local";},
  get publicContent(){return this.adapter.publicContent||null;},
  get publicMeta(){return this.adapter.publicMeta||null;},
  async publishPublicContent(force){
    if(!this.adapter.publishPublicContent)throw new Error("owner-only");
    return this.adapter.publishPublicContent(this.state,!!force);},
  async refreshPublicContent(force){
    return this.adapter.refreshPublicContent
      ?this.adapter.refreshPublicContent(!!force):false;},
  statePathForUser, cacheKeyForUser, isOwnerUser,
  async init(){try{this.state=await this.adapter.load();}
    catch(e){console.warn(e);this.state=await LocalAdapter.load();}
    return this.state;},
  async save(){return this.adapter.save(this.state);},
  async syncNow(){return this.adapter.syncNow?this.adapter.syncNow(this.state):true;},
  async startGameCloud(kind){return this.adapter.startGameCloud
    ?this.adapter.startGameCloud(this.state,kind):true;},
  async reset(){
    const prev=this.state||{};
    const profile=prev.profile;
    this.state=seedState(this.adapter.user);
    if(profile)this.state.profile=profile;
    if(!this.isOwner){ // reset must never restore trial/credit
      this.state.trialGamesLeft=typeof prev.trialGamesLeft==="number"
        ?prev.trialGamesLeft:Math.min(1,Number(prev.trial&&prev.trial.gamesLeft)||0);
      this.state.creditGames=typeof prev.creditGames==="number"
        ?prev.creditGames:Math.max(0,Number(prev.credit&&prev.credit.games)||0);
      this.state.redeemedCodes=Array.isArray(prev.redeemedCodes)?prev.redeemedCodes:[];
      this.state.trial={used:this.state.trialGamesLeft<=0,gamesLeft:this.state.trialGamesLeft};
      this.state.credit={games:this.state.creditGames};}
    const ok=await this.save();
    if(!this.isOwner&&this.adapter._applyOverlay)
      this.adapter._applyOverlay(this.state,this.adapter.user);
    return ok;},
  async signIn(extra){return this.adapter.signIn(extra);},
  async registerEmail(data){return this.adapter.registerEmail(data);},
  async signInEmail(data){return this.adapter.signInEmail(data);},
  async resetPassword(email){return this.adapter.resetPassword(email);},
  async resendVerification(){return this.adapter.resendVerification();},
  async changePassword(cur,next){return this.adapter.changePassword(cur,next);},
  async createSharedCode(code,games){return this.adapter.createSharedCode(code,games);},
  async listSharedCodes(){return this.adapter.listSharedCodes();},
  async deleteSharedCode(code){return this.adapter.deleteSharedCode(code);},
  async disableSharedCode(code){return this.adapter.disableSharedCode(code);},
  async redeemSharedCode(code){return this.adapter.redeemSharedCode(code);},
  async createListaRoom(d){return this.adapter.createListaRoom(d);},
  async listenListaRoom(id,cb){return this.adapter.listenListaRoom(id,cb);},
  async updateListaRoom(id,p){return this.adapter.updateListaRoom(id,p);},
  async signOut(){return this.adapter.signOut();}
};
window.addEventListener("habwah-auth",e=>{
  if(e.detail&&e.detail.state&&validState(e.detail.state)){
    window.HabwahDB.state=normalize(e.detail.state);}});
window.HabwahAI=window.HabwahAI||null;
})();
