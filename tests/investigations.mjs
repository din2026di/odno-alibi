import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
const games=JSON.parse(readFileSync(new URL("../lib/mysteries.json",import.meta.url)));
const url=new URL("http://127.0.0.1:8787/api/game");
const keys=[randomUUID(),randomUUID()];
let code,round,seq;
async function doAction(me,action,data={},reject=false){
  const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:keys[me],code,round,seq,action,...data})});
  const v=await res.json();
  if(reject){assert(!res.ok,action+" should be rejected");return}
  assert(res.ok,action+" "+v.error);
  assert(!JSON.stringify(v).includes(keys[1-me]));
  return v;
}
const pair=(action,data)=>Promise.all(keys.map((_,i)=>doAction(i,action,data)));
async function phase(name){
  const [a,b]=await pair("sync");
  assert.equal(a.stage,name);
  assert.equal(b.stage,name);
  assert.equal(a.revision,b.revision);
  seq=a.investigation?.seq;round=a.round;
  return [a.investigation,b.investigation];
}
const agree=pick=>pair("vote",{pick});
const split=(a,b)=>Promise.all([doAction(0,"vote",{pick:a}),doAction(1,"vote",{pick:b})]);
const first=await doAction(0,"create",{mode:"logic"});
code=first.code;round=first.round;seq=first.investigation.seq;
await doAction(1,"join");
await doAction(1,"select",{storyId:0},true);
await pair("ready");
const [before]=await phase("solve");
await split(1,2);
assert.equal((await phase("solve"))[0].mistakes,0);
await doAction(0,"vote",{pick:0,seq:before.seq},true);
await doAction(1,"vote",{pick:2});
await doAction(1,"withdraw");
await pair("hint");
await pair("chat",{text:"А если наоборот?"});
assert.equal((await phase("solve"))[0].hints,1);
for(const i of [0,1,2,3].filter(i=>i!==games[0].steps[0].answer)){
  await agree(i);
  if(i!==3)await phase("solve");
}
await phase("failed");
await pair("retry");
assert.equal((await phase("solve"))[0].mistakes,0);
for(let id=0;id<games.length;id++){
  const game=games[id];
  assert(game.steps.length>=5);
  assert.equal(game.choice.endings.length,3);
  assert.equal(new Set(game.choice.endings).size,3);
  if(id>0){
    await doAction(0,"select",{storyId:id});await phase("lobby");await pair("ready");
  }
  for(const [step,p] of game.steps.entries()){
    const [x,y]=await phase("solve");
    assert.equal(x.storyId,id);
    assert.equal(x.step,step);
    assert.equal(x.clue,p.clues[0]);assert.equal(y.clue,p.clues[1]);
    assert(!x.peerClue&&!y.peerClue&&!x.explanation&&!y.correct&&!x.ending);
    assert.equal(x.total,game.steps.length);
    assert.equal(x.input,p.input);
    if(p.input==="pin") {
      assert.equal(p.answer,621);await doAction(0,"vote",{pick:333},true);
    } else if(p.input==="order") {
      await doAction(1,"vote",{pick:24},true);
    } else {assert.equal(new Set(p.options).size,4);assert(p.options[p.answer]);}
    await doAction(1,"share");
    const [a,b]=await phase("solve");assert.equal(a.peerClue,p.clues[1]);assert(!b.peerClue);
    await doAction(0,"vote",{pick:p.answer});
    const second=await doAction(1,"sync");
    assert.equal(second.investigation.own,-1);
    assert(!second.investigation.previous);
    await doAction(1,"vote",{pick:p.answer});
    const [proof]=await phase("proof");
    assert.equal(proof.explanation,p.why);
    assert.equal(proof.correct,p.input==="pin"?"621":p.input==="order"?"Луна · Ключ · Мост · Тень":p.options[p.answer]);
    await pair("advance");
  }
  await phase("decision");
  await doAction(0,"chat",{text:"x"},true);
  const a=id%3===1?1:0,b=id%3===0?0:1;
  await doAction(0,"vote",{pick:a});
  await doAction(0,"withdraw",{},true);
  await doAction(0,"vote",{pick:1-a},true);
  const waiting=await doAction(1,"sync");
  assert(!waiting.investigation.ending&&!waiting.investigation.picks);
  await doAction(1,"vote",{pick:b});
  const [ending]=await phase("final");
  assert.equal(ending.ending,game.choice.endings[id%3]);
  await pair("again");await phase("lobby");
  console.log("✓",game.title,game.steps.length,"proofs, secret choices and ending",id%3);
}
await doAction(0,"select",{storyId:-1});
await phase("lobby");await pair("ready");
await phase("plan");
console.log("✓ Split, retry, hints, chat, invalid moves, classic mode");
