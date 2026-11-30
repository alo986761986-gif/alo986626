'use strict';
// NAPOLI CARTE 3D - authoritative multiplayer engine. In-memory prototype.
const GAME_IDS = ['scopa','scopone','briscola','sette','asso','ruba'];
const RULES = {
  scopa: {title:'Scopa',seats:[2,4],text:'Mazzo napoletano da 40 carte. Si danno 3 carte a testa e 4 al tavolo. Una carta prende una carta dello stesso valore (obbligatoriamente, se presente), altrimenti una combinazione che somma il suo valore. Le scope valgono 1 punto; l\'ultima presa non fa scopa. Alla fine: carte, denari, settebello e primiera valgono 1 punto ciascuno. A 4 giocatori si gioca in coppie alternate.'},
  scopone:{title:'Scopone',seats:[4],text:'Quattro giocatori in due coppie (posti 1+3 contro 2+4). Tutte le 40 carte vengono distribuite: 10 a ciascuno, nessuna al tavolo. Si prende per valore uguale o somma. Scope e punteggio finale seguono le regole della Scopa. Variante proposta: scopone scientifico senza carte iniziali sul tavolo.'},
  briscola:{title:'Briscola',seats:[2,4],text:'Tre carte a testa; la briscola scoperta determina il seme dominante. Ogni mano è vinta dalla briscola più forte oppure dalla carta più forte del seme di uscita. Non è obbligatorio rispondere al seme. Valori: asso 11, tre 10, re 4, cavallo 3, fante 2; totale 120. Si vince con più punti (61 o più a due). A quattro si gioca a coppie.'},
  sette:{title:'Sette e mezzo',seats:[2,4],text:'Partita a punti, SENZA DENARO. Carte da asso a sette valgono il numero indicato; fante, cavallo e re valgono mezzo punto. I giocatori scelgono Carta o Sto, senza oltrepassare 7 e mezzo. Il banco gioca per ultimo: a parità prevale il banco. Variante senza matta e senza puntate.'},
  asso:{title:'Asso piglia tutto',seats:[2,4],text:'Come la Scopa, con 3 carte a testa e 4 sul tavolo. Nella variante adottata qui, giocare un asso prende tutte le carte sul tavolo, se ce ne sono; altrimenti l\'asso resta sul tavolo. Restano punti per scope, carte, denari, settebello e primiera.'},
  ruba:{title:'Rubamazzetto',seats:[2,4],text:'Tre carte a testa e quattro al centro. Una carta prende una carta dello stesso valore dal tavolo oppure ruba l\'intero mazzetto visibile di un avversario se la sua carta superiore ha lo stesso valore. Si mantiene la carta giocata in cima al proprio mazzetto. Vince chi accumula più carte. Variante individuale anche a quattro.'}
};
const rooms = new Map();
const playerRoom = new Map();
const MAX_ROOMS = 400;
const MINUTE = 60*1000;
const MATCH_WAIT = 30*1000; // Public matchmaking: real players first, CPU only after 30 seconds.
function purgeRoom(r){rooms.delete(r.id);for(const p of r.players)if(p.token)playerRoom.delete(p.token);if(r.live){r.live.chat.length=0;r.live.signals.length=0;r.live.voice.clear();r.live.limit.clear();}}
function lookupSession(token){if(typeof token!=='string'||!token)return null;const r=rooms.get(playerRoom.get(token));if(!r)return null;const seat=r.players.findIndex(p=>p.token===token&&!p.bot);return seat>=0?{r,seat,p:r.players[seat]}:null;}
const now = () => Date.now();
const uid = () => crypto.randomUUID();
const deck40 = () => { const d=[];for (let s=0;s<4;s++) for(let v=1;v<=10;v++)d.push({id:`${s}-${v}`,s,v});return d;};
const shuffle = (a) => {for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const value = c => c.v <=7 ? c.v : .5;
const briscolaPoints = c => ({1:11,3:10,10:4,9:3,8:2})[c.v] || 0;
const briscolaPower = c => ({1:10,3:9,10:8,9:7,8:6,7:5,6:4,5:3,4:2,2:1})[c.v]||0;
const cardText = c => c ? `${({8:'Fante',9:'Cavallo',10:'Re'})[c.v]||c.v} di ${['Denari','Coppe','Spade','Bastoni'][c.s]}` : '';
const isTeams = r => r.seats===4 && (r.format==='pairs' || (r.format==null && ['scopa','scopone','briscola','asso'].includes(r.game)));
const teamFor = (r,seat)=>isTeams(r)?seat%2:seat;
const labelFor = (r,i)=>isTeams(r)?`Squadra ${i+1}`:r.players[i]?.name||`Giocatore ${i+1}`;
function log(r,s){r.log.unshift(s); if(r.log.length>8)r.log.length=8;}
function newRoom(game,seats,format='individual'){housekeeping();if(rooms.size>=MAX_ROOMS)throw new Error('Server occupato: riprova tra poco. Le partite in corso sono protette.');const startAt=now();const r={id:uid(),game,seats,format,players:[],status:'waiting',deck:[],table:[],trick:[],trump:null,turn:0,scopes:Array(seats).fill(0),lastCapture:null,banker:seats-1,stood:[],friendRequests:new Set(),friendPairs:new Set(),scores:[],result:null,log:[],created:startAt,updated:startAt,matchDeadline:startAt+MATCH_WAIT}; rooms.set(r.id,r); return r;}
function addPlayer(r,name,bot){const p={token:bot?null:uid(),name:String(name||'Giocatore').trim().slice(0,24)||'Giocatore',bot:!!bot,avatarId:bot?r.players.length%12:0,photo:null,photoMode:'avatar',profileVersion:0,lastSeen:now(),hand:[],pile:[]};r.players.push(p);if(p.token)playerRoom.set(p.token,r.id);return p;}
function deal(r,count){for(let k=0;k<count;k++)for(let p of r.players)if(r.deck.length)p.hand.push(r.deck.pop());}
// NC163: server/bundled engine shared series rules. No currency is held by this
// engine: payouts describe virtual game results, not verified account money.
function nc163Groups(r){return isTeams(r)?2:r.seats;}
function nc163NewSeries(r){return {version:r.royaleBetSelect?164:163,round:1,wins:Array(nc163Groups(r)).fill(0),history:[],complete:false,leaders:[],finalWinners:[]};}
function nc163Stake(round){return round>=1&&round<=11?round*50:0;}
function nc163Deal(r){
 const q=r.royale;
 if(q.version!==164){nc163DealCards(r);return;}
 const stake=nc163Stake(q.round);
 q.bets=r.players.map(p=>p.bot||stake===0?stake:null);
 q.betOpen=q.bets.some(x=>x===null);
 if(!q.betOpen){nc163DealCards(r);return;}
 r.deck=[];r.table=[];r.trick=[];r.trump=null;r.banker=(r.seats-1+q.round-1)%r.seats;r.turn=-1;
 r.stood=Array(r.seats).fill(false);r.scores=[];r.result=null;r.status='playing';r.rematchVotes=[];r.botTurnAfter=0;r.turnRevision=(r.turnRevision||0)+1;r.log=[];
 for(const p of r.players){p.hand=[];p.pile=[];}
 log(r,'Round '+q.round+'/11 · Scegli e conferma la tua puntata.');
}
function nc164MaybeStart(r){const q=r.royale;if(q?.version===164&&q.betOpen&&q.bets.every(Number.isSafeInteger)){q.betOpen=false;nc163DealCards(r);}}
function nc164Pot(r){const q=r.royale;return q.version===164?q.bets.reduce((n,x)=>n+(x??0),0):nc163Stake(q.round)*r.seats;}
function nc164Bet(r,seat,move){
 const q=r.royale;if(r.game!=='sette'||q?.version!==164)throw Error('Puntata personalizzata non disponibile');
 if(move.match!==(r.matchNumber||1))throw Error('Partita cambiata: aggiorna il tavolo');
 if(Number.isInteger(move.round)&&move.round<q.round)return;
 if(move.round!==q.round||!Array.isArray(q.bets))throw Error('Round cambiato: aggiorna il tavolo');
 const n=move.amount,min=nc163Stake(q.round);
 if(!Number.isSafeInteger(n)||n<min||n>1000||n%50!==0||(min===0&&n!==0))throw Error('Puntata non valida');
 if(q.bets[seat]!==null){if(q.bets[seat]===n)return;throw Error('Puntata già confermata');}
 if(r.status!=='playing'||!q.betOpen||r.players[seat].bot)throw Error('Puntate chiuse');
 q.bets[seat]=n;r.turnRevision=(r.turnRevision||0)+1;log(r,r.players[seat].name+' conferma '+n+' crediti virtuali.');nc164MaybeStart(r);
}
function nc163DealCards(r){
 const q=r.royale;
 r.deck=shuffle(deck40());r.table=[];r.trick=[];r.trump=null;r.banker=(r.seats-1+q.round-1)%r.seats;r.turn=(r.banker+1)%r.seats;
 r.stood=Array(r.seats).fill(false);r.scores=[];r.result=null;r.status='playing';r.rematchVotes=[];r.botTurnAfter=0;r.turnRevision=(r.turnRevision||0)+1;r.log=[];
 for(const p of r.players){p.hand=[];p.pile=[];}
 deal(r,1);log(r,(q.round<=11?'Round '+q.round+'/11':'Spareggio')+' · Banco: '+r.players[r.banker].name+' · Puntata '+nc163Stake(q.round)+' crediti');
}
function nc163Leaders(wins){const best=Math.max(...wins);return wins.map((v,i)=>v===best?i:-1).filter(i=>i>=0);}
function nc163Members(r,groups){return r.players.map((_,i)=>groups.includes(isTeams(r)?i%2:i)?i:-1).filter(i=>i>=0);}
function nc163Split(amount,members,seats){const out=Array(seats).fill(0);if(!members.length)return out;const base=Math.floor(amount/members.length),rest=amount%members.length;members.forEach((seat,i)=>out[seat]=base+(i<rest?1:0));return out;}
function nc163Finish(r){
 const q=r.royale;if(!q||q.complete||q.history.some(x=>x.round===q.round))return;
 const eligible=q.round>11?q.leaders:r.scores.map((_,i)=>i),best=Math.max(...eligible.map(i=>r.scores[i].points));
 const winners=eligible.filter(i=>r.scores[i].points===best),members=nc163Members(r,winners);
 if(q.round<=11)for(const i of winners)q.wins[i]++;
 const stake=nc163Stake(q.round),pot=nc164Pot(r),payouts=nc163Split(pot,members,r.seats);
 q.history.push({round:q.round,stake,pot,...(q.version===164?{bets:q.bets.slice()}:{}),winners:winners.slice(),payouts});
 if(q.round===11)q.leaders=nc163Leaders(q.wins);
 else if(q.round>11)q.leaders=winners.slice();
 if(q.round>=11&&q.leaders.length===1){q.complete=true;q.finalWinners=q.leaders.slice();}
 r.status='finished';r.turn=-1;
 const names=winners.map(i=>r.scores[i].name).join(' · ');
 r.result=q.complete?'Vittoria finale · '+r.scores[q.finalWinners[0]].name+' · '+q.wins[q.finalWinners[0]]+' round vinti':(q.round<=11?'Round '+q.round+' · ':'Spareggio · ')+(winners.length>1?'Piatto condiviso: ':'Vince ')+names;
 log(r,r.result);
}
function nc163View(r){
 const q=r.royale;if(!q)return r.royaleEnabled?{version:r.royaleBetSelect?164:163,round:0,rounds:11,stake:50,pot:0,wins:[],history:[],complete:false,leaders:[],finalWinners:[],bonus:Array(r.seats).fill(0)}:undefined;
 const stake=nc163Stake(q.round),bonus=q.complete?nc163Split(100,nc163Members(r,q.finalWinners),r.seats):Array(r.seats).fill(0);
 return {version:q.version,round:q.round,rounds:11,stake,pot:nc164Pot(r),...(q.version===164?{betOpen:!!q.betOpen,bets:q.bets.slice(),maxStake:q.round<=11?1000:0}:{}),wins:q.wins.slice(),history:q.history.map(x=>({...x,winners:x.winners.slice(),payouts:x.payouts.slice()})),complete:q.complete,leaders:q.leaders.slice(),finalWinners:q.finalWinners.slice(),bonus};
}
function nc163Next(r,seat,move){
 const q=r.royale;
 if(!q||r.game!=='sette')throw Error('Round non disponibile');
 if(move.match!==(r.matchNumber||1))throw Error('Partita cambiata: aggiorna il tavolo');
 if(Number.isInteger(move.round)&&move.round<q.round)return;
 if(move.round!==q.round||r.status!=='finished'||q.complete||r.rematchClosed)throw Error('Round non disponibile o avversario uscito');
 if(!Array.isArray(r.rematchVotes))r.rematchVotes=[];
 if(!r.rematchVotes.includes(seat))r.rematchVotes.push(seat);
 if(r.players.every((p,i)=>p.bot||r.rematchVotes.includes(i))){q.round++;nc163Deal(r);}
}
function start(r){r.matchNumber=(r.matchNumber||0)+1;r.rematchVotes=[];r.rematchClosed=false;r.botTurnAfter=0;r.turnRevision=0;r.deck=shuffle(deck40());r.table=[];r.trick=[];r.turn=0;r.scopes=Array(r.seats).fill(0);r.lastCapture=null;r.stood=Array(r.seats).fill(false);r.scores=[];r.result=null;r.status='playing';r.log=[];for(const p of r.players){p.hand=[];p.pile=[];}
 if(r.game==='scopa'||r.game==='asso'||r.game==='ruba'){r.table=r.deck.splice(-4);deal(r,3);}
 else if(r.game==='scopone')deal(r,10);
 else if(r.game==='briscola'){deal(r,3);r.trump=r.deck[0]||null;}
 else if(r.game==='sette'){if(r.royaleEnabled){r.royale=nc163NewSeries(r);nc163Deal(r);return;}deal(r,1);}
 log(r,`Inizia ${RULES[r.game].title}. Tocca a ${r.players[0].name}.`);
}
// A private invitation starts after the selected friends arrive, never alone.
function privateReady(r,at=now()){
 if(!r.private||r.status!=='waiting')return false;
 const humans=r.players.filter(p=>!p.bot).length;
 if(humans<2){r.privateStartDeadline=0;return false;}
 const wanted=Number.isInteger(r.privateExpected)?Math.max(2,Math.min(r.seats,r.privateExpected)):r.seats;
 if(humans>=wanted)return true;
 if(!r.privateStartDeadline)r.privateStartDeadline=at+MATCH_WAIT;
 return at>=r.privateStartDeadline;
}
function matchTick(at=now()){
 for(const r of rooms.values()){
  if(r.status!=='waiting'||r.players.length===0)continue;
  if(r.private){if(!privateReady(r,at))continue;}else if(at<(r.matchDeadline||r.created+MATCH_WAIT))continue;
  while(r.players.length<r.seats)addPlayer(r,'CPU '+(r.players.length+1),true);
  if(r.players.length===r.seats)start(r);
 }
}
function join({game,seats,name,bot,invite,private: privateRoom,format,privateExpected,royale,betSelect}){
 matchTick();

 name=String(name||'Giocatore').replace(/[<>]/g,'').slice(0,24);
 const code=String(invite||'').trim().toUpperCase();
 let r;
 if(code){
   if(!/^[A-Z0-9]{6}$/.test(code))throw new Error('Il codice invito deve avere 6 caratteri');
   r=[...rooms.values()].find(v=>v.code===code&&v.status==='waiting'&&v.players.length<v.seats);
   if(!r)throw new Error('Nessun tavolo in attesa con questo codice');
   if(r.game==='sette'&&(!!r.royaleEnabled!==(royale===true)||!!r.royaleBetSelect!==(royale===true&&betSelect===true)))throw new Error('Aggiorna entrambi i dispositivi per giocare agli 11 round.');
   game=r.game;seats=r.seats;format=r.format|| (r.game==='scopone'?'pairs':'individual');bot=false;
 }
 if(!GAME_IDS.includes(game))throw new Error('Gioco non valido');
 seats=Number(seats);if(!RULES[game].seats.includes(seats))throw new Error('Numero di giocatori non supportato');
 format=game==='scopone'?'pairs':format==null?(seats===4&&['scopa','briscola','asso'].includes(game)?'pairs':'individual'):String(format);
 if(!['individual','pairs'].includes(format)||format==='pairs'&&seats!==4)throw new Error('Modalità di gioco non valida');
 if(bot){r=newRoom(game,seats,format);r.royaleEnabled=game==='sette'&&royale===true;r.royaleBetSelect=r.royaleEnabled&&betSelect===true; const me=addPlayer(r,name,false);for(let i=1;i<seats;i++)addPlayer(r,`CPU ${i}`,true);start(r); return {token:me.token,roomId:r.id};}
 if(!r && privateRoom){
   r=newRoom(game,seats,format);r.private=true;r.royaleEnabled=game==='sette'&&royale===true;r.royaleBetSelect=r.royaleEnabled&&betSelect===true;r.privateExpected=Number.isInteger(privateExpected)?Math.max(2,Math.min(seats,privateExpected)):seats;r.privateStartDeadline=0;
   for(let i=0;i<20;i++){const code=crypto.randomUUID().replace(/-/g,'').slice(0,6).toUpperCase();if(![...rooms.values()].some(v=>v!==r&&v.code===code)){r.code=code;break;}}
   if(!r.code)throw new Error('Impossibile creare il codice stanza');
 }
 if(!r)r=[...rooms.values()].find(v=>v.status==='waiting'&&!v.private&&v.game===game&&(game!=='sette'||(!!v.royaleEnabled===(royale===true)&&!!v.royaleBetSelect===(royale===true&&betSelect===true)))&&v.seats===seats&&(v.format|| (v.seats===4&&['scopa','scopone','briscola','asso'].includes(v.game)?'pairs':'individual'))===format&&v.players.length<seats&&now()<(v.matchDeadline||v.created+MATCH_WAIT));
 if(!r){r=newRoom(game,seats,format);r.royaleEnabled=game==='sette'&&royale===true;r.royaleBetSelect=r.royaleEnabled&&betSelect===true;}
 const me=addPlayer(r,name,false);log(r,`${me.name} è entrato. ${r.players.length}/${r.seats} giocatori.`);
 if(r.private&&privateReady(r)){while(r.players.length<r.seats)addPlayer(r,'CPU '+(r.players.length+1),true);}
 if(r.players.length===r.seats)start(r);
 return {token:me.token,roomId:r.id,code:r.code||null};
}
function auth(token){const session=lookupSession(token);if(!session)throw new Error('Sessione scaduta o server riavviato. Torna alla lobby.');session.r.updated=now();session.p.lastSeen=now();return {r:session.r,seat:session.seat};}

function validPhoto(photo){
 if(photo===null||photo==='')return null;
 if(typeof photo!=='string'||photo.length>95000)throw new Error('Foto troppo grande');
 const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo);
 if(!m)throw new Error('Formato foto non valido: usa JPEG, PNG o WebP');
 const bytes=typeof Buffer!=='undefined'?Buffer.from(m[2],'base64'):Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
 if(bytes.length>66000||bytes.length<128)throw new Error('Foto non valida: massimo 65 KB');
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 const webp=String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP';
 if(!(m[1]==='jpeg'&&jpg||m[1]==='png'&&png||m[1]==='webp'&&webp))throw new Error('Foto non valida');
 return 'data:image/'+m[1]+';base64,'+m[2];
}
function profile(token,data){
 const {r,seat}=auth(token),p=r.players[seat];
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Profilo non valido');
 if(Object.prototype.hasOwnProperty.call(data,'avatarId')){const x=Number(data.avatarId);if(!Number.isInteger(x)||x<0||x>11)throw new Error('Avatar non valido');p.avatarId=x;}
 if(Object.prototype.hasOwnProperty.call(data,'name')){const n=String(data.name).trim().replace(/[<>\r\n\t]/g,'').slice(0,24);if(!n)throw new Error('Nickname non valido');p.name=n;}
 if(Object.prototype.hasOwnProperty.call(data,'photoMode')){if(!['avatar','public','room','friends'].includes(data.photoMode))throw new Error('Privacy foto non valida');p.photoMode=data.photoMode;}
 if(Object.prototype.hasOwnProperty.call(data,'photo'))p.photo=validPhoto(data.photo);
 p.profileVersion++;return state(token);
}
function friend(token,target,operation){
 const {r,seat}=auth(token);target=Number(target);
 if(!Number.isInteger(target)||target<0||target>=r.players.length||target===seat||r.players[target].bot)throw new Error('Giocatore non disponibile');
 const key=[seat,target].sort((a,b)=>a-b).join(':');
 if(operation==='request'){
  if(!r.friendPairs.has(key)){if(r.friendRequests.has(target+':'+seat)){r.friendPairs.add(key);r.friendRequests.delete(target+':'+seat);r.friendRequests.delete(seat+':'+target);}else r.friendRequests.add(seat+':'+target);}
 }else if(operation==='accept'){
  if(!r.friendRequests.has(target+':'+seat))throw new Error('Nessuna richiesta di amicizia da accettare');
  r.friendPairs.add(key);r.friendRequests.delete(target+':'+seat);r.friendRequests.delete(seat+':'+target);
 }else if(operation==='remove'){r.friendPairs.delete(key);r.friendRequests.delete(target+':'+seat);r.friendRequests.delete(seat+':'+target);}else throw new Error('Operazione non supportata');
 return state(token);
}
function friendStatus(r,viewer,target){
 if(viewer===target)return 'self';const key=[viewer,target].sort((a,b)=>a-b).join(':');
 if(r.friendPairs.has(key))return 'friend';
 if(r.friendRequests.has(target+':'+viewer))return 'incoming';
 if(r.friendRequests.has(viewer+':'+target))return 'outgoing';
 return 'none';
}
function sharedPhoto(r,viewer,target){
 const p=r.players[target];if(!p||!p.photo)return null;
 if(viewer===target||p.photoMode==='public'||p.photoMode==='room'&&r.private||p.photoMode==='friends'&&friendStatus(r,viewer,target)==='friend')return p.photo;
 return null;
}
function scopaChoices(r,card){if(r.game==='asso'&&card.v===1&&r.table.length)return [{type:'table',picks:r.table.map(c=>c.id),label:'Asso: prendi tutto'}];
 const equal=r.table.filter(c=>c.v===card.v);if(equal.length)return equal.map(c=>({type:'table',picks:[c.id],label:`Prendi ${cardText(c)}`}));
 const opts=[];function gen(pos,sum,arr){if(opts.length>=36||sum>card.v)return;if(sum===card.v&&arr.length){opts.push({type:'table',picks:[...arr],label:`Prendi ${arr.length} carte`});return;}
 for(let i=pos;i<r.table.length;i++)gen(i+1,sum+r.table[i].v,[...arr,r.table[i].id]);}
 gen(0,0,[]);return opts.length?opts:[{type:'drop',picks:[],label:'Scarta sul tavolo'}];
}
function rubaChoices(r,card,seat){const opts=[];for(let i=0;i<r.seats;i++){if(i!==seat){const pile=r.players[i].pile;const top=pile[pile.length-1];if(top&&top.v===card.v)opts.push({type:'steal',target:i,label:`Ruba da ${r.players[i].name} (${pile.length} carte)`});}}
 for(const c of r.table)if(c.v===card.v)opts.push({type:'table',picks:[c.id],label:`Prendi ${cardText(c)}`});
 return opts.length?opts:[{type:'drop',label:'Metti sul tavolo'}];}
function getChoices(r,seat,cardId){const p=r.players[seat];const card=p.hand.find(c=>c.id===cardId);if(!card)throw new Error('Carta non presente nella tua mano');if(r.turn!==seat||r.status!=='playing')throw new Error('Non è il tuo turno');if(['scopa','scopone','asso'].includes(r.game))return scopaChoices(r,card);if(r.game==='ruba')return rubaChoices(r,card,seat);return [{type:'play',label:'Gioca carta'}];}
function finishScopa(r){if(r.table.length){r.players[r.lastCapture??0].pile.push(...r.table);r.table=[];}
 const n=isTeams(r)?2:r.seats;const stats=Array.from({length:n},()=>({cards:[],scope:0,denari:0,primiera:0,points:0,settebello:false}));
 r.players.forEach((p,i)=>{const t=stats[teamFor(r,i)];t.cards.push(...p.pile);t.scope+=r.scopes[i];});
 const highest= (cards,s)=>{const vals={1:16,2:12,3:13,4:14,5:15,6:18,7:21,8:10,9:10,10:10};const x=cards.filter(c=>c.s===s);return x.length?Math.max(...x.map(c=>vals[c.v])):0;};
 stats.forEach(t=>{t.denari=t.cards.filter(c=>c.s===0).length;t.settebello=t.cards.some(c=>c.s===0&&c.v===7);const pri=[0,1,2,3].map(s=>highest(t.cards,s));t.primiera=pri.every(Boolean)?pri.reduce((a,b)=>a+b,0):0;t.points=t.scope+(t.settebello?1:0);});
 const award=(getter)=>{const vals=stats.map(getter);const best=Math.max(...vals);if(best>0&&vals.filter(v=>v===best).length===1)stats[vals.indexOf(best)].points++;};
 award(t=>t.cards.length);award(t=>t.denari);award(t=>t.primiera);
 r.scores=stats.map((s,i)=>({name:labelFor(r,i),points:s.points,cards:s.cards.length,denari:s.denari,scope:s.scope,primiera:s.primiera,settebello:s.settebello}));end(r);
}
function finishBriscola(r){const n=isTeams(r)?2:r.seats;const s=Array.from({length:n},(_,i)=>({name:labelFor(r,i),points:0,cards:0}));r.players.forEach((p,i)=>{s[teamFor(r,i)].points+=p.pile.reduce((a,c)=>a+briscolaPoints(c),0);s[teamFor(r,i)].cards+=p.pile.length;});r.scores=s;end(r);}
function finishRuba(r){r.players[r.lastCapture??0].pile.push(...r.table);r.table=[];
 if(isTeams(r))r.scores=[0,1].map(team=>({name:'Squadra '+(team+1),points:r.players.reduce((sum,p,i)=>sum+(i%2===team?p.pile.length:0),0),cards:r.players.reduce((sum,p,i)=>sum+(i%2===team?p.pile.length:0),0)}));
 else r.scores=r.players.map(p=>({name:p.name,points:p.pile.length,cards:p.pile.length}));end(r);}
function finishSette(r){const b=r.banker;const bank=r.players[b].hand.reduce((s,c)=>s+value(c),0);const scores=r.players.map(p=>({name:p.name,points:0,total:p.hand.reduce((s,c)=>s+value(c),0)}));
 for(let i=0;i<r.seats;i++){if(i===b)continue;const x=scores[i].total;const win=x<=7.5&&(bank>7.5||x>bank);if(win)scores[i].points++;else scores[b].points++;}r.scores=isTeams(r)?[0,1].map(team=>({name:'Squadra '+(team+1),points:scores.reduce((sum,p,i)=>sum+(i%2===team?p.points:0),0),cards:0})):scores;if(r.royale)nc163Finish(r);else end(r);}
function end(r){r.status='finished';r.turn=-1;const best=Math.max(...r.scores.map(s=>s.points));const winners=r.scores.filter(s=>s.points===best);r.result=winners.length===1?`Vince ${winners[0].name} con ${best} punti!`:`Pareggio a ${best} punti.`;log(r,r.result);}
function advance(r,seat){r.turn=(seat+1)%r.seats;}
function play(r,seat,move){if(r.status!=='playing'||r.turn!==seat)throw new Error('Non è il tuo turno');const p=r.players[seat];
 if(r.game==='sette'){
   const action=move.action;if(action!=='hit'&&action!=='stand')throw new Error('Scegli Carta o Sto');
   if(action==='hit'){if(!r.deck.length)throw new Error('Mazzo esaurito');const c=r.deck.pop();p.hand.push(c);log(r,`${p.name} pesca una carta.`);}
   const sum=p.hand.reduce((s,c)=>s+value(c),0);if(action==='stand'||sum>=7.5){r.stood[seat]=true;log(r,`${p.name} si ferma a ${sum}.`);}
   if(r.stood[seat]){const next=(seat+1)%r.seats;if(next===(r.royale?(r.banker+1)%r.seats:0)){finishSette(r);return;}r.turn=next;}
   return;
 }
 const idx=p.hand.findIndex(c=>c.id===move.card);if(idx===-1)throw new Error('Carta non in mano');const card=p.hand[idx];
 const choices=getChoices(r,seat,card.id);
 let choice=choices.find(ch=>ch.type===move.type && ((ch.type==='table'&&JSON.stringify(ch.picks)===JSON.stringify(move.picks))||(ch.type==='steal'&&ch.target===move.target)||(!['table','steal'].includes(ch.type))));
 if(!choice && choices.length===1&&!move.type)choice=choices[0];
 if(!choice)throw new Error('Presa non valida: scegli tra quelle mostrate');
 p.hand.splice(idx,1);
 if(['scopa','scopone','asso'].includes(r.game)){
   if(choice.type==='drop'){r.table.push(card);log(r,`${p.name} posa ${cardText(card)}.`);}else{
     const ids=new Set(choice.picks);const picked=r.table.filter(c=>ids.has(c.id));r.table=r.table.filter(c=>!ids.has(c.id));p.pile.push(card,...picked);r.lastCapture=seat;
     const left=r.players.reduce((n,z)=>n+z.hand.length,0);const last=left===0&&r.deck.length===0;
     if(!r.table.length&&!last){r.scopes[seat]++;log(r,`${p.name} fa SCOPA!`);}else log(r,`${p.name} prende ${picked.length} carte.`);
   }
   advance(r,seat);if(r.players.every(p=>p.hand.length===0)){if(r.deck.length)deal(r,3);else finishScopa(r);}
 }else if(r.game==='ruba'){
   if(choice.type==='steal'){const stolen=r.players[choice.target].pile.splice(0);p.pile.push(...stolen,card);r.lastCapture=seat;log(r,`${p.name} ruba ${stolen.length} carte!`);}
   else if(choice.type==='table'){const ids=new Set(choice.picks);p.pile.push(...r.table.filter(c=>ids.has(c.id)),card);r.table=r.table.filter(c=>!ids.has(c.id));r.lastCapture=seat;log(r,`${p.name} prende una carta.`);}
   else{r.table.push(card);log(r,`${p.name} posa ${cardText(card)}.`);}
   advance(r,seat);if(r.players.every(p=>!p.hand.length)){if(r.deck.length)deal(r,3);else finishRuba(r);}
 }else if(r.game==='briscola'){
   r.trick.push({seat,card});log(r,`${p.name} gioca ${cardText(card)}.`);
   if(r.trick.length<r.seats){advance(r,seat);return;}
   const lead=r.trick[0].card.s,trump=r.trump?.s;
   const power = x => (x.card.s===trump?100: x.card.s===lead?50:0)+briscolaPower(x.card);
   const winner=r.trick.reduce((a,b)=>power(b)>power(a)?b:a).seat;
   r.players[winner].pile.push(...r.trick.map(t=>t.card));r.trick=[];
   log(r,`La presa è di ${r.players[winner].name}.`);
   for(let i=0;i<r.seats;i++){const a=(winner+i)%r.seats;if(r.deck.length)r.players[a].hand.push(r.deck.pop());}
   r.turn=winner;if(r.players.every(p=>p.hand.length===0))finishBriscola(r);
 }
}
// FX132: each CPU plays only on its own turn, visibly and one move at a time.
// The next bot move is delayed so the other player can see the active avatar.
// This is a server-side state transition, never a client-side fake animation.
const CPU_TURN_DELAY_MS=950;
function botStep(r){
 if(r.status!=='playing'||!r.players[r.turn]?.bot){r.botTurnAfter=0;return false;}
 const at=now();
 if(!r.botTurnAfter){r.botTurnAfter=at+CPU_TURN_DELAY_MS;return false;}
 if(at<r.botTurnAfter)return false;
 const seat=r.turn,p=r.players[seat];
 if(r.game==='sette'){
   const total=p.hand.reduce((n,c)=>n+value(c),0);
   play(r,seat,{action:total<5.5?'hit':'stand'});
 }else{
   const card=p.hand[0];
   if(!card){r.botTurnAfter=at+CPU_TURN_DELAY_MS;return false;}
   const choices=getChoices(r,seat,card.id);
   if(!choices.length){r.botTurnAfter=at+CPU_TURN_DELAY_MS;return false;}
   play(r,seat,{card:card.id,...choices[0]});
 }
 r.turnRevision=(r.turnRevision||0)+1;
 r.botTurnAfter=r.status==='playing'&&r.players[r.turn]?.bot?at+CPU_TURN_DELAY_MS:0;
 return true;
}
function state(token){const {r,seat}=auth(token);matchTick();botStep(r);return {royale:nc163View(r),turnRevision:r.turnRevision||0,matchNumber:r.matchNumber||1,rematch:r.game==='sette'?{votes:r.rematchVotes||[],closed:!!r.rematchClosed}:undefined,matchDeadline:r.status==='waiting'?(r.private?(r.privateStartDeadline||0):(r.matchDeadline||r.created+MATCH_WAIT)):0,privateExpected:r.private?r.privateExpected||r.seats:undefined,serverNow:now(),roomId:r.id,code:r.code||null,private:!!r.private,game:r.game,title:RULES[r.game].title,seats:r.seats,format:isTeams(r)?'pairs':'individual',seat,status:r.status,players:r.players.map((p,i)=>({name:p.name,bot:p.bot,handCount:p.hand.length,pileCount:p.pile.length,pileTop:r.game==='ruba'&&p.pile.length?p.pile[p.pile.length-1]:null,team:isTeams(r)?i%2:null,avatarId:p.avatarId,photoVersion:p.profileVersion,photo:sharedPhoto(r,seat,i),photoMode:i===seat?p.photoMode:undefined,friendStatus:friendStatus(r,seat,i),stood:r.stood[i]||false,total:r.game==='sette'&&(i===seat||r.status==='finished')?p.hand.reduce((s,c)=>s+value(c),0):null})),hand:r.players[seat].hand,turn:r.turn,table:r.table,trick:r.trick,deckCount:r.deck.length,trump:r.trump,scope:r.scopes,log:r.log,result:r.result,scores:r.scores,banker:r.banker,setteCards:r.game==='sette'?r.players.map((p,i)=>p.hand.map((c,j)=>(i===seat||r.status==='finished'||j>0)?{id:c.id,s:c.s,v:c.v}:null)):undefined,opponentCards:r.status==='finished'&&r.game==='sette'?r.players.map(p=>p.hand):null};}
function rematch(r,seat,move){
 if(r.game!=='sette')throw Error('Rivincita non disponibile per questo gioco');
 const round=r.matchNumber||1;
 if(move.round!==round){if(Number.isInteger(move.round)&&move.round<round)return;throw Error('Partita cambiata: aggiorna il tavolo');}
 if(r.status!=='finished'||(r.royale&&!r.royale.complete))throw Error('Completa prima la partita');
 if(r.rematchClosed||r.players.some(p=>!p.bot&&!p.token))throw Error('Un avversario ha lasciato il tavolo. Rivincita non disponibile.');
 if(!Array.isArray(r.rematchVotes))r.rematchVotes=[];
 if(!r.rematchVotes.includes(seat))r.rematchVotes.push(seat);
 if(r.players.every((p,i)=>p.bot||r.rematchVotes.includes(i))){
  r.matchNumber=round;start(r);
 }
}
function action(token,move){const {r,seat}=auth(token);if(move?.action==='bet'){nc164Bet(r,seat,move);return state(token);}if(move?.action==='nextRound'){nc163Next(r,seat,move);return state(token);}if(move?.action==='rematch'){rematch(r,seat,move);return state(token);}if(r.royale&&(move?.match!==(r.matchNumber||1)||move?.round!==r.royale.round))throw Error('Round cambiato: aggiorna il tavolo');play(r,seat,move);botStep(r);return state(token);}
function opts(token,card){const {r,seat}=auth(token);botStep(r);return {options:getChoices(r,seat,card)};}
function housekeeping(){const n=now();let removed=0;
 for(const r of rooms.values()){
  const idle=n-r.updated;
  const expire=r.status==='finished'?30*MINUTE:r.status==='waiting'?45*MINUTE:4*60*MINUTE;
  if(idle>expire||(r.status==='waiting'&&n-r.created>2*60*MINUTE)){
   purgeRoom(r);removed++;
  }
 }
 return {removed,rooms:rooms.size};
}
function leave(token){const {r,seat}=auth(token),p=r.players[seat];
 if(r.status==='waiting'){
  r.players.splice(seat,1);if(p.token)playerRoom.delete(p.token);
  if(!r.players.length)purgeRoom(r);else {if(r.private&&r.players.length<2)r.privateStartDeadline=0;log(r,`${p.name} ha abbandonato la sala.`);}
 }else if(r.status==='playing'){
  if(r.game==='sette')r.rematchClosed=true;
  playerRoom.delete(p.token);p.token=null;p.bot=true;p.photo=null;p.photoMode='avatar';p.name=p.name+' (CPU)';
  log(r,`${p.name} continua la partita come giocatore automatico.`);
  if(r.royale?.version===164&&r.royale.betOpen&&r.royale.bets[seat]===null){r.royale.bets[seat]=nc163Stake(r.royale.round);nc164MaybeStart(r);} if(r.players.every(z=>z.bot))purgeRoom(r);else botStep(r);
 }else if(p.token){if(r.game==='sette')r.rematchClosed=true;playerRoom.delete(p.token);p.token=null;p.bot=true;if(r.players.every(z=>z.bot))purgeRoom(r);}
 return {ok:true};}
function statusInfo(){matchTick();const v=[...rooms.values()];return {ok:true,title:'Napoli Carte 3D',onlinePlayers:v.reduce((n,r)=>n+r.players.filter(p=>!p.bot).length,0),activeTables:v.filter(r=>r.status==='playing').length,waitingTables:v.filter(r=>r.status==='waiting').length,games:GAME_IDS};}

/* Game snapshots exclude photo uploads, live audio and chat; session tokens are
   retained only in trusted database storage so an interrupted match can resume. */
function exportSnapshot(){
 const safe=[];
 for(const r of rooms.values()){
  if(!['waiting','playing','finished'].includes(r.status))continue;
  const copy={...r,live:undefined,
   players:r.players.map(p=>({...p,photo:null})),
   friendRequests:[...(r.friendRequests||[])],
   friendPairs:[...(r.friendPairs||[])]};
  safe.push(copy);
 }
 return {version:1,savedAt:now(),rooms:safe};
}
function importSnapshot(snapshot){
 if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.rooms)||snapshot.rooms.length>MAX_ROOMS)throw Error('Snapshot versione non valida');
 const freshRooms=new Map(),freshPlayers=new Map(),keys=new Set();
 for(const src of snapshot.rooms){
  if(!src||typeof src.id!=='string'||src.id.length>100||!GAME_IDS.includes(src.game)||
     !RULES[src.game].seats.includes(src.seats)||(src.format!=null&&!['individual','pairs'].includes(src.format))||src.format==='pairs'&&src.seats!==4||!Array.isArray(src.players)||src.players.length>src.seats||
     !['waiting','playing','finished'].includes(src.status)||freshRooms.has(src.id))throw Error('Snapshot stanza non valida');
  const r={...src,live:undefined,friendRequests:new Set(src.friendRequests||[]),friendPairs:new Set(src.friendPairs||[])};
  r.players=src.players.map(p=>{
   if(!p||typeof p!=='object'||typeof p.name!=='string'||!Array.isArray(p.hand)||!Array.isArray(p.pile))throw Error('Snapshot giocatore non valido');
   return {...p,name:p.name.slice(0,24),photo:null,photoMode:'avatar',lastSeen:now()};
  });
  for(const p of r.players){
   if(p.token){if(typeof p.token!=='string'||p.token.length>180||keys.has(p.token))throw Error('Snapshot token non valido');
    keys.add(p.token);freshPlayers.set(p.token,r.id);}
  }
  if(!Array.isArray(r.deck)||!Array.isArray(r.table)||!Array.isArray(r.trick)||!Array.isArray(r.log))throw Error('Snapshot carte non valido');
  freshRooms.set(r.id,r);
 }
 rooms.clear();playerRoom.clear();
 for(const [id,r] of freshRooms)rooms.set(id,r);
 for(const [token,id] of freshPlayers)playerRoom.set(token,id);
 housekeeping();
 return {rooms:rooms.size,sessions:playerRoom.size};
}

if (typeof module !== 'undefined') module.exports={join,state,action,opts,leave,profile,friend,statusInfo,lookupSession,housekeeping,matchTick,MATCH_WAIT,exportSnapshot,importSnapshot,RULES,rooms,deck40,getChoices,finishScopa,cardText};
