import type { ApiGet } from '@/services/shared/interface';
import type { Configuration } from './interface';
import {
  deleteAsOperator,
  patchAsOperator,
  postAsOperator,
} from '@/services/shared/axiosClient';
import type {
  PieceInput,
  PoolInput,
  RecipeRow,
  StationInput,
} from './interface';

async function save<Response>(
  collection: string,
  input: unknown,
  key?: string | number
) {
  const path = `settings/${collection}/`;
  const result =
    key === undefined
      ? await postAsOperator<Response>(path, input)
      : await patchAsOperator<Response>(`${path}${key}/`, input);
  return result.data;
}

export const savePiece = ({
  values,
  key,
}: {
  values: PieceInput;
  key?: string;
}) => save<{ code: string }>('pieces', values, key);

export const saveStation = ({
  values,
  key,
}: {
  values: StationInput;
  key?: number;
}) => save<{ id: number }>('stations', values, key);

export const savePool = ({
  values,
  key,
}: {
  values: PoolInput;
  key?: string;
}) => save<{ code: string }>('pools', values, key);

export const saveRecipe = async ({
  code,
  revision,
  rows,
}: {
  code: string;
  revision: number;
  rows: RecipeRow[];
}) =>
  (
    await patchAsOperator<{ revision: number }>(
      `settings/pieces/${code}/recipe/`,
      { revision, rows }
    )
  ).data;

export const deleteSetting = ({
  collection,
  key,
}: {
  collection: 'pieces' | 'stations' | 'pools';
  key: string | number;
}) => deleteAsOperator(`settings/${collection}/${key}/`);

export const getSettings = (get: ApiGet, signal: AbortSignal) =>
  get<Configuration>('settings/', { signal });
