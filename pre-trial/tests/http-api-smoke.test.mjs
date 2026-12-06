import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createTrialHandler } from '../server.mjs';
import { emptyProgress } from '../store.mjs';

const commit='a'.repeat(40);
const questions=Array.from({length:20},(_,i)=>({
 id:'Q'+(i+1),lemma:'word'+i,context_en:'word'+i+' in an example',
 meaning_ja:'正解'+i,distractors_ja:['誤答A','誤答B','誤答C'],
 explanation_ja:'説明'+i,prompt_type:'meaning_4choice'
}));
const unit={id:'1-1',level:1,unit:1,title:'数（1～20）',blockers:[],questions,byId:new Map(questions.map(q=>[q.id,q]))};

test('HTTP API: access control, resume, grading, and separate student histories',async t=>{
 const approvals={};
 const progress=new Map();
 const actors={
   teacher:{role:'teacher',id:'teacher',name:'試用教員'},
   alice:{role:'student',id:'alice',name:'生徒01'},
   bob:{role:'student',id:'bob',name:'生徒02'},
 };
 const sessions=new Map();
 const auth={
   skyline:true,
   async login({loginId,password,role}){
     const actor=actors[loginId];
     return password==='test-password'&&actor?.role===role?actor:null;
   },
   async issue(actor){const token=randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','').slice(0,11);sessions.set(token,actor);return token;},
   async inspect(token){return sessions.get(token)||null;},
   async revoke(token){sessions.delete(token);},
 };
 const repository={
   async approvals(){return approvals;},
   async approve(id,record){return approvals[id]??=record;},
   async progress(learner,id){return structuredClone(progress.get(learner+':'+id)??emptyProgress());},
   async editProgress(learner,id,mutate){
     const key=learner+':'+id;
     const next=structuredClone(progress.get(key)??emptyProgress());
     const value=mutate(next);
     progress.set(key,next);
     return value;
   },
 };
 const handler=await createTrialHandler({catalog:{commit,units:new Map([[unit.id,unit]])},auth,repository});
 const server=createServer(handler);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 async function api(path,method='GET',token,body){
   const response=await fetch(base+path,{method,headers:{
     ...(token?{authorization:'Bearer '+token}:{}),
     ...(body?{'content-type':'application/json'}:{})
   },body:body?JSON.stringify(body):undefined});
   return {status:response.status,data:await response.json()};
 }
 async function login(loginId,role){
   const result=await api('/api/login','POST',undefined,{loginId,password:'test-password',role});
   assert.equal(result.status,200,JSON.stringify(result.data));
   return result.data.token;
 }
 const teacher=await login('teacher','teacher');
 const alice=await login('alice','student');
 const bob=await login('bob','student');
 assert.equal((await api('/api/student/units','GET',teacher)).status,403);
 assert.equal((await api('/api/teacher/units','GET',alice)).status,403);
 assert.equal((await api('/api/student/units','GET',alice)).data.units[0].available,false);
 assert.equal((await api('/api/student/units/1-1/start','POST',alice,{mode:'normal'})).status,403);
 assert.equal((await api('/api/teacher/units/1-1/approve','POST',teacher,{commit,reviewed:true})).status,200);
 assert.equal((await api('/api/student/units','GET',alice)).data.units[0].available,true);
 let current=(await api('/api/student/units/1-1/start','POST',alice,{mode:'normal'})).data;
 assert.equal(current.position,0);
 const first=unit.byId.get(current.question.id);
 let response=await api('/api/student/units/1-1/answer','POST',alice,{
   attempt:current.id,question:first.id,choice:first.meaning_ja
 });
 assert.equal(response.status,200);
 current=response.data.next;
 assert.equal(current.position,1);
 const resumed=await api('/api/student/units/1-1/start','POST',alice,{mode:'normal'});
 assert.equal(resumed.status,200);
 assert.equal(resumed.data.id,current.id);
 assert.equal(resumed.data.position,1);
 for(let i=1;i<20;i++){
   const q=unit.byId.get(current.question.id);
   const selection=i<18?q.meaning_ja:q.distractors_ja[0];
   response=await api('/api/student/units/1-1/answer','POST',alice,{
     attempt:current.id,question:q.id,choice:selection
   });
   assert.equal(response.status,200,JSON.stringify(response.data));
   current=response.data.next;
 }
 assert.equal(current.result.correct,18);
 assert.equal(current.result.passed,true);
 assert.equal(current.result.misses.length,2);
 assert.equal((await api('/api/student/units','GET',alice)).data.units[0].passed,true);
 assert.equal((await api('/api/student/units','GET',alice)).data.units[0].score,18);
 assert.equal((await api('/api/student/units','GET',bob)).data.units[0].score,null);
 const review=await api('/api/student/units/1-1/start','POST',alice,{mode:'review'});
 assert.equal(review.status,200);
 assert.equal(review.data.total,2);
 assert.equal((await api('/api/student/units/1-1/start','POST',bob,{mode:'normal'})).status,200);
 await api('/api/logout','POST',alice);
 assert.equal((await api('/api/student/units','GET',alice)).status,401);
});
