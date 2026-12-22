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
// Eén grote foto met pijlen en een strook om uit te kiezen. De gekozen foto blijft staan als het scherm opnieuw wordt opgebouwd.
const galleries=new Map(),shownPhoto=new Map();
const photoAt=g=>Math.min(shownPhoto.get(g.bron)||0,g.fotos.length-1);
const credit=(g,i)=>'<figcaption>'+(g.fotos.length>1?'<b>'+(i+1)+' / '+g.fotos.length+'</b>':'')+'<a href="'+esc(photoPage(g.fotos[i]))+'" target="_blank" rel="noopener noreferrer">'+esc(g.fotos[i].maker)+' · '+esc(g.fotos[i].licentie)+'</a></figcaption>';
const arrows=g=>g.fotos.length<2?'':'<button type="button" class="galstep prev" data-galstep="-1" aria-label="Vorige foto">'+ico('left')+'</button><button type="button" class="galstep next" data-galstep="1" aria-label="Volgende foto">'+ico('right')+'</button>';
const altText=(g,i)=>esc(shortName(g))+(g.fotos.length>1?', foto '+(i+1)+' van '+g.fotos.length:'');
function galleryInner(g){
 const i=photoAt(g);
 return '<figure><button type="button" class="galbig" aria-label="Foto vergroten"><img src="'+esc(photoUrl(g.fotos[i],960))+'" alt="'+altText(g,i)+'" decoding="async"></button>'+arrows(g)+credit(g,i)+'</figure>'+
  (g.fotos.length>1?'<div class="galstrip" role="group" aria-label="Kies een foto">'+g.fotos.map((f,n)=>'<button type="button" data-galpick="'+n+'" aria-pressed="'+(n===i)+'" aria-label="Foto '+(n+1)+'"><img src="'+esc(photoUrl(f,330))+'" alt="" loading="lazy" decoding="async"></button>').join('')+'</div>':'')
}
export function gallery(g){
 if(!g?.fotos?.length)return '';
 galleries.set(g.bron,g);
 return '<div class="gal" data-gal="'+esc(g.bron)+'" role="group" aria-label="Foto’s van '+esc(shortName(g))+'">'+galleryInner(g)+'</div>'
}
let big=null;
function lightbox(){
 if(big)return big;
 big=document.createElement('dialog');big.className='lightbox';big.setAttribute('aria-label','Foto');document.body.append(big);
 big.addEventListener('keydown',e=>{e.stopPropagation();const step={ArrowLeft:-1,ArrowRight:1}[e.key];if(step){e.preventDefault();stepPhoto(big.dataset.gal,step)}});
 big.addEventListener('click',e=>{if(e.target===big||e.target.closest('[data-galclose]'))big.close()});
 big.addEventListener('close',()=>{big.innerHTML='';document.querySelector('.gal[data-gal="'+CSS.escape(big.dataset.gal)+'"] .galbig')?.focus({preventScroll:true})});
 return big
}
function drawLightbox(g){
 const i=photoAt(g),box=lightbox();box.dataset.gal=g.bron;
 box.innerHTML='<figure><img src="'+esc(photoUrl(g.fotos[i],1280))+'" alt="'+altText(g,i)+'" data-small="'+esc(photoUrl(g.fotos[i],960))+'">'+arrows(g)+credit(g,i)+'</figure><button type="button" class="galclose" data-galclose aria-label="Sluiten">'+ico('close')+'</button>'
}
function redrawGallery(g){
 for(const box of document.querySelectorAll('.gal[data-gal="'+CSS.escape(g.bron)+'"]')){
  if(!g.fotos.length){box.remove();continue}
  const had=box.contains(document.activeElement)&&document.activeElement,mark=had&&['data-galstep','data-galpick'].find(a=>had.hasAttribute(a)),x=box.querySelector('.galstrip')?.scrollLeft||0;
  box.innerHTML=galleryInner(g);
  const strip=box.querySelector('.galstrip'),on=strip?.querySelector('[aria-pressed=true]');
  if(strip){strip.scrollLeft=x;if(on.offsetLeft<strip.scrollLeft||on.offsetLeft+on.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=on.offsetLeft-strip.clientWidth/2+on.offsetWidth/2}
  if(had)(mark==='data-galpick'?on:mark&&box.querySelector('['+mark+'="'+had.getAttribute(mark)+'"]')||box.querySelector('.galbig'))?.focus({preventScroll:true})
 }
 if(big?.open&&big.dataset.gal===g.bron){if(!g.fotos.length)return big.close();const step=document.activeElement?.dataset?.galstep;drawLightbox(g);(step&&big.querySelector('[data-galstep="'+step+'"]')||big.querySelector('.galclose')).focus()}
}
function stepPhoto(bron,step){
 const g=galleries.get(bron);if(!g||g.fotos.length<2)return;
 shownPhoto.set(bron,(photoAt(g)+step+g.fotos.length)%g.fotos.length);redrawGallery(g)
}
document.addEventListener('click',e=>{
 const box=e.target.closest?.('[data-gal]');if(!box)return;
 const g=galleries.get(box.dataset.gal),step=e.target.closest('[data-galstep]'),pick=e.target.closest('[data-galpick]');if(!g)return;
 if(step)stepPhoto(g.bron,+step.dataset.galstep);
 else if(pick){shownPhoto.set(g.bron,+pick.dataset.galpick);redrawGallery(g)}
 else if(e.target.closest('.galbig')){drawLightbox(g);if(!big.open)big.showModal();big.querySelector('.galclose').focus()}
});
// Vegen op de grote foto, ook in het grote venster. Met twee vingers zoomen blijft gewoon werken.
let swipe=null;
document.addEventListener('touchstart',e=>{const fig=e.target.closest?.('[data-gal] figure');swipe=fig&&e.touches.length===1?{bron:fig.closest('[data-gal]').dataset.gal,x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
document.addEventListener('touchmove',e=>{if(e.touches.length>1)swipe=null},{passive:true});
document.addEventListener('touchend',e=>{
 if(!swipe)return;const t=e.changedTouches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y,bron=swipe.bron;swipe=null;
 if(Math.abs(dx)<40||Math.abs(dx)<1.4*Math.abs(dy)||(window.visualViewport?.scale||1)>1.05)return;
 if(e.cancelable)e.preventDefault();stepPhoto(bron,dx<0?1:-1)
});
document.addEventListener('error',e=>{
 const img=e.target;if(img?.tagName!=='IMG'||!img.src.startsWith('https://thumb.wikimedia.org/'))return;
 const box=img.closest('[data-gal]'),small=img.dataset.small;
 if(small){delete img.dataset.small;img.src=small;return}
 if(!box){img.remove();return}
 const g=galleries.get(box.dataset.gal);if(!g||img.closest('.galstrip')){img.remove();return}
 g.fotos=g.fotos.filter(f=>photoUrl(f,960)!==img.src);redrawGallery(g)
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
export const picks=[['nee','close','Nee','Niet voor ons'],['2','rest','Grabbelbak','Kiezen we later'],['1','bookmark','Concept','Als het uitkomt'],['0','check','Definitief','Zeker doen']];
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
