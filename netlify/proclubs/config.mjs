// Pro-Clubs-Spielplan (VPG + ProLeague) – Einstellungen.
// Übernommen aus dem ProClubs-Bot-Komplettpaket, angepasst an den CW-Bot (Coolify, Daten unter /data).
import {resolve,join,dirname} from 'node:path';
const dataDir=process.env.PROCLUBS_DIR||(process.env.BLOBS_DIR?join(dirname(process.env.BLOBS_DIR),'proclubs'):resolve('data','proclubs'));
export const config={
  // Erst einschalten, wenn die Plattform den automatischen Abruf erlaubt (entscheidet der Vereins-Admin).
  plAllowed:process.env.PROLEAGUE_AUTOMATION_ALLOWED==='true',
  vpgAllowed:process.env.VPG_AUTOMATION_ALLOWED==='true',
  rplAllowed:process.env.RPL_AUTOMATION_ALLOWED==='true',
  // RPL-Ligen (ProClubs World); die Adresse ohne Saison zeigt immer den aktuellen Spieltag.
  rplLeagues:(process.env.RPL_LEAGUE_URLS||'https://proclubsworld.com/leagues/reekis-prime-league/liga-2/matches').split(',').map(s=>s.trim()).filter(Boolean),
  rplResultDays:Math.min(35,Math.max(7,Number(process.env.RPL_RESULT_DAYS)||21)),
  interval:Math.max(15,Number(process.env.POLL_MINUTES)||15)*60000,
  weeks:Math.min(3,Math.max(1,Number(process.env.SCAN_WEEKS)||2)),
  data:dataDir,profile:join(dataDir,'browser-profile'),plState:join(dataDir,'proleague-state.json'),
  vpgRegion:process.env.VPG_REGION||'Europe',executablePath:process.env.CHROMIUM_PATH||undefined,
  // Täglicher Spielplan für morgen
  dailyTeam:process.env.PROCLUBS_DAILY_TEAM||'CW BlueDragons',
  dailyHour:Math.min(23,Math.max(0,Number(process.env.PROCLUBS_DAILY_HOUR??17)))
};
export const PL_SEARCH='https://my.proleague.de/de/search/search';
export const VPG_SEARCH='https://virtualprogaming.com/teams';
