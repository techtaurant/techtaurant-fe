'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { uploadAttachment } from '@/entities/attachment';
import { getOrganizationQueryKey } from '@/entities/organization';
import type { OrganizationFormValues } from '@/features/organization-edit/ui/organization-form';
import type { OrganizationLogoChange } from '@/features/organization-edit/ui/organization-logo-field';
import { updateOrganizationApi, type UpdateOrganizationRequest } from '@/shared/api/generated';
import { refreshCachedOrganizationLists } from '@/shared/api/refresh-cached-lists';

export class LogoUploadError extends Error {}

type Update = { values: OrganizationFormValues; logo: OrganizationLogoChange };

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
    onSuccess: async () => {
      void refreshCachedOrganizationLists(client);
      await client.invalidateQueries({ queryKey: getOrganizationQueryKey(id), refetchType: 'all' });
    },
  });
};
