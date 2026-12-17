import { HashRouter, Navigate, Route, Routes, Link } from "react-router-dom";
import { AppProvider } from "./state/AppContext";
import { CalendarProvider } from "./calendar/CalendarContext";
import { ToastProvider } from "./components/Toast";
import { PremiumProvider } from "./components/Premium";
import { ConfirmProvider } from "./components/Confirm";
import { TaskDialogProvider } from "./components/TaskDialog";
import { Shell } from "./components/Shell";
import { TodayPage } from "./pages/TodayPage";
import { InboxPage } from "./pages/InboxPage";
import { UpcomingPage } from "./pages/UpcomingPage";
import { CompletedPage } from "./pages/CompletedPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ListsPage } from "./pages/ListsPage";
import { ListDetailPage } from "./pages/ListDetailPage";
import { HabitsPage } from "./pages/HabitsPage";
import { FocusPage } from "./pages/FocusPage";
import { SettingsPage } from "./pages/SettingsPage";
import { CalendarsPage } from "./pages/CalendarsPage";
import { DonePage } from "./pages/DonePage";

function NotFoundPage() {
  return (
    <div className="not-found panel">
      <p className="page-eyebrow">404</p>
      <h1>This page is not here.</h1>
      <p className="page-sub">The link may be old. Your tasks are safe.</p>
      <Link className="btn btn-primary" to="/today">
        Go to Today
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <PremiumProvider>
          <CalendarProvider>
            <ConfirmProvider>
              <TaskDialogProvider>
                <HashRouter>
                  <Routes>
                    <Route element={<Shell />}>
                      <Route index element={<Navigate to="/today" replace />} />
                      <Route path="/today" element={<TodayPage />} />
                      <Route path="/done" element={<DonePage />} />
                      <Route path="/inbox" element={<InboxPage />} />
                      <Route path="/upcoming" element={<UpcomingPage />} />
                      <Route path="/completed" element={<CompletedPage />} />
                      <Route path="/calendar" element={<CalendarPage />} />
                      <Route path="/calendars" element={<CalendarsPage />} />
                      <Route path="/lists" element={<ListsPage />} />
                      <Route path="/lists/:listId" element={<ListDetailPage />} />
                      <Route path="/habits" element={<HabitsPage />} />
                      <Route path="/focus" element={<FocusPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>
                  </Routes>
                </HashRouter>
              </TaskDialogProvider>
            </ConfirmProvider>
          </CalendarProvider>
        </PremiumProvider>
      </ToastProvider>
    </AppProvider>
  );
}
