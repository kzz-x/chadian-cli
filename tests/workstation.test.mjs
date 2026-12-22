import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,existsSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {preparation} from '../scripts/worker.mjs';
import {descriptor,serialize} from '../scripts/review-service-mac.mjs';
import {resolveTool} from '../scripts/lib/review-agent.mjs';
import {execute,parse} from '../scripts/actions.mjs';

function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'chadian-work-'));
  t.after(()=>{if(dirname(dir)===resolve(tmpdir())&&basename(dir).startsWith('chadian-work-'))rmSync(dir,{recursive:true,force:true,maxRetries:3})});
  return dir;
}
test('native OS vault round-trip is isolated and does not leave plaintext or a test entry',t=>{
  const dir=temp(t);
  const vault=pathToFileURL(fileURLToPath(new URL('../scripts/lib/vault.mjs',import.meta.url))).href;
  const code="import * as v from '"+vault+"';"+
    "import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';"+
    "import {readFileSync,existsSync} from 'node:fs';import {join} from 'node:path';"+
    "assert.equal(v.backgroundDirectory(),process.env.CHADIAN_TERMINAL_STATE_DIR);"+
    "await v.checkProtection();const sample={proof:randomUUID(),link:'test',binding:'test'};"+
    "try{await v.saveNative(sample);assert.deepEqual(await v.loadNative(),sample);"+
    "const p=join(v.backgroundDirectory(),'native-review.dpapi');"+
    "if(process.platform==='win32')assert(!readFileSync(p).includes(sample.proof));else assert(!existsSync(p));"+
    "}finally{await v.forgetNative()}await assert.rejects(v.loadNative())";
  const r=spawnSync(process.execPath,['--input-type=module','-e',code],{env:{...process.env,CHADIAN_TERMINAL_STATE_DIR:dir},windowsHide:true,timeout:55000,encoding:'utf8'});
  assert.equal(r.status,0,String(r.error||r.stderr));
});
test('a local vault failure, missing designation or missing private storage prevents a pairing call',async()=>{
  for(const mode of ['permission','storage','vault']){
    const calls=[];
    const c={brief:{canPrepare:mode!=='permission'},call:async n=>{calls.push(n);return {storageReady:mode!=='storage'}}};
    const vault={checkProtection:async()=>{calls.push('vault');throw Error('no storage')}};
    await assert.rejects(preparation(c,['enable'],{apply:true},{vault}));
    assert.deepEqual(calls,mode==='vault'?['background','vault']:['background']);
  }
});
test('only the matching account may prepare, idle queue makes no model call',async()=>{
  const device={link:'demo',proof:randomUUID(),binding:'self'};
  const calls=[];
  const vault={loadNative:async()=>device};
  const c={brief:{canPrepare:true},binding:'someone-else',call:async n=>{
    calls.push(n);
    if(n==='background')return {linked:true,device:device.link};
    if(n==='_prepare')return {items:[]};
    assert.fail(n);
  }};
  const test={vault,analyze:()=>assert.fail('AI should not run')};
  await assert.rejects(preparation(c,['once'],{apply:true},test),{code:'REVIEW_ACCESS'});
  c.binding='self';
  assert.deepEqual(await preparation(c,['once'],{apply:true},test),{results:[]});
  assert.deepEqual(calls,['background','background','_prepare']);
});
test('verify login item format and environment without registering it',{skip:process.platform!=='darwin'},()=>{
  const d=descriptor();
  assert.deepEqual(d.ProgramArguments.slice(2),['prepare','watch','--apply']);
  for(const key of Object.keys(d.EnvironmentVariables))assert(['PATH','CHADIAN_LARK_CLI','CHADIAN_CHROME','CHADIAN_BLENDER'].includes(key));
  const r=spawnSync('/usr/bin/plutil',['-convert','json','-o','-','-'],{input:serialize(),encoding:'utf8'});
  assert.equal(r.status,0);assert.deepEqual(JSON.parse(r.stdout),d);
});
test('agent adapter chooses native executable names and accepts a local JS adapter',async()=>{
  const codex=await resolveTool('codex');
  assert.equal(codex.binary,process.platform==='win32'?'codex.exe':'codex');
  const executable=fileURLToPath(import.meta.url);
  const custom=await resolveTool('custom',{custom:{executable}});
  assert.equal(custom.binary,process.execPath);
  assert.deepEqual(custom.lead,[executable]);
});
test('complete folder preflight on native paths and controlled versioned downloads with receipt',async t=>{
  const folder=join(temp(t),'版本 1');
  mkdirSync(folder);
  const metadata={category:'案例',assetKey:'test-demo',caseSource:'原创',title:'样例',version:'v1',
    uses:['测试'],channel:'前沿部',style:['测试'],format:['HTML'],usage:'示例',prompt:'测试',origin:'原创',
    keywords:['测试'],dependencies:['无'],files:[]};
  const record={method:'fixture',assets:[]};
  const bytes=Buffer.from('sample');
  const sha256=createHash('sha256').update(bytes).digest('hex');
  for(const [role,path] of [['project','工程.html'],['poster','封面.png'],['preview','短片.mp4']]){
    metadata.files.push({role,path});record.assets.push({role,path,sha256});
    writeFileSync(join(folder,path),bytes);
  }
  writeFileSync(join(folder,'投稿清单.json'),JSON.stringify(metadata));
  writeFileSync(join(folder,'同版预览记录.json'),JSON.stringify(record));
  const calls=[];
  const source={asset:'test-demo',stamp:'v1',file:{sha256,bytes:bytes.length},caseUsage:{kind:'recreated',rule:'参考'}};
  const c={brief:{admin:false},call:async(name,args,o)=>{
    calls.push(name);
    if(name==='import-check')return {};
    if(name==='source')return source;
    if(name==='request')return {id:o.body.id,source};
    if(name==='download-file'){await o.sink(bytes);return {bytes:bytes.length}}
    if(name==='receipt'){assert.equal(o.body.digest,sha256);return {}}
    assert.fail(name);
  }};
  await assert.rejects(execute(c,...await parse(['upload',folder,'--channel','汽车部'])),{code:'CHANNEL_MISMATCH'});
  const plan=await execute(c,...await parse(['upload',folder,'--channel','前沿部']));
  assert(plan.dryRun);assert.equal(plan.plan.files.length,3);
  const out=join(folder,'取件.html');
  const command=['download','test-demo','--stamp','v1','--out',out,'--apply'];
  assert((await execute(c,...await parse(command))).blocked);
  assert(!existsSync(out));
  const download=await execute(c,...await parse([...command,'--ack']));
  assert(download.receipt);
  assert.deepEqual(readFileSync(out),bytes);
  assert.deepEqual(calls,['import-check','source','source','request','download-file','receipt']);
});
