"""Long-file coverage for desktop telemetry, without any real Codex responses."""
import json
import unittest
from unittest.mock import patch
import test_ledger
from test_tokens import NOW, line, counts, reading
import telemetry


def record(j):
    return reading(90-j, counts(100*j, 70*j, 10*j), counts(100, 70, 10))


class LongHistory(unittest.TestCase):
    def setUp(self):
        c = self.c = test_ledger.TestLedger()
        c.setUp()
        self.addCleanup(c.doCleanups)
        for obj, key, value in [(telemetry, 'BATCH', 4096),
                                (telemetry.time, 'time', lambda: NOW)]:
            p = patch.object(obj, key, value)
            p.start()
            self.addCleanup(p.stop)
        self.head = line(100, 'session_meta', id=c.tid) + line(
            99, 'turn_context', turn_id=c.turn, model='gpt-6.3-astra', effort='high')
        c.path.write_bytes(self.head + line(98, 'response_item', text='PRIVATE-STUFF')
                           + b''.join(record(j) for j in range(1, 81)))
        self.ledger = c.ledger

    def drain(self, page, scope='1'):
        published = []
        with patch.object(telemetry, 'threads', side_effect=AssertionError):
            for _ in range(30):
                if not page['backfill']:
                    self.assertIn('events', page)
                    self.assertNotIn('PRIVATE-STUFF', json.dumps(page))
                    return page, published
                page = self.ledger.pulse(scope)
                self.assertNotIn('stale', page)
                self.assertLessEqual(page['bytesRead'], 4096 + 1024)
                if page.get('same'):
                    self.assertNotIn('events', page)
                else:
                    self.assertNotIn('PRIVATE-STUFF', json.dumps(page))
                    published.append(len(page['events']))
        self.fail('unbounded pagination')

    def test_tail_then_single_promotion(self):
        initial = self.c.read()
        self.assertGreater(len(initial['events']), 0)
        self.assertLess(len(initial['events']), 80)
        self.assertTrue(initial['backfill'])
        self.assertEqual(initial['events'][0][2], '')
        page, published = self.drain(initial)
        self.assertEqual(published, [80])
        self.assertEqual(len({e[0] for e in page['events']}), 80)
        self.assertTrue(all(e[2:6] == ['gpt-6.3-astra', 100, 70, 10] for e in page['events']))
        self.assertEqual(page['skipped'], 0)
        self.assertTrue(self.ledger.pulse('1')['same'])
        self.assertEqual(self.c.read()['bytesRead'], 0)

    def test_append_and_partial(self):
        self.c.read()
        self.assertTrue(self.ledger.pulse('1')['same'])
        with self.c.path.open('ab') as f:
            f.write(record(81) + record(82)[:-30])
        progress = self.ledger.pulse('1')
        self.assertEqual(progress['events'][0][0], NOW-9)
        page, _ = self.drain(progress)
        self.assertEqual(len(page['events']), 81)
        with self.c.path.open('ab') as f:
            f.write(record(82)[-30:])
        new = self.ledger.pulse('1')
        self.assertEqual(len(new['events']), 82)
        self.assertEqual(new['bytesRead'], len(record(82)))
        self.assertEqual(new['events'][0][2], 'gpt-6.3-astra')
        self.assertEqual(sum(x[3] for x in new['events']), 8200)

    def test_truncate_or_replace(self):
        for replace in [False, True]:
            self.setUpLong()
            if replace:
                other = self.c.path.with_suffix('.tmp')
                other.write_bytes(self.head + record(1))
                other.replace(self.c.path)
            else:
                self.c.path.write_bytes(self.head + record(1))
            new = self.ledger.pulse('1')
            self.assertFalse(new['backfill'])
            self.assertEqual(len(new['events']), 1)
            self.assertFalse(self.ledger.history)

    def setUpLong(self):
        self.c.path.write_bytes(self.head + b''.join(record(j) for j in range(1, 81)))
        self.assertTrue(self.c.read()['backfill'])
        self.assertTrue(self.ledger.pulse('1')['same'])

    def test_scope_change(self):
        self.setUpLong()
        self.c.rows = []
        self.assertTrue(self.ledger.pulse('2')['stale'])
        new = self.c.read('2')
        self.assertEqual(new['events'], [])
        self.assertFalse(new['backfill'])
        self.assertFalse(self.ledger.history)
        self.assertFalse(self.ledger.states)
        self.assertTrue(self.ledger.pulse('1')['stale'])

    def test_history_cap(self):
        with patch.object(telemetry, 'HISTORY_LIMIT', 12100):
            initial = self.c.read()
            page, _ = self.drain(initial)
        self.assertGreater(len(page['events']), len(initial['events']))
        self.assertLess(len(page['events']), 80)
        self.assertTrue(page['skipped'])
        self.assertEqual(page['events'][0][0], NOW-10)
        self.assertTrue(self.ledger.pulse('1')['same'])


if __name__ == '__main__':
    unittest.main()
