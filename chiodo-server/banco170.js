'use strict';
// Separate virtual-only training ledger. Do not mix with purchased or rewarded coins.
const crypto=require('node:crypto'),core=require('./banco92-core.js');
const AWARDS=core.AWARDS, PCT=[10,15,20,20,35], DELAY=6000, WAIT=3600000;
const STAKES=Object.freeze([0,...Array.from({length:20},(_,i)=>(i+1)*50)]);
const CAPACITY=[2,4,6,12], INVITE='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rng=()=>crypto.randomInt(4294967296)/4294967296;
const fail=(status,message)=>Object.assign(new Error(message),{status});
function check(ok,status,message){if(!ok)throw fail(status,message);}
function potShares(pot){check(Number.isSafeInteger(pot)&&pot>=0,400,'Montepremi non valido');const a=PCT.map(n=>Math.floor(pot*n/100));a[4]+=pot-a.reduce((s,n)=>s+n,0);return a;}
function split(amount,winners){check(winners.length>0&&new Set(winners).size===winners.length,500,'Premio non valido');return winners.map((uid,i)=>({uid,amount:Math.floor(amount/winners.length)+(i<amount%winners.length?1:0)}));}
function validateOptions(input){const stake=input.stake,capacity=input.capacity,ticketCount=input.ticketCount??1,mode=input.mode??'public';check(STAKES.includes(stake)&&CAPACITY.includes(capacity)&&[1,2,3].includes(ticketCount)&&['public','private'].includes(mode),400,'Puntata, posti o cartelle non validi');return {stake,capacity,ticketCount,mode};}
function validId(id){check(typeof id==='string'&&/^[0-9a-f]{32}$/.test(id),400,'Sala non valida');return id;}
function createState(people,now,random=rng){return {deck:core.shuffled(Array.from({length:90},(_,i)=>i+1),random),drawn:[],awards:{},nextAt:now+DELAY,startedAt:now,pot:0};}
function advanceOne(state,people,random=rng){
 const number=state.deck.pop();check(Number.isInteger(number)&&number>=1&&number<=90&&!state.drawn.includes(number),500,'Estrazione non valida');state.drawn.push(number);
 const called=new Set(state.drawn),hits=people.map(p=>({uid:p.uid,names:core.scan({tickets:p.tickets.map(grid=>({grid,marked:grid.flat().filter(x=>x!==null&&called.has(x))}))})}));
 const values=potShares(state.pot),payouts=[];
 AWARDS.forEach((name,i)=>{if(Object.hasOwn(state.awards,name))return;const winners=core.shuffled(hits.filter(p=>p.names.includes(name)).map(p=>p.uid),random);if(winners.length){const paid=split(values[i],winners);state.awards[name]={amount:values[i],paid};payouts.push(...paid.map(p=>({...p,prize:name})));}});
 state.nextAt+=DELAY;
 return {number,payouts,finished:Object.hasOwn(state.awards,'Tombola')||state.deck.length===0};
}
const SCHEMA=[
 "CREATE TABLE IF NOT EXISTS nc_banco170_accounts(uid text PRIMARY KEY, balance integer NOT NULL CHECK(balance>=0))",
 "CREATE TABLE IF NOT EXISTS nc_banco170_rooms(id char(32) PRIMARY KEY,mode text NOT NULL CHECK(mode IN ('public','private')),code varchar(6) UNIQUE,host_uid text NOT NULL,stake integer NOT NULL CHECK(stake BETWEEN 0 AND 1000 AND stake%50=0),capacity integer NOT NULL CHECK(capacity IN (2,4,6,12)),ticket_count integer NOT NULL CHECK(ticket_count BETWEEN 1 AND 3),status text NOT NULL CHECK(status IN ('waiting','playing','finished','cancelled')),state jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now())",
 "CREATE TABLE IF NOT EXISTS nc_banco170_members(room_id char(32) REFERENCES nc_banco170_rooms(id) ON DELETE CASCADE,uid text REFERENCES nc_banco170_accounts(uid),nickname varchar(24) NOT NULL,active boolean NOT NULL DEFAULT true,tickets jsonb NOT NULL DEFAULT '[]'::jsonb,PRIMARY KEY(room_id,uid))",
 "CREATE UNIQUE INDEX IF NOT EXISTS nc_banco170_active_member ON nc_banco170_members(uid) WHERE active",
 "CREATE TABLE IF NOT EXISTS nc_banco170_ledger(event text PRIMARY KEY,uid text NOT NULL REFERENCES nc_banco170_accounts(uid),delta integer NOT NULL,room_id char(32),created_at timestamptz NOT NULL DEFAULT now())",
 "CREATE INDEX IF NOT EXISTS nc_banco170_rooms_lookup ON nc_banco170_rooms(status,mode,created_at)",
 "CREATE INDEX IF NOT EXISTS nc_banco170_ledger_uid ON nc_banco170_ledger(uid)"
];
function service(social,{clock=Date.now,random=rng}={}){
 let ready;
 async function setup(){if(!ready)ready=(async()=>{await social.initialize();for(const sql of SCHEMA)await social.db().query(sql);})().catch(e=>{ready=null;throw e;});return ready;}
 async function tx(fn){await setup();const p=await social.db().connect();try{await p.query('BEGIN');await p.query('SELECT pg_advisory_xact_lock(17092)');const r=await fn(p);await p.query('COMMIT');return r;}catch(e){await p.query('ROLLBACK').catch(()=>{});throw e;}finally{p.release();}}
 const row=async(p,s,v=[])=> (await p.query(s,v)).rows[0];
 const all=async(p,s,v=[])=> (await p.query(s,v)).rows;
 const run=(p,s,v=[])=>p.query(s,v);
 async function account(p,uid){check(typeof uid==='string'&&uid.length>0&&uid.length<=256,401,'Accedi con email o Google');const g=await run(p,'INSERT INTO nc_banco170_accounts(uid,balance) VALUES($1,500) ON CONFLICT DO NOTHING',[uid]);if(g.rowCount)await run(p,'INSERT INTO nc_banco170_ledger(event,uid,delta) VALUES($1,$2,500)',['grant:'+uid,uid]);return Number((await row(p,'SELECT balance FROM nc_banco170_accounts WHERE uid=$1',[uid])).balance);}
 async function transfer(p,uid,delta,event,id){const old=await row(p,'SELECT uid,delta,room_id FROM nc_banco170_ledger WHERE event=$1',[event]);if(old){check(old.uid===uid&&Number(old.delta)===delta&&old.room_id===id,500,'Conflitto registro');return;}const r=await run(p,'UPDATE nc_banco170_accounts SET balance=balance+$2 WHERE uid=$1 AND balance+$2>=0',[uid,delta]);check(r.rowCount===1,409,'Saldo allenamento insufficiente');await run(p,'INSERT INTO nc_banco170_ledger(event,uid,delta,room_id) VALUES($1,$2,$3,$4)',[event,uid,delta,id]);}
 async function profile(p,uid){const u=await row(p,'SELECT nickname FROM nc_social_users WHERE uid=$1',[uid]);check(u,409,'Imposta prima il nickname nella sezione Amici');return u.nickname;}
 async function room(p,id){const r=await row(p,'SELECT * FROM nc_banco170_rooms WHERE id=$1 FOR UPDATE',[validId(id)]);check(r,404,'Sala non trovata');return r;}
 async function members(p,id){return all(p,'SELECT uid,nickname,active,tickets FROM nc_banco170_members WHERE room_id=$1 ORDER BY uid',[id]);}
 async function activeRoom(p,uid){return (await row(p,'SELECT room_id FROM nc_banco170_members WHERE uid=$1 AND active=true',[uid]))?.room_id;}
 async function expire(p){await run(p,"UPDATE nc_banco170_members m SET active=false FROM nc_banco170_rooms r WHERE m.room_id=r.id AND m.active AND r.status='waiting' AND r.created_at < $1",[new Date(clock()-WAIT)]);await run(p,"UPDATE nc_banco170_rooms SET status='cancelled',updated_at=now() WHERE status='waiting' AND created_at < $1",[new Date(clock()-WAIT)]);}
 async function snapshot(p,r,uid){const people=await members(p,r.id),mine=people.find(x=>x.uid===uid);check(mine&&(mine.active||r.status==='finished'),403,'Non fai parte della sala');const state=r.state||{},awards=state.awards||{},drawn=state.drawn||[];return {royaleVersion:1,virtualOnly:true,member:true,isHost:r.host_uid===uid,room:{id:r.id,mode:r.mode,code:r.mode==='private'?r.code:null,capacity:r.capacity,ticketCount:r.ticket_count,stake:r.stake,status:r.status},joined:people.filter(x=>x.active||r.status==='finished').length,players:people.map(x=>({nickname:x.nickname,active:x.active||r.status==='finished',host:x.uid===r.host_uid})),tickets:mine.tickets,drawn,lastNumber:drawn.at(-1)||null,serverNow:clock(),nextDrawAt:state.nextAt||0,finished:r.status==='finished',pot:r.status==='waiting'?r.stake*people.filter(x=>x.active).length:state.pot||0,balance:await account(p,uid),awards:Object.fromEntries(Object.entries(awards).map(([name,value])=>[name,value.paid.map(x=>people.find(y=>y.uid===x.uid)?.nickname||'Giocatore')])),prizeDetails:AWARDS.filter(n=>Object.hasOwn(awards,n)).map(name=>({name,amount:awards[name].amount,myAward:awards[name].paid.find(x=>x.uid===uid)?.amount||0}))};}
 async function save(p,r){await run(p,'UPDATE nc_banco170_rooms SET status=$2,state=$3::jsonb,updated_at=now() WHERE id=$1',[r.id,r.status,JSON.stringify(r.state)]);}
 async function step(p,r){if(r.status!=='playing'||r.state.nextAt>clock())return;const people=await members(p,r.id);while(r.status==='playing'&&r.state.nextAt<=clock()){const out=advanceOne(r.state,people,random);for(const item of out.payouts)if(item.amount)await transfer(p,item.uid,item.amount,'prize:'+r.id+':'+item.prize+':'+item.uid,r.id);if(out.finished){r.status='finished';r.state.nextAt=0;await run(p,'UPDATE nc_banco170_members SET active=false WHERE room_id=$1',[r.id]);}}await save(p,r);}
 async function current(p,uid,id){const r=await room(p,id),mine=(await members(p,id)).find(x=>x.uid===uid);check(mine&&(mine.active||r.status==='finished'),403,'Non fai parte della sala');await step(p,r);return snapshot(p,r,uid);}
 async function add(p,r,uid,expectedStake){
  // Before any later debit, the joining player must explicitly accept the exact entry amount.
  check(expectedStake===r.stake,409,'Conferma la puntata esatta prima di entrare');const previous=await activeRoom(p,uid);if(previous){check(previous===r.id,409,'Completa prima la sala attiva');return current(p,uid,previous);}check(r.status==='waiting',409,'Sala non disponibile');const people=(await members(p,r.id)).filter(x=>x.active);check(people.length<r.capacity,409,'Sala piena');const nick=await profile(p,uid);check(await account(p,uid)>=r.stake,409,'Saldo allenamento insufficiente');const blocked=await row(p,'SELECT 1 FROM nc_social_blocks WHERE (owner=$1 AND blocked=ANY($2::text[])) OR (blocked=$1 AND owner=ANY($2::text[])) LIMIT 1',[uid,people.map(x=>x.uid)]);check(!blocked,403,'Sala non disponibile');await run(p,'INSERT INTO nc_banco170_members(room_id,uid,nickname) VALUES($1,$2,$3) ON CONFLICT(room_id,uid) DO UPDATE SET active=true,nickname=excluded.nickname,tickets=\'[]\'::jsonb',[r.id,uid,nick]);return snapshot(p,r,uid);}
 return {
  setup,
  create:(uid,input)=>tx(async p=>{await expire(p);const previous=await activeRoom(p,uid);if(previous)return current(p,uid,previous);const o=validateOptions(input);await profile(p,uid);check(await account(p,uid)>=o.stake,409,'Saldo allenamento insufficiente');let code=null;if(o.mode==='private'){do{code=Array.from({length:6},()=>INVITE[crypto.randomInt(INVITE.length)]).join('');}while(await row(p,'SELECT id FROM nc_banco170_rooms WHERE code=$1',[code]));}const r=await row(p,"INSERT INTO nc_banco170_rooms(id,mode,code,host_uid,stake,capacity,ticket_count,status) VALUES($1,$2,$3,$4,$5,$6,$7,'waiting') RETURNING *",[crypto.randomBytes(16).toString('hex'),o.mode,code,uid,o.stake,o.capacity,o.ticketCount]);return add(p,r,uid,o.stake);}),
  enter:(uid,input)=>tx(async p=>{await expire(p);let r;if(input.code){const code=String(input.code).trim().toUpperCase();check(/^[A-HJ-NP-Z2-9]{6}$/.test(code),400,'Codice invito non valido');r=await row(p,"SELECT * FROM nc_banco170_rooms WHERE code=$1 AND mode='private' FOR UPDATE",[code]);check(r,404,'Invito scaduto');}else{r=await room(p,input.roomId);check(r.mode==='public'||await activeRoom(p,uid)===r.id,403,'Serve il codice privato');}return add(p,r,uid,input.expectedStake);}),
  quote:(uid,input)=>tx(async p=>{await expire(p);await profile(p,uid);const code=String(input.code||'').trim().toUpperCase();check(/^[A-HJ-NP-Z2-9]{6}$/.test(code),400,'Codice invito non valido');const r=await row(p,"SELECT id,stake,capacity,ticket_count FROM nc_banco170_rooms WHERE code=$1 AND mode='private' AND status='waiting'",[code]);check(r,404,'Invito scaduto');return {stake:r.stake,capacity:r.capacity,ticketCount:r.ticket_count,balance:await account(p,uid),virtualOnly:true};}),
  start:(uid,id)=>tx(async p=>{await expire(p);const r=await room(p,id),people=(await members(p,id)).filter(x=>x.active);check(r.host_uid===uid,403,'Solo chi ospita puo iniziare');if(r.status==='playing'||r.status==='finished')return current(p,uid,id);check(r.status==='waiting'&&people.length>=2,409,'Servono almeno due giocatori');for(const x of people)check(await account(p,x.uid)>=r.stake,409,'Saldo insufficiente per un partecipante');for(const x of people){const tickets=Array.from({length:r.ticket_count},()=>core.createTicket(random));await run(p,'UPDATE nc_banco170_members SET tickets=$3::jsonb WHERE room_id=$1 AND uid=$2',[id,x.uid,JSON.stringify(tickets)]);if(r.stake)await transfer(p,x.uid,-r.stake,'stake:'+id+':'+x.uid,id);}r.status='playing';r.state=createState(people,clock(),random);r.state.pot=r.stake*people.length;await save(p,r);return snapshot(p,r,uid);}),
  state:(uid,id)=>tx(p=>current(p,uid,id)),
  leave:(uid,id)=>tx(async p=>{const r=await room(p,id),people=await members(p,id);check(people.some(x=>x.uid===uid),403,'Non fai parte della sala');if(r.status==='playing')return {left:false,reconnect:true,message:'Partita in corso, puoi riprenderla senza nuovo addebito.'};if(r.status==='waiting'){await run(p,'DELETE FROM nc_banco170_members WHERE room_id=$1 AND uid=$2',[id,uid]);const left=people.filter(x=>x.active&&x.uid!==uid);if(!left.length)await run(p,"UPDATE nc_banco170_rooms SET status='cancelled' WHERE id=$1",[id]);else if(r.host_uid===uid)await run(p,'UPDATE nc_banco170_rooms SET host_uid=$2 WHERE id=$1',[id,left[0].uid]);}return {left:true};}),
  list:(uid)=>tx(async p=>{await expire(p);await profile(p,uid);const id=await activeRoom(p,uid);if(id){const r=await room(p,id);await step(p,r);}const rooms=await all(p,"SELECT r.id,r.stake,r.capacity,r.ticket_count AS \"ticketCount\",(SELECT COUNT(*)::integer FROM nc_banco170_members m WHERE m.room_id=r.id AND m.active) AS joined FROM nc_banco170_rooms r WHERE r.status='waiting' AND r.mode='public' ORDER BY r.created_at LIMIT 100");return {royaleVersion:1,virtualOnly:true,balance:await account(p,uid),activeRoomId:await activeRoom(p,uid)||null,rooms:rooms.filter(x=>x.joined<x.capacity)};}),
  tick:()=>tx(async p=>{await expire(p);const rooms=await all(p,"SELECT * FROM nc_banco170_rooms WHERE status='playing' AND (state->>'nextAt')::bigint <= $1 ORDER BY updated_at LIMIT 25 FOR UPDATE",[clock()]);for(const r of rooms)await step(p,r);})
 };
}
const METHODS={capabilities:'GET',rooms:'GET',state:'GET',create:'POST',quote:'POST',join:'POST',start:'POST',leave:'POST'};
let instance,ticker;
const requests=new Map();
function limit(uid){const now=Date.now();if(requests.size>10000){for(const [k,v] of requests)if(v.until<=now)requests.delete(k);}const v=requests.get(uid);if(!v||v.until<=now){requests.set(uid,{until:now+60000,count:1});return;}check(++v.count<=90,429,'Troppe richieste');}
async function route(req,send,path){
 const name=path.slice('/banco170/'.length);
 if(!Object.hasOwn(METHODS,name))return send(404,{error:'Endpoint sconosciuto'});
 if(req.method!==METHODS[name])return send(405,{error:'Metodo non consentito'});
 const enabled=process.env.BANCO_ROYALE_ENABLED==='true';
 if(name==='capabilities')return send(200,{enabled,royaleVersion:1,virtualOnly:true,stakes:STAKES,capacities:CAPACITY});
 if(!enabled)return send(503,{error:'Banco Royale non ancora abilitato'});
 try{const social=require('./social70.js'),uid=await social.firebase(req);limit(uid);if(!instance)instance=service(social);if(name==='rooms')return send(200,await instance.list(uid));if(name==='state')return send(200,await instance.state(uid,new URL(req.url,'http://localhost').searchParams.get('roomId')));
 let raw='';for await(const chunk of req){raw+=chunk;check(Buffer.byteLength(raw)<=2048,413,'Richiesta troppo grande');}let input;try{input=JSON.parse(raw||'{}');}catch(e){throw fail(400,'JSON non valido');}check(input&&typeof input==='object'&&!Array.isArray(input),400,'Richiesta non valida');
 const result=name==='create'?await instance.create(uid,input):name==='quote'?await instance.quote(uid,input):name==='join'?await instance.enter(uid,input):name==='start'?await instance.start(uid,input.roomId):await instance.leave(uid,input.roomId);return send(200,result);
 }catch(e){const status=e.status||503;if(status>=500)console.warn('banco170 operation failed',status);return send(status,{error:status>=500?'Sala momentaneamente non disponibile':e.message});}
}
// Android FX169's authenticated SocialBridge forwards the original JSON body of b92Join.
async function bridge(uid,input){
 const op=input?.royaleOp;
 const enabled=process.env.BANCO_ROYALE_ENABLED==='true';
 if(op==='capabilities')return {enabled,royaleVersion:1,virtualOnly:true,stakes:STAKES,capacities:CAPACITY};
 check(enabled,503,'Banco Royale online non ancora abilitato');
 limit(uid);instance=instance||service(require('./social70.js'));
 if(op==='list')return instance.list(uid);
 if(op==='state')return instance.state(uid,input.roomId);
 if(op==='create')return instance.create(uid,{stake:input.stake,capacity:input.capacity,ticketCount:input.ticketCount,mode:input.roomMode});
 if(op==='quote')return instance.quote(uid,input);
 if(op==='join')return instance.enter(uid,input);
 if(op==='start')return instance.start(uid,input.roomId);
 if(op==='leave')return instance.leave(uid,input.roomId);
 throw fail(400,'Operazione Royale non valida');
}
function startTicker(){if(process.env.BANCO_ROYALE_ENABLED!=='true'||ticker)return;instance=instance||service(require('./social70.js'));let busy=false;ticker=setInterval(async()=>{if(busy)return;busy=true;try{await instance.tick();}catch(e){console.warn('banco170 tick failed');}finally{busy=false;}},6000);ticker.unref();}
module.exports={service,route,bridge,startTicker,createState,advanceOne,validateOptions,potShares,split,STAKES,CAPACITY,SCHEMA,AWARDS};
