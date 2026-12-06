import { useEffect, useEffectEvent } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Badge } from '@/components/ui/mes';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/forms';
import { SelectControl } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { ApiError } from '@/services/shared/axiosClient';
import {
  MaterialTiming,
  type Configuration,
  type ImplantPiece,
} from '@/services/settings/interface';
import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { saveRecipe } from '@/services/settings/settingsApi';
import { quantity } from '@/features/resources/components/quantitySchema';
import { SettingsIcon } from './SettingsIcon';
import { panelClass } from './SettingsControls';
import { PieceStatus, recipeCounts, recipeFields } from './RecipeSummary';

const schema = z.object({
  revision: z.number().int().positive(),
  rows: z.array(
    z.object({
      step_sequence: z.number().int().min(1).max(5),
      resource_code: z.string().min(1),
      baseline_quantity: quantity.refine(
        (value) => value > 0,
        'Enter a positive quantity'
      ),
      timing: z.enum(MaterialTiming),
    })
  ),
});

export type RecipeDraft = z.input<typeof schema>;

const recipeSelectClass =
  'h-[30px] min-h-0 bg-surface px-2 py-1 text-xs font-normal';
const timingOptions = [
  { value: MaterialTiming.START, label: 'On Step Start' },
  { value: MaterialTiming.COMPLETE, label: 'On Step Complete' },
];

interface RecipeEditorProps {
  retained?: RecipeDraft;
  remember: (code: string, draft?: RecipeDraft) => void;
  data: Configuration;
  piece: ImplantPiece;
  edit: () => void;
  remove: () => void;
  saved: (text: string) => void;
}

export function RecipeEditor({
  retained,
  remember,
  data,
  piece,
  edit,
  remove,
  saved,
}: RecipeEditorProps) {
  const mutation = useSettingsMutation(saveRecipe);
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    control,
    setError,
    formState: { errors, isDirty },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: retained ?? {
      revision: piece.revision,
      rows: recipeFields(piece.recipe, data.pools),
    },
  });
  const {
    fields,
    append,
    remove: removeRow,
    replace,
  } = useFieldArray({ control, name: 'rows' });
  const draft = useWatch({ control, name: 'rows' });
  const counts = recipeCounts(draft);
  const rememberOnLeave = useEffectEvent(() => {
    if (isDirty) remember(piece.code, getValues());
  });
  useEffect(() => () => rememberOnLeave(), []);

  const pools = new Map(data.pools.map((pool) => [pool.code, pool]));
  const reload = () => {
    remember(piece.code);
    reset({
      revision: piece.revision,
      rows: recipeFields(piece.recipe, data.pools),
    });
    mutation.reset();
  };
  useEffect(() => {
    if (!retained && !isDirty && getValues('revision') !== piece.revision) {
      reset({
        revision: piece.revision,
        rows: recipeFields(piece.recipe, data.pools),
      });
    }
  }, [
    retained,
    isDirty,
    reset,
    getValues,
    piece.revision,
    piece.recipe,
    data.pools,
  ]);
  const submit = handleSubmit(({ rows, revision }) => {
    for (const [i, row] of rows.entries()) {
      if (
        pools.get(row.resource_code)?.unit === 'units' &&
        !Number.isInteger(row.baseline_quantity)
      ) {
        setError(`rows.${i}.baseline_quantity`, {
          message: 'Enter a whole number of units',
        });
        return;
      }
    }
    mutation.mutate(
      { code: piece.code, revision, rows },
      {
        onSuccess: (result) => {
          remember(piece.code);
          reset({
            revision: result.revision,
            rows: recipeFields(rows, data.pools),
          });
          saved(`Saved step recipe for ${piece.name}`);
        },
      }
    );
  });
  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4">
      <div className={cn(panelClass, 'grid gap-2 px-4 py-2')}>
        <div>
          <div className="flex flex-wrap items-center gap-1">
            <h2 className="text-xl leading-7 tracking-[-0.2px]">
              {piece.name}
            </h2>
            <PieceStatus active={piece.is_active} />
            <Button size="small" variant="outline" onClick={edit}>
              <SettingsIcon name="rename" />
              Rename
            </Button>
            <Button
              size="small"
              variant="outline"
              className="size-7 p-0"
              onClick={remove}
              aria-label={`Delete ${piece.name}`}
            >
              <SettingsIcon name="delete" />
            </Button>
          </div>
          <p className="mt-0.5 font-mono text-[11px] leading-4 text-muted">
            {counts.materials} materials across {counts.steps} active steps ·
            Auto-deducted from Material Pools
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <SelectControl
            className={cn(recipeSelectClass, 'h-7 w-[203px] font-semibold')}
            aria-label="Copy recipe from another implant piece"
            placeholder="Copy from…"
            value=""
            disabled={mutation.isPending || data.pieces.length < 2}
            options={data.pieces
              .filter((item) => item.code !== piece.code)
              .map((item) => ({ value: item.code, label: item.name }))}
            onValueChange={(code) => {
              const source = data.pieces.find((item) => item.code === code);
              if (source) replace(recipeFields(source.recipe, data.pools));
            }}
          />
          <Button
            type="submit"
            size="small"
            className="min-h-7 px-4"
            disabled={mutation.isPending}
          >
            <SettingsIcon name="save" />
            Save Recipe
          </Button>
        </div>
        {piece.is_active &&
          !draft.some(
            (row) => row.step_sequence === 5 && row.resource_code === 'UDI_KIT'
          ) && (
            <p className="text-xs text-muted">
              Add a UDI kit to step 5 and save the recipe to make this piece
              available for new orders.
            </p>
          )}
        <FormError error={mutation.error} />
        {mutation.error instanceof ApiError &&
          mutation.error.code === 'stale_recipe' && (
            <Button size="small" variant="outline" onClick={reload}>
              Reload saved recipe
            </Button>
          )}
      </div>
      <fieldset disabled={mutation.isPending} className="grid min-w-0 gap-2">
        {data.steps.map((step) => {
          const seq = step.sequence_number;
          const indices = fields.flatMap((row, i) =>
            row.step_sequence === seq ? [i] : []
          );
          const used = new Set(indices.map((i) => draft[i]?.resource_code));
          const available = data.pools.find((pool) => !used.has(pool.code));
          return (
            <section
              key={seq}
              className={panelClass}
              aria-label={`Step ${seq} recipe`}
            >
              <header className="flex min-h-[46px] flex-wrap items-center gap-1 border-b border-line bg-surface px-4 py-2">
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full bg-slate-100 font-mono text-xs',
                    { 'bg-blue-soft text-sky-900': indices.length > 0 }
                  )}
                >
                  {seq}
                </span>
                <h3>
                  {step.code === 'post-process' ? 'Post-Processing' : step.name}
                </h3>
                <Badge tone={indices.length ? 'green' : 'neutral'}>
                  {indices.length
                    ? `${indices.length} Material${indices.length === 1 ? '' : 's'}`
                    : 'No Material'}
                </Badge>
                <Button
                  size="small"
                  variant="outline"
                  className="ml-auto text-primary"
                  disabled={!available}
                  onClick={() => {
                    if (available)
                      append({
                        step_sequence: seq,
                        resource_code: available.code,
                        baseline_quantity: 1,
                        timing: MaterialTiming.START,
                      });
                  }}
                >
                  <SettingsIcon name="add-material" />
                  Add Material
                </Button>
              </header>
              {indices.length ? (
                <div className="grid gap-1 p-2">
                  {indices.map((i, position) => {
                    const row = draft[i] ?? fields[i];
                    const unit = pools.get(row.resource_code)?.unit;
                    const error = errors.rows?.[i]?.baseline_quantity?.message;
                    return (
                      <div
                        key={fields[i].id}
                        className="grid grid-cols-[minmax(0,1.255fr)_minmax(0,1fr)_minmax(78px,.49fr)_minmax(32px,.236fr)] items-center gap-1 compact:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_82px_32px] mobile:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                      >
                        <Controller
                          control={control}
                          name={`rows.${i}.resource_code`}
                          render={({ field }) => (
                            <SelectControl
                              aria-label={`Step ${seq} material ${position + 1}`}
                              className={recipeSelectClass}
                              options={data.pools.map((pool) => ({
                                value: pool.code,
                                label: `${pool.name} (${pool.unit})`,
                                disabled:
                                  pool.code !== field.value &&
                                  used.has(pool.code),
                              }))}
                              value={field.value}
                              onValueChange={field.onChange}
                              onBlur={field.onBlur}
                              ref={field.ref}
                              disabled={mutation.isPending}
                            />
                          )}
                        />
                        <Controller
                          control={control}
                          name={`rows.${i}.timing`}
                          render={({ field }) => (
                            <SelectControl
                              aria-label={`Timing for ${pools.get(row.resource_code)?.name}`}
                              className={recipeSelectClass}
                              options={timingOptions}
                              value={field.value}
                              onValueChange={field.onChange}
                              onBlur={field.onBlur}
                              ref={field.ref}
                              disabled={mutation.isPending}
                            />
                          )}
                        />
                        <label className="flex min-w-0 items-center gap-1 font-mono text-xs">
                          <input
                            type="number"
                            aria-label={`Quantity for ${pools.get(row.resource_code)?.name}`}
                            className="h-[30px] w-full min-w-0 rounded-md border border-line bg-surface px-2 text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                            step={unit === 'units' ? 1 : 0.01}
                            min={unit === 'units' ? 1 : 0.01}
                            {...register(`rows.${i}.baseline_quantity`)}
                          />
                          {unit === 'units' ? 'u' : 'g'}
                        </label>
                        <Button
                          aria-label={`Remove ${pools.get(row.resource_code)?.name} from step ${seq}`}
                          size="small"
                          variant="outline"
                          className="size-8 justify-self-end bg-surface p-0"
                          onClick={() => removeRow(i)}
                        >
                          <SettingsIcon name="remove" />
                        </Button>
                        {error && (
                          <small
                            role="alert"
                            className="col-span-full text-danger"
                          >
                            {error}
                          </small>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="px-4 py-3 text-xs leading-5 text-muted">
                  No material consumed at this step.
                </p>
              )}
            </section>
          );
        })}
      </fieldset>
    </form>
  );
}
