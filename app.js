'use strict';
let data, view='workout', review=false, progressProgram='';
const KEY='workout-flow-v3';
let original;
const currentPlan=()=>state.programs.find(p=>p.id===state.programId);
const planFor=a=>state.programs.find(p=>p.id===a.programId);
const sessionLabel=a=>planFor(a).sessions.find(s=>s.id===a.sessionId)?.label||'Session';
const nextSession=()=>currentPlan().sessions[state.nextDay-1];
const content=document.querySelector('#content'), status=document.querySelector('#status');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
let state={version:2,nextDay:1,rotation:5,planWeek:1,active:null,history:[]};
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));status.textContent='Saved on this device';return true}catch{status.textContent='Could not save. Export a backup before closing.';return false}}
const rowsFor=(day,week,programId=state.programId)=>Plans.rows(state.programs.find(p=>p.id===programId),day);
function start(){state.active={programId:state.programId,sessionId:nextSession().id,day:state.nextDay,week:state.planWeek,date:today(),index:0,entries:rowsFor(state.nextDay,state.planWeek).map(r=>({exerciseId:r.id,sets:r.D??'',reps:r.E??'',weight:'',effort:'',notes:String(lastExercise(r,{notes:true})?.notes??''),done:false,skipped:false}))};review=state.active.entries.length===0;save();render()}
function field(name,label,value,type='number',extra=''){const limits=type==='number'?`${extra.includes('min=')?'':'min="0"'} ${extra.includes('step=')?'':'step="any"'}`:'';return `<label>${label}<input data-field="${name}" type="${type}" value="${esc(value)}" ${limits} ${extra}></label>`}
function valid(){const invalid=content.querySelector('input:invalid');if(invalid){invalid.reportValidity();return false}return true}
function move(index){state.active.index=index;review=false;save();render();window.scrollTo(0,0)}
function bindFields(){content.querySelectorAll('[data-field]').forEach(el=>{el.oninput=()=>{if(!el.checkValidity())return;state.active.entries[state.active.index][el.dataset.field]=el.value;save()}})}
function finish(){if(!state.active)return;const a=state.active;if(a.entries.some(e=>!e.done&&!e.skipped))return;state.history.push({...a,finished:today()});const p=planFor(a),sequence=state.sequence||p.sessions.map(s=>s.id),pos=sequence.indexOf(a.sessionId);const next=pos>=0?sequence[pos+1]:p.sessions.slice(a.day).find(s=>sequence.includes(s.id))?.id;state.nextDay=next?p.sessions.findIndex(s=>s.id===next)+1:p.sessions.length+1;state.active=null;review=false;save();render();status.textContent=next?'Workout saved. Next session ready.':'Program complete. Choose another session or program.'}
// Program switching and cancellation are explicit, atomic changes to the
// current draft only. Historical records and program definitions are untouched.
function programOptions(selected){return state.programs.map(p=>`<option value="${esc(p.id)}" ${p.id===selected?'selected':''}>${esc(p.name)}</option>`).join('')}
function programControls(){
 const p=currentPlan(),n=nextSession();
 return `<div class="program-controls"><label>Switch program<select id="program-select">${programOptions(p.id)}</select></label>${state.active?'<button type="button" class="cancel-workout" id="cancel-workout">Cancel current workout</button>':`<label>Next session<select id="session-select"><option value="" ${!n?'selected':''}>Choose session</option>${p.sessions.map((s,i)=>`<option value="${i+1}" ${i+1===state.nextDay?'selected':''}>${esc(s.group||'')} · ${esc(s.label)}</option>`).join('')}</select></label>`}</div>`;
}
function changeWorkout(programId){
 const p=state.programs.find(p=>p.id===programId);
 if(!p)return false;
 const switching=programId!==state.programId;
 if(!switching&&!state.active)return false;
 if(state.active&&!window.confirm(switching?'Switch programs and cancel this workout? Entries in the current unfinished workout will be discarded. Your saved workout history will not change.':'Cancel this workout? Entries in the current unfinished workout will be discarded. No workout history entry will be created.'))return false;
 const previous=state;
 state={...state,active:null,...(switching?{programId:p.id,nextDay:1,sequence:p.sessions.map(s=>s.id)}:{})};
 if(!save()){state=previous;return false}
 review=false;
 render();
 status.textContent=switching?'Program changed. Saved workout history is unchanged.':'Workout cancelled. No history entry was created.';
 return true;
}
function bindProgramControls(){
 const picker=content.querySelector('#program-select');
 picker.onchange=ev=>{if(!changeWorkout(ev.target.value))ev.target.value=state.programId};
 if(state.active)content.querySelector('#cancel-workout').onclick=()=>changeWorkout(state.programId);
 else content.querySelector('#session-select').onchange=ev=>{
  const day=Number(ev.target.value);
  if(!Number.isInteger(day)||day<1||day>currentPlan().sessions.length){ev.target.value=nextSession()?String(state.nextDay):'';return}
  const prior=state.nextDay;state.nextDay=day;
  if(!save()){state.nextDay=prior;ev.target.value=nextSession()?String(prior):'';return}
  render();
 };
}
function render(){document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false')});
if(view==='backup'){renderBackup();return}
if(view==='progress'){const sessions=state.history.filter(s=>!progressProgram||s.programId===progressProgram);content.innerHTML=`<h2>Your progress</h2><div class="program-controls"><label>Show history for<select id="history-program"><option value="" ${!progressProgram?'selected':''}>All programs</option>${programOptions(progressProgram)}</select></label></div><div class="stats"><div class="stat"><strong>${sessions.filter(s=>!s.partial).length}</strong>Workouts finished</div><div class="stat"><strong>${sessions.flatMap(s=>s.entries).reduce((n,e)=>n+(e.setLog?e.setLog.filter(t=>t.done).length:e.done?Number(e.sets)||0:0),0)}</strong>Sets completed</div></div><h3>Workout history</h3>${sessions.length?sessions.slice().reverse().map(s=>`<article><strong>${esc(sessionLabel(s))} · ${esc(s.date||'Date not recorded')}</strong><p>${esc(planFor(s).name)} · ${s.partial?'Imported partial session · ':''}${s.entries.filter(e=>e.done).length} exercises completed · ${s.entries.filter(e=>e.skipped).length} skipped</p><details><summary>Recorded details</summary>${s.entries.map((e,i)=>`<p><b>${esc(rowsFor(s.day,s.week,s.programId)[i].C)}</b> · ${e.done?'Complete':e.skipped?'Skipped':'Not completed'}<br>${esc(e.sets||'—')} sets · ${esc(e.reps||'—')} reps/time · ${esc(e.weight===''?'—':e.weight)} ${esc(rowsFor(s.day,s.week,s.programId)[i].unit)}<br>Effort: ${esc(e.effort||'—')} · Pain: ${esc(e.pain??'—')} · Energy: ${esc(e.energy??'—')}<br>${esc(e.notes)}${e.setLog?`<br>${e.setLog.map((t,n)=>`Set ${n+1}: ${esc(t.reps)} · ${esc(t.weight)} ${esc(rowsFor(s.day,s.week,s.programId)[i].unit)} ${t.done?'✓':''}`).join('<br>')}`:''}</p>`).join('')}</details></article>`).join(''):'<p>Your finished workouts will appear here. Planned values count only after completion.</p>'}`;content.querySelector('#history-program').onchange=ev=>{progressProgram=ev.target.value;render()};return}
const a=state.active;
if(!a){const n=nextSession();content.innerHTML=`${programControls()}<h2>${n?esc(n.label):'Program complete'}</h2><p>${n?esc(n.group||''):''}</p><p class="target">${n?n.exercises.length+' exercises · Train whenever you’re ready':'Choose a session above to repeat it.'}</p>${n?workoutPreview(n)+'<button class="primary wide" id="start">Start workout</button>':''}<button id="import-existing" class="wide">Import existing records</button><p class="target">Workout history stays with its original program. Matching exercises carry forward notes and compatible working loads. Rest days do not advance your routine.</p>`;
content.querySelector('#import-existing').onclick=()=>{view='backup';render()};if(n)content.querySelector('#start').onclick=start;bindProgramControls();return}
const rows=rowsFor(a.day,a.week,a.programId),done=a.entries.filter(e=>e.done).length;
if(review||!rows.length){const pending=a.entries.filter(e=>!e.done&&!e.skipped).length;content.innerHTML=`${programControls()}<p class="eyebrow">${esc(sessionLabel(a))} · WORKOUT REVIEW</p><h2>Ready to finish?</h2><p>${done} completed · ${a.entries.filter(e=>e.skipped).length} skipped${pending?` · ${pending} unfinished`:''}</p>${rows.map((r,i)=>`<button class="exercise-row" data-jump="${i}"><span>${esc(r.C)}</span><small>${a.entries[i].done?'Complete':a.entries[i].skipped?'Skipped':'Unfinished'} →</small></button>`).join('')}<button class="primary wide" id="finish" ${pending?'disabled':''}>Finish workout</button>${pending?'<p class="target">Complete or explicitly skip each unfinished exercise before finishing.</p>':''}`;content.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>move(Number(b.dataset.jump)));content.querySelector('#finish').onclick=finish;bindProgramControls();return}
const i=a.index,r=rows[i],e=a.entries[i];
renderSets(a,rows,i,r,e,done);

}
function renderResume(){const a=state.active;content.innerHTML=`${programControls()}<p class="eyebrow">WORKOUT PAUSED</p><h2>${esc(sessionLabel(a))}</h2><p>Your entries and place are saved.</p><button class="primary wide" id="resume">Resume workout</button>`;content.querySelector('#resume').onclick=render;bindProgramControls()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{view=b.dataset.view;render()});
fetch('data.json').then(r=>{if(!r.ok)throw Error('Plan could not load');return r.json()}).then(x=>{data=x;original=Plans.legacy(data);const raw=localStorage.getItem(KEY),old=localStorage.getItem('ft2-flow-v2');if(raw){state=JSON.parse(raw);validate(state)}else{state=Plans.migrateFlow(old?JSON.parse(old):{version:2,nextDay:1,rotation:5,planWeek:1,active:null,history:[]},original);validate(state);const legacy=localStorage.getItem('ft2-journal-v1');if(legacy)mergeLegacy({format:1,logs:JSON.parse(legacy)});}render();if(state.active)renderResume()}).catch(e=>{content.textContent='Could not load saved workouts. Existing storage is untouched. '+e.message;document.querySelectorAll('nav button').forEach(b=>b.disabled=true)});

// Exercise identity is independent of the program/session IDs. A stable
// movement ID is preferred; otherwise require an exact normalized name and
// do not merge conflicting explicit IDs or equipment variants.
const normalizedText=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
function sameMovement(a,b){
 const aId=String(a.movementId??'').trim(),bId=String(b.movementId??'').trim();
 const aName=normalizedText(a.C),bName=normalizedText(b.C);
 // The original FT2 program used its exercise name as the movement ID.
 const aStable=aId&&normalizedText(aId)!==aName;
 const bStable=bId&&normalizedText(bId)!==bName;
 if(aId&&bId&&aId===bId&&(aStable||bStable))return true;
 if(aStable&&bStable)return false;
 if(!aName||aName!==bName)return false;
 const aEquipment=normalizedText(a.F),bEquipment=normalizedText(b.F);
 return !aEquipment||!bEquipment||aEquipment===bEquipment;
}
function loadUnit(unit){
 const value=normalizedText(unit);
 if(/^(lb|lbs|pound|pounds)$/.test(value))return 'lb';
 if(/^(kg|kgs|kilogram|kilograms)$/.test(value))return 'kg';
 return value;
}
// Read history across all programs in recorded-date order. Notes can follow
// the movement across units; numerical loads only follow equivalent units.
function lastExercise(row,{notes=false}={}){
 let latest=null,latestDate='';
 for(const a of state.history){
  const rows=rowsFor(a.day,a.week,a.programId);
  for(let j=0;j<rows.length;j++){
   const e=a.entries[j],prior=rows[j];
   if(!sameMovement(row,prior)||(!notes&&loadUnit(prior.unit)!==loadUnit(row.unit))||!(e.done||e.setLog?.some(t=>t.done)))continue;
   const date=String(e.date||a.date||a.finished||'');
   if(!latest||date>=latestDate){latest=e;latestDate=date}
  }
 }
 return latest;
}
function workingWeights(row){
 const prev=lastExercise(row);
 if(!prev)return 'Not recorded';
 const sets=prev.setLog?.filter(t=>t.done)||[];
 const values=sets.length?sets.map(t=>t.weight):[prev.weight];
 const recorded=values.filter(v=>v!==''&&v!=null);
 if(!recorded.length)return 'Not recorded';
 const unit=row.unit?' '+row.unit:'';
 if(recorded.length===values.length&&recorded.every(v=>String(v)===String(recorded[0])))return String(recorded[0])+unit;
 return values.map(v=>v===''||v==null?'—':String(v)+unit).join(' / ');
}
function timedSeconds(value){
 // Upper end of a prescribed time range; no conversion of distance or reps.
 const match=String(value??'').match(/(?:\d+(?:\.\d+)?\s*[-–—]\s*)?(\d+(?:\.\d+)?)\s*(minutes?|mins?|min|seconds?|secs?|sec|s)\b/i);
 return match?Number(match[1])*(/^m/i.test(match[2])?60:1):null;
}
function estimateMinutes(session){
 if(!session.exercises.length)return 0;
 let seconds=0;
 for(const e of session.exercises){
  const count=e.sets??1;
  const time=timedSeconds(e.reps)||timedSeconds(e.target)||45;
  const rest=/warm.?up/i.test(e.section||'')?30:75;
  seconds+=count*time+Math.max(0,count-1)*rest;
 }
 seconds+=Math.max(0,session.exercises.length-1)*60;
 return Math.max(1,Math.ceil(seconds/60));
}
function workoutPreview(session){
 const rows=rowsFor(state.nextDay,state.planWeek);
 const objective=session.objectives??session.objective;
 const goals=Array.isArray(objective)?objective.filter(v=>typeof v==='string').join(' · '):typeof objective==='string'?objective:'';
 const focus=goals.trim()||session.label.replace(/^Day \d+:\s*/i,'');
 return `<section class="workout-preview" aria-label="Pre-workout preview"><h3>Workout preview</h3><div class="preview-summary"><div><span>Training objective</span><strong>${esc(focus)}</strong></div><div><span>Estimated duration</span><strong>${rows.length?'~'+estimateMinutes(session)+' min':'Rest day'}</strong></div></div>${rows.length?`<p class="preview-estimate">Estimate includes sets, rest between sets and equipment changes.</p><ol class="preview-exercises">${rows.map(r=>`<li><div class="preview-exercise-name">${esc(r.C)}</div>${r.B?`<span class="preview-section">${esc(r.B)}</span>`:''}<div class="preview-exercise-detail"><span>Plan</span><strong>${esc(r.D)} ${r.D===1?'set':'sets'}${r.E?' × '+esc(r.E):''}</strong></div>${r.target&&r.target!==r.D+' sets × '+r.E&&r.target!==r.E?`<p class="preview-target">${esc(r.target)}</p>`:''}<div class="preview-exercise-detail"><span>Previous load</span><strong>${esc(workingWeights(r))}</strong></div></li>`).join('')}</ol>`:'<p>No exercises prescribed for this session.</p>'}</section>`;
}
function prepareSets(e,r){if(e.setLog)return;const prev=lastExercise(r);const previousSets=prev?.setLog?.filter(t=>t.done)||[];const count=Math.max(1,Math.min(1000,Number(e.sets)||Number(r.D)||1));e.setLog=Array.from({length:count},(_,j)=>({reps:e.reps??r.E??'',weight:e.weight!==''?e.weight:(previousSets[j]?.weight??previousSets.at(-1)?.weight??prev?.weight??''),effort:'',done:!!e.done}));e.setIndex=0;}
function carryWeight(e,value){e.setLog[e.setIndex].weight=value;for(let j=e.setIndex+1;j<e.setLog.length;j++)if(!e.setLog[j].done)e.setLog[j].weight=value}
function renderSets(a,rows,i,r,e,done){
prepareSets(e,r);if(e.effort===''||e.effort==null)e.effort='6';const pending=e.setLog.findIndex(t=>!t.done);e.setIndex=pending<0?e.setLog.length-1:pending;const j=e.setIndex,t=e.setLog[j],prev=lastExercise(r);const oldWeight=prev?.setLog?.filter(x=>x.done)[j]?.weight??prev?.setLog?.filter(x=>x.done).at(-1)?.weight??prev?.weight;
content.innerHTML=`${programControls()}<div class="session-line"><span>${esc(sessionLabel(a))} · Exercise ${i+1} of ${rows.length}</span><button id="pause">Pause</button></div><article class="focus-card"><span class="eyebrow">${esc(r.B)} · SET ${j+1} OF ${e.setLog.length}${t.done?' · COMPLETE':''}</span><h2>${esc(r.C)}</h2><p class="target">Plan: ${esc(r.target||`${r.D} sets × ${r.E}`)}</p><div class="set-tabs" aria-label="Choose set">${e.setLog.map((x,n)=>`<span class="set-marker" aria-current="${n===j?'step':'false'}">${n+1}${x.done?' ✓':''}</span>`).join('')}</div>${oldWeight!==undefined&&oldWeight!==''?`<p class="previous">Last session: ${esc(oldWeight)} ${esc(r.unit)}</p>`:'<p class="target">No previous weight recorded. Enter your starting weight.</p>'}<div class="set-fields">${field('reps','Reps / time',t.reps,'text')}<div>${field('weight',r.unit?`Load (${esc(r.unit)})`:'Load (optional)',t.weight)}<button id="increase" class="increase" ${t.weight===''||!r.loadStep?'disabled':''}>${r.loadStep?'+'+esc(r.loadStep)+' '+esc(r.unit):'Enter load manually'}</button></div></div><label class="exercise-effort">Exercise effort (1–10)<select id="exercise-effort">${e.effort!==''&&!Number.isInteger(Number(e.effort))?`<option selected value="${esc(e.effort)}">${esc(e.effort)} (recorded)</option>`:''}${Array.from({length:10},(_,n)=>`<option value="${n+1}" ${Number(e.effort)===n+1?'selected':''}>${n+1}</option>`).join('')}</select></label><label class="notes">Notes<textarea id="exercise-notes" rows="2" placeholder="Anything to remember next time?">${esc(e.notes)}</textarea></label><details><summary>Exercise setup</summary><p>${esc(r.F)} · ${esc(r.G)}</p><p>${esc(r.H)}</p></details><details><summary>Adjust number of sets</summary><label>Sets planned<input id="set-count" type="number" min="1" max="1000" step="1" value="${e.setLog.length}"></label></details></article><div class="flow-actions"><button id="back" ${j===0&&i===0?'disabled':''}>Back</button><button class="primary" id="complete-set">${i===rows.length-1&&e.setLog.every((x,n)=>x.done||n===j)?'Next · review workout':'Next'}</button></div><div class="secondary-actions"><button id="skip">Skip exercise</button><button id="list">Exercise list</button><button id="restart-exercise">Restart exercise</button></div><p class="target session-date">Today · ${today()} · Saves automatically</p>`;
const weight=content.querySelector('[data-field="weight"]');
weight.oninput=()=>{if(!weight.checkValidity())return;carryWeight(e,weight.value);content.querySelector('#increase').disabled=weight.value===''||!r.loadStep;save()};
content.querySelector('[data-field="reps"]').oninput=ev=>{t.reps=ev.target.value;save()};
content.querySelector('#increase').onclick=()=>{if(!valid()||weight.value===''||!r.loadStep)return;carryWeight(e,String(Number(weight.value)+r.loadStep));save();render()};

content.querySelector('#exercise-effort').onchange=ev=>{e.effort=ev.target.value;save()};
content.querySelector('#exercise-notes').oninput=ev=>{e.notes=ev.target.value;save()};
content.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{if(valid()){e.setIndex=Number(b.dataset.set);save();render()}});
content.querySelector('#set-count').onchange=ev=>{if(!ev.target.checkValidity()){ev.target.reportValidity();return}const count=Number(ev.target.value);if(e.setLog.slice(count).some(x=>x.done)){ev.target.value=e.setLog.length;status.textContent='Completed sets are kept. Only unused sets can be removed.';return}while(e.setLog.length<count)e.setLog.push({reps:r.E??'',weight:t.weight,effort:'',done:false});e.setLog.length=count;e.sets=String(count);e.setIndex=Math.min(j,count-1);e.done=false;save();render()};
content.querySelector('#complete-set').onclick=()=>{if(!valid())return;if(t.done){if(i<rows.length-1)move(i+1);else{review=true;render()}return}if(!String(t.reps).trim()){status.textContent='Enter the reps or time for this set.';return}t.done=true;e.skipped=false;a.date=today();e.done=false;e.sets=String(e.setLog.length);e.reps=t.reps;e.weight=t.weight;if(!e.setLog.every(x=>x.done)){const next=e.setLog.findIndex((x,n)=>n>j&&!x.done);e.setIndex=next<0?e.setLog.findIndex(x=>!x.done):next;save();render()}else{e.done=true;if(i<rows.length-1)move(i+1);else{review=true;save();render()}}};
content.querySelector('#restart-exercise').onclick=()=>{e.setLog.forEach(x=>x.done=false);e.done=false;e.skipped=false;e.setIndex=0;save();render()};
content.querySelector('#back').onclick=()=>{if(!valid())return;if(j>0){e.setIndex=j-1;save();render()}else move(i-1)};
content.querySelector('#skip').onclick=()=>{e.skipped=true;e.done=false;if(i<rows.length-1)move(i+1);else{review=true;save();render()}};
content.querySelector('#list').onclick=()=>{if(valid()){review=true;save();render()}};
content.querySelector('#pause').onclick=()=>{if(valid()){save();renderResume()}};bindProgramControls();
}

function validate(s){if(!s||s.version!==3||!Array.isArray(s.programs)||!s.programs.length||!Array.isArray(s.history)||!Array.isArray(s.legacyImports))throw Error('Invalid backup');s.programs.forEach(Plans.validate);if(new Set(s.programs.map(p=>p.id)).size!==s.programs.length)throw Error('Duplicate program IDs');const p=s.programs.find(p=>p.id===s.programId);if(!p||!Number.isInteger(s.nextDay)||s.nextDay<1||s.nextDay>p.sessions.length+1)throw Error('Invalid starting point');if(s.sequence&&(!Array.isArray(s.sequence)||new Set(s.sequence).size!==s.sequence.length||s.sequence.some(id=>!p.sessions.some(a=>a.id===id))))throw Error('Invalid order');for(const a of [...s.history,...(s.active?[s.active]:[])]){const p=s.programs.find(p=>p.id===a.programId),n=p?.sessions.findIndex(x=>x.id===a.sessionId),session=p?.sessions[n];if(!session||a.day!==n+1||!Array.isArray(a.entries)||a.entries.length!==session.exercises.length||!Number.isInteger(a.index)||a.index<0||a.index>=Math.max(1,a.entries.length)||typeof a.date!=='string')throw Error('History does not match program');if(a===s.active&&a.programId!==s.programId)throw Error('Active program mismatch');for(const[i,e]of a.entries.entries()){if(!e||e.exerciseId!==session.exercises[i].id||typeof e.done!=='boolean'||typeof e.skipped!=='boolean'||['sets','reps','weight','effort','notes'].some(k=>!['string','number'].includes(typeof e[k])||typeof e[k]==='number'&&!Number.isFinite(e[k])))throw Error('Invalid exercise record');if(e.setLog&&(!Array.isArray(e.setLog)||!e.setLog.length||e.setLog.length>1000||!Number.isInteger(e.setIndex)||e.setIndex<0||e.setIndex>=e.setLog.length||e.setLog.some(t=>!t||typeof t.done!=='boolean'||!['string','number'].includes(typeof t.reps)||!['string','number'].includes(typeof t.weight))))throw Error('Invalid set record')}}return s}
function downloadBackup(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({format:3,state},null,2)],{type:'application/json'}));a.download=`workout-full-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function mergeLegacy(x){let count=0;for(const a of Plans.history1(x,original))if(!state.legacyImports.includes(a.importKey)){state.history.push(a);state.legacyImports.push(a.importKey);count++}return count}
function prepareImport(x){const draft=JSON.parse(JSON.stringify(state));if(x.format===1){if(!draft.programs.some(p=>p.id===original.id))draft.programs.push(original);for(const a of Plans.history1(x,original))if(!draft.legacyImports.includes(a.importKey)){draft.history.push(a);draft.legacyImports.push(a.importKey)}return validate(draft)}const incoming=x.format===2?Plans.migrateFlow(x.state,original):x.format===3?x.state:null;validate(incoming);const fresh=!draft.active&&!draft.history.length&&!draft.legacyImports.length&&draft.programs.length===1&&draft.programId===original.id&&draft.nextDay===1;for(const p of incoming.programs){const old=draft.programs.find(a=>a.id===p.id);if(old&&JSON.stringify(old)!==JSON.stringify(p))throw Error('Conflicting program ID');if(!old)draft.programs.push(p)}const known=new Set(draft.history.map(a=>JSON.stringify(a)));for(const a of incoming.history){if(a.importKey&&draft.legacyImports.includes(a.importKey))continue;const serialized=JSON.stringify(a);if(!known.has(serialized)){draft.history.push(a);known.add(serialized);if(a.importKey)draft.legacyImports.push(a.importKey)}}if(incoming.active){if(draft.active&&JSON.stringify(draft.active)!==JSON.stringify(incoming.active))throw Error('Both backups have different active workouts. Finish or export the current workout first.');if(!draft.active){draft.active=incoming.active;draft.programId=incoming.programId;draft.nextDay=incoming.nextDay;draft.sequence=incoming.sequence}}else if(fresh){draft.programId=incoming.programId;draft.nextDay=incoming.nextDay;draft.sequence=incoming.sequence;draft.planWeek=incoming.planWeek;draft.rotation=incoming.rotation}return validate(draft)}
function renderBackup(){content.innerHTML=`<h2>Programs & Backup</h2><p>Workouts save on this device. Export before moving devices or clearing browser data.</p><article><button class="primary" id="export">Export all programs & progress</button><h3>Import existing workout records</h3><p>Choose a JSON backup or a Workout-Progress-Import.json file. Its preview appears automatically; then tap Import these records.</p><label>Choose records file<input id="restore" type="file"></label><p id="selected-record-file" aria-live="polite">Select the extracted JSON file, not the ZIP archive.</p><button id="retry-records-file" disabled>Read selected file again</button><p>Supports spreadsheet history, older flow backups and full backups. Preview before merging. Existing workouts stay intact.</p><label>Alternative: paste records JSON<textarea id="records-json" rows="6"></textarea></label><button id="check-records" disabled>Preview pasted JSON</button><div id="restore-preview" role="status" aria-live="polite"></div></article><article><h3>Add a new program</h3><p>Paste JSON or choose a JSON file. Email prose must first be converted to the example format. Use a new program ID for a revised plan. Matching exercises automatically reuse their most recent notes and compatible working weights from earlier programs. Existing programs and history stay intact.</p><a href="example-program.json" download>Download example JSON</a><label>Program JSON<textarea id="program-json" rows="8"></textarea></label><button id="check-program">Check & preview</button><label>Program file<input id="program-file" type="file" accept=".json,application/json"></label><div id="program-preview"></div></article>`;content.querySelector('#export').onclick=downloadBackup;bindRecordImport();const preview=text=>{try{const p=Plans.validate(JSON.parse(text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'')));if(state.programs.some(a=>a.id===p.id))throw Error('Program ID exists. Use a new ID for a revised program.');content.querySelector('#program-preview').innerHTML=`<p>${esc(p.name)} · ${p.sessions.length} sessions · ${p.sessions.reduce((n,s)=>n+s.exercises.length,0)} exercises</p><button id="add-program">Add program</button>`;content.querySelector('#add-program').onclick=()=>{state.programs.push(p);if(!state.active){state.programId=p.id;state.nextDay=1;state.sequence=p.sessions.map(s=>s.id)}save();render();status.textContent=state.active?'Program added. Return to Workout and use Switch program. Switching requires confirmation to cancel the unfinished workout.':'Program added. Matching exercises will carry forward notes and compatible working weights. Choose Workout to start.'}}catch(e){content.querySelector('#program-preview').textContent=e.message}};content.querySelector('#check-program').onclick=()=>preview(content.querySelector('#program-json').value);content.querySelector('#program-file').onchange=async ev=>{if(ev.target.files[0])preview(await ev.target.files[0].text())}}


function previewRecords(text){
 const target=content.querySelector('#restore-preview');
 target.textContent='';
 try{
  const parsed=parseImportJSON(text);
  const draft=prepareImport(parsed),base=JSON.stringify(state);
  const added=draft.history.slice(state.history.length),records=added.reduce((n,a)=>n+a.entries.filter(e=>e.done||e.date||e.weight!==''||e.reps!==''||e.notes!=='').length,0),completed=added.reduce((n,a)=>n+a.entries.filter(e=>e.done).length,0);
  const dates=added.map(a=>a.date).filter(Boolean).sort();
  const hasChanges=JSON.stringify(draft)!==base;
  target.innerHTML=`<p><strong>${records} exercise records</strong> in ${added.length} sessions to add · ${completed} marked complete.</p>${dates.length?`<p>Recorded dates: ${esc(dates[0])} to ${esc(dates.at(-1))}</p>`:''}<p>Existing workouts are retained. On a fresh installation, a full backup also restores the saved starting point. Reimporting identical records adds no duplicates.</p>${hasChanges?'<button id="merge-backup" class="primary">Import these records</button>':'<p>These records are already imported. No changes needed.</p>'}`;
  if(hasChanges)target.querySelector('#merge-backup').onclick=()=>{
   if(JSON.stringify(state)!==base){target.textContent='Your saved workouts changed. Preview the file again before importing.';return}
   const previous=state;state=draft;
   if(!save()){state=previous;target.textContent='Import could not be saved. Existing records are unchanged. Export a backup and free browser storage before trying again.';return}
   render();status.textContent=`Imported ${records} exercise records. Existing workouts retained.`;
  };
 }catch(e){target.textContent='Could not import this file. '+(e.message||'Use a workout records JSON file.');}
}
// Validate all file bytes before handing the text to the import preview.
function parseImportJSON(text){
 const clean=String(text??'').trim().replace(/^\uFEFF/,'').replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
 if(!clean)throw Error('No JSON received. Choose a records file or paste JSON first.');
 return JSON.parse(clean);
}
function readWithFileReader(blob,method='readAsArrayBuffer'){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('FileReader could not read the file'));
  reader.onabort=()=>reject(Error('FileReader was interrupted'));
  reader[method](blob);
 });
}
async function readImportJSON(file){
 const size=file.size,attempts=[];
 if(!size)throw Error('The selected file is empty. Download the JSON again.');
 const fromBytes=buffer=>{
  const bytes=new Uint8Array(buffer);
  if(bytes.byteLength!==size)throw Error('Received '+bytes.byteLength+' of '+size+' bytes');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 };
 const fromText=text=>{
  const bytes=new TextEncoder().encode(text).length;
  // UTF-8 text readers may remove the optional three-byte BOM.
  if(bytes!==size&&bytes+3!==size)throw Error('Received '+bytes+' of '+size+' UTF-8 bytes');
  return text;
 };
 const readers=[
  ['FileReader',async()=>fromBytes(await readWithFileReader(file))],
  ['ArrayBuffer',async()=>fromBytes(await file.arrayBuffer())],
  ['Chunked FileReader',async()=>{
   const bytes=new Uint8Array(size),chunkSize=32*1024;
   for(let offset=0;offset<size;offset+=chunkSize){
    const end=Math.min(size,offset+chunkSize),chunk=new Uint8Array(await readWithFileReader(file.slice(offset,end)));
    if(chunk.length!==end-offset)throw Error('Incomplete chunk at byte '+offset+' ('+chunk.length+'/'+(end-offset)+')');
    bytes.set(chunk,offset);
   }
   return fromBytes(bytes.buffer);
  }],
  ['Text FileReader',async()=>fromText(await readWithFileReader(file,'readAsText'))],
  ['File text',async()=>fromText(await file.text())]
 ];
 for(const [name,read] of readers){
  try{const text=await read();try{parseImportJSON(text)}catch{throw Error('JSON is incomplete or invalid after reading')};return text}
  catch(e){attempts.push(name+': '+(e?.message||'read failed'))}
 }
 throw Error('Could not read a complete JSON file ('+size+' bytes expected). '+attempts.join('; ')+'. Ensure the JSON is downloaded in Files and try again.');
}
function bindRecordImport(){
 const pasted=content.querySelector('#records-json'),check=content.querySelector('#check-records'),target=content.querySelector('#restore-preview');
 const picker=content.querySelector('#restore'),selectedLabel=content.querySelector('#selected-record-file'),retry=content.querySelector('#retry-records-file');
 let selectedFile=null,request=0;
 check.disabled=!pasted.value?.trim();
 pasted.oninput=()=>{check.disabled=!pasted.value.trim()};
 check.onclick=()=>{if(!pasted.value?.trim())return;++request;previewRecords(pasted.value)};
 const readChosenFile=async file=>{
  const turn=++request;
  target.textContent='';
  if(!file)return;
  selectedLabel.textContent='Selected: '+file.name+' ('+file.size+' bytes)';
  target.textContent='Reading file…';
  retry.disabled=true;
  const current=()=>turn===request&&view==='backup'&&content.querySelector('#restore-preview')===target;
  try{const text=await readImportJSON(file);if(current())previewRecords(text)}
  catch(e){if(current())target.textContent=e.message||'Could not read this file. Choose it again.'}
  finally{if(current())retry.disabled=false}
 };
 // Do not clear the picker value: iOS file providers may depend on its
 // continued selection while the asynchronous file readers are running.
 picker.onchange=async ev=>{
  selectedFile=ev.target.files?.[0]??null;
  if(!selectedFile){++request;target.textContent='';selectedLabel.textContent='Select the extracted JSON file, not the ZIP archive.';retry.disabled=true;return}
  await readChosenFile(selectedFile);
 };
 retry.onclick=()=>{if(selectedFile)return readChosenFile(selectedFile)};
}
