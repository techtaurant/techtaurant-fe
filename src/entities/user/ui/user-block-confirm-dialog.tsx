import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';

type Props = {
  open: boolean;
  isBlocking: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

// 보이기만 한다. 차단 요청과 알림은 창을 여는 쪽이 한다.
export function UserBlockConfirmDialog({ open, isBlocking, onOpenChange, onConfirm }: Props) {
  const handleOpenChange = (nextOpen: boolean) => {
    if (!isBlocking) onOpenChange(nextOpen);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>이 사용자를 차단할까요?</AlertDialogTitle>
          <AlertDialogDescription>이 사용자를 차단한 계정 목록에 추가합니다.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isBlocking}>취소</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={isBlocking} onClick={onConfirm}>
            차단하기
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
