export type Stage = "lobby" | "plan" | "quiz" | "result" | "solve" | "proof" | "decision" | "final" | "failed";
export type Question = {q:string; options:string[]};
export type Message = {who:number; text:string};
export type View = {
  code:string; revision:number; me:number; round:number; stage:Stage; players:number;
  title:string; story:string; emoji:string; now:number; until:number; ready:boolean[];
  messages:Message[]; questions:Question[]; answers:number[]; otherCount:number;
  archive?:string[]; investigation?:Investigation; score?:number; results?:{q:string; picks:[string,string]}[];
};
export type Investigation = {
  storyId:number; step:number; total:number; input?:string; seq:number; mistakes:number; hints:number; solved:number;
  heading:string; scene:string; q:string; options:string[]; blocked:number[];
  voted:boolean[]; own:number; shared:boolean; clue?:string; hint?:string; peerClue?:string;
  explanation?:string; correct?:string; feedback?:"split"|"wrong"; previous?:string[];
  ending?:string; picks?:string[]; endingId?:number;
};
