'use client';

import { useEffect, useRef } from 'react';

type Params = {
  isOpen: boolean;
};

export const useBottomSheetDialog = ({ isOpen }: Params) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const trigger = document.activeElement;
    dialog.showModal();

    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [isOpen]);

  return dialogRef;
};
