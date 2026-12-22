import { useLocation, useNavigate } from 'react-router';

/** Стан переходу до діагностики: сторінка, на яку варто повернутися. */
export interface DiagnosticsState {
  from: string;
}

/** Стан для посилання на діагностику. З практики повертаємо до самої теми. */
export function useDiagnosticsState(): DiagnosticsState {
  return { from: useLocation().pathname.replace(/\/practice\/?$/, '') };
}

/** Відкриває активну спробу, зокрема розпочату раніше. */
export function useOpenDiagnostics() {
  const navigate = useNavigate();
  const state = useDiagnosticsState();
  return () => void navigate('/goal/diagnostics', { state });
}
