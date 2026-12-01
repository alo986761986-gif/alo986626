'use strict';
// This suite must only target the disposable CI database. No production URL is used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {Pool}=require('pg');
const royale=require('./banco170.js');
const core=require('./banco92-core.js');
test('PostgreSQL: authentication boundary, explicit stake, locking, rollback, persistence, full payout', {timeout:120000}, async()=>{
 const url=new URL(process.env.FX170_TEST_DATABASE_URL||'postgresql://fx170:fx170_test_only@127.0.0.1:5432/fx170_test');
 assert.equal(url.protocol,'postgresql:');
 assert.equal(url.hostname,'127.0.0.1');
 assert.equal(url.pathname,'/fx170_test');
 const admin=new Pool({connectionString:url.href});
 const schema='fx170_ci_'+crypto.randomBytes(8).toString('hex');
 let pool;
 try{
  await admin.query('CREATE SCHEMA '+schema);
  pool=new Pool({connectionString:url.href,options:'-c search_path='+schema,max:8});
  const social={initialize:async()=>{},db:()=>pool};
  await pool.query('CREATE TABLE nc_social_users(uid text PRIMARY KEY, nickname varchar(24) NOT NULL)');
  await pool.query('CREATE TABLE nc_social_blocks(owner text,blocked text,PRIMARY KEY(owner,blocked))');
  for(const name of ['alice','bob','cara','dino','eva','fede','gigi','hugo','iris','jane','karl','lina'])await pool.query('INSERT INTO nc_social_users(uid,nickname) VALUES($1,$2)',[name,name]);
  let now=Date.now();const clock=()=>now;
  let game=royale.service(social,{clock});
  await game.setup();
  await assert.rejects(game.list('unknown'),{status:409});
  const before=await game.list('alice');assert.equal(before.balance,500);
  await assert.rejects(game.create('alice',{stake:1000,capacity:4}),{status:409});
  const privateRoom=await game.create('alice',{stake:100,capacity:4,ticketCount:2,mode:'private'});
  const rid=privateRoom.room.id, code=privateRoom.room.code;
  assert.equal(privateRoom.balance,500);
  assert.equal((await game.list('bob')).rooms.length,0);
  await assert.rejects(game.enter('bob',{roomId:rid,expectedStake:100}),{status:403});
  const quote=await game.quote('bob',{code});assert.equal(quote.stake,100);assert.equal(quote.ticketCount,2);
  await assert.rejects(game.enter('bob',{code,expectedStake:50}),{status:409});
  await assert.rejects(game.enter('bob',{code}),{status:409});
  await pool.query('INSERT INTO nc_social_blocks VALUES($1,$2)',['alice','cara']);
  await assert.rejects(game.enter('cara',{code,expectedStake:100}),{status:403});
  const joined=await game.enter('bob',{code,expectedStake:100});
  assert.equal(joined.balance,500);assert.equal(joined.joined,2);
  await assert.rejects(game.start('bob',rid),{status:403});
  // Force the second participant's debit to fail after the first debit;
  // verify that both the room transition and the first ledger mutation roll back.
  await pool.query("CREATE FUNCTION fail_bob_debit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.uid='bob' AND NEW.balance<OLD.balance THEN RAISE EXCEPTION 'injected test failure'; END IF; RETURN NEW; END $$");
  await pool.query('CREATE TRIGGER ci_fail_bob BEFORE UPDATE ON nc_banco170_accounts FOR EACH ROW EXECUTE FUNCTION fail_bob_debit()');
  await assert.rejects(game.start('alice',rid));
  let rows=(await pool.query("SELECT uid,balance FROM nc_banco170_accounts WHERE uid IN ('alice','bob') ORDER BY uid")).rows;
  assert.deepEqual(rows,[{uid:'alice',balance:500},{uid:'bob',balance:500}]);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM nc_banco170_ledger WHERE event LIKE 'stake:%'")).rows[0].n,0);
  assert.equal((await game.state('alice',rid)).room.status,'waiting');
  await pool.query('DROP TRIGGER ci_fail_bob ON nc_banco170_accounts');
  const results=await Promise.all([game.start('alice',rid),game.start('alice',rid),game.start('alice',rid)]);
  for(const r of results){assert.equal(r.balance,400);assert.equal(r.pot,200);assert.equal(r.room.status,'playing');assert.equal(r.tickets.length,2);assert.ok(r.tickets.every(core.validateTicket));assert.equal(Object.hasOwn(r,'deck'),false);}
  assert.equal((await game.state('bob',rid)).balance,400);
  assert.equal((await game.leave('bob',rid)).reconnect,true);
  await assert.rejects(game.state('cara',rid),{status:403});
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM nc_banco170_ledger WHERE event LIKE 'stake:%'")).rows[0].n,2);
  // Reopen connections and instantiate a fresh service: the game must not depend on process memory.
  await pool.end();pool=new Pool({connectionString:url.href,options:'-c search_path='+schema,max:8});
  game=royale.service({initialize:async()=>{},db:()=>pool},{clock});
  const resumed=await game.state('bob',rid);assert.equal(resumed.balance,400);assert.equal(resumed.pot,200);
  now+=91*6000;
  await Promise.all([game.tick(),game.state('alice',rid),game.state('bob',rid)]);
  const finalA=await game.state('alice',rid),finalB=await game.state('bob',rid);
  assert.equal(finalA.finished,true);assert.equal(finalB.finished,true);
  assert.deepEqual(finalA.drawn,finalB.drawn);assert.equal(new Set(finalA.drawn).size,finalA.drawn.length);
  assert.equal(finalA.prizeDetails.length,5);assert.equal(finalA.balance+finalB.balance,1000);
  const ledger=(await pool.query('SELECT count(*)::int AS events,coalesce(sum(delta),0)::int AS net FROM nc_banco170_ledger WHERE room_id=$1',[rid])).rows[0];
  assert.equal(ledger.net,0);assert.ok(ledger.events>=7);
  await game.start('alice',rid);await game.tick();
  assert.deepEqual((await pool.query('SELECT count(*)::int AS events,coalesce(sum(delta),0)::int AS net FROM nc_banco170_ledger WHERE room_id=$1',[rid])).rows[0],ledger);
  const reconciliation=await pool.query('SELECT a.uid FROM nc_banco170_accounts a LEFT JOIN nc_banco170_ledger l ON l.uid=a.uid GROUP BY a.uid,a.balance HAVING a.balance<>COALESCE(SUM(l.delta),0)');
  assert.equal(reconciliation.rowCount,0);
  // Public rooms: fixed stakes and player cap, no debit before starting, cancellation is free.
  const pub=await game.create('dino',{stake:150,capacity:2,ticketCount:1});
  assert.equal((await game.list('eva')).rooms.find(r=>r.id===pub.room.id).stake,150);
  await game.enter('eva',{roomId:pub.room.id,expectedStake:150});
  await assert.rejects(game.enter('fede',{roomId:pub.room.id,expectedStake:150}),{status:409});
  await game.leave('dino',pub.room.id);await game.leave('eva',pub.room.id);
  assert.equal((await game.list('dino')).balance,500);assert.equal((await game.list('eva')).balance,500);
  // No references to the purchased-credit ledger.
  const tables=await pool.query("SELECT tablename FROM pg_tables WHERE schemaname=$1",[schema]);
  assert.ok(tables.rows.every(x=>/^nc_(banco170_|social_)/.test(x.tablename)));
  // Exercise the exact authenticated JSON entry point used by the FX170 Android bridge.
  const socialModule=require('./social70.js'), saved={...socialModule};
  const oldEnabled=process.env.BANCO_ROYALE_ENABLED;
  Object.assign(socialModule,{initialize:async()=>{},db:()=>pool,firebase:async(req)=>{const uid=req.headers['x-firebase-token'];if(!['gigi','hugo','iris'].includes(uid))throw Object.assign(Error('Sessione non valida'),{status:401});return uid;}});
  const legacy=require('./banco92.js');
  const call=async(uid,body)=>legacy.route({method:'POST',url:'/banco92/join',headers:{'x-firebase-token':uid},async *[Symbol.asyncIterator](){yield JSON.stringify(body);}},(status,body)=>({status,body}),'/banco92/join');
  const bridge=(uid,royaleOp,input={})=>call(uid,{mode:'royale170',royaleOp,...input});
  try{
   process.env.BANCO_ROYALE_ENABLED='false';
   assert.equal((await bridge('gigi','capabilities')).body.enabled,false);
   assert.equal((await bridge('gigi','create',{stake:100,capacity:2})).status,503);
   process.env.BANCO_ROYALE_ENABLED='true';
   assert.equal((await bridge('invalid','list')).status,401);
   assert.equal((await bridge('gigi','capabilities')).body.enabled,true);
   const private170=await bridge('gigi','create',{stake:100,capacity:2,ticketCount:1,roomMode:'private'});
   assert.equal(private170.status,200);assert.equal(private170.body.balance,500);
   const code170=private170.body.room.code,id170=private170.body.room.id;
   const quote170=await bridge('hugo','quote',{code:code170});assert.equal(quote170.body.stake,100);
   assert.equal((await bridge('hugo','join',{code:code170,expectedStake:50})).status,409);
   assert.equal((await bridge('hugo','join',{code:code170,expectedStake:100})).status,200);
   const start170=await bridge('gigi','start',{roomId:id170});assert.equal(start170.status,200);assert.equal(start170.body.balance,400);
   const s170=await bridge('hugo','state',{roomId:id170});assert.equal(s170.body.balance,400);assert.equal(s170.body.pot,200);
   const free=await call('iris',{mode:'private',tickets:1,capacity:2});assert.equal(free.status,200);assert.equal(free.body.room.mode,'private');assert.equal(Object.hasOwn(free.body,'royaleVersion'),false);
   assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM nc_banco170_accounts WHERE uid='iris'")).rows[0].n,0);
   console.log('FX170 Android bridge passed: authentication boundary, feature flag, stake quote, exact acceptance, legacy free room');
  }finally{Object.assign(socialModule,saved);if(oldEnabled===undefined)delete process.env.BANCO_ROYALE_ENABLED;else process.env.BANCO_ROYALE_ENABLED=oldEnabled;}
  console.log('FX170 PostgreSQL integration passed: isolated schema, atomic rollback, three concurrent starts, restart, exact reconciliation, private/public rooms');
 }finally{
  if(pool)await pool.end();
  await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
  await admin.end();
 }
});
