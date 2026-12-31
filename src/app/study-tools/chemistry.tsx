import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Col } from '@/components/kit';
import { useToolUsed } from '@/components/studytools/parts';
import { ChemBalance } from '@/components/tools/ChemBalance';
import { ChemMolar, SUBSTANCES } from '@/components/tools/ChemMolar';
import { ChemMoles } from '@/components/tools/ChemMoles';
import { ToolPage, ToolSeg } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';

type Tab = 'balance' | 'mass' | 'moles';

export default function ChemistryScreen() {
  useToolUsed('chemistry');
  const t = useT();
  const params = useLocalSearchParams<{ formula?: string; tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'mass' || params.tab === 'moles' ? params.tab : params.formula && params.tab !== 'balance' ? 'mass' : 'balance');
  // One substance for both pages: what was weighed can then be counted.
  const [formula, setFormula] = useState(params.formula ?? SUBSTANCES[0]);
  const [trying, setTrying] = useState(false);
  const seg = (
    <ToolSeg
      label={t('tl.chem.what')}
      value={tab}
      onChange={setTab}
      items={[
        { key: 'balance', label: t('tl.chem.balance') },
        { key: 'mass', label: t('tl.chem.molar') },
        { key: 'moles', label: t('tl.chem.moles') },
      ]}
    />
  );
  if (tab === 'balance')
    return (
      <ChemBalance
        trying={trying}
        onTry={setTrying}
        footer={(body, bar) => (
          <ToolPage title={t(trying ? 'tl.chem.tryTitle' : 'tl.tool.chemistry')} onBack={trying ? () => setTrying(false) : undefined} footer={bar}>
            <Col gap={16}>
              {trying ? null : seg}
              {body}
            </Col>
          </ToolPage>
        )}
      />
    );
  return (
    <ToolPage title={t('tl.tool.chemistry')}>
      <Col gap={16}>
        {seg}
        {tab === 'mass' ? <ChemMolar formula={formula} onFormula={setFormula} onMoles={() => setTab('moles')} /> : <ChemMoles formula={formula} onFormula={setFormula} />}
      </Col>
    </ToolPage>
  );
}
