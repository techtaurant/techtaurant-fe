'use client';

import { useCancelJoinRequest } from '@/features/organization-join-request/model/use-cancel-join-request';
import { Button } from '@/shared/ui/button';

type Props = {
  organizationId: string;
  descriptionId: string;
};

export function CancelJoinRequestButton({ organizationId, descriptionId }: Props) {
  const { cancel, isCanceling } = useCancelJoinRequest(organizationId);

  return (
    <Button
      variant="outline"
      aria-describedby={descriptionId}
      disabled={isCanceling}
      focusableWhenDisabled
      onClick={cancel}
    >
      가입 요청 취소
    </Button>
  );
}
