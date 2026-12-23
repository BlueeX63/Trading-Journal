import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  PlusCircle,
  Calendar,
  BarChart3,
  Brain,
  ClipboardCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { prefetchEndpoint } from '../services/api.js';
import { routePrefetchers } from '../App.jsx';
import { getDateRangeBounds } from '../utils/format.js';

function prefetchRoute(to) {
  routePrefetchers[to]?.().catch(() => null);
  if (to === '/') {
    const { from, to: end } = getDateRangeBounds('90d');
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (end) qs.set('to', end);
    prefetchEndpoint(`/api/analytics?${qs.toString()}`);
  } else if (to === '/journal') {
    prefetchEndpoint('/api/trades?includeScreenshots=false');
  } else if (to === '/analytics' || to === '/psychology') {
    prefetchEndpoint('/api/analytics?');
  }
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/journal', label: 'Trade Journal', icon: BookOpen },
  { to: '/new-trade', label: 'New Trade', icon: PlusCircle },
  { to: '/calendar', label: 'Trading Calendar', icon: Calendar },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/psychology', label: 'Psychology', icon: Brain },
  { to: '/reviews', label: 'Reviews', icon: ClipboardCheck },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/': 'OVERVIEW',
  '/journal': 'TRADE JOURNAL',
  '/new-trade': 'NEW TRADE',
  '/calendar': 'TRADING CALENDAR',
  '/analytics': 'PERFORMANCE ANALYTICS',
  '/psychology': 'PSYCHOLOGY',
  '/reviews': 'REVIEWS',
  '/settings': 'SETTINGS',
};

export function BrandMark({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="w-6 h-6 shrink-0 border border-gold/60 bg-gold/10 flex items-center justify-center rounded-xs">
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" aria-hidden="true">
          <path d="M2 12L6 8L9 10.5L14 4" stroke="#D6AD72" strokeWidth="1.6" strokeLinecap="square" />
          <path d="M10.5 4H14V7.5" stroke="#D6AD72" strokeWidth="1.6" strokeLinecap="square" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-ui text-[12px] font-semibold tracking-[0.14em] text-ink">
            EDGE JOURNAL
          </div>
          <div className="text-[9.5px] text-muted tracking-[0.04em] mt-0.5">
            SMC Execution Ledger
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout, storageMode, accounts } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const defaultAccount = accounts.find((a) => a.is_default) || accounts[0];

  const pageTitle = location.pathname.startsWith('/trades/') && location.pathname.endsWith('/edit')
    ? 'EDIT TRADE'
    : ROUTE_TITLES[location.pathname] || 'WORKSPACE';

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-sidebar border-r border-line">
      {/* Brand header */}
      <div
        className={`h-12 flex items-center border-b border-line shrink-0 ${
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        <NavLink to="/" onClick={() => setMobileOpen(false)}>
          <BrandMark compact={collapsed && !isMobile} />
        </NavLink>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="text-muted hover:text-ink p-1"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          !collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="text-muted hover:text-ink p-1 rounded-xs transition-colors"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && !isMobile && (
        <div className="flex justify-center py-2 border-b border-line/60">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="text-muted hover:text-ink p-1 rounded-xs transition-colors"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5" aria-label="Primary navigation">
        {!collapsed || isMobile ? (
          <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted/70">
            Workspace
          </div>
        ) : null}
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            onMouseEnter={() => prefetchRoute(to)}
            onFocus={() => prefetchRoute(to)}
            title={collapsed && !isMobile ? label : undefined}
            className={({ isActive }) =>
              `relative flex items-center gap-2.5 rounded-xs transition-colors text-[12.5px] font-medium ${
                collapsed && !isMobile ? 'justify-center px-0 py-2' : 'px-2.5 py-1.5'
              } ${
                isActive
                  ? 'bg-elevated text-ink'
                  : 'text-muted hover:text-ink hover:bg-surface'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-1 bottom-1 w-[2px] bg-gold" aria-hidden="true" />
                )}
                <Icon className={`w-[15px] h-[15px] shrink-0 ${isActive ? 'text-gold' : ''}`} strokeWidth={1.75} />
                {(!collapsed || isMobile) && <span className="truncate">{label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="border-t border-line p-2.5 shrink-0">
        {(!collapsed || isMobile) ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-ink truncate">
                  {user?.full_name || 'Trader'}
                </div>
                <div className="text-[10.5px] text-muted truncate">
                  {defaultAccount?.name || user?.email}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="text-muted hover:text-loss p-1.5 rounded-xs hover:bg-surface transition-colors shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between px-1 pt-1.5 border-t border-line/60 text-[10px] font-mono text-muted">
              <span className="uppercase tracking-wider">
                {storageMode === 'supabase' ? 'Supabase RLS' : 'Local Mode'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-profit" />
                LIVE
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              className="text-muted hover:text-loss p-1.5 rounded-xs hover:bg-surface transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-bg text-ink">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-150 sticky top-0 h-screen ${
          collapsed ? 'w-[54px]' : 'w-[216px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-[230px] h-full">{sidebarContent(true)}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="h-12 border-b border-line bg-bg/95 sticky top-0 z-30 flex items-center justify-between px-4 lg:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden text-muted hover:text-ink p-1 -ml-1"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-[11px] font-mono tracking-[0.09em] truncate">
              <span className="text-muted hidden sm:inline">EDGE JOURNAL</span>
              <span className="text-line hidden sm:inline">/</span>
              <span className="text-ink font-medium">{pageTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="text-[11px] font-mono text-muted hidden sm:inline tabular">
              {todayFormatted}
            </span>
            {location.pathname !== '/new-trade' && (
              <button
                type="button"
                onClick={() => navigate('/new-trade')}
                className="ej-btn-primary py-1 px-2.5 text-[11.5px]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Log Trade</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 min-w-0 px-4 lg:px-6 py-5 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
