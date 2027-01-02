'use client';

import { type DehydratedState, HydrationBoundary } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { OrganizationDetailSkeleton } from '@/views/organization-detail/ui/organization-detail-skeleton';
import { useOrganizationViewer } from '@/widgets/app-shell';

type Props = {
  serverViewerId: string | null | undefined;
  state: DehydratedState;
  children: ReactNode;
};

export function OrganizationHydrationBoundary({ serverViewerId, state, children }: Props) {
  const { viewerId, isChangingViewer } = useOrganizationViewer(serverViewerId);
  if (isChangingViewer) return <OrganizationDetailSkeleton />;

  // 첫 화면은 서버에서 받은 대로, 조회자를 확인한 뒤에는 같은 조회자의 응답만 쓴다.
  const canHydrate = viewerId === undefined || viewerId === serverViewerId;

  return <HydrationBoundary state={canHydrate ? state : undefined}>{children}</HydrationBoundary>;
}
