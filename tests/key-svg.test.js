import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoomKeySVG } from '../src/key-svg.js';

test('an SVG room key contains a matching portable link and code, with no executable or external content',()=> {
  const svg=buildRoomKeySVG({mode:'private',code:'A7K9',inviteUrl:'https://chat.example/room/?a=1&b=2#room=A7K9',licenses:'Copyright & license'});
  assert.match(svg,/<metadata id="room-invitation">https:\/\/chat.example\/room\/\?a=1&amp;b=2#room=A7K9<\/metadata>/);
  assert.match(svg,/Works while the host keeps this room open/);
  assert.match(svg,/Copyright &amp; license/);
  assert.equal((svg.match(/class="code"/g)||[]).length,4);
  assert.doesNotMatch(svg,/<script\b|<foreignObject\b|<image\b|onload=|@import/i);
});
test('public keys name the shared destination; invalid, mismatched or executable invitations cannot be exported',()=> {
  const svg=buildRoomKeySVG({mode:'public',inviteUrl:'https://another.example/chat/#public'});
  assert.match(svg,/One shared conversation, from every website/);assert.match(svg,/Open Public Chat/);
  for(const input of [
    {mode:'private',code:'A0I1',inviteUrl:'https://example.com/#room=A0I1'},
    {mode:'private',code:'A7K9',inviteUrl:'https://example.com/#room=B8X4'},
    {mode:'public',inviteUrl:'javascript:alert(1)#public'},
    {mode:'public',inviteUrl:'https://example.com/#room=A7K9'},
  ]) assert.throws(()=>buildRoomKeySVG(input));
});
