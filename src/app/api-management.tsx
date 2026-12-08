import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { ChipRow, Empty, ExploreScreen, ListSkeleton, Problem, openLink } from '@/components/edu/parts';
import { Btn, Col, Grid, KCard, KPill, LinkBtn, Ms, Note, Row, T, Toggle, K, kp } from '@/components/kit';
import { AdminError, STATUS_LOOK, ago, loadReport, setProvider, testProvider, type AdminReport, type TestResult } from '@/edu/admin';
import type { ProviderReport } from '@/edu/types';

type Filter = 'all' | 'problems' | 'off';
const NEEDS_LOOK = new Set(['ERROR', 'RATE LIMITED', 'NOT CONFIGURED']);

function ProviderCard({ report, busy, test, onToggle, onTest }: { report: ProviderReport; busy: boolean; test: TestResult | 'running' | undefined; onToggle: (on: boolean) => void; onTest: () => void }) {
  const p = kp();
  const look = STATUS_LOOK[report.status] ?? STATUS_LOOK.ERROR;
  const s = report.stats;
  const library = report.category === 'LIBRARY';
  return (
    <KCard flat style={{ gap: 10 }}>
      <Row gap={10} between top>
        <Col gap={4} f1>
          <T k="h3">{report.name}</T>
          <T k="sm" color={p.sub}>
            {report.area}
          </T>
          <View style={{ flexDirection: 'row' }}>
            <KPill label={report.status} tone={look.tone} />
          </View>
        </Col>
        {!library ? <Toggle on={report.enabled} disabled={busy} onChange={onToggle} label={`${report.name}: switched ${report.enabled ? 'on' : 'off'}`} /> : null}
      </Row>
      <T k="sm" color={p.sub}>
        {look.meaning}
      </T>
      {report.note ? <T k="sm">{report.note}</T> : null}

      {!library ? (
        <T k="sm" size={12} lh={17} color={p.mute} accessibilityLabel={`${s.requests} requests, ${s.ok} good, ${s.errors} failed, ${s.rateLimited} slowed down, ${s.cacheHits} answered from the cache. Last good answer ${ago(s.lastOkAt)}.`}>
          {s.requests} requests · {s.ok} good · {s.errors} failed · {s.rateLimited} slowed · {s.cacheHits} from cache{'\n'}Last good answer: {ago(s.lastOkAt)}
        </T>
      ) : null}
      {s.lastError ? (
        <View style={{ padding: 10, borderRadius: 12, backgroundColor: p.track, gap: 2 }}>
          <T k="tag" color={K.rose}>
            Last error · {ago(s.lastErrorAt)}
          </T>
          <T k="sm" selectable>
            {s.lastError}
          </T>
        </View>
      ) : null}

      {report.env.length > 0 ? (
        <Col gap={4}>
          {report.env.map((variable) => (
            <Row key={variable.name} gap={8}>
              <Ms name={variable.set ? 'check_circle' : variable.required ? 'error' : 'radio_button_unchecked'} fill={variable.set} size={18} color={variable.set ? K.mint : variable.required ? K.rose : p.mute} />
              <T k="sm" style={{ flex: 1 }} accessibilityLabel={`${variable.name}: ${variable.set ? 'set' : 'not set'}, ${variable.required ? 'required' : 'optional'}`}>
                {variable.name} · {variable.set ? 'set' : 'not set'} · {variable.required ? 'required' : 'optional'}
              </T>
            </Row>
          ))}
        </Col>
      ) : null}

      <T k="sm" size={12} lh={16} color={p.mute}>
        Licence: {report.licence}
      </T>
      {test && test !== 'running' ? (
        <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Ms name={test.ok ? 'check_circle' : 'cancel'} fill size={20} color={test.ok ? K.mint : K.rose} />
          <T k="sm" w="700" style={{ flex: 1 }}>
            {test.ok ? `It answered in ${(test.ms / 1000).toFixed(1)} s.` : test.message || 'It did not answer.'}
          </T>
        </View>
      ) : null}
      <Row gap={10} between>
        {report.canTest ? <Btn sm tone="soft" icon="network_check" label={test === 'running' ? 'Testing…' : 'Test connection'} disabled={test === 'running' || !report.enabled} onPress={onTest} /> : <View />}
        <LinkBtn label="Documentation" trailingIcon="open_in_new" onPress={() => openLink(report.docs)} />
      </Row>
    </KCard>
  );
}

/**
 * API Management, for the owner: every outside source the Explore area uses, whether it is working, a switch to turn it
 * off, a real connection test, its last error and its usage. Keys are never shown: only whether each one is set.
 */
export default function ApiManagementScreen() {
  const p = kp();
  const [report, setReport] = useState<AdminReport | null>(null);
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, TestResult | 'running'>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      setReport(await loadReport());
      setProblem(null);
    } catch (error) {
      const status = error instanceof AdminError ? error.status : 0;
      setProblem({ code: status === 403 || status === 401 ? 'disabled' : status === 0 ? 'offline' : 'failed', message: error instanceof AdminError ? error.message : 'No connection to the server. Check your internet and try again.' });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (id: string, enabled: boolean) => {
    setBusy(id);
    setNotice(null);
    try {
      await setProvider(id, enabled);
      await load(true);
    } catch (error) {
      setNotice(error instanceof AdminError ? error.message : 'The switch could not be saved.');
    } finally {
      setBusy(null);
    }
  };
  const test = async (id: string) => {
    setTests((all) => ({ ...all, [id]: 'running' }));
    try {
      const result = await testProvider(id);
      setTests((all) => ({ ...all, [id]: result }));
    } catch (error) {
      setTests((all) => ({ ...all, [id]: { ok: false, ms: 0, message: error instanceof AdminError ? error.message : 'No connection to the server.' } }));
    }
    void load(true);
  };

  const providers = report?.providers ?? [];
  const count = (wanted: (r: ProviderReport) => boolean) => providers.filter(wanted).length;
  const shown = providers.filter((r) => (filter === 'problems' ? NEEDS_LOOK.has(r.status) : filter === 'off' ? r.status === 'DISABLED' : true));

  return (
    <ExploreScreen title="API Management">
      {loading && !report ? <ListSkeleton picture={false} /> : null}
      {problem && !report ? <Problem error={problem} onRetry={() => void load()} /> : null}
      {report ? (
        <>
          <Grid cols={3}>
            {[
              ['Working', count((r) => r.status === 'CONNECTED' || r.status === 'READY' || r.status === 'BUILT IN'), K.mint],
              ['Need a look', count((r) => NEEDS_LOOK.has(r.status)), K.rose],
              ['Switched off', count((r) => r.status === 'DISABLED'), p.sub],
            ].map(([label, value, colour]) => (
              <KCard key={label as string} tight flat style={{ alignItems: 'center' }}>
                <T k="h2" color={colour as string}>
                  {value}
                </T>
                <T k="tag" color={p.sub} center>
                  {label}
                </T>
              </KCard>
            ))}
          </Grid>
          {!report.persisted ? <Note icon="database">The switches and counts are not saved yet: they reset when the server restarts. Run the database file 0025_edu.sql in Supabase to keep them.</Note> : null}
          {notice ? <Note icon="error">{notice}</Note> : null}
          <Row gap={10} between>
            <T k="sm" color={p.sub} style={{ flex: 1 }}>
              {providers.length} sources{report.cached !== null ? ` · ${report.cached} answers kept in the cache` : ''}
            </T>
            <Btn sm tone="soft" icon="refresh" label="Refresh" onPress={() => void load(true)} />
          </Row>
          <ChipRow
            label="Which sources to show"
            value={filter}
            onChange={setFilter}
            items={[
              { key: 'all', label: 'All' },
              { key: 'problems', label: 'Need a look' },
              { key: 'off', label: 'Switched off' },
            ]}
          />
          {shown.length === 0 ? <Empty icon="task_alt" title="Nothing here" body={filter === 'problems' ? 'No source needs a look right now.' : 'No source is switched off.'} /> : null}
          <Col gap={12}>
            {shown.map((item) => (
              <ProviderCard key={item.id} report={item} busy={busy === item.id} test={tests[item.id]} onToggle={(on) => void toggle(item.id, on)} onTest={() => void test(item.id)} />
            ))}
          </Col>
          <Note icon="key">Keys live only in the server settings (environment variables). This page shows whether each one is set, never its value.</Note>
        </>
      ) : null}
    </ExploreScreen>
  );
}
