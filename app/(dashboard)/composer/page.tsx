import React, { Suspense } from 'react';
import { PostComposer } from '@/frontend/components/PostComposer';

export default function ComposerRoute() {
  return (
    <Suspense
      fallback={
        <div className="cp-card rounded-2xl p-10 text-center text-sm text-[var(--cp-text-muted)]">
          កំពុងផ្ទុក Composer...
        </div>
      }
    >
      <PostComposer />
    </Suspense>
  );
}
