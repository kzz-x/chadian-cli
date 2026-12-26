import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {update} from '../tools/update.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'chadian-update-test-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const dest=join(dir,'skills','chadian-cli');
 const files=v=>({'SKILL.md':'test','scripts/package-lock.json':JSON.stringify({version:v,packages:{'':{version:v}}}),'scripts/package.json':JSON.stringify({name:'chadian-cli',version:v}),'install.mjs':'// test','scripts/chadian.mjs':'// test'});
 const read=(v,name)=>name==='manifest.json'?JSON.stringify(Object.entries(files(v)).map(([name,data])=>({name,sha256:createHash('sha256').update(data).digest('hex')}))):files(v)[name];
 for(const name of [...Object.keys(files('1.0.0')),'manifest.json']){
   mkdirSync(dirname(join(dest,name)),{recursive:true});writeFileSync(join(dest,name),read('1.0.0',name));
 }
 const ver=(d=dest)=>JSON.parse(readFileSync(join(d,'scripts/package.json'))).version;
 const run=(opts={})=>update({dest,read,latest:'1.1.0',apply:true,check:()=>{},...opts});
 return {dest,ver,run,read};
}
test('check only, upgrade, backup, repeat and no downgrade',t=>{
 const {run,ver}=fixture(t);
 assert.equal(run({apply:false}).status,'available');assert.equal(ver(),'1.0.0');
 const result=run();assert.equal(result.status,'updated');assert.equal(ver(result.backup),'1.0.0');
 assert.equal(ver(),'1.1.0');assert.equal(run().status,'current-or-newer');
 assert.equal(run({latest:'0.9.0'}).status,'current-or-newer');
});
test('post-switch failure restores old CLI',t=>{
 const {run,ver,dest}=fixture(t);
 assert.throws(()=>run({check:d=>{if(d===dest)throw Error('smoke')}}),/smoke/);assert.equal(ver(),'1.0.0');
});
test('reject unexpected payload and local edits before replacing',t=>{
 const {run,ver,dest,read}=fixture(t);
 assert.throws(()=>run({read:(v,name)=>name==='install.mjs'?'broken':read(v,name)}));
 writeFileSync(join(dest,'install.mjs'),'custom');assert.throws(()=>run());assert.equal(ver(),'1.0.0');
});
test('preserve extra content, skip reviewer, never install on an empty machine',t=>{
 const {run,dest}=fixture(t);
 writeFileSync(join(dest,'custom'),'local');
 assert.throws(()=>run());assert(existsSync(join(dest,'custom')));
 writeFileSync(join(dest,'scripts/review-limits.ps1'),'');
 assert.equal(run().status,'protected');assert.equal(run({dest:join(dest,'missing')}).status,'not-installed');
});
