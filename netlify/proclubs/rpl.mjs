// RPL (Reekis Prime League) über ProClubs World – nur der öffentliche Spielplan (robots.txt erlaubt /leagues/).
// Die Seite liefert den aktuellen Spieltag fertig im HTML mit, daher reicht ein normaler Abruf ohne Browser.
// Ergebnisse kommen von der öffentlichen Tagesübersicht /community/matches?date=JJJJ-MM-TT (ebenfalls fertiges HTML).
import {config} from './config.mjs';
import {rankTeams,normalized} from './lookup.mjs';

const BASE='https://proclubsworld.com';
const UA='Mozilla/5.0 (compatible; CW-BlueDragons-Spielplan/1.0)';
const MONTHS={jan:1,feb:2,mar:3,'mär':3,apr:4,may:5,mai:5,jun:6,jul:7,aug:8,sep:9,oct:10,okt:10,nov:11,dec:12,dez:12};
const decode=s=>String(s).replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d))
  .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');

// "21 Dec" / "21. Dez." -> 2026-12-21 (Jahr so gewählt, dass das Datum nah an heute liegt)
export function rplDate(text,now=new Date()){
  const m=String(text).toLowerCase().match(/(\d{1,2})\.?\s*([a-zä]{3})/);
  if(!m||!MONTHS[m[2]])return null;
  const day=+m[1],month=MONTHS[m[2]],y=now.getUTCFullYear();
  const best=[y-1,y,y+1].map(year=>new Date(Date.UTC(year,month-1,day))).filter(d=>d.getUTCDate()===day)
    .sort((a,b)=>Math.abs(a-now)-Math.abs(b-now))[0];
  return best?best.toISOString().slice(0,10):null;
}
// Liga-Name (z. B. "Liga 2") und Spieltag-Nummer aus der Seite
export function parseRplPage(html,now=new Date()){
  const h=html.replace(/ b-[a-z0-9]+/g,'');
  const league=decode((h.match(/<h1[^>]*>\s*([^<]+?)\s*<\/h1>/)||[])[1]||'Liga');
  const matchday=Number((h.match(/<span>\s*(?:Matchday|Spieltag)\s+(\d+)\s*<\/span>/i)||[])[1])||null;
  const teams=[...(h.match(/<select[^>]*aria-label="(?:Club|Verein)"[^>]*>(.*?)<\/select>/s)||[,''])[1].matchAll(/<option value="(\d+)"[^>]*>([^<]+)<\/option>/g)]
    .filter(m=>m[1]!=='0').map(m=>decode(m[2]).trim());
  const rows=[];
  for(const part of h.split('<article class="lfv-row"').slice(1)){
    const s=part.slice(0,part.indexOf('</article>'));
    const names=[...s.matchAll(/<strong title="([^"]+)"/g)].map(m=>decode(m[1]).trim());
    const logos=[...s.matchAll(/<img src="([^"]+)"[^>]*alt="([^"]*)"/g)].map(m=>({src:m[1],alt:decode(m[2]).trim()}));
    const score=s.match(/<div class="lfv-score([^"]*)"\s*title="([^"]*)"[^>]*>(.*?)<\/div>/s);
    if(names.length<2||!score)continue;
    const [home,away]=names,inner=score[3].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
    const time=(inner.match(/\b([01]\d|2[0-3]):[0-5]\d\b/)||[])[0];
    const res=inner.match(/^(\d+)\s*[-:–]\s*(\d+)$/);
    const logo=n=>logos.find(l=>l.alt===n)?.src||null;
    rows.push({home,away,time:time||null,date:/--time/.test(score[1])?rplDate(score[2],now):null,
      homeScore:res?+res[1]:undefined,awayScore:res?+res[2]:undefined,homeLogoUrl:logo(home),awayLogoUrl:logo(away)});
  }
  return {league,matchday,teams,rows};
}

// Tagesübersicht: alle Spiele eines Tages, nach Wettbewerb gruppiert
export function parseRplDay(html,date){
  const h=html.replace(/ b-[a-z0-9]+/g,'').replace(/<svg.*?<\/svg>/gs,'');
  const rows=[];
  for(const block of h.split('<section class="mx-block').slice(1)){
    const league=decode((block.match(/<h3>\s*([^<]+?)\s*<\/h3>/)||[])[1]||'');
    const host=decode((block.match(/<span>\s*Host:\s*([^<]+?)\s*<\/span>/)||[])[1]||'');
    // Mehrere Spieltage an einem Abend ("Matchday 13 · 14 · 15") lassen sich keiner Zeile zuordnen -> dann ohne Nummer.
    const day=Number((block.match(/<span>\s*(?:Matchday|Spieltag)\s+(\d+)\s*<\/span>/i)||[])[1])||null;
    for(const part of block.split('<div class="mx-row').slice(1)){
      const id=(part.match(/data-match-row="(\d+)"/)||[])[1];
      const time=(part.match(/mx-row__time">\s*(\d{1,2}:\d{2})/)||[])[1]||null;
      const side=k=>{
        const m=part.match(new RegExp('<span class="mx-side mx-side--'+k+'[^"]*">([\\s\\S]*?)(?=<span class="mx-(?:score|row__status))'));
        const t=m?m[1]:'';
        return {name:decode((t.match(/mx-side__name">([^<]*)</)||[])[1]||'').trim(),logo:(t.match(/<img src="([^"]+)"/)||[])[1]||null};
      };
      const home=side('home'),away=side('away');
      const sc=part.match(/<span class="mx-score[^"]*">\s*<b>(\d+)<\/b>\s*<i>[^<]*<\/i>\s*<b>(\d+)<\/b>/);
      const final=/^ is-ft/.test(part)||/mx-pill[^>]*>\s*(FT|AET|Final|Beendet)/i.test(part);
      if(!home.name||!away.name)continue;
      rows.push({id,date,time,day,league,host,home:home.name,away:away.name,homeLogoUrl:home.logo,awayLogoUrl:away.logo,
        homeScore:sc?+sc[1]:undefined,awayScore:sc?+sc[2]:undefined,final:final&&!!sc});
    }
  }
  return rows;
}

async function get(url,binary=false){
  const res=await fetch(url,{headers:{'User-Agent':UA,'Accept-Language':'de,en;q=0.8'},signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('RPL-Seite antwortet mit '+res.status+'.');
  return binary?Buffer.from(await res.arrayBuffer()):res.text();
}
const logoCache=new Map();
async function logo(src){
  if(!src)return null;
  const url=new URL(src.replace(/(-\d+)?\.webp$/,'-256.webp'),BASE);
  if(url.origin!==BASE)return null;
  if(!logoCache.has(url.href))logoCache.set(url.href,get(url.href,true).then(b=>b.length<=1048576?b.toString('base64'):null).catch(()=>null));
  return logoCache.get(url.href);
}
function enabled(){if(!config.rplAllowed)throw Error('RPL-Abruf noch deaktiviert; Erlaubnis prüfen und RPL_AUTOMATION_ALLOWED setzen.');}

export async function searchRpl(query){
  enabled();
  const hits=[];
  for(const url of config.rplLeagues){
    const page=parseRplPage(await get(url));
    for(const name of rankTeams(page.teams,query))hits.push({name,source:'RPL',url,league:page.league});
  }
  return hits;
}
export async function fetchRpl(team,mode='schedule'){
  enabled();
  if(mode==='results')return fetchRplResults(team);
  const url=new URL(team.url);
  if(url.origin!==BASE)throw Error('Unbekannter RPL-Link.');
  const page=parseRplPage(await get(url.href));
  const me=normalized(team.name),own=page.rows.filter(r=>normalized(r.home)===me||normalized(r.away)===me);
  const matches=[];
  for(const r of own){
    if(!r.date||!r.time)continue;
    const home=normalized(r.home)===me;
    matches.push({id:['RPL',r.date,r.time,r.home,r.away].join('|'),date:r.date,time:r.time,day:page.matchday,home:r.home,away:r.away,
      league:'RPL '+page.league,source:'RPL',opponent:home?r.away:r.home,venue:home?'Heim':'Auswärts',
      homeLogo:await logo(r.homeLogoUrl),awayLogo:await logo(r.awayLogoUrl)});
  }
  const mine=own[0]?(normalized(own[0].home)===me?own[0].homeLogoUrl:own[0].awayLogoUrl):null;
  return {team:team.name,source:'RPL',teamLogo:await logo(mine),matches,warnings:[]};
}

// Ergebnisse der letzten Tage. Vergangene Tage ändern sich nicht mehr und bleiben im Speicher,
// neu geladen werden nur heute und gestern.
const dayCache=new Map();
function berlinDate(d){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(d);}
async function dayRows(date,today){
  const old=date<today&&dayCache.has(date)&&dayCache.get(date).stable;
  if(old)return dayCache.get(date).rows;
  const rows=parseRplDay(await get(BASE+'/community/matches?date='+date),date);
  const yesterday=berlinDate(new Date(Date.parse(today+'T12:00:00Z')-864e5));
  dayCache.set(date,{rows,stable:date<yesterday});
  return rows;
}
export async function fetchRplResults(team,now=new Date()){
  enabled();
  const me=normalized(team.name),today=berlinDate(now),matches=[],warnings=[];
  let teamLogoUrl=null,failed=0;
  for(let i=0;i<config.rplResultDays;i++){
    const date=berlinDate(new Date(now-i*864e5));
    let rows;
    try{rows=await dayRows(date,today);}catch{failed++;continue;}
    for(const r of rows){
      const home=normalized(r.home)===me,away=normalized(r.away)===me;
      if(!home&&!away)continue;
      teamLogoUrl??=home?r.homeLogoUrl:r.awayLogoUrl;
      if(!r.final)continue;
      matches.push({id:'RPL|'+(r.id||[r.date,r.time,r.home,r.away].join('|')),date:r.date,time:r.time,day:r.day,home:r.home,away:r.away,
        homeScore:r.homeScore,awayScore:r.awayScore,league:'RPL '+r.league,source:'RPL',opponent:home?r.away:r.home,venue:home?'Heim':'Auswärts',
        homeLogo:await logo(r.homeLogoUrl),awayLogo:await logo(r.awayLogoUrl)});
    }
  }
  if(failed===config.rplResultDays)throw Error('RPL-Ergebnisseite nicht erreichbar.');
  if(failed)warnings.push('RPL: '+failed+' Tag(e) nicht abrufbar.');
  return {team:team.name,source:'RPL',teamLogo:await logo(teamLogoUrl),matches,warnings,resultsVerified:failed===0};
}
