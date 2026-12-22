export const channels=Object.freeze(['差评君','硬件部','汽车部','游戏部','知危','前沿部']);
export function requireChannel(value){
  if(typeof value!=='string'||!channels.includes(value))
    throw Object.assign(Error('请让投稿人先选一个频道，使用 --channel 指定。可选 '+channels.join('、')+'。'),{code:'CHANNEL_REQUIRED'});
  return value;
}
export function sameChannel(selected,declared){
  const value=Array.isArray(declared)&&declared.length===1?declared[0]:declared;
  if(value!==requireChannel(selected))
    throw Object.assign(Error('投稿人所选频道与材料中的频道不一致，请核对原单或清单后再提交。'),{code:'CHANNEL_MISMATCH'});
}
export function bindChannel(name,options){
  if(!['upload','intake','package-create','import'].includes(name))return;
  const {body:b}=options;
  if(name==='import'&&b.intakeId){
    // The authenticated server resolves the original submitter and their choice.
    if(options.channel!==undefined)throw Error('关联原投稿建卡时沿用原单频道，不能另传 --channel。');
    return;
  }
  const channel=requireChannel(options.channel);
  if(name==='intake'||name==='import'){
    if(b.channel!==undefined)sameChannel(channel,b.channel);
    b.channel=channel;
  }else if(name==='package-create'){
    sameChannel(channel,b.tags?.频道);
  }
}
