// Wird im Browser ausgeführt. Nur gerenderte Spielplaninhalte lesen.
export function inspectSchedule(team) {
  const clean = s => s.replace(/\s+/g,' ').trim();
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const datePattern = /\b\d{1,2}\.\s*(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+\d{4}\b/i;
  const exactTeam = s => s.toLowerCase() === team.toLowerCase();
  const items = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement, s = clean(n.textContent || '');
    if (!parent || !s || parent.closest('script,style,noscript,[aria-hidden="true"]')) continue;
    const style = getComputedStyle(parent);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) items.push({s,parent,x:rect.x+rect.width/2,y:rect.y+rect.height/2});
  }
  const dates = items.filter(i=>datePattern.test(i.s));
  const images = Array.from(document.querySelectorAll('img'));
  const nameLike = s => /\p{L}/u.test(s) && !datePattern.test(s) &&
    !/^(?:KW|Spieltag|ST|Liga|Report|Heim|Gast|Auswärts|Details|Spielplan|Matchreport|Ergebnis|\d+[A-Z])\b/i.test(s);
  const rows = [];
  for (const t of items.filter(i=>clock.test(i.s))) {
    const date = dates.filter(d=>d.y < t.y).sort((a,b)=>b.y-a.y)[0];
    if (!date) continue;
    let container = t.parent;
    for (let depth=0; container && depth<9; depth++, container=container.parentElement) {
      const row = items.filter(i=> container.contains(i.parent) && Math.abs(i.y-t.y)<35);
      const all = items.filter(i=>container.contains(i.parent));
      if (all.filter(i=>clock.test(i.s)).length !== 1) continue;
      if (!row.some(i=>exactTeam(i.s))) continue;
      const left = row.filter(i=>i.x<t.x && nameLike(i.s)).sort((a,b)=>b.x-a.x)[0];
      const right = row.filter(i=>i.x>t.x && nameLike(i.s)).sort((a,b)=>a.x-b.x)[0];
      if (!left || !right || exactTeam(left.s) === exactTeam(right.s)) continue;
      // Datum/Zeit plus Spieltag müssen für eine valide Spielzeile erkennbar sein.
      const round = row.filter(i=>i.x<left.x).map(i=>i.s.match(/^(?:[·.\s]*|(?:ST|Spieltag)\s*)(\d{1,2})$/i)).find(Boolean);
      if (!round) continue;
      const logos = images.map((img,index)=>({img,index,rect:img.getBoundingClientRect()}))
        .filter(l=>container.contains(l.img) && l.rect.width>=14 && l.rect.height>=14 &&
          Math.abs(l.rect.y+l.rect.height/2-t.y)<30)
        .map(l=>({...l,x:l.rect.x+l.rect.width/2}));
      const h = logos.filter(l=>l.x<t.x && l.x>left.x).sort((a,b)=>b.x-a.x)[0];
      const a = logos.filter(l=>l.x>t.x && l.x<right.x).sort((a,b)=>a.x-b.x)[0];
      rows.push({dateText:date.s, time:t.s, day:Number(round[1]), home:left.s, away:right.s,
        homeLogoIndex:h?.index ?? null, awayLogoIndex:a?.index ?? null});
      break;
    }
  }
  return {
    rows,
    empty: items.some(i=>/^(?:Keine (?:Spiele|Spieltermine|Begegnungen)(?: vorhanden| geplant)?|No (?:matches|fixtures)(?: scheduled)?)[.!]?$/i.test(i.s))
  };
}

const months = ['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'];
export function germanDate(s) {
  const m = s.toLowerCase().match(/(\d{1,2})\.\s*([a-zä]+)\s+(\d{4})/);
  if (!m) throw Error('Datum nicht erkannt: '+s);
  const month=months.indexOf(m[2])+1, day=Number(m[1]);
  if (!month || day<1 || day>31) throw Error('Ungültiges Datum: '+s);
  const d = new Date(Date.UTC(+m[3],month-1,day));
  if (d.getUTCMonth()+1!==month || d.getUTCDate()!==day) throw Error('Ungültiges Datum: '+s);
  return `${m[3]}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
export function normalizeRows(raw, team) {
  const seen=new Set(), out=[];
  for(const row of raw) {
    const date=germanDate(row.dateText), home=row.home.toLowerCase()===team.toLowerCase(), away=row.away.toLowerCase()===team.toLowerCase();
    if (home===away || !Number.isInteger(row.day) || row.day<1 || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time)) continue;
    const id=[date,row.time,row.day,row.home,row.away].join('|');
    if(seen.has(id)) continue;
    seen.add(id);
    out.push({...row,id,date,opponent:home?row.away:row.home,venue:home?'Heim':'Auswärts'});
  }
  return out.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
export function viennaNow(date=new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export function upcoming(matches, now=viennaNow()) {
  return matches.filter(m=> `${m.date}T${m.time}`>=now);
}
export function isoWeek(date) {
  const d=new Date(date+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
  const year=d.getUTCFullYear(), first=new Date(Date.UTC(year,0,1));
  return {year,week:Math.ceil(((d-first)/86400000+1)/7)};
}
export function displayDate(date) {
  return new Intl.DateTimeFormat('de-AT',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
}
