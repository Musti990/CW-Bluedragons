// Selbsttest für den Pro-Clubs-Spielplan – nur Testdaten, keine Abfrage bei VPG/ProLeague, nichts an Discord.
// Start: node netlify/proclubs/selbsttest.mjs [Ordner für Beispielbild]
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.PROCLUBS_DIR=await mkdtemp(join(tmpdir(),'proclubs-'));
process.env.VPG_AUTOMATION_ALLOWED='true';process.env.PROLEAGUE_AUTOMATION_ALLOWED='true';
const S=await import('./service.mjs');
const logo=(await readFile(new URL('../brand/brand-logo-square.png',import.meta.url))).toString('base64');

// Testdaten: CW BlueDragons spielt am So 20.12.2026 (ProLeague) und Mo 21.12.2026 (VPG)
let plResults=[{id:'pl-r1',date:'2026-12-13',time:'21:00',day:18,home:'CW BlueDragons',away:'FC Test',homeScore:3,awayScore:1,source:'ProLeague'}];
const pl={search:async q=>/blue/i.test(q)?[{name:'CW BlueDragons',url:'https://my.proleague.de/de/teams/cwbd/schedule',source:'ProLeague'}]:[],
  fetch:async(t,mode)=>mode==='results'?{source:'ProLeague',teamLogo:logo,matches:plResults}:{source:'ProLeague',teamLogo:logo,matches:[
    {id:'pl1',date:'2026-12-20',time:'21:00',day:19,home:'Limited Edition',away:'CW BlueDragons',awayLogo:logo,source:'ProLeague'},
    {id:'pl2',date:'2026-12-20',time:'21:25',day:20,home:'CW BlueDragons',away:'AC Kloppenburg',homeLogo:logo,source:'ProLeague'},
    {id:'pl3',date:'2026-12-20',time:'21:50',day:21,home:'SSV Jeddeloh II',away:'CW BlueDragons',awayLogo:logo,source:'ProLeague'}]}};
const vpg={search:async q=>/blue/i.test(q)?[{name:'CW BlueDragons',source:'VPG'},{name:'CW BlueDragons II',source:'VPG'}]:[],
  fetch:async(t,mode)=>({source:'VPG',teamLogo:logo,matches:mode==='results'?[]:[{id:'v1',date:'2026-12-21',time:'20:30',day:null,home:'CW BlueDragons',away:'Night Owls',homeLogo:logo,source:'VPG'}]})};
S.setProvidersForTest({VPG:{...vpg,enabled:()=>true},ProLeague:{...pl,enabled:()=>true}});

const sent=[];
S.setDiscordForTest({edit:async(a,t,m)=>sent.push({to:'reply',...m}),followUp:async(a,t,m,e)=>sent.push({to:'followup',ephemeral:e,...m}),send:async(c,m)=>sent.push({to:'channel:'+c,...m})});
const job=(command,options=[],userId='u'+Math.random())=>({command,options,channelId:'chan1',appId:'app',token:'tok',userId});
let n=0;const ok=t=>console.log('✔',++n,t);

// /verein
sent.length=0;await S.runCommand(job('verein',[{name:'name',value:'CW BlueDragons'}]));
assert.equal(sent[0].to,'reply');assert.equal(sent[0].files.length,1);assert.match(sent[0].content,/CW BlueDragons · Spielplan/);assert.match(sent[0].content,/Weitere Treffer: CW BlueDragons II/);
assert.match(sent[0].content,/Night Owls/);ok('/verein: eine Grafik mit VPG + ProLeague, weitere Treffer genannt');
// 15-Sekunden-Sperre
sent.length=0;await S.runCommand(job('ergebnisse',[{name:'name',value:'Blue'}],'same'));await S.runCommand(job('ergebnisse',[{name:'name',value:'Blue'}],'same'));
assert.match(sent[0].content,/Ergebnisse/);assert.match(sent[0].content,/3:1/);assert.match(sent[1].content,/15 Sekunden/);ok('/ergebnisse + 15-Sekunden-Sperre');
// Kein Treffer
sent.length=0;await S.runCommand(job('verein',[{name:'name',value:'Gibtsnicht'}]));assert.match(sent[0].content,/Kein Verein gefunden/);ok('Kein Treffer -> verständliche Meldung');
// /abo, /abos, Abo-Prüfung, /abos-stop
sent.length=0;await S.runCommand(job('abo',[{name:'name',value:'CW BlueDragons'}]));
assert.ok(sent.some(m=>m.ephemeral&&/Abo eingerichtet/.test(m.content)));
sent.length=0;await S.runCommand(job('abos'));assert.match(sent[0].content,/CW BlueDragons \(VPG\) \/ CW BlueDragons \(ProLeague\)/);ok('/abo + /abos');
sent.length=0;plResults=[...plResults,{id:'pl-r2',date:'2026-12-14',time:'21:00',day:19,home:'Night FC',away:'CW BlueDragons',homeScore:0,awayScore:2,source:'ProLeague'}];
S.setProvidersForTest({VPG:{...vpg,enabled:()=>true},ProLeague:{...pl,enabled:()=>true}});
await S.tick(new Date('2026-12-19T10:00:00Z'));
assert.equal(sent.filter(m=>m.to==='channel:chan1').length,1);assert.match(sent[0].content,/0:2/);assert.doesNotMatch(sent[0].content,/3:1/);ok('Abo postet nur das NEUE Ergebnis, Spielplan unverändert -> kein Doppelpost');
sent.length=0;await S.runCommand(job('abos-stop'));assert.match(sent[0].content,/gestoppt/);ok('/abos-stop');
// Nur-Ergebnis-Abo: Spielplan-Änderung wird NICHT gepostet, neues Ergebnis schon
sent.length=0;await S.runCommand(job('abo',[{name:'name',value:'CW BlueDragons'},{name:'art',value:'ergebnisse'}]));
assert.ok(sent.some(m=>m.ephemeral&&/Abo eingerichtet: Neue Ergebnisse kommen/.test(m.content)));assert.ok(!sent.some(m=>/Spielplan/.test(m.content||'')&&m.files?.length&&/spielplan/.test(m.files[0].name)));
sent.length=0;await S.runCommand(job('abos'));assert.match(sent[0].content,/nur Ergebnisse/);
plResults=[...plResults,{id:'pl-r3',date:'2026-12-20',time:'21:00',day:19,home:'Limited Edition',away:'CW BlueDragons',homeScore:1,awayScore:4,source:'ProLeague'}];
const vpgNeu={...vpg,fetch:async(t,mode)=>({source:'VPG',teamLogo:logo,matches:mode==='results'?[]:[{id:'v9',date:'2026-12-22',time:'21:30',day:null,home:'CW BlueDragons',away:'Neuer Gegner',source:'VPG'}]})};
S.setProvidersForTest({VPG:{...vpgNeu,enabled:()=>true},ProLeague:{...pl,enabled:()=>true}});
sent.length=0;await S.tick(new Date('2026-12-20T23:00:00Z'));
const posts=sent.filter(m=>m.to==='channel:chan1');assert.equal(posts.length,1);assert.match(posts[0].content,/1:4/);assert.doesNotMatch(posts[0].content,/Neuer Gegner/);ok('Nur-Ergebnis-Abo: nur das neue Ergebnis, keine Spielplan-Änderung');
sent.length=0;await S.runCommand(job('abos-stop'));S.setProvidersForTest({VPG:{...vpg,enabled:()=>true},ProLeague:{...pl,enabled:()=>true}});

// Täglicher Spielplan
sent.length=0;await S.runCommand(job('spielplan-taeglich',[{name:'aktion',value:'an'}]));assert.match(sent[0].content,/17:00 Uhr/);assert.match(sent[0].content,/CW BlueDragons/);ok('/spielplan-taeglich An');
sent.length=0;
assert.equal(await S.dailyTick(new Date('2026-12-19T15:55:00Z')),'skip');ok('Samstag 16:55 -> noch nichts');
assert.equal(await S.dailyTick(new Date('2026-12-19T16:00:00Z')),'posted');
assert.equal(sent.length,1);assert.equal(sent[0].to,'channel:chan1');assert.match(sent[0].content,/Spielplan für morgen, Sonntag, 20\. Dezember 2026/);
assert.match(sent[0].content,/Limited Edition/);assert.doesNotMatch(sent[0].content,/Night Owls/);
const bild=sent[0].files[0].buffer;assert.ok(bild.length>10000);ok('Samstag 17:00 -> Spielplan für Sonntag gepostet (nur Sonntags-Spiele)');
assert.equal(await S.dailyTick(new Date('2026-12-19T16:05:00Z')),'skip');assert.equal(sent.length,1);ok('Samstag 17:05 -> kein zweites Mal');
sent.length=0;assert.equal(await S.dailyTick(new Date('2026-12-20T16:00:00Z')),'posted');assert.match(sent[0].content,/Montag, 21\. Dezember/);assert.match(sent[0].content,/Night Owls/);ok('Sonntag 17:00 -> Spielplan für Montag');
sent.length=0;assert.equal(await S.dailyTick(new Date('2026-12-21T16:00:00Z')),'none');assert.equal(sent.length,0);ok('Montag 17:00, Dienstag spielfrei -> nichts gepostet');
sent.length=0;await S.runCommand(job('spielplan-taeglich',[{name:'aktion',value:'status'}]));assert.match(sent[0].content,/ist \*\*an\*\*/);
await S.runCommand(job('spielplan-taeglich',[{name:'aktion',value:'aus'}]));assert.equal(await S.dailyTick(new Date('2026-12-22T16:00:00Z')),'skip');ok('Status + Aus');

// RPL-Leser (ProClubs World) mit nachgebautem HTML
{const {parseRplPage,rplDate}=await import('./rpl.mjs');
const html='<h1 b-x>Liga 2</h1><span>Matchday 17</span><select aria-label="Club"><option value="0">All clubs</option><option value="228">CW BlueDragons</option><option value="196">FC ONE TOUCH</option></select>'+
'<article class="lfv-row" data-league-fixture><img src="/l/1.webp" alt="FC ONE TOUCH"><strong title="FC ONE TOUCH">FC ONE TOUCH</strong><div class="lfv-score lfv-score--time" title="21 Dec"><strong>20:10</strong></div><strong title="CW BlueDragons">CW BlueDragons</strong><img src="/l/2.webp" alt="CW BlueDragons"></article>'+
'<article class="lfv-row"><strong title="A">A</strong><div class="lfv-score" title="Final"><strong>2 - 1</strong></div><strong title="B">B</strong></article>';
const p=parseRplPage(html,new Date('2026-12-19T12:00:00Z'));
assert.equal(p.league,'Liga 2');assert.equal(p.matchday,17);assert.deepEqual(p.teams,['CW BlueDragons','FC ONE TOUCH']);
assert.deepEqual([p.rows[0].date,p.rows[0].time,p.rows[0].home,p.rows[0].away,p.rows[0].awayLogoUrl],['2026-12-21','20:10','FC ONE TOUCH','CW BlueDragons','/l/2.webp']);
assert.equal(p.rows[1].homeScore,2);assert.equal(rplDate('3 Jan',new Date('2026-12-19T12:00:00Z')),'2027-01-03');ok('RPL: Spieltag, Uhrzeit, Datum (auch über Jahreswechsel), Wappen');}
{const {parseRplDay}=await import('./rpl.mjs');
const day='<section class="mx-block " data-competition="league:19"><h3>Liga 2</h3><span>Matchday 16</span><span>Host: Reekis Prime League</span>'+
'<div class="mx-row is-ft " data-match-row="2975"><span class="mx-row__time">20:10<small>UTC+1</small></span> <span class="mx-side mx-side--home is-loss"><span class="mx-side__name">District Eleven</span> <img src="/l/634-128.webp" alt="" /></span> <span class="mx-score "><b>1</b><i>:</i><b>6</b></span> <span class="mx-side mx-side--away is-win"><img src="/l/647-128.webp" alt="" /> <span class="mx-side__name">CW BlueDragons</span></span> <span class="mx-row__status"><span class="mx-pill mx-pill--muted ">FT</span></span></div>'+
'<div class="mx-row is-sched " data-match-row="2993"><span class="mx-row__time">20:10</span> <span class="mx-side mx-side--home "><span class="mx-side__name">FC ONE TOUCH</span></span> <span class="mx-score is-sched"><em>VS</em></span> <span class="mx-side mx-side--away "><span class="mx-side__name">CW BlueDragons</span></span> <span class="mx-row__status"><span class="mx-pill mx-pill--cyan ">Upcoming</span></span></div></section>';
const r=parseRplDay(day,'2026-12-14');assert.equal(r.length,2);
assert.deepEqual([r[0].id,r[0].home,r[0].away,r[0].homeScore,r[0].awayScore,r[0].final,r[0].day,r[0].awayLogoUrl],['2975','District Eleven','CW BlueDragons',1,6,true,16,'/l/647-128.webp']);
assert.equal(r[1].final,false);ok('RPL-Ergebnisse: Endstand, Wappen, offene Spiele werden nicht als Ergebnis gezählt');}

const out=process.argv[2];
if(out){await writeFile(join(out,'proclubs-spielplan-morgen.png'),bild);console.log('Beispielbild:',join(out,'proclubs-spielplan-morgen.png'));}
console.log(`\nAlle ${n} Prüfungen bestanden.`);
