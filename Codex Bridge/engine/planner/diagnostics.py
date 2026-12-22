"""Bounded, read-only diagnostics for a single Codex rollout chain."""
from collections import Counter, deque
from datetime import datetime
import hashlib
import json
import os
import re
import uuid

from signals import failure_info
from tokens import path_for

MAX_BYTES = 256 * 1024 * 1024
MAX_LINE = 8 * 1024 * 1024
MEDIA = {'input_audio': ('audio', 'audio_url'), 'input_image': ('image', 'image_url')}
TRIGGERS = {'composer', 'queue', 'resume_interrupted_task', 'edit_user_message'}
ERRORS = {'usage_limit_exceeded': 'usageLimitExceeded', 'http_connection_failed': 'httpConnectionFailed',
          'response_stream_connection_failed': 'responseStreamConnectionFailed',
          'response_stream_disconnected': 'responseStreamDisconnected',
          'response_too_many_failed_attempts': 'responseTooManyFailedAttempts'}


def obj(value):
    return value if isinstance(value, dict) else {}


def identifier(value):
    return str(uuid.UUID(value)) if isinstance(value, str) else None


def model_name(value):
    return value if isinstance(value, str) and len(value) <= 96 and re.fullmatch(r'[a-zA-Z0-9._:-]+(?:/[a-zA-Z0-9._:-]+)?', value) else None


def header(f, tid):
    raw = f.readline(512 * 1024)
    if not raw.endswith(b'\n'):
        raise ValueError('incomplete header')
    row = obj(json.loads(raw))
    meta = obj(row.get('payload'))
    if row.get('type') != 'session_meta' or meta.get('id') != tid or meta.get('session_id', tid) != tid:
        raise ValueError('wrong thread')
    return meta, hashlib.sha256(raw).digest()


def part_id(path, tid):
    return path.stem.split('_', 1)[-1].lower() if '_' in path.stem else tid


def lineage(home, t, account=None):
    tid = t['id']
    path = path_for(home, t)
    candidates = None
    chain, visited = [], set()
    end = ordinal = owner = None
    budget = MAX_BYTES
    while True:
        part = part_id(path, tid)
        if identifier(part) != part or part in visited or len(chain) >= 24:
            raise ValueError('invalid lineage')
        visited.add(part)
        with path.open('rb') as f:
            stat = os.fstat(f.fileno())
            bound = stat.st_size if end is None else end
            meta, signature = header(f, tid)
            identity = (meta.get('creator_account_id'), meta.get('creator_user_id'))
            if account and (not isinstance(identity[0], str) or not identity[0] or hashlib.sha256(identity[0].encode()).hexdigest() != account):
                raise ValueError('account mismatch')
            if owner is not None and owner != identity:
                raise ValueError('ownership mismatch')
            owner = identity
            if not f.tell() <= bound <= min(stat.st_size, budget):
                raise ValueError('invalid offset or history too large')
            if end is not None:
                f.seek(end - 1)
                if f.read(1) != b'\n':
                    raise ValueError('invalid byte boundary')
        budget -= bound
        chain.append((path, bound, ordinal, stat, model_name(meta.get('cli_version')), signature))
        base = meta.get('history_base')
        if base is None:
            if part != tid:
                raise ValueError('missing predecessor')
            return chain[::-1]
        base = obj(base)
        pred = identifier(base.get('thread_id'))
        end, prev = base.get('end_byte_offset'), base.get('end_ordinal_exclusive')
        if not pred or type(end) is not int or end <= 0 or type(prev) is not int or prev < 1 or (ordinal is not None and prev >= ordinal):
            raise ValueError('invalid predecessor')
        ordinal = prev
        if candidates is None:
            candidates = {}
            for p in (home / 'sessions').glob(f'*/*/*/rollout-*-{tid}*.jsonl'):
                p = path_for(home, {'id': tid, 'path': str(p)})
                key = part_id(p, tid)
                if key in candidates or len(candidates) >= 128:
                    raise ValueError('ambiguous history')
                candidates[key] = p
        if pred not in candidates:
            raise ValueError('missing predecessor')
        path = candidates[pred]


def failure(raw, tid, stamp):
    raw = obj(raw)
    msg = raw.get('message')
    msg = msg[:16384] if isinstance(msg, str) else ''
    upstream = re.search(r'\bupstream_status\s*:\s*HTTP\s+([45]\d\d)', msg)
    reported = re.search(r'\b(?:unexpected status|HTTP)\s+([45]\d\d)', msg)
    official = bool(re.search(r'CC Switch local proxy failed.{0,140}\bProvider: OpenAI Official;', msg))
    info = raw.get('codex_error_info')
    code = None
    if isinstance(info, str):
        info = ERRORS.get(info)
    elif isinstance(info, dict) and len(info) == 1:
        key, detail = next(iter(info.items()))
        code = obj(detail).get('http_status_code')
        info = {ERRORS[key]: {'httpStatusCode': code}} if key in ERRORS else None
    else:
        info = None
    kind, _ = failure_info({'id': tid, 'status': 'failed', 'completedAt': stamp,
                            'error': {'message': msg, 'codexErrorInfo': info}})
    code = int((upstream or reported)[1]) if upstream or reported else code if type(code) is int and 400 <= code <= 599 else None
    audio = kind == 'media_unsupported' and bool(re.search(r'\baudio\s+inputs?\s+(?:is|are)\s+not\s+supported', msg, re.I))
    compact = bool(re.match(r'Error running remote compact\b', msg, re.I))
    return kind, code, 'official_proxy' if official else None, audio, compact


def media_in(p):
    kind = p.get('type')
    items = p.get('output') if kind in ('function_call_output', 'custom_tool_call_output') else p.get('content') if kind == 'message' and p.get('role') == 'user' else None
    counts = Counter()
    for value in items if isinstance(items, list) else ():
        item = obj(value)
        spec = MEDIA.get(item.get('type')) if isinstance(item.get('type'), str) else None
        url = item.get(spec[1]) if spec else None
        if isinstance(url, str) and re.match(r'data:' + spec[0] + r'/[\w.+-]+;base64,[A-Za-z0-9+/]', url, re.ASCII):
            counts[spec[0]] += 1
    return counts


def report(home, t, focus=None, account=None):
    chain = lineage(home, t, account)
    timeline = deque(maxlen=12)
    counts = Counter()
    active = selected = audio_ok = audio_error = last_failure = None
    first_rejection = last_quota = compact_failure = None
    partial = ordinal = 0
    for path, bound, expected, snapshot, version, signature in chain:
        with path.open('rb') as f:
            stat = os.fstat(f.fileno())
            if not os.path.samestat(stat, snapshot) or stat.st_size < bound:
                raise ValueError('history changed')
            if header(f, t['id'])[1] != signature:
                raise ValueError('history changed')
            ordinal += 1
            while f.tell() < bound:
                raw = f.readline(min(MAX_LINE + 1, bound - f.tell()))
                if not raw:
                    raise ValueError('history changed')
                if not raw.endswith(b'\n') or len(raw) > MAX_LINE:
                    while not raw.endswith(b'\n') and f.tell() < bound:
                        raw = f.readline(min(MAX_LINE + 1, bound - f.tell()))
                        if not raw:
                            raise ValueError('history changed')
                    ordinal += raw.endswith(b'\n')
                    partial += 1
                    continue
                ordinal += 1
                try:
                    row = obj(json.loads(raw))
                    if not isinstance(row.get('type'), str) or not isinstance(row.get('payload'), dict):
                        raise ValueError('invalid record')
                    p = obj(row.get('payload'))
                    typ, kind = row.get('type'), p.get('type')
                    if typ == 'response_item':
                        media = media_in(p)
                        counts.update(media)
                        if active:
                            active['audio'] += media['audio']
                            active['image'] += media['image']
                            if kind in ('function_call_output','custom_tool_call_output'):
                                active['toolAudio'] += media['audio']
                                active['toolImage'] += media['image']
                        continue
                    if typ == 'turn_context' or (typ == 'event_msg' and kind == 'model_reroute'):
                        if active and p.get('turn_id') == active['turnId']:
                            active['model'] = model_name(p.get('model' if typ == 'turn_context' else 'to_model')) or active['model']
                        continue
                    if typ != 'event_msg' or kind not in ('task_started', 'task_complete', 'turn_aborted'):
                        continue
                    tid = identifier(p.get('turn_id'))
                    date = datetime.fromisoformat(row['timestamp'])
                    if not tid or date.tzinfo is None:
                        raise ValueError('missing event identity')
                    stamp = int(date.timestamp())
                except (ValueError, TypeError, KeyError, OverflowError, RecursionError):
                    partial += 1
                    continue
                if kind == 'task_started':
                    trigger = obj(p.get('turn_attribution')).get('turn_trigger')
                    active = dict(turnId=tid, trigger=trigger if isinstance(trigger, str) and trigger in TRIGGERS else None,
                                  model=None, cli=version, audio=0, image=0, toolAudio=0, toolImage=0)
                    continue
                base = active if active and active['turnId'] == tid else dict(turnId=tid, trigger=None, model=None, cli=version, audio=0, image=0)
                err = p.get('error')
                status = 'interrupted' if kind == 'turn_aborted' else 'failed' if err is not None else 'completed'
                reason, http, route, audio_rejected, compact = failure(err, tid, stamp) if status == 'failed' else (None, None, None, False, False)
                event = dict(base, at=stamp, status=status, errorClass=reason, http=http, route=route, audioRejected=audio_rejected, remoteCompact=compact)
                if compact:
                    compact_failure = event
                counts[status] += 1
                if status == 'failed':
                    last_failure = event
                    counts[reason or 'other_error'] += 1
                if audio_rejected:
                    counts['audioRejections'] += 1
                    audio_error = event
                    if first_rejection is None:
                        first_rejection = event
                if reason == 'quota':
                    last_quota = event
                if status == 'completed' and base['audio']:
                    audio_ok = event
                    first_rejection = None
                if focus == tid:
                    selected = event
                timeline.append(event)
                if active is base:
                    active = None
            if expected is not None and expected != ordinal:
                raise ValueError('invalid ordinal boundary')
    return dict(parts=len(chain), partial=partial, counts=dict(counts), recent=list(timeline)[::-1],
                lastAudioCompleted=audio_ok, lastAudioRejected=audio_error, lastFailure=last_failure, selected=selected,
                firstAudioRejected=first_rejection, lastQuota=last_quota, lastCompactFailure=compact_failure)
