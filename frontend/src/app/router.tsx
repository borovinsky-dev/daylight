import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router';
import { useAuth } from '../shared/providers/AuthProvider';
import ProtectedRoute from './ProtectedRoute';
import DashboardPage from '../pages/dashboard/DashboardPage';
import CalendarPage from '../pages/calendar/CalendarPage';
import NewsPage from '../pages/news/NewsPage';
import PersonalizationPage from '../pages/personalization/PersonalizationPage';
import PersonalizationLabPage from '../pages/personalization-lab/PersonalizationLabPage';
import SettingsPage from '../pages/settings/SettingsPage';
import ProfilePage from '../pages/profile/ProfilePage';
import LoginPage from '../pages/login/LoginPage';
import RegisterPage from '../pages/register/RegisterPage';
import NotFoundPage from '../pages/not-found/NotFoundPage';

// Если пользователь уже вошёл, страницы входа/регистрации не нужны.
function PublicOnlyRoute() {
    const { isAuthenticated, isLoading } = useAuth();

    if (isAuthenticated) {
        return <Navigate to="/dashboard" replace />;
    }

    // Пока сессия восстанавливается, ничего не рендерим.
    if (isLoading) {
        return null;
    }

    return <Outlet />;
}

export default function AppRouter() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />

                <Route element={<PublicOnlyRoute />}>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/calendar" element={<CalendarPage />} />
                    <Route path="/news" element={<NewsPage />} />
                    <Route path="/personalization" element={<PersonalizationPage />} />
                    <Route path="/personalization-lab" element={<PersonalizationLabPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
            </Routes>
        </BrowserRouter>
    );
}
