import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { PeerServer } from 'peer';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';

const output=process.argv[2]||'test-results/design-interactions'; fs.mkdirSync(output,{recursive:true});
const signal=await new Promise(resolve=>PeerServer({host:'127.0.0.1',port:0},resolve));
process.env.VITE_PEER_HOST='127.0.0.1'; process.env.VITE_PEER_PORT=String(signal.address().port); process.env.VITE_PEER_SECURE='false'; process.env.VITE_TEST_PUBLIC_PORT=String(signal.address().port);
await build({resolve:{alias:[{find:/^\.\/public-peer-config\.js$/,replacement:fileURLToPath(new URL('./fixtures/public-peer-config.js',import.meta.url))}]},build:{outDir:'test-results/design-build',emptyOutDir:true},logLevel:'error'});
const server=await serve('test-results/design-build',0), browser=await launch(), base=`http://127.0.0.1:${server.address().port}/`;
const errors=[],checks=[],sequences=[],invitationStates=[]; let failure;
const pass=text=> {checks.push(text);console.log(`PASS ${text}`);};
async function film(page,name,action,settle) {
  const client=await page.context().newCDPSession(page); let last=-1000;
  const start=Date.now(),frames=[];
  client.on('Page.screencastFrame',event=> {
    void client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
    const elapsed=Date.now()-start;
    if(elapsed-last<60||frames.length>240) return; last=elapsed;
    const file=`${name}-${String(frames.length).padStart(2,'0')}.jpg`;
    fs.writeFileSync(`${output}/${file}`,Buffer.from(event.data,'base64')); frames.push({file,elapsedMs:elapsed});
  });
  await client.send('Page.startScreencast',{format:'jpeg',quality:88,maxWidth:1440,maxHeight:1000,everyNthFrame:1});
  await page.waitForTimeout(100); const actionAtMs=Date.now()-start; await action(); await settle(); const settledAtMs=Date.now()-start;
  let fullyVisibleAtMs;
  if(name.endsWith('navigation')) {
    await page.waitForFunction(()=>[...document.querySelectorAll('.page-curtain>i')].every(element=>Math.abs(new DOMMatrix(getComputedStyle(element).transform).d)<.01));
    fullyVisibleAtMs=Date.now()-start;
  } else {
    await page.waitForFunction(()=>!document.querySelector('.opening-token')); fullyVisibleAtMs=Date.now()-start;
  }
  await page.waitForTimeout(500);
  await client.send('Page.stopScreencast'); await client.detach(); sequences.push({name,actionAtMs,settledAtMs,fullyVisibleAtMs,frames});
}
async function settledInvitation(page,code,entry) {
  await page.waitForFunction(code=> {
    const field=document.getElementById('room-code-input'),join=document.getElementById('join-btn'),create=document.getElementById('create-btn');
    return field.value===code&&document.getElementById('mode-private').getAttribute('aria-selected')==='true'&&document.getElementById('mode-public').getAttribute('aria-selected')==='false'&&join.classList.contains('button-primary')&&getComputedStyle(join).backgroundColor==='rgb(242, 242, 242)'&&getComputedStyle(document.getElementById('join-form')).order==='-2'&&join.getBoundingClientRect().bottom<=innerHeight&&join.getBoundingClientRect().top<create.getBoundingClientRect().top;
  },code,{timeout:3000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  invitationStates.push({entry,...await page.evaluate(()=>({selectedPrivate:document.getElementById('mode-private').getAttribute('aria-selected'),selectedPublic:document.getElementById('mode-public').getAttribute('aria-selected'),code:document.getElementById('room-code-input').value,joinClass:document.getElementById('join-btn').className,joinFill:getComputedStyle(document.getElementById('join-btn')).backgroundColor,joinBottom:document.getElementById('join-btn').getBoundingClientRect().bottom,createTop:document.getElementById('create-btn').getBoundingClientRect().top,viewportHeight:innerHeight,headlineFont:getComputedStyle(document.getElementById('hero-title')).fontSize}))});
}
try {
  const desktop=await browser.newPage({viewport:{width:1440,height:1000}});
  const phone=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
  for(const page of [desktop,phone]) page.on('pageerror',error=>errors.push(error.message));
  await desktop.goto(base); await phone.goto(base);
  assert.equal(await desktop.locator('#public-shortcuts [data-tile]').count(),4);
  const mainAction=await phone.locator('#public-btn').boundingBox(); assert.ok(mainAction.y+mainAction.height<=844);
  await phone.locator('#quick-code').tap();
  assert.equal(await phone.locator('#mode-private').getAttribute('aria-selected'),'true');
  assert.equal(await phone.locator('#room-code-input').evaluate(element=>element===document.activeElement),true);
  const codeField=phone.locator('#room-code-input');
  await codeField.fill('A7K9');
  const keyBox=await codeField.boundingBox();
  await codeField.tap({position:{x:keyBox.width*.375,y:keyBox.height/2}});
  await phone.keyboard.insertText('8');
  assert.equal(await codeField.inputValue(),'A8K9');
  await codeField.press('ControlOrMeta+A');
  assert.equal(await phone.locator('#private-address .is-selected').count(),4);
  await phone.screenshot({path:`${output}/code-field-selected.png`,fullPage:true});
  await codeField.press('ArrowRight'); await codeField.press('Backspace');
  assert.equal(await codeField.inputValue(),'A8K');
  assert.equal(await phone.locator('#private-address i').allTextContents().then(parts=>parts.join('')),'A8K·');
  await phone.screenshot({path:`${output}/code-field-edited.png`,fullPage:true});
  pass('the large code field supports native touch replacement, select-all, arrow editing and deletion; visible cells preserve the actual input value');
  await phone.locator('#room-code-input').fill('A0I1'); await phone.locator('#room-code-input').press('Enter');
  assert.equal(await phone.locator('#room-code-input').getAttribute('aria-invalid'),'true');
  assert.ok((await phone.locator('.skip-link').boundingBox()).y<0);
  assert.notEqual(await phone.locator('.skip-link').evaluate(element=>getComputedStyle(element).clipPath),'none');
  await phone.screenshot({path:`${output}/invalid-code-touch.png`,fullPage:true});
  pass('four functional shortcuts and phone Type action select the native code field; invalid input has no floating skip link');
  await phone.locator('#mode-private').focus(); await phone.keyboard.press('ArrowLeft');
  assert.equal(await phone.locator('#mode-public').getAttribute('aria-selected'),'true');
  assert.equal(await phone.locator('#mode-public').evaluate(element=>element===document.activeElement),true);
  pass('public/private tabs support arrow-key selection and keep focus visible');
  await desktop.locator('#username').fill('Alex');
  await film(desktop,'public-entry',()=>desktop.locator('#quick-public').click(),()=>desktop.locator('#room').waitFor({state:'visible',timeout:25000}));
  const firstEntry=sequences.at(-1);
  assert.ok(firstEntry.settledAtMs-firstEntry.actionAtMs<2500,'The first visitor must open the isolated public room without a missing-peer timeout');
  assert.equal(await desktop.locator('#room-title').textContent(),'Public Chat');
  assert.equal(await desktop.locator('#public-wordmark').isVisible(),true);
  await desktop.screenshot({path:`${output}/public-empty-desktop.png`});
  await desktop.locator('#leave-btn').click();
  await film(desktop,'public-exit',()=>desktop.locator('#confirm-exit').click(),()=>desktop.locator('#lobby').waitFor({state:'visible'}));
  assert.equal(await desktop.locator('#chat-box').textContent(),'');
  pass('All welcome opens the actual public destination; entering/leaving carries the same four tiles and clears the view');
  await desktop.locator('#quick-create').click();
  await desktop.locator('#room').waitFor({state:'visible',timeout:25000});
  const code=await desktop.locator('#display-code').textContent(); assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  const exported=await desktop.locator('#copy-code-btn').evaluate(element=> {
    const transfer=new DataTransfer();element.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:transfer}));
    return {uri:transfer.getData('text/uri-list'),text:transfer.getData('text/plain')};
  });
  assert.equal(new URL(exported.uri).hash,`#room=${code}`);assert.equal(exported.uri,exported.text);
  const originalOrigin=new URL(phone.url()).origin;
  await phone.locator('.address-preview').evaluate((element,uri)=> {
    const transfer=new DataTransfer();transfer.setData('text/uri-list',uri);window.testInvitationTransfer=transfer;
    element.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  },exported.uri);
  await phone.screenshot({path:`${output}/invitation-drop-ready.png`,fullPage:true});
  await phone.locator('.address-preview').evaluate(element=>element.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:window.testInvitationTransfer})));
  assert.equal(await codeField.inputValue(),code);assert.equal(new URL(phone.url()).origin,originalOrigin);assert.equal(await phone.locator('#room').isVisible(),false);
  await codeField.evaluate((element,code)=> {const data=new DataTransfer();data.setData('text',`https://another.example/chat/?from=friend#room=${code}`);element.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));},code);
  assert.equal(await codeField.inputValue(),code);
  await phone.screenshot({path:`${output}/invitation-pasted-url.png`,fullPage:true});
  pass('native DOM drag/paste events export the actual private invitation and import another origin’s link without navigating or autojoining (event simulation)');
  await phone.locator('#mode-public').click();
  await phone.goto(`${base}#room=${code}`);await settledInvitation(phone,code,'public to private hash change');
  await phone.screenshot({path:`${output}/invitation-from-public-mobile.png`});
  await phone.reload();await settledInvitation(phone,code,'fresh invitation document');
  await phone.screenshot({path:`${output}/invitation-mobile.png`});
  const join=await phone.locator('#join-btn').boundingBox(); assert.ok(join.y+join.height<=844,`Invitation Join bottom ${join.y+join.height}`);
  await phone.locator('#username').fill('Mia'); await phone.locator('#join-btn').tap();
  await phone.locator('#room').waitFor({state:'visible',timeout:25000});
  await desktop.locator('#msg-input').fill('An actual room, opened with the C tile.'); await desktop.locator('#send-btn').click();
  await phone.getByText('An actual room, opened with the C tile.',{exact:true}).waitFor();
  await phone.screenshot({path:`${output}/private-room-mobile.png`});
  pass('Create shortcut opens a real private room; mobile invitation joining fits in the first viewport and messages arrive');
  await phone.setViewportSize({width:390,height:400});
  await phone.locator('#msg-input').focus(); await phone.locator('#msg-input').fill('A draft with less room for the keyboard.');
  const composer=await phone.locator('#msg-input').boundingBox(), send=await phone.locator('#send-btn').boundingBox();
  assert.ok(composer.y>=0&&composer.y+composer.height<=400&&send.y+send.height<=400);
  await phone.screenshot({path:`${output}/private-room-keyboard-height.png`});
  await phone.setViewportSize({width:844,height:390});
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await phone.screenshot({path:`${output}/private-room-landscape.png`});
  await phone.setViewportSize({width:390,height:844});
  assert.equal(await phone.locator('#msg-input').inputValue(),'A draft with less room for the keyboard.');
  pass('a 400px available phone viewport keeps the focused composer and Send visible; landscape and resize preserve the draft (browser simulation)');
  await desktop.getByRole('link',{name:'How rooms work',exact:true}).click(); await desktop.locator('#help-dialog').waitFor({state:'visible'});
  assert.equal(await desktop.locator('#peer-count').textContent(),'2 in room'); await desktop.keyboard.press('Escape');
  await desktop.locator('#leave-btn').click(); await desktop.locator('#confirm-exit').click();
  await desktop.locator('#lobby').waitFor({state:'visible'}); await phone.locator('#lobby').waitFor({state:'visible'});
  assert.equal(await codeField.inputValue(),'');
  assert.equal(await phone.locator('#create-btn').evaluate(element=>element.classList.contains('button-primary')),true);
  assert.equal(await phone.locator('#join-btn').evaluate(element=>element.classList.contains('button-primary')),false);
  assert.match(await phone.locator('#status-text').textContent(),/Create a new room or enter another invitation/);
  await phone.screenshot({path:`${output}/closed-room-recovery.png`,fullPage:true});
  pass('a definitively closed private room retires its code and makes Create the primary recovery action');
  await codeField.evaluate(element=> {const data=new DataTransfer();data.setData('text','https://another.example/wherever#public');element.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));});
  assert.equal(await phone.locator('#mode-public').getAttribute('aria-selected'),'true');assert.equal(await phone.locator('#room').isVisible(),false);assert.equal(new URL(phone.url()).origin,originalOrigin);
  pass('a pasted public invitation selects the one shared destination while preserving this website and requiring explicit Join');
  await desktop.locator('#mode-public').click();
  await film(desktop,'guide-navigation',()=>desktop.locator('.quick-guide').click(),()=>desktop.waitForURL('**/how-it-works.html'));
  assert.equal(await desktop.locator('h1').isVisible(),true);
  await film(desktop,'lobby-navigation',()=>desktop.getByRole('link',{name:'Back to the lobby',exact:true}).click(),()=>desktop.waitForURL(url=>url.pathname==='/'));
  pass('How shortcut and return use the real page transition; in-room help preserves the connection');
  await desktop.locator('#mode-private').click();await desktop.locator('#room-code-input').fill('B7K9');
  await desktop.evaluate(()=> {dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  await desktop.locator('#room-code-input').fill('B8K9');
  assert.equal(await desktop.locator('#private-address').isVisible(),true);assert.equal(await desktop.locator('#public-shortcuts').isVisible(),false);
  pass('a restored private lobby keeps its editable address mode after page lifecycle events (event simulation)');
  await desktop.locator('#mode-public').click();
  await desktop.setViewportSize({width:320,height:800}); assert.equal(await desktop.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await desktop.screenshot({path:`${output}/reflow-320.png`,fullPage:true});
  pass('the four-key system and entry remain usable at 320 CSS pixels');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(`${output}/report.json`,JSON.stringify({checks,errors,sequences,invitationStates,transport:'real WebRTC with isolated PeerServer',capture:'actual CDP screencast JPEG frames; elapsed times measured at receipt, no interpolated frames',date:new Date().toISOString()},null,2));
} catch(error) {failure=error;console.error(error);}
finally {
  await browser.close(); server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); signal.closeAllConnections(); await new Promise(resolve=>signal.close(resolve)); process.exit(failure?1:0);
}
