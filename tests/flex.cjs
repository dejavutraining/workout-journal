process.chdir(require('path').join(__dirname,'..'));
const fs=require('fs'),vm=require('vm'),assert=require('assert'),Plans=require('../plan-core.js');const data=JSON.parse(fs.readFileSync('data.json','utf8'));const p=Plans.legacy(data);
assert.equal(p.sessions.length,50);assert.equal(p.sessions[15].id,'w4-d1');
const old={version:2,nextDay:1,rotation:3,planWeek:4,history:[],active:{day:1,week:4,index:0,date:'2026-10-25',entries:data[0].rows.filter(r=>Number(r.A)===4).map((r,i)=>({sets:'3',reps:'10',weight:'25',effort:'6',notes:'keep',done:false,skipped:false,...(i===0?{setIndex:1,setLog:[{reps:'10',weight:'25',effort:'',done:true},{reps:'10',weight:'30',effort:'',done:false},{reps:'10',weight:'30',effort:'',done:false}]}:{})}))}};
const migrated=Plans.migrateFlow(old,p);assert.equal(migrated.nextDay,16);assert.equal(migrated.active.entries[0].setLog[0].done,true);assert.equal(migrated.sequence.length,30);
const nodes=new Map();const make=()=>({innerHTML:'',textContent:'',value:'',disabled:false,setAttribute(){},querySelector(k){if(k==='input:invalid')return null;if(!nodes.has(k))nodes.set(k,make());return nodes.get(k)},querySelectorAll(){return []},checkValidity(){return true}});const content=make(),status=make(),storage=new Map();storage.set('ft2-flow-v2',JSON.stringify(old));const context={ExerciseVisuals:require('../exercise-visuals.js'),Plans,console,document:{querySelector:k=>k==='#content'?content:status,querySelectorAll:()=>[],createElement:make},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:()=>new Promise(()=>{}),window:{scrollTo(){}},URL:{createObjectURL(){return 'blob:test'},revokeObjectURL(){}},Blob,setTimeout};vm.createContext(context);vm.runInContext(fs.readFileSync('app.js','utf8'),context);context.migrated=migrated;context.p=p;context.originalData=data;const run=s=>vm.runInContext(s,context);
run('data=originalData;original=p;state=migrated;validate(state);render()');assert(content.innerHTML.includes('SET 2 OF 3'));run('save()');assert(storage.has('workout-flow-v3'));assert.equal(JSON.parse(storage.get('ft2-flow-v2')).planWeek,4);
// Each Next completes exactly one unfinished set and keeps existing weights.
nodes.get('#complete-set').onclick();assert(content.innerHTML.includes('SET 3 OF 3'));assert.equal(run('state.active.index'),0);nodes.get('#complete-set').onclick();assert.equal(run('state.active.index'),1);assert.equal(run('state.active.entries[0].setLog[0].weight'),'25');assert.equal(run('state.active.entries[0].setLog[2].weight'),'30');
const imported={format:1,logs:{'1-18':{J:'2026-10-20',K:'Yes',L:3,M:10,N:45,O:6.5,R:'Preserve note'}}};context.imported=imported;run('state=prepareImport(imported);validate(state)');assert.equal(run('state.history.reduce((n,a)=>n+a.entries.filter(e=>e.done).length,0)'),1);const before=run('state.history.length');run('state=prepareImport(imported)');assert.equal(run('state.history.length'),before);assert.equal(run('state.active.entries[0].notes'),'keep');
context.q={schemaVersion:1,id:'future',name:'Future',sessions:[{id:'cardio',label:'Timed cardio',exercises:[{id:'walk',name:'Walk',target:'20 minutes',reps:'20 min'}]},{id:'rest',label:'Recovery',exercises:[]},{id:'lift',label:'Strength',exercises:[{id:'squat',name:'Squat',sets:2,reps:'8',unit:'kg',loadStep:2.5}]}]};
run('Plans.validate(q);state.active=null;state.programs.push(q);state.programId=q.id;state.nextDay=1;state.sequence=q.sessions.map(s=>s.id);start()');assert(content.innerHTML.includes('20 minutes'));assert(!content.innerHTML.includes('+5 lb'));run('state.active=null;state.nextDay=2;start()');assert(content.innerHTML.includes('Ready to finish?'));run('finish()');assert.equal(run('state.nextDay'),3);run('start()');assert(content.innerHTML.includes('+2.5 kg'));assert(content.innerHTML.includes('Load (kg)'));assert.equal(run('lastExercise(rowsFor(3,1)[0])'),null);
const full=run('JSON.parse(JSON.stringify({format:3,state}))');context.full=full;run('validate(full.state);state=prepareImport(full);validate(state)');assert.equal(run('state.history.length'),before+1);
assert.throws(()=>Plans.validate({...p,sessions:[p.sessions[0],p.sessions[0]]}));run("const broken=JSON.parse(JSON.stringify(state));broken.active.entries[0].exerciseId='wrong';try{validate(broken);throw Error('accepted bad record')}catch(e){if(e.message==='accepted bad record')throw e}");
console.log('PASS: week 4 migration, active per-set preservation, one Next per set, spreadsheet import, repeat-import deduplication, flexible sessions, rest days, kg controls, program isolation, full backup round-trip and invalid references.');

// Import preview, safe confirmation, repeated import, and storage-failure handling.
context.freshRecords={format:1,logs:{'1-18':{J:'2026-10-24',K:'Yes',L:3,M:10,N:50,R:'import test'}}};
run("view='backup';render();previewRecords(JSON.stringify(freshRecords))");assert(nodes.get('#restore-preview').innerHTML.includes('1 exercise records'));
const oldCount=run('state.history.length');nodes.get('#merge-backup').onclick();assert.equal(run('state.history.length'),oldCount+1);
run('previewRecords(JSON.stringify(freshRecords))');assert(nodes.get('#restore-preview').innerHTML.includes('already imported'));
run("previewRecords('{bad json')");assert(nodes.get('#restore-preview').textContent.startsWith('Could not import'));
context.failRecords={format:1,logs:{'1-18':{J:'2026-10-23',K:'Yes',N:55}}};run('previewRecords(JSON.stringify(failRecords))');
const prior=run('JSON.stringify(state)');context.localStorage.setItem=()=>{throw Error('full')};nodes.get('#merge-backup').onclick();assert.equal(run('JSON.stringify(state)'),prior);assert(nodes.get('#restore-preview').textContent.includes('could not be saved'));
console.log('PASS: record preview, confirm import, duplicate protection, invalid JSON and rollback on storage failure.');

// Preview and notes use the latest recorded session, not the last imported record.
context.localStorage.setItem=(k,v)=>storage.set(k,v);
run(`state=Plans.migrateFlow({version:2,nextDay:1,rotation:5,planWeek:1,active:null,history:[]},p);
const record=(day,date,notes,weights,done=true)=>({programId:p.id,sessionId:p.sessions[day-1].id,day,week:1,date,index:0,finished:date,entries:p.sessions[day-1].exercises.map((r,i)=>({exerciseId:r.id,sets:'3',reps:'8',weight:i===0?String(weights.at(-1)??''):'',effort:'6',notes:i===0?notes:'',done:i===0&&done,skipped:!done,...(i===0&&done?{setIndex:0,setLog:weights.map(weight=>({reps:'8',weight,done:true}))}:{})}))});
state.history=[record(1,'2026-12-20','Latest <note>',['15','20']),record(6,'2026-12-10','Older',['10']),record(1,'2026-12-22','Skipped',['99'],false)];
const historicalJSON=JSON.stringify(state.history),programJSON=JSON.stringify(state.programs);
view='workout';render()`);
assert(content.innerHTML.includes('Workout preview'));
assert(content.innerHTML.includes('Squat + Horizontal Push/Pull'));
assert(content.innerHTML.includes('1 set × 8'));
assert(content.innerHTML.includes('15 lb / 20 lb'));
assert(content.innerHTML.includes('Not recorded'));
assert(content.innerHTML.includes('Estimated duration'));
assert.equal(run('JSON.stringify(state.history)'),run('historicalJSON'));
assert.equal(run('state.active'),null);
nodes.get('#start').onclick();
assert.equal(run('state.active.entries[0].notes'),'Latest <note>');
assert(content.innerHTML.includes('Latest &lt;note&gt;'));
assert(content.innerHTML.includes('Bench behind you inside Smith path'));
assert(!content.innerHTML.includes('<img'));
assert.equal(run('state.active.entries[0].setLog[0].weight'),'15');
nodes.get('#exercise-notes').oninput({target:{value:'Updated for this workout'}});
assert.equal(run('state.active.entries[0].notes'),'Updated for this workout');
run('state=JSON.parse(localStorage.getItem(KEY));validate(state);render()');
assert(content.innerHTML.includes('Updated for this workout'));
nodes.get('#exercise-notes').oninput({target:{value:''}});
run('state=JSON.parse(localStorage.getItem(KEY));render()');
assert.equal(run('state.active.entries[0].notes'),'');
assert.equal(run('JSON.stringify(state.history)'),run('historicalJSON'));
assert.equal(run('JSON.stringify(state.programs)'),run('programJSON'));
run("state.active=null;state.history.push(record(1,'2026-12-23','',['0']));render()");
assert(content.innerHTML.includes('0 lb'));
run('start()');assert.equal(run('state.active.entries[0].notes'),'');
assert.equal(run("timedSeconds('30–45 sec')"),45);
assert.equal(run("estimateMinutes({exercises:[{sets:1,reps:'20 minutes'}]})"),20);
assert.equal(run('estimateMinutes({exercises:[]})'),0);
run("state.active=null;state.programs.push(q);state.programId=q.id;state.nextDay=1;state.sequence=q.sessions.map(s=>s.id);render()");
assert(content.innerHTML.includes('~20 min'));
assert(content.innerHTML.includes('Timed cardio'));
run('state.nextDay=2;render()');assert(content.innerHTML.includes('Rest day'));assert(content.innerHTML.includes('No exercises prescribed'));
run('state.nextDay=4;render()');assert(!content.innerHTML.includes('Workout preview'));
console.log('PASS: pre-workout preview, dated history lookup, previous per-set weights, note carry-forward and editing, clearing and reload, unchanged history/programs, written setup without images, timed sessions, rest days and program completion.');

// Revised programs inherit exercise continuity, but never migrate old records.
run(`state.history.push(record(1,'2026-12-24','New cycle reference',['15','20']),record(1,'2026-12-01','Imported older',['99']));
const firstExercise=p.sessions[0].exercises[0];
const revised={schemaVersion:1,id:'ft2-revised',name:'FT2 revised',sessions:[{id:'new-day',label:'New cycle',exercises:[
 {id:'new-row',name:firstExercise.name.toUpperCase(),movementId:'box-squat-pattern',equipment:firstExercise.equipment,unit:'lbs',sets:3,reps:'9'},
 {id:'kg-row',name:firstExercise.name,movementId:'box-squat-pattern',equipment:firstExercise.equipment,unit:'kg',sets:1,reps:'8'},
 {id:'other',name:'Other exercise',unit:'lb',sets:1,reps:'10'}
]}]};
state.active=null;view='backup';render();
const beforeRevision=JSON.stringify(state.history),beforePrograms=JSON.stringify(state.programs);
`);
assert(content.innerHTML.includes('Matching exercises automatically reuse'));
content.querySelector('#program-json').value=run('JSON.stringify(revised)');
nodes.get('#check-program').onclick();
assert(nodes.get('#program-preview').innerHTML.includes('FT2 revised'));
nodes.get('#add-program').onclick();
assert.equal(run('state.programId'),'ft2-revised');
assert.equal(run('JSON.stringify(state.programs.slice(0,-1))'),run('beforePrograms'));
run("view='workout';render()");
assert(content.innerHTML.includes('15 lbs / 20 lbs'));
assert.equal(run('lastExercise(rowsFor(1,1)[1])'),null);
assert.equal(run('lastExercise(rowsFor(1,1)[1],{notes:true}).notes'),'New cycle reference');
assert.equal(run('lastExercise(rowsFor(1,1)[2])'),null);
nodes.get('#start').onclick();
assert.equal(run('state.active.entries[0].notes'),'New cycle reference');
assert.equal(run('state.active.entries[1].notes'),'New cycle reference');
assert.equal(run('state.active.entries[2].notes'),'');
assert.equal(run('state.active.entries[0].setLog.map(t=>t.weight).join("," )'),'15,20,20');
assert(content.innerHTML.includes('3 sets × 9'));
nodes.get('#exercise-notes').oninput({target:{value:'Current cycle only'}});
assert.equal(run('JSON.stringify(state.history)'),run('beforeRevision'));
assert.equal(run('state.history.every(a=>a.programId!==revised.id)'),true);
run('save();state=JSON.parse(localStorage.getItem(KEY));validate(state);render()');
assert.equal(run('state.active.entries[0].notes'),'Current cycle only');
assert.equal(run('JSON.stringify(state.history)'),run('beforeRevision'));
// Stable IDs can follow an exercise rename; different explicit IDs and equipment cannot.
assert.equal(run("sameMovement({C:'Renamed pattern',movementId:'box-squat-pattern'},{C:'Original pattern',movementId:'box-squat-pattern'})"),true);
assert.equal(run("sameMovement({C:'Squat',movementId:'smith-squat'},{C:'Squat',movementId:'cable-squat'})"),false);
assert.equal(run("sameMovement({C:'Squat',F:'Smith bar'},{C:'Squat',F:'Cable'})"),false);
assert.equal(run("sameMovement({C:'Squat',F:'Smith bar',movementId:'Squat'},{C:'Squat',F:'Cable',movementId:'Squat'})"),false);
assert.equal(run("sameMovement({C:'  Box  squat '},{C:'box squat'})"),true);
// More recent performance in another program is now authoritative, including an empty note.
run(`const completedRevision={...state.active,date:'2026-12-25',finished:'2026-12-25',entries:state.active.entries.map((e,i)=>({...e,done:i===0,skipped:i!==0,notes:i===0?'':'',weight:i===0?'25':'',setLog:i===0?[{reps:'9',weight:'25',done:true}]:undefined,setIndex:i===0?0:undefined}))};
state.history.push(completedRevision);state.active=null;state.programId=p.id;state.nextDay=1;state.sequence=p.sessions.map(s=>s.id);render()`);
assert.equal(run('lastExercise(rowsFor(1,1)[0]).weight'),'25');
assert.equal(run('lastExercise(rowsFor(1,1)[0],{notes:true}).notes'),'');
assert(content.innerHTML.includes('25 lb'));
console.log('PASS: revised program import, cross-program preview and prefill, latest performance in either program, exact names and stable IDs, equipment/ID conflicts, unit safety, editable independent notes and unchanged old program history.');

// The current program can be changed without manufacturing completed workouts.
context.window.confirm=()=>false;
run("state=Plans.migrateFlow({version:2,nextDay:1,rotation:5,planWeek:1,active:null,history:[]},p);state.programs.push(q);state.history.push(record(1,'2026-12-20','Keep previous notes',['15']));view='workout';render()");
const switchHistory=run('JSON.stringify(state.history)'),switchPrograms=run('JSON.stringify(state.programs)');
assert(content.innerHTML.indexOf('id="program-select"')<content.innerHTML.indexOf('Workout preview'));
run('start()');nodes.get('#complete-set').onclick();
const activeBefore=run('JSON.stringify(state)');
const declined={target:{value:'future'}};
nodes.get('#program-select').onchange(declined);
assert.equal(declined.target.value,p.id);assert.equal(run('JSON.stringify(state)'),activeBefore);
nodes.get('#cancel-workout').onclick();assert.equal(run('JSON.stringify(state)'),activeBefore);
context.window.confirm=()=>true;
context.localStorage.setItem=()=>{throw Error('full')};
nodes.get('#cancel-workout').onclick();assert.equal(run('JSON.stringify(state)'),activeBefore);
nodes.get('#program-select').onchange({target:{value:'future'}});assert.equal(run('JSON.stringify(state)'),activeBefore);
context.localStorage.setItem=(k,v)=>storage.set(k,v);
run('renderResume()');assert(content.innerHTML.includes('id="cancel-workout"'));
nodes.get('#cancel-workout').onclick();assert.equal(run('state.active'),null);assert.equal(run('state.nextDay'),1);
assert.equal(run('JSON.stringify(state.history)'),switchHistory);
run('start();review=true;render()');assert(content.innerHTML.includes('id="program-select"'));
nodes.get('#program-select').onchange({target:{value:'future'}});
assert.equal(run('state.active'),null);assert.equal(run('state.programId'),'future');assert.equal(run('state.nextDay'),1);
assert.equal(run('JSON.stringify(state.history)'),switchHistory);assert.equal(run('JSON.stringify(state.programs)'),switchPrograms);
run("state=JSON.parse(localStorage.getItem(KEY));validate(state);view='progress';render()");
assert(content.innerHTML.includes('All programs'));assert(content.innerHTML.includes('Original FT2 program'));
assert(content.innerHTML.includes('<strong>1</strong>Workouts finished'));
nodes.get('#history-program').onchange({target:{value:'future'}});
assert(content.innerHTML.includes('<strong>0</strong>Workouts finished'));
nodes.get('#history-program').onchange({target:{value:p.id}});
assert(content.innerHTML.includes('<strong>1</strong>Workouts finished'));
assert.equal(run('state.programId'),'future');
nodes.get('#history-program').onchange({target:{value:''}});
assert(content.innerHTML.includes('<strong>1</strong>Workouts finished'));
assert.equal(run('JSON.stringify(state.history)'),switchHistory);
console.log('PASS: visible selector on ready, active, review and paused screens; confirmation, declined and failed saves, cancel and switch without history entries, persistence, all-program history and independent filters.');

// Mobile import: empty pasted-text button must not replace the file preview.
// Full backup of a fresh installation restores the saved starting point.
(async()=>{
 context.TextEncoder=TextEncoder;context.TextDecoder=TextDecoder;
 const saved=Plans.migrateFlow({version:2,nextDay:2,rotation:5,planWeek:6,active:null,history:[]},p);
 context.saved=JSON.parse(JSON.stringify(saved));
 run("state=Plans.migrateFlow({version:2,nextDay:1,rotation:5,planWeek:1,active:null,history:[]},p);view='backup';render()");
 assert(nodes.get('#check-records').disabled);
 assert(content.innerHTML.includes('Preview pasted JSON'));
 assert(content.innerHTML.includes('preview appears automatically'));
 nodes.get('#restore-preview').textContent='A valid file preview';
 nodes.get('#check-records').onclick();
 assert.equal(nodes.get('#restore-preview').textContent,'A valid file preview');
 assert.equal(run("prepareImport({format:3,state:saved}).nextDay"),saved.nextDay);
 run("state.nextDay=2");
 assert.equal(run("prepareImport({format:3,state:saved}).nextDay"),2);
 run("state.nextDay=1");
 // Simulate a provider returning a truncated whole-file buffer and failed
 // Blob reads, then successfully reading 32 KiB FileReader slices.
 const raw=JSON.stringify({format:3,state:saved});
 const blob=new Blob([raw],{type:'application/json'});
 const fakeFile={name:'test.json',size:blob.size,slice:(a,b)=>blob.slice(a,b),arrayBuffer:async()=>new ArrayBuffer(0),text:async()=>''};
 context.FileReader=class {readAsArrayBuffer(value){if(value===fakeFile){this.result=new ArrayBuffer(0);this.onload();return}value.arrayBuffer().then(b=>{this.result=b;this.onload()})}readAsText(){this.result='';this.onload()}};
 context.fakeFile=fakeFile;
 assert.equal(await run("readImportJSON(fakeFile)"),raw);
 assert(!content.innerHTML.includes('id="restore" type="file" accept='));
 const selectedEvent={target:{files:[fakeFile],value:'test.json'}};
 await nodes.get('#restore').onchange(selectedEvent);
 assert.equal(selectedEvent.target.value,'test.json');
 assert(nodes.get('#selected-record-file').textContent.includes('test.json'));
 assert(!nodes.get('#retry-records-file').disabled);
 assert(nodes.get('#restore-preview').innerHTML.includes('Import these records'));
 await nodes.get('#retry-records-file').onclick();
 assert(nodes.get('#restore-preview').innerHTML.includes('Import these records'));
 nodes.get('#merge-backup').onclick();
 assert.equal(run('state.nextDay'),saved.nextDay);
 // All readers returning truncated data must fail clearly without storing anything.
 const badFile={name:'bad.json',size:100,slice:()=>new Blob(['{']),arrayBuffer:async()=>new ArrayBuffer(0),text:async()=>'{'};
 context.badFile=badFile;
 const beforeBad=run('JSON.stringify(state)');
 await nodes.get('#restore').onchange({target:{files:[badFile],value:'bad.json'}});
 assert(nodes.get('#restore-preview').textContent.includes('100 bytes expected'));
 assert.equal(run('JSON.stringify(state)'),beforeBad);
 console.log('PASS: automatic file preview, empty-paste protection, fresh restore position, alternate chunked file reading, byte-count diagnostics and safe rejection of incomplete files.');
})().catch(err=>{console.error(err);process.exitCode=1});
