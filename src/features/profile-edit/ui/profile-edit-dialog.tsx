'use client';

import { useRef, useState } from 'react';

import { useGetMe } from '@/entities/user';
import { type ProfileChanges, useUpdateMyProfile } from '@/features/profile-edit/model/use-update-my-profile';
import { ProfileEditForm } from '@/features/profile-edit/ui/profile-edit-form';
import { ApiError } from '@/shared/api/api-error';
import { useIsMobile } from '@/shared/lib/use-is-mobile';
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer';
import { toast } from '@/shared/ui/toast';

const DIALOG_TITLE = '프로필 편집';
const SAVED_MESSAGE = '프로필을 저장했어요';
const SAVE_FAILED_MESSAGE = '프로필을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
const NAME_TAKEN_STATUS_CODE = 1009;

const isNameTakenError = (error: Error | null) =>
  error instanceof ApiError && error.customStatusCode === NAME_TAKEN_STATUS_CODE;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ProfileEditDialog({ open, onOpenChange }: Props) {
  const isMobile = useIsMobile();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { data: me } = useGetMe();
  const { mutate: updateMyProfile, reset: clearSaveError, error } = useUpdateMyProfile();
  // 조회 라이브러리의 isPending은 한 박자 늦게 바뀌어, 빠르게 두 번 누르면 요청이 두 번 나간다.
  const [isSaving, setIsSaving] = useState(false);
  // 폭이 바뀌면 창과 시트가 바뀌며 폼이 새로 만들어지므로, 쓰던 값을 둘의 바깥에 둔다.
  const [initialProfile, setInitialProfile] = useState({ name: '', bio: '' });
  const [draft, setDraft] = useState(initialProfile);
  const [wasOpen, setWasOpen] = useState(false);

  if (!me) return null;

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const savedProfile = { name: me.name, bio: me.bio ?? '' };
      setInitialProfile(savedProfile);
      setDraft(savedProfile);
    }
  }

  const closeDialog = () => {
    clearSaveError();
    onOpenChange(false);
  };

  // 저장 결과를 알리기 전에 창이 사라지지 않게 한다.
  const handleOpenChange = (_nextOpen: boolean, eventDetails: { cancel: () => void }) => {
    if (isSaving) eventDetails.cancel();
    else closeDialog();
  };

  const saveProfile = (changes: ProfileChanges) => {
    setIsSaving(true);
    updateMyProfile(
      { userId: me.id, changes },
      {
        onSuccess: () => {
          toast.success(SAVED_MESSAGE);
          closeDialog();
        },
        onError: (saveError) => {
          if (isNameTakenError(saveError)) nameInputRef.current?.focus();
          else toast.error(SAVE_FAILED_MESSAGE);
        },
        onSettled: () => setIsSaving(false),
      },
    );
  };

  const formProps = {
    initialProfile,
    draft,
    nameInputRef,
    isSaving,
    isNameTaken: isNameTakenError(error),
    onNameChange: (name: string) => {
      setDraft({ ...draft, name });
      clearSaveError();
    },
    onBioChange: (bio: string) => setDraft({ ...draft, bio }),
    onSave: saveProfile,
    onClose: closeDialog,
  };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent initialFocus={nameInputRef} className="h-dvh max-h-dvh">
          <div className="pb-safe-area overflow-y-auto p-4">
            <ProfileEditForm title={<DrawerTitle>{DIALOG_TITLE}</DrawerTitle>} {...formProps} />
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={false} initialFocus={nameInputRef} className="sm:max-w-150">
        <ProfileEditForm title={<DialogTitle>{DIALOG_TITLE}</DialogTitle>} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}
