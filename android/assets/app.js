'use strict';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let csrf = '', demo = false, tab = 'mine', filter = 'all', creditFilter='all', epoch = 0, detailEpoch = 0, checking = false, checkJob = 0;
let collections, points, pointsAt;
let enrichJob=0,completionFilter='all',activityState={tasks:[],done:{}},statePoll=0;
const PAGE_SIZE=10;
let sessionReady=false,refreshBusy=false;
let creditState={status:'idle'};
const tabInfo = {
  current:['CAMPUS DISCOVERY','全部活动','搜索本校活动，报名或监测剩余名额。'],
  mine:['MY PARTICIPATION','已报名活动','从报名到结束，留住每一次参与。'],
  points:['MY ACCOUNTS','我的积分','直接读取官方账户，查看最新余额。']
};
function reset() {
  epoch++; detailEpoch++; checkJob++; enrichJob++; checking=false;creditState={status:'idle'};
  collections = {current:{items:[],page:0,more:true,busy:false,at:null},mine:{items:[],page:0,more:true,busy:false,at:null}};
  points=null; pointsAt=null; activityState={tasks:[],done:{}};clearTimeout(statePoll);
  $('search').value=''; $('notice').hidden=true;
  $('refresh-status').textContent='同步积分与活动';
  if($('detail').open) $('detail').close();
}
function notice(text=''){ $('notice').textContent=text; $('notice').hidden=!text; }
function isEnded(item){return activityPhase(item)==='ended';}
function timeText(t){return t ? new Date(t*1000).toLocaleString('zh-CN',{hour12:false}) : '尚未同步';}
function readableTime(t){if(/^\d{10,13}$/.test(String(t))) return timeText(Number(t)/(String(t).length===13?1000:1)); return t || '时间见活动详情';}
const nativeRequests=new Map();let nativeCounter=0;
window.NativeReply=(id,data,error)=>{const p=nativeRequests.get(id);if(!p)return;nativeRequests.delete(id);if(error){if(data.login_required){sessionReady=false;if($('workspace').hidden)loginError('登录已失效，请手动登录。');else notice('登录已失效，已保留缓存；需要更新时请点刷新。');}p.reject(Error(data.error||'查询失败'));}else p.resolve(data);};
function api(path,body){return new Promise((resolve,reject)=>{const id=String(++nativeCounter);nativeRequests.set(id,{resolve,reject});AndroidQuery.request(id,path,JSON.stringify(body||{}));});}

let savedPasswordAvailable=false,loginBusy=false,localClearing=false,credentialRead=0;
const savedMask='••••••••';
function loginError(text){$('login-error').textContent=text;$('login-error').hidden=!text;}
function syncLoginOptions(){if(!$('remember-password').checked)$('auto-login').checked=false;$('auto-login').disabled=!$('remember-password').checked;}
async function loadSavedCredentials(allowAuto=false){
  const ticket=++credentialRead;
  try{const d=await api('/api/credentials');if(ticket!==credentialRead||$('login-view').hidden)return;
    savedPasswordAvailable=!!d.has_password;$('account').value=d.account||'';$('password').value=savedPasswordAvailable?savedMask:'';
    $('remember-password').checked=d.remember;$('auto-login').checked=d.auto_login;syncLoginOptions();
    if(d.warning)loginError(d.warning);
  }catch(e){loginError(e.message);}
}
function showLogin(){reset();demo=false;$('workspace').hidden=true;$('login-view').hidden=false;$('password').value='';savedPasswordAvailable=false;loginError('');loadSavedCredentials(false);}
function enter(profile,isDemo=false){reset();demo=isDemo;$('login-view').hidden=true;$('workspace').hidden=false;$('demo-banner').hidden=!demo;switchTab('mine');loadActivityState();}
async function submitLogin(automatic=false){
  if(loginBusy||localClearing)return;loginBusy=true;credentialRead++;$('login-submit').disabled=true;$('login-submit').textContent=automatic?'正在自动登录…':'正在登录…';loginError('');
  try{const d=await api('/api/login',{account:$('account').value.trim(),password:savedPasswordAvailable?'':$('password').value,use_saved:savedPasswordAvailable,remember:$('remember-password').checked,auto_login:$('auto-login').checked,automatic});$('password').value='';savedPasswordAvailable=false;sessionReady=true;enter(d.profile);if(d.credential_warning)notice(d.credential_warning);}
  catch(e){loginError((automatic?'自动登录未成功，请手动登录。':'')+e.message);}
  finally{loginBusy=false;$('login-submit').disabled=false;$('login-submit').textContent='登录并查询 ↗';}
}
$('login-form').addEventListener('submit',e=>{e.preventDefault();submitLogin(false);});
$('remember-password').onchange=syncLoginOptions;
$('password').onfocus=()=>{if(savedPasswordAvailable)$('password').select();};
$('password').oninput=()=>{savedPasswordAvailable=false;credentialRead++;};
$('account').oninput=()=>{credentialRead++;if(savedPasswordAvailable){savedPasswordAvailable=false;$('password').value='';}};
$('clear-credentials').onclick=async()=>{if(loginBusy||localClearing)return;localClearing=true;credentialRead++;$('clear-credentials').disabled=true;try{await api('/api/local/clear',{});reset();savedPasswordAvailable=false;$('account').value='';$('password').value='';$('password').placeholder='输入登录密码';$('accounts').innerHTML='';$('credit-categories').innerHTML='';$('detail-body').innerHTML='';$('points-time').textContent='';$('search').value='';$('activity-list').innerHTML='';$('stat-mine').textContent='—';$('stat-unknown').textContent='—';loginError('已清除本地账号、密码及查询数据。');}catch(e){loginError(e.message);}finally{localClearing=false;$('clear-credentials').disabled=false;}};
async function logout(){try{if(!demo) await api('/api/logout',{});showLogin();}catch(e){notice(e.message);}}
$('logout').onclick=logout;$('mobile-logout').onclick=logout;$('demo-exit').onclick=logout;

document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
function switchTab(next){
  tab=next;
  
  completionFilter=filter=creditFilter='all';
  $('main-view').dataset.view=tab;
  $('heading-copy').hidden=tab==='points';
  $('search').value=tab==='current'?(collections.current.keyword||''):'';
  notice();
  if(collections[tab])collections[tab].viewPage=1;
  document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');});
  const info=tabInfo[tab];$('section-kicker').textContent=info[0];$('page-title').textContent=info[1];$('page-description').textContent=info[2];
  $('points-section').hidden=tab!=='points';$('activity-section').hidden=tab==='points';$('award-note').hidden=tab!=='mine';
  $('credit-filters').hidden=tab!=='mine';$('completion-filters').hidden=tab!=='mine';$('monitor-panel').hidden=tab!=='current';$('activity-search').hidden=tab!=='current';$('search').placeholder=tab==='current'?'搜索活动名称':'搜索已报名活动';
  $('search').setAttribute('aria-label',$('search').placeholder);
  render();
  if(tab==='current'&&!refreshBusy){
    if(sessionReady)goPage(1,false);
    else if(!collections.current.page)notice('点击“刷新全部”建立查询会话。');
  }
}
function stats(){
  const mine=collections.mine;
  const verified=!refreshBusy && mine.complete && creditState.status==='complete' && creditState.result?.complete;
  $('overview').hidden=tab!=='mine';
  $('stat-mine').textContent=mine.complete?mine.items.length:'—';
  $('stat-unknown').textContent=verified?mine.items.filter(x=>receiptStatus(x).state!=='issued').length:'—';
  $('pending-caption').textContent=verified?'尚无已确认的正向到账':refreshBusy?'正在核对…':'请刷新以核对完整记录';
}
function render(){
  stats();renderWatchList();
  $('credit-message').textContent=(creditState.message||'尚未读取个人到账明细')+(creditState.result?' · 明细读取于 '+timeText(creditState.result.at):'')+'。暂未查到记录不等于未发分。';
  $('refresh').textContent=refreshBusy?'正在刷新…':'↻ 刷新全部';
  $('refresh').disabled=refreshBusy;
  $('activity-search').disabled=$('clear-search').disabled=refreshBusy;
  if(tab==='points'){
    $('accounts').innerHTML=points===null ? '<div class="empty"><strong>尚未刷新积分</strong>点击刷新后登录并读取；打开页面不会自动登录。</div>' : !points.length ? '<div class="empty"><strong>未返回积分账户</strong>可刷新重试，或在官方 App 中核对。</div>' : points.map(x=>`<article class="account-card"><span>${esc(x.label)}</span><strong>${esc(x.value)}</strong></article>`).join('');
    $('points-time').textContent=pointsAt?'读取于 '+timeText(pointsAt):'';
    $('credit-categories').innerHTML=creditState.result?'<strong>各类别已获学分</strong><table><tbody>'+creditState.result.categories.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.value)}</td></tr>`).join('')+'</tbody></table>':esc(creditState.message||'尚未读取积分分类');return;
  }
  const key=tab==='current'?'current':'mine', col=collections[key];
  const filters=tab==='current'?[['all','全部'],['open','报名中'],['soon','即将开始'],['running','进行中']]:[['all','全部活动'],['active','未结束'],['ended','已结束']];
  $('filters').innerHTML=filters.map(([id,name])=>`<button data-filter="${id}" class="${filter===id?'selected':''}" aria-pressed="${filter===id}">${name}</button>`).join('');
  $('completion-filters').hidden=tab!=='mine'||filter==='ended';
  $('completion-filters').innerHTML=[['all','全部进度'],['todo','未完成'],['done','已完成']].map(([id,name])=>`<button data-completion="${id}" class="${completionFilter===id?'selected':''}">${name}</button>`).join('');
  $('credit-filters').innerHTML=[['all','全部发分状态'],['issued','已发分'],['pending','暂未查到记录']].map(([id,name])=>`<button data-credit-filter="${id}" class="${creditFilter===id?'selected':''}" aria-pressed="${creditFilter===id}">${name}</button>`).join('');
  const matches=matchingRows(col),knownPages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE));
  col.viewPage=Math.min(col.viewPage||1,knownPages);
  const rows=matches.slice((col.viewPage-1)*PAGE_SIZE,col.viewPage*PAGE_SIZE);
  const search=tab==='current'?col.keyword:$('search').value.trim();
  $('clear-search').hidden=tab!=='current'||!($('search').value||search);
  $('result-count').textContent=`第 ${col.viewPage} 页 · 显示 ${rows.length} 项 · 已读取 ${col.items.length} 条记录`;
  $('updated').textContent=col.navigating?'正在查找 · 已读 '+col.page+' 页':col.at?'更新于 '+timeText(col.at):'尚未同步';
  $('activity-list').innerHTML=rows.length
    ? rows.map(tab==='current'?currentCard:registeredCard).join('')
    : emptyActivityList(col,search);
  renderPagination(col,knownPages);
  $('pagination-note').textContent=!col.page?'':key==='mine'&&!col.complete?'上次只缓存了部分活动，请点刷新读取完整记录。':col.incomplete?'分页重复，保留已读取记录。':col.more?'每页 10 条，下一页可继续读取。':matches.length?('共 '+matches.length+' 项 · '+knownPages+' 页'):'共 0 项';
}
function registeredCard(item){
  const done=activityState.done[item.id];
  const completion=isEnded(item)?'':`<label class="completion-check">
    <input type="checkbox" data-done="${esc(item.id)}" ${done?'checked':''}>我已完成（个人标记）
  </label>`;
  return `<article class="activity-card">
    <div class="activity-icon" aria-hidden="true">▧</div>
    <div>
      <span class="category">${esc(item.category)}</span>
      <h3>${esc(item.name)}</h3>
      <div class="activity-meta"><span>◷ ${esc(readableTime(item.time))}</span><span>⌖ ${esc(item.place)}</span></div>
      <p class="award-line">发分状态：${esc(item.award.label)}</p>
      ${completion}
    </div>
    <div class="card-right">
      <span class="tag ${esc(item.state)}">${esc(item.status)}</span>
      <button data-detail="${esc(item.id)}">查看详情 ↗</button>
    </div>
  </article>`;
}
function emptyActivityList(col,search){
  if(col.navigating)return '<div class="empty"><strong>正在查找活动…</strong></div>';
  const filtered=search||filter!=='all'||creditFilter!=='all'||completionFilter!=='all';
  const title=tab==='current'&&col.incomplete?'暂未找到匹配活动':col.page?filtered?'暂无匹配活动':'暂无活动记录':'尚未读取活动';
  const hint=col.incomplete?'活动列表未完全读取，已保留当前结果。':tab==='mine'&&!col.complete?'请点刷新，读取完整报名记录。':
    filtered?'可调整筛选条件或搜索词。':'';
  return `<div class="empty"><strong>${title}</strong>${hint}</div>`;
}
function currentCard(item){
  const status=activityPhase(item);
  return `<article class="activity-card current-card">
    <header class="current-card-header">
      <span class="category">${esc(item.category)}</span>
      <span class="tag ${esc(status)}">${esc(item.status)}</span>
    </header>
    <h3>${esc(item.name)}</h3>
    <div class="activity-meta">
      <span>◷ ${esc(readableTime(item.time))}</span>
      <span>⌖ ${esc(item.place)}</span>
    </div>
    <div class="current-card-footer">
      <p class="award-line">${esc(item.enrollment_label||'名额待核实')}</p>
      <div class="current-card-actions">
        <button class="text-button" data-detail="${esc(item.id)}">详情</button>
        ${enrollmentButton(item)}
      </div>
    </div>
  </article>`;
}
function matchingRows(col){
  let rows=tab==='current'?col.items.filter(x=>!isEnded(x)):col.items.map(x=>({...x,award:receiptStatus(x)}));
  if(filter!=='all')rows=rows.filter(x=>filter==='active'?!isEnded(x):filter==='ended'?isEnded(x):activityPhase(x)===filter);
  if(tab==='mine'&&completionFilter!=='all')rows=rows.filter(x=>!isEnded(x)&&(completionFilter==='done'?!!activityState.done[x.id]:!activityState.done[x.id]));
  if(tab==='mine'&&creditFilter!=='all')rows=rows.filter(x=>x.award.state===creditFilter);
  const search=$('search').value.trim().toLowerCase();if(search&&tab!=='current')rows=rows.filter(x=>`${x.name} ${x.category} ${x.place}`.toLowerCase().includes(search));
  return rows;
}
function renderPagination(col,knownPages){
  const current=col.viewPage||1,last=knownPages,disabled=refreshBusy||col.navigating;
  const button=(page,label,off=false)=>`<button data-page="${page}" ${off||disabled?'disabled':''} ${page===current&&/^\d+$/.test(label)?'class="selected" aria-current="page"':''}>${label}</button>`;
  const pages=new Set([1,last,current-1,current,current+1]);let previous=0,parts=[];
  for(const page of [...pages].filter(n=>n>=1&&n<=last).sort((a,b)=>a-b)){if(previous&&page>previous+1)parts.push('<span aria-hidden="true">…</span>');parts.push(button(page,String(page)));previous=page;}
  $('pagination').innerHTML=col.page&&(knownPages>1||(tab==='current'&&col.more))?button(current-1,'上一页',current<=1)+parts.join('')+button(current+1,'下一页',current>=knownPages&&!(tab==='current'&&col.more)):'';
}
function activityPhase(item){
  const text=String(item.status||'').replace(/\s/g,'');
  const lifecycle=text.replace(/报名(?:已)?(?:截止|结束)/g,'');
  if(/已结束|已完结|已取消|已终止/.test(lifecycle))return 'ended';
  if(/报名(?:中|进行中|开放中|已满)|名额已满|正在报名/.test(text))return 'open';
  if(/进行中/.test(lifecycle))return 'running';
  if(/即将开始|未开始|待开始|未开放/.test(lifecycle))return 'soon';
  const state=String(item.state||'unknown').toLowerCase();
  if(['finished','completed'].includes(state))return 'ended';
  return state==='full'?'open':state;
}
function selectFilter(next){
  if(next==='ended')completionFilter='all';
  filter=next;
  resetViewPage();
  if(tab==='current'&&sessionReady&&!refreshBusy)return goPage(1,false);
}
function restoreViews(c){if(c.mine){collections.mine={...collections.mine,...c.mine,page:c.mine.page||1,busy:false};}if(c.points){points=c.points.accounts;pointsAt=c.points.at;}if(c.credits)creditState=c.credits;render();}
async function refreshAll(){
  if(refreshBusy)return;
  const version=epoch;
  const oldCatalog=collections.current;
  collections.current={...oldCatalog,navigating:null};
  const freshCatalog={items:[],page:0,more:true,viewPage:1,keyword:oldCatalog.keyword||''};
  enrichJob++;
  refreshBusy=true;
  notice();
  $('refresh-status').textContent='正在连接到梦空间…';
  render();

  const errors=[];
  try{
    await api('/api/refresh-login',{});
    if(version!==epoch)return;
    sessionReady=true;
    const sections=[
      ['积分',()=>api('/api/points'),data=>{points=data.accounts;pointsAt=data.at;}],
      ['已报名活动',()=>api('/api/registered'),data=>{collections.mine={...data,viewPage:1};}],
      ['全部活动',()=>loadCurrentPage(freshCatalog),()=>{collections.current=freshCatalog;}]
    ];
    for(const [name,load,update] of sections){
      if(version!==epoch||!sessionReady)break;
      $('refresh-status').textContent='正在更新'+name+'…';
      try{
        const data=await load();
        if(version!==epoch)return;
        update(data);
        render();
      }catch(e){errors.push(name+'：'+e.message);}
    }
    if(version!==epoch)return;
    if(sessionReady){
      $('refresh-status').textContent='正在更新到账明细…';
      await startCredits();
      if(version!==epoch)return;
      if(creditState.status!=='complete')errors.push('到账明细：'+(creditState.message||'读取失败'));
      loadActivityState();
    }
    $('refresh-status').textContent=errors.length?'部分数据未更新':'更新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
    if(errors.length)notice(errors.join('。')+'。未更新的内容保留上次缓存。');
  }catch(e){
    if(version!==epoch)return;
    $('refresh-status').textContent='刷新失败';
    notice(e.message+' 已保留上次缓存。');
  }finally{
    refreshBusy=false;
    render();
    if(version===epoch&&sessionReady){
      if(tab==='current'&&collections.current===freshCatalog)goPage(1,false);
      if(tab==='mine')enrichMine(version);
    }
  }
}
function resetViewPage(){collections[tab==='current'?'current':'mine'].viewPage=1;render();}
$('filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b)selectFilter(b.dataset.filter);};
$('credit-filters').onclick=e=>{const b=e.target.closest('[data-credit-filter]');if(b){creditFilter=b.dataset.creditFilter;resetViewPage();}};
$('search').oninput=()=>{
  if(tab==='current')$('clear-search').hidden=!($('search').value||collections.current.keyword);
  else resetViewPage();
};
$('activity-search-form').addEventListener('submit',e=>{
  e.preventDefault();
  if(tab==='current')searchActivities();
});
$('clear-search').onclick=()=>{
  if(refreshBusy)return;
  $('search').value='';
  return searchActivities();
};
$('completion-filters').onclick=e=>{const b=e.target.closest('[data-completion]');if(b){completionFilter=b.dataset.completion;resetViewPage();}};
$('pagination').onclick=e=>{const b=e.target.closest('[data-page]');if(b&&!b.disabled)goPage(Number(b.dataset.page));};
function goPage(target,scroll=true){
  if(!Number.isInteger(target)||target<1||refreshBusy)return;
  const col=collections[tab==='current'?'current':'mine'];
  if(tab==='mine'){
    const pages=Math.max(1,Math.ceil(matchingRows(col).length/PAGE_SIZE));
    if(target<=pages){col.viewPage=target;render();if(scroll)$('result-count').scrollIntoView();}
    else notice('没有更多匹配记录。');
    return;
  }
  col.targetPage=target;
  col.scrollOnPage=scroll;
  if(col.navigating)return col.navigating;
  const version=epoch;
  const active=()=>version===epoch&&tab==='current'&&collections.current===col&&!refreshBusy;
  col.navigating=Promise.resolve().then(()=>fillCurrentPage(col,active)).finally(()=>{
    col.navigating=null;
    if(version!==epoch||collections.current!==col)return;
    render();
    if(active()&&sessionReady){
      const start=(col.viewPage-1)*PAGE_SIZE;
      enrichMine(version,'current',matchingRows(col).slice(start,start+PAGE_SIZE));
    }
  });
  render();
  return col.navigating;
}
async function fillCurrentPage(col,active){
  const needsRows=()=>matchingRows(col).length<=(col.targetPage-1)*PAGE_SIZE;
  try{
    while(active()&&sessionReady&&col.more&&(!col.page||needsRows())){
      await loadCurrentPage(col);
      if(active())render();
    }
    if(active()&&sessionReady&&filter!=='all'&&needsRows()){
      for(const row of col.items){
        if(!active()||filter==='all'||!needsRows())break;
        if(activityPhase(row)!=='unknown'||row.detail_checked||row.detail_error)continue;
        try{
          const {item}=await getDetail(row.id);
          if(active())mergeDetail({...item,detail_checked:true});
        }catch(e){row.detail_error=true;if(!sessionReady)throw e;}
        if(active())render();
      }
    }
    if(!active())return;
    const pages=Math.max(1,Math.ceil(matchingRows(col).length/PAGE_SIZE));
    if(col.targetPage<=pages){
      col.viewPage=col.targetPage;
      if(col.scrollOnPage)$('result-count').scrollIntoView({behavior:'smooth',block:'start'});
    }else if(!col.incomplete)notice('没有更多匹配记录。');
  }catch(e){if(active())notice(e.message+' 可点击刷新重试。');}
}
async function loadCurrentPage(col){
  const page=col.page+1;
  const query='/api/activities?mine=0&page='+page+'&keyword='+encodeURIComponent(col.keyword||'');
  const data=demo?demoPage('current',page):await api(query);
  const rows=new Map(col.items.map(item=>[item.id,item]));
  for(const item of data.items)rows.set(item.id,item);
  const repeated=page>1&&data.items.length>0&&rows.size===col.items.length;
  col.incomplete=repeated||(page===500&&data.more);
  col.more=!!data.more&&!col.incomplete;
  col.items=[...rows.values()];
  col.page=page;
  col.at=data.at;
}
$('refresh').onclick=refreshAll;

$('activity-list').onclick=activityClick;
$('activity-list').addEventListener('change',async e=>{const b=e.target.closest('[data-done]');if(!b)return;try{activityState=await api('/api/activity-done',{id:b.dataset.done,done:b.checked});render();}catch(err){b.checked=!b.checked;notice(err.message);}});
async function getDetail(id){
  if(demo){const item=[...demoRows('mine'),...demoRows('current')].find(x=>x.id===id);return {item};}
  return api('/api/detail?id='+encodeURIComponent(id));
}
async function enrichMine(version,key='mine',rows=collections[key].items){
  const job=++enrichJob;
  const col=collections[key];const pending=rows.filter(x=>!x.detail_checked&&!x.detail_error && (key==='current'||x.state==='unknown'||x.place==='地点见详情'));
  pending.forEach(x=>{x.detail_loading=true;});
  for(const row of pending){
    if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.navigating)))return;
    try{
      const {item}=await getDetail(row.id);
      if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.navigating)))return;
      const phase=key==='current'&&activityPhase(row)!=='unknown'?{state:row.state,status:row.status}:{};
      mergeDetail({...item,...phase,detail_checked:true,detail_loading:false,detail_error:false});
    }catch(e){
      if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.navigating)))return;
      row.detail_loading=false;row.detail_error=true;
    }
    render();
  }
}
function mergeDetail(item){
  for(const col of Object.values(collections)){const i=col.items.findIndex(x=>x.id===item.id);if(i>=0)col.items[i]={...col.items[i],...item};}
}
async function openDetail(id){
  const version=epoch, ticket=++detailEpoch;$('detail-body').innerHTML='<div class="empty">正在读取活动详情…</div>';$('detail').showModal();
  try{const {item:x}=await getDetail(id);if(version!==epoch||ticket!==detailEpoch)return;mergeDetail(x);render();if(!demo)x.award={...x.award,...receiptStatus(x),note:'实得积分按个人到账记录显示。'};
    $('detail-body').innerHTML=`<h2 class="dialog-title">${esc(x.name)}</h2><span class="tag ${x.state}">${esc(x.status)}</span><dl class="detail-grid"><dt>活动时间</dt><dd>${esc(readableTime(x.time))}</dd><dt>活动地点</dt><dd>${esc(x.place)}</dd><dt>主办单位</dt><dd>${esc(x.organizer||'未返回')}</dd><dt>活动分类</dt><dd>${esc(x.category)}</dd><dt>发分状态</dt><dd><span class="tag ${x.award.state}">${esc(x.award.label)}</span></dd></dl><p class="detail-note">${esc(x.award.note)}</p>${demo?'<p class="quiet">以上为示例内容，非真实账号数据。</p>':''}`;
    const matched=(creditState.result?.receipts||[]).filter(r=>r.activity_id===id);
    if(matched.length)$('detail-body').insertAdjacentHTML('beforeend','<div class="evidence"><strong>个人到账记录</strong><table><tbody>'+matched.map(r=>`<tr><td>${esc(r.received_at)}</td><td>${esc(r.amount??'待核实')} 分</td><td>${esc(r.category)}</td></tr>`).join('')+'</tbody></table></div>');
  }catch(e){if(version===epoch&&ticket===detailEpoch)$('detail-body').innerHTML=`<div class="empty"><strong>读取未成功</strong>${esc(e.message)}</div>`;}
}

function searchActivities(){
  if(tab!=='current'||refreshBusy)return;
  if(!sessionReady){notice('点击“刷新全部”建立查询会话。');return;}
  const keyword=$('search').value.trim();
  if(collections.current.navigating&&keyword===(collections.current.keyword||''))return;
  enrichJob++;
  notice();
  collections.current={items:[],page:0,more:true,at:null,viewPage:1,keyword};
  return goPage(1,false);
}
function enrollmentButton(x){const prior=activityState.tasks.find(t=>t.id===x.id);if(x.action!=='joined'&&prior&&['joined','submitted'].includes(prior.status))return `<button class="secondary" disabled>${prior.status==='joined'?'已报名':'已提交待确认'}</button>`;const task=prior&&prior.enabled?prior:null;if(task)return `<button data-watch-stop="${esc(x.id)}" class="secondary">停止监测</button>`;const labels={signup:'报名',watch:'监控名额',soon:'监控开放报名',unknown:x.detail_error?'重新核实名额':'核实名额',joined:'已报名',closed:'报名已结束',restricted:'报名资格受限'};return `<button data-enroll="${esc(x.id)}" data-action="${esc(x.action||'unknown')}" class="${x.action==='signup'?'primary':'secondary'}" ${['joined','closed','restricted'].includes(x.action)?'disabled':''}>${labels[x.action]||'核实名额'}</button>`;}
function renderWatchList(){
  const tasks=[...activityState.tasks].sort((a,b)=>
    Number(!!b.enabled)-Number(!!a.enabled) || (b.at||0)-(a.at||0));
  const active=tasks.filter(t=>t.enabled).length;
  const history=tasks.length-active;
  $('watch-count').textContent=[active && `监测中 ${active}`,history && `历史 ${history}`].filter(Boolean).join(' · ') || '暂无任务';
  $('stop-watches').hidden=active===0;
  const list=tasks.map(t=>{
    const status=t.enabled?'watching':t.status;
    const labels={watching:'监测中',joined:'已报名',submitted:'待确认',paused:'已暂停'};
    const label=status==='paused' && /手动停止/.test(t.message)?'已停止':labels[status] || '已记录';
    return `<div class="watch-row">
      <strong>${esc(t.name)}</strong><span class="watch-status" data-state="${esc(status||'')}">${label}</span>
      ${t.message?`<small>${esc(t.message)}</small>`:''}
      ${t.enabled?`<button class="text-button" data-stop-watch="${esc(t.id)}">停止</button>`:''}
    </div>`;
  }).join('') || '<p class="watch-empty">在活动卡片上开启监测后，可在这里查看进度。</p>';
  if($('watch-list').innerHTML!==list)$('watch-list').innerHTML=list;
}
let stateRead = 0;
async function loadActivityState(){
  const session = epoch, request = ++stateRead;
  clearTimeout(statePoll);
  if(document.hidden || $('workspace').hidden)return;
  const isCurrent = () => session === epoch && request === stateRead;
  let retry = false;
  try{
    const snapshot = await api('/api/activity-state');
    if(!isCurrent())return;
    const next = {tasks:[],done:{},...snapshot};
    if(JSON.stringify(next) !== JSON.stringify(activityState)){
      activityState = next;
      render();
    }
  }catch(error){
    if(isCurrent())notice(error.message);
    retry = true;
  }
  if(isCurrent() && !document.hidden && !$('workspace').hidden &&
      (retry || activityState.tasks.some(task => task.enabled))){
    statePoll = setTimeout(loadActivityState, 6000);
  }
}
document.addEventListener('visibilitychange', () => {
  if(document.hidden){
    ++stateRead;
    clearTimeout(statePoll);
  }else if(!$('workspace').hidden){
    loadActivityState();
  }
});
async function activityClick(e){const b=e.target.closest('[data-enroll],[data-watch-stop],[data-detail]');if(!b)return;if(b.dataset.detail){openDetail(b.dataset.detail);return;}b.disabled=true;try{const id=b.dataset.enroll||b.dataset.watchStop;if(b.dataset.watchStop){activityState=await api('/api/watch',{id,enabled:false});}else if(b.dataset.action==='unknown'){const d=await getDetail(id);mergeDetail({...d.item,detail_checked:true});}else if(b.dataset.action==='signup'){if(!window.confirm('确认报名这项活动？提交后请以官方报名结果为准。'))return;const d=await api('/api/signup',{id,name:collections.current.items.find(x=>x.id===id)?.name||'活动 '+id});notice(d.message);const detail=await getDetail(id);mergeDetail(detail.item);}else{if(!window.confirm('开启此活动的后台监测？发现可报名名额后会自动尝试报名。'))return;activityState=await api('/api/watch',{id,enabled:true});notice('监测已开启，请保留监测通知，并在手机系统中允许后台运行。');}}catch(err){notice(err.message);}finally{b.disabled=false;loadActivityState();render();}}
$('background-settings').onclick=()=>AndroidQuery.backgroundSettings();
$('stop-watches').onclick=async()=>{try{activityState=await api('/api/watch/stop-all',{});render();}catch(e){notice(e.message);}};
$('watch-list').onclick=async e=>{const b=e.target.closest('[data-stop-watch]');if(b)try{activityState=await api('/api/watch',{id:b.dataset.stopWatch,enabled:false});render();}catch(e){notice(e.message);}};
$('close-detail').onclick=()=>{detailEpoch++;$('detail').close();};
$('detail').addEventListener('cancel',()=>detailEpoch++);
$('detail').onclick=e=>{if(e.target===$('detail')){const r=$('detail').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){detailEpoch++;$('detail').close();}}};
function receiptStatus(item){
  if(demo)return item.award;
  const result=creditState.result;
  if(!result)return {state:'unknown',label:'到账明细尚未读取'};
  const rows=result.receipts.filter(r=>r.activity_id===item.id);
  if(!rows.length)return {state:result.complete?'pending':'unknown',label:result.complete?'暂未查到到账记录':'明细尚未读完'};
  if(rows.some(r=>r.kind==='unknown'))return {state:'unknown',label:'存在待核实记录'};
  const total=rows.reduce((sum,r)=>sum+Number(r.amount||0),0);
  return {state:total>0?'issued':'unknown',label:total>0?`已到账 ${total.toFixed(2)} 分`:`净到账 ${total.toFixed(2)} 分（含调整）`};
}
async function startCredits(){
  if(creditState.status==='running')return;
  const version=epoch;
  if(demo){creditState={status:'complete',message:'示例数据 · 非真实到账记录',result:{categories:[{name:'理想信念与道德修养',value:'6.00'},{name:'学术科技与创新创业',value:'4.00'}],receipts:[],at:Date.now()/1000,complete:true}};render();return;}
  creditState={...creditState,status:'running',message:'正在读取个人到账明细…'};render();
  try{
    await api('/api/credits/refresh',{});
    while(version===epoch){
      const data=await api('/api/credits');
      if(version!==epoch)return;
      creditState={...data,result:data.result||creditState.result};
      render();
      if(data.status!=='running')return;
      await new Promise(resolve=>setTimeout(resolve,1200));
    }
  }catch(e){if(version===epoch){creditState={...creditState,status:'error',message:e.message};render();}}
}
function demoRows(key){
  const data=key==='current'?[
    ['1001','把秋天写进诗里 · 校园诗歌分享会','文化艺术','open','报名中','2026-11-18 14:00','图书馆 · 阅读空间','1.0','unknown'],
    ['1002','让旧物遇见新主人 · 校园循环市集','志愿公益','open','报名中','2026-11-19 10:00','学生活动中心广场','2.0','unknown'],
    ['1003','走近人工智能 · 从想法到作品','学术科技','soon','即将开始','2026-11-20 19:00','教学楼 A203','1.5','unknown'],
    ['1004','一起动起来 · 冬季校园跑','体育运动','running','进行中','2026-11-14 16:30','田径运动场','1.0','unknown']
  ]:[
    ['1001','把秋天写进诗里 · 校园诗歌分享会','文化艺术','open','报名中','2026-11-18 14:00','图书馆 · 阅读空间','1.0','unknown'],
    ['2001','社区陪伴计划 · 周末志愿行动','志愿公益','ended','已结束','2026-11-08 09:00','社区服务中心','2.0','issued'],
    ['2002','探索城市记忆 · 博物馆研学','社会实践','ended','已结束','2026-11-10 14:00','城市博物馆','1.5','pending'],
    ['2003','读一本好书 · 青年阅读沙龙','文化艺术','ended','已结束','2026-11-06 19:00','图书馆 · 分享室','1.0','unknown']
  ];
  return data.map(([id,name,category,state,status,time,place,score,award])=>({id,name,category,state,status,time,place,score,organizer:'示例大学学生发展中心',award:{state:award,label:{unknown:'待确认',issued:'接口显示已发分',pending:'接口显示未发分'}[award],evidence:[{field:'score',value:score},...(award!=='unknown'?[{field:'scoreStatusText（示例字段）',value:award==='issued'?'已发放':'未发放'}]:[])],note:award==='unknown'?'接口没有提供可确认的发分文字；活动分值不代表个人已到账。':'示例文字仅用于展示。真实使用时，以接口实际返回与官方个人积分明细为准。'}}));
}
function demoPage(key,page){return {items:page===1?demoRows(key):[],more:false,at:Date.now()/1000};}
reset();
api('/api/session').then(d=>{csrf=d.csrf;sessionReady=d.logged_in;const c=d.cache||{};if(!c.paused&&(c.profile||d.logged_in)){enter(c.profile||d.profile);restoreViews(c);}else loadSavedCredentials(false);}).catch(e=>loginError(e.message));
