// Explicit one-off first installation. Does not authenticate, update or replace anything.
import {existsSync,lstatSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {findTool,runTool,supported,targetPath} from '../scripts/platform.mjs';
import {feishu} from '../scripts/transport.mjs';

export function plan({target,targets,feishuStatus}){
 const present=targets[target]?[target]:Object.keys(targets);
 const selected=present.length===1?present[0]:null;
 return {selected,existing:targets,feishu:feishuStatus,needsFeishu:feishuStatus==='missing',
   needsChadian:present.length===0,needsAuth:feishuStatus==='auth-required',
   verify:selected&&targets[selected]==='ready'&&feishuStatus==='ready',
   blocked:present.length>1||!!selected&&targets[selected]!=='ready'||feishuStatus==='broken'};
}
function check(target){
 const targets={};
 for(const t of ['shared','codex','agy','opencode']){
  const dest=targetPath(t);
  if(!existsSync(dest))continue;
  try{
   const pkg=JSON.parse(readFileSync(join(dest,'scripts/package.json'),'utf8'));
   targets[t]=pkg.channel==='personal-65'||lstatSync(dest).isSymbolicLink()||existsSync(join(dest,'scripts/review-limits.ps1'))?'protected':
    pkg.name==='chadian-cli'&&existsSync(join(dest,'scripts/chadian.mjs'))?'ready':'check-existing';
  }catch{targets[t]='check-existing'}
 }
 let feishuStatus='missing';
 try{
   const bin=findTool('lark-cli');feishuStatus='broken';
   runTool(bin,['--version'],{windowsHide:true,stdio:'pipe',timeout:12000});
   feishuStatus='auth-required';feishu(false);feishuStatus='ready';
 }catch{if(process.env.CHADIAN_LARK_CLI&&feishuStatus==='missing')feishuStatus='broken'}
 return plan({target,targets,feishuStatus});
}
function main(){
 const {values:{target,apply}}=parseArgs({options:{target:{type:'string',default:'shared'},apply:{type:'boolean'}}});
 targetPath(target);
 const [major,minor]=process.versions.node.split('.').map(Number);
 if(!supported()||major<22||major===22&&minor<12)throw Error('请检查平台和 Node.js 22.12 或更高版本。');
 let result=check(target);
 if(apply&&!result.blocked){
  if(result.needsFeishu){
    runTool(findTool('npm'),['install','--global','--no-audit','--no-fund','--registry=https://registry.npmjs.org','@larksuite/cli@1.0.96'],{windowsHide:true,stdio:'inherit',timeout:180000});
    result=check(target);
    if(result.needsFeishu||result.feishu==='broken')throw Error('飞书 CLI 已执行安装但尚不可用。请检查 PATH，勿重复安装。');
  }
  if(result.needsChadian&&!result.blocked){
   execFileSync(process.execPath,[fileURLToPath(new URL('../install.mjs',import.meta.url)),'--target',target],{windowsHide:true,stdio:'inherit',timeout:180000});
   result=check(target);
  }
 }
 console.log(JSON.stringify({...result,dryRun:!apply,next:result.blocked?'保留受保护或不明确的原入口，人工核对。':result.needsChadian||result.needsFeishu?'本人允许后加 --apply 仅补缺项。':result.needsAuth?'请本人完成飞书配置或 auth login，勿重装。':'复用 '+result.selected+' 的安装，运行 doctor、verify 核实本人身份和权限。'}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{main()}catch(e){console.error(e.message);process.exitCode=1}
}
