export function arrangements(list:string[]):string[][] {
  if(!list.length)return [[]];
  return list.flatMap((part,i)=>arrangements(list.filter((_,k)=>k!==i)).map(rest=>[part,...rest]));
}

export function formatted(step:{input?:string;options:string[]},n:number) {
  if(step.input==="pin")return String(n).padStart(3,"0");
  if(step.input==="order")return arrangements(step.options)[n].join(" · ");
  return step.options[n];
}
