'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getUserOrganizationsQueryKey } from '@/entities/organization';
import type { OrganizationFormValues } from '@/features/organization-edit/ui/organization-form';
import { createOrganizationApi } from '@/shared/api/generated';

export const useCreateOrganization = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ values }: { userId: string; values: OrganizationFormValues }) => {
      const { data } = await createOrganizationApi({
        ...values,
        description: values.description.trim() ? values.description : undefined,
      });
      if (!data?.id) throw new Error('조직 ID가 없습니다.');
      return data.id;
    },
    onSuccess: (_id, { userId }) => {
      void queryClient.invalidateQueries({ queryKey: getUserOrganizationsQueryKey(userId), refetchType: 'all' });
    },
  });
};
