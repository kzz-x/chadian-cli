import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {canonical} from '../scripts/site.mjs';
import {connect} from '../scripts/transport.mjs';
import {parse,execute} from '../scripts/actions.mjs';

const root=new URL('../',import.meta.url);
test('installed payload matches manifest',()=>{
  const entries=JSON.parse(readFileSync(new URL('manifest.json',root)));
  const paths=new Set();
  for(const {name,sha256} of entries){
    assert.match(name,/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*(\/[a-zA-Z0-9_-][a-zA-Z0-9._-]*)*$/);
    assert(!paths.has(name));
    paths.add(name);
    assert.equal(createHash('sha256').update(readFileSync(new URL(name,root))).digest('hex'),sha256,name);
  }
  for(const name of ['SKILL.md','scripts/chadian.mjs','scripts/site.mjs','scripts/transport.mjs','references/operations.md'])assert(paths.has(name));
});
test('arbitrary or lookalike origins fail closed',()=>{
  for(const s of ['https://example.org','https://wrong.feishuapp.com/app/app_example/','http://other.feishuapp.com/app/app_x/','https://x.feishuapp.com.evil.invalid/app/app_example/','file:///sample'])assert.equal(canonical(s),'');
});
test('help works without account setup or rendering dependencies',()=>{
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('scripts/chadian.mjs',root)),'help','pending'],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).data.verb,'GET');
});
test('a mismatched identity never gets a business request and is closed',async()=>{
  let closed=false;
  const open=async()=>({request:async({name})=>{assert.equal(name,'whoami');return {protocol:1,fingerprint:'other',binding:'b'.repeat(64)}},close:async()=>{closed=true}});
  await assert.rejects(connect('show',open,()=> 'self'),e=>e.code==='IDENTITY');
  assert(closed);
});
test('a changed local identity prevents a write',async()=>{
  let active='member';
  const open=async()=>({request:async({name})=>{assert.equal(name,'whoami');return {protocol:1,fingerprint:active,binding:'b'.repeat(64)}},close:async()=>{}});
  const c=await connect('edit',open,()=>active);
  active='other';
  assert.throws(()=>c.call('patch',['test'],{body:{}}),e=>e.code==='IDENTITY');
  await c.close();
});
test('member verification skips admin-only operations',async()=>{
  const actual=[];
  const responses={session:{admin:false,writer:true},index:{assets:[]},inbox:{count:0},pending:{items:[]}};
  const c={brief:{admin:false,writer:true},call:async n=>{actual.push(n);return responses[n]}};
  const result=await execute(c,...await parse(['verify']));
  assert.equal(result.admin,false);assert.equal(result.writer,true);
  assert.deepEqual(actual,['session','index','inbox','pending']);
});
test('self approval is blocked before any write',async()=>{
  const c={brief:{admin:true},call:async n=>{assert.equal(n,'draft');return {id:'test',own:true,state:'submitted',revision:1}}};
  await assert.rejects(execute(c,...await parse(['approve','test','--kind','draft','--apply'])),/不可审核本人/);
});
test('other administrators verify without the designated workstation',async()=>{
  const responses={session:{admin:true,writer:true},index:{assets:[]},inbox:{count:0},pending:{items:[]}};
  const c={brief:{admin:true,writer:true,canPrepare:false},call:async n=>{assert(Object.hasOwn(responses,n));return responses[n]}};
  const result=await execute(c,...await parse(['verify']));
  assert.equal(result.admin,true);assert.equal(result.preparation,undefined);
});
test('listing changes default to a dry run',async()=>{
  const result=await execute({call:async()=>assert.fail('write attempted')},...await parse(['unpublish','example-card']));
  assert.equal(result.dryRun,true);
});
