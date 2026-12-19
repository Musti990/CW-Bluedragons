// Pro-Clubs-Spielplan im CW-Bot: /verein, /ergebnisse, /abo, /abos, /abos-stop, /spielplan-taeglich
// und der tägliche Spielplan für morgen (Standard 17:00 Uhr, Europe/Berlin).
// Logik übernommen aus dem ProClubs-Bot-Komplettpaket (bot.mjs), aber ohne discord.js:
// Antworten gehen per Discord-REST an die Interaktion bzw. in den Kanal.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {config} from './config.mjs';
import {buildMatchday} from './matchday.mjs';
import {upcoming,viennaNow,displayDate} from './parse.mjs';
import {normalized} from './lookup.mjs';

// ---------- Datenquellen (für Tests austauschbar) ----------
let providers=null;
async function getProviders(){
  if(providers)return providers;
  const {searchVpg,fetchVpg}=await import('./vpg.mjs');
  const {searchPl,fetchPl,fetchPlResults}=await import('./pl.mjs');
  const {searchRpl,fetchRpl}=await import('./rpl.mjs');
  providers={
    VPG:{search:searchVpg,fetch:fetchVpg,enabled:()=>config.vpgAllowed},
    ProLeague:{search:searchPl,fetch:(t,mode)=>mode==='results'?fetchPlResults(t):fetchPl(t),enabled:()=>config.plAllowed},
    RPL:{search:searchRpl,fetch:fetchRpl,enabled:()=>config.rplAllowed}
  };
  return providers;
}
export function setProvidersForTest(p){providers=p;cache.clear();searchCache.clear();}

// ---------- Speicher (JSON-Datei auf dem Server-Volume) ----------
const statePath=()=>join(config.data,'state.json');
export async function loadState(){
  try{return {subs:[],daily:{},...JSON.parse(await readFile(statePath(),'utf8'))};}
  catch(e){if(e.code!=='ENOENT')console.warn('[proclubs] Speicher nicht lesbar:',e.message);return {subs:[],daily:{}};}
}
export async function saveState(state){
  await mkdir(config.data,{recursive:true});
  await writeFile(statePath()+'.tmp',JSON.stringify(state));await rename(statePath()+'.tmp',statePath());
}

// ---------- Suche + Abruf (wie im Komplettpaket) ----------
const cache=new Map(),searchCache=new Map();
const clubKey=t=>t.source+'|'+t.name+'|'+(t.url||'');
const resultScore=r=>[r.homeScore,r.awayScore].join(':');

export async function lookup(name,choice='Alle'){
  const key=name.toLowerCase()+'|'+choice,cached=searchCache.get(key);
  if(cached&&Date.now()-cached.at<config.interval)return cached.result;
  const hits=[],issues=[];
  for(const [source,p] of Object.entries(await getProviders())){
    if(choice!=='Alle'&&choice!==source)continue;
    if(!p.enabled()){issues.push(source+': deaktiviert.');continue;}
    try{
      const list=await p.search(name);
      if(!list.length)issues.push(source+': kein Treffer.');
      hits.push(...list);
    }catch(e){issues.push(source+': '+e.message);}
  }
  const result={hits,issues};searchCache.set(key,{at:Date.now(),result});return result;
}
// Pro Liga den besten Treffer nehmen (Liste ist schon nach Ähnlichkeit sortiert), die anderen nur nennen.
export function bestPerSource(hits){
  const teams=[],others=[];
  for(const t of hits){if(teams.some(x=>x.source===t.source))others.push(t);else teams.push(t);}
  return {teams,others};
}
async function getSchedule(t,mode){
  const key=clubKey(t)+'|'+mode,cached=cache.get(key);
  if(cached&&Date.now()-cached.at<config.interval)return cached.schedule;
  const schedule=await (await getProviders())[t.source].fetch(t,mode);cache.set(key,{at:Date.now(),schedule});return schedule;
}
export async function gather(teams,mode,initialIssues=[]){
  const issues=[...initialIssues],schedules=[];
  for(const t of teams){try{schedules.push(await getSchedule(t,mode));}catch(e){issues.push(t.source+': '+e.message);}}
  const all=schedules.flatMap(s=>s.matches).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  const matches=mode==='results'?all.filter(m=>Number.isInteger(m.homeScore)&&Number.isInteger(m.awayScore)).reverse():upcoming(all);
  const team=teams[0]?.name||'Spielplan',sources=schedules.map(s=>s.source);
  const warnings=[...issues,...schedules.flatMap(s=>s.warnings||[])];
  const signature=createHash('sha256').update(JSON.stringify({sources,matches:matches.map(m=>[m.id,m.homeScore,m.awayScore,m.homeLogo,m.awayLogo]),warnings})).digest('hex');
  // VPG hat beim eigenen Verein oft nur eine Flagge als Bild -> dort das echte Wappen aus ProLeague/RPL einsetzen.
  const crest=schedules.find(s=>s.teamLogo&&s.source!=='VPG')?.teamLogo;
  if(crest){const me=normalized(team);for(const m of matches)if(m.source==='VPG'){if(normalized(m.home)===me)m.homeLogo=crest;if(normalized(m.away)===me)m.awayLogo=crest;}}
  return {team,sources,warnings,issues,signature,matches,teamLogo:crest||schedules.find(s=>s.teamLogo)?.teamLogo,ok:schedules.length===teams.length&&schedules.length>0,
    successSources:mode==='results'?schedules.filter(s=>s.resultsVerified!==false&&s.matches.length>0).map(s=>s.source):sources};
}
// Nachrichten mit Bild: [{content, files:[{name,buffer}]}]
export async function render(data,mode,max=Infinity,title){
  const {team,sources,warnings,teamLogo}=data;
  const matches=data.matches.slice(0,max),subject=title||(mode==='results'?'Ergebnisse':'Spielplan');
  if(!matches.length)return [{content:'**'+team+' · '+subject+'**\nKeine bestätigten '+(mode==='results'?'Ergebnisse':'kommenden Spiele')+' gefunden.'+(warnings.length?'\n'+warnings.join('\n'):''),files:[]}];
  const out=[];
  for(let offset=0;offset<matches.length;offset+=7){
    const list=matches.slice(offset,offset+7);
    const png=await buildMatchday({team,teamLogo,matches:list,sources,mode});
    const detail=list.map(m=>(mode==='results'?m.date+' · '+m.home+' '+m.homeScore+':'+m.awayScore+' '+m.away:m.date+' · '+m.time+' · '+m.home+' – '+m.away)+' ('+m.source+(m.day!==null&&m.day!==undefined?', ST '+m.day:'')+')').join('\n');
    out.push({content:((offset===0?'**'+team+' · '+subject+'**\n':'')+detail+(offset===0&&warnings.length?'\n⚠️ '+warnings.join('\n'):'')).slice(0,1990),
      files:[{name:(mode==='results'?'ergebnisse':'spielplan')+'-'+(offset/7+1)+'.png',buffer:png}]});
  }
  return out;
}

// ---------- Discord-REST ----------
const API='https://discord.com/api/v10';
function body(msg,extra={}){
  const payload={content:msg.content,allowed_mentions:{parse:[]},...extra};
  const files=msg.files||[];
  if(!files.length)return {headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,attachments:[]})};
  const form=new FormData();
  form.append('payload_json',JSON.stringify({...payload,attachments:files.map((f,i)=>({id:i,filename:f.name}))}));
  files.forEach((f,i)=>form.append(`files[${i}]`,new Blob([f.buffer],{type:'image/png'}),f.name));
  return {headers:{},body:form};
}
async function call(method,path,msg,extra,auth=false){
  const b=body(msg,extra);
  const res=await fetch(API+path,{method,headers:{...b.headers,...(auth?{Authorization:`Bot ${process.env.DISCORD_TOKEN}`}:{})},body:b.body});
  if(!res.ok)throw Error(`Discord ${res.status}: ${(await res.text()).slice(0,300)}`);
}
export const discord={
  // Kann kommen, bevor Discord die "denkt nach"-Antwort verarbeitet hat -> bei 404 kurz warten und erneut.
  edit:async(appId,token,msg)=>{for(let i=0;;i++){try{return await call('PATCH',`/webhooks/${appId}/${token}/messages/@original`,msg);}catch(e){if(i>=5||!/Discord 404/.test(e.message))throw e;await new Promise(r=>setTimeout(r,800));}}},
  followUp:(appId,token,msg,ephemeral=false)=>call('POST',`/webhooks/${appId}/${token}`,msg,ephemeral?{flags:64}:{}),
  send:(channelId,msg)=>call('POST',`/channels/${channelId}/messages`,msg,{},true)
};
export function setDiscordForTest(d){Object.assign(discord,d);}

// ---------- Befehle (vom Worker aufgerufen; Antwort wurde in interactions.js schon "aufgeschoben") ----------
const lastUser=new Map();
const opt=(o,n)=>(o||[]).find(x=>x.name===n)?.value;
export async function runCommand(job){
  const {command,options,channelId,appId,token,userId}=job;
  const reply=msg=>discord.edit(appId,token,typeof msg==='string'?{content:msg}:msg);
  try{
    if(command==='abos'){
      const st=await loadState();
      const list=st.subs.filter(s=>s.channel===channelId).map(s=>'• '+s.teams.map(t=>t.name+' ('+t.source+')').join(' / ')+(s.resultsOnly?' – nur Ergebnisse':''));
      return await reply(list.length?'**Abos in diesem Kanal**\n'+list.join('\n'):'Keine Abos in diesem Kanal.');
    }
    if(command==='abos-stop'){
      const st=await loadState();const before=st.subs.length;
      st.subs=st.subs.filter(s=>s.channel!==channelId);await saveState(st);
      return await reply(before===st.subs.length?'Hier gab es keine Abos.':'✅ Abos in diesem Kanal gestoppt.');
    }
    if(command==='spielplan-taeglich')return await dailyCommand(job,reply);
    if(!['verein','ergebnisse','abo'].includes(command))return await reply('Unbekannter Befehl.');
    const name=String(opt(options,'name')||'').trim().slice(0,100),choice=opt(options,'liga')||'Alle';
    if(name.length<2)return await reply('Bitte mindestens zwei Zeichen eingeben.');
    if(Date.now()-(lastUser.get(userId)||0)<15000)return await reply('Bitte 15 Sekunden zwischen zwei Anfragen warten.');
    lastUser.set(userId,Date.now());
    const mode=command==='ergebnisse'?'results':'schedule';
    const {hits,issues}=await lookup(name,choice);
    if(!hits.length)return await reply('Kein Verein gefunden. '+issues.join(' '));
    const {teams,others}=bestPerSource(hits);
    const hint=others.length?'\nℹ️ Weitere Treffer: '+others.slice(0,6).map(t=>t.name+' ('+t.source+')').join(', ')+' – für einen davon den Namen genauer eingeben.':'';
    const resultsOnly=command==='abo'&&opt(options,'art')==='ergebnisse';
    const data=await gather(teams,mode,issues);
    const items=resultsOnly?[]:await render(data,mode,mode==='results'?12:Infinity);
    if(resultsOnly)items.push({content:'**'+data.team+'** – Ergebnis-Abo wird eingerichtet …',files:[]});
    items[0].content=(items[0].content+hint).slice(0,1990);
    await reply(items[0]);
    for(const m of items.slice(1))await discord.followUp(appId,token,m);
    if(command==='abo'){
      const results=await gather(teams,'results');
      for(const m of await render(results,'results',6))await discord.followUp(appId,token,m);
      const st=await loadState();
      const key=channelId+'|'+teams.map(clubKey).sort().join(';');
      let sub=st.subs.find(s=>s.key===key);
      if(!sub){sub={key,channel:channelId,teams,last:data.ok?data.signature:null,seenResults:{},resultInitialized:[]};st.subs.push(sub);}
      sub.resultsOnly=resultsOnly;
      for(const m of results.matches)sub.seenResults[m.id]=resultScore(m);
      for(const s of results.successSources)if(!sub.resultInitialized.includes(s))sub.resultInitialized.push(s);
      await saveState(st);
      await discord.followUp(appId,token,{content:'✅ Abo eingerichtet: '+(resultsOnly?'Neue Ergebnisse':'Spielplan-Änderungen und neue Ergebnisse')+' kommen automatisch in diesen Kanal (Prüfung alle '+config.interval/60000+' Minuten).'},true);
    }
  }catch(e){
    console.error('[proclubs] Befehl',command,e);
    await reply('⚠️ Abruf fehlgeschlagen: '+String(e.message).slice(0,1500)).catch(()=>{});
  }
}

// ---------- Täglicher Spielplan für morgen ----------
export function berlinParts(date=new Date()){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));
  return {date:`${p.year}-${p.month}-${p.day}`,hour:Number(p.hour),minute:Number(p.minute)};
}
export function nextDay(date){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);}

// Baut die Nachricht für "morgen". null = keine Spiele (dann wird nichts gepostet).
export async function buildDaily(teamName,today){
  const tomorrow=nextDay(today);
  const {hits,issues}=await lookup(teamName,'Alle');
  const {teams}=bestPerSource(hits);
  if(!teams.length)return {error:'Verein „'+teamName+'“ nicht gefunden. '+issues.join(' ')};
  const data=await gather(teams,'schedule');
  const matches=data.matches.filter(m=>m.date===tomorrow);
  if(!data.sources.length)return {error:'Keine Quelle lieferte Daten. '+data.issues.join(' ')};
  if(!matches.length)return {none:true,tomorrow,issues:data.issues};
  // Technische Hinweise nicht öffentlich posten, nur ins Server-Protokoll.
  if(data.warnings.length)console.log('[proclubs] Hinweise zum Tagespost:',data.warnings.join(' | '));
  const [first,...rest]=await render({...data,warnings:[],matches,sources:[...new Set(matches.map(m=>m.source).filter(Boolean))]},'schedule',Infinity,'Spielplan für morgen');
  first.content='📅 **'+data.team+' · Spielplan für morgen, '+displayDate(tomorrow)+'**\n'+first.content.split('\n').slice(1).join('\n');
  return {messages:[first,...rest],tomorrow};
}
async function dailyCommand(job,reply){
  const {options,channelId}=job;
  const aktion=opt(options,'aktion')||'status';
  const st=await loadState();st.daily??={};
  if(aktion==='an'){
    st.daily={...st.daily,channel:channelId,team:String(opt(options,'verein')||st.daily.team||config.dailyTeam).slice(0,100),enabled:true};
    await saveState(st);
    return await reply(`✅ Ab jetzt kommt hier jeden Tag um **${config.dailyHour}:00 Uhr** der Spielplan von **${st.daily.team}** für den nächsten Tag (VPG, ProLeague und RPL). Ohne Spiele am nächsten Tag wird nichts gepostet.`+warnDisabled());
  }
  if(aktion==='aus'){
    st.daily.enabled=false;await saveState(st);
    return await reply('⏹️ Täglicher Spielplan ausgeschaltet.');
  }
  if(aktion==='jetzt'){
    const team=st.daily.team||config.dailyTeam;
    const r=await buildDaily(team,berlinParts().date);
    if(r.error)return await reply('⚠️ '+r.error);
    if(r.none)return await reply(`Für morgen (${displayDate(r.tomorrow)}) gibt es bei **${team}** keine Spiele – um ${config.dailyHour}:00 Uhr würde also nichts gepostet.`+(r.issues.length?'\n⚠️ '+r.issues.join('\n'):''));
    await reply(r.messages[0]);
    for(const m of r.messages.slice(1))await discord.followUp(job.appId,job.token,m);
    return;
  }
  const d=st.daily;
  return await reply(d.enabled&&d.channel
    ?`📅 Täglicher Spielplan ist **an**: ${d.team} · jeden Tag ${config.dailyHour}:00 Uhr in <#${d.channel}>.${d.lastDate?' Zuletzt geprüft: '+d.lastDate+'.':''}`+warnDisabled()
    :'📅 Täglicher Spielplan ist **aus**. Einschalten: im gewünschten Kanal `/spielplan-taeglich aktion: An`.'+warnDisabled());
}
function warnDisabled(){
  const sw={VPG:'VPG_AUTOMATION_ALLOWED',ProLeague:'PROLEAGUE_AUTOMATION_ALLOWED',RPL:'RPL_AUTOMATION_ALLOWED'};
  const off=[!config.vpgAllowed&&'VPG',!config.plAllowed&&'ProLeague',!config.rplAllowed&&'RPL'].filter(Boolean);
  return off.length?`\n⚠️ Noch ausgeschaltet: ${off.join(', ')} (Schalter ${off.map(o=>sw[o]).join(', ')} in Coolify).`:'';
}

// ---------- Zeitplan (alle 5 Minuten aus netlify/functions/proclubs-tick.mjs) ----------
let busy=false;
export async function tick(now=new Date()){
  if(busy||(!config.vpgAllowed&&!config.plAllowed&&!config.rplAllowed))return;
  busy=true;
  try{
    await dailyTick(now);
    const st=await loadState();
    if(st.subs.length&&now-(st.lastPoll||0)>=config.interval-60000){st.lastPoll=+now;await saveState(st);await pollSubs();}
  }finally{busy=false;}
}
export async function dailyTick(now=new Date()){
  const st=await loadState();const d=st.daily||{};
  const {date,hour}=berlinParts(now);
  if(!d.enabled||!d.channel||hour<config.dailyHour||d.lastDate===date)return 'skip';
  // Bei Fehlern bis zu 2 Stunden lang alle 5 Minuten erneut versuchen, dann für heute aufgeben.
  const giveUp=hour>=config.dailyHour+2;
  try{
    const r=await buildDaily(d.team||config.dailyTeam,date);
    if(r.error)throw Error(r.error);
    if(r.messages)for(const m of r.messages)await discord.send(d.channel,m);
    d.lastDate=date;st.daily=d;await saveState(st);
    return r.none?'none':'posted';
  }catch(e){
    console.error('[proclubs] Täglicher Spielplan:',e.message);
    if(giveUp){d.lastDate=date;st.daily=d;await saveState(st);}
    return 'error';
  }
}
async function pollSubs(){
  const st=await loadState();
  for(const s of st.subs){
    try{
      const schedule=s.resultsOnly?null:await gather(s.teams,'schedule');
      if(schedule&&schedule.ok&&s.last!==schedule.signature){
        for(const m of await render(schedule,'schedule'))await discord.send(s.channel,m);
        s.last=schedule.signature;
      }
      const result=await gather(s.teams,'results');
      s.seenResults??={};s.resultInitialized??=[];
      const initialized=new Set(s.resultInitialized);
      const changed=result.matches.filter(m=>initialized.has(m.source)&&s.seenResults[m.id]!==resultScore(m));
      if(changed.length)for(const m of await render({...result,matches:changed,sources:[...new Set(changed.map(m=>m.source))]},'results'))await discord.send(s.channel,m);
      for(const m of result.matches)s.seenResults[m.id]=resultScore(m);
      for(const src of result.successSources)if(!initialized.has(src))s.resultInitialized.push(src);
    }catch(e){console.error('[proclubs] Abo:',e.message);}
  }
  // Neu laden und nur Abos zurückschreiben, die es noch gibt (falls inzwischen /abos-stop lief).
  const fresh=await loadState();
  fresh.subs=fresh.subs.map(x=>st.subs.find(y=>y.key===x.key)||x);
  await saveState(fresh);
}
// ---------- Ligaspiel-Abgleich für den EA-Spielbericht ----------
// Uhrzeit "JJJJ-MM-TT HH:MM" in Berliner Zeit -> Millisekunden (UTC)
export function berlinEpoch(date,time){
  const guess=Date.parse(date+'T'+time+':00Z');
  const p=berlinParts(new Date(guess));
  const local=Date.parse(p.date+'T'+String(p.hour).padStart(2,'0')+':'+String(p.minute).padStart(2,'0')+':00Z');
  return guess-(local-guess);
}
// Alle bekannten Ligaspiele (Spielplan + Ergebnisse) aus VPG, ProLeague und RPL
export async function leagueFixtures(teamName=config.dailyTeam){
  const {hits}=await lookup(teamName,'Alle');
  const {teams}=bestPerSource(hits);
  const all=new Map();
  for(const t of teams)for(const mode of ['schedule','results']){
    try{for(const m of (await getSchedule(t,mode)).matches)if(m.date&&m.time)all.set(m.source+'|'+m.date+'|'+m.time+'|'+m.home+'|'+m.away,m);}
    catch(e){console.warn('[proclubs] Ligaspiel-Abgleich',t.source+':',e.message);}
  }
  return [...all.values()];
}
// Passt ein EA-Spiel (Endzeit) zu einem Ligaspiel? Ein Spiel dauert etwa 20 Minuten,
// daher muss das Ende 5 bis 50 Minuten nach dem angesetzten Anstoß liegen.
// Zweite Absicherung: gleicher Gegnername am selben Tag (falls die Uhrzeit verschoben wurde).
export function matchFixture(fixtures,endMs,opponent='',teamName=config.dailyTeam){
  let best=null;
  for(const f of fixtures){
    const diff=endMs-berlinEpoch(f.date,f.time);
    if(diff>=5*60000&&diff<=50*60000&&(!best||diff<best.diff))best={diff,fixture:f};
  }
  if(best)return best.fixture;
  const opp=normalized(opponent),me=normalized(teamName),day=berlinParts(new Date(endMs)).date;
  if(opp.length<3)return null;
  return fixtures.find(f=>f.date===day&&[f.home,f.away].some(n=>{const x=normalized(n);return x!==me&&x.length>=3&&(x===opp||x.includes(opp)||opp.includes(x));}))||null;
}
export function fixtureLabel(f){
  const name=f.source==='VPG'?(f.league&&f.league!=='VPG'?f.league:'VPG'):f.source==='RPL'?(f.league||'RPL'):'ProLeague';
  return name+(f.day!==null&&f.day!==undefined?' · Spieltag '+f.day:'');
}
export {viennaNow};
