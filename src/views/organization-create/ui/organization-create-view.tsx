'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useEnsureLoggedIn, useGetMe } from '@/entities/user';
import { OrganizationForm, type OrganizationFormValues, useCreateOrganization } from '@/features/organization-edit';
import { ApiError } from '@/shared/api/api-error';
import { getOrganizationPath, HOME_PATH } from '@/shared/config/navigation';
import { PageColumn } from '@/shared/ui/page-column';
import { toast } from '@/shared/ui/toast';

const TITLE = '조직 만들기';
const SAVE_ERROR = '조직을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
const NAME_TAKEN = 9002;

export function OrganizationCreateView() {
  const router = useRouter();
  const { data: me } = useGetMe();
  const ensureLoggedIn = useEnsureLoggedIn();
  const { mutate } = useCreateOrganization();
  const [isSaving, setSaving] = useState(false);
  const [isNameTaken, setNameTaken] = useState(false);

  const submit = (values: OrganizationFormValues) => {
    if (isSaving || !ensureLoggedIn() || !me) return;
    // mutation 상태가 화면에 반영되기 전과 성공 후 화면이 바뀌기 전에도 재전송을 막는다.
    setSaving(true);
    setNameTaken(false);
    mutate(
      { userId: me.id, values },
      {
        onSuccess: (id) => {
          router.replace(getOrganizationPath(id));
          toast.success(`${values.name} 조직을 만들었어요`);
        },
        onError: (error) => {
          setSaving(false);
          if (error instanceof ApiError && error.customStatusCode === NAME_TAKEN) setNameTaken(true);
          else toast.error(SAVE_ERROR);
        },
      },
    );
  };

  return (
    <PageColumn>
      <OrganizationForm
        title={TITLE}
        cancelHref={HOME_PATH}
        isSaving={isSaving}
        isNameTaken={isNameTaken}
        onSubmit={submit}
      />
    </PageColumn>
  );
}
