'use client';

import { useId, useRef, useState } from 'react';

import { useGetInviteCandidates, useGetOrganizationInvites } from '@/entities/organization';
import { useGetMe } from '@/entities/user';
import { useSendOrganizationInvite } from '@/features/organization-invite/model/use-send-organization-invite';
import { SentInviteList } from '@/features/organization-invite/ui/sent-invite-list';
import type { OrganizationResponse, UserSummaryResponse } from '@/shared/api/generated';
import { useDebouncedValue } from '@/shared/lib/use-debounced-value';
import { Button } from '@/shared/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/shared/ui/combobox';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const SEND = '초대 보내기';
const SENT_FAILURE = '보낸 초대를 불러오지 못했어요.';
const LABEL = '멤버 초대';
const PLACEHOLDER = '초대할 사람 찾기';
const GUIDE =
  '이름이나 아이디로 찾아 고른 뒤 초대를 보내요. 이미 멤버이거나 초대·가입 요청이 있는 사람은 목록에 없어요.';
const LOADING = '사람을 찾는 중이에요.';
const EMPTY = '이름이나 아이디가 맞는 사람이 없어요.';
const FAILURE = '사람을 찾지 못했어요. 잠시 후 다시 시도해 주세요.';

export function OrganizationMemberInvite({ organization }: { organization: OrganizationResponse }) {
  const { data: me, error } = useGetMe();
  if (!me || error || organization.viewerRole !== 'ADMIN') return null;

  return <InviteField key={organization.id + ':' + me.id} organizationId={organization.id} viewerId={me.id} />;
}

function InviteField({ organizationId, viewerId }: { organizationId: string; viewerId: string }) {
  const inputId = useId();
  const guideId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<{ text: string; selected?: UserSummaryResponse }>({ text: '' });
  const keyword = field.selected ? '' : field.text.trim();
  // 지웠다 다시 써서 같은 검색어가 된 경우에도 마지막 입력부터 300ms를 센다.
  const debounced = useDebouncedValue({ value: field, delayMs: 300 });
  const { data, isFetched, isFetching, refetch } = useGetInviteCandidates(
    organizationId,
    viewerId,
    field === debounced ? keyword : '',
  );
  const sent = useGetOrganizationInvites(organizationId, viewerId);
  const { send, busy } = useSendOrganizationInvite(organizationId, viewerId);
  if (data === null || sent.data === null) return null;
  const failed = !!keyword && isFetched && !data;
  const canOpen = !!keyword && !failed;

  async function retry() {
    setOpen(false);
    const button = document.activeElement;
    const result = await refetch();
    if (result.data && document.activeElement === button) {
      input.current?.focus({ preventScroll: true });
      setOpen(true);
    }
  }

  return (
    <section aria-label={LABEL} className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-bold">
        {LABEL}
      </label>
      <div className="flex flex-col gap-2 md:flex-row">
        <Combobox
          readOnly={busy}
          items={data ?? []}
          filter={null}
          open={open && canOpen}
          onOpenChange={setOpen}
          inputValue={field.text}
          value={field.selected ?? null}
          itemToStringLabel={(user: UserSummaryResponse) => user.name}
          onInputValueChange={(value, { reason }) => {
            // 목록이 닫힐 때 발생하는 input-clear로 재시도할 검색어가 지워지지 않게 한다.
            if (reason !== 'input-change') return;
            setField({ text: value });
          }}
          onValueChange={(selected) => {
            if (selected) setField({ text: selected.name, selected });
          }}
        >
          <ComboboxInput
            ref={input}
            id={inputId}
            showTrigger={canOpen}
            aria-label={LABEL}
            placeholder={PLACEHOLDER}
            aria-describedby={guideId}
            className="md:flex-1"
          />
          <ComboboxContent>
            <ComboboxEmpty>
              <span role="status">{data ? EMPTY : LOADING}</span>
            </ComboboxEmpty>
            <ComboboxList>
              {(user: UserSummaryResponse) => (
                <ComboboxItem key={user.id} value={user}>
                  <span className="truncate">{user.name}</span>
                  <span className="text-muted-foreground truncate">@{user.handle}</span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <Button
          variant="secondary"
          disabled={!field.selected || busy}
          aria-describedby={field.selected && !busy ? undefined : guideId}
          onClick={(event) => {
            if (!field.selected) return;
            if (document.activeElement === event.currentTarget) input.current?.focus({ preventScroll: true });
            send(field.selected, () => setField({ text: '' }));
          }}
        >
          {SEND}
        </Button>
      </div>
      <p id={guideId} className="text-muted-foreground text-sm break-keep">
        {GUIDE}
      </p>
      {failed && <LoadErrorState title={FAILURE} onRetry={retry} retryDisabled={isFetching} />}
      {!sent.isFetched || (!sent.isFetchedAfterMount && sent.isFetching) ? (
        <div role="status" aria-label="보낸 초대를 불러오는 중">
          <Skeleton className="h-12" />
        </div>
      ) : sent.data ? (
        <SentInviteList organizationId={organizationId} viewerId={viewerId} invites={sent.data} />
      ) : (
        <LoadErrorState title={SENT_FAILURE} onRetry={sent.refetch} retryDisabled={sent.isFetching} />
      )}
    </section>
  );
}
