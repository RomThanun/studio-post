import React, { Suspense } from 'react';
import { SharePostTool } from '@/frontend/components/SharePostTool';

export default function SharePostToolPage() {
  return (
    <Suspense
      fallback={
        <div className="cp-card rounded-2xl p-10 text-center text-sm text-[var(--cp-text-muted)]">
          កំពុងផ្ទុក Share Post...
        </div>
      }
    >
      <SharePostTool />
    </Suspense>
  );
}
