import {ico,esc} from './iconen.js';
import {readWorkbook} from './excel.js';
import {createDatabase,readTrip,shareable,stayRules} from './database.js';
import {createPrep,mergeActivities} from './voorbereiden.js';
import {PROPOSAL,tiers,picks,decide,loadGuide,practical,guideKind,rankOf,marks,tagsOf,factsOf,rideText,shortName,quickId,asideKey,pointOf,fromGuide,thumb,gallery,factChips,linkRow,story} from './gids.js';
import {WEST,tripCode,storageScope as scopeOf,buildTrip,levels,levelOf,isBooked,sourceStatus,inWest,validPoint} from './reis.js';
// Brondata staat los van de weergave. Een halte verwijst naar één locatie in reis.locations.
const $=q=>document.querySelector(q),app=$('#app'),canvas=$('#atlas'),ctx=canvas.getContext('2d',{alpha:false}),pins=$('#pins');
async function dataFile(name){
 const response=await fetch('data/'+name+'.json');
 if(!response.ok)throw Error('Kaartbestand ontbreekt');
 return response.json()
}
// West-Canada staat in data/. Elke andere reis komt uit de database en vraagt om inloggen.
const code=tripCode(),west=code===WEST,prepUrl=(screen='')=>'voorbereiden.html'+(west?'':'?reis='+code)+(screen?'#'+screen:'');
let origin=null;
async function ownTrip(){
 origin=await readTrip(code);
 if(!origin){location.replace(prepUrl());return new Promise(()=>{})}
 const [world,config]=await Promise.all([dataFile('wereld'),dataFile('kaart')]);
 origin.built=buildTrip(origin);
 return [origin.built.trip,{voorbeeld:config.voorbeeld,kaartpunten:{},gids:{camps:[],acts:[],contacts:{},campinfo:{},reserveren:{}},geografie:world.map(r=>Array.from({length:r.length/2},(_,i)=>[r[2*i],r[2*i+1]]))}]
}
const [trip,config]=await (west?Promise.all([dataFile('route'),dataFile('kaart')]):ownTrip()).catch(error=>{
 $('#intro').textContent='De kaart kon niet laden. Controleer je verbinding en vernieuw de pagina.';throw error
});
const {stages,places}=trip,{voorbeeld:example,geografie:land,gids:guideData,kaartpunten:routeOverrides}=config,locs={...trip.locations,...example.locations};
document.querySelectorAll('[data-icon]').forEach(x=>x.outerHTML=ico(x.dataset.icon));
// klein: alleen de kaart van één dag, onderaan Snel kiezen.
const tiny=new URLSearchParams(location.search).has('klein')&&parent!==window;
let D=0,S=0,F='',wide=tiny,prevDay=1,screenW,screenH,small,cam=null,box,raf=0,frame=0,base,markers=[],cap=195000;
// Eén woordenboek voor de kaart, legenda, zoekfunctie en tijdlijn.
const symbols={
 arrival:['arrival','Aankomst','flight'],departure:['departure','Terugvlucht','flight'],
 camp:['camp','Camping','night'],bed:['bed','Hotel','night'],
 walk:['walk','Wandeling','foot'],activity:['activity','Activiteit','visit'],
 boat:['boat','Bootexcursie','visit'],ferry:['ferry','Ferry','sea'],checkin:['ferry','Ferryterminal','sea'],watertaxi:['ferry','Watertaxi','sea'],
 camper:['camper','Rit','drive'],pickup:['camper','Camper ophalen','drive'],return:['camper','Camper inleveren','drive'],
 pause:['coffee','Pauze','visit'],rest:['rest','Rustmoment','visit'],task:['task','Praktisch','neutral'],
 start:['flag','Vertrek','neutral'],pin:['pin','Bestemming','neutral'],shuttle:['bus','Shuttle','bus']
};
const modeStyles={
 camper:{name:'Camper',color:'#bbf53f',dash:[],icon:'camper'},
 walk:{name:'Te voet',color:'#ffc26c',dash:[.6,6],icon:'walk'},
 ferry:{name:'Ferry',color:'#a4e7fc',dash:[8,6],icon:'ferry'},
 boat:{name:'Watertaxi',color:'#a4e7fc',dash:[8,6],icon:'ferry'},
 uber:{name:'Uber',color:'#d3bdff',dash:[],icon:'taxi'},
 transfer:{name:'Transfer',color:'#e4ede8',dash:[3,6],icon:'route'},
 shuttle:{name:'Shuttle',color:'#cfb6ff',dash:[9,5,1,5],icon:'bus'}
};
const kindOf=item=>item.kind||locs[item.id].type;
function symbolOf(item){
 const k=item.hotel?'bed':kindOf(item),[icon,label,tone]=symbols[k]||symbols.pin;
 return {icon,label,tone,k}
}
const statusOf=item=>item.status||locs[item.id].status||'Planning';
const candidate=item=>['Voorstel','Idee','Grabbelbak','Concept'].includes(statusOf(item));
function badge(icon,num){
 return ico(icon)+(num?'<small class="stopnum">'+num+'</small>':'')
}
function modeLine(mode,tag=false){
 const m=modeStyles[mode];
 return '<span class="modekey" style="--mc:'+m.color+'"><svg viewBox="0 0 30 10" aria-hidden="true"><path d="M2 5H28" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-dasharray="'+(m.dash.join(' ')||'none')+'"/></svg>'+(tag?ico(m.icon):'')+m.name+'</span>'
}
function symbolChip(k,custom){
 const [icon,label,tone]=symbols[k];
 return '<span class="symkey tone-'+tone+'"><i>'+ico(icon)+'</i>'+(custom||label)+'</span>'
}
function setKey(){
 let modes=D?[...new Set(run.segments.filter(s=>!s.open).map(s=>s.mode))]:[...new Set(visibleDays().flatMap(d=>d.overviewModes))];
 modes=['camper','ferry','walk','boat','shuttle','uber','transfer'].filter(k=>modes.includes(k));
 const contents=modes.map(m=>modeLine(m)).join('');
 $('#filters').innerHTML=D&&!inDemo()?filterUI(D):'';
 $('#filters').hidden=!D||inDemo();
 $('#key').innerHTML='<div class="keymodes">'+contents+'</div><button class="keybutton" data-action="info" aria-label="Legenda en reisgegevens" title="Legenda en reisgegevens">'+ico('legend')+'Legenda</button>';
}
function validationError(s){
 if(!s||s.schema!=='canada-roadbook/2'||!Number.isInteger(s.revision)||!s.locations||!Array.isArray(s.days)||!s.days.length)return 'Controleer het formaat van de reisgegevens.';
 const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<86&&Math.abs(p[1])<=180;
 const has=id=>Object.prototype.hasOwnProperty.call(s.locations,id);
 for(const [id,p] of Object.entries(s.locations)){
  if(!/^[a-zA-Z0-9_-]+$/.test(id)||id.startsWith('demo_')||!p.name||!Object.hasOwn(symbols,p.type)||p.pos&&!point(p.pos))return 'Controleer locatie '+id+'.';
 }
 for(let i=0;i<s.days.length;i++){
  const d=s.days[i],bad='Controleer dag '+(i+1)+'.',seen=new Set();
  if(d.day!==i+1||!d.title||!Array.isArray(d.stops)||!Array.isArray(d.other)||!d.segments?.length)return bad;
  for(const a of d.stops.concat(d.other)){
   if(!has(a.id)||typeof a.id!=='string'||seen.has(a.id)||a.kind&&!Object.hasOwn(symbols,a.kind)||a.status==='Voorbeeld')return bad+' Onbekende of dubbele stop '+a.id+'.';
   seen.add(a.id)
  }
  for(const part of d.segments){
   if(!Object.hasOwn(modeStyles,part.mode)||!Array.isArray(part.path)||part.path.length<2||part.path.some(p=>!(point(p)||typeof p==='string'&&has(p)&&point(s.locations[p].pos))))return bad+' Onvolledig traject.'
  }
 }
 if(!s.places.every(([id,n,d])=>has(id)&&s.locations[id].pos&&s.days[d-1]))return 'Controleer de bestemmingen.';
 return ''
}
const problem=west?validationError(trip):'';
const country=west?', Canada':'',centre=west?'van':'midden',ruleDay=n=>west?n:0,valuta=west?'CAD':origin.meta.valuta||'EUR';
const byCar=!west&&origin.meta.vervoer==='auto',ride=byCar?'auto':'camper';
if(byCar)modeStyles.camper.name='Auto';
if(problem){$('#intro').textContent=problem;throw Error(problem)}
function dayData(d){
 const primary=d.segments.filter(seg=>seg.overview);
 return {...d,legs:d.segments.map(seg=>seg.path),modes:d.segments.map(seg=>seg.mode),overviewLegs:primary.map(seg=>seg.path),overviewModes:primary.map(seg=>seg.mode),local:!primary.length,ferry:d.segments.findIndex(seg=>seg.mode==='ferry')}
}
let days=trip.days.map(dayData);const demoIndex=days.length+1;
const demoDay=dayData({...example.day,day:demoIndex});
const dayAt=n=>n===demoIndex?demoDay:days[n-1];
const inDemo=()=>D===demoIndex;
let demoReturn={day:0,stage:0};
function openExample(){
 if(!inDemo())demoReturn={day:D,stage:S,focus:F};
 restoreSize();if(calendar.open)calendar.close();
 D=demoIndex;F='';S=0;updateUI()
}
function exitExample(){
 if(calendar.open)calendar.close();
 const {day,stage,focus}=demoReturn;S=stage;if(day)goDay(day,focus||"");else goStage(stage)
}


const $sheet=$('#sheet'),$st=$('#stages'),$list=$('#list');
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const rad=Math.PI/180,project=([lat,lon])=>[lon+120,60-Math.asinh(Math.tan(lat*rad))/rad],pnt=x=>project(typeof x==='string'?locs[x].pos:x);
let angle=0,cos=1,sin=0;
function rot([x,y]){return [x*cos-y*sin,y*cos+x*sin]}
function unrot([x,y]){return [x*cos+y*sin,-x*sin+y*cos]}
const xy=([x,y])=>{let [a,b]=rot([x-cam.x,y-cam.y]);return [a*cam.s+box.x,b*cam.s+box.y]};
const onmap=k=>xy(pnt(k)),asWorld=([x,y])=>{let [a,b]=unrot([(x-box.x)/cam.s,(y-box.y)/cam.s]);return [a+cam.x,b+cam.y]};
const terrain=new Image();if(west)terrain.src='assets/terrain.webp';terrain.onload=()=>schedule();
let outline=new Path2D();
for(const ring of land){for(let i=0;i<ring.length;i++){const [x,y]=pnt(ring[i]);if(i)outline.lineTo(x,y);else outline.moveTo(x,y)}outline.closePath()}
let over=[...days,demoDay].map(d=>(d.overviewLegs||d.legs).map(l=>l.map(pnt)));
let legs=[...days,demoDay].map(d=>d.legs.map(l=>l.map(pnt)));
const basemapNames=!west?[]:[
 ['BRITISH COLUMBIA',52.34,123.4,-.14,0,.53],['ALBERTA',52.46,114.65,0,0,.6],['WASHINGTON',48.15,120.8,0,0,.46],['PACIFIC OCEAN',48.1,125.35,-.28,0,.48],
 ['VANCOUVER ISLAND',49.06,124.59,.66,1.9,.45],['COAST MOUNTAINS',50.72,124.58,-.86,1.5,.4],['ROCKY MOUNTAINS',51.72,116.05,.9,2.4,.51],
 ['Vancouver',49.28,123.12,0,1.5],['Nanaimo',49.17,123.94,0,1.65],['Sidney',48.65,123.4,0,3],['Squamish',49.7,123.15,0,2.1],['Pemberton',50.32,122.81,0,2.1],['Lillooet',50.69,121.94,0,2.1],
 ['Kamloops',50.67,120.33,0,1.45],['Kelowna',49.88,119.49,0,1.5],['Clearwater',51.65,120.04,0,1.8],['Golden',51.3,116.96,0,1.9],['Field',51.39,116.49,0,6],['Banff',51.177,115.57,0,3],['Jasper',52.88,118.08,0,3],['Whistler',50.115,122.957,0,3],
 ['Calgary',51.05,114.07,0,1.2],['Hope',49.38,121.44,0,1.9],['Chilliwack',49.16,121.95,0,3],['Port Alberni',49.245,124.81,0,2.5],['Richmond',49.168,123.14,0,3],['STANLEY PARK',49.301,123.141,0,80,.48],['DOWNTOWN',49.28,123.12,0,80,.48],['VICTORIA',48.428,123.356,0,42,.49],['VANCOUVER ISLAND',49.32,125.79,.44,5,.45],['Howe Sound',49.515,123.329,-.65,5]
];
// Gestileerde waterlopen en meren. Deze illustratie is geen hoogte- of wegenkaart.
const waters=!west?[]:[
[2.2,'54.15,122.9 53.91,122.76 53.54,122.73 53.22,122.41 52.96,122.5 52.64,122.46 52.14,122.25 51.82,122.28 51.58,122.17 51.28,122.23 51.04,121.9 50.7,121.93 50.47,121.77 50.22,121.58 49.98,121.49 49.72,121.43 49.56,121.42 49.39,121.43 49.26,121.72 49.18,121.98 49.15,122.24 49.18,122.6 49.21,122.86 49.175,123.01 49.12,123.19'],
[1.2,'50.22,121.58 50.51,121.25 50.71,121.28 50.76,121.03 50.71,120.8 50.69,120.36 50.84,120.31 51.1,120.19 51.33,120.21 51.65,120.04 51.61,119.6 52.12,119.29'],
[3,'50.725,120.91 50.738,120.75 50.71,120.56 50.698,120.47'],[3.5,'50.26,119.52 50.097,119.462 49.88,119.5 49.84,119.618 49.77,119.74 49.701,119.72 49.61,119.62 49.507,119.6'],
[2.4,'50.75,119.31 50.85,119.34 50.81,119.53 50.88,119.55 50.969,119.43 50.865,119.31 50.87,119.12 50.83,118.98 50.99,119.18 51.07,119.1'],
[2.5,'50.98,118.22 50.57,117.95 50.25,117.81 50.11,117.92 49.78,118.1 49.36,117.78'],
[2.3,'50.33,115.85 50.65,116.05 51.06,116.59 51.29,116.98 51.54,117.2 51.76,117.55 52.08,118.23 52.14,118.43 51.74,118.52 51.51,118.33 51.29,118.47 50.98,118.22'],
[2.7,'49.59,121.965 49.47,121.81 49.31,121.78'],[1.7,'49.21,125.41 49.14,125.51 49.11,125.585 49.06,125.575'],[1.6,'49.295,124.95 49.265,125.023 49.255,124.913'],
[1.6,'49.18,123.02 49.21,123.09 49.201,123.185 49.22,123.216'],[1.35,'49.215,123.167 49.207,123.141 49.199,123.114 49.206,123.038 49.205,122.987'],
[1.65,'49.421,123.24 49.508,123.254 49.563,123.238 49.629,123.215 49.672,123.184 49.691,123.166'],
[1.1,'48.436,123.378 48.445,123.388 48.458,123.411'],
[1.1,'51.45,116.18 51.37,116.11 51.28,115.94 51.22,115.76 51.17,115.57 51.07,115.33 51.04,114.1'],
[2.5,'51.246,115.501 51.255,115.437 51.287,115.33 51.285,115.207'],
[1.8,'52.727,117.646 52.675,117.57 52.59,117.45'],[1.4,'52.873,117.811 52.84,117.75'],
[1.2,'52.21,117.225 52.43,117.57 52.67,117.9 52.878,118.073 53.044,117.91 53.316,117.66'],
[1.9,'50.69,121.975 50.704,122.089 50.713,122.29'],[1.9,'50.246,122.596 50.164,122.539 50.126,122.481'],
[1.5,'49.115,120.855 49.101,120.839 49.11,120.824'],[2.1,'50.143,122.948 50.172,122.909'],
[2,'51.417,116.215 51.406,116.235'],[1.4,'51.329,116.181 51.318,116.19'],
[2.3,'51.443,116.54 51.451,116.529'],[2.3,'51.661,116.46 51.676,116.461'],[1.5,'51.721,116.518 51.74,116.503']
].map(([w,s])=>[w,s.split(' ').map(aa=>{const [la,lo]=aa.split(',').map(Number);return project([la,-lo])})]);
const visibleDays=()=>D?[dayAt(D)]:days.slice(stages[S][1]-1,stages[S][2]);
const planned=()=>D?(run&&run.n===D?run.pins:dayAt(D).stops).concat(dayAt(D).other):[];
const inStage=d=>d>=stages[S][1]&&d<=stages[S][2];
function resize(){if(bookOpen)return;
 screenW=app.clientWidth;screenH=app.clientHeight;small=matchMedia('(max-width:760px),(max-aspect-ratio:9/11)').matches&&!(screenH<=490&&screenW>screenH);
 const ratio=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(screenW*ratio);canvas.height=Math.round(screenH*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
 setBox();fit(false)
}
function setBox(){
 const w=screenW,h=screenH,nav=$('header').getBoundingClientRect().bottom,foot=D?0:$st.getBoundingClientRect().top;
 let l,r,t,b;
 if(small){
  l=14;r=w-14;t=D?nav+4:Math.max($('#intro').getBoundingClientRect().bottom+12,.32*h);
  const inset=typeof getComputedStyle==='function'?parseFloat(getComputedStyle($sheet).paddingBottom)||0:0;
  const sheetEdge=(app.classList.contains('small')?h-147:h*(h<=740&&w<=760?.48:.51))-inset;
  b=D?sheetEdge-31:foot-37;
  if(app.classList.contains('expanded'))b=h*.54-6
 }else{
  l=D?$sheet.getBoundingClientRect().right+18:w*(wide?.04:.374);r=w-Math.max(58,w*.057);
  t=nav+5;b=D?h-62:foot-42
 }
 if(tiny){box={l:24,r:w-62,t:26,b:h-40};box={...box,x:(w-38)/2,y:(box.t+box.b)/2,w:w-86,h:h-66};angle=0;cos=1;sin=0;return}
 if(small&&D&&!app.classList.contains('expanded'))b-=23;
 if(wide){l=small?15:w*.04;t=nav+3;b=h-(small?82:75);r=small?w-15:w*.94}
 box={l,r,t,b,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t};
 angle=small&&!D&&!S?-rad*clamp((box.h/box.w-.78)*56,0,29):0;cos=Math.cos(angle);sin=Math.sin(angle);
 $('.compass').style.transform='rotate('+angle+'rad)'
}
function fitCalc(){
 let pts=[];
 for(const d of visibleDays()){
  if(!D&&d.local)continue;
  if(D){for(const seg of run.segments){for(const a of lineFor(seg))pts.push(a)}}
  else pts.push(...over[d.day-1].flat());
  if(D)for(const obj of planned())if(alignPoint(obj.id))pts.push(pnt(alignPoint(obj.id)))
 }
 if(tiny&&F&&alignPoint(F))pts.push(pnt(alignPoint(F)));
 if(!pts.length)pts=D?[pnt(ruleDay(D)===35?'yvr':centre)]:visibleDays().flatMap(d=>legs[d.day-1].flat());
 if(!pts.length)pts=[pnt(centre)];
 if(D&&pts.length===1){const [x,y]=pts[0];pts.push([x-.013,y-.009],[x+.013,y+.009])}
 let a=Infinity,b=-Infinity,c=Infinity,e=-Infinity;
 for(const p of pts){let [x,y]=rot(p);a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);e=Math.max(e,y)}
 const dx=b-a,dy=e-c,mx=small?(D?35:30):(D?76:67),my=small?(D?43:24):46;
 let s=Math.min(Math.max(120,box.w-2*mx)/Math.max(dx,.009),Math.max(90,box.h-2*my)/Math.max(dy,.009),D?21000:24000);
 let [x,y]=unrot([(a+b)/2,(c+e)/2]);return {x,y,s}
}

// Op het startscherm blijft de hele reis het kleinste zoomniveau.
// Werk in gedraaide schermassen zodat dezelfde grenzen gelden op een telefoon.
function boundMap(next){
 if(!base||!box)return next;
 if(D)return {...next,s:clamp(next.s,Math.min(base.s*.65,75),cap)};
 const s=clamp(next.s,base.s,Math.min(cap,base.s*42));
 if(s<=base.s*1.00001)return {...base};
 const [u,v]=rot([next.x-base.x,next.y-base.y]);
 const slack=1/base.s-1/s,dx=slack*(box.w/2-(small?16:44)),dy=slack*(box.h/2-(small?14:28));
 const [x,y]=unrot([clamp(u,-dx,dx),clamp(v,-dy,dy)]);
 const out={x:base.x+x,y:base.y+y,s};
 // Blijf bij sterk inzoomen binnen een schermbreedte van het gekozen traject.
 if(s>base.s*1.4){
  const rx=box.w*.39/s,ry=box.h*.39/s;
  let nearest=Infinity,nx=0,ny=0;
  for(const d of visibleDays()){
   const lines=over[d.day-1];
   for(const path of lines){
    let prev=null;
    for(const pos of path){
     const p=rot([pos[0]-out.x,pos[1]-out.y]),bx=p[0]/rx,by=p[1]/ry;
     if(prev){
      const vx=prev[0]-bx,vy=prev[1]-by,f=clamp(-(bx*vx+by*vy)/(vx*vx+vy*vy||1),0,1);
      const ax=bx+f*vx,ay=by+f*vy,dist=ax*ax+ay*ay;
      if(dist<=1)return out;
      if(dist<nearest){nearest=dist;nx=ax;ny=ay}
     }
     prev=[bx,by]
    }
   }
  }
  if(Number.isFinite(nearest)){
   const factor=1-1/Math.sqrt(nearest);
   const shift=unrot([nx*rx*factor,ny*ry*factor]);
   out.x+=shift[0];out.y+=shift[1]
  }
 }
 return out
}
function drawCourse(used,left,right,top,bottom){
 if(!D&&cam.s<base.s*1.34)return;
 const tracks=D?run.segments.map((seg,i)=>[lineFor(seg),seg.mode,i]):visibleDays().filter(d=>!d.local&&!d.transfer).flatMap(d=>over[d.day-1].map((p,i)=>[p,d.overviewModes[i],d.day]));
 const placed=[],gap=small?106:144;
 const inside=(x,y)=>x>left+10&&x<right-10&&y>top+12&&y<bottom-12;
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.setLineDash([]);
 for(const [ps,mode,index] of tracks){
  if(ps.length<2)continue;
  const color=modeStyles[mode].color;
  // De pijl volgt de tangent van de zichtbare lijn, ook als beide stops buiten beeld vallen.
  let acc=0,drawn=0,last=xy(ps[0]);
  for(let i=1;i<ps.length;i++){
   const end=xy(ps[i]),[x,y]=last;last=end;
   const vx=end[0]-x,vy=end[1]-y,len=Math.hypot(vx,vy);if(!len)continue;
   if(Math.min(x,end[0])>right||Math.max(x,end[0])<left||Math.min(y,end[1])>bottom||Math.max(y,end[1])<top){acc=0;continue}
   const tx=vx/len,ty=vy/len;let start=0,stop=len;
   if(Math.abs(tx)>1e-8){const a=(left-x)/tx,b=(right-x)/tx;start=Math.max(start,Math.min(a,b));stop=Math.min(stop,Math.max(a,b))}
   if(Math.abs(ty)>1e-8){const a=(top-y)/ty,b=(bottom-y)/ty;start=Math.max(start,Math.min(a,b));stop=Math.min(stop,Math.max(a,b))}
   if(stop<=start)continue;
   let at=start+Math.max(0,(drawn?gap:36)-acc);
   for(;at<=stop;at+=12){
    const px=x+tx*at,py=y+ty*at,rect=[px-9,py-9,px+9,py+9];
    if(!inside(px,py)||used.some(r=>overlaps(r,rect))||placed.some(([a,b,k])=>Math.hypot(px-a,py-b)<(k===index?gap-4:38)))continue;
    ctx.save();ctx.translate(px,py);ctx.rotate(Math.atan2(vy,vx));
    ctx.beginPath();ctx.moveTo(-4.6,-5);ctx.lineTo(2.4,0);ctx.lineTo(-4.6,5);
    ctx.strokeStyle='#041912';ctx.lineWidth=6.6;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=3.1;ctx.stroke();ctx.restore();
    placed.push([px,py,index]);used.push(rect);drawn++;acc=0;start=at;at+=gap-12
   }
   acc+=stop-start
  }
 }
 ctx.restore()
}
function flagFor(a,used,l,r,t,b){
 if(!a.day)return '';
 const origin=a.cls.includes('origin4'),end=a.cls.includes('destination4');
 if(!origin&&!end)return '';
 const both=origin&&end,half=both?42:25,off=a.sz+14,side=a.sz+half+7;
 for(const [dx,dy] of [[0,-off],[0,off],[-side,0],[side,0],[-13,-off],[13,-off],[-13,off],[13,off],[-side,-14],[side,-14],[-side,14],[side,14]]){
  const y=a.y+dy,x=a.x+dx,rect=[x-half,y-10,x+half,y+10];
  if(x-half<l||x+half>r||y<t+10||y>b-10||used.some(v=>overlaps(v,rect)))continue;
  used.push(rect);return '<span style="--dx:'+dx+'px;--dy:'+dy+'px" class="stopFlag5 '+(origin?'start5':'end5')+'">'+(both?'Start + eind':origin?'Start':'Eind')+'</span>'
 }
 return ''
}

function fly(to,animate=true){
 if(!D)to=boundMap(to);
 cancelAnimationFrame(raf);
 if(!cam||!animate||!motion()){cam={...to};draw();return}
 let t0=performance.now(),from={...cam},n=Math.abs(Math.log(to.s/from.s));
 const step=t=>{
  let p=clamp((t-t0)/(n>1?530:325),0,1),v=1-(1-p)**3;
  const s=from.s*(to.s/from.s)**v;
  let m=n>.001?(1-from.s/s)/(1-from.s/to.s):v;
  cam={s,x:from.x+(to.x-from.x)*m,y:from.y+(to.y-from.y)*m};
  draw();if(p<1)raf=requestAnimationFrame(step)
 };raf=requestAnimationFrame(step)
}
function fit(anim=true){setBox();base=fitCalc();let to={...base};
 // Het kaartje bij Snel kiezen houdt de hele route met de activiteit in beeld.
 if(tiny){fly(to,anim);return}
 if(F&&alignPoint(F)){
 let [x,y]=pnt(alignPoint(F));to={x,y,s:Math.min(cap,Math.max(to.s*2.35,Math.min(1900,to.s*6)))}
}
 // Een voorstel staat samen met het dichtstbijzijnde stuk van de route in beeld. Zo zie je meteen of het op de weg ligt.
 const near=D&&F&&offRoute(F);
 if(near){const [[a,c],[b,e]]=near;to={x:(a+b)/2,y:(c+e)/2,s:clamp(Math.min(Math.max(80,box.w-130)/Math.max(.0005,Math.abs(b-a)),Math.max(70,box.h-120)/Math.max(.0005,Math.abs(e-c))),base.s,Math.min(cap,Math.max(base.s*5,1300)))}}
 fly(to,anim)}
function zoom(f,pt=[box.x,box.y],anim=false){
 const center=asWorld(pt),s=clamp(cam.s*f,Math.max(12,base.s*.52>75?75:base.s*.52),cap);
 let [dx,dy]=unrot([(pt[0]-box.x)/s,(pt[1]-box.y)/s]);fly({x:center[0]-dx,y:center[1]-dy,s},anim)
}
function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(cam)draw()})}
function runPath(ps,curve=true){
 let a=ps.map(xy);ctx.beginPath();ctx.moveTo(...a[0]);
 for(let i=1;i<a.length;i++){
  const p=a[i-1],q=a[i];if(!curve){ctx.lineTo(...q);continue}
  const b=a[i-2]||p,e=a[i+1]||q;
  ctx.bezierCurveTo(p[0]+(q[0]-b[0])*.13,p[1]+(q[1]-b[1])*.13,q[0]-(e[0]-p[0])*.13,q[1]-(e[1]-p[1])*.13,...q)
 }
}
function drawLand(){
 const s=cam.s,w=screenW,h=screenH;
 ctx.fillStyle='#0a2129';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(box.x,box.y);ctx.rotate(angle);ctx.scale(s,s);ctx.translate(-cam.x,-cam.y);
 ctx.lineWidth=1.1/s;ctx.strokeStyle='#98c8ac8c';ctx.fillStyle='#122e23';ctx.fill(outline);ctx.stroke(outline);
 ctx.clip(outline);
 if(terrain.naturalWidth){
  ctx.globalAlpha=clamp(1.42-s/740,.22,1);ctx.drawImage(terrain,-12.5,-10,24,20);
  if(s>220&&s<480){
   ctx.globalAlpha=clamp((s-220)/460,.01,.64);
   const detail=Math.pow(2,Math.floor(Math.log2(s/185)));
   const cw=24/detail,ch=20/detail;
   let [px,py]=asWorld([0,0]),[ex,ey]=asWorld([w,h]);
   for(let i=Math.floor(px/cw);i<=Math.floor(ex/cw);i++)for(let j=Math.floor(py/ch);j<=Math.floor(ey/ch);j++)ctx.drawImage(terrain,i*cw,j*ch,cw,ch)
  }
  ctx.globalAlpha=1
 }
 ctx.restore();
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const [size,points] of (s>900?[]:waters)){
  if(s<380&&Math.abs(points[0][0]-points[points.length-1][0])+Math.abs(points[0][1]-points[points.length-1][1])<.125)continue;
  runPath(points);ctx.lineWidth=clamp(size*Math.pow(s/104,.5),.64,size*7);ctx.strokeStyle=size>1.55?'#19515bb3':'#27636e80';ctx.stroke()
 }
 // Graticule
 let inc=2/Math.pow(2,Math.max(0,Math.floor(Math.log2(s/60)))),x0=asWorld([-h/2,-h/2]),x1=asWorld([w+h/2,h+h/2]);
 ctx.lineWidth=.55;ctx.strokeStyle='#d3e6cf16';ctx.beginPath();
 for(let tx=Math.ceil(x0[0]/inc)*inc;tx<x1[0];tx+=inc){ctx.moveTo(...xy([tx,x0[1]-20]));ctx.lineTo(...xy([tx,x1[1]+20]))}
 for(let ty=Math.ceil(x0[1]/inc)*inc;ty<x1[1];ty+=inc){ctx.moveTo(...xy([x0[0]-20,ty]));ctx.lineTo(...xy([x1[0]+20,ty]))}ctx.stroke()
}
function route(){
 if(D){routeOnDay();return}
 const show=D?dayAt(D):null;
 const relevant=d=>D?d===D:inStage(d);
 const flat=[];
 for(const d of (D?[show]:days)){
  if((d.local||d.transfer)&&d.day!==D)continue;
  if(D&&d.day!==D)continue;
  if(S&&!D&&!relevant(d.day)&&cam.s/base.s>2)continue;
  over[d.day-1].forEach((line,i)=>flat.push([line,d.overviewModes[i],relevant(d.day),d.day,false]));
 }
 flat.sort((a,b)=>a[2]-b[2]);
 const sw=small?2.45:3.25;
 for(let pass=0;pass<2;pass++)for(const [line,mode,on,dd,actual] of flat){
  const paint=modeStyles[mode];
  if(!on&&pass===0)continue;
  runPath(line,!actual&&!D&&cam.s<380);
  if(!pass){ctx.lineWidth=sw+3;ctx.strokeStyle='#071308b0';ctx.stroke();continue}
  ctx.lineWidth=on?(mode==='walk'?sw+.55:mode==='transfer'?sw-.35:sw):1.55;
  ctx.strokeStyle=on?paint.color:'#e3f3d54a';
  ctx.setLineDash((!actual&&cam.s>=340&&mode==='camper'?[8,5]:paint.dash).map(v=>small?v*.8:v));
  if(on){ctx.shadowColor=paint.color+'62';ctx.shadowBlur=6}
  ctx.stroke();ctx.shadowBlur=0;ctx.setLineDash([])
 }
 if(!D&&!S&&cam.s/base.s<1.34&&!small){
  for(const [d,n] of [[12,8],[13,7],[16,13],[22,7],[31,8],[32,7],[5,11]]){
   const ps=over[d-1]?.[0];if(!ps?.[n])continue;const a=xy(ps[n-1]),b=xy(ps[n]);
   if(Math.hypot(b[0]-a[0],b[1]-a[1])<10)continue;
   ctx.save();ctx.translate((a[0]+b[0])/2,(a[1]+b[1])/2);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));ctx.beginPath();ctx.moveTo(-2.6,-4);ctx.lineTo(2,0);ctx.lineTo(-2.6,4);ctx.lineWidth=4.8;ctx.strokeStyle='#092011';ctx.stroke();ctx.strokeStyle='#d2ff73';ctx.lineWidth=2.4;ctx.stroke();ctx.restore()
  }
 }
}
// In het kaartje bij Snel kiezen beweegt één vinger pas de kaart als je hebt ingezoomd. Anders scrol je de pagina.
const zoomedIn=()=>!!cam&&!!base&&cam.s>base.s*1.03;
function draw(){if(bookOpen)return;if(tiny)app.classList.toggle('zoomed',zoomedIn());drawLand();drawVictoria();drawStreets();route();drawNear();roadCredit();labelMap()}


const actById=new Map(guideData.acts.map(a=>[String(a[0]),a]));
const storageScope=scopeOf(code),db=createDatabase(storageScope,{data:(kind,rows)=>databaseData(kind,rows),state:()=>{composeVault();databasePanel()}},{reis:code,extra:west?['activiteiten']:['activiteiten','plekken','dagen']});
const activityKeys=new Set(['walk','boat','activity']);
const geoDistance=([a,b],[c,d])=>12742*Math.asin(Math.min(1,Math.hypot(Math.sin((c-a)*Math.PI/360),Math.sqrt(Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180))*Math.sin((d-b)*Math.PI/360))));
const fixedPoint=west?inWest:validPoint;
const routeKey=(d,id)=>d+'_'+id;
function modalPage(title,html){
 $('#modalTitle').textContent=title;$('#searchbar').hidden=$('#days').hidden=true;$('#info').hidden=false;$('#info').innerHTML=html;
 if(!calendar.open)calendar.showModal();calendar.scrollTop=0
}
let bookOpen=false;
let vault=null,loadedFrom='',fileVault=null;
// Gedeelde gegevens uit de database. Een geladen bestand gaat voor zolang dit tabblad open blijft.
const shared={planning:null,stays:{},choices:{},activities:{}};
function stayRow(n,id){
 const own=fileVault?.stays?.[n],online=shared.stays[n];
 const row={...(online?.id===id?online:null),...(own?.id===id?Object.fromEntries(Object.entries(own).filter(([,v])=>v!=='')):null)};
 return row.id?row:null
}
function composeVault(){
 const p=shared.planning;
 vault=fileVault||(p&&p.version===trip.revision?{schema:'west-canada/1',stays:{},notes:{},...p}:null);
 dateStart=vault?Date.parse(vault.start+'T12:00:00Z'):NaN;today=vault?todayNumber():0;
 $('#openGuide').classList.toggle('loaded',!!vault||db.state==='aan');$('#openGuide span').textContent=fileVault?'Privé aan':db.state==='aan'?'Gedeeld':'Privé'
}

const bookModel={
 camp:n=>guideData.camps.find(c=>c[0]<=n&&c[1]>n),
 place:c=>c[3],status:c=>shared.stays[c[0]]?.status||'Open'
};
function guideMap(n,id){calendar.close();goDay(n,id)}
function privateNotes(n){
 const note=vault?.notes?.[n];
 return note?'<div class="tripnotice privateNote"><strong>Privé · Dag '+n+'</strong><p>'+esc(note)+'</p></div>':''
}
function databasePanel(){
 const box=$('#dbPanel');if(!box)return;
 const button=(id,text)=>'<button class="projectlink" id="'+id+'">'+text+'</button>',st=db.state;
 const count=fileVault?shareable(fileVault):null;
 let html='<div class="overline">Samen plannen</div>';
 if(st==='aan')html+='<h3>Gedeelde planning actief</h3><p>Ingelogd als '+esc(db.email)+'. Jullie zien allebei dezelfde planning.'+(db.unsaved?' Er wachten nog wijzigingen op verbinding.':'')+'</p>'+
  (shared.planning&&shared.planning.version!==trip.revision?'<p class="tripnotice">De gedeelde reisdatums horen bij een andere kaartversie. Laad het actuele werkboek en deel het opnieuw.</p>':'')+
  (count?'<div class="tripnotice"><strong>Geladen bestand delen</strong><p>Online komen: de startdatum, '+Object.keys(count.planning.times).length+' tijden, '+Object.keys(count.planning.statuses).length+' activiteitstatussen, '+Object.keys(count.planning.notes).length+' dagnotities en de boekingen van '+Object.keys(count.stays).length+' verblijven. Dit vervangt de gedeelde waarden.</p><p>'+(count.held?'<b>'+count.held+(count.held===1?' waarde blijft':' waarden blijven')+' op dit apparaat</b>, omdat er mogelijk een naam, kaartnummer of ongeldige waarde in staat.':'Er zijn geen persoonlijke gegevens herkend.')+' Controleer vrije tekst zelf op namen en adressen.</p><button class="trackbtn" id="dbShare">Deel deze gegevens</button></div>':'')+'<button class="projectlink" data-action="prep">Naar Voorbereiden '+ico('right')+'</button>'+(db.outdated?'<p class="tripnotice">Publiceer de nieuwste toegangsregels in Firebase om activiteiten en taken te bewaren.</p>':'')+button('dbOut','Uitloggen op dit apparaat');
 else if(st==='geen')html+='<h3>Nog geen toegang</h3><p>'+esc(db.message)+' Voeg '+esc(db.email)+' in Firebase toe aan de verzameling leden.</p>'+button('dbRetry','Opnieuw proberen')+button('dbOut','Uitloggen');
 else if(st==='laden')html+='<h3>Verbinden…</h3><p>De gedeelde planning wordt geladen.</p>';
 else html+='<h3>Plan met z’n tweeën</h3><p>'+(db.message?esc(db.message):'Log in om statussen, prijzen en reisdatums op al jullie apparaten te delen.')+'</p>'+(st==='fout'?button('dbRetry','Opnieuw proberen'):'<button class="projectlink" id="dbIn"'+(db.ready?'':' disabled')+'>Inloggen met Google</button>');
 box.innerHTML=html+'<p id="dbMsg" role="status"></p>';
 $('#dbIn')?.addEventListener('click',()=>db.login());$('#dbRetry')?.addEventListener('click',()=>db.retry());
 $('#dbOut')?.addEventListener('click',()=>{if(!db.unsaved||confirm('Er zijn wijzigingen die nog niet online staan. Die gaan verloren als je nu uitlogt.'))db.logout()});
 $('#dbShare')?.addEventListener('click',async e=>{
  e.target.disabled=true;$('#dbMsg').textContent=navigator.onLine?'Bezig met delen…':'Geen verbinding. Delen gaat verder zodra je online bent.';
  let text='De gegevens zijn gedeeld.';
  try{await db.share(fileVault)}catch{text='Delen is niet gelukt. Er is niets gewijzigd.';e.target.disabled=false}
  if($('#dbMsg'))$('#dbMsg').textContent=text
 })
}
function openMenu(){
 modalPage('Reisgegevens','<section class="stayInfo"><div id="dbPanel"></div>'+(!west?'':'<div class="overline fileHead">Alleen in dit tabblad</div><h3>'+(fileVault?'Privéweergave actief':'Eigen bestand')+'</h3>'+(fileVault?'<p class="tripnotice">'+esc(loadedFrom)+' · Kies na wijzigingen opnieuw het actuele werkboek.</p>':'')+'<p>Kies het actuele Excel-bestand of een privé-JSON voor reisdatums, tijden, boekingen en dagnotities. Het bestand blijft in het geheugen van dit tabblad, tenzij je het hierboven deelt. Vernieuw om te wissen.</p><input type="file" id="localFile" accept=".xlsx,.json" aria-label="Kies privébestand"><p id="fileStatus" role="status"></p>'+(fileVault?'<button class="projectlink" id="snapshot">Privé-JSON downloaden</button><button class="projectlink" id="forget">Bestand sluiten</button>':'')+'')+'<button class="projectlink" data-action="info">Kaart en legenda</button></section>');
 databasePanel();if(!db.ready)db.load();
 $('#snapshot')?.addEventListener('click',()=>{
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(fileVault,null,2)],{type:'application/json'}));
  link.href=url;link.download='reis-prive.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 });
 $('#forget')?.addEventListener('click',()=>location.reload());
 if($('#localFile'))$('#localFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   if(file.size>15000000)throw Error();
   const v=/[.]xlsx$/i.test(file.name)?await readWorkbook(file,trip):JSON.parse(await file.text());
   if(Object.keys(v.stays||{}).length!==trip.days.filter(d=>stayFor(d.day)?.first===d.day).length)throw Error();
   for(const c of guideData.camps)if(v.stays?.[c[0]]?.name!==c[3])throw Error();
   if(v.schema!=='west-canada/1'||!/^\d{4}-\d{2}-\d{2}$/.test(v.start)||!Number.isFinite(Date.parse(v.start))||!v.stays)throw Error();
   for(const [k,row] of Object.entries(v.stays)){
    const stay=stayFor(+k);
    if(!stay||stay.first!==+k||stay.id!==row.id||stay.last+1!==row.end||Object.values(row).some(x=>!['number','string'].includes(typeof x)))throw Error();
   }
   for(const fields of [v.times,v.statuses,v.notes])if(Object.values(fields||{}).some(x=>typeof x!=='string'))throw Error();
   if(!e.target.isConnected||!calendar.open)return;
   if(v.version!==trip.revision)throw Error();
   loadedFrom=(/[.]xlsx$/i.test(file.name)?'Excel':'JSON-momentopname')+' geladen om '+new Date().toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});fileVault=v;composeVault();
   recalculate();updateUI(false);if(db.state==='aan')openMenu();else{calendar.close();$('#info').replaceChildren()}
  }catch{if($('#fileStatus'))$('#fileStatus').textContent='Dit bestand past niet bij de route. Controleer de versie en de verblijfsdagen.'}
 }
}
function campFacts(s){
 const info=!s.changed&&!s.replaced&&guideData.campinfo[s.id];if(!info)return '';
 return '<div class="stayGrid5 campfacts">'+info.facts.map(([k,v])=>'<div class="fact5"><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div><a class="openlink" href="'+esc(info.url)+'"'+extAttrs+'>Officiële pagina '+ico('out')+'</a>'
}
function reservationPanel5(s){
 const row=stayRow(s.first,s.id),contact=!s.replaced&&guideData.contacts[s.first];
 const item=(k,v)=>v?'<div class="fact5 privateNote"><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>':'';
 let out=contact?'<div class="contact5"><div class="lead5">'+esc(contact[2])+'</div>'+(contact[0]?'<a href="tel:'+contact[0].replaceAll(' ','')+'">'+esc(contact[0])+'</a> ':'')+(contact[1]?'<a href="mailto:'+esc(contact[1])+'">'+esc(contact[1])+'</a>':'')+'</div>':'';
 if(!row||s.changed)return out;
 const deadline=row.deadline?new Date(row.deadline+'T12:00:00Z').toLocaleDateString('nl-NL',{timeZone:'UTC'}):'';
 return '<div class="stayGrid5">'+item('Status',row.status)+item('Betaalstatus',row.paid)+item('Check-in',row.checkIn)+item('Check-out',row.checkOut)+item('Boekingsnummer',row.ref)+item('Plaats',row.site)+item('Bedrag',row.fee?valuta+' '+row.fee:'')+item('Annuleren t/m',deadline)+'</div>'+item('Voorwaarden',row.cancel)+item('Details',row.info)+out
}

// De bron is onveranderd. Deze afgeleide weergave bevat alleen wat op de kaart zichtbaar mag zijn.
const sourceDays=trip.days.map(d=>({...d})),modeChoices=west?tiers:levels;
let choice=0;
try{const k=+localStorage.getItem(storageScope+'filter');if(modeChoices[k])choice=k}catch{}

for(const [id,p] of Object.entries(routeOverrides)){
 const old=locs[id];if(old&&old.pos&&old.pos[0]===p[0]&&old.pos[1]===p[1])locs[id]={...old,pos:p.slice(2)}
}
const directions=(points,type='driving')=>{
 if(points.length<2)return '';
 const addr=p=>encodeURIComponent((typeof p==='string'?locs[p].pos:p).slice(0,2).join(','));
 return 'https://www.google.com/maps/dir/?api=1&origin='+addr(points[0])+'&destination='+addr(points.at(-1))+'&travelmode='+type+(points.length>2?'&waypoints='+points.slice(1,-1).map(addr).join('%7C'):'')
};
const statusStore=storageScope+'statuses',ownStatus=Object.create(null);
try{for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem(statusStore)||'{}')))if(/^\d+_[\w-]+$/.test(k)&&levels[v])ownStatus[k]=v}catch{}
// Een voorstel is nog niet beoordeeld. De andere drie statussen zijn een bewuste keuze.
const tierOf=s=>statusOf(s)==='Voorstel'?PROPOSAL:levelOf(statusOf(s));
const undoList=[];
function setStatus(level,button){
 const id=button.dataset.id,n=D,item=findItem(n,id);if(!item)return;
 const g=guideFor(item),loose=id.startsWith('gids-'),online=db.state==='aan',was=tierOf(item);
 if((loose||level==='nee')&&!online){openMenu();return}
 if(loose&&['0','1'].includes(level)&&!pointOf(g)){addIdea(g);return}
 // Een volgende tik gaat door met het volgende voorstel van deze dag.
 const list=dayAt(n).other.map(o=>o.id),next=was===PROPOSAL&&choice===PROPOSAL?list.slice(list.indexOf(id)+1).concat(list.slice(0,list.indexOf(id))).find(k=>k!==id&&tierOf(findItem(n,k))===PROPOSAL)||'':level==='nee'?'':id;
 if(online){
  const step=decide({g,a:loose?null:{id,moved:item.moved},n},level,{choices:shared.choices,activities:shared.activities,taken:name=>dayAt(n).stops.some(s=>locs[s.id].name===name)});
  undoList.push({step,n,id});F=next;applyStep(step);
  toast((picks.find(p=>p[0]===level)[2])+': '+(locs[id].short||locs[id].name),true)
 }else{
  ownStatus[routeKey(n,id)]=+level;db.choose('keuzes/'+routeKey(n,id),{status:+level});F=next;
  try{localStorage.setItem(statusStore,JSON.stringify(ownStatus))}catch{alert('De status blijft alleen bewaard zolang dit venster open is.')}
 }
 if(next===id){ensureVisible(n,id);recalculate()}else recalculate();if(F&&!inDay(F))F='';updateUI(!!next&&next!==id)
}
function undoStatus(){
 const u=undoList.pop();if(!u)return;
 applyStep(u.step.map(([path,,was])=>[path,was]));if(u.time){savePlanning('times',u.time[0],u.time[2]);savePlanning('times',u.time[1],'')}
 if(D&&D!==u.n){goDay(u.n)}toast('Teruggezet');if(D===u.n){F='';wanted=u.id;findWanted()}
 updateUI(false)
}
// Toont een keuze direct. De database bevestigt haar daarna.
function applyStep(step){
 for(const [path,fields] of step){
  const [kind,key]=path.split('/');db.choose(path,fields);
  if(kind==='keuzes'){if(fields.status===null)delete ownStatus[key];else if(fields.status!==undefined)ownStatus[key]=fields.status}
  else if(!fields)delete shared.activities[key];
  else shared.activities[key]=Object.fromEntries(Object.entries({...shared.activities[key],...fields}).filter(([,v])=>v!==null))
 }
 mergeActivities(trip.days,sourceDays,locs,shared.activities);sortGuide();recalculate()
}
let toastTimer=0;
function toast(text,undo=false){
 const t=$('#toast');t.innerHTML='<span>'+esc(text)+'</span>'+(undo?'<button data-action="undo">Ongedaan maken</button>':'');t.className='on';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.className=''},undo?6500:2200)
}
const findItem=(n,id)=>{const {items,other}=fullStops(n);return items.concat(other).find(s=>s.id===id)};
function statusPicker(item){
 if(inDemo()||!activityKeys.has(kindOf(item)))return '';
 const now=tierOf(item),mayDrop=db.state==='aan'||item.id.startsWith('gids-');
 return '<div class="picks" role="group" aria-label="Status van deze activiteit">'+picks.filter(p=>p[0]!=='nee'||mayDrop).map(([v,i,t,sub])=>'<button data-action="status" data-val="'+v+'" data-id="'+esc(item.id)+'" aria-pressed="'+(String(now)===v)+'">'+ico(i)+'<b>'+t+'</b><small>'+sub+'</small></button>').join('')+'</div>'
}
// Ideeën uit de gids. Ze staan naast de route tot iemand kiest.
let guide={activiteiten:[]};
const guideOn=n=>guideDays.get(n)||[];
const guideDays=new Map();
function sortGuide(){
 guideDays.clear();if(!west)return;
 // Het kaartje bij Snel kiezen toont ook een weggelegd idee als dat in beeld staat.
 const asked=tiny?location.hash.split('/')[1]||'':'';
 const used=new Set(Object.values(shared.activities).map(a=>a.bron).filter(Boolean));
 for(const g of guide.activiteiten){
  const n=+g.dag,d=trip.days[n-1];if(!d||practical(g)||used.has(g.bron)||shared.activities[asideKey(g)]?.weg&&'gids-'+g.bron!==asked)continue;
  if(rankOf(g)>2&&ownStatus[asideKey(g)]===undefined&&'gids-'+g.bron!==asked)continue;
  if(d.stops.concat(d.other).some(s=>String(locs[s.id]?.sourceId||s.id)===g.bron))continue;
  const id='gids-'+g.bron;locs[id]={name:shortName(g),type:guideKind(g),pos:pointOf(g),query:g.zoek||'',bron:g.bron};
  if(!guideDays.has(n))guideDays.set(n,[]);guideDays.get(n).push({id,status:'Idee',label:''})
 }
}
const guideFor=item=>{const l=locs[item.id],bron=l?.bron||shared.activities[item.id]?.bron||String(l?.sourceId||item.id);return guide.activiteiten.find(g=>g.bron===bron)};
function statusItem(s,n){
 const time=vault?.times?.[n+'_'+s.id];if(time)s={...s,time};
 const l=locs[s.id],k=kindOf(s),a=actById.get(String(l.sourceId||s.id));
 if(activityKeys.has(k)&&a&&a[1]===n){
  s={...s,status:sourceStatus(statusOf(s),a,vault?.statuses,n)}
 }
 if(activityKeys.has(k)){
  const own=ownStatus[routeKey(n,s.id)],source=statusOf(s);
  return {...s,status:own!==undefined?levels[own]:source==='Afvaller'?source:west&&!s.own&&levelOf(source)===2?'Voorstel':levels[levelOf(source)]}
 }
 if(!west&&(k==='camp'||k==='bed'))return {...s,status:shared.stays[origin.built.first[s.id]]?.status||'Open'};
 if(k==='camp'){
  const c=bookModel.camp(n);if(c){const v=bookModel.status(c);if(v!=='Open'||l.status==='Geboekt')return {...s,status:v}}
 }
 return s
}
function canShow(s,ch=choice){
 if(!activityKeys.has(kindOf(s)))return true;
 if(statusOf(s)==='Afvaller')return false;
 return tierOf(s)<=ch
}
function fullStops(n){
 const d=sourceDays[n-1];
 return {items:d.stops.map(a=>statusItem(a,n)),other:d.other.concat(guideOn(n)).map(a=>statusItem(a,n))}
}
function ensureVisible(n,id){
 const found=id&&sourceDays[n-1]&&findItem(n,id);if(!found)return;
 if(!canShow(found))choice=tierOf(found);
 if(choice===PROPOSAL&&look&&tierOf(found)>1&&!looks[look][1](found))look=''
}
function segmentsFor(day,items){
 const n=ruleDay(day.day),active=id=>items.some(t=>t.id===id);
 const hotelId=n===35?'back':'hotel',fixedBed=locs[hotelId]?.pos;
 const activeLeg=items.some(v=>activityKeys.has(kindOf(v))&&day.stops.some(s=>s.id===v.id));
 if(n===35&&!fixedBed&&day.segments[0]?.path[0]==='rv')return [];
 if(n===1||n===35)return day.segments;
 if(n===2&&!activeLeg)return [];
 if(n===4&&active('38')&&!active('40'))return [{mode:'transfer',path:['sal',[48.431,-123.385],'38',[48.431,-123.385],'sal']}];
 if(n===4&&!active('38')&&active('40'))return [{mode:'transfer',path:['sal','40','sal']}];
 if(n===23&&!activeLeg)return [{mode:'camper',overview:true,path:['prot',[51.26,-115.921],'john']}];
 if(n===28&&!activeLeg)return [];
 if(n===14&&active('V2')&&active('V3'))return [{mode:'transfer',path:['well',[51.96,-120.085],[51.968,-120.123],'V2','V3',[51.96,-120.085],'well']}];
 if(n===25&&active('V23')&&active('two'))return [{mode:'transfer',path:['tun',[51.193,-115.567],[51.215,-115.558],'V23','two','tun']}];
 if(n===2&&items.filter(s=>activityKeys.has(kindOf(s))).length===5){
  return [{mode:'walk',path:['13',[49.2893,-123.1163],[49.289,-123.1228],[49.2924,-123.1314],[49.2957,-123.135],[49.2956,-123.129],[49.298,-123.122],'6']},
  {mode:'transfer',path:['6',[49.3031,-123.1207],[49.3096,-123.1347],'8','9',[49.301,-123.156],[49.292,-123.148],[49.279,-123.139],'14']}]
 }
 const out=[];
 for(const raw of day.segments){
  if(!raw.overview&&!activeLeg&&raw.mode!=='ferry')continue;
  if((raw.mode==='walk'||raw.proposed)&&!raw.path.some(p=>typeof p==='string'&&active(p)&&activityKeys.has(locs[p].type)))continue;
  const onRoute=raw.path.filter(p=>typeof p==='string'&&activityKeys.has(locs[p].type)&&active(p));
  if(!raw.overview&&!onRoute.length&&raw.path[0]===raw.path.at(-1)&&!raw.proposed)continue;
  let path=raw.path.filter(p=>typeof p!=='string'||!activityKeys.has(locs[p].type)||active(p));
  if(n===16&&raw.mode==='camper'&&path[0]==='well'&&path[1]==='cle')path.splice(1,0,[51.842,-120.024],[51.745,-120.016]);
  if(n===23)path=path.map(p=>Array.isArray(p)&&p[0]===51.426&&p[1]===-116.177?[51.44172,-116.16257]:p);
  if(n===28)path=path.map(p=>Array.isArray(p)&&p[0]===51.446&&p[1]===-116.346?[51.4454,-116.3285]:p);
  if(n===4&&!activeLeg)continue;
  if(n===2&&(!active(raw.path[0])||!active(raw.path.at(-1))))path=path.filter(k=>typeof k==='string');
  if(path.length>1&&path.some(p=>p!==path[0]))out.push({...raw,path})
 }
 if(n===2&&items.filter(v=>activityKeys.has(kindOf(v))).length<5){
  const seq=items.filter(v=>activityKeys.has(kindOf(v))).map(i=>i.id);
  return seq.length>1?[{mode:'transfer',path:seq}]:[]
 }
 return out
}
// Filter binnen de voorstellen van een dag.
let look='';
const looks={must:['Must do',s=>rankOf(guideFor(s))===0],top:['Aanrader',s=>rankOf(guideFor(s))===1],walk:['Wandeling',s=>kindOf(s)==='walk'],near:['Op route',s=>{const i=guideFor(s)?.info;return !!i&&(!!i.lopen||i.omweg!==''&&+i.omweg<=10)}],kids:['Kinderen',s=>marks(guideFor(s)).includes('Voor kinderen')],buggy:['Buggy',s=>['Buggy ok','Beide'].includes(guideFor(s)?.hulpmiddel)]};
function lookRow(){
 const all=fullStops(D),list=all.items.concat(all.other).filter(s=>activityKeys.has(kindOf(s))&&tierOf(s)>1&&statusOf(s)!=='Afvaller');
 if(list.length<4)return '';
 return '<div class="lookrow" role="group" aria-label="Filter de voorstellen"><button data-action="look" data-val="" aria-pressed="'+!look+'">Alles<small>'+list.length+'</small></button>'+Object.entries(looks).map(([k,[t,ok]])=>[k,t,list.filter(ok).length]).filter(v=>v[2]||v[0]===look).map(([k,t,c])=>'<button data-action="look" data-val="'+k+'" aria-pressed="'+(look===k)+'">'+t+'<small>'+c+'</small></button>').join('')+'</div>'
}
function displayDay(day){
 const n=day.day,{items,other}=fullStops(n),act=s=>activityKeys.has(kindOf(s)),open=choice===PROPOSAL&&west;
 // Het kaartje bij Snel kiezen: alleen de definitieve route en de activiteit die daar in beeld staat.
 const now=tiny?location.hash.split('/')[1]||'':'',top=tiny?1:2;
 // Bij Voorstellen volgt de lijn wat gekozen is. Ideeën en voorstellen staan er los naast.
 const stops=items.filter(s=>open?!act(s)||tierOf(s)<top:canShow(s)).concat(other.filter(s=>act(s)&&tierOf(s)<(open?top:PROPOSAL)&&canShow(s)&&(locs[s.id].pos||!s.id.startsWith('gids-'))).map(s=>({...s,extra:true})));
 const options=open?items.concat(other).filter(s=>act(s)&&tierOf(s)>=top&&statusOf(s)!=='Afvaller'&&(!tiny||s.id===now)).map((s,i)=>({...s,at:i,g:guideFor(s)})).filter(s=>!look||looks[look][1](s)).sort((a,b)=>tierOf(b)-tierOf(a)||rankOf(a.g)-rankOf(b.g)||marks(b.g).includes('Wow')-marks(a.g).includes('Wow')||a.at-b.at):[];
 return dayData({...day,stops,other:options,segments:segmentsFor(day,stops.filter(s=>!s.own&&!s.id.startsWith('gids-')))})
}
function recalculate(){
 days=sourceDays.map(displayDay);
 legs=[...days,demoDay].map(d=>d.legs.map(l=>l.map(pnt)));
 over=[...days,demoDay].map(d=>d.overviewLegs.map(l=>l.map(pnt)));
}
function chooseMode(k){
 choice=+k;try{localStorage.setItem(storageScope+'filter',String(choice))}catch{}
 F='';look='';recalculate();updateUI();
 if(D&&!wide&&choice===PROPOSAL)$list.scrollTop=0;
 if(calendar.open)openDialog(true)
}
function filterUI(n=0){
 if(n&&inDemo())return '';
 const list=(n?[sourceDays[n-1]]:sourceDays).flatMap(d=>{const {items,other}=fullStops(d.day);return items.concat(other)}).filter(s=>activityKeys.has(kindOf(s))&&statusOf(s)!=='Afvaller');
 const totals=modeChoices.map((_,i)=>list.filter(s=>tierOf(s)===i).length);
 return '<div class="filterrow" role="group" aria-label="Activiteiten op de kaart">'+modeChoices.map((s,i)=>'<button data-action="filter" data-val="'+i+'" aria-pressed="'+(choice===i)+'">'+s+'<small>'+totals[i]+'</small></button>').join('')+'</div>'
}
function proposalHint(day){
 if(choice===PROPOSAL)return '';
 const {items,other}=fullStops(D),all=items.concat(other).filter(s=>activityKeys.has(kindOf(s))),open=all.filter(s=>tierOf(s)===PROPOSAL&&rankOf(guideFor(s))<2).length,hidden=all.filter(s=>!canShow(s)&&statusOf(s)!=='Afvaller').length;
 if(open&&west)return '<button class="unhide" data-action="filter" data-val="3">'+ico('star')+open+(open===1?' aanrader wacht':' aanraders wachten')+' op jullie keuze · Bekijk</button>';
 if(!hidden||day.stops.some(s=>activityKeys.has(kindOf(s))))return '';
 return '<button class="unhide" data-action="filter" data-val="'+(modeChoices.length-1)+'">'+ico('mount')+hidden+(hidden===1?' activiteit verborgen':' activiteiten verborgen')+' · Toon alles</button>'
}
// Het stuk tussen een voorstel en het dichtstbijzijnde punt van de dagroute.
function offRoute(id){
 const item=dayAt(D)?.other.find(o=>o.id===id),pos=item&&locs[id].pos;if(!pos||!run)return null;
 const p=pnt(pos);let best=Infinity,q=null;
 for(const seg of run.segments)for(const a of lineFor(seg)){const d=Math.hypot(a[0]-p[0],a[1]-p[1]);if(d<best){best=d;q=a}}
 for(const a of run.pins){const b=project(a.pos),d=Math.hypot(b[0]-p[0],b[1]-p[1]);if(d<best){best=d;q=b}}
 return q&&[p,q]
}
function drawNear(){
 const near=D&&F&&offRoute(F);if(!near)return;
 const [a,b]=near.map(xy);if(Math.hypot(a[0]-b[0],a[1]-b[1])<26)return;
 ctx.save();ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle='#03100deb';ctx.lineWidth=5;ctx.stroke();
 ctx.setLineDash([1,7]);ctx.strokeStyle='#fff';ctx.lineWidth=2.6;ctx.stroke();ctx.restore()
}
function onMapDay(){
 const d=dayAt(D),routeNotes=!run.steps.some(a=>a.stay&&!a.pos)?'':!west?'':D===1&&!locs.hotel.pos?'Het hoteladres ontbreekt nog. De Uber-rit loopt voorlopig tot het centrum.':D===35&&!locs.back.pos?'De vertrekplek voor de transfer naar YVR is nog open.':D===34&&!locs.back.pos?'Na het inleveren is de hoteltransfer nog open.':D===3&&!locs.hotel.pos?'De rit naar het depot begint voorlopig in het centrum.':'';
 return (routeNotes?'<div class="tripnotice">'+routeNotes+'</div>':'')+proposalHint(d)
}

// OpenMapTiles in dezelfde projectie als het reisoverzicht. Geen externe scripts of accounts.
let streetsOn=true,detailState='',tileTimer=0,tileView='',tileQueue=[],tileActive=0,activeCanvas=[],tileFailedUntil=0,roadNames=[];
const tileCache=new Map(),tilePending=new Set();
function fields(buf,visit){
 let i=0;
 function read(){
  let result=0;
  for(let f=1;i<buf.length&&f<2**70;f*=128){let a=buf[i++];result+=(a&127)*f;if(a<128)return result}
  throw Error('Onvolledige kaart')
 }
 while(i<buf.length){
  let key=read(),type=key%8,id=Math.floor(key/8);
  if(!id)throw Error('Kaartformaat');
  if(type===0)visit(id,read());
  else if(type===2){let end=read()+i;if(end>buf.length)throw Error('Kaartlengte');visit(id,buf.subarray(i,end));i=end}
  else if(type===1)i+=8;
  else if(type===5)i+=4;
  else throw Error('Ongeldige laag')
 }
}
function unpack(buf){
 const ls=[];let n=0,f=1;
 for(let a of buf){n+=(a&127)*f;if(a<128){ls.push(n);f=1;n=0}else f*=128}
 return ls
}
function mvtGeometry(bytes,scale,poly=false){
 const v=unpack(bytes),out=new Path2D();let x=0,y=0,i=0,start=null;
 const signed=a=>(a>>>1)^-(a&1);
 while(i<v.length){
  const cmd=v[i++],id=cmd&7,n=cmd>>>3;
  if(id===7){out.closePath();continue}
  if((id!==1&&id!==2)||2*n>v.length-i)throw Error('Ongeldige geometrie');
  for(let j=0;j<n;j++){
   x+=signed(v[i++]);y+=signed(v[i++]);const a=x*scale,b=y*scale;
   if(!start)start=[a,b];if(id===1)out.moveTo(a,b);else out.lineTo(a,b)
  }
 }
 return [out,start]
}
function decodeMvt(bytes,z){
 const decoder=new TextDecoder(),res=Object.create(null),labels=[];
 const accept=['water','waterway','landcover','landuse','transportation','park','building','transportation_name','place'];
 fields(bytes,(tag,layer)=>{
  if(tag!==3)return;
  const keys=[],vals=[],features=[];let extent=4096,name='';
  fields(layer,(id,v)=>{
   if(id===1)name=decoder.decode(v);
   else if(id===2)features.push(v);
   else if(id===3)keys.push(decoder.decode(v));
   else if(id===4){let val='';fields(v,(k,val0)=>{if(k===1)val=decoder.decode(val0);else if(k>3)val=val0});vals.push(val)}
   else if(id===5)extent=v
  });
  if(!accept.includes(name)||!extent||name==='building'&&z<13)return;
  for(const f of features){
   let g,type,tags=[];
   fields(f,(id,v)=>{if(id===2)tags=unpack(v);if(id===3)type=v;if(id===4)g=v});
   if(!g||!type)continue;
   const obj=Object.create(null);for(let i=0;i<tags.length;i+=2)obj[keys[tags[i]]]=vals[tags[i+1]];
   const kind=obj.class,scale=512/extent;
   if(name==='transportation_name'||name==='place'){
    let label=obj['name:en']||obj.name||obj.ref;
    if(label&&label.length<32&&labels.length<260){
     const pt=mvtGeometry(g,scale)[1];
     if(pt&&pt.every(v=>v>0&&v<512))labels.push([label,pt,name==='place'?2:['motorway','primary','trunk'].includes(kind)?1:0])
    }
    continue
   }
   let bucket=name;
   if(name==='landcover'||name==='landuse'){
    if(['wood','forest','grass','park','recreation_ground','village_green','cemetery'].includes(kind))bucket='park';
    else if(['residential','industrial','commercial','retail'].includes(kind))bucket='town';
    else if(['ice','glacier','rock','sand'].includes(kind))bucket='stone';else continue
   }
   if(name==='transportation'){
    if(type!==2)continue;
    bucket=['trunk','motorway','primary'].includes(kind)?'main':['secondary','tertiary'].includes(kind)?'side':['path','track','footway','steps','bridleway','cycleway'].includes(kind)?'trail':['rail','transit'].includes(kind)?'rail':kind==='ferry'?'ferry':'street';
    if(z<12&&['street','trail'].includes(bucket))continue
   }
   (res[bucket]??=[]).push(mvtGeometry(g,scale)[0])
  }
 });
 const surface=document.createElement('canvas'),px=1.5;
 surface.width=surface.height=512*px;const t=surface.getContext('2d');t.scale(px,px);
 t.fillStyle='#153626';t.fillRect(0,0,512,512);t.lineJoin=t.lineCap='round';
 for(const [key,c] of Object.entries({park:'#1d4832',town:'#243c35',stone:'#364740',water:'#0a2531',building:'#45594d'})){
  t.fillStyle=c;for(const p of res[key]||[])t.fill(p,'evenodd')
 }
 for(const [key,c,width,dash] of [['waterway','#184859',1.8],['rail','#68817c',.85,[3,3]],['ferry','#4e8494',1,[4,5]],['trail','#86a283',.95,[2,3]],['street','#50685f',z>13?1.6:1],['side','#829084',2],['main','#98a78b',2.55]]){
  t.setLineDash(dash||[]);t.strokeStyle=c;t.lineWidth=width;for(const p of res[key]||[])t.stroke(p)
 }
 return {surface,labels}
}
let tileTemplate=null;
async function getTileURL(cell,signal){
 if(!tileTemplate){
  tileTemplate=fetch('https://tiles.openfreemap.org/planet',{signal,credentials:'omit'}).then(r=>r.json()).then(data=>{
   const url=data.tiles?.[0];
   if(typeof url==='string'&&url.startsWith('https://tiles.openfreemap.org/')&&['{z}','{x}','{y}'].every(a=>url.includes(a)))return url;
   throw Error('Onbekend formaat')
  }).catch(()=>'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf')
 }
 const [z,x,y]=cell.key.split('/');
 return (await tileTemplate).replace('{z}',z).replace('{x}',x).replace('{y}',y)
}
async function requestTile(cell){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const result=await fetch(await getTileURL(cell,controller.signal),{signal:controller.signal,credentials:'omit'});
  if(!result.ok)throw Error('Kaart niet bereikbaar');
  let buf=new Uint8Array(await result.arrayBuffer());
  if(buf[0]===31&&buf[1]===139)buf=new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(!buf.length||buf.length>6000000)throw Error('Kaart niet beschikbaar');
  const img=decodeMvt(buf,cell.z);
  tileCache.set(cell.key,img);
  if(tileCache.size>54)tileCache.delete(tileCache.keys().next().value)
 }catch{tileFailedUntil=Date.now()+12000}
 finally{clearTimeout(timeout);tilePending.delete(cell.key);tileActive--;schedule();pumpTiles()}
}
function pumpTiles(){
 if(bookOpen||!streetsOn||Date.now()<tileFailedUntil)return;
 while(tileQueue.length&&tileActive<4){
  const p=tileQueue.shift();if(tilePending.has(p.key)||tileCache.has(p.key))continue;
  tileActive++;tilePending.add(p.key);requestTile(p)
 }
}
function tileInfo(t){
 if(t===detailState)return;detailState=t;
 const c=$('#credit');c.hidden=!t;
 if(t)c.innerHTML=t+(t.includes('Straten')||t.includes('deels')?' · <a target="_blank" rel="noopener" href="https://openfreemap.org/">OpenFreeMap</a> · <a target="_blank" rel="noopener" href="https://openmaptiles.org/">OpenMapTiles</a> · <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>':'')
}
function drawStreets(){
 roadNames=[];
 if((typeof navigator!=='undefined'&&navigator.onLine===false)||!streetsOn||cam.s<(D?94:340)||typeof fetch!=='function'||bookOpen){
  tileInfo(cam.s>=(D?94:340)?'Schetskaart':'');tileView='';tileQueue=[];return
 }
 const z=clamp(Math.round(Math.log2(cam.s*360/512))+(nearVic()&&cam.s<14000?1:0),7,14),step=360/2**z,
 corners=[[0,0],[screenW,0],[0,screenH],[screenW,screenH]].map(asWorld),range=(axis,offset)=>corners.map(p=>Math.floor((p[axis]+offset)/step)),
 xx=range(0,60),yy=range(1,120),visible=[];
 for(let i=Math.min(...xx);i<=Math.max(...xx);i++)for(let j=Math.min(...yy);j<=Math.max(...yy);j++){
  const x=i*step-60,y=j*step-120;
  visible.push({z,x,y,key:z+'/'+i+'/'+j,dist:Math.hypot(x+step/2-cam.x,y+step/2-cam.y)})
 }
 visible.sort((a,b)=>a.dist-b.dist);
 const hash=visible.map(a=>a.key).join('|');
 if(hash!==tileView){
  tileView=hash;clearTimeout(tileTimer);tileQueue=[];
  tileTimer=setTimeout(()=>{if(tileView===hash){tileQueue=visible.slice(0,40);pumpTiles()}},220)
 }
 let drawn=0;ctx.save();ctx.translate(box.x,box.y);ctx.rotate(angle);ctx.scale(cam.s,cam.s);ctx.translate(-cam.x,-cam.y);
 for(const p of visible){
  const tile=tileCache.get(p.key);if(!tile)continue;
  drawn++;ctx.drawImage(tile.surface,p.x,p.y,step+.7/cam.s,step+.7/cam.s);
  for(const [s,[a,b],rank] of tile.labels){
   if(rank||z>=13)roadNames.push([s,xy([p.x+step*a/512,p.y+step*b/512]),rank])
  }
 }
 ctx.restore();
 tileInfo(drawn===visible.length?'Straten':drawn?'Straten deels geladen':Date.now()<tileFailedUntil?'Schetskaart · geen verbinding':'Straten laden…')
}
function roadLabels(used,l,r,t,b){
 const seen=new Set();ctx.textAlign='center';ctx.textBaseline='middle';
 for(const [name,[x,y],rank] of roadNames.sort((a,b)=>b[2]-a[2])){
  if(seen.size>25)break;
  if(seen.has(name)||y<t+16||y>b-16||x<l||x>r)continue;
  ctx.font=(rank===2?'700 12':'400 11')+'px DM, sans-serif';
  const w=ctx.measureText(name).width/2+8,area=[x-w,y-13,x+w,y+13];
  if(x-w<l||x+w>r||used.some(rect=>overlaps(rect,area)))continue;
  seen.add(name);used.push(area);ctx.lineWidth=3.5;ctx.strokeStyle='#122e23ce';ctx.strokeText(name,x,y);ctx.fillStyle=rank?'#d0e3cf':'#b0c8b7';ctx.fillText(name,x,y)
 }
}
function toggleStreets(){streetsOn=!streetsOn;tileTemplate=null;tileView='';tileFailedUntil=0;schedule();if(calendar.open)openDialog(true)}


// De etappes en bron blijven ongewijzigd. Per dag worden de bezoeken en verbindingen opnieuw samengesteld.
let run=null, routingOn=true, vanMargin=20, walkLimit=2;
if(byCar)vanMargin=0;
const spaceKey=storageScope+'addresses',bookPins=Object.create(null);
try{
 const prefs=JSON.parse(localStorage.getItem(storageScope+'roadopts')||'{}');
 if([0,10,20,30].includes(prefs.extra))vanMargin=prefs.extra;
 if([1,2,3].includes(prefs.walk))walkLimit=prefs.walk;
 routingOn=prefs.on!==false;
 const saved=JSON.parse(localStorage.getItem(spaceKey)||'{}');
 for(const [k,v] of Object.entries(saved))if(v&&typeof v.name==='string'&&v.name.length<=110&&fixedPoint(v.pos))bookPins[k]=v
}catch{}
function saveRoadPrefs(){try{localStorage.setItem(storageScope+'roadopts',JSON.stringify({on:routingOn,extra:vanMargin,walk:walkLimit}))}catch{}}
function byNight(n){return sourceDays[n-1]?.stops.find(a=>['camp','bed'].includes(kindOf(a)))}
function stayFor(n){
 const raw=byNight(n);if(!raw)return null;
 const x=statusItem(raw,n),id=x.id,place=locs[id],c=bookModel.camp(n);
 let first=n,last=n;
 while(first>1&&byNight(first-1)?.id===id)first--;
 while(last<sourceDays.length&&byNight(last+1)?.id===id)last++;
 const orig=c?c[3]:place.name,custom=c?bookModel.place(c):orig,changed=custom!==orig;
 const key=west?'stay-'+id:'',local=bookPins[key],match=!!local,replaced=match&&place.type==='camp'&&local.name!==orig;
 return {...x,id,first,last,nights:last+1-first,night:n,c,key,changed,replaced,query:local?.zoek||'',name:match?local.name:changed?custom:place.name,
  pos:match?local.pos:changed?null:place.pos,local:!!match,kind:place.type,stay:true,status:statusOf(x)}
}
function periodOf(s){
 if(!s?.night)return '';
 const a=s.first,b=s.last+1;if(!vault)return 'Dag '+a+' → '+b;
 return dateText(a,dayDate(a).getUTCMonth()===dayDate(b).getUTCMonth()?{day:'numeric'}:{day:'numeric',month:'short'})+' – '+dateText(b,{day:'numeric',month:'short'})
}
function stayText(s){return s&&s.nights?s.nights+(s.nights===1?' nacht':' nachten')+' · '+periodOf(s):''}
function pointFor(id){
 const a=locs[id];return a?.pos?.slice(0,2)
}
// Vervoer per activiteit. Op een dag met dezelfde camping lopen we binnen de ingestelde afstand, anders rijdt de camper mee.
const travelStore=storageScope+'travel',ownTravel=Object.create(null),offRoad=new Set();
try{for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem(travelStore)||'{}')))if(/^\d+_[\w-]+$/.test(k)&&['walk','camper'].includes(v))ownTravel[k]=v}catch{}
function restDay(n){const a=byNight(n-1),b=byNight(n);return !!a&&!!b&&a.id===b.id&&(!west||kindOf(b)==='camp')}
function footKm(a,n){
 const camp=stayFor(a.from==='start'?n-1:n);
 if(a.foot&&!camp?.local&&!camp?.changed)return a.foot;
 const pos=pointFor(a.id,n);return camp?.pos&&pos?lineGap(camp.pos,pos)*1.5:Infinity
}
function travelOf(a,n){
 if(locs[a.id].shuttle)return 'shuttle';
 const own=ownTravel[routeKey(n,a.id)];if(own)return own;
 if(a.from)return 'walk';
 return restDay(n)&&footKm(a,n)<=walkLimit?'walk':'camper'
}
function setTravel(v,button){
 const key=routeKey(D,button.dataset.id);if(v)ownTravel[key]=v;else delete ownTravel[key];
 db.choose('keuzes/'+key,{vervoer:v||null});
 try{localStorage.setItem(travelStore,JSON.stringify(ownTravel))}catch{}
 updateUI(false)
}
// De database meldt gedeelde gegevens en vraagt bij de eerste koppeling om de keuzes van dit apparaat.
function databaseData(kind,rows){
 if(kind==='eigen'){
  if(rows==='punten')return {...bookPins};
  const out={};
  for(const [k,v] of Object.entries(ownStatus))(out[k]||={}).status=v;
  for(const [k,v] of Object.entries(ownTravel))(out[k]||={}).vervoer=v;
  return out
 }
 const now=()=>JSON.stringify([ownStatus,ownTravel,shared,bookPins,db.outdated]),before=now();
 if(kind==='fout'){alert('De database heeft deze wijziging geweigerd. De vorige waarde staat er weer. Controleer of de nieuwste toegangsregels zijn gepubliceerd.');return}
 if(kind==='leeg')Object.assign(shared,{planning:null,stays:{},choices:{},activities:{}});
 if(kind==='activiteiten')shared.activities=rows;
 if(kind==='leeg'||kind==='activiteiten')mergeActivities(trip.days,sourceDays,locs,shared.activities);
 if(kind==='planning')shared.planning=rows;
 if(kind==='verblijven')shared.stays=west?rows:Object.fromEntries(Object.entries(rows).filter(([id])=>origin.built.first[id]).map(([id,row])=>[origin.built.first[id],{...row,id}]));
 if(kind==='plekken'||kind==='dagen')origin[kind]=rows;
 if(kind==='plekken'||kind==='dagen'){
  // Een andere route vraagt een nieuwe opbouw van de kaart.
  if(JSON.stringify(buildTrip(origin).trip)!==JSON.stringify(origin.built.trip)){if(calendar.open)calendar.addEventListener('close',()=>location.reload(),{once:true});else location.reload()}
  return
 }
 if(kind==='keuzes'){
  shared.choices=rows;
  const fill=(target,field,ok)=>{
   for(const k of Object.keys(target))delete target[k];
   for(const k of Object.keys(rows).sort())if(ok(rows[k][field]))target[k]=rows[k][field]
  };
  fill(ownStatus,'status',v=>!!levels[v]);fill(ownTravel,'vervoer',v=>['walk','camper'].includes(v));
  try{localStorage.setItem(statusStore,JSON.stringify(ownStatus));localStorage.setItem(travelStore,JSON.stringify(ownTravel))}catch{}
 }
 if(kind==='punten'){
  for(const k of Object.keys(bookPins))delete bookPins[k];
  for(const k of Object.keys(rows).sort()){const v=rows[k];if(typeof v.name==='string'&&v.name.length<=110&&fixedPoint(v.pos))bookPins[k]={pos:v.pos,name:v.name,...(v.zoek?{zoek:v.zoek}:{})}}
  try{localStorage.setItem(spaceKey,JSON.stringify(bookPins))}catch{}
 }
 if(now()===before)return;
  composeVault();sortGuide();recalculate();
 // Open formulieren blijven staan terwijl de kaart erachter wordt bijgewerkt.
 if(F&&D&&!inDay(F))F='';findWanted();updateUI(false)
}
// Een stop uit de link of een nieuwe activiteit kan later binnenkomen dan de kaart.
let wanted='';
function findWanted(){
 if(!wanted||!D||!findItem(D,wanted))return;
 ensureVisible(D,wanted);recalculate();if(inDay(wanted)){F=wanted;wanted=''}
}
// Een geladen bestand gaat voor in dit tabblad. Een wijziging komt daarom op beide plekken.
function savePlanning(field,key,value){
 if(fileVault)(fileVault[field]||={})[key]=value;
 db.choose('planning/reis',{[field]:{[key]:value||null}})
}
const prep=createPrep({$,esc,ico,db,trip,locs,shared,page:modalPage,west,near:()=>locs[centre].pos,goDay,getDay:()=>D,vault:()=>vault,validPoint:fixedPoint,
 saveTime:(key,v)=>savePlanning('times',key,v),saveNote:(n,v)=>savePlanning('notes',n,v),
 refresh:{
  find:findItem,
  level:item=>levelOf(statusOf(item)),
  show:level=>{if(choice<level){choice=level;try{localStorage.setItem(storageScope+'filter',String(choice))}catch{}recalculate()}},
  close:()=>calendar.close()
 }});
function dayTools(){
 if(db.state!=='aan'||inDemo())return '';
 return '<div class="line tools4 daytools"><button class="trackbtn" data-action="newact">'+ico('plus')+'Activiteit</button><button class="trackbtn" data-action="daynote">'+(vault?.notes?.[D]?'Notitie wijzigen':'Notitie toevoegen')+'</button><button class="trackbtn" data-action="prep">Voorbereiden</button></div>'
}
function stayForm(s){
 if(db.state!=='aan'||run?.demo||!s.first||s.changed)return '';
 const row=stayRow(s.first,s.id)||{},now=row.status||s.status,booked=isBooked(now);
 const field=(k,label,extra)=>'<label>'+label+'<input id="edit-'+k+'" value="'+esc(row[k]||'')+'" autocomplete="off" '+extra+'></label>';
 return '<details class="stayEdit edit5"><summary>Boeking bijwerken</summary><p>Deze gegevens zijn zichtbaar voor jullie beiden. Zet hier geen namen, adressen of creditcardgegevens.</p><div class="filterrow statuspick" role="group" aria-label="Status van dit verblijf">'+[['Open',!booked],['Geboekt',booked]].map(([v,on])=>'<button type="button" data-action="staystatus" data-val="'+v+'" aria-pressed="'+on+'">'+v+'</button>').join('')+'</div><div class="editGrid5">'+
 field('checkIn','Check-in','type="time"')+field('checkOut','Check-out','type="time"')+field('fee','Totaalprijs in '+valuta,'inputmode="decimal" placeholder="120,00" maxlength="8"')+field('site','Plaatsnummer','maxlength="40"')+field('ref','Boekingsnummer','maxlength="60"')+field('paid','Betaalstatus','maxlength="60"')+field('deadline','Annuleren tot en met','type="date"')+field('opent','Reserveren vanaf','type="date"')+'</div>'+[['cancel','Voorwaarden'],['info','Details']].map(([k,t])=>'<label>'+t+'<textarea id="edit-'+k+'" rows="3" maxlength="2000">'+esc(row[k]||'')+'</textarea></label>').join('')+'<div class="line tools4"><button data-action="savestay">Bewaar en deel</button></div><p role="status" id="shareMsg"></p></details>'
}
async function shareStay(){
 const s=selectedStay,row={status:document.querySelector('[data-action=staystatus][aria-pressed=true]')?.dataset.val||'Open'};
 for(const k of ['checkIn','checkOut','fee','site','ref','paid','deadline','cancel','info','opent'])row[k]=$('#edit-'+k).value.trim();
 row.fee=row.fee.replace('.',',').replace(/,(\d)$/,',$10');
 const wrong=Object.keys(row).find(k=>row[k]&&!stayRules[k](row[k]));
 if(wrong){$('#shareMsg').textContent=wrong==='fee'?'Vul de prijs in als 120 of 120,50.':'Niet bewaard. Bij '+({site:'Plaatsnummer',ref:'Boekingsnummer',paid:'Betaalstatus',cancel:'Voorwaarden',info:'Details'}[wrong]||'een van de velden')+' staat mogelijk een naam, e-mailadres of kaartnummer.';return}
 const own=fileVault?.stays?.[s.first];if(own?.id===s.id)Object.assign(own,row);
 db.saveStay(west?s.first:s.id,s.id,row).catch(()=>{if($('#shareMsg'))$('#shareMsg').textContent='Bewaren is niet gelukt.'});
 setTimeout(()=>{if(calendar.open&&selectedStay===s){openStay(s.id,s.first);if($('#shareNote'))$('#shareNote').textContent=navigator.onLine?'Bewaard.':'Bewaard op dit apparaat. Delen volgt bij verbinding.'}},150)
}
function travelPicker(a){
 if(inDemo()||!activityKeys.has(kindOf(a))||locs[a.id].shuttle||!restDay(D)&&!a.from)return '';
 const own=ownTravel[routeKey(D,a.id)]||'';
 return '<div class="filterrow statuspick" role="group" aria-label="Vervoer naar deze activiteit">'+[['','Automatisch'],['walk','Lopen'],['camper',modeStyles.camper.name]].map(([v,t])=>'<button data-action="travel" data-val="'+v+'" data-id="'+esc(a.id)+'" aria-pressed="'+(own===v)+'">'+t+'</button>').join('')+'</div>'
}
function travelText(a){
 if(inDemo()||!activityKeys.has(kindOf(a)))return '';
 const mode=travelOf(a,D);
 if(mode==='shuttle')return 'Met de shuttle';
 if(a.by==='walk'&&a.with)return 'Lopend vanaf '+locs[a.with].name;
 if(mode==='walk'){const km=footKm(a,D);return Number.isFinite(km)?distanceText(Math.round(km*10)/10)+' lopen vanaf de camping':'Lopend vanaf de camping'}
 // De gemeten rijtijd geldt alleen voor de campings uit de reisplanning.
 if(a.detour==null||stayFor(D-1)?.local||stayFor(D)?.local||stayFor(D-1)?.changed||stayFor(D)?.changed)return '';
 const min=Math.round(a.detour*(1+vanMargin/100));
 return restDay(D)?'± '+minutesText(min)+' rijden, heen en terug':min<=5?'Op de route':'Omweg · ± '+minutesText(min)+' extra rijden'
}
// Een toegevoegde stop komt waar hij de minste omweg geeft, nooit tussen terminal en ferry of buiten de huurperiode van de camper.
function insertStop(list,item,from,to){
 const at=a=>a&&pointFor(locs[a.id].shuttle&&locs[locs[a.id].shuttle]?locs[a.id].shuttle:a.id)||a?.pos,p=at(item);
 let best=Infinity,index=list.length;
 const first=list.findIndex(a=>kindOf(a)==='pickup')+1,end=list.findIndex(a=>kindOf(a)==='return');
 for(let i=first;i<=(end<0?list.length:end);i++){
  if(list[i]&&kindOf(list[i])==='ferry')continue;
  const a=i?at(list[i-1]):from?.pos,b=i<list.length?at(list[i]):to?.pos;
  if(!p||!a&&!b)continue;
  const cost=a&&b?lineGap(a,p)+lineGap(p,b)-lineGap(a,b):lineGap(a||b,p);
  if(cost<best-.001){best=cost;index=i}
 }
 list.splice(index,0,item)
}
function dayPlan(n){
 const demo=n===demoIndex,d=dayAt(n),prev=demo?null:stayFor(n-1),night=demo?null:stayFor(n);
 const stops=d.stops;
 const steps=[],notes=[],segments=[],skipped=[];
 // Voor het ophalen en na het inleveren is er geen camper.
 let drive=d.mode||(stops.some(a=>kindOf(a)==='pickup')?'transfer':'camper');
 const add=(a,mode,extra={})=>{
  const id=a.id,loc=locs[id];
  const s={name:loc.name,pos:pointFor(id,n),kind:kindOf(a),...a,...extra};
  if(steps.length&&steps.at(-1).id===s.id)return steps.at(-1);
  if(steps.length){
   const from=steps.at(-1);
   const seg={index:segments.length,from,to:s,mode:mode||drive};
   s.by=seg.mode;
   if(!s.pos||!from.pos)seg.open=true;
   segments.push(seg)
  }
  steps.push(s);return s
 };
 const start=stops.find(s=>kindOf(s)==='start');
 if(prev)add({...prev,time:start?.time,note:start?.note});
 const base=stops.filter(s=>!['start','bed','camp','task','rest'].includes(kindOf(s)));
 notes.push(...stops.filter(s=>['task','rest'].includes(kindOf(s))));
 if(demo){
  stops.forEach((s,i)=>add(s,i===3?'boat':'walk',i===4?{stay:true,nights:1}:{}))
 }else{
  const rest=restDay(n),usable=[];
  for(const a of base){if(offRoad.has(routeKey(n,a.id)))skipped.push({step:{...a,name:locs[a.id].name,pos:pointFor(a.id,n),kind:kindOf(a)}});else usable.push(a)}
  const isWalk=a=>activityKeys.has(kindOf(a))&&!d.mode&&travelOf(a,n)==='walk';
  const pending=usable.filter(a=>!rest&&a.from!=='start'&&isWalk(a)),walks=usable.filter(a=>isWalk(a)&&!pending.includes(a));
  const main=usable.filter(a=>!pending.includes(a)&&!walks.includes(a)&&!a.extra);
  for(const a of usable)if(a.extra&&!pending.includes(a)&&!walks.includes(a))insertStop(main,a,prev,night);
  if(prev&&!prev.pos&&drive==='transfer'&&!d.mode)add({id:centre,label:'Tot die tijd rekenen we vanaf het centrum',status:'Nog te kiezen',hotel:n-1});
  // De camper staat bij parked. Na een wandeling of shuttle gaan we eerst daarheen terug.
  let parked=steps.at(-1),away='';
  const back=()=>{
   if(away&&parked)add(parked.stay?{...parked,begin:false,interim:true}:{...parked,back:true},away);away=''
  };
  for(const a of walks){add(a,'walk');away='walk'}
  for(const a of main){
   const kind=kindOf(a),shuttle=locs[a.id].shuttle;
   if(d.mode){add(a);continue}
   if(shuttle){
    if(typeof shuttle==='string'&&parked?.id!==shuttle){back();parked=add({id:shuttle,label:'Overstap op de shuttle',status:'Voorstel'})}
    add(a,'shuttle');away='shuttle';continue
   }
   if(a.with&&steps.at(-1)?.id===a.with&&!ownTravel[routeKey(n,a.id)]){add(a,'walk');away='walk';continue}
   back();parked=add(a,kind==='ferry'?'ferry':drive);
   if(kind==='pickup')drive='camper';if(kind==='return')drive='transfer'
  }
  if(d.mode==='uber'&&!night?.pos)add({id:centre,label:'Tot die tijd rekenen we tot het centrum',status:'Nog te kiezen',hotel:n});
  if(night){
   if(away&&parked?.id===night.id)add(night,away);else{back();add(night)}
   if(pending.length){
    steps.at(-1).interim=true;
    for(const a of pending)add(a,'walk');
    add({...night,interim:false},'walk')
   }
  }else back()
 }
 if(!steps.length)throw Error('Geen vertrekpunt voor dag '+n);
 const first=steps[0],last=steps.at(-1),same=first.id===last.id;
 first.begin=true;last.finish=true;
 const points=new Map();
 for(const a of steps){
  if(points.has(a.id)){a.number=points.get(a.id).number;continue}
  if(!a.pos)continue;
  a.number=points.size+1;points.set(a.id,a)
 }
 const pins=[...points.values()];
 if(pins.length){
  if(first.pos)pins[0].mapStart=true;else pins[0].firstKnown=true;
  if(last.pos)points.get(last.id).mapEnd=true
 }
 const ctx={n,day:d,steps,segments,pins,first,last,prev,night,same,notes,skipped,rest:!demo&&restDay(n),demo,groups:[],fallback:true};
 for(const seg of segments)planSegment(ctx,seg);
 splitRequests(ctx);return ctx
}
// Auto's rijden naar het parkeerpunt, wandelroutes en de kaartspeld gebruiken de plek zelf.
const gate=(s,profile)=>(profile==='foot'?null:locs[s.id]?.park)||s.pos;
function lineGap(a,b){return geoDistance(a,b)}
function lineKm(p){let k=0;for(let i=1;i<p.length;i++)k+=lineGap(p[i-1],p[i]);return k}
function referencePath(ctx,seg){
 const {from:a,to:b}=seg;
 // De autoverbinding door de stad gaat over de brug, ook voor een indicatieve weergave.
 if(ruleDay(ctx.n)===4&&seg.profile!=='foot'&&seg.mode!=='walk'&&(a.id==='sal'||b.id==='sal')&&!a.local&&!b.local){
  const reverse=b.id==='sal',from=reverse?b:a,to=reverse?a:b;
  const points=[from.pos,[48.4314,-123.3971],[48.4324,-123.3952],[48.4325,-123.3898],[48.43155,-123.3816],[48.42955,-123.3777],[48.4284,-123.3742],[48.42815,-123.37159],[48.4283,-123.3693],[48.4266,-123.3699],[48.42417,-123.37003],[48.42226,-123.36862]];
  if(to.id==='40')points.push([48.42162,-123.37092],[48.42176,-123.37722],[48.42168,-123.3814]);
  points.push(to.pos);return reverse?points.reverse():points
 }
 const direct=[a.pos,b.pos];
 let best=Infinity,chosen=direct;
 for(const part of ctx.day.segments){
  const path=part.path;
  for(let i=0;i<path.length;i++){
   if(path[i]!==a.id)continue;
   for(let j=0;j<path.length;j++){
    if(path[j]!==b.id||i===j)continue;
    const sub=path.slice(Math.min(i,j),Math.max(i,j)+1);
    if(i>j)sub.reverse();
    const arr=sub.map(p=>typeof p==='string'?locs[p].pos:p);arr[0]=a.pos;arr[arr.length-1]=b.pos;
    const km=lineKm(arr);
    if(km<best){best=km;chosen=arr}
   }
  }
 }
 return chosen
}
function planSegment(ctx,seg){
 const n=ruleDay(ctx.n),{mode,from:a,to:b}=seg;
 if(seg.open){seg.path=[];seg.via=[];return}
 seg.path=referencePath(ctx,seg);
 seg.profile=mode==='walk'?'foot':['camper','transfer','uber'].includes(mode)?'car':'';
 seg.via=[gate(a,seg.profile)];
 // Vormpunten volgen de geplande corridor zonder als activiteit in de dag te verschijnen.
 if(mode==='camper'){
  const km=lineKm(seg.path);
  if(km>95&&seg.path.length>4){
   for(const v of ({5:[[49.17,-123.94]],9:[],12:[[50.686,-121.935]],16:[[52.942,-119.422]],20:[[52.667,-117.881]],27:[[51.426,-116.177]],29:[[51.302,-116.966]],31:[[50.837,-118.979]],32:[[49.202,-119.829]]})[n]||[]){
    if(seg.path.some(p=>lineGap(v,p)<5)&&lineGap(a.pos,v)>12&&lineGap(b.pos,v)>12)seg.via.push(v)
   }
  }
 }
 seg.via.push(gate(b,seg.profile));
 if(mode==='ferry'){seg.scheduled=n===3?95:102}
 if(mode==='boat'&&ctx.demo)seg.demoMin=15;
 seg.approx=lineKm(seg.path);
 seg.planKm=seg.approx;
 if(mode==='walk'&&(a.stay&&b.foot||b.stay&&a.foot)&&![a,b].some(x=>x.local||x.changed))seg.planKm=b.foot||a.foot;
 seg.planMin=mode==='walk'?seg.planKm*60/4:seg.scheduled||seg.demoMin||0;
}
function estimate(ctx){
 const n=ruleDay(ctx.n);
 const cars=ctx.segments.filter(s=>!s.open&&s.mode==='camper');
 const original=ctx.day.drive;
 const plan=original?[Number(original[0]),{'5 u 30':330,'30 min':30,'45 min':45,'3 u 30':210,'4 u':240}[original[1]]]:null;
 const sum=cars.reduce((s,a)=>s+a.approx,0);
 for(const seg of ctx.segments){
  if(seg.open)continue;
  const target=seg.to.id;
  const preset=n===3&&seg.mode==='camper'?(target==='tsa'?[95,105]:[35,42]):n===10&&seg.mode==='camper'?(target==='dep'?[40,60]:null):null;
  if(preset){[seg.planKm,seg.planMin]=preset;continue}
  if(seg.mode==='camper'&&(plan||n===10)&&sum){
   const share=n===10?seg.approx/cars.filter(a=>a.to.id!=='dep').reduce((s,a)=>s+a.approx,0):seg.approx/sum;
   seg.planKm=(n===10?125:plan[0])*share;
   seg.planMin=(n===10?180:plan[1])*share
  }else if(seg.profile==='car'){
   seg.planKm=seg.approx*(seg.path.length>3?1.06:1.25);
   const k=seg.planKm;
   seg.planMin=60*k/(k<10?25:k<50?45:65)
  }
 }
}
function splitRequests(ctx){
 estimate(ctx);
 let current;
 for(const seg of ctx.segments){
  if(!seg.profile){current=null;continue}
  if(!current||current.profile!==seg.profile){
   current={profile:seg.profile,coords:[seg.via[0]],segs:[]};ctx.groups.push(current)
  }
  seg.group=current;seg.lo=current.coords.length-1;
  current.coords.push(...seg.via.slice(1));seg.hi=current.coords.length-1;
  current.segs.push(seg)
 }
 for(const g of ctx.groups){
  g.key=g.profile+'_'+g.coords.map(p=>p.slice(0,2).map(x=>x.toFixed(6)).reverse().join(',')).join(';');
  g.state='idle'
 }
}
function rowMetric(s){
 if(s.open)return {km:null,min:null,open:true};
 const actual=!!s.road;
 let km=actual?s.road.km:s.planKm;
 let min=actual?s.road.seconds/60:s.planMin;
 if(s.mode==='camper'&&actual)min*=1+vanMargin/100;
 return {km:Math.round(km*10)/10,min:min?Math.max(1,Math.round(min)):null,actual}
}
function minutesText(n){if(n==null)return 'tijd open';return n<60?n+' min':Math.floor(n/60)+' u'+(n%60?' '+String(n%60).padStart(2,'0'):'')}
function distanceText(k){return k===null?'afstand open':k===0?'0 km':k.toLocaleString('nl-NL',{maximumFractionDigits:1})+' km'}
function routeTotals(p){
 const modes={};let km=0,minutes=0,unknown=false;
 for(const s of p.segments){
  const m=rowMetric(s);if(m.open){unknown=true;continue}
  const bucket=modes[s.mode]??={km:0,min:0};
  bucket.km+=m.km;km+=m.km;bucket.min+=m.min||0;minutes+=m.min||0;
  if(!m.min)unknown=true
 }
 return {modes,km,minutes,unknown}
}


// Eén routevraag per aaneengesloten vervoerswijze. Geen achtergrondaanvragen voor andere dagen.
const roadStore=new Map(),routeCredit='<a target="_blank" rel="noopener" href="https://routing.openstreetmap.de/about.html">OSRM · FOSSGIS</a> · <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/fixthemap">Kaart verbeteren</a>';
let nextRoad=0,roadTimer=0,roadBusy=false;
const validXY=fixedPoint;
const storageId=g=>storageScope+'geo-4-'+g.key;
function cacheRoad(g,data){
 roadStore.set(g.key,data);
 try{if(!g.segs.some(s=>s.from.local||s.to.local))sessionStorage.setItem(storageId(g),JSON.stringify({time:Date.now(),data}))}catch{}
}
function loadRoad(g){
 try{
  let result=roadStore.get(g.key);
  if(!result){const saved=JSON.parse(sessionStorage.getItem(storageId(g))||'null');if(saved&&Date.now()-saved.time<24*3600e3)result=saved.data}
  if(!result)return false;
  applyRoad(g,result);return true
 }catch{return false}
}
function verifyResponse(g,r){
 const trip=r?.routes?.[0],coords=trip?.geometry?.coordinates;
 if(r.code!=='Ok'||!Array.isArray(coords)||coords.length<2||coords.length>100000||!Array.isArray(r.waypoints)||r.waypoints.length!==g.coords.length||trip.legs?.length!==g.coords.length-1)throw Error('Geen doorlopende route gevonden');
 const line=coords.map(a=>[a[1],a[0]]);
 if(!line.every(validXY))throw Error('Onverwacht kaartgebied');
 // De route loopt tot het dichtstbijzijnde punt op de weg. De resterende afstand staat bij het traject.
 const limit=g.profile==='foot'?1.5:5;
 const snaps=r.waypoints.map((w,i)=>{
  const p=[w.location[1],w.location[0]];
  if(!validXY(p)||geoDistance(p,g.coords[i])>limit||w.distance>limit*1000)throw Error('Een punt ligt te ver van de route');
  return p
 });
 // Gebruik de cumulatieve lengte om heen en terug op dezelfde straat van elkaar te onderscheiden.
 let sum=0;const len=line.map((a,i)=>{if(i)sum+=geoDistance(a,line[i-1]);return sum});
 let prior=0,travel=0;
 const index=snaps.map((p,j)=>{
  if(j===0)return 0;
  if(j===snaps.length-1)return line.length-1;
  travel+=trip.legs[j-1].distance/1000;
  let best=Infinity,at=-1;
  for(let i=prior;i<line.length;i++){
   const error=geoDistance(line[i],p);
   if(error>.04)continue;
   const score=error+Math.abs(len[i]-travel)*.03;
   if(score<best){best=score;at=i}
  }
  if(at<0)throw Error('Volgorde van de stops wijkt af');
  return prior=at
 });
 if(geoDistance(line[0],snaps[0])>.05||geoDistance(line.at(-1),snaps.at(-1))>.05)throw Error('Route sluit niet aan');
 return g.segs.map(s=>{
  const parts=trip.legs.slice(s.lo,s.hi);
  const km=parts.reduce((sum,a)=>sum+a.distance,0)/1000,seconds=parts.reduce((sum,a)=>sum+a.duration,0);
  const points=line.slice(index[s.lo],index[s.hi]+1);
  if(points.length<2||!Number.isFinite(km)||km<=0||!Number.isFinite(seconds)||seconds<=0||km>Math.max(3,geoDistance(s.from.pos,s.to.pos)*7+15))throw Error('Controleer de aansluiting op de weg');
  return {km,seconds,points}
 })
}
function applyRoad(g,list){
 if(!Array.isArray(list)||list.length!==g.segs.length||list.some(a=>!(a.km>0&&a.seconds>0&&Array.isArray(a.points)&&a.points.length>=2&&a.points.every(validXY))))throw Error('Geen weggegevens');
 g.segs.forEach((s,i)=>{const a=list[i];s.road={km:a.km,seconds:a.seconds,points:a.points,projected:a.points.map(project),offset:Math.max(geoDistance(gate(s.from,g.profile),a.points[0]),geoDistance(gate(s.to,g.profile),a.points.at(-1)))}});g.state='ready'
}
function startRoutes(){
 if(roadTimer&&typeof clearTimeout==='function')clearTimeout(roadTimer);
 if(!D){run=null;return}
 const p=dayPlan(D);
 run=p;
 for(const g of p.groups){
  if(loadRoad(g))continue;
  if(!routingOn)g.state='off';
  else if(typeof fetch!=='function'||typeof navigator!=='undefined'&&navigator.onLine===false)g.state='offline';
  else g.state='waiting'
 }
 if(p.groups.some(g=>g.state==='waiting'))roadTimer=setTimeout(advanceRoads,370)
}
function roadStatus(p){
 const states=p.groups.map(g=>g.state);
 if(!states.length)return p.segments.some(s=>!s.open)?'Indicatief':p.segments.some(s=>s.open)?'Locatie open':'Op locatie';
 if(states.some(x=>x==='waiting'||x==='loading'))return 'Route laden…';
 if(states.every(x=>x==='ready'))return 'Via wegennet';
 if(states.includes('ready'))return 'Deels berekend';
 if(states.includes('off'))return 'Wegen uit';
 if(states.includes('offline'))return 'Offline · raming';
 return 'Raming · probeer opnieuw'
}
function splitFailed(p,g){
 const parts=g.segs.map(s=>{
  const coords=s.via,part={profile:g.profile,coords,segs:[s],state:'waiting',key:g.profile+'_'+coords.map(p=>p.slice(0,2).map(x=>x.toFixed(6)).reverse().join(',')).join(';')};
  s.lo=0;s.hi=coords.length-1;s.group=part;loadRoad(part);return part
 });
 p.groups.splice(p.groups.indexOf(g),1,...parts)
}
// Een activiteit zonder bereikbare weg mag de rest van de dag niet breken. De route slaat die stop over.
function skipUnreachable(p){
 if(run!==p||p.demo||p.groups.some(g=>g.state==='waiting'||g.state==='loading'))return false;
 const broken=s=>s.group?.state==='error'&&/route gevonden|te ver van de route|aansluiting op de weg/.test(s.group.error||'');
 const ids=p.steps.filter(a=>activityKeys.has(a.kind)&&!a.back).map(a=>a.id).filter(id=>{
  const near=p.segments.filter(s=>s.profile&&(s.from.id===id||s.to.id===id));return near.length&&near.every(broken)
 });
 if(!ids.length)return false;
 for(const id of ids)offRoad.add(routeKey(p.n,id));
 startRoutes();updateDayHeading();listDay();schedule();return true
}
async function advanceRoads(){
 const p=run;
 if(!p||!D||bookOpen||!routingOn||roadBusy)return;
 const g=p.groups.find(g=>g.state==='waiting');if(!g)return;
 if(loadRoad(g)){renderRoads(p);return advanceRoads()}
 if(nextRoad>Date.now()){roadTimer=setTimeout(advanceRoads,nextRoad-Date.now()+10);return}
 nextRoad=Date.now()+1120;roadBusy=true;g.state='loading';
 let timer;
 try{
  const ctrl=new AbortController();timer=setTimeout(()=>ctrl.abort(),13000);
  const path=g.key.slice(g.profile.length+1),url='https://routing.openstreetmap.de/routed-'+g.profile+'/route/v1/driving/'+path+'?overview=full&geometries=geojson&steps=false&alternatives=false';
  const reply=await fetch(url,{signal:ctrl.signal,credentials:'omit'});
  if(!reply.ok)throw Error(reply.status===400?'Controleer de aansluiting op de weg':reply.status===429?'Routedienst tijdelijk bezet':'Routedienst niet bereikbaar');
  const result=verifyResponse(g,await reply.json());cacheRoad(g,result);applyRoad(g,result)
 }catch(e){
  const failed=e.name==='AbortError'||e.name==='TypeError';
  g.state=failed?'offline':'error';g.error=failed?'Geen verbinding met de routedienst':e.message;
  if(!failed&&g.segs.length>1&&!/bezet|bereikbaar/.test(g.error))splitFailed(p,g);
  if(failed||g.error.includes('bezet'))for(const other of p.groups)if(other.state==='waiting')other.state=g.state
 }finally{
  clearTimeout(timer);roadBusy=false;
  if(run===p&&D&&!bookOpen){renderRoads(p);if(skipUnreachable(p))return}
  advanceRoads()
 }
}
function renderRoads(p){
 if(run!==p)return;
 $('#ride4').innerHTML=totalLine(p);
 p.segments.forEach(s=>{const el=$('#km4-'+s.index);if(el)el.innerHTML=metricText(s)});
 if(calendar.open&&$('#modalTitle').textContent.startsWith('Trajecten'))routeDetail(true);
 if(!F&&!wide&&!app.classList.contains('expanded')&&base&&Math.abs(cam.s/base.s-1)<.01&&Math.hypot(cam.x-base.x,cam.y-base.y)*cam.s<3)fit(false);
 else schedule()
}
window.addEventListener('online',()=>{tileView='';tileFailedUntil=0;tileTemplate=null;if(run&&!bookOpen){for(const g of run.groups)if(g.state==='offline')g.state='waiting';advanceRoads()}schedule()});
function retryRoad(){
 if(run.skipped.length){offRoad.clear();routingOn=true;saveRoadPrefs();calendar.close();updateUI(false);return}
 routingOn=true;saveRoadPrefs();for(const g of run.groups)if(g.state!=='ready'&&g.state!=='loading'){g.state='waiting';g.error=''}
 renderRoads(run);advanceRoads()
}
function roadCredit(){
 const has=run?.segments.some(s=>s.road);
 const el=$('#roadcredit');el.hidden=!has;if(has&&!el.innerHTML)el.innerHTML=routeCredit
}
function lineFor(s){
 if(s.road)return s.road.projected;
 if(!s.profile||run.fallback)return s.path.map(project);
 return []
}
function routeOnDay(){
 const paths=run.segments.map(s=>({s,ps:lineFor(s)})).filter(a=>a.ps.length>1);
 const width=small?2.8:3.6;
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
 for(let pass=0;pass<2;pass++)for(const {s,ps} of paths){
  const paint=modeStyles[s.mode];
  const approx=!s.road&&s.profile;
  runPath(ps,false);
  ctx.strokeStyle=pass?paint.color:'#03100deb';ctx.lineWidth=pass?width:width+3.6;
  ctx.setLineDash(approx?[2,7]:s.road?(s.mode==='walk'?[1,5]:[]):paint.dash);
  ctx.stroke();ctx.setLineDash([]);
  if(pass&&s.road){
   // Een bereikbaar punt bij een wandeling kan verschillen van de plek op het wandelpad.
   for(const [a,b] of [[ps[0],s.from],[ps.at(-1),s.to]]){
    const x=xy(a),y=onmap(b.pos);
    if(Math.hypot(x[0]-y[0],x[1]-y[1])>9){
     ctx.beginPath();ctx.arc(...x,4,0,Math.PI*2);ctx.fillStyle=paint.color;ctx.fill();ctx.strokeStyle='#081710';ctx.lineWidth=1.5;ctx.stroke()
    }
   }
  }
 }
 ctx.restore()
}


function paintMetrics(used,l,r,t,b){
 if(!D||!run||cam.s<245||run.demo&&!run.segments.some(s=>s.road))return;
 let left=small?2:4;
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='600 '+(small?10.5:12)+'px DM,sans-serif';
 for(const s of run.segments){
  if(!left)break;
  if(!s.road||F&&s.from.id!==F&&s.to.id!==F)continue;
  const m=rowMetric(s),txt=distanceText(m.km)+' · '+minutesText(m.min),w=ctx.measureText(txt).width/2+11,h=small?10:12;
  const route=s.road.projected,points=route.map(xy);
  if(!points.length)continue;
  let length=0;
  let ds=points.map(([x,y],i)=>{if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);return length});
  if(length<2*w+105)continue;
  for(const frac of [.5,.4,.6,.3,.7,.2,.8]){
   let d=length*frac,i=ds.findIndex(n=>n>=d);if(i<=0)continue;
   let a=points[i-1],z=points[i],f=(d-ds[i-1])/Math.max(.0000001,ds[i]-ds[i-1]);
   let x=Math.round(a[0]+(z[0]-a[0])*f),y=Math.round(a[1]+(z[1]-a[1])*f),bounds=[x-w-5,y-h-5,x+w+5,y+h+5];
   if(x-w<l||x+w>r||y-h<t||y+h>b||used.some(v=>overlaps(v,bounds)))continue;
   ctx.beginPath();ctx.moveTo(x-w+h,y-h);ctx.lineTo(x+w-h,y-h);ctx.arc(x+w-h,y,h,-Math.PI/2,Math.PI/2);
   ctx.lineTo(x-w+h,y+h);ctx.arc(x-w+h,y,h,Math.PI/2,Math.PI*1.5);
   ctx.fillStyle='#061811f5';ctx.fill();ctx.strokeStyle=modeStyles[s.mode].color;ctx.lineWidth=1;ctx.stroke();
   ctx.fillStyle='#f0f9f2';ctx.fillText(txt,x,y+.5);used.push(bounds);left--;break
  }
 }
 ctx.restore()
}

// Google Maps krijgt plaatsnamen, zodat elke stop herkenbaar is en los te verwijderen. Zonder naam blijven de coördinaten over.
function mapArg(s){
 if(s.changed)return s.name+', '+s.c[2]+', Canada';
 if(!s.pos)return '';
 const place=locs[s.id];
 if(s.local&&s.query)return s.query+(/canada$/i.test(s.query)?'':country);
 if(s.local&&s.name!==place.name)return s.kind==='bed'?s.name+', Vancouver BC, Canada':s.replaced?s.name+country:place.query;
 return place?.query?(west?place.query.replace(/, Canada$/,'')+country:place.query):gate(s).slice(0,2).join(',')
}
const mapLinkFor=s=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(mapArg(s)||s.name+country);
function mapsDir(seq,mode){
 const vals=seq.map(mapArg).filter((v,i,all)=>v&&v!==all[i-1]);
 if(vals.length<2)return seq.length?mapLinkFor(seq[0]):'';
 const via=vals.slice(1,-1);
 return 'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(vals[0])+'&destination='+encodeURIComponent(vals.at(-1))+'&travelmode='+mode+(via.length?'&waypoints='+encodeURIComponent(via.join('|')):'')
}
function mapActions(plan){
 // De link volgt het gekozen filter en bevat dezelfde stops als de kaart.
 const all=plan.steps.slice();
 for(const {step} of plan.skipped)insertStop(all,step,plan.prev,plan.night);
 const rows=all.filter(s=>mapArg(s));
 const modes=new Set(plan.segments.filter(s=>!s.open).map(s=>s.mode));
 const mode=modes.size===1&&modes.has('walk')?'walking':modes.size===1&&modes.has('shuttle')?'transit':'driving';
 const current=rows.length===1,unresolved=plan.steps.some(s=>!s.pos);
 let url=mapsDir(rows,mode);
 if(current&&ruleDay(plan.n)===35)url='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(mapArg(rows[0]))+'&travelmode=driving';
 if(!rows.length)url='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(plan.day.title+country);
 return {rows,unresolved,url,current,mode,modes}
}
const extAttrs=' target="_blank" rel="noopener noreferrer"';
function mapsButton(p){
 const m=mapActions(p),label=p.demo?'Google Maps':m.current&&!m.unresolved?'Plek in Maps':'Google Maps';
 const title=(m.unresolved?'Bekende punten':'Dagroute')+' · '+m.rows.map(s=>s.name).join(' → ');
 return '<a class="openMaps" href="'+esc(m.url)+'"'+extAttrs+' title="'+esc(title)+'" aria-label="Google Maps · '+esc(title)+'">'+ico('dir')+label+ico('out')+'</a>'
}
// Officiële Uber-link. Uber ontvangt het adres pas als je zelf op de knop tikt.
function uberLink(from,to){
 const q=new URLSearchParams({action:'setPickup'});
 for(const [k,s] of [['pickup',from],['dropoff',to]]){q.set(k+'[latitude]',s.pos[0]);q.set(k+'[longitude]',s.pos[1]);q.set(k+'[nickname]',s.name)}
 return 'https://m.uber.com/ul/?'+String(q).replaceAll('+','%20')
}
function uberCard(p){
 if(p.day.mode!=='uber'||p.demo)return '';
 const {first:from,night:to}=p;
 return '<div class="tripnotice ubercard"><strong>'+ico('taxi')+'Met de Uber naar het hotel</strong><div class="line tools4">'+(to?.pos?
  '<a class="openlink" href="'+esc(uberLink(from,to))+'"'+extAttrs+'>Open Uber '+ico('out')+'</a>':
  '<button class="trackbtn" data-action="lodging" data-val="hotel">Vul het hoteladres in</button>')+'</div></div>'
}
// Reserve als de telefoon de hele route niet opent: elk stuk apart. De browser op een telefoon kent hooguit drie tussenstops.
function mapLegs(m){
 const seq=m.rows.filter((s,i,all)=>!i||mapArg(s)!==mapArg(all[i-1]));if(seq.length<3)return '';
 return '<details class="maplegs"><summary>Route per stuk openen</summary>'+seq.slice(1).map((s,i)=>'<a class="openlink" href="'+esc(mapsDir([seq[i],s],m.mode))+'"'+extAttrs+'><span>'+esc(seq[i].name)+' → '+esc(s.name)+'</span>'+ico('out')+'</a>').join('')+'</details>'
}
function mapNote(p){
 const m=mapActions(p),via=m.rows.length-2,notes=[];
 if(m.unresolved)notes.push('De route gebruikt de bekende punten. Tik op de ontbrekende slaapplek om het adres aan te vullen.');
 if(via>9)notes.push('Meer dan negen tussenstops. Open de route per stuk.');
 else if(via>3)notes.push('Op een telefoon zonder de Maps-app werken hooguit drie tussenstops. Open de route dan per stuk.');
 if(m.modes.has('shuttle')||m.modes.has('boat'))notes.push('De oversteek of shuttle volgt de dienstregeling. Rijd alleen tot de opstapplaats.');
 else if(m.modes.has('walk')&&m.mode==='driving')notes.push('Ook de wandelstops staan in de link. Stap bij het wandelen in Maps over op lopen.');
 const legs=p.demo?'':mapLegs(m);
 return (notes.length?'<div class="mapHint5">'+ico('dir')+'<span><b>Google Maps</b> · '+notes.map(esc).join(' ')+'</span></div>':'')+legs
}


function metricText(s){
 const m=rowMetric(s),label=modeStyles[s.mode].name;
 if(m.open)return '<span>Adres volgt</span>';
 const prefix=m.actual?'':'≈ ';
 const km=distanceText(m.km),tm=minutesText(m.min);
 return '<b>'+esc(label)+'</b><span>'+prefix+km+'</span><span>'+(s.scheduled||!m.min?'':'± ')+tm+'</span>'+(s.road?.offset>1?'<i>nog '+distanceText(Math.round(s.road.offset*10)/10)+' naast de weg</i>':s.road?.offset>.15?'<i>tot de weg</i>':'')
}
function overviewTime(p,detail=false){
 const t=routeTotals(p);
 if(!p.segments.length)return 'Geen rit gepland';
 if(!Object.keys(t.modes).length)return 'Route wacht op hoteladres';
 const main=t.modes.camper,extra=t.modes.ferry,walk=t.modes.walk;
 let text=main?distanceText(main.km)+' · ± '+minutesText(main.min)+' '+ride:distanceText(t.km)+(t.minutes?' · ± '+minutesText(t.minutes):'')+(t.minutes&&walk&&Object.keys(t.modes).length===1?' lopen':'');
 if(main&&extra)text+=' + '+minutesText(extra.min)+' ferry';
 if(t.unknown)text+=' · deels';
 if(p.groups.some(g=>g.state!=='ready'))text='≈ '+text;
 return text
}
function totalLine(p){
 const t=routeTotals(p),sum=t.modes.camper&&Object.keys(t.modes).length>1?'<span>'+(t.unknown?'Bekend':'Totaal')+' '+distanceText(t.km)+' · '+minutesText(t.minutes)+'</span>':'';
 const state=roadStatus(p),done=p.groups.length&&p.groups.every(g=>g.state==='ready');
 return '<button class="tripTotal" data-action="segments" title="Afstanden, tijden en route-instellingen">'+ico(p.segments.some(s=>s.mode==='camper')?'camper':p.segments.some(s=>s.mode==='walk')?'walk':'route')+'<strong>'+esc(overviewTime(p))+'</strong>'+ico('chev')+'</button>'+
 '<div class="status4 '+(done?'calced':'')+'">'+(p.groups.length?'<button data-action="segments">'+esc(p.fallback&&!done?'Schets · '+state:state)+'</button>':'')+
 (p.segments.some(s=>s.mode==='camper'&&s.road)?'<span>+'+vanMargin+'% rijtijd</span>':'')+sum+
 (p.groups.some(g=>g.state!=='ready'&&g.state!=='loading'&&g.state!=='waiting')?'<button data-action="schematic">'+(p.fallback?'Verberg schets':'Toon schets')+'</button>':'')+'</div>'
}
function sleepRibbon(p){
 const a=p.prev,b=p.night;
 if(p.demo)return '<div class="nightSummary">Voorbeelddag · fictieve tijden en oversteek</div>';
 function btn(s,role){
  const short=s.local||s.changed?s.name:(locs[s.id].short||s.name).replace(/ Campground$| RV Resort$/,'');
  const label=esc(role+' · '+s.name);
  return '<button data-action="lodging" data-val="'+s.id+'" title="'+label+'" aria-label="'+label+'">'+ico(s.kind==='bed'?'bed':'camp')+'<span>'+esc(short)+'</span></button>'
 }
 let names=p.same&&b?ico('loop')+'<span>Terug bij</span>'+btn(b,'Gisteren en vanavond'):
  a&&b?btn(a,'Hier sliepen we')+ico('right')+btn(b,'Hier slapen we vanavond'):
  b?'<span>Vanavond</span>'+btn(b,'Hier slapen we vanavond'):
  a?btn(a,'Hier sliepen we')+ico('right')+'<span>Terugvlucht</span>':'';
 const parkedNote=p.rest?' · '+(p.segments.some(s=>s.mode==='camper')?modeStyles.camper.name+' gaat mee':modeStyles.camper.name+' blijft staan'):'';
 const note=b?.nights>1?'Nacht '+(p.n-b.first+1)+' van '+b.nights+' · '+periodOf(b):a&&b?'Andere slaapplek':p.day.subtitle;
 return '<div class="sleepPath">'+names+'</div><div class="nightSummary">'+esc(note+parkedNote)+'</div>'
}
function updateDayHeading(){
 const p=run;
 $('#summary').innerHTML='<div class="daytitle"><h2>'+esc(p.day.title)+'</h2>'+mapsButton(p)+'</div>'+sleepRibbon(p)+'<div id="ride4">'+totalLine(p)+'</div>'
}
function showDay(){
 const demo=inDemo();
 $('#daylabel').innerHTML=demo?'Voorbeelddag<small>Victoria</small>':'Dag '+String(D).padStart(2,'0')+'<small>'+esc(dayName(D))+(today===D?' · vandaag':'')+'</small>';
 $('#previous').hidden=$('#next').hidden=demo;
 $('#previous').disabled=D<=1;$('#next').disabled=D>=days.length;
 $('#endDemo').hidden=!demo;
 updateDayHeading();listDay();$list.scrollTop=0;if(F)reveal()
}
function placeCard(s){
 const camp=s.kind==='camp',status=s.status||'Open';
 const role=s.begin&&s.finish?'Start en eind · beide nachten hier':s.begin?'Start · hier sliepen we':s.finish?(run.same?'Eind · terug voor de nacht':'Eind · hier slapen we'):(s.interim&&s.id===run.first.id?'Terug bij de '+ride:s.interim?'Aankomst · camping':'Verblijf');
 const sub=s.nights>1?stayText(s):run.demo?'Fictief verblijf':s.night?periodOf(s):'';
 return '<article class="entry stay4 '+(s.begin?'begins4':'')+'"><button class="row" data-action="lodging" data-val="'+s.id+'"><span class="icon">'+badge(camp?'camp':'bed',s.number)+'</span><span class="rtext"><span class="statusline">'+(s.time?'<time>'+esc(s.time)+'</time>':'')+role+'</span><strong>'+esc(s.name)+'</strong><span class="desc">'+esc([sub,s.pos?status:'Locatie open'].filter(Boolean).join(' · '))+'</span></span>'+ico('chev')+'</button></article>'
}
function journeyRow(s){
 if(s.back)return '<article class="entry stay4 back"><div class="row"><span class="icon">'+badge('camper',s.number)+'</span><span class="rtext"><span class="statusline">Terug bij de '+ride+'</span><strong>'+esc(s.name)+'</strong></span></div></article>';
 if(s.stay)return placeCard(s);
 let item=row(s);
 if(s.begin||s.finish)item=item.replace('class="statusline">','class="statusline"><b class="endtag">'+(s.begin?'Start':'Eind')+'</b>');
 if(s.begin)item=item.replace('class="entry ','class="entry begins4 ');
 return item
}
function journeyLine(s){
 return '<div class="link4 '+s.mode+'"><button data-action="'+(s.open?'lodging':'segments')+'" data-val="'+(s.open?(s.from.pos?s.to.id:s.from.id):s.index)+'" id="km4-'+s.index+'">'+metricText(s)+'</button></div>'
}
function skipNote(p){
 return p.skipped.length?'<div class="tripnotice"><strong>Niet in de berekende route</strong><p>'+esc(p.skipped.map(a=>a.step.name).join(', '))+'. De routedienst vindt hier geen weg. De stop blijft wel in Google Maps staan.</p><button class="trackbtn" data-action="retry">Opnieuw proberen</button></div>':''
}
// Een voorstel of idee: foto, advies en feiten. Open zie je alles wat je nodig hebt om te kiezen.
function ideaRow(item){
 const k=item.id,v=locs[k],g=guideFor(item),open=F===k,{icon,label,tone}=symbolOf(item),facts=g?[rideText(g),factsOf(g)].filter(Boolean).join(' · '):travelText(item);
 return '<div class="entry idea5 tone-'+tone+(open?' active':'')+'" id="entry-'+k+'"><button class="row" data-action="focus" data-val="'+k+'" aria-expanded="'+open+'"><span class="shot">'+ico(icon)+thumb(g)+'</span><span class="rtext"><span class="tags">'+(tierOf(item)===2?'<i class="kept">Grabbelbak</i>':'')+tagsOf(g)+'</span><strong>'+esc(v.name)+'</strong><span class="desc">'+esc([label,facts].filter(Boolean).join(' · '))+'</span></span>'+ico('down')+'</button>'+(open?ideaMore(item,g):'')+'</div>'
}
function ideaMore(item,g){
 const loose=item.id.startsWith('gids-'),on=db.state==='aan';
 return '<div class="more appear">'+(on||!loose?statusPicker(item):'<p class="tripnotice">Log in om samen te kiezen.</p><button class="trackbtn" data-action="menu">Naar inloggen</button>')+(v=>v?'':'<p class="tripnotice">Dit idee heeft nog geen kaartpunt. Bij Definitief of Concept vraagt de site om de plaats.</p>')(locs[item.id].pos)+(g?about(g,item):'')+(on?'<div class="line tools4 quick5">'+(loose?'<button class="trackbtn" data-action="addidea" data-id="'+esc(item.id)+'">'+ico('edit')+'Aanpassen en toevoegen</button>':quickEdit(item))+'</div>':'')+'</div>'
}
// Foto's, uitleg en links uit de gids. Op de kaart en bij Snel kiezen staat dezelfde tekst.
const about=(g,item)=>gallery(g)+'<div class="meta">'+factChips(g).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>'+story(g)+'<div class="links5">'+linkRow(g,'trackbtn',locs[item.id].query?locs[item.id].query+country:'')+'</div>';
const timeField=id=>'<label class="trackbtn time5">Tijd<input type="time" data-time="'+esc(id)+'" value="'+esc(vault?.times?.[routeKey(D,id)]||'')+'"></label>';
// Snel aanpassen zonder venster: een dag eerder of later, tijd, weghalen of alles.
function quickEdit(item){
 const id=esc(item.id),b=(act,val,i,t,off)=>'<button class="trackbtn" data-action="'+act+'" data-val="'+val+'" data-id="'+id+'"'+(off?' disabled':'')+'>'+ico(i)+t+'</button>';
 return b('moveact',-1,'left','Dag '+(D>1?D-1:''),D<2)+b('moveact',1,'right','Dag '+(D<days.length?D+1:''),D>=days.length)+(shared.planning?timeField(item.id):'')+b('editact',id,'edit','Alles wijzigen')
}
// Ferry, tankstop, rit of klus: wel een tijd en notitie, geen keuze of andere dag. Alleen wat je kunt missen, mag eruit.
const practicalKeys=new Set(['arrival','departure','ferry','checkin','watertaxi','pickup','return','camper','pause','rest','task']),mayskip=new Set(['camper','pause','rest','task']);
function stopEdit(item){
 const kind=kindOf(item),id=esc(item.id);
 if(inDemo()||!practicalKeys.has(kind)||!findItem(D,item.id))return '';
 if(db.state!=='aan')return '<button class="trackbtn" data-action="menu">Log in om dit aan te passen</button>';
 return '<div class="line tools4 quick5">'+(shared.planning?timeField(item.id):'')+'<button class="trackbtn" data-action="editact" data-val="'+id+'" data-id="'+id+'">'+ico('edit')+'Notitie</button>'+(mayskip.has(kind)?'<button class="trackbtn" data-action="skipstop" data-id="'+id+'">'+ico('close')+'Overslaan</button>':'')+'</div>'
}
function skipStop(id){
 const item=findItem(D,id);if(!item||!mayskip.has(kindOf(item)))return;
 const step=[['activiteiten/'+(item.moved||D)+'_'+id,{weg:true},{weg:null}]];
 undoList.push({step,n:D,id});F='';applyStep(step);toast((locs[id].short||locs[id].name)+' overgeslagen',true);updateUI()
}
function addIdea(g){prep.activityForm('',+g.dag,{...fromGuide(g),...(g.pos?{}:{vraag:shortName(g)})})}
// Verplaatst een activiteit. De status, het vervoer en de tijd gaan mee.
function moveActivity(id,to){
 const item=findItem(D,id),from=D;if(!item||!days[to-1])return;
 if(findItem(to,id)){toast('Deze activiteit staat al op dag '+to+'.');return}
 const own=id.startsWith('eigen-'),home=item.moved||from,key=own?id:home+'_'+id,a=routeKey(from,id),b=routeKey(to,id),time=vault?.times?.[a],old={status:shared.choices[b]?.status??null,vervoer:shared.choices[b]?.vervoer??null};
 const step=[['activiteiten/'+key,{dag:own||to!==home?to:null},{dag:own||from!==home?from:null}],['keuzes/'+b,{status:levelOf(statusOf(item)),vervoer:ownTravel[a]||null},old]];
 if(tierOf(item)===PROPOSAL)step[1][1].status=null;
 undoList.push({step,n:from,id,...(time?{time:[a,b,time]}:{})});applyStep(step);if(time){savePlanning('times',b,time);savePlanning('times',a,'')}
 toast((locs[id].short||locs[id].name)+' staat nu op dag '+to,true);goDay(to,id)
}
function nextOpen(){
 const n=[...days.keys()].map(i=>(D+i)%days.length+1).find(n=>openCount(n));
 if(n)goDay(n);else toast('Er zijn geen voorstellen meer.')
}
const activitiesOf=n=>{const {items,other}=fullStops(n);return items.concat(other).filter(s=>activityKeys.has(kindOf(s))&&statusOf(s)!=='Afvaller')};
const openCount=n=>activitiesOf(n).filter(s=>tierOf(s)===PROPOSAL&&rankOf(guideFor(s))<3).length;
function listDay(){
 const d=dayAt(D),p=run;if(!p)return;
 let html=p.steps.map((a,i)=>(i?journeyLine(p.segments[i-1]):'')+journeyRow(a)).join('');
 const open=choice===PROPOSAL&&west&&!inDemo(),left=d.other.filter(o=>tierOf(o)===PROPOSAL).length;
 $list.innerHTML=(open?'<section class="ideas">'+lookRow()+(d.other.length?'<h3>'+(left?left+(left===1?' voorstel':' voorstellen')+' om te kiezen':'Alles op deze dag is gekozen')+'</h3>'+d.other.map(ideaRow).join(''):'<p class="none">'+(look?'Geen voorstellen met dit filter.':guide.activiteiten.length?'Alles op deze dag is gekozen.':'De voorstellen worden geladen…')+'</p>')+(left||look?'':'<button class="trackbtn" data-action="nextopen">'+ico('right')+'Naar de volgende dag met voorstellen</button>')+'</section><h3 class="planhead">De dag tot nu toe</h3>':'')+
 '<div class="ribbon4">'+html+'</div>'+p.notes.map(row).join('')+
 (inDemo()?'':skipNote(p)+onMapDay()+uberCard(p))+(inDemo()?'':privateNotes(D)+dayTools())+mapNote(p)
}
function routeDetail(refresh=false){
 const p=run;if(!p)return;
 const before=refresh?calendar.scrollTop:0;
 const expanded=refresh&&$('.prefs4')?.open;
 const t=routeTotals(p);
 const sub=Object.entries(t.modes).map(([m,v])=>'<div class="rollup">'+modeLine(m)+'<b>'+distanceText(v.km)+'</b><span>'+(v.min?minutesText(v.min):'tijd open')+'</span></div>').join('');
 const errors=p.groups.map(g=>g.error).filter(Boolean);
 const lines=p.segments.map((s,i)=>{
  const m=rowMetric(s),link=(!s.open&&s.profile)?'<a class="openlink" href="'+esc(mapsDir([s.from,s.to],s.profile==='foot'?'walking':'driving'))+'"'+extAttrs+'>Bekijk in Maps '+ico('out')+'</a>':'';
  return '<article class="leg"><b>'+esc(s.from.name)+' → '+esc(s.to.name)+'</b><div class="results4">'+metricText(s)+'</div><div class="line"><small>'+esc(s.open?'Locatie open':s.road?'Wegennet':s.scheduled?'Vaartijd uit de planning':s.profile?'Raming op basis van planning of schets':'Schematisch')+'</small>'+link+'</div></article>'
 }).join('');
 const gap=p.groups.some(g=>g.state!=='ready');
 modalPage(p.demo?'Trajecten · Victoria':'Trajecten · dag '+D,
 '<div class="overline">'+esc(p.day.title)+' · '+esc(roadStatus(p))+'</div>'+sub+
 '<div class="rollup total4"><strong>'+(t.unknown?'Bekend deel':'Totaal')+'</strong><b>'+(p.segments.length&&!Object.keys(t.modes).length?'adres volgt':distanceText(t.km))+'</b><b>'+(t.unknown&&!t.minutes?'tijd open':minutesText(t.minutes))+'</b></div>'+
 '<p class="tiny">Reistijd zonder pauzes, wachttijd en activiteiten. De camping en de start van een pad kunnen naast de rijweg liggen. Wandelingen op de bestemming tellen apart.</p>'+
 (errors.length?'<p class="tripnotice">'+esc(errors[0])+'. '+(p.fallback?'De gestippelde lijn is een schets.':'Onbekende wegen blijven buiten beeld.')+'</p>':'')+
 (gap?'<div class="line tools4"><button data-action="schematic">'+(p.fallback?'Verberg schets':'Toon schets')+'</button><button data-action="retry">Opnieuw berekenen</button></div>':'')+
 '<div class="line tools4">'+mapsButton(p)+'</div>'+mapNote(p)+
 '<details class="prefs4"><summary>Rijtijd en route-instellingen</summary><p>De rijtijd is de autorijtijd met je eigen marge.'+(byCar?'':' Dit is geen navigatie voor de afmetingen van de camper.')+'</p><div class="line tools4">'+[0,10,20,30].map(v=>'<button data-action="margin" data-val="'+v+'" aria-pressed="'+(vanMargin===v)+'">+'+v+'%</button>').join('')+'</div><p>Op een dag met dezelfde camping lopen we tot deze afstand, enkele reis. Is het verder, dan gaat de '+ride+' mee.</p><div class="line tools4">'+[1,2,3].map(v=>'<button data-action="walklimit" data-val="'+v+'" aria-pressed="'+(walkLimit===v)+'">'+v+' km</button>').join('')+'</div><p>Bij elke geopende dag worden de coördinaten van de zichtbare trajecten naar de routedienst gestuurd, zonder namen of reserveringen. Berekende lijnen blijven tijdelijk beschikbaar in dit tabblad.</p><div class="tools4"><button data-action="autoroute">Wegen automatisch ophalen · '+(routingOn?'aan':'uit')+'</button></div></details>'+
 '<details><summary>Hoe lees ik deze tijden?</summary><p>Een ≈ geeft een voorlopige afstand aan. Waar beschikbaar verdelen we de bestaande dagraming over de tussenstops. Anders gebruiken we de lengte van de schets, een omwegfactor en een indicatief tempo van 25, 45 of 65 km/u volgens de afstand. Voor voettrajecten rekenen we dan met 4 km/u. De extra marge geldt alleen voor berekende autoroutes. Vaartijden volgen de planning. Tijd op de bestemming telt niet mee. De geselecteerde activiteiten bepalen de kaart en het dagtotaal. Google Maps gebruikt dezelfde selectie.</p></details>'+
 (lines||'<p>Vandaag is er geen verplaatsing in deze selectie.</p>')+'<div class="legal">'+routeCredit+'</div>');
 if(expanded&&$('.prefs4'))$('.prefs4').open=true;
 calendar.scrollTop=before
}




let selectedStay=null;
function openStay(id,day=D){
 const s=run?.steps.find(a=>a.id===id&&a.stay)||stayFor(day);
 if(!s||s.id!==id)return;
 selectedStay=s;
 const c=s.c,hotel=s.kind==='bed';
 const focus=s.pos&&run?.pins.some(a=>a.id===id);
 const which=run?.demo?'Voorbeeld · Victoria':run?.same?'Hier sliepen we en hier blijven we':s.begin?'Vorige overnachting':'Overnachting vanavond';
 modalPage(hotel?'Hotel':'Camping','<section class="stayInfo"><div class="overline">'+esc(D?which:c?.[2]||'Verblijf')+'</div><h3>'+esc(s.name)+'</h3>'+
 '<div class="stayPeriod">'+ico('moon')+esc(s.night?stayText(s):'Voorbeelddag')+'<b>'+esc(s.status||'Open')+'</b></div>'+

 '<div class="line tools4">'+(focus?'<button data-action="stayfocus" data-val="'+id+'">'+ico('fit')+' Op kaart</button>':'')+
 (mapArg(s)?'<a href="'+esc(mapLinkFor(s))+'"'+extAttrs+'>Google Maps ↗</a>':'')+'</div>'+
 campFacts(s)+reservationPanel5(s)+'<p id="shareNote" role="status"></p>'+stayForm(s)+
 (s.key?'<details class="stayEdit" '+(!s.pos?'open':'')+'><summary>'+(s.pos?'Kaartpunt aanpassen':'Locatie invullen')+'</summary><p>Plak de coördinaten van de ingang uit Google Maps. Dit wijzigt de aansluitende dagroutes. Ben je ingelogd, dan delen jullie dit punt. Voor de wegberekening worden deze punten online gebruikt.</p>'+
 (hotel?'<label>Hotelnaam<input maxlength="110" id="stayName" value="'+esc(s.name)+'"></label>':'')+
 '<label>Breedtegraad, lengtegraad<input id="stayGPS" autocomplete="off" placeholder="49.281, -123.118" value="'+esc(s.pos?.slice(0,2).join(', ')||'')+'"></label><div class="line tools4"><button data-action="savepos">Bewaar locatie</button>'+(s.local?'<button data-action="resetpos">Herstel bron</button>':'')+'</div><p role="status" id="stayMsg"></p></details>':'')+'</section>')
}
function saveStay(reset=false){
 const s=selectedStay;if(!s?.key)return;
 if(reset)delete bookPins[s.key];
 else {
  const name=s.kind==='bed'?$('#stayName').value.trim():s.name;
  const pos=$('#stayGPS').value.trim().split(/\s*[,;]\s*|\s+/).map(Number);
  if(!name||pos.length!==2||!fixedPoint(pos)){$('#stayMsg').textContent='Controleer de naam en de twee coördinaten. Gebruik een punt als decimaalteken.';return}
  bookPins[s.key]={pos,name,...(s.query&&name===s.name?{zoek:s.query}:{})}
 }
 db.choose('punten/'+s.key,reset?null:{zoek:null,...bookPins[s.key]});
 try{localStorage.setItem(spaceKey,JSON.stringify(bookPins))}catch{alert('De wijziging is alleen geldig zolang dit venster open blijft.')}
 calendar.close();F='';updateUI();if(!D)schedule()
}
function locationAction(k){
 const a=run?.steps.find(s=>s.id===k&&s.stay);
 if(a){openStay(k);return}
 focusStop(k)
}
function dayPins(addMark){
 const p=run;
 for(const a of p.pins)addMark(a,D,a.number-1,a.mapStart?'l':a.number%2?'r':'l',{step:a});
 for(const a of p.day.other)addMark(a,D,-1,'r',{option:true})
}
function alignPoint(id){
 const pos=run?.pins.find(a=>a.id===id)?.pos;
 return pos||pointFor(id)
}
function pointBadge(a,title){
 if(!a)return title;
 const t=a.stay&&a.local?a.name:title;
 if(a.firstKnown)return 'Eerste bekende punt · '+t;
 if(a.mapStart&&a.mapEnd)return 'Start & eind · '+t;
 if(a.mapStart)return 'Start · '+t;
 if(a.mapEnd)return 'Eind · '+t;
 return t
}



// Vereenvoudigde haven voor de voorbeelddag en de stadsdag zolang er geen stratenkaart is.
const vicWater=[
 [48.413,-123.413],[48.42,-123.403],[48.4226,-123.401],[48.4249,-123.399],[48.4255,-123.3971],[48.42643,-123.3968],[48.4267,-123.3966],[48.4274,-123.3952],[48.4284,-123.3942],[48.4278,-123.3929],[48.42725,-123.3931],[48.42692,-123.39185],[48.42747,-123.39066],[48.42677,-123.38924],[48.42686,-123.3878],[48.42632,-123.386],[48.4265,-123.3844],[48.42703,-123.38374],[48.4269,-123.3821],[48.42766,-123.38012],[48.42739,-123.37797],[48.42637,-123.37662],[48.42633,-123.37517],[48.4274,-123.3746],[48.4288,-123.3745],[48.4305,-123.3764],[48.4326,-123.3758],[48.435,-123.3773],[48.43905,-123.383],[48.43891,-123.378],[48.435,-123.374],[48.43256,-123.37159],[48.42947,-123.37173],[48.428,-123.37116],[48.42638,-123.37152],[48.42535,-123.37086],[48.42498,-123.37105],[48.4241,-123.37026],[48.42328,-123.36958],[48.42269,-123.36909],[48.42221,-123.36928],[48.4221,-123.37143],[48.42218,-123.3729],[48.42247,-123.37351],[48.42258,-123.3747],[48.42292,-123.3755],[48.42306,-123.377],[48.42385,-123.37795],[48.42405,-123.37962],[48.42346,-123.38021],[48.42324,-123.38284],[48.42315,-123.38393],[48.4228,-123.38464],[48.42243,-123.38509],[48.42274,-123.38696],[48.42236,-123.38741],[48.42103,-123.38793],[48.42062,-123.38993],[48.42001,-123.38982],[48.42038,-123.38764],[48.41906,-123.3878],[48.41819,-123.38978],[48.41784,-123.38942],[48.41839,-123.38754],[48.41746,-123.38767],[48.41518,-123.38992],[48.41542,-123.38822],[48.41623,-123.38699],[48.4143,-123.3867],[48.41389,-123.38532],[48.41159,-123.38523],[48.41003,-123.38323],[48.40806,-123.37584],[48.4074,-123.37085],[48.4088,-123.36608],[48.40708,-123.35734],[48.405,-123.351],[48.392,-123.351],[48.392,-123.426],[48.413,-123.413]
].map(project);
function nearVic(){return (inDemo()||ruleDay(D)===4)&&cam.s>4550&&Math.abs(cam.x+3.384)<.037&&Math.abs(cam.y-project([48.425,-123.383])[1])<.032}
function drawVictoria(){
 if(!nearVic())return;
 ctx.save();ctx.fillStyle='#153626';ctx.fillRect(0,0,screenW,screenH);
 runPath(vicWater,false);ctx.fillStyle='#0a2531';ctx.fill();ctx.lineWidth=1.35;ctx.strokeStyle='#417064';ctx.stroke();
 ctx.restore()
}
function vicNames(used,l,r,t,b){
 if(!nearVic())return;
 const full=cam.s>17000;
 const labels=[['Victoria Harbour',48.42559,-123.3843,true],['James Bay',48.41792,-123.37378],['Songhees',48.4298,-123.382],['Old Town',48.42652,-123.36607],['Westbay',48.429,-123.3988],['Inner Harbour',48.42469,-123.3736,true]];
 if(full&&!roadNames.length)labels.push(['Belleville St',48.42133,-123.37352],['Douglas St',48.42835,-123.36477],['Wharf St',48.42576,-123.36967],['Ogden Point',48.4147,-123.3851],['Laurel Point',48.42341,-123.37842]);
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 for(const [name,lat,lon,water] of labels){
  if(roadNames.some(([n])=>n===name))continue;
  const [x,y]=onmap([lat,lon]),size=small?10.5:water?13:12;
  ctx.font='500 '+size+'px DM,sans-serif';
  const w=ctx.measureText(name).width/2+6,box=[x-w,y-10,x+w,y+10];
  if(box[0]<l||box[2]>r||box[1]<t||box[3]>b||used.some(a=>overlaps(a,box)))continue;
  ctx.fillStyle=water?'#8ec8d4':'#a6bdad';
  ctx.lineWidth=3;ctx.strokeStyle='#0b211ede';ctx.strokeText(name,x,y);ctx.fillText(name,x,y);used.push(box)
 }
 ctx.restore()
}


const buttons=new Map();
const overlaps=(a,b)=>a[2]>b[0]&&a[0]<b[2]&&a[1]<b[3]&&a[3]>b[1];
function pinSet(){
 const pts=[];
 function addMark(item,n,idx,pref,opts={}){
  const id=item.id,loc=locs[id];if(!loc.pos&&!opts.step?.pos)return;
  const {icon,label,tone,k}=symbolOf(item),chosen=D&&F===id,idea=candidate(item),essential=['camp','bed','arrival','departure'].includes(k);
  let title=loc.short||loc.name;
  if(k==='camp'){const c=bookModel.camp(n);if(c&&bookModel.place(c)!==c[3])title='Regio · '+c[2]}
  if(opts.origin)title='Start · '+title;
  if(k==='arrival'&&id==='yvr')title='Aankomst · YVR';
  if(k==='departure'&&id==='yvr')title='Terugvlucht · YVR';
  if(k==='start'&&!opts.origin&&id==='rat')title='Parksville';
  title=pointBadge(opts.step,title);
  const p=chosen?24:opts.step?.mapStart?20:opts.step?.mapEnd?18:opts.origin?5:essential?12:tone==='sea'?10:8;
  pts.push({id,d:n,pref,pri:p,title,aria:label+' · '+(opts.step?title:loc.name),selected:chosen,day:!!D,origin:opts.origin,
   cls:'daypoint pictogram '+(opts.step?.mapStart?'origin4 ':'')+(opts.step?.mapEnd?'destination4 ':'')+'tone-'+tone+' kind-'+k+(chosen?' selected':'')+(idea?' idea':'')+(!D?' compact':''),
   html:badge(icon,D&&idx>=0?idx+1:0)})
 }
 if(D){
  dayPins(addMark);
 }else{
  const ratio=cam.s/Math.min(screenW/12.5,(screenH*.72)/7);
  const close=ratio>2.25||S;
  for(const [id,title,day,pref,level] of places){
   const start=west&&id==='van';
   if(!inStage(day))continue;
   if(level>1&&!S&&ratio<1.46)continue;
   if(small&&!S&&ratio<1.37&&['ramp','light','kick','hat','oka'].includes(id))continue;
   if(close&&id!=='van'){
    const entry=dayAt(day).stops.find(o=>o.id===id);
    if(entry){addMark(entry,day,-1,pref);continue}
   }
   if(id==='van'&&close)continue;
   pts.push({id,title:start&&!small?'Vancouver · aankomst':title,d:day,pref,aria:start?'Aankomst in Vancouver':title,pri:start?12:level===1?10:7,cls:start?'cityStart':level>1&&!S?'second':'',html:start?ico('arrival'):''})
  }
  if(close)for(const d of visibleDays())for(const item of d.stops){
    if(pts.find(t=>t.id===item.id)||!locs[item.id].pos)continue;
    const k=kindOf(item);
    if(!['camp','arrival','departure','ferry','checkin','pickup','return','start'].includes(k)&&ratio<3.6)continue;
    addMark(item,d.day,-1,'r')
  }
 }
 return pts.sort((a,b)=>b.pri-a.pri)
}
function labelMap(){
 let used=[],taken=[],kept=new Set(),marks=pinSet(),obs=[];
 const w=screenW,h=screenH,pad=small?5:12;
 let l=small?5:Math.max(3,box.l-(D?10:35)),r=w-pad,top=box.t-1,bot=box.b+3;
 const keyRect=$('#key').getBoundingClientRect();if(keyRect.width)obs.push([keyRect.left-4,keyRect.top-4,keyRect.right+3,keyRect.bottom+4]);
 const control=$('#controls').getBoundingClientRect();obs.push([control.left-6,control.top-4,control.right+5,control.bottom+5]);
 if(!D){const compass=$('.compass').getBoundingClientRect();obs.push([compass.left-4,compass.top-5,compass.right+6,compass.bottom+4])}
 markers=[];
 for(const a of marks){
  let [x,y]=onmap(a.day?alignPoint(a.id):a.id);
  if(x<l-4||x>r+4||y<top-4||y>bot+2)continue;
  const orig=[x,y],sz=a.cls.includes('daypoint')?(D?(small?18:20):(small?13:15)):a.cls==='cityStart'?12:small?6:8;
  const free=(x,y)=>!used.some(b=>Math.hypot(x-b.x,y-b.y)<(b.sz+sz+(D?7:4)))&&!obs.some(o=>overlaps(o,[x-sz,y-sz,x+sz,y+sz]));
  if(!free(x,y)){
   if(!a.day)continue;
   let placed=false;
   for(let dist of [36,44,49,59,68,85,96])for(let q=0;q<12&&!placed;q++){
    let u=x+Math.sin(q*Math.PI/6)*dist,v=y-Math.cos(q*Math.PI/6)*dist;
    if(u<l+sz||u>r-sz||v<top+sz||v>bot-sz||!free(u,v))continue;
    placed=true;x=u;y=v
   }
   if(!placed&&!a.selected)continue;
   ctx.beginPath();ctx.moveTo(...orig);ctx.lineTo(x,y);ctx.lineWidth=1;ctx.strokeStyle='#e7ffd587';ctx.stroke()
  }
  a.x=x;a.y=y;a.sz=sz;used.push(a);markers.push(a);
  taken.push([x-sz-2,y-sz-2,x+sz+2,y+sz+2])
 }
 taken.push(...obs);for(const a of used)a.flag=flagFor(a,taken,l,r,top,bot);
 // Houd plaatsnamen waar mogelijk naast de route.
 const lineSamples=[];
 for(const d of visibleDays()){
  if(!D&&(d.transfer||d.local))continue;
  for(const leg of (D?run.segments.map(lineFor):over[d.day-1])){
   const ps=leg.map(xy);
   for(let i=1;i<ps.length;i++){
    let [x1,y1]=ps[i-1],[x2,y2]=ps[i];
    const N=Math.min(65,Math.ceil(Math.hypot(x1-x2,y1-y2)/7));
    for(let n=0;n<N;n++)lineSamples.push([x1+(x2-x1)*n/N,y1+(y2-y1)*n/N])
   }
  }
 }
 for(const a of used){
  let k=(D?'day':'stop')+a.id,el=buttons.get(k),{x,y,sz}=a;
  if(!el){el=document.createElement('button');el.innerHTML='<span class="dot"></span><span class="name"></span>';buttons.set(k,el);pins.append(el)}
  el.className='pin '+a.cls;el.style.left=x+'px';el.style.top=y+'px';el.style.zIndex=a.pri;const campClick=!D&&a.cls.includes('kind-camp');
  el.dataset.action=a.day?'focus':campClick?'campmap':'go';el.dataset.val=a.day?a.id:a.d;el.dataset.stop=(!a.day&&a.cls.includes('pictogram'))?a.id:'';
  el.setAttribute('aria-label',(a.day?'Bekijk ':'Dag '+a.d+' · ')+(a.aria||a.title));el.title=a.aria||a.title;
  el.setAttribute('aria-pressed',String(!!a.selected));
  const flag=a.flag;
  if(flag){a.html+=flag;a.title=a.title.replace(/^(Start & eind|Start|Eind) · /,'')}
  if(el.dataset.html!==a.html){el.firstChild.innerHTML=a.html;el.dataset.html=a.html}
  kept.add(k);
  let name=el.lastChild;
  if(name.textContent!==a.title)name.textContent=a.title;
  let isStart=a.cls==='cityStart';
  const fontsize=small?(isStart||a.selected?12:11.5):a.cls.includes('daypoint')||a.selected?14:a.cls==='second'||a.cls==='minor'?13:isStart?clamp(w*.012,14,20):clamp(w*.0105,12.5,19);
  ctx.font='700 '+fontsize+'px DM, sans-serif';
  let tw=Math.ceil(ctx.measureText(a.title).width)+(a.selected?small?20:28:3),th=fontsize+5+(a.selected?13:0),off=sz+(small?6:8);
  let offsets={r:[off,-th/2],l:[-tw-off,-th/2],t:[-tw/2,-th-off],b:[-tw/2,off],tr:[off-3,-th-off+3],tl:[-tw-off+3,-th-off+3],br:[off-3,off-3],bl:[-tw-off+3,off-3]};
  let opts=[a.pref,'r','l','t','b','tr','tl','br','bl'];
  let found=false;
  for(let i=0;i<2*opts.length;i++){let key=opts[i%opts.length];
   let [dx,dy]=offsets[key];if(key==='t'||key==='b')dx=clamp(x+dx,l,r-tw)-x;
   let rect=[x+dx,y+dy,x+dx+tw,y+dy+th];
   if(i<opts.length && lineSamples.some(([sx,sy])=>sx>=rect[0]-1&&sx<=rect[2]+1&&sy>=rect[1]-1&&sy<=rect[3]+1))continue;
   if(rect[0]<l-1||rect[2]>r+1||rect[1]<top||rect[3]>bot||taken.some(b=>overlaps(rect,b)))continue;
   taken.push([rect[0]-4,rect[1]-3,rect[2]+4,rect[3]+3]);name.style.transform='translate('+dx+'px,'+(dy+th/2)+'px) translateY(-50%)';found=true;break
  }
  name.hidden=!found;
 }
 buttons.forEach((el,k)=>{if(!kept.has(k)){el.remove();buttons.delete(k)}});
 // De naam van een regio verdwijnt zodra er onvoldoende ruimte overblijft.
 ctx.textAlign='center';ctx.textBaseline='middle';
 for(const [name,y0,x0,angle,min,alpha] of basemapNames){
  let z=cam.s/60;
  if(z<min||(!min&&z>3)||small&&!min&&!S&&!D&&name!=='BRITISH COLUMBIA'&&name!=='ALBERTA')continue;
  const [x,y]=onmap([y0,-x0]);let size=alpha?(small?8.2:clamp(w*.0086,10,16)):small?10:12;
  ctx.font=(alpha?'700 ':'400 ')+size+'px DM,sans-serif';
  let str=alpha?name.split('').join(small?' ':' '):name;
  let tw=ctx.measureText(str).width/2+4,th=1.05*size;
  if(x-tw<l-12||x+tw>r||y<top+8||y>bot-10||taken.some(a=>overlaps(a,[x-tw,y-th,x+tw,y+th])))continue;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle='rgba(201,226,214,'+(alpha||.66)+')';ctx.fillText(str,0,0);ctx.restore();taken.push([x-tw,y-th,x+tw,y+th])
 }
 drawCourse(taken,l,r,top,bot);paintMetrics(taken,l,r,top,bot);roadLabels(taken,l,r,top,bot);
 if(nearVic())vicNames(taken,l,r,top,bot);
 if(!D&&!S&&!small&&cam.s/base.s<1.4)for(const day of days.filter(d=>d.ferry>=0)){
  const ps=legs[day.day-1][day.ferry],[x,y]=xy(ps[Math.floor(ps.length/2)]);
  if(x<l||x>r||y<top||y>bot)continue;
  ctx.fillStyle='#baf2ff';ctx.beginPath();ctx.arc(x,y,3,0,7);ctx.fill()
 }
}


let dateStart=NaN;
const dayDate=n=>new Date(dateStart+864e5*(n-1));
const dateText=(n,opt={month:'long',day:'numeric'})=>!vault?"":dayDate(n).toLocaleDateString('nl-NL',{...opt,timeZone:'UTC'}).replaceAll('.','');
const dayName=n=>!vault?sourceDays[n-1]?.subtitle||'':dateText(n,{weekday:'short',day:'numeric',month:'long'});
function todayNumber(){
 const yearDay=tz=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:tz}).format(new Date());
 const at=tz=>Math.round((Date.parse(yearDay(tz)+'T12:00:00Z')-dateStart)/864e5)+1;
 if(!west){const d=at(undefined);return d>=1&&d<=days.length?d:0}
 const bc=at('America/Vancouver'),ab=at('America/Edmonton');
 const d=days[bc-1]?.timezone==='America/Edmonton'?ab:bc;return d>=1&&d<=days.length?d:0
}
let today=0;const getStage=d=>stages.findIndex((s,i)=>i>0&&s[1]<=d&&s[2]>=d);
const inDay=id=>dayAt(D).stops.concat(dayAt(D).other).find(s=>s.id===id);
const getDay=n=>dayAt(n);
function updateHash(){
 const h=inDemo()?'voorbeeld':(D?'dag-'+D+(F?'/'+encodeURIComponent(F):''):S?'etappe-'+S:'route');
 try{if(location.hash!=='#'+h)history.replaceState(null,'','#'+h)}catch{}
}
function readHash(){
 if(location.hash==='#voorbeeld'){D=demoIndex;S=0;F='';return}
 let h=location.hash.match(/^#dag-(\d+)(?:\/([\w-]+))?$/),s=location.hash.match(/^#etappe-([1-5])$/);
 if(h&&days[+h[1]-1]){D=prevDay=Number(h[1]);S=0;F='';wanted='';if(h[2]){ensureVisible(D,h[2]);recalculate();if(inDay(h[2]))F=h[2];else wanted=h[2]}}
 else if(s){D=0;S=+s[1]}else if(location.hash==='#route'){D=S=0}
 else if(today)D=prevDay=today
}
const calendar=$('#dialog'),stagesHTML=stages.map(([label,from,to],i)=>'<button class="stripitem" data-action="stage" data-val="'+i+'">'+(i?'<span class="num">0'+i+'</span>':ico('route'))+'<span><b>'+esc(label)+'</b><small>'+(i?'Dag '+from+' – '+to:days.length===1?'1 dag':'Alle '+days.length+' dagen')+'</small></span></button>').join('');
$st.innerHTML=stagesHTML;
function overview(){
 let [name,start,end,title,region]=stages[S],n=end-start+1;
 let dates=!vault?"Dag "+start+" – "+end:dateText(start,dayDate(start).getUTCMonth()===dayDate(end).getUTCMonth()?{day:'numeric'}:undefined)+' — '+dateText(end)+' '+dayDate(end).getUTCFullYear();
 let go=S?start:(today||prevDay),btn=today&&go===today?'Vandaag':('Bekijk dag '+go);
 $('#intro').innerHTML='<div class="hero-text appear"><div class="label">'+dates+'</div><h1'+(west?'':' class="free"')+'>'+title.split('|').map(t=>'<span>'+esc(t)+'</span>').join('')+'</h1><p>'+esc(region)+'</p></div><div class="hero-tail appear"><div class="facts"><span>'+ico(west||origin.meta.vervoer!=='auto'?'camper':'route')+n+(n===1?' dag':' dagen')+'</span><i></i><span>'+ico(S?'route':'camp')+(S?'Dag '+start+' – '+end:(days.length-1)+(days.length===2?' nacht':' nachten'))+'</span></div><button class="pill" data-action="go" data-val="'+go+'">'+btn+ico('out')+'</button><button class="pill ghost" data-action="prep">Voorbereiden'+ico('task')+'</button></div>';
 [...$st.children].forEach((el,i)=>{el.classList.toggle('active',i===S);el.setAttribute('aria-pressed',String(i===S))});
 if(small)$st.children[S].scrollIntoView({block:'nearest',inline:'center',behavior:motion()?'smooth':'instant'})
}
function updateUI(animate=true){
 startRoutes();
 document.title=(D&&!inDemo()?'Dag '+D+' · '+dayAt(D).title:'Routekaart')+' · '+(west?'West-Canada':origin.meta.naam);
 app.classList.toggle('daily',!!D);app.classList.toggle('wide',wide);
 $('#intro').hidden=$st.hidden=!!D||wide;$sheet.hidden=!D||wide;
 $('#navday').classList.toggle('active',!!D);$('#navmap').classList.toggle('active',!D);
 $('#navmap').setAttribute('aria-pressed',String(!D));$('#navday').setAttribute('aria-pressed',String(!!D));
 app.classList.toggle('demo',inDemo());
 $('#chooseText').textContent=inDemo()?'Voorbeeld':D?'Dag '+D+' / '+days.length:'Kies dag';
 $('#full').innerHTML=ico(wide?'collapse':'expand');$('#full').title=wide?'Kaart verkleinen':'Kaart vergroten';$('#full').setAttribute('aria-label',$('#full').title);
 setKey();
 if(D)showDay();else overview();
 if(cam)fit(animate);
 updateHash()
}
function restoreSize(){app.classList.remove('expanded','small');wide=false}
function goDay(n,focus=''){
 if(!days[n-1])return;
 if(focus){ensureVisible(n,focus);recalculate()}
 D=prevDay=n;F=focus&&inDay(focus)?focus:'';wanted=F?'':focus;
 if(S&&!inStage(n))S=0;
 restoreSize();if(calendar.open)calendar.close();
 updateUI()
}
function goStage(n){restoreSize();S=+n;D=0;F='';updateUI()}

function mapsLink(v){return v.pos&&!inDemo()?'<a class="openlink" href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent((v.query||v.name)+country)+'" target="_blank" rel="noopener noreferrer">Google Maps '+ico('out')+'</a>':''}
function row(item){
 const k=item.id,v=locs[k],status=statusOf(item),yes=['Gekozen','Geboekt','Definitief'].includes(status),open=F===k;
 const {icon,label,tone,k:kind}=symbolOf(item);
 const c=kind==='camp'?bookModel.camp(D):null,changed=c&&bookModel.place(c)!==c[3];
 const title=item.hotel?'Hotel nog te kiezen':changed?bookModel.place(c):v.name,note=changed?'Je koos een alternatief. Het kaartpunt geeft de regio van het oorspronkelijke verblijf aan.':item.note||v.note;
 const going=travelText(item);
 let txt=item.label||'';
 if(norm(txt)===norm(label)||['Landen in Vancouver','Inchecken','Terugvlucht'].includes(txt))txt='';
 if(!v.pos&&v.type==='bed')txt='Nog te kiezen · locatie volgt';
 if(!v.pos&&!txt&&v.type==='camp')txt='Locatie volgt';
 const meta=[];if(v.km)meta.push(String(v.km).replace('.',',')+' km');if(v.hours)meta.push('± '+Math.round(v.hours*60)+' min');
 if(v.access)meta.push(({Beide:'Buggy of draagzak','Buggy ok':'Buggy mogelijk','Buggy deels':'Deels met buggy'})[v.access]||v.access);
 const num=item.number||run.pins.find(a=>a.id===k)?.number||0;
 const url=v.url&&/^https?:/.test(v.url)&&!inDemo()?'<a class="openlink" href="'+esc(v.url)+'" target="_blank" rel="noopener noreferrer">Bron '+ico('out')+'</a>':'';
 const g=!inDemo()&&activityKeys.has(kind)?guideFor(item):null,edit=db.state==='aan'&&!inDemo()&&activityKeys.has(kind);
 // De notitie uit de gids staat al in de uitleg.
 const text=note&&!(g?.waarom&&note.startsWith(g.waarom))?'<p>'+esc(note)+'</p>':'';
 let more='<div class="more appear">'+statusPicker(item)+(edit?'<div class="line tools4 quick5">'+quickEdit(item)+'</div>':'')+(item.hotel?'<button class="trackbtn main5" data-action="hotel" data-val="'+item.hotel+'">'+ico('bed')+'Hotel invullen</button>':stopEdit(item))+travelPicker(item)+text+(g?about(g,item):(meta.length?'<div class="meta">'+meta.map(s=>'<span>'+esc(s)+'</span>').join('')+'</div>':'')+(!note&&v.type==='camp'&&status!=='Geboekt'?'<p>Deze camping staat in de reisplanning. Er is nog geen boeking bevestigd.</p>':'')+'<div class="line">'+(item.hotel?'':mapsLink(v))+url+'</div>')+'</div>';
 if(!inDemo()){
  if(changed)more=more.replace(mapsLink(v),'<a class="openlink" rel="noopener" target="_blank" href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(title+country)+'">Zoek in Maps ↗</a>');
  if(k==='176'&&D===24)more=more.slice(0,-6)+'<p class="tripnotice">Johnston Canyon staat op dag 23 in de activiteitenlijst. Het dagadvies en de routekaart houden dag 24 aan.</p></div>';
 }
 const semantic='<span class="stopkind">'+label+'</span>';
 const state=(status==='Start'||inDemo())?'':'<span class="chip '+(yes?'chosen':'')+'">'+esc(status)+'</span>';
 const time=item.time?'<time>'+esc(item.time)+'</time>':'';
 return '<div class="entry tone-'+tone+(open?' active':'')+'" id="entry-'+k+'"><button class="row" data-action="focus" data-val="'+k+'" aria-expanded="'+open+'"><span class="icon'+(candidate(item)?' idea':'')+'">'+badge(icon,v.pos?num:0)+'</span><span class="rtext"><span class="statusline">'+time+semantic+state+'</span><strong>'+esc(title)+'</strong>'+(txt?'<span class="desc">'+esc(txt)+'</span>':'')+(going?'<span class="desc travel">'+esc(going)+'</span>':'')+'</span>'+ico('down')+'</button>'+(open?more:'')+'</div>'
}

function reveal(){
 const entry=document.getElementById('entry-'+F);if(!entry)return;
 const br=entry.getBoundingClientRect(),ar=$list.getBoundingClientRect();
 if(br.bottom>ar.bottom-15||br.top<ar.top)$list.scrollTo({top:Math.max(0,$list.scrollTop+br.top-ar.top-6),behavior:'instant'})
}
function focusStop(k){
 if(tiny){parent.postMessage({kies:k},location.origin);return}
 F=F===k?'':k;
 if(wide||app.classList.contains('small')||app.classList.contains('expanded')){restoreSize();$sheet.hidden=false;app.classList.remove('wide');$('#full').innerHTML=ico('expand');$('#full').title='Kaart vergroten';$('#full').setAttribute('aria-label','Kaart vergroten')}
 if(F&&!alignPoint(F)&&small)app.classList.add('expanded');if(small)setTimeout(()=>{if(D&&F)reveal()},350);
 const y=$list.scrollTop;listDay();$list.scrollTop=y;reveal();fit();updateHash()
}
function sizeSheet(mode){
 app.classList.remove('expanded','small');if(mode)app.classList.add(mode);
 $('#handle').setAttribute('aria-expanded',String(mode==='expanded'));
 if(mode!=='expanded')fit();if(F)setTimeout(reveal,320)
}
const norm=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
// Filter bij de dagkeuze: welke dagen vragen nog een keuze?
let dayFilter='';
const dayFilters={'':['Alle dagen',()=>true],open:['Nog kiezen',n=>activitiesOf(n).some(s=>tierOf(s)===PROPOSAL&&rankOf(guideFor(s))<2)],must:['Must do open',n=>activitiesOf(n).some(s=>tierOf(s)===PROPOSAL&&rankOf(guideFor(s))===0)],idee:['In de grabbelbak',n=>activitiesOf(n).some(s=>tierOf(s)===2)],leeg:['Nog leeg',n=>!activitiesOf(n).some(s=>tierOf(s)<2)],rij:['Rijdagen',n=>!!byNight(n-1)&&!restDay(n)],plek:['Op één plek',restDay]};
function dayFilterRow(){
 if(!west&&dayFilter!=='leeg')dayFilter='';
 $('#dayfilter').innerHTML=Object.entries(dayFilters).filter(([k])=>west||['','leeg','rij','plek'].includes(k)).map(([k,[t,ok]])=>[k,t,trip.days.filter(d=>ok(d.day)).length]).map(([k,t,c])=>'<button data-action="dayfilter" data-val="'+k+'" aria-pressed="'+(dayFilter===k)+'">'+t+'<small>'+c+'</small></button>').join('')
}
const countText=n=>{const c=[0,0,0,0];for(const s of activitiesOf(n))if(tierOf(s)<PROPOSAL||rankOf(guideFor(s))<3)c[tierOf(s)]++;return [[c[0],'definitief'],[c[1],'concept'],[c[2],'in de grabbelbak'],[c[3],c[3]===1?'voorstel':'voorstellen']].filter(v=>v[0]).map(v=>v.join(' ')).join(' · ')};
function findDays(){
 const q=norm($('#search').value),r=[];
 $('#tryDemo').hidden=!!q||!west;
 for(let day of sourceDays){
  let n=day.day,a='dag '+n,dt=dayName(n),items=day.stops.concat(day.other,guideOn(n)).filter(v=>statusItem(v,n).status!=='Afvaller');
  if(!dayFilters[dayFilter][1](n))continue;
  const alias=dt.replace(/^\w+ /,'').replace(/^(\d+) juni/,'$1-6').replace(/^(\d+) juli/,'$1-7');
  const titleMatch=norm(day.title+' '+dt+' '+day.subtitle+' '+dateText(n,{weekday:'long',day:'numeric',month:'long'})).includes(q)||q.replace(/^0/,'').replace(/[-/.]0?/,'-')===alias;
  const match=items.find(v=>norm(locs[v.id].name+' '+(v.label||'')+' '+(locs[v.id].query||'')+' '+symbolOf(v).label).includes(q));
  if(/^\d{1,2}$/.test(q)&&Number(q)!==n)continue;
  if(q&&!titleMatch&&!match&&a!==q&&n!==Number(q)&&!(/^dag\s*$/i.test(q)))continue;
  const target=q&&!titleMatch&&match?match.id:'';
  r.push('<button data-action="go" data-val="'+n+'" data-stop="'+target+'" class="choice '+(n===((!inDemo()&&D)||today||prevDay)?'on':'')+'"><span>Dag '+n+'</span><span><strong>'+esc(day.title)+'</strong><small>'+dt+(target?' · '+esc(locs[target].name):'')+'</small><small class="tally">'+countText(n)+'</small></span>'+ico('right')+'</button>')
 }
 $('#days').innerHTML=r.join('')||'<p style="padding:20px 0">'+(dayFilter==='open'||dayFilter==='must'?'Alles is gekozen. Mooi.':'Geen reisdagen gevonden.')+'</p>'
}
// Overdracht blijft in hetzelfde HTML-bestand. De voorbeeldgegevens gaan nooit mee.

function legendContent(){
 const categories=[['arrival','Aankomst'],['departure','Terugvlucht'],['walk','Wandeling'],['activity','Activiteit'],['camp','Camping'],['bed','Hotel'],['camper','Camper'],['ferry','Ferry'],['boat','Bootexcursie'],['start','Vertrekpunt']];
 return (inDemo()?'':'<h3>Activiteiten op de kaart</h3>'+filterUI()+'<p class="tiny"><b>Definitief</b> gaat door. <b>Concept</b> is de reserve, als het uitkomt. <b>Grabbelbak</b> is voor wat jullie later kiezen. Elk filter toont ook wat ervoor staat, en Google Maps opent dezelfde stops. <b>Voorstellen</b> toont wat nog een keuze vraagt, naast de route van wat gekozen is. Een witte stippellijn loopt van het voorstel naar de route. Toetsen bij een geopende activiteit: D, C, G en N, en Z om terug te gaan. V opent de voorstellen.</p><button class="projectlink" data-action="streets">'+ico('map')+(streetsOn?'Straatkaart bij inzoomen · aan':'Straatkaart bij inzoomen · uit')+'</button><p class="tiny">Online laden bij OpenFreeMap. Zonder verbinding blijft de schets beschikbaar. Voor een nieuwe poging zet je de laag uit en weer aan.</p>')+'<div class="legendintro">Een nummer op de kaart hoort bij hetzelfde nummer in de dagplanning.</div>'+
 '<button class="projectlink" data-action="autoroute">'+ico('route')+'Wegen automatisch ophalen · '+(routingOn?'aan':'uit')+'</button><p class="tiny">De routedienst ontvangt coördinaten van de geopende dag. Voor de camper telt de kaart standaard 20% op bij de autorijtijd. Tik op de rijtijd om dit aan te passen.</p><h3>Stops</h3><div class="symbolgrid">'+categories.map(([k,a])=>symbolChip(k,a)).join('')+'</div>'+
 '<h3>Trajecten</h3><div class="modegrid">'+['camper','walk','ferry','transfer','shuttle','boat','uber'].map(m=>modeLine(m)).join('')+'</div>'+
 '<p class="explain">Pijlen op de lijn tonen de reisrichting. De vlag ‘Start + eind’ betekent dat je terugkeert bij dezelfde plek. Bij een grijze lijn staat het vervoer nog open of is een transfer voorzien.</p>'+
 '<div class="borderhelp"><i></i><span>Een stippelrand markeert een concept, voorstel of iets uit de grabbelbak. De dagplanning toont de selectie.</span></div>'+
 (!west?'':!inDemo()?'<button class="examplelink" data-action="demo">'+ico('route')+'Verken de voorbeelddag'+ico('right')+'</button>':'<button class="examplelink" data-action="enddemo">Terug naar de eigen reis'+ico('right')+'</button>')+
 '<details><summary>De kaart gebruiken</summary><p>Kies een bestemming of zoek op dag, plaats of activiteit. Tik op een stop om in te zoomen en de details te lezen. Met het vizier zie je weer de hele route of dag.</p><p>De stippen op de volledige route zijn bestemmingen. Bij inzoomen verschijnen campings en activiteiten. De kaart opent tijdens de reis op de lokale reisdag, behalve bij een rechtstreekse link naar een dag.</p><p>De kaartpunten zijn indicatief. Bij een geopende dag worden wegen en voetpaden waar mogelijk automatisch berekend. Alleen de coördinaten van de zichtbare trajecten gaan naar OSRM. Een gestippelde schets is een raming. Tik op het dagtotaal voor de details. Voor navigatie gebruik je het adres of de officiële ingang. De gedownloade kaart werkt offline in een browser. Voor Google Maps en andere links is internet nodig.</p></details>'+
 '<details><summary>Bronnen en kaart</summary><p>Deze kaart is bedoeld voor routeplanning.</p><p>Kustlijnen en grenzen van Natural Earth via QGIS. Kaartpunten mede gebaseerd op Campendium, Good Sam, Tioga Tours en Natural Resources Canada. Het reliëf is illustratief en de sfeerfoto is gegenereerd.</p></details>'+
 '<button class="projectlink" data-action="menu">Privégegevens</button>'
}
function openDialog(isInfo){
 $('#modalTitle').textContent=isInfo?'Legenda':'Kies een dag';
 $('#info').hidden=!isInfo;$('#days').hidden=$('#searchbar').hidden=isInfo;
 if(!isInfo){
  $('#today').hidden=!today;$('#today').textContent='Vandaag · dag '+today;$('#today').dataset.action='go';$('#today').dataset.val=today;
  $('#search').value='';dayFilterRow();findDays()
 }else $('#info').innerHTML=legendContent();
 if(!calendar.open)calendar.showModal();calendar.scrollTop=0;
 if(!isInfo){
  $('#days').scrollTop=0;const hit=$('#days .on');
  if(hit&&hit.offsetTop>$('#days').offsetTop+$('#days').clientHeight-62)$('#days').scrollTop=hit.offsetTop-$('#days').offsetTop-80
 }
}

const actions={
 menu:openMenu,filter:chooseMode,status:setStatus,travel:setTravel,savestay:()=>shareStay(),prep:v=>{location.href=prepUrl(v||(D&&!inDemo()?'dag-'+D:''))},newact:()=>prep.activityForm(),editact:k=>prep.activityForm(k),skipstop:(v,b)=>skipStop(b.dataset.id),hotel:n=>openStay(stayFor(+n)?.id,+n),moveact:(v,b)=>moveActivity(b.dataset.id,D+ +v),addidea:(v,b)=>addIdea(guideFor({id:b.dataset.id})),undo:undoStatus,nextopen:nextOpen,look:v=>{look=v;F='';recalculate();updateUI()},dayfilter:v=>{dayFilter=v;for(const b of $('#dayfilter').children)b.setAttribute('aria-pressed',String(b.dataset.val===v));findDays()},daynote:()=>prep.noteForm(),staystatus:(v,b)=>{for(const x of b.parentNode.children)x.setAttribute('aria-pressed',String(x===b))},streets:toggleStreets,
 segments:()=>routeDetail(),tonight:()=>{const s=run?.night||run?.last?.stay&&run.last||run?.prev;if(s)openStay(s.id)},retry:retryRoad,schematic:()=>{run.fallback=!run.fallback;if(calendar.open)calendar.close();$('#ride4').innerHTML=totalLine(run);fit()},
 lodging:k=>openStay(k),campmap:(d,b)=>openStay(b.dataset.stop,+d),savepos:()=>saveStay(),resetpos:()=>saveStay(true),
 stayfocus:k=>{calendar.close();if(F===k)F='';focusStop(k)},
 walklimit:v=>{walkLimit=+v;saveRoadPrefs();updateUI(false);routeDetail();const el=$('.prefs4');if(el)el.open=true},
 margin:v=>{vanMargin=+v;saveRoadPrefs();renderRoads(run);const el=$('.prefs4');if(el)el.open=true},
 autoroute:()=>{routingOn=!routingOn;saveRoadPrefs();startRoutes();if(run)renderRoads(run);if($('#modalTitle').textContent==='Legenda')openDialog(true)},
 demo:openExample,enddemo:exitExample,
 home:()=>goStage(D?S:0),stage:v=>goStage(v),go:(v,b)=>goDay(+v,b.dataset.stop||''),day:()=>inDemo()?exitExample():goDay(D||(S?stages[S][1]:today||prevDay)),
 prev:()=>!inDemo()&&goDay(D-1),next:()=>!inDemo()&&goDay(D+1),calendar:()=>openDialog(false),close:()=>calendar.close(),info:()=>openDialog(true),
 focus:locationAction,plus:()=>zoom(1.65,undefined,true),minus:()=>zoom(1/1.65,undefined,true),
 full:()=>{wide=!wide;app.classList.remove('expanded','small');updateUI()},
 fit:()=>{if(F){F='';listDay();updateHash()}fit()},
 size:()=>sizeSheet(app.classList.contains('expanded')?'':app.classList.contains('small')?'':'expanded')
};
document.addEventListener('click',e=>{
 let item=e.target.closest('button[data-action]');if(!item||item.disabled)return;
 if((item.matches('.pin')||item.id==='handle')&&performance.now()<suppressUntil)return;
 const key=e.detail===0;
 actions[item.dataset.action]?.(item.dataset.val,item);
 if(key&&!calendar.open&&item.matches('.row')&&D)document.getElementById('entry-'+item.dataset.val)?.querySelector('button')?.focus({preventScroll:true})
});
document.addEventListener('focusin',e=>{
 if(e.target?.id!=='memoDay5'||!small)return;
 if(!app.classList.contains('expanded'))sizeSheet('expanded');
 setTimeout(()=>{if(document.activeElement===e.target)e.target.scrollIntoView({block:'center',behavior:'instant'})},340)
});
$('#search').addEventListener('input',()=>{findDays();$('#days').scrollTop=0});
$('#search').addEventListener('keydown',e=>{if(e.key==='Enter')$('#days button')?.click()});
calendar.addEventListener('click',e=>{if(e.target===calendar){let r=calendar.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)calendar.close()}});
document.addEventListener('keydown',e=>{
 if(e.target?.matches?.('input,textarea,select,[contenteditable]')||bookOpen||calendar.open||e.altKey||e.ctrlKey||e.metaKey)return;
 const k=e.key;if(k==='Escape'){if(wide)actions.full();else if(F)actions.fit();else if(inDemo())exitExample();else if(D||S)actions.home();return}
 const pick={d:'0',c:'1',g:'2',i:'2',n:'nee'}[k.toLowerCase()];
 if(D&&F&&pick&&!e.repeat){document.querySelector('#entry-'+CSS.escape(F)+' [data-action=status][data-val="'+pick+'"]')?.click();return}
 if(k.toLowerCase()==='z'&&undoList.length){undoStatus();return}
 if(k.toLowerCase()==='v'&&D&&west&&!inDemo()){chooseMode(choice===PROPOSAL?1:PROPOSAL);return}
 if(k==='+'||k==='=')actions.plus();if(k==='-')actions.minus();
 if(!k.startsWith('Arrow'))return;
 if(e.target===canvas){
  e.preventDefault();const [x,y]={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];fly({x:cam.x+x*64/cam.s,y:cam.y+y*64/cam.s,s:cam.s});return
 }
 if(D&&k==='ArrowLeft')actions.prev();if(D&&k==='ArrowRight')actions.next()
});
document.addEventListener('change',e=>{const k=e.target?.dataset?.time;if(k&&D){savePlanning('times',routeKey(D,k),e.target.value);toast('Tijd bewaard')}});
const active=new Map();let start=null,suppressUntil=0,lastTap={at:0};
function gesture(){
 let [p,q]=[...active.values()];if(!p)return;
 let mid=q?[(p[0]+q[0])/2,(p[1]+q[1])/2]:p;
 return {mid,dist:q?Math.hypot(p[0]-q[0],p[1]-q[1]):0,anchor:asWorld(mid),s:cam.s}
}
// Lang drukken of rechts klikken op de kaart voegt daar een activiteit toe.
let pressTimer=0;
function addHere(x,y){
 clearTimeout(pressTimer);if(!D||db.state!=='aan'||inDemo()||bookOpen||calendar.open||tiny)return;
 const [a,b]=asWorld([x,y]),pos=[+(Math.atan(Math.sinh((60-b)*rad))/rad).toFixed(6),+(a-120).toFixed(6)];
 if(!fixedPoint(pos))return;
 active.clear();start=null;canvas.classList.remove('drag');suppressUntil=performance.now()+400;
 prep.activityForm('',D,{pos,type:'activity'})
}
canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(e.pointerType!=='touch')addHere(e.clientX,e.clientY)});
function down(e){
 if(e.button>0)return;cancelAnimationFrame(raf);
 clearTimeout(pressTimer);if(e.target===canvas&&!active.size)pressTimer=setTimeout(()=>addHere(e.clientX,e.clientY),650);
 active.set(e.pointerId,[e.clientX,e.clientY]);start=gesture();
 if(e.target===canvas)canvas.setPointerCapture(e.pointerId);
 if(active.size>1){clearTimeout(pressTimer);suppressUntil=performance.now()+450}
}
function move(e){
 if(!active.has(e.pointerId)||!start||tiny&&e.pointerType==='touch'&&active.size<2&&!zoomedIn())return;
 active.set(e.pointerId,[e.clientX,e.clientY]);let {mid,dist}=gesture();
 if(!dist&&Math.hypot(mid[0]-start.mid[0],mid[1]-start.mid[1])<4&&suppressUntil<performance.now())return;
 clearTimeout(pressTimer);canvas.classList.add('drag');suppressUntil=performance.now()+350;
 let s=clamp(start.s*(dist&&start.dist?dist/start.dist:1),Math.min(75,base.s*.52),cap);
 const [dx,dy]=unrot([(mid[0]-box.x)/s,(mid[1]-box.y)/s]);cam=boundMap({x:clamp(start.anchor[0]-dx,-7.3,6.1),y:clamp(start.anchor[1]-dy,-4.5,6.8),s});schedule()
}
function up(e){
 clearTimeout(pressTimer);if(!active.has(e.pointerId))return;active.delete(e.pointerId);start=gesture();
 if(!active.size)canvas.classList.remove('drag');
 if(suppressUntil>performance.now()){suppressUntil=performance.now()+200;return}
 if(e.target===canvas&&e.type==='pointerup'){
  let at=performance.now(),x=e.clientX,y=e.clientY;
  if(at-lastTap.at<300&&Math.hypot(x-lastTap.x,y-lastTap.y)<25){zoom(1.9,[x,y],true);lastTap={at:0}}
  else lastTap={x,y,at}
 }
}
for(let t of [canvas,pins]){
 t.addEventListener('pointerdown',down);
 t.addEventListener('wheel',e=>{if(tiny&&!e.ctrlKey&&!e.metaKey&&!zoomedIn())return;e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0035),[e.clientX,e.clientY])},{passive:false})
}
window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
// Het paneel volgt je vinger. Bij loslaten klikt het vast in een van de drie standen.
const sheetModes=['small','','expanded'],sheetMode=()=>app.classList.contains('expanded')?'expanded':app.classList.contains('small')?'small':'';
let pull=null;
function sheetStops(){
 const was=sheetMode(),set=mode=>{app.classList.remove('expanded','small');if(mode)app.classList.add(mode)};
 const out=sheetModes.map(mode=>{set(mode);return [mode,$sheet.offsetHeight]});set(was);return out
}
function pullStart(y){
 const height=$sheet.offsetHeight;app.classList.add('pulling');
 pull={y,height,now:height,stops:sheetStops(),inset:parseFloat(getComputedStyle($sheet).paddingBottom)||0,last:[[performance.now(),y]]}
}
function pullMove(y){
 if(!pull)return;const h=pull.stops.map(a=>a[1]);
 pull.now=clamp(pull.height+pull.y-y,Math.min(...h),Math.max(...h));
 $sheet.style.height=pull.now+'px';app.style.setProperty('--sheet',pull.now-pull.inset+'px');
 pull.last=[...pull.last.filter(a=>performance.now()-a[0]<120),[performance.now(),y]]
}
function pullEnd(){
 if(!pull)return;const {now,height,stops,last}=pull,[t,y]=last[0],[t2,y2]=last.at(-1),speed=performance.now()-t2<80&&t2>t?(y-y2)/(t2-t):0;pull=null;
 const near=(list=stops)=>[...list].sort((a,b)=>Math.abs(a[1]-now)-Math.abs(b[1]-now))[0],moved=now-height;
 // Een korte, vlotte veeg is genoeg voor de volgende stand. Langzaam slepen kiest de stand die het dichtst bij je vinger ligt.
 const up=Math.abs(speed)>.2?speed>0:moved>0,further=stops.filter(a=>up?a[1]>height+3:a[1]<height-3);
 let next=near();if((Math.abs(speed)>.2||Math.abs(moved)>50)&&further.length&&Math.abs(next[1]-height)<4)next=near(further);
 if(Math.abs(now-height)>3)suppressUntil=performance.now()+300;
 app.classList.remove('pulling');void $sheet.offsetHeight;
 $sheet.style.height='';app.style.removeProperty('--sheet');sizeSheet(next[0])
}
const canPull=()=>!wide&&!tiny&&!!$('#handle').offsetHeight;
let touch=null;
$sheet.addEventListener('touchstart',e=>{
 if(e.touches.length>1){if(pull)pullEnd();touch=null;return}
 touch=canPull()&&!e.target.closest('input,textarea,select')?{x:e.touches[0].clientX,y:e.touches[0].clientY,list:$list.contains(e.target),on:false}:null
},{passive:true});
$sheet.addEventListener('touchmove',e=>{
 if(!touch)return;const {clientX:x,clientY:y}=e.touches[0];
 if(!touch.on){
  const dx=x-touch.x,dy=y-touch.y;if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
  // Zijwaarts is bladeren door foto's. In de lijst scrol je gewoon, behalve bovenaan omlaag of zolang het paneel nog omhoog kan.
  if(Math.abs(dx)>Math.abs(dy)||!e.cancelable||touch.list&&($list.scrollTop>0||dy<0&&sheetMode()==='expanded')){touch=null;return}
  touch.on=true;pullStart(touch.y)
 }
 e.preventDefault();pullMove(y)
},{passive:false});
for(const type of ['touchend','touchcancel'])$sheet.addEventListener(type,()=>{if(touch?.on)pullEnd();touch=null});
// Met de muis sleep je aan het streepje.
$('#handle').addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button>0||!canPull())return;e.currentTarget.setPointerCapture(e.pointerId);pullStart(e.clientY)});
$('#handle').addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pullMove(e.clientY)});
for(const type of ['pointerup','pointercancel'])$('#handle').addEventListener(type,e=>{
 if(e.pointerType==='touch'||!pull)return;
 if(Math.abs(pull.now-pull.height)>3)pullEnd();else{pull=null;app.classList.remove('pulling');$sheet.style.height='';app.style.removeProperty('--sheet')}
});
window.addEventListener('resize',()=>{cancelAnimationFrame(raf);requestAnimationFrame(resize)});
window.addEventListener('hashchange',()=>{restoreSize();F='';if(tiny){wide=true;sortGuide();recalculate()}readHash();if(bookOpen)guideMap(0);else updateUI()});
if(tiny){app.classList.add('tiny');choice=PROPOSAL}
recalculate();readHash();updateUI(false);resize();

document.fonts.ready.then(()=>{resize();if(F&&!bookOpen)reveal()});


// Pas nu verbinden: de kaart staat al in beeld.
if(west)db.resume();else{db.load();$('#navprep').href=prepUrl()}
if(west)loadGuide(code,['REISGIDS','INFO','FOTOS'],g=>{guide=g;sortGuide();recalculate();if(wanted)findWanted();updateUI(false)});
