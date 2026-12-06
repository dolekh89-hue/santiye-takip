// Şantiye Takip – çevrimiçi grup ve canlı eşitleme (Firebase)
const V='13.4.0',B=`https://www.gstatic.com/firebasejs/${V}/`;
const GKEY='santiye-grup';
const C=window.CLOUD={available:false,active:false,synced:false,uid:null,gid:null,group:null,members:[],role:null,status:'off',error:null};
const emit=()=>{try{window.cloudState&&window.cloudState()}catch(e){console.error(e)}};
const cfg=window.FB_CONFIG;
if(!cfg){emit()}else{
const {initializeApp}=await import(B+'firebase-app.js');
const A=await import(B+'firebase-auth.js');
const F=await import(B+'firebase-firestore.js');
const app=initializeApp(cfg);
const auth=A.getAuth(app);
let fs;
try{fs=F.initializeFirestore(app,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})})}catch(e){fs=F.getFirestore(app)}
if(new URLSearchParams(location.search).has('emu')){A.connectAuthEmulator(auth,'http://localhost:9099',{disableWarnings:true});F.connectFirestoreEmulator(fs,'localhost',8080)}
C.available=true;

const COLS=['sites','items','logs','issues','files','vault','ips','targets'];
const raw={sites:new Map(),items:new Map(),logs:new Map(),issues:new Map(),files:new Map(),vault:new Map(),ips:new Map(),targets:new Map()};
const last=new Map();let unsubs=[],got=new Set(),pendingWrites=0;
const sig=v=>typeof v==='string'&&v.length>256?v.length+':'+v.slice(0,48)+v.slice(-96):v;
const stable=o=>{const k=Object.keys(o).sort(),r={};for(const x of k)r[x]=sig(o[x]);return JSON.stringify(r)};
const rnd=n=>{const a='abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(n));for(const x of r)s+=a[x%a.length];return s};
const gref=(...p)=>F.doc(fs,'groups',C.gid,...p);

const authReady=new Promise(res=>{const u=A.onAuthStateChanged(auth,x=>{u();res(x)})});
async function ensureAuth(){await authReady;if(!auth.currentUser)await A.signInAnonymously(auth);C.uid=auth.currentUser.uid;return C.uid}

function docsOf(db){const m=new Map();
  db.sites.forEach((s,i)=>{
    {const d={name:s.name||'',order:i,photo:s.photo||'',photoAt:s.photoAt||0,created:s.created||0};if((s.zones||[]).length)d.zones=s.zones.map(z=>({id:z.id,name:z.name||''}));m.set('sites/'+s.id,d)}
    s.items.forEach((it,j)=>{const d={siteId:s.id,name:it.name||'',total:+it.total||0,unit:it.unit||'adet',created:it.created||0,order:j};if(it.zone)d.zone=it.zone;m.set('items/'+it.id,d)});
    for(const l of s.log){const d={siteId:s.id,itemId:l.itemId||'',itemName:l.itemName||'',delta:+l.delta||0,note:l.note||'',by:l.by||'',t:l.t||0};if(l.targetId||'pending' in l){if(l.targetId)d.targetId=l.targetId;d.pending=!!l.pending;d.uid=l.uid||'';d.approvedBy=l.approvedBy||'';d.approvedAt=l.approvedAt||0}m.set('logs/'+l.id,d)}
    for(const f of s.files||[])m.set('files/'+f.id,{siteId:s.id,folder:f.folder||'Genel',type:f.type||'note',title:f.title||'',text:f.text||'',photo:f.photo||'',by:f.by||'',t:f.t||0,updated:f.updated||0});
    for(const x of s.issues||[])m.set('issues/'+x.id,{siteId:s.id,type:x.type||'issue',text:x.text||'',loc:x.loc||'',itemId:x.itemId||'',photo:x.photo||'',status:x.status||'open',by:x.by||'',t:x.t||0,doneAt:x.doneAt||0,doneBy:x.doneBy||'',updated:x.updated||0});
  });
  for(const x of db.ips||[])m.set('ips/'+x.id,{cat:x.cat||'site',siteId:x.siteId||'',owner:x.owner||'',type:x.type||'oth',status:x.status||'ok',ip:x.ip||'',name:x.name||'',loc:x.loc||'',photo:x.photo||'',gw:x.gw||'',mask:x.mask||'',vlan:x.vlan||'',port:x.port||'',mac:x.mac||'',model:x.model||'',serial:x.serial||'',note:x.note||'',by:x.by||'',t:x.t||0,updated:x.updated||0});
  for(const t of db.targets||[])m.set('targets/'+t.id,{siteId:t.siteId||'',zone:t.zone||'',itemId:t.itemId||'',goal:+t.goal||0,day:t.day||'',by:t.by||'',t:t.t||0,updated:t.updated||0});
  for(const v of db.vault||[])m.set('vault/'+v.id,{kind:'entry',cat:v.cat||'site',siteId:v.siteId||'',owner:v.owner||'',iv:v.iv||'',enc:v.enc||'',by:v.by||'',t:v.t||0,updated:v.updated||0});
  if(db.vaultMeta)m.set('vault/meta',{kind:'meta',salt:db.vaultMeta.salt,iv:db.vaultMeta.iv,check:db.vaultMeta.check,by:db.vaultMeta.by||'',t:db.vaultMeta.t||0});
  return m}

function struct(){
  const grp=m=>{const g={};for(const[id,d]of m){(g[d.siteId]=g[d.siteId]||[]).push({...d,id})}return g};
  const I=grp(raw.items),L=grp(raw.logs),X=grp(raw.issues),FL=grp(raw.files);
  const sites=[...raw.sites].map(([id,d])=>({...d,id})).sort((a,b)=>(a.order-b.order)||(a.created-b.created));
  return{sites:sites.map(s=>{
    const log=(L[s.id]||[]).sort((a,b)=>a.t-b.t).map(({siteId,...l})=>l);
    const byIt=new Map();for(const l of log){const q=byIt.get(l.itemId);if(q)q.push(l);else byIt.set(l.itemId,[l])}
    const items=(I[s.id]||[]).sort((a,b)=>((a.order??0)-(b.order??0))||(a.created-b.created)).map(({siteId,order,...it})=>{const ls=byIt.get(it.id)||[];return{...it,zone:it.zone||'',done:Math.max(0,ls.filter(l=>!l.pending).reduce((a,l)=>a+(+l.delta||0),0)),updated:ls.length?ls[ls.length-1].t:it.created}});
    const issues=(X[s.id]||[]).map(({siteId,...x})=>x);const files=(FL[s.id]||[]).map(({siteId,...x})=>x);
    return{id:s.id,name:s.name,zones:s.zones||[],photo:s.photo,photoAt:s.photoAt,created:s.created,items,log,issues,files}}),
    ips:[...raw.ips].map(([id,d])=>({...d,id})),
    targets:[...raw.targets].map(([id,d])=>({...d,id})),
    vault:[...raw.vault].filter(([id,d])=>d.kind!=='meta').map(([id,{kind,...d}])=>({...d,id})),
    vaultMeta:(()=>{const m=raw.vault.get('meta');return m?{...m}:null})()};
}
let applyT=null;
function scheduleApply(){if(got.size<COLS.length)return;clearTimeout(applyT);applyT=setTimeout(()=>{C.synced=true;window.cloudApply&&window.cloudApply(struct())},30)}

function stop(){unsubs.forEach(u=>u());unsubs=[];got=new Set();for(const k in raw)raw[k].clear();last.clear();C.active=false;C.synced=false;C.group=null;C.members=[];C.role=null}
function start(gid){
  stop();C.gid=gid;C.active=true;C.status='connecting';localStorage.setItem(GKEY,gid);emit();
  const onErr=e=>{console.warn(e);if(e.code==='permission-denied'){toastC('Bu gruba erişiminiz yok (çıkarılmış olabilirsiniz).');leave(true)}};
  unsubs.push(F.onSnapshot(F.doc(fs,'groups',gid),{includeMetadataChanges:true},d=>{C.group=d.exists()?d.data():null;status(d.metadata);emit()},onErr));
  unsubs.push(F.onSnapshot(F.collection(fs,'groups',gid,'members'),d=>{C.members=d.docs.map(x=>({uid:x.id,...x.data()})).sort((a,b)=>(a.joinedAt||0)-(b.joinedAt||0));const me=C.members.find(m=>m.uid===C.uid);C.role=me?me.role:null;if(d.docs.length&&!me&&!d.metadata.fromCache){toastC('Gruptan çıkarıldınız.');leave(true);return}emit()},onErr));
  for(const col of COLS)unsubs.push(F.onSnapshot(F.collection(fs,'groups',gid,col),{includeMetadataChanges:true},snap=>{
    for(const ch of snap.docChanges()){const p=col+'/'+ch.doc.id;if(ch.type==='removed'){raw[col].delete(ch.doc.id);last.delete(p)}else{const d=ch.doc.data();raw[col].set(ch.doc.id,d);last.set(p,stable(d))}}
    const ch0=!got.has(col)||snap.docChanges().length>0;got.add(col);status(snap.metadata);if(ch0)scheduleApply()},onErr));
}
function status(md){const s=!navigator.onLine?'offline':md.hasPendingWrites||pendingWrites>0?'pending':md.fromCache?'connecting':'live';if(s!==C.status){C.status=s;emit()}}
addEventListener('online',()=>{C.status='connecting';emit()});addEventListener('offline',()=>{C.status='offline';emit()});
function toastC(m){window.toast?window.toast(m):console.log(m)}
function track(p){pendingWrites++;p.catch(e=>{console.warn(e);toastC(e.code==='permission-denied'?'Bu işlem için admin yetkisi gerekir.':'Eşitleme hatası: '+(e.code||e.message))}).finally(()=>{pendingWrites--;if(pendingWrites===0&&navigator.onLine&&C.status==='pending'){C.status='live';emit()}})}

C.push=db=>{if(!C.active||!C.synced)return;
  const now=docsOf(db);let n=0;
  for(const[p,d]of now){const j=stable(d);if(last.get(p)!==j){last.set(p,j);const[col,id]=p.split('/');track(F.setDoc(gref(col,id),d));n++}}
  for(const p of [...last.keys()])if(!now.has(p)){last.delete(p);const[col,id]=p.split('/');track(F.deleteDoc(gref(col,id)));n++}
  if(n){C.status=navigator.onLine?'pending':'offline';emit()}};

C.createGroup=async(name,me,db)=>{
  const uid=await ensureAuth();const gid=F.doc(F.collection(fs,'groups')).id,code=rnd(10);
  await F.setDoc(F.doc(fs,'groups',gid),{name,adminUid:uid,code,createdAt:Date.now()});
  await F.setDoc(F.doc(fs,'groups',gid,'members',uid),{name:me,role:'admin',joinedAt:Date.now()});
  const docs=[...docsOf(db)];
  for(let i=0;i<docs.length;i+=400){const b=F.writeBatch(fs);for(const[p,d]of docs.slice(i,i+400)){const[col,id]=p.split('/');b.set(F.doc(fs,'groups',gid,col,id),d)}await b.commit()}
  start(gid);return gid};
C.join=async(gid,code,me)=>{
  const uid=await ensureAuth();
  await F.setDoc(F.doc(fs,'groups',gid,'members',uid),{name:me,role:'user',code,joinedAt:Date.now()});
  start(gid);return gid};
C.resume=async()=>{const gid=localStorage.getItem(GKEY);if(!gid)return emit();await ensureAuth();start(gid)};
C.setName=name=>{if(C.active&&C.uid)track(F.updateDoc(gref('members',C.uid),{name}))};
C.setRole=(uid,role)=>track(F.updateDoc(gref('members',uid),{role}));
C.remove=uid=>track(F.deleteDoc(gref('members',uid)));
C.newCode=()=>track(F.updateDoc(F.doc(fs,'groups',C.gid),{code:rnd(10)}));
C.setDel=m=>F.updateDoc(F.doc(fs,'groups',C.gid),{del:m});
C.rename=name=>track(F.updateDoc(F.doc(fs,'groups',C.gid),{name}));
async function leave(silent){const gid=C.gid,uid=C.uid;stop();C.gid=null;localStorage.removeItem(GKEY);
  if(!silent&&gid&&uid){try{await F.deleteDoc(F.doc(fs,'groups',gid,'members',uid))}catch(e){}}
  window.cloudLeft&&window.cloudLeft();emit()}
C.leave=()=>leave(false);
C.inviteLink=()=>C.group?`${location.origin}${location.pathname}#join-${C.gid}-${C.group.code}`:'';
C.resume().catch(e=>{C.error=e.message;console.warn(e);emit()});
}
