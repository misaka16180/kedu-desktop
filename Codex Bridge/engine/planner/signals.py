import hashlib,time,re,os,json,sqlite3
from contextlib import closing
from pathlib import Path
from bridge_core import Problem
KIND=['vscode','cli','appServer','exec','subAgentThreadSpawn']
def require(ok,why):
    if not ok:raise Problem(why)
def account_key(value):
    return hashlib.sha256(value.encode()).hexdigest() if isinstance(value,str) and value.strip() else None

def provider_profile():
    """Local API mode: separate from all subscription scopes. Never read credential files."""
    try:
        import tomllib
        home=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex').resolve()
        cfg=tomllib.loads((home/'config.toml').read_text(encoding='utf-8-sig'))
        provider=cfg['model_provider']
        entry=cfg['model_providers'][provider]
        endpoint=entry.get('base_url')
        if provider and provider!='openai' and isinstance(endpoint,str) and endpoint:
            return provider,account_key(json.dumps([str(home),provider,endpoint.rstrip('/'),entry.get('wire_api')]))
    except (ImportError,OSError,ValueError,KeyError,TypeError,AttributeError):pass
    return None,None

def active_key(c,login):
    # The workspace id, not a user id, email or guessed account, must match the old quota key.
    workspace=(login.get('workspaceRouting') or {}).get('chatgptAccountId')
    if workspace:return account_key(workspace)
    try:
        listing=c.call('accountSession/list',refreshWorkspaceMetadata=False)
        active=listing.get('activeSessionId')
        matches=[s for s in listing['sessions'] if s.get('isActive') is True]
        if (active and len(matches)==1 and matches[0].get('sessionId')==active
                and (not login.get('userId') or matches[0].get('userId')==login['userId'])):
            return account_key(matches[0].get('selectedWorkspaceAccountId'))
    except (Problem,KeyError,TypeError,AttributeError,OSError):pass
    return None

def unknown_quota(kind):
    return dict(short=dict(left=None,reset=None),week=dict(left=None,reset=None),
                allowed=None,blocked=None,at=int(time.time()),unavailable=kind)

def quota(c,identity_only=False):
    login=c.call('account/read',refreshToken=False)
    kind=(login.get('account') or {}).get('type')
    if kind=='apiKey':
        provider,profile=provider_profile()
        require(profile,'无法核对 API 模式的本机提供方与地址。')
        return 'api:'+profile,unknown_quota('api')
    require(kind=='chatgpt','无法核对当前账号，请在 Codex 中检查登录状态。')
    if identity_only:
        key=active_key(c,login)
        if key:return key,unknown_quota('local')
    try:
        key,snapshot=subscription(c)
    except (Problem,KeyError,ValueError,TypeError,OSError):
        key=None
    if key:
        local=account_key((login.get('workspaceRouting') or {}).get('chatgptAccountId'))
        require(not local or key==local,'账号与额度快照不一致，请刷新。')
        return key,snapshot
    # A missing usage sample must not make the list, rules, or external routes disappear.
    key=active_key(c,login)
    require(key,'暂时无法核对当前账号。请检查登录状态后刷新。')
    return key,unknown_quota('offline')

def subscription(c):
    r=c.call('account/rateLimits/read',excludeResetCreditDetails=True)
    require(isinstance(r,dict),'额度读取失败。')
    buckets=r.get('rateLimitsByLimitId')
    require(buckets is None or isinstance(buckets,dict),'额度分组异常。')
    b=(buckets or {}).get('codex',r.get('rateLimits'))
    require(isinstance(b,dict),'额度数据缺失。')
    require(b.get('limitId')=='codex','无法识别 Codex 额度桶。')
    from windows_quota import parse
    return account_key(r.get('accountId')),parse(b,r.get('ordinaryUsageAllowed'),int(time.time()))

def threads(c,tid=None,query="",cursor=None):
    kw=dict(currentAccountOnly=True,archived=False,useStateDbOnly=True,modelProviders=[],sourceKinds=KIND,sortKey='updated_at',limit=40)
    if tid:kw['includedThreadIds']=tid if isinstance(tid,list) else [tid]
    elif query:kw['searchTerm']=query
    if cursor:kw['cursor']=cursor
    return c.call('thread/list',**kw)
def local_proxy():
    try:
        import tomllib
        cfg=tomllib.loads((Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')/'config.toml').read_text(encoding='utf-8-sig'))
        name=cfg['model_provider'];provider=cfg['model_providers'][name]
        url=provider['base_url'].rstrip('/')
        if provider.get('requires_openai_auth') is True and re.fullmatch(r'http://(?:127\.0\.0\.1|localhost):\d{1,5}/v1',url):return name,url
    except (ImportError,OSError,ValueError,KeyError,TypeError,AttributeError):pass
    return None,None

def switch_models(home,root,provider,url):
    """Resolve a local CC Switch default route and its advertised model catalog once per scan."""
    try:
        import tomllib
        cfg=tomllib.loads((home/'config.toml').read_text(encoding='utf-8-sig'))
        catalog=home/'cc-switch-model-catalog.json'
        if (cfg.get('model_provider')!=provider or cfg['model_providers'][provider].get('wire_api')!='responses'
                or Path(cfg['model_catalog_json'])!=catalog):return None
        live=json.loads((root/'live-state.json').read_bytes())['apps']['codex']
        if live.get('mode')!='proxy' or live.get('attached') is not True or live.get('proxy_route')!='codex-official':return None
        with closing(sqlite3.connect((root/'cc-switch.db').as_uri()+'?mode=ro',uri=True,timeout=.1)) as db:
            proxy=db.execute("SELECT listen_address,listen_port FROM proxy_config WHERE app_type='codex' AND enabled=1 AND proxy_enabled=1 AND auto_failover_enabled=0").fetchone()
            if not proxy or url!=f'http://{proxy[0]}:{proxy[1]}/v1':return None
            if db.execute("SELECT id,category FROM providers WHERE app_type='codex' AND is_current=1").fetchall()!=[('codex-official','official')]:return None
        listed={row['slug'] for row in json.loads(catalog.read_bytes())['models']}
        official={m['slug'] for entry in json.loads((root/'codex-official-models.json').read_bytes()).values() for m in entry['models'] if '/' not in m['slug']}
        return listed,listed & official
    except (ImportError,OSError,ValueError,KeyError,TypeError,AttributeError,sqlite3.Error):return None

def proxy_destination(root,url):
    # A non-official default can use an ordinary model name, without a ccs-* prefix.
    try:
        live=json.loads((root/'live-state.json').read_bytes())['apps']['codex']
        route=live.get('proxy_route')
        if not route or live.get('mode')!='proxy' or live.get('attached') is not True:return None
        with closing(sqlite3.connect((root/'cc-switch.db').as_uri()+'?mode=ro',uri=True,timeout=.1)) as db:
            endpoint=db.execute("SELECT listen_address,listen_port FROM proxy_config WHERE app_type='codex' AND enabled=1 AND proxy_enabled=1").fetchone()
            if not endpoint or url!=f'http://{endpoint[0]}:{endpoint[1]}/v1':return None
            active=db.execute("SELECT id,category FROM providers WHERE app_type='codex' AND is_current=1").fetchall()
            if len(active)!=1 or active[0][0]!=route:return None
            if route!='codex-official' and active[0][1]!='official':return account_key(route)
    except (OSError,ValueError,KeyError,TypeError,AttributeError,sqlite3.Error):pass
    return None

def switch_route(t,a,cause,cache):
    home=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')
    if 'proxy' not in cache:cache['proxy']=local_proxy()
    provider,url=cache['proxy']
    if not provider or provider!=t.get('modelProvider'):return None
    if 'catalog' not in cache:
        root=Path.home()/'.cc-switch'
        cache['catalog']=switch_models(home,root,provider,url)
        cache['destination']=None if cache['catalog'] else proxy_destination(root,url)
    catalog=cache['catalog']
    # The selected model can lag a CC Switch route change. Use this turn's
    # local routing event for display and policy instead of the picker label.
    try:
        from tokens import path_for,parse
        path=path_for(home,t)
        ctx=parse(path,t['id'],path.stat().st_size,512*1024)
        if ctx['turn']!=a.get('id'):return 'unverified'
        model=ctx['model']
        cache.setdefault('routeModels',{})[t['id']]=model
    except (OSError,ValueError,KeyError,TypeError,AttributeError):return 'unverified'
    if is_relay(model):return 'relay'
    if not catalog or not model or model not in catalog[0]:return 'unverified'
    if model not in catalog[1]:return 'unverified'
    return 'switch'

def is_relay(model):
    return isinstance(model,str) and model.startswith('ccs-') and '/' in model

def external(t):
    return t.get('route') in ('relay','third') and not t.get('protection')

def retry_time(a):
    """Absolute time, anchored once to the failed turn, never to a later scan."""
    error=a.get('error')
    if not isinstance(error,dict) or type(a.get('completedAt'))!=int:return None
    info=error.get('codexErrorInfo')
    details=list(info.values()) if isinstance(info,dict) else []
    delays=[]
    for d in [error,*details]:
        if not isinstance(d,dict):continue
        for k in ('retryAfter','retryAfterSeconds','retry_after','retry_after_seconds'):
            n=d.get(k)
            if type(n) in (int,str) and re.fullmatch(r'\d{1,9}',str(n)):delays.append(int(n))
    for key in ('message','additionalDetails'):
        msg=error.get(key)
        if not isinstance(msg,str):continue
        for sec in re.findall(r'\bretry-after\s*:\s*(\d{1,9})(?=\s*(?:$|[,;\r\n]))',msg,re.I|re.M):
            delays.append(int(sec))
        for n,unit in re.findall(r'\b(?:please\s+)?(?:try again in|retry in)\s+(\d{1,8})\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|h)\b(?!\s*\d)',msg,re.I):
            delays.append(int(n)*{'s':1,'m':60,'h':3600}[unit[0].lower()])
    if delays:return a['completedAt']+max(delays)

COMPACT_PREFIX='Error running remote compact task: '
def protection(a):
    e=a.get('error') or {}
    if not isinstance(e,dict) or not isinstance(e.get('message'),str) or e.get('codexErrorInfo')!={'httpConnectionFailed':{'httpStatusCode':403}}:return None
    msg=e['message'].removeprefix(COMPACT_PREFIX)
    header=re.match(r'unexpected status 403 Forbidden: CC Switch local proxy failed while handling Codex endpoint /responses\. Provider: OpenAI Official; model: ([^;\r\n]+); cause: Codex 官方额度保护 \(quota protection\):',msg)
    if not header or '/' in header[1]:return None
    endpoint=re.search(r'url: (http://(?:127\.0\.0\.1|localhost):\d{1,5}/v1)/responses\s*$',msg)
    if not endpoint:return None
    floors={}
    for window,used,limit in re.findall(r'\((5h|7d|week|weekly)\)\s*[:：]\s*(\d+(?:\.\d+)?)%\s*(?:≥|>=)\s*(\d+(?:\.\d+)?)%',msg,re.I):
        if not 0<float(limit)<=float(used)<=100:return None
        floors['short' if window.lower()=='5h' else 'week']=round(100-float(limit),6)
    if floors:return dict(url=endpoint[1],model=header[1],floors=floors)

def failure_info(a):
    if not a.get('id') or type(a.get('completedAt'))!=int or a['completedAt']<=0:return None,None
    if a.get('status')=='interrupted':return 'interrupted','轮次被中断，未能确认是额度还是网络原因。'
    if a.get('status')!='failed':return None,None
    error=a.get('error');data=error if isinstance(error,dict) else {}
    info=data.get('codexErrorInfo');kind=status=None
    if isinstance(info,dict) and len(info)==1:
        kind,detail=next(iter(info.items()))
        status=detail.get('httpStatusCode') if isinstance(detail,dict) else None
    message=' '.join(v for v in (error,data.get('message'),data.get('additionalDetails')) if isinstance(v,str))
    # An upstream refusal can be wrapped as a compact/connection error without an HTTP field.
    if re.search(r'(?:audio|image|video)\s+inputs?\s+(?:is|are)\s+not\s+supported|unsupported.{0,36}(?:audio|image|video)|does not support.{0,24}(?:audio|image|video)',message,re.I):
        return 'media_unsupported','当前模型或线路不接受本轮媒体输入；不自动重发。'
    codes=re.findall(r'(?:unexpected status\s+|\bHTTP(?:/\d(?:\.\d)?)?\s+|"upstream_status"\s*:\s*)([45]\d\d)\b',message,re.I)
    if isinstance(status,str) and re.fullmatch('[45][0-9]{2}',status):status=int(status)
    if status is None and codes:status=int(codes[0])
    if status==400 or '400' in codes:
        return 'request_rejected','上游拒绝了请求（HTTP 400）；不自动重发。'
    if protection(a):
        if data['message'].startswith(COMPACT_PREFIX):return 'quota','压缩上下文时触发 CC Switch 官方额度保护。'
        return 'quota','已触发 CC Switch 官方额度保护。'
    if status in (401,403) or '401' in codes or '403' in codes:
        return 'access_denied','请求被拒绝，请核对渠道授权。'
    if (status==402 or '402' in codes or info=='apiKeySpendLimitExceeded' or
            re.search(r'insufficient[_ ](?:quota|balance|funds|credits?)|billing_hard_limit|余额不足|欠费|支出上限|out of credits',message,re.I)):
        return 'balance','余额不足或支出已达上限，请先检查渠道账户。'
    if info=='usageLimitExceeded':return 'quota','明确的额度限制。'
    if status==429 or '429' in codes or info=='rateLimitExceeded':
        if retry_time(a) is not None:return 'quota','渠道限流，按返回的等待时间安排。'
        return 'rate_limited','渠道限流，未给出恢复时间。'
    if status in (408,502,503,504) and not any(code.startswith('4') and code!='408' for code in codes):
        return 'network',f'上游返回 HTTP {status}。'
    if any(code.startswith('4') and code!='408' for code in codes):return 'other_error','上游拒绝了请求，未确认是可恢复的网络故障。'
    if kind in ('httpConnectionFailed','responseStreamConnectionFailed','responseStreamDisconnected','responseTooManyFailedAttempts') and isinstance(detail,dict):
        if status in (408,502,503,504) or (status is None and kind!='responseTooManyFailedAttempts'):
            return 'network',f'上游返回 HTTP {status}。' if status else '连接或响应流中断。'
    return 'other_error','本轮失败，但不是已确认的额度或网络故障；不自动重发。'

def failure(a):
    kind,_=failure_info(a)
    return kind if kind in ('quota','network') else None

def latest(c,t,cache=None):
    if cache is None:cache={}
    tid=t['id']
    a=c.call('thread/turns/list',threadId=tid,itemsView='notLoaded',sortDirection='desc',limit=1)['data']
    a=a[0] if a else {}
    goal=(c.call('thread/goal/get',threadId=tid).get('goal') or {}).get('status')
    pending=a.get('status') in ('interrupted','inProgress') and not a.get('completedAt')
    child=bool(t.get('parentThreadId')) or t.get('source') not in KIND[:4]
    error_class,error_reason=failure_info(a)
    cause=error_class if error_class in ('quota','network') else None
    guard=protection(a) if cause=='quota' else None
    provider=t.get('modelProvider')
    matched=bool(guard and local_proxy()==(provider,guard['url']) and guard['model']==t.get('model') and '/' not in (t.get('model') or ''))
    limited=cause=='quota' and (not guard or matched)
    if cause=='network':state='网络中断'
    elif error_class=='media_unsupported':state='媒体输入不兼容'
    elif error_class=='request_rejected':state='请求被拒绝'
    elif error_class=='interrupted':state='轮次中断'
    elif error_class=='other_error':state='其他错误'
    elif guard:state='额度保护' if matched else '线路待核实'
    elif limited:state='额度中断'
    elif goal=='usageLimited':state='目标限额'
    elif pending:state='尚无终态'
    else:state={'completed':'已结束','failed':'其他错误','interrupted':'已中断'}.get(a.get('status'),'未知')
    direct=not child and not t.get('ephemeral') and t.get('canAcceptDirectInput') is not False
    normal=direct and not goal and t.get('source') in KIND[:3]
    if 'profile' not in cache:cache['profile']=provider_profile()
    configured,profile=cache['profile']
    if guard:route='protected' if matched else 'unverified'
    elif provider=='openai':route='direct'
    else:route=switch_route(t,a,cause,cache) if normal else None
    route_model=(cache or {}).get('routeModels',{}).get(tid)
    actual=route_model or t.get('model')
    if not guard and provider and provider!='openai':
        if is_relay(actual):route='relay'
        elif cache.get('destination') and route=='unverified':route='third'
        elif not route:route='third'
    # Route evidence chooses the meter. It does not grant or deny a conversation rule.
    ok=bool(normal and provider and (not guard or matched))
    third=external(dict(route=route,protection=guard))
    retry=retry_time(a) if cause else None
    if third and limited and retry is None:
        state='渠道额度待确认'
        error_reason='渠道没有提供恢复时间。安排将暂停，补足后可在待执行中恢复一次。'
    elif error_class in ('balance','access_denied','rate_limited'):
        state={'balance':'余额不足','access_denied':'授权受限','rate_limited':'渠道限流'}[error_class]
    stamp=profile if provider==configured and route in ('third','relay','unverified') else None
    destination=cache.get('destination') if route=='third' and provider==(cache.get('proxy') or [None])[0] else None
    return dict(direct=direct,cause=cause,errorClass=error_class,errorReason=error_reason,model=t.get('model'),effort=t.get('reasoningEffort'),
                route=route,routeModel=route_model,routeStamp=stamp,destination=destination,retryAt=retry,timedLimit=bool(retry and cause=='quota'),compactProtection=bool(guard and a['error']['message'].startswith(COMPACT_PREFIX)),autoConfig=bool(normal),protection=guard,autoOk=ok,
                cwd=t.get('cwd'),id=tid,name=(t.get('name') or '未命名会话')[:88],turn=a.get('id'),state=state,
                child=child,goal=goal,started=a.get('startedAt'),ended=a.get('completedAt'),updated=t.get('updatedAt'),provider=t.get('modelProvider'),
                eligible=bool(a.get('id') and direct and not goal and (limited or pending) and not third))
