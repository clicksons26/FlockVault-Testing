(async()=>{
const $=id=>document.getElementById(id),assert=(a,m)=>{if(!a)throw Error(m)},tick=()=>new Promise(r=>setTimeout(r,20));
let manager=true, count=null, snapshot={anchor:null,entries:[]},calls=[];
const api={auth:{getUser:async()=>({data:{user:{id:'user'}}})},rpc:async(name,args)=>{
 calls.push([name,args]);if(name.endsWith('snapshot'))return {data:snapshot};const d=args.p_data;
 if(args.p_action==='count'){count={id:args.p_request,quantity:d.quantity,date:d.date};snapshot={anchor:count,balance:d.quantity,in_qty:0,out_qty:0,pending:0,entries:[]};}
 if(args.p_action==='movement'){snapshot={...snapshot,balance:count.quantity-d.quantity,out_qty:d.quantity,entries:[{id:args.p_request,kind:'manual',label:d.reason,date:d.date,in_qty:0,out_qty:d.quantity,state:'include'}]};}
 return {data:{id:args.p_request}}}};
try {
 window.confirm=()=>true;const app=window.fvInitEggStock(()=>({api,ctx:{farm_id:'farm'},me:{id:'user'},manager}));await app.refresh();
 assert(!$('fv544EggPanel').hidden,'Owner panel hidden');assert($('fv544Summary').hidden,'No count should not invent stock');
 $('fv544CountQty').value='8';$('fv544CountSave').click();await tick();
 assert($('fv544Balance').textContent==='8','Count display');assert(!$('fv544Movements').hidden,'Move form missing');
 $('fv544Direction').value='out';$('fv544MoveQty').value='2';$('fv544MoveReason').value='QA use';$('fv544MoveSave').click();await tick();
 assert($('fv544Balance').textContent==='6','Movement display');assert(calls.find(x=>x[1].p_action==='movement')[1].p_data.expected_anchor===count.id,'Anchor not sent');
 manager=false;app.sync();assert($('fv544EggPanel').hidden,'Member panel exposed');
 $('qa-result').textContent='PASS: owner count, real movement, expected anchor, member hidden';document.body.dataset.qaResult='pass';
}catch(e){$('qa-result').textContent='FAIL: '+e.stack;document.body.dataset.qaResult='fail';}
})();
