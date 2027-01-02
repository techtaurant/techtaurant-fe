import type { Metadata } from 'next';

import type { LinkContentDetailResponse } from '@/shared/api/generated';
import { getLinkPath } from '@/shared/config/navigation';

const HIDDEN_LINK: Metadata = { title: '링크', robots: { index: false, follow: false } };

export const buildLinkDetailMetadata = (link: LinkContentDetailResponse | undefined): Metadata => {
  if (!link) return HIDDEN_LINK;

  return {
    title: link.title,
    description: link.summary,
    alternates: { canonical: getLinkPath(link.id) },
    robots: { index: false, follow: true },
  };
};
