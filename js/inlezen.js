// Zet een Excel-bestand of geplakte tekst om in overnachtingen en activiteiten. Alleen lezen en herkennen: geen weergave en geen opslag.
import {openWorkbook,readDate,readTime,readMoney} from './excel.js';
import {levelOf} from './reis.js';
const plain=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const short=(v,n)=>{v=String(v||'').replace(/\s+/g,' ').trim();return v.length<=n?v:v.slice(0,n-1).replace(/\s\S*$/,'')+'…'};
const campWord=/camp(?!us|bell|agne)|kampe(?:er|re)|\b(?:rv|glamping|tent\w*|stellplatz|aire)\b/i;
export const stayType=name=>campWord.test(name)?'camp':'bed';
const walkWord=/\b(trail\w*|loop|hik\w*|walk\w*|boardwalk|wandel\w*|rondje|pad|route|klim|tocht te voet)\b/i,boatWord=/\b(boot\w*|boat\w*|cruise|ferry|veer\w*|kano\w*|canoe\w*|kayak\w*|kajak\w*|raft\w*|whale\w*|walvis\w*|zodiac|rondvaart)\b/i;
export const actType=text=>boatWord.test(text)?'boat':walkWord.test(text)?'walk':'activity';

// Excel. Elke kolom wordt eerst op naam gezocht. Zonder herkenbare kop gelden de vaste plekken van het bestaande werkboek.
const heads={
 dag:['dag','van dag','dag van','eerste dag','dagnummer','day','nr','van','from'],tot:['tot dag','dag tot','laatste dag','tot','t m','uit','vertrek','end'],
 datum:['datum','date','aankomst','aankomstdatum','van datum'],totdatum:['vertrekdatum','tot datum','einddatum'],nachten:['nachten','aantal nachten','nights'],
 naam:['naam','verblijf','overnachting','camping','accommodatie','hotel','slaapplek','activiteit','activiteiten','wat','titel','omschrijving','name','activity'],
 soort:['soort','type','categorie'],status:['status'],plaats:['plaats','locatie','adres','plek op de kaart','google maps','zoeknaam','location','coordinaten','gebied'],
 checkIn:['inchecken','check in','incheck','checkin'],checkOut:['uitchecken','check out','uitcheck','checkout'],fee:['prijs','totaalprijs','kosten','bedrag','price'],paid:['betaald','betaalstatus'],
 ref:['boekingsnummer','reservering','reserveringsnummer','bevestigingsnummer'],site:['plaatsnummer','pleknummer','plek','site'],deadline:['annuleren tot','annuleren voor','annuleerdatum','gratis annuleren tot','annuleren tot en met'],
 cancel:['voorwaarden','annuleringsvoorwaarden'],tijd:['tijd','starttijd','begintijd','time'],minuten:['duur','duur in minuten','minuten','tijdsduur'],link:['link','website','url','bron','site url'],notitie:['notitie','notities','opmerking','opmerkingen','info','toelichting','bijzonderheden','notes']
};
const spots={verblijven:{dag:'A',tot:'B',naam:'C',status:'D',checkIn:'E',checkOut:'F',fee:'G',paid:'H',ref:'I',site:'J',deadline:'K',cancel:'L',notitie:'M'},activiteiten:{status:'N'},dagen:{dag:'A',notitie:'M'}};
function columns(sheet,kind,keys){
 let best={n:0,score:0,map:{}};
 for(let n=1;n<=10;n++){
  const map={},cells=Object.entries(sheet[n]||{}).map(([c,v])=>[c,plain(v)]).filter(c=>c[1]);
  for(const key of keys)for(const word of heads[key]){const hit=cells.find(([c,v])=>v===word&&!Object.values(map).includes(c));if(hit){map[key]=hit[0];break}}
  const score=Object.keys(map).length;if(score>best.score)best={n,score,map}
 }
 // Met een duidelijke kop vullen de vaste plekken alleen kolommen aan die geen eigen kop hebben.
 const sure=best.score>=2,out={...(sure?best.map:{})},head=sure?sheet[best.n]:{};
 // Dag en naam zijn nodig. Heeft die kolom een onbekende kop, dan telt de vaste plek toch.
 for(const [k,c] of Object.entries(spots[kind]))if(!out[k]&&!Object.values(out).includes(c)&&(!sure||!head[c]||['dag','naam'].includes(k)&&!(k==='dag'&&out.datum)))out[k]=c;
 return {first:sure?best.n+1:4,map:out,head,unread:sure?Object.entries(head).filter(([c,v])=>v&&!Object.values(out).includes(c)).map(([c,v])=>'kolom '+c+' ('+short(v,30)+')'):[]}
}
const wanted={verblijven:['dag','tot','datum','totdatum','nachten','naam','soort','status','plaats','checkIn','checkOut','fee','paid','ref','site','deadline','cancel','link','notitie'],activiteiten:['dag','datum','naam','soort','status','plaats','tijd','minuten','link','notitie'],dagen:['dag','datum','naam','notitie']};
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v||'');
export async function readTrip(file){
 const book=await openWorkbook(file),find=re=>book.names.find(n=>re.test(plain(n))),unread=[],lost=[];
 const tabs={verblijven:find(/^(verblij|overnacht|slaap|camping|accommod|hotel)/),activiteiten:find(/^(activit|doen|uitjes|excursie|bezien)/),dagen:find(/^(routeplanning|dagen|dagplanning|planning|route|reisschema)/),reis:find(/^(reis|trip|algemeen|start)$/)};
 if(!tabs.verblijven&&!tabs.activiteiten)throw Error('Dit bestand heeft geen tabblad Verblijven of Activiteiten. Download het lege voorbeeld om te zien wat de site verwacht.');
 for(const n of book.names)if(!Object.values(tabs).includes(n))unread.push('Tabblad '+n);
 const load=async kind=>{
  if(!tabs[kind])return [];
  const sheet=await book.sheet(tabs[kind]),{first,map,unread:more}=columns(sheet,kind,wanted[kind]),rows=[];
  unread.push(...more.map(v=>'Tabblad '+tabs[kind]+', '+v));
  for(const n of Object.keys(sheet).map(Number).sort((a,b)=>a-b)){
   if(n<first)continue;
   // Onder de verblijven kan een blok met tijden staan. Dat hoort bij de vaste route.
   if(kind==='verblijven'&&Object.values(sheet[n]).includes('Stop-ID'))break;
   const r={rij:n};for(const [k,c] of Object.entries(map))r[k]=sheet[n][c]||'';
   if(Object.entries(r).some(([k,v])=>k!=='rij'&&v))rows.push(r)
  }
  rows.sheet=sheet;return rows
 };
 const [stays,acts,days]=[await load('verblijven'),await load('activiteiten'),await load('dagen')],info={};
 if(tabs.reis)for(const r of Object.values(await book.sheet(tabs.reis))){const k=plain(r.A);if(k&&r.B)info[k]=r.B}
 const dates=stays.concat(acts,days).flatMap(r=>[readDate(r.datum),readDate(r.dag)]).filter(isDate).sort();
 let start=readDate(info.startdatum||info.start||'');if(!isDate(start))start=readDate(acts.sheet?.[2]?.B);if(!isDate(start))start=dates[0]||'';
 const dayOf=r=>{const n=String(r.dag||'').match(/^(?:dag\s*)?(\d{1,2})(?:[.]0+)?$/i),d=[r.datum,r.dag].map(readDate).find(isDate);return n?+n[1]:d&&start?daysBetween(start,d)+1:0};
 const out={naam:info.naam||info.reis||'',plaats:info.bestemming||info.plaats||'',start,valuta:/^[A-Z]{3}$/.test(info.valuta||'')?info.valuta:'',stays:[],acts:[],notes:{},titles:{},unread,lost};
 // Overnachtingen op volgorde van de dag. Een gat in de planning wordt een open overnachting.
 const named=stays.filter(r=>r.naam),starts=named.map(dayOf),ends=named.map(r=>/^\d{1,2}$/.test(r.tot)?+r.tot:0);
 // 'Tot dag' is de vertrekdag. Sluit elke rij pas een dag later aan, dan is het de laatste nacht.
 const lastNight=named.length>1&&ends.slice(0,-1).every((v,i)=>v&&starts[i+1]===v+1);
 const nights=named.map((r,i)=>{
  const first=starts[i],last=ends[i]&&ends[i]+(lastNight?1:0),gone=[r.totdatum,r.tot].map(readDate).find(isDate),end=last||(gone&&start?daysBetween(start,gone)+1:0);
  return {...r,first,n:+r.nachten>0?Math.round(+r.nachten):end>first&&first?end-first:0}
 });
 for(const [i,r] of nights.entries())if(!r.n){const next=nights[i+1]?.first;r.n=r.first&&next>r.first?next-r.first:1}
 if(nights.every(r=>r.first))nights.sort((a,b)=>a.first-b.first);
 let at=1;
 for(const r of nights){
  if(r.first>at&&r.first-at<=60)out.stays.push({naam:'Nog te kiezen',type:'bed',nachten:r.first-at,open:true}),at=r.first;
  if(r.first&&r.first<at)lost.push('Verblijven rij '+r.rij+': '+r.naam+' begint op dag '+r.first+', maar de vorige overnachting loopt tot dag '+at);
  const deadline=readDate(r.deadline),fee=readMoney(r.fee),row={status:r.status,checkIn:readTime(r.checkIn),checkOut:readTime(r.checkOut),fee,paid:r.paid,ref:r.ref,site:r.site,deadline,cancel:r.cancel};
  out.stays.push({naam:short(r.naam,80),type:/camp|kampeer/i.test(r.soort)?'camp':r.soort?'bed':stayType(r.naam),nachten:Math.min(60,r.n),zoek:r.plaats,link:r.link,notitie:r.notitie,boeking:row});at+=Math.min(60,r.n)
 }
 for(const r of acts.filter(r=>r.naam||r.plaats)){
  if(/^(afvaller|nee|vervallen|overslaan)$/i.test(r.status))continue;
  const min=/^\d+([.,]\d+)?$/.test(r.minuten)?Math.round(+r.minuten.replace(',','.')):spanOf(r.minuten),name=r.naam||r.plaats;
  out.acts.push({naam:short(name,80),type:actType((r.soort||'')+' '+name),dag:dayOf(r),status:levelOf(r.status),tijd:readTime(r.tijd),minuten:min||0,zoek:r.plaats,link:r.link,notitie:r.notitie})
 }
 for(const r of days){const n=dayOf(r);if(!n)continue;if(r.notitie)out.notes[n]=r.notitie;if(r.naam&&!/^\d+$/.test(r.naam))out.titles[n]=short(r.naam,80)}
 return out
}

// Geplakte tekst. Zonder externe dienst: de site let op soortnamen, dagkoppen, opsommingen en vaste woorden.
const upper='A-ZÀ-ÖØ-Þ',word="[A-Za-zÀ-ÖØ-öø-ÿ0-9'’&.-]+",name='(?:['+upper+"0-9][\\wÀ-ÖØ-öø-ÿ'’&.-]*)(?:\\s+(?:of|the|at|to|and|de|la|le|du|des|del|der|van|aan|en|op|&|-|['"+upper+"0-9][\\wÀ-ÖØ-öø-ÿ'’&.-]*)){0,6}";
const stayWords='Campground|Campsite|Camping|Campingplatz|Camp|RV Park|RV Resort|Holiday Park|Hotel|Hostel|Hostal|Motel|Lodge|Inn|Resort|Guesthouse|Guest House|Gasthof|Pension|B&B|Bed and Breakfast|Bed & Breakfast|Cabins?|Chalets?|Cottages?|Glamping|Apartments?|Appartement(?:en)?|Refuge|Rifugio|Hütte|Huisjes?|Vakantiepark|Agriturismo';
const actWords='Seawall|Promenade|Trail|Loop|Track|Hike|Walk|Boardwalk|Falls|Waterfall|Waterval|Lake|Lakes|Loch|Lac|Lago|Meer|Viewpoint|Lookout|Overlook|View Point|Uitkijkpunt|Uitzichtpunt|Canyon|Gorge|Kloof|Beach|Beaches|Strand|Bay|Island|Eiland|Museum|Gallery|Gondola|Kabelbaan|Skytram|Tramway|Skywalk|Hot Springs|Springs|Glacier|Gletsjer|Icefield|Bridge|Brug|Tower|Toren|Castle|Kasteel|Cathedral|Kathedraal|Kerk|Church|Gardens?|Tuinen?|Market|Markt|Aquarium|Zoo|Dierentuin|Lighthouse|Vuurtoren|Peak|Pass|Summit|Mountain|Mount|Fjord|Cave|Caves|Grot|Grotten|National Park|Nationaal Park|Provincial Park|State Park|Park|Harbour|Harbor|Haven|Old Town|Oude Stad|Ruins|Fort|Cruise|Safari|Farm|Boerderij|Playground|Speeltuin|Winery|Brewery|Distillery|Meadows?|Temple|Tempel|Abbey|Abdij|Palace|Paleis|Plaza|Square|Railway|Reserve|Natuurpark|Dunes|Duinen|Geyser|Geiser|Volcano|Vulkaan|Crater|Krater';
// Samengestelde namen, zoals Vikingmuseum, Geirangerfjord of Briksdalsbreen.
const joined='[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ]+(?:museum|waterval|strand|kasteel|gletsjer|fossen|foss|vatnet|breen|fjorden|fjord|toren|markt|tuin|natuurpark|dierenpark|schloss|wasserfall|gletscher)';
const stayLine=/^(?:overnacht\w*|slapen|slaapplek\w*|slaapplaats\w*|verblij\w+|accommodatie\w*|accommodation|where to stay|waar slapen|we sliepen|stay(?:ing)?|sleep|hotel ?tip|campingtip|camping|overnight|lodging)\s*(?:in|bij|at|op|tip)?\s*[:–—-]\s*(.+)$/i;
const actLine=/^(?:activiteit\w*|doen|bekijk|bezoek|must[- ]?(?:do|see)|wandeling|hike|uitstapje|tip|highlight|see|visit|things to do|stop)\s*\d*\s*[:–—-]\s*(.+)$/i;
const verbs=/\b(?:slapen|sliepen|slaap|overnacht\w*|verbleven|verblijf|kampeer\w*|geboekt|stayed|stay|staying|slept|camped|camp|checked in|booked)\b/i;
const dayHead=/^(?:#+\s*)?(?:dag|day|tag|jour)\s*(\d{1,2})(?:\s*(?:-|–|—|&|\+|t\/m|tot|to|en|and)\s*(?:dag|day)?\s*(\d{1,2}))?\b\s*[:.–—|-]*\s*(.*)$/i;
const noise=/^(?:the|a|an|this|that|our|we|you|it|its|de|het|een|dit|deze|dat|onze|wij|je|jij|in|on|at|from|to|aan|door|over|through|onder|tussen|if|when|where|with|for|of|and|or|but|also|na|naar|als|waar|met|voor|en|of|maar|ook|tip|dag|day|visit|bezoek|see|bekijk|doe|do|try|take|neem|check|hier|here|there|er|then|dan|next|morning|afternoon|evening|ochtend|middag|avond|vandaag|today|after|before|near|bij|vanaf|langs|drive|rijd|walk|hike|explore|ontdek|stop|start|everyone|ride|discover|enjoy|follow|volg|geniet|book|boek|stay|sleep|camp|slaap)\s+/i;
const generic=new RegExp('^(?:'+stayWords+'|'+actWords+'|hike|hikes|activities|accommodation|activiteiten|wandelingen|national parks?|the park|the lake|canada|europe|tips?|(?:image|photo) gallery|(?:.* )?national park service|u\\.?s\\.? national park)$','i');
export function spanOf(text){
 const h=String(text||'').match(/(\d{1,2}(?:[.,]\d)?)\s*(?:-|–|à|to|tot)?\s*(?:\d{1,2}(?:[.,]\d)?)?\s*(?:uur|uren|u\b|hours?|hrs?\b|h\b)/i),m=String(text||'').match(/(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?(?:minuten|minutes|mins?\b)/i);
 return h?Math.min(1440,Math.round(+h[1].replace(',','.')*60)):m?+m[1]:0
}
const nightsOf=text=>{const m=String(text).match(/\b(\d{1,2}|een|één|twee|drie|vier|vijf|zes|zeven|one|two|three|four|five|six|seven)\s*(?:x\s*)?(?:nachten|nacht|nights?|overnachtingen)\b/i);if(!m)return 0;const w={een:1,één:1,one:1,twee:2,two:2,drie:3,three:3,vier:4,four:4,vijf:5,five:5,zes:6,six:6,zeven:7,seven:7};return +m[1]||w[m[1].toLowerCase()]||0};
const tidy=v=>{v=v.replace(/https?:\/\/\S+/g,' ').replace(/[*_#`]+/g,'').replace(/\((?=[^)]*(?:\d|km|uur|min|hour|night|nacht))[^)]*\)/gi,' ').replace(/\s+/g,' ').trim();let was;do{was=v;v=v.replace(noise,'')}while(v!==was);return v.replace(/^[\s\-–—:,.;•·"“”'’()]+|[\s\-–—:,.;"“”(]+$/g,'').replace(/\s+(?:of|the|at|and|de|van|en|in|on|to|naar|bij|is|was|&|-)$/i,'').trim()};
// 'Lost Lake en het Zeemuseum' zijn twee plekken, 'Bed and Breakfast' niet.
const pairs=m=>{const p=m.split(/\s+(?:and|en|&)\s+(?:the\s+|de\s+|het\s+)?/);return p.length>1&&p.every(v=>new RegExp('\\b(?:'+actWords+')\\b|\\b'+joined+'\\b').test(v))?p:[m]};
export function parseText(text){
 const stays=[],acts=[],seen=new Map();let day=0,lastDay=0,days=0,last=null,section='';
 const lines=String(text||'').slice(0,60000).replace(/\u00a0/g,' ').replace(/\S{400,}/g,' ').split(/\r?\n+/).map(v=>v.trim()).filter(Boolean);
 // Een plaats uit een dagtitel is meestal een dorp en geen activiteit.
 const heads=lines.map(l=>l.match(dayHead)?.[3]).filter(Boolean).map(plain).join(' ');
 function add(list,raw,line,sure){
  const naam=short(tidy(raw),80);if(naam.length<4||!RegExp('^['+upper+'0-9]').test(naam)||generic.test(naam)||!/[A-Za-zÀ-ÿ]{3}/.test(naam)||naam.split(' ').length>9)return null;
  const key=plain(naam),old=[...seen].find(([k])=>k===key||(' '+k+' ').includes(' '+key+' ')||key.length>8&&(' '+key+' ').includes(' '+k+' ')&&k.length>8);
  const link=line.match(/https?:\/\/[^\s)<>\]]+/)?.[0]?.replace(/[.,;]+$/,'')||'';
  if(old){const x=old[1];if(!x.link)x.link=link;if(x.nachten===undefined)x.minuten||=spanOf(line);return x}
  const about=short(line.replace(/https?:\/\/\S+/g,'').replace(/^[\s•·*\-–—]+/,''),280),x={naam,dag:day,link,notitie:plain(about)===key?'':about,sure:!!sure};
  if(list===stays)Object.assign(x,{type:stayType(naam+' '+(verbs.test(line)&&campWord.test(line)?'camping':'')),nachten:nightsOf(line)||(lastDay>day?lastDay-day+1:1)});
  else Object.assign(x,{type:actType(naam+' '+line.slice(0,160)),minuten:spanOf(line),status:2});
  seen.set(key,x);list.push(x);return x
 }
 for(const [i,raw] of lines.entries()){
  const head=raw.match(dayHead);let line=raw;
  if(head){day=+head[1];lastDay=+head[2]||0;days=Math.max(days,lastDay||day);last=null;section='';line=head[3];if(!line)continue;
   // De titel van een dag is vaak een route of plaats, geen activiteit.
   if(!new RegExp('\\b(?:'+stayWords+'|'+actWords+')\\b').test(line))continue}
  const bullet=/^(?:[•·*▪◦‣–-]|\d{1,2}[.)])\s+/.test(line),body=line.replace(/^(?:[•·*▪◦‣–-]|\d{1,2}[.)])\s+/,''),next=lines[i+1]||'',isHead=/^#{1,4}\s/.test(raw)||!bullet&&body.length<=70&&!/[.!?,;:]$/.test(body)&&next.length>90;
  if(body.length<60&&/(?:slapen|overnacht|slaapplek|accommodat|where to stay|campings?|hotels?|lodging)/i.test(body)&&!new RegExp('['+upper+"][\\w'’]+\\s+(?:"+stayWords+')\\b').test(body)&&!stayLine.test(body)&&(isHead||/:$/.test(body))){section='stay';last=null;continue}
  if(body.length<60&&/(?:activiteit|te doen|things to do|what to do|bezienswaardig|wandelingen|hikes|highlights)/i.test(body)&&(isHead||/:$/.test(body))){section='act';last=null;continue}
  const s=body.match(stayLine),a=body.match(actLine);
  // Per zin, zodat de duur en de uitleg bij de juiste plek horen.
  const parts=body.replace(/([a-z0-9)]{3,}[.!?])\s+(?=['"“‘]?[A-ZÀ-Þ])/g,'$1\n').split('\n');
  if(s){last=add(stays,s[1].split(/[,.(]|\s[–—-]\s/)[0],body,true)||last;continue}
  if(a){last=add(acts,a[1].split(/[.(]|\s[–—-]\s/)[0],body,true)||last;continue}
  const listed=bullet||isHead,title=body.split(/\s[–—-]\s|[:(]|[.]\s/)[0];
  let hit=null;
  const stayRe=new RegExp('(?:'+name+'\\s+(?:'+stayWords+')\\b(?!\\s+(?:Trail|Loop|Falls))|\\b(?:'+stayWords+')\\s+'+name+')','g'),actRe=new RegExp('(?:'+name+'\\s+(?:'+actWords+')\\b(?:\\s+(?:Trail|Loop|Viewpoint|Lookout|Falls|Beach|Museum))?|\\b(?:Mount|Lake|Lac|Lago|Loch|Museum|Kasteel|Strand|Eiland|Fort|Cape|Castle)\\s+'+name+'|\\b'+joined+'\\b)','g');
  for(const part of parts){
   for(const m of part.match(stayRe)||[]){const x=add(stays,m,part);hit||=x}
   for(const m of part.matchAll(new RegExp('\\b(?:bezochten?(?: we)?|bekeken(?: we)?|stopten(?: we)? bij|[Vv]isit(?:ed)?|[Ss]topped at|[Hh]iked)(?: ook| nog| even| the| de| het)* ('+name+')','g')))if(!heads.includes(plain(m[1]).split(' ')[0])&&!new RegExp('\\b(?:'+stayWords+')\\b').test(m[1]))for(const one of pairs(m[1])){const x=add(acts,one,part);hit||=x}
   for(const m of part.replace(stayRe,' ; ').match(actRe)||[])for(const one of pairs(m)){const x=add(acts,one,part);hit||=x}
  }
  if(!hit&&listed&&title.length>=4&&title.length<=70&&new RegExp('^['+upper+'0-9]').test(tidy(title))&&!/[?!]$/.test(body)&&(bullet&&(section||day&&/\S(?:\s[–—-]\s|:\s)\S/.test(body))||isHead&&section))hit=add(section==='stay'?stays:acts,title,body);
  // Een alinea onder een kop hoort bij die kop: duur, nachten en een regel uitleg.
  if(!hit&&last&&!listed){last.notitie||=short(body,280);if(last.nachten===undefined)last.minuten||=spanOf(body);else if(last.nachten===1)last.nachten=nightsOf(body)||1;last.link||=body.match(/https?:\/\/[^\s)<>\]]+/)?.[0]||''}
  if(hit&&listed)last=hit;else if(hit)last=null
 }
 return {stays,acts,days}
}

// Leeg voorbeeld als Excel-bestand, met dezelfde indeling als het bestaande werkboek.
export function emptyBook(){
 const col=i=>String.fromCharCode(65+i),x=v=>String(v).replace(/[<>&"]/g,c=>'&#'+c.charCodeAt()+';');
 const page=rows=>'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="14" width="20" customWidth="1"/></cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>v===''?'':typeof v==='number'?'<c r="'+col(j)+(i+1)+'"><v>'+v+'</v></c>':'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t>'+x(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 const sheets=[['Reis',[['Naam','Voorbeeldreis'],['Bestemming','Noorwegen'],['Startdatum','15-5-'+(new Date().getFullYear()+1)],['Valuta','NOK']]],
  ['Verblijven',[['Eén rij per slaapplek. Tot dag is de dag waarop je vertrekt.'],[],['Dag','Tot dag','Naam','Status','Inchecken','Uitchecken','Prijs','Betaald','Boekingsnummer','Plaatsnummer','Annuleren tot','Voorwaarden','Notitie','Plaats','Link'],[1,3,'Voorbeeldcamping','Open','15:00','','','','','','','','','Oslo','']]],
  ['Activiteiten',[['Status: Definitief, Concept of Grabbelbak.'],[],['Dag','Naam','Soort','Status','Tijd','Duur','Plaats','Link','Notitie'],[1,'Voorbeeldmuseum','Bezoek','Concept','10:00','90','Oslo','','']]],
  ['Dagen',[['Dag','Titel','Notitie'],[1,'Aankomst','']]]];
 const files=[['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'],
  ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheets.map(([n],i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>'],
  ...sheets.map(([,rows],i)=>['xl/worksheets/sheet'+(i+1)+'.xml',page(rows)])];
 return zip(files)
}
// Een zip zonder compressie. Meer is voor een leeg voorbeeld niet nodig.
function zip(files){
 const enc=new TextEncoder(),table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const v of b)c=table[(c^v)&255]^c>>>8;return ~c>>>0};
 const parts=[],index=[];let at=0;
 for(const [path,text] of files){
  const n=enc.encode(path),d=enc.encode(text),head=(sig,extra)=>{const b=new DataView(new ArrayBuffer(extra?46:30));let o=0;const u4=v=>{b.setUint32(o,v,true);o+=4},u2=v=>{b.setUint16(o,v,true);o+=2};u4(sig);if(extra)u2(20);u2(20);u2(2048);u2(0);u2(0);u2(33);u4(crc(d));u4(d.length);u4(d.length);u2(n.length);u2(0);if(extra){u2(0);u2(0);u2(0);u4(0);u4(at)}return new Uint8Array(b.buffer)};
  index.push(head(0x02014b50,true),n);const h=head(0x04034b50);parts.push(h,n,d);at+=h.length+n.length+d.length
 }
 const size=index.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,at,true);
 return new Blob([...parts,...index,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
