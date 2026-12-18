import {germanDate} from './parse.mjs';
// Screenshot zeigt ProLeague-Ergebnisse als "1 : 2", ohne Uhrzeit. Leerzeichen
// (auch Zeilenumbrüche) sind zwingend, um 21:00 nicht als Ergebnis zu deuten.
export function inspectPlCompleted(team){
 const clean=s=>s.replace(/\s+/g,' ').trim();
 const score=/^(\d{1,2})\s+:\s+(\d{1,2})$/;
 const datePattern=/\b\d{1,2}\.\s*(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+\d{4}\b/i;
 const imgs=[...document.querySelectorAll('img')],items=[];
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 for(let n=walker.nextNode();n;n=walker.nextNode()){
   const p=n.parentElement,s=clean(n.textContent||'');if(!p||!s||p.closest('script,style,noscript,[aria-hidden="true"]'))continue;
   const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect();if(b.width&&b.height)items.push({p,s,x:b.x+b.width/2,y:b.y+b.height/2});
 }
 const dates=items.filter(i=>datePattern.test(i.s)),same=s=>s.toLowerCase()===team.toLowerCase();
 const named=s=>/\p{L}/u.test(s)&&!datePattern.test(s)&&!/^(?:KW|Spieltag|ST|Liga|Report|Heim|Gast|Auswärts|Details|Spielplan|Matchreport|Ergebnis)\b/i.test(s);
 const centers=[...document.querySelectorAll('div,span,strong,p,button')].map(e=>({e,m:clean(e.innerText||'').match(score),b:e.getBoundingClientRect()})).filter(x=>x.m&&x.b.width&&x.b.height);
 const seen=new Set(),rows=[];
 for(const c of centers){
   const x=c.b.x+c.b.width/2,y=c.b.y+c.b.height/2;
   const date=dates.filter(d=>d.y<y).sort((a,b)=>b.y-a.y)[0];if(!date)continue;
   let node=c.e;
   for(let depth=0;node&&depth<9;depth++,node=node.parentElement){
     const row=items.filter(i=>node.contains(i.p)&&Math.abs(i.y-y)<33);
     if(!row.some(i=>same(i.s)))continue;
     const l=row.filter(i=>i.x<x&&named(i.s)).sort((a,b)=>b.x-a.x)[0],r=row.filter(i=>i.x>x&&named(i.s)).sort((a,b)=>a.x-b.x)[0];
     if(!l||!r||same(l.s)===same(r.s))continue;
     const round=row.filter(i=>i.x<l.x).map(i=>i.s.match(/^[·.\s]*(\d{1,2})$/)).find(Boolean);
     const logos=imgs.map((img,index)=>({index,img,b:img.getBoundingClientRect()})).filter(i=>node.contains(i.img)&&i.b.width>=14&&i.b.height>=14&&Math.abs(i.b.y+i.b.height/2-y)<30).map(i=>({...i,x:i.b.x+i.b.width/2}));
     const h=logos.filter(i=>i.x>l.x&&i.x<x).sort((a,b)=>b.x-a.x)[0],a=logos.filter(i=>i.x<r.x&&i.x>x).sort((a,b)=>a.x-b.x)[0];
     const id=[date.s,l.s,r.s,round?.[1]||'',c.m[1],c.m[2]].join('|');
     if(!seen.has(id)){seen.add(id);rows.push({dateText:date.s,home:l.s,away:r.s,day:round?+round[1]:null,homeScore:+c.m[1],awayScore:+c.m[2],homeLogoIndex:h?.index??null,awayLogoIndex:a?.index??null});}
     break;
   }
 }
 return rows;
}
export function normalizePlResults(raw,team){
  return raw.flatMap(r=>{
    const home=r.home.toLowerCase()===team.toLowerCase(),away=r.away.toLowerCase()===team.toLowerCase();
    if(home===away||!Number.isInteger(r.homeScore)||!Number.isInteger(r.awayScore)||r.homeScore<0||r.awayScore<0)return [];
    const date=germanDate(r.dateText);
    return [{...r,date,time:'',source:'ProLeague',league:'ProLeague',opponent:home?r.away:r.home,venue:home?'Heim':'Auswärts',id:['ProLeague',date,r.day??'',r.home,r.away].join('|')}];
  });
}
