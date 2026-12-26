'use strict';
// Fixed destinations only. Validate installed files and protect changes before switching releases.
const fs=require('node:fs'),os=require('node:os'),p=require('node:path'),cp=require('node:child_process');
const {createHash,randomUUID}=require('node:crypto');
const HOME=os.homedir(),roots={shared:'.agents',agy:'.gemini/config',codex:'.codex',opencode:'.config/opencode'};
const get=f=>fs.readFileSync(f),json=f=>JSON.parse(get(f)),hash=b=>createHash('sha256').update(b).digest('hex');
const exists=f=>!!fs.lstatSync(f,{throwIfNoEntry:false});
const valid=v=>typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v);
const cmp=(x,y)=>{const a=x.split('.'),b=y.split('.');return a[0]-b[0]||a[1]-b[1]||a[2]-b[2]};
function ensure(cond,code){if(!cond)throw Object.assign(Error(code),{reason:code})}
function protectedPath(file,folder=false){
  ensure(p.isAbsolute(file),'absolute-path');
  ensure(!file.startsWith("\\\\"),"network-path");
  const chain=[];for(let dir=file;p.dirname(dir)!==dir;dir=p.dirname(dir))chain.push(dir);
  for(const dir of chain.reverse()){if(process.platform==="darwin"&&["/var","/tmp"].includes(dir)&&fs.realpathSync(dir)==="/private"+dir)continue;const a=fs.lstatSync(dir,{throwIfNoEntry:false});if(dir===file&&a&&!folder)ensure(a.nlink===1,'hard-link');if(a)ensure(!a.isSymbolicLink()&&((dir===file&&!folder)?a.isFile():a.isDirectory()),'path-conflict')}
}
function destination(id){
  ensure(Object.hasOwn(roots,id),'bad-target');
  let target=p.resolve(HOME,roots[id],'skills','chadian-cli');
  const userDir=id==='codex'?process.env.CODEX_HOME:id==='opencode'&&process.env.XDG_CONFIG_HOME?p.join(process.env.XDG_CONFIG_HOME,'opencode'):null;
  if(userDir)target=p.resolve(userDir,'skills','chadian-cli');
  protectedPath(target,true);return target;
}
function command(file,args,opts={}){
  const env={...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_ALLOW_PROTOCOL:'https',GH_PROMPT_DISABLED:'1',GH_HOST:'github.com',GIT_CONFIG_NOSYSTEM:'0',GH_NO_UPDATE_NOTIFIER:'1'};
  for(const k of Object.keys(env))if(/^GIT_(EXEC_PATH|CONFIG.*|ASKPASS|TRACE.*|COMMON_DIR|CEILING_DIRECTORIES)$/i.test(k))delete env[k];
  for(const k of ['GIT_WORK_TREE','GIT_DIR','GIT_INDEX_FILE','GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_OBJECT_DIRECTORY','GIT_CONFIG_COUNT','GIT_CONFIG_PARAMETERS','NODE_OPTIONS','NODE_PATH'])delete env[k];
  try{return cp.execFileSync(file,args,{env,stdio:['ignore','pipe','pipe'],timeout:28000,maxBuffer:5e6,windowsHide:true,...opts})}
  catch(e){ensure(false,(p.basename(file).split('.')[0]+':'+(e.code||e.status||'failed')).slice(0,50))}
}
const git=(wd,...args)=>command('git',[...(personal?['-c','credential.helper=','-c','credential.https://github.com.helper=!gh auth git-credential']:[]),'-c','http.followRedirects=false','-c','credential.interactive=false','-c','protocol.file.allow=never','-c','protocol.ext.allow=never','-c','core.hooksPath='+p.join(wd,'no-hooks'),'-C',wd,...args]);
const gh=(...a)=>command('gh',a).toString().trim();
const publisher='kzz-x/chadian-cli';
function tagObject(repo,label){
  const tag='refs/tags/'+label,remote='https://github.com/'+repo+'.git';
  ensure(git(os.tmpdir(),'ls-remote','--get-url',remote).toString().trim()===remote,'origin-changed');
  const rows=git(os.tmpdir(),'ls-remote','--tags',remote,tag,tag+'^{}').toString().trim().split(/\r?\n/).map(s=>s.split(/\s+/));
  const row=key=>rows.find(a=>a[1]===key)?.[0];
  const object=row(tag),commit=row(tag+'^{}')||object;
  ensure(/^[a-f0-9]{40}$/.test(object)&&/^[a-f0-9]{40}$/.test(commit),'tag-unavailable');
  return {remote,tag,object,commit};
}
function safeName(name){
  ensure(typeof name==='string'&&/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name)&&!name.split('/').some(part=>/[.]$/.test(part)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)),'invalid-member');
}
function checkout(repo,label){
  const ref=tagObject(repo,label),root=fs.mkdtempSync(p.join(os.tmpdir(),'chadian-read-'));
  const close=()=>{ensure(p.dirname(root)===p.resolve(os.tmpdir())&&p.basename(root).startsWith('chadian-read-')&&!fs.lstatSync(root).isSymbolicLink(),'temp-path');fs.rmSync(root,{recursive:true,force:true})};
  try{
    git(root,'init','--bare','--template=','--quiet','.');
    git(root,'fetch','--no-tags','--no-write-fetch-head','--quiet','--depth=1',ref.remote,ref.tag);
    ensure(git(root,'rev-parse',ref.object+'^{commit}').toString().trim()===ref.commit,'tag-drift');
    const paths=new Map(git(root,'ls-tree','-rz',ref.commit).toString().split('\0').filter(Boolean).map(s=>{const [meta,f]=s.split('\t');return [f,meta]}));
    function read(file){safeName(file);ensure(/^100(644|755) blob /.test(paths.get(file)),'invalid-blob');return git(root,'show',ref.commit+':'+file)}
    return {read,close,commit:ref.commit};
  }catch(e){close();throw e}
}
function knownAlias(dest){
  const scripts=p.join(dest,'scripts');if(!fs.lstatSync(scripts,{throwIfNoEntry:false})?.isSymbolicLink())return false;
  const primary=p.join(destination('shared'),'scripts');protectedPath(primary,true);
  ensure(fs.realpathSync(scripts).toLowerCase()===fs.realpathSync(primary).toLowerCase(),'unknown-alias');
  return true
}
function inspect(dest,alias){
  const pathFor=name=>p.join(alias&&name.startsWith('scripts/')?alias:dest,name);
  for(const f of ['manifest.json','scripts/package.json'])protectedPath(pathFor(f));
  const pkg=json(pathFor('scripts/package.json'));
  ensure(pkg.name==='chadian-cli'&&valid(pkg.version),'bad-package');
  const raw=get(p.join(dest,'manifest.json')),list=JSON.parse(raw),seen=new Set(['manifest.json']),allowed=new Set(['manifest.json']);
  ensure(Array.isArray(list)&&list.length>0&&list.length<=250,'bad-manifest');
  for(const {name,sha256} of list){
    safeName(name);ensure(!seen.has(name.toLowerCase())&&/^[0-9a-f]{64}$/.test(sha256),'bad-manifest');seen.add(name.toLowerCase());
    let part='';for(const segment of name.split('/')){part+=part?'/'+segment:segment;allowed.add(part)}
    const f=pathFor(name);protectedPath(f);ensure(hash(get(f))===sha256,'local-edits');
  }
  ensure(['scripts/chadian.mjs','install.mjs','skill.md','scripts/package.json'].every(f=>seen.has(f)),'incomplete');
  function visit(dir,prefix=''){for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    const loc=prefix+e.name;if(e.isFile()&&['.DS_Store','Thumbs.db'].includes(e.name)&&fs.lstatSync(p.join(dir,e.name)).nlink===1)continue;if(alias&&loc==='scripts'&&knownAlias(dest))continue;ensure(!e.isSymbolicLink(),'linked-content');
    if(loc==='scripts/node_modules'&&e.isDirectory()&&personal&&pkg.channel){const mods=fs.readdirSync(p.join(dir,e.name),{withFileTypes:true});ensure(mods.every(x=>(x.name==='playwright-core'&&x.isDirectory())||(x.name==='.package-lock.json'&&x.isFile())||(x.name==='.bin'&&x.isDirectory())),'extra-dependency');continue;}
    ensure(allowed.has(loc),'custom-content');if(e.isDirectory())visit(p.join(dir,e.name),loc+'/');
  }}
  visit(dest);return {pkg,raw,list,seen}
}
function copyPackage(ready,rel){
  const manifest=rel.read('manifest.json'),entries=JSON.parse(manifest);
  ensure(Array.isArray(entries)&&entries.length>0&&entries.length<=250,'bad-manifest');
  for(const {name,sha256} of entries){
    safeName(name);const data=rel.read(name);ensure(hash(data)===sha256,'release-digest');
    const file=p.join(ready,name);fs.mkdirSync(p.dirname(file),{recursive:true});fs.writeFileSync(file,data,{flag:'wx'});
  }
  fs.writeFileSync(p.join(ready,'manifest.json'),manifest,{flag:'wx'});
}
function move(from,to){
 for(let i=0;;i++){
  ensure(!exists(to),'destination-changed');
  protectedPath(p.dirname(from),true);protectedPath(p.dirname(to),true);
  try{return fs.renameSync(from,to)}catch(e){
   if(process.platform!=='win32'||!['EPERM','EBUSY','EACCES'].includes(e.code)||i>=5)throw e;
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,60*(i+1));
  }
 }
}
function exchange({dest,ready,alias,prior,target,backup,guard,verify}){
  const dirs=[{dest,ready,backup}];
  if(alias){
    const a=p.join(p.dirname(p.dirname(alias)),'.chadian-cli-backups');protectedPath(a,true);fs.mkdirSync(a,{recursive:true});
    const temp=fs.mkdtempSync(p.join(a,'new-link-'));
    for(const entry of fs.readdirSync(ready,{withFileTypes:true})){
      if(entry.name==='scripts')continue;
      fs.cpSync(p.join(ready,entry.name),p.join(temp,entry.name),{recursive:true,errorOnExist:true,force:false})
    }
    fs.symlinkSync(p.join(dest,'scripts'),p.join(temp,'scripts'),'junction');
    dirs.push({dest:alias,ready:temp,backup:p.join(a,'chadian-cli-'+randomUUID())});
  }
  let completed=false;
  try{
    guard.lease();
    if(personal&&dest===destination('shared'))ensure(Boolean(alias)===knownAlias(destination('agy')),'alias-state-changed');
    ensure(inspect(dest).raw.equals(prior.raw),'installation-changed');
    if(alias)ensure(knownAlias(alias)&&inspect(alias,dest).raw.equals(prior.raw),'alias-changed');
    for(const item of dirs){
      ensure(!exists(item.backup),'backup-conflict');
      move(item.dest,item.backup);item.saved=true;
      move(item.ready,item.dest);item.switched=true;
    }
    ensure(inspect(dest).raw.equals(target.raw),'post-install');
    if(alias)ensure(knownAlias(alias)&&inspect(alias,dest).raw.equals(target.raw),'post-alias');
    verify(dest);
    completed=true;
  }finally{
    try{
      if(!completed)for(const item of dirs.reverse()){
        if(item.switched)move(item.dest,item.ready);
        if(item.saved&&!exists(item.dest))move(item.backup,item.dest);
      }
    }finally{guard.release()}
  }
  return {status:'updated',latest:target.pkg.version,alias:!!alias,backup:p.basename(backup)};
}
const personal=false,channel=null,repo=publisher,prefix='v';

// One entry for normal calls, direct references and installation. No persistent registration.
function latestVersion(tags,prefix){
 const values=tags.split(/\r?\n/).filter(t=>t.startsWith(prefix)).map(t=>t.slice(prefix.length)).filter(valid).sort(cmp);
 ensure(values.length,'no-stable-release');return values.at(-1);
}
function editionCheck(data){
 const {pkg,seen}=data;
 ensure(valid(pkg.version)&&pkg.name==='chadian-cli','invalid-package');
 ensure(!Object.hasOwn(pkg,'channel')&&!seen.has('scripts/review-limits.ps1')&&!seen.has('scripts/lib/work-guard.mjs'),'protected-channel');
 return data;
}
function inspectPackage(dir,alias){
 ensure(!p.resolve(dir).startsWith('\\\\')&&fs.lstatSync(dir).isDirectory(),'unsafe-destination');
 const data=editionCheck(inspect(dir,alias));
 const lock=json(p.join(alias||dir,'scripts/package-lock.json'));
 ensure(data.pkg.version===lock.version&&lock.packages?.['']?.version===data.pkg.version,'version-mismatch');
 return data;
}
function layout(dir){
 const shared=destination('shared'),agy=destination('agy');
 let dest=dir,alias=null;
 if(personal&&(dir===shared||dir===agy)&&knownAlias(agy)){dest=shared;alias=agy}
 const local=inspectPackage(dest);
 if(alias)ensure(inspectPackage(alias,dest).raw.equals(local.raw),'alias-drift');
 return {dest,alias,local};
}
function reviewGuard(dest){
 if(!personal)return {probe(){},lease(){},release(){}};
 throw Error('wrong-channel');
}
function applyInstalled({dest,ready,backup,prior,target,check}){
 const current=layout(dest);
 ensure(current.dest===dest&&current.local.raw.equals(prior.raw),'installation-changed');
 ensure(cmp(target.pkg.version,prior.pkg.version)>=0,'no-downgrade');

 const guard=reviewGuard(dest);
 return exchange({dest,ready,alias:current.alias,prior,target,backup,guard,verify:check});
}
function releaseVersion(){

 let tag;
 try{tag=gh('release','view','-R',repo,'--json','tagName','--jq','.tagName')}
 catch{
   const target='https://github.com/'+repo+'/releases/latest';
   const url=command('curl',['-q','--proto','=https','--max-time','15','-sS','-I','-o',os.devNull,'-w','%{redirect_url}',target]).toString().trim();
   const expected='https://github.com/'+repo+'/releases/tag/';
   ensure(url.startsWith(expected),'release-origin');tag=url.slice(expected.length);
 }
 ensure(tag.startsWith('v')&&valid(tag.slice(1)),'invalid-release');return tag.slice(1);
}
function rawPublic(label,name){
 safeName(name);
 return command('curl',['-q','--proto','=https','--max-time','20','--fail','--silent','--show-error','https://raw.githubusercontent.com/'+repo+'/'+label+'/'+name]);
}
function publicDownload(version){
 const label='v'+version;ensure(!personal&&valid(version),'not-public');
 try{return checkout(repo,label)}catch(err){
  // No Git client is needed for a released, checksummed public payload.
  const pinned=rawPublic(label,'manifest.json');return {read:n=>n==='manifest.json'?pinned:rawPublic(label,n),close(){}};
 }
}
function verifiedRelease(current,next,prior){
 ensure(valid(current)&&valid(next)&&cmp(next,current)>0,'invalid-update');

 const old=personal?checkout(repo,prefix+current):publicDownload(current);
 try{ensure(old.read('manifest.json').equals(prior.raw),'old-manifest-differs')}finally{old.close()}
 const ref=personal?checkout(repo,prefix+next):publicDownload(next);
 try{
  const pkg=JSON.parse(ref.read('scripts/package.json'));
  ensure(pkg.name==='chadian-cli'&&pkg.version===next,'release-tag-mismatch');
  ensure(!pkg.channel,'wrong-channel');
  return ref;
 }catch(e){ref.close();throw e}
}
// Remember the exact directory created for this attempt. Never glob backups or follow links.
function stagedRelease(backups,apply){
 const dir=fs.mkdtempSync(p.join(backups,'candidate-'));
 const original=fs.lstatSync(dir,{bigint:true});
 let installed=false;
 try{
  const result=apply(dir);installed=true;return result;
 }finally{
  if(!installed&&exists(dir)){
   protectedPath(backups,true);
   const now=fs.lstatSync(dir,{bigint:true});
   ensure(p.dirname(dir)===backups&&/^candidate-[a-zA-Z0-9_-]+$/.test(p.basename(dir))&&now.isDirectory()&&!now.isSymbolicLink()&&now.dev===original.dev&&now.ino===original.ino,'candidate-changed');
   fs.rmSync(dir,{recursive:true,force:false,maxRetries:3});
  }
 }
}
function checkCall(dir,mode,fetchVersion=releaseVersion){
 const {dest,alias,local}=layout(dir),version=local.pkg.version;
 const installed=Object.keys(roots).find(k=>{try{return destination(k)===dest}catch{return false}});
 ensure(installed&&destination(installed)===dest,'use-installed-entry');
 if(mode==='--local')return 'local '+version;
 const latest=fetchVersion();ensure(valid(latest),'invalid-release');
 if(cmp(latest,version)<=0)return (version===latest?'current ':'ahead ')+version;
 if(mode==='--check')return 'available '+latest;
 ensure(!inside(dest,process.cwd()),'run-outside-install');
 if(alias)ensure(!inside(alias,process.cwd()),'run-outside-install');
 reviewGuard(dest).probe();
 const ref=verifiedRelease(version,latest,local);
 try{
  const backups=p.join(p.dirname(p.dirname(dest)),'.chadian-cli-backups');protectedPath(backups,true);
  fs.mkdirSync(backups,{recursive:true,mode:0o700});
  return stagedRelease(backups,ready=>{
    const backup=p.join(backups,'chadian-cli-'+version+'-'+randomUUID());
    copyPackage(ready,ref);const target=inspectPackage(ready);
    ensure(target.pkg.version===latest,'wrong-version');

    const verify=where=>{
     command(process.execPath,[p.join(where,'scripts/chadian.mjs'),'help','verify']);
     ensure(inspectPackage(where).raw.equals(target.raw),'post-install');
    };
    verify(ready);applyInstalled({dest,ready,backup,prior:local,target,check:verify});
    return 'updated '+latest;
  });
 }finally{ref.close()}
}
function inside(dir,f){const rel=p.relative(dir,p.resolve(f));return !rel||(!p.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+p.sep))}
module.exports={move,releaseVersion,inspectPackage,layout,reviewGuard,applyInstalled,checkCall,latestVersion,cmp,exchange,protectedPath,inside};
if(require.main===module){
 try{const mode=process.argv[2];ensure(process.argv.length<=3&&(!mode||['--check','--local'].includes(mode)),'usage');console.log(checkCall(__dirname,mode))}
 catch(e){const code=e.reason||e.code||'unavailable';console.error('blocked '+String(code).slice(0,56));process.exitCode=1}
}
