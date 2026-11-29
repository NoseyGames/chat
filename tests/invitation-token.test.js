import test from 'node:test';
import assert from 'node:assert/strict';
import { readInvitation } from '../src/invitation-token.js';

test('portable invitations read exact codes or HTTP links across origins without opening a URL',()=> {
  for(const value of [' a7k9 ','#room=a7k9','https://north.example/chat/?source=friend#room=A7K9','http://south.localhost:4401/another/path#room=A7K9']) assert.deepEqual(readInvitation(value),{mode:'private',code:'A7K9'});
  assert.deepEqual(readInvitation('https://a-different.example/?ref=invite#public'),{mode:'public'});
  assert.deepEqual(readInvitation('#public'),{mode:'public'});
});
test('portable invitations reject ambiguous codes, extra fragment data and executable schemes',()=> {
  for(const value of ['A0I1','A7K99','#room=A7K9&extra=1','#room=%41%37%4B%39','javascript:alert(1)#room=A7K9','data:text/html,#public','https://example.com/#public-more','<b>A7K9</b>',null,'x'.repeat(4097)]) assert.equal(readInvitation(value),null,String(value));
});
