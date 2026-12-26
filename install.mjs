#!/usr/bin/env node
import {copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {dirname,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {supported,targetPath,findTool,runTool,userPath} from './scripts/platform.mjs';

import gate from './check.cjs';
const root=dirname(fileURLToPath(import.meta.url));
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const manifest='manifest.json';
const required=['SKILL.md','scripts/package.json','scripts/chadian.mjs','scripts/transport.mjs','scripts/site.mjs','install.ps1'];
const exists=p=>!!lstatSync(p,{throwIfNoEntry:false});
function validate(dir){
  if(!lstatSync(dir).isDirectory()||!lstatSync(join(dir,manifest)).isFile())throw Error('请保留原目录，检查是否为链接或不完整的安装包。');
  const items=JSON.parse(readFileSync(join(dir,manifest),'utf8'));
  const files=new Set([manifest]);
  if(!Array.isArray(items))throw Error('文件清单无效。');
  for(const {name,sha256} of items){
    if(typeof name!=='string'||!/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(name)||files.has(name))
      throw Error('文件清单路径无效。');
    let file=dir;
    for(const part of name.split('/')){
      file=join(file,part);
      if(lstatSync(file).isSymbolicLink())throw Error('请保留链接目录，改用独立安装位置。');
    }
    if(!lstatSync(file).isFile()||hash(file)!==sha256)throw Error('文件有改动，已停止安装。请核对 '+name);
    files.add(name);
  }
  if(!required.every(f=>files.has(f))||JSON.parse(readFileSync(join(dir,'scripts','package.json'),'utf8')).name!=='chadian-cli')
    throw Error('请解压完整的差点后期安装包。');
  const pkg=JSON.parse(readFileSync(join(dir,'scripts/package.json'),'utf8'));
  if(!(!Object.hasOwn(pkg,'channel')&&!exists(join(dir,'scripts/review-limits.ps1'))&&!exists(join(dir,'scripts/lib/work-guard.mjs'))))throw Error('安装渠道不符，已保留原件。');
  return files;
}
function check(dir,withRenderer){
  const cwd=join(dir,'scripts'),entry=join(cwd,'chadian.mjs');
  const opts={cwd,windowsHide:true,timeout:120000,stdio:['ignore','pipe','pipe'],env:{...process.env,PATH:userPath()}};
  if(withRenderer){
    const dep=createRequire(join(cwd,'package.json'));
    if(!existsSync(join(cwd,'node_modules'))){
      runTool(findTool('npm'),['ci','--ignore-scripts','--no-fund','--no-audit','--registry=https://registry.npmjs.org'],{...opts,stdio:'inherit'});
    }
    dep.resolve('playwright-core');
  }
  execFileSync(process.execPath,[entry,'help','verify'],opts);
}
function install(target,upgrade,renderer){
  let dest=target==='here'?root:targetPath(target);
  let prior,alias;
  if(target!=='here')gate.protectedPath(dest,true);
  const files=validate(root);
  if(!files.has('check.cjs'))throw Error('缺少发行检查入口。');
  if(!files.has('install.mjs')||!files.has('scripts/platform.mjs'))throw Error('请下载完整发行包。');
  let backup;
  if(exists(dest)){
    if(realpathSync(dest)!==realpathSync(root)){
      const current=gate.layout(dest);dest=current.dest;prior=current.local;alias=current.alias;
    }
    validate(dest);
    if(realpathSync(dest)===realpathSync(root)||hash(join(dest,manifest))===hash(join(root,manifest))){
      if(renderer&&!existsSync(join(dest,'scripts/node_modules'))&&target!=='here')gate.reviewGuard(dest).probe();
      check(dest,renderer);
      return {dest,status:'ready'};
    }
    if(!upgrade)throw Error('检测到其他版本，原样保留。确认更新后使用 --upgrade，旧版会单独备份。');
    if(!prior||gate.inside(dest,process.cwd())||(alias&&gate.inside(alias,process.cwd())))throw Error('请从安装目录外操作。');
    const incoming=JSON.parse(readFileSync(join(root,'scripts/package.json'),'utf8'));
    if(gate.cmp(incoming.version,prior.pkg.version)<0)throw Error('不自动降级。');
    gate.reviewGuard(dest).probe();
    const backups=join(dirname(dirname(dest)),'.chadian-cli-backups');
    gate.protectedPath(backups,true);
    mkdirSync(backups,{recursive:true,mode:0o700});
    if(!lstatSync(backups).isDirectory())throw Error('备份目录异常。');
    backup=join(backups,basename(dest)+'-'+randomUUID());
  }
  const parent=dirname(dest);
  mkdirSync(parent,{recursive:true,mode:0o700});
  const temp=mkdtempSync(join(parent,'.chadian-new-'));
  let moved=false;
  try{
    for(const name of files){
      const file=join(temp,name);
      mkdirSync(dirname(file),{recursive:true,mode:0o700});
      copyFileSync(join(root,name),file);
    }
    validate(temp);
    check(temp,renderer||Boolean(backup&&existsSync(join(dest,'scripts/node_modules/playwright-core'))));
    if(backup){
      const incoming=gate.inspectPackage(temp);
      if(!incoming.raw.equals(readFileSync(join(root,manifest))))throw Error('发行包有变化。');
      const now=gate.layout(dest);
      if(now.alias!==alias||!now.local.raw.equals(prior.raw))throw Error('安装目标有变化。');
      gate.applyInstalled({dest,ready:temp,prior,target:incoming,backup,check:where=>{validate(where);check(where,false)}});
      moved=true;
      console.log('旧版备份 '+backup);
    }else{
      if(exists(dest))throw Error('安装位置已变化。');
      gate.move(temp,dest);moved=true;
    }
  }finally{
    if(!moved&&dirname(temp)===parent&&basename(temp).startsWith('.chadian-new-'))rmSync(temp,{recursive:true,force:true});
  }
  return {dest,status:backup?'upgraded':'installed',backup};
}

function main(){
  const {values:o}=parseArgs({options:{target:{type:'string',default:'shared'},upgrade:{type:'boolean'},
    'with-renderer':{type:'boolean'},verify:{type:'boolean'},help:{type:'boolean'}}});
  if(o.help)return console.log('node install.mjs --target agy|shared|codex|opencode|here [--upgrade] [--with-renderer] [--verify]');
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<22||major===22&&minor<12)throw Error('需要 Node.js 22.12 或更高版本。');
  if(!supported())throw Error('支持 macOS 或 Windows 上的 x64 和 arm64 Node.js。');
  const {dest,status}=install(o.target.toLowerCase(),o.upgrade,o['with-renderer']);
  const entry=join(dest,'scripts','chadian.mjs');
  if(!o['with-renderer'])console.log('标准版 Agent 默认备份升级和记录成功产出（仅元数据，不传文件）。可在复制提示词时分别取消或直接告知 Agent。');
  console.log([status,process.platform,process.arch,dest].join(' '));
  console.log('node "'+entry+'" doctor');
  console.log('node "'+entry+'" verify');
  if(o.verify){
    try{execFileSync(process.execPath,[entry,'verify'],{stdio:'inherit',windowsHide:true})}
    catch{throw Error('已安装，本人站内核验未通过。请按上方错误码处理，无需重装。')}
  }
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
