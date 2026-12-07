import {
  ArrowLeftRight,
  BarChart3,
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
  Truck,
  Users,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager', 'cashier'],
  },
  {
    to: '/products',
    label: 'Products',
    icon: <Package className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager', 'cashier'],
  },
  {
    to: '/categories',
    label: 'Categories',
    icon: <FolderTree className="w-4 h-4" />,
    roles: ['admin'],
  },
  {
    to: '/units',
    label: 'Units',
    icon: <Ruler className="w-4 h-4" />,
    roles: ['admin'],
  },
  {
    to: '/suppliers',
    label: 'Suppliers',
    icon: <Truck className="w-4 h-4" />,
    roles: ['admin', 'manager'],
  },
  {
    to: '/purchases',
    label: 'Purchases',
    icon: <ShoppingCart className="w-4 h-4" />,
    roles: ['admin', 'manager'],
  },
  {
    to: '/stock',
    label: 'Stock & Movements',
    icon: <ArrowLeftRight className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager', 'cashier'],
  },
  {
    to: '/adjustments',
    label: 'Adjustments',
    icon: <SlidersHorizontal className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager'],
  },
  {
    to: '/stock-counts',
    label: 'Physical Counts',
    icon: <ClipboardCheck className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager'],
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: <BarChart3 className="w-4 h-4" />,
    roles: ['admin', 'manager'],
  },
  {
    to: '/users',
    label: 'Users',
    icon: <Users className="w-4 h-4" />,
    roles: ['admin'],
  },
  {
    to: '/settings',
    label: 'Settings & Audit',
    icon: <Settings className="w-4 h-4" />,
    roles: ['admin', 'manager', 'stock_manager', 'cashier'],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleItems = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  return (
    <div className="drawer lg:drawer-open min-h-screen">
      <input id="app-drawer" type="checkbox" className="drawer-toggle" />
      <div className="drawer-content flex flex-col bg-base-200">
        <header className="navbar bg-base-100 border-b border-base-300 px-4 no-print">
          <div className="flex-none lg:hidden">
            <label htmlFor="app-drawer" className="btn btn-square btn-ghost" aria-label="Open menu">
              <Menu className="w-5 h-5" />
            </label>
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/csm-app-icon.png" alt="CSM" className="h-9 w-9 object-contain" />
              <span className="font-bold">CSM</span>
            </div>
          </div>
          <div className="flex-none flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold">{user?.fullName}</div>
              <div className="text-xs text-base-content/60 uppercase">{user?.role.replace('_', ' ')}</div>
            </div>
            <button onClick={handleLogout} className="btn btn-ghost btn-sm text-error gap-1">
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <aside className="drawer-side z-40 no-print">
        <label htmlFor="app-drawer" aria-label="Close sidebar" className="drawer-overlay" />
        <div className="w-64 min-h-full bg-base-100 border-r border-base-300 flex flex-col">
          <div className="p-4 border-b border-base-300 flex items-center gap-3">
            <img
              src="/csm-app-icon.png"
              alt="CSM"
              className="h-12 w-12 object-contain"
            />
            <div>
              <div className="font-bold text-base leading-tight">Canteen Stock</div>
              <div className="text-xs text-base-content/60">Inventory System</div>
            </div>
          </div>
          <ul className="menu p-3 gap-1 flex-1">
            {visibleItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    isActive ? 'active font-semibold' : 'font-medium'
                  }
                >
                  {item.icon}
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
