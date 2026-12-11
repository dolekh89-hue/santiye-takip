// Mesai Takip – çevrimiçi grup ve canlı eşitleme (Firebase)
// Veriler önce cihazda tutulur (Firestore çevrimdışı önbelleği + localStorage),
// internet geldiğinde otomatik olarak sunucuya ve gruptaki herkese eşitlenir.
const V='13.4.0',B=`https://www.gstatic.com/firebasejs/${V}/`;
const GKEY='mesai-grup',ROOT='mesaiGroups';
const C=window.CLOUD={available:false,active:false,synced:false,uid:null,gid:null,group:null,members:[],role:null,status:'off',error:null};
const emit=()=>{try{window.cloudState&&window.cloudState()}catch(e){console.error(e)}};
const cfg=window.FB_CONFIG;
if(!cfg){emit()}else{
let A,F,app;
try{
  ({initializeApp:app}=await import(B+'firebase-app.js'));
  A=await import(B+'firebase-auth.js');
  F=await import(B+'firebase-firestore.js');
}catch(e){C.error='Firebase yüklenemedi';console.warn(e);emit()}
if(F){
const fa=app(cfg);
const auth=A.getAuth(fa);
let fs;
try{fs=F.initializeFirestore(fa,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})})}catch(e){fs=F.getFirestore(fa)}
if(new URLSearchParams(location.search).has('emu')){A.connectAuthEmulator(auth,'http://localhost:9099',{disableWarnings:true});F.connectFirestoreEmulator(fs,'localhost',8080)}
C.available=true;

const COLS=['locations','entries','cards'];let entUnsub=[],entMode=null;
const raw={locations:new Map(),entries:new Map(),cards:new Map()};
const last=new Map();let unsubs=[],got=new Set(),pendingWrites=0;
const stable=o=>JSON.stringify(o,Object.keys(o).sort());
const rnd=n=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(n));for(const x of r)s+=a[x%a.length];return s};
const gref=(...p)=>F.doc(fs,ROOT,C.gid,...p);

const authReady=new Promise(res=>{const u=A.onAuthStateChanged(auth,x=>{u();res(x)})});
async function ensureAuth(){await authReady;if(!auth.currentUser)await A.signInAnonymously(auth);C.uid=auth.currentUser.uid;return C.uid}

function docsOf(db){const m=new Map();
  (db.locations||[]).forEach((l,i)=>m.set('locations/'+l.id,{name:l.name||'',active:l.active!==false,order:i,created:l.created||0,by:l.by||''}));
  for(const e of db.entries||[]){const d={loc:e.loc||'',locId:e.locId||'',uid:e.uid||'',name:e.name||'',date:e.date||'',endDate:e.endDate||'',start:e.start||'',end:e.end||'',brk:+e.brk||0,holiday:!!e.holiday,note:e.note||'',by:e.by||'',t:e.t||0,updated:e.updated||0};if(e.cardId)d.cardId=e.cardId;if(e.st)d.st=e.st;if(e.approvedBy){d.approvedBy=e.approvedBy;d.approvedAt=e.approvedAt||0}m.set('entries/'+e.id,d)}
  for(const c of db.cards||[])m.set('cards/'+c.id,{date:c.date||'',loc:c.loc||'',locId:c.locId||'',start:c.start||'',workers:c.workers||[],names:c.names||{},note:c.note||'',by:c.by||'',t:c.t||0});
  return m}
function struct(){
  return{
    locations:[...raw.locations].map(([id,d])=>({...d,id})).sort((a,b)=>(a.order-b.order)||(a.created-b.created)).map(({order,...l})=>l),
    cards:[...raw.cards].map(([id,d])=>({...d,id})).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0),
    entries:[...raw.entries].map(([id,d])=>({...d,id})).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.start<b.start?-1:1))}}
let applyT=null;
function scheduleApply(){if(got.size<COLS.length)return;clearTimeout(applyT);applyT=setTimeout(()=>{C.synced=true;window.cloudApply&&window.cloudApply(struct())},30)}

function stop(){unsubs.forEach(u=>u());unsubs=[];entUnsub.forEach(u=>u());entUnsub=[];entMode=null;got=new Set();for(const k in raw)raw[k].clear();last.clear();C.active=false;C.synced=false;C.group=null;C.members=[];C.role=null}
function start(gid){
  stop();C.gid=gid;C.active=true;C.status='connecting';localStorage.setItem(GKEY,gid);emit();
  const onErr=e=>{console.warn(e);if(e.code==='permission-denied'){toastC('Bu gruba erişiminiz yok (çıkarılmış olabilirsiniz).');leave(true)}};
  unsubs.push(F.onSnapshot(F.doc(fs,ROOT,gid),{includeMetadataChanges:true},d=>{C.group=d.exists()?d.data():null;status(d.metadata);emit()},onErr));
  unsubs.push(F.onSnapshot(F.collection(fs,ROOT,gid,'members'),d=>{C.members=d.docs.map(x=>({uid:x.id,...x.data()})).sort((a,b)=>(a.joinedAt||0)-(b.joinedAt||0));const me=C.members.find(m=>m.uid===C.uid);C.role=me?me.role:null;if(me)subEntries(gid);if(d.docs.length&&!me&&!d.metadata.fromCache){toastC('Gruptan çıkarıldınız.');leave(true);return}emit()},onErr));
  unsubs.push(F.onSnapshot(F.collection(fs,ROOT,gid,'locations'),{includeMetadataChanges:true},handler('locations'),onErr));
}
function handler(col){return snap=>{
    for(const ch of snap.docChanges()){const p=col+'/'+ch.doc.id;if(ch.type==='removed'){raw[col].delete(ch.doc.id);last.delete(p)}else{const d=ch.doc.data();raw[col].set(ch.doc.id,d);last.set(p,stable(d))}}
    got.add(col);status(snap.metadata);scheduleApply()}}
// Admin tüm mesaileri/kartları, kullanıcı yalnızca kendi mesailerini ve kendisine açılan kartları dinler (sunucu kuralı da bunu zorunlu kılar)
function subEntries(gid){const mode=C.role==='admin'?'all':'own';if(mode===entMode)return;
  entUnsub.forEach(u=>u());entUnsub=[];entMode=mode;
  for(const col of['entries','cards']){raw[col].clear();for(const k of [...last.keys()])if(k.startsWith(col+'/'))last.delete(k);got.delete(col);
    const ref=F.collection(fs,ROOT,gid,col);const q=mode==='all'?ref:F.query(ref,col==='entries'?F.where('uid','==',C.uid):F.where('workers','array-contains',C.uid));
    entUnsub.push(F.onSnapshot(q,{includeMetadataChanges:true},handler(col),e=>console.warn(e)))}}
function status(md){const s=!navigator.onLine?'offline':md.hasPendingWrites||pendingWrites>0?'pending':md.fromCache?'connecting':'live';if(s!==C.status){C.status=s;emit()}}
addEventListener('online',()=>{if(C.active){C.status='connecting';emit()}});addEventListener('offline',()=>{if(C.active){C.status='offline';emit()}});
function toastC(m){window.toast?window.toast(m):console.log(m)}
function track(p){pendingWrites++;p.catch(e=>{console.warn(e);toastC(e.code==='permission-denied'?'Bu işlem için admin yetkisi gerekir.':'Eşitleme hatası: '+(e.code||e.message))}).finally(()=>{pendingWrites--;if(pendingWrites===0&&navigator.onLine&&C.status==='pending'){C.status='live';emit()}})}

C.push=db=>{if(!C.active||!C.synced)return;
  const now=docsOf(db);let n=0;
  for(const[p,d]of now){const j=stable(d);if(last.get(p)!==j){last.set(p,j);const[col,id]=p.split('/');track(F.setDoc(gref(col,id),d));n++}}
  for(const p of [...last.keys()])if(!now.has(p)){last.delete(p);const[col,id]=p.split('/');track(F.deleteDoc(gref(col,id)));n++}
  if(n){C.status=navigator.onLine?'pending':'offline';emit()}};

C.createGroup=async(name,me,db,settings)=>{
  const uid=await ensureAuth();const gid=F.doc(F.collection(fs,ROOT)).id,code=rnd(8);
  await F.setDoc(F.doc(fs,ROOT,gid),{name,adminUid:uid,code,createdAt:Date.now(),ws:settings.ws||'08:30',we:settings.we||'18:00',sat:settings.sat||'13:00',sundayOT:settings.sundayOT!==false});
  await F.setDoc(F.doc(fs,ROOT,gid,'members',uid),{name:me,role:'admin',joinedAt:Date.now()});
  for(const e of db.entries||[])if(!e.uid||e.uid==='local'){e.uid=uid}
  for(const c of db.cards||[]){c.workers=(c.workers||[]).map(w=>w==='local'?uid:w);if(c.names&&c.names.local){c.names[uid]=c.names.local;delete c.names.local}}
  const docs=[...docsOf(db)];
  for(let i=0;i<docs.length;i+=400){const b=F.writeBatch(fs);for(const[p,d]of docs.slice(i,i+400)){const[col,id]=p.split('/');b.set(F.doc(fs,ROOT,gid,col,id),d)}await b.commit()}
  start(gid);return gid};
C.join=async(gid,code,me)=>{
  const uid=await ensureAuth();
  await F.setDoc(F.doc(fs,ROOT,gid,'members',uid),{name:me,role:'user',code,joinedAt:Date.now()});
  start(gid);return gid};
C.resume=async()=>{const gid=localStorage.getItem(GKEY);if(!gid)return emit();await ensureAuth();start(gid)};
C.setName=name=>{if(C.active&&C.uid)track(F.updateDoc(gref('members',C.uid),{name}))};
C.setRole=(uid,role)=>track(F.updateDoc(gref('members',uid),{role}));
C.remove=uid=>track(F.deleteDoc(gref('members',uid)));
C.newCode=()=>track(F.updateDoc(F.doc(fs,ROOT,C.gid),{code:rnd(8)}));
C.setGroup=patch=>track(F.updateDoc(F.doc(fs,ROOT,C.gid),patch));
async function leave(silent){const gid=C.gid,uid=C.uid;stop();C.gid=null;localStorage.removeItem(GKEY);
  if(!silent&&gid&&uid){try{await F.deleteDoc(F.doc(fs,ROOT,gid,'members',uid))}catch(e){}}
  window.cloudLeft&&window.cloudLeft();emit()}
C.leave=()=>leave(false);
C.inviteCode=()=>C.group?`${C.gid}-${C.group.code}`:'';
C.inviteLink=()=>C.group?`${location.origin}${location.pathname}#katil-${C.gid}-${C.group.code}`:'';
C.resume().catch(e=>{C.error=e.message;console.warn(e);emit()});
}}
