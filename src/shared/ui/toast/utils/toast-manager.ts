import { Toast } from '@base-ui/react/toast';

import type { ToastData } from '@/shared/ui/toast/types/toast-types';

export const toastManager = Toast.createToastManager<ToastData>();
