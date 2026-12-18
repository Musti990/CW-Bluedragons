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

const out=process.argv[2];
if(out){await writeFile(join(out,'proclubs-spielplan-morgen.png'),bild);console.log('Beispielbild:',join(out,'proclubs-spielplan-morgen.png'));}
console.log(`\nAlle ${n} Prüfungen bestanden.`);
