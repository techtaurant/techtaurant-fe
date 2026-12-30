import { QueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization';
import { getMeQueryKey } from '@/entities/user';
import type { OrganizationResponse } from '@/shared/api/generated';

export const reply = (status: number, code = status, data?: OrganizationResponse) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: code, data, message: '' }),
  }) as Response;

export function mockJoinRequest(organization: OrganizationResponse, loggedIn = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: loggedIn ? { id: 'me' } : null });
  client.setQueryData(getOrganizationQueryKey(organization.id), { data: organization });

  const read = jest.fn(async () => reply(200, 200, organization));
  const send = jest.fn<Promise<Response>, [unknown]>().mockResolvedValue(reply(201));
  const cancel = jest.fn(async () => reply(204));
  const path = `/api/organizations/${organization.id}/join-requests`;
  global.fetch = async (url, init) => {
    const pathname = new URL(String(url)).pathname;
    if (init?.method === 'GET' && pathname === `/open-api/organizations/${organization.id}`) return read();
    if (init?.method === 'POST' && pathname === path) return send(init.body ? JSON.parse(String(init.body)) : {});
    if (init?.method === 'DELETE' && pathname === path + '/me') return cancel();
    throw new Error(`뜻밖의 요청: ${init?.method} ${pathname}`);
  };

  return { client, read, send, cancel };
}
