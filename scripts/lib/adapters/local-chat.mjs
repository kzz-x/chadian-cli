// Adapter for a trusted local vision agent. Accept one v1 packet on stdin and
// return a single JSON object on stdout. No redirects, remote URLs or keys.
import {request} from 'node:http';

async function main(){
  const [port,model]=process.argv.slice(2);
  if(!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535||
     !/^[a-zA-Z0-9][a-zA-Z0-9_.:/#-]{0,89}$/.test(model))throw Error();
  const parts=[];
  let bytes=0;
  for await(const b of process.stdin){
    bytes+=b.length;
    if(bytes>2*1024*1024)throw Error();
    parts.push(b);
  }
  const p=JSON.parse(Buffer.concat(parts).toString('utf8'));
  if(p.version!==1||p.image?.mime!=='image/jpeg'||!p.image.base64)throw Error();
  const data=Buffer.from(JSON.stringify({model,stream:false,response_format:{type:'json_object'},messages:[
    {role:'system',content:p.instructions+'\n输出格式 '+JSON.stringify(p.schema)},
    {role:'user',content:[
      {type:'text',text:'事实摘要 '+JSON.stringify(p.facts)},
      {type:'image_url',image_url:{url:'data:image/jpeg;base64,'+p.image.base64}}
    ]}
  ]}));
  const response=await new Promise((ok,reject)=>{
    const req=request({hostname:'127.0.0.1',port:Number(port),method:'POST',path:'/v1/chat/completions',
      agent:false,headers:{'content-type':'application/json','content-length':data.length},
      signal:AbortSignal.timeout(85000)},ok);
    req.once('error',reject);
    req.end(data);
  });
  if(response.statusCode!==200){response.destroy();throw Error()}
  const body=[];
  bytes=0;
  for await(const b of response){
    bytes+=b.length;
    if(bytes>1024*1024)throw Error();
    body.push(b);
  }
  const message=JSON.parse(Buffer.concat(body).toString('utf8')).choices?.[0]?.message;
  if(typeof message?.content!=='string'||message.tool_calls?.length||message.function_call)throw Error();
  process.stdout.write(message.content);
}
main().catch(()=>{process.exitCode=1});
