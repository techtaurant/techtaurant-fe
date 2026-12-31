import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';

const NAV_LABEL = '이 화면의 구역';

type AgentsSection = { id: string; title: string };

export function AgentsSectionNav({ sections }: { sections: AgentsSection[] }) {
  return (
    <nav aria-label={NAV_LABEL} className="-mx-1 -mt-1 scroll-px-1 overflow-x-auto px-1 pt-1 pb-3">
      <ul className="flex w-max gap-2">
        {sections.map(({ id, title }) => (
          <li key={id}>
            <Link href={`#${id}`} className={buttonVariants({ variant: 'secondary' })}>
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
