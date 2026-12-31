import type { ReactNode } from 'react';

type Props = {
  id: string;
  title: string;
  children: ReactNode;
};

export function AgentsViewSection({ id, title, children }: Props) {
  const titleId = `${id}-title`;

  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-below-app-header flex flex-col gap-4">
      <h2 id={titleId} className="text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
