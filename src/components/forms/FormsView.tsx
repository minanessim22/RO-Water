import React, { useEffect, useState } from 'react';
import type { DeptId } from '../../domain/forms.ts';
import { getForm } from '../../domain/formRegistry.ts';
import { useApp } from '../../store/AppContext.tsx';
import { FormsHub } from './FormsHub.tsx';
import { DepartmentView } from './DepartmentView.tsx';
import { FormWorkspace } from './FormWorkspace.tsx';
import './forms.css';

type Route =
  | { kind: 'hub' }
  | { kind: 'dept'; dept: DeptId }
  | { kind: 'form'; code: string; from: DeptId };

/**
 * Documents centre entry point. Internal navigation is local to this view:
 * hub → department page → form workspace (paper). The view is available to
 * every signed-in user; editing is gated by `canWrite` (editor role).
 */
export const FormsView: React.FC = () => {
  const { canWrite } = useApp();
  const [route, setRoute] = useState<Route>({ kind: 'hub' });

  useEffect(() => {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [route]);

  if (route.kind === 'form') {
    const def = getForm(route.code);
    if (def) {
      return (
        <FormWorkspace
          key={def.code}
          def={def}
          dept={route.from}
          canWrite={canWrite}
          onBack={() => setRoute({ kind: 'dept', dept: route.from })}
        />
      );
    }
  }

  if (route.kind === 'dept') {
    return (
      <DepartmentView
        deptId={route.dept}
        onBack={() => setRoute({ kind: 'hub' })}
        onOpenForm={(code) => setRoute({ kind: 'form', code, from: route.dept })}
      />
    );
  }

  return (
    <FormsHub
      canWrite={canWrite}
      onOpenDept={(dept) => setRoute({ kind: 'dept', dept })}
      onOpenForm={(code) => {
        const def = getForm(code);
        if (def) setRoute({ kind: 'form', code, from: def.owner });
      }}
    />
  );
};
