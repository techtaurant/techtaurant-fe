'use client';

import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { useState } from 'react';

import { useGetOrganization } from '@/entities/organization';
import { useEnsureLoggedIn } from '@/entities/user';
import {
  LogoUploadError,
  OrganizationForm,
  type OrganizationFormValues,
  type OrganizationLogoChange,
  OrganizationLogoField,
  useUpdateOrganization,
} from '@/features/organization-edit';
import { ApiError } from '@/shared/api/api-error';
import type { OrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from '@/shared/ui/empty';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { Skeleton } from '@/shared/ui/skeleton';
import { toast } from '@/shared/ui/toast';

const LOGO_ERROR = '로고를 올리지 못했어요. 잠시 후 다시 시도해 주세요.';
const SAVE_ERROR = '조직 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
const MISSING = 9001;
const NAME_TAKEN = 9002;
const FORBIDDEN = 9003;

export function OrganizationEditView({ organizationId }: { organizationId: string }) {
  const { data, isPending, error, refetch } = useGetOrganization(organizationId);
  const [denied, setDenied] = useState(false);
  if (error instanceof ApiError && error.httpStatus === 404) return notFound();
  if (isPending) {
    return (
      <PageColumn>
        <div role="status" aria-label="조직을 불러오는 중" className="flex flex-col gap-6">
          <Skeleton className="h-11 w-full" />
          <div className="size-20 overflow-hidden rounded-full">
            <Skeleton className="size-full" />
          </div>
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </PageColumn>
    );
  }
  if (!data) return <LoadErrorState title="조직을 불러오지 못했어요." onRetry={refetch} />;
  if (denied || data.viewerRole !== 'ADMIN') {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>조직 관리자만 고칠 수 있어요</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Link href={getOrganizationPath(organizationId)} className={buttonVariants()}>
            조직 화면으로 가기
          </Link>
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <Editor
      key={data.id}
      organization={data}
      onDenied={() => {
        setDenied(true);
        void refetch();
      }}
    />
  );
}

function Editor({ organization, onDenied }: { organization: OrganizationResponse; onDenied: () => void }) {
  const router = useRouter();
  const ensureLoggedIn = useEnsureLoggedIn();
  // 다시 읽은 값으로 비교하면 다른 관리자가 고친 내용을 덮어쓴다.
  const [initial] = useState({ ...organization, description: organization.description ?? '' });
  const { mutate, error } = useUpdateOrganization(initial.id, initial);
  const [logo, setLogo] = useState<OrganizationLogoChange>({ type: 'keep' });
  const [isSaving, setSaving] = useState(false);
  const code = error instanceof ApiError ? error.customStatusCode : undefined;
  const href = getOrganizationPath(initial.id);
  if (code === MISSING) return notFound();

  const submit = (values: OrganizationFormValues) => {
    if (isSaving || !ensureLoggedIn()) return;
    setSaving(true);
    mutate(
      { values, logo },
      {
        onSuccess: () => {
          router.replace(href);
          toast.success('조직 정보를 저장했어요');
        },
        onError: (failure) => {
          const status = failure instanceof ApiError ? failure.customStatusCode : undefined;
          if (status === FORBIDDEN) return onDenied();
          setSaving(false);
          if (failure instanceof LogoUploadError) {
            setLogo({ type: 'keep' });
            toast.error(LOGO_ERROR);
            return;
          }
          if (status !== NAME_TAKEN && status !== MISSING) toast.error(SAVE_ERROR);
        },
      },
    );
  };

  return (
    <PageColumn>
      <OrganizationForm
        title="조직 수정"
        cancelHref={href}
        initialValues={initial}
        logoField={
          <OrganizationLogoField organization={initial} change={logo} onChange={setLogo} disabled={isSaving} />
        }
        isLogoChanged={logo.type !== 'keep'}
        excludeOrganizationId={initial.id}
        isSaving={isSaving}
        isNameTaken={code === NAME_TAKEN}
        onSubmit={submit}
      />
    </PageColumn>
  );
}
