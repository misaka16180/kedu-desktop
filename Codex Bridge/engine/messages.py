"""Validated multi-part messages and a bounded, display-only thread projection."""
from __future__ import annotations
import base64
import re
from pathlib import Path
from urllib.parse import urlsplit

KINDS = {'text', 'image', 'localImage', 'audio', 'localAudio', 'skill', 'mention'}
MEDIA = re.compile(r'data:(image/(?:jpeg|png|webp|gif)|audio/(?:x-wav|wav|mpeg|mp4|ogg|webm|flac));base64,([A-Za-z0-9+/]+=*)')

def check_inputs(parts, cwd, error):
    def fail(why):
        raise error(why, 400)
    def word(v,limit=2000):
        if not isinstance(v,str) or not v.strip() or len(v)>limit or '\0' in v:
            fail('消息字段为空、超长或包含不可用字符。')
        try:v.encode('utf-8')
        except UnicodeError:fail('仅支持有效的 Unicode 文本。')
        return v
    if isinstance(parts,str):parts=[{'type':'text','text':parts}]
    if not isinstance(parts,list) or not 1<=len(parts)<=12:fail('一条消息需要 1–12 个输入项。')
    result=[]
    for part in parts:
        if not isinstance(part,dict):fail('输入项必须是对象。')
        kind=word(part.get('type'),20)
        if kind not in KINDS:fail('不支持该输入类型。')
        out={'type':kind}
        if kind=='text':
            out['text']=word(part.get('text'),32000)
        elif kind in ('image','audio'):
            if ('url' in part)==('fileId' in part):fail('请提供 url 或 fileId，不能同时传入。')
            if 'fileId' in part:
                value=word(part['fileId'],200)
                if not re.fullmatch('[a-zA-Z0-9_.:-]+',value):fail('无效的文件 ID。')
                out['fileId']=value
            else:
                value=word(part['url'],9000000)
                if value.startswith('data:'):
                    m=MEDIA.fullmatch(value)
                    if not m or not m[1].startswith(kind+'/'):fail('附件格式不匹配。')
                    try:raw=base64.b64decode(m[2],validate=True)
                    except ValueError:fail('附件编码错误。')
                    if not raw or len(raw)>6*1024*1024:fail('单个附件上限为 6 MiB。')
                else:
                    try:u=urlsplit(value)
                    except ValueError:fail('无效地址。')
                    if len(value)>4096 or u.scheme!='https' or not u.hostname or u.username or u.password:
                        fail('远程媒体仅支持 HTTPS 地址。')
                out['url']=value
        else:
            value=word(part.get('path'))
            if kind in ('mention','skill'):
                out['name']=word(part.get('name'),180)
            if kind=='mention' and re.fullmatch(r'(?:plugin|app|mcp)://[a-zA-Z0-9._/@-]+',value):
                out['path']=value
            else:
                if not cwd or value.startswith(('\\','//')) or ':' in value[2:] or any(x in value for x in ['*','?','\n','\r']):
                    fail('请输入会话目录内的本地路径。')
                roots=[Path(cwd).resolve()]
                if kind=='skill':roots += [(Path.home()/x/'skills').resolve() for x in ('.codex','.agents')]
                try:path=(roots[0]/value).resolve()
                except (OSError,ValueError):fail('本地路径无效。')
                if not any(path.is_relative_to(r) for r in roots):fail('路径超出允许目录。可改用文件选择器上传媒体。')
                if not path.exists() or (kind!='mention' and not path.is_file()):fail('本地文件不存在。')
                if kind=='skill' and path.name.lower()!='skill.md':fail('技能路径必须指向 SKILL.md。')
                if kind in ('localImage','localAudio'):
                    allowed=('.jpeg','.jpg','.png','.gif','.webp') if kind=='localImage' else ('.wav','.mp3','.flac','.m4a','.ogg','.webm')
                    if path.suffix.lower() not in allowed or path.stat().st_size>6*1024*1024:fail('媒体扩展名不支持或超过 6 MiB。')
                out['path']=str(path)
        if kind in ('image','localImage') and 'detail' in part:
            if part['detail'] not in ('low','high','original','auto'):fail('无效的图片精度。')
            out['detail']=part['detail']
        if set(part)!=set(out):fail('消息中有未支持的字段。')
        result.append(out)
    return result


def visible_parts(parts):
    shown=[]
    for item in parts:
        t=item['type'];p={'type':t}
        if t=='text':p['text']=item['text']
        if t in ('skill','mention'):p['name']=item.get('name')
        if t in ('localImage','localAudio','skill','mention'):p['path']=item.get('path','')
        if t in ('image','audio'):
            u=item.get('url','') or ''
            if u.startswith('data:'):
                if len(u)<9000000 and MEDIA.fullmatch(u):p['media']=u
                p['name']='内嵌附件'
            elif u.startswith('https://'):p['name']=u.split('?',1)[0].split('#',1)[0][:400]
            else:p['name']=item.get('fileId') or '媒体附件'
        shown.append(p)
    return shown


def display(entry, submitted):
    it=entry['item'];kind=it['type']
    row={'type':kind,'id':it['id'],'turn':entry['turnId'],'time':entry.get('startedAtMs') or entry.get('completedAtMs')}
    if kind=='userMessage':
        row['parts']=visible_parts(it['content']);row['requestId']=submitted.get(it.get('clientId'))
    elif kind in ('agentMessage','plan'):
        row['text']=it.get('text','');row['phase']=it.get('phase')
        if it.get('questions'):row['questions']=it['questions']
    elif kind=='reasoning':row['text']='推理事件 · 不提供内部思维内容'
    elif kind=='hookPrompt':row['text']='钩子事件 · 已省略内部提示'
    else:
        fields={'functionCallOutput':['name','namespace'],'commandExecution':['status','durationMs','exitCode','source'],
            'fileChange':['status'],'mcpToolCall':['server','tool','status','durationMs'],
            'dynamicToolCall':['namespace','tool','status','success'],'collabAgentToolCall':['tool','status'],
            'subAgentActivity':['kind','agentPath'],'webSearch':['query'],'imageView':['path'],
            'sleep':['durationMs'],'imageGeneration':['status','savedPath'],'enteredReviewMode':['review'],
            'exitedReviewMode':['review'],'contextCompaction':[]}
        row['meta']={k:it[k] for k in fields.get(kind,[]) if it.get(k) is not None}
        if kind=='fileChange':row['meta']['paths']=[x.get('path') for x in it.get('changes',[])]
    return row


def snapshot(c,b,cursor=None):
    tid=b.thread['id'];c.verify(tid,b.thread['cwd'])
    page=c.call('thread/items/list',threadId=tid,limit=30,sortDirection='desc',cursor=cursor,
                deferOutput={'commandExecution':True,'mcpToolCall':True})
    queued=c.call('thread/queue/list',threadId=tid,limit=50)
    mapping={r.client_id:k for k,r in b.rows.copy().items()}
    rows=[display(x,mapping) for x in reversed(page['data'])]
    pending=[{'id':x['id'],'type':'queued','parts':visible_parts(x['input']),'requestId':mapping.get(x.get('clientUserMessageId'))} for x in queued['data']]
    return {'thread':{'id':tid,'name':b.thread['name']},'items':rows,'pending':pending,
            'queueMore':bool(queued.get('nextCursor')),'older':page.get('nextCursor')}
