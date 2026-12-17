"use client";
import {useEffect, useRef, useState} from "react";
import type {View} from "../lib/types";

type Dialog = ""|"rules"|"join"|"invite"|"leave"|"link"|"archive";
const get = (key:string, tab=false) => {
  try {return (tab ? sessionStorage : localStorage).getItem("alibi."+key)} catch {return null}
};
const put = (key:string,value:string,tab=false) => {
  try {(tab ? sessionStorage : localStorage).setItem("alibi."+key,value)} catch {}
};
let audio:AudioContext|undefined;
export function play(sound:string,enabled:boolean) {
  if(!enabled) return;
  try {
    audio ??= new AudioContext();
    if(audio.state==="suspended") void audio.resume();
    const melody:Record<string,number[]> = {win:[523,659,784,1046],lose:[392,330,247],start:[392,523],tick:[660],click:[440]};
    const notes = melody[sound]||melody.click;
    notes.forEach((f,i)=>{
      const ctx = audio!;
      const o=ctx.createOscillator(), gain=ctx.createGain(), start=ctx.currentTime+i*.11;
      o.type="sine";
      o.frequency.value=f;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.08,start+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,start+(notes.length===1?.09:.26));
      o.connect(gain);gain.connect(ctx.destination);
      o.start(start);o.stop(start+.28);
    });
  } catch {}
}
class GameError extends Error {
  constructor(public status:number,message:string) {super(message)}
}
const endpoint = import.meta.env.VITE_GAME_API || (import.meta.env.DEV
  ? "/api/game"
  : "https://odno-alibi-duo.hjbim.chatgpt.site/api/game");

async function request(action:string,data:object):Promise<View> {
  const controller = new AbortController();
  const id = setTimeout(()=>controller.abort(),16000);
  try {
    const res = await fetch(endpoint,{credentials:"omit",method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data}),signal:controller.signal,cache:"no-store"});
    const json = await res.json() as View & {error?:string};
    if(!res.ok) throw new GameError(res.status,json.error||"Ошибка связи.");
    if(!json.stage) throw new Error();
    return json;
  } finally {clearTimeout(id)}
}
const message = (e:unknown)=>e instanceof GameError?e.message:"Не удалось связаться с игрой. Проверьте интернет и попробуйте ещё раз.";
export function useGame(){
  const [dialog,setDialog]=useState<Dialog>("");
  const [code,setCode]=useState("");
  const [view,setView]=useState<View>();
  const [busy,setBusy]=useState(false);
  const [toast,setToast]=useState("");
  const [err,setErr]=useState("");
  const [offline,setOffline]=useState(false);
  const [sound,setSound]=useState(true);
  const [remaining,setRemaining]=useState(30);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const secret=useRef(""), current=useRef<View|undefined>(undefined), lock=useRef(false);
  const end=useRef(0), session=useRef(0), sounded=useRef(30);
  const enabled=useRef(true);
  function toggle() {
    enabled.current=!enabled.current;setSound(enabled.current);put("mute",enabled.current?"0":"1");
    play("start",enabled.current);
  }
  function notify(s:string) {
    clearTimeout(timer.current);setToast(s);
    timer.current=setTimeout(()=>setToast(""),3600);
  }
  function modal(name:Dialog) {setErr("");setDialog(name)}
  function exit(){
    session.current++;lock.current=false;current.current=undefined;
    setView(undefined);setCode("");setBusy(false);setOffline(false);modal("");setToast("");
    history.replaceState(null,"",location.pathname);
  }
  function apply(v:View,started:number) {
    const last=current.current;
    if(last && (last.code!==v.code || last.revision>v.revision)) return;
    setOffline(false);
    if(v.stage==="plan") {
      const ms = v.until - v.now - Math.min(800,(Date.now()-started)/2);
      if(last?.stage!=="plan" || last.round!==v.round) {
        end.current=Date.now()+ms; sounded.current=30;
        setRemaining(Math.max(0,Math.ceil(ms/1000)));
      } else if(Math.abs(Date.now()+ms-end.current)>800) end.current=Date.now()+ms;
    }
    if(last && last.revision===v.revision) return;
    if(last&&v.stage==="solve"&&last.stage==="solve"&&last.investigation?.seq!==v.investigation?.seq){
      play(v.investigation?.feedback==="wrong"?"lose":"tick",enabled.current);
    }
    if(last?.stage!==v.stage || last?.players!==v.players) {
      window.scrollTo(0,0);
      if(last) play(v.stage==="result"?((v.score??0)>=4?"win":"lose"):v.stage==="failed"?"lose":v.stage==="proof"||v.stage==="final"?"win":"start",enabled.current);
      if(v.stage!=="lobby")setDialog(d=>d==="leave"?d:"");
      if(v.stage==="quiz"||v.stage==="decision"||v.stage==="proof") (document.activeElement as HTMLElement)?.blur?.();
    }
    current.current=v;setView(v);
  }
  async function enter(action:"join"|"create"|"sync", target="", token="") {
    if(lock.current) return;
    lock.current=true;setBusy(true);setErr("");play("click",enabled.current);
    const id=++session.current;
    const key=token||crypto.randomUUID();
    try {
      const start=Date.now();
      const v=await request(action,{code:target,token:key,mode:"logic"});
      if(session.current!==id) return;
      secret.current=key;
      put("seat."+v.code,key,true);put("seat."+v.code,key);
      history.replaceState(null,"",location.pathname+"?room="+v.code);
      apply(v,start);modal("");
    } catch(e) {
      if(session.current!==id)return;
      if(action==="create") notify(message(e));
      else {setCode(target);setDialog("join");setErr(message(e))}
    } finally {if(session.current===id) {lock.current=false;setBusy(false)}}
  }
  function join(target:string) {
    const prior=get("seat."+target,true)||get("seat."+target);
    // An invite opened in a new tab can be used as the second seat on a shared device.
    const invite=new URLSearchParams(location.search).get("join")===target;
    const remembered=invite?get("guest."+target):prior;
    const key=remembered||crypto.randomUUID();
    if(invite)put("guest."+target,key);
    return enter("join",target,key);
  }
  const booted=useRef(false);
  useEffect(()=>{
    if(booted.current)return;
    booted.current=true;
    enabled.current=get("mute")!=="1";setSound(enabled.current);
    const p=new URLSearchParams(location.search);
    const invite=p.get("join"), room=p.get("room");
    if(invite&&/^\d{6}$/.test(invite)) {setCode(invite);modal("invite")}
    else if(room&&/^\d{6}$/.test(room)){
      const key=get("seat."+room,true)||get("seat."+room);
      if(key) void enter("sync",room,key);
      else {setCode(room);modal("invite")}
    }
  },[]);
  async function act(action:string,extra:object={}) {
    const v=current.current;
    if(!v||lock.current)return false;
    const id=session.current;
    lock.current=true;setBusy(true);play("click",enabled.current);
    try {
      const start=Date.now();
      const val=await request(action,{code:v.code,token:secret.current,round:v.round,seq:v.investigation?.seq,...extra});
      if(id!==session.current)return false;
      apply(val,start);
      return true;
    } catch(e) {if(id===session.current)notify(message(e));return false}
    finally {if(session.current===id){lock.current=false;setBusy(false)}}
  }
  const room=view?.code;
  useEffect(()=>{
    if(!room)return;
    let closed=false,running=false,handle:ReturnType<typeof setTimeout>;
    const id=session.current;
    async function sync() {
      if(closed||running||id!==session.current)return;
      running=true;clearTimeout(handle);
      try {
        const start=Date.now();
        const val=await request("sync",{token:secret.current,code:room});
        if(!closed&&id===session.current)apply(val,start);
      } catch(e) {
        if(!closed&&id===session.current) {
          if(e instanceof GameError&&[403,404].includes(e.status)){exit();notify(message(e));return}
          setOffline(true);
        }
      } finally {
        running=false;
        if(!closed&&id===session.current){
          const phase=current.current?.stage;
          const delay = phase==="solve"?900:phase==="plan"?Math.min(700,Math.max(100,end.current-Date.now()+30)):phase==="quiz"&&current.current?.answers.length!==5?2100:1200;
          handle=setTimeout(sync,document.hidden?Math.max(5000,delay):delay);
        }
      }
    }
    handle=setTimeout(sync,750);
    const wake=()=>{if(!document.hidden)void sync()};
    document.addEventListener("visibilitychange",wake);
    window.addEventListener("online",wake);
    return ()=>{closed=true;clearTimeout(handle);document.removeEventListener("visibilitychange",wake);window.removeEventListener("online",wake)};
  },[room]);
  useEffect(()=>{
    if(view?.stage!=="plan")return;
    const handle=setInterval(()=>{
      const val=Math.max(0,Math.ceil((end.current-Date.now())/1000));
      setRemaining(val);
      if(val>0&&val<=5&&val<sounded.current){sounded.current=val;play("tick",enabled.current)}
    },160);
    return ()=>clearInterval(handle);
  },[view?.stage,view?.round]);
  const link=()=>location.origin+location.pathname+"?join="+current.current!.code;
  async function copy() {
    try {await navigator.clipboard.writeText(link());notify("Ссылка скопирована")}
    catch {modal("link")}
  }
  async function share(){
    if(!navigator.share)return copy();
    try {await navigator.share({title:"У нас одно алиби",text:"Сыграем вдвоём? Код комнаты "+room,url:link()})}
    catch(e){if((e as Error)?.name!=="AbortError")void copy()}
  }
  return {dialog,modal,code,setCode,view,busy,toast,err,offline,sound,toggle,remaining,exit,act,create:()=>enter("create"),join,copy,share,link};
}
