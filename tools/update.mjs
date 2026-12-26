// Run with Node from a fresh official checkout. No new installs or background services.
import gate from '../check.cjs';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,readdirSync,mkdirSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {targetPath} from '../scripts/platform.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const repository='kzz-x/chadian-cli';
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_ALLOW_PROTOCOL:'https',GH_PROMPT_DISABLED:'1',GH_HOST:'github.com'};
for(const k of Object.keys(env))if(/^GIT_(DIR|COMMON_DIR|WORK_TREE|EXEC_PATH|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG.*|ASKPASS|TRACE.*|INDEX_FILE)$/i.test(k)||['NODE_OPTIONS','NODE_PATH'].includes(k))delete env[k];
const options={env,windowsHide:true,timeout:25000,stdio:['ignore','pipe','pipe']};
const git=(...args)=>execFileSync('git',['-c','http.followRedirects=false','-c','credential.interactive=false','-c','core.hooksPath='+join(root,'.no-hooks'),'-C',root,...args],options);
const sha=v=>createHash('sha256').update(v).digest('hex');
const version=s=>typeof s==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(s);
function ensure(ok,msg='文件不符合官方版本，已保留安装。'){if(!ok)throw Error(msg)}
function newer(a,b){
 ensure(version(a)&&version(b));
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];
 return false;
}
function clean(dir,expected){
 ensure(lstatSync(dir).isDirectory());
 const files=new Set(['manifest.json']);
 const paths=new Set();
 const manifest=readFileSync(join(dir,'manifest.json'));
 ensure(sha(manifest)===sha(expected));
 for(const {name,sha256} of JSON.parse(expected)){
  ensure(/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name)&&!files.has(name));
  files.add(name);
  let path=dir;
  for(const part of name.split('/')){
    path=join(path,part);paths.add(path);
    ensure(!lstatSync(path).isSymbolicLink());
  }
  ensure(lstatSync(path).isFile()&&sha(readFileSync(path))===sha256);
 }
 ensure(files.has('scripts/chadian.mjs')&&files.has('install.mjs')&&files.has('scripts/package.json'));
 paths.add(join(dir,'manifest.json'));
 function visit(d){
   for(const item of readdirSync(d,{withFileTypes:true})){
     const p=join(d,item.name);
     if(item.isFile()&&['.DS_Store','Thumbs.db'].includes(item.name)&&lstatSync(p).nlink===1)continue;
     ensure(paths.has(p)&&!item.isSymbolicLink(),'存在本地扩展、依赖或改动，保留原安装。');
     if(item.isDirectory())visit(p);
   }
 }
 visit(dir);
}
function smoke(dest){
 for(const cmd of ['verify','use'])execFileSync(process.execPath,[join(dest,'scripts','chadian.mjs'),'help',cmd],options);
}
export function update({dest,latest,apply,read,check=smoke}){
 if(!existsSync(dest))return {status:'not-installed'};
 ensure(lstatSync(dest).isDirectory()&&lstatSync(join(dest,'scripts')).isDirectory());
 const pkg=JSON.parse(readFileSync(join(dest,'scripts/package.json')));
 if(pkg.channel||existsSync(join(dest,'scripts/review-limits.ps1'))||existsSync(join(dest,'scripts/lib/work-guard.mjs')))return {status:'protected'};
 ensure(pkg.name==='chadian-cli'&&version(pkg.version));
 const current=pkg.version;
 if(!newer(latest,current))return {status:'current-or-newer',current,latest};
 const old=read(current,'manifest.json');
 clean(dest,old);
 if(!apply)return {status:'available',current,latest};
 const manifest=read(latest,'manifest.json');
 const parent=dirname(dest),backups=join(dirname(parent),'.chadian-cli-backups');
 mkdirSync(backups,{recursive:true,mode:0o700});ensure(lstatSync(backups).isDirectory());
 const backup=join(backups,'chadian-cli-'+current+'-'+randomUUID());
 const tmp=mkdtempSync(join(parent,'.chadian-update-'));
 let keep=false;
 try{
   for(const {name,sha256} of JSON.parse(manifest)){
     ensure(/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name));
     const p=join(tmp,name),data=read(latest,name);
     ensure(sha(data)===sha256);
     mkdirSync(dirname(p),{recursive:true,mode:0o700});
     writeFileSync(p,data,{flag:'wx'});
   }
   writeFileSync(join(tmp,'manifest.json'),manifest,{flag:'wx'});
   clean(tmp,manifest);gate.inspectPackage(tmp);
   const candidate=JSON.parse(readFileSync(join(tmp,'scripts/package.json')));
   ensure(candidate.version===latest&&candidate.name===pkg.name&&!candidate.channel);
   check(tmp);
   clean(dest,old);gate.inspectPackage(dest);
   gate.move(dest,backup);
   let replaced=false;
   try{
     ensure(!existsSync(dest));gate.move(tmp,dest);replaced=true;
     clean(dest,manifest);gate.inspectPackage(dest);check(dest);
   }catch(err){
     if(replaced){gate.move(dest,tmp);keep=true}
     if(!existsSync(dest))gate.move(backup,dest);
     throw err;
   }
   return {status:'updated',current,latest,backup};
 }finally{
   if(!keep&&existsSync(tmp)&&dirname(tmp)===parent&&relative(parent,tmp).startsWith('.chadian-update-'))rmSync(tmp,{recursive:true,force:true});
 }
}
async function release(){return gate.releaseVersion()}
async function main(){
 const {values:o}=parseArgs({options:{target:{type:'string'},apply:{type:'boolean'}}});
 const targets=['shared','codex','agy','opencode'];
 const found=targets.filter(t=>existsSync(targetPath(t)));
 if(!found.length)return {status:'not-installed'};
 if(!o.target&&found.length>1){
  if(found.some(t=>existsSync(join(targetPath(t),'scripts/review-limits.ps1'))))return {status:'protected'};
  return {status:'multiple',targets:found};
 }
 const target=o.target||found[0];
 ensure(targets.includes(target),'未知安装位置。');
 const dest=targetPath(target);
 if(!existsSync(dest))return {status:'not-installed'};
 if(existsSync(join(dest,'scripts/review-limits.ps1')))return {status:'protected'};
 ensure(lstatSync(dest).isDirectory()&&lstatSync(join(dest,'scripts')).isDirectory());
 if(existsSync(join(dest,'scripts/review-limits.ps1'))||existsSync(join(dest,'scripts/lib/work-guard.mjs'))||JSON.parse(readFileSync(join(dest,'scripts/package.json'))).channel)return {status:'protected'};
 gate.inspectPackage(dest);
 const latest=await release();
 const remote='https://github.com/'+repository+'.git';
 ensure(git('ls-remote','--get-url',remote).toString().trim()===remote,'来源异常');
 const commits=new Map();
 function read(v,name){
   ensure(version(v));
   if(!commits.has(v)){
     const ref='refs/tags/v'+v;
     const id=git('ls-remote','--refs',remote,ref).toString().split(/\s/)[0];
     ensure(/^[a-f0-9]{40}$/.test(id),'无法验证正式版本，保持当前安装。');
     git('fetch','--no-tags','--no-write-fetch-head',remote,ref);
     ensure(git('cat-file','-t',id).toString().trim().match(/^(tag|commit)$/));
     commits.set(v,id);
   }
   return git('show',commits.get(v)+'^{}:'+name);
 }
 return {target,...update({dest,latest,apply:o.apply,read})};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await main()))}
 catch(e){console.error(JSON.stringify({status:'not-updated',code:String(e.reason||e.code||e.status||'validation').slice(0,45),message:'更新未完成。检查网络、安装目录和本地改动，勿强制覆盖。'}));process.exitCode=1}
}
