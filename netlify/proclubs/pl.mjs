import {PL_SEARCH,config} from './config.mjs';
import {locked,withPl,goto,delay,logoAt} from './browser.mjs';
import {inspectSchedule,normalizeRows,isoWeek,viennaNow} from './parse.mjs';
import {rankTeams,plTeamUrl,normalized} from './lookup.mjs';
const known=[{name:'CW BlueDragons',url:'https://my.proleague.de/de/teams/cwbd/schedule'},{name:'SC 04 Schwabach',url:'https://my.proleague.de/de/teams/sc04/schedule'}];
export async function searchPl(query){return locked(()=>withPl(async page=>{
  await goto(page,PL_SEARCH);
  // Best effort: Live-Suchmaske benötigt Anmeldung; ihre Struktur ist noch nicht geprüft.
  const inputs=page.locator('input:not([type="hidden"]):not([type="password"]):not([type="checkbox"])');
  let discovered=[];
  try{
    await inputs.first().waitFor({timeout:12000});
    const search=page.locator('input[type="search"],input[placeholder*="such" i],input[placeholder*="search" i]');
    const box=await search.count()===1?search:await inputs.count()===1?inputs:null;
    if(!box)throw Error('Suchfeld nicht eindeutig.');
    await box.fill(query);
    await delay(800);
    // Einige Suchmasken aktualisieren erst nach Enter.
    await box.press('Enter').catch(()=>{});
    await delay(1250);
    discovered=await page.locator('a[href*="/teams/"]').evaluateAll(links=>links.map(a=>({name:a.innerText.trim().split('\n')[0],url:a.href}))).catch(()=>[]);
  }catch{}
  const lookup=new Map();
  for(const x of [...discovered,...known]) {
    const url=plTeamUrl(x.url);
    if(url&&x.name&&!lookup.has(normalized(x.name)))lookup.set(normalized(x.name),{name:x.name,url,source:'ProLeague'});
  }
  const names=rankTeams([...lookup.values()].map(x=>x.name),query);
  return names.map(n=>lookup.get(normalized(n)));
}));}
export async function fetchPl(team){return locked(()=>withPl(async page=>{
  const url=plTeamUrl(team.url);if(!url)throw Error('Unbekannter ProLeague-Teamlink.');
  await goto(page,url);
  await page.getByText(/spielplan/i).first().waitFor({timeout:15000});
  const matches=[],coverage=[],warnings=[];
  const now=viennaNow().slice(0,10),current=isoWeek(now);
  for(let i=0;i<config.weeks;i++){
    const d=new Date(now+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i*7);
    const w=isoWeek(d.toISOString().slice(0,10));
    if(w.year!==current.year){warnings.push('Jahreswechsel: nächste Woche nicht automatisch gewählt.');break;}
    try{
      const label=page.getByText(new RegExp('^KW\\s*'+w.week+'$','i'));
      if(await label.count()===1){await label.click();await delay(1000);}else if(i>0)throw Error('KW-Schaltfläche nicht gefunden.');
      let rows=null;
      for(let j=0;j<14;j++){
        const raw=await page.evaluate(inspectSchedule,team.name);
        const parsed=normalizeRows(raw.rows,team.name);
        if(parsed.length&&parsed.every(r=>{const k=isoWeek(r.date);return k.year===w.year&&k.week===w.week;})){rows=parsed;break;}
        if(raw.empty&&!parsed.length){rows=[];break;}
        await delay(700);
      }
      if(!rows)throw Error('Spielzeilen nicht eindeutig lesbar.');
      const logos=new Map();
      for(const row of rows){
        for(const [name,index] of [[row.home,row.homeLogoIndex],[row.away,row.awayLogoIndex]])if(!logos.has(name))logos.set(name,await logoAt(page,index));
        matches.push({...row,source:'ProLeague',league:'ProLeague',id:'ProLeague|'+row.id,homeLogo:logos.get(row.home),awayLogo:logos.get(row.away)});
      }
      coverage.push('KW '+w.week);
    }catch(e){if(i===0)throw e;warnings.push('ProLeague KW '+w.week+': '+e.message);}
  }
  return {team:team.name,source:'ProLeague',teamLogo:matches.map(r=>normalized(r.home)===normalized(team.name)?r.homeLogo:r.awayLogo).find(Boolean),matches,coverage:'ProLeague: '+coverage.join(', '),warnings,resultsVerified:matches.length>0};
}));}
export async function fetchPlResults(team){return locked(()=>withPl(async page=>{
  const {inspectPlCompleted,normalizePlResults}=await import('./pl-results.mjs');
  const url=plTeamUrl(team.url);if(!url)throw Error('Unbekannter ProLeague-Teamlink.');
  await goto(page,url);
  await page.getByText(/spielplan/i).first().waitFor({timeout:15000});
  const now=viennaNow().slice(0,10),current=isoWeek(now),matches=[],warnings=[],coverage=[];
  for(const offset of [0,-1]){
    const d=new Date(now+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset*7);
    const w=isoWeek(d.toISOString().slice(0,10));
    if(w.year!==current.year){warnings.push('ProLeague: Jahreswechsel nicht automatisch gewählt.');continue;}
    try{
      const label=page.getByText(new RegExp('^KW\\s*'+w.week+'$','i'));
      if(await label.count()===1){await label.click();await delay(1100);}else if(offset!==0)throw Error('Kalenderwoche nicht sichtbar.');
      let rows=[];
      for(let j=0;j<9;j++){
        rows=normalizePlResults(await page.evaluate(inspectPlCompleted,team.name),team.name).filter(r=>r.date<=now&&isoWeek(r.date).week===w.week&&isoWeek(r.date).year===w.year);
        if(rows.length)break;
        const upcoming=await page.evaluate(inspectSchedule,team.name);
        if(upcoming.empty||upcoming.rows.some(r=>{const normalized=normalizeRows([r],team.name)[0];return normalized&&isoWeek(normalized.date).week===w.week;}))break;
        await delay(700);
      }
      const logos=new Map();
      for(const row of rows){
        for(const [name,index] of [[row.home,row.homeLogoIndex],[row.away,row.awayLogoIndex]])if(!logos.has(name))logos.set(name,await logoAt(page,index));
        matches.push({...row,homeLogo:logos.get(row.home),awayLogo:logos.get(row.away)});
      }
      coverage.push('KW '+w.week);
    }catch(e){warnings.push('ProLeague KW '+w.week+': '+e.message);}
  }
  if(!matches.length)warnings.push('ProLeague: keine bestätigten Ergebnisse erkannt. Live-Parser noch nicht verifiziert.');
  return {team:team.name,source:'ProLeague',matches,teamLogo:matches.map(r=>normalized(r.home)===normalized(team.name)?r.homeLogo:r.awayLogo).find(Boolean),coverage:'ProLeague: '+coverage.join(', '),warnings,resultsVerified:matches.length>0};
}));}
