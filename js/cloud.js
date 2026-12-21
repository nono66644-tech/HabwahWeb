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
    apiKey:"AIzaSyD2QCD3fwX7245F-A8elK4O0F5ls61R5E0",
    authDomain:"gen-lang-client-0073808069.firebaseapp.com",
    projectId:"gen-lang-client-0073808069",
    storageBucket:"gen-lang-client-0073808069.firebasestorage.app",
    messagingSenderId:"717758533375",
    appId:"1:717758533375:web:151f99e0c7ea85819b46ca",
    databaseId:"ai-studio-android-4ca32e2b-bca0-4f89-9b4e-220b357a853a"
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
  if(Array.isArray(state.history))state.history=state.history.slice(0,100);
  if(Array.isArray(state.played))state.played=state.played.slice(-4000);
  if(Array.isArray(state.reports))state.reports=state.reports.slice(0,100);
  return state;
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
          this.user=user||null;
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
  async _push(state,user){
    const target=user||this.user;
    if(!target)throw new Error("not-signed-in");
    const {fsMod}=this._sdk;
    const clean=normalizeEntitlements(clone(state),target);
    await fsMod.setDoc(this._stateRef(target),Object.assign(clean,{
      updatedAt:fsMod.serverTimestamp(),updatedBy:target.uid}));
    try{localStorage.removeItem(pendingKeyForUser(target));}catch(e){}
  },
  // Load state for exactly this user (or guest). Never falls back to
  // another account's doc/cache.
  async _loadForUser(user){
    const key=cacheKeyForUser(user);
    const local=readLocal(key);
    if(!user){
      this.syncStatus="local";this.status="signed-out";
      return local||seedState(null);
    }
    try{
      const snap=await this._sdk.fsMod.getDoc(this._stateRef(user));
      if(snap.exists()&&validState(snap.data())){
        const cloud=this._applyPendingProfile(normalize(snap.data()),user);
        writeLocal(key,cloud);
        try{localStorage.removeItem(pendingKeyForUser(user));}catch(e){}
        this.syncStatus="synced";this.status="signed-in";
        return cloud;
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
        // First cloud doc: local cache must never mint credit/codes
        // (tampered localStorage before first sync gains nothing).
        initial.creditGames=0;initial.credit={games:0};
        initial.redeemedCodes=[];
        initial.trialGamesLeft=Math.min(1,Math.max(0,
          Number(initial.trialGamesLeft??(initial.trial&&initial.trial.gamesLeft))||0));
        initial.trial={used:initial.trialGamesLeft<=0,gamesLeft:initial.trialGamesLeft};
        initial.activation={enabled:false,codes:[]};
      }
      writeLocal(key,initial);
      try{
        await this._push(initial,user);
        this.syncStatus="synced";
      }catch(e){
        console.warn("Habwah first sync deferred:",e);
        this.syncStatus=(e&&e.code==="permission-denied")?"local-only":"offline";
        try{localStorage.setItem(pendingKeyForUser(user),"1");}catch(_){}
      }
      this.status=this.syncStatus==="local-only"?"local-only":"signed-in";
      return initial;
    }catch(e){
      console.warn("Habwah cloud load, using this account's local cache:",e);
      const denied=e&&e.code==="permission-denied";
      this.syncStatus=denied?"local-only":"offline";
      this.status=denied?"local-only":"signed-in";
      const fallback=local||seedState(user,this._pendingProfile);
      writeLocal(key,fallback);
      return fallback;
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
    try{
      const user=await this._waitAuth(4000);
      if(user===undefined){
        // Auth slow/offline: show guest cache only (never a previous
        // account's data). The auth listener activates the real
        // account when it resolves.
        this.syncStatus="local";this.status="signed-out";
        this._loadedUid=null;
        return readLocal(GUEST_KEY)||seedState(null);
      }
      this.user=user||null;
      const state=await this._loadForUser(this.user);
      this._loadedUid=this.user?this.user.uid:null;
      this._pendingProfile=null;
      return state;
    }catch(e){
      console.warn("Firebase load, guest cache:",e);
      this.syncStatus="local";this.status="offline";this._loadedUid=null;
      return readLocal(GUEST_KEY)||seedState(null);
    }
  },
  async save(state){
    const user=this.user;
    const key=cacheKeyForUser(user);
    const snapshot=normalizeEntitlements(clone(state),user);
    writeLocal(key,snapshot);
    if(!user)return true;
    return this._enqueue(async()=>{
      // If the account switched while queued, do not write the old
      // account's state into the new account's doc.
      if((this.user?this.user.uid:null)!==user.uid)return false;
      try{
        if(!this._sdk)await this._init();
        await this._push(snapshot,user);
        if(this.syncStatus!=="synced"){this.syncStatus="synced";this.status="signed-in";this._emit();}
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
            // Cloud content is frozen by rules; adopt it. Entitlements
            // from cloud, except trial never goes back up.
            state.categories=cloud.categories;state.questions=cloud.questions;
            state.creditGames=typeof cloud.creditGames==="number"?cloud.creditGames
              :Math.max(0,Number(cloud.credit&&cloud.credit.games)||0);
            state.redeemedCodes=Array.isArray(cloud.redeemedCodes)?cloud.redeemedCodes:[];
            state.trialGamesLeft=Math.min(localTrial,cloudTrial);
            normalizeEntitlements(state,user);
            await this._push(clone(state),user);
            this.syncStatus="synced";this.status="signed-in";
            writeLocal(cacheKeyForUser(user),clone(state));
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
    const snapshot=normalizeEntitlements(clone(state),user);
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
          normalizeEntitlements(snapshot,user);
        }else{
          // First doc created by starting the trial: validCreate
          // requires credit 0 / no redeemed codes (snapshot has both).
          if(kind!=="trial"||snapshot.trialGamesLeft!==0)
            throw Object.assign(new Error("state-not-ready"),{code:"state-not-ready"});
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
  async signOut(){
    if(!this._sdk){
      this.user=null;this.syncStatus="local";this.status="signed-out";
      const state=readLocal(GUEST_KEY)||seedState(null);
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
  get syncStatus(){return this.adapter.syncStatus||"local";},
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
    return this.save();},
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
  async signOut(){return this.adapter.signOut();}
};
window.addEventListener("habwah-auth",e=>{
  if(e.detail&&e.detail.state&&validState(e.detail.state)){
    window.HabwahDB.state=normalize(e.detail.state);}});
window.HabwahAI=window.HabwahAI||null;
})();
