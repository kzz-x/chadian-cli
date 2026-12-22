import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,existsSync,mkdirSync,readdirSync,rmSync} from 'node:fs';
import {join,dirname,basename,delimiter,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {supported,targetPath,findTool,programPath} from '../scripts/platform.mjs';
import {execute,parse} from '../scripts/actions.mjs';
import {connect} from '../scripts/transport.mjs';
import {saveFile} from '../scripts/files.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
function fixture(t){
  const tmp=mkdtempSync(join(tmpdir(),'chadian-装 机-'));
  const env={...process.env,USERPROFILE:tmp,HOME:tmp,APPDATA:join(tmp,'AppData'),LOCALAPPDATA:join(tmp,'Local'),
    CODEX_HOME:join(tmp,'Custom Codex'),XDG_CONFIG_HOME:join(tmp,'Custom Config'),CHADIAN_SITE:'',CHADIAN_LARK_CLI:''};
  function run(args,code=0,cmd=process.execPath){
    const r=spawnSync(cmd,args,{env,encoding:'utf8',windowsHide:true,cwd:tmp,timeout:30000});
    assert.equal(r.status,code,String(r.error||r.stderr||r.stdout));
    return r;
  }
  assert.equal(run(['-p','require("node:os").homedir()']).stdout.trim(),tmp);
  t.after(()=>{if(dirname(tmp)===resolve(tmpdir())&&basename(tmp).startsWith('chadian-装 机-'))rmSync(tmp,{recursive:true,force:true,maxRetries:3})});
  return {tmp,env,run,install:(target,flags=[],code=0)=>run([join(root,'install.mjs'),'--target',target,...flags],code)};
}
test('supported hosts and agent locations',()=>{
  for(const os of ['darwin','win32'])for(const arch of ['arm64','x64'])assert(supported(os,arch));
  assert(!supported('win32','ia32'));
  assert(!supported('linux','arm64'));
  assert.equal(targetPath('agy','/Users/Test',{},'darwin'),'/Users/Test/.gemini/config/skills/chadian-cli');
  assert.equal(targetPath('shared','D:\\Home',{},'win32'),'D:\\Home\\.agents\\skills\\chadian-cli');
  assert.throws(()=>targetPath('unknown'));
  assert.equal(programPath('chrome',{CHADIAN_CHROME:'custom'}),'custom');
  if(process.platform==='darwin')assert.match(programPath('blender',{}),/^\/Applications\//);
});
test('install into four isolated agent directories twice, without credentials',t=>{
  const {tmp,env,install,run}=fixture(t);
  for(const target of ['agy','codex','opencode','shared']){
    const dest=targetPath(target,tmp,env);
    assert(dest.startsWith(tmp));
    assert.match(install(target).stdout,/installed/);
    assert.match(install(target).stdout,/ready/);
    assert.equal(readFileSync(join(dest,'SKILL.md'),'utf8'),readFileSync(join(root,'SKILL.md'),'utf8'));
    assert(!existsSync(join(dest,'scripts','node_modules')));
    const res=JSON.parse(run([join(dest,'scripts','chadian.mjs'),'help','pending']).stdout);
    assert.equal(res.data.verb,'GET');
  }
  assert(!existsSync(join(tmp,'.config','chadian-cli','site.txt')));
  assert(!existsSync(join(tmp,'Library','LaunchAgents')));
});
test('preserve changed files and require explicit upgrades, keeping the previous payload',t=>{
  const {tmp,env,install}=fixture(t);
  const dest=targetPath('agy',tmp,env);
  install('agy');
  const doc=join(dest,'README.md');
  writeFileSync(doc,'local edits');
  install('agy',['--upgrade'],1);
  assert.equal(readFileSync(doc,'utf8'),'local edits');
  const file=join(dest,'manifest.json');
  const m=JSON.parse(readFileSync(file,'utf8'));
  m.find(x=>x.name==='README.md').sha256=createHash('sha256').update('local edits').digest('hex');
  writeFileSync(file,JSON.stringify(m));
  install('agy',[],1);
  install('agy',['--upgrade']);
  const backups=join(dirname(dirname(dest)),'.chadian-cli-backups');
  const items=readdirSync(backups);
  assert.equal(items.length,1);
  assert.equal(readFileSync(join(backups,items[0],'README.md'),'utf8'),'local edits');
  assert.deepEqual(readFileSync(doc),readFileSync(join(root,'README.md')));
});
test('reject an altered installer payload before creating a destination',t=>{
  const {tmp,env,run}=fixture(t);
  const source=join(tmp,'unpacked');
  for(const name of ['manifest.json',...JSON.parse(readFileSync(join(root,'manifest.json'),'utf8')).map(f=>f.name)]){
    mkdirSync(dirname(join(source,name)),{recursive:true});
    copyFileSync(join(root,name),join(source,name));
  }
  writeFileSync(join(source,'scripts','actions.mjs'),'unexpected edit');
  run([join(source,'install.mjs'),'--target','agy'],1);
  assert(!existsSync(targetPath('agy',tmp,env)));
});
test('installed CLI uses a local Feishu executable and user identity, including spaces and Chinese paths',t=>{
  const {tmp,env,install,run}=fixture(t);
  const windows=process.platform==='win32';
  const bin=join(tmp,'test bin');
  mkdirSync(bin);
  const f=join(bin,windows?'lark-cli.cmd':'lark-cli');
  const js="const a=process.argv.slice(2).join(' ');if(a==='auth status --json') console.log(JSON.stringify({appId:'demo',identities:{user:{available:true,openId:'local'}}}));else if(a==='api GET /open-apis/authen/v1/user_info --as user')console.log(JSON.stringify({data:{open_id:'local'}}));else process.exit(2)";
  if(windows)writeFileSync(join(bin,'test.cjs'),js);
  writeFileSync(f,windows?'@node "%~dp0test.cjs" %*\r\n':'#!/usr/bin/env node\n'+js+'\n',{mode:0o700});
  env.PATH=[bin,dirname(process.execPath)].join(delimiter);
  assert.equal(findTool('lark-cli',env),f);
  install('agy');
  const entry=join(targetPath('agy',tmp,env),'scripts','chadian.mjs');
  const {data}=JSON.parse(run([entry,'doctor']).stdout);
  assert.equal(data.larkCli,true);
  assert.equal(data.feishu,true);
  assert.equal(data.platform,process.platform);
  assert.equal(data.arch,process.arch);
  assert.equal(data.browserLogin,false);
  env.CHADIAN_LARK_CLI='relative';
  assert.equal(JSON.parse(run([entry,'doctor']).stdout).data.feishu,false);
  run([entry,'verify'],1);
});
test('old PowerShell command still installs on Windows',{skip:process.platform!=='win32'},t=>{
  const {tmp,env,run}=fixture(t);
  run(['-NoProfile','-File',join(root,'install.ps1'),'-Target','AGY'],0,'pwsh.exe');
  assert(existsSync(join(targetPath('agy',tmp,env),'SKILL.md')));
});
test('mocked identity binds requests, posts exact source and verifies a download without overwriting',async t=>{
  const {tmp}=fixture(t);
  const file=join(tmp,'新 工程.html'),bytes=Buffer.from('<main>demo</main>');
  writeFileSync(file,bytes);
  const digest=createHash('sha256').update(bytes).digest('hex');
  const binding='c'.repeat(64),calls=[];
  let closed=false;
  const c=await connect('upload',async()=>({
    close:async()=>{closed=true},
    request:async(p,sink)=>{
      if(p.name==='whoami')return {protocol:1,fingerprint:'me',binding,writer:true,admin:false};
      assert.equal(p.binding,binding);
      calls.push(p.name);
      switch(p.name){
        case 'file-begin':assert.equal(p.body.digest,digest);return {id:'demo',partSize:2097152,parts:[]};
        case 'file-put':assert.deepEqual(Buffer.from(p.raw,'base64'),bytes);return {};
        case 'file-finish':return {ready:true};
        case 'intake':assert.deepEqual(p.body,{project:'demo',origin:'original',channel:'知危'});return {id:'test-draft',channel:'知危'};
        case 'download-file':await sink(bytes);return {bytes:bytes.length};
        default:assert.fail(p.name);
      }
    },
  }),()=> 'me');
  assert((await execute(c,...await parse(['upload',file,'--origin','原创','--channel','知危']))).dryRun);
  assert.equal(calls.length,0);
  assert.equal((await execute(c,...await parse(['upload',file,'--origin','原创','--channel','知危','--apply']))).id,'test-draft');
  const out=join(tmp,'下载 副本.html');
  await assert.rejects(saveFile(c,'download-file',[],{out},{sha256:'wrong'}));
  assert(!existsSync(out));
  assert.equal((await saveFile(c,'download-file',[],{out},{sha256:digest})).digest,digest);
  await assert.rejects(saveFile(c,'download-file',[],{out},{sha256:digest}));
  assert.deepEqual(readFileSync(out),bytes);
  assert.deepEqual(calls,['file-begin','file-put','file-finish','intake','download-file','download-file']);
  await c.close();
  assert(closed);
});
