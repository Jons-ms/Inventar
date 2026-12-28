import { createBrowserRouter, Navigate } from 'react-router';
import { FinishSignInPage } from '@/features/auth/FinishSignInPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { CategoriesPage } from '@/features/categories/CategoriesPage';
import { ExpiryPage } from '@/features/expiry/ExpiryPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { InstallPage } from '@/features/install/InstallPage';
import { InventoryPage } from '@/features/items/InventoryPage';
import { TrashPage } from '@/features/items/TrashPage';
import { LocationsPage } from '@/features/locations/LocationsPage';
import { BackupPage } from '@/features/settings/BackupPage';
import { MorePage } from '@/features/settings/MorePage';
import { ShoppingPage } from '@/features/shopping/ShoppingPage';
import { JoinPage } from '@/features/spaces/JoinPage';
import { MembersPage } from '@/features/spaces/MembersPage';
import { OnboardingPage } from '@/features/spaces/OnboardingPage';
import { AppShell } from './AppShell';
import { RequireAuth, RequireSpace } from './guards';
import { RouteError } from './RouteError';

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  { path: '/auth/finish', element: <FinishSignInPage />, errorElement: <RouteError /> },
  // Власний обробник посилань із листів (налаштований у Firebase Auth → Templates → Action URL)
  { path: '/auth/action', element: <FinishSignInPage />, errorElement: <RouteError /> },
  { path: '/install', element: <InstallPage />, errorElement: <RouteError /> },
  { path: '/join/:code', element: <JoinPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: '/onboarding', element: <OnboardingPage /> },
      {
        element: <RequireSpace />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <InventoryPage /> },
              { path: 'shopping', element: <ShoppingPage /> },
              { path: 'expiry', element: <ExpiryPage /> },
              { path: 'history', element: <HistoryPage /> },
              { path: 'more', element: <MorePage /> },
              { path: 'more/locations', element: <LocationsPage /> },
              { path: 'more/categories', element: <CategoriesPage /> },
              { path: 'more/members', element: <MembersPage /> },
              { path: 'more/trash', element: <TrashPage /> },
              { path: 'more/backup', element: <BackupPage /> },
              { path: '*', element: <Navigate to="/" replace /> },
            ],
          },
        ],
      },
    ],
  },
]);
