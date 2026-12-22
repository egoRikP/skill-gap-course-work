import { Navigate, type RouteObject } from 'react-router';
import { GuestOnly, RequireAdmin, RequireUser } from './auth/guards';
import { Button } from './components/Button';
import { Layout } from './components/Layout';
import { StateBox } from './components/StateBox';
import { AdminPage } from './pages/AdminPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DiagnosticsPage } from './pages/DiagnosticsPage';
import { GoalPage } from './pages/GoalPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PracticePage } from './pages/PracticePage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { StartCheckPage } from './pages/StartCheckPage';
import { TopicPage } from './pages/TopicPage';

function CrashScreen() {
  return (
    <StateBox
      role="alert"
      icon="alert"
      title="Щось пішло не так"
      message="Сталася неочікувана помилка. Оновіть сторінку."
      action={<Button onClick={() => window.location.reload()}>Оновити сторінку</Button>}
    />
  );
}

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <CrashScreen />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireUser />,
        children: [
          { path: 'goal', element: <GoalPage /> },
          { path: 'goal/start-check', element: <StartCheckPage /> },
          { path: 'goal/diagnostics', element: <DiagnosticsPage /> },
          { path: 'goal/topics/:key', element: <TopicPage /> },
          { path: 'goal/topics/:key/practice', element: <PracticePage /> },
          // Попередні сторінки розділу об'єднано: збережені посилання мають працювати.
          ...['goal/plan', 'goal/roadmap', 'goal/skill-gap'].map((path) => ({
            path,
            element: <Navigate to="/goal" replace />,
          })),
          { path: 'profile', element: <ProfilePage /> },
          { element: <RequireAdmin />, children: [{ path: 'admin', element: <AdminPage /> }] },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
