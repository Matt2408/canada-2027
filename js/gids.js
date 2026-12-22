// De reisgids: ideeën per dag met uitleg, foto's en links. Gedeeld door de routekaart en Snel kiezen, zonder eigen opslag.
import {ico,esc} from './iconen.js';
import {readTables,levels} from './reis.js';
export const practical=g=>['Rit','Ferry','Rust'].includes(g.type);
export const guideType=g=>practical(g)?'Praktisch':({Hike:'Wandeling',Overig:'Bezoek',Excursie:'Boottocht en excursie',Wildlife:'Wildlife'})[g.type]||g.type;
export const guideIcon=g=>practical(g)?'task':g.type==='Hike'?'walk':g.type==='Strand'||g.type==='Waterval'?'water':g.type==='Wildlife'||g.type==='Excursie'?'boat':'activity';
export const guideKind=g=>g.type==='Hike'?'walk':['Excursie','Wildlife'].includes(g.type)?'boat':'activity';
export const marks=g=>(g?.kenmerk||'').split(',').map(v=>v.trim()).filter(Boolean);
// Het advies uit de reisgids. Zonder advies telt een idee als Optioneel.
export const advices=['Must do','Aanrader','Optioneel','Overslaan'],rankOf=g=>Math.max(0,advices.indexOf(g?.advies||'Optioneel'));
export const tagsOf=g=>g?[g.advies?'<i class="adv a'+rankOf(g)+'">'+esc(g.advies)+'</i>':'',...marks(g).map(v=>'<i>'+esc(v==='Regen'?'Bij regen':v)+'</i>')].join(''):'';
export const buggyText=v=>({Beide:'Buggy of draagzak','Buggy ok':'Buggy mogelijk','Buggy deels':'Deels met buggy'})[v]||v||'';
export const spanText=n=>n<60?n+' min':Math.floor(n/60)+' u'+(n%60?' '+String(n%60).padStart(2,'0'):'');
export const factsOf=g=>[g.km&&+g.km?String(+g.km).replace('.',',')+' km':'',+g.minuten?spanText(+g.minuten):'',buggyText(g.hulpmiddel)].filter(Boolean).join(' · ');
export const shortName=g=>g.titel.split(/ - | · | \(/)[0].slice(0,80);
// Vaste codes, zodat twee telefoons samen één activiteit maken en een weggelegd idee ook bij de ander weg is.
export const quickId=g=>'eigen-gids'+g.bron.toLowerCase().padStart(4,'0'),asideKey=g=>g.dag+'_gids-'+g.bron;
export const pointOf=g=>g.pos?g.pos.split(',').map(Number):null;
// Wat een idee uit de gids als activiteit wordt. taken: naam die op die dag al bestaat.
export function fromGuide(g,taken=()=>false){
 const name=shortName(g),pos=pointOf(g);
 return {naam:taken(name)?g.titel.slice(0,80):name,type:guideKind(g),bron:g.bron,notitie:[g.waarom,g.aandachtspunt].filter(Boolean).join(' ').slice(0,1000),...(+g.minuten?{minuten:+g.minuten}:{}),...(pos?{pos,zoek:g.zoek}:{})}
}

// Tabellen laden. INFO en FOTOS mogen ontbreken: dan tonen we wat er wel is.
export async function loadGuide(code,names,ready){
 const guide={activiteiten:[],dagen:[],verblijven:[],acties:[],kandidaten:[],info:[],fotos:[]};
 await Promise.all(names.map(name=>fetch('docs/reizen/'+code+'/'+name+'.md').then(r=>{if(!r.ok)throw Error(name);return r.text()}).then(text=>{Object.assign(guide,readTables(text));index(guide);ready(guide)}).catch(()=>{})));
 return guide
}
function index(guide){
 const info=new Map(guide.info.map(i=>[i.bron,i])),photos=new Map();
 for(const f of guide.fotos){if(!photos.has(f.bron))photos.set(f.bron,[]);photos.get(f.bron).push(f)}
 for(const g of guide.activiteiten){g.info=info.get(g.bron)||null;g.fotos=photos.get(g.bron)||[]}
}

// Foto's staan bij Wikimedia Commons. Een foto die niet laadt, verdwijnt vanzelf.
const photoUrl=(f,size)=>'https://thumb.wikimedia.org/wikipedia/commons/thumb/'+f.bestand+'/'+size+'px-'+f.bestand.split('/').pop();
const photoPage=f=>'https://commons.wikimedia.org/wiki/File:'+f.bestand.split('/').pop();
export const thumb=(g,size=330)=>g?.fotos?.length?'<img src="'+esc(photoUrl(g.fotos[0],size))+'" alt="" loading="lazy" decoding="async">':'';
export function gallery(g){
 if(!g?.fotos?.length)return '';
 return '<div class="gal" tabindex="0" role="group" aria-label="Foto’s van '+esc(shortName(g))+'">'+g.fotos.map((f,i)=>'<figure><img src="'+esc(photoUrl(f,960))+'" alt="'+esc(shortName(g))+(g.fotos.length>1?', foto '+(i+1):'')+'"'+(i?' loading="lazy"':'')+' decoding="async"><figcaption>'+(g.fotos.length>1?'<b>'+(i+1)+' / '+g.fotos.length+'</b>':'')+'<a href="'+esc(photoPage(f))+'" target="_blank" rel="noopener noreferrer">'+esc(f.maker)+' · '+esc(f.licentie)+'</a></figcaption></figure>').join('')+'</div>'
}
document.addEventListener('error',e=>{
 const img=e.target;if(img?.tagName!=='IMG'||!img.src.startsWith('https://thumb.wikimedia.org/'))return;
 const box=img.closest('figure');if(!box){img.remove();return}
 const all=box.parentNode;box.remove();if(!all.children.length)all.remove()
},true);

// Uitleg waarmee je meteen kunt kiezen.
const costText={Gratis:'Gratis',Parkpas:'Met de parkpas',Entree:'Entree betalen'};
export function rideText(g){
 const i=g?.info;if(!i)return '';
 if(i.lopen)return String(i.lopen).replace('.',',')+' km lopen vanaf de camping';
 if(i.omweg==='')return '';
 return +i.omweg<=5?'Op de route':spanText(+i.omweg)+' extra rijden'
}
export const factChips=g=>[factsOf(g),rideText(g),costText[g?.info?.kosten]].filter(Boolean).flatMap(v=>v.split(' · '));
const siteName=url=>{
 const host=new URL(url).hostname.replace(/^www[.]/,'');
 return ({'parks.canada.ca':'Parks Canada','bcparks.ca':'BC Parks','en.wikipedia.org':'Wikipedia'})[host]||host
};
const links=g=>(g?.info?.links||'').split(' ').filter(u=>/^https:\/\//.test(u));
export function linkRow(g,cls,place=''){
 const search=(place||g.zoek||shortName(g));
 return [...links(g).map(u=>[u,siteName(u)]),['https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(search),'Google Maps'],...(g.fotos?.length?[]:[['https://www.google.com/search?udm=2&q='+encodeURIComponent(search),'Foto’s zoeken']])].map(([u,t])=>'<a class="'+cls+'" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+ico('out')+'</a>').join('')
}
export const story=g=>(g.info?.zien||g.waarom?'<h3>Wat je ziet</h3><p>'+esc(g.info?.zien||g.waarom)+'</p>':'')+(g.info?.keuze?'<h3>Kiezen of laten</h3><p>'+esc(g.info.keuze)+'</p>':'')+(g.aandachtspunt?'<p class="watch"><b>Let op:</b> '+esc(g.aandachtspunt)+'</p>':'');

// De keuzes. Een voorstel is nog niet beoordeeld. Nee legt het weg.
export const PROPOSAL=3,tiers=[...levels,'Voorstellen'];
export const picks=[['nee','close','Nee','Niet voor ons'],['2','rest','Idee','Grabbelbak'],['1','bookmark','Concept','Als het uitkomt'],['0','check','Definitief','Moeten we doen']];
// Alle stappen voor één keuze: [pad, velden, velden om het terug te draaien]. x: {g, a, n, state} met state 0 tot 3 of 'nee'.
export function decide(x,v,{taken,choices={},activities={}}={}){
 const {g,a,n}=x,was=key=>({status:choices[key]?.status??null}),mark=(key,status)=>['keuzes/'+key,{status},was(key)];
 const aside=g?asideKey(g):'',hidden=!!aside&&activities[aside]?.weg===true;
 const show=hidden?[['activiteiten/'+aside,null,{weg:true}]]:[],clear=aside&&choices[aside]?.status!==undefined?[mark(aside,null)]:[];
 if(a){
  const key=n+'_'+a.id;
  if(v!=='nee')return [mark(key,+v)];
  if(!a.id.startsWith('eigen-'))return [['activiteiten/'+(a.moved||n)+'_'+a.id,{weg:true},{weg:null}]];
  return [['activiteiten/'+a.id,null,activities[a.id]],...(g?[['activiteiten/'+aside,{weg:true},null]]:[]),...clear]
 }
 if(v==='nee')return [['activiteiten/'+aside,{weg:true},null],...clear];
 if(v==='2')return [...show,mark(aside,2)];
 const id=quickId(g);
 return [...show,...clear,['activiteiten/'+id,{dag:+g.dag,...fromGuide(g,taken)},null],mark(g.dag+'_'+id,+v)]
}
