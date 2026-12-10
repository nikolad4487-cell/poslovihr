// HTTP integration tests for Next routes against a local Supabase test double.
// Real RLS/SQL behavior is covered independently by npm run test:db.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';

const ids={admin:'00000000-0000-0000-0000-000000000001',candidate:'00000000-0000-0000-0000-000000000002',employer:'00000000-0000-0000-0000-000000000003',forged:'00000000-0000-0000-0000-000000000004'};
const target='10000000-0000-0000-0000-000000000001';
let inserted, posted, edited, rpcCalls=[];
const roles=new Map([[ids.admin,'admin'],[ids.candidate,'job_seeker'],[ids.employer,'employer'],[ids.forged,'job_seeker']]);
const users=new Map([...roles].map(([id])=>[id,{id,aud:'authenticated',role:'authenticated',email:'test@example.invalid',app_metadata:{provider:'email'},user_metadata:{full_name:'Test User',role:'admin'},created_at:new Date().toISOString()}]));
function session(id){
 const exp=Math.floor(Date.now()/1000)+3600;
 const jwt=[{alg:'HS256',typ:'JWT'},{sub:id,exp,aud:'authenticated',role:'authenticated'}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fake-signature';
 return {access_token:jwt,refresh_token:'test-refresh',expires_at:exp,expires_in:3600,token_type:'bearer',user:users.get(id)};
}
const backend=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');let body='';for await(const chunk of req)body+=chunk;
  const parsed=body?JSON.parse(body):null;
  let id;
  try{id=JSON.parse(Buffer.from(req.headers.authorization?.split('.')[1]||'','base64url')).sub;}catch{}
  let data=[],status=200;
  if(url.pathname==='/auth/v1/user'){
   if(!users.has(id)){status=401;data={message:'Invalid token'};}else data=users.get(id);
  }else if(url.pathname==='/rest/v1/profiles')data=roles.has(id)?[{id,full_name:'Test User',role:roles.get(id)}]:[];
  else if(url.pathname==='/rest/v1/employer_account_requests'){
   if(req.method==='POST'){
    inserted=parsed;
    if(parsed.company_name==='Duplicate'){status=409;data={code:'23505',message:'Duplicate'};}
    else data={id:target,status:'pending'};
   }else data=[{id:target,user_id:ids.candidate,company_name:'Demo company',status:'pending',created_at:new Date().toISOString()}];
  }else if(url.pathname==='/rest/v1/jobs'){
   if(req.method==='POST')posted=parsed;
   data=[];
   const jobId=url.searchParams.get('id')?.replace('eq.','');
   if(jobId?.startsWith('80000000-')) {
    if(id===ids.employer&&url.searchParams.get('employer_id')==='eq.'+ids.employer&&!jobId.endsWith('000002')) {
     const row={id:jobId,title:'Owner job',company_name:'Demo',description:'Original text',city:'Zagreb',hours_per_day:4,employment_type:'Ugovor o radu',salary_min:1000,salary_max:1500,work_start_date:'2027-01-01',work_end_date:null,source_type:jobId.endsWith('000003')?'partner':'platform',status:'published',updated_at:'2027-01-01T00:00:00Z',category:'Ostalo',work_mode:'Na lokaciji'};
     if(req.method==='PATCH') {
      edited=parsed;data=url.searchParams.get('updated_at')==='eq.2027-01-01T00:00:00Z'?[{id:jobId,status:'published',updated_at:'2027-01-02T00:00:00Z'}]:[];
     }else data=[row];
    }
   }
   if(jobId?.startsWith('90000000-')){
    assert.equal(req.headers.authorization,'Bearer test-public-key');
    assert.equal(url.searchParams.get('status'),'eq.published');
    assert.ok(url.searchParams.get('or')?.includes('expires_at'));
    if(jobId.endsWith('000006')){status=503;data={code:'TEST',message:'Backend unavailable'};}
    else if(!jobId.endsWith('000004')) data=[{id:jobId,title:'Published detail job',company_name:'Demo company',city:'Zagreb',hours_per_day:4,hours_per_week:20,salary_min:null,salary_max:null,salary_period:'hourly',hourly_rate:6.5,work_start_date:'2027-01-01',work_end_date:null,employment_type:'Studentski ugovor',work_mode:'Na lokaciji',category:'Ostalo',description:jobId.endsWith('000002')?'PRIVATE_TEXT':'Full job description\n<script>alert(1)</script>',source_type:'partner',source_url:jobId.endsWith('000005')?'javascript:alert(1)':'https://example.com/job',created_at:'2026-12-10T12:00:00Z',status:jobId.endsWith('000002')?'pending':'published',expires_at:jobId.endsWith('000003')?'2000-01-01T00:00:00Z':null}];
   }
  }
  else if(url.pathname.startsWith('/rest/v1/rpc/')){
   assert.equal(req.headers.authorization,'Bearer test-service-key');
   rpcCalls.push({name:url.pathname.split('/').pop(),body:parsed});data=null;
  }
  if(req.headers.accept?.includes('vnd.pgrst.object')&&Array.isArray(data))data=data[0]??null;
  res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));
 }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({message:error.message}));}
});
backend.listen(0,'127.0.0.1');await once(backend,'listening');
const backendUrl=`http://127.0.0.1:${backend.address().port}`;
let child,base,logs='',checks=0;
async function start(withSecret){
 const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(r=>reservation.close(r));
 base=`http://127.0.0.1:${port}`;
 child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)],{
  detached:true,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_URL:backendUrl,NEXT_PUBLIC_SUPABASE_ANON_KEY:'test-public-key',SUPABASE_SERVICE_ROLE_KEY:withSecret?'test-service-key':''},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',v=>{logs=(logs+v).slice(-16000)});child.stderr.on('data',v=>{logs=(logs+v).slice(-16000)});
 for(let i=0;i<120;i++){
  if(child.exitCode!==null)throw new Error('Next exited: '+logs);
  try{const response=await fetch(base+'/api/account');if(response.status===401)return;}catch{}
  await delay(250);
 }
 throw new Error('Next readiness timeout: '+logs);
}
async function stop(){if(!child)return;const current=child;child=null;try{process.kill(-current.pid,'SIGTERM')}catch{};await Promise.race([once(current,'exit'),delay(5000)]);}
async function call(path,{user,body,origin=base,raw,method}={}){
 const headers={};if(user)headers.Cookie='sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(session(ids[user]))).toString('base64url');
 if(body!==undefined||raw!==undefined){headers['Content-Type']='application/json';headers.Origin=origin;}
 const response=await fetch(base+path,{method:method||(body!==undefined||raw!==undefined?'POST':'GET'),headers,body:raw??(body!==undefined?JSON.stringify(body):undefined)});
 return {status:response.status,data:await response.json()};
}
function status(result,expected){assert.equal(result.status,expected,JSON.stringify(result.data));checks++;}
try{
 await start(true);
 status(await call('/api/account'),401);status(await call('/api/admin'),401);
 status(await call('/api/admin',{user:'candidate'}),403);status(await call('/api/admin',{user:'forged'}),403);
 status(await call('/api/account',{user:'employer'}),200);
 status(await call('/api/employer-requests',{user:'candidate',body:{company_name:'Demo'},origin:'https://other.invalid'}),403);
 status(await call('/api/employer-requests',{user:'candidate',body:{company_name:' '}}),400);
 status(await call('/api/employer-requests',{user:'candidate',raw:'{bad'}),400);
 status(await call('/api/employer-requests',{user:'employer',body:{company_name:'Demo'}}),403);
 status(await call('/api/employer-requests',{user:'candidate',body:{company_name:' Demo company ',user_id:ids.admin,status:'approved'}}),201);
 assert.deepEqual(inserted,{user_id:ids.candidate,company_name:'Demo company'});checks++;
 status(await call('/api/employer-requests',{user:'candidate',body:{company_name:'Duplicate'}}),409);
 status(await call('/api/admin/review',{user:'candidate',body:{kind:'job',id:target,approve:true}}),403);
 assert.equal(rpcCalls.length,0);checks++;
 status(await call('/api/admin',{user:'admin'}),200);
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:target,approve:'true'}}),400);
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:'invalid',approve:true}}),400);
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:target,approve:false,reason:''}}),400);
 status(await call('/api/admin/review',{user:'admin',body:{kind:'employer',id:target,approve:true,reviewer_id:ids.employer}}),200);
 assert.deepEqual(rpcCalls.at(-1),{name:'review_employer_account_request',body:{request_id:target,reviewer_id:ids.admin,approve:true}});checks++;
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:target,approve:false,reason:' Missing details ',reviewer_id:ids.candidate}}),200);
 assert.deepEqual(rpcCalls.at(-1),{name:'review_job',body:{target_job_id:target,reviewer_id:ids.admin,approve:false,reason:'Missing details'}});checks++;
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:target,approve:true},origin:'https://other.invalid'}),403);
 const job={title:'New job',company_name:'Demo',description:'Description',employment_type:'Studentski ugovor',hourly_rate:'6.50',work_start_date:'2027-01-01',work_end_date:''};
 status(await call('/api/jobs',{body:job}),401);
 status(await call('/api/jobs',{user:'candidate',body:job}),403);
 status(await call('/api/jobs',{user:'employer',body:{...job,work_start_date:''}}),400);
 status(await call('/api/jobs',{user:'employer',body:{...job,work_end_date:'2026-01-01'}}),400);
 status(await call('/api/jobs',{user:'employer',body:{...job,hourly_rate:'-1'}}),400);
 status(await call('/api/jobs',{user:'employer',body:{...job,work_start_date:'2027-99-99'}}),400);
 status(await call('/api/jobs',{user:'employer',body:{...job,employer_id:ids.admin,status:'published',salary_min:'1000'}}),201);
 assert.equal(posted.employer_id,ids.employer);assert.equal(posted.status,'pending');assert.equal(posted.salary_min,null);assert.equal(posted.hourly_rate,6.5);assert.equal(posted.work_end_date,null);checks++;
 status(await call('/api/jobs',{user:'employer',body:{...job,employment_type:'Ugovor o radu',salary_min:'1000',salary_max:'1500'}}),201);
 assert.equal(posted.salary_period,'monthly');assert.equal(posted.hourly_rate,null);checks++;
 const ownJob='80000000-0000-0000-0000-000000000001';
 const edits={...job,expected_updated_at:'2027-01-01T00:00:00Z',title:'Updated title',employer_id:ids.admin,status:'pending'};
 status(await call('/api/jobs/'+ownJob),401);
 status(await call('/api/jobs/'+ownJob,{user:'candidate'}),403);
 status(await call('/api/jobs/'+ownJob,{user:'employer'}),200);
 status(await call('/api/jobs/80000000-0000-0000-0000-000000000002',{user:'employer'}),404);
 status(await call('/api/jobs/80000000-0000-0000-0000-000000000003',{user:'employer'}),403);
 status(await call('/api/jobs/'+ownJob,{user:'candidate',method:'PATCH',body:edits}),403);
 status(await call('/api/jobs/'+ownJob,{user:'employer',method:'PATCH',body:{...edits,expected_updated_at:''}}),400);
 const saved=await call('/api/jobs/'+ownJob,{user:'employer',method:'PATCH',body:edits});status(saved,200);
 assert.equal(saved.data.status,'published');assert.equal(edited.title,'Updated title');assert.equal(edited.employer_id,undefined);assert.equal(edited.status,undefined);assert.equal(edited.source_type,undefined);checks++;
 status(await call('/api/jobs/'+ownJob,{user:'employer',method:'PATCH',body:{...edits,expected_updated_at:'2026-01-01T00:00:00Z'}}),409);
 status(await call('/api/jobs/80000000-0000-0000-0000-000000000002',{user:'employer',method:'PATCH',body:edits}),404);
 status(await call('/api/jobs/'+ownJob,{user:'employer',method:'PATCH',body:edits,origin:'https://other.invalid'}),403);
 // Render real server pages against the local public-data fixture.
 async function detail(suffix,expected,user){
  const headers={};if(user)headers.Cookie='sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(session(ids[user]))).toString('base64url');
  const response=await fetch(base+'/poslovi/90000000-0000-0000-0000-'+suffix,{headers});
  const html=await response.text();assert.equal(response.status,expected);checks++;return html;
 }
 const html=await detail('000000000001',200,'admin');
 assert.ok(html.includes('Published detail job'));assert.ok(html.includes('Full job description'));assert.ok(html.includes('6,5 €/sat'));assert.ok(html.includes('https://example.com/job'));assert.ok(!html.includes('<script>alert(1)</script>'));checks++;
 const privateHtml=await detail('000000000002',404,'admin');assert.ok(!privateHtml.includes('PRIVATE_TEXT'));checks++;
 await detail('000000000003',404);await detail('000000000004',404);
 const unsafe=await detail('000000000005',200);assert.ok(!unsafe.includes('href="javascript:'));checks++;
 await detail('000000000006',500);
 const missing=await fetch(base+'/poslovi/not-a-uuid');assert.equal(missing.status,404);checks++;
 const demo=await fetch(base+'/poslovi/demo-1');assert.equal(demo.status,200);assert.ok((await demo.text()).includes('Demonstracijski oglas'));checks++;
 await stop();await start(false);
 status(await call('/api/admin',{user:'admin'}),200);
 status(await call('/api/admin/review',{user:'admin',body:{kind:'job',id:target,approve:true}}),503);
 assert.equal(rpcCalls.length,2);checks++;
 console.log(`PASS: ${checks} HTTP authorization/validation checks against local test double. No production services contacted.`);
}finally{await stop();backend.closeAllConnections();await new Promise(r=>backend.close(r));}
