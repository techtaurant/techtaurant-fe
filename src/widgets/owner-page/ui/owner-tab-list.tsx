import { Skeleton } from '@/shared/ui/skeleton';
import { TabsList, TabsTrigger } from '@/shared/ui/tabs';

type Props = {
  label: string;
  tabs: readonly { value: string; label: string }[];
};

export function OwnerTabList({ label, tabs }: Props) {
  return (
    <div className="border-border border-b">
      <TabsList aria-label={label} className="w-full group-data-horizontal/tabs:h-auto">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="h-11">
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}

// 탭 줄과 높이가 같아, 탭이 나타날 때 아래 내용이 밀리지 않는다.
export function OwnerTabListSkeleton() {
  return (
    <div className="border-border border-b">
      <Skeleton className="h-12.5 w-full" />
    </div>
  );
}
