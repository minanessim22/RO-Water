/* Panorama Factory Station — Shift Log · app logic */
(function(){var d=document.documentElement,sw=Math.min(screen.width,screen.height),iw=window.innerWidth;if(sw<768){d.classList.add("phone");var k=iw/sw;if(k>1.25)d.style.fontSize=(16*k)+"px"}})();
if(window.top!==window.self){document.documentElement.style.display="none";try{window.top.location=window.self.location}catch(e){}}
window.addEventListener("error",function(e){var b=document.getElementById("boot");if(b){b.hidden=false;b.className="card msg err";b.textContent="Page error: "+e.message}});
const TZ="Africa/Cairo";
const CFG={URL:"https://vzammutcdmznmbmpguxt.supabase.co",KEY:"sb_publishable_8Hyhyge9UVkPByP6tD_Xcg_UL7DPVTZ"};
let session=null;
async function api(method,path,body,retry=true,prefer){
 const h={apikey:CFG.KEY,"Content-Type":"application/json"};
 if(session)h.Authorization="Bearer "+session.access;else if(CFG.KEY.indexOf("eyJ")===0)h.Authorization="Bearer "+CFG.KEY;
 if(method!=="GET")h.Prefer=prefer||"return=minimal";
 let r;
 try{r=await fetch(CFG.URL+"/rest/v1/"+path,{method,headers:h,body:body?JSON.stringify(body):undefined})}
 catch(e){const er=new Error("network");er.net=true;throw er}
 if(r.status===401&&session&&retry&&await refresh()===true)return api(method,path,body,false,prefer);
 if(!r.ok){const er=new Error(await r.text());er.status=r.status;throw er}
 return method==="GET"?r.json():null;
}
function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();return"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&3|8)).toString(16)})}
function setSession(j){session={access:j.access_token,refresh:j.refresh_token};try{localStorage.setItem("plantlog_sess",JSON.stringify(session))}catch(e){}}
function clearSession(){session=null;try{localStorage.removeItem("plantlog_sess")}catch(e){}}
async function authCall(type,body){
 return fetch(CFG.URL+"/auth/v1/token?grant_type="+type,{method:"POST",headers:{apikey:CFG.KEY,"Content-Type":"application/json"},body:JSON.stringify(body)});
}
async function refresh(){
 if(!session)return false;
 try{const r=await authCall("refresh_token",{refresh_token:session.refresh});if(!r.ok){clearSession();return false}setSession(await r.json());return true}catch(e){return null}
}
function qLoad(){try{queue=JSON.parse(localStorage.getItem("plantlog_queue")||"[]")}catch(e){queue=[]}}
function qSave(){try{localStorage.setItem("plantlog_queue",JSON.stringify(queue))}catch(e){}}
function merge(){
 const ids=new Set(queue.map(q=>q.id));
 items=serverRows.filter(r=>!ids.has(r.id)).concat(queue.map(q=>({id:q.id,ts:q.ts,type:q.type,f:q.f,msg:q.msg,pending:true})));
}
function qAdd(entry){queue.push({id:entry.id,ts:entry.ts,type:entry.type,f:entry.f,msg:entry.msg});qSave();merge();setConn(false,connText(false))}
function writeCache(){
 const data={role:role,rows:serverRows,limits:limits,ts:hasTs};
 const save=()=>{try{localStorage.setItem("plantlog_cache",JSON.stringify(data))}catch(e){}};
 if(window.requestIdleCallback)requestIdleCallback(save);else setTimeout(save,0);
}
function readCache(){try{return JSON.parse(localStorage.getItem("plantlog_cache")||"null")}catch(e){return null}}
function rowsEqual(a,b){
 if(!a||!b||a.length!==b.length)return false;
 for(let i=a.length-1;i>=0;i--){if(a[i].id!==b[i].id||a[i].ts!==b[i].ts||a[i].msg!==b[i].msg)return false}
 return true;
}
let drawPending=false;
function scheduleDraw(){
 if(drawPending)return;
 drawPending=true;
 requestAnimationFrame(()=>{drawPending=false;draw()});
}
async function syncQueue(){
 if(!queue.length||!session||syncing)return;
 syncing=true;
 try{
  for(const q of queue.slice()){
   try{await api("POST","log",{id:q.id,ts:q.ts,type:q.type,f:q.f,msg:q.msg});queue=queue.filter(x=>x.id!==q.id);qSave()}
   catch(e){if(e.net)break;if(e.status===409){queue=queue.filter(x=>x.id!==q.id);qSave()}}
  }
 }finally{syncing=false}
}
function connText(online){
 const n=queue.length;
 if(online)return n?"Live \u2014 "+n+" not synced yet":"Live";
 return "Offline \u2014 showing saved data"+(n?", "+n+" waiting to sync":"");
}
async function load(){
 try{
  await syncQueue();
  if(isMe())await tsSync();
  const res=await Promise.all([api("GET","log?select=*&order=ts.asc"),api("GET","app_settings?select=value&key=eq.limits").catch(()=>null)]);
  const newRows=res[0]||[];
  const newLimits=(res[1]&&res[1][0]&&res[1][0].value)||{};
  const changed=!rowsEqual(serverRows,newRows)||JSON.stringify(limits)!==JSON.stringify(newLimits);
  if(changed||!serverRows.length){
   serverRows=newRows;limits=newLimits;merge();writeCache();scheduleDraw();
  }
  setConn(true,connText(true));
 }catch(e){
  merge();setConn(false,e.net?connText(false):"Connection problem");
  if(!session){stopPoll();show("login")}
  scheduleDraw();
 }
}
function lim(type,v){const L=limits[type];if(!L||typeof v!=="number")return null;if(L.min!=null&&v<L.min)return{k:"low",b:L.min};if(L.max!=null&&v>L.max)return{k:"high",b:L.max};return null}
const TYPES={
 ts:{label:"Transfer Start",f:[["vol","Volume (L)","number"]]},
 te:{label:"Transfer End",f:[]},
 rs:{label:"RO Start",f:[["h","HTDS (ppm)","number"],["l","LTDS (ppm)","number"],["ht","HTDS water temp (°C) — optional","number"],["lt","LTDS water temp (°C) — optional","number"]]},
 rp:{label:"RO Stop",f:[["why","Reason (optional)","text"],["fu","Feed used (L) \u2014 optional","number"],["rp","RO produced (L) \u2014 optional (default 25% of Feed used)","number"]]},
 pt:{label:"Prep Tank TDS",f:[["v","TDS (ppm)","number"],["fd","Added from Feed (L) \u2014 optional","number"],["ro","Added from RO (L) \u2014 optional","number"]]},
 ft:{label:"Feed Tank TDS",f:[["v","TDS (ppm)","number"]]},
 rt:{label:"RO Tank TDS",f:[["v","TDS (ppm)","number"]]},
 ls:{label:"Line Sample TDS",f:[["v","TDS (ppm)","number"],["sn","Sample point / note (optional)","text"]]},
 tl:{label:"Tank Level",f:[["l","Level (L)","number"]]},
 nt:{label:"Note",f:[["txt","Note","text"]]}
};
let cur="ts", items=[], db=null, canWrite=false, offline=false, editing=null, pend=null, selDay=undefined, serverRows=[], queue=[], limits={}, syncing=false, outConfirm=false, whenTouched=false, viewToday=true, tsRows=[], tsMonth="", tsQ={};

const dtfParts=new Intl.DateTimeFormat("en-US",{timeZone:TZ,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});
const dtfTime=new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"2-digit",minute:"2-digit"});
const dtfDay=new Intl.DateTimeFormat("en-US",{timeZone:TZ,weekday:"long",month:"short",day:"numeric",year:"numeric"});
const dtfInput=new Intl.DateTimeFormat("en-US",{timeZone:TZ,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
const _tOfC=new Map(),_dayOfC=new Map(),_isoC=new Map();
function parts(ts,opt){const o={};(opt?new Intl.DateTimeFormat("en-US",{timeZone:TZ,hourCycle:"h23",...opt}):dtfParts).formatToParts(new Date(ts)).forEach(p=>o[p.type]=p.value);return o}
function tOf(ts){let v=_tOfC.get(ts);if(!v){v=dtfTime.format(new Date(ts));if(_tOfC.size<800)_tOfC.set(ts,v)}return v}
function dayOf(ts){let v=_dayOfC.get(ts);if(!v){v=dtfDay.format(new Date(ts));if(_dayOfC.size<800)_dayOfC.set(ts,v)}return v}
function inputVal(ts){const p={};dtfInput.formatToParts(new Date(ts)).forEach(x=>p[x.type]=x.value);return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`}
function dateISO(ts){let v=_isoC.get(ts);if(!v){v=inputVal(ts).slice(0,10);if(_isoC.size<800)_isoC.set(ts,v)}return v}
function fromInput(s){const g=Date.parse(s+":00Z");const p={};dtfParts.formatToParts(new Date(g)).forEach(x=>p[x.type]=x.value);const loc=Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);const off=loc-g;return g-off}
const fmt=n=>Number(n).toLocaleString("en-US");

function lastBefore(type,ts){let r=null;for(const e of items){if(e.type===type&&e.ts<ts&&(!r||e.ts>r.ts))r=e}return r}
function build(type,f,ts){
 if(type==="ts")return `Transfer Started: Prep Tank ➔ FPT (Volume: ${fmt(f.vol)} L${f.tds!=null?`, ${f.tds} ppm TDS`:""}).`;
 if(type==="te"){const s=lastBefore("ts",ts);const d=s?Math.round((ts-s.ts)/60000):null;return `Transfer Completed: Prep Tank ➔ FPT stopped${d!=null?` (${d} min duration)`:""}.`}
 if(type==="rs"){const t=v=>v!=null?" ("+v+" °C)":"";return `RO System Started: HTDS at ${f.h} ppm${t(f.ht)}, LTDS at ${f.l} ppm${t(f.lt)}.`}
 if(type==="rp"){const s=lastBefore("rs",ts);const d=s?Math.round((ts-s.ts)/60000):null;return `RO System Stopped${f.why?`: ${f.why}`:""}${d!=null?` (${d} min runtime)`:""}${roText(f)}.`}
 if(type==="pt")return `Preparation Tank measured at ${f.v} ppm TDS${blendText(f)}.`;
 if(type==="ft")return `Feed Tank measured at ${f.v} ppm TDS.`;
 if(type==="rt")return `RO Tank measured at ${f.v} ppm TDS.`;
 if(type==="ls")return `Line sample measured at ${f.v} ppm TDS${f.sn?` (${f.sn})`:""}.`;
 if(type==="tl")return `${TNAME[f.t]||"Tank"} level set to ${fmt(f.l)} L.`;
 return f.txt
}

const ICO={
 drop:'<svg viewBox="0 0 24 24"><path d="M12 3l6 6.3a8 8 0 1 1-12 0z"/></svg>',
 flow:'<svg viewBox="0 0 24 24"><path d="M4 8h13m0 0l-4-4m4 4l-4 4M20 16H7m0 0l4-4m-4 4l4 4"/></svg>',
 tank:'<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v13c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-13"/></svg>',
 clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
 play:'<svg viewBox="0 0 24 24"><path d="M8 5.5l10 6.5-10 6.5z"/></svg>',
 stop:'<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>',
 note:'<svg viewBox="0 0 24 24"><path d="M5 19l1-4 9.5-9.5 3 3L9 18z"/></svg>'
};
const GROUPS=[["Transfer",["ts","te"]],["RO system",["rs","rp"]],["Measurements",["pt","ft","rt","ls"]],["Other",["nt"]]];
const KIND={ts:"start",rs:"start",te:"stop",rp:"stop",pt:"meas",ft:"meas",rt:"meas",ls:"meas",tl:"meas",nt:"note"};
const KICO={start:"play",stop:"stop",meas:"drop",note:"note"};
function drawForm(){
 document.getElementById("chips").innerHTML=GROUPS.map(([g,ks])=>{const arr=ks.filter(k=>!editing||k===cur);if(!arr.length)return "";return `<div class="cgrp"><span class="cgl">${g}</span><div class="cgb">${arr.map(k=>`<button type="button" class="chip ${KIND[k]}${k===cur?" sel":""}" data-k="${k}">${TYPES[k].label}</button>`).join("")}</div></div>`}).join("");
 document.getElementById("fields").innerHTML=TYPES[cur].f.map(([id,lb,ty])=>`<div class="fld"><label>${lb}</label><input id="f_${id}" type="${ty}" value="${editing&&editing.f&&editing.f[id]!=null?esc(editing.f[id]):""}" ${ty==="number"?'inputmode="decimal" step="any"':""}></div>`).join("");
 document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{cur=b.dataset.k;drawForm()});
}

function drawStatus(){
 const last=t=>items.filter(e=>t.includes(e.type)).sort((a,b)=>b.ts-a.ts)[0];
 const ro=last(["rs","rp"]),tr=last(["ts","te"]),pt=last(["pt"]),ft=last(["ft"]),rt=last(["rt"]),any=items.slice().sort((a,b)=>b.ts-a.ts)[0];
 const roOn=ro&&ro.type==="rs",trOn=tr&&tr.type==="ts";
 const lc=(t,e)=>{const L=limits[t];if(!e||!L||(L.min==null&&L.max==null))return "";return lim(t,e.f.v)?"bad":"on"};
 const ls=(t,e)=>{const r=e?lim(t,e.f.v):null;return r?(r.k==="high"?" · above max":" · below min"):""};
 const card=(h,v,cls,s,ic)=>`<div class="st ${cls}"><div class="st-h"><i class="ico">${ICO[ic]}</i><b>${h}</b><i class="sdot ${cls}"></i></div><span class="${cls}">${esc(v)}</span><small>${esc(s)}</small></div>`;
 document.getElementById("status").innerHTML=
  card("RO system",ro?(roOn?"Running":"Stopped"):"—",roOn?"on":"offc",ro?`since ${tOf(ro.ts)}${roOn&&ro.f.l!=null?` · LTDS ${ro.f.l}`:""}`:"no data","drop")+
  card("Transfer",tr?(trOn?"In progress":"Idle"):"—",trOn?"on":"offc",tr?`since ${tOf(tr.ts)}${trOn&&tr.f.vol?` · ${fmt(tr.f.vol)} L`:""}`:"no data","flow")+
  card("Prep tank",pt?`${pt.f.v} ppm`:"—",lc("pt",pt),pt?`measured ${tOf(pt.ts)}${ls("pt",pt)}`:"no data","tank")+
  card("Feed tank",ft?`${ft.f.v} ppm`:"—",lc("ft",ft),ft?`measured ${tOf(ft.ts)}${ls("ft",ft)}`:"no data","tank")+
  card("RO tank",rt?`${rt.f.v} ppm`:"—",lc("rt",rt),rt?`measured ${tOf(rt.ts)}${ls("rt",rt)}`:"no data","tank")+
  card("Last update",any?tOf(any.ts):"—","",any?dayOf(any.ts):"no data","clock");
}

function limFlag(e){
 if(!["pt","ft","rt","ls"].includes(e.type)||!e.f)return null;
 const r=lim(e.type,e.f.v);return r?(r.k==="high"?"above max "+r.b:"below min "+r.b):null;
}
function who(s){return String(s).split("@")[0]}
function rowHtml(e){
 const fl=limFlag(e),meta=[],k=KIND[e.type]||"note";
 if(e.pending)meta.push("\u23f3 Waiting to sync");
 else{if(e.created_by)meta.push("by "+who(e.created_by));if(e.edited_by)meta.push("edited by "+who(e.edited_by))}
 const btns=canWrite?`<button class="x" data-edit="${esc(e.id)}" title="Edit">\u270e</button><button class="x" data-del="${esc(e.id)}" title="Delete">\u2715</button>`:"";
 return `<div class="ev k-${k}${e.pending?" pending":""}${fl?" out":""}"><i class="eico">${ICO[KICO[k]]}</i><div class="ebody"><time>${tOf(e.ts)}</time><p>${esc(e.msg)}${fl?` <span class="flag">\u26a0 ${esc(fl)}</span>`:""}</p>${meta.length?`<small class="meta">${esc(meta.join(" \u00b7 "))}</small>`:""}</div>${btns}</div>`;
}
const revealObserver=('IntersectionObserver' in window)?new IntersectionObserver((entries,obs)=>{
 entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('is-revealed');obs.unobserve(entry.target)}
 });
},{threshold:0.08,rootMargin:'0px 0px -20px 0px'}):null;

function applyScrollReveal(root){
 const base=root||document;
 const targets=base.querySelectorAll('.reveal-on-scroll:not(.is-revealed)');
 if(!revealObserver){targets.forEach(el=>el.classList.add('is-revealed'));return}
 targets.forEach(el=>revealObserver.observe(el));
}

function drawLog(){
 const el=document.getElementById("log");
 const vis=items.filter(e=>selDay==="all"||dateISO(e.ts)===selDay);
 if(!vis.length){el.innerHTML='<div class="empty">'+(selDay===dateISO(Date.now())?'No entries today yet':'No entries on this day')+'</div>';return}
 const days={};vis.slice().sort((a,b)=>a.ts-b.ts).forEach(e=>{(days[dayOf(e.ts)]=days[dayOf(e.ts)]||[]).push(e)});
 el.innerHTML=Object.keys(days).reverse().map(d=>`<div class="day"><h2>${d}<span class="cnt">${days[d].length}</span></h2><button class="sec" data-copy="${d}">Copy for WhatsApp</button></div><div class="card reveal-on-scroll">${days[d].map(rowHtml).join("")}</div>`).join("");
 el.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>copyDay(b.dataset.copy,b));
 el.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>del(b.dataset.del,b));
 el.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>startEdit(b.dataset.edit));
 applyScrollReveal(el);
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function draw(){drawStatus();drawDays();drawLog();if($("chart"))drawChart();drawTanks();if(!$("sampView").hidden)drawSamples();applyScrollReveal()}

async function copyDay(d,btn){
 const list=items.filter(e=>dayOf(e.ts)===d).sort((a,b)=>a.ts-b.ts);
 const text=d+"\n\n"+list.map(e=>`${tOf(e.ts)} — ${e.msg}`).join("\n\n");
 let ok=false;
 try{await navigator.clipboard.writeText(text);ok=true}catch(e){
  try{const t=document.createElement("textarea");t.value=text;document.body.appendChild(t);t.select();ok=document.execCommand("copy");t.remove()}catch(e2){}
 }
 btn.textContent=ok?"Copied ✓":"Copy failed";setTimeout(()=>btn.textContent="Copy for WhatsApp",1800);
}

async function del(id,btn){
 if(pend!==id){pend=id;btn.textContent="Delete?";btn.style.color="var(--warn)";setTimeout(()=>{if(pend===id){pend=null;btn.textContent="\u2715";btn.style.color=""}},3000);return}
 pend=null;
 const e=items.find(x=>x.id===id);
 if(e&&e.pending){queue=queue.filter(x=>x.id!==id);qSave();merge();draw();return}
 try{await api("DELETE","log?id=eq."+encodeURIComponent(id));await load()}
 catch(er){document.getElementById("formErr").textContent=er.net?"No connection. Deleting needs internet.":"Could not delete."}
}

document.getElementById("add").onclick=async()=>{
 const err=document.getElementById("formErr");err.textContent="";
 const f={};
 for(const [id,lb,ty] of TYPES[cur].f){
  const v=document.getElementById("f_"+id).value.trim();
  const optional=["why","ht","lt","sn","fd","ro","fu","rp"].includes(id);
  if(!v&&!optional){err.textContent=`Enter: ${lb}`;return}
  if(v)f[id]=ty==="number"?Number(v):v;
 }
 if(cur==="ts"&&!(f.vol>0&&f.vol<=TCAP)){err.textContent="Volume must be between 1 and 5,000 L";return}
 if(cur==="pt"){
  const bad=x=>x!==undefined&&!(x>=0&&x<=TCAP);
  if(bad(f.fd)||bad(f.ro)){err.textContent="Added water must be between 0 and 5,000 L";return}
  if((f.fd||0)+(f.ro||0)>TCAPS.pt){err.textContent="Feed + RO cannot exceed 5,000 L (Prep tank capacity)";return}
 }
 if(cur==="rp"){
  const bad=x=>x!==undefined&&!(x>=0&&x<=TCAP);
  if(bad(f.fu)||bad(f.rp)){err.textContent="Feed used / RO produced must be between 0 and 5,000 L";return}
 }
 if(cur==="tl"){const cap=TCAPS[editing&&editing.f?editing.f.t:""]||TCAP;if(!(f.l>=0&&f.l<=cap)){err.textContent="Level must be between 0 and "+fmt(cap)+" L";return}}
 if(!editing&&!whenTouched)syncWhen(true);
 const wv=document.getElementById("when").value;
 if(!wv){err.textContent="Pick a time";return}
 const ts=fromInput(wv);
 if(editing&&editing.f){const ids=TYPES[cur].f.map(x=>x[0]);Object.keys(editing.f).forEach(k=>{if(k!=="tds"&&!ids.includes(k)&&f[k]===undefined)f[k]=editing.f[k]})}
 if(["ts","pt","rp"].includes(cur)&&f.at===undefined)f.at=Date.now();
 if(cur==="ts"){const t=prepTdsAt(ts);if(t!=null)f.tds=t;else if(editing&&editing.f&&editing.f.tds!=null)f.tds=editing.f.tds}
 const entry={id:uuid(),ts,type:cur,f,msg:build(cur,f,ts)};
 if(!editing&&(KIND[cur]==="start"||KIND[cur]==="stop")&&!(await confirmEntry(entry,cur==="ts"?transferNote(f.vol):cur==="rp"?roNote(f):"")))return;
 if(!editing&&cur==="pt"&&(f.fd>0||f.ro>0)){const w=blendWarn(f);if(w&&!(await confirmEntry(entry,w)))return}
 goDay(dateISO(ts));
 try{
  if(editing){
   const ed=editing;
   if(ed.pending){const q=queue.find(x=>x.id===ed.id);if(q){q.ts=ts;q.type=cur;q.f=f;q.msg=entry.msg;qSave()}merge()}
   else{
    await api("PATCH","log?id=eq."+encodeURIComponent(ed.id),{ts,type:cur,f,msg:entry.msg});
    serverRows=serverRows.map(e=>e.id===ed.id?{...e,ts,type:cur,f,msg:entry.msg}:e);merge();
   }
   await recalc();
   if(!ed.pending)await load();
   endEdit();draw();
  }else{
   try{await api("POST","log",entry);await load()}
   catch(e){if(e.net){qAdd(entry);draw()}else throw e}
   drawForm();whenTouched=false;syncWhen(true);
  }
 }catch(e){err.textContent=e.net?"No connection. Editing needs internet.":"Could not save."}
};

async function recalc(){
 for(const e of items){
  if(e.type!=="te"&&e.type!=="rp")continue;
  const m=build(e.type,e.f||{},e.ts);
  if(m===e.msg)continue;
  e.msg=m;
  if(e.pending){const q=queue.find(x=>x.id===e.id);if(q){q.msg=m;qSave()}}
  else{try{await api("PATCH","log?id=eq."+encodeURIComponent(e.id),{msg:m})}catch(er){if(er.net)break}}
 }
}
function startEdit(id){
 const e=items.find(x=>x.id===id);if(!e)return;
 editing=e;cur=e.type;drawForm();
 document.getElementById("when").value=inputVal(e.ts);
 document.getElementById("add").textContent="Save changes";
 document.getElementById("cancel").hidden=false;
 document.getElementById("formErr").textContent="";
 scrollTo({top:0,behavior:"smooth"});
}
function endEdit(){
 editing=null;document.getElementById("add").textContent="Add entry";
 document.getElementById("cancel").hidden=true;drawForm();
 whenTouched=false;syncWhen(true);
}
document.getElementById("cancel").onclick=endEdit;
function dayKeys(){return [...new Set(items.map(e=>dateISO(e.ts)))].sort().reverse()}
function goDay(d){viewToday=(d===dateISO(Date.now()));selDay=d;draw()}
function drawDays(){
 const today=dateISO(Date.now());
 if(viewToday)selDay=today;
 else if(selDay!=="all"&&!dayKeys().includes(selDay)){viewToday=true;selDay=today}
 let txt;
 if(selDay==="all")txt="All days ("+items.length+")";
 else{const n=items.filter(e=>dateISO(e.ts)===selDay).length;const d=items.find(e=>dateISO(e.ts)===selDay);txt=(selDay===today?"Today":(d?dayOf(d.ts):selDay))+" ("+n+")"}
 $("histLabel").textContent=txt;
}
const $=id=>document.getElementById(id);
function openModal(m){
 if(!m)return;
 if(typeof m.showModal==="function"){try{m.showModal()}catch(e){m.hidden=false}}
 else{m.hidden=false}
}
function closeModal(m){
 if(!m)return;
 if(typeof m.close==="function"&&m.open){try{m.close()}catch(e){m.hidden=true}}
 else{m.hidden=true}
}
function openHist(){
 const today=dateISO(Date.now()),cnt={},lab={};
 items.forEach(e=>{const k=dateISO(e.ts);cnt[k]=(cnt[k]||0)+1;lab[k]=dayOf(e.ts)});
 const row=(d,l,n)=>'<button class="histrow'+(selDay===d?" active":"")+'" data-day="'+d+'"><span>'+esc(l)+'</span><span class="n">'+n+'</span></button>';
 let h=row(today,"Today",cnt[today]||0)+row("all","All days",items.length);
 h+=dayKeys().filter(k=>k!==today).map(k=>row(k,lab[k],cnt[k])).join("");
 $("histList").innerHTML=h;
 $("histList").querySelectorAll(".histrow").forEach(b=>{b.onclick=()=>{goDay(b.dataset.day);closeHist()}});
 openModal($("histModal"));
}
function closeHist(){closeModal($("histModal"))}
document.getElementById("histBtn").onclick=openHist;
document.getElementById("histClose").onclick=closeHist;
document.getElementById("histModal").onclick=e=>{if(e.target===document.getElementById("histModal"))closeHist()};
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeHist()});
function num(v){v=String(v==null?"":v).replace(/[\u0660-\u0669]/g,d=>"\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d)).replace(/[\u066b,]/g,".").trim();const n=parseFloat(v);return isFinite(n)?n:NaN}
const f2=n=>(Math.round(n*100)/100).toLocaleString("en-US",{maximumFractionDigits:2});
function calc(){
 const fd=num($("cFeed").value),ro=num($("cRo").value),t=num($("cTar").value),V=Math.round(num($("cVol").value));
 $("cRatio").textContent="\u2014";$("cLiters").textContent="\u2014";
 $("cRatioSub").textContent="";$("cLitersSub").textContent="";$("cRatioSub").className="msg";
 if(isNaN(fd)||isNaN(ro)||isNaN(t))return;
 if(fd<=ro){$("cRatioSub").textContent="Feed TDS must be higher than RO TDS";$("cRatioSub").className="msg err";return}
 if(t<ro||t>fd){$("cRatioSub").textContent="Target must be between "+f2(ro)+" and "+f2(fd)+" ppm";$("cRatioSub").className="msg err";return}
 const x=(t-ro)/(fd-ro);
 $("cRatio").textContent=x===0?"RO only":x===1?"Feed only":f2((1-x)/x)+" : 1";
 $("cRatioSub").textContent="RO "+f2((1-x)*100)+"%  \u2014  Feed "+f2(x*100)+"%";
 if(isNaN(V)||V<=0)return;
 const fl=Math.round(V*x),rl=V-fl;
 $("cLiters").textContent=fmt(rl)+" L RO + "+fmt(fl)+" L Feed";
 $("cLitersSub").textContent="Expected mix \u2248 "+f2((rl*ro+fl*fd)/V)+" ppm TDS";
}
function lastVal(t){const e=items.filter(x=>x.type===t).sort((a,b)=>b.ts-a.ts)[0];return e&&e.f&&e.f.v!=null?e.f.v:null}
function setView(v){
 if(v==="calc"&&!canWrite)v="main";
 if(v==="time"&&!isMe())v="main";
 $("mainView").hidden=v!=="main";$("calcView").hidden=v!=="calc";$("timeView").hidden=v!=="time";$("sampView").hidden=v!=="samp";
 [["calcBtn","calc"],["tsBtn","time"],["sampBtn","samp"],["menuCalcBtn","calc"],["menuTsBtn","time"],["menuSampBtn","samp"],["menuHomeBtn","main"]].forEach(([id,tgt])=>{
  const el=$(id);if(el)el.setAttribute("aria-current",v===tgt?"page":"false");
 });
 if(v==="samp"){sampMonth=curMonth();$("sampForm").hidden=!canWrite;sampTouched=false;syncSamp(true);drawSamples();scrollTo(0,0)}
 if(v==="time"){(async()=>{tsMonth=curMonth();await tsLoad();tsFill(dateISO(Date.now()));scrollTo(0,0)})()}
 if(v==="calc"){
  const fv=lastVal("ft"),rv=lastVal("rt");let used=false;
  if(!$("cFeed").value&&fv!=null){$("cFeed").value=fv;used=true}
  if(!$("cRo").value&&rv!=null){$("cRo").value=rv;used=true}
  $("cHint").textContent=used?"Feed and RO TDS were filled from the latest log entries. You can change them.":"";
  calc();scrollTo(0,0);
 }
 applyScrollReveal();
}
if($("calcBtn"))$("calcBtn").onclick=()=>setView("calc");
$("calcBack").onclick=()=>setView("main");
function xlSync(){
 const boxes=[...document.querySelectorAll(".xlDay")];
 $("xlAll").checked=boxes.length>0&&boxes.every(b=>b.checked);
 $("xlMsg").textContent="";
}
function openXl(){
 const keys=dayKeys();
 if(!keys.length){$("xlList").innerHTML='<div class="empty">No entries yet</div>';$("xlAll").checked=false}
 else{
  const cnt={},lab={};items.forEach(e=>{const k=dateISO(e.ts);cnt[k]=(cnt[k]||0)+1;lab[k]=dayOf(e.ts)});
  $("xlList").innerHTML=keys.map(k=>'<label class="chk"><input type="checkbox" class="xlDay" value="'+k+'"'+((selDay==="all"||selDay===k)?" checked":"")+'><span>'+lab[k]+'</span><span class="n">'+cnt[k]+'</span></label>').join("");
  xlSync();
 }
 openModal($("xlModal"));
}
function closeXl(){closeModal($("xlModal"))}
$("xlBtn").onclick=openXl;
$("xlClose").onclick=closeXl;
$("xlModal").onclick=e=>{if(e.target===$("xlModal"))closeXl()};
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeXl()});
$("xlAll").onchange=()=>{document.querySelectorAll(".xlDay").forEach(b=>b.checked=$("xlAll").checked);$("xlMsg").textContent=""};
$("xlList").onchange=xlSync;
$("xlGo").onclick=async()=>{
 const keys=[...document.querySelectorAll(".xlDay:checked")].map(b=>b.value);
 if(!keys.length){$("xlMsg").textContent="Select at least one day";return}
 closeXl();await exportXlsx(keys);
};
["cFeed","cRo","cTar","cVol"].forEach(id=>$(id).oninput=calc);
const LKEYS=[["pt","Prep tank"],["ft","Feed tank"],["rt","RO tank"],["ls","Line sample"]];
function openLim(){
 $("limRows").innerHTML=LKEYS.map(([k,n])=>{const L=limits[k]||{};const nv=x=>(x!=null&&x!==""&&isFinite(Number(x)))?Number(x):"";const a=nv(L.min),b=nv(L.max);
  return '<div class="limrow"><b>'+n+'</b><div class="row"><div><label>Min (ppm)</label><input id="lmin_'+k+'" inputmode="decimal" value="'+a+'"></div><div><label>Max (ppm)</label><input id="lmax_'+k+'" inputmode="decimal" value="'+b+'"></div></div></div>'}).join("");
 $("limMsg").textContent="";openModal($("limModal"));
}
function closeLim(){closeModal($("limModal"))}
if($("limBtn"))$("limBtn").onclick=openLim;
$("limClose").onclick=closeLim;
$("limModal").onclick=e=>{if(e.target===$("limModal"))closeLim()};
$("limGo").onclick=async()=>{
 const nl={};
 for(const [k] of LKEYS){
  const a=num($("lmin_"+k).value),b=num($("lmax_"+k).value);
  if(!isNaN(a)&&!isNaN(b)&&a>b){$("limMsg").textContent="Min must be lower than Max";return}
  nl[k]={min:isNaN(a)?null:a,max:isNaN(b)?null:b};
 }
 try{
  await api("POST","app_settings?on_conflict=key",{key:"limits",value:nl},true,"resolution=merge-duplicates,return=minimal");
  limits=nl;writeCache();closeLim();draw();
 }catch(e){$("limMsg").textContent=e.net?"No connection.":"Could not save. Make sure the settings table was created in Supabase."}
};
function confirmEntry(entry,extra){
 return new Promise(res=>{
  const m=document.getElementById("cfModal"),go=document.getElementById("cfGo"),no=document.getElementById("cfNo");
  document.getElementById("cfTitle").textContent="Confirm "+TYPES[entry.type].label;
  document.getElementById("cfBody").textContent=tOf(entry.ts)+" \u00b7 "+entry.msg+(extra?"\n"+extra:"");
  go.className="main "+KIND[entry.type];
  const done=v=>{closeModal(m);go.onclick=no.onclick=m.onclick=null;res(v)};
  go.onclick=()=>done(true);no.onclick=()=>done(false);
  m.onclick=e=>{if(e.target===m)done(false)};
  openModal(m);
 });
}
document.addEventListener("keydown",e=>{const m=document.getElementById("cfModal");if(e.key==="Escape"&&m&&(m.open||!m.hidden))document.getElementById("cfNo").click()});
let chartRange="7",chartOff={},rzT;
const TIP0="Tap a point to see its value";
function dlab(ts){return new Date(ts).toLocaleDateString("en-US",{timeZone:TZ,month:"short",day:"numeric"})+" "+tOf(ts)}
function robustRange(vals,extra){
 const v=vals.slice().sort((a,b)=>a-b),n=v.length;
 let lo=v[0],hi=v[n-1];
 if(n>=6){
  const q=p=>v[Math.floor((n-1)*p)],q1=q(.25),q3=q(.75),iqr=Math.max(q3-q1,Math.abs(q3)*0.05,1);
  const inn=v.filter(x=>x>=q1-3*iqr&&x<=q3+3*iqr);
  if(inn.length&&inn.length<n){lo=inn[0];hi=inn[inn.length-1]}
 }
 extra.forEach(x=>{lo=Math.min(lo,x);hi=Math.max(hi,x)});
 const minSpan=Math.max(10,hi*0.2);
 if(hi-lo<minSpan){const mid=(hi+lo)/2;lo=mid-minSpan/2;hi=mid+minSpan/2}
 const pad=(hi-lo)*0.12;
 return {lo:Math.max(0,lo-pad),hi:hi+pad};
}
function drawChart(){
 if(!$("chart")||!$("legend"))return;
 const S=[["pt","Prep tank","#19BDEB"],["ft","Feed tank","#F5A524"],["rt","RO tank","#00B8B0"]];
 const from=chartRange==="all"?0:Date.now()-(+chartRange)*86400000;
 const pts={};S.forEach(([k])=>{pts[k]=items.filter(e=>e.type===k&&e.f&&typeof e.f.v==="number"&&e.ts>=from).sort((a,b)=>a.ts-b.ts)});
 $("legend").innerHTML=S.map(([k,n])=>{const a=pts[k],e=a[a.length-1];return '<button type="button" class="lgi'+(chartOff[k]?" off":"")+(a.length?"":" none")+'" data-k="'+k+'"><i class="dot-'+k+'"></i>'+n+(e?" <b>"+e.f.v+"</b> ppm":" <em>no data</em>")+"</button>"}).join("");
 const vis=S.filter(([k])=>pts[k].length&&!chartOff[k]);
 const total=vis.reduce((s,[k])=>s+pts[k].length,0);
 $("chartSub").textContent=(chartRange==="all"?"All days":"Last "+chartRange+" days")+" \u00b7 "+total+(total===1?" reading":" readings");
 $("chartNote").textContent="";
 if(total<2){$("chart").innerHTML='<div class="empty">Not enough TDS readings in this range</div>';$("chartTip").hidden=true;return}
 $("chartTip").hidden=false;
 const hasLow=vis.some(([k])=>k!=="ft");
 const grp=k=>(k==="ft"&&hasLow)?"R":"L";
 const vals={L:[],R:[]},extra={L:[],R:[]};
 vis.forEach(([k])=>{const g=grp(k);pts[k].forEach(e=>vals[g].push(e.f.v));const L=limits[k]||{};[L.min,L.max].forEach(x=>{if(x!=null&&x!==""&&isFinite(+x))extra[g].push(+x)})});
 const rg={L:vals.L.length?robustRange(vals.L,extra.L):null,R:vals.R.length?robustRange(vals.R,extra.R):null};
 const u=(parseFloat(getComputedStyle(document.documentElement).fontSize)||16)/16;
 const W=Math.max(280,$("chart").clientWidth||360),H=Math.round(Math.max(250*u,Math.min(430*u,W*0.78)));
 const l=44*u,r=(rg.R?50:14)*u,t=22*u,b=32*u;
 const all=[].concat(...vis.map(([k])=>pts[k]));
 let t0=Math.min(...all.map(e=>e.ts)),t1=Math.max(...all.map(e=>e.ts));
 if(t1-t0<3600000){t0-=1800000;t1+=1800000}
 const X=ts=>l+(ts-t0)/(t1-t0)*(W-l-r);
 const Y=(g,v)=>{const s=rg[g],c=Math.min(Math.max(v,s.lo),s.hi);return t+(1-(c-s.lo)/(s.hi-s.lo))*(H-t-b)};
 let g='<text x="2" y="'+(13*u)+'">ppm</text>';
 if(rg.R)g+='<text x="'+(W-r+6*u)+'" y="'+(13*u)+'" fill="#F5A524" class="ax">Feed</text>';
 for(let i=0;i<=4;i++){
  const y=t+(1-i/4)*(H-t-b);
  g+='<line x1="'+l+'" x2="'+(W-r)+'" y1="'+y+'" y2="'+y+'" class="grid"/><text x="'+(l-7*u)+'" y="'+(y+4*u)+'" text-anchor="end">'+Math.round(rg.L.lo+(rg.L.hi-rg.L.lo)*i/4)+"</text>";
  if(rg.R)g+='<text x="'+(W-r+6*u)+'" y="'+(y+4*u)+'" fill="#F5A524" class="ax">'+Math.round(rg.R.lo+(rg.R.hi-rg.R.lo)*i/4)+"</text>";
 }
 const span=t1-t0;
 for(let i=0;i<=3;i++){const ts=t0+span*i/3;g+='<text x="'+X(ts)+'" y="'+(H-9*u)+'" text-anchor="'+(i===0?"start":i===3?"end":"middle")+'">'+(span<=36*3600000?tOf(ts):new Date(ts).toLocaleDateString("en-US",{timeZone:TZ,month:"short",day:"numeric"}))+"</text>"}
 let s="",ext=0;
 vis.forEach(([k,n,c])=>{
  const gr=grp(k),sc=rg[gr],L=limits[k]||{};
  [L.min,L.max].forEach(x=>{if(x!=null&&x!==""&&isFinite(+x))s+='<line x1="'+l+'" x2="'+(W-r)+'" y1="'+Y(gr,+x)+'" y2="'+Y(gr,+x)+'" stroke="'+c+'" stroke-dasharray="'+(5*u)+' '+(4*u)+'" opacity=".55"/>'});
  const inn=pts[k].filter(e=>e.f.v>=sc.lo&&e.f.v<=sc.hi);
  if(inn.length>1)s+='<polyline fill="none" stroke="'+c+'" stroke-width="'+(2.8*u)+'" stroke-linejoin="round" stroke-linecap="round" points="'+inn.map(e=>X(e.ts).toFixed(1)+","+Y(gr,e.f.v).toFixed(1)).join(" ")+'"/>';
  pts[k].forEach(e=>{
   const out=e.f.v<sc.lo||e.f.v>sc.hi,bad=lim(k,e.f.v),cx=X(e.ts).toFixed(1),cy=Y(gr,e.f.v).toFixed(1),tip=n+" \u00b7 "+e.f.v+" ppm \u00b7 "+dlab(e.ts);
   if(out)ext++;
   s+='<circle class="pt-dot'+(out?" xt":"")+'" cx="'+cx+'" cy="'+cy+'" r="'+((out?6:4.8)*u)+'" fill="'+(out?"none":bad?"#FF6B7A":c)+'" stroke="'+(out||bad?"#FF6B7A":"#10283A")+'" stroke-width="'+((out?2.2:1.8)*u)+'"/><circle class="hit" cx="'+cx+'" cy="'+cy+'" r="'+(15*u)+'" data-tip="'+esc(tip)+'" data-c="'+c+'"><title>'+esc(tip)+"</title></circle>";
  });
 });
 if(ext)$("chartNote").textContent=ext+" reading"+(ext>1?"s":"")+" outside the chart scale (hollow red ring) \u2014 tap it to see the value";
 $("chart").innerHTML='<svg viewBox="0 0 '+W+" "+H+'" class="chart" role="img" aria-label="TDS trend">'+g+s+"</svg>";
}
if($("chart"))$("chart").onclick=e=>{const c=e.target.closest(".hit");if(c){$("chartTip").textContent=c.dataset.tip;$("chartTip").style.borderInlineStartColor=c.dataset.c}};
if($("chartRange"))$("chartRange").onclick=e=>{const b=e.target.closest("button");if(!b)return;chartRange=b.dataset.r;$("chartRange").querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));$("chartTip").textContent=TIP0;drawChart()};
if($("legend"))$("legend").onclick=e=>{const b=e.target.closest(".lgi");if(!b||b.classList.contains("none"))return;chartOff[b.dataset.k]=!chartOff[b.dataset.k];$("chartTip").textContent=TIP0;drawChart()};
window.addEventListener("resize",()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if($("chart"))drawChart()},150)});
if("serviceWorker" in navigator)window.addEventListener("load",()=>{navigator.serviceWorker.register("sw.js",{scope:"/"}).catch(()=>{})});
function syncWhen(force){
 if(typeof syncSamp==="function")syncSamp(force);
 if(editing)return;
 const w=$("when");
 if(!force&&whenTouched)return;
 if(!force&&document.activeElement===w)return;
 const v=inputVal(Date.now());if(w.value!==v)w.value=v;
}
let hasTs=false;
function jwt(){try{const p=session.access.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(p+"=".repeat((4-p.length%4)%4)))}catch(e){return {}}}
function isMe(){return !!session&&hasTs}
function toMin(t){if(!t)return null;const a=t.split(":");return (+a[0])*60+(+a[1])}
function spanMin(a,b){const x=toMin(a),y=toMin(b);if(x==null||y==null)return null;let d=y-x;if(d<0)d+=1440;return d}
function sdiff(a,b){const x=toMin(a),y=toMin(b);if(x==null||y==null)return null;return (((y-x+720)%1440)+1440)%1440-720}
function hm(m){if(m==null)return "\u2014";const s=m<0?"-":"";m=Math.abs(m);return s+Math.floor(m/60)+"h "+String(m%60).padStart(2,"0")+"m"}
function tsCalc(r){
 const w=spanMin(r.check_in,r.check_out),s=spanMin(r.sched_from,r.sched_to);
 return {w:w,s:s,diff:(w!=null&&s!=null)?w-s:null,late:sdiff(r.sched_from,r.check_in),early:sdiff(r.check_out,r.sched_to)};
}
function nowHM(){return inputVal(Date.now()).slice(11)}
function curMonth(){return dateISO(Date.now()).slice(0,7)}
function nextMonth(m){let a=m.split("-").map(Number),y=a[0],mo=a[1]+1;if(mo>12){mo=1;y++}return y+"-"+String(mo).padStart(2,"0")}
function prevMonth(m){let a=m.split("-").map(Number),y=a[0],mo=a[1]-1;if(mo<1){mo=12;y--}return y+"-"+String(mo).padStart(2,"0")}
function mlabel(m){return new Date(m+"-15T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})}
function dlabel(d){return new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"})}
function tsErrText(e,what){
 let m="";try{const o=JSON.parse(e.message);m=o.message||o.code||""}catch(x){m=String(e.message||"").slice(0,100)}
 const hint=e.status===404?" \u2014 the timesheet table is missing":(e.status===401||e.status===403)?" \u2014 the permission policy is missing or blocking you":"";
 return what+" ("+(e.status||"?")+(m?": "+m:"")+")"+hint;
}
function tsQSave(){try{localStorage.setItem("plantlog_tsq",JSON.stringify(tsQ))}catch(e){}}
function tsUpsert(rec){return api("POST","timesheet?on_conflict=user_id,day",rec,true,"resolution=merge-duplicates,return=minimal")}
async function tsSync(){
 if(!isMe())return;
 for(const d of Object.keys(tsQ)){
  try{await tsUpsert(tsQ[d]);delete tsQ[d];tsQSave()}catch(e){if(e.net)break}
 }
}
function tsAll(){
 const map={};tsRows.forEach(r=>{map[r.day]=r});
 Object.keys(tsQ).forEach(d=>{if(d.slice(0,7)===tsMonth)map[d]=Object.assign({},tsQ[d],{pending:true})});
 return Object.values(map).sort((a,b)=>a.day<b.day?-1:1);
}
async function tsLoad(){
 const m=tsMonth;
 try{
  await tsSync();
  tsRows=await api("GET","timesheet?select=*&day=gte."+m+"-01&day=lt."+nextMonth(m)+"-01&order=day.asc");
  $("tsNet").textContent="";
 }catch(e){
  $("tsNet").textContent=e.net?"Offline \u2014 showing saved days only":tsErrText(e,"Could not load the timesheet");
 }
 tsDraw();
}
function tsForm(){return {check_in:$("tsIn").value||null,check_out:$("tsOut").value||null,sched_from:$("tsSf").value||null,sched_to:$("tsSt").value||null}}
function tsResult(){
 const c=tsCalc(tsForm()),p=[];
 if(c.w!=null)p.push("<b>Worked: "+hm(c.w)+"</b>");else if($("tsIn").value&&!$("tsOut").value)p.push("No leaving time yet");
 if(c.s!=null)p.push("Shift: "+hm(c.s));
 if(c.diff!=null)p.push(c.diff>=0?"Extra: +"+hm(c.diff):"Short: "+hm(c.diff));
 if(c.late!=null&&$("tsIn").value)p.push(c.late>0?"Arrived "+hm(c.late)+" late":c.late<0?"Arrived "+hm(-c.late)+" early":"Arrived on time");
 if(c.early!=null&&$("tsOut").value)p.push(c.early>0?"Left "+hm(c.early)+" before shift end":c.early<0?"Stayed "+hm(-c.early)+" after shift end":"Left at shift end");
 $("tsRes").innerHTML=p.join("<br>");
}
function tsFill(day){
 const r=tsAll().find(x=>x.day===day)||{};
 let sc={};try{sc=JSON.parse(localStorage.getItem("plantlog_sched")||"{}")||{}}catch(e){}
 $("tsDay").value=day;
 $("tsIn").value=r.check_in||"";$("tsOut").value=r.check_out||"";
 $("tsSf").value=r.sched_from||sc.from||"";$("tsSt").value=r.sched_to||sc.to||"";
 $("tsBonus").value=r.bonus!=null?r.bonus:"";$("tsBN").value=r.bonus_note||"";$("tsNote").value=r.note||"";
 $("tsDel").hidden=!r.day;$("tsErr").textContent="";$("tsOk").textContent="";
 tsResult();
}
function tsDraw(){
 $("tsMonthLbl").textContent=mlabel(tsMonth);
 const rows=tsAll();let W=0,S=0,Wd=0,B=0,D=0;
 const html=rows.map(r=>{
  const c=tsCalc(r);
  if(c.w!=null){W+=c.w;D++}
  if(c.w!=null&&c.s!=null){S+=c.s;Wd+=c.w}
  if(r.bonus)B+=Number(r.bonus);
  return '<div class="tsrow" data-day="'+esc(r.day)+'"><div class="d">'+esc(dlabel(r.day))+(r.pending?" \u23f3":"")+'</div><div class="t">'+esc(r.check_in||"\u2014")+" \u2192 "+esc(r.check_out||"\u2014")+'</div><div class="w">'+hm(c.w)+'</div><div class="b">'+(r.bonus?esc("+"+r.bonus):"")+'</div></div>';
 }).join("");
 $("tsList").innerHTML=html||'<div class="empty">No days recorded in this month</div>';
 $("tsTotal").innerHTML=rows.length?"<b>"+D+" days \u00b7 "+hm(W)+"</b>"+(S?" \u00b7 shifts "+hm(S)+" \u00b7 difference "+(Wd-S>=0?"+":"")+hm(Wd-S):"")+(B?" \u00b7 bonus "+B:""):"";
 $("tsList").querySelectorAll(".tsrow").forEach(el=>{el.onclick=()=>tsFill(el.dataset.day)});
}
["tsIn","tsOut","tsSf","tsSt"].forEach(id=>{$(id).oninput=tsResult});
$("tsInNow").onclick=()=>{$("tsIn").value=nowHM();tsResult()};
$("tsOutNow").onclick=()=>{$("tsOut").value=nowHM();tsResult()};
if($("tsBtn"))$("tsBtn").onclick=()=>setView("time");
$("tsBack").onclick=()=>setView("main");
$("tsDay").onchange=async()=>{const d=$("tsDay").value;if(!d)return;if(d.slice(0,7)!==tsMonth){tsMonth=d.slice(0,7);await tsLoad()}tsFill(d)};
$("tsPrev").onclick=()=>{tsMonth=prevMonth(tsMonth);tsLoad()};
$("tsNext").onclick=()=>{tsMonth=nextMonth(tsMonth);tsLoad()};
$("tsSave").onclick=async()=>{
 const err=$("tsErr"),ok=$("tsOk");err.textContent="";ok.textContent="";
 const day=$("tsDay").value;if(!day){err.textContent="Pick a date";return}
 const b=num($("tsBonus").value);
 const rec={user_id:jwt().sub,day:day,check_in:$("tsIn").value||null,check_out:$("tsOut").value||null,sched_from:$("tsSf").value||null,sched_to:$("tsSt").value||null,bonus:isNaN(b)?null:b,bonus_note:$("tsBN").value.trim()||null,note:$("tsNote").value.trim()||null};
 try{localStorage.setItem("plantlog_sched",JSON.stringify({from:rec.sched_from,to:rec.sched_to}))}catch(e){}
 try{await tsUpsert(rec);delete tsQ[day];tsQSave();ok.textContent="Saved \u2713"}
 catch(e){
  if(e.net){tsQ[day]=rec;tsQSave();ok.textContent="Saved on this device \u2014 will sync when you are online"}
  else{err.textContent=tsErrText(e,"Could not save");return}
 }
 tsMonth=day.slice(0,7);await tsLoad();$("tsDel").hidden=!tsAll().some(x=>x.day===day);
};
let tsDelT=false;
$("tsDel").onclick=async()=>{
 const day=$("tsDay").value;
 if(!tsDelT){tsDelT=true;$("tsDel").textContent="Tap again to delete";setTimeout(()=>{tsDelT=false;$("tsDel").textContent="Delete this day"},3000);return}
 tsDelT=false;$("tsDel").textContent="Delete this day";
 delete tsQ[day];tsQSave();
 try{await api("DELETE","timesheet?day=eq."+encodeURIComponent(day));await tsLoad();tsFill(day)}
 catch(e){$("tsErr").textContent=e.net?"No connection. Deleting needs internet.":tsErrText(e,"Could not delete")}
};
$("tsXl").onclick=()=>exportTs();
async function exportTs(){
 const rows=tsAll();if(!rows.length)return;
 let W=0,B=0;
 const out=rows.map(r=>{
  const c=tsCalc(r);if(c.w!=null)W+=c.w;if(r.bonus)B+=Number(r.bonus);
  return {"Date":r.day,"Arrived":r.check_in||"","Left":r.check_out||"","Shift from":r.sched_from||"","Shift to":r.sched_to||"","Worked":c.w!=null?hm(c.w):"","Worked (hours)":c.w!=null?Math.round(c.w/6)/10:"","Shift":c.s!=null?hm(c.s):"","Difference":c.diff!=null?hm(c.diff):"","Bonus":r.bonus!=null?r.bonus:"","Bonus note":r.bonus_note||"","Note":r.note||""};
 });
 out.push({"Date":"TOTAL","Arrived":"","Left":"","Shift from":"","Shift to":"","Worked":hm(W),"Worked (hours)":Math.round(W/6)/10,"Shift":"","Difference":"","Bonus":B,"Bonus note":"","Note":""});
 const base="timesheet-"+tsMonth;
 if(typeof XLSX!=="undefined"){
  const ws=XLSX.utils.json_to_sheet(out);
  ws["!cols"]=Object.keys(out[0]).map(k=>({wch:k==="Note"||k==="Bonus note"?24:14}));
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Timesheet");
  const arr=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  await saveFile(base+".xlsx",new Blob([arr],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
 }else{
  const cols=Object.keys(out[0]);
  const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const csv=String.fromCharCode(65279)+[cols.map(q).join(",")].concat(out.map(r=>cols.map(c=>q(r[c])).join(","))).join(String.fromCharCode(10));
  await saveFile(base+".csv",new Blob([csv],{type:"text/csv"}));
 }
}
let sampMonth="",sampTouched=false;
function syncSamp(force){const w=$("sampWhen");if(!w)return;if(!force&&(sampTouched||document.activeElement===w))return;const v=inputVal(Date.now());if(w.value!==v)w.value=v}
function sampRows(){return items.filter(e=>e.type==="ls"&&e.f&&typeof e.f.v==="number"&&dateISO(e.ts).slice(0,7)===sampMonth).sort((a,b)=>a.ts-b.ts)}
function sampHasStatus(){const L=limits.ls;return !!(L&&(L.min!=null||L.max!=null))}
function sampStatus(v){const r=lim("ls",v);return r?[r.k==="high"?"High":"Low","bad"]:["OK","ok"]}
function sampSummary(rows){const n=rows.length;if(!n)return null;const avg=Math.round(rows.reduce((a,e)=>a+e.f.v,0)/n*10)/10;return {n:n,avg:avg,out:sampHasStatus()?rows.filter(e=>lim("ls",e.f.v)).length:0}}
function drawSamples(){
 $("sampMonth").textContent=mlabel(sampMonth);
 const rows=sampRows(),hs=sampHasStatus(),ed=canWrite;
 const cls="srow "+(hs?(ed?"g5":"g4"):(ed?"g4x":"g3"));
 $("sampHead").className=cls+" shead";
 $("sampHead").innerHTML="<div>Date</div><div>Time</div><div>TDS (ppm)</div>"+(hs?"<div>Status</div>":"")+(ed?"<div></div>":"");
 $("sampList").innerHTML=rows.length?rows.map(e=>{
  const st=hs?sampStatus(e.f.v):null;
  return '<div class="'+cls+'"><div>'+esc(dlabel(dateISO(e.ts)))+"</div><div>"+tOf(e.ts)+(e.pending?" \u23f3":"")+"</div><div><b>"+esc(e.f.v)+"</b></div>"+(hs?'<div class="st-'+st[1]+'">'+st[0]+"</div>":"")+(ed?'<div><button class="x" data-del="'+esc(e.id)+'" title="Delete">\u2715</button></div>':"")+"</div>";
 }).join(""):'<div class="empty">No samples in this month</div>';
 const s=sampSummary(rows);
 $("sampSum").textContent=s?s.n+(s.n===1?" sample":" samples")+" \u00b7 Average "+s.avg+" ppm"+(s.out?" \u00b7 Out of limits: "+s.out:""):"";
 $("sampList").querySelectorAll("[data-del]").forEach(b=>{b.onclick=()=>del(b.dataset.del,b)});
}
if($("sampBtn"))$("sampBtn").onclick=()=>setView("samp");
$("sampBack").onclick=()=>setView("main");
$("sampPrev").onclick=()=>{sampMonth=prevMonth(sampMonth);drawSamples()};
$("sampNext").onclick=()=>{sampMonth=nextMonth(sampMonth);drawSamples()};
$("sampWhen").addEventListener("input",()=>{sampTouched=true});
$("sampSave").onclick=async()=>{
 const err=$("sampErr"),ok=$("sampOk");err.textContent="";ok.textContent="";
 const v=num($("sampV").value);
 if(isNaN(v)||v<0){err.textContent="Enter the TDS value (ppm)";return}
 if(!sampTouched)syncSamp(true);
 const wv=$("sampWhen").value;if(!wv){err.textContent="Pick a date and time";return}
 const ts=fromInput(wv),f={v:v};
 const entry={id:uuid(),ts:ts,type:"ls",f:f,msg:build("ls",f,ts)};
 try{
  try{await api("POST","log",entry);await load()}
  catch(e){if(e.net){qAdd(entry);draw()}else throw e}
  sampMonth=dateISO(ts).slice(0,7);drawSamples();
  $("sampV").value="";sampTouched=false;syncSamp(true);$("sampV").focus();
  ok.textContent=queue.some(q=>q.id===entry.id)?"Saved on this device \u2014 will sync when you are online":"Saved \u2713";
 }catch(e){err.textContent="Could not save the sample."}
};
$("sampV").onkeydown=e=>{if(e.key==="Enter")$("sampSave").click()};
$("sampXl").onclick=()=>exportSampXlsx();
$("sampPng").onclick=()=>exportSampPng();
async function exportSampXlsx(){
 const rows=sampRows(),hs=sampHasStatus(),s=sampSummary(rows);
 const out=rows.map(e=>{const r={"Date":dateISO(e.ts),"Time":tOf(e.ts),"TDS (ppm)":e.f.v};if(hs)r["Status"]=sampStatus(e.f.v)[0];return r});
 const avg={"Date":"AVERAGE","Time":"","TDS (ppm)":s?s.avg:""};if(hs)avg["Status"]="";out.push(avg);
 const base="line-samples-"+sampMonth;
 if(typeof XLSX!=="undefined"){
  const ws=XLSX.utils.json_to_sheet(out);
  ws["!cols"]=Object.keys(out[0]).map(()=>({wch:14}));
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Line samples");
  const arr=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  await saveFile(base+".xlsx",new Blob([arr],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
 }else{
  const cols=Object.keys(out[0]),q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const csv=String.fromCharCode(65279)+[cols.map(q).join(",")].concat(out.map(r=>cols.map(c=>q(r[c])).join(","))).join(String.fromCharCode(10));
  await saveFile(base+".csv",new Blob([csv],{type:"text/csv"}));
 }
}
function exportSampPng(){
 const rows=sampRows(),hs=sampHasStatus(),s=sampSummary(rows);
 const W=600,pad=24,titleH=92,headH=42,rowH=40,sumH=70;
 const H=titleH+headH+Math.max(rows.length,1)*rowH+sumH+pad;
 const sc=2,cv=document.createElement("canvas");cv.width=W*sc;cv.height=H*sc;
 const c=cv.getContext("2d");c.scale(sc,sc);c.textBaseline="middle";
 const F='Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
 c.fillStyle="#ffffff";c.fillRect(0,0,W,H);
 c.textAlign="left";c.fillStyle="#0B1E2E";c.font="700 22px "+F;c.fillText("Line Sample TDS",pad,34);
 c.fillStyle="#5B7185";c.font="500 14px "+F;c.fillText("Panorama Factory Station \u00b7 "+mlabel(sampMonth),pad,62);
 const cols=hs?[["Date",pad+10,"left"],["Time",215,"left"],["TDS (ppm)",395,"right"],["Status",430,"left"]]:[["Date",pad+10,"left"],["Time",260,"left"],["TDS (ppm)",W-pad-14,"right"]];
 let y=titleH;
 c.fillStyle="#00B8B0";c.fillRect(pad,y,W-2*pad,headH);
 c.fillStyle="#04202C";c.font="700 14px "+F;
 cols.forEach(([h,x,al])=>{c.textAlign=al;c.fillText(h,x,y+headH/2)});
 y+=headH;
 if(!rows.length){c.fillStyle="#5B7185";c.textAlign="center";c.font="500 14px "+F;c.fillText("No samples in this month",W/2,y+rowH/2);y+=rowH}
 rows.forEach((e,i)=>{
  if(i%2===0){c.fillStyle="#F2F7FA";c.fillRect(pad,y,W-2*pad,rowH)}
  const my=y+rowH/2;
  c.fillStyle="#0B1E2E";c.font="500 14px "+F;
  c.textAlign=cols[0][2];c.fillText(dlabel(dateISO(e.ts)),cols[0][1],my);
  c.textAlign=cols[1][2];c.fillText(tOf(e.ts),cols[1][1],my);
  c.textAlign=cols[2][2];c.font="700 14px "+F;c.fillText(String(e.f.v),cols[2][1],my);
  if(hs){const st=sampStatus(e.f.v);c.textAlign="left";c.font="700 13px "+F;c.fillStyle=st[1]==="ok"?"#12936B":"#D6455A";c.fillText(st[0],cols[3][1],my)}
  y+=rowH;
 });
 c.strokeStyle="#D5E1EA";c.lineWidth=1;c.strokeRect(pad,titleH,W-2*pad,y-titleH);
 c.textAlign="left";c.fillStyle="#0B1E2E";c.font="600 14px "+F;
 if(s)c.fillText(s.n+(s.n===1?" sample":" samples")+"   \u00b7   Average: "+s.avg+" ppm",pad,y+26);
 if(s&&s.out){c.fillStyle="#D6455A";c.fillText("Out of limits: "+s.out,pad,y+50)}
 cv.toBlob(b=>{if(b)saveFile("line-samples-"+sampMonth+".png",b)},"image/png");
}
const RO_RECOVERY=0.25,TCAP=5000,TCAPS={ft:5000,ro:5000,pt:5000,fp:6500},TANKS=[["ft","Feed"],["ro","RO"],["pt","Prep"],["fp","Final"]],TNAME={ft:"Feed tank",ro:"RO tank",pt:"Prep tank",fp:"Final product tank"};
let tkCur="";
function prepTdsAt(ts){let b=null;items.forEach(e=>{if(e.type==="pt"&&e.f&&typeof e.f.v==="number"&&e.ts<=ts&&(!b||e.ts>b.ts))b=e});return b?b.f.v:null}
function tankLevels(){
 const now=Date.now(),res={},bases={};
 for(let i=items.length-1;i>=0;i--){
  const e=items[i];
  if(e.type==="tl"&&e.f&&e.f.t&&typeof e.f.l==="number"&&e.ts<=now&&!bases[e.f.t]){bases[e.f.t]=e}
 }
 TANKS.forEach(([k])=>{
  const base=bases[k];
  if(!base){res[k]=null;return}
  let lv=base.f.l;
  const bm=Math.floor(base.ts/60000)*60000;
  for(let i=0;i<items.length;i++){
   const e=items[i];
   if(!e.f||e.ts>now||e.ts<bm)continue;
   if(e.ts===bm&&!((e.f.at||0)>base.ts))continue;
   if(e.type==="ts"&&typeof e.f.vol==="number"){if(k==="pt")lv-=e.f.vol;if(k==="fp")lv+=e.f.vol}
   if(e.type==="pt"){const fd=+e.f.fd||0,ro=+e.f.ro||0;if(k==="pt")lv+=fd+ro;if(k==="ft")lv-=fd;if(k==="ro")lv-=ro}
   if(e.type==="rp"){const fu=+e.f.fu||0;if(k==="ft")lv-=fu;if(k==="ro")lv+=roProd(e.f)}
  }
  res[k]={l:lv,since:base.ts};
 });
 return res;
}
function roProd(f){return f.rp!=null&&isFinite(+f.rp)?+f.rp:Math.round(RO_RECOVERY*(+f.fu||0))}
function roText(f){
 const fu=+f.fu||0,pr=roProd(f),p=[];
 if(fu>0)p.push("Feed used "+fmt(fu)+" L");if(pr>0)p.push("RO +"+fmt(pr)+" L");
 return p.length?" \u2014 "+p.join(", "):"";
}
function roNote(f){
 const fu=+f.fu||0,pr=roProd(f);if(!(fu>0)&&!(pr>0))return "";
 const L=tankLevels(),out=[],w=[];
 if(f.rp==null&&fu>0)out.push("RO produced \u2248 "+Math.round(RO_RECOVERY*100)+"% of Feed used = "+fmt(pr)+" L");
 if(fu>0&&L.ft){out.push("Feed tank: "+fmt(L.ft.l)+" L \u2192 "+fmt(L.ft.l-fu)+" L");if(fu>L.ft.l)w.push("\u26a0 Feed tank only has "+fmt(L.ft.l)+" L")}
 if(pr>0&&L.ro){out.push("RO tank: "+fmt(L.ro.l)+" L \u2192 "+fmt(L.ro.l+pr)+" L");if(L.ro.l+pr>TCAPS.ro)w.push("\u26a0 RO tank would exceed "+fmt(TCAPS.ro)+" L (full)")}
 return out.concat(w).join("\n");
}
function blendText(f){
 const p=[];if(f.fd>0)p.push("Feed "+fmt(f.fd)+" L");if(f.ro>0)p.push("RO "+fmt(f.ro)+" L");
 return p.length?" (added: "+p.join(", ")+")":"";
}
function blendWarn(f){
 const L=tankLevels(),fd=f.fd||0,ro=f.ro||0,w=[],eff=[];
 if(L.ft){eff.push("Feed tank: "+fmt(L.ft.l)+" L \u2192 "+fmt(L.ft.l-fd)+" L");if(fd>L.ft.l)w.push("\u26a0 Feed tank only has "+fmt(L.ft.l)+" L")}
 if(L.ro){eff.push("RO tank: "+fmt(L.ro.l)+" L \u2192 "+fmt(L.ro.l-ro)+" L");if(ro>L.ro.l)w.push("\u26a0 RO tank only has "+fmt(L.ro.l)+" L")}
 if(L.pt){eff.push("Prep tank: "+fmt(L.pt.l)+" L \u2192 "+fmt(L.pt.l+fd+ro)+" L");if(L.pt.l+fd+ro>TCAPS.pt)w.push("\u26a0 Prep tank would exceed "+fmt(TCAPS.pt)+" L")}
 return w.length?eff.concat(w).join("\n"):"";
}
function transferNote(vol){
 const L=tankLevels(),a=L.pt,b=L.fp,out=[];
 if(a){out.push("Prep tank: "+fmt(a.l)+" L \u2192 "+fmt(a.l-vol)+" L");if(vol>a.l)out.push("\u26a0 Prep tank only has "+fmt(a.l)+" L")}
 if(b){out.push("Final product tank: "+fmt(b.l)+" L \u2192 "+fmt(b.l+vol)+" L");if(b.l+vol>TCAPS.fp)out.push("\u26a0 Final tank would exceed "+fmt(TCAPS.fp)+" L")}
 return out.join("\n");
}
function drawTanks(){
 const L=tankLevels(),card=document.getElementById("tankCard");
 if(!card)return;
 card.classList.toggle("ro",!canWrite);
 document.getElementById("tankSub").textContent=(canWrite?"Tap a tank to set its level \u00b7 max":"Max")+" 5,000 L (Final: 6,500 L)";
 const last=t=>{let b=null;items.forEach(e=>{if(t.includes(e.type)&&(!b||e.ts>=b.ts))b=e});return b};
 const reading={ft:"ft",ro:"rt",pt:"pt"};
 let lb=null;items.forEach(e=>{if(e.type==="pt"&&e.f&&(+e.f.fd>0||+e.f.ro>0)&&(!lb||e.ts>=lb.ts))lb=e});
 TANKS.forEach(([k])=>{
  const el=card.querySelector('.tk[data-t="'+k+'"]');if(!el)return;
  const lv=L[k],w=el.querySelector(".tk-water"),pc=el.querySelector(".tk-pct"),lt=el.querySelector(".tk-l"),td=el.querySelector(".tk-tds");
  if(!lv){w.style.height="0%";el.classList.add("unset");el.classList.remove("warn","empty");pc.textContent=canWrite?"Set":"\u2014";lt.textContent="\u2014"}
  else{
   const cap=TCAPS[k],bad=lv.l<0||lv.l>cap,pct=Math.max(0,Math.min(100,lv.l/cap*100));
   w.style.height=pct+"%";el.classList.remove("unset");el.classList.toggle("empty",pct<=0);el.classList.toggle("warn",bad);
   pc.textContent=Math.round(pct)+"%";lt.textContent=fmt(Math.max(0,Math.min(cap,lv.l)))+" L"+(bad?" \u26a0":"");
  }
  const r=reading[k]?last([reading[k]]):null;td.textContent=r&&typeof r.f.v==="number"?r.f.v+" ppm":"";
  const sb=el.querySelector(".tk-sub"),pl=[];if(k==="pt"&&lb){if(+lb.f.fd>0)pl.push("+Feed "+fmt(lb.f.fd));if(+lb.f.ro>0)pl.push("+RO "+fmt(lb.f.ro))}sb.textContent=pl.join("\n");
 });
 const ro=last(["rs","rp"]),tr=last(["ts","te"]);
 const roOn=!!(ro&&ro.type==="rs"),pl=card.querySelector(".plant");
 card.querySelector('.tk[data-t="ft"]').classList.toggle("flow",roOn);
 pl.classList.toggle("flow",roOn);pl.querySelector(".pl-state").textContent=ro?(roOn?"Running":"Idle"):"\u2014";
 card.querySelector('.tk[data-t="pt"]').classList.toggle("flow",!!(tr&&tr.type==="ts"));
}
function openTank(k){
 tkCur=k;const lv=tankLevels()[k];
 $("tkTitle").textContent="Set "+TNAME[k]+" level";
 $("tkMax").textContent=fmt(TCAPS[k]);$("tkFull").textContent="Full ("+fmt(TCAPS[k])+")";
 $("tkV").value=lv?Math.round(Math.max(0,Math.min(TCAPS[k],lv.l))):"";
 $("tkErr").textContent="";openModal($("tkModal"));$("tkV").focus();
}
function closeTank(){closeModal($("tkModal"))}
async function saveEntry(entry){
 try{await api("POST","log",entry);await load()}
 catch(e){if(e.net){qAdd(entry);draw()}else throw e}
}
document.querySelectorAll("#tankCard .tk").forEach(b=>{b.onclick=()=>{if(canWrite)openTank(b.dataset.t)}});
$("tkClose").onclick=closeTank;
$("tkModal").onclick=e=>{if(e.target===$("tkModal"))closeTank()};
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeTank()});
$("tkEmpty").onclick=()=>{$("tkV").value=0};
$("tkFull").onclick=()=>{$("tkV").value=TCAPS[tkCur]};
$("tkV").onkeydown=e=>{if(e.key==="Enter")$("tkSave").click()};
$("tkSave").onclick=async()=>{
 const v=num($("tkV").value);
 const cap=TCAPS[tkCur];
 if(isNaN(v)||v<0||v>cap){$("tkErr").textContent="Enter a level between 0 and "+fmt(cap)+" L";return}
 const ts=Date.now(),f={t:tkCur,l:v};
 try{await saveEntry({id:uuid(),ts:ts,type:"tl",f:f,msg:build("tl",f,ts)});closeTank()}
 catch(e){$("tkErr").textContent="Could not save the level."}
};
async function saveFile(name,blob){
 let dl=null;try{dl=await claude.use("downloads")}catch(e){}
 if(dl){try{await dl.save({filename:name,data:blob})}catch(e){}return}
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
async function exportXlsx(keys){
 const set=new Set(keys);
 const list=items.filter(e=>set.has(dateISO(e.ts))).sort((a,b)=>a.ts-b.ts);
 if(!list.length)return;
 const N={ts:"Transfer Start",te:"Transfer End",rs:"RO Start",rp:"RO Stop",pt:"Prep Tank TDS",ft:"Feed Tank TDS",rt:"RO Tank TDS",ls:"Line Sample TDS",tl:"Tank Level",nt:"Note"};
 const rows=list.map(e=>{
  const f=e.f||{};
  const s=e.type==="te"?lastBefore("ts",e.ts):e.type==="rp"?lastBefore("rs",e.ts):null;
  return {"Date":dateISO(e.ts),"Time":tOf(e.ts),"Event":N[e.type]||e.type,"Volume (L)":f.vol??f.l??"","Feed added (L)":f.fd??"","RO added (L)":f.ro??"","Feed used (L)":f.fu??"","RO produced (L)":(f.fu>0||f.rp!=null)?roProd(f):"","TDS (ppm)":f.tds??f.v??"","HTDS (ppm)":f.h??"","LTDS (ppm)":f.l??"","HTDS temp (°C)":f.ht??"","LTDS temp (°C)":f.lt??"","Duration (min)":s?Math.round((e.ts-s.ts)/60000):"","Note":f.why||f.txt||"","Message":e.msg};
 });
 const ks=[...set].sort();
 const base="plant-log-"+(ks.length===dayKeys().length?"all":ks.length===1?ks[0]:ks[0]+"_to_"+ks[ks.length-1]);
 if(typeof XLSX!=="undefined"){
  const ws=XLSX.utils.json_to_sheet(rows);
  ws["!cols"]=Object.keys(rows[0]).map(k=>({wch:k==="Message"?70:k==="Note"?24:16}));
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Log");
  const arr=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  await saveFile(base+".xlsx",new Blob([arr],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
 }else{
  const cols=Object.keys(rows[0]);
  const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const nl=String.fromCharCode(10);
  const csv=String.fromCharCode(65279)+[cols.map(q).join(",")].concat(rows.map(r=>cols.map(c=>q(r[c])).join(","))).join(nl);
  await saveFile(base+".csv",new Blob([csv],{type:"text/csv"}));
 }
}
function setConn(live,txt){document.getElementById("dot").className="dot"+(live?" live":"");document.getElementById("conn").textContent=txt}

let pollT=null,role=null;
function show(v){$("loginView").hidden=v!=="login";$("appView").hidden=v!=="app";$("who").hidden=v!=="app"}
async function loadRole(){
 hasTs=false;
 try{
  let r;
  try{r=await api("GET","user_roles?select=role,timesheet")}
  catch(e){if(e.net)throw e;r=await api("GET","user_roles?select=role")}
  role=r&&r[0]?r[0].role:null;
  hasTs=!!(r&&r[0]&&r[0].timesheet);
 }catch(e){role=null}
}
function userInitials(email){
 if(!email)return"U";
 const name=String(email).split("@")[0].replace(/[^a-zA-Z0-9._-]/g,"");
 const parts=name.split(/[._-]/).filter(Boolean);
 if(parts.length>=2)return(parts[0][0]+parts[1][0]).toUpperCase();
 return(name.slice(0,2)||"U").toUpperCase();
}
function applyAuth(){
 canWrite=role==="editor";
 $("formCard").hidden=!canWrite;if($("calcBtn"))$("calcBtn").hidden=!canWrite;if($("limBtn"))$("limBtn").hidden=!canWrite;
 if($("menuCalcBtn"))$("menuCalcBtn").hidden=!canWrite;
 if($("menuLimBtn"))$("menuLimBtn").hidden=!canWrite;
 $("roleBadge").textContent=canWrite?"Editor":"Viewer";
 if($("tsBtn"))$("tsBtn").hidden=!isMe();
 if($("menuTsBtn"))$("menuTsBtn").hidden=!isMe();
 const uEmail=(session&&session.user&&session.user.email)||(jwt()&&jwt().email)||"";
 const uName=uEmail?who(uEmail):"User";
 const inits=userInitials(uEmail);
 if($("avatarInitials"))$("avatarInitials").textContent=inits;
 if($("menuAvatarInitials"))$("menuAvatarInitials").textContent=inits;
 if($("menuName"))$("menuName").textContent=uName;
 if($("menuEmail"))$("menuEmail").textContent=uEmail;
 if(!canWrite||(!isMe()&&!$("timeView").hidden))setView("main");
 draw();
}
function stopPoll(){if(pollT){clearInterval(pollT);pollT=null}}
function signOut(msg){
 if(session){try{fetch(CFG.URL+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:CFG.KEY,Authorization:"Bearer "+session.access}}).catch(()=>{})}catch(e){}}
 clearSession();role=null;hasTs=false;serverRows=[];limits={};merge();canWrite=false;stopPoll();
 try{localStorage.removeItem("plantlog_cache")}catch(e){}
 show("login");$("loginErr").textContent=msg||"";
}
async function enter(){
 await loadRole();
 if(role!=="viewer"&&role!=="editor"){signOut(role?"Your account has not been approved yet. Please contact the administrator.":"Could not verify your access. Check your connection and try again.");return}
 applyAuth();show("app");await load();stopPoll();pollT=setInterval(load,10000);
}
function toggleAccountMenu(force){
 const m=$("accountMenu"),btn=$("avatarBtn");
 if(!m||!btn)return;
 const open=force!=null?force:m.hidden;
 m.hidden=!open;
 btn.setAttribute("aria-expanded",open?"true":"false");
 if(open){
  const first=m.querySelector('.menu-item:not([hidden])');
  if(first)first.focus();
 }
}
function closeAccountMenu(){toggleAccountMenu(false)}

async function init(){
 var bt=document.getElementById("boot");if(bt)bt.hidden=true;
 drawForm();whenTouched=false;syncWhen(true);draw();
 $("when").addEventListener("input",()=>{whenTouched=true});
 setInterval(()=>syncWhen(),10000);
 setInterval(()=>{if(viewToday&&selDay!==dateISO(Date.now()))draw()},30000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncWhen()});
 window.addEventListener("focus",()=>syncWhen());
 window.addEventListener("pageshow",()=>syncWhen());
 try{tsQ=JSON.parse(localStorage.getItem("plantlog_tsq")||"{}")}catch(e){tsQ={}}

 if($("avatarBtn"))$("avatarBtn").onclick=e=>{e.stopPropagation();toggleAccountMenu()};
 document.addEventListener("click",e=>{if(!e.target.closest(".who-wrap"))closeAccountMenu()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("accountMenu")&&!$("accountMenu").hidden){closeAccountMenu();$("avatarBtn").focus()}});
 $("accountMenu")?.addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
   e.preventDefault();
   const items=[...$("accountMenu").querySelectorAll('.menu-item:not([hidden])')];
   if(!items.length)return;
   const idx=items.indexOf(document.activeElement);
   let next=e.key==="ArrowDown"?idx+1:idx-1;
   if(next>=items.length)next=0;
   if(next<0)next=items.length-1;
   items[next].focus();
  }
 });
 if($("menuHomeBtn"))$("menuHomeBtn").onclick=()=>{closeAccountMenu();setView("main")};
 if($("menuHistBtn"))$("menuHistBtn").onclick=()=>{closeAccountMenu();openHist()};
 if($("menuTsBtn"))$("menuTsBtn").onclick=()=>{closeAccountMenu();setView("time")};
 if($("menuSampBtn"))$("menuSampBtn").onclick=()=>{closeAccountMenu();setView("samp")};
 if($("menuLimBtn"))$("menuLimBtn").onclick=()=>{closeAccountMenu();openLim()};
 if($("menuCalcBtn"))$("menuCalcBtn").onclick=()=>{closeAccountMenu();setView("calc")};
 if($("menuXlBtn"))$("menuXlBtn").onclick=()=>{closeAccountMenu();openXl()};

 ["tkModal","cfModal","histModal","limModal","xlModal"].forEach(id=>{
  const d=document.getElementById(id);
  if(d){
   d.onclick=e=>{
    if(e.target===d){
     if(id==="cfModal"){const no=document.getElementById("cfNo");if(no)no.click()}
     else if(id==="tkModal")closeTank();
     else if(id==="histModal")closeHist();
     else if(id==="limModal")closeLim();
     else if(id==="xlModal")closeXl();
    }
   };
  }
 });

 let lastScrollY=window.pageYOffset||0;
 const SCROLL_DELTA=8;
 window.addEventListener("scroll",()=>{
  const hdr=document.getElementById("appHeader");
  if(!hdr)return;
  const menuOpen=$("accountMenu")&&!$("accountMenu").hidden;
  const modalOpen=!!document.querySelector("dialog[open]");
  if(menuOpen||modalOpen)return;
  const curY=window.pageYOffset||0;
  if(curY<=50){hdr.classList.remove("top--hidden");lastScrollY=curY;return}
  if(curY>lastScrollY+SCROLL_DELTA){hdr.classList.add("top--hidden")}
  else if(curY<lastScrollY-SCROLL_DELTA){hdr.classList.remove("top--hidden")}
  lastScrollY=curY;
 },{passive:true});

 $("loginBtn").onclick=async()=>{
  const er=$("loginErr");er.textContent="";
  try{
   const r=await authCall("password",{email:$("em").value.trim(),password:$("pw").value});
   if(!r.ok){er.textContent="Wrong email or password";return}
   setSession(await r.json());$("pw").value="";await enter();
  }catch(e){er.textContent="No connection. Try again."}
 };
 $("pw").onkeydown=e=>{if(e.key==="Enter")$("loginBtn").click()};
 $("logout").onclick=e=>{
  e.preventDefault();
  const txt=$("logoutText")||$("logout");
  if(queue.length&&!outConfirm){outConfirm=true;txt.textContent=queue.length+" unsynced will be lost \u2014 tap again";setTimeout(()=>{outConfirm=false;txt.textContent="Log out"},4000);return}
  outConfirm=false;txt.textContent="Log out";
  closeAccountMenu();
  queue=[];qSave();signOut("");
 };
 window.addEventListener("online",()=>{if(session)load()});
 db=true;qLoad();merge();
 try{session=JSON.parse(localStorage.getItem("plantlog_sess")||"null")}catch(e){session=null}
 if(!session){show("login");return}
 const ok=await refresh();
 if(ok===true){await enter();return}
 if(ok===null){
  const c=readCache();
  if(c&&c.role){role=c.role;hasTs=!!c.ts;serverRows=c.rows||[];limits=c.limits||{};merge();applyAuth();show("app");setConn(false,connText(false));stopPoll();pollT=setInterval(load,10000);return}
  show("login");$("loginErr").textContent="No connection. Try again when you are online.";return;
 }
 clearSession();show("login");
}
init();
