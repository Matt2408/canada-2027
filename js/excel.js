// Datums, tijden en bedragen kunnen als getal of als tekst in de cel staan. Wat niet te lezen is, blijft staan en wordt gemeld.
const months=['jan','feb','m(?:aa|rt)','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
export function readDate(x){
 x=String(x||'').trim();if(!x)return '';
 if(/^\d{5}([.]\d+)?$/.test(x))return new Date((Math.floor(+x)-25569)*86400000).toISOString().slice(0,10);
 let y,m,d,p=x.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
 if(p)[,y,m,d]=p;
 else if(p=x.match(/(?:^|\s)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))[,d,m,y]=p;
 else if(p=x.toLowerCase().match(/(?:^|\s)(\d{1,2})\s+([a-z]+)[.]?\s+(\d{4})$/)){[,d,,y]=p;m=months.findIndex(v=>RegExp('^'+v).test(p[2]))+1}
 else return x;
 const t=new Date(Date.UTC(+y,m-1,+d));return m>=1&&t.getUTCMonth()===m-1&&t.getUTCDate()===+d?t.toISOString().slice(0,10):x
}
export function readTime(x){
 x=String(x||'').trim();if(!x)return '';
 if(/^\d*[.]\d+$/.test(x))return new Date(Math.round((+x%1)*1440)*60000).toISOString().slice(11,16);
 const p=x.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?(?:\s*(?:uur|u))?$/i)||x.match(/^(\d{1,2})()\s*(?:uur|u)$/i);
 return p&&+p[1]<24&&+p[2]<60?p[1].padStart(2,'0')+':'+(p[2]||'00'):x
}
export function readMoney(x){
 x=String(x||'').trim();if(!x)return '';
 if(/^\d+([.]\d+)?(E-?\d+)?$/i.test(x))return Number(x).toFixed(2).replace('.',',');
 let v=x.replace(/^(CAD|C?\$|EUR|€)\s*|\s*(CAD|EUR)$/gi,'').replace(/\s/g,'').replace(/,-$/,'');
 if(!/^\d[\d.,]*$/.test(v))return x;
 const cut=v.match(/[.,](\d{1,2})$/),whole=(cut?v.slice(0,cut.index):v).replace(/[.,]/g,'');
 return whole+','+(cut?cut[1].padEnd(2,'0'):'00')
}
// Lees uitsluitend de gekozen lokale werkmap. Geen upload of permanente opslag.
export async function openWorkbook(f){
if(f.size>15000000)throw Error('Kies een .xlsx tot 15 MB.');let arr=await f.arrayBuffer(),dv=new DataView(arr),u16=n=>dv.getUint16(n,true),u32=n=>dv.getUint32(n,true),dec=new TextDecoder(),idx=arr.byteLength-22;
while(idx>0&&u32(idx)!=0x06054b50)idx--;if(!idx)throw Error('Geen geldig Excelbestand.');
let dir=u32(idx+16),entries=new Map();for(let j=0;j<u16(idx+10);j++){let size=u16(dir+28),k=dec.decode(new Uint8Array(arr,dir+46,size));entries.set(k,[u32(dir+42),u32(dir+20),u32(dir+24),u16(dir+10)]);dir+=46+size+u16(dir+30)+u16(dir+32)}
async function xml(k,raw=false){let [p,n,len,zip]=entries.get(k);if(len>22000000)throw Error('Te groot tabblad.');let off=p+30+u16(p+26)+u16(p+28);let blob=new Blob([arr.slice(off,off+n)]);let t=zip?await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():await blob.text();return raw?t:new DOMParser().parseFromString(t,'application/xml')}
 const strings=entries.has('xl/sharedStrings.xml')?Array.from((await xml('xl/sharedStrings.xml')).querySelectorAll('si'),e=>e.textContent):[];
 const byName=new Map(),rels=await xml('xl/_rels/workbook.xml.rels');
 for(const el of (await xml('xl/workbook.xml')).querySelectorAll('sheet')){
  const rel=Array.from(rels.querySelectorAll('Relationship')).find(x=>x.getAttribute('Id')===(el.getAttribute('r:id')||el.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')));
  if(rel)byName.set(el.getAttribute('name'),rel.getAttribute('Target').replace(/^\/?(xl\/)?/,'xl/'))
 }
 async function sheet(name){
  if(!byName.has(name))throw Error('Het tabblad '+(name||'Activiteiten')+' ontbreekt.');
  const doc=await xml(byName.get(name)),out={};
  for(const row of doc.querySelectorAll('sheetData row')){
   const n=+row.getAttribute('r'),cols={};
   for(const c of row.querySelectorAll('c')){
    const col=c.getAttribute('r').replace(/[0-9]/g,''),v=c.querySelector('v')?.textContent||'',type=c.getAttribute('t');
    cols[col]=String(type==='s'?strings[+v]:type==='inlineStr'?c.querySelector('is')?.textContent||'':v).trim()
   }
   out[n]=cols
  }
  return out
 }
 return {names:[...byName.keys()],sheet}
}
export async function readWorkbook(f,trip){
 const {names,sheet}=await openWorkbook(f);
 const route=await sheet('Routeplanning'),activities=await sheet(names.find(n=>n.startsWith('Activiteiten'))),stays=await sheet('Verblijven');
 for(const [name,s] of [['Routeplanning',route],['Activiteiten',activities],['Verblijven',stays]])if(!Object.keys(s).length)throw Error('Het tabblad '+name+' is leeg.');
 const out={schema:'west-canada/1',version:+stays[1]?.N,start:readDate(activities[2]?.B),stays:{},notes:{},times:{},statuses:{}};
 const check=(cond,where)=>{if(!cond)throw Error('De indeling is anders dan verwacht: '+where+'.')};
 for(let i=1;i<=trip.days.length;i++){
  const row=route[i+3];check(+row?.A===i,'tabblad Routeplanning, rij '+(i+3)+' hoort dag '+i+' te zijn');
  if(row.M)out.notes[i]=row.M
 }
 for(const [n,a] of Object.entries(activities)){
  if(n<4||!a.Q)continue;
  check(/^\d+$/.test(a.Q)&&!Object.hasOwn(out.statuses,a.Q),'tabblad Activiteiten, rij '+n+', kolom Q bevat een dubbele of ongeldige code');
  out.statuses[a.Q]=a.N||''
 }
 for(let i=4;stays[i]?.N;i++){
  const a=stays[i];check(/^\d+$/.test(a.A)&&!out.stays[a.A],'tabblad Verblijven, rij '+i+', kolom A bevat een dubbele of ongeldige dag');
  out.stays[a.A]={id:a.N,name:a.C,end:+a.B,status:a.D||'',checkIn:readTime(a.E),checkOut:readTime(a.F),fee:readMoney(a.G),paid:a.H||'',ref:a.I||'',site:a.J||'',deadline:readDate(a.K),cancel:a.L||'',info:a.M||''}
 }
 const first=+Object.keys(stays).find(k=>stays[k].B==='Stop-ID')+1;
 check(first>1,'tabblad Verblijven mist het blok Stop-ID met tijden');
 for(let i=first;stays[i]?.B;i++){const a=stays[i];out.times[Number(a.A)+'_'+a.B]=readTime(a.C)}
 // Kolommen en tabbladen die de site niet kent, zodat niets ongemerkt achterblijft.
 const known=new Set('ABCDEFGHIJKLMN'),extra=new Set(),head=stays[3]||{};
 for(let i=3;i<first-1;i++)for(const [col,v] of Object.entries(stays[i]||{}))if(v&&!known.has(col))extra.add('Verblijven, kolom '+col+(head[col]?' ('+head[col]+')':''));
 for(const name of names)if(!['Routeplanning','Verblijven'].includes(name)&&!name.startsWith('Activiteiten'))extra.add('Tabblad '+name);
 Object.defineProperty(out,'unread',{value:[...extra]});
 return out
}
