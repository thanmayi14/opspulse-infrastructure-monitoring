
import { NavLink } from 'react-router-dom';
import {
  Activity,
  LayoutDashboard,
  Server,
  AlertTriangle,
  Network,
  BookOpen,
  LogOut,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';

const navigationItems = [
  {
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'Services',
    path: '/services',
    icon: Server,
  },
  {
    label: 'Incidents',
    path: '/incidents',
    icon: AlertTriangle,
  },
  {
    label: 'Dependencies',
    path: '/dependencies',
    icon: Network,
  },
  {
    label: 'Runbooks',
    path: '/runbooks',
    icon: BookOpen,
  },
];

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Activity size={27} />
          <h2>OpsPulse</h2>
        </div>

        <p className="sidebar-label">WORKSPACE</p>

        <nav className="sidebar-nav">
          {navigationItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `nav-link${isActive ? ' active' : ''}`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <Activity size={15} />
          <span>Infrastructure Monitoring</span>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div>
            <h2>OpsPulse Workspace</h2>
            <p>Infrastructure monitoring and incident management</p>
          </div>

          <div className="topbar-actions">
            <span className="user-email">
              {user?.email || 'User'}
            </span>

            <span className="user-role">
              {user?.role || 'Member'}
            </span>

            <button
              type="button"
              className="logout-button"
              onClick={logout}
            >
              <LogOut size={16} />
              Logout
            </button>
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
