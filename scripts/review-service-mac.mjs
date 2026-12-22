#!/usr/bin/env node
// Optional macOS login item, only for a separately authorized review workstation.
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
import {accessSync,constants,existsSync,lstatSync,mkdirSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {findTool,programPath,userPath} from './platform.mjs';

const self=fileURLToPath(import.meta.url);
const worker=join(dirname(self),'chadian.mjs');
const label='com.chadian.cli.review';
const file=join(homedir(),'Library','LaunchAgents',label+'.plist');
const paused=file+'.paused';
const command=(program,args,input)=>execFileSync(program,args,{
  timeout:60000,input,encoding:'utf8',stdio:['pipe','pipe','ignore']
});
export function descriptor(){
  const EnvironmentVariables={PATH:userPath()};
  for(const key of ['CHADIAN_LARK_CLI','CHADIAN_CHROME','CHADIAN_BLENDER']){
    if(process.env[key])EnvironmentVariables[key]=process.env[key];
  }
  return {Label:label,ProgramArguments:[process.execPath,worker,'prepare','watch','--apply'],
    EnvironmentVariables,RunAtLoad:true,WorkingDirectory:dirname(worker)};
}
export function serialize(){
  return command('/usr/bin/plutil',['-convert','xml1','-o','-','-'],JSON.stringify(descriptor()));
}
function inspect(path){
  if(!lstatSync(path).isFile())throw Error('登录项路径异常。');
  const other=JSON.parse(command('/usr/bin/plutil',['-convert','json','-o','-',path]));
  if(!isDeepStrictEqual(other,descriptor()))
    throw Error('已有登录项的路径或配置不同，未改动。请先核对原安装。');
}
function check(){
  if(process.env.CHADIAN_TERMINAL_STATE_DIR||process.env.CHADIAN_PLAYWRIGHT||process.env.CHADIAN_PREP_WORK)
    throw Error('先清除临时测试覆盖项。');
  for(const name of ['lark-cli','ffmpeg','ffprobe'])findTool(name);
  for(const name of ['chrome','blender'])accessSync(programPath(name),constants.X_OK);
  createRequire(import.meta.url).resolve('playwright-core');
  serialize();
}
function main(){
  if(process.platform!=='darwin'||!process.getuid())throw Error('仅支持 macOS 当前普通用户。');
  const [mode='check',apply,...rest]=process.argv.slice(2);
  const domain='gui/'+process.getuid(),service=domain+'/'+label;
  const ctl=(...args)=>command('/bin/launchctl',args);
  const loaded=()=>{try{ctl('print',service);return true}catch{return false}};
  if(!['check','status','enable','pause','resume','remove'].includes(mode)||rest.length||apply&&apply!=='--apply')
    throw Error('请指定 check、status、enable、pause、resume 或 remove。');
  if(mode==='check'){check();console.log('依赖正常，未登记登录项。');return}
  const active=existsSync(file),held=existsSync(paused);
  if(active&&held)throw Error('存在重复配置，请核对。');
  if(active||held)inspect(active?file:paused);
  if(mode==='status'){console.log(JSON.stringify({installed:active||held,paused:held,loaded:loaded()}));return}
  if(!apply){console.log(JSON.stringify({dryRun:true,mode}));return}
  if(mode==='enable'||mode==='resume'){
    if(active||held!==(mode==='resume')||loaded())throw Error('先核对 status 和现有任务。');
    check();
    try{command(process.execPath,[worker,'prepare','list'])}
    catch{throw Error('核对设备、登录及待审区权限后再启动。')}
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    if(held)renameSync(paused,file);
    else writeFileSync(file,serialize(),{flag:'wx',mode:0o600});
    try{ctl('bootstrap',domain,file)}
    catch{
      if(!loaded())renameSync(file,paused);
      throw Error('请核对 status，勿重复登记。');
    }
  }else{
    if(!active&&!held||held&&mode==='pause')throw Error('请先检查 status。');
    if(loaded())ctl('bootout',service);
    if(mode==='pause')renameSync(file,paused);
    else unlinkSync(active?file:paused);
  }
  console.log('已执行 '+mode+'。请用 status 复查本机状态。');
}
if(process.argv[1]&&resolve(process.argv[1])===self){
  try{main()}catch(e){console.error(e.message);process.exitCode=1}
}
