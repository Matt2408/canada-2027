// Voorbereiden op de site: eigen activiteiten, notities, taken, kosten en de reservekopie. Alles loopt via de gedeelde database.
import {personal,stayRules} from './database.js';
const types=[['walk','Wandeling'],['activity','Bezoek'],['boat','Boottocht']];
const money=v=>v.toLocaleString('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:2});
const amount=v=>v?Number(String(v).replace(',','.')):0;
const cleanMoney=v=>v.trim().replace('.',',').replace(/,(\d)$/,',$10');
const refused='Niet bewaard. Er staat mogelijk een naam, e-mailadres of kaartnummer in deze tekst.';
// Leest coördinaten of een volledige Google Maps-link.
export function readPlace(text){
 const found=text.match(/!3d(-?\d+[.]\d+)!4d(-?\d+[.]\d+)/)||text.match(/@(-?\d+[.]\d+),(-?\d+[.]\d+)/)||text.match(/^\s*(-?\d+[.]\d+)\s*[,;\s]\s*(-?\d+[.]\d+)\s*$/);
 if(!found)return null;
 const name=text.match(/\/place\/([^/@]+)/)?.[1];let title='';
 try{title=name?decodeURIComponent(name.replaceAll('+',' ')):''}catch{}
 return {pos:[+found[1],+found[2]],name:title}
}
// Voegt eigen activiteiten en aanpassingen toe aan de openbare dagen. De bron in route.json verandert niet.
export function mergeActivities(source,target,locs,rows){
 for(const id of Object.keys(locs))if(id.startsWith('eigen-'))delete locs[id];
 const moved=[];
 source.forEach((day,i)=>{
  const keep=list=>list.flatMap(s=>{
   const change=rows[day.day+'_'+s.id];if(!change)return [s];
   if(change.weg)return [];
   const item=change.notitie?{...s,note:change.notitie}:s;
   if(change.dag&&change.dag!==day.day&&source[change.dag-1]){
    const {foot,detour,offroad,from,with:near,...rest}=item;moved.push([change.dag,{...rest,extra:true,moved:day.day}]);return []
   }
   return [item]
  });
  target[i].stops=keep(day.stops);target[i].other=keep(day.other)
 });
 for(const [id,a] of Object.entries(rows)){
  if(!id.startsWith('eigen-')||!source[a.dag-1]||!a.naam||!types.some(t=>t[0]===a.type))continue;
  locs[id]={name:a.naam,type:a.type,pos:a.pos||null,query:a.zoek||'',url:a.link||'',note:a.notitie||'',...(a.minuten?{hours:a.minuten/60}:{})};
  moved.push([a.dag,{id,label:'Eigen activiteit',status:'Concept',extra:true,own:true}])
 }
 for(const [n,item] of moved){
  const day=target[n-1];if(!day.stops.concat(day.other).some(s=>s.id===item.id))day.stops=day.stops.concat(item)
 }
}
export function createPrep({$,esc,ico,db,trip,locs,shared,guide,page,stays,stayRow,booked,openStay,goDay,getDay,vault,saveTime,saveNote,validPoint,refresh}){
 const online=()=>db.state==='aan';
 const field=(id,label,value='',extra='')=>'<label>'+label+'<input id="'+id+'" value="'+esc(value)+'" autocomplete="off" '+extra+'></label>';
 const area=(id,label,value,max)=>'<label>'+label+'<textarea id="'+id+'" rows="4" maxlength="'+max+'">'+esc(value||'')+'</textarea></label>';
 const wrap=html=>'<section class="stayInfo stayEdit prep">'+html+'</section>';
 const say=text=>{const box=$('#prepMsg');if(box)box.textContent=text};
 const nl=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const now=()=>new Intl.DateTimeFormat('sv-SE').format(new Date());
 function needLogin(title){
  if(online()&&!db.outdated)return false;
  page(title,wrap(online()?'<h3>Nieuwe regels nodig</h3><p>Publiceer eerst de nieuwste tekst van firestore.rules in Firebase bij Firestore, tabblad Rules. Vernieuw daarna deze pagina.</p>':'<h3>Log eerst in</h3><p>Voorbereiden werkt met de gedeelde planning.</p><button class="projectlink" data-action="menu">Naar inloggen</button>'));
  return true
 }
 // Reserveringen
 function opening(s,row){
  if(row?.opent)return {date:row.opent,own:true};
  const known=guide.reserveren?.[s.id];if(!known)return null;
  if(known.opent)return {date:known.opent.map((v,i)=>String(v).padStart(i?2:4,'0')).join('-')};
  const start=shared.planning?.start;if(!start)return {text:known.vooraf+' maanden vóór aankomst'};
  const d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+s.first-1);
  const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-known.vooraf);
  d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
  return {date:d.toISOString().slice(0,10)}
 }
 function overview(){
  if(needLogin('Voorbereiden'))return;
  const list=stays().map(s=>{const row=stayRow(s.first,s.id);return {s,row,open:opening(s,row),done:booked(s,row)}});
  const todo=list.filter(a=>!a.done).sort((a,b)=>(a.open?.date||'9999').localeCompare(b.open?.date||'9999')||a.s.first-b.s.first);
  const tasks=Object.entries(shared.tasks).sort(([,a],[,b])=>(a.gereed?1:0)-(b.gereed?1:0)||(a.datum||'9999').localeCompare(b.datum||'9999')||a.tekst.localeCompare(b.tekst));
  const sum=rows=>rows.reduce((t,v)=>t+amount(v),0);
  const fixed=sum(list.filter(a=>a.done).map(a=>a.row?.fee)),open=sum(todo.map(a=>a.row?.fee)),other=sum(tasks.map(([,t])=>t.bedrag)),blank=list.filter(a=>!a.row?.fee).length;
  const when=a=>!a.open?'Openingsdatum onbekend':a.open.text?'Reserveren '+a.open.text:(a.open.date<=now()?'Reserveren kan sinds ':'Reserveren vanaf ')+nl(a.open.date)+(a.open.own?'':' · nog nakijken');
  const removed=Object.entries(shared.activities).filter(([k,v])=>v.weg&&!k.startsWith('eigen-'));
  const cell=(k,v)=>'<div class="fact5"><small>'+k+'</small><b>'+v+'</b></div>';
  page('Voorbereiden',wrap(
   '<div class="overline">Verblijven</div><h3>'+(todo.length?'Nog '+todo.length+' te boeken':'Alles is geboekt')+'</h3>'+(todo.length?'<p>Tik op een verblijf om de boeking bij te werken. Kijk een openingsdatum na op de officiële pagina.</p>':'')+
   '<div class="preplist">'+todo.map(a=>'<button data-prep="stay" data-id="'+esc(a.s.id)+'" data-day="'+a.s.first+'"><span><strong>'+esc(a.s.name)+'</strong><small>Dag '+a.s.first+' → '+(a.s.last+1)+' · '+esc(when(a))+'</small></span>'+ico('right')+'</button>').join('')+'</div>'+
   '<div class="overline fileHead">Taken</div><h3>Wat moet er nog gebeuren?</h3><div class="preplist">'+tasks.map(([id,t])=>'<div class="'+(t.gereed?'done':'')+'"><button data-prep="check" data-id="'+esc(id)+'" aria-pressed="'+!!t.gereed+'"><i class="tick" aria-hidden="true"></i><span><strong>'+esc(t.tekst)+'</strong><small>'+esc([t.gereed?'Klaar':'',t.datum?'Uiterlijk '+nl(t.datum):'',t.bedrag?'CAD '+t.bedrag:''].filter(Boolean).join(' · '))+'</small></span></button><button class="circle" data-prep="drop" data-id="'+esc(id)+'" aria-label="Taak verwijderen: '+esc(t.tekst)+'">'+ico('close')+'</button></div>').join('')+'</div>'+
   '<details><summary>Taak toevoegen</summary>'+field('taskText','Taak','','maxlength="200" placeholder="Bijvoorbeeld: veerboot reserveren"')+'<div class="editGrid5">'+field('taskDate','Uiterlijk (mag leeg)','','type="date"')+field('taskFee','Kosten in CAD (mag leeg)','','inputmode="decimal" maxlength="8"')+'</div><button class="trackbtn" data-prep="addtask">Voeg taak toe</button></details><p id="prepMsg" role="status"></p>'+
   '<div class="overline fileHead">Kosten</div><h3>CAD '+money(fixed+open+other)+'</h3><div class="stayGrid5">'+cell('Geboekt','CAD '+money(fixed))+cell('Nog te boeken','CAD '+money(open))+cell('Taken','CAD '+money(other))+cell('Verblijven zonder prijs',blank)+'</div><p>Telt de prijs van elk verblijf één keer. Vul daar het totaal voor alle nachten in.</p>'+
   (removed.length?'<div class="overline fileHead">Verwijderde activiteiten</div><div class="preplist">'+removed.map(([k])=>'<button data-prep="restore" data-id="'+esc(k)+'"><span><strong>'+esc(locs[k.slice(k.indexOf('_')+1)]?.name||k)+'</strong><small>Dag '+k.split('_')[0]+' · Tik om terug te zetten</small></span></button>').join('')+'</div>':'')+
   '<div class="overline fileHead">Reis</div>'+field('tripStart','Startdatum (dag 1)',shared.planning?.start||'','type="date"')+'<button class="trackbtn" data-prep="start">Bewaar startdatum</button>'+
   '<div class="overline fileHead">Reservekopie</div><p>Bewaar af en toe een kopie van de gedeelde planning. Het bestand bevat boekingen. Terugzetten vult aan en overschrijft, maar verwijdert niets.</p><button class="trackbtn" data-prep="backup">Download reservekopie</button><label>Reservekopie terugzetten<input type="file" id="backupFile" accept=".json"></label>'));
  $('#backupFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   let text='Dit is geen geldige reservekopie.';
   try{
    const data=JSON.parse(await file.text());if(data.schema!=='canada-reservekopie/1')throw Error();
    if(!confirm('De gedeelde planning wordt voor jullie beiden overschreven met de waarden uit dit bestand. Doorgaan?'))return;
    text='Terugzetten is niet gelukt. Er is niets gewijzigd.';await db.restore(data.data);text='De reservekopie is teruggezet.'
   }catch{}
   alert(text)
  }
 }
 // Activiteiten
 let place=null,editing=null;
 function activityForm(id=''){
  if(needLogin('Activiteit'))return;
  const n=getDay(),item=id?refresh.find(n,id):null,own=!id||id.startsWith('eigen-'),key=id?(own?id:(item?.moved||n)+'_'+id):'';
  const row=shared.activities[key]||{},time=vault()?.times?.[n+'_'+id]||'';
  editing={id,key,own,n,item};place=row.pos?{pos:row.pos,query:row.zoek||''}:null;
  page(id?'Activiteit wijzigen':'Activiteit toevoegen',wrap((own?
   '<div class="overline">1 · Waar is het?</div><label>Zoek op naam, of plak een Google Maps-link of coördinaten<input id="actPlace" autocomplete="off" maxlength="600" placeholder="Bijvoorbeeld: Maligne Canyon"></label><button class="trackbtn" data-prep="search">Zoek plaats</button><div id="placeList" class="preplist"></div><p id="placeNow" role="status">'+(place?'De huidige plaats blijft bewaard.':'')+'</p><div class="overline fileHead">2 · Wat ga je doen?</div>'+
   field('actName','Naam',row.naam||'','maxlength="80"')+'<div class="filterrow statuspick" role="group" aria-label="Soort activiteit">'+types.map(([t,label])=>'<button data-prep="type" data-id="'+t+'" aria-pressed="'+((row.type||'walk')===t)+'">'+label+'</button>').join('')+'</div>':'<h3>'+esc(locs[id].name)+'</h3><p>Deze activiteit hoort bij de vaste route. De naam en plaats blijven gelijk.</p>')+
   '<label>Dag<select id="actDay">'+trip.days.map(d=>'<option value="'+d.day+'"'+(d.day===n?' selected':'')+'>Dag '+d.day+' · '+esc(d.title)+'</option>').join('')+'</select></label><div class="editGrid5">'+
   (shared.planning?field('actTime','Tijd (mag leeg)',time,'type="time"'):'')+(own?field('actMin','Duur in minuten (mag leeg)',row.minuten||'','inputmode="numeric" maxlength="4"'):'')+'</div>'+(own?field('actLink','Link, bijvoorbeeld AllTrails (mag leeg)',row.link||'','type="url" maxlength="500"'):'')+
   area('actNote','Notitie (mag leeg)',row.notitie,1000)+'<p id="prepMsg" role="status"></p><div class="line tools4"><button data-prep="saveact">'+(id?'Bewaar':'Voeg toe als concept')+'</button>'+(id?'<button data-prep="removeact">Verwijder</button>':'')+'</div>'))
 }
 function choosePlace(p){
  if(!validPoint(p.pos)){$('#placeNow').textContent='Dit punt ligt buiten West-Canada.';return}
  place=p;say('');$('#placeList').innerHTML='';$('#placeNow').textContent='Gekozen: '+(p.query||p.pos.map(v=>v.toFixed(4)).join(', '));
  if(p.name&&!$('#actName').value)$('#actName').value=p.name.slice(0,80)
 }
 let found=[],lastSearch=0;
 async function search(button){
  const text=$('#actPlace').value.trim(),direct=readPlace(text),info=$('#placeNow');
  if(direct){choosePlace({pos:direct.pos,name:direct.name,query:direct.name});return}
  if(/^https?:/.test(text)){info.textContent='Deze korte link bevat geen plaats. Open hem en kopieer het volledige adres, of zoek op naam.';return}
  if(text.length<3){info.textContent='Typ minstens drie letters.';return}
  if(Date.now()-lastSearch<1100)return;lastSearch=Date.now();
  button.disabled=true;info.textContent='Zoeken…';
  try{
   const reply=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=ca&bounded=1&viewbox=-129,54,-113,48&accept-language=en&q='+encodeURIComponent(text),{credentials:'omit'});
   if(!reply.ok)throw Error();
   found=(await reply.json()).map(r=>{const parts=String(r.display_name||'').split(',').map(v=>v.trim()),name=r.name||parts[0];return {pos:[+r.lat,+r.lon],name,detail:parts.slice(1,4).join(', '),query:[name,...parts.slice(1).filter(v=>/British Columbia|Alberta/.test(v))].join(', ')}}).filter(r=>validPoint(r.pos));
   if(!info.isConnected)return;
   info.textContent=found.length?'Kies de juiste plaats.':'Niets gevonden. Probeer een andere naam of plak een Google Maps-link.';
   $('#placeList').innerHTML=found.map((r,i)=>'<button data-prep="place" data-id="'+i+'"><span><strong>'+esc(r.name)+'</strong><small>'+esc(r.detail)+'</small></span>'+ico('right')+'</button>').join('')
  }catch{info.textContent='Zoeken lukt nu niet. Plak een Google Maps-link of coördinaten.'}
  finally{button.disabled=false}
 }
 function saveActivity(){
  const {id,own,n,item}=editing,day=+$('#actDay').value,note=$('#actNote').value.trim(),time=$('#actTime')?.value||'';
  const texts=[note];let key=editing.key,target=id;
  const values={dag:day,notitie:note||null};
  if(own){
   const naam=$('#actName').value.trim(),link=$('#actLink').value.trim(),min=$('#actMin').value.trim();
   if(!place){say('Kies eerst een plaats.');return}
   if(!naam){say('Vul een naam in.');return}
   if(link&&!/^https?:\/\/\S+$/.test(link)){say('Een link begint met https://.');return}
   if(min&&!/^[1-9]\d{0,3}$/.test(min)){say('Vul de duur in als aantal minuten.');return}
   texts.push(naam,place.query||'');
   if(!key)key=target='eigen-'+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>(v%36).toString(36)).join('');
   Object.assign(values,{naam,type:document.querySelector('[data-prep=type][aria-pressed=true]').dataset.id,pos:place.pos,zoek:place.query?place.query.slice(0,200):null,link:link||null,minuten:min?+min:null})
  }else if(day===(item?.moved||n))values.dag=null;
  if(texts.some(personal)){say(refused);return}
  if(day!==n&&trip.days[day-1].stops.concat(trip.days[day-1].other).some(s=>s.id===id)&&day!==item?.moved){say('Deze activiteit staat al op dag '+day+'.');return}
  // Een nieuwe dag neemt de status en het vervoer mee.
  if(id&&day!==n){
   const old=shared.choices[n+'_'+id]||{};
   db.choose('keuzes/'+day+'_'+id,{status:refresh.level(item),...(old.vervoer?{vervoer:old.vervoer}:{})});
   if(vault()?.times?.[n+'_'+id])saveTime(n+'_'+id,'')
  }
  if(!id)refresh.show(1);
  db.choose('activiteiten/'+key,values);
  if(shared.planning&&(time||day===n))saveTime(day+'_'+target,time);
  refresh.close();setTimeout(()=>goDay(day,target),60)
 }
 function removeActivity(){
  const {id,key,own,n}=editing;
  if(!confirm(own?'Deze activiteit voor jullie beiden verwijderen?':'Deze activiteit uit de planning halen? Je kunt haar terugzetten via Voorbereiden.'))return;
  if(vault()?.times?.[n+'_'+id])saveTime(n+'_'+id,'');
  db.choose('activiteiten/'+key,own?null:{weg:true});refresh.close();setTimeout(()=>goDay(n),60)
 }
 function noteForm(){
  if(needLogin('Dagnotitie'))return;
  const n=getDay();
  if(!shared.planning){page('Dagnotitie',wrap('<h3>Vul eerst de startdatum in</h3><p>Daarna kun je notities en tijden bewaren.</p><button class="projectlink" data-action="prep">Naar Voorbereiden</button>'));return}
  page('Notitie · Dag '+n,wrap(area('dayNote','Zichtbaar voor jullie beiden. Zet hier geen namen, adressen of creditcardgegevens.',vault()?.notes?.[n],3000)+'<p id="prepMsg" role="status"></p><div class="line tools4"><button data-prep="savenote">Bewaar notitie</button></div>'))
 }
 const steps={
  stay:b=>openStay(b.dataset.id,+b.dataset.day),
  check:b=>db.choose('taken/'+b.dataset.id,{gereed:!shared.tasks[b.dataset.id].gereed}),
  drop:b=>{if(confirm('Deze taak voor jullie beiden verwijderen?'))db.choose('taken/'+b.dataset.id,null)},
  addtask(){
   const tekst=$('#taskText').value.trim(),datum=$('#taskDate').value,bedrag=cleanMoney($('#taskFee').value);
   if(!tekst){say('Vul een taak in.');return}
   if(bedrag&&!stayRules.fee(bedrag)){say('Vul de kosten in als 120 of 120,50.');return}
   if(personal(tekst)){say(refused);return}
   db.choose('taken/'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),{tekst,gereed:false,...(datum?{datum}:{}),...(bedrag?{bedrag}:{})})
  },
  restore:b=>db.choose('activiteiten/'+b.dataset.id,{weg:null}),
  start(){
   const start=$('#tripStart').value;if(!stayRules.deadline(start)){alert('Vul een geldige startdatum in.');return}
   db.choose('planning/reis',{start,version:trip.revision,...(shared.planning?{}:{times:{},statuses:{},notes:{}})})
  },
  backup(){
   const url=URL.createObjectURL(new Blob([JSON.stringify({schema:'canada-reservekopie/1',data:db.backup()},null,1)],{type:'application/json'})),link=document.createElement('a');
   link.href=url;link.download='canada-reservekopie-'+now()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
  },
  search,place:b=>choosePlace(found[+b.dataset.id]),
  type:b=>{for(const x of b.parentNode.children)x.setAttribute('aria-pressed',String(x===b))},
  saveact:saveActivity,removeact:removeActivity,
  savenote(){const text=$('#dayNote').value.trim();if(personal(text)){say(refused);return}saveNote(getDay(),text);refresh.close()}
 };
 document.addEventListener('click',e=>{const b=e.target.closest?.('button[data-prep]');if(b&&!b.disabled)steps[b.dataset.prep]?.(b)});
 return {
  overview,activityForm,noteForm,
  // Ververs het overzicht zonder half ingevulde velden te wissen.
  update(){
   if(!$('#dialog').open||$('#info').hidden||!$('#taskText'))return;
   const box=$('#dialog'),top=box.scrollTop,keep=['taskText','taskDate','taskFee'].map(k=>[k,$('#'+k).value]),busy=document.activeElement?.id;
   const open=!!document.activeElement?.closest?.('details');
   overview();box.scrollTop=top;
   if(busy&&keep.some(([k])=>k===busy))for(const [k,v] of keep)if($('#'+k))$('#'+k).value=v;
   if(open){const d=document.querySelector('.prep details');if(d)d.open=true}
  }
 }
}
