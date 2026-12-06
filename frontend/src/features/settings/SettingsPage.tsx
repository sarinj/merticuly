import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { makeQueryClient } from '@/services/shared/queryClient';
import { serverFetch } from '@/services/shared/serverFetch';
import { settingsQuery } from '@/services/settings/query/settingsQuery';
import { SettingsWorkspace } from './components/SettingsWorkspace';

export async function SettingsPage() {
  const client = makeQueryClient();
  await client.prefetchQuery(settingsQuery(serverFetch));
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <SettingsWorkspace />
    </HydrationBoundary>
  );
}
