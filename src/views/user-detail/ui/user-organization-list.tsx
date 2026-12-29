import Link from 'next/link';

import { useGetUserOrganizations } from '@/entities/organization';
import type { UserOrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

type Props = {
  userId: string;
};

export function UserOrganizationList({ userId }: Props) {
  const { data: organizations = [] } = useGetUserOrganizations(userId);

  if (organizations.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-sm">소속</span>
      <ul aria-label="소속 조직" className="flex min-w-0 flex-wrap gap-2">
        {organizations.map((organization) => (
          <li key={organization.id} className="max-w-full">
            <Link
              href={getOrganizationPath(organization.id)}
              className="bg-secondary hover:bg-accent focus-visible:ring-ring/50 flex h-11 items-center gap-2 rounded-full pr-4 pl-1.5 text-sm font-bold transition-colors outline-none focus-visible:ring-3"
            >
              <OrganizationLogo organization={organization} />
              <span className="truncate">{organization.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다.
function OrganizationLogo({ organization }: { organization: UserOrganizationResponse }) {
  const { id, name, logoUrl } = organization;

  return (
    <Avatar aria-hidden>
      <AvatarFallback>
        <span
          className={cn(
            'text-foreground flex size-full items-center justify-center rounded-full text-xs font-bold',
            getHueBackgroundClass(getHueNumber(id)),
          )}
        >
          {getNameInitial(name)}
        </span>
      </AvatarFallback>
      {logoUrl && <AvatarImage src={logoUrl} alt="" sizes="32px" />}
    </Avatar>
  );
}
