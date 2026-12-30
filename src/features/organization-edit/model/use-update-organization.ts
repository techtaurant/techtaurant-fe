'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization';
import type { OrganizationFormValues } from '@/features/organization-edit/ui/organization-form';
import { updateOrganizationApi, type UpdateOrganizationRequest } from '@/shared/api/generated';
import { refreshCachedOrganizationLists } from '@/shared/api/refresh-cached-lists';

export const useUpdateOrganization = (id: string, initial: OrganizationFormValues) => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (values: OrganizationFormValues) => {
      const changes: UpdateOrganizationRequest = {};
      if (values.name !== initial.name) changes.name = values.name;
      if (values.description !== initial.description) changes.description = values.description;
      if (values.isAcceptingJoinRequests !== initial.isAcceptingJoinRequests) {
        changes.isAcceptingJoinRequests = values.isAcceptingJoinRequests;
      }
      await updateOrganizationApi(id, changes);
    },
    onSuccess: async () => {
      void refreshCachedOrganizationLists(client);
      await client.invalidateQueries({ queryKey: getOrganizationQueryKey(id), refetchType: 'all' });
    },
  });
};
