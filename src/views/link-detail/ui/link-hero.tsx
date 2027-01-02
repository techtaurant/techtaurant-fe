import { ExternalLink } from 'lucide-react';
import Link from 'next/link';

import type { LinkContentDetailResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueGradientStartClass, getHueNumber } from '@/shared/lib/hue';
import { getLinkDomain } from '@/shared/lib/link-domain';
import { buttonVariants } from '@/shared/ui/button';
import { PageColumn } from '@/shared/ui/page-column';

const PREVIEW_PENDING = '제목과 미리보기는 등록 직후 자동으로 채워져요';
const PREVIEW_FAILED = '제목과 설명을 가져오지 못했어요. 원문에서 확인해 주세요.';
const REGISTERED = '님이 처음 등록';
const OPEN_ORIGINAL = '원문 열기';
const NEW_TAB = '(새 탭에서 열림)';
const CANONICAL = '정규 주소: ';

const getDescription = ({ previewStatus, summary }: LinkContentDetailResponse) => {
  if (previewStatus === 'PENDING') return PREVIEW_PENDING;
  if (previewStatus === 'FAILED') return PREVIEW_FAILED;
  return summary.trim();
};

export function LinkHero({ link }: { link: LinkContentDetailResponse }) {
  const { title, registrant, canonicalUrl, url } = link;
  const domain = getLinkDomain(canonicalUrl);
  const hue = getHueNumber(domain);
  const description = getDescription(link);

  return (
    <header
      data-testid="link-hero"
      className={cn(
        'md:rounded-t-card bg-linear-to-b to-transparent pt-8 pb-6 md:pt-16',
        getHueGradientStartClass(hue),
      )}
    >
      <PageColumn inset="gutter">
        <div className="text-foreground flex flex-col gap-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:gap-6">
            <div
              aria-hidden
              data-testid="link-domain-tile"
              className={cn(
                'rounded-card ring-foreground/15 flex size-32 shrink-0 items-center justify-center text-3xl ring-1',
                getHueBackgroundClass(hue),
              )}
            >
              {getNameInitial(domain)}
            </div>
            <div className="flex min-w-0 flex-col gap-2 wrap-anywhere break-keep">
              <h1 className="text-3xl">{title}</h1>
              <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
                <span>{domain}</span>
                {registrant && (
                  <>
                    <span aria-hidden>·</span>
                    <span>
                      <Link
                        href={getProfilePath(registrant.id)}
                        className="focus-visible:ring-ring rounded-sm font-bold underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                      >
                        {registrant.name}
                      </Link>
                      {REGISTERED}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          {description && <p className="text-base wrap-anywhere break-keep">{description}</p>}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: 'outline' }))}
            >
              {OPEN_ORIGINAL} <span className="sr-only">{NEW_TAB}</span>
              <ExternalLink aria-hidden data-icon="inline-end" />
            </a>
            <p data-testid="link-canonical-url" className="text-meta min-w-0 font-mono break-all">
              <span className="sr-only">{CANONICAL}</span>
              {canonicalUrl.replace(/^https?:\/\//, '')}
            </p>
          </div>
        </div>
      </PageColumn>
    </header>
  );
}
