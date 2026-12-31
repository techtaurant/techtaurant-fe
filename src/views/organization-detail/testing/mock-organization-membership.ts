import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import type { UserOrganizationResponse } from '@/shared/api/generated';

export const admin = createOrganization({ viewerRole: 'ADMIN', memberCount: 2 });
export const member = createOrganization({ viewerRole: 'MEMBER', memberCount: 2 });
export const viewerId = 'reader';
export const lastAdmin = [createOrganizationMember(viewerId, 'ADMIN'), createOrganizationMember('other', 'MEMBER')];
export const otherAdmin = createOrganizationMember('other', 'ADMIN');

export const listReply = <T>(data: T[]): Response =>
  Object.assign(reply(200), { json: async () => ({ status: 200, data, message: '' }) });

export function mockOrganizationMembership(organization = member) {
  const { client, read } = mockJoinRequest(organization);
  client.setQueryData(getMeQueryKey(), { data: { id: viewerId } });
  const fallback = global.fetch;
  const { id, name, viewerRole: role } = organization;
  if (!role) throw new Error('나가기 테스트는 조직 멤버로 시작합니다.');
  const initialMembers = [createOrganizationMember(viewerId, role), otherAdmin];
  const members = jest.fn(async () => listReply(initialMembers));
  const series = jest.fn(async () => listReply([]));
  const organizations = jest.fn(async () => listReply<UserOrganizationResponse>([{ id, name, role }]));
  const leave = jest.fn<Promise<Response>, [string]>().mockResolvedValue(reply(204));
  global.fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    if (init?.method === 'DELETE') return leave(path);
    if (init?.method === 'GET') {
      if (path === `/open-api/organizations/${id}/members`) return members();
      if (path === `/open-api/organizations/${id}/series`) return series();
      if (path === `/open-api/users/${viewerId}/organizations`) return organizations();
      if (path === '/api/users/me/organization-invites') return listReply([]);
    }
    return fallback(url, init);
  };
  return { client, read, members, series, organizations, leave };
}
