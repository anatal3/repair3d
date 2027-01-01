#!/usr/bin/env python3
"""Print the result matrix from results/*.json (P=pass, p=partial, F=fail, -=no interface, E=error, ?=inconclusive, .=not run)."""
import glob, json, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results"))
ids = ['T1','T2','T3','T4a','T4b','T5a','T5b','T6a','T6b','T6c','T7','T8','T9','T10a','T10b','T10c','T11']
sym = {'PASS':'P','FAIL':'F','PARTIAL':'p','NO_INTERFACE':'-','ERROR':'E','INCONCLUSIVE':'?'}
detail = len(sys.argv) > 1
print('impl'.ljust(27), ' '.join(i.ljust(4) for i in ids), 'rssMB  T7s  total_s')
for f in sorted(glob.glob('S-*.json')):
    if 'mocknet' in f: continue
    if any(x in f for x in ('default-config', 'no-pd')): continue
    d = json.load(open(f)); t = {x['id']: x for x in d['tests']}
    print(f[2:-5].ljust(27), ' '.join(sym.get(t.get(i, {}).get('verdict'), '.').ljust(4) for i in ids), str(d.get('daemon_rss_mb') or d.get('max_rss_mb_children')).ljust(6),
          str(t.get('T7', {}).get('time_to_first_result_s', '')).ljust(6), d['total_seconds'], '' if d['start'].get('ok') else 'START-FAILED: ' + str(d['start'].get('error'))[:80])
    if detail:
        for x in d['tests']:
            if x['verdict'] != 'PASS': print('     ', x['id'], x['verdict'], '| got:', str(x.get('got'))[:150], '|', str(x.get('note', ''))[:90], '| raw:', str(x.get('raw', ''))[:int(sys.argv[1])])
        e = d['egress_T12']
        names = {k: v for k, v in e['non_mock_names_resolved'].items()}
        print('      egress: resolvers', e['dns_resolvers_asked'], '| names(%d)' % len(names), dict(list(names.items())[:14]), '| outside-mock', dict(list(e['connection_attempts_outside_mock'].items())[:14]))
