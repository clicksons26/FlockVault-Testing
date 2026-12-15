const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.join(__dirname,'feedback-harness.html')).href);
 await page.addScriptTag({path:path.join(__dirname,'..','feedback-center.js')});
 await page.evaluate(()=>{
  window.rows=[];window.calls=[];window.current=null;
  window.mkApi=admin=>({
    supabaseUrl:'https://tyvyujedkecxdqdbuoii.supabase.co',
    async rpc(name,p){
      window.calls.push({name,p});
      if(name==='fv_feedback_is_admin')return {data:admin};
      if(name==='fv_submit_feedback'){if(window.failNext){window.failNext=false;return {error:{message:'network'}}}if(!window.rows.find(x=>x.id===p.p_id)){window.rows.push({id:p.p_id,author_id:window.current.me.id,author_email:'tester@example.invalid',kind:p.p_kind,feature:p.p_feature,severity:p.p_severity,description:p.p_description,app_version:p.p_app_version,device_type:p.p_device_type,created_at:new Date().toISOString(),status:'received',admin_reply:null});}return {data:p.p_id};}
      if(name==='fv_update_feedback'){if(!admin)return {error:{}};const row=window.rows.find(x=>x.id===p.p_id);row.status=p.p_status;row.admin_reply=p.p_reply;return {data:p.p_id};}
      throw Error(name);
    },
    from(){let rows=window.rows.filter(x=>admin||x.author_id===window.current.me.id),head=false;const q={select(_,o){head=o?.head;return q},eq(k,v){rows=rows.filter(x=>x[k]===v);return q},order(){return q},range(i,j){return Promise.resolve({data:rows.slice(i,j+1)})},then(resolve){resolve(head?{count:rows.length}:{data:rows})}};return q;}
  });
  window.update=window.fvInitFeedback(()=>window.current);
 });
 assert.equal(await page.locator('#fvFeedbackButton').isVisible(),false);
 await page.evaluate(()=>{window.current={api:window.mkApi(false),me:{id:'tester'},ctx:{farm_id:'farm-a'}};window.update()});
 await page.locator('#fvFeedbackButton').click();
 assert.equal(await page.locator('#fvFeedbackInbox').isVisible(),false);
 await page.locator('#fvFeedbackKind').selectOption('idea');
 assert.equal(await page.locator('#fvFeedbackSeverityWrap').isVisible(),false);
 await page.locator('#fvFeedbackFeature').selectOption('Egg collection');
 await page.locator('#fvFeedbackDescription').fill('Please make egg logging easier.');
 await page.evaluate(()=>window.failNext=true);
 await page.locator('#fvFeedbackSubmit').click();
 await page.getByText('Your report was not confirmed.',{exact:false}).waitFor();
 assert.equal(await page.locator('#fvFeedbackDescription').inputValue(),'Please make egg logging easier.');
 await page.locator('#fvFeedbackSubmit').click();
 await page.getByText('Thank you! Your feedback was received.',{exact:false}).waitFor();
 const calls=await page.evaluate(()=>window.calls.filter(x=>x.name==='fv_submit_feedback'));
 assert.equal(calls.length,2);assert.equal(calls[0].p.p_id,calls[1].p.p_id);assert.equal(calls[1].p.p_severity,null);
 await page.locator('#fvFeedbackMine').click();
 await page.getByText('Please make egg logging easier.',{exact:true}).waitFor();
 await page.evaluate(()=>{window.current={api:window.mkApi(true),me:{id:'administrator'},ctx:{farm_id:'farm-admin'}};window.update()});
 await page.locator('#fvFeedbackButton').click();
 await page.locator('#fvFeedbackInbox').click();
 await page.getByText('Please make egg logging easier.',{exact:true}).waitFor();
 await page.locator('select[id^="fvs-"]').selectOption('review');
 await page.locator('textarea[id^="fvr-"]').fill('Thanks! We will review this.');
 await page.getByRole('button',{name:'Save response'}).click();
 await page.getByText('Thanks! We will review this.',{exact:false}).waitFor();
 await page.evaluate(()=>{window.current={api:window.mkApi(false),me:{id:'tester'},ctx:{farm_id:'farm-a'}};window.update()});
 await page.locator('#fvFeedbackButton').click();
 await page.locator('#fvFeedbackMine').click();
 await page.getByText('Samantha: Thanks! We will review this.',{exact:true}).waitFor();
 await page.evaluate(()=>{window.current=null;window.update()});
 assert.equal(await page.locator('#fvFeedbackButton').isVisible(),false);
 assert.equal(await page.locator('#fvFeedbackDialog').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('PASS: signed-out state, tester submission, error recovery and idempotent retry, report history, admin inbox/reply, account switching, mobile viewport. Mock backend only.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
