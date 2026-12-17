"use client";
import {useEffect, useRef, useState} from "react";
import {Check, CircleHelp, Clock3, Copy, DoorOpen, Fingerprint, Hash, Hourglass, Link2, LoaderCircle, LockKeyhole, MessageSquareText, Plus, RotateCcw, Send, Share2, Timer, UsersRound, Volume2, VolumeX, X} from "lucide-react";
import {Investigation} from "./Investigation";
import {useGame} from "./useGame";
import type {View} from "../lib/types";

type Controller = ReturnType<typeof useGame>;
type Props = {g:Controller;v:View};
const who = ["Енот","Кот"];
const digits=(s:string)=>s.slice(0,3)+" "+s.slice(3);
const num=(n:number)=>String(n).padStart(2,"0");
const loading=<LoaderCircle className="spin"/>;
function Photo(){
  return <figure className="photo">
    <img width="920" height="920" fetchPriority="high" src="./photo.webp" alt="Енот и Кот на опознании. Между ними прячется пингвин."/>
    <figcaption>Мы тут ни при чём! <Fingerprint aria-hidden="true"/></figcaption>
  </figure>
}
function Header({g}:{g:Controller}) {
  return <header>
    {g.view?<button className="plain" onClick={()=>g.modal("leave")}><DoorOpen/>Выйти</button>:
      <div className="meta"><span><UsersRound/>2 игрока</span><b/><span><Clock3/>15–30 мин</span></div>}
    <div className="nav">
      <button className="plain rules" aria-label="Как играть" onClick={()=>g.modal("rules")}><CircleHelp/><span>Как играть</span></button>
      <button className="sound" aria-label={g.sound?"Выключить звук":"Включить звук"} onClick={g.toggle}>{g.sound?<Volume2/>:<VolumeX/>}</button>
    </div>
  </header>
}
function Cover({g}:{g:Controller}) {
  return <main className="cover">
    <div className="art"><Photo/></div>
    <div className="coverTitle">
      <h1 aria-label="У нас одно алиби">
        <svg viewBox="0 0 430 280" className="title" aria-hidden="true">
          <text x="1" y="85" textLength="426" lengthAdjust="spacingAndGlyphs" fontSize="100">У НАС ОДНО</text>
          <text x="-5" y="268" textLength="439" lengthAdjust="spacingAndGlyphs" fontSize="196">АЛИБИ</text>
        </svg>
      </h1>
    </div>
    <div className="actions">
      <p>У каждого своя улика. Раскройте дело вместе, а в финале решайте поодиночке.</p>
      <button className="mainBtn" disabled={g.busy} onClick={g.create}>{g.busy?loading:<Plus/>}Создать комнату</button>
      <button className="secondBtn" disabled={g.busy} onClick={()=>{g.setCode("");g.modal("join")}}><Hash/>Войти по коду</button>
    </div>
  </main>
}
function Face({n}:{n:number}){return <span aria-hidden="true" className={"avatar av"+n}/>}
function Lobby({v,g}:Props){
  const [canShare,setShare]=useState(false);
  useEffect(()=>{setShare(!!navigator.share)},[]);
  const ready=v.ready[v.me],partner=v.players===2;
  return <main className="centered"><section className="sheet lobby">
    <div className="caseMenu"><div className="tag"><Fingerprint/>{v.investigation?"Расследование":"Блиц"}</div>{v.me===0&&v.archive&&<button className="plain" onClick={()=>g.modal("archive")}>Выбрать дело</button>}</div>
    <h1>{v.title}</h1>
    <p>{v.story}</p>
    <div className="seats">
      {[0,1].map(n=><div key={n} className="seat">
        {n<v.players?<Face n={n}/>:<span className="avatar empty"><UsersRound/></span>}
        <div><strong>{who[n]}{n===v.me?" (вы)":""}</strong>
        <span className={v.ready[n]?"good":""}>{n>=v.players?"Ждём игрока":v.ready[n]?"Готов ✓":"В комнате"}</span></div>
      </div>)}
    </div>
    <div className="invite">
      <div className="roomNo"><small>Код комнаты</small><strong>{digits(v.code)}</strong></div>
      <div className="shareBtns">
        <button className="outline" aria-label="Скопировать ссылку" onClick={g.copy}><Copy/><span>{canShare?"Ссылка":"Скопировать ссылку"}</span></button>
        {canShare&&<button className="outline" aria-label="Поделиться" onClick={g.share}><Share2/></button>}
      </div>
    </div>
    <p className="hint">{!partner?"Отправьте ссылку или код второму игроку.":ready?"Ждём подтверждения напарника.":v.investigation?("Глав в деле — "+v.investigation.total+". На расследование у вас три общие попытки. В конце каждый сделает тайный выбор."):"Когда оба нажмут «Я готов», у вас будет 30 секунд на сговор в чате."}</p>
    <button className="mainBtn" disabled={ready||!partner||g.busy} onClick={()=>g.act("ready")}>{!partner||ready?<><Hourglass/>Ждём напарника</>:<><Check/>Я готов</>}</button>
  </section></main>
}
function Plan({v,g}:Props){
  const [tab,setTab]=useState(0),[msg,setMsg]=useState("");
  const q=v.questions[tab];
  const chat=useRef<HTMLDivElement>(null);
  const ready=v.ready[v.me];
  useEffect(()=>{if(chat.current)chat.current.scrollTop=chat.current.scrollHeight},[v.messages]);
  async function send(text:string,choice=false){
    if(!text.trim()||g.busy||!g.remaining)return;
    const ok=await g.act("chat",{text});
    if(ok&&choice)setTab(n=>n===tab?Math.min(n+1,2):n);
    if(ok&&!choice)setMsg(m=>m===text?"":m);
  }
  return <main className="centered"><section className="plan">
    <div className="bar"><h1>Сговор</h1><strong className={g.remaining<=5?"urgent":""}><Timer/>00:{num(g.remaining)}</strong></div>
    <div className="count"><span style={{width:g.remaining*100/30+"%"}}/></div>
    <div className="duo">
      <div className="suggest">
        <p>Нажмите на ответ, чтобы предложить его в чате.</p>
        <div className="tabs">{v.questions.map((_,i)=><button key={i} aria-pressed={i===tab} onClick={()=>setTab(i)}>Вопрос {i+1}</button>)}</div>
        <h2>{q.q}</h2>
        <div className="suggestions">{q.options.map(s=>
          <button key={s} onClick={()=>send("№"+(tab+1)+" · "+s,true)} disabled={g.busy||!g.remaining}>{s}</button>)}</div>
      </div>
      <div className="chatbox">
        <div className="chatTitle"><MessageSquareText/>Ваш чат <span>Вы — {who[v.me]}</span></div>
        <div ref={chat} role="log" className="chat">
          {v.messages.length===0?<p>Обсудите три ответа. Ещё два вопроса останутся сюрпризом.</p>:v.messages.map(({who:n,text},i)=><div key={i} className={v.me===n?"mine":"theirs"}>{text}</div>)}
        </div>
        <form className="composer" onSubmit={e=>{e.preventDefault();void send(msg)}}>
          <input value={msg} onChange={e=>setMsg(e.target.value)} maxLength={160} placeholder="Ваша версия…" autoComplete="off" aria-label="Сообщение"/>
          <button disabled={g.busy||!msg.trim()||!g.remaining} aria-label="Отправить"><Send/></button>
        </form>
      </div>
    </div>
    <button className="skip plain" disabled={g.busy||ready||!g.remaining} onClick={()=>g.act("skip")}>
      {ready?<><Hourglass/>Ждём напарника</>:v.ready[1-v.me]?"Напарник готов. К допросу?":"К допросу досрочно"}</button>
  </section></main>
}
function Quiz({v,g}:Props){
  const n=v.answers.length;
  const question=v.questions[n];
  return <main className="centered"><section className="sheet quiz">
    {question?<div className="next" key={n}>
      <div className="quizTop"><span className="tag"><LockKeyhole/>Допрос</span><strong>{n+1} из 5</strong></div>
      <div className="steps">{v.questions.map((_,i)=><b key={i} className={i<=n?"done":""}/>)}</div>
      <p className="caseName">{v.title}</p>
      <h1>{question.q}</h1>
      <div className="answers">{question.options.map((s,i)=><button disabled={g.busy} key={s} onClick={()=>g.act("answer",{index:n,choice:s})}><b>{"АБВГ"[i]}</b><span>{s}</span></button>)}</div>
      <div className="partner"><Face n={1-v.me}/>{who[1-v.me]} · ответов {v.otherCount} из 5</div>
    </div>:<div className="waiting">
      <Face n={1-v.me}/><h1>Показания записаны</h1>
      <p>Ждём, пока {who[1-v.me]} закончит допрос.</p>
      <div className="steps">{v.questions.map((_,i)=><b key={i} className={i<v.otherCount?"done":""}/>)}</div>
      <strong>Ответов {v.otherCount} из 5</strong>
    </div>}
  </section></main>
}
function Result({v,g}:Props){
  const ready=v.ready[v.me], won=v.score!>=4;
  return <main className="centered"><section className="sheet result">
    <div className="tag"><Fingerprint/>Дело № {num(v.round)} · {v.title}</div>
    <h1 className={won?"won":"lost"}>{won?"Алиби принято!":"Вас раскусили!"}</h1>
    <p>Совпадений <strong>{v.score} из 5</strong></p>
    <div className="names">{who.map((name,n)=><span key={n}><Face n={n}/>{name}{v.me===n?" (вы)":""}</span>)}</div>
    <div className="breakdown">{v.results!.map(({q,picks:[a,b]},i)=>
      <div key={i}><strong>{q}</strong><div><span>{a}</span><b className={a===b?"yes":"no"} aria-label={a===b?"Совпало":"Не совпало"}>{a===b?<Check/>:<X/>}</b><span>{b}</span></div></div>)}</div>
    <button className="mainBtn" disabled={ready||g.busy} onClick={()=>g.act("again")}>
      {ready?<><Hourglass/>Ждём напарника</>:<><RotateCcw/>{v.ready[1-v.me]?"Сыграть ещё раз":"Ещё одно дело"}</>}</button>
    <button className="plain home" onClick={g.exit}>В главное меню</button>
  </section></main>
}
function Modal({g}:{g:Controller}){
  const ref=useRef<HTMLDialogElement>(null);
  const invite=g.dialog==="invite";
  const close=()=>{if(invite)history.replaceState(null,"",location.pathname);g.modal("")};
  useEffect(()=>{
    const dialog=ref.current!;dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} aria-labelledby="modalName" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="modalInside"><button aria-label="Закрыть" className="close" onClick={close}><X/></button>
      {g.dialog==="archive"?<>
        <h2 id="modalName">Выбрать дело</h2>
        <p>Оба игрока увидят выбранную историю. Подтвердите готовность заново.</p>
        <div className="files">{[...g.view!.archive!,"Блиц · Классическое алиби"].map((name,i)=>{
          const id=i===g.view!.archive!.length?-1:i;
          const selected=(g.view!.investigation?.storyId??-1)===id;
          return <button key={i} disabled={g.busy} aria-pressed={selected} onClick={async()=>{if(selected||await g.act("select",{storyId:id}))close()}}>
            <span>{id<0?"30с":num(i+1)}</span>{name}{selected&&<Check/>}
          </button>
        })}</div>
      </>:g.dialog==="rules"?<>
        <h2 id="modalName">Как играть</h2>
        {g.view&&!g.view.investigation?<ol>
          <li><strong>Соберите дуэт</strong>Создайте комнату, отправьте другу ссылку или код и нажмите «Я готов» на обоих устройствах.</li>
          <li><strong>Сговоритесь за 30 секунд</strong>В чате обсудите три вопроса. Нажмите на вариант, чтобы предложить его напарнику. Запомните слова, порядок кнопок у вас разный.</li>
          <li><strong>Пройдите допрос</strong>Чат закроется. Ответьте по отдельности на пять вопросов. Два из них будут неожиданными.</li>
          <li><strong>Совпадите хотя бы 4 раза</strong>Убедите следователя, что у вас одно алиби!</li>
        </ol>:<ol>
          <li><strong>Войдите вдвоём</strong>Создайте комнату, отправьте другу ссылку или код. Выберите дело и нажмите «Я готов» на обоих устройствах.</li>
          <li><strong>Сопоставьте улики</strong>У каждого своя часть загадки. Обсудите её в чате или покажите улику напарнику. Обычно партия занимает 15–30 минут. Таймера нет.</li>
          <li><strong>Проверьте версию</strong>Каждый подтверждает ответ сам. Если версии разошлись, обсудите ещё раз. Один общий неверный ответ стоит одной из трёх попыток на всё дело.</li>
          <li><strong>Решите втайне</strong>После последней разгадки чат закроется. У каждой истории три концовки. Какую вы увидите, зависит от обоих.</li>
        </ol>}
        <button className="mainBtn" onClick={close}>Всё понятно</button>
      </>:g.dialog==="leave"?<>
        <h2 id="modalName">Выйти из игры?</h2>
        <p>Без вас напарник не сможет закончить дело. Чтобы вернуться, введите код <strong>{digits(g.view!.code)}</strong> в этом браузере.</p>
        <button className="mainBtn" onClick={close}>Остаться</button><button className="plain home" onClick={g.exit}>Выйти в меню</button>
      </>:g.dialog==="link"?<>
        <h2 id="modalName">Ссылка на игру</h2><p>Скопируйте ссылку и отправьте напарнику.</p>
        <input readOnly value={g.link()} onFocus={e=>e.target.select()} aria-label="Ссылка на комнату"/>
      </>:<form onSubmit={e=>{e.preventDefault();if(g.code.length===6)void g.join(g.code)}}>
        <h2 id="modalName">{invite?"Вас зовут в дело!":"Войти по коду"}</h2>
        {invite?<><p>Вас ждёт напарник в комнате</p><div className="code">{digits(g.code)}</div></>:<>
          <p>Введите шесть цифр от напарника.</p>
          <input className="code" autoFocus aria-label="Код комнаты" inputMode="numeric" autoComplete="off" placeholder="000000" value={g.code} onChange={e=>g.setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/>
        </>}
        {g.err&&<p role="alert" className="error">{g.err}</p>}
        <button disabled={g.busy||g.code.length!==6} className="mainBtn">{g.busy?loading:<Link2/>}Войти в комнату</button>
      </form>}
    </div>
  </dialog>
}
export default function Game(){
  const g=useGame(),v=g.view;
  return <div className={"app "+(v?v.stage+"Page":"front")}>
    <Header g={g}/>
    {!v?<Cover g={g}/>:v.stage==="lobby"?<Lobby g={g} v={v}/>:v.investigation?<Investigation key={v.stage+v.round} v={v} g={g}/>:v.stage==="plan"?<Plan g={g} v={v}/>:v.stage==="quiz"?<Quiz g={g} v={v}/>:<Result g={g} v={v}/>}
    {g.dialog&&<Modal key={g.dialog} g={g}/>}
    {(g.toast||g.offline)&&<div className="toast" role="status">{g.toast||"Восстанавливаем соединение…"}</div>}
  </div>
}
