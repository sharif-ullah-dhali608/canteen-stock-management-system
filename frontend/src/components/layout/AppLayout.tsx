import {
  ArrowLeftRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Ruler,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

interface NavGroup {
  label: string;
  icon: React.ReactNode;
  items: NavItem[];
}

const DASHBOARD_ITEM: NavItem = {
  to: '/dashboard',
  label: 'Dashboard',
  icon: <LayoutDashboard className="w-4 h-4" />,
  roles: ['admin', 'manager', 'stock_manager', 'cashier'],
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Inventory',
    icon: <Package className="w-4 h-4" />,
    items: [
      { to: '/products', label: 'Products', icon: <Package className="w-4 h-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
      { to: '/categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" />, roles: ['admin'] },
      { to: '/units', label: 'Units', icon: <Ruler className="w-4 h-4" />, roles: ['admin'] },
      { to: '/stock', label: 'Stock & Movements', icon: <ArrowLeftRight className="w-4 h-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
      { to: '/adjustments', label: 'Adjustments', icon: <SlidersHorizontal className="w-4 h-4" />, roles: ['admin', 'manager', 'stock_manager'] },
      { to: '/stock-counts', label: 'Physical Counts', icon: <ClipboardCheck className="w-4 h-4" />, roles: ['admin', 'manager', 'stock_manager'] },
    ],
  },
  {
    label: 'Purchasing',
    icon: <ShoppingCart className="w-4 h-4" />,
    items: [
      { to: '/suppliers', label: 'Suppliers', icon: <Truck className="w-4 h-4" />, roles: ['admin', 'manager'] },
      { to: '/purchases', label: 'Purchases', icon: <ShoppingCart className="w-4 h-4" />, roles: ['admin', 'manager'] },
    ],
  },
  {
    label: 'Management',
    icon: <Settings className="w-4 h-4" />,
    items: [
      { to: '/reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" />, roles: ['admin', 'manager'] },
      { to: '/users', label: 'Users', icon: <Users className="w-4 h-4" />, roles: ['admin'] },
      { to: '/settings', label: 'Settings & Audit', icon: <Settings className="w-4 h-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
    ],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const userRole = user?.role;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => userRole && item.roles.includes(userRole)),
      })).filter((group) => group.items.length > 0),
    [userRole],
  );

  useEffect(() => {
    const activeGroup = visibleGroups.find((group) =>
      group.items.some((item) => location.pathname.startsWith(item.to)),
    );
    if (activeGroup) {
      setExpandedGroups((current) => ({ ...current, [activeGroup.label]: true }));
    }
  }, [location.pathname, userRole, visibleGroups]);

  const currentPage = [DASHBOARD_ITEM, ...visibleGroups.flatMap((group) => group.items)].find(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
  );

  return (
    <div className="drawer lg:drawer-open min-h-screen">
      <input id="app-drawer" type="checkbox" className="drawer-toggle" />
      <div className="drawer-content flex min-h-screen flex-col bg-[#f3f6fb]">
        <header className="navbar sticky top-0 z-30 min-h-[4.5rem] border-b border-slate-200/80 bg-white/95 px-3 shadow-sm backdrop-blur md:px-6 no-print">
          <div className="flex-none lg:hidden">
            <label
              htmlFor="app-drawer"
              className="btn btn-square btn-ghost text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </label>
          </div>
          <div className="hidden flex-none lg:block">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              className="btn btn-square btn-ghost text-slate-500 hover:bg-slate-100"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <Menu className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
            </button>
          </div>
          <div className="flex flex-1 items-center gap-3 pl-1 lg:pl-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-700">
                Current workspace
              </p>
              <p className="truncate text-sm font-semibold text-slate-800">
                Canteen Stock <span className="font-normal text-slate-400">/</span>{' '}
                <span className="font-medium text-slate-600">{currentPage?.label ?? 'Inventory'}</span>
              </p>
            </div>
          </div>
          <div className="flex-none">
            <div className="dropdown dropdown-end">
              <button
                type="button"
                tabIndex={0}
                className="btn btn-ghost btn-sm gap-2 rounded-xl px-2 normal-case hover:bg-slate-100 sm:px-3"
                aria-label="Open profile menu"
              >
                <div className="avatar">
                  <div className="w-9 rounded-full bg-teal-600 text-white ring-2 ring-teal-100">
                    {user?.profileImage ? (
                      <img src={user.profileImage} alt="" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center font-semibold">
                        {user?.fullName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase())
                          .join('')}
                      </span>
                    )}
                  </div>
                </div>
                <span className="hidden text-left sm:block">
                  <span className="block text-sm font-bold text-slate-800">{user?.fullName}</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {user?.role.replace('_', ' ')}
                  </span>
                </span>
                <ChevronRight className="hidden h-4 w-4 rotate-90 text-slate-400 sm:block" />
              </button>
              <ul
                tabIndex={0}
                className="menu dropdown-content z-50 mt-3 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
              >
                <li className="menu-title px-3 py-2 text-slate-500">
                  <span>{user?.email}</span>
                </li>
                <li>
                  <NavLink to="/settings" className="rounded-xl font-medium">
                    My Profile
                  </NavLink>
                </li>
                <li>
                  <button onClick={handleLogout} className="rounded-xl font-medium text-rose-600">
                    <LogOut className="w-4 h-4" /> Log Out
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6 xl:p-8">
          <Outlet />
        </main>
      </div>

      <aside className="drawer-side z-40 no-print">
        <label htmlFor="app-drawer" aria-label="Close sidebar" className="drawer-overlay" />
        <div
          className={`flex min-h-full w-72 flex-col border-r border-slate-800 bg-[#111b2e] text-slate-200 shadow-xl transition-[width] duration-200 ${
            sidebarCollapsed ? 'lg:w-24' : 'lg:w-64'
          }`}
        >
          <div className={`flex min-h-[4.5rem] items-center border-b border-white/10 ${sidebarCollapsed ? 'justify-center px-2 lg:justify-center' : 'gap-3 px-5'}`}>
            <div className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm">
              <img src="/csm-app-icon.png" alt="Canteen Stock" className="h-9 w-9 object-contain" />
            </div>
            <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="truncate text-sm font-extrabold leading-tight tracking-wide text-white">
                Canteen Stock
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Inventory hub
              </div>
            </div>
          </div>
          <div className={`px-5 pb-2 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
            Workspace menu
          </div>
          <ul className={`flex flex-1 flex-col gap-1.5 ${sidebarCollapsed ? 'px-2 py-4' : 'px-3 pb-4'}`}>
            {user && user.role && DASHBOARD_ITEM.roles.includes(user.role) && (
              <li>
                <NavLink
                  to={DASHBOARD_ITEM.to}
                  title={sidebarCollapsed ? DASHBOARD_ITEM.label : undefined}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-teal-500 text-white shadow-lg shadow-teal-950/20'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    } ${sidebarCollapsed ? 'justify-center px-0' : ''}`
                  }
                >
                  {DASHBOARD_ITEM.icon}
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>{DASHBOARD_ITEM.label}</span>
                </NavLink>
              </li>
            )}
            {visibleGroups.map((group) => {
              const isActive = group.items.some((item) =>
                location.pathname.startsWith(item.to),
              );
              const isOpen = expandedGroups[group.label] ?? isActive;
              return (
                <li key={group.label}>
                  <button
                    type="button"
                    title={sidebarCollapsed ? group.label : undefined}
                    onClick={() => {
                      if (sidebarCollapsed) {
                        setSidebarCollapsed(false);
                        setExpandedGroups((current) => ({ ...current, [group.label]: true }));
                        return;
                      }
                      setExpandedGroups((current) => ({ ...current, [group.label]: !isOpen }));
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-white/10 text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    } ${sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''}`}
                    aria-expanded={isOpen}
                  >
                    {group.icon}
                    <span className={sidebarCollapsed ? 'lg:hidden' : ''}>{group.label}</span>
                    <ChevronRight className={`ml-auto h-4 w-4 text-slate-500 transition-transform ${isOpen ? 'rotate-90 text-teal-300' : ''} ${sidebarCollapsed ? 'lg:hidden' : ''}`} />
                  </button>
                  {isOpen && (
                    <ul className={`ml-5 mt-1 flex flex-col gap-1 border-l border-white/10 pl-3 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                      {group.items.map((item) => (
                        <li key={item.to}>
                          <NavLink
                            to={item.to}
                            className={({ isActive: linkIsActive }) =>
                              `flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors ${
                                linkIsActive
                                  ? 'bg-teal-500/15 font-semibold text-teal-200'
                                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
                              }`
                            }
                          >
                            {item.icon}
                            {item.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          <div className={`border-t border-white/10 p-3 ${sidebarCollapsed ? 'flex justify-center lg:justify-center' : ''}`}>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              className={`flex min-h-10 items-center gap-3 rounded-xl text-xs font-semibold text-slate-400 transition-colors hover:bg-white/10 hover:text-white ${
                sidebarCollapsed ? 'w-full justify-center px-3 lg:w-auto' : 'w-full px-3'
              }`}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Collapse sidebar</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
