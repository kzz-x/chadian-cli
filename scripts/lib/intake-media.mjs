import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,mkdir,access,copyFile} from 'node:fs/promises';
import {join,resolve,extname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
export const sha=b=>createHash('sha256').update(b).digest('hex');
const fileOf=url=>fileURLToPath(new URL(url,import.meta.url));
const exists=async p=>p&&await access(p).then(()=>true,()=>false);
async function run(tool,args,ms=60000){
  return new Promise((ok,fail)=>{
    const p=spawn(tool,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:ms});
    let output='',errors='';
    p.stdout.on('data',b=>{output=(output+b).slice(-16000)});
    p.stderr.on('data',b=>{errors=(errors+b).slice(-2000)});
    p.on('error',fail);
    p.on('close',code=>code===0?ok(output):fail(new Error((errors||output||'执行超时').slice(-460))));
  });
}
async function htmlPreview(copy,root){
  const html=await readFile(copy,'utf8');
  if(!/<(?:!doctype|html|body|svg|canvas)\b/i.test(html)||html.includes('\0'))throw Error('HTML 文件不完整或编码不支持');
  const exe=process.env.CHADIAN_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const {chromium}=await import(process.env.CHADIAN_PLAYWRIGHT?pathToFileURL(resolve(process.env.CHADIAN_PLAYWRIGHT)).href:'playwright-core');
  const browser=await chromium.launch({executablePath:exe,headless:true,chromiumSandbox:true,args:['--disable-background-networking']});
  const watchdog=setTimeout(()=>void browser.close().catch(()=>{}),45000);
  try{
    const context=await browser.newContext({viewport:{width:800,height:450},acceptDownloads:false,offline:true,permissions:[]});
    const errors=[];
    await context.route('**/*',route=>{errors.push('缺少本地依赖或需要联网');return route.abort()});
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',e=>errors.push('页面脚本执行失败 '+String(e.message).slice(0,140)));
    page.on('popup',p=>p.close());
    const origin='https://intake.invalid/preview';
    await page.route(origin,route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html,
      headers:{'Content-Security-Policy':"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'","Permissions-Policy":"camera=(), microphone=(), geolocation=()"}}),{times:1});
    await page.goto(origin,{waitUntil:'load'});
    const frame=page.mainFrame();
    if(!frame||!await frame.evaluate(()=>!!document.body&&(!!document.body.innerText.trim()||!!document.querySelector('svg,canvas,img,video,div'))))throw Error('HTML 没有可确认的内容');
    const title=await frame.title();
    const structure=await frame.evaluate(()=>({
      svg:document.querySelectorAll('svg').length,canvas:document.querySelectorAll('canvas').length,
      paths:document.querySelectorAll('svg path').length,images:document.images.length,
      video:document.querySelectorAll('video').length,animations:document.getAnimations().length
    }));
    await page.waitForTimeout(200);
    const start=Date.now(),frames=[];
    for(let i=0;i<48;i++){
      const delay=start+1000*i/12-Date.now();if(delay>0)await page.waitForTimeout(delay);
      const shot=await page.screenshot({path:join(root,'frame-'+String(i).padStart(4,'0')+'.png'),type:'png'});
      frames.push(sha(shot));
      if(errors.length)throw Error(errors[0]);
    }
    if(Date.now()-start>6500)throw Error('页面渲染过慢，请单独生成同版预览');
    return {frames:48,title,structure,still:new Set(frames).size===1};
  }finally{clearTimeout(watchdog);await browser.close()}
}
export async function prepareMedia(bytes,name,dir){
  const ext=extname(name).toLowerCase();
  if(!['.htm','.html','.blend'].includes(ext))throw Error('试用仅处理自包含 HTML 和单文件 Blender');
  await mkdir(dir,{recursive:true});
  const root=await mkdtemp(join(dir,'take-')),copy=join(root,'source'+ext);
  await writeFile(copy,bytes,{flag:'wx'});
  const blender=ext==='.blend';
  let result;
  if(blender){
    const app=process.env.CHADIAN_BLENDER||'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
    if(!await exists(app))throw Error('找不到 Blender，请配置 CHADIAN_BLENDER');
    await run(app,['--background','--factory-startup','--disable-autoexec','--offline-mode',copy,'--python-exit-code','1','--python',fileOf('intake-blender.py'),'--',root],240000);
    result=JSON.parse(await readFile(join(root,'render.json'),'utf8'));
    result.still=result.frames===1;
  }else result=await htmlPreview(copy,root);
  const cover=join(root,'cover.png'),preview=join(root,'preview.mp4');
  await copyFile(join(root,'frame-'+String(Math.floor(result.frames/3)).padStart(4,'0')+'.png'),cover);
  const input=result.frames===1?['-loop','1','-framerate','12','-i',cover,'-t','4']:['-framerate','12','-i',join(root,'frame-%04d.png')];
  await run('ffmpeg',['-nostdin','-v','error',...input,'-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-crf','19','-an','-movflags','+faststart',preview]);
  await run('ffmpeg',['-v','error','-xerror','-nostdin','-i',preview,'-f','null','-']);
  const probe=JSON.parse(await run('ffprobe',['-v','error','-of','json','-show_streams','-select_streams','v:0',preview])).streams[0];
  if(!probe||probe.codec_name!=='h264'||!(Number(probe.duration)>0))throw Error('短片解码未通过');
  const stat=await run('ffmpeg',['-nostdin','-v','error','-i',cover,'-vf','signalstats,metadata=mode=print:file=-','-frames:v','1','-f','null','-']);
  const y=k=>Number(stat.match(new RegExp('Y'+k+'=([0-9.]+)'))?.[1]);
  if(!(y('MAX')-y('MIN')>4))throw Error('封面近似空白，需单独核验');
  const source=sha(bytes);
  if(sha(await readFile(copy))!==source)throw Error('工程副本已变化');
  const digest={source,poster:sha(await readFile(cover)),preview:sha(await readFile(preview))};
  const info={...result,...digest,format:blender?'Blender':'HTML',duration:Number(probe.duration),width:probe.width,height:probe.height,title:(result.title||basename(name,ext)).trim().slice(0,100)};
  await writeFile(join(root,'evidence.json'),JSON.stringify(info,null,2));
  return {root,cover,preview,info};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [file,dir]=process.argv.slice(2);
  const result=await prepareMedia(await readFile(file),basename(file),dir);
  console.log(JSON.stringify(result));
}
