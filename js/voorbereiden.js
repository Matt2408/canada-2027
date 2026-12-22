// Activiteiten en dagnotities bewerken, voor de kaart en de voorbereiding. Alles loopt via de gedeelde database.
import {personal} from './database.js';
const types=[['walk','Wandeling'],['activity','Bezoek'],['boat','Boottocht']];
export const refused='Niet bewaard. Er staat mogelijk een naam, e-mailadres of kaartnummer in deze tekst.';
// Leest coördinaten of een volledige Google Maps-link.
export function readPlace(text){
 const found=text.match(/!3d(-?\d+[.]\d+)!4d(-?\d+[.]\d+)/)||text.match(/@(-?\d+[.]\d+),(-?\d+[.]\d+)/)||text.match(/^\s*(-?\d+[.]\d+)\s*[,;\s]\s*(-?\d+[.]\d+)\s*$/);
 if(!found)return null;
 const name=text.match(/\/place\/([^/@]+)/)?.[1];let title='';
 try{title=name?decodeURIComponent(name.replaceAll('+',' ')):''}catch{}
 return {pos:[+found[1],+found[2]],name:title}
}
// Zoekt een plaats bij OpenStreetMap, hooguit één keer per seconde. Met box alleen binnen dat gebied: west, noord, oost, zuid.
let lastSearch=0;
export async function searchPlaces(text,west,near,box){
 const wait=lastSearch+1100-Date.now();if(wait>0)await new Promise(ok=>setTimeout(ok,wait));lastSearch=Date.now();
 const area=box?'&bounded=1&viewbox='+box.map(v=>v.toFixed(2)).join(',')+(west?'&countrycodes=ca':''):west?'&countrycodes=ca&bounded=1&viewbox=-129,54,-113,48':near?'&viewbox='+[near[1]-8,near[0]+6,near[1]+8,near[0]-6].map(v=>v.toFixed(2)).join(','):'';
 // De zoekdienst weigert aanvragen zonder afzender. Alleen het adres van de site gaat mee, niet de pagina.
 const reply=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language='+(west?'en':'nl')+area+'&q='+encodeURIComponent(text),{credentials:'omit',referrerPolicy:'origin'});
 if(!reply.ok)throw Error();
 return (await reply.json()).map(r=>{
  const parts=String(r.display_name||'').split(',').map(v=>v.trim()),name=r.name||parts[0];
  const wide=west?parts.slice(1).filter(v=>/British Columbia|Alberta/.test(v)):[...new Set([parts.at(-3),parts.at(-1)])].filter(v=>v&&v!==name&&!/\d/.test(v));
  return {pos:[+r.lat,+r.lon],name,detail:parts.slice(1,4).join(', '),query:[name,...wide].join(', ').slice(0,200)}
 })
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
export const newId=(start='eigen-')=>start+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>(v%36).toString(36)).join('');
export function createPrep({$,esc,ico,db,trip,locs,shared,page,west,near,goDay,getDay,vault,saveTime,saveNote,validPoint,refresh}){
 const online=()=>db.state==='aan';
 const field=(id,label,value='',extra='')=>'<label>'+label+'<input id="'+id+'" value="'+esc(value)+'" autocomplete="off" '+extra+'></label>';
 const area=(id,label,value,max)=>'<label>'+label+'<textarea id="'+id+'" rows="4" maxlength="'+max+'">'+esc(value||'')+'</textarea></label>';
 const wrap=html=>'<section class="stayInfo stayEdit prep">'+html+'</section>';
 const say=text=>{const box=$('#prepMsg');if(box)box.textContent=text};
 function needLogin(title){
  if(online()&&!db.outdated)return false;
  page(title,wrap(online()?'<h3>Nieuwe regels nodig</h3><p>Publiceer eerst de nieuwste tekst van firestore.rules in Firebase bij Firestore, tabblad Rules. Vernieuw daarna deze pagina.</p>':'<h3>Log eerst in</h3><p>Voorbereiden werkt met de gedeelde planning.</p><button class="projectlink" data-action="menu">Naar inloggen</button>'));
  return true
 }
 // Activiteiten
 let place=null,editing=null;
 // start vult een nieuwe activiteit alvast in, bijvoorbeeld met een idee uit de gids.
 function activityForm(id='',n=getDay()||1,start={}){
  if(needLogin('Activiteit'))return;
  const item=id?refresh.find(n,id):null,own=!id||id.startsWith('eigen-'),key=id?(own?id:(item?.moved||n)+'_'+id):'';
  const row=shared.activities[key]||start,time=vault()?.times?.[n+'_'+id]||'';
  const plain=!own&&!types.some(t=>t[0]===(item?.kind||locs[id]?.type)),fixed=plain&&!['camper','pause','rest','task'].includes(item?.kind||locs[id]?.type);
  editing={id,key,own,n,item,bron:start.bron};place=row.pos?{pos:row.pos,query:row.zoek||''}:null;
  page(plain?'Stop wijzigen':id?'Activiteit wijzigen':'Activiteit toevoegen',wrap((own?
   '<div class="overline">1 · Waar is het?</div><label>Zoek op naam, of plak een Google Maps-link of coördinaten<input id="actPlace" autocomplete="off" maxlength="600" value="'+esc(start.vraag||'')+'" placeholder="Bijvoorbeeld: Maligne Canyon"></label><button class="trackbtn" data-prep="search">Zoek plaats</button><div id="placeList" class="preplist"></div><p id="placeNow" role="status">'+(!place?'':id?'De huidige plaats blijft bewaard.':place.query?'De plaats komt uit de reisgids: '+esc(place.query)+'. Zoeken hoeft alleen als die niet klopt.':'Het punt dat je op de kaart aanwees blijft staan. Zoek op naam als Google Maps de plaats bij naam moet tonen.')+'</p><div class="overline fileHead">2 · Wat ga je doen?</div>'+
   field('actName','Naam',row.naam||'','maxlength="80"')+'<div class="filterrow statuspick" role="group" aria-label="Soort activiteit">'+types.map(([t,label])=>'<button data-prep="type" data-id="'+t+'" aria-pressed="'+((row.type||'walk')===t)+'">'+label+'</button>').join('')+'</div>':'<h3>'+esc(locs[id].name)+'</h3><p>'+(plain?'Deze stop':'Deze activiteit')+' hoort bij de vaste route. De naam en plaats blijven gelijk.</p>')+
   (plain?'<input type="hidden" id="actDay" value="'+n+'">':'<label>Dag<select id="actDay">'+trip.days.map(d=>'<option value="'+d.day+'"'+(d.day===n?' selected':'')+'>Dag '+d.day+' · '+esc(d.title)+'</option>').join('')+'</select></label>')+'<div class="editGrid5">'+
   (shared.planning?field('actTime','Tijd (mag leeg)',time,'type="time"'):'')+(own?field('actMin','Duur in minuten (mag leeg)',row.minuten||'','inputmode="numeric" maxlength="4"'):'')+'</div>'+(own?field('actLink','Link, bijvoorbeeld AllTrails (mag leeg)',row.link||'','type="url" maxlength="500"'):'')+
   area('actNote','Notitie (mag leeg)',row.notitie,1000)+'<p id="prepMsg" role="status"></p><div class="line tools4"><button data-prep="saveact">'+(id?'Bewaar':'Voeg toe als concept')+'</button>'+(id&&!fixed?'<button data-prep="removeact">'+(plain?'Overslaan':'Verwijder')+'</button>':'')+'</div>'));
  $('#actPlace')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('[data-prep=search]').click()}});
  if(start.vraag)$('[data-prep=search]').click()
 }
 function choosePlace(p){
  if(!validPoint(p.pos)){$('#placeNow').textContent=west?'Dit punt ligt buiten West-Canada.':'Dit is geen geldig kaartpunt.';return}
  place=p;say('');$('#placeList').innerHTML='';$('#placeNow').textContent='Gekozen: '+(p.query||p.pos.map(v=>v.toFixed(4)).join(', '));
  if(p.name&&!$('#actName').value)$('#actName').value=p.name.slice(0,80)
 }
 let found=[];
 // Het gebied rond de route van de gekozen dag. Zo komt een veelvoorkomende naam uit de buurt.
 function dayBox(n){
  const points=[n-1,n].flatMap(k=>{const d=trip.days[k-1];return d?d.stops.concat(d.other):[]}).map(s=>locs[s.id]?.pos).filter(Boolean);
  if(!points.length)return null;const lat=points.map(p=>p[0]),lon=points.map(p=>p[1]);
  return [Math.min(...lon)-.8,Math.max(...lat)+.5,Math.max(...lon)+.8,Math.min(...lat)-.5]
 }
 async function search(button,wide=false){
  const text=$('#actPlace').value.trim(),direct=readPlace(text),info=$('#placeNow');
  if(direct){choosePlace({pos:direct.pos,name:direct.name,query:direct.name});return}
  if(/^https?:/.test(text)){info.textContent='Deze korte link bevat geen plaats. Open hem en kopieer het volledige adres, of zoek op naam.';return}
  if(text.length<3){info.textContent='Typ minstens drie letters.';return}
  button.disabled=true;info.textContent='Zoeken…';
  try{
   const box=wide?null:dayBox(+$('#actDay').value),look=async b=>(await searchPlaces(text,west,near(),b)).filter(r=>validPoint(r.pos));
   let close=!!box;found=await look(box);if(close&&!found.length){close=false;found=await look(null)}
   if(!info.isConnected)return;
   info.textContent=found.length?'Kies de juiste plaats.':'Niets gevonden. Probeer een andere naam of plak een Google Maps-link.';
   $('#placeList').innerHTML=found.map((r,i)=>'<button data-prep="place" data-id="'+i+'"><span><strong>'+esc(r.name)+'</strong><small>'+esc(r.detail)+'</small></span>'+ico('right')+'</button>').join('')+(close?'<button data-prep="wide"><span><strong>Zoek verder weg</strong><small>Dit zijn de plaatsen in de buurt van deze dag.</small></span>'+ico('search')+'</button>':'')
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
   if(!key){key=target=newId();if(editing.bron)values.bron=editing.bron}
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
  if(!confirm(own?'Deze activiteit voor jullie beiden verwijderen?':'Uit de planning halen? Terugzetten kan via Voorbereiden, Instellingen.'))return;
  if(vault()?.times?.[n+'_'+id])saveTime(n+'_'+id,'');
  db.choose('activiteiten/'+key,own?null:{weg:true});refresh.close();setTimeout(()=>goDay(n),60)
 }
 function noteForm(){
  if(needLogin('Dagnotitie'))return;
  const n=getDay();
  if(!shared.planning){page('Dagnotitie',wrap('<h3>Vul eerst de startdatum in</h3><p>Daarna kun je notities en tijden bewaren.</p><button class="projectlink" data-action="prep" data-val="instellingen">Naar de instellingen</button>'));return}
  page('Notitie · Dag '+n,wrap(area('dayNote','Zichtbaar voor jullie beiden. Zet hier geen namen, adressen of creditcardgegevens.',vault()?.notes?.[n],3000)+'<p id="prepMsg" role="status"></p><div class="line tools4"><button data-prep="savenote">Bewaar notitie</button></div>'))
 }
 const steps={
  search,wide:b=>search(b,true),place:b=>choosePlace(found[+b.dataset.id]),
  type:b=>{for(const x of b.parentNode.children)x.setAttribute('aria-pressed',String(x===b))},
  saveact:saveActivity,removeact:removeActivity,
  savenote(){const text=$('#dayNote').value.trim();if(personal(text)){say(refused);return}saveNote(getDay(),text);refresh.close()}
 };
 document.addEventListener('click',e=>{const b=e.target.closest?.('button[data-prep]');if(b&&!b.disabled)steps[b.dataset.prep]?.(b)});
 return {activityForm,noteForm}
}
