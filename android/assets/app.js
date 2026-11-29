'use strict';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let csrf = '', demo = false, tab = 'mine', filter = 'all', modeFilter = 'all', dateFilter = 'all', customDate = '', periodFilter = 'all', creditFilter='all', epoch = 0, detailEpoch = 0, checking = false, checkJob = 0;
let collections, points, pointsAt;
let enrichJob=0,completionFilter='all',activityState={tasks:[],done:{}},statePoll=0;
const PAGE_SIZE=10, MAX_AUTO_SCAN_PAGES=15, MAX_FILTER_DETAIL_CHECKS=20;
const TAB_ORDER=['current','mine','points'];
let swipeEnterOffset=null,pageAnimTimer=0,navIndicatorReady=false;
let sessionReady=false,refreshBusy=false;
let creditState={status:'idle'};
const tabInfo = {
  current:['CAMPUS DISCOVERY','全部活动','搜索本校活动，按形式、日期与时段筛选，报名或监测名额。'],
  mine:['MY PARTICIPATION','已报名活动','从报名到结束，留住每一次参与。'],
  points:['MY ACCOUNTS','我的积分','直接读取官方账户，查看最新余额。']
};
function reset() {
  epoch++; detailEpoch++; checkJob++; enrichJob++; checking=false;creditState={status:'idle'};
  modeFilter='all'; dateFilter='all'; customDate=''; periodFilter='all'; navIndicatorReady=false;
  if($('date-pick'))$('date-pick').value='';
  collections = {current:{items:[],page:0,more:true,busy:false,at:null,keyword:'',loadingAll:null,complete:false},mine:{items:[],page:0,more:true,busy:false,at:null}};
  points=null; pointsAt=null; activityState={tasks:[],done:{}};clearTimeout(statePoll);
  $('search').value=''; $('notice').hidden=true;
  $('refresh-status').textContent='同步积分与活动';
  if($('detail').open) $('detail').close();
  if($('filter-panel')) $('filter-panel').open=false;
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
function switchTab(next,swipeDir=''){
  const prevTab=tab;
  tab=next;
  completionFilter=filter=creditFilter='all';
  $('main-view').dataset.view=tab;
  const fromIdx=TAB_ORDER.indexOf(prevTab),toIdx=TAB_ORDER.indexOf(next);
  const dir=swipeDir||(fromIdx>=0&&toIdx>=0&&fromIdx!==toIdx&&!$('workspace').hidden?(toIdx>fromIdx?'left':'right'):'');
  $('heading-copy').hidden=tab==='points';
  $('search').value=tab==='current'?(collections.current.keyword||''):'';
  notice();
  if(collections[tab])collections[tab].viewPage=1;
  document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');});
  const focused=document.activeElement;
  if(focused&&focused.blur&&focused.dataset&&focused.dataset.tab&&focused.dataset.tab!==tab)focused.blur();
  const info=tabInfo[tab];$('section-kicker').textContent=info[0];$('page-title').textContent=info[1];$('page-description').textContent=info[2];
  $('points-section').hidden=tab!=='points';$('activity-section').hidden=tab==='points';$('award-note').hidden=tab!=='mine';
  $('mode-filters').hidden=tab!=='current';$('time-filters').hidden=tab!=='current';
  if($('filter-panel'))$('filter-panel').open=false;
  $('credit-filters').hidden=tab!=='mine';$('completion-filters').hidden=tab!=='mine';$('monitor-panel').hidden=tab!=='current';$('activity-search').hidden=tab!=='current';$('search').placeholder=tab==='current'?'搜索活动名称、地点或分类':'搜索已报名活动';
  $('search').setAttribute('aria-label',$('search').placeholder);
  render();
  const immediate=!navIndicatorReady;
  moveNavIndicator(0,immediate);
  if(immediate&&typeof requestAnimationFrame==='function')requestAnimationFrame(()=>moveNavIndicator(0,true));
  navIndicatorReady=true;
  if(dir&&prevTab!==next)playPageEnter(dir,swipeDir?swipeEnterOffset:null);
  swipeEnterOffset=null;
  if(tab==='current'&&!refreshBusy){
    if(sessionReady){
      if(collections.current.more&&!collections.current.tailEnded)syncAllCurrent(collections.current,epoch);
      else enrichVisibleCurrent(epoch);
    }else if(!collections.current.page)notice('点击“刷新全部”建立查询会话。');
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
  $('credit-message').textContent=creditState.status==='complete'?'到账明细已同步 · 暂未查到记录不等于未发分。':(creditState.message||'尚未读取个人到账明细')+'。暂未查到记录不等于未发分。';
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
  $('mode-filters').innerHTML=[['all','全部形式'],['online','线上'],['offline','线下']].map(([id,name])=>`<button data-mode-filter="${id}" class="${modeFilter===id?'selected':''}" aria-pressed="${modeFilter===id}">${name}</button>`).join('');
  renderTimeFilters();
  $('completion-filters').hidden=tab!=='mine'||filter==='ended';
  $('completion-filters').innerHTML=[['all','全部进度'],['todo','未完成'],['done','已完成']].map(([id,name])=>`<button data-completion="${id}" class="${completionFilter===id?'selected':''}">${name}</button>`).join('');
  $('credit-filters').innerHTML=[['all','全部发分状态'],['issued','已发分'],['pending','暂未查到记录']].map(([id,name])=>`<button data-credit-filter="${id}" class="${creditFilter===id?'selected':''}" aria-pressed="${creditFilter===id}">${name}</button>`).join('');
  updateFilterSummary();
  const matches=matchingRows(col),knownPages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE));
  col.viewPage=Math.min(col.viewPage||1,knownPages);
  const rows=matches.slice((col.viewPage-1)*PAGE_SIZE,col.viewPage*PAGE_SIZE);
  const search=tab==='current'?(col.keyword||''):$('search').value.trim();
  $('clear-search').hidden=tab!=='current'||!($('search').value||search);
  $('result-count').textContent=`第 ${col.viewPage} 页 · 显示 ${rows.length} 项 · 已读取 ${col.items.length} 条记录`;
  $('updated').textContent=col.loadingAll?'正在加载全部活动 · 已读 '+col.page+' 页':col.at?'更新于 '+timeText(col.at):'尚未同步';
  $('activity-list').innerHTML=rows.length
    ? rows.map(tab==='current'?currentCard:registeredCard).join('')
    : emptyActivityList(col,search);
  renderPagination(col,knownPages,matches);
  $('pagination-note').textContent=!col.page?'':key==='mine'&&!col.complete?'上次只缓存了部分活动，请点刷新读取完整记录。':col.incomplete?'分页重复，保留已读取记录。':key==='current'&&col.loadingAll?`正在加载全部活动（当前已匹配 ${matches.length} 项）…`:matches.length?('共 '+matches.length+' 项 · '+knownPages+' 页'):'共 0 项';
}
function registeredCard(item){
  const done=activityState.done[item.id];
  const completion=isEnded(item)?'':`<label class="completion-check">
    <input type="checkbox" data-done="${esc(item.id)}" ${done?'checked':''}>我已完成（个人标记）
  </label>`;
  const signupText=signupTimeText(item);
  return `<article class="activity-card">
    <div class="activity-icon" aria-hidden="true">▧</div>
    <div>
      <span class="category">${esc(item.category)}</span>
      <h3>${esc(item.name)}</h3>
      <div class="activity-meta">
        ${signupText?`<span class="time-meta"><b class="time-label">报名</b> ${esc(signupText)}</span>`:''}
        <span class="time-meta"><b class="time-label">活动</b> ${esc(activityTimeText(item))}</span>
        <span>⌖ ${esc(item.place)}</span>
      </div>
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
  if(col.loadingAll)return '<div class="empty"><strong>正在加载全部活动…</strong>已读取 '+col.page+' 页，请稍候。</div>';
  const filtered=search||filter!=='all'||(tab==='current'&&(modeFilter!=='all'||dateFilter!=='all'||periodFilter!=='all'))||creditFilter!=='all'||completionFilter!=='all';
  const title=tab==='current'&&col.incomplete?'暂未找到匹配活动':col.page?filtered?'暂无匹配活动':'暂无活动记录':'尚未读取活动';
  const timeFiltering=tab==='current'&&(dateFilter!=='all'||periodFilter!=='all');
  const noTimeMeta=timeFiltering&&col.items.length>0&&!col.items.some(x=>activityStartAt(x)>0);
  const hint=col.incomplete?'活动列表未完全读取，已保留当前结果。':tab==='mine'&&!col.complete?'请点刷新，读取完整报名记录。':
    noTimeMeta?'已读取的活动暂未返回活动时间，可切换为“全部日期 / 全部时段”查看。':
    timeFiltering?`${timeFilterSummary()}暂无未结束的活动，可换个日期或时段。`:
    filtered?'可调整筛选条件或搜索词。':'';
  const actions=[];
  if(tab==='current'&&filtered)actions.push('<button class="secondary" data-reset-filters="1">重置筛选</button>');
  return `<div class="empty"><strong>${title}</strong>${hint}${actions.length?`<div class="empty-actions">${actions.join('')}</div>`:''}</div>`;
}
function currentCard(item){
  const status=activityPhase(item);
  const mode=activityMode(item), modeLabel=activityModeLabel(item);
  const period=activityPeriod(item);
  const signupText=signupTimeText(item);
  return `<article class="activity-card current-card">
    <header class="current-card-header">
      <span class="category">${esc(item.category)}</span>
      <div class="current-card-tags">
        ${modeLabel?`<span class="tag mode-${esc(mode)}">${esc(modeLabel)}</span>`:''}
        <span class="tag ${esc(status)}">${esc(item.status)}</span>
      </div>
    </header>
    <h3>${esc(item.name)}</h3>
    <div class="activity-meta">
      <span class="time-meta"><b class="time-label">报名</b> ${esc(signupText||(item.detail_checked?'见详情':'读取中…'))}</span>
      <span class="time-meta"><b class="time-label">活动</b> ${period?`<b class="period-chip period-${period}">${PERIOD_LABEL[period]}</b>`:''}${esc(activityTimeText(item))}</span>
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
const ONLINE_RE=/线上|网络|在线|云端|online|腾讯会议|钉钉|直播|qq群|微信群|网课|问卷星|学习通|雨课堂|易班|bilibili|b站|zoom|飞书|视频号|公众号|小红书|抖音|微博|网页|小程序|app内/i;
const OFFLINE_RE=/线下|现场|实地|offline/i;
const ONLINE_TITLE_RE=/线上|云端|网课|腾讯会议|直播/i;
function activityMode(item){
  if(item.mode==='online'||item.mode==='offline')return item.mode;
  const place=String(item.place||'').trim();
  if(place&&!['地点见详情','待定','无','—','-'].includes(place)){
    if(ONLINE_RE.test(place))return 'online';
    if(OFFLINE_RE.test(place))return 'offline';
    return 'offline';
  }
  const name=String(item.name||'').trim();
  if(name){
    if(ONLINE_TITLE_RE.test(name))return 'online';
    if(name.includes('线下'))return 'offline';
  }
  return 'unknown';
}
function activityModeLabel(item){
  const m=activityMode(item);
  return m==='online'?'线上':m==='offline'?'线下':'';
}
function parseTimestampMs(raw){
  if(typeof raw==='number'&&Number.isFinite(raw)&&raw>0)return raw>1e11?raw:raw*1000;
  const s=String(raw??'').trim();
  if(!s||s==='0')return 0;
  if(/^\d{13}$/.test(s))return Number(s);
  if(/^\d{10}$/.test(s))return Number(s)*1000;
  const m=s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:\s*T?\s*(\d{1,2})[:：](\d{1,2})(?:[:：](\d{1,2}))?)?/);
  if(m)return new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]||0),Number(m[5]||0),Number(m[6]||0)).getTime();
  const parsed=Date.parse(s);
  return Number.isFinite(parsed)&&parsed>0?parsed:0;
}
const DAY_MS=86400000;
const WEEKDAY=['周日','周一','周二','周三','周四','周五','周六'];
const PERIOD_LABEL={morning:'上午',afternoon:'下午',evening:'晚上'};
const pad2=n=>String(n).padStart(2,'0');
function dayStart(ms){const d=new Date(ms);return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();}
function addDays(ms,n){const d=new Date(ms);return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n).getTime();}
function dateKey(ms){const d=new Date(ms);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;}
function parseDateKey(key){const m=String(key||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?new Date(Number(m[1]),Number(m[2])-1,Number(m[3])).getTime():0;}
function activityStartAt(item){
  const direct=parseTimestampMs(item.start_at);
  return direct||parseTimestampMs(item.time);
}
function activityEndAt(item){
  const start=activityStartAt(item),end=parseTimestampMs(item.end_at);
  return end&&end>=start?end:start;
}
function hasClockTime(ms){const d=new Date(ms);return d.getHours()!==0||d.getMinutes()!==0;}
function activityPeriod(item){
  const start=activityStartAt(item);
  if(!start||!hasClockTime(start))return '';
  const h=new Date(start).getHours();
  return h<12?'morning':h<18?'afternoon':'evening';
}
function shortDate(ms,now=Date.now()){
  const d=new Date(ms),today=dayStart(now),day=dayStart(ms);
  const rel=day===today?'今天':day===addDays(today,1)?'明天':day===addDays(today,2)?'后天':'';
  const base=`${d.getFullYear()===new Date(now).getFullYear()?'':d.getFullYear()+'-'}${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
  return rel?`${rel} ${base}`:`${base} ${WEEKDAY[d.getDay()]}`;
}
function clock(ms){const d=new Date(ms);return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;}
function activityTimeText(item){
  const start=activityStartAt(item);
  if(!start)return readableTime(item.time);
  const end=activityEndAt(item);
  let text=shortDate(start);
  if(hasClockTime(start))text+=' '+clock(start);
  if(end>start){
    if(dayStart(end)===dayStart(start)){if(hasClockTime(end))text+='–'+clock(end);}
    else text+=' 至 '+shortDate(end).replace(/^(今天|明天|后天) /,'')+(hasClockTime(end)?' '+clock(end):'');
  }
  return text;
}
function signupTimeText(item){
  const start=parseTimestampMs(item.signup_start_at),end=parseTimestampMs(item.signup_end_at);
  if(start){
    let text=shortDate(start);
    if(hasClockTime(start))text+=' '+clock(start);
    if(end>start){
      if(dayStart(end)===dayStart(start)){if(hasClockTime(end))text+='–'+clock(end);}
      else text+=' 至 '+shortDate(end).replace(/^(今天|明天|后天) /,'')+(hasClockTime(end)?' '+clock(end):'');
    }
    return text;
  }
  return String(item.signup_time||'').trim();
}
function dateFilterRange(now=Date.now()){
  const today=dayStart(now);
  if(dateFilter==='today')return [today,addDays(today,1)];
  if(dateFilter==='tomorrow')return [addDays(today,1),addDays(today,2)];
  if(dateFilter==='week')return [today,addDays(today,7)];
  if(dateFilter==='custom'){const d=parseDateKey(customDate);return d?[d,addDays(d,1)]:null;}
  return null;
}
function matchesActivityTime(item,now=Date.now()){
  if(dateFilter==='all'&&periodFilter==='all')return true;
  const start=activityStartAt(item);
  if(!start)return false;
  const range=dateFilterRange(now);
  if(range){
    const end=activityEndAt(item);
    if(!(start<range[1]&&end>=range[0]))return false;
  }
  if(periodFilter!=='all'&&activityPeriod(item)!==periodFilter)return false;
  return true;
}
function timeFilterSummary(){
  const range=dateFilterRange();
  const day=dateFilter==='today'?'今天':dateFilter==='tomorrow'?'明天':dateFilter==='week'?'未来 7 天':range?shortDate(range[0]):'';
  const period=periodFilter!=='all'?PERIOD_LABEL[periodFilter]:'';
  return (day+(period?(day?' ':'')+period:''))||'';
}
function renderTimeFilters(){
  if(!$('date-filters'))return;
  $('date-filters').innerHTML=[['all','全部日期'],['today','今天'],['tomorrow','明天'],['week','未来7天']].map(([id,name])=>`<button data-date-filter="${id}" class="${dateFilter===id?'selected':''}" aria-pressed="${dateFilter===id}">${name}</button>`).join('');
  $('period-filters').innerHTML=[['all','全部时段'],['morning','上午'],['afternoon','下午'],['evening','晚上']].map(([id,name])=>`<button data-period-filter="${id}" class="${periodFilter===id?'selected':''}" aria-pressed="${periodFilter===id}" title="${{all:'不限时段',morning:'12:00 前开始',afternoon:'12:00–18:00 开始',evening:'18:00 后开始'}[id]}">${name}</button>`).join('');
  const label=$('date-pick-label');
  const custom=dateFilter==='custom'&&parseDateKey(customDate);
  if(label){
    label.className='date-pick'+(custom?' selected':'');
    const span=label.querySelector?label.querySelector('span'):null;
    if(span)span.textContent=custom?shortDate(custom).replace(/^(今天|明天|后天) /,''):'选日期';
  }
  if($('date-pick').value!==(custom?customDate:''))$('date-pick').value=custom?customDate:'';
}
function matchingRows(col){
  let rows=tab==='current'?col.items.filter(x=>!isEnded(x)):col.items.map(x=>({...x,award:receiptStatus(x)}));
  if(filter!=='all')rows=rows.filter(x=>filter==='active'?!isEnded(x):filter==='ended'?isEnded(x):activityPhase(x)===filter);
  if(tab==='current'&&modeFilter!=='all')rows=rows.filter(x=>activityMode(x)===modeFilter);
  if(tab==='current'&&(dateFilter!=='all'||periodFilter!=='all'))rows=rows.filter(x=>matchesActivityTime(x));
  if(tab==='mine'&&completionFilter!=='all')rows=rows.filter(x=>!isEnded(x)&&(completionFilter==='done'?!!activityState.done[x.id]:!activityState.done[x.id]));
  if(tab==='mine'&&creditFilter!=='all')rows=rows.filter(x=>x.award.state===creditFilter);
  const search=(tab==='current'?(col.keyword||''):$('search').value).trim().toLowerCase();
  if(search)rows=rows.filter(x=>`${x.name||''} ${x.category||''} ${x.place||''} ${x.organizer||''} ${activityModeLabel(x)}`.toLowerCase().includes(search));
  return rows;
}
function renderPagination(col,knownPages){
  const current=col.viewPage||1,last=knownPages,disabled=refreshBusy;
  const button=(page,label,off=false)=>`<button data-page="${page}" ${off||disabled?'disabled':''} ${page===current&&/^\d+$/.test(label)?'class="selected" aria-current="page"':''}>${label}</button>`;
  const pages=new Set([1,last,current-1,current,current+1]);let previous=0,parts=[];
  for(const page of [...pages].filter(n=>n>=1&&n<=last).sort((a,b)=>a-b)){if(previous&&page>previous+1)parts.push('<span aria-hidden="true">…</span>');parts.push(button(page,String(page)));previous=page;}
  $('pagination').innerHTML=col.page&&knownPages>1?button(current-1,'上一页',current<=1)+parts.join('')+button(current+1,'下一页',current>=knownPages):'';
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
  return refilterCurrent();
}
function selectModeFilter(next){
  modeFilter=next;
  return refilterCurrent();
}
function refilterCurrent(){
  resetViewPage();
  if(tab==='current'&&sessionReady&&!refreshBusy){
    if(collections.current.more&&!collections.current.tailEnded)return syncAllCurrent(collections.current,epoch);
    enrichVisibleCurrent(epoch);
  }
}
function selectDateFilter(next){
  dateFilter=next;
  if(next!=='custom')customDate='';
  return refilterCurrent();
}
function selectCustomDate(value){
  if(parseDateKey(value)){dateFilter='custom';customDate=value;}
  else{dateFilter='all';customDate='';}
  return refilterCurrent();
}
function selectPeriodFilter(next){
  periodFilter=next;
  return refilterCurrent();
}
function updateFilterSummary(){
  const parts=[];
  if(tab==='current'){
    const stateLabels={open:'报名中',soon:'即将开始',running:'进行中'};
    const modeLabels={online:'线上',offline:'线下'};
    if(filter!=='all'&&stateLabels[filter])parts.push(stateLabels[filter]);
    if(modeFilter!=='all'&&modeLabels[modeFilter])parts.push(modeLabels[modeFilter]);
    const timeText=timeFilterSummary();
    if(timeText)parts.push(timeText);
  }else if(tab==='mine'){
    const stateLabels={active:'未结束',ended:'已结束'};
    const compLabels={todo:'未完成',done:'已完成'};
    const credLabels={issued:'已发分',pending:'暂未查到记录'};
    if(filter!=='all'&&stateLabels[filter])parts.push(stateLabels[filter]);
    if(filter!=='ended'&&completionFilter!=='all'&&compLabels[completionFilter])parts.push(compLabels[completionFilter]);
    if(creditFilter!=='all'&&credLabels[creditFilter])parts.push(credLabels[creditFilter]);
  }
  const hasActive=parts.length>0;
  if($('filter-summary'))$('filter-summary').textContent=hasActive?parts.join(' · '):'全部';
  if($('filter-panel')&&$('filter-panel').classList)$('filter-panel').classList.toggle('has-active',hasActive);
  if($('filter-footer'))$('filter-footer').hidden=!hasActive;
}
function resetAllTabFilters(){
  if(tab==='current')return resetCurrentFilters();
  filter=completionFilter=creditFilter='all';
  resetViewPage();
}
function resetCurrentFilters(){
  filter=modeFilter=dateFilter=periodFilter='all';
  customDate='';
  $('search').value='';
  collections.current.keyword='';
  notice();
  resetViewPage();
  if(tab==='current'&&sessionReady&&!refreshBusy&&collections.current.more&&!collections.current.tailEnded)return syncAllCurrent(collections.current,epoch);
}
function restoreViews(c){if(c.mine){collections.mine={...collections.mine,...c.mine,page:c.mine.page||1,busy:false};}if(c.points){points=c.points.accounts;pointsAt=c.points.at;}if(c.credits)creditState=c.credits;render();}
async function refreshAll(){
  if(refreshBusy)return;
  const version=epoch;
  const oldCatalog=collections.current;
  collections.current={...oldCatalog,loadingAll:null};
  const freshCatalog={items:[],page:0,more:true,viewPage:1,keyword:oldCatalog.keyword||'',loadingAll:null,complete:false};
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
      if(collections.current===freshCatalog&&freshCatalog.more&&!freshCatalog.tailEnded)syncAllCurrent(freshCatalog,version);
      else if(tab==='current'&&collections.current===freshCatalog)enrichVisibleCurrent(version);
      if(tab==='mine')enrichMine(version);
    }
  }
}
function resetViewPage(){collections[tab==='current'?'current':'mine'].viewPage=1;render();}
$('filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b)selectFilter(b.dataset.filter);};
$('mode-filters').onclick=e=>{const b=e.target.closest('[data-mode-filter]');if(b)selectModeFilter(b.dataset.modeFilter);};
$('date-filters').onclick=e=>{const b=e.target.closest('[data-date-filter]');if(b)selectDateFilter(b.dataset.dateFilter);};
$('period-filters').onclick=e=>{const b=e.target.closest('[data-period-filter]');if(b)selectPeriodFilter(b.dataset.periodFilter);};
$('date-pick').onchange=()=>selectCustomDate($('date-pick').value);
$('credit-filters').onclick=e=>{const b=e.target.closest('[data-credit-filter]');if(b){creditFilter=b.dataset.creditFilter;resetViewPage();}};
$('search').oninput=()=>{
  if(tab==='current'){
    collections.current.keyword=$('search').value.trim();
    $('clear-search').hidden=!($('search').value||collections.current.keyword);
    resetViewPage();
  }else resetViewPage();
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
$('reset-filters-btn').onclick=resetAllTabFilters;
$('pagination').onclick=e=>{const b=e.target.closest('[data-page]');if(b&&!b.disabled)goPage(Number(b.dataset.page));};
function enrichVisibleCurrent(version){
  const col=collections.current;
  if(version!==epoch||tab!=='current'||!sessionReady||refreshBusy||col.loadingAll)return;
  const start=((col.viewPage||1)-1)*PAGE_SIZE;
  enrichMine(version,'current',matchingRows(col).slice(start,start+PAGE_SIZE));
}
function syncAllCurrent(col,version=epoch){
  if(!col||!sessionReady||refreshBusy||!col.more||col.tailEnded)return Promise.resolve();
  if(col.loadingAll)return col.loadingAll;
  const active=()=>version===epoch&&sessionReady&&collections.current===col&&!refreshBusy;
  col.loadingAll=Promise.resolve().then(async()=>{
    try{
      while(active()&&col.more&&!col.tailEnded){
        await loadCurrentPage(col);
        if(active())render();
      }
      if(active()&&(!col.more||col.tailEnded))col.complete=true;
    }catch(e){
      if(active())notice(e.message+' 可点击刷新重试。');
    }
  }).finally(()=>{
    col.loadingAll=null;
    if(version!==epoch||collections.current!==col)return;
    render();
    if(tab==='current'&&sessionReady&&!refreshBusy)enrichVisibleCurrent(version);
  });
  render();
  return col.loadingAll;
}
function goPage(target,scroll=true){
  if(!Number.isInteger(target)||target<1||refreshBusy)return;
  const col=collections[tab==='current'?'current':'mine'];
  const pages=Math.max(1,Math.ceil(matchingRows(col).length/PAGE_SIZE));
  if(target<=pages){
    col.viewPage=target;
    render();
    if(scroll)$('result-count').scrollIntoView({behavior:'smooth',block:'start'});
    if(tab==='current'&&sessionReady&&!col.loadingAll)enrichVisibleCurrent(epoch);
  }else notice('没有更多匹配记录。');
}
async function loadCurrentPage(col){
  const page=col.page+1;
  const query='/api/activities?mine=0&page='+page;
  const data=demo?demoPage('current',page):await api(query);
  const rows=new Map(col.items.map(item=>[item.id,item]));
  let addedActive=0;
  for(const item of data.items){
    const prev=rows.get(item.id);
    if(!prev&&!isEnded(item))addedActive++;
    rows.set(item.id,prev?mergeItemFields(prev,item):item);
  }
  const repeated=page>1&&data.items.length>0&&rows.size===col.items.length;
  col.incomplete=repeated||(page===500&&data.more);
  if(addedActive>0)col.emptyActiveStreak=0;
  else if(data.items.length>0)col.emptyActiveStreak=(col.emptyActiveStreak||0)+1;
  if(col.emptyActiveStreak>=3&&!col.incomplete)col.tailEnded=true;
  col.more=!!data.more&&!col.incomplete&&!col.tailEnded;
  col.items=[...rows.values()];
  col.page=page;
  col.at=data.at;
  return addedActive;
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
    if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.loadingAll)))return;
    try{
      const {item}=await getDetail(row.id);
      if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.loadingAll)))return;
      const phase=key==='current'&&activityPhase(row)!=='unknown'?{state:row.state,status:row.status}:{};
      mergeDetail({...item,...phase,detail_checked:true,detail_loading:false,detail_error:false});
    }catch(e){
      if(version!==epoch||job!==enrichJob||collections[key]!==col||refreshBusy||(key==='current'&&(tab!=='current'||col.loadingAll)))return;
      row.detail_loading=false;row.detail_error=true;
    }
    render();
  }
}
function mergeItemFields(prev,item){
  const merged={...prev,...item};
  if((!item.mode||item.mode==='unknown')&&(prev.mode==='online'||prev.mode==='offline')){
    merged.mode=prev.mode;
    merged.mode_label=prev.mode_label||(prev.mode==='online'?'线上':'线下');
  }
  if(!parseTimestampMs(item.start_at)&&parseTimestampMs(prev.start_at)){
    merged.start_at=prev.start_at;
    if(!parseTimestampMs(item.end_at))merged.end_at=prev.end_at;
  }
  if(!parseTimestampMs(item.signup_start_at)&&parseTimestampMs(prev.signup_start_at)){
    merged.signup_start_at=prev.signup_start_at;
    if(!parseTimestampMs(item.signup_end_at))merged.signup_end_at=prev.signup_end_at;
  }
  if(!item.signup_time&&prev.signup_time)merged.signup_time=prev.signup_time;
  if(!item.time&&prev.time)merged.time=prev.time;
  if((!item.place||item.place==='地点见详情')&&prev.place&&prev.place!=='地点见详情'){
    merged.place=prev.place;
  }
  return merged;
}
function mergeDetail(item){
  for(const col of Object.values(collections)){const i=col.items.findIndex(x=>x.id===item.id);if(i>=0)col.items[i]=mergeItemFields(col.items[i],item);}
}
async function openDetail(id){
  const version=epoch, ticket=++detailEpoch;$('detail-body').innerHTML='<div class="empty">正在读取活动详情…</div>';$('detail').showModal();
  try{const {item:x}=await getDetail(id);if(version!==epoch||ticket!==detailEpoch)return;mergeDetail(x);render();if(!demo)x.award={...x.award,...receiptStatus(x),note:'实得积分按个人到账记录显示。'};
    const saved=collections.current.items.find(i=>i.id===id)||collections.mine.items.find(i=>i.id===id)||x;
    const modeLabel=activityModeLabel(saved)||'待确认';
    const period=activityPeriod(saved);
    const timeLine=activityTimeText(saved)+(period?` · ${PERIOD_LABEL[period]}`:'');
    const signupLine=signupTimeText(saved)||'未返回';
    $('detail-body').innerHTML=`<h2 class="dialog-title">${esc(x.name)}</h2><span class="tag ${esc(x.state)}">${esc(x.status)}</span><dl class="detail-grid"><dt>活动形式</dt><dd>${esc(modeLabel)}</dd><dt>报名时间</dt><dd>${esc(signupLine)}</dd><dt>活动时间</dt><dd>${esc(timeLine)}</dd><dt>活动地点</dt><dd>${esc(x.place)}</dd><dt>主办单位</dt><dd>${esc(x.organizer||'未返回')}</dd><dt>活动分类</dt><dd>${esc(x.category)}</dd><dt>发分状态</dt><dd><span class="tag ${esc(x.award.state)}">${esc(x.award.label)}</span></dd></dl><p class="detail-note">${esc(x.award.note)}</p>${demo?'<p class="quiet">以上为示例内容，非真实账号数据。</p>':''}`;
    const matched=(creditState.result?.receipts||[]).filter(r=>r.activity_id===id);
    if(matched.length)$('detail-body').insertAdjacentHTML('beforeend','<div class="evidence"><strong>个人到账记录</strong><table><tbody>'+matched.map(r=>`<tr><td>${esc(r.received_at)}</td><td>${esc(r.amount??'待核实')} 分</td><td>${esc(r.category)}</td></tr>`).join('')+'</tbody></table></div>');
  }catch(e){if(version===epoch&&ticket===detailEpoch)$('detail-body').innerHTML=`<div class="empty"><strong>读取未成功</strong>${esc(e.message)}</div>`;}
}

function searchActivities(){
  if(tab!=='current'||refreshBusy)return;
  const keyword=$('search').value.trim();
  collections.current.keyword=keyword;
  collections.current.viewPage=1;
  notice();
  render();
  if(!sessionReady){
    if(!collections.current.items.length)notice('点击“刷新全部”建立查询会话。');
    return;
  }
  enrichJob++;
  if(collections.current.more&&!collections.current.tailEnded)return syncAllCurrent(collections.current,epoch);
  enrichVisibleCurrent(epoch);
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
async function activityClick(e){const b=e.target.closest('[data-enroll],[data-watch-stop],[data-detail],[data-reset-filters]');if(!b)return;if(b.dataset.resetFilters){resetCurrentFilters();return;}if(b.dataset.detail){openDetail(b.dataset.detail);return;}b.disabled=true;try{const id=b.dataset.enroll||b.dataset.watchStop;if(b.dataset.watchStop){activityState=await api('/api/watch',{id,enabled:false});}else if(b.dataset.action==='unknown'){const d=await getDetail(id);mergeDetail({...d.item,detail_checked:true});}else if(b.dataset.action==='signup'){if(!window.confirm('确认报名这项活动？提交后请以官方报名结果为准。'))return;const d=await api('/api/signup',{id,name:collections.current.items.find(x=>x.id===id)?.name||'活动 '+id});notice(d.message);const detail=await getDetail(id);mergeDetail(detail.item);}else{if(!window.confirm('开启此活动的后台监测？发现可报名名额后会自动尝试报名。'))return;activityState=await api('/api/watch',{id,enabled:true});notice('监测已开启，请保留监测通知，并在手机系统中允许后台运行。');}}catch(err){notice(err.message);}finally{b.disabled=false;loadActivityState();render();}}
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
function hasHorizontalScroll(target,boundary){
  let el=target;
  while(el&&el!==boundary&&el!==document.body){
    if(el.scrollWidth&&el.clientWidth&&el.scrollWidth>el.clientWidth+2){
      const style=typeof getComputedStyle==='function'?getComputedStyle(el):null;
      if(!style||['auto','scroll'].includes(style.overflowX))return true;
    }
    el=el.parentElement;
  }
  return false;
}
function moveNavIndicator(dragProgress=0,immediate=false){
  const ind=$('nav-indicator');
  if(!ind||!ind.style)return;
  const buttons=[...document.querySelectorAll('[data-tab]')];
  const idx=buttons.findIndex(b=>b.dataset&&b.dataset.tab===tab);
  if(idx<0)return;
  const cur=buttons[idx];
  if(!cur||!cur.offsetWidth)return;
  let left=cur.offsetLeft||0,width=cur.offsetWidth;
  if(dragProgress>0&&idx<buttons.length-1){
    const next=buttons[idx+1];
    left+=(next.offsetLeft-left)*dragProgress;
    width+=(next.offsetWidth-width)*dragProgress;
  }else if(dragProgress<0&&idx>0){
    const prev=buttons[idx-1];
    const p=-dragProgress;
    left+=(prev.offsetLeft-left)*p;
    width+=(prev.offsetWidth-width)*p;
  }else if(dragProgress!==0){
    left+=dragProgress*8;
  }
  ind.style.transition=immediate?'none':'';
  ind.style.width=width+'px';
  ind.style.transform=`translate3d(${left.toFixed(1)}px,0,0)`;
}
function playPageEnter(dir,startOffset){
  const area=$('main-view');
  if(!area||!area.style)return;
  clearTimeout(pageAnimTimer);
  const fromX=startOffset!=null?startOffset:(dir==='left'?44:-44);
  area.style.transition='none';
  area.style.transform=`translate3d(${fromX}px,0,0) scale(0.986)`;
  area.style.opacity='0.4';
  void area.offsetWidth;
  area.style.transition='transform .30s cubic-bezier(.22,1.12,.36,1), opacity .22s ease-out';
  area.style.transform='translate3d(0,0,0) scale(1)';
  area.style.opacity='1';
  pageAnimTimer=setTimeout(()=>{
    area.style.transition='';
    area.style.transform='';
    area.style.opacity='';
  },320);
}
function setupSwipeNavigation(){
  const area=$('main-view');
  if(!area||!area.addEventListener)return;
  let swipe=null;
  const clearInline=()=>{if(!area.style)return;area.style.transition='';area.style.transform='';area.style.opacity='';};
  const springBack=()=>{
    if(!area.style)return;
    clearTimeout(pageAnimTimer);
    area.style.transition='transform .28s cubic-bezier(.22,1.18,.36,1), opacity .2s ease-out';
    area.style.transform='translate3d(0,0,0) scale(1)';
    area.style.opacity='1';
    moveNavIndicator(0,false);
    pageAnimTimer=setTimeout(clearInline,300);
  };
  area.addEventListener('touchstart',e=>{
    if($('workspace').hidden||$('detail').open||!e.touches||e.touches.length!==1){swipe=null;return;}
    const target=e.target;
    if(target&&target.closest&&target.closest('input,textarea,select,option,[contenteditable="true"]')){swipe=null;return;}
    if(hasHorizontalScroll(target,area)){swipe=null;return;}
    if(typeof window.getSelection==='function'&&String(window.getSelection()||'').trim()){swipe=null;return;}
    const t=e.touches[0],width=Number(window.innerWidth||0);
    if(width>200&&(t.clientX<20||t.clientX>width-20)){swipe=null;return;}
    clearTimeout(pageAnimTimer);
    const now=Date.now();
    swipe={x:t.clientX,y:t.clientY,dx:0,dy:0,lastX:t.clientX,lastAt:now,vx:0,at:now,locked:null,dragged:false};
  },{passive:true});
  area.addEventListener('touchmove',e=>{
    if(!swipe||!e.touches||e.touches.length!==1)return;
    const t=e.touches[0],now=Date.now();
    const dt=Math.max(1,now-swipe.lastAt);
    swipe.vx=(t.clientX-swipe.lastX)/dt;
    swipe.lastX=t.clientX;
    swipe.lastAt=now;
    swipe.dx=t.clientX-swipe.x;
    swipe.dy=t.clientY-swipe.y;
    if(swipe.locked===null&&(Math.abs(swipe.dx)>10||Math.abs(swipe.dy)>10)){
      swipe.locked=Math.abs(swipe.dx)>Math.abs(swipe.dy)*1.25?'horizontal':'vertical';
    }
    if(swipe.locked==='horizontal'&&area.style){
      swipe.dragged=true;
      const idx=TAB_ORDER.indexOf(tab),absX=Math.abs(swipe.dx);
      const canGo=(swipe.dx<0&&idx<TAB_ORDER.length-1)||(swipe.dx>0&&idx>0);
      const width=Math.max(240,Number(window.innerWidth||390));
      const offset=canGo
        ? Math.sign(swipe.dx)*Math.min(110,Math.min(absX,90)*0.55+Math.max(0,absX-90)*0.22)
        : Math.sign(swipe.dx)*Math.min(26,Math.sqrt(absX)*2.4);
      const ratio=Math.min(1,absX/(width*0.55));
      area.style.transition='none';
      area.style.transform=`translate3d(${offset.toFixed(1)}px,0,0) scale(${(1-(canGo?ratio*0.015:ratio*0.005)).toFixed(4)})`;
      area.style.opacity=String((1-(canGo?ratio*0.22:0)).toFixed(3));
      const progress=Math.max(-1,Math.min(1,-swipe.dx/(width*0.55)));
      moveNavIndicator(progress,true);
    }
  },{passive:true});
  area.addEventListener('touchend',e=>{
    if(!swipe)return;
    const s=swipe;swipe=null;
    const t=e.changedTouches&&e.changedTouches[0];
    if(t){s.dx=t.clientX-s.x;s.dy=t.clientY-s.y;}
    const elapsed=Date.now()-s.at,absX=Math.abs(s.dx),absY=Math.abs(s.dy);
    if(s.locked==='vertical'){if(s.dragged)springBack();return;}
    const committed=absX>absY*1.25&&((absX>=48&&elapsed<=900)||(absX>=26&&Math.abs(s.vx)>=0.35)||absX>=88);
    const idx=TAB_ORDER.indexOf(tab);
    if(committed&&s.dx<0&&idx>=0&&idx<TAB_ORDER.length-1){
      swipeEnterOffset=58;
      switchTab(TAB_ORDER[idx+1],'left');
    }else if(committed&&s.dx>0&&idx>0){
      swipeEnterOffset=-58;
      switchTab(TAB_ORDER[idx-1],'right');
    }else if(s.dragged){
      springBack();
    }else{
      clearInline();
    }
  },{passive:true});
  area.addEventListener('touchcancel',()=>{if(swipe&&swipe.dragged)springBack();else clearInline();swipe=null;},{passive:true});
  if(typeof window.addEventListener==='function')window.addEventListener('resize',()=>moveNavIndicator(0,true));
}
reset();
setupSwipeNavigation();
api('/api/session').then(d=>{csrf=d.csrf;sessionReady=d.logged_in;const c=d.cache||{};if(!c.paused&&(c.profile||d.logged_in)){enter(c.profile||d.profile);restoreViews(c);}else loadSavedCredentials(false);}).catch(e=>loginError(e.message));
