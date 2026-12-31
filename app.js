{
const ROWS=[
 {k:'9',n:'9er',f:1},{k:'10',n:'10er',f:2},{k:'B',n:'Bube',f:3},{k:'D',n:'Dame',f:4},{k:'K',n:'König',f:5},{k:'A',n:'Ass',f:6},
 {k:'S',n:'Straße',v:[20,25,30]},{k:'F',n:'Full',v:rng(33,46)},{k:'P',n:'Poker',v:rng(41,51)},{k:'G',n:'Grande',v:rng(51,61)}];
const KNOWN=['RA','GE','TH','EL','KA'];
// Farben wie in Jolly
const FIX={RA:'#e8a400',GE:'#d93a3a',TH:'#2f6fe0',EL:'#1f9d55'},ALT=['#8e5cd9','#d6589a','#14a3b8','#7a8b99','#c26b2b','#5b6ee1'];
const NORD=['RA','GE','TH','EL'];
const byName=(a,b)=>{const x=NORD.indexOf(a),y=NORD.indexOf(b);return (x<0?99:x)-(y<0?99:y)||a.localeCompare(b)};
function rng(a,b){const r=[];for(let i=a;i<=b;i++)r.push(i);return r}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const f1=x=>x.toLocaleString('de-AT',{minimumFractionDigits:1,maximumFractionDigits:1});
const fD=t=>new Date(t).toLocaleDateString('de-AT',{day:'2-digit',month:'2-digit',year:'2-digit'});

/* ---- Speicher: Google Apps Script ---- */
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const json=(k,d)=>{try{return JSON.parse(ls.get(k))||d}catch(e){return d}};
const API=String(window.WP_API||'');
const ss={get(){try{return sessionStorage.getItem('wp_akey')}catch(e){return null}},set(v){try{sessionStorage.setItem('wp_akey',v)}catch(e){}}};
ls.set('wp_akey','');
let key=ls.get('wp_key')||'',akey=ss.get()||'',rev=null,offline=false,writes=0,flushing=null;
let data={games:json('wp_cache',{})},queue=json('wp_queue',[]),view=ls.get('wp_view')||'spiel',cur=ls.get('wp_cur'),me=ls.get('wp_me')||null,adm=ls.get('wp_adm')==='1'&&!!akey,seen=null,sYear='all',sMode=null,sHide=new Set();
async function call(action,extra,admin){
 const res=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...extra,key,action,admin:admin??(akey||undefined)}),redirect:'follow',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
 const j=await res.json();
 if(!j||!j.ok){const e=new Error(j&&j.error||'fehler');e.code=j&&j.error;if(e.code==='auth')showLogin('Code falsch');throw e}
 return j}
function setOffline(x){if(offline!==x){offline=x;render()}}
// noch nicht gespeicherte Eingaben über den Serverstand legen
function applyOp(o){const g=data.games[o.id];if(!g)return;const k=o.p+'|'+o.r+'|'+o.c;if(o.v==null)delete g.cells[k];else g.cells[k]=o.v}
function setCell(o){writes++;queue=queue.filter(q=>!(q.id===o.id&&q.p===o.p&&q.r===o.r&&q.c===o.c));queue.push(o);ls.set('wp_queue',JSON.stringify(queue));applyOp(o);ls.set('wp_cache',JSON.stringify(data.games));render();flush()}
function flush(){return flushing||=(async()=>{
 while(queue.length){const o=queue[0];
  try{await call('set',o);setOffline(false)}
  catch(e){if(!['closed','input','missing','admin','daten'].includes(e.code)){setOffline(true);break}msg(e.code==='admin'?'Ändern nur mit Admin':'Nicht gespeichert: '+why(e));rev=null}
  writes++;queue=queue.filter(q=>q!==o);ls.set('wp_queue',JSON.stringify(queue))}
})().finally(()=>flushing=null)}
async function sync(){
 const n=writes,j=await call('all');
 if(n!==writes)return sync();
 const old=data.games,first=rev===null;
 data.games=Object.fromEntries(j.games.map(g=>[g.id,g]));queue.forEach(applyOp);
 rev=j.rev;seen=null;offline=false;ls.set('wp_cache',JSON.stringify(data.games));
 const ended=cur&&old[cur]?.status==='open'&&data.games[cur]?.status==='done'?cur:null;
 const fresh=openGames().find(g=>!old[g.id]);
 if(!first&&fresh)cur=fresh.id;
 if(!cur||data.games[cur]?.status!=='open')cur=openGames()[0]?.id||null;
 ls.set('wp_cur',cur||'');render();
 if(ended)showPodium(ended)}
let polling;
async function poll(){clearTimeout(polling);
 if(key&&!document.hidden){try{
  if(queue.length)await flush();
  if(!queue.length){const j=await call('rev');if(j.rev!==rev)await sync();else setOffline(false)}
 }catch(e){if(e.code!=='auth')setOffline(true)}}
 polling=setTimeout(poll,cur?4000:15000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
window.addEventListener('online',()=>poll());
// Aktion, die eine Verbindung braucht
async function act(action,extra){
 try{const j=await call(action,extra);writes++;await sync();return j}
 catch(e){if(e.code==='admin'){akey='';ss.set('');setMe('');render();msg('Admin-Code nötig')}else if(e.code!=='auth')msg(why(e))}}
// 10 Meldung des Servers statt immer "Keine Verbindung"
const why=e=>!e.code?'Keine Verbindung':({incomplete:'Noch nicht alle Felder voll',closed:'Spiel beendet',missing:'Spiel nicht gefunden',input:'Ungültige Eingabe',belegt:'Server belegt, nochmal versuchen',daten:'Spieldaten defekt'})[e.code]||'Fehler: '+e.code;

function colorOf(p){
 if(FIX[p])return FIX[p];
 if(!seen){seen=[];for(const g of Object.values(data.games).sort((a,b)=>a.created-b.created))for(const q of g.players)if(!FIX[q]&&!seen.includes(q))seen.push(q)}
 return ALT[Math.max(0,seen.indexOf(p))%ALT.length];
}
const openGames=()=>Object.values(data.games).filter(g=>g.status==='open').sort((a,b)=>b.created-a.created);
const doneGames=()=>Object.values(data.games).filter(g=>g.status==='done'&&!g.early).sort((a,b)=>(b.ended||b.created)-(a.ended||a.created));
const val=(g,p,r,c)=>g.cells[p+'|'+r+'|'+c];
const has=(g,p,r,c)=>val(g,p,r,c)!=null;
const MODES={frei:'Frei',spalte:'Spaltenweise',aufab:'Auf/Ab'};
const mode=g=>g.mode||'frei';
const colFull=(g,p,c)=>ROWS.every(r=>has(g,p,r.k,c)),started=(g,p,c)=>ROWS.some(r=>has(g,p,r.k,c));
// Auf/Ab: Spalte 1 von oben, Spalte 2 von unten
const seq=c=>c?[...ROWS].reverse():ROWS;
function locked(g,p,r,c){if(has(g,p,r,c))return false;const m=mode(g);
 if(m==='frei')return c>0&&!has(g,p,r,c-1);
 if(m==='aufab')return c<2&&seq(c).find(x=>!has(g,p,x.k,c)).k!==r;
 return c>0&&!colFull(g,p,c-1)}
// Auf/Ab: in fester Reihenfolge ist nur der letzte Eintrag änderbar
function fixed(g,p,r,c){if(mode(g)!=='aufab'||c>1||!has(g,p,r,c))return false;
 return seq(c).filter(x=>has(g,p,x.k,c)).at(-1).k!==r}
const colHead=(g,c)=>(c+1)+(mode(g)==='aufab'?['↓','↑',''][c]:'');
const canEdit=p=>adm||p===me;
const onC=p=>p==='RA'?'#1C1C1E':'#fff';
function setMe(v){adm=v==='*';me=adm?null:v||null;ls.set('wp_me',me||'');ls.set('wp_adm',adm?'1':'')}
function chooseAdmin(){if(akey){setMe('*');render();return}render();
 pk.innerHTML='<h3>Admin-Code</h3><form class="pick" id="af"><input id="ac" type="password" autocomplete="off" aria-label="Admin-Code"><button>OK</button></form><button class="btn gh" data-a="x">Abbrechen</button>';ov.classList.add('on');$('#ac').focus();
 $('#af').onsubmit=async e=>{e.preventDefault();const c=$('#ac').value;try{await call('admin',{},c);akey=c;ss.set(c);close();setMe('*');render()}catch(x){$('#ac').value='';msg(x.code==='admin'?'Code falsch':'Keine Verbindung')}}}
const clearable=(g,p,r,c)=>has(g,p,r,c)&&!fixed(g,p,r,c)&&!(c<2&&(mode(g)==='frei'?has(g,p,r,c+1):mode(g)==='spalte'&&started(g,p,c+1)));
function gaps(g){const s={};for(const p of g.players)s[p]=[0,1,2].map(c=>ROWS.reduce((a,r)=>a+(val(g,p,r.k,c)||0),0));
 // jede Spalte ist eine eigene, unabhängige Runde: Platz und Abstand zur besten Spaltensumme
 const mx=[0,1,2].map(c=>Math.max(...g.players.map(p=>s[p][c]))),o={};
 for(const p of g.players)o[p]={sum:s[p],gap:s[p].map((v,c)=>mx[c]-v),rk:s[p].map((v,c)=>1+g.players.filter(q=>s[q][c]>v).length),avg:(s[p][0]+s[p][1]+s[p][2])/3};
 return o}
// Rundensieger je Spalte (bei Gleichstand mehrere)
const winners=(g,G,c)=>Math.max(...g.players.map(p=>G[p].sum[c]))>0?g.players.filter(p=>!G[p].gap[c]):[];
// Platzfarbe: Erster grün, Letzter der Runde rot, dazwischen Verlauf
function rc(g,G,p,c){if(!winners(g,G,c).length)return '';const m=Math.max(...g.players.map(q=>G[q].rk[c]));
 return `class="f" style="--c:hsl(${m>1?Math.round(130*(m-G[p].rk[c])/(m-1)):130} 75% 38%)"`}
function resTile(g,G,p){const x=G[p];
 return `<div class="tile res"><div class="k" style="--pc:${colorOf(p)};--on:${onC(p)}"><span>${esc(p)}</span></div>
 <div class="cp">${[0,1,2].map(c=>`<span ${rc(g,G,p,c)}>${x.rk[c]}<i>.</i><small>${neg(x.gap[c])}</small></span>`).join('')}</div></div>`}
const neg=x=>x?'<em>−</em>'+x:'0';
const complete=g=>g.players.every(p=>ROWS.every(r=>[0,1,2].every(c=>has(g,p,r.k,c))));
const fmtD=t=>new Date(t).toLocaleDateString('de-AT',{day:'2-digit',month:'2-digit',year:'numeric'})+' '+new Date(t).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'});

function render(){
 const g=cur&&data.games[cur];
 $('#gameInfo').textContent=(g?MODES[mode(g)]+' · '+fmtD(g.created):'Kein Spiel offen')+(offline?' · offline'+(queue.length?' ('+queue.length+')':''):'');
 const sel=$('#meSel'),ps=g?g.players:[];
 if(g&&!ps.includes(me))me=null;
 if(g&&!me&&!adm&&ps.includes(ls.get('wp_me')))me=ls.get('wp_me');
 sel.innerHTML='<option value="">–</option>'+ps.map(p=>`<option${p===me?' selected':''}>${esc(p)}</option>`).join('')+`<option value="*"${adm?' selected':''}>Admin</option>`;
 sel.style.background=me?colorOf(me):'';sel.style.color=me?onC(me):'';
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===view));
 const m=$('#main');
 if(view==='verlauf')m.innerHTML=vHist();
 else if(view==='statistik')m.innerHTML=vStat();
 else if(!g)m.innerHTML=vLobby();
 else m.innerHTML=view==='spiel'?vMine(g):narrow.matches?vRound(g):vTable(g);
 fit();drawChart();
}
function fit(){
 const hd=document.querySelector('header');
 document.documentElement.style.setProperty('--hh',(getComputedStyle(hd).position==='sticky'?hd.offsetHeight:0)+'px');
 const s=document.querySelector('#main .sheet'),nh=document.querySelector('nav').offsetHeight+14;
 if(s){s.style.setProperty('--ch','50px');const rest=s.offsetHeight-10*50,top=s.getBoundingClientRect().top+window.scrollY;
  s.style.setProperty('--ch',Math.max(30,Math.min(56,Math.floor((window.innerHeight-top-rest-nh)/10)))+'px')}
 const t=document.querySelector('#main #tw.full');if(!t)return;const g=data.games[cur];if(!g)return;
 const n=g.players.length,top=t.getBoundingClientRect().top+window.scrollY,avail=Math.max(320,window.innerHeight-top-nh-10);
 const cw=(t.clientWidth-16)/(n*3+1.6+(n-1)*.45);
 const fs=Math.max(11,Math.min(cw*.5,avail/(14.6*1.9),30));
 t.style.setProperty('--fs',fs.toFixed(1)+'px');
 t.style.setProperty('--nh',t.querySelector('tr.nm').offsetHeight+2+'px')}
window.addEventListener('resize',fit);
// Handy: Tabelle je Runde, ab Tabletbreite alle drei
const narrow=window.matchMedia('(max-width:699px)');
narrow.addEventListener('change',()=>render());

function vLobby(){
 return `<div class="card pad"><h2>Kein Spiel offen</h2><button class="btn" data-a="new">Neues Spiel</button></div>`;
}

function standing(g){
 const G=gaps(g);return `<div class="stand mini">${g.players.map(p=>resTile(g,G,p)).join('')}</div>`;
}
function doneBar(g){return complete(g)?`<div class="card pad done"><b>Alle Felder voll</b><button class="btn" data-a="finish">Spiel abschließen</button></div>`:''}

function vMine(g){
 if(!me)return `<div class="card pad"><h2>Wer bist du?</h2>
  <div class="pick">${g.players.map(p=>`<button data-a="me" data-p="${esc(p)}" style="color:${colorOf(p)}">${esc(p)}</button>`).join('')}<button data-a="all">Admin</button></div></div>`+standing(g)+gameTools();
 const G=gaps(g)[me];let h='';
 for(const r of ROWS){
  if(r.k==='S')h+='<div class="sp"></div>';
  h+=`<div class="lab"><b>${esc(r.k)}</b></div>`;
  for(const c of [0,1,2])h+=cellBtn(g,me,r,c);
 }
 h+=`<div class="sp"></div><div class="lab"><b>Σ</b></div>${G.sum.map(v=>`<div class="tot">${v}</div>`).join('')}`;
 return doneBar(g)+`<div class="card"><div class="sheet" style="--pc:${colorOf(me)};--on:${onC(me)}"><div class="band"><b>${esc(me)}</b>${[0,1,2].map(c=>`<div class="h">${colHead(g,c)}</div>`).join('')}</div>${h}</div></div>`+standing(g)+gameTools();
}
function cellBtn(g,p,r,c,own=true,bg=''){
 const v=val(g,p,r.k,c),l=locked(g,p,r.k,c);
 const k=v==null?(l?'l':own?'e nx':'e'):(v===0?'z':'');
 return `<button class="cell ${k}" style="--pc:${colorOf(p)}${bg}" data-a="cell" data-p="${esc(p)}" data-r="${r.k}" data-c="${c}" ${l||!canEdit(p)?'aria-disabled="true"':''} aria-label="${esc(p)} ${r.n} Spalte ${c+1}${v===0?' gestrichen':v?' '+v:''}">${v==null?'':v}</button>`;
}
// Vergleich je Zeile über alle Spieler, gestrichene Felder zählen nicht
function heat(g,r,c,v){if(!v)return '';const vs=g.players.map(p=>val(g,p,r.k,c)).filter(x=>x),a=Math.min(...vs),b=Math.max(...vs);
 return `hsl(${vs.length>1&&b>a?Math.round(6+124*(v-a)/(b-a)):130} 70% 90%)`}
let rnd=null,rndGame=null;
function vRound(g){
 const P=g.players,G=gaps(g);
 if(rndGame!==g.id){rndGame=g.id;rnd=null}
 // ohne eigene Wahl: erste noch offene Runde
 const c=rnd??([0,1,2].find(i=>!P.every(p=>colFull(g,p,i)))??0);
 let h='<span></span>'+P.map(p=>`<div class="ph" style="--pc:${colorOf(p)};--on:${onC(p)}">${esc(p)}</div>`).join('');
 for(const r of ROWS){
  if(r.k==='S')h+='<div class="sp"></div>';
  h+=`<div class="lab"><b>${esc(r.k)}</b></div>`+P.map(p=>{const bg=heat(g,r,c,val(g,p,r.k,c));return cellBtn(g,p,r,c,p===me,bg?';background:'+bg:'')}).join('');
 }
 h+=`<div class="sp"></div><div class="lab"><b>Σ</b></div>${P.map(p=>`<div class="tot">${G[p].sum[c]}</div>`).join('')}`;
 h+=`<span></span>${P.map(p=>`<div class="rk"><span ${rc(g,G,p,c)}>${winners(g,G,c).length?G[p].rk[c]+'.':'–'}</span><small>${neg(G[p].gap[c])}</small></div>`).join('')}`;
 return doneBar(g)+`<div class="seg">${[0,1,2].map(i=>`<button data-a="rd" data-c="${i}" aria-pressed="${i===c}">Runde ${colHead(g,i)}</button>`).join('')}</div><div class="card"><div class="sheet rnd" style="--n:${P.length}">${h}</div></div>`;
}
function gameTools(){return `<div class="row"><button class="btn gh end" data-a="end">Spiel beenden</button><button class="btn gh" data-a="new">Neues Spiel</button></div>`}

function vTable(g,full=true){
 const G=gaps(g),P=g.players,n=P.length,gp=i=>i?'<td class="gp"></td>':'';
 let h='<colgroup><col class="cr">'+P.map((p,i)=>(i?'<col class="cg">':'')+'<col><col><col>').join('')+'</colgroup>';
 h+='<thead><tr class="nm"><th></th>'+P.map((p,i)=>(i?'<th></th>':'')+`<th colspan="3" style="background:${colorOf(p)};color:${onC(p)}">${esc(p)}${p===me?'<i></i>':''}</th>`).join('')+'</tr>';
 h+='<tr class="cn"><th></th>'+P.map((p,i)=>(i?'<th></th>':'')+[0,1,2].map(c=>`<th>${colHead(g,c)}</th>`).join('')).join('')+'</tr></thead><tbody>';
 const sp=`<tr class="sp"><td colspan="${n*4}"></td></tr>`;
 for(const r of ROWS){
  if(r.k==='S')h+=sp;
  h+=`<tr><td class="r">${esc(r.k)}</td>`;
  P.forEach((p,i)=>{h+=gp(i);for(const c of [0,1,2]){
   const v=val(g,p,r.k,c),l=locked(g,p,r.k,c),ro=!canEdit(p);
   const bg=v?'background:'+heat(g,r,c,v):'';
   const k=v===0?' z':l?' l':v==null?' o'+(p===me&&full?' nx':''):'';
   h+=`<td class="v${k}${ro?' ro':''}" style="${bg}"><button data-a="cell" data-p="${esc(p)}" data-r="${r.k}" data-c="${c}" ${l||ro?'aria-disabled="true"':''} aria-label="${esc(p)} ${r.n} Spalte ${c+1}">${v==null?'':v}</button></td>`}});
  h+='</tr>'}
 h+=sp+`<tr class="sum"><td class="r">Σ</td>${P.map((p,i)=>gp(i)+G[p].sum.map(v=>`<td>${v}</td>`).join('')).join('')}</tr>`;
 h+=`<tr class="res"><td><svg viewBox="0 0 24 20" fill="currentColor" role="img" aria-label="Platzierung"><rect x="8.5" y="4" width="7" height="16" rx="1"/><rect x="1" y="9" width="7" height="11" rx="1"/><rect x="16" y="13" width="7" height="7" rx="1"/><text x="12" y="11" text-anchor="middle" font-size="7" font-weight="800" fill="#fff">1</text></svg></td>${P.map((p,i)=>gp(i)+`<td colspan="3">${resTile(g,G,p)}</td>`).join('')}</tr></tbody>`;
 return (full?doneBar(g):'')+`<div class="card tw${full?' full':''}" id="tw"><table class="g">${h}</table></div>`;
}

function vHist(){
 const gs=doneGames();
 if(!gs.length)return `<div class="card pad"><h2>Noch keine Spiele</h2></div>`+trashBtn();
 return `<div class="hist">${gs.map(g=>{const G=gaps(g);
  return `<div class="card pad hg"><div class="row"><b>${fmtD(g.ended||g.created)}</b><span class="chip">${MODES[mode(g)]}</span></div>
  <div class="chips">${[0,1,2].map(c=>`<span class="chip">Runde ${c+1} ${winners(g,G,c).map(p=>`<b style="color:${colorOf(p)}">${esc(p)}</b>`).join(' ')||'–'}</span>`).join('')}</div>
  <div class="row"><button class="btn gh" data-a="open" data-id="${esc(g.id)}">Ansehen</button>${adm?`<button class="btn gh" data-a="hdel" data-id="${esc(g.id)}">Löschen</button>`:''}</div></div>`}).join('')}</div>`+trashBtn();
}
const trashBtn=()=>adm?'<div class="row" style="margin-top:12px"><button class="btn gh" data-a="trash">Papierkorb</button></div>':'';

/* ---- Statistik ---- */
let CH=null;
function vStat(){
 CH=null;
 const all=doneGames();
 if(!all.length)return `<div class="card pad"><h2>Noch keine Daten</h2><p class="note">Statistik zählt abgeschlossene Spiele.</p></div>`;
 const modes=Object.keys(MODES).filter(k=>all.some(g=>mode(g)===k));
 if(!modes.includes(sMode))sMode=mode(all[0]);
 const inMode=all.filter(g=>mode(g)===sMode);
 const yr=g=>new Date(g.ended||g.created).getFullYear(),years=[...new Set(inMode.map(yr))].sort((a,b)=>b-a);
 if(sYear!=='all'&&!years.includes(sYear))sYear='all';
 const gs=inMode.filter(g=>sYear==='all'||yr(g)===sYear).sort((a,b)=>(a.ended||a.created)-(b.ended||b.created));
 const players=[...new Set(gs.flatMap(g=>g.players))].sort(byName),vis=players.filter(p=>!sHide.has(p));
 const st={},ra={},rec={};
 for(const p of players){st[p]={n:0,w:0,pl:0,pts:0,hi:0};ra[p]={};for(const r of ROWS)ra[p][r.k]={s:0,n:0,z:0}}
 const up=(k,v,o,lt)=>{if(!rec[k]||(lt?v<rec[k].v:v>rec[k].v))rec[k]={v,...o}};
 for(const g of gs){const G=gaps(g),t=g.ended||g.created;
  for(const p of g.players){const s=st[p];
   for(const c of [0,1,2]){const v=G[p].sum[c];s.n++;s.pts+=v;s.hi=Math.max(s.hi,v);s.pl+=G[p].rk[c];if(!G[p].gap[c])s.w++;up('col',v,{p,t});up('low',v,{p,t},true)}
   for(const r of ROWS)for(const c of [0,1,2]){const v=val(g,p,r.k,c)||0,x=ra[p][r.k];x.s+=v;x.n++;if(!v)x.z++}}
  for(const c of [0,1,2]){const o=g.players.map(p=>[p,G[p].sum[c]]).sort((a,b)=>b[1]-a[1]);
   if(o.length>1){const m=o[0][1]-o[1][1];if(m>0){up('close',m,{p:o[0][0],q:o[1][0],t},true);up('wide',m,{p:o[0][0],q:o[1][0],t})}}}}
 CH={gs,vis,G:gs.map(g=>gaps(g))};
 const nm=p=>`<span class="nmc" style="color:${colorOf(p)}">${esc(p)}</span>`;
 const byW=[...vis].sort((a,b)=>st[b].w/st[b].n-st[a].w/st[a].n||st[b].w-st[a].w);
 let h=`<div class="flt">${modes.map(k=>`<button data-a="md" data-m="${k}" class="${sMode===k?'on':''}">${MODES[k]}</button>`).join('')}</div>
 <div class="flt"><button data-a="yr" data-y="all" class="${sYear==='all'?'on':''}">Gesamt</button>${years.map(y=>`<button data-a="yr" data-y="${y}" class="${sYear===y?'on':''}">${y}</button>`).join('')}</div>
 <div class="flt">${players.map(p=>`<button data-a="ph" data-p="${esc(p)}" class="${sHide.has(p)?'':'on'}" style="${sHide.has(p)?'':`background:${colorOf(p)}`}">${esc(p)}</button>`).join('')}</div>`;
 h+=`<h3>Rundensiege · ${gs.length} Spiele · ${gs.length*3} Runden</h3><div class="card pad sc"><table class="st"><thead><tr><th>Spieler</th><th>Runden</th><th>Siege</th><th>Quote</th><th>Ø Platz</th><th class="bw"></th></tr></thead><tbody>
 ${byW.map(p=>{const s=st[p],q=s.n?s.w/s.n:0;return `<tr><td>${nm(p)}</td><td>${s.n}</td><td>${s.w}</td><td>${Math.round(q*100)} %</td><td>${s.n?f1(s.pl/s.n):'–'}</td><td><div class="bar" style="margin:0"><i style="width:${Math.round(q*100)}%;background:${colorOf(p)}"></i></div></td></tr>`}).join('')}</tbody></table></div>`;
 const byP=[...vis].sort((a,b)=>st[b].pts/st[b].n-st[a].pts/st[a].n);
 h+=`<h3>Punkte je Runde</h3><div class="stand" style="margin-top:0">${byP.map(p=>{const s=st[p];return `<div class="tile"><div class="k">${nm(p)}<span>Ø</span></div><div class="p">${s.n?Math.round(s.pts/s.n):'–'}</div><div class="d"><span>Beste Runde</span><span>${s.hi}</span></div></div>`}).join('')}</div>
 <div class="card pad"><svg id="pc" role="img" aria-label="Ø Punkte je Runde pro Spiel"></svg></div>`;
 h+=`<h3>Zeilen · Ø je Feld</h3><div class="card pad sc"><table class="st"><thead><tr><th>Zeile</th>${vis.map(p=>`<th>${nm(p)}</th>`).join('')}</tr></thead><tbody>
 ${ROWS.map(r=>`<tr><td><b>${esc(r.k)}</b> <span class="mut">${esc(r.n)}</span></td>${vis.map(p=>{const x=ra[p][r.k];return `<td>${x.n?f1(x.s/x.n):'–'}<small>${x.n?Math.round(x.z/x.n*100):0} % gestr.</small></td>`}).join('')}</tr>`).join('')}
 <tr><td><b>Grande</b> <span class="mut">geschafft</span></td>${vis.map(p=>{const x=ra[p].G;return `<td><b>${x.n?Math.round((x.n-x.z)/x.n*100):0} %</b><small>${x.n-x.z} von ${x.n}</small></td>`}).join('')}</tr></tbody></table></div>`;
 const R=(l,k,sub)=>rec[k]?`<div class="tile rec"><div class="lbl">${l}</div><div class="p">${rec[k].v}</div><div class="who">${sub(rec[k])} · ${fD(rec[k].t)}</div></div>`:'';
 h+=`<h3>Rekorde</h3><div class="grid2">${R('Höchste Runde','col',r=>nm(r.p))}${R('Tiefste Runde','low',r=>nm(r.p))}${R('Knappster Rundensieg','close',r=>nm(r.p)+' vor '+nm(r.q))}${R('Deutlichster Rundensieg','wide',r=>nm(r.p)+' vor '+nm(r.q))}</div>`;
  return h;
}
const ro=new ResizeObserver(()=>drawChart());
function drawChart(){
 const s=document.getElementById('pc');ro.disconnect();if(!s||!CH)return;ro.observe(s);
 const W=s.clientWidth,H=230,L=38,Rr=10,T=10,B=24,{gs,vis,G}=CH,n=gs.length;
 const ys=gs.flatMap((g,i)=>vis.filter(p=>G[i][p]).map(p=>Math.round(G[i][p].avg)));if(!ys.length){s.innerHTML='';return}
 const y0=Math.floor(Math.min(...ys)/50)*50,y1=Math.max(y0+50,Math.ceil(Math.max(...ys)/50)*50);
 const X=i=>L+(W-L-Rr)*(n>1?i/(n-1):.5),Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
 let h='';for(let k=0;k<=3;k++){const v=Math.round(y0+(y1-y0)*k/3),y=Y(v);h+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="#E5E5EA"/><text x="${L-6}" y="${y+4}" text-anchor="end" font-size="11" fill="#8E8E93">${v}</text>`}
 h+=`<text x="${L}" y="${H-6}" font-size="11" fill="#8E8E93">${fD(gs[0].ended||gs[0].created)}</text>`;
 if(n>1)h+=`<text x="${W-Rr}" y="${H-6}" text-anchor="end" font-size="11" fill="#8E8E93">${fD(gs[n-1].ended||gs[n-1].created)}</text>`;
 for(const p of vis){const pts=gs.map((g,i)=>G[i][p]?[X(i),Y(Math.round(G[i][p].avg))]:null).filter(Boolean),c=colorOf(p);if(!pts.length)continue;
  const d=pts.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
  if(pts.length>1)h+=`<path d="${d}L${pts.at(-1)[0]} ${H-B}L${pts[0][0]} ${H-B}Z" fill="${c}" opacity=".07"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`;
  h+=pts.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="3.5" fill="#fff" stroke="${c}" stroke-width="2"/>`).join('')}
 s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.innerHTML=h;
}

/* ---- Dialoge ---- */
const ov=$('#ov'),pk=$('#pk');
function close(){ov.classList.remove('on')}
ov.addEventListener('click',e=>{if(e.target===ov)close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&e.target.id==='newName'){e.preventDefault();pk.querySelector('[data-a=add]').click();$('#newName').focus()}});

function openPicker(p,rk,c,more){
 const g=data.games[cur],r=ROWS.find(x=>x.k===rk),v=val(g,p,rk,c);
 if(locked(g,p,rk,c)||fixed(g,p,rk,c)||!canEdit(p))return;
 const opts=[{v:0,b:0,s:'streichen'},...(r.f?rng(1,15).map(n=>({v:n*r.f,b:n,s:n*r.f})):r.v.map(x=>({v:x,b:x,s:''})))];
 // 9 bis A: erst 0 bis 5, Rest unter "mehr"
 const all=more??v>5*r.f,cut=r.f&&!all;
 pk.innerHTML=`<h3>${esc(r.n)} · Spalte ${c+1}</h3><div class="note"><span class="nmc" style="color:${colorOf(p)}">${esc(p)}</span>${r.f?' · Anzahl':''}</div>
 <div class="vals">${opts.slice(0,cut?6:undefined).map(o=>`<button data-a="pv" data-v="${o.v}" class="${v===o.v?'cur':''}"><b>${o.b}</b>${o.s?`<span>${o.s}</span>`:''}</button>`).join('')}${r.f?`<button data-a="more" data-m="${cut?1:''}"><span>${cut?'mehr':'weniger'}</span></button>`:''}</div>
 <div class="row">${clearable(g,p,rk,c)?'<button class="btn gh" data-a="pv" data-v="">Leeren</button>':''}<button class="btn gh" data-a="x">Abbrechen</button></div>`;
 pk.dataset.p=p;pk.dataset.r=rk;pk.dataset.c=c;ov.classList.add('on');pk.querySelector('button')?.focus();
}
let sel=[],nm='frei',pend=null,last=null,timer;
const undoBox=$('#undo');
function hideUndo(){clearTimeout(timer);undoBox.hidden=true;last=null}
function msg(text){hideUndo();undoBox.firstChild.textContent=text;undoBox.lastChild.hidden=true;undoBox.hidden=false;timer=setTimeout(hideUndo,3000)}
function showUndo(u,text){hideUndo();last=u;undoBox.firstChild.textContent=text;undoBox.lastChild.hidden=false;undoBox.hidden=false;timer=setTimeout(hideUndo,5000)}
function showPodium(id){
 const g=data.games[id];if(!g)return;const G=gaps(g),nmc=p=>`<div style="color:${colorOf(p)}">${esc(p)}</div>`;
 const round=c=>{const at=n=>g.players.filter(p=>G[p].rk[c]===n),rest=g.players.filter(p=>G[p].rk[c]>3).sort((a,b)=>G[a].rk[c]-G[b].rk[c]);
  return `<h3>Runde ${c+1}</h3><div class="pod">${[[2,46],[1,66],[3,32]].map(([n,h])=>`<div>${at(n).map(p=>nmc(p)+`<div class="mut">${G[p].sum[c]}</div>`).join('')}<i style="height:${h}px">${n}</i></div>`).join('')}</div>
  <div class="chips">${rest.map(p=>`<span class="chip">${G[p].rk[c]}. <b style="color:${colorOf(p)}">${esc(p)}</b> ${G[p].sum[c]}</span>`).join('')}</div>`};
 pk.innerHTML=`<h2>Spiel beendet</h2>${[0,1,2].map(round).join('')}<button class="btn" data-a="x">Fertig</button>`;ov.classList.add('on');
}
async function finish(){const id=cur;hideUndo();await flush();if(queue.length){msg('Keine Verbindung');return}
 try{await call('finish',{id})}catch(e){msg(why(e));return}
 writes++;cur=null;view='verlauf';try{await sync()}catch(e){}showPodium(id)}
function openNew(){const last=doneGames()[0]||openGames()[0];sel=last?[...last.players]:[];nm=last?mode(last):'frei';drawNew();ov.classList.add('on')}
function drawNew(){
 const pool=[...new Set([...KNOWN,...sel])];
 pk.innerHTML=`<h3>Neues Spiel</h3><div class="pick">${Object.entries(MODES).map(([k,v])=>`<button data-a="nm" data-m="${k}" class="${nm===k?'on':''}">${v}</button>`).join('')}</div><p class="note">Spieler in Sitzreihenfolge (2–6)</p>
 <div class="pick">${pool.map(p=>`<button data-a="tg" data-p="${esc(p)}" style="${sel.includes(p)?`background:${colorOf(p)};color:#fff`:`color:${colorOf(p)}`}">${esc(p)}</button>`).join('')}
 <input id="newName" maxlength="4" placeholder="Kürzel"><button data-a="add">+</button></div>
 <div class="order">${sel.length?sel.map((p,i)=>(i+1)+'. '+esc(p)).join('   '):'–'}</div>
 <div class="row"><button class="btn" data-a="go" ${sel.length<2||sel.length>6?'disabled style="opacity:.4"':''}>Starten</button><button class="btn gh" data-a="x">Abbrechen</button></div>`;
}
function confirmBox(text,act){pk.innerHTML=`<h3>${esc(text)}</h3><div class="row" style="margin-top:16px"><button class="btn red" data-a="${act}">Ja</button><button class="btn gh" data-a="x">Nein</button></div>`;ov.classList.add('on')}
function showDone(id){
 const g=data.games[id];if(!g)return;const keep=cur,km=me;cur=id;me=null;
 const html=vTable(g,false);cur=keep;me=km;
 pk.innerHTML=`<h3>Spiel vom ${fmtD(g.ended||g.created)}</h3><div style="--fs:13px;margin:12px 0">${html}</div><button class="btn gh" data-a="x">Schließen</button>`;
 pk.querySelectorAll('[data-a=cell]').forEach(x=>{x.removeAttribute('data-a');x.style.cursor='default'});
 ov.classList.add('on');
}

document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a],nav button');if(!b)return;
 if(b.dataset.v&&!b.dataset.a){view=b.dataset.v;ls.set('wp_view',view);render();return}
 const a=b.dataset.a;
 if(a==='cell'){if(!me&&!adm){view='spiel';render();return}if(b.getAttribute('aria-disabled'))return;openPicker(b.dataset.p,b.dataset.r,+b.dataset.c)}
 else if(a==='pv'){const v=b.dataset.v===''?null:+b.dataset.v,p=pk.dataset.p,rk=pk.dataset.r,c=+pk.dataset.c,old=val(data.games[cur],p,rk,c)??null;
  close();setCell({id:cur,p,r:rk,c,v});if(v!==old)showUndo({id:cur,p,r:rk,c,old},p+' · '+rk+' · '+(v??'leer'))}
 else if(a==='more')openPicker(pk.dataset.p,pk.dataset.r,+pk.dataset.c,!!b.dataset.m);
 else if(a==='undo'){const u=last;hideUndo();if(u&&u.id===cur)setCell({id:u.id,p:u.p,r:u.r,c:u.c,v:u.old})}
 else if(a==='x')close();
 else if(a==='rd'){rnd=+b.dataset.c;render()}
 else if(a==='all'){view='tabelle';chooseAdmin()}
 else if(a==='me'){setMe(b.dataset.p);render()}
 else if(a==='new')openNew();
 else if(a==='tg'){const p=b.dataset.p;sel=sel.includes(p)?sel.filter(x=>x!==p):[...sel,p];drawNew()}
 else if(a==='add'){const v=$('#newName').value.trim().toUpperCase();if(/^[A-ZÄÖÜ0-9]{1,4}$/.test(v)&&!sel.includes(v)&&sel.length<6)sel.push(v);drawNew()}
 else if(a==='go'){if(sel.length<2)return;b.disabled=true;const j=await act('create',{players:sel,mode:nm});if(j){cur=j.id;ls.set('wp_cur',cur);close();view='spiel';render()}else b.disabled=false}
 else if(a==='finish')await finish();
 else if(a==='end'){const g=data.games[cur];if(g&&complete(g))await finish();else confirmBox('Spiel nicht fertig. Beenden löscht es. Trotzdem beenden?','del2')}
 else if(a==='del2'){close();await act('delete',{id:cur})}
 else if(a==='open')showDone(b.dataset.id);
 else if(a==='hdel'){if(!adm)return;pend=b.dataset.id;const g=data.games[pend];confirmBox('Spiel vom '+(g?fmtD(g.ended||g.created):'')+' löschen?','hdel2')}
 else if(a==='hdel2'){close();if(pend&&adm)await act('delete',{id:pend});pend=null}
 else if(a==='trash'){try{const j=await call('trash');pk.innerHTML=`<h3>Papierkorb</h3>${j.games.map(g=>`<div class="row" style="justify-content:space-between;margin:10px 0"><span><b>${fmtD(g.created)}</b> <span class="mut">${g.players.map(esc).join(' ')}</span></span><button class="btn gh" data-a="restore" data-id="${esc(g.id)}">Zurück</button></div>`).join('')||'<p class="note">Leer</p>'}<button class="btn gh" data-a="x">Schließen</button>`;ov.classList.add('on')}catch(e){msg('Keine Verbindung')}}
 else if(a==='restore'){close();await act('restore',{id:b.dataset.id})}
 else if(a==='nm'){nm=b.dataset.m;drawNew()}
 else if(a==='md'){sMode=b.dataset.m;sYear='all';render()}
 else if(a==='yr'){sYear=b.dataset.y==='all'?'all':+b.dataset.y;render()}
 else if(a==='ph'){const p=b.dataset.p;sHide.has(p)?sHide.delete(p):sHide.add(p);render()}
});
$('#meSel').addEventListener('change',e=>{if(e.target.value==='*')chooseAdmin();else{setMe(e.target.value);render()}});

/* ---- Zugang ---- */
const login=$('#login');
function showLogin(text){login.querySelector('p').textContent=text||'';login.hidden=false}
$('#loginf').addEventListener('submit',async e=>{e.preventDefault();key=$('#code').value.trim();
 try{await call('ping');ls.set('wp_key',key);login.hidden=true;$('#code').value='';poll()}
 catch(x){if(x.code!=='auth')showLogin('Keine Verbindung');key=''}});
render();
if(key)poll();else showLogin();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
}
