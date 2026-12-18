// Basierend auf der öffentlich geprüften VPG-Seite: Matchkarten mit img alt="home team"/"away team".
export function inspectVpgMatches(completed=false){
  const imgs=[...document.querySelectorAll('img')];
  return [...document.querySelectorAll('img[alt="home team"]')].flatMap(home=>{
    const candidates=[home.parentElement,home.parentElement?.parentElement,home.parentElement?.parentElement?.parentElement,home.parentElement?.parentElement?.parentElement?.parentElement,home.parentElement?.parentElement?.parentElement?.parentElement?.parentElement];
    const card=candidates.find(x=>x&&x.querySelectorAll('img[alt="home team"]').length===1&&x.querySelectorAll('img[alt="away team"]').length===1&&/\d{1,2}\/\d{1,2}\/\d{4}/.test(x.innerText));
    if(!card)return [];
    const away=card.querySelector('img[alt="away team"]');
    const date=card.innerText.match(/\b(\d{1,2}\/\d{1,2}\/\d{4})\b/);
    const time=card.innerText.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b/i);
    const homeName=home.parentElement.innerText.trim(),awayName=away.parentElement.innerText.trim();
    if(!date||!time||!homeName||!awayName)return [];
    const scoreOf=img=>{const box=img.parentElement?.parentElement;const score=[...box?.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')||[]].map(n=>n.innerText.trim()).find(s=>/^\d{1,2}$/.test(s));return score===undefined?null:Number(score);};
    const h=completed?scoreOf(home):null,a=completed?scoreOf(away):null;
    if(completed&&(h===null||a===null))return [];
    return [{dateText:date[1],timeText:time[1],home:homeName,away:awayName,homeLogoIndex:imgs.indexOf(home),awayLogoIndex:imgs.indexOf(away),...(completed?{homeScore:h,awayScore:a}: {})}];
  });
}
export function parseVpgDate(date,time){
  const m=date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const t=time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if(!m||!t)throw Error('VPG-Terminformat nicht erkannt.');
  const month=+m[1],day=+m[2],year=+m[3],hours=+t[1],minutes=+t[2];
  const d=new Date(Date.UTC(year,month-1,day));
  if(month<1||month>12||day<1||d.getUTCMonth()+1!==month||d.getUTCDate()!==day||hours<1||hours>12||minutes>59)throw Error('Ungültiger VPG-Termin.');
  const hh=hours%12+(t[3].toUpperCase()==='PM'?12:0);
  return {date:`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,time:`${String(hh).padStart(2,'0')}:${t[2]}`};
}
export function vpgNormalize(rows,team,league){
  return rows.flatMap(r=>{
    const home=r.home.toLowerCase()===team.toLowerCase(),away=r.away.toLowerCase()===team.toLowerCase();
    if(home===away)return [];
    const date=parseVpgDate(r.dateText,r.timeText);
    return [{...r,...date,day:null,league,source:'VPG',venue:home?'Heim':'Auswärts',opponent:home?r.away:r.home,id:['VPG',date.date,date.time,r.home,r.away,league].join('|')}];
  }).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
