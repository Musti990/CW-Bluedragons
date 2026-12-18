import {VPG_SEARCH,config} from './config.mjs';
import {locked,withVpg,goto,delay,logoAt} from './browser.mjs';
import {rankTeams,searchTerms} from './lookup.mjs';
import {inspectVpgMatches,vpgNormalize} from './vpg-parser.mjs';
async function searchPage(page,q){
  await goto(page,VPG_SEARCH);
  const box=page.getByRole('textbox');
  await box.first().waitFor({timeout:20000});
  if(await box.count()!==1)throw Error('VPG-Suchfeld nicht eindeutig.');
  if(config.vpgRegion!=='Europe'){
    const region=page.getByRole('combobox',{name:'Region',exact:true});
    await region.click();
    await page.getByRole('option',{name:config.vpgRegion,exact:true}).click();
  }
  let matches=[];
  for(const term of searchTerms(q)){
    await box.fill(term);
    await delay(1200);
    for(let i=0;i<6;i++){
      const rows=await page.locator('table tbody tr').evaluateAll(rs=>rs.map(r=>r.querySelectorAll('td')[1]?.innerText?.trim()).filter(Boolean));
      matches=rankTeams(rows,q);
      if(matches.length)break;
      await delay(650);
    }
    if(matches.length)break;
  }
  return matches;
}
export async function searchVpg(query){return locked(()=>withVpg(async page=>(await searchPage(page,query)).map(name=>({name,source:'VPG'}))));}
export async function fetchVpg(team,mode="schedule"){return locked(()=>withVpg(async page=>{
  const names=await searchPage(page,team.name);
  if(!names.includes(team.name))throw Error('VPG-Team aktuell nicht eindeutig gefunden.');
  await page.locator('table tbody tr').getByText(team.name,{exact:true}).click({timeout:10000});
  await page.getByRole('tab',{name:'Matches',exact:true}).waitFor({timeout:20000});
  const headerLogoIndex=await page.evaluate(name=>{
    const images=[...document.querySelectorAll('img')];
    const heading=[...document.querySelectorAll('h1,[role="heading"]')].find(h=>h.innerText.trim().toLowerCase().startsWith(name.toLowerCase()));
    if(!heading)return -1;
    let container=heading.parentElement;
    for(let i=0;container&&i<4;i++,container=container.parentElement){
      const options=[...container.querySelectorAll('img')].filter(img=>img.naturalHeight>=65&&img.naturalWidth>=40&&img.getBoundingClientRect().width>0);
      if(options.length===1)return images.indexOf(options[0]);
    }
    return -1;
  },team.name);
  const profileLogo=await logoAt(page,headerLogoIndex);
  await page.getByRole('tab',{name:'Matches',exact:true}).click();
  await page.getByRole('button',{name:'Upcoming',exact:true}).waitFor({timeout:15000});
  await page.getByRole('button',{name:mode==='results'?'Completed':'Upcoming',exact:true}).click();
  if(mode==='results'){
    // Completed hat den zusätzlichen Saisonfilter. Nicht versehentlich Upcoming-0:0 als Ergebnis lesen.
    await page.getByText('All seasons',{exact:true}).first().waitFor({state:'attached',timeout:15000});
  }
  // Im Live-Beispiel zeigte VPG genau einen Wettbewerb und eine Seite.
  // Selektionen und Pagination werden für diesen ersten Adapter noch nicht automatisch gewechselt.
  await delay(1300);
  const league=await page.locator('select').first().evaluate(s=>s.selectedOptions[0]?.textContent?.trim()||'VPG').catch(()=> 'VPG');
  let raw=[];
  for(let i=0;i<10;i++){raw=await page.evaluate(inspectVpgMatches,mode==='results');if(raw.length)break;await delay(600);}
  if(!raw.length)throw Error('Keine eindeutig lesbaren VPG-Matchkarten. Möglicherweise keine anstehenden Begegnungen.');
  const matches=vpgNormalize(raw,team.name,league).filter(m=>mode!=='results'||(Number.isInteger(m.homeScore)&&Number.isInteger(m.awayScore)&&m.date<=new Date().toISOString().slice(0,10)));
  if(!matches.length)throw Error('Keine eindeutig dem gewählten Verein zugeordneten Matchkarten.');
  const logos=new Map(profileLogo?[[team.name,profileLogo]]:[]);
  for(const r of matches){
    for(const [name,index] of [[r.home,r.homeLogoIndex],[r.away,r.awayLogoIndex]])if(!logos.has(name))logos.set(name,await logoAt(page,index));
    r.homeLogo=logos.get(r.home);r.awayLogo=logos.get(r.away);
  }
  return {team:team.name,source:'VPG',teamLogo:logos.get(team.name),matches,coverage:'VPG: angezeigter Wettbewerb / erste Seite',warnings:['VPG-Uhrzeiten wie auf der Website angezeigt; Spieltagnummer wird dort nicht angezeigt.']};
}));}
