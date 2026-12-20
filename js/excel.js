// Lees uitsluitend de gekozen lokale werkmap. Geen upload of permanente opslag.
export async function readWorkbook(f,trip){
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
 const route=await sheet('Routeplanning'),activities=await sheet([...byName.keys()].find(n=>n.startsWith('Activiteiten'))),stays=await sheet('Verblijven');
 const date=x=>!x?'':/^\d{5}([.]0+)?$/.test(x)?new Date((+x-25569)*86400000).toISOString().slice(0,10):x;
 const time=x=>!x?'':/^0[.]\d+$/.test(x)?new Date(Math.round(+x*1440)*60000).toISOString().slice(11,16):x;
 const out={schema:'west-canada/1',version:+stays[1].N,start:date(activities[2].B),stays:{},notes:{},times:{},statuses:{}};
 const check=cond=>{if(!cond)throw Error('Indeling of dagvolgorde is gewijzigd')};
 for(let i=1;i<=trip.days.length;i++){
  const row=route[i+3];check(+row.A===i);
  if(row.M)out.notes[i]=row.M
 }
 for(const [n,a] of Object.entries(activities)){
  if(n<4||!a.Q)continue;
  check(/^\d+$/.test(a.Q)&&!Object.hasOwn(out.statuses,a.Q));
  out.statuses[a.Q]=a.N||''
 }
 for(let i=4;stays[i]?.N;i++){
  const a=stays[i];check(/^\d+$/.test(a.A)&&!out.stays[a.A]);
  out.stays[a.A]={id:a.N,name:a.C,end:+a.B,status:a.D||'',checkIn:time(a.E),checkOut:time(a.F),fee:a.G?Number(a.G).toFixed(2).replace('.',','):'',paid:a.H||'',ref:a.I||'',site:a.J||'',deadline:date(a.K),cancel:a.L||'',info:a.M||''}
 }
 const first=+Object.keys(stays).find(k=>stays[k].B==='Stop-ID')+1;
 check(first>1);
 for(let i=first;stays[i]?.B;i++){const a=stays[i];out.times[Number(a.A)+'_'+a.B]=time(a.C)}
 return out
}
