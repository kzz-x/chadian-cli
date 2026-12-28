import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {parse,execute} from '../scripts/actions.mjs';

function fixture(t,fields={}){
  const root=mkdtempSync(join(tmpdir(),'upload-policy-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const files=['project','preview','poster'].map((role,i)=>({role,path:['test.html','test.mp4','test.png'][i]}));
  const plan={title:'新建测试',category:'工具',version:'v1',assetKey:'policy-fixture',channel:'硬件部',
    origin:'原创',prompt:'换文字',usage:'本机使用',format:['HTML'],uses:['演示'],style:['白'],keywords:['灯'],dependencies:['无'],files,...fields};
  const assets=files.map(f=>{
    writeFileSync(join(root,f.path),f.role);
    return {...f,sha256:createHash('sha256').update(f.role).digest('hex')};
  });
  writeFileSync(join(root,'投稿清单.json'),JSON.stringify(plan));
  writeFileSync(join(root,'同版预览记录.json'),JSON.stringify({assets,method:'synthetic'}));
  return {root,plan,digest:assets[0].sha256};
}
async function run(c,root,...flags){
  return execute(c,...await parse(['upload',root,'--channel','硬件部','--agent','Codex',...flags]));
}
test('do not discard visibility hints on the way to a team submission',async t=>{
  let called=0;const c={call:async()=>{called++},brief:{admin:true}};
  for(const fields of [{privateCard:true},{isPrivate:true},{privateCard:'true'},{private_owner:'x'},{visibility:'private'},{tags:{privateCard:true}}]){
    const {root}=fixture(t,fields);
    await assert.rejects(run(c,root,'--publish','--apply'),{code:'UPLOAD_SCOPE'});
  }
  for(const f of ['--query','--data'])await assert.rejects(run(c,'unused',f,'{"privateCard":true}','--apply'),{code:'UPLOAD_SCOPE'});
  for(const cmd of ['stage','intake','package-create','import','file-begin'])
    await assert.rejects(parse([cmd,'--data','{"privateCard":true}','--channel','硬件部']),{code:'UPLOAD_SCOPE'});
  assert.equal(called,0);
});
test('normal submissions remain compatible with the original request and channel',async t=>{
  const {root}=fixture(t);
  const calls=[];
  const c={brief:{admin:true},call:async(name,_,{body})=>{
    calls.push(name);
    if(name==='import-check')return {existingCardId:null};
    if(name==='file-begin')return {id:randomUUID(),ready:true};
    assert.equal(name,'package-create');
    assert.equal(Object.hasOwn(body,'privateCard'),false);
    assert.deepEqual(body.tags.频道,['硬件部']);
    return {id:'ok'};
  }};
  assert.equal((await run(c,root)).dryRun,true);
  assert.equal((await run(c,root,'--publish','--apply')).id,'ok');
  assert.equal(calls.filter(n=>n==='package-create').length,1);
});
test('unsupported request stops before login or staging',async()=>{
  await assert.rejects(parse(['upload','x','--channel','硬件部','--publish','--private','--apply']),{code:'ERR_PARSE_ARGS_UNKNOWN_OPTION'});
});
