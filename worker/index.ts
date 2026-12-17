import {archive, newMystery, investigate, investigation, type Mystery} from "../lib/logic";
import cases from "../lib/cases.json";
import type {Message, Stage, View} from "../lib/types";

type Room = {
  logic?:Mystery;
  tokens:string[]; round:number; stage:Stage; ready:boolean[]; deck:number[];
  until:number; messages:Message[]; answers:string[][]; ids:number[]; orders:number[][][];
};
type Row = {payload:string; revision:number};
const lifetime = 1000*60*60*4;
const random = (n:number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function shuffled(n:number) {
  const arr = Array.from({length:n}, (_,i)=>i);
  for(let i=n-1;i>0;i--) {
    const j = random(i+1);
    [arr[i],arr[j]] = [arr[j],arr[i]];
  }
  return arr;
}
function nextCase(r:Room) {
    const prev = r.deck.shift();
    if(!r.deck.length) {
      r.deck = shuffled(cases.length);
      if(r.deck[0]===prev) r.deck.push(r.deck.shift()!);
    }
    r.round++;
    r.stage = "lobby";
    r.ready = [false,false];
    r.answers = [[],[]];
    r.messages = [];
    r.ids = [];
    r.orders = [];
}
function prepare(r:Room) {
  r.stage = "plan";
  r.until = Date.now()+30000;
  r.ready = [false,false];
  r.messages = [];
  r.answers = [[],[]];
  r.ids = shuffled(cases[r.deck[0]].questions.length).slice(0,5);
  r.orders = [0,1].map(()=>r.ids.map(()=>shuffled(4)));
  for(let i=0;i<5;i++){
    if(r.orders[0][i].join()===r.orders[1][i].join()) r.orders[1][i].reverse();
  }
}
function quiz(r:Room) {
  r.stage = "quiz";
  r.ready = [false,false];
  r.until = 0;
  r.messages = [];
}
function reply(value:object,status=200) {
  return Response.json(value,{status,headers:{"Cache-Control":"no-store, private"}});
}
const error = (message:string,status=400) => reply({error:message},status);
function state(code:string,r:Room,me:number,revision:number) {
  const file = cases[r.deck[0]];
  const questions = r.ids.slice(0,r.stage === "plan" ? 3 : 5).map((id,i)=>{
    const {q,options} = file.questions[id];
    return {q,options:r.orders[me][i].map(j=>options[j])};
  });
  const result:View = {
    code,revision,me,round:r.round,stage:r.stage,players:r.tokens.length,
    title:file.title,story:file.story,emoji:file.emoji,now:Date.now(),until:r.until,ready:r.ready,
    questions,messages:r.messages,answers:r.answers[me].map((s,i)=>questions[i].options.indexOf(s)),
    otherCount:r.answers[1-me].length,
  };
  if(r.stage==="lobby")result.archive=archive;
  if(r.logic)Object.assign(result,investigation(r,me));
  if(r.stage==="result") {
    result.results = questions.map(({q},i)=>({q,picks:[r.answers[0][i],r.answers[1][i]]}));
    result.score = result.results.filter(({picks:[a,b]})=>a===b).length;
  }
  return reply(result);
}

const pagesOrigin = "https://din2026di.github.io";

function forPages(req:Request, res:Response) {
  res.headers.append("Vary","Origin");
  if(req.headers.get("Origin")===pagesOrigin) {
    res.headers.set("Access-Control-Allow-Origin", pagesOrigin);
    res.headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers","Content-Type");
    res.headers.set("Access-Control-Max-Age","3600");
  }
  return res;
}

function OPTIONS(req:Request) {
  return forPages(req,new Response(null,{status:204}));
}

async function POST(req:Request, db:D1Database) {
  return forPages(req,await handleGame(req,db));
}

async function handleGame(req:Request, db:D1Database) {
  try {
    if(!req.headers.get("content-type")?.includes("application/json") ||
      Number(req.headers.get("content-length"))>2048) return error("Неверный запрос.");
    const raw = await req.text();
    if(raw.length>2048) return error("Слишком длинный запрос.");
    const body = JSON.parse(raw);
    const {action,token,code,round} = body;
    if(typeof token!=="string"||!/^[-a-zA-Z0-9_]{24,88}$/.test(token)) return error("Откройте игру заново.",403);
    if(action==="create") {
      const room:Room = {tokens:[token],round:1,stage:"lobby",ready:[false,false],deck:[0,...shuffled(cases.length-1).map(i=>i+1)],until:0,messages:[],answers:[[],[]],ids:[],orders:[]};
      if(body.mode==="logic")room.logic=newMystery();
      for(let t=0;t<6;t++) {
        const newCode = String(100000+random(900000));
        const now = Date.now();
        const [,created] = await db.batch([
          db.prepare("DELETE FROM rooms WHERE expires <= ?").bind(now),
          db.prepare("INSERT OR IGNORE INTO rooms(code,revision,payload,expires) VALUES (?,1,?,?)").bind(newCode,JSON.stringify(room),now+lifetime),
        ]);
        if(created.meta.changes) return state(newCode,room,0,1);
      }
      return error("Не получилось создать комнату. Попробуйте ещё раз.",503);
    }
    if(typeof code!=="string"||!/^\d{6}$/.test(code)) return error("Введите шесть цифр кода.");
    // Compare-and-swap keeps simultaneous votes and answers from overwriting one another.
    for(let t=0;t<8;t++) {
      const row = await db.prepare("SELECT payload,revision FROM rooms WHERE code=? AND expires>?").bind(code,Date.now()).first<Row>();
      if(!row) return error("Комната не найдена или время вышло. Проверьте код.",404);
      const r:Room = JSON.parse(row.payload);
      let me = r.tokens.indexOf(token);
      if(me===-1) {
        if(action!=="join") return error("Сначала войдите в комнату.",403);
        if(r.tokens.length>=2) return error("Оба места уже заняты. Создайте другую комнату.",409);
        r.tokens.push(token);
        me=1;
      }
      const expired = r.stage==="plan" && r.until<=Date.now();
      if(expired) quiz(r);
      if(!["sync","join"].includes(action) && !(expired && (action==="skip"||action==="chat"))) {
        if(round!==r.round) return error("Уже началось другое дело.",409);
        if(action==="select"){
          if(me!==0||r.stage!=="lobby"||!Number.isInteger(body.storyId)||body.storyId < -1||body.storyId>=archive.length)
            return error("Дело выбирает создатель комнаты.",403);
          if(body.storyId===-1) delete r.logic;
          else r.logic=newMystery(body.storyId);
          r.ready=[false,false];r.round++;
        } else if(r.logic){
          const problem=investigate(r,me,body);
          if(problem)return error(problem,409);
        } else if(action==="ready"||action==="again"||action==="skip") {
          const phase = action==="ready"?"lobby":action==="again"?"result":"plan";
          if(r.stage!==phase) return state(code,r,me,row.revision);
          r.ready[me]=true;
          if(r.ready.every(Boolean)) {
            if(action==="skip") quiz(r);
            else if(action==="again") nextCase(r);
            else prepare(r);
          }
        } else if(action==="chat") {
          if(r.stage!=="plan") return state(code,r,me,row.revision);
          const text = typeof body.text==="string"?body.text.trim().replace(/\s+/g," "):"";
          if(!text||text.length>160) return error("Напишите сообщение до 160 знаков.");
          r.messages.push({who:me,text});
          r.messages = r.messages.slice(-36);
        } else if(action==="answer") {
          if(r.stage!=="quiz") return error("Допрос уже не идёт.",409);
          const {index,choice}=body;
          const list=r.answers[me];
          if(index!==list.length||index>=5||!cases[r.deck[0]].questions[r.ids[index]].options.includes(choice)) return error("Проверьте номер вопроса и ответ.",409);
          list.push(choice);
          if(r.answers.every(a=>a.length===5)) {
            r.stage="result";
            r.ready=[false,false];
          }
        } else return error("Неизвестное действие.");
      }
      const payload = JSON.stringify(r);
      if(row.payload===payload) return state(code,r,me,row.revision);
      const write = await db.prepare("UPDATE rooms SET payload=?,revision=revision+1,expires=? WHERE code=? AND revision=?").bind(payload,Date.now()+lifetime,code,row.revision).run();
      if(write.meta.changes) return state(code,r,me,row.revision+1);
    }
    return error("Повторите действие через секунду.",503);
  } catch(e) {
    if(e instanceof SyntaxError) return error("Неверный формат.");
    console.error("Room storage unavailable",e instanceof Error ? e.name : "error");
    return error("Сервер временно недоступен. Повторите попытку.",503);
  }
}

export default {
  async fetch(req:Request, env:{DB:D1Database}):Promise<Response> {
    if(new URL(req.url).pathname!=="/api/game")return new Response(null,{status:404});
    if(req.method==="OPTIONS")return OPTIONS(req);
    if(req.method==="POST")return POST(req,env.DB);
    return new Response(null,{status:405,headers:{Allow:"POST, OPTIONS"}});
  }
};
