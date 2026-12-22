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
 fee:v=>/^\d{1,5}(,\d{2})?$/.test(v),site:text(40),
 ref:text(60),paid:text(60),deadline:v=>/^\d{4}-\d{2}-\d{2}$/.test(v),cancel:text(2000),info:text(2000),opent:v=>/^\d{4}-\d{2}-\d{2}$/.test(v)
};
const activityStatuses=['Bevestigd','Optioneel','Afvaller','Idee','Definitief','Concept','Gekozen','Open'];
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
export function createDatabase(scope,{data,state:notify}){
 const linkKey=scope+'db',queueKey=scope+'dbwacht';
 let sdk=null,loading=null,auth=null,store=null,user=null,state='uit',message='',stops=[],waiting={},queue={},latest={},outdated=false;
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}},write=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
 try{queue=JSON.parse(read(queueKey)||'{}')}catch{}
 const set=(next,text='')=>{state=next;message=text;notify()};
 const explain=e=>e?.code==='permission-denied'?'Dit account heeft geen toegang tot de gedeelde planning.':e?.code==='auth/popup-blocked'?'De browser hield het inlogvenster tegen. Sta pop-ups toe en probeer het opnieuw.':e?.code==='auth/unauthorized-domain'?'Dit webadres staat nog niet bij de toegestane domeinen in Firebase.':'De database is niet bereikbaar. Probeer het later opnieuw.';
 function load(){
  return loading||=import('./firebase.js').then(m=>{
   sdk=m;const app=m.initializeApp(config);
   auth=m.getAuth(app);auth.languageCode='nl';
   try{store=m.initializeFirestore(app,{localCache:m.persistentLocalCache({tabManager:m.persistentMultipleTabManager()})})}catch{store=m.getFirestore(app)}
   m.onAuthStateChanged(auth,u=>{user=u;ownWords=[u?.email,...(u?.displayName||'').split(/\s+/).filter(w=>w.length>3)].filter(Boolean).map(w=>w.toLowerCase());if(u)listen();else{halt();set('uitgelogd')}})
  }).catch(()=>{loading=null;set('fout','De database kon niet laden. Controleer je verbinding.')})
 }
 function halt(){for(const stop of stops)stop();stops=[]}
 const failed=e=>{if(e?.code==='permission-denied'){halt();data('leeg',null);set('geen',explain(e))}else set('fout',explain(e))};
 // Een geweigerde wijziging draait de database zelf terug. De toegang blijkt uit het lezen.
 const rejected=()=>data('fout',null);
 const clean=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v===null?sdk.deleteField():typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length?clean(v):v]));
 function send(path,fields){
  const ref=sdk.doc(store,...path.split('/'));
  if(!fields)return sdk.deleteDoc(ref).catch(rejected);
  return sdk.setDoc(ref,clean(fields),{merge:true}).catch(rejected)
 }
 function listen(){
  halt();outdated=false;latest={};set('laden');
  const watch=(name,next,error=failed)=>stops.push(sdk.onSnapshot(sdk.collection(store,name),{includeMetadataChanges:true},snap=>{
   const rows=Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));latest[name]=rows;waiting[name]=snap.metadata.hasPendingWrites;next(rows,snap)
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
  sync('keuzes');sync('punten');
  watch('verblijven',rows=>data('verblijven',rows));
  watch('planning',rows=>data('planning',rows.reis||null));
  // Zonder de nieuwste toegangsregels blijft de rest van de planning werken.
  const later=name=>watch(name,rows=>data(name,rows),()=>{outdated=true;notify()});
  later('activiteiten');later('taken')
 }
 return {
  get state(){return state},get message(){return message},get email(){return user?.email||''},get unsaved(){return Object.values(waiting).some(Boolean)},get ready(){return !!sdk},get outdated(){return outdated},
  backup(){return JSON.parse(JSON.stringify(latest))},
  async restore(all){
   const batch=sdk.writeBatch(store);
   for(const name of ['keuzes','verblijven','punten','planning','activiteiten','taken'])for(const [id,row] of Object.entries(all?.[name]||{}))batch.set(sdk.doc(store,name,id),row);
   await batch.commit()
  },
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
   return sdk.setDoc(sdk.doc(store,'verblijven',String(day)),values,{merge:true})
  },
  async share(v){
   const {planning,stays}=shareable(v),batch=sdk.writeBatch(store);
   batch.set(sdk.doc(store,'planning','reis'),planning);
   for(const [day,row] of Object.entries(stays))batch.set(sdk.doc(store,'verblijven',day),row,{merge:true});
   await batch.commit()
  }
 }
}
