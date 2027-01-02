import { formatConversationDate } from '@/shared/lib/format-date';
import { Separator } from '@/shared/ui/separator';

export function DayDivider({ createdAt }: { createdAt: string }) {
  return (
    <div data-testid="day-divider" className="px-page-gutter flex items-center gap-3 pt-4 pb-1">
      <Separator aria-hidden className="flex-1" />
      <time dateTime={createdAt} suppressHydrationWarning className="text-muted-foreground text-xs font-bold">
        {formatConversationDate(createdAt)}
      </time>
      <Separator aria-hidden className="flex-1" />
    </div>
  );
}
