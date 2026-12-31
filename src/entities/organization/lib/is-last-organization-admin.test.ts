import { isLastOrganizationAdmin } from '@/entities/organization/lib/is-last-organization-admin';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';

const admin = createOrganizationMember('me', 'ADMIN');
const otherAdmin = createOrganizationMember('other', 'ADMIN');
const member = createOrganizationMember('reader', 'MEMBER');

it.each([
  ['일반 멤버가 있어도 나만 관리자라면 마지막 관리자다', [member, admin], 'me', true],
  ['다른 관리자도 있으면 마지막 관리자가 아니다', [admin, otherAdmin], 'me', false],
  ['관리자가 한 명이어도 내가 일반 멤버라면 마지막 관리자가 아니다', [otherAdmin, member], 'reader', false],
] as const)('%s', (_, members, userId, expected) => {
  expect(isLastOrganizationAdmin([...members], userId)).toBe(expected);
});
