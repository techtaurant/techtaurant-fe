'use client';

import { type Query, useMutation, useQueryClient } from '@tanstack/react-query';

import { uploadAttachment } from '@/entities/attachment';
import { getMessagesQueryKey } from '@/entities/message';
import { getMyOrganizationFollowsQueryKey, getOrganizationQueryKey } from '@/entities/organization';
import type { OrganizationFormValues } from '@/features/organization-edit/ui/organization-form';
import type { OrganizationLogoChange } from '@/features/organization-edit/ui/organization-logo-field';
import { updateOrganizationApi, type UpdateOrganizationRequest } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import {
  isPostDetailQuery,
  organizationListQueryFilters,
  postListQueryFilters,
} from '@/shared/api/refresh-cached-lists';

export class LogoUploadError extends Error {}

type Update = { values: OrganizationFormValues; logo: OrganizationLogoChange };

const postAndMessageFilters = {
  predicate: (query: Query) => {
    // 검색 전체와 글 검색은 조직 목록과 함께 이미 다시 읽는다.
    if (organizationListQueryFilters.predicate(query)) return false;
    return (
      query.queryKey[0] === getMessagesQueryKey()[0] ||
      postListQueryFilters.predicate(query) ||
      isPostDetailQuery(query)
    );
  },
};

export const useUpdateOrganization = (id: string, initial: OrganizationFormValues) => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ values, logo }: Update) => {
      const changes: UpdateOrganizationRequest = {};
      if (values.name !== initial.name) changes.name = values.name;
      if (values.description !== initial.description) changes.description = values.description;
      if (values.isAcceptingJoinRequests !== initial.isAcceptingJoinRequests) {
        changes.isAcceptingJoinRequests = values.isAcceptingJoinRequests;
      }
      if (logo.type === 'remove') changes.logoAttachmentId = '';
      if (logo.type === 'replace') {
        const upload = await uploadAttachment({ file: logo.file, referenceType: 'ORGANIZATION' }).catch(() => null);
        if (!upload?.attachmentId) throw new LogoUploadError();
        changes.logoAttachmentId = upload.attachmentId;
      }
      await updateOrganizationApi(id, changes);
    },
    onSuccess: async (_, { values, logo }) => {
      // 저장 전에 시작한 조회가 뒤늦게 옛 값으로 캐시를 채우지 않게 한다.
      await client.cancelQueries(organizationListQueryFilters);
      void client.invalidateQueries({ ...organizationListQueryFilters, refetchType: 'all' });
      if (values.name !== initial.name || logo.type !== 'keep') {
        void refetchWithNewRequest(client, getMyOrganizationFollowsQueryKey());
        await client.cancelQueries(postAndMessageFilters);
        void client.invalidateQueries(postAndMessageFilters);
      }
      await client.invalidateQueries({ queryKey: getOrganizationQueryKey(id), refetchType: 'all' });
    },
  });
};
