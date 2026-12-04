'use client';

import { Toast } from '@base-ui/react/toast';

import { ToastItem } from '@/shared/ui/toast/components/toast-item';
import type { ToastData } from '@/shared/ui/toast/types/toast-types';
import { toastManager } from '@/shared/ui/toast/utils/toast-manager';

function ToastList() {
  const { toasts } = Toast.useToastManager<ToastData>();

  return toasts.map((toast) => {
    if (toast.limited || !toast.data) {
      return null;
    }

    return <ToastItem key={toast.id} toast={toast} variant={toast.data.variant} />;
  });
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={toastManager} limit={1}>
      <Toast.Portal>
        <Toast.Viewport className="pointer-events-none fixed top-20 left-1/2 z-430 w-[min(400px,94vw)] -translate-x-1/2">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
