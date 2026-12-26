import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import p from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import gate from '../check.cjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const ver=JSON.parse(fs.readFileSync(p.join(root,'scripts/package.json'))).version;
function fixture(t){
 const home=fs.mkdtempSync(p.join(fs.realpathSync(os.tmpdir()),'cli-call-'));
 const loc=p.join(home,'.agents','skills','chadian-cli');
 for(const f of ['manifest.json',...JSON.parse(fs.readFileSync(p.join(root,'manifest.json'))).map(e=>e.name)]){
   fs.mkdirSync(p.dirname(p.join(loc,f)),{recursive:true});fs.copyFileSync(p.join(root,f),p.join(loc,f));
 }
 const env={...process.env,HOME:home,USERPROFILE:home,LOCALAPPDATA:p.join(home,'Local')};
 t.after(()=>{if(p.dirname(home)===fs.realpathSync(os.tmpdir())&&p.basename(home).startsWith('cli-call-'))fs.rmSync(home,{recursive:true,force:true})});
 function run(code){
  return spawnSync(process.execPath,['-e',"const g=require('./check.cjs');"+code],{cwd:loc,env,encoding:'utf8',windowsHide:true});
 }
 return {loc,run,home};
}
test('stable numeric versions ignore lookalikes and previews',()=>{
 assert.equal(gate.latestVersion('v1.8.5\nv1.10.0\nv1.10.0-beta\nv2.00.4\nalt-v2.0.0\nv1.9.8','v'),'1.10.0');
 assert.throws(()=>gate.latestVersion('bad-v1.8.0','v'));
});
test('same version is checked before discovery and extra files are kept',t=>{
 const {loc,run}=fixture(t);
 fs.writeFileSync(p.join(loc,'.DS_Store'),'test');
 assert.equal(run("console.log(g.checkCall(process.cwd(),null,()=> '"+ver+"'))").stdout.trim(),'current '+ver);
 assert.equal(run("console.log(g.checkCall(process.cwd(),'--check',()=> '99.0.0'))").stdout.trim(),'available 99.0.0');
 fs.writeFileSync(p.join(loc,'mine.txt'),'test');
 assert.throws(()=>gate.inspectPackage(loc),/custom-content/);
 assert.equal(fs.readFileSync(p.join(loc,'mine.txt'),'utf8'),'test');
 fs.appendFileSync(p.join(loc,'SKILL.md'),'local edits');
 assert.match(run("g.checkCall(process.cwd(),null,()=>{throw Error('must not query')})").stderr,/local-edits/);
});
test('failed health check rolls back before releasing the guard',t=>{
 const {loc,home}=fixture(t);
 const prior=gate.inspectPackage(loc),ready=p.join(home,'new'),backup=p.join(home,'old');
 fs.cpSync(loc,ready,{recursive:true});
 let released=false;
 assert.throws(()=>gate.exchange({dest:loc,ready,backup,prior,target:prior,guard:{lease(){},release(){released=true}},verify(){throw Error('simulate failure')}}),/simulate failure/);
 assert.ok(released&&fs.existsSync(ready)&&!fs.existsSync(backup)&&gate.inspectPackage(loc).raw.equals(prior.raw));
});

test("refuse to replace an already occupied path",t=>{
 const {loc,home}=fixture(t);
 assert.throws(()=>gate.move(loc,home),/destination-changed/);
 assert.equal(gate.inspectPackage(loc).pkg.version,ver);
});

for(const phase of ['verify','switch'])test('checkCall cleans only its own candidate on '+phase+' failure',t=>{
 const {run,loc,home}=fixture(t);
 const backups=p.join(home,'.agents','.chadian-cli-backups');
 fs.mkdirSync(backups,{recursive:true});
 fs.writeFileSync(p.join(backups,'keep'),'previous');
 const before=fs.readFileSync(p.join(loc,'manifest.json'));
 const r=run('('+function simulate(phase){
   const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict');
   const dest=process.cwd(),read=f=>fs.readFileSync(p.join(dest,f)),code=read('check.cjs').toString();
   const next=new Map(),list=JSON.parse(read('manifest.json'));
   for(const item of list){
     let data=read(item.name);
     if(['scripts/package.json','scripts/package-lock.json'].includes(item.name)){
       const obj=JSON.parse(data);obj.version='99.0.0';if(obj.packages)obj.packages[''].version=obj.version;
       data=Buffer.from(JSON.stringify(obj));
       item.sha256=require('node:crypto').createHash('sha256').update(data).digest('hex');
     }
     next.set(item.name,data);
   }
   let closed=false,checked=0;
   next.set('manifest.json',Buffer.from(JSON.stringify(list)));
   const mock={read:n=>next.get(n),close(){closed=true}};
   const cli={exports:{}};
   // Only replace transport, device probing and the external help process in this child.
   const offline=code.replace('const ref=verifiedRelease(version,latest,local);','const ref=mock;')
     .replace('function reviewGuard(','function originalReviewGuard(')
     .replace('function command(','function originalCommand(');
   const command=(_exe,args)=>{
     if(args[1]==='help'&&++checked===(phase==='verify'?1:2))throw Error('expected-failure');
   };
   new Function('module','require','mock','reviewGuard','command',offline)(cli,require,mock,()=>({probe(){},lease(){},release(){}}),command);
   process.chdir(require('node:os').homedir());
   assert.throws(()=>cli.exports.checkCall(dest,null,()=> '99.0.0'),/expected-failure/);
   assert(closed);assert.equal(checked,phase==='verify'?1:2);
 }.toString()+')('+JSON.stringify(phase)+')');
 assert.equal(r.status,0,r.stderr);
 assert.deepEqual(fs.readdirSync(backups),['keep']);
 assert.deepEqual(gate.inspectPackage(loc).raw,before);
});
