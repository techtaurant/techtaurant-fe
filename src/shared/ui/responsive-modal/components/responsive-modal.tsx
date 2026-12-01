'use client';

import type { ReactNode } from 'react';

import { useIsDesktop } from '@/shared/lib/use-is-desktop';
import { BottomSheet } from '@/shared/ui/bottom-sheet';
import { Modal } from '@/shared/ui/modal';

type Props = {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function ResponsiveModal({ id, isOpen, onClose, children }: Props) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Modal id={id} isOpen={isOpen} onClose={onClose} className="flex max-w-lg flex-col rounded-2xl">
        {children}
      </Modal>
    );
  }

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose}>
      {children}
    </BottomSheet>
  );
}
