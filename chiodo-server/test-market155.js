'use strict';
// Run ONLY with a disposable local PostgreSQL database.
const assert=require('node:assert/strict'), crypto=require('node:crypto');
const social=require('./social70.js'),market=require('./market83.js');
(async()=>{
 if(!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL||''))throw Error('Use an isolated local database');
 const uid='qa-market-'+crypto.randomUUID(),other=uid+'-other',db=social.db();
 try{
  await market.setup();
  assert.equal((await market.read(uid)).balance,500);
  await db.query('INSERT INTO nc_admob_rewards(transaction_id,firebase_uid,amount) VALUES($1,$2,350)',[uid,uid]);
  const first=await market.purchase(uid,'avatar_1');
  assert.equal(first.balance,350);assert.equal(first.equipped.avatar,'avatar_1');assert.equal(first.spendingEnabled,true);
  const copies=await Promise.all([market.purchase(uid,'frame_1'),market.purchase(uid,'frame_1')]);
  assert.equal(copies.filter(x=>!x.alreadyOwned).length,1);
  assert.equal((await market.read(uid)).balance,50);
  await assert.rejects(market.purchase(uid,'cards_1'),e=>e.status===409);
  await assert.rejects(market.equip(other,'avatar_1'),e=>e.status===403);
  assert.equal((await market.read(other)).balance,500);
  console.log('Market: verified credits, duplicate protection, equipment, insufficient funds, account isolation OK');
 }finally{
  await db.query('DELETE FROM nc_market_equipment WHERE uid=$1',[uid]);
  await db.query('DELETE FROM nc_market_purchases WHERE uid=$1',[uid]);
  await db.query('DELETE FROM nc_admob_rewards WHERE transaction_id=$1',[uid]);
  await db.end();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});