// Only accept the team's published HTTPS origin. The URL itself stays off GitHub.
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {dirname,join} from 'node:path';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';

const trusted='bd225be7995bcfd7afee66d0644f233f72461372641f4a1e39955e94d9119520';
const filename=join(homedir(),'.config','chadian-cli','site.txt');
export let site='';
export let app='';
const invalid=message=>Object.assign(Error(message),{code:'SITE'});
export function canonical(raw){
  let u;
  try{u=new URL(raw)}catch{return ''}
  if(u.protocol!=='https:'||u.port||u.username||u.password||
    !/^[a-z0-9-]+\.feishuapp\.com$/.test(u.hostname)||!/^\/app\/app_[a-z0-9]+\/?$/.test(u.pathname))return '';
  const url=u.origin+u.pathname.replace(/\/?$/,'/');
  return createHash('sha256').update(url).digest('hex')===trusted?url:'';
}
function remember(url){
  site=url;
  app=new URL(site).pathname.split('/')[2];
  return site;
}
export function loadSite(){
  if(site)return site;
  const raw=process.env.CHADIAN_SITE|| (existsSync(filename)?readFileSync(filename,'utf8').trim():'');
  if(!raw)return '';
  const url=canonical(raw);
  if(!url)throw invalid('本机配置的地址不是指定正式站。请检查 CHADIAN_SITE 和个人站点配置。');
  return remember(url);
}
export function setup(raw,lookup){
  if(!raw&&loadSite())return {configured:true,source:'local'};
  let url=raw?canonical(raw):'';
  if(!raw){
    try{
      const data=lookup(['apps','+list','--as','user','--keyword','差点后期','--page-size','50','--json']).data;
      url=data.items.map(x=>canonical(x.online_url)).find(Boolean);
    }catch{throw invalid('无法自动查找站点。请核对飞书 CLI 授权，或运行 setup "同事提供的正式站首页地址"。')}
  }
  if(!url)throw invalid('未匹配到正式站。请用 setup "正式站首页地址"，不要使用预览版或分享短链。');
  if(!existsSync(filename)){
    mkdirSync(dirname(filename),{recursive:true,mode:0o700});
    writeFileSync(filename,url+'\n',{mode:0o600,flag:'wx'});
  }else if(canonical(readFileSync(filename,'utf8').trim())!==url)throw invalid('已有不同的站点配置，未覆盖。');
  remember(url);
  return {configured:true,source:raw?'address':'feishu'};
}
export function driveToken(input){
  if(!site||typeof input!=='string')return '';
  const domain=new URL(site).hostname.split('.')[0];
  const prefix='https://'+domain+'.feishu.cn/file/';
  const token=input.startsWith(prefix)?input.slice(prefix.length):'';
  return /^[A-Za-z0-9]+$/.test(token)?token:'';
}
