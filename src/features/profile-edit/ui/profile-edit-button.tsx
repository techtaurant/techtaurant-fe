'use client';

import { useState } from 'react';

import { ProfileEditDialog } from '@/features/profile-edit/ui/profile-edit-dialog';
import { Button } from '@/shared/ui/button';

export function ProfileEditButton() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <>
      <Button variant="outline" className="w-full" onClick={() => setIsDialogOpen(true)}>
        프로필 편집
      </Button>
      <ProfileEditDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
    </>
  );
}
