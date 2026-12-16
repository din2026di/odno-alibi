export type Stage = "lobby" | "plan" | "quiz" | "result";
export type Question = {q:string; options:string[]};
export type Message = {who:number; text:string};
export type View = {
  code:string; revision:number; me:number; round:number; stage:Stage; players:number;
  title:string; story:string; emoji:string; now:number; until:number; ready:boolean[];
  messages:Message[]; questions:Question[]; answers:number[]; otherCount:number;
  score?:number; results?:{q:string; picks:[string,string]}[];
};
