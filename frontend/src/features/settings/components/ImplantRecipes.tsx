import { recipeCounts, PieceStatus } from './RecipeSummary';
import { cn } from '@/lib/utils';
import type {
  Configuration,
  ImplantPiece,
} from '@/services/settings/interface';
import { panelClass } from './SettingsControls';
import { RecipeEditor, type RecipeDraft } from './RecipeEditor';

interface ImplantRecipesProps {
  drafts: Record<string, RecipeDraft | undefined>;
  remember: (code: string, draft?: RecipeDraft) => void;
  data: Configuration;
  selected?: string;
  select: (code: string) => void;
  edit: (piece: ImplantPiece) => void;
  remove: (piece: ImplantPiece) => void;
  saved: (text: string) => void;
}
export function ImplantRecipes({
  drafts,
  remember,
  data,
  selected,
  select,
  edit,
  remove,
  saved,
}: ImplantRecipesProps) {
  const piece =
    data.pieces.find((item) => item.code === selected) ?? data.pieces[0];
  return (
    <div className="grid grid-cols-[minmax(225px,320px)_minmax(0,1fr)] items-start gap-4 compact:grid-cols-[230px_minmax(0,1fr)] mobile:grid-cols-1">
      <aside className={panelClass} aria-label="Implant pieces">
        <div className="flex min-h-[52px] items-center justify-between gap-2 bg-surface px-4 py-2">
          <div>
            <h3>Implant Pieces</h3>
            <p className="text-xs text-muted">
              Select a piece to customize Steps 1–5
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px]">
            {data.pieces.length}
          </span>
        </div>
        {data.pieces.map((item) => {
          const counts = recipeCounts(item.recipe);
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => select(item.code)}
              aria-pressed={piece?.code === item.code}
              className={cn(
                'relative flex min-h-[55px] w-full items-start justify-between gap-1 border-l-4 border-t border-line px-4 py-2 text-left hover:bg-surface',
                {
                  'border-l-primary bg-sky-50': item.code === piece?.code,
                }
              )}
            >
              <span>
                <strong className="block text-sm font-semibold">
                  {item.name}
                </strong>
                <span className="block font-mono text-[11px] leading-4 text-muted">
                  {counts.steps} steps · {counts.materials} materials
                </span>
              </span>
              <PieceStatus active={item.is_active} />
            </button>
          );
        })}
      </aside>
      {piece ? (
        <RecipeEditor
          key={piece.code}
          piece={piece}
          retained={drafts[piece.code]}
          remember={remember}
          data={data}
          edit={() => edit(piece)}
          remove={() => remove(piece)}
          saved={saved}
        />
      ) : (
        <p className={cn(panelClass, 'p-4 text-muted')}>
          Add an implant piece to configure its five-step recipe.
        </p>
      )}
    </div>
  );
}
