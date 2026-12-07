'use client';

import { useEffect, useState, type KeyboardEvent } from 'react';
import { PageHeading, QueryMessage } from '@/components/ui/mes';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useSettingsQuery } from '@/services/settings/query/useSettingsQuery';
import type {
  ImplantPiece,
  MaterialPool,
  Station,
} from '@/services/settings/interface';
import { SettingsIcon } from './SettingsIcon';
import type { RecipeDraft } from './RecipeEditor';
import { ImplantRecipes } from './ImplantRecipes';
import { StationsTable } from './StationsTable';
import { MaterialPoolsTable } from './MaterialPoolsTable';
import { PieceDialog } from './PieceDialog';
import { PoolDialog } from './PoolDialog';
import { StationDialog } from './StationDialog';
import { DeleteDialog } from './DeleteDialog';

const tabs = [
  {
    key: 'pieces',
    title: 'Implant Recipes (Steps 1–5)',
    add: 'Add Implant Piece',
  },
  { key: 'stations', title: 'Stations (Steps 1–5)', add: 'Add Station' },
  { key: 'pools', title: 'Material Pools', add: 'Add Material Pool' },
] as const;
type Tab = (typeof tabs)[number]['key'];
type Dialog =
  | { type: 'pieces'; item?: ImplantPiece }
  | { type: 'stations'; item?: Station }
  | { type: 'pools'; item?: MaterialPool }
  | { type: 'delete'; collection: Tab; key: string | number; name: string };

export function SettingsWorkspace() {
  const query = useSettingsQuery();
  const [tab, setTab] = useState<Tab>('pieces');
  const [drafts, setDrafts] = useState<Record<string, RecipeDraft | undefined>>(
    {}
  );
  function remember(code: string, draft?: RecipeDraft) {
    setDrafts((previous) => ({ ...previous, [code]: draft }));
  }
  const [selection, select] = useState<string>();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, notify] = useState<{ text: string } | null>(null);
  const close = () => setDialog(null);
  const saved = (text: string) => notify({ text });
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const currentTab = tabs.find((item) => item.key === tab)!;
  const data = query.data;
  function tabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Record<string, number> = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(tabs[next].key);
    document.getElementById(`settings-tab-${tabs[next].key}`)?.focus();
  }
  return (
    <section className="grid min-h-[calc(100dvh-64px)] min-w-0 content-start gap-4 bg-surface [&_h1]:tracking-[-0.25px] p-6 mobile:px-3 mobile:py-4">
      <PageHeading
        title="Settings & Configuration"
        subtitle="Customize step-by-step material recipes per implant piece, manage manufacturing stations, and set material pool thresholds."
      >
        <Button
          variant="outline"
          className="min-h-[38px] self-end border-primary text-primary"
          disabled={!data}
          onClick={() => setDialog({ type: tab })}
        >
          <SettingsIcon name="add-section" />
          {currentTab.add}
        </Button>
      </PageHeading>
      <div
        role="tablist"
        aria-label="Configuration sections"
        className="flex gap-1 overflow-x-auto border-b border-line pb-1"
      >
        {tabs.map((item, i) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`settings-tab-${item.key}`}
            aria-selected={tab === item.key}
            aria-controls={`settings-panel-${item.key}`}
            tabIndex={tab === item.key ? 0 : -1}
            onKeyDown={(event) => tabKey(event, i)}
            onClick={() => setTab(item.key)}
            className={cn(
              'h-8 shrink-0 rounded-md px-4 text-xs tracking-[0.2px] font-semibold text-muted hover:bg-blue-soft',
              { 'bg-blue-soft text-sky-900': tab === item.key }
            )}
          >
            {item.title}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`settings-panel-${tab}`}
        aria-labelledby={`settings-tab-${tab}`}
        className="min-w-0"
      >
        {!data && (
          <QueryMessage
            error={query.error}
            retry={() => void query.refetch()}
          />
        )}
        {data && tab === 'pieces' && (
          <ImplantRecipes
            data={data}
            selected={selection}
            drafts={drafts}
            remember={remember}
            select={select}
            saved={saved}
            edit={(item) => setDialog({ type: 'pieces', item })}
            remove={(piece) =>
              setDialog({
                type: 'delete',
                collection: 'pieces',
                key: piece.code,
                name: piece.name,
              })
            }
          />
        )}
        {data && tab === 'stations' && (
          <StationsTable
            data={data}
            edit={(item) => setDialog({ type: 'stations', item })}
            remove={(item) =>
              setDialog({
                type: 'delete',
                collection: 'stations',
                key: item.id,
                name: item.code,
              })
            }
          />
        )}
        {data && tab === 'pools' && (
          <MaterialPoolsTable
            pools={data.pools}
            edit={(item) => setDialog({ type: 'pools', item })}
            remove={(item) =>
              setDialog({
                type: 'delete',
                collection: 'pools',
                key: item.code,
                name: item.name,
              })
            }
          />
        )}
      </div>
      {dialog?.type === 'pieces' && (
        <PieceDialog
          item={dialog.item}
          close={close}
          saved={(code) => {
            select(code);
            close();
          }}
        />
      )}
      {dialog?.type === 'stations' && data && (
        <StationDialog item={dialog.item} steps={data.steps} close={close} />
      )}
      {dialog?.type === 'pools' && (
        <PoolDialog item={dialog.item} close={close} />
      )}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          collection={dialog.collection}
          recordKey={dialog.key}
          name={dialog.name}
          close={close}
        />
      )}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-6 z-10 flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <SettingsIcon name="saved" />
          {notice.text}
        </div>
      )}
    </section>
  );
}
