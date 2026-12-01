import React, { Suspense } from 'react';
import { AuthForms } from '@/frontend/components/AuthForms';

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ backgroundColor: 'var(--cp-canvas)' }} />}>
      <AuthForms mode="register" />
    </Suspense>
  );
}
