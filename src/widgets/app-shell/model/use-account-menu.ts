import { Ban, Languages, LogOut, type LucideIcon, UserPen } from 'lucide-react';
import { type RefObject, useState } from 'react';

import { requestLogout } from '@/features/auth/lib/logout';
import { useOpenProfileEditModal } from '@/features/setting';
import { toast } from '@/shared/ui/toast';

const LOGOUT_FAILED_MESSAGE = '로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.';

export type AccountMenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
};

const logout = async () => {
  try {
    await requestLogout();
    window.location.reload();
  } catch {
    toast.error(LOGOUT_FAILED_MESSAGE);
  }
};

// 데스크톱 메뉴와 모바일 시트가 함께 쓴다. 메뉴가 닫혀도 창은 남아야 하므로, 창은 메뉴의 바깥에 그린다.
// 프로필 편집 창은 포커스를 스스로 되돌리지 않는다. menuButtonRef를 넘기면 닫을 때 그 버튼에 포커스를 준다.
export const useAccountMenu = (menuButtonRef?: RefObject<HTMLButtonElement | null>) => {
  const [isLanguageDialogOpen, setIsLanguageDialogOpen] = useState(false);
  const [isBannedUsersDialogOpen, setIsBannedUsersDialogOpen] = useState(false);
  const openProfileEditModal = useOpenProfileEditModal();

  const accountItems: AccountMenuItem[] = [
    {
      label: '프로필 편집',
      icon: UserPen,
      onSelect: () => openProfileEditModal(() => menuButtonRef?.current?.focus()),
    },
    { label: '언어', icon: Languages, onSelect: () => setIsLanguageDialogOpen(true) },
    { label: '차단한 계정', icon: Ban, onSelect: () => setIsBannedUsersDialogOpen(true) },
    { label: '로그아웃', icon: LogOut, onSelect: logout },
  ];

  return {
    accountItems,
    languageDialogProps: { open: isLanguageDialogOpen, onOpenChange: setIsLanguageDialogOpen },
    bannedUsersDialogProps: { open: isBannedUsersDialogOpen, onOpenChange: setIsBannedUsersDialogOpen },
  };
};
