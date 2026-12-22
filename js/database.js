// Gedeelde planning in Firestore. Zonder inloggen werkt de kaart met de openbare gegevens en de keuzes op dit apparaat.
// Deze instellingen zijn openbaar. De toegang staat in firestore.rules en in de verzameling leden.
const config={
 apiKey:'AIzaSyBogJYaoN7DyiTn4bQXngsmIS-yisZeIpc',authDomain:'canada-2027-8635c.firebaseapp.com',projectId:'canada-2027-8635c',
 storageBucket:'canada-2027-8635c.firebasestorage.app',messagingSenderId:'70223970045',appId:'1:70223970045:web:debc6705f00daeb0de8894'
};
// Persoonlijke gegevens blijven op het apparaat: lange cijferreeksen (betaalkaart), IBAN, kaartcode en de eigen naam of het eigen adres van het account.
let ownWords=[];
export const personal=v=>/(\d[ -]?){13}/.test(v)||/\b[A-Z]{2}\d{2} ?[A-Z]{4} ?\d/.test(v)||/\bcv[cv]\b/i.test(v)||ownWords.some(w=>v.toLowerCase().includes(w));
const text=max=>v=>v.length<=max&&!personal(v);
const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
// Alleen deze velden gaan online. Een waarde die niet past, blijft op het apparaat. Dezelfde grenzen staan in firestore.rules.
export const stayRules={
 status:text(40),checkIn:v=>clock.test(v),checkOut:v=>clock.test(v),
 fee:v=>/^\d{1,6}(,\d{2})?$/.test(v),site:text(40),
 ref:text(60),paid:text(60),deadline:v=>/^\d{4}-\d{2}-\d{2}$/.test(v),cancel:text(2000),info:text(2000),opent:v=>/^\d{4}-\d{2}-\d{2}$/.test(v)
};
const activityStatuses=['Bevestigd','Optioneel','Afvaller','Idee','Grabbelbak','Definitief','Concept','Gekozen','Open'];
export function shareable(v){
 const pick=(o,ok)=>Object.fromEntries(Object.entries(o||{}).filter(([k,x])=>ok(x,k)));
 const stays={},notes=pick(v.notes,text(3000));
 let held=Object.keys(v.notes||{}).length-Object.keys(notes).length;
 for(const [day,row] of Object.entries(v.stays||{})){
  const fields=Object.fromEntries(Object.entries(row).filter(([k,x])=>Object.hasOwn(stayRules,k)&&x!==''));
  stays[day]={id:row.id,...pick(fields,(x,k)=>stayRules[k](x))};held+=Object.keys(fields).length+1-Object.keys(stays[day]).length
 }
 return {planning:{start:v.start,version:v.version,times:pick(v.times,x=>clock.test(x)),statuses:pick(v.statuses,x=>activityStatuses.includes(x)),notes},stays,held}
}
// De eerste reis staat in de hoofdverzamelingen, elke andere reis onder reizen/<reiscode>/.
export const WEST='west-canada';
export const collections=['planning','plekken','dagen','verblijven','punten','activiteiten','keuzes','opties','taken','kosten'];
const baseOf=code=>code===WEST?'':'reizen/'+code+'/';
let connection=null;
function connect(){
 return connection||=import('./firebase.js').then(sdk=>{
  const app=sdk.initializeApp(config),auth=sdk.getAuth(app);let store;auth.languageCode='nl';
  try{store=sdk.initializeFirestore(app,{localCache:sdk.persistentLocalCache({tabManager:sdk.persistentMultipleTabManager()})})}catch{store=sdk.getFirestore(app)}
  return {sdk,auth,store}
 }).catch(e=>{connection=null;throw e})
}
const at=({sdk,store},path,kind='doc')=>sdk[kind](store,...path.split('/'));
// Leest één keer. Zonder verbinding komt het antwoord uit de kopie op dit apparaat.
const once=(c,ref)=>new Promise((ok,no)=>{let stop=()=>{},done=false;stop=c.sdk.onSnapshot(ref,s=>{if(!done){done=true;ok(s);setTimeout(()=>stop())}},no)});
const rowsOf=snap=>Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));
// Haalt een zelf samengestelde reis op voor de kaart. Geeft null als niemand is ingelogd of de reis niet bestaat.
export async function readTrip(code){
 const c=await connect();
 const user=await new Promise(ok=>{const stop=c.sdk.onAuthStateChanged(c.auth,u=>{ok(u);setTimeout(()=>stop())})});
 if(!user)return null;
 const [meta,plekken,dagen]=await Promise.all([once(c,at(c,'reizen/'+code)),once(c,at(c,'reizen/'+code+'/plekken','collection')),once(c,at(c,'reizen/'+code+'/dagen','collection'))]);
 return meta.exists()?{meta:meta.data(),plekken:rowsOf(plekken),dagen:rowsOf(dagen)}:null
}
// plain: alleen de database tonen, zonder de keuzes van dit apparaat mee te nemen. extra: verzamelingen die de regels nog niet hoeven te kennen.
export function createDatabase(scope,{data,state:notify},{reis=WEST,extra=['activiteiten','taken'],plain=false}={}){
 const base=baseOf(reis);
 const linkKey=scope+'db',queueKey=scope+'dbwacht';
 let sdk=null,loading=null,auth=null,store=null,user=null,state='uit',message='',stops=[],waiting={},queue={},latest={},outdated=false;
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}},write=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
 try{queue=JSON.parse(read(queueKey)||'{}')}catch{}
 const set=(next,text='')=>{state=next;message=text;notify()};
 const explain=e=>e?.code==='permission-denied'?'Dit account heeft geen toegang tot de gedeelde planning.':e?.code==='auth/popup-blocked'?'De browser hield het inlogvenster tegen. Sta pop-ups toe en probeer het opnieuw.':e?.code==='auth/unauthorized-domain'?'Dit webadres staat nog niet bij de toegestane domeinen in Firebase.':'De database is niet bereikbaar. Probeer het later opnieuw.';
 function load(){
  return loading||=connect().then(c=>{
   const m=c.sdk;({sdk,auth,store}=c);
   m.onAuthStateChanged(auth,u=>{user=u;ownWords=[u?.email,...(u?.displayName||'').split(/\s+/).filter(w=>w.length>3)].filter(Boolean).map(w=>w.toLowerCase());if(u)listen();else{halt();set('uitgelogd')}})
  }).catch(()=>{loading=null;set('fout','De database kon niet laden. Controleer je verbinding.')})
 }
 function halt(){for(const stop of stops)stop();stops=[]}
 const failed=e=>{if(e?.code==='permission-denied'){halt();data('leeg',null);set('geen',explain(e))}else set('fout',explain(e))};
 // Een geweigerde wijziging draait de database zelf terug. De toegang blijkt uit het lezen.
 const rejected=()=>data('fout',null);
 const clean=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v===null?sdk.deleteField():typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length?clean(v):v]));
 function send(path,fields){
  const ref=sdk.doc(store,...(base+path).split('/'));
  if(!fields)return sdk.deleteDoc(ref).catch(rejected);
  return sdk.setDoc(ref,clean(fields),{merge:true}).catch(rejected)
 }
 function listen(){
  halt();outdated=false;latest={};set('laden');
  const watch=(name,next,error=failed,path=base+name)=>stops.push(sdk.onSnapshot(sdk.collection(store,...path.split('/')),{includeMetadataChanges:true},snap=>{
   const rows=rowsOf(snap);latest[name]=rows;waiting[name]=snap.metadata.hasPendingWrites;next(rows,snap)
  },error));
  // Bij de eerste koppeling gelden de gedeelde waarden. Alleen wat daar nog ontbreekt, komt van dit apparaat.
  const sync=name=>watch(name,(rows,snap)=>{
   const linked=(read(linkKey)||'').split(','),first=!linked.includes(name);
   if(first&&snap.metadata.fromCache)return;
   const todo={};
   for(const path of Object.keys(queue))if(path.startsWith(name+'/')){todo[path]=queue[path];delete queue[path]}
   write(queueKey,Object.keys(queue).length?JSON.stringify(queue):null);
   if(first){
    for(const [key,fields] of Object.entries(data('eigen',name))){
     const path=name+'/'+key;if(path in todo&&!todo[path])continue;
     for(const [k,v] of Object.entries(fields))if(rows[key]?.[k]===undefined&&todo[path]?.[k]===undefined)(todo[path]||={})[k]=v
    }
    write(linkKey,linked.concat(name).join(','))
   }
   if(state!=='aan')set('aan');
   if(Object.keys(todo).length){for(const [path,fields] of Object.entries(todo))send(path,fields);return}
   data(name,rows);notify()
  });
  if(plain){for(const name of ['keuzes','punten'])watch(name,rows=>{if(state!=='aan')set('aan');data(name,rows)})}
  else{sync('keuzes');sync('punten')}
  watch('verblijven',rows=>data('verblijven',rows));
  watch('planning',rows=>data('planning',rows.reis||null));
  // Zonder de nieuwste toegangsregels blijft de rest van de planning werken.
  const later=name=>watch(name,rows=>data(name,rows),()=>{outdated=true;notify()});
  extra.forEach(later);
  if(plain)watch('reizen',rows=>data('reizen',rows),()=>{outdated=true;notify()},'reizen')
 }
 return {
  get state(){return state},get message(){return message},get email(){return user?.email||''},get unsaved(){return Object.values(waiting).some(Boolean)},get ready(){return !!sdk},get outdated(){return outdated},
  backup(){return JSON.parse(JSON.stringify(latest))},
  // Schrijft in één keer. Een pad met / vooraan staat los van de gekozen reis. Zonder velden wordt het document verwijderd.
  async write(rows,merge=false){
   for(let i=0;i<rows.length;i+=400){
    const batch=sdk.writeBatch(store);
    for(const [path,fields] of rows.slice(i,i+400)){
     const ref=sdk.doc(store,...(path[0]==='/'?path.slice(1):base+path).split('/'));
     if(fields)batch.set(ref,merge?clean(fields):fields,merge?{merge:true}:{});else batch.delete(ref)
    }
    await batch.commit()
   }
  },
  restore(all){return this.write(collections.flatMap(name=>base||name!=='plekken'?Object.entries(all?.[name]||{}).map(([id,row])=>[name+'/'+id,row]):[]))},
  async peek(code,name){return rowsOf(await once({sdk,store},sdk.collection(store,...(baseOf(code)+name).split('/'))))},
  load,
  resume(){if(read(linkKey)){set('laden');load()}},
  async login(){
   const provider=new sdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
   try{write(linkKey,read(linkKey)||'gekoppeld');await sdk.signInWithPopup(auth,provider)}
   catch(e){write(linkKey,null);if(!/popup-closed|cancelled-popup/.test(e?.code||''))set('uitgelogd',explain(e))}
  },
  retry(){if(user)listen();else load()},
  async logout(){
   halt();write(linkKey,null);write(queueKey,null);
   try{await sdk.signOut(auth);await sdk.terminate(store);await sdk.clearIndexedDbPersistence(store)}catch{}
   location.reload()
  },
  // Zonder velden verdwijnt de gedeelde waarde.
  choose(path,fields){
   if(state==='aan'){send(path,fields);return}
   if(!read(linkKey))return;
   queue[path]=fields?{...queue[path],...fields}:null;write(queueKey,JSON.stringify(queue))
  },
  saveStay(day,id,row){
   const values={id};
   for(const k of Object.keys(stayRules))values[k]=row[k]?row[k]:sdk.deleteField();
   return sdk.setDoc(sdk.doc(store,...(base+'verblijven/'+day).split('/')),values,{merge:true})
  },
  async share(v){
   const {planning,stays}=shareable(v),batch=sdk.writeBatch(store);
   batch.set(sdk.doc(store,...(base+'planning/reis').split('/')),planning);
   for(const [day,row] of Object.entries(stays))batch.set(sdk.doc(store,...(base+'verblijven/'+day).split('/')),row,{merge:true});
   await batch.commit()
  }
 }
}
