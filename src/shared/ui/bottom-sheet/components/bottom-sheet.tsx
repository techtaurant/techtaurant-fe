'use client';

import { AnimatePresence, motion } from 'motion/react';
import type { MouseEvent, ReactNode, SyntheticEvent } from 'react';
import { useState } from 'react';

import { useBottomSheetDialog } from '@/shared/ui/bottom-sheet/hooks/use-bottom-sheet-dialog';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function BottomSheet({ isOpen, onClose, children }: Props) {
  const dialogRef = useBottomSheetDialog({ isOpen });
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = () => {
    setIsClosing(true);
  };

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    handleClose();
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-end justify-center overflow-hidden bg-transparent p-0 backdrop:bg-black/55 open:flex"
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      <AnimatePresence onExitComplete={onClose}>
        {isOpen && !isClosing && (
          <motion.div
            key="bottom-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
            className="bg-background text-foreground flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl shadow-xl"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
