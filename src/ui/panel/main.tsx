import { useState } from 'react';
import { Settings as SettingsIcon } from 'lucide-react';
import { mount } from '../mount';
import { Analytics } from './Analytics';
import { Library } from './Library';

const TABS = { analytics: 'Phân tích kênh', library: 'Thư viện' } as const;
type Tab = keyof typeof TABS;

function Panel() {
  const [tab, setTab] = useState<Tab>('analytics');
  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center border-b border-line bg-surface pr-2 pl-2">
        <div role="tablist" className="flex flex-1">
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <button
              key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className="-mb-px border-b-2 border-transparent px-2.5 py-2.5 font-medium text-muted hover:text-ink aria-selected:border-accent aria-selected:text-ink"
            >
              {TABS[key]}
            </button>
          ))}
        </div>
        <button className="icon-btn" title="Cài đặt" aria-label="Cài đặt" onClick={() => chrome.runtime.openOptionsPage()}>
          <SettingsIcon size={16} />
        </button>
      </header>
      <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{tab === 'analytics' ? <Analytics /> : <Library />}</main>
    </div>
  );
}

mount(<Panel />);
