// ── Habwah data layer ─────────────────────────────────────────────
// Everything in the app talks to `HabwahDB` only. Provider is
// Firebase: Google sign-in (popup) + Firestore document
// `habwah_web/state` holding {categories, questions, history,
// currentGame}. localStorage is always kept as an offline cache:
// the app opens and plays without sign-in or network, and syncs to
// Firestore on save whenever a user is signed in.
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
const KEY="habwah_web_v1";
const PENDING_KEY="habwah_web_pending_sync";
const STATE_COLLECTION="habwah_web";
const STATE_DOC="state";
const SDK="https://www.gstatic.com/firebasejs/10.12.5/";
const clone=(v)=>JSON.parse(JSON.stringify(v));
function seedState(){return{categories:clone(window.HABWAH_SEED.categories),
  questions:clone(window.HABWAH_SEED.questions),history:[],currentGame:null};}
function validState(s){return s&&Array.isArray(s.categories)&&Array.isArray(s.questions);}
function normalize(s){const out=clone(s);out.history=out.history||[];
  out.currentGame=out.currentGame||null;delete out.updatedAt;delete out.updatedBy;return out;}

const LocalAdapter={
  name:"local",
  async load(){try{const raw=localStorage.getItem(KEY);
    if(!raw)return seedState();const s=JSON.parse(raw);
    if(!validState(s))return seedState();return normalize(s);}catch(e){return seedState();}},
  async save(state){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){}
    return true;}
};

// ── Firebase adapter (SDK loaded dynamically from CDN) ───────────
const FirebaseAdapter={
  name:"firebase",
  user:null,           // current Firebase user or null
  status:"loading",    // loading | signed-in | signed-out | offline | error
  _sdk:null,_auth:null,_db:null,_initPromise:null,_authReady:null,

  _emit(extra){
    const detail=Object.assign({status:this.status,
      user:this.user?{uid:this.user.uid,displayName:this.user.displayName||"",
        email:this.user.email||"",photoURL:this.user.photoURL||""}:null},extra||{});
    try{window.dispatchEvent(new CustomEvent("habwah-auth",{detail}));}catch(e){}
  },
  _setStatus(status){this.status=status;this._emit();},

  async _init(){
    if(this._sdk)return this._sdk;
    if(this._initPromise)return this._initPromise;
    const cfg=window.HABWAH_CLOUD.firebase;
    this._initPromise=(async()=>{
      const [appMod,authMod,fsMod]=await Promise.all([
        import(SDK+"firebase-app.js"),
        import(SDK+"firebase-auth.js"),
        import(SDK+"firebase-firestore.js")]);
      const app=appMod.initializeApp({
        apiKey:cfg.apiKey,authDomain:cfg.authDomain,projectId:cfg.projectId,
        storageBucket:cfg.storageBucket,messagingSenderId:cfg.messagingSenderId,
        appId:cfg.appId});
      this._auth=authMod.getAuth(app);
      this._db=cfg.databaseId?fsMod.getFirestore(app,cfg.databaseId)
                              :fsMod.getFirestore(app);
      this._sdk={appMod,authMod,fsMod,app};
      // Track auth state; first emission resolves _authReady.
      this._authReady=new Promise(resolve=>{
        let first=true;
        authMod.onAuthStateChanged(this._auth,user=>{
          this.user=user||null;
          this._setStatus(user?"signed-in":"signed-out");
          if(first){first=false;resolve(user||null);}
        },err=>{console.warn("Firebase auth:",err);
          this._setStatus("error");if(first){first=false;resolve(null);}});
      });
      return this._sdk;
    })();
    try{return await this._initPromise;}
    catch(e){this._initPromise=null;this._setStatus("offline");throw e;}
  },
  _stateRef(){
    return this._sdk.fsMod.doc(this._db,STATE_COLLECTION,STATE_DOC);
  },
  async _waitAuth(ms){
    // Don't block first paint forever offline: give the SDK/auth a
    // short window, then fall back to the local cache.
    const timeout=new Promise(r=>setTimeout(()=>r(undefined),ms));
    return Promise.race([this._init().then(()=>this._authReady),timeout]);
  },

  async load(){
    const local=await LocalAdapter.load();
    try{
      const user=await this._waitAuth(4000);
      if(!user)return local; // signed out / offline / slow → cache
      const snap=await this._sdk.fsMod.getDoc(this._stateRef());
      if(snap.exists()&&validState(snap.data())){
        const cloud=normalize(snap.data());
        await LocalAdapter.save(cloud);
        localStorage.removeItem(PENDING_KEY);
        return cloud;
      }
      // First signed-in run: seed the cloud doc from local/seed data.
      await this._push(local);
      return local;
    }catch(e){console.warn("Firebase load, using local cache:",e);
      if(this.status==="loading")this._setStatus("offline");
      return local;}
  },

  async _push(state){
    const {fsMod}=this._sdk;
    await fsMod.setDoc(this._stateRef(),Object.assign(clone(state),{
      updatedAt:fsMod.serverTimestamp(),
      updatedBy:this.user?this.user.uid:null}));
    localStorage.removeItem(PENDING_KEY);
  },

  async save(state){
    await LocalAdapter.save(state); // offline cache first, always
    if(!this.user){localStorage.setItem(PENDING_KEY,"1");return true;}
    try{
      if(!this._sdk)await this._init();
      await this._push(state);
      this._setStatus("signed-in");
    }catch(e){console.warn("Firebase save deferred (kept locally):",e);
      localStorage.setItem(PENDING_KEY,"1");this._setStatus("offline");}
    return true;
  },

  async signIn(){
    const {authMod}=await this._init();
    const provider=new authMod.GoogleAuthProvider();
    const cred=await authMod.signInWithPopup(this._auth,provider);
    this.user=cred.user;this._setStatus("signed-in");
    // Pull cloud state if it exists; otherwise push current local state.
    let state=null;
    try{
      const snap=await this._sdk.fsMod.getDoc(this._stateRef());
      if(snap.exists()&&validState(snap.data())){
        state=normalize(snap.data());
        await LocalAdapter.save(state);
      }else if(window.HabwahDB&&window.HabwahDB.state){
        await this._push(window.HabwahDB.state);
      }
    }catch(e){console.warn("Firebase post-sign-in sync:",e);}
    this._emit(state?{state}:null);
    return this.user;
  },

  async signOut(){
    if(!this._sdk)return;
    await this._sdk.authMod.signOut(this._auth);
    this.user=null;this._setStatus("signed-out");
  }
};

// Other providers remain stubs with the same load()/save() contract.
function notConfigured(name){return{name,
  async load(){throw new Error(name+" غير مهيأ بعد — املأ HABWAH_CLOUD في js/cloud.js (انظر README)");},
  async save(){throw new Error(name+" غير مهيأ بعد — املأ HABWAH_CLOUD في js/cloud.js (انظر README)");}};}
const SupabaseAdapter=notConfigured("supabase");
const VercelAdapter=notConfigured("vercel");

const adapters={local:LocalAdapter,firebase:FirebaseAdapter,supabase:SupabaseAdapter,vercel:VercelAdapter};
window.HabwahDB={
  adapter:adapters[window.HABWAH_CLOUD.provider]||LocalAdapter,
  state:null,
  get user(){return this.adapter.user||null;},
  get status(){return this.adapter.status||"local";},
  async init(){try{this.state=await this.adapter.load();}
    catch(e){console.warn(e);this.state=await LocalAdapter.load();}
    return this.state;},
  async save(){return this.adapter.save(this.state);},
  async reset(){this.state=seedState();return this.save();},
  async signIn(){
    if(!this.adapter.signIn)throw new Error("تسجيل الدخول غير متاح لهذا المزوّد");
    const user=await this.adapter.signIn();
    return user;},
  async signOut(){
    if(this.adapter.signOut)await this.adapter.signOut();}
};
// If cloud state arrived via sign-in, adopt it as the live state.
window.addEventListener("habwah-auth",e=>{
  if(e.detail&&e.detail.state&&validState(e.detail.state)){
    window.HabwahDB.state=normalize(e.detail.state);}});
window.HabwahAI=window.HabwahAI||null;
})();
