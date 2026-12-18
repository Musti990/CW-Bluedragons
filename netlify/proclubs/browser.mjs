import {chromium} from 'playwright';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {config} from './config.mjs';
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
let chain=Promise.resolve();
// Serialisiert alle Websitezugriffe, damit kein Browserprofil doppelt geöffnet wird.
export async function locked(action){const p=chain.then(action,action);chain=p.catch(()=>{});return p;}
export async function withVpg(fn){
  if(!config.vpgAllowed)throw Error('VPG-Abruf noch deaktiviert; Erlaubnis prüfen und VPG_AUTOMATION_ALLOWED setzen.');
  const browser=await chromium.launch({headless:true,executablePath:config.executablePath});
  try{const context=await browser.newContext({timezoneId:'Europe/Vienna',locale:'en-US',viewport:{width:1366,height:900}});return await fn(await context.newPage());}finally{await browser.close();}
}
export async function withPl(fn){
  if(!config.plAllowed)throw Error('ProLeague-Abruf noch deaktiviert; Erlaubnis prüfen und PROLEAGUE_AUTOMATION_ALLOWED setzen.');
  await mkdir(config.data,{recursive:true});
  const context=await chromium.launchPersistentContext(config.profile,{headless:true,executablePath:config.executablePath,timezoneId:'Europe/Vienna',viewport:{width:1366,height:900}});
  // Anmeldung vom PC (proleague-state.json, erzeugt mit PROLEAGUE-ANMELDEN.bat) übernehmen.
  try{const state=JSON.parse(await readFile(config.plState,'utf8'));if(Array.isArray(state.cookies)&&state.cookies.length)await context.addCookies(state.cookies);}catch{}
  try{return await fn(context.pages()[0]||await context.newPage());}
  finally{
    // Aufgefrischte Anmeldung zurückschreiben, damit sie möglichst lange gültig bleibt.
    try{const state=await context.storageState();if(state.cookies?.length){await writeFile(config.plState+'.tmp',JSON.stringify(state));await rename(config.plState+'.tmp',config.plState);}}catch{}
    await context.close();
  }
}
export async function goto(page,url){await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});if(/\/account\/login|\/login(?:\/|$)/i.test(new URL(page.url()).pathname))throw Error('ProLeague-Anmeldung fehlt oder ist abgelaufen. Am PC PROLEAGUE-ANMELDEN.bat ausführen und die Datei proleague-state.json auf den Server bringen.');}
export async function logoAt(page,index){
  if(index===null||index===undefined||index<0)return null;
  const img=page.locator('img').nth(index);
  try{
    const src=await img.evaluate(i=>i.currentSrc||i.src);
    const u=new URL(src), origin=new URL(page.url()).origin;
    if(u.protocol==='https:'&&u.origin===origin){
      const response=await page.request.get(u.href,{timeout:5000,maxRedirects:0});
      if(response.ok()&&/^image\/(?:png|jpeg|webp|gif)/i.test(response.headers()['content-type']||'')){
        const bytes=await response.body();if(bytes.length<=1048576)return bytes.toString('base64');
      }
    }
  }catch{}
  try{return(await img.screenshot({type:'png',timeout:3500})).toString('base64');}catch{return null;}
}
