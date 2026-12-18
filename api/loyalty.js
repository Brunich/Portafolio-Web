import { createHash } from 'node:crypto';
import {get,put,BlobPreconditionFailedError} from '@vercel/blob';

const hash = s => createHash('sha256').update(s).digest('hex');
const idOf = secret => hash('program:'+secret).slice(0,32);
const valid = value => typeof value==='string' && /^[a-f0-9]{32}$/.test(value);
const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'});
const reject = status => {throw Object.assign(new Error('Rejected'),{status})};
function config(input){
 const {name,prize,message,goal,perVisit}=input??{};
 for(const [s,n] of [[name,28],[prize,48],[message,100]])if(typeof s!=='string'||s.length>n)reject(400);
 if(!name.trim()||!prize.trim()||!Number.isInteger(goal)||goal<3||goal>12||![1,2,3].includes(perVisit))reject(400);
 return {name:name.trim(),prize:prize.trim(),message:message.trim(),goal,perVisit};
}

// The owner credential never travels on the tag. Each program gets a different customer ID.
export function change(state,input,now){
 const {action,id,secret}=input;
 if(!valid(secret)||!valid(id))reject(400);
 const owner=idOf(secret)===id;
 if(!['visit','balance'].includes(action)&&!owner)reject(403);
 if(!state&&action!=='save')reject(404);
 const data=state??{cards:{},events:[]};
 let changed=false;
 if(action==='save'){
  data.offer=config(input.offer);
  changed=true;
 }
 const {cards,offer,events}=data;
 const code=hash(id+':'+secret).slice(0,12).toUpperCase();
 if(action==='visit'||action==='balance'){
  const card=cards[code]??{code,stamps:0,visits:0,rewards:0,last:0};
  if(action==='balance'&&!cards[code])reject(404);
  let added=0;
  if(action==='visit'&&day.format(card.last)!==day.format(now)&&card.stamps<offer.goal){
   if(!cards[code]&&Object.keys(cards).length>=3000)reject(409);
   added=Math.min(offer.perVisit,offer.goal-card.stamps);
   card.stamps+=added;card.visits++;card.last=now;
   cards[code]=card;
   events.push({at:now,code,added});
   changed=true;
  }
  return {changed,data,body:{offer,card,added}};
 }
 if(action==='redeem'){
  const card=Object.hasOwn(cards,input.code)?cards[input.code]:null;
  if(!card||card.stamps<offer.goal||card.rewards!==input.rewards)reject(409);
  card.stamps-=offer.goal;card.rewards++;
  events.push({at:now,code:card.code,added:0});
  changed=true;
 }
 if(!['save','report','redeem','initial'].includes(action))reject(400);
 return {changed,data,body:{id,offer,cards:Object.values(cards),events:events.slice(-5000)}};
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return res.status(405).end();
 try{
  const input=req.body;
  if(!input||!valid(input.secret)||JSON.stringify(input).length>1500)reject(400);
  if(['save','initial'].includes(input.action))input.id=idOf(input.secret);
  if(!valid(input.id))reject(400);
  const path='loyalty/'+input.id+'.json';
  for(let attempt=0;attempt<4;attempt++){
   const old=await get(path,{access:'private',useCache:false});
   const state=old?await new Response(old.stream).json():null;
   const result=change(state,input,Date.now());
   if(result.changed){
    result.data.events=result.data.events.slice(-5000);
    try{
     await put(path,JSON.stringify(result.data),{access:'private',contentType:'application/json',addRandomSuffix:false,
       ...(old?{allowOverwrite:true,ifMatch:old.blob.etag}:{allowOverwrite:false})});
    }catch(e){
     if(e instanceof BlobPreconditionFailedError)continue;
     throw e;
    }
   }
   return res.status(200).json(result.body);
  }
  reject(409);
 }catch(e){
  const status=[400,403,404,409].includes(e.status)?e.status:503;
  if(status===503)console.error('loyalty storage',e.name);
  return res.status(status).json({error:status});
 }
}
