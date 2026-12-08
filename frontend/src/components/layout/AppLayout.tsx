import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Ruler,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/lib/api';
import { ApiResponse, Product, UserRole } from '@/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let capturedInstallPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    capturedInstallPrompt = e as BeforeInstallPromptEvent;
  });
}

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
  icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
  roles: ['admin', 'manager', 'stock_manager', 'cashier'],
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Inventory',
    icon: <Package className="h-[18px] w-[18px]" />,
    items: [
      { to: '/products', label: 'Products', icon: <Package className="h-4 w-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
      { to: '/categories', label: 'Categories', icon: <FolderTree className="h-4 w-4" />, roles: ['admin'] },
      { to: '/units', label: 'Units', icon: <Ruler className="h-4 w-4" />, roles: ['admin'] },
      { to: '/stock', label: 'Stock & Movements', icon: <ArrowLeftRight className="h-4 w-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
      { to: '/adjustments', label: 'Adjustments', icon: <SlidersHorizontal className="h-4 w-4" />, roles: ['admin', 'manager', 'stock_manager'] },
      { to: '/stock-counts', label: 'Physical Counts', icon: <ClipboardCheck className="h-4 w-4" />, roles: ['admin', 'manager', 'stock_manager'] },
    ],
  },
  {
    label: 'Purchasing',
    icon: <ShoppingCart className="h-[18px] w-[18px]" />,
    items: [
      { to: '/suppliers', label: 'Suppliers', icon: <Truck className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/purchases', label: 'Purchases', icon: <ShoppingCart className="h-4 w-4" />, roles: ['admin', 'manager'] },
    ],
  },
  {
    label: 'Expenditure',
    icon: <Wallet className="h-[18px] w-[18px]" />,
    items: [
      { to: '/expense-categories/add', label: 'Add Category', icon: <FolderTree className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/expense-categories', label: 'Category List', icon: <FolderTree className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/expenses/add', label: 'Add Expense', icon: <Wallet className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/expenses', label: 'Expense List', icon: <ArrowLeftRight className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/expenses/monthly-report', label: 'Monthwise Report', icon: <BarChart3 className="h-4 w-4" />, roles: ['admin', 'manager'] },
    ],
  },
  {
    label: 'Cash & Sales',
    icon: <Wallet className="h-[18px] w-[18px]" />,
    items: [
      { to: '/cash-balance', label: 'Daily Balance', icon: <Wallet className="h-4 w-4" />, roles: ['admin', 'manager'] },
    ],
  },
  {
    label: 'Management',
    icon: <Settings className="h-[18px] w-[18px]" />,
    items: [
      { to: '/reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" />, roles: ['admin', 'manager'] },
      { to: '/users', label: 'Users', icon: <Users className="h-4 w-4" />, roles: ['admin'] },
      { to: '/user-groups', label: 'User Groups', icon: <ClipboardCheck className="h-4 w-4" />, roles: ['admin'] },
      { to: '/settings', label: 'Settings & Audit', icon: <Settings className="h-4 w-4" />, roles: ['admin', 'manager', 'stock_manager', 'cashier'] },
    ],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedInstallPrompt,
  );
  const [isInstalled, setIsInstalled] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches,
  );
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRole = user?.role;

  const { data: notifData } = useQuery({
    queryKey: ['nav-notifications'],
    enabled: Boolean(user),
    refetchInterval: 60_000,
    queryFn: async () => {
      const [lowStockRes, pendingRes] = await Promise.all([
        api.get<ApiResponse<Product[]>>('/dashboard/low-stock'),
        api.get<ApiResponse<{ adjustments: { _id: string }[]; stockCounts: { _id: string }[] }>>(
          '/dashboard/pending-approvals',
        ),
      ]);
      return {
        lowStock: lowStockRes.data.data ?? [],
        pendingAdjustments: pendingRes.data.data?.adjustments?.length ?? 0,
        pendingCounts: pendingRes.data.data?.stockCounts?.length ?? 0,
      };
    },
  });

  const notifications = useMemo(() => {
    const items: { id: string; title: string; subtitle: string; to: string; tone: 'amber' | 'sky' }[] = [];
    for (const p of notifData?.lowStock ?? []) {
      items.push({
        id: `low-${p._id}`,
        title: `Low Stock: ${p.name}`,
        subtitle: `Available: ${p.currentStock ?? 0} (Min: ${p.minimumStock})`,
        to: '/stock',
        tone: 'amber',
      });
    }
    if ((notifData?.pendingAdjustments ?? 0) > 0 && userRole && ['admin', 'manager', 'stock_manager'].includes(userRole)) {
      items.push({
        id: 'pending-adj',
        title: `${notifData!.pendingAdjustments} Pending Adjustment(s)`,
        subtitle: 'Waiting for manager review',
        to: '/adjustments',
        tone: 'sky',
      });
    }
    if ((notifData?.pendingCounts ?? 0) > 0 && userRole && ['admin', 'manager', 'stock_manager'].includes(userRole)) {
      items.push({
        id: 'pending-counts',
        title: `${notifData!.pendingCounts} Submitted Stock Count(s)`,
        subtitle: 'Ready for approval',
        to: '/stock-counts',
        tone: 'sky',
      });
    }
    return items;
  }, [notifData, userRole]);

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (capturedInstallPrompt) {
      setInstallPrompt(capturedInstallPrompt);
    }
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      capturedInstallPrompt = e as BeforeInstallPromptEvent;
      setInstallPrompt(capturedInstallPrompt);
    };
    const handleAppInstalled = () => {
      capturedInstallPrompt = null;
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    const promptEvent = installPrompt ?? capturedInstallPrompt;
    if (promptEvent) {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        capturedInstallPrompt = null;
        setInstallPrompt(null);
      }
      return;
    }
    window.alert(
      'To install this app: click the Install icon in your browser address bar, or open the browser menu (⋮) and choose "Install CSM".',
    );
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
  }, [location.pathname, visibleGroups]);

  const currentPage = [DASHBOARD_ITEM, ...visibleGroups.flatMap((group) => group.items)].find(
    (item) => location.pathname === item.to,
  );

  const userInitials = user?.fullName
    ?.split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'AD';

  return (
    <div className="drawer lg:drawer-open min-h-screen bg-[#f4f7fa]">
      <input id="app-drawer" type="checkbox" className="drawer-toggle" />

      {/* Main Content Area */}
      <div className="drawer-content flex min-h-screen min-w-0 flex-col bg-[#f4f7fa] pb-16 lg:pb-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-[76px] w-full items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3 sm:px-4 md:pr-7 lg:pl-9 no-print">
          {/* Left: Current Workspace Card */}
          <div className="flex min-w-0 flex-1 items-center">
            <NavLink
              to="/dashboard"
              className="flex min-w-0 max-w-full items-center gap-2.5 rounded-2xl border border-teal-200/80 bg-white px-2.5 py-1.5 shadow-[0_2px_12px_rgba(20,184,166,0.08)] sm:gap-3.5 sm:px-3 sm:py-2"
            >
              <div className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-teal-900/90 to-emerald-800/80 p-1 shadow-sm ring-1 ring-teal-500/30 sm:h-10 sm:w-10">
                <img
                  src="/csm-app-icon.png"
                  alt="Canteen Stock"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="min-w-0 pr-1">
                <p className="hidden text-[10px] font-extrabold uppercase tracking-[0.14em] text-teal-600 sm:block">
                  Current Workspace
                </p>
                <div className="flex items-center gap-1.5 truncate text-xs font-bold text-slate-800 sm:text-sm">
                  <span className="truncate">Canteen Stock</span>
                  <span className="hidden font-normal text-slate-400 sm:inline">/</span>
                  <span className="hidden truncate font-semibold text-slate-600 sm:inline">
                    {currentPage?.label ?? 'Overview'}
                  </span>
                </div>
                <p className="truncate text-[10px] font-semibold text-teal-600 sm:hidden">
                  {currentPage?.label ?? 'Overview'}
                </p>
              </div>
            </NavLink>
          </div>

          {/* Right: Install App + Notification Bell + User Profile Dropdown */}
          <div className="flex flex-none items-center gap-2 sm:gap-4">
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-2.5 text-xs font-bold text-teal-700 transition-colors hover:bg-teal-100 sm:px-3"
                title="Install Canteen Stock App"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <Bell className="h-5 w-5" />
                {notifications.length > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-50 mt-3 w-72 origin-top-right overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl ring-1 ring-black/5 sm:w-80">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Notifications
                    </p>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                      {notifications.length} active
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-400">
                      All caught up! No pending alerts.
                    </div>
                  ) : (
                    <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.map((n) => (
                        <NavLink
                          key={n.id}
                          to={n.to}
                          onClick={() => setNotifOpen(false)}
                          className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
                        >
                          <div
                            className={`mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-lg ${
                              n.tone === 'amber'
                                ? 'bg-amber-50 text-amber-600'
                                : 'bg-sky-50 text-sky-600'
                            }`}
                          >
                            {n.tone === 'amber' ? (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            ) : (
                              <ClipboardCheck className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-800">{n.title}</p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {n.subtitle}
                            </p>
                          </div>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="hidden h-7 w-[1px] bg-slate-200 sm:block" />

            {/* User Profile */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex cursor-pointer items-center gap-2.5 focus:outline-none"
                aria-expanded={profileMenuOpen}
                aria-label="Open profile menu"
              >
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-teal-600 text-sm font-bold text-white shadow-sm ring-2 ring-teal-100">
                  {user?.profileImage ? (
                    <img src={user.profileImage} alt={user.fullName} className="h-full w-full object-cover" />
                  ) : (
                    <span>{userInitials}</span>
                  )}
                </div>

                <div className="hidden text-left sm:block">
                  <p className="text-sm font-bold leading-tight text-slate-800">
                    {user?.fullName || 'Admin'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium capitalize text-slate-400">
                    {user?.role?.replace('_', ' ') || 'Admin'}
                  </p>
                </div>

                <ChevronDown
                  className={`hidden h-4 w-4 text-slate-400 transition-transform duration-200 sm:block ${profileMenuOpen ? 'rotate-180' : ''
                    }`}
                />
              </button>

              {/* Profile Dropdown Menu */}
              {profileMenuOpen && (
                <div className="absolute right-0 z-50 mt-3 w-56 origin-top-right rounded-2xl border border-slate-100 bg-white py-2 shadow-xl ring-1 ring-black/5">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <p className="truncate text-xs font-semibold text-slate-800">{user?.fullName}</p>
                    <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
                  </div>

                  <div className="space-y-0.5 p-1.5">
                    <NavLink
                      to="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      My Profile
                    </NavLink>
                    <NavLink
                      to="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      Settings
                    </NavLink>
                  </div>

                  <div className="border-t border-slate-100 p-1.5">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-500 transition-colors hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Log Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 p-4 md:p-6 xl:p-8">
          <Outlet />
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200/80 bg-white px-4 py-4 text-xs text-slate-500 md:px-6 xl:px-8 no-print">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="font-medium text-slate-600">
              © {new Date().getFullYear()} Developed with{' '}
              <span className="text-rose-500" aria-label="love">♥</span> by{' '}
              <span className="font-bold text-teal-700">Sharif Ullah Dhali</span>
            </p>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-400">
              <span>Canteen Stock Management System</span>
              <span className="hidden sm:inline">•</span>
              <NavLink to="/dashboard" className="transition-colors hover:text-teal-600">
                Dashboard
              </NavLink>
              <NavLink to="/settings" className="transition-colors hover:text-teal-600">
                Settings
              </NavLink>
            </div>
          </div>
        </footer>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur lg:hidden no-print"
        >
          <div className="grid h-16 grid-cols-5 items-center px-1">
            <NavLink
              to="/dashboard"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-teal-600' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Home</span>
            </NavLink>

            <NavLink
              to="/products"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-teal-600' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Package className="h-4 w-4" />
              <span>Products</span>
            </NavLink>

            <NavLink
              to="/stock"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-teal-600' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Stock</span>
            </NavLink>

            {userRole && ['admin', 'manager'].includes(userRole) ? (
              <NavLink
                to="/cash-balance"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-teal-600' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                <Wallet className="h-4 w-4" />
                <span>Cash</span>
              </NavLink>
            ) : (
              <NavLink
                to="/adjustments"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-teal-600' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Adjust</span>
              </NavLink>
            )}

            <label
              htmlFor="app-drawer"
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-slate-800"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </label>
          </div>
        </nav>
      </div>

      {/* Left Sidebar (lg:!overflow-visible prevents clipping the floating toggle button) */}
      <aside className="drawer-side z-40 lg:!overflow-visible no-print">
        <label htmlFor="app-drawer" aria-label="Close sidebar" className="drawer-overlay" />
        <div
          className={`relative flex min-h-full flex-col bg-[#11192a] text-slate-300 transition-all duration-300 ${sidebarCollapsed ? 'w-[84px]' : 'w-[260px]'
            }`}
        >
          {/* Sidebar Brand Logo Header */}
          <div
            className={`relative flex h-[76px] items-center border-b border-slate-800/80 ${sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-5'
              }`}
          >
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-teal-900/90 to-emerald-800/80 p-1.5 shadow-inner ring-1 ring-teal-500/30">
              <img src="/csm-app-icon.png" alt="Canteen Stock" className="h-8 w-8 object-contain" />
            </div>

            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-base font-extrabold tracking-tight text-white">
                    Canteen
                  </span>
                  <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-400">
                    POS
                  </span>
                </div>
                <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">
                  Inventory Hub
                </p>
              </div>
            )}

            {/* Floating Circular Toggle Button Centered on Right Border */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="hidden lg:flex absolute -right-4 top-1/2 z-50 h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-teal-600 text-white shadow-md ring-[3px] ring-white transition-transform hover:scale-105 hover:bg-teal-500 focus:outline-none"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4 stroke-[2.5]" />
              ) : (
                <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
              )}
            </button>
          </div>

          {/* Navigation Menu */}
          <div className="scrollbar-none flex-1 overflow-y-auto px-3 py-5">
            <ul className="space-y-1.5">
              {/* Dashboard Single Link */}
              {user && user.role && DASHBOARD_ITEM.roles.includes(user.role) && (
                <li>
                  <NavLink
                    to={DASHBOARD_ITEM.to}
                    title={sidebarCollapsed ? DASHBOARD_ITEM.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition-all duration-150 ${isActive
                        ? 'bg-teal-600 text-white shadow-lg shadow-teal-900/30'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                      } ${sidebarCollapsed ? 'justify-center px-0' : ''}`
                    }
                  >
                    {DASHBOARD_ITEM.icon}
                    {!sidebarCollapsed && <span>{DASHBOARD_ITEM.label}</span>}
                  </NavLink>
                </li>
              )}

              {/* Collapsible Menu Groups */}
              {visibleGroups.map((group) => {
                const isGroupActive = group.items.some((item) =>
                  location.pathname.startsWith(item.to),
                );
                const isOpen = expandedGroups[group.label] ?? isGroupActive;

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
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors ${isGroupActive && !isOpen
                        ? 'bg-slate-800/80 text-white'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                        } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                      aria-expanded={isOpen}
                    >
                      <span className={isGroupActive ? 'text-teal-400' : ''}>{group.icon}</span>
                      {!sidebarCollapsed && (
                        <>
                          <span className="flex-1 truncate">{group.label}</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180 text-slate-300' : ''
                              }`}
                          />
                        </>
                      )}
                    </button>

                    {/* Submenu Items */}
                    {isOpen && !sidebarCollapsed && (
                      <ul className="ml-5 mt-1 space-y-1 border-l border-slate-700/70 pl-3">
                        {group.items.map((item) => (
                          <li key={item.to}>
                            <NavLink
                              to={item.to}
                              end
                              className={({ isActive }) =>
                                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-all ${isActive
                                  ? 'bg-teal-600 font-semibold text-white shadow-sm shadow-teal-900/20'
                                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                                }`
                              }
                            >
                              {item.icon}
                              <span className="truncate">{item.label}</span>
                            </NavLink>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Bottom Log Out Section */}
          <div className="border-t border-slate-800/80 p-3">
            <button
              type="button"
              onClick={handleLogout}
              title={sidebarCollapsed ? 'Log Out' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-400 ${sidebarCollapsed ? 'justify-center px-0' : ''
                }`}
            >
              <LogOut className="h-[18px] w-[18px]" />
              {!sidebarCollapsed && <span>Log Out</span>}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}