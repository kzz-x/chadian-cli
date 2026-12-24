#!/usr/bin/env node
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {parse,execute,usage} from './actions.mjs';
import {resource} from './files.mjs';
import {connect,feishu,lark} from './transport.mjs';
import {setup,loadSite} from './site.mjs';
import {preparation,watch} from './worker.mjs';
import {programPath,findTool,userPath,supported} from './platform.mjs';
import {channels} from './channels.mjs';
const require=createRequire(import.meta.url);
async function main(){
  const [name,args,o]=await parse(process.argv.slice(2));
  if(name==='help'||name==='commands')return usage(args[0]);
  if(name==='channels')return {channels,required:true,multiple:false};
  if(name==='setup'){
    if(args.length>1)throw Error('setup 只接受一个正式站首页地址。');
    return setup(args[0],lark);
  }
  if(name==='doctor'){
    const checks={node:process.version,platform:process.platform,arch:process.arch,supported:supported(),transport:'feishu-cli-http',browserLogin:false,configured:!!loadSite()};
    for(const [name,fn] of Object.entries({
      larkCli:()=>!!findTool('lark-cli'),
      feishu:()=>!!feishu(true),
      renderer:()=>!!require.resolve('playwright-core'),
      ffmpeg:()=>!!execFileSync('ffmpeg',['-version'],{windowsHide:true,stdio:'pipe',env:{...process.env,PATH:userPath()}}),
      ffprobe:()=>!!execFileSync('ffprobe',['-version'],{windowsHide:true,stdio:'pipe',env:{...process.env,PATH:userPath()}}),
      blender:()=>existsSync(programPath('blender')),
      chrome:()=>existsSync(programPath('chrome'))
    }))try{checks[name]=fn()}catch{checks[name]=false}
    return checks;
  }
  if(name==='model'){
    if(args[0]!=='check'&&!o.apply)return {dryRun:true,action:args[0]};
    return {message:execFileSync(process.execPath,[fileURLToPath(resource('review-agent.mjs')),...args],
      {windowsHide:true,stdio:['ignore','pipe','pipe'],encoding:'utf8'}).trim()};
  }
  if(name==='prepare'&&args[0]==='watch'){
    if(!o.apply)return {dryRun:true,action:'watch'};
    if(args.length!==1)throw Error('watch 只处理授权后的新稿。');
    return watch();
  }
  if(name!=='prepare')usage(name);
  if(name==='logout')return {persistentSession:false,feishuChanged:false,message:'每次命令结束即清理临时校验文件，无独立网页登录。'};
  const c=await connect(name,undefined,undefined,o.agent);
  try{
    if(name==='prepare')return await preparation(c,args,o);
    return await execute(c,name,args,o);
  }finally{await c.close()}
}
try{
  const data=await main();
  console.log(JSON.stringify({ok:true,data},null,2));
}catch(e){
  const code=typeof e.code==='string'?e.code:'CHECK';
  const message=e.status!==undefined?'本机程序未完成，请检查配置。':String(e.message).slice(0,560);
  console.error(JSON.stringify({ok:false,code,message,...(process.argv.includes('--apply')?{next:'先查原单或目标状态，勿盲目重复执行。'}:{})}));
  process.exitCode=1;
}
