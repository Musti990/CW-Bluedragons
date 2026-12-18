// ProLeague-Anmeldung AM PC (nicht auf dem Server): öffnet einen Browser, du meldest dich selbst an,
// danach wird die Anmeldung als data/proclubs/proleague-state.json gespeichert.
// Diese Datei enthält deine Anmelde-Cookies: geheim halten, nicht teilen, nicht in Git (steht in .gitignore).
// Sie wird später auf den Server in /data/proclubs/ gelegt.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {config,PL_SEARCH} from './config.mjs';
await mkdir(config.data,{recursive:true});
// Erst den Playwright-Browser, sonst den installierten Edge/Chrome (z. B. wenn Windows den Test-Browser blockiert).
let browser;
for(const opts of [{},{channel:'msedge'},{channel:'chrome'}]){
  try{browser=await chromium.launch({headless:false,...opts});break;}catch(e){console.log('Browser '+(opts.channel||'chromium')+' startet nicht: '+String(e.message).split('\n')[0]);}
}
if(!browser)throw Error('Kein Browser startbar.');
const context=await browser.newContext({timezoneId:'Europe/Berlin'});
const page=await context.newPage();
await page.goto(PL_SEARCH);
const rl=createInterface({input:process.stdin,output:process.stdout});
await rl.question('\nBitte im geöffneten Browser bei ProLeague anmelden.\nWenn du angemeldet bist und die Suche siehst: hier ENTER drücken … ');
rl.close();
await writeFile(config.plState,JSON.stringify(await context.storageState()));
await browser.close();
console.log('\n✅ Anmeldung gespeichert: '+config.plState+'\n   Diese Datei ist geheim. Sie kommt später auf den Server (nur mit deinem OK).');
