"use client";
import {arrangements} from "../lib/combination";
import {useEffect,useRef,useState} from "react";
import {Check,Eye,FileSearch,Fingerprint,Heart,Hourglass,Lightbulb,LockKeyhole,MessageSquareText,RotateCcw,Send,ShieldCheck,X} from "lucide-react";
import type {useGame} from "./useGame";
import type {View} from "../lib/types";
type Props={g:ReturnType<typeof useGame>;v:View};
const who=["Енот","Кот"];

function Chat({g,v}:{g:Props["g"];v:View}){
  const [msg,setMsg]=useState("");
  const ref=useRef<HTMLDivElement>(null);
  const x=v.investigation!;
  useEffect(()=>{
    if(ref.current)ref.current.scrollTop=ref.current.scrollHeight
  },[v.messages.length,v.messages.at(-1)?.text]);
  async function send(){
    if(!msg.trim()||g.busy)return;
    const ok=await g.act("chat",{text:msg});
    if(ok)setMsg(m=>m===msg?"":m);
  }
  return <section className="chatbox teamwork">
    <div className="chatTitle"><MessageSquareText/>Ваш чат<span>Вы — {who[v.me]}</span></div>
    <div className="chat" ref={ref} role="log">
      {!v.messages.length&&<p>Сопоставьте факты. После разгадки переписка исчезнет.</p>}
      {v.messages.map((m,i)=><div key={i} className={m.who===v.me?"mine":"theirs"}>{m.text}</div>)}
    </div>
    <form className="composer" onSubmit={e=>{e.preventDefault();void send()}}>
      <input value={msg} onChange={e=>setMsg(e.target.value)} maxLength={160} placeholder="Моя версия…" autoComplete="off" aria-label="Сообщение"/>
      <button disabled={g.busy||!msg.trim()} aria-label="Отправить"><Send/></button>
    </form>
    <p className="peerStatus">{x.voted[1-v.me]?"Напарник уже выбрал ответ":"Напарник изучает дело"}</p>
  </section>
}

function Solve({g,v}:Props){
  const x=v.investigation!;
  const [pending,setPending]=useState(-1);
  const [open,setOpen]=useState(false);
  const [read,setRead]=useState(0);
  const drawer=useRef<HTMLDialogElement>(null);
  const incoming=v.messages.filter(m=>m.who!==v.me);
  const voted=x.own!==-1;
  useEffect(()=>{setPending(-1)},[x.seq]);
  useEffect(()=>{
    const dialog=drawer.current!;
    if(open&&!dialog.open)dialog.showModal();
    if(!open&&dialog.open)dialog.close();
    if(open)setRead(incoming.length);
  },[open,incoming.length]);
  return <main className="centered caseCenter">
    <section className="desk">
      <div className="fileHeader">
        <div><small>{v.title} · Глава {x.step+1} из {x.total}</small><h1>{x.heading}</h1></div>
        <span className="lives" aria-label={"Осталось попыток "+(3-x.mistakes)}>{[0,1,2].map(n=><Heart key={n} className={n<3-x.mistakes?"live":""}/>)}</span>
      </div>
      <div className="workspace">
        <div className="sheet puzzle">
          <p>{x.scene}</p>
          <div className="evidence">
            <div className="evidenceTop"><strong><Fingerprint/>Ваша улика</strong>
            <button disabled={x.shared||g.busy} onClick={()=>g.act("share")}>{x.shared?<><Check/>Отправлено</>:<><Eye/>Показать другу</>}</button></div>
            <p>{x.clue}</p>
          </div>
          {x.peerClue&&<div className="evidence secondClue"><strong><FileSearch/>Улика напарника</strong><p>{x.peerClue}</p></div>}
          <h2>{x.q}</h2>
          {x.feedback&&<div role="status" className="feedback">
            {x.feedback==="split"?<>Версии разошлись. Енот выбрал «{x.previous![0]}», Кот — «{x.previous![1]}». Обсудите и решите снова. Попытка сохранена.</>:<>«{x.previous![0]}» не подходит. Вы потеряли одну попытку. Сверьте обе улики.</>}
          </div>}
          {x.input==="map"&&<Trace/>}
          {x.input==="pin"||x.input==="order"?<Combination key={x.seq+"-"+x.own} v={v} choose={setPending}/>:<div className="picks">{x.options.map((s,i)=><button key={i} aria-pressed={(voted?x.own:pending)===i} disabled={voted||x.blocked.includes(i)||g.busy} className={x.blocked.includes(i)?"crossed":""} onClick={()=>setPending(i)}>{s}</button>)}</div>}
          {x.hint&&<p className="tip"><Lightbulb/>{x.hint}</p>}
          <div className="confirmRow">
            {!x.hint&&<button className="plain ask" disabled={g.busy} onClick={()=>g.act("hint")}><Lightbulb/>Подсказка</button>}
            {voted?<button className="outline change" disabled={g.busy} onClick={()=>{setPending(-1);void g.act("withdraw")}}>Изменить ответ</button>:<button className="mainBtn" disabled={pending<0||x.blocked.includes(pending)||g.busy} onClick={()=>g.act("vote",{pick:pending})}>Подтвердить</button>}
          </div>
          {voted&&<p className="voteWait">Ответ скрыт. Ждём напарника.</p>}
        </div>
        <div className="chatDesktop"><Chat g={g} v={v}/></div>
      </div>
      <button className="openChat" onClick={()=>setOpen(true)}><MessageSquareText/>Чат {incoming.length>read&&<b>{incoming.length-read}</b>}<span>{x.voted[1-v.me]?"Напарник ответил":incoming.at(-1)?.text||"Обсудить улики"}</span></button>
      <dialog ref={drawer} className="chatDrawer" onCancel={()=>setOpen(false)} onClick={e=>{if(e.target===drawer.current)setOpen(false)}} aria-label="Ваш чат">
        {open&&<div><button className="close" aria-label="Закрыть чат" onClick={()=>setOpen(false)}><X/></button><Chat g={g} v={v}/></div>}
      </dialog>
    </section>
  </main>
}
function Proceed({g,v,action,label}:{g:Props["g"];v:View;action:string;label:string}){
  return <button className="mainBtn" disabled={g.busy||v.ready[v.me]} onClick={()=>g.act(action)}>{v.ready[v.me]?<><Hourglass/>Ждём напарника</>:label}</button>
}
export function Investigation({g,v}:Props){
  const x=v.investigation!;
  const [selection,setSelection]=useState(-1);
  if(v.stage==="solve")return <Solve g={g} v={v}/>;
  return <main className="centered"><section className={"sheet sceneCard next "+v.stage}>
    <div className="tag"><Fingerprint/>{v.title}</div>
    {v.stage==="proof"?<>
      <div className="stamp"><ShieldCheck/>Доказано</div>
      <h1>{x.correct}</h1>
      <p>{x.explanation}</p>
      <details><summary>Сверить улики</summary><p>{x.clue}</p><p>{x.peerClue}</p></details>
      <Proceed v={v} g={g} action="advance" label={x.step+1===x.total?"Перейти к финалу":"Продолжить расследование"}/>
    </>:v.stage==="failed"?<>
      <h1 className="lost">Три ошибки</h1>
      <p>Ваши показания не выдержали проверки. Разгадано глав — {x.solved} из {x.total}. Начните дело заново, чтобы добраться до финала.</p>
      <Proceed v={v} g={g} action="retry" label="Вернуться в начало дела"/>
      <button className="plain home" onClick={g.exit}>В главное меню</button>
    </>:v.stage==="decision"?<>
      <h1>Последний выбор</h1>
      <p>{x.scene}</p>
      <div className="privateNote"><LockKeyhole/>Чат закрыт. Решите по отдельности. Выбор нельзя изменить.</div>
      <h2>{x.q}</h2>
      <div className="picks decisions">{x.options.map((s,i)=><button key={i} aria-pressed={(x.own<0?selection:x.own)===i} disabled={x.own>=0||g.busy} onClick={()=>setSelection(i)}>{s}</button>)}</div>
      {x.own>=0?<div className="pledged"><Hourglass/>Ваш выбор запечатан. Ждём напарника.</div>:<button className="mainBtn" disabled={g.busy||selection<0} onClick={()=>g.act("vote",{pick:selection})}><LockKeyhole/>Запечатать выбор</button>}
    </>:<>
      <h1>{x.endingId===2?"Вы решили по-разному":"Вы выбрали одно и то же"}</h1>
      <div className="sealed">{x.picks!.map((s,i)=><div key={i}><strong>{who[i]}</strong><span>{s}</span></div>)}</div>
      <p className="epilogue">{x.ending}</p>
      <div className="stats">Раскрыто {x.solved} из {x.total} · Ошибок {x.mistakes} · Подсказок {x.hints}</div>
      <Proceed v={v} g={g} action="again" label="Следующее дело"/>
      <button className="plain home" onClick={g.exit}>В главное меню</button>
    </>}
  </section></main>
}

function Combination({v,choose}:{v:View;choose:(pick:number)=>void}) {
  const x=v.investigation!;
  const pin=x.input==="pin";
  const locked=x.own>=0;
  const items=pin?Array.from("1234567890"):x.options;
  const size=pin?3:items.length;
  const list=pin?[]:arrangements(items);
  const [values,setValues]=useState<string[]>(()=>locked?(pin?Array.from(String(x.own).padStart(3,"0")):list[x.own]):[]);
  function value(parts:string[]) {
    if(parts.length!==size)return -1;
    return pin?Number(parts.join("")):list.findIndex(a=>a.every((s,i)=>s===parts[i]));
  }
  function change(parts:string[]) {
    if(locked)return;
    setValues(parts);choose(value(parts));
  }
  return <section className={"combo "+(pin?"keypad":"frames")}>
    <div className="slots" aria-live="polite">
      {Array.from({length:size},(_,i)=><span key={i}>{values[i]||"·"}</span>)}
    </div>
    {!locked&&<><div className="keys">{items.map(s=>
      <button key={s} disabled={values.includes(s)||values.length===size} onClick={()=>change([...values,s])}>{s}</button>)}</div>
    <div className="undo">
      <button disabled={!values.length} onClick={()=>change(values.slice(0,-1))}>Удалить последний</button>
      <button disabled={!values.length} onClick={()=>change([])}>Очистить</button>
    </div></>}
    {x.blocked.includes(value(values))&&<p className="feedback">Эту версию уже исключили.</p>}
  </section>
}

function Trace(){
  const [path,setPath]=useState<string[]>([]);
  return <div className="map">
    <div>Отметьте свой путь по клеткам</div>
    <div className="board">{Array.from("АБВГ").flatMap(row=>[1,2,3,4].map(n=>{
      const cell=row+n, index=path.indexOf(cell);
      return <button aria-pressed={index!==-1} key={cell} onClick={()=>setPath(index>=0?path.slice(0,index):[...path,cell])}>{cell}{index>=0&&<b>{index+1}</b>}</button>
    }))}</div>
    <button className="clearTrace" onClick={()=>setPath([])} disabled={!path.length}>Стереть путь</button>
  </div>
}
