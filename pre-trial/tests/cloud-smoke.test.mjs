import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAttempt, quizView, completeAttempt } from '../quiz.mjs';
import { emptyProgress } from '../store.mjs';
import { supabaseRepository } from '../supabase-store.mjs';

const commit = 'a'.repeat(40);
const learnerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const learnerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const unit = {
  id: '1-1',
  questions: Array.from({length:20}, (_, i) => ({
    id: 'Q' + (i+1), lemma: 'word'+i, context_en: 'example',
    meaning_ja:'correct'+i, distractors_ja:['wrong-a','wrong-b','wrong-c'],
    prompt_type:'meaning_4choice',
  })),
};
unit.byId = new Map(unit.questions.map(q => [q.id,q]));

function finish(correctCount) {
  const progress=emptyProgress(), attempt=makeAttempt(unit,'normal',[]);
  for (let i=0; i<20; i++) {
    const q=unit.byId.get(attempt.questions[i].id);
    attempt.answers.push({question:q.id,selected:i<correctCount?q.meaning_ja:'wrong-a',correct:i<correctCount});
  }
  completeAttempt(progress,attempt);
  return {progress,view:quizView(unit,attempt)};
}

test('20 questions: 18/20 passes, two misses saved, review only missed questions', () => {
  const {progress,view}=finish(18);
  assert.equal(view.result.correct,18);
  assert.equal(view.result.passed,true);
  assert.equal(view.result.misses.length,2);
  assert.equal(progress.passed,true);
  assert.equal(progress.score,18);
  assert.equal(progress.history.length,1);
  const review=makeAttempt(unit,'review',progress.misses);
  assert.equal(review.questions.length,2);
});

test('17/20 fails; 20/20 passes', () => {
  for (const [correct,expected] of [[17,false],[20,true]]) {
    const {progress,view}=finish(correct);
    assert.equal(view.result.passed,expected);
    assert.equal(progress.passed,expected);
  }
});

test('progress is separated by user and can be reloaded from persisted mock DB', async () => {
  const rows=new Map();
  const db={async rows(table,opts={}) {
    assert.equal(table,'eigo_pre_progress');
    const p=opts.params??{}, body=opts.body;
    const learner=(p.learner_id??('eq.'+body?.learner_id)).slice(3);
    const key=commit+':'+learner+':1-1';
    const prev=rows.get(key);
    if (!opts.method) return prev?[structuredClone(prev)]:[];
    if (opts.method==='POST') {
      if(prev) return [];
      const next={state:structuredClone(body.state),revision:1};rows.set(key,next);
      return [structuredClone(next)];
    }
    if (opts.method==='PATCH') {
      if(!prev || p.revision!=='eq.'+prev.revision) return [];
      const next={state:structuredClone(body.state),revision:body.revision};
      rows.set(key,next);return [structuredClone(next)];
    }
    throw Error('unexpected method');
  }};
  const a=supabaseRepository(db,commit);
  await a.editProgress(learnerA,'1-1',p=>{p.score=7;p.attempt={id:'midway'};});
  const reloaded=supabaseRepository(db,commit);
  assert.equal((await reloaded.progress(learnerA,'1-1')).score,7);
  assert.equal((await reloaded.progress(learnerA,'1-1')).attempt.id,'midway');
  assert.equal((await reloaded.progress(learnerB,'1-1')).score,null);
  await reloaded.editProgress(learnerA,'1-1',p=>{p.score=18;});
  assert.equal((await a.progress(learnerA,'1-1')).score,18);
  assert.equal(rows.get(commit+':'+learnerA+':1-1').revision,2);
});
