import type { ReactNode } from 'react';

type Props = {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
};

export function AgentsViewSection({ id, title, action, children }: Props) {
  const titleId = `${id}-title`;

  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-below-app-header flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-2xl font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
