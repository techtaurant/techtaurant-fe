'use client';

import { Avatar as AvatarPrimitive } from '@base-ui/react/avatar';
import Image from 'next/image';
import * as React from 'react';

import { cn } from '@/shared/lib/cn';

function Avatar({
  className,
  size = 'default',
  ...props
}: AvatarPrimitive.Root.Props & {
  size?: 'default' | 'sm' | 'lg';
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      className={cn(
        'group/avatar after:border-border relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten',
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({
  shape = 'circle',
  className,
  alt,
  src,
  onError,
  ...props
}: React.ComponentProps<typeof Image> & { sizes: string; shape?: 'circle' | 'square' }) {
  const [failedSrc, setFailedSrc] = React.useState<typeof src>();

  const handleImageError: React.ReactEventHandler<HTMLImageElement> = (event) => {
    setFailedSrc(src);
    onError?.(event);
  };

  if (failedSrc === src) return null;

  return (
    <Image
      data-slot="avatar-image"
      src={src}
      alt={alt}
      fill
      className={cn('object-cover', shape === 'square' ? 'rounded-md' : 'rounded-full', className)}
      onError={handleImageError}
      {...props}
    />
  );
}

function AvatarFallback({ className, ...props }: AvatarPrimitive.Fallback.Props) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        'bg-muted text-muted-foreground flex size-full items-center justify-center rounded-full text-sm group-data-[size=sm]/avatar:text-xs',
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        'group/avatar-group *:data-[slot=avatar]:ring-background flex -space-x-2 *:data-[slot=avatar]:ring-2',
        className,
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarFallback, AvatarGroup, AvatarImage };
