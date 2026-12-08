"""Bounded real-filesystem negative tests for candidate Scriptable primitives.
Linux behavior is NOT a guarantee of Scriptable semantics.
"""
import os, json, hashlib, tempfile, multiprocessing as mp
from pathlib import Path


def canonical(x):
    return json.dumps(x, sort_keys=True, separators=(',', ':')).encode()


def pack(body):
    return canonical({'body': body, 'sha256': hashlib.sha256(canonical(body)).hexdigest()})


def verify(raw):
    x = json.loads(raw)
    if hashlib.sha256(canonical(x['body'])).hexdigest() != x['sha256']:
        raise ValueError('DIGEST')
    return x['body']


def check_write(root, barrier, queue, label):
    p = root/'slot'
    assert not p.exists()
    barrier.wait(5)
    p.write_bytes(pack({'writer':label}))
    queue.put(label)


def exclusive_partial(root):
    with (root/'slot').open('xb') as f:
        f.write(b'{"body":'); f.flush(); os.fsync(f.fileno())
        os._exit(73)


def orphan_claim(root):
    (root/'claim').mkdir()
    os._exit(74)


def unique_write(root, name, body):
    # Distinct filenames by attempt; a repeated operation may create another file.
    # Never delete or rewrite a partially written file. No shared head.
    p = root/(name+'.json')
    p.write_bytes(pack(body))


def events(root):
    unique = {}
    invalid = []
    for p in sorted(root.glob('*.json')):
        try: e=verify(p.read_bytes())
        except (ValueError, KeyError, TypeError):
            invalid.append(p.name); continue
        if e['id'] in unique and unique[e['id']] != e:
            raise ValueError('ID_CONFLICT')
        unique[e['id']]=e
    return sorted(unique.values(),key=lambda e:(e['order'],e['id'])), invalid


def replay(es):
    balance, gen, latest = 100, 1, None
    applied = []
    for e in es:
        if e['kind']=='update':
            gen += 1; applied.append(e['id']); continue
        if e['gen'] != gen:
            continue
        if e['kind']=='debit':
            balance -= e['amount']; latest=e; applied.append(e['id'])
        elif e['kind']=='reset':
            balance=e['amount']; latest=None; applied.append(e['id'])
        elif e['kind']=='undo' and latest and e['target']==latest['id']:
            balance += latest['amount']; latest=None; applied.append(e['id'])
    return balance, gen, applied


def e(id, order, kind='debit', amount=10, gen=1, **extra):
    return dict(id=id, order=order, kind=kind, amount=amount, gen=gen, **extra)


def test(name, fn):
    with tempfile.TemporaryDirectory() as d:
        fn(Path(d))
    print(name, flush=True)


def main():
    def a(r):
        barrier=mp.Barrier(2); q=mp.Queue()
        ps=[mp.Process(target=check_write,args=(r,barrier,q,x)) for x in ('A','B')]
        for p in ps:p.start()
        assert sorted(q.get(timeout=5) for _ in ps)==['A','B']
        for p in ps:p.join(5); assert p.exitcode==0
        assert verify((r/'slot').read_bytes())['writer'] in ('A','B')
    test('NEGATIVE 01 check-then-write: two successful writers, one value retained',a)
    def b(r):
        p=mp.Process(target=exclusive_partial,args=(r,));p.start();p.join(5);assert p.exitcode==73
        try:verify((r/'slot').read_bytes())
        except ValueError:pass
        else:raise AssertionError('partial accepted')
        try:(r/'slot').open('xb')
        except FileExistsError:pass
        else:raise AssertionError('exclusive slot not occupied')
    test('NEGATIVE 02 exclusive creation without atomic contents: killed writer leaves blocked slot',b)
    def c(r):
        p=mp.Process(target=orphan_claim,args=(r,));p.start();p.join(5);assert p.exitcode==74
        try:(r/'claim').mkdir()
        except FileExistsError:pass
        else:raise AssertionError('claim not exclusive')
        assert not (r/'claim'/'result').exists()
    test('NEGATIVE 03 exclusive mkdir without atomic owner/value: orphan claim blocks progress',c)
    def d(r):
        ps=[mp.Process(target=unique_write,args=(r,x,e(x,1,amount=10))) for x in ('A','B')]
        for p in ps:p.start()
        for p in ps:p.join(5);assert p.exitcode==0
        unique_write(r,'retry-A',e('A',1));(r/'partial.json').write_bytes(b'{')
        es,bad=events(r);assert len(es)==2 and bad==['partial.json'];assert replay(es)[0]==80
    test('PASS 04 distinct event files: two debits, exact retry dedup, partial record ignored',d)
    def f(r):
        unique_write(r,'a',e('A',1));unique_write(r,'retry',e('A',1,amount=11))
        try:events(r)
        except ValueError as ex:assert str(ex)=='ID_CONFLICT'
        else:raise AssertionError('conflict accepted')
    test('PASS 05 distinct event files: conflicting operation ID detected',f)
    def g(r):
        unique_write(r,'a',e('A',1));unique_write(r,'u',e('U',3,'undo',target='A'))
        assert replay(events(r)[0])[0]==100
        unique_write(r,'b',e('B',2,amount=20))
        result=replay(events(r)[0]);assert result[0]==70 and 'U' not in result[2]
    test('NEGATIVE 06 late event before acknowledged undo reverses its outcome',g)
    def h(r):
        unique_write(r,'a',e('A',3,amount=20));assert replay(events(r)[0])[0]==80
        unique_write(r,'r',e('R',4,'reset',100));assert replay(events(r)[0])[0]==100
        unique_write(r,'b',e('B',2,amount=15));assert replay(events(r)[0])[0]==100
        # The late debit is considered applied in replay, but its effect vanished at reset.
        assert 'B' in replay(events(r)[0])[2]
    test('NEGATIVE 07 late pre-reset debit is erased by replay; cannot acknowledge without ordering authority',h)
    def i(r):
        unique_write(r,'u',e('U',2,'update'));assert replay(events(r)[0])[1]==2
        unique_write(r,'old',e('OLD',1,amount=20,gen=1))
        balance,gen,applied=replay(events(r)[0]);assert gen==2 and balance==80 and 'OLD' in applied
    test('NEGATIVE 08 late old-generation event sorts before update and changes confirmed state',i)
    print('SUMMARY 2 positive / 6 counterexamples; no Scriptable primitive qualified')

if __name__=='__main__':main()
