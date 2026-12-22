// Het reismodel: statussen, tabellen en de opbouw van een zelf samengestelde reis. Geen weergave en geen opslag.
import {WEST} from './database.js';
export {WEST};
export const levels=['Definitief','Concept','Grabbelbak'];
// Elke activiteit is Definitief, Concept of Grabbelbak. In de database staat het nummer. De bron en oudere werkboeken noemen de laatste Idee. Oudere benamingen uit het werkboek blijven leesbaar.
export const levelOf=status=>['Definitief','Gekozen','Geboekt','Bevestigd'].includes(status)?0:['Concept','Optioneel'].includes(status)?1:2;
// Een gekozen camping is nog niet geboekt.
export const isBooked=status=>/^(geboekt|bevestigd|gereserveerd)/i.test(status||'');
export const validPoint=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=80&&Math.abs(p[1])<=180;
export const inWest=p=>validPoint(p)&&p[0]>=47&&p[0]<=55&&p[1]>=-128&&p[1]<=-113;
export const tripCode=()=>{const code=new URLSearchParams(location.search).get('reis')||'';return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(code)&&code.length<=50?code:WEST};
export const storageScope=code=>'roadbook:'+location.pathname.replace(/[^/]*$/,'')+':'+(code===WEST?'':code+':');
// De bronstatus uit de gids of het werkboek, voordat een eigen keuze telt.
export function sourceStatus(source,act,statuses,n){
 if(!act||act[1]!==n)return source;
 const status=statuses?.[act[0]]||act[3];
 return status==='Afvaller'?status:status==='Bevestigd'||status!==act[3]?levels[levelOf(status)]:source
}
// Leest de tabellen uit docs/reizen. De eerste rij is de kop, de tweede de scheiding.
export function readTables(text){
 const out={};let rows=null,head=null;
 for(const line of text.split(/\r?\n/)){
  if(line.startsWith('## ')){rows=out[line.slice(3).trim().toLowerCase()]=[];head=null;continue}
  if(!rows||!line.startsWith('|'))continue;
  const cells=line.trim().slice(1,-1).split('|').map(v=>v.trim());
  if(!head)head=cells;else if(!cells.every(v=>/^-+$/.test(v)))rows.push(Object.fromEntries(head.map((k,i)=>[k,cells[i]||''])))
 }
 return out
}
export const orderStays=plekken=>Object.entries(plekken).sort(([a,x],[b,y])=>x.volgorde-y.volgorde||a.localeCompare(b));
// Maakt van de overnachtingen dezelfde vorm als data/route.json. De eerste nacht volgt uit de volgorde en het aantal nachten.
export function buildTrip({meta,plekken,dagen}){
 const locations={midden:{name:meta.plaats||meta.naam,type:'pin',pos:validPoint(meta.pos)?meta.pos:[52.1,5.3],query:meta.plaats||'',status:'Open'}},nights=[],first={};
 for(const [id,p] of orderStays(plekken)){
  locations[id]={name:p.naam,type:p.type==='bed'?'bed':'camp',pos:validPoint(p.pos)?p.pos:null,query:p.zoek||'',url:p.link||'',note:p.notitie||'',status:'Open'};
  first[id]=nights.length+1;
  for(let i=0;i<p.nachten&&nights.length<98;i++)nights.push(id)
 }
 const days=[];
 for(let n=1;n<=nights.length+1;n++){
  const before=nights[n-2],night=nights[n-1],a=locations[before],b=locations[night];
  const move=a&&b&&before!==night;
  days.push({day:n,title:dagen[n]?.titel||(b||a||locations.midden).name,
   subtitle:move?'Van '+a.name+' naar '+b.name:!b&&a?'Laatste dag':'Dag '+n,
   stops:night?[{id:night}]:before?[]:[{id:'midden'}],other:[],
   segments:move&&a.pos&&b.pos?[{mode:'camper',overview:true,path:[before,night]}]:[]})
 }
 const stays=Object.keys(first),size=Math.ceil(stays.length/5),stages=[['Hele route',1,days.length,meta.naam,meta.plaats||'']];
 if(stays.length>2)for(let i=0;i<stays.length;i+=size){
  const id=stays[i],next=stays[i+size];
  stages.push([locations[id].name.slice(0,22),first[id],next?first[next]:days.length,locations[id].name.slice(0,22),locations[id].name])
 }
 const places=stays.filter(id=>locations[id].pos).map(id=>[id,locations[id].name,first[id],'r',1]);
 return {trip:{schema:'canada-roadbook/2',revision:1,stages,places,locations,days},first}
}
// Als nachten of volgorde wijzigen, verhuizen activiteiten, tijden en notities mee met hun verblijf.
export function dayMap(before,after){
 const list=plekken=>orderStays(plekken).flatMap(([id,p])=>Array.from({length:p.nachten},(_,i)=>[id,i]));
 const old=list(before),now=list(after),start=id=>now.findIndex(v=>v[0]===id),map={};
 old.forEach(([id,i],n)=>{
  const at=start(id);
  map[n+1]=at>=0?at+1+Math.min(i,after[id].nachten-1):n?map[n]:1
 });
 map[old.length+1]=now.length+1;
 return map
}
// Een taak hoort bij een dag als de notitie begint met "Dag 12" of "Dag 12 · …". Zo is er geen extra veld nodig in de database.
const taskPart=/^Dag (\d{1,3})(?: · |$)/;
export const taskDay=t=>+(taskPart.exec(t?.info||'')?.[1]||0);
export const taskNote=t=>(t?.info||'').replace(taskPart,'');
export const taskInfo=(day,note)=>(day?'Dag '+day+(note?' · '+note:''):note||'').slice(0,1000);
// Alle wijzigingen die nodig zijn om de planning mee te laten schuiven, als lijst voor db.write.
export function moveDays(map,{activities,choices,planning,titles,tasks={}}){
 const rows=[],to=n=>map[n]??n,changed=n=>to(n)!==n;
 for(const [id,a] of Object.entries(activities))if(a.dag&&changed(a.dag))rows.push(['activiteiten/'+id,{...a,dag:to(a.dag)}]);
 for(const [id,t] of Object.entries(tasks)){const n=taskDay(t);if(n&&changed(n))rows.push(['taken/'+id,{...t,info:taskInfo(to(n),taskNote(t))}])}
 const shift=(all,name,split)=>{
  const next={};for(const [k,v] of Object.entries(all)){const [n,rest]=split(k);next[to(n)+rest]=v}
  for(const k of Object.keys(all))if(!(k in next))rows.push([name+k,null]);
  for(const [k,v] of Object.entries(next))if(JSON.stringify(all[k])!==JSON.stringify(v))rows.push([name+k,v])
 };
 const key=k=>{const i=k.indexOf('_');return [+k.slice(0,i),k.slice(i)]};
 shift(choices,'keuzes/',key);shift(titles,'dagen/',k=>[+k,'']);
 if(planning){
  const times={},notes={};
  for(const [k,v] of Object.entries(planning.times||{})){const [n,rest]=key(k);times[to(n)+rest]=v}
  for(const [k,v] of Object.entries(planning.notes||{}))notes[to(+k)]=notes[to(+k)]?notes[to(+k)]+'\n'+v:v;
  if(JSON.stringify([times,notes])!==JSON.stringify([planning.times||{},planning.notes||{}]))rows.push(['planning/reis',{...planning,times,notes}])
 }
 return rows
}
