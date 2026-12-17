import {formatted} from "./combination";
import stories from "./mysteries.json";
import type {Investigation,Message,Stage} from "./types";

export const archive=stories.map(s=>s.title);
export type Mystery = {
  id:number; step:number; seq:number; mistakes:number; hints:number; hint:boolean;
  votes:number[]; blocked:number[]; shared:boolean[]; feedback?:"split"|"wrong"; previous?:number[];
};
type Room = {stage:Stage; ready:boolean[]; messages:Message[]; round:number; logic?:Mystery};
const none=()=>[-1,-1];
const off=()=>[false,false];
export function newMystery(id=0):Mystery {
  return {id,step:0,seq:0,mistakes:0,hints:0,hint:false,votes:none(),blocked:[],shared:off()};
}
export function investigation(r:Room,me:number) {
  const x=r.logic!;
  const story=stories[x.id];
  const proof=r.stage==="proof";
  const solved=proof?x.step+1:x.step;
  const decision=r.stage==="decision"||r.stage==="final";
  // A lobby sends no evidence. Each clue is private until its owner shares it.
  const view:Investigation={
    storyId:x.id,step:x.step,total:story.steps.length,seq:x.seq,solved,mistakes:x.mistakes,hints:x.hints,
    heading:"",scene:"",q:"",options:[],voted:x.votes.map(n=>n>=0),own:x.votes[me],
    blocked:x.blocked,shared:x.shared[me],
  };
  if(decision) {
    const {scene,q,options,endings}=story.choice;
    Object.assign(view,{heading:"Последний выбор",scene,q,options});
    if(r.stage==="final") {
      const endingId=x.votes[0]===x.votes[1]?x.votes[0]:2;
      view.endingId=endingId;
      view.ending=endings[endingId];
      view.picks=x.votes.map(i=>options[i]);
    }
  } else if(r.stage!=="lobby") {
    const step=story.steps[x.step];
    const {title,scene,q,options,clues,answer,why,hint}=step;
    Object.assign(view,{heading:title,scene,q,options,input:step.input,clue:clues[me]});
    if(x.shared[1-me]||proof)view.peerClue=clues[1-me];
    if(x.hint)view.hint=hint;
    if(x.feedback){view.feedback=x.feedback;view.previous=x.previous?.map(i=>formatted(step,i))}
    if(proof){view.correct=formatted(step,answer);view.explanation=why}
  }
  return {title:story.title,story:story.story,investigation:view};
}
function go(r:Room,stage:Stage) {
  r.stage=stage;
  r.ready=off();
  const x=r.logic!;
  x.seq++;
  if(stage!=="final")x.votes=none();
  delete x.feedback;
  delete x.previous;
}
function resetClues(r:Room){
  const x=r.logic!;
  x.blocked=[];x.hint=false;x.shared=off();
  r.messages=[];
}
// Only a joint wrong answer costs an attempt. A split vote invites discussion.
export function investigate(r:Room,me:number,body:{action:string;seq?:number;pick?:number;text?:string}):string|undefined {
  const x=r.logic!;
  const {action,pick,seq}=body;
  if(seq!==x.seq)return "Дело уже продвинулось. Сверьте улики ещё раз.";
  if(action==="ready"||action==="advance"||action==="again"||action==="retry") {
    const from={ready:"lobby",advance:"proof",again:"final",retry:"failed"}[action];
    if(r.stage!==from)return "Сейчас другое действие.";
    r.ready[me]=true;
    if(!r.ready.every(Boolean))return;
    if(action==="again") {
      r.round++;
      r.logic=newMystery((x.id+1)%stories.length);
      r.ready=off();r.stage="lobby";r.messages=[];
    } else if(action==="retry"){
      r.logic=newMystery(x.id);
      r.logic.seq=x.seq;
      r.messages=[];
      go(r,"solve");
    } else {
      if(action==="advance")x.step++;
      resetClues(r);
      go(r,x.step===stories[x.id].steps.length?"decision":"solve");
    }
    return;
  }
  if(r.stage==="solve"){
    if(action==="hint"){
      if(!x.hint){x.hint=true;x.hints++}
      return;
    }
    if(action==="share"){
      x.shared[me]=true;
      return;
    }
    if(action==="chat"){
      const text=typeof body.text==="string"?body.text.trim().replace(/\s+/g," "):"";
      if(!text||text.length>160)return "Допустимо от 1 до 160 знаков.";
      r.messages.push({who:me,text});r.messages=r.messages.slice(-36);
      return;
    }
    if(action==="withdraw"){
      x.votes[me]=-1;
      return;
    }
  }
  if(action!=="vote"||!["solve","decision"].includes(r.stage))return "На этом этапе действие недоступно.";
  const finalVote=r.stage==="decision";
  const input=stories[x.id].steps[x.step]?.input;
  const count=finalVote?2:input==="pin"?1000:input==="order"?24:4;
  if(typeof pick!=="number"||!Number.isInteger(pick)||pick<0||pick>=count||x.blocked.includes(pick))return "Недоступный вариант.";
  if(input==="pin"&&new Set(String(pick).padStart(3,"0")).size!==3)return "Все три цифры должны отличаться.";
  if(x.votes[me]!==-1)return "Ответ уже принят.";
  x.votes[me]=pick;
  if(x.votes.includes(-1))return;
  if(finalVote){go(r,"final");return}
  const [a,b]=x.votes;
  if(a===b&&a===stories[x.id].steps[x.step].answer){
    go(r,"proof");r.messages=[];return;
  }
  if(a===b){
    x.mistakes++;x.blocked.push(a);
    if(x.mistakes>=3){go(r,"failed");r.messages=[];return}
  }
  x.feedback=a===b?"wrong":"split";
  x.previous=x.votes;x.votes=none();x.seq++;
}
