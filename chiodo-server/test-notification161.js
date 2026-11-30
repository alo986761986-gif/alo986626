'use strict';
const assert=require('node:assert/strict'),{notificationItems}=require('./profile79.js');
const day='2026-11-30',stamp=day+'T08:03:00Z';
const mission={day,streakStart:'2026-11-24',missions:[{id:'bonus',done:false,claimed:false},{id:'friends',done:true,claimed:false,title:'Amici',xp:20}],boosts:[{days:7,ready:true,claimed:false,xp:125}]};
const req=[{uid:'a',nickname:'A',created_at:stamp}],acc=[{uid:'b',nickname:'B',updated_at:stamp}],chat=[{sender:'c',nickname:'C',newest:'123',created_at:stamp,unread:4,fresh:3,invites:1}],invites=[{id:'abc',game:'sette',nickname:'D',created_at:stamp}];
let r=notificationItems(req,acc,chat,invites,mission,new Set());assert.equal(r.unread,9);assert.equal(r.items.length,7);
r=notificationItems(req,acc,chat,invites,mission,new Set(['daily:'+day,'chat:c:123']));assert.equal(r.unread,5);
chat[0].fresh=0;chat[0].invites=0;assert.equal(notificationItems(req,acc,chat,invites,mission,new Set()).unread,6);
console.log('Notification count: requests, acceptances, individual messages, invites, daily, missions, streak, read markers OK');