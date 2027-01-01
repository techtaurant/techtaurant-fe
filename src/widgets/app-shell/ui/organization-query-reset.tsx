'use client';

import { useResetOrganizationQueries } from '@/widgets/app-shell/model/use-reset-organization-queries';

export function OrganizationQueryReset() {
  useResetOrganizationQueries();

  return null;
}
