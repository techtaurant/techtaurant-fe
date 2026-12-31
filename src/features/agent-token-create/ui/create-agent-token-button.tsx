'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';

import { useCreateAgentToken } from '@/entities/agent-token';
import { useGetMe } from '@/entities/user';
import { AgentTokenForm, CREATE_TOKEN_TITLE } from '@/features/agent-token-create/ui/agent-token-form';
import { AgentTokenSecret } from '@/features/agent-token-create/ui/agent-token-secret';
import { ApiError } from '@/shared/api/api-error';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/shared/ui/dialog';

type Props = {
  variant?: 'default' | 'outline';
  onOpenChange?: (open: boolean) => void;
};

export function CreateAgentTokenButton(props: Props) {
  const { data: me, error } = useGetMe();
  if (!me || (error instanceof ApiError && error.httpStatus === 401)) return null;

  return <AccountTokenDialog key={me.id} accountUserId={me.id} {...props} />;
}

function AccountTokenDialog({ accountUserId, variant, onOpenChange }: Props & { accountUserId: string }) {
  const [secret, setSecret] = useState<string | null>(null);
  const { mutate, isPending, error, reset } = useCreateAgentToken(setSecret);

  return (
    <Dialog
      disablePointerDismissal={secret !== null}
      onOpenChange={(open, details) => {
        if (isPending) return details.cancel();
        if (open) {
          setSecret(null);
          onOpenChange?.(true);
        }
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          setSecret(null);
          reset();
          onOpenChange?.(false);
        }
      }}
    >
      <DialogTrigger render={<Button variant={variant} />}>
        <Plus aria-hidden />
        {CREATE_TOKEN_TITLE}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="flex max-h-11/12 flex-col sm:max-w-150">
        {secret === null ? (
          <AgentTokenForm accountUserId={accountUserId} onCreate={mutate} isPending={isPending} error={error} />
        ) : (
          <AgentTokenSecret secret={secret} />
        )}
      </DialogContent>
    </Dialog>
  );
}
