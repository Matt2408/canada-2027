// Gedeelde planning in Firestore. Zonder inloggen werkt de kaart met de openbare gegevens en de keuzes op dit apparaat.
// Deze instellingen zijn openbaar. De toegang staat in firestore.rules en in de verzameling leden.
const config={
 apiKey:'AIzaSyBogJYaoN7DyiTn4bQXngsmIS-yisZeIpc',authDomain:'canada-2027-8635c.firebaseapp.com',projectId:'canada-2027-8635c',
 storageBucket:'canada-2027-8635c.firebasestorage.app',messagingSenderId:'70223970045',appId:'1:70223970045:web:debc6705f00daeb0de8894'
};
const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
// Alleen deze velden gaan online. Een waarde die niet past, blijft op het apparaat. Dezelfde grenzen staan in firestore.rules.
export const stayRules={
 status:v=>/^[A-Za-zÀ-ÿ ]{2,20}$/.test(v),checkIn:v=>clock.test(v),checkOut:v=>clock.test(v),
 fee:v=>/^\d{1,5}(,\d{2})?$/.test(v),site:v=>/^[A-Za-z0-9 .#-]{1,12}$/.test(v)
};
const activityStatuses=['Bevestigd','Optioneel','Afvaller','Idee','Definitief','Concept','Gekozen','Open'];
export function shareable(v){
 const pick=(o,ok)=>Object.fromEntries(Object.entries(o||{}).filter(([k,x])=>ok(x,k)));
 const stays={};
 for(const [day,row] of Object.entries(v.stays||{}))stays[day]={id:row.id,...pick(row,(x,k)=>Object.hasOwn(stayRules,k)&&stayRules[k](x))};
 return {planning:{start:v.start,version:v.version,times:pick(v.times,x=>clock.test(x)),statuses:pick(v.statuses,x=>activityStatuses.includes(x))},stays}
}
export function createDatabase(scope,{data,state:notify}){
 const linkKey=scope+'db',queueKey=scope+'dbwacht';
 let sdk=null,loading=null,auth=null,store=null,user=null,state='uit',message='',stops=[],unsaved=false,queue={};
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}},write=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
 try{queue=JSON.parse(read(queueKey)||'{}')}catch{}
 const set=(next,text='')=>{state=next;message=text;notify()};
 const explain=e=>e?.code==='permission-denied'?'Dit account heeft geen toegang tot de gedeelde planning.':e?.code==='auth/popup-blocked'?'De browser hield het inlogvenster tegen. Sta pop-ups toe en probeer het opnieuw.':e?.code==='auth/unauthorized-domain'?'Dit webadres staat nog niet bij de toegestane domeinen in Firebase.':'De database is niet bereikbaar. Probeer het later opnieuw.';
 function load(){
  return loading||=import('./firebase.js').then(m=>{
   sdk=m;const app=m.initializeApp(config);
   auth=m.getAuth(app);auth.languageCode='nl';
   try{store=m.initializeFirestore(app,{localCache:m.persistentLocalCache({tabManager:m.persistentMultipleTabManager()})})}catch{store=m.getFirestore(app)}
   m.onAuthStateChanged(auth,u=>{user=u;if(u)listen();else{halt();set('uitgelogd')}})
  }).catch(()=>{loading=null;set('fout','De database kon niet laden. Controleer je verbinding.')})
 }
 function halt(){for(const stop of stops)stop();stops=[]}
 const failed=e=>{if(e?.code==='permission-denied'){halt();data('leeg',null);set('geen',explain(e))}else set('fout',explain(e))};
 function send(key,fields){
  const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v===null?sdk.deleteField():v]));
  return sdk.setDoc(sdk.doc(store,'keuzes',key),values,{merge:true}).catch(failed)
 }
 function listen(){
  halt();set('laden');
  const watch=(name,next)=>stops.push(sdk.onSnapshot(sdk.collection(store,name),{includeMetadataChanges:true},snap=>{
   const rows=Object.fromEntries(snap.docs.map(d=>[d.id,d.data()]));next(rows,snap)
  },failed));
  watch('keuzes',(rows,snap)=>{
   unsaved=snap.metadata.hasPendingWrites;
   const first=read(linkKey)!=='1';
   // Bij de eerste koppeling gelden de gedeelde keuzes. Alleen wat daar nog ontbreekt, komt van dit apparaat.
   if(first&&snap.metadata.fromCache)return;
   const todo=queue;queue={};write(queueKey,null);
   if(first){
    for(const [key,fields] of Object.entries(data('eigen')))for(const [k,v] of Object.entries(fields))if(rows[key]?.[k]===undefined&&todo[key]?.[k]===undefined)(todo[key]||={})[k]=v;
    write(linkKey,'1')
   }
   if(state!=='aan')set('aan');
   if(Object.keys(todo).length){for(const [key,fields] of Object.entries(todo))send(key,fields);return}
   data('keuzes',rows);notify()
  });
  watch('verblijven',rows=>data('verblijven',rows));
  watch('planning',rows=>data('planning',rows.reis||null))
 }
 return {
  get state(){return state},get message(){return message},get email(){return user?.email||''},get unsaved(){return unsaved},get ready(){return !!sdk},
  load,
  resume(){if(read(linkKey)){set('laden');load()}},
  async login(){
   const provider=new sdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
   try{write(linkKey,read(linkKey)||'nieuw');await sdk.signInWithPopup(auth,provider)}
   catch(e){write(linkKey,null);if(!/popup-closed|cancelled-popup/.test(e?.code||''))set('uitgelogd',explain(e))}
  },
  retry(){if(user)listen();else load()},
  async logout(){
   halt();write(linkKey,null);write(queueKey,null);
   try{await sdk.signOut(auth);await sdk.terminate(store);await sdk.clearIndexedDbPersistence(store)}catch{}
   location.reload()
  },
  choose(key,fields){
   if(state==='aan'){send(key,fields);return}
   if(!read(linkKey))return;
   queue[key]={...queue[key],...fields};write(queueKey,JSON.stringify(queue))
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
