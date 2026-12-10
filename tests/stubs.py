APP = "export function initializeApp(c){return {c};}"
AUTH = """export class GoogleAuthProvider{setCustomParameters(){}}
export function getAuth(){return {languageCode:''};}
export const browserLocalPersistence={};
export function setPersistence(){return Promise.resolve();}
export function getRedirectResult(){return Promise.resolve(null);}
export function signInWithRedirect(){return Promise.resolve();}
const mk=()=>({displayName:window.__name||'קובי',email:window.__email||'agent@example.com',uid:window.__uid||'u1'});
export function onAuthStateChanged(a,f){window.__set=f;setTimeout(()=>f(window.__stay?mk():null),0);}
export function signOut(){window.__set(null);return Promise.resolve();}
export function signInWithPopup(){const u=mk();setTimeout(()=>window.__set(u),30);return Promise.resolve({user:u});}"""
FS = """const store=(window.__events=window.__events||[]);const subs=[];const notify=()=>subs.forEach(f=>f());window.__notify=notify;
export function getFirestore(){return {};}
export function collection(db,n){return {n};}
export function serverTimestamp(){return {__st:true};}
export async function addDoc(c,d){ if(window.__denyWrites) throw {code:'permission-denied'}; store.push({id:'e'+store.length,data:{...d,ts:{toMillis:()=>d.clientTs}}}); notify(); return {}; }
export function query(c,...w){return {...c,w};}
export function where(f,o,v){return {f,o,v};}
export function orderBy(){return {};}
export function limit(){return {};}
const specs=(window.__specs=window.__specs||{});
export function doc(db,n,id){return {n,id};}
const cts=(window.__contacts=window.__contacts||{});const csubs=[];const cnot=()=>csubs.forEach(f=>f());
export async function getDoc(r){ if(r.n==='shares'){ const all=JSON.parse(localStorage.getItem('stub_shares')||'{}'); const d=all[r.id]; return {exists:()=>!!d,data:()=>d}; } return {exists:()=>false,data:()=>({})}; }
const rv=(window.__rv=window.__rv||{});const rsubs=[];const rnot=()=>rsubs.forEach(f=>f());
export async function deleteDoc(r){ if(r.n==='contacts'){delete cts[r.id];cnot();} if(r.n==='reviews'){delete rv[r.id];rnot();} }
export async function setDoc(r,d){ if(r.n==='config'){window.__tpl=d;return;} if(r.n==='userContacts'){window.__my=d;return;} if(r.n==='userPrefs'){window.__prefs=d;return;} if(r.n==='reviews'){rv[r.id]=d;rnot();return;} if(r.n==='shares'){ const all=JSON.parse(localStorage.getItem('stub_shares')||'{}'); all[r.id]=d; localStorage.setItem('stub_shares',JSON.stringify(all)); return; } if(r.n==='contacts'){cts[r.id]=d;cnot();return;} if(window.__denySpecWrites) throw {code:'permission-denied'}; specs[r.id]=JSON.parse(JSON.stringify(d)); (window.__specSubs||[]).forEach(f=>f()); }
export function onSnapshot(q,o,ok,err){
  if(typeof o==='function'){ok=o;err=ok&&arguments[2];err=arguments[2];}
  if(q&&(q.n==='config'||q.n==='userPrefs'||q.n==='userContacts')){ return ()=>{}; }
  if(q&&q.n==='reviews'){ const f=()=>ok({docs:Object.keys(rv).map(id=>({id,data:()=>rv[id]}))}); rsubs.push(f); f(); return ()=>{}; }
  if(q&&q.n==='contacts'){ const f=()=>ok({forEach:(cb)=>Object.entries(cts).forEach(([id,d])=>cb({id,data:()=>d}))}); csubs.push(f); f(); return ()=>{}; }
  if(q&&q.n==='specs'){ const f=()=>{ let l=Object.entries(specs).map(([id,d])=>({id,data:()=>d})); const w=(q.w||[])[0]; if(w) l=l.filter(x=>x.data()[w.f]===w.v); ok({docs:l}); }; (window.__specSubs=window.__specSubs||[]).push(f); f(); return ()=>{}; }
  if(window.__denyRead){setTimeout(()=>err({code:'permission-denied'}),0);return ()=>{};}
  const f=()=>ok({docs:[...store].reverse().map(e=>({id:e.id,data:()=>e.data}))}); subs.push(f); f(); return ()=>{const i=subs.indexOf(f); if(i>=0) subs.splice(i,1);}; }"""
async def stub(r):
    u = r.request.url
    if "firebase-app.js" in u: await r.fulfill(body=APP, content_type="text/javascript")
    elif "firebase-auth.js" in u: await r.fulfill(body=AUTH, content_type="text/javascript")
    elif "firebase-firestore.js" in u: await r.fulfill(body=FS, content_type="text/javascript")
    else: await r.continue_()
