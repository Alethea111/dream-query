// Node-only behavioral checks. All accounts and receipts below are synthetic.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../assets/index.html'),'utf8');
const code=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8');
const flush=()=>new Promise(r=>setImmediate(r));
function setup(saved={},failLogin=false,activityPages={},cache={}){
 const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',dataset:{},textContent:'',innerHTML:'',hidden:false,checked:true,disabled:false,open:false,style:{},offsetWidth:390,events:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(k,f){this.events[k]=f;},close(){this.open=false;},select(){},scrollIntoView(){},showModal(){this.open=true;}}]));
 let localState={tasks:[],done:{}};
 const calls=[],ctx={innerWidth:390,document:{body:{},addEventListener(event,handler){this[event]=handler;},getElementById:id=>{assert(elements.has(id),id);return elements.get(id);},querySelectorAll:()=>[]},setTimeout:()=>0,clearTimeout(){},console,confirm:()=>true};
 ctx.window=ctx;ctx.AndroidQuery={school(){},schoolRefresh(){calls.push(['schoolRefresh',{}]);},request(id,route,body){const value=JSON.parse(body);calls.push([route,value]);let data={};let error=false;
  if(route==='/api/session')data={logged_in:false,cache};
  else if(route==='/api/credentials')data={has_password:false,remember:true,auto_login:true,...saved};
  else if(route==='/api/refresh-login'){data=failLogin?{error:'模拟刷新登录失败'}:{profile:{name:'测试用户'}};error=failLogin;}
  else if(route==='/api/login'){data=failLogin?{error:'模拟登录失败'}:{profile:{name:'测试用户'}};error=failLogin;}
  else if(route==='/api/activity-state')data=localState;
  else if(route==='/api/activity-done'){localState.done[value.id]=value.done;data=localState;}
  else if(route==='/api/watch'){localState.tasks=[{id:value.id,enabled:value.enabled,name:'监测测试'}];data=localState;}
  else if(route==='/api/watch/stop-all'){localState.tasks=[];data=localState;}
  else if(route==='/api/signup')data={state:'joined',message:'模拟报名成功'};
  else if(route.startsWith('/api/detail')){const did=route.split('=')[1];data={item:(activityPages.details&&activityPages.details[did])||{id:did,action:'joined',name:'测试活动',state:'open',detail_checked:true}};}
  else if(route.startsWith('/api/activities')){assert(!route.includes('keyword='),'Do not pass keyword to /api/activities (triggers 11002)');data=activityPages[route.match(/[?&]page=(\d+)/)[1]]||{items:[],more:false,at:1};if(data.error)error=true;}
  else if(route==='/api/registered'){data=activityPages.registered||{items:[],page:1,more:false,complete:true,at:1};error=!!data.error;}
  else if(route==='/api/points')data={accounts:[],at:1};
  else if(route==='/api/credits')data={status:'complete',message:'测试',result:{categories:[],receipts:activityPages.receipts||[],complete:true}};
  Promise.resolve().then(()=>ctx.NativeReply(id,data,error));
 }};
 vm.createContext(ctx);vm.runInContext(code,ctx);return {elements,calls,ctx,run:s=>vm.runInContext(s,ctx)};
}
(async()=>{
 assert(!html.includes('data-tab="awards"'));assert(!html.includes('发分核对'));
 let h=setup();await flush();assert.equal(h.calls.filter(c=>c[0]==='/api/login').length,0);
 h.run(`collections.mine={items:[{id:'1',name:'已发分测试',state:'ended',award:{}},{id:'2',name:'未查到测试',state:'ended',award:{}},{id:'3',name:'待核实测试',state:'open',award:{}}],page:1,more:true,busy:false};creditState={status:'complete',result:{complete:true,receipts:[{activity_id:'1',kind:'credit',amount:'1.00'},{activity_id:'3',kind:'unknown'}]}};render();`);
 assert.match(h.elements.get('result-count').textContent,/显示 3 项/);
 const clickCredit=id=>h.elements.get('credit-filters').onclick({target:{closest:selector=>{assert.equal(selector,'[data-credit-filter]');return {dataset:{creditFilter:id}};}}});
 clickCredit('issued');assert.match(h.elements.get('result-count').textContent,/显示 1 项/);assert.match(h.elements.get('activity-list').innerHTML,/已发分测试/);assert(!h.elements.get('activity-list').innerHTML.includes('未查到测试'));
 assert.match(h.elements.get('credit-filters').innerHTML,/data-credit-filter="issued" class="selected"/);
 h.run(`filter='active';render()`);assert.match(h.elements.get('result-count').textContent,/显示 0 项/);
 h.run(`filter='all'`);clickCredit('pending');assert.match(h.elements.get('activity-list').innerHTML,/未查到测试/);
 h.run(`creditState.result.complete=false;render()`);assert.match(h.elements.get('result-count').textContent,/显示 0 项/);
 clickCredit('all');assert(!h.elements.get('credit-filters').innerHTML.includes('待确认'));assert.equal(h.run(`receiptStatus({id:'3'}).state`),'unknown');
 h.run(`creditState.result.receipts.push({activity_id:'1',kind:'debit',amount:'-1.00'});render()`);assert.equal(h.run(`receiptStatus({id:'1'}).state`),'unknown');
 assert.match(h.elements.get('pagination-note').textContent,/缓存了部分活动/);
 clickCredit('all');assert.match(h.elements.get('result-count').textContent,/显示 3 项/);
 h=setup({account:'test-account',has_password:true,auto_login:false,auto_eligible:false});await flush();assert.equal(h.elements.get('account').value,'test-account');assert.equal(h.elements.get('password').value,'••••••••');assert.equal(h.calls.filter(c=>c[0]==='/api/login').length,0);
 await h.run('submitLogin(false)');let req=h.calls.find(c=>c[0]==='/api/login')[1];assert(req.use_saved);assert.equal(req.password,'');
 h=setup({account:'test-account',has_password:true,auto_login:true,auto_eligible:true});await flush();assert.equal(h.calls.filter(c=>c[0]==='/api/login').length,0);
 h=setup({},false,{}, {profile:{name:'缓存用户'},mine:{items:[],page:1,more:false},points:{accounts:[{label:'积分',value:'13.50'}],at:1}});await flush();assert.equal(h.elements.get('workspace').hidden,false);assert(!h.calls.some(c=>['/api/login','/api/refresh-login','/api/points'].includes(c[0])));h.run("switchTab('points')");await flush();assert(!h.calls.some(c=>c[0]==='/api/points'));await h.elements.get('refresh').onclick();assert.equal(h.calls.filter(c=>c[0]==='/api/refresh-login').length,1);for(const route of ['/api/points','/api/registered','/api/credits/refresh'])assert(h.calls.some(c=>c[0]===route));assert(h.calls.some(c=>c[0].startsWith('/api/activities?mine=0')));
 h=setup({account:'test-account',has_password:true,auto_login:true,auto_eligible:true},true);await flush();assert.equal(h.calls.filter(c=>c[0]==='/api/login').length,0);h.run("$('workspace').hidden=false");await h.run('refreshAll()');assert.equal(h.calls.filter(c=>c[0]==='/api/refresh-login').length,1);assert.match(h.elements.get('notice').textContent,/保留上次缓存/);
 h.elements.get('remember-password').checked=false;h.elements.get('remember-password').onchange();assert.equal(h.elements.get('auto-login').checked,false);assert.equal(h.elements.get('auto-login').disabled,true);
 h.elements.get('account').oninput();assert.equal(h.elements.get('password').value,'');assert.equal(h.run('savedPasswordAvailable'),false);
 await h.elements.get('clear-credentials').onclick();
 assert.equal(h.elements.get('account').value,'');
 assert(h.calls.some(c=>c[0]==='/api/local/clear'));
 assert(!html.includes('login-student-'));
 assert(!h.calls.some(c=>c[0].startsWith('/api/student')));
 assert(!html.includes('school-refresh'));assert(!html.includes('id="user-name"'));assert(!html.includes('id="stat-points"'));
 const items=Array.from({length:28},(_,i)=>({id:String(i+1),name:'测试活动'+(i+1),state:i<7?'running':'ended',detail_checked:true}));
 const receipts=items.slice(12).map(x=>({activity_id:x.id,kind:'credit',amount:1}));
 h=setup({},false,{registered:{items,complete:true,more:false,page:2,at:1},receipts},{profile:{},mine:{items:items.slice(0,20),page:1,more:true}});
 await flush();assert.equal(h.elements.get('stat-mine').textContent,'—');assert.equal(h.elements.get('stat-unknown').textContent,'—');
 await h.run('refreshAll()');assert.equal(h.elements.get('stat-mine').textContent,28);assert.equal(h.elements.get('stat-unknown').textContent,12);
 assert.equal(h.calls.filter(c=>c[0]==='/api/refresh-login').length,1);
 await h.run('goPage(3)');assert.match(h.elements.get('result-count').textContent,/第 3 页 · 显示 8 项/);
 await h.run("selectFilter('active')");assert.match(h.elements.get('result-count').textContent,/第 1 页 · 显示 7 项/);assert.equal(h.elements.get('pagination').innerHTML,'');
 h.run("completionFilter='todo'");await h.run("selectFilter('ended')");assert.equal(h.run('completionFilter'),'all');assert.equal(h.elements.get('completion-filters').hidden,true);
 h.run("creditFilter='issued';render()");assert.match(h.elements.get('pagination-note').textContent,/16 项 · 2 页/);
 h.elements.get('search').value='测试活动28';h.elements.get('search').oninput();assert.equal(h.elements.get('pagination').innerHTML,'');assert.match(h.elements.get('activity-list').innerHTML,/测试活动28/);
 h.run("switchTab('points')");assert.equal(h.elements.get('overview').hidden,true);assert.equal(h.elements.get('heading-copy').hidden,true);assert.equal(h.elements.get('main-view').dataset.view,'points');
 h.run("points=['积分','诚信','称号','证书'].map(label=>({label,value:'1'}));render()");assert.equal((h.elements.get('accounts').innerHTML.match(/class="account-card"/g)||[]).length,4);
 h=setup({},false,{registered:{error:'分页读取失败'}},{profile:{},mine:{items,complete:true,more:false,page:2}});
 await flush();await h.run('refreshAll()');assert.equal(h.elements.get('stat-mine').textContent,28);assert.match(h.elements.get('notice').textContent,/保留上次缓存/);assert(h.calls.some(c=>c[0]==='/api/credits/refresh'));
 h=setup();await flush();h.run(`collections.mine={items:[{id:'5',state:'ended',status:'进行中'},{id:'6',state:'running',status:'报名已结束'}],page:1,more:false,busy:false};render()`);for(const id of ['5','6'])assert(h.elements.get('activity-list').innerHTML.includes('data-done="'+id+'"'));h.run(`filter='active';render()`);assert.match(h.elements.get('result-count').textContent,/显示 2 项/);h.run(`filter='ended';render()`);assert.match(h.elements.get('result-count').textContent,/显示 0 项/);
 h=setup();await flush();h.run(`collections.mine={items:[{id:'1',name:'未完成测试',state:'open'},{id:'2',name:'已结束测试',state:'ended'},{id:'3',name:'已完结测试',state:'running',status:'已完结'},{id:'4',name:'文字已结束测试',state:'unknown',status:'已结束'}],page:1,more:false,busy:false};render()`);assert.match(h.elements.get('activity-list').innerHTML,/data-done="1"/);for(const id of ['2','3','4'])assert(!h.elements.get('activity-list').innerHTML.includes('data-done="'+id+'"'));
 h.run(`filter='ended';render()`);assert.match(h.elements.get('result-count').textContent,/显示 3 项/);h.run(`filter='active';render()`);assert.match(h.elements.get('result-count').textContent,/显示 1 项/);h.run(`filter='all';render()`);
 await h.elements.get('activity-list').events.change({target:{closest:()=>({dataset:{done:'1'},checked:true})}});assert(h.run(`activityState.done['1']`));h.run(`completionFilter='done';render()`);assert.match(h.elements.get('result-count').textContent,/显示 1 项/);h.run(`completionFilter='todo';render()`);assert.match(h.elements.get('result-count').textContent,/显示 0 项/);
 assert.match(h.run(`enrollmentButton({id:'42',action:'watch'})`),/监控名额/);assert.match(h.run(`enrollmentButton({id:'42',action:'signup'})`),/>报名</);assert.match(h.run(`enrollmentButton({id:'42',action:'unknown'})`),/核实名额/);
 await h.run(`activityClick({target:{closest:()=>({dataset:{enroll:'42',action:'watch'},disabled:false})}})`);assert(h.calls.some(c=>c[0]==='/api/watch'&&c[1].enabled));
 await h.run(`activityClick({target:{closest:()=>({dataset:{enroll:'43',action:'signup'},disabled:false})}})`);assert(h.calls.some(c=>c[0]==='/api/signup'&&c[1].id==='43'));
 h=setup({},false,{
   1:{items:[{id:'7',name:'校园跑步挑战赛',category:'体育运动',place:'田径场',state:'open',detail_checked:true,action:'signup'}],more:true,at:1},
   2:{items:[{id:'8',name:'PPT 制作志愿分享会',category:'学术科技',place:'腾讯会议 123',state:'open',detail_checked:true,action:'watch'}],more:false,at:2}
 });await flush();
 h.run(`sessionReady=true;tab='current';$('search').value='ppt'`);
 await h.run(`searchActivities()`);
 assert(h.calls.some(c=>c[0]==='/api/activities?mine=0&page=1'));
 assert(h.calls.some(c=>c[0]==='/api/activities?mine=0&page=2'));
 assert(!h.calls.some(c=>c[0].includes('keyword=')));
 assert.match(h.elements.get('activity-list').innerHTML,/PPT 制作志愿分享会/);
 assert(!h.elements.get('activity-list').innerHTML.includes('校园跑步挑战赛'));
 assert.match(h.elements.get('activity-list').innerHTML,/current-card-footer/);
 h.run("switchTab('mine');switchTab('current')");
 assert.equal(h.elements.get('search').value,'ppt');
 const callsBeforeClear=h.calls.filter(c=>c[0].startsWith('/api/activities')).length;
 await h.elements.get('clear-search').onclick();
 assert.equal(h.run('collections.current.keyword'),'');
 assert.equal(h.calls.filter(c=>c[0].startsWith('/api/activities')).length,callsBeforeClear,'Clearing search should reuse loaded pages');
 assert.match(h.elements.get('activity-list').innerHTML,/校园跑步挑战赛/);
 assert.match(h.elements.get('activity-list').innerHTML,/PPT 制作志愿分享会/);
 h=setup({},false,{2:{items:[{id:'21',state:'unknown',status:'报名中',name:'后页可报名',detail_checked:true},{id:'22',state:'unknown',status:'进行中',name:'后页进行中',detail_checked:true}],more:false,at:2}});await flush();h.run(`sessionReady=true;tab='current';collections.current={items:[{id:'1',state:'ended',detail_checked:true}],page:1,more:true,busy:false}`);await h.run("selectFilter('open')");assert.match(h.elements.get('activity-list').innerHTML,/后页可报名/);await h.run("selectFilter('running')");assert.match(h.elements.get('activity-list').innerHTML,/后页进行中/);assert.equal(h.calls.filter(c=>c[0]==='/api/refresh-login'||c[0]==='/api/login').length,0);
 const inactive=Array.from({length:20},(_,i)=>({id:String(i+1),state:'ended',status:'已结束'}));
 const moreInactive=inactive.map(x=>({...x,id:String(Number(x.id)+20)}));
 h=setup({},false,{1:{items:inactive,more:true},2:{items:moreInactive,more:true},3:{items:[{id:'41',name:'满额也属于报名中',status:'报名已满',state:'ended',detail_checked:true}],more:false}}, {profile:{}});
 await flush();
 h.run("sessionReady=true;switchTab('current')");
 await h.run("selectFilter('running')");
 await h.run("selectFilter('open')");
 assert.match(h.elements.get('activity-list').innerHTML,/满额也属于报名中/);
 assert.equal(h.calls.filter(c=>c[0].startsWith('/api/activities')).length,3);
 assert.equal(h.calls.filter(c=>c[0].startsWith('/api/detail')).length,0);
 h=setup({},false,{1:{items:inactive,more:true},2:{error:'中途网络失败'}},{profile:{}});
 await flush();
 h.run("sessionReady=true;switchTab('current')");
 await h.run("selectFilter('open')");
 assert.match(h.elements.get('notice').textContent,/中途网络失败/);
 assert.equal(h.run('collections.current.loadingAll'),null);
 assert(!h.elements.get('refresh').disabled);
 const pollHarness=setup();await flush();
 pollHarness.elements.get('workspace').hidden=false;
 const scheduled=[];
 pollHarness.ctx.setTimeout=(fn,ms)=>{scheduled.push(ms);return scheduled.length;};
 await pollHarness.run('loadActivityState()');
 assert(!scheduled.includes(6000),'Idle workspaces should not poll');
 await pollHarness.run("api('/api/watch',{id:'42',enabled:true})");
 await pollHarness.run('loadActivityState()');
 assert(scheduled.includes(6000),'Active watches should poll while visible');
 const countReads=()=>pollHarness.calls.filter(([route])=>route==='/api/activity-state').length;
 pollHarness.ctx.document.hidden=true;
 pollHarness.ctx.document.visibilitychange();
 const before=countReads();
 await pollHarness.run('loadActivityState()');
 assert.equal(countReads(),before);
 pollHarness.ctx.document.hidden=false;
 pollHarness.ctx.document.visibilitychange();await flush();
 assert.equal(countReads(),before+1);

 // Online/offline and activity-time (date + morning/afternoon/evening) filters on "全部活动"
 assert(!html.includes('id="publish-filters"'));
 assert(html.includes('id="filter-panel"')&&html.includes('id="filter-summary"')&&html.includes('id="reset-filters-btn"'));
 assert(html.includes('id="time-filters"')&&html.includes('id="date-pick"')&&html.includes('id="period-filters"'));
 const css=fs.readFileSync(path.join(__dirname,'../assets/style.css'),'utf8');
 assert(css.includes('@media(hover:hover) and (pointer:fine)'), 'Hover styles must be scoped to fine pointers to avoid sticky grey tab on touch');
 assert(!css.includes('border-radius: 18px'), 'All-activity filter buttons should use square 8px radius matching registered tab');
 assert(!css.includes('[data-view="current"] .page-heading .eyebrow'), 'All-activity tab should display unified English eyebrow and title style');
 assert(css.includes('.page-heading,\n.points-intro')||css.includes('.page-heading,\r\n.points-intro'), 'All three tabs should share identical heading spacing');
 const todayBase=new Date();
 const makeTs=(dayOffset,hour,min=0)=>new Date(todayBase.getFullYear(),todayBase.getMonth(),todayBase.getDate()+dayOffset,hour,min,0,0).getTime();
 const fmtKey=(dayOffset)=>{const d=new Date(todayBase.getFullYear(),todayBase.getMonth(),todayBase.getDate()+dayOffset);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const filterHarness=setup({},false,{
   1:{items:[
     {id:'101',name:'云端PPT上午训练营',state:'open',status:'报名中',place:'腾讯会议',mode:'online',signup_start_at:makeTs(-1,12,0),signup_end_at:makeTs(0,8,0),start_at:makeTs(0,9,30),end_at:makeTs(0,11,0),detail_checked:true},
     {id:'102',name:'图书馆下午沙龙',state:'open',status:'报名中',place:'图书馆报告厅',mode:'offline',signup_time:'11-28 12:00 ~ 11-30 12:00',start_at:makeTs(0,14,30),end_at:makeTs(0,16,30),detail_checked:true},
     {id:'103',name:'明天上午志愿活动',state:'soon',status:'即将开始',place:'学生活动中心',start_at:makeTs(1,10,0),end_at:makeTs(1,12,0),detail_checked:true},
     {id:'104',name:'四天后线上晚间讲座',state:'soon',status:'即将开始',place:'地点见详情',start_at:makeTs(4,19,0),end_at:makeTs(4,21,0),detail_checked:true},
     {id:'105',name:'下个月线下比赛',state:'soon',status:'即将开始',place:'体育馆',mode:'offline',start_at:makeTs(20,15,0),end_at:makeTs(20,17,0),detail_checked:true},
     {id:'106',name:'跨天展览活动',state:'running',status:'进行中',place:'艺术馆',mode:'offline',start_at:makeTs(0,10,0),end_at:makeTs(3,17,0),detail_checked:true}
   ],more:false,at:1}
 });
 await flush();
 filterHarness.run("sessionReady=true;switchTab('current')");
 await flush();
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/>报名<.*至/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/>活动</);
 await filterHarness.run("selectModeFilter('online')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/云端PPT上午训练营/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/四天后线上晚间讲座/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('图书馆下午沙龙'));
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/mode-online/);
 await filterHarness.run("selectModeFilter('offline')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/图书馆下午沙龙/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/明天上午志愿活动/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('云端PPT上午训练营'));
 // Date filter: today / tomorrow / week / custom date
 await filterHarness.run("selectModeFilter('all');selectDateFilter('today')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/云端PPT上午训练营/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/图书馆下午沙龙/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('明天上午志愿活动'));
 await filterHarness.run("selectDateFilter('tomorrow')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/明天上午志愿活动/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/跨天展览活动/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('图书馆下午沙龙'));
 await filterHarness.run("selectDateFilter('week')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/四天后线上晚间讲座/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('下个月线下比赛'));
 await filterHarness.run(`selectCustomDate('${fmtKey(20)}')`);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/下个月线下比赛/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('云端PPT上午训练营'));
 // Period filter: morning / afternoon / evening
 await filterHarness.run("selectDateFilter('all');selectPeriodFilter('morning')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/云端PPT上午训练营/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/明天上午志愿活动/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('图书馆下午沙龙'));
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/period-morning/);
 await filterHarness.run("selectPeriodFilter('afternoon')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/图书馆下午沙龙/);
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/下个月线下比赛/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('云端PPT上午训练营'));
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/period-afternoon/);
 await filterHarness.run("selectPeriodFilter('evening')");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/四天后线上晚间讲座/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('图书馆下午沙龙'));
 // Combined filter: mode + date + period + keyword + collapsible filter summary
 await filterHarness.run("selectModeFilter('online');selectDateFilter('today');selectPeriodFilter('morning');$('search').value='ppt';searchActivities()");
 assert.match(filterHarness.elements.get('activity-list').innerHTML,/云端PPT上午训练营/);
 assert(!filterHarness.elements.get('activity-list').innerHTML.includes('图书馆下午沙龙'));
 assert.equal(filterHarness.elements.get('filter-summary').textContent,'线上 · 今天 上午');
 assert.equal(filterHarness.elements.get('filter-footer').hidden,false);
 // Reset filters via collapsible panel reset button
 filterHarness.elements.get('reset-filters-btn').onclick();
 assert.equal(filterHarness.elements.get('filter-summary').textContent,'全部');
 assert.equal(filterHarness.elements.get('filter-footer').hidden,true);
 assert.equal(filterHarness.run("modeFilter"),'all');
 assert.equal(filterHarness.run("dateFilter"),'all');
 assert.equal(filterHarness.run("periodFilter"),'all');
 assert.equal(filterHarness.run("customDate"),'');
 assert.equal(filterHarness.run("collections.current.keyword"),'');

 // Swipe navigation between current <-> mine <-> points, blur old focused tab, smooth drag & spring back
 const swipeHarness=setup();await flush();
 let blurred=false;
 swipeHarness.ctx.document.activeElement={dataset:{tab:'current'},blur(){blurred=true;}};
 swipeHarness.elements.get('workspace').hidden=false;
 swipeHarness.run("switchTab('current')");
 const mainView=swipeHarness.elements.get('main-view');
 const swipe=(x1,y1,x2,y2,target={})=>{
   mainView.events.touchstart({touches:[{clientX:x1,clientY:y1}],target});
   mainView.events.touchmove({touches:[{clientX:x2,clientY:y2}],target});
   mainView.events.touchend({changedTouches:[{clientX:x2,clientY:y2}],target});
 };
 // Left swipe: current -> mine -> points -> stays at points
 swipe(280,200,140,210);
 assert.equal(swipeHarness.run('tab'),'mine');
 assert.equal(blurred,true,'Focused old tab button should blur on swipe switch');
 swipe(280,200,140,205);
 assert.equal(swipeHarness.run('tab'),'points');
 swipe(280,200,140,205);
 assert.equal(swipeHarness.run('tab'),'points');
 // Right swipe: points -> mine -> current -> stays at current
 swipe(120,200,260,205);
 assert.equal(swipeHarness.run('tab'),'mine');
 swipe(120,200,260,210);
 assert.equal(swipeHarness.run('tab'),'current');
 swipe(120,200,260,210);
 assert.equal(swipeHarness.run('tab'),'current');
 // Short horizontal drag should spring back and NOT switch tab
 swipe(200,200,180,202);
 assert.equal(swipeHarness.run('tab'),'current');
 // Vertical scroll should NOT switch tab
 swipe(200,300,130,120);
 assert.equal(swipeHarness.run('tab'),'current');
 // Edge swipe (x < 20) should NOT switch tab
 swipe(10,200,160,200);
 assert.equal(swipeHarness.run('tab'),'current');
 // Swipe inside input should NOT switch tab
 swipe(280,200,140,200,{closest:sel=>sel.includes('input')?{}:null});
 assert.equal(swipeHarness.run('tab'),'current');
 // Swipe while detail modal is open should NOT switch tab
 swipeHarness.elements.get('detail').open=true;
 swipe(280,200,140,200);
 assert.equal(swipeHarness.run('tab'),'current');
 swipeHarness.elements.get('detail').open=false;

 // Full upfront loading of all active activities + pure local pagination (clicking "下一页" never fetches more)
 const active14=Array.from({length:14},(_,i)=>({id:'a'+(i+1),name:'活动'+(i+1),state:'open',status:'报名中',detail_checked:true}));
 const endedBatch=(p)=>Array.from({length:10},(_,i)=>({id:`e${p}_${i}`,name:'旧活动',state:'ended',status:'已结束',detail_checked:true}));
 const tailHarness=setup({},false,{
   1:{items:active14,more:true,at:1},
   2:{items:endedBatch(2),more:true,at:2},
   3:{items:endedBatch(3),more:true,at:3},
   4:{items:endedBatch(4),more:true,at:4},
   5:{items:endedBatch(5),more:true,at:5}
 });
 await flush();
 tailHarness.run("sessionReady=true;switchTab('current')");
 await tailHarness.run("collections.current.loadingAll");
 assert.equal(tailHarness.run('collections.current.complete'),true);
 assert.equal(tailHarness.run('collections.current.tailEnded'),true);
 assert.equal(tailHarness.run('collections.current.more'),false);
 const callsAfterLoad=tailHarness.calls.filter(c=>c[0].startsWith('/api/activities')).length;
 assert.equal(callsAfterLoad,4,'Should load page 1 + stop after 3 consecutive ended pages');
 tailHarness.run("goPage(2)");
 assert.equal(tailHarness.run('collections.current.viewPage'),2);
 assert.equal(tailHarness.calls.filter(c=>c[0].startsWith('/api/activities')).length,callsAfterLoad,'Pagination should be purely local');
 assert.match(tailHarness.elements.get('pagination').innerHTML,/data-page="3" disabled/);
 tailHarness.run("goPage(3)");
 assert.equal(tailHarness.run('collections.current.viewPage'),2);
 assert.equal(tailHarness.calls.filter(c=>c[0].startsWith('/api/activities')).length,callsAfterLoad,'Clicking next on last page should never fetch');

 console.log('PASS: filters/paging/login/storage; search without 11002; online/offline & activity date/period filters; full upfront load & local pagination; unified headings; fluid swipe navigation');
})().catch(e=>{console.error(e);process.exitCode=1;});
