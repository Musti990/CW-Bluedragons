// Klubnamensuche mit Akzenten, Leerzeichen und Bindestrichen.
export function normalized(s){return String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
export function rankTeams(names,query){
  const q=normalized(query);
  if(!q)return [];
  const tokens=String(query).toLowerCase().match(/[\p{L}\d]+/gu)||[];
  const longest=tokens.sort((a,b)=>b.length-a.length)[0]||query;
  return [...new Set(names)].map(name=>{const n=normalized(name);let score=n===q?100:n.includes(q)?80:n.includes(normalized(longest))&&longest.length>=3?40:0;return{name,score};}).filter(x=>x.score).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)).map(x=>x.name);
}
export function searchTerms(q){
  const parts=String(q).trim().split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length);
  return [...new Set([String(q).trim(),parts[0]].filter(Boolean))].slice(0,2);
}
// Nur bestätigte Links, nicht aus Vereinsnamen erfinden.
export function plTeamUrl(href){
  try{const u=new URL(href,'https://my.proleague.de');const m=u.pathname.match(/^\/de\/teams\/([a-z0-9]{3,30})\/(?:home|schedule)\/?$/i);return u.origin==='https://my.proleague.de'&&m?'https://my.proleague.de/de/teams/'+m[1]+'/schedule':null;}catch{return null;}
}
