// Voorbereiden: één omgeving voor elke reis, alleen na inloggen. Elke wijziging wordt direct bewaard en gedeeld.
import {ico,esc} from './iconen.js';
import {createDatabase,personal,shareable,stayRules,collections} from './database.js';
import {createPrep,mergeActivities,newId,readPlace,refused,searchPlaces} from './voorbereiden.js';
import {WEST,tripCode,storageScope,buildTrip,dayMap,moveDays,orderStays,readTables,levels,levelOf,isBooked,sourceStatus,inWest,validPoint} from './reis.js';

const $=q=>document.querySelector(q),code=tripCode(),west=code===WEST;
const S={planning:null,reizen:{}};for(const name of collections)if(name!=='planning')S[name]={};
const guide={activiteiten:[],dagen:[],verblijven:[],acties:[],kandidaten:[]};
let config=null,trip={revision:1,days:[],locations:{}},source=null,days=[],locs={},firstDay={},loaded=new Set(),screen='overzicht',arg='',ready=false;
const kinds=['walk','activity','boat'],kindName={walk:'Wandeling',activity:'Bezoek',boat:'Boottocht'},kindIcon={walk:'walk',activity:'activity',boat:'boat'};
const nights=['camp','bed'];

// Opmaak
const nl=(iso,opt={day:'numeric',month:'long',year:'numeric'})=>new Date(iso+'T12:00:00Z').toLocaleDateString('nl-NL',{...opt,timeZone:'UTC'});
const todayIso=()=>new Intl.DateTimeFormat('sv-SE').format(new Date());
const between=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
const isoAdd=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const plural=(n,one,more)=>n+' '+(n===1?one:more);
const amount=v=>v?Number(String(v).replace(',','.')):0;
const cleanMoney=v=>v.trim().replace(/\s|\.(?=\d{3}(\D|$))/g,'').replace('.',',').replace(/,(\d)$/,',$10');
const meta=()=>S.reizen[code]||{};
const currency=()=>meta().valuta||(west?'CAD':'EUR');
const cash=(v,unit=currency())=>(unit==='EUR'?'€ ':unit+' ')+v.toLocaleString('nl-NL',{minimumFractionDigits:v%1?2:0,maximumFractionDigits:2});
const rate=()=>currency()==='EUR'?1:amount(meta().koers);
const costKinds=()=>meta().soorten?.length?meta().soorten:['Vervoer','Activiteiten','Eten en drinken','Verzekering','Overig'];
const taskGroups=()=>meta().groepen?.length?meta().groepen:['Regelen','Inpakken','Onderweg'];
const tripName=()=>meta().naam||(west?'West-Canada 2027':code);
const mapUrl=n=>'index.html'+(west?'':'?reis='+code)+(n?'#dag-'+n:'#route');
const go=(to,extra='')=>{location.hash=to+(extra?'/'+extra:'')};
let toastTimer=0;
function toast(text,warn=false){const t=$('#toast');t.textContent=text;t.className=warn?'on warn':'on';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.className=''},warn?5200:1700)}

// Reisgegevens. West-Canada heeft een vaste route, elke andere reis bestaat uit de verblijven in de database.
const plan=()=>S.planning&&S.planning.version===trip.revision?S.planning:null;
const start=()=>plan()?.start||'';
const dateOf=(n,opt={weekday:'short',day:'numeric',month:'short'})=>start()?nl(isoAdd(start(),n-1),opt):'';
function build(){
 if(west){if(!source)return false;trip=source;locs=Object.assign(locs,{...source.locations});firstDay={}}
 else{
  if(!S.reizen[code])return false;
  const made=buildTrip({meta:meta(),plekken:S.plekken,dagen:S.dagen});
  for(const k of Object.keys(locs))delete locs[k];
  trip=Object.assign(trip,made.trip);Object.assign(locs,trip.locations);firstDay=made.first
 }
 prepTrip.days=trip.days;days=trip.days.map(d=>({...d}));
 mergeActivities(trip.days,days,locs,S.activiteiten);return true
}
const prepTrip={days:[]};
const titleOf=d=>S.dagen[d.day]?.titel||d.title;
const nightOf=n=>trip.days[n-1]?.stops.find(s=>nights.includes(s.kind||locs[s.id]?.type))?.id;
function stays(){
 const out=[];
 for(let n=1;n<=trip.days.length;n++){
  const id=nightOf(n);if(!id)continue;
  if(out.at(-1)?.id===id&&out.at(-1).last===n-1){out.at(-1).last=n;continue}
  const own=west?S.punten['stay-'+id]:null,loc=locs[id],key=west?String(n):id,raw=S.verblijven[key],row=raw&&(!west||raw.id===id)?raw:{};
  out.push({id,first:n,last:n,key,row,loc,replaced:!!own&&own.name!==loc.name&&loc.type==='camp',name:own?.name||loc.name,pos:own?.pos||loc.pos,query:own?.zoek||(own&&own.name!==loc.name?own.name:loc.query||own?.name||loc.name),type:loc.type==='camp'?'camp':'bed'})
 }
 for(const s of out){s.nights=s.last-s.first+1;s.status=s.row.status||(west?s.loc.status:'Open')||'Open';s.booked=isBooked(s.status);s.advice=west&&!s.replaced?guide.verblijven.find(v=>v.stop===s.id):null}
 return out
}
const period=s=>start()?dateOf(s.first,{day:'numeric',month:'short'})+' – '+dateOf(s.last+1,{day:'numeric',month:'short'}):'Dag '+s.first+' → '+(s.last+1);
const actGuide=()=>config?.gids.acts||[];
function levelFor(item,n){
 const own=S.keuzes[n+'_'+item.id]?.status;if(own!==undefined)return own;
 const loc=locs[item.id],act=actGuide().find(a=>String(a[0])===String(loc.sourceId||item.id));
 const status=sourceStatus(item.status||loc.status||'Idee',act,plan()?.statuses,n);
 return status==='Afvaller'?-1:levelOf(status)
}
function activitiesOn(n){
 const d=days[n-1];if(!d)return [];
 return d.stops.concat(d.other).filter(s=>kinds.includes(s.kind||locs[s.id]?.type)).map(s=>{
  const own=S.activiteiten[s.id];
  return {...s,n,name:locs[s.id].name,type:s.kind||locs[s.id].type,level:levelFor(s,n),time:plan()?.times?.[n+'_'+s.id]||'',note:own?.notitie||S.activiteiten[(s.moved||n)+'_'+s.id]?.notitie||'',link:own?.link||''}
 }).filter(a=>a.level>=0)
}
const byPlan=(a,b)=>a.level-b.level||(a.time||'99').localeCompare(b.time||'99');
const isUsed=g=>{
 if(Object.values(S.activiteiten).some(a=>a.bron===g.bron))return true;
 // De oorspronkelijke route telt. Een stop die is weggehaald of verplaatst, komt zo niet terug als los idee.
 const d=trip.days[g.dag-1];return !!d&&d.stops.concat(d.other).some(s=>String(locs[s.id]?.sourceId||s.id)===g.bron)
};
// Kenmerken uit de reisgids. Een idee dat niet past, wordt gedeeld weggelegd en blijft terug te halen.
const marks=g=>(g?.kenmerk||'').split(',').map(v=>v.trim()).filter(Boolean);
const traits={wow:['Wow',g=>marks(g).includes('Wow')],gem:['Hidden gem',g=>marks(g).includes('Hidden gem')],kind:['Voor kinderen',g=>marks(g).includes('Voor kinderen')],regen:['Bij regen',g=>marks(g).includes('Regen')],buggy:['Met de buggy',g=>['Buggy ok','Beide'].includes(g?.hulpmiddel)],kort:['Tot 45 minuten',g=>+g?.minuten>0&&+g.minuten<=45]};
const guideOf=a=>{const bron=S.activiteiten[a.id]?.bron||String(locs[a.id]?.sourceId||a.id);return guide.activiteiten.find(g=>g.bron===bron)};
const asideKey=g=>g.dag+'_gids-'+g.bron,isAside=g=>S.activiteiten[asideKey(g)]?.weg===true,isLater=g=>S.keuzes[asideKey(g)]?.status===2;
// Het advies uit de reisgids. Zonder advies telt een idee als Optioneel.
const advices=['Must do','Aanrader','Optioneel','Overslaan'],rankOf=g=>Math.max(0,advices.indexOf(g?.advies||'Optioneel'));
const tagsOf=g=>g?[g.advies?'<i class="adv a'+rankOf(g)+'">'+esc(g.advies)+'</i>':'',...marks(g).map(v=>'<i>'+esc(v==='Regen'?'Bij regen':v)+'</i>')].join(''):'';
const factsOf=g=>[g.km&&+g.km?String(+g.km).replace('.',',')+' km':'',+g.minuten?g.minuten+' min':'',g.hulpmiddel==='Beide'?'Buggy of draagzak':g.hulpmiddel].filter(Boolean).join(' · ');
const openIdeas=()=>guide.activiteiten.filter(g=>!practical(g)&&!isUsed(g)&&!isAside(g));
// Alles wat nog een keuze vraagt: ideeën uit de gids en stops op de vaste route die nog Idee zijn. Zelf op Idee gezet telt als Misschien.
const undecided=()=>[...openIdeas().map(g=>({key:asideKey(g),g,n:+g.dag,later:isLater(g)})),...trip.days.flatMap(d=>activitiesOn(d.day)).filter(a=>a.level===2&&!a.id.startsWith('eigen-')).map(a=>({key:a.n+'_'+a.id,g:guideOf(a),a,n:a.n,later:S.keuzes[a.n+'_'+a.id]?.status===2})).filter(x=>x.g)];
const waiting=()=>undecided().filter(x=>!x.later&&rankOf(x.g)<3);
// Wat een idee uit de gids als activiteit wordt. De code is vast, zodat twee telefoons samen één activiteit maken.
const shortName=g=>g.titel.split(/ - | · | \(/)[0].slice(0,80),quickId=g=>'eigen-gids'+g.bron.toLowerCase().padStart(4,'0');
function fromGuide(g){
 const name=shortName(g),pos=g.pos?g.pos.split(',').map(Number):null,twin=days[g.dag-1]?.stops.concat(days[g.dag-1].other).some(s=>locs[s.id]?.name===name);
 return {naam:twin?g.titel.slice(0,80):name,type:g.type==='Hike'?'walk':['Excursie','Wildlife'].includes(g.type)?'boat':'activity',bron:g.bron,notitie:[g.waarom,g.aandachtspunt].filter(Boolean).join(' ').slice(0,1000),...(+g.minuten?{minuten:+g.minuten}:{}),...(pos?{pos,zoek:g.zoek}:{})}
}
function opening(s){
 if(s.row.opent)return {date:s.row.opent,own:true};
 const known=!s.replaced&&config?.gids.reserveren[s.id];if(!known)return null;
 if(known.opent)return {date:known.opent.map((v,i)=>String(v).padStart(i?2:4,'0')).join('-')};
 if(!start())return {text:known.vooraf+' maanden vóór aankomst'};
 const d=new Date(isoAdd(start(),s.first-1)+'T12:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-known.vooraf);
 d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
 return {date:d.toISOString().slice(0,10)}
}
function openText(s){
 const o=opening(s);if(!o)return 'Openingsdatum onbekend';if(o.text)return 'Reserveren '+o.text;
 return (o.date<=todayIso()?'Reserveren kan sinds ':'Reserveren vanaf ')+nl(o.date)+(o.own?'':' · nog nakijken')
}
function agenda(){
 const out=[],now=todayIso();
 for(const s of stays()){
  const o=opening(s);
  if(!s.booked&&o?.date)out.push({date:o.date,title:s.name,sub:(o.date<=now?'Reserveren kan nu':'Reserveren opent')+(o.own?'':' · datum nakijken'),icon:s.type==='bed'?'bed':'camp',to:'verblijf/'+s.key});
  if(s.booked&&s.row.deadline&&s.row.deadline>=now)out.push({date:s.row.deadline,title:s.name,sub:'Laatste dag om te annuleren',icon:'bell',to:'verblijf/'+s.key})
 }
 for(const [id,t] of Object.entries(S.taken))if(!t.gereed&&t.datum)out.push({date:t.datum,title:t.tekst,sub:t.datum<now?'Taak · te laat':'Taak',icon:'task',task:id,late:t.datum<now});
 return out.sort((a,b)=>a.date.localeCompare(b.date))
}
function costs(){
 const trips=stays(),parts={},add=(k,v,unit)=>{if(!v)return;const p=parts[k]||={eur:0,own:0};if(unit==='EUR')p.eur+=v;else p.own+=v};
 for(const s of trips)add('Verblijven',amount(s.row.fee),currency());
 for(const t of Object.values(S.taken))add('Taken',amount(t.bedrag),currency());
 for(const k of Object.values(S.kosten))add(k.soort||'Overig',amount(k.bedrag),k.valuta||currency());
 const r=rate(),value=p=>r?p.eur+p.own/r:p.eur+p.own,all=Object.values(parts).reduce((a,p)=>({eur:a.eur+p.eur,own:a.own+p.own}),{eur:0,own:0});
 const text=p=>r||!p.own?cash(Math.round(value(p)*100)/100,'EUR'):p.eur?cash(p.own)+' + '+cash(p.eur,'EUR'):cash(p.own);
 return {parts:Object.entries(parts).map(([k,p])=>({name:k,value:value(p),text:text(p)})).sort((a,b)=>b.value-a.value),total:value(all),text:text(all),blank:trips.filter(s=>!s.row.fee).length,rate:r}
}

// Bewaren. Elke vrije tekst gaat eerst langs de controle op persoonlijke gegevens.
const texts=v=>typeof v==='string'?[v]:v&&typeof v==='object'?Object.values(v).flatMap(texts):[];
function save(path,fields,quiet=false){
 if(fields&&texts(fields).some(personal)){toast(refused,true);return false}
 db.choose(path,fields);if(!quiet)toast(navigator.onLine?'Bewaard':'Bewaard. Delen volgt bij verbinding.');return true
}
async function saveAll(rows,text='Bewaard'){
 if(rows.some(([,f])=>f&&texts(f).some(personal))){toast(refused,true);return false}
 const job=db.write(rows);if(navigator.onLine)try{await job}catch{databaseData('fout');return false}
 toast(text);return true
}
function savePlan(field,key,value){
 if(!plan()){toast('Vul eerst de startdatum in bij Instellingen.',true);return false}
 return save('planning/reis',{[field]:{[key]:value||null}})
}
const checks={
 money:v=>{const m=cleanMoney(v);return stayRules.fee(m)?m:null},date:v=>stayRules.deadline(v)?v:null,time:v=>stayRules.checkIn(v)?v:null,
 link:v=>/^https?:\/\/\S+$/.test(v)?v:null,rate:v=>{const m=v.trim().replace('.',',');return /^\d{1,5}(,\d{1,4})?$/.test(m)&&amount(m)>0?m:null},list:v=>{const l=v.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20);return l.length?l:null},text:v=>v
};
const wrongText={money:'Vul het bedrag in als 120 of 120,50.',date:'Vul een geldige datum in.',time:'Vul een geldige tijd in.',link:'Een link begint met https://.',rate:'Vul de koers in als 1,60.'};
function autosave(el){
 const {path,field,check='text'}=el.dataset,raw=el.value.trim(),value=raw?checks[check](raw):null;
 if(raw&&value===null){el.setAttribute('aria-invalid','true');toast(wrongText[check]||'Controleer dit veld.',true);return}
 el.removeAttribute('aria-invalid');
 if(path==='planning'){savePlan(...field.split('.'),value);return}
 if(path==='reis'){saveTrip({[field]:value});return}
 const fixed=path.startsWith('verblijven/')?{id:el.dataset.id}:path.startsWith('opties/')?{verblijf:el.dataset.id}:{};
 if(!value&&'need' in el.dataset){toast('Dit veld mag niet leeg zijn.',true);render(true);return}
 if(!save(path,{...fixed,[field]:value}))render(true)
}
const saveTrip=fields=>{const name=meta().naam?{}:{naam:tripName()};return saveAll([['/reizen/'+code,Object.fromEntries(Object.entries({...meta(),...name,...fields}).filter(([,v])=>v!==null))]])};
// Wijzigt de overnachtingen en laat activiteiten, tijden en notities meeschuiven.
function saveStays(after,text){
 const rows=moveDays(dayMap(S.plekken,after),{activities:S.activiteiten,choices:S.keuzes,planning:S.planning,titles:S.dagen});
 for(const k of Object.keys(S.plekken))if(!after[k])rows.push(['plekken/'+k,null],...(S.verblijven[k]?[['verblijven/'+k,null]]:[]));
 for(const [k,v] of Object.entries(after))if(JSON.stringify(S.plekken[k])!==JSON.stringify(v))rows.push(['plekken/'+k,v]);
 return saveAll(rows,text)
}

// Bouwstenen
const head=(title,sub='',extra='')=>'<div class="viewhead"><div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+extra+'</div>';
const back=(to,text)=>'<a class="backlink" href="#'+to+'">'+ico('left')+text+'</a>';
const card=(html,cls='')=>'<section class="card '+cls+'">'+html+'</section>';
const button=(act,text,data={},cls='btn')=>'<button class="'+cls+'" data-do="'+act+'"'+Object.entries(data).map(([k,v])=>' data-'+k+'="'+esc(v)+'"').join('')+'>'+text+'</button>';
const seg=(act,options,current,data={},label='')=>'<div class="seg" role="group" aria-label="'+esc(label)+'">'+options.map(([v,t])=>'<button data-do="'+act+'" data-val="'+esc(v)+'"'+Object.entries(data).map(([k,x])=>' data-'+k+'="'+esc(x)+'"').join('')+' aria-pressed="'+(String(v)===String(current))+'">'+t+'</button>').join('')+'</div>';
const auto=(label,path,field,value='',{check='text',type='text',max=200,id='',extra='',rows=0}={})=>{
 const data=' data-path="'+esc(path)+'" data-field="'+field+'" data-check="'+check+'" data-id="'+esc(id)+'" ';
 return '<label class="field"><span>'+label+'</span>'+(rows?'<textarea rows="'+rows+'" maxlength="'+max+'"'+data+extra+'>'+esc(value||'')+'</textarea>':'<input type="'+type+'" value="'+esc(value||'')+'" maxlength="'+max+'" autocomplete="off"'+(['money','rate'].includes(check)?' inputmode="decimal"':'')+data+extra+'>')+'</label>'
};
const input=(id,label,extra='',value='')=>'<label class="field"><span>'+label+'</span><input id="'+id+'" autocomplete="off" value="'+esc(value)+'" '+extra+'></label>';
const select=(id,label,options,current,data='')=>'<label class="field"><span>'+label+'</span><select id="'+id+'" '+data+'>'+options.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
const pillOf=s=>'<span class="state '+(s.booked?'good':s.status==='Aangevraagd'?'busy':'')+'">'+(s.booked?'Geboekt':s.status==='Aangevraagd'?'Aangevraagd':'Te boeken')+'</span>';
const line=(iconName,title,sub,attrs,end='')=>'<'+(attrs.startsWith('href')?'a':'button')+' class="item" '+attrs+'><i class="dot">'+ico(iconName)+'</i><span><strong>'+title+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</span>'+(end||ico('right'))+'</'+(attrs.startsWith('href')?'a':'button')+'>';
const empty=(text,action='')=>'<div class="empty"><p>'+text+'</p>'+action+'</div>';
const extLink=(url,text)=>'<a class="btn quiet" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+text+ico('out')+'</a>';
const mapsLink=(q)=>extLink('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q),'Google Maps');

// Schermen
const filters={verblijf:'open',ideeen:'alles',soort:'',advies:'',dag:'',zoek:'',taak:'open',agenda:false,ken:[]};
function agendaRow(a){
 const d=between(todayIso(),a.date),when=d<0?nl(a.date,{day:'numeric',month:'short'}):d===0?'Vandaag':d===1?'Morgen':d<14?'Over '+d+' dagen':nl(a.date,{day:'numeric',month:'short',...(a.date.slice(0,4)!==todayIso().slice(0,4)?{year:'2-digit'}:{})});
 return line(a.icon,esc(a.title),esc(a.sub),a.task?'data-do="taskform" data-id="'+esc(a.task)+'"':'href="#'+esc(a.to)+'"','<b class="when '+(a.late?'late':d<=14?'soon':'')+'">'+esc(when)+'</b>')
}
const rounds=[['0','Must do'],['1','Aanrader'],['2','Optioneel'],['later','Misschien']],pick={round:'0',day:0,key:'',back:'',at:0,last:null,undo:[]};
const screens={
 overzicht(){
  const list=stays(),done=list.filter(s=>s.booked).length,tasks=Object.values(S.taken),ready=tasks.filter(t=>t.gereed).length,k=costs(),items=agenda(),acts=trip.days.flatMap(d=>activitiesOn(d.day)),left=waiting().length;
  const n=start()?between(todayIso(),start()):null,length=trip.days.length;
  const count=n===null?['?','Kies een startdatum']:n>0?[n,n===1?'dag te gaan':'dagen te gaan']:n>-length?['Dag '+(1-n),'van '+length]:['Klaar','Deze reis is voorbij'];
  const tile=(to,iconName,value,label,part)=>'<a class="tile" href="#'+to+'">'+ico(iconName)+'<b>'+value+'</b><small>'+label+'</small>'+(part===undefined?'':'<i class="bar"><i style="width:'+Math.round(part*100)+'%"></i></i>')+'</a>';
  const steps=[[!start(),'calendar','Vul de startdatum in','Daarna zie je overal de juiste datum','instellingen'],[!list.length,'camp','Voeg je eerste overnachting toe','De dagen maakt de site zelf','verblijven'],[list.length&&!acts.length,'star','Bedenk wat je wilt doen','Voeg activiteiten toe','ideeen']].filter(s=>s[0]);
  return '<section class="hero2"><div><span class="over">'+(start()?esc(length>1?nl(start(),{day:'numeric',month:'long'})+' – '+nl(isoAdd(start(),length-1)):'Vanaf '+nl(start())):plural(length,'dag','dagen'))+'</span><h1>'+esc(tripName())+'</h1></div><div class="count"><b>'+esc(count[0])+'</b><small>'+esc(count[1])+'</small></div></section>'+
   (steps.length?card('<h2>Begin hier</h2><div class="items">'+steps.map(([,i,t,s,to])=>line(i,t,s,'href="#'+to+'"')).join('')+'</div>'):'')+
   '<div class="tiles">'+tile('verblijven','camp',done+' / '+list.length,'verblijven geboekt',list.length?done/list.length:0)+tile('taken','task',ready+' / '+tasks.length,'taken klaar',tasks.length?ready/tasks.length:0)+tile('ideeen','walk',acts.filter(a=>a.level<2).length,'activiteiten gepland')+tile('kosten','euro',esc(k.text),'kosten tot nu toe')+'</div>'+
   card('<h2>Nu te doen</h2>'+(items.length?'<div class="items">'+items.slice(0,filters.agenda?99:6).map(agendaRow).join('')+'</div>'+(items.length>6?button('agenda',filters.agenda?'Toon minder':'Toon alle '+items.length,{},'btn quiet'):''):empty('Er staat niets op de planning.',button('taskform','Taak toevoegen'))))+
   card('<h2>De reis</h2><div class="items">'+line('calendar','Dagen','Plan per dag wat je doet','href="#dagen"')+(left?line('star','Snel kiezen',plural(left,'idee wacht','ideeën wachten')+' op ja, misschien of nee','href="#kiezen"'):'')+line('map','Routekaart','Bekijk de route en de rijtijden','href="'+mapUrl()+'"')+line('gear','Instellingen','Naam, datum, valuta, reservekopie','href="#instellingen"')+'</div>')
 },
 dagen(){
  return head('Dagen',plural(trip.days.length,'dag','dagen')+(start()?' · '+dateOf(1,{day:'numeric',month:'long'})+' tot '+dateOf(trip.days.length,{day:'numeric',month:'long'}):''))+
   '<div class="daylist">'+trip.days.map(d=>{
    const acts=activitiesOn(d.day),set=acts.filter(a=>a.level<2),night=nightOf(d.day),s=night&&stays().find(x=>x.first<=d.day&&x.last>=d.day);
    return '<a class="dayrow" href="#dag/'+d.day+'"><b>'+d.day+'</b><span><strong>'+esc(titleOf(d))+'</strong><small>'+esc([dateOf(d.day),s?s.name:'Geen overnachting'].filter(Boolean).join(' · '))+'</small><small class="marks">'+(set.length?esc(set.sort(byPlan).map(a=>a.name).join(', ')):'Nog niets gepland'+(acts.length?' · '+plural(acts.length,'idee','ideeën'):''))+'</small></span>'+(s?'<i class="led '+(s.booked?'good':'')+'" title="'+(s.booked?'Verblijf geboekt':'Verblijf nog te boeken')+'"></i>':'')+ico('right')+'</a>'
   }).join('')+'</div>'
 },
 dag(){
  const n=+arg,d=trip.days[n-1];if(!d)return back('dagen','Dagen')+empty('Deze dag bestaat niet.');
  const acts=activitiesOn(n).sort(byPlan),idea=guide.dagen.find(g=>+g.dag===n),s=stays().find(x=>x.first<=n&&x.last>=n);
  const row=a=>'<div class="act"><div class="acthead"><i class="dot">'+ico(kindIcon[a.type])+'</i><span><strong>'+esc(a.name)+'</strong><small>'+esc([a.time,kindName[a.type],a.note].filter(Boolean).join(' · '))+'</small></span>'+button('edit',ico('edit'),{id:a.id,n},'circle')+'</div>'+seg('level',levels.map((t,i)=>[i,t]),a.level,{id:a.id,n},'Status van '+a.name)+(a.link?extLink(a.link,'Open link'):'')+'</div>';
  const planned=acts.filter(a=>a.level<2),ideas=acts.filter(a=>a.level===2),more=openIdeas().filter(g=>+g.dag===n).length,open=waiting().filter(x=>x.n===n).length;
  return '<div class="daynav">'+back('dagen','Alle dagen')+'<div><a class="circle'+(n<2?' off':'')+'" href="#dag/'+Math.max(1,n-1)+'" aria-label="Vorige dag">'+ico('left')+'</a><a class="circle'+(n>=trip.days.length?' off':'')+'" href="#dag/'+Math.min(trip.days.length,n+1)+'" aria-label="Volgende dag">'+ico('right')+'</a></div></div>'+
   head(esc(titleOf(d)),esc(['Dag '+n,dateOf(n,{weekday:'long',day:'numeric',month:'long'})].filter(Boolean).join(' · ')),'<a class="btn" href="'+mapUrl(n)+'">'+ico('map')+'Op de kaart</a>')+
   (idea?'<p class="tip">'+ico('star')+esc(idea.voorstel)+'</p>':'')+
   '<div class="cols"><div>'+card('<div class="cardhead"><h2>Wat gaan we doen?</h2>'+button('new',ico('plus')+'Activiteit',{n})+'</div>'+(planned.length?planned.map(row).join(''):empty('Nog niets gepland.'))+
    (ideas.length?'<details'+(planned.length?'':' open')+'><summary>'+plural(ideas.length,'idee','ideeën')+' voor deze dag</summary>'+ideas.map(row).join('')+'</details>':'')+(more||open?'<div class="row2">'+(open?'<a class="btn" href="#kiezen/'+n+'">'+ico('star')+'Snel kiezen</a>':'')+(more?button('dayideas','Nog '+plural(more,'idee','ideeën')+' in de gids',{n},'btn quiet'):'')+'</div>':''))+'</div><div>'+
   card('<h2>Overnachting</h2>'+(s?'<div class="items">'+line(s.type==='bed'?'bed':'camp',esc(s.name),esc(period(s)),'href="#verblijf/'+esc(s.key)+'"',pillOf(s))+'</div>':'<p>Geen overnachting op deze dag.</p>'))+
   card('<h2>Notitie</h2>'+(plan()?auto('Zichtbaar voor alle reisgenoten met toegang','planning','notes.'+n,plan().notes?.[n],{max:3000,rows:5}):'<p>Vul eerst de startdatum in. Daarna kun je notities en tijden bewaren.</p><a class="btn quiet" href="#instellingen">Naar instellingen</a>'))+
   card('<h2>Naam van de dag</h2>'+auto('Laat leeg voor de standaardnaam','dagen/'+n,'titel',S.dagen[n]?.titel,{max:80,extra:'placeholder="'+esc(d.title)+'"'}))+'</div></div>'
 },
 verblijven(){
  const all=stays(),todo=all.filter(s=>!s.booked).length,list=filters.verblijf==='open'?all.filter(s=>!s.booked):filters.verblijf==='klaar'?all.filter(s=>s.booked):all;
  return head('Verblijven',all.length?todo?'Nog '+todo+' te boeken':'Alles is geboekt':'',west?'':button('newstay',ico('plus')+'Overnachting'))+
   (all.length?seg('stayfilter',[['open','Te boeken '+todo],['klaar','Geboekt '+(all.length-todo)],['alles','Alles']],filters.verblijf,{},'Filter'):'')+
   (list.length?'<div class="stays">'+list.map(s=>'<a class="staycard" href="#verblijf/'+esc(s.key)+'"><div><small>'+esc(period(s))+' · '+plural(s.nights,'nacht','nachten')+'</small>'+pillOf(s)+'</div><strong>'+esc(s.name)+'</strong><p>'+esc(s.booked?[s.row.site&&'Plek '+s.row.site,s.row.checkIn&&'Inchecken '+s.row.checkIn].filter(Boolean).join(' · ')||'Vul de details van de boeking aan':openText(s))+'</p>'+(s.row.fee?'<b>'+cash(amount(s.row.fee))+'</b>':'')+'</a>').join('')+'</div>':
   empty(all.length?filters.verblijf==='open'?'Alles is geboekt.':'Nog niets geboekt.':'Voeg de plekken toe waar je slaapt. De dagen en de route volgen vanzelf.',all.length?'':button('newstay',ico('plus')+'Eerste overnachting')))
 },
 verblijf(){
  const s=stays().find(x=>x.key===arg);if(!s)return back('verblijven','Verblijven')+empty('Dit verblijf bestaat niet meer.');
  const path='verblijven/'+s.key,f=(label,k,opt={})=>auto(label,path,k,s.row[k],{id:s.id,...opt}),known=west&&!s.replaced,info=known&&config?.gids.campinfo[s.id],contact=known&&config?.gids.contacts[s.first],own=S.plekken[s.id];
  const spots=optionsOf(s),spot=o=>'<div class="spot'+(o.keus?' chosen':'')+'"><div class="acthead">'+button('rank',o.keus?o.keus:ico('star'),{id:o.id,stay:s.id},'rank')+'<span><strong>'+esc(o.naam)+'</strong>'+(o.plus?'<small class="plus">'+esc(o.plus)+'</small>':'')+(o.let?'<small>'+esc(o.let)+'</small>':'')+'</span>'+(o.own?button('optionform',ico('edit'),{id:o.id,stay:s.id},'circle'):'')+'</div>'+(o.link?extLink(o.link,'Open link'):'')+'</div>';
  return back('verblijven','Verblijven')+head(esc(s.name),esc(period(s)+' · '+plural(s.nights,'nacht','nachten')),'<a class="btn" href="'+mapUrl(s.first)+'">'+ico('map')+'Op de kaart</a>')+
   seg('staystatus',[['Open','Te boeken'],['Aangevraagd','Aangevraagd'],['Geboekt','Geboekt']],s.booked?'Geboekt':s.status==='Aangevraagd'?'Aangevraagd':'Open',{key:s.key,id:s.id},'Status van dit verblijf')+
   (s.booked?'':'<p class="tip">'+ico('bell')+esc(openText(s))+'</p>')+
   '<div class="cols"><div>'+card('<h2>Boeking</h2><div class="grid">'+f('Totaalprijs in '+currency(),'fee',{check:'money',max:10})+f('Betaalstatus','paid',{max:60})+f('Boekingsnummer','ref',{max:60})+f('Plaatsnummer','site',{max:40})+f('Inchecken','checkIn',{type:'time',check:'time'})+f('Uitchecken','checkOut',{type:'time',check:'time'})+f('Reserveren vanaf','opent',{type:'date',check:'date'})+f('Annuleren tot en met','deadline',{type:'date',check:'date'})+'</div>'+f('Voorwaarden','cancel',{rows:3,max:2000})+f('Notitie','info',{rows:3,max:2000})+'<p class="fine">Alles wordt direct bewaard. Zet hier geen namen, adressen of creditcardgegevens.</p>')+'</div><div>'+
   (own?card('<h2>Verblijf</h2><div class="stepper"><span>Nachten</span>'+button('nights',ico('minus'),{id:s.id,val:-1},'circle')+'<b>'+own.nachten+'</b>'+button('nights',ico('plus'),{id:s.id,val:1},'circle')+'</div><div class="stepper"><span>Volgorde</span>'+button('order',ico('up'),{id:s.id,val:-1},'circle')+button('order',ico('down'),{id:s.id,val:1},'circle')+'</div><p class="fine">Activiteiten en notities schuiven mee.</p><div class="row2">'+button('stayform','Naam of plaats wijzigen',{id:s.id},'btn quiet')+button('dropstay','Verwijderen',{id:s.id},'btn quiet warn')+'</div>'):'')+
   (s.advice||info||contact||west?card('<h2>Goed om te weten</h2>'+(s.advice?'<p>'+esc(s.advice.controle)+'.</p>'+(s.advice.alternatieven?'<p><b>Alternatieven:</b> '+esc(s.advice.alternatieven)+'</p>':''):'')+(info?'<dl>'+info.facts.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'')+'<div class="row2">'+(info?extLink(info.url,'Officiële pagina'):'')+mapsLink(s.query)+(contact?.[0]?'<a class="btn quiet" href="tel:'+contact[0].replaceAll(' ','')+'">'+esc(contact[0])+'</a>':'')+(contact?.[1]?'<a class="btn quiet" href="mailto:'+esc(contact[1])+'">E-mail</a>':'')+'</div>'+(west?'<div class="row2">'+button('swapform',s.replaced||s.type==='bed'?'Andere plek kiezen':'Andere camping kiezen',{key:s.key},'btn quiet')+(S.punten['stay-'+s.id]?button('unswap','Terug naar de vaste route',{id:s.id},'btn quiet'):'')+'</div>':'')):card('<h2>Goed om te weten</h2><div class="row2">'+mapsLink(s.query)+(s.loc.url?extLink(s.loc.url,'Website'):'')+'</div>'))+
   card('<div class="cardhead"><h2>Plekken vergelijken</h2>'+button('optionform',ico('plus')+'Plek',{stay:s.id},'btn quiet')+'</div>'+(spots.length?'<p class="fine">Tik op de ster voor je eerste, tweede en derde keus.</p>'+spots.map(spot).join(''):'<p>Zet hier plaatsnummers of campings naast elkaar en kies jullie top drie.</p>'))+'</div></div>'
 },
 // Eén idee tegelijk beoordelen. Ja zet het als concept op de kaart, Misschien bewaart het voor later en Nee legt het weg.
 kiezen(){
  pick.day=trip.days[+arg-1]?+arg:0;
  const all=undecided().filter(x=>!pick.day||x.n===pick.day),pile=k=>all.filter(x=>k==='later'?x.later:!x.later&&rankOf(x.g)===+k),count=Object.fromEntries(rounds.map(([k])=>[k,pile(k).length]));
  if(!count[pick.round]&&!pick.last)pick.round=rounds.find(([k])=>count[k])?.[0]||'0';
  const list=pile(pick.round).sort((a,b)=>(b.key===pick.back)-(a.key===pick.back)||a.n-b.n||traits.wow[1](b.g)-traits.wow[1](a.g)),x=list[0],g=x?.g,next=rounds.find(([k])=>count[k]),skip=all.filter(x=>rankOf(x.g)===3&&!x.later&&!x.a);
  if(pick.key!==x?.key){pick.key=x?.key;pick.at=Date.now()}
  const planned=x?activitiesOn(x.n).filter(a=>a.level<2):[],area=g?.zoek?.split(', ').at(-1)||guide.dagen.find(d=>d.dag===g?.dag)?.gebied||'',place=x?.a?locs[x.a.id].query||x.a.name:g?shortName(g)+(area?', '+area:''):'';
  return '<div class="daynav">'+back('ideeen','Activiteiten')+'<select id="pickDay" aria-label="Dag"><option value="">Alle dagen</option>'+trip.days.map(d=>'<option value="'+d.day+'"'+(pick.day===d.day?' selected':'')+'>Dag '+d.day+' · '+esc(titleOf(d))+'</option>').join('')+'</select></div>'+
   seg('pickround',rounds.map(([k,t])=>[k,t+'<small>'+count[k]+'</small>']),pick.round,{},'Ronde')+
   (g?card('<a class="over" href="#dag/'+x.n+'">Dag '+x.n+' · '+esc(titleOf(trip.days[x.n-1]))+'</a><h1>'+esc(g.titel)+'</h1><span class="tags">'+tagsOf(g)+'</span><p class="what">'+esc([guideType(g),factsOf(g)].filter(Boolean).join(' · '))+'</p>'+(g.waarom?'<p>'+esc(g.waarom)+'</p>':'')+(g.aandachtspunt?'<p class="fine"><b>Let op:</b> '+esc(g.aandachtspunt)+'</p>':'')+'<p class="fine"><b>Al gepland:</b> '+(planned.length?esc(planned.map(a=>a.name).join(', ')):'nog niets')+'</p>'+(x.a?'<p class="fine">Deze stop hoort bij de route en staat nog op Idee. Met Nee gaat hij eruit. Terugzetten kan bij Instellingen.</p>':'')+extLink('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place),'Foto’s en kaart'),'pick')+
    '<div class="pickbar">'+[['nee','close','Nee'],['misschien','rest','Misschien'],['ja','check','Ja']].map(([v,i,t])=>button('judge',ico(i)+t,{id:x.key,val:v},'btn '+(v==='ja'?'main':'quiet'))).join('')+'</div><p class="fine keys">Sneltoetsen: N voor nee, M voor misschien, J voor ja en Z voor terug.</p>':
    card('<h2>'+(next?'Deze ronde is klaar':'Alles is beoordeeld')+'</h2><p>'+(next?'Ga door met '+next[1]+'. Er '+(count[next[0]]===1?'wacht':'wachten')+' nog '+plural(count[next[0]],'idee','ideeën')+'.':'Kijk bij Dagen hoe je planning eruitziet.')+'</p>'+(next?button('pickround','Verder met '+next[1],{val:next[0]},'btn main'):'<a class="btn main" href="#dagen">Naar de dagen</a>')))+
   (pick.last?'<div class="found"><span role="status">'+esc(pick.last.name)+': '+pick.last.v+'</span>'+button('pickback','Ongedaan maken',{},'btn quiet')+'</div>':'')+
   (skip.length?card('<h2>Afgeraden</h2><p>'+plural(skip.length,'idee past','ideeën passen')+' niet goed: dicht, te zwaar of dubbel. Je hoeft ze niet langs te lopen.</p><div class="row2">'+button('skipall','Leg alles weg',{},'btn')+button('skiplist','Bekijk de lijst',{},'btn quiet')+'</div>'):'')
 },
 ideeen(){
  const own=trip.days.flatMap(d=>activitiesOn(d.day)),q=filters.zoek.toLowerCase(),free=guide.activiteiten.filter(g=>!isUsed(g)),ideas=free.filter(g=>!isAside(g)),aside=free.filter(isAside);
  if(filters.ideeen==='weg'&&!aside.length)filters.ideeen='alles';const away=filters.ideeen==='weg';
  let rows=(away?[]:own).map(a=>{const g=guideOf(a),fixed=!a.id.startsWith('eigen-');return {n:a.n,name:a.name,type:kindName[a.type],text:a.note,why:fixed?g?.waarom:'',note:fixed?g?.aandachtspunt:'',level:a.level,a,g}}).concat((away?aside:ideas).map(g=>({n:+g.dag,name:g.titel,type:guideType(g),text:factsOf(g),why:g.waarom,note:g.aandachtspunt,level:3,g})));
  const typesNow=[...new Set(rows.map(r=>r.type))].sort();
  if(filters.ideeen==='gepland')rows=rows.filter(r=>r.level<2);if(filters.ideeen==='idee')rows=rows.filter(r=>r.level>=2);
  if(filters.soort)rows=rows.filter(r=>r.type===filters.soort);else if(!q)rows=rows.filter(r=>r.type!=='Praktisch');
  if(filters.dag)rows=rows.filter(r=>r.n===+filters.dag);if(q)rows=rows.filter(r=>[r.name,r.type,r.text,r.why,r.note,r.g?.kenmerk].join(' ').toLowerCase().includes(q));
  if(filters.advies)rows=rows.filter(r=>r.g?.advies===filters.advies);
  for(const k of filters.ken)rows=rows.filter(r=>traits[k][1](r.g));
  rows.sort((a,b)=>a.n-b.n||a.level-b.level||rankOf(a.g)-rankOf(b.g)||traits.wow[1](b.g)-traits.wow[1](a.g));
  const left=waiting(),narrowed=filters.ken.length||filters.advies||filters.soort||filters.dag||q;
  let last=0;const shown=rows.slice(0,filters.meer||60);
  return head('Activiteiten',plural(own.filter(a=>a.level<2).length,'gepland','gepland')+(ideas.length?' · '+ideas.length+' ideeën in de gids':''),button('new',ico('plus')+'Activiteit',{n:filters.dag||1}))+
   (left.length?card('<div class="items">'+line('star','Snel kiezen','Eén idee tegelijk: ja, misschien of nee. Begin met '+(left.some(x=>!rankOf(x.g))?'de must do’s':'de aanraders')+'.','href="#kiezen"')+'</div>'):'')+
   '<div class="tools"><label class="searchbox">'+ico('search')+'<input id="q" type="search" placeholder="Zoek op naam of soort" aria-label="Zoek activiteiten" value="'+esc(filters.zoek)+'"></label><select data-filter="dag" aria-label="Dag"><option value="">Alle dagen</option>'+trip.days.map(d=>'<option value="'+d.day+'"'+(+filters.dag===d.day?' selected':'')+'>Dag '+d.day+' · '+esc(titleOf(d))+'</option>').join('')+'</select>'+(guide.activiteiten.length?'<select data-filter="advies" aria-label="Advies"><option value="">Elk advies</option>'+advices.map(t=>'<option'+(filters.advies===t?' selected':'')+'>'+t+'</option>').join('')+'</select>':'')+'<select data-filter="soort" aria-label="Soort"><option value="">Alle soorten</option>'+typesNow.map(t=>'<option'+(filters.soort===t?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></div>'+
   seg('ideafilter',[['alles','Alles'],['gepland','Gepland'],['idee','Ideeën'],...(aside.length?[['weg','Weggelegd']]:[])],filters.ideeen,{},'Filter')+
   (guide.activiteiten.length?'<div class="chips" role="group" aria-label="Kenmerken">'+Object.entries(traits).map(([k,[name]])=>'<button data-do="trait" data-id="'+k+'" aria-pressed="'+filters.ken.includes(k)+'">'+name+'</button>').join('')+'</div>':'')+
   (narrowed?'<div class="found"><span role="status">'+plural(rows.length,'gevonden','gevonden')+'</span>'+button('clearfilters','Wis filters',{},'btn quiet')+'</div>':'')+
   (shown.length?shown.map(r=>{
    const top=r.n!==last?'<h2 class="daymark"><a href="#dag/'+r.n+'">Dag '+r.n+' · '+esc(titleOf(trip.days[r.n-1]||{title:''}))+'</a></h2>':'';last=r.n;
    return top+'<div class="act"><div class="acthead"><i class="dot">'+ico(r.a?kindIcon[r.a.type]:guideIcon(r.g))+'</i><span><strong>'+esc(r.name)+'</strong><small>'+esc([r.type,r.text].filter(Boolean).join(' · '))+'</small>'+(tagsOf(r.g)?'<span class="tags">'+tagsOf(r.g)+'</span>':'')+(r.why?'<small class="why">'+esc(r.why)+'</small>':'')+(r.note?'<small>'+(r.why?'<b>Let op:</b> ':'')+esc(r.note)+'</small>':'')+'</span>'+(r.a?button('edit',ico('edit'),{id:r.a.id,n:r.n},'circle'):'')+'</div>'+(r.a?seg('level',levels.map((t,i)=>[i,t]),r.level,{id:r.a.id,n:r.n},'Status van '+r.name):practical(r.g)?button('guidetask','Maak er een taak van',{id:r.g.bron},'btn quiet'):away?button('putback','Terugzetten',{id:r.g.bron},'btn quiet'):'<div class="row2">'+button('useidea',ico('plus')+'Zet in de planning',{id:r.g.bron},'btn quiet')+button('putaside','Niet voor ons',{id:r.g.bron},'btn quiet')+'</div>')+'</div>'
   }).join('')+(rows.length>shown.length?button('more','Toon meer ('+(rows.length-shown.length)+')',{},'btn quiet wide'):''):empty(rows.length||own.length||ideas.length?'Niets gevonden. Pas de filters aan.':'Voeg toe wat je wilt zien of doen.',button('new',ico('plus')+'Activiteit',{n:filters.dag||1})))
 },
 taken(){
  const rows=Object.entries(S.taken),open=rows.filter(([,t])=>!t.gereed),shown=filters.taak==='open'?open:rows,groups=[...new Set([...taskGroups(),...rows.map(([,t])=>t.groep).filter(Boolean)])];
  const by=([,a],[,b])=>(a.gereed?1:0)-(b.gereed?1:0)||(a.datum||'9999').localeCompare(b.datum||'9999')||a.tekst.localeCompare(b.tekst);
  const suggestions=guide.acties.filter(a=>!S.taken['advies-'+a.id]);
  const row=([id,t])=>'<div class="task'+(t.gereed?' done':'')+'"><button class="tick" data-do="check" data-id="'+esc(id)+'" aria-pressed="'+t.gereed+'" aria-label="'+esc((t.gereed?'Zet terug: ':'Klaar: ')+t.tekst)+'">'+ico('check')+'</button><button class="taskbody" data-do="taskform" data-id="'+esc(id)+'"><strong>'+esc(t.tekst)+'</strong><small>'+esc([t.datum?(t.gereed?'':'Uiterlijk ')+nl(t.datum):'',t.bedrag?cash(amount(t.bedrag)):'',t.info].filter(Boolean).join(' · '))+'</small></button></div>';
  const part=(name,list)=>list.length?card('<h2>'+esc(name)+'</h2>'+list.sort(by).map(row).join('')):'';
  return head('Taken',rows.length?open.length?'Nog '+open.length+' te doen':'Alles is klaar':'')+
   '<form class="quick" data-form="task"><input id="quickTask" maxlength="200" placeholder="Nieuwe taak…" aria-label="Nieuwe taak" autocomplete="off"><select id="quickGroup" aria-label="Lijst">'+groups.map(g=>'<option'+(filters.groep===g?' selected':'')+'>'+esc(g)+'</option>').join('')+'</select><button class="btn main" type="submit">'+ico('plus')+'<span>Voeg toe</span></button></form>'+
   (rows.length?seg('taskfilter',[['open','Te doen '+open.length],['alles','Alles '+rows.length]],filters.taak,{},'Filter'):'')+
   '<div class="masonry">'+groups.map((g,i)=>part(g,shown.filter(([,t])=>(t.groep||groups[0])===g))).join('')+'</div>'+
   (!shown.length?empty(rows.length?'Alles is klaar.':'Nog geen taken. Typ hierboven je eerste taak.'):'')+
   (suggestions.length?card('<h2>Voorstellen voor deze reis</h2><p>Tik op een voorstel om er een taak van te maken.</p><div class="items">'+suggestions.map(a=>line('plus',esc(a.onderwerp),esc('Dag '+a.dag+' · '+a.controle),'data-do="takeadvice" data-id="'+esc(a.id)+'"',' ')).join('')+'</div>'+button('alladvice','Neem alles over',{},'btn quiet')):'')
 },
 kosten(){
  const k=costs(),budget=amount(meta().budget),rows=Object.entries(S.kosten).sort(([,a],[,b])=>(b.datum||'').localeCompare(a.datum||'')||a.naam.localeCompare(b.naam)),max=Math.max(1,...k.parts.map(p=>p.value)),left=budget-k.total,sure=k.rate||currency()==='EUR';
  return head('Kosten','',button('costform',ico('plus')+'Kosten'))+
   card('<div class="total"><small>Totaal tot nu toe</small><b>'+esc(k.text)+'</b>'+(budget&&sure?'<i class="bar'+(left<0?' over':'')+'"><i style="width:'+Math.min(100,Math.round(100*k.total/budget))+'%"></i></i><small>'+(left<0?cash(Math.round(-left),'EUR')+' boven het budget van ':cash(Math.round(left),'EUR')+' over van ')+cash(budget,'EUR')+'</small>':'<a href="#instellingen">'+(currency()!=='EUR'&&!k.rate?'Vul de wisselkoers in om alles in euro’s te zien':'Stel een budget in')+'</a>')+'</div>')+
   (k.parts.length?card('<h2>Verdeling</h2>'+k.parts.map(p=>'<div class="share"><span>'+esc(p.name)+'</span><b>'+esc(p.text)+'</b><i class="bar"><i style="width:'+Math.round(100*p.value/max)+'%"></i></i></div>').join('')+(k.blank?'<p class="fine">Bij '+plural(k.blank,'verblijf','verblijven')+' ontbreekt de prijs nog.</p>':'')):'')+
   card('<h2>Losse kosten</h2>'+(rows.length?'<div class="items">'+rows.map(([id,c])=>line('euro',esc(c.naam),esc([c.soort,c.betaald?'Betaald':'Nog te betalen',c.datum?nl(c.datum):''].filter(Boolean).join(' · ')),'data-do="costform" data-id="'+esc(id)+'"','<b class="when">'+cash(amount(c.bedrag),c.valuta||currency())+'</b>')).join('')+'</div>':empty('Zet hier vluchten, huur, brandstof en andere uitgaven. De prijzen van verblijven en taken tellen vanzelf mee.')))
 },
 instellingen(){
  const m=meta(),removed=Object.entries(S.activiteiten).filter(([k,v])=>v.weg&&!/^eigen-|_gids-/.test(k)),trips=tripList(true);
  return head('Instellingen')+
  '<div class="cols"><div>'+card('<h2>Deze reis</h2>'+auto('Naam','reis','naam',tripName(),{max:60,extra:'data-need'})+'<label class="field"><span>Startdatum (dag 1)</span><input type="date" id="startDate" value="'+esc(start()||S.planning?.start||'')+'"></label><div class="grid">'+select('setCurrency','Valuta',currencies(currency()),currency(),'data-trip="valuta"')+auto('1 euro is hoeveel '+currency()+'?','reis','koers',m.koers,{check:'rate',extra:currency()==='EUR'?'disabled placeholder="Niet nodig"':'placeholder="Bijvoorbeeld 1,60"'})+auto('Budget in euro','reis','budget',m.budget,{check:'money'})+(west?'':select('setDrive','Vervoer',[['camper','Camper'],['auto','Auto']],m.vervoer||'camper','data-trip="vervoer"'))+'</div>'+
   auto('Kostensoorten, met komma’s ertussen','reis','soorten',costKinds().join(', '),{check:'list',max:400})+auto('Takenlijsten, met komma’s ertussen','reis','groepen',taskGroups().join(', '),{check:'list',max:400})+(west?'':button('placeform','Bestemming wijzigen'+(m.plaats?' · '+esc(m.plaats):''),{},'btn quiet')))+
   card('<h2>Reservekopie</h2><p>Bewaar af en toe een kopie van deze reis. Het bestand bevat je boekingen. Terugzetten vult aan en overschrijft, maar verwijdert niets.</p><div class="row2">'+button('backup',ico('download')+'Download kopie')+'<label class="btn quiet filebtn">Kopie terugzetten<input type="file" id="backupFile" accept=".json"></label></div>')+
   (west?card('<h2>Excel overzetten</h2><p>Zet datums, tijden, statussen, notities en boekingen over. Je ziet eerst wat er verandert. Daarna werk je alleen nog hier.</p><label class="btn quiet filebtn">Kies Excel-bestand<input type="file" id="excelFile" accept=".xlsx"></label>'):'')+'</div><div>'+
   card('<div class="cardhead"><h2>Reizen</h2>'+button('tripform',ico('plus')+'Nieuwe reis',{},'btn quiet')+'</div><div class="items">'+trips.map(tripLine).join('')+'</div>'+(west?'':button('archive',m.archief?'Zet terug in de lijst':'Verberg deze reis',{},'btn quiet')))+
   (removed.length?card('<h2>Verwijderde activiteiten</h2><div class="items">'+removed.map(([k])=>line('loop',esc(locs[k.slice(k.indexOf('_')+1)]?.name||k),'Dag '+k.split('_')[0]+' · Tik om terug te zetten','data-do="restore" data-id="'+esc(k)+'"',' ')).join('')+'</div>'):'')+
   card('<h2>Account</h2><p>Ingelogd als '+esc(db.email)+'.'+(db.unsaved?' Er wachten nog wijzigingen op verbinding.':'')+'</p><p class="fine">Iedereen in de ledenlijst ziet alle reizen. Nieuwe leden voeg je toe in Firebase, bij de verzameling leden.</p>'+button('logout','Uitloggen op dit apparaat',{},'btn quiet'))+'</div></div>'
 }
};
const practical=g=>['Rit','Ferry','Rust'].includes(g.type);
const guideType=g=>practical(g)?'Praktisch':({Hike:'Wandeling',Overig:'Bezoek',Excursie:'Boottocht en excursie',Wildlife:'Wildlife'})[g.type]||g.type;
const guideIcon=g=>practical(g)?'task':g.type==='Hike'?'walk':g.type==='Strand'||g.type==='Waterval'?'water':g.type==='Wildlife'||g.type==='Excursie'?'boat':'activity';
const currencies=now=>[...new Set(['EUR','CAD','USD','GBP','CHF','DKK','NOK','SEK','ISK','PLN','CZK','AUD','NZD','JPY','ZAR','MAD','THB','IDR',now])].map(v=>[v,v]);
function tripList(all=false){
 const rows={[WEST]:{naam:'West-Canada 2027'},...S.reizen};
 return Object.entries(rows).filter(([k,v])=>all||!v.archief||k===code).sort(([a,x],[b,y])=>(x.archief?1:0)-(y.archief?1:0)||x.naam.localeCompare(y.naam))
}
const tripLine=([k,v])=>line(k===code?'check':'map',esc(v.naam),k===code?'Deze reis':v.archief?'Verborgen':esc(v.plaats||'Openen'),'href="voorbereiden.html'+(k===WEST?'':'?reis='+k)+'"');
function optionsOf(s){
 const base=west&&!s.replaced?guide.kandidaten.filter(k=>k.stop===s.id).map(k=>({id:s.id+'_'+k.plek,naam:'Plek '+k.plek,plus:k.pluspunt,let:k.controle,keus:S.opties[s.id+'_'+k.plek]?.keus||0})):[];
 return base.concat(Object.entries(S.opties).filter(([id,o])=>id.startsWith('eigen-')&&o.verblijf===s.id).map(([id,o])=>({...o,id,keus:o.keus||0,own:true}))).sort((a,b)=>(a.keus||9)-(b.keus||9))
}

// Weergave. Een half ingevuld veld blijft staan terwijl er nieuwe gegevens binnenkomen.
const tabs=[['overzicht','home','Overzicht'],['dagen','calendar','Dagen'],['verblijven','camp','Slapen'],['ideeen','walk','Doen'],['taken','task','Taken']];
let postponed=false,queued=false,drawn='';
const typing=()=>{const a=document.activeElement;return a&&$('#view').contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.id!=='q'&&!(a.id==='quickTask'&&!a.value)};
function render(force=false){
 if(!force&&typing()){postponed=true;return}postponed=false;
 const st=db.state,parent={dag:'dagen',verblijf:'verblijven',kiezen:'ideeen',kosten:'overzicht',instellingen:'overzicht'}[screen]||screen,on=st==='aan'&&ready;
 const links=on?tabs.map(([k,i,t])=>'<a href="#'+k+'"'+(k===parent&&!['kosten','instellingen'].includes(screen)?' aria-current="page"':'')+'>'+ico(i)+'<span>'+t+'</span></a>').join(''):'';
 $('#top').innerHTML='<a class="brand" href="'+(on?'#overzicht':'index.html')+'" aria-label="Roadbook">'+brand+'</a>'+(on?button('trips','<span>'+esc(tripName())+'</span>'+ico('down'),{},'trippick'):'<span></span>')+'<div class="toplinks">'+links+(on?'<a href="#kosten"'+(screen==='kosten'?' aria-current="page"':'')+'>'+ico('euro')+'<span>Kosten</span></a>':'')+'</div><div class="topend">'+(on?'<a class="circle" href="#instellingen" aria-label="Instellingen">'+ico('gear')+'</a>':'')+'<a class="pill" href="'+mapUrl(on&&screen==='dag'?+arg:0)+'">'+ico('map')+'Kaart</a></div>';
 $('#bar').innerHTML=links;$('#bar').hidden=!on;document.body.classList.toggle('out',!on);
 document.title=(on?({dag:'Dag '+arg,verblijf:'Verblijf',ideeen:'Activiteiten',kiezen:'Snel kiezen'})[screen]||screen[0].toUpperCase()+screen.slice(1):'Voorbereiden')+' · '+(on?tripName():'Roadbook');
 const live=['q','quickTask'].includes(document.activeElement?.id)?document.activeElement.id:'',q=live?document.activeElement.selectionStart:null,openDetails=[...document.querySelectorAll('#view details')].map(d=>d.open);
 const html=on?(db.outdated?card('<h2>Nieuwe regels nodig</h2><p>Nog niet alles kan worden bewaard. Publiceer de nieuwste tekst van firestore.rules in Firebase bij Firestore, tabblad Rules. Ververs daarna deze pagina.</p>','warnbox'):'')+screens[screen]():gate(st);
 // Een bevestiging van de database verandert vaak niets. Dan blijft het scherm staan, zodat een tik niet verloren gaat.
 if(!force&&html===drawn&&$('#view').dataset.screen===screen+arg)return;
 $('#view').innerHTML=drawn=html;
 if($('#view').dataset.screen===screen+arg)document.querySelectorAll('#view details').forEach((d,i)=>{if(openDetails[i]!==undefined)d.open=openDetails[i]});
 $('#view').dataset.screen=screen+arg;
 if(live&&$('#'+live)){$('#'+live).focus({preventScroll:true});$('#'+live).setSelectionRange(q,q)}
}
const brand='<svg viewBox="0 0 48 48" fill="currentColor"><path d="M24 1 19 11 14 8l2.8 15-7-7-1 4L1 18l3 9-3 2 14 10-1 4 9-2-1 6h4l-1-6 10 2-1.6-4L47 29l-3-2 3-9-8 2-1-4-7 7L34 8l-5 3Z"/></svg><span>ROADBOOK</span>';
function gate(st){
 if(st==='aan'&&loaded.has('reizen')&&!west&&!S.reizen[code])return '<section class="gate"><h1>Reis niet gevonden</h1><p>Deze reis bestaat niet of is nog niet geladen.</p><a class="btn main" href="voorbereiden.html">Naar West-Canada</a></section>';
 if(['uit','laden','aan'].includes(st))return '<section class="gate"><p class="wait">Je planning wordt geladen…</p></section>';
 if(st==='geen')return '<section class="gate"><h1>Nog geen toegang</h1><p>'+esc(db.message)+' Voeg '+esc(db.email)+' in Firebase toe aan de verzameling leden.</p><div class="row2">'+button('retry','Opnieuw proberen',{},'btn main')+button('logout','Uitloggen',{},'btn quiet')+'</div></section>';
 if(st==='fout')return '<section class="gate"><h1>Geen verbinding</h1><p>'+esc(db.message)+'</p>'+button('retry','Opnieuw proberen',{},'btn main')+'</section>';
 return '<section class="gate"><span class="over">Voorbereiden</span><h1>Plan je reis samen</h1><p>Boekingen, dagen, activiteiten, taken en kosten op één plek. Log in om verder te gaan.</p>'+(db.message?'<p class="tip">'+esc(db.message)+'</p>':'')+button('login','Inloggen met Google',{},'btn main')+'<a class="btn quiet" href="index.html">Alleen de kaart bekijken</a></section>'
}
const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;ready=build()&&(west?loaded.has('verblijven')&&loaded.has('planning')&&loaded.has('keuzes'):loaded.has('plekken')&&loaded.has('planning'));render()})};
function databaseData(kind,rows){
 if(kind==='fout'){toast('De database heeft deze wijziging geweigerd. Controleer of de nieuwste toegangsregels zijn gepubliceerd.',true);schedule();return}
 if(kind==='leeg'){for(const k of Object.keys(S))S[k]=k==='planning'?null:{};loaded.clear();schedule();return}
 S[kind]=rows;loaded.add(kind);schedule()
}
const db=createDatabase(storageScope(code),{data:databaseData,state:()=>schedule()},{reis:code,plain:true,extra:['activiteiten','taken','opties','kosten','dagen',...(west?[]:['plekken'])]});
function readHash(){
 const [name,extra='']=decodeURIComponent(location.hash.slice(1)).split('/');
 screen=Object.hasOwn(screens,name)?name:'overzicht';arg=extra;filters.meer=0;if(screen!=='kiezen')Object.assign(pick,{back:'',last:null,undo:[]});if($('#dialog').open)$('#dialog').close();render(true);scrollTo(0,0)
}

// Vensters
function page(title,html){
 $('#modalTitle').textContent=title;$('#close').innerHTML=ico('close');$('#info').innerHTML=html;
 if(!$('#dialog').open)$('#dialog').showModal();$('#dialog').scrollTop=0
}
const close=()=>{if($('#dialog').open)$('#dialog').close()};
const form=(name,html,submit,extra='')=>'<form class="sheetform" data-form="'+name+'">'+html+'<p class="msg" role="status"></p><div class="row2"><button class="btn main" type="submit">'+submit+'</button>'+extra+'</div></form>';
const say=text=>{const m=$('#info .msg');if(m)m.textContent=text};
// Een plaats kiezen: zoeken op naam, een Google Maps-link of coördinaten.
let place=null,found=[];
// Alleen de vaste route blijft binnen West-Canada. Een nieuwe reis mag overal heen.
const inside=()=>west&&$('#dialog form')?.dataset.form!=='trip';
const placePick=(label,now,query='')=>'<div class="placepick"><label class="field"><span>'+label+'</span><input id="placeText" maxlength="600" autocomplete="off" value="'+esc(query)+'" placeholder="Naam, Google Maps-link of coördinaten"></label>'+button('findplace',ico('search')+'Zoek',{},'btn')+'<div class="items" id="placeFound"></div><p class="fine" id="placeInfo" role="status">'+esc(now||'')+'</p></div>';
function setPlace(p){
 if(!(inside()?inWest:validPoint)(p.pos)){$('#placeInfo').textContent=inside()?'Dit punt ligt buiten West-Canada.':'Dit is geen geldig kaartpunt.';return}
 place=p;$('#placeFound').innerHTML='';$('#placeInfo').textContent='Gekozen: '+(p.query||p.name||p.pos.map(v=>v.toFixed(4)).join(', '));
 const name=$('#dialog [data-name]');if(name&&p.name&&!name.value)name.value=p.name.slice(0,80)
}
async function findPlace(b){
 const text=$('#placeText').value.trim(),direct=readPlace(text),info=$('#placeInfo');
 if(direct){setPlace({pos:direct.pos,name:direct.name,query:direct.name});return}
 if(/^https?:/.test(text)){info.textContent='Deze korte link bevat geen plaats. Open hem en kopieer het volledige adres, of zoek op naam.';return}
 if(text.length<2){info.textContent='Typ een plaatsnaam.';return}
 b.disabled=true;info.textContent='Zoeken…';
 try{
  found=(await searchPlaces(text,inside(),$('#dialog form')?.dataset.form==='trip'?null:meta().pos)).filter(r=>validPoint(r.pos));if(!info.isConnected)return;
  info.textContent=found.length?'Kies de juiste plaats.':'Niets gevonden. Probeer een andere naam of plak een Google Maps-link.';
  $('#placeFound').innerHTML=found.map((r,i)=>line('pin',esc(r.name),esc(r.detail),'type="button" data-do="pickplace" data-id="'+i+'"')).join('')
 }catch{info.textContent='Zoeken lukt nu niet. Plak een Google Maps-link of coördinaten.'}
 finally{b.disabled=false}
}
const prep=createPrep({$,esc,ico,db,trip:prepTrip,locs,west,validPoint:west?inWest:validPoint,page,goDay:()=>{},getDay:()=>screen==='dag'?+arg:1,vault:plan,
 near:()=>meta().pos,shared:{get activities(){return S.activiteiten},get choices(){return S.keuzes},get planning(){return plan()}},
 saveTime:(key,v)=>savePlan('times',key,v),saveNote:(n,v)=>savePlan('notes',n,v),
 refresh:{find:(n,id)=>days[n-1].stops.concat(days[n-1].other).find(s=>s.id===id),level:item=>{for(const d of days){const a=activitiesOn(d.day).find(x=>x.id===item.id);if(a)return a.level}return 2},show(){},close(){close();toast('Bewaard')}}});

const acts={
 sheetgo:applyExcel,
 close,login:()=>db.login(),retry:()=>db.retry(),
 logout(){if(!db.unsaved||confirm('Er zijn wijzigingen die nog niet online staan. Die gaan verloren als je nu uitlogt.'))db.logout()},
 trips(){page('Kies een reis','<div class="items">'+tripList().map(tripLine).join('')+'</div>'+button('tripform',ico('plus')+'Nieuwe reis',{},'btn main'))},
 agenda(){filters.agenda=!filters.agenda;render()},
 stayfilter:b=>{filters.verblijf=b.dataset.val;render()},ideafilter:b=>{filters.ideeen=b.dataset.val;filters.meer=0;render()},taskfilter:b=>{filters.taak=b.dataset.val;render()},
 more(){filters.meer=(filters.meer||60)+60;render()},
 dayideas:b=>{Object.assign(filters,{dag:b.dataset.n,ideeen:'idee',soort:'',advies:'',zoek:'',ken:[],meer:0});go('ideeen')},
 trait(b){const k=b.dataset.id;filters.ken=filters.ken.includes(k)?filters.ken.filter(x=>x!==k):[...filters.ken,k];filters.meer=0;render()},
 clearfilters(){Object.assign(filters,{dag:'',soort:'',advies:'',zoek:'',ken:[],meer:0});render(true)},
 putaside(b){const g=guide.activiteiten.find(x=>x.bron===b.dataset.id);if(save('activiteiten/'+asideKey(g),{weg:true},true))toast('Weggelegd. Terugzetten kan bij het filter Weggelegd.')},
 putback(b){save('activiteiten/'+asideKey(guide.activiteiten.find(x=>x.bron===b.dataset.id)),null)},
 level:b=>save('keuzes/'+b.dataset.n+'_'+b.dataset.id,{status:+b.dataset.val}),
 edit:b=>prep.activityForm(b.dataset.id,+b.dataset.n),new:b=>prep.activityForm('',+b.dataset.n||1),
 useidea(b){const g=guide.activiteiten.find(x=>x.bron===b.dataset.id);prep.activityForm('',+g.dag,{...fromGuide(g),...(g.pos?{}:{vraag:shortName(g)})})},
 pickround(b){Object.assign(pick,{round:b.dataset.val,back:''});render(true);scrollTo(0,0)},
 judge(b){
  // Een dubbele tik mag niet ook het volgende idee beoordelen.
  if(Date.now()-pick.at<350)return;
  const x=undecided().find(x=>x.key===b.dataset.id),v=b.dataset.val;if(!x)return;
  const {g,a,key,later}=x,choice='keuzes/'+key,aside='activiteiten/'+(a?(a.moved||a.n)+'_'+a.id:key),quick='activiteiten/'+quickId(g),was={status:later?2:null};
  if(v==='misschien'&&later){toast('Dit idee staat al bij Misschien.');return}
  if(v==='ja'&&!a&&!g.pos){acts.useidea({dataset:{id:g.bron}});return}
  // Elke stap met daarachter hoe je hem ongedaan maakt. Een keuze mag volgens de regels leeg worden, maar niet verdwijnen.
  const step=v==='misschien'?[[choice,{status:2},was]]:v==='nee'?[[aside,{weg:true},a?{weg:null}:null],...(later&&!a?[[choice,{status:null},was]]:[])]:a?[[choice,{status:1},was]]:[[quick,{dag:+g.dag,...fromGuide(g)},null],...(later?[[choice,{status:null},was]]:[])];
  for(const [path,fields] of step)if(!save(path,fields,true))return;
  pick.undo.push({step,round:pick.round,key,name:a?.name||shortName(g),v});pick.last=pick.undo.at(-1);pick.back='';scrollTo(0,0)
 },
 pickback(){
  const u=pick.undo.pop();if(!u)return;
  for(const [path,,was] of u.step)save(path,was,true);
  Object.assign(pick,{round:u.round,back:u.key,last:pick.undo.at(-1)||null});render(true)
 },
 skipall(){
  const list=openIdeas().filter(g=>rankOf(g)===3&&!isLater(g)&&(!pick.day||+g.dag===pick.day));
  if(confirm(plural(list.length,'afgeraden idee','afgeraden ideeën')+' voor jullie beiden wegleggen? Terugzetten kan bij Activiteiten, onder Weggelegd.'))saveAll(list.map(g=>['activiteiten/'+asideKey(g),{weg:true}]),'Weggelegd')
 },
 skiplist(){Object.assign(filters,{dag:pick.day?String(pick.day):'',ideeen:'idee',soort:'',advies:'Overslaan',zoek:'',ken:[],meer:0});go('ideeen')},
 guidetask(b){const g=guide.activiteiten.find(x=>x.bron===b.dataset.id);save('taken/gids-'+g.bron.toLowerCase(),{tekst:g.titel.slice(0,200),gereed:false,groep:taskGroups()[0],info:'Dag '+g.dag+(g.aandachtspunt?' · '+g.aandachtspunt:'')})},
 restore:b=>save('activiteiten/'+b.dataset.id,{weg:null}),
 staystatus:b=>save('verblijven/'+b.dataset.key,{id:b.dataset.id,status:b.dataset.val}),
 rank(b){
  const s=stays().find(x=>x.id===b.dataset.stay),all=optionsOf(s),o=all.find(x=>x.id===b.dataset.id),chosen=all.filter(x=>x.keus&&x!==o).sort((a,c)=>a.keus-c.keus);
  if(!o.keus){if(chosen.length>2){toast('Je hebt al drie voorkeuren. Tik er eerst een weg.',true);return}chosen.push(o)}
  saveAll(all.flatMap(x=>{const keus=chosen.indexOf(x)+1;if(keus===x.keus)return [];const {id,own,keus:_,...rest}=x;return [['opties/'+id,own?{...rest,...(keus?{keus}:{})}:keus?{verblijf:s.id,keus}:null]]}))
 },
 optionform(b){
  const o=S.opties[b.dataset.id]||{};
  page(b.dataset.id?'Plek wijzigen':'Plek toevoegen',form('option','<input type="hidden" id="optStay" value="'+esc(b.dataset.stay)+'"><input type="hidden" id="optId" value="'+esc(b.dataset.id||'')+'">'+input('optName','Naam of plaatsnummer','maxlength="80" required',o.naam)+input('optPlus','Wat is er fijn aan?','maxlength="500"',o.plus)+input('optLet','Waar moet je op letten?','maxlength="500"',o.let)+input('optLink','Link (mag leeg)','type="url" maxlength="500"',o.link),'Bewaar',b.dataset.id?button('dropoption','Verwijder',{id:b.dataset.id},'btn quiet warn'):''))
 },
 dropoption:b=>{save('opties/'+b.dataset.id,null);close()},
 swapform(b){const s=stays().find(x=>x.key===b.dataset.key);place=null;page('Andere plek',form('swap','<input type="hidden" id="swapId" value="'+esc(s.id)+'"><p>De dagen blijven gelijk. De route loopt voortaan naar de nieuwe plek.</p>'+placePick(s.type==='bed'?'Zoek het hotel of adres':'Zoek de camping','',s.type==='bed'?'':'')+input('swapName','Naam','maxlength="80" data-name required'),'Kies deze plek'))},
 unswap:b=>save('punten/stay-'+b.dataset.id,null),
 newstay:()=>acts.stayform(null),
 stayform(b){
  const id=b?.dataset.id||'',p=S.plekken[id]||{};place=p.pos?{pos:p.pos,query:p.zoek||''}:null;
  page(id?'Overnachting wijzigen':'Overnachting toevoegen',form('stay','<input type="hidden" id="stayId" value="'+esc(id)+'">'+placePick('Waar slaap je? (mag later)',place?'De huidige plaats blijft bewaard.':'')+input('stayName','Naam','maxlength="80" data-name required',p.naam)+'<div class="grid">'+select('stayType','Soort',[['camp','Camping'],['bed','Hotel of huis']],p.type||'camp')+(id?'':input('stayNights','Aantal nachten','type="number" min="1" max="60" inputmode="numeric"','1'))+'</div>'+input('stayLink','Website (mag leeg)','type="url" maxlength="500"',p.link),id?'Bewaar':'Voeg toe'))
 },
 nights(b){const p=S.plekken[b.dataset.id],n=p.nachten+ +b.dataset.val;if(n<1||n>60)return;saveStays({...S.plekken,[b.dataset.id]:{...p,nachten:n}},plural(n,'nacht','nachten'))},
 order(b){
  const list=orderStays(S.plekken).map(([id])=>id),i=list.indexOf(b.dataset.id),j=i+ +b.dataset.val;if(j<0||j>=list.length)return;
  [list[i],list[j]]=[list[j],list[i]];saveStays(Object.fromEntries(list.map((id,k)=>[id,{...S.plekken[id],volgorde:k+1}])),'Volgorde gewijzigd')
 },
 async dropstay(b){
  if(!confirm('Deze overnachting en de boekingsgegevens verwijderen? Activiteiten en notities schuiven naar de dag ervoor.'))return;
  const {[b.dataset.id]:gone,...rest}=S.plekken;if(await saveStays(rest,'Verwijderd'))go('verblijven')
 },
 check:b=>save('taken/'+b.dataset.id,{gereed:!S.taken[b.dataset.id].gereed},true),
 taskform(b){
  const id=b.dataset.id||'',t=S.taken[id]||{};
  page(id?'Taak wijzigen':'Taak toevoegen',form('taskedit','<input type="hidden" id="taskId" value="'+esc(id)+'">'+input('taskText','Taak','maxlength="200" required',t.tekst)+'<div class="grid">'+input('taskDate','Uiterlijk (mag leeg)','type="date"',t.datum)+input('taskFee','Kosten in '+currency()+' (mag leeg)','inputmode="decimal" maxlength="10"',t.bedrag)+'</div>'+select('taskGroup','Lijst',[...new Set([...taskGroups(),t.groep].filter(Boolean))].map(g=>[g,g]),t.groep||taskGroups()[0])+'<label class="field"><span>Notitie (mag leeg)</span><textarea id="taskInfo" rows="3" maxlength="1000">'+esc(t.info||'')+'</textarea></label>','Bewaar',id?button('droptask','Verwijder',{id},'btn quiet warn'):''))
 },
 droptask:b=>{save('taken/'+b.dataset.id,null);close()},
 takeadvice:b=>{const a=guide.acties.find(x=>x.id===b.dataset.id);save('taken/advies-'+a.id,adviceTask(a))},
 alladvice:()=>saveAll(guide.acties.filter(a=>!S.taken['advies-'+a.id]).map(a=>['taken/advies-'+a.id,adviceTask(a)]),'Overgenomen'),
 costform(b){
  const id=b.dataset.id||'',c=S.kosten[id]||{};
  page(id?'Kosten wijzigen':'Kosten toevoegen',form('cost','<input type="hidden" id="costId" value="'+esc(id)+'">'+input('costName','Waarvoor?','maxlength="120" required',c.naam)+'<div class="grid">'+input('costFee','Bedrag','inputmode="decimal" maxlength="10" required',c.bedrag)+select('costUnit','Valuta',[...new Set(['EUR',currency()])].map(v=>[v,v]),c.valuta||'EUR')+select('costKind','Soort',[...new Set([...costKinds(),c.soort].filter(Boolean))].map(v=>[v,v]),c.soort||costKinds()[0])+input('costDate','Datum (mag leeg)','type="date"',c.datum)+'</div><label class="checkline"><input type="checkbox" id="costPaid"'+(c.betaald?' checked':'')+'> Al betaald</label>','Bewaar',id?button('dropcost','Verwijder',{id},'btn quiet warn'):''))
 },
 dropcost:b=>{save('kosten/'+b.dataset.id,null);close()},
 findplace:findPlace,pickplace:b=>setPlace(found[+b.dataset.id]),
 placeform(){place=null;page('Bestemming',form('place','<p>De kaart begint hier zolang er nog geen overnachtingen zijn. De plaatszoeker geeft voorrang aan dit gebied.</p>'+placePick('Zoek een land, streek of plaats','Nu: '+(meta().plaats||'niet ingevuld')),'Bewaar'))},
 tripform(){
  place=null;const from=tripList(true);
  page('Nieuwe reis',form('trip',input('tripName','Naam van de reis','maxlength="60" required placeholder="Bijvoorbeeld: Noorwegen"')+placePick('Waar ga je heen?','')+'<div class="grid">'+input('tripStart','Startdatum','type="date" required')+select('tripUnit','Valuta',currencies('EUR'),'EUR')+select('tripDrive','Vervoer',[['camper','Camper'],['auto','Auto']],'camper')+select('tripCopy','Taken overnemen van',[['','Niet overnemen'],...from.map(([k,v])=>[k,v.naam])],'')+'</div><p class="fine">Alles is later te wijzigen. Een schatting van de startdatum is genoeg.</p>','Maak reis'))
 },
 archive(){saveTrip({archief:meta().archief?null:true})},
 backup(){
  const {reizen,...data}=db.backup(),url=URL.createObjectURL(new Blob([JSON.stringify({schema:'reisplanner/2',reis:code,instellingen:meta(),data},null,1)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='reservekopie-'+code+'-'+todayIso()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
};
const adviceTask=a=>({tekst:a.onderwerp,gereed:false,groep:taskGroups()[0],info:'Dag '+a.dag+' · '+a.controle});
const val=id=>$('#'+id)?.value.trim()||'';
const dropEmpty=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==''&&v!==null&&v!==undefined));
const submits={
 task(){const tekst=val('quickTask');if(!tekst)return;filters.groep=val('quickGroup');if(save('taken/'+newId('t-'),{tekst,gereed:false,groep:filters.groep},true)){$('#quickTask').value='';$('#quickTask').focus();render(true)}},
 async taskedit(){
  const bedrag=cleanMoney(val('taskFee'));if(bedrag&&!stayRules.fee(bedrag)){say(wrongText.money);return}
  const id=val('taskId');if(await saveAll([['taken/'+(id||newId('t-')),dropEmpty({tekst:val('taskText'),gereed:!!S.taken[id]?.gereed,datum:val('taskDate'),bedrag,groep:val('taskGroup'),info:val('taskInfo')})]]))close()
 },
 async cost(){
  const bedrag=cleanMoney(val('costFee'));if(!stayRules.fee(bedrag)){say(wrongText.money);return}
  if(await saveAll([['kosten/'+(val('costId')||newId('k-')),dropEmpty({naam:val('costName'),bedrag,valuta:val('costUnit'),soort:val('costKind'),datum:val('costDate'),betaald:$('#costPaid').checked})]]))close()
 },
 async option(){
  const link=val('optLink'),id=val('optId');if(link&&!checks.link(link)){say(wrongText.link);return}
  if(await saveAll([['opties/'+(id||newId()),dropEmpty({verblijf:val('optStay'),naam:val('optName'),plus:val('optPlus'),let:val('optLet'),link,keus:S.opties[id]?.keus})]]))close()
 },
 async swap(){if(!place){say('Zoek eerst de plaats.');return}if(await saveAll([['punten/stay-'+val('swapId'),dropEmpty({name:val('swapName'),pos:place.pos,zoek:place.query})]]))close()},
 async stay(){
  const id=val('stayId'),old=S.plekken[id],link=val('stayLink');if(link&&!checks.link(link)){say(wrongText.link);return}
  const n=old?old.nachten:Math.round(+val('stayNights'));if(!(n>=1&&n<=60)){say('Vul 1 tot 60 nachten in.');return}
  const row=dropEmpty({naam:val('stayName'),type:val('stayType'),nachten:n,volgorde:old?old.volgorde:Math.max(0,...Object.values(S.plekken).map(p=>p.volgorde))+1,pos:place?.pos,zoek:place?.query,link,notitie:old?.notitie});
  if(await saveStays({...S.plekken,[id||newId('plek-')]:row}))close()
 },
 async place(){if(!place){say('Kies eerst een plaats.');return}if(await saveTrip({plaats:(place.query||place.name||'').slice(0,200)||null,pos:place.pos}))close()},
 async trip(){
  const naam=val('tripName'),from=val('tripCopy');if(!place){say('Zoek en kies eerst een bestemming.');return}
  const slug=naam.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40).replace(/-$/,'')||'reis';let next=slug,i=2;while(next===WEST||S.reizen[next])next=slug+'-'+i++;
  const rows=[['/reizen/'+next,dropEmpty({naam,plaats:(place.query||place.name||'').slice(0,200),pos:place.pos,valuta:val('tripUnit'),vervoer:val('tripDrive')})],['/reizen/'+next+'/planning/reis',{start:val('tripStart'),version:1,times:{},statuses:{},notes:{}}]];
  if(from)try{for(const [id,t] of Object.entries(from===code?S.taken:await db.peek(from,'taken')))if(!/^(advies|gids)-/.test(id))rows.push(['/reizen/'+next+'/taken/'+id,dropEmpty({tekst:t.tekst,gereed:false,groep:t.groep})])}catch{say('De taken konden niet worden gelezen.');return}
  if(await saveAll(rows,'Reis gemaakt'))location.href='voorbereiden.html?reis='+next
 }
};
async function readBackup(file){
 try{
  const v=JSON.parse(await file.text()),old=v.schema==='canada-reservekopie/1'&&west;
  if(!old&&v.schema!=='reisplanner/2')throw Error('Dit is geen geldige reservekopie.');
  if(!old&&v.reis!==code)throw Error('Deze kopie hoort bij een andere reis. Open eerst die reis.');
  if(!confirm('De planning wordt voor iedereen overschreven met de waarden uit dit bestand. Doorgaan?'))return;
  await db.restore(v.data);if(v.instellingen?.naam)await db.write([['/reizen/'+code,v.instellingen]]);toast('De reservekopie is teruggezet')
 }catch(e){toast(e.code?'Terugzetten is niet gelukt.':e.message.startsWith('De')||e.message.startsWith('Dit')?e.message:'Dit is geen geldige reservekopie.',true)}
}
// Excel overzetten: eerst laten zien wat er verandert, daarna teruglezen of alles online staat.
const fieldNames={status:'Status',checkIn:'Inchecken',checkOut:'Uitchecken',fee:'Prijs',site:'Plaatsnummer',ref:'Boekingsnummer',paid:'Betaalstatus',deadline:'Annuleren tot en met',cancel:'Voorwaarden',info:'Notitie'};
let sheetData=null;
async function readExcel(file){
 sheetData=null;let v;
 try{v=await (await import('./excel.js')).readWorkbook(file,trip)}
 catch(e){page('Excel overzetten','<h3>Het bestand is niet gelezen</h3><p>'+esc(/^(De|Het|Kies|Geen|Te) /.test(e.message)?e.message:'Dit is geen leesbaar .xlsx-bestand in de verwachte indeling.')+'</p><p class="fine">Er is niets gewijzigd.</p>');return}
 const list=stays(),skipped=[],show=x=>/^\d{4}-\d\d-\d\d$/.test(x)?nl(x):x;
 if(v.version!==trip.revision){page('Excel overzetten','<h3>Het bestand hoort bij een andere route</h3><p>Kaartversie in Excel (Verblijven, cel N1): '+esc(v.version||'leeg')+'. Versie van de site: '+trip.revision+'.</p><p class="fine">Er is niets gewijzigd.</p>');return}
 if(!stayRules.deadline(v.start)){page('Excel overzetten','<h3>De startdatum is niet te lezen</h3><p>Zet in het tabblad Activiteiten in cel B2 een datum.</p><p class="fine">Er is niets gewijzigd.</p>');return}
 for(const [k,row] of Object.entries(v.stays)){
  const s=list.find(x=>x.first===+k&&x.id===row.id);
  if(!s||s.last+1!==row.end){skipped.push('Dag '+k+' · '+row.name+': '+(s?'loopt in Excel tot dag '+row.end+' en op de site tot dag '+(s.last+1):'dit verblijf staat niet op deze dag in de route'));delete v.stays[k]}
 }
 const {planning,stays:rows}=shareable(v);
 for(const [k,row] of Object.entries(v.stays))for(const f of Object.keys(fieldNames))if(row[f]&&rows[k][f]===undefined)skipped.push('Dag '+k+' · '+row.name+': '+fieldNames[f]+(['deadline','checkIn','checkOut','fee'].includes(f)?' "'+row[f]+'" is niet te lezen':' bevat mogelijk een naam of kaartnummer, of is te lang'));
 for(const [k,x] of Object.entries(v.times))if(x&&!planning.times[k])skipped.push('Tijd bij '+k.replace('_',', ')+': "'+x+'" is niet te lezen');
 for(const [k,x] of Object.entries(v.statuses))if(x&&!planning.statuses[k])skipped.push('Status van activiteit '+k+': "'+x+'" is onbekend');
 for(const k of Object.keys(v.notes))if(!planning.notes[k])skipped.push('Notitie bij dag '+k+': bevat mogelijk een naam of kaartnummer, of is te lang');
 const now=S.planning?.version===trip.revision?S.planning:{};
 // Wat alleen op de site staat, blijft staan.
 v.times={...now.times,...planning.times};v.notes={...now.notes,...planning.notes};v.statuses={...now.statuses,...planning.statuses};
 const lines=list.map(s=>{const row=rows[s.key];if(!row)return '';const diff=Object.entries(row).filter(([f,x])=>fieldNames[f]&&(s.row[f]||'')!==x);
  return '<details><summary>'+esc(s.name)+'&nbsp;<span class="state '+(isBooked(row.status)?'good':'')+'">'+esc(row.status||'Geen status')+'</span></summary>'+(diff.length?'<dl>'+diff.map(([f,x])=>'<div><dt>'+fieldNames[f]+'</dt><dd>'+(s.row[f]?'<s>'+esc(show(s.row[f]))+'</s> → ':'')+esc(show(x))+'</dd></div>').join('')+'</dl>':'<p>Al gelijk aan de site.</p>')+'</details>'}).join('');
 sheetData={v,rows};
 const booked=Object.values(rows).filter(r=>isBooked(r.status)).length,box=(title,items)=>items.length?'<div class="tip"><div><b>'+title+'</b><ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div></div>':'';
 page('Controleer de Excel','<p><b>'+booked+' van '+Object.keys(rows).length+' verblijven geboekt</b> · start '+nl(v.start)+' · '+Object.values(rows).filter(r=>r.deadline).length+' annuleerdatums · '+Object.keys(planning.times).length+' tijden · '+Object.keys(planning.statuses).length+' statussen · '+Object.keys(planning.notes).length+' notities</p>'+box('Wordt niet overgezet',skipped)+box('Kent de site niet',v.unread||[])+
  '<h3>Per verblijf</h3>'+lines+'<p class="fine">Excel gaat voor. Wat alleen op de site staat, blijft staan. Download bij twijfel eerst een reservekopie.</p><div class="row2">'+button('sheetgo','Zet over',{},'btn main')+button('backup','Download kopie',{},'btn quiet')+'</div>')
}
async function applyExcel(b){
 const {v,rows}=sheetData;b.disabled=true;b.textContent='Bezig…';
 try{
  if(!navigator.onLine)throw Error();
  await db.share(v);
  const [saved,plans]=await Promise.all([db.peek(code,'verblijven'),db.peek(code,'planning')]),want=shareable(v).planning,got=plans.reis||{},wrong=[];
  for(const [k,row] of Object.entries(rows))for(const [f,x] of Object.entries(row))if(saved[k]?.[f]!==x)wrong.push('Dag '+k+' · '+(fieldNames[f]||f));
  if(got.start!==want.start)wrong.push('Startdatum');for(const f of ['times','statuses','notes'])for(const [k,x] of Object.entries(want[f]))if(got[f]?.[k]!==x)wrong.push(({times:'Tijd ',statuses:'Status ',notes:'Notitie dag '})[f]+k);
  page('Excel overgezet',wrong.length?'<h3>Nog niet alles klopt</h3><p>Deze gegevens wijken af:</p><ul>'+wrong.slice(0,30).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<h3>Alles staat online</h3><p>De database is teruggelezen en is gelijk aan de overgezette gegevens: '+Object.values(rows).filter(r=>isBooked(r.status)).length+' van '+Object.keys(rows).length+' verblijven zijn geboekt.</p><p>Vanaf nu is de site de juiste bron. Wijzigingen in Excel komen niet vanzelf mee.</p>');sheetData=null
 }catch{b.disabled=false;b.textContent='Zet over';toast('Overzetten is niet gelukt. Controleer je verbinding en de toegangsregels.',true)}
}

document.addEventListener('click',e=>{const b=e.target.closest?.('[data-do]');if(b&&!b.disabled)acts[b.dataset.do]?.(b);if(e.target===$('#dialog'))close()});
document.addEventListener('submit',e=>{e.preventDefault();submits[e.target.dataset.form]?.()});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='placeText'){e.preventDefault();$('[data-do=findplace]').click()}
 if(screen==='kiezen'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('#dialog').open&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){const v={n:'nee',m:'misschien',j:'ja'}[e.key.toLowerCase()];$(v?'#view [data-do=judge][data-val='+v+']':e.key.toLowerCase()==='z'?'#view [data-do=pickback]':'#none')?.click()}});
document.addEventListener('input',e=>{if(e.target.id==='q'){filters.zoek=e.target.value;filters.meer=0;render()}});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.dataset.path)autosave(el);
 else if(el.dataset.trip)saveTrip({[el.dataset.trip]:el.value});
 else if(el.dataset.filter){filters[el.dataset.filter]=el.value;filters.meer=0;render(true)}
 else if(el.id==='pickDay')go('kiezen',el.value);
 else if(el.id==='startDate'){if(stayRules.deadline(el.value))save('planning/reis',{start:el.value,version:trip.revision,...(S.planning?{}:{times:{},statuses:{},notes:{}})})}
 else if(el.id==='backupFile'&&el.files[0])readBackup(el.files[0]);
 else if(el.id==='excelFile'&&el.files[0]){const file=el.files[0];el.value='';readExcel(file)}
});
document.addEventListener('focusout',()=>setTimeout(()=>{if(postponed)render()},120));
addEventListener('hashchange',readHash);
readHash();
const get=(url,type='json')=>fetch(url).then(r=>{if(!r.ok)throw Error(url);return r[type]()});
if(west){
 Promise.all([get('data/route.json'),get('data/kaart.json')]).then(([route,map])=>{source=route;config=map;schedule()}).catch(()=>toast('De route kon niet laden. Ververs de pagina.',true));
 for(const name of ['BOEKINGSPLAN','CAMPINGKEUZES','REISGIDS'])get('docs/reizen/west-canada/'+name+'.md','text').then(text=>{Object.assign(guide,readTables(text));schedule()}).catch(()=>{})
}
db.load();
