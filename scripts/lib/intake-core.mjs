import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {prepareMedia,sha} from './intake-media.mjs';

async function makeFiles(source,item,dir){
  const cached=join(dir,'evidence.json'),cover=join(dir,'cover.png'),preview=join(dir,'preview.mp4');
  try{
    const info=JSON.parse(await readFile(cached,'utf8'));
    if(info.source===item.digest&&info.poster===sha(await readFile(cover))&&info.preview===sha(await readFile(preview)))
      return {info,cover,preview};
  }catch{/* no complete local take */}
  const rendered=await prepareMedia(source,item.name,dir);
  await writeFile(cover,await readFile(rendered.cover));
  await writeFile(preview,await readFile(rendered.preview));
  await writeFile(cached,JSON.stringify(rendered.info,null,2));
  return rendered;
}
export async function prepareOne(call,id,base,retry=false,analyze){
  let lease,step='领取原单';
  const act=(op,fields={})=>call({id,lease,op,...fields});
  try{
    if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error('请填写有效的原收稿单号。');
    const item=await act('claim',{retry});
    if(item.state!=='working')return {id,...item};
    lease=item.lease;
    if(!item.resume){
      if(!/\.(html?|blend)$/i.test(item.name)||item.bytes>256*1024*1024)throw Error('仅支持自包含 HTML 和单文件 Blender 试用样本，最大 256 MiB。');
      step='取回原工程';
      const blocks=[];
      for(let i=0;i<Math.ceil(item.bytes/item.chunk);i++){
        const {bytes}=await act('read',{index:i});
        blocks.push(Buffer.from(bytes,'base64url'));
      }
      const source=Buffer.concat(blocks);
      if(source.length!==item.bytes||sha(source)!==item.digest)throw Error('下载原件与收稿单不一致。');
      const dir=join(resolve(base),id,item.digest);
      await mkdir(dir,{recursive:true});
      step='检查工程并生成预览';
      const {info,cover,preview}=await makeFiles(source,item,dir);
      const ids={};
      for(const kind of ['poster','preview']){
        step=kind==='poster'?'绑定封面':'校验短预览';
        const data=await readFile(kind==='poster'?cover:preview);
        const common={kind,digest:info[kind],bytes:data.length};
        if(sha(data)!==common.digest)throw Error('本地预览已变化。');
        const opened=await act('media',common);
        if(!opened.ready)for(let i=0;i<Math.ceil(data.length/opened.partSize);i++){
          if(!opened.parts.includes(i))await act('media',{...common,index:i,content:data.subarray(i*opened.partSize,(i+1)*opened.partSize).toString('base64url')});
        }
        ids[kind]=(await act('media',{...common,finish:true})).id;
      }
      let analysis;
      if(analyze){
        step='核对分析授权';
        const reservation=await act('analysis',ids);
        if(reservation.provider!=='off'){
          try{analysis=await analyze({reservation,info,cover,preview,dir})}
          catch{analysis={ticket:reservation.ticket,reason:'unavailable'}}
        }
      }
      const type=info.format==='Blender'?'Blender':'HTML';
      const description=info.title+' · '+type+' 工程，'+info.width+'×'+info.height+'，'+(info.still?'原画面静帧预览':'同版动态预览')+'。';
      const guide=(type==='Blender'?'用 Blender 打开副本，关闭脚本自动运行，查看原摄影机和时间线。':'在隔离环境打开自包含 HTML 副本，核对页面与可编辑源码。')+
        (item.origin==='recreated'?'复刻案例仅供参考，禁止直接套用。':'第三方素材需另核授权。');
      const detected=item.name.match(/(?:^|[^a-z0-9])(v\d+(?:\.\d+){0,3})(?=[^a-z0-9]|$)/i);
      step='填写待发布卡片';
      await act('plan',{...ids,info,...(analysis?{analysis}:{}),version:detected?.[1]||'原交付版（未标数字版号）',description,guide,
        use:type==='Blender'?'三维工程拆解':'网页实现参考',style:info.still?'静态展示':'动态演示'});
    }
    for(let i=0;i<512;i++){
      step=i===0?'核对飞书待审目录':'飞书上传与回读';
      const answer=await act('next');
      if(answer.state==='ready')return {id,...answer,sha256:item.digest};
    }
    throw Error('单次传输步数达到上限，请在原单继续。');
  }catch(e){
    if(e?.code==='REVIEW_ACCESS'||e?.code==='REVIEW_OFFLINE')throw e;
    const reason=step+' · '+String(e.message||'未确认').replace(/[\x00-\x1f]/g,' ').trim().slice(0,260)||'准备失败';
    let recorded=false;
    if(lease)try{recorded=(await act('fail',{reason})).state==='failed'}catch(reportError){
      if(reportError?.code==='REVIEW_ACCESS'||reportError?.code==='REVIEW_OFFLINE')throw reportError;
      // A lost final acknowledgement must never undo a ready item.
    }
    return {id,state:'failed',step,reason,recorded};
  }
}
