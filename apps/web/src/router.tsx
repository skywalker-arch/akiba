import { createBrowserRouter } from "react-router";
import { ProtectedRoute } from "./components/protected-route";
import { RouteShell } from "./components/route-shell";
import { LandingPage } from "./pages/landing-page";
import { LoginPage } from "./pages/login-page";
import { RegisterPage } from "./pages/register-page";
import { NotFoundPage } from "./pages/not-found-page";

function RouteLoading() {
  return (
    <section className="panel panel-loading" role="status" aria-live="polite">
      Loading...
    </section>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <LandingPage />,
  },
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/register",
    element: <RegisterPage />,
  },
  {
    path: "/invite/:token",
    lazy: async () => ({
      Component: (await import("./pages/invitation-accept-page")).InvitationAcceptPage,
    }),
    HydrateFallback: RouteLoading,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RouteShell />,
        HydrateFallback: RouteLoading,
        children: [
          {
            path: "/dashboard",
            lazy: async () => ({
              Component: (await import("./pages/dashboard-page")).DashboardPage,
            }),
          },
          {
            path: "/groups",
            lazy: async () => ({
              Component: (await import("./pages/groups-page")).GroupsPage,
            }),
          },
          {
            path: "/groups/:groupId",
            lazy: async () => ({
              Component: (await import("./pages/group-detail-page")).GroupDetailPage,
            }),
          },
          {
            path: "/groups/:groupId/contributions",
            lazy: async () => ({
              Component: (await import("./pages/group-contributions-page")).GroupContributionsPage,
            }),
          },
          {
            path: "/groups/:groupId/members",
            lazy: async () => ({
              Component: (await import("./pages/group-members-page")).GroupMembersPage,
            }),
          },
          {
            path: "/groups/:groupId/schedules",
            lazy: async () => ({
              Component: (await import("./pages/contribution-schedules-page")).ContributionSchedulesPage,
            }),
          },
          {
            path: "/groups/:groupId/goals",
            lazy: async () => ({
              Component: (await import("./pages/group-goals-page")).GroupGoalsPage,
            }),
          },
          {
            path: "/transactions",
            lazy: async () => ({
              Component: (await import("./pages/transactions-page")).TransactionsPage,
            }),
          },
          {
            path: "/notifications",
            lazy: async () => ({
              Component: (await import("./pages/notifications-page")).NotificationsPage,
            }),
          },
          {
            path: "/profile",
            lazy: async () => ({
              Component: (await import("./pages/profile-page")).ProfilePage,
            }),
          },
          {
            path: "/statement",
            lazy: async () => ({
              Component: (await import("./pages/statement-page")).StatementPage,
            }),
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);
