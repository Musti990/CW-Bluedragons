import sharp from 'sharp';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function short(s,n){return [...String(s)].length>n?[...String(s)].slice(0,n-1).join('')+'…':String(s);}
const hex=rgb=>'#'+rgb.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
async function palette(logo){
  const fallback={base:'#123963',accent:'#78b4ef'};
  if(!logo)return fallback;
  try{
    const {data,info}=await sharp(Buffer.from(logo,'base64')).resize(48,48,{fit:'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const counts=new Map();
    for(let i=0;i<data.length;i+=info.channels){
      const [r,g,b,a]=data.subarray(i,i+4),hi=Math.max(r,g,b),lo=Math.min(r,g,b);
      if(a<120||hi<45||hi-lo<24)continue;
      const key=[r,g,b].map(x=>Math.min(255,Math.round(x/40)*40)).join(',');
      counts.set(key,(counts.get(key)||0)+1);
    }
    const hit=[...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];
    if(!hit)return {base:'#334155',accent:'#cad4e4'};
    const rgb=hit.split(',').map(Number),peak=Math.max(...rgb)||1;
    return {base:hex(rgb.map(x=>12+x/peak*67)),accent:hex(rgb.map(x=>94+x/peak*153))};
  }catch{return fallback;}
}
// Weißen/hellen Hintergrund, der vom Bildrand aus zusammenhängt, durchsichtig machen (Wappen selbst bleibt unverändert).
export async function cutout(input){
  const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width:w,height:h}=info,seen=new Uint8Array(w*h),queue=[];
  const light=i=>{const r=data[i*4],g=data[i*4+1],b=data[i*4+2],a=data[i*4+3];return a<20||(Math.min(r,g,b)>=225&&Math.max(r,g,b)-Math.min(r,g,b)<=30);};
  for(let x=0;x<w;x++)queue.push(x,(h-1)*w+x);
  for(let y=0;y<h;y++)queue.push(y*w,y*w+w-1);
  let cleared=0;
  while(queue.length){
    const i=queue.pop();
    if(seen[i]||!light(i))continue;
    seen[i]=1;data[i*4+3]=0;cleared++;
    const x=i%w,y=(i-x)/w;
    if(x>0)queue.push(i-1);if(x<w-1)queue.push(i+1);if(y>0)queue.push(i-w);if(y<h-1)queue.push(i+w);
  }
  // Wenn fast alles hell war (z. B. ein weißes Wappen), lieber das Original lassen.
  if(cleared>w*h*0.9)return input;
  return sharp(data,{raw:{width:w,height:h,channels:4}}).trim({threshold:1}).png().toBuffer().catch(()=>sharp(data,{raw:{width:w,height:h,channels:4}}).png().toBuffer());
}
export async function accentFromLogo(logo){return(await palette(logo)).accent;}
function sourceInfo(m){
  if(m.demo)return {label:'PROLEAGUE · DEMO',color:'#f38ea5'};
  if(m.source==='RPL')return {label:'RPL'+(m.day!==null&&m.day!==undefined?' · ST '+m.day:''),color:'#7fb2ff'};
  if(m.source==='VPG')return {label:m.league&&m.league!=='VPG'?m.league.toUpperCase():'VPG',color:'#ebcf72'};
  return {label:'PROLEAGUE'+(m.day!==null&&m.day!==undefined?' · ST '+m.day:''),color:'#f38ea5'};
}
const teamKey=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function perspective(m,team) {
  const him=teamKey(m.home)===teamKey(team),her=teamKey(m.away)===teamKey(team);
  if(him===her)return null;
  return {home:him,for:him?m.homeScore:m.awayScore,against:him?m.awayScore:m.homeScore};
}
export function matchdaySummary(matches,team){
  let games=0,wins=0,draws=0,losses=0,goalsFor=0,goalsAgainst=0;
  for(const m of matches){
    const p=perspective(m,team);
    if(!p||!Number.isInteger(p.for)||!Number.isInteger(p.against))continue;
    games++;goalsFor+=p.for;goalsAgainst+=p.against;
    if(p.for>p.against)wins++;else if(p.for<p.against)losses++;else draws++;
  }
  return {games,wins,draws,losses,goalsFor,goalsAgainst};
}
function dayLabel(date){
  const d=new Date(date+'T12:00:00Z');
  return Number.isNaN(+d)?date:new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(d);
}
function rangeLabel(matches){
 const dates=[...new Set(matches.map(m=>m.date))].sort();
 return dates.length===1?dayLabel(dates[0]):dates.length?dayLabel(dates[0])+' – '+dayLabel(dates.at(-1)):'';
}
function wordLines(name,max=26){
 const words=String(name).split(/\s+/),lines=[];let line='';
 for(const word of words){
   if(line&&(line+' '+word).length>max){lines.push(line);line=word;}else line=(line+' '+word).trim();
 }
 if(line)lines.push(line);
 return (lines.length>2?[lines[0],lines.slice(1).join(' ')]:lines).map(s=>short(s,max));
}
export async function buildMatchday({team,teamLogo,matches,sources,mode='schedule'}){
 const {base,accent}=await palette(teamLogo);
 const W=1600,head=230,statsH=mode==='results'?110:0,rowH=128,H=head+statsH+matches.length*rowH+62;
 const txt=(x,y,t,size,color='#eeeef4',extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${extra}>${escape(t)}</text>`;
 const mark=teamLogo?await sharp(Buffer.from(teamLogo,'base64')).resize(440,440,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer().catch(()=>null):null;
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
 <defs>
 <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#080c12"/><stop offset=".58" stop-color="#0b1019"/><stop offset="1" stop-color="${base}"/></linearGradient>
 <radialGradient id="spot" cx=".84" cy=".1" r=".7"><stop stop-color="${base}" stop-opacity=".85"/><stop offset="1" stop-color="#060910" stop-opacity="0"/></radialGradient>
 <linearGradient id="row" x1="0" x2="1"><stop stop-color="#1b2532"/><stop offset=".51" stop-color="#111923"/><stop offset="1" stop-color="#1b2431"/></linearGradient>
 <linearGradient id="line"><stop stop-color="${accent}" stop-opacity=".9"/><stop offset=".7" stop-color="${base}" stop-opacity=".5"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></linearGradient>
 <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="#d7e4f6" stroke-opacity=".033" stroke-width="1"/></pattern>
 </defs>
 <rect width="100%" height="100%" fill="url(#bg)"/><rect width="100%" height="100%" fill="url(#spot)"/><rect width="100%" height="100%" fill="url(#grid)"/>
 <path d="M0 0H340L0 340Z" fill="${base}" opacity=".21"/>
 <path d="M1250 0H1600V405Z" fill="${accent}" opacity=".055"/>
 <path d="M1420 0H1600V190Z M1395 0H1405L1600 205V215Z" fill="${accent}" opacity=".18"/>
 <rect width="100%" height="5" fill="${accent}" opacity=".85"/>
 `;
 if(mark)svg+=`<image x="1135" y="-53" width="400" height="400" xlink:href="data:image/png;base64,${mark.toString('base64')}" opacity=".16"/>`;
 svg+='<g font-family="DejaVu Sans,Arial,sans-serif">';
 const overlays=[];
 async function add(logo,left,top,size){
   if(!logo)return;
   try{const input=await sharp(await cutout(Buffer.from(logo,'base64'))).resize(size,size,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();overlays.push({input,top,left});}catch{}
 }
 if(teamLogo)await add(teamLogo,58,32,76);
 const clubName=short(team.toUpperCase(),47),clubX=teamLogo?152:62;
 svg+=txt(clubX,58,sources.map(x=>x.toUpperCase()).join(' / '),18,accent,'font-weight="700" letter-spacing="2.1"');
 svg+=txt(clubX,97,clubName,Math.max(23,Math.min(32,Math.floor(950/(Math.max(1,clubName.length)*.68)))),'#ffffff','font-weight="700" letter-spacing="0.8"');
 svg+=txt(52,192,'MATCHDAY',98,'#ffffff','font-style="italic" font-weight="900" letter-spacing="-2.5"');
 svg+=`<rect x="62" y="211" width="205" height="4" fill="url(#line)"/>`;
 const subtitle=mode==='results'?'RÜCKBLICK':'SPIELPLAN';
 svg+=txt(1532,178,subtitle,25,accent,'text-anchor="end" font-weight="800" letter-spacing="3"');
 svg+=txt(1532,210,rangeLabel(matches),22,'#d7e1ef','text-anchor="end" font-weight="700"');
 let y=head;
 if(mode==='results'){
   const t=matchdaySummary(matches,team),stats=[['SPIELE',String(t.games)],['SIEGE',String(t.wins)],['REMIS',String(t.draws)],['NIEDERLAGEN',String(t.losses)],['TORE',t.goalsFor+':'+t.goalsAgainst]];
   svg+=`<rect x="56" y="${y}" width="1488" height="91" rx="4" fill="#142030" stroke="${accent}" stroke-opacity=".40"/>`;
   stats.forEach(([label,value],i)=>{
     const x=56+i*297.6;
     if(i)svg+=`<path d="M${x} ${y+13}V${y+78}" stroke="#72859c" stroke-opacity=".32"/>`;
     svg+=txt(x+24,y+42,value,36,accent,'font-weight="900"');
     svg+=txt(x+24,y+69,label,16,'#c7d4e4','font-weight="700" letter-spacing="1.1"');
   });
   y+=statsH;
 }
 for(const m of matches){
   const info=sourceInfo(m),p=perspective(m,team),isResult=mode==='results';
   const diff=p&&Number.isInteger(p.for)&&Number.isInteger(p.against)?p.for-p.against:null;
   const status=isResult?(diff===null?'ABGESCHLOSSEN':diff>0?'SIEG':diff<0?'NIEDERLAGE':'REMIS'):(p?(p.home?'HEIMSPIEL':'AUSWÄRTS'):'');
   const statusColor=isResult?(diff===null?'#c5ceda':diff>0?'#84e0ad':diff<0?'#ff8b9b':'#f3d982'):accent;
   const score=isResult?`${m.homeScore} – ${m.awayScore}`:m.time;
   const top=y;
   svg+=`<rect x="56" y="${top}" width="1488" height="113" rx="5" fill="url(#row)" stroke="#879ab0" stroke-opacity=".24"/>
   <path d="M57 ${top+18}V${top+2}H79" fill="none" stroke="${accent}" stroke-width="2.5"/>
   <rect x="57" y="${top+2}" width="4" height="109" fill="${info.color}" opacity=".85"/>
   <path d="M306 ${top+12}V${top+101}M1294 ${top+12}V${top+101}" stroke="#a9bad0" stroke-opacity=".16"/>`;
   svg+=txt(83,top+34,short(info.label,23),Math.max(13,Math.min(20,Math.floor(208/(Math.max(1,info.label.length)*.62)))),info.color,'font-weight="800" letter-spacing=".5"');
   svg+=txt(83,top+67,dayLabel(m.date),22,'#d6dfea','font-weight="700"');
   const names=[[m.home,m.homeLogo,500],[m.away,m.awayLogo,1100]];
   for(const [name,logo,cx] of names){
     if(logo){
       await add(logo,cx-31,top+5,62);
     }
     const lines=wordLines(name,27);
     for(const [i,line] of lines.entries())svg+=txt(cx,top+(lines.length===1?92:86)+i*22,line,lines.length===1?23:19,'#ffffff','text-anchor="middle" font-weight="700"');
   }
   svg+=txt(800,top+72,score,isResult?53:57,'#ffffff','text-anchor="middle" font-weight="900" letter-spacing="-1"');
   if(status){
     svg+=`<circle cx="1321" cy="${top+54}" r="5" fill="${statusColor}"/>`;
     svg+=txt(1336,top+60,status,Math.max(13,Math.min(17,Math.floor(190/(status.length*.64)))),statusColor,'font-weight="800" letter-spacing=".5"');
   }
   y+=rowH;
 }
 svg+=`<path d="M56 ${H-32}H1544" stroke="url(#line)" stroke-width="1.5"/></g></svg>`;
 return sharp(Buffer.from(svg)).composite(overlays).png().toBuffer();
}
