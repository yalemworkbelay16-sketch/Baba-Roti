import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import BabaRotiLogo from '../ui/BabaRotiLogo';
import { SIDEBAR_THEMES } from '../../config/sidebarThemes';
import { useTheme } from '../../context/ThemeContext';

// ── Material UI Icons (@mui/icons-material) ──────────────────────────
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import LayersRoundedIcon from '@mui/icons-material/LayersRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import MoveToInboxRoundedIcon from '@mui/icons-material/MoveToInboxRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import DeleteSweepRoundedIcon from '@mui/icons-material/DeleteSweepRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PaidRoundedIcon from '@mui/icons-material/PaidRounded';
import RestaurantMenuRoundedIcon from '@mui/icons-material/RestaurantMenuRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import CoffeeRoundedIcon from '@mui/icons-material/CoffeeRounded';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import WidgetsRoundedIcon from '@mui/icons-material/WidgetsRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import ScaleRoundedIcon from '@mui/icons-material/ScaleRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import ShoppingBagRoundedIcon from '@mui/icons-material/ShoppingBagRounded';
import CreditCardRoundedIcon from '@mui/icons-material/CreditCardRounded';
import SpaRoundedIcon from '@mui/icons-material/SpaRounded';
import LocalFireDepartmentRoundedIcon from '@mui/icons-material/LocalFireDepartmentRounded';
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded';
import ManageAccountsRoundedIcon from '@mui/icons-material/ManageAccountsRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import SyncAltRoundedIcon from '@mui/icons-material/SyncAltRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import CircleRoundedIcon from '@mui/icons-material/CircleRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';

const resolveSidebarTheme = (sidebarThemeId, isDark) => {
  const chosen = SIDEBAR_THEMES[sidebarThemeId] || SIDEBAR_THEMES.blueblack;
  if (isDark && chosen?.isLight) {
    return SIDEBAR_THEMES.blueblack;
  }
  return chosen;
};

// ── Submenu Link Definitions ──────────────────────────────────────────
const STOCK_ITEMS = [
  { to: '/transactions', label: 'All Movements', icon: SwapHorizRoundedIcon, end: true },
  { to: '/transactions/cash-grv', label: 'Cash Goods Receiving', icon: ShoppingBagRoundedIcon },
  { to: '/transactions/credit-grv', label: 'Credit Goods Receiving', icon: CreditCardRoundedIcon },
  { to: '/transactions/fresh-bazaar', label: 'Fresh Bazaar Receiving', icon: SpaRoundedIcon },
  { to: '/transactions/pos-adjustment', label: 'Positive Adjustment', icon: TrendingUpRoundedIcon },
  { to: '/transactions/disposal', label: 'Goods Disposal', icon: LocalFireDepartmentRoundedIcon },
  { to: '/transactions/neg-adjustment', label: 'Negative Adjustment', icon: TrendingDownRoundedIcon },
  { to: '/sales-import', label: 'Import Sales Report', icon: CloudUploadRoundedIcon },
];
const REPORT_ITEMS = [
  { to: '/reports/summary', label: 'Overview Summary', icon: AssessmentRoundedIcon },
  { to: '/reports/stock-balance', label: 'Stock Balance Sheet', icon: ScaleRoundedIcon },
  { to: '/reports/inventory-count', label: 'Inventory Count', icon: FactCheckRoundedIcon },
  { to: '/reports/daily', label: 'Daily Report', icon: CalendarMonthRoundedIcon },
  { to: '/reports/cash-grv', label: 'Cash GRV Report', icon: ShoppingBagRoundedIcon },
  { to: '/reports/credit-grv', label: 'Credit GRV Report', icon: CreditCardRoundedIcon },
  { to: '/reports/fresh-bazaar', label: 'Fresh Bazaar Report', icon: SpaRoundedIcon },
  { to: '/reports/pos-adjustment', label: '+ve Adjustment Report', icon: TrendingUpRoundedIcon },
  { to: '/reports/disposal', label: 'Disposal Report', icon: LocalFireDepartmentRoundedIcon },
  { to: '/reports/neg-adjustment', label: '−ve Adjustment Report', icon: TrendingDownRoundedIcon },
  { to: '/reports/stock-levels', label: 'Stock Levels', icon: WidgetsRoundedIcon },
  { to: '/reports/purchases', label: 'Purchase History', icon: HistoryRoundedIcon },
];

/* ── Sub-item Link (Compact & Refined) ── */
const SubLink = ({ to, label, icon: Icon, end = false, onClick, target, rel, isItemActive, badge }) => {
  const { sidebarTheme } = useAuth();
  const { isDark } = useTheme();
  const theme = resolveSidebarTheme(sidebarTheme, isDark);
  const location = useLocation();

  const active = typeof isItemActive === 'boolean'
    ? isItemActive
    : (to.includes('?')
      ? (location.pathname + location.search === to)
      : (to === '/materials'
        ? (location.pathname === '/materials' && !location.search)
        : (end ? location.pathname === to : location.pathname.startsWith(to))));

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      target={target}
      rel={rel}
      className={() =>
        `group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-all duration-150 ${active
          ? theme.subitemActive
          : theme.subitemInactive
        }`
      }
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center transition-colors ${active
          ? (theme.isLight ? 'text-white' : 'text-white')
          : (theme.isLight ? 'text-slate-500 group-hover:text-slate-900' : 'text-white/75 group-hover:text-white')
          }`}>
          <Icon sx={{ fontSize: 15 }} />
        </span>
        <span className="truncate">{label}</span>
      </div>
      {badge !== undefined && badge !== null && (
        <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ml-1.5 shrink-0 tabular ${active
          ? (theme.isLight ? 'bg-white/25 text-white' : 'bg-white/25 text-white')
          : (theme.isLight ? 'bg-slate-200 text-slate-700' : 'bg-white/15 text-white/85')
          }`}>
          {badge}
        </span>
      )}
    </NavLink>
  );
};
/* ── Section Label (OPERATIONS, ADMIN) with subtle divider ── */
const SectionLabel = ({ children, collapsed }) => {
  const { sidebarTheme } = useAuth();
  const { isDark } = useTheme();
  const theme = resolveSidebarTheme(sidebarTheme, isDark);

  return collapsed ? (
    <div className={`my-2 mx-2 border-t ${theme.isLight ? 'border-slate-200' : 'border-white/15'}`} />
  ) : (
    <div className="px-2.5 pt-3 pb-1 flex items-center gap-2 select-none">
      <span className={`text-[10.5px] font-extrabold uppercase tracking-[0.14em] ${theme.sectionLabelText || 'text-white/60'}`}>
        {children}
      </span>
      <div className={`h-[1px] flex-1 bg-gradient-to-r ${theme.sectionDivider}`} />
    </div>
  );
};
/* ── Collapsible Menu Group (Compact & Proportional) ── */
const CollapsibleNav = ({
  label,
  subtitle,
  icon: Icon,
  iconGradient,
  isActive,
  open,
  onToggle,
  children,
  collapsed,
}) => {
  const { sidebarTheme, useMaterialIcons } = useAuth();
  const { isDark } = useTheme();
  const theme = resolveSidebarTheme(sidebarTheme, isDark);

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        title={collapsed ? label : undefined}
        className={`group w-full flex items-center gap-2.5 rounded-xl py-1.5 px-2 text-left transition-all duration-150 cursor-pointer ${collapsed ? 'justify-center py-2 px-0' : ''
          } ${isActive
            ? theme.activeLink
            : theme.hoverLink
          }`}
      >
        {/* Sleek Icon: Material UI colorful squircle OR Classic minimal icon */}
        {useMaterialIcons ? (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-transform duration-150 group-hover:scale-105 ${isActive ? 'ring-1.5 ring-white/40' : ''
              }`}
            style={{
              background: iconGradient,
              boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
            }}
          >
            <Icon sx={{ fontSize: 17 }} />
          </span>
        ) : (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-150 group-hover:scale-105 ${isActive
              ? (theme.isLight ? 'bg-blue-600 text-white shadow-xs' : 'bg-white/20 text-white shadow-xs')
              : (theme.isLight ? 'bg-slate-200/80 text-slate-700 group-hover:bg-slate-300 group-hover:text-slate-900' : 'bg-white/[0.08] text-white/85 group-hover:bg-white/[0.14] group-hover:text-white')
              }`}
          >
            <Icon sx={{ fontSize: 17 }} />
          </span>
        )}

        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className={`text-[13px] font-bold tracking-tight leading-snug ${isActive ? 'text-white' : (theme.isLight ? 'text-slate-800 group-hover:text-slate-950' : 'text-white')
                }`}>
                {label}
              </p>
              {subtitle && (
                <p
                  className={`text-[10.5px] truncate leading-tight mt-0.5 ${isActive ? theme.subtitleActive : theme.subtitleInactive
                    }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
            <span
              className={`flex items-center justify-center transition-transform duration-150 ${isActive ? 'text-white' : (theme.isLight ? 'text-slate-400 group-hover:text-slate-800' : 'text-white/50 group-hover:text-white')
                } ${open ? 'rotate-90' : ''
                }`}
            >
              <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />
            </span>
          </>
        )}
      </button>

      {open && !collapsed && (
        <div className={`mt-0.5 ml-3 pl-2 py-0.5 space-y-0.5 border-l-2 rounded-r-lg ${theme.isLight
          ? 'border-blue-400/50 bg-slate-100/70'
          : 'border-white/20 bg-black/15 backdrop-blur-xs'
          }`}>
          {children}
        </div>
      )}
    </div>
  );
};

/* ── Standalone Navigation Link (Compact & Proportional) ── */
const MenuLink = ({
  to,
  label,
  subtitle,
  icon: Icon,
  iconGradient,
  end = false,
  collapsed = false,
  onClick,
}) => {
  const { sidebarTheme, useMaterialIcons } = useAuth();
  const { isDark } = useTheme();
  const theme = resolveSidebarTheme(sidebarTheme, isDark);

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `group flex items-center gap-2.5 rounded-xl py-1.5 px-2 transition-all duration-150 cursor-pointer ${collapsed ? 'justify-center py-2 px-0' : ''
        } ${isActive
          ? theme.activeLink
          : theme.hoverLink
        }`
      }
    >
      {({ isActive }) => (
        <>
          {/* Sleek Icon: Material UI colorful squircle OR Classic minimal icon */}
          {useMaterialIcons ? (
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-transform duration-150 group-hover:scale-105 ${isActive ? 'ring-1.5 ring-white/40' : ''
                }`}
              style={{
                background: iconGradient,
                boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
              }}
            >
              <Icon sx={{ fontSize: 17 }} />
            </span>
          ) : (
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-150 group-hover:scale-105 ${isActive
                ? (theme.isLight ? 'bg-blue-600 text-white shadow-xs' : 'bg-white/20 text-white shadow-xs')
                : (theme.isLight ? 'bg-slate-200/80 text-slate-700 group-hover:bg-slate-300 group-hover:text-slate-900' : 'bg-white/[0.08] text-white/85 group-hover:bg-white/[0.14] group-hover:text-white')
                }`}
            >
              <Icon sx={{ fontSize: 17 }} />
            </span>
          )}

          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className={`text-[13px] font-bold tracking-tight leading-snug ${isActive ? 'text-white' : (theme.isLight ? 'text-slate-800 group-hover:text-slate-950' : 'text-white')
                  }`}>
                  {label}
                </p>
                {subtitle && (
                  <p
                    className={`text-[10.5px] truncate leading-tight mt-0.5 ${isActive ? theme.subtitleActive : theme.subtitleInactive
                      }`}
                  >
                    {subtitle}
                  </p>
                )}
              </div>
              <span className={`flex items-center justify-center group-hover:translate-x-0.5 transition-all ${isActive ? 'text-white' : (theme.isLight ? 'text-slate-400 group-hover:text-slate-800' : 'text-white/45 group-hover:text-white')
                }`}>
                <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />
              </span>
            </>
          )}
        </>
      )}
    </NavLink>
  );
};

/* ══════════════════════════════════════════
   SIDEBAR COMPONENT
══════════════════════════════════════════ */
const Sidebar = ({
  open,
  onClose,
  collapsed = false,
  onToggleCollapse,
  onExpand,
}) => {
  const { user, can, canSeeNav, sidebarTheme, useMaterialIcons, getDefaultLandingUrl } = useAuth();
  const { isAmharic, t } = useLanguage();
  const { isDark } = useTheme();
  const theme = resolveSidebarTheme(sidebarTheme, isDark);
  const location = useLocation();
  const navigate = useNavigate();

  // Header click handler: expands collapsed sidebar without forcing an accidental redirect to dashboard
  const handleHeaderClick = (e) => {
    if (collapsed && onExpand) {
      onExpand();
      return;
    }
    // Clicking the header does not redirect to dashboard while working inside a page;
    // dedicated Dashboard navigation item is provided right below in the menu.
  };

  // Active route helpers
  const onTransactions =
    location.pathname.startsWith('/transactions') || location.pathname === '/sales-import';
  const onReports = location.pathname.startsWith('/reports');
  const onInventory = ['/materials', '/production', '/products', '/suppliers', '/consumption'].some((p) =>
    location.pathname.startsWith(p)
  );
  const onFinance =
    location.pathname.startsWith('/expenses') || location.pathname.startsWith('/analytics');
  const onStaff =
    location.pathname.startsWith('/users') ||
    location.pathname.startsWith('/employees') ||
    location.pathname.startsWith('/activity-log');
  const onSubsystem = ['/pos', '/captain-order', '/cash-sales'].some((p) =>
    location.pathname.startsWith(p)
  );

  const onStoresSub =
    location.pathname === '/production' ||
    (location.pathname === '/materials' && Boolean(location.search));

  const [stockOpen, setStockOpen] = useState(onTransactions);
  const [reportOpen, setReportOpen] = useState(onReports);
  const [inventoryOpen, setInventoryOpen] = useState(onInventory);
  const [financeOpen, setFinanceOpen] = useState(onFinance);
  const [staffOpen, setStaffOpen] = useState(onStaff);
  const [subsystemOpen, setSubsystemOpen] = useState(onSubsystem);
  const [rawMaterialsSubOpen, setRawMaterialsSubOpen] = useState(onStoresSub);

  // Live item counts per station for sidebar badges
  const [stationCounts, setStationCounts] = useState(null);

  // Live pending Digital Menu (Takeaway / Dine-In) order announcement counts
  const [pendingQrSummary, setPendingQrSummary] = useState({
    dineIn: 0,
    takeaway: 0,
    latestTicket: '',
    latestTable: '',
  });

  useEffect(() => {
    if (!user || !canSeeNav('captainOrder')) return;
    let mounted = true;
    const fetchPendingOrders = () => {
      api
        .get('/captain-orders', { params: { status: 'pending_approval', limit: 50 } })
        .then((res) => {
          if (!mounted) return;
          const list = Array.isArray(res.data?.orders)
            ? res.data.orders
            : Array.isArray(res.data)
              ? res.data
              : [];
          const pending = list.filter((o) => o.status === 'pending_approval');
          let dineIn = 0;
          let takeaway = 0;
          let latestTicket = '';
          let latestTable = '';
          pending.forEach((o) => {
            const isTake =
              o.orderType === 'takeaway' ||
              o.orderType === 'delivery' ||
              String(o.tableNo || '').toLowerCase().includes('takeaway');
            if (isTake) {
              takeaway++;
              if (!latestTicket && o.deliveryTicketNo) latestTicket = o.deliveryTicketNo;
            } else {
              dineIn++;
              if (!latestTable && o.tableNo) latestTable = o.tableNo;
            }
          });
          setPendingQrSummary({ dineIn, takeaway, latestTicket, latestTable });
        })
        .catch(() => {});
    };

    fetchPendingOrders();
    const timer = setInterval(fetchPendingOrders, 12000);
    let bc = null;
    try {
      bc = new BroadcastChannel('baba_roti_orders');
      bc.onmessage = () => fetchPendingOrders();
    } catch (_) {}

    return () => {
      mounted = false;
      clearInterval(timer);
      if (bc) bc.close();
    };
  }, [user, location.pathname]);

  useEffect(() => {
    let isMounted = true;
    api.get('/materials').then((res) => {
      if (!isMounted) return;
      const data = Array.isArray(res.data) ? res.data : [];
      let kitchen = 0, bar = 0;
      data.forEach((m) => {
        const cat = String(m.category || '').toLowerCase();
        const name = String(m.name || '').toLowerCase();
        const kVal = Number(m.kitchenStock || 0);
        const bVal = Number(m.barStock || 0);
        const isBar = cat === 'bar' || /beverage|drink|coffee|tea|juice|soda|beer|wine|liquor|spirit/i.test(cat) || /coffee|tea|latte|espresso|juice|beer|wine/i.test(name);
        const isKitchen =
          cat === 'kitchen' ||
          cat === 'ferash bazare' ||
          cat === 'fresh bazar' ||
          cat === 'mendi' ||
          cat === 'pastery' ||
          cat === 'pastry' ||
          cat === 'food' ||
          /food|produce|meat|poultry|dairy|egg|bakery|grain|spice|seasoning|oil|injera/i.test(cat) ||
          /meat|siga|shinkurt|onion|tomato|tibs|injera|bread|oil|flour|butter/i.test(name);
        if (isKitchen || kVal > 0) kitchen++;
        if ((isBar || bVal > 0) && !isKitchen) bar++;
      });
      // Main Store holds ALL materials because everything arrives & starts at Main Store
      setStationCounts({ all: data.length, main: data.length, kitchen, bar });
    }).catch(() => { });
    return () => { isMounted = false; };
  }, [location.pathname]);

  useEffect(() => {
    if (onTransactions) setStockOpen(true);
    if (onReports) setReportOpen(true);
    if (onInventory) setInventoryOpen(true);
    if (location.pathname === '/materials' || location.pathname === '/production') {
      setRawMaterialsSubOpen(true);
    }
    if (onFinance) setFinanceOpen(true);
    if (onStaff) setStaffOpen(true);
    if (onSubsystem) setSubsystemOpen(true);
  }, [location.pathname]);

  // Dynamic greeting based on current local hour
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return { text: t('topbar.goodMorning'), emoji: '☀️' };
    if (hour >= 12 && hour < 18) return { text: t('topbar.goodAfternoon'), emoji: '🌤️' };
    return { text: t('topbar.goodEvening'), emoji: '🌙' };
  };
  const greeting = getGreeting();

  // ── Flyout Popout Menu (for Collapsed Mode) ───────────────────────
  const [flyout, setFlyout] = useState(null);
  const flyoutTimerRef = useRef(null);

  const openFlyout = (itemData, e) => {
    if (!collapsed) return;
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    setFlyout({ ...itemData, rect });
  };

  const scheduleCloseFlyout = () => {
    if (!collapsed) return;
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    flyoutTimerRef.current = setTimeout(() => {
      setFlyout(null);
    }, 180);
  };

  const keepFlyout = () => {
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
  };

  const closeFlyoutImmediately = () => {
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    setFlyout(null);
  };

  useEffect(() => {
    closeFlyoutImmediately();
  }, [location.pathname, collapsed]);

  // Submenu items (dynamically translated)
  const stockItems = [
    { to: '/transactions', label: t('nav.allMovements'), icon: SwapHorizRoundedIcon, end: true },
    { to: '/transactions/cash-grv', label: t('nav.cashGrv'), icon: ShoppingBagRoundedIcon },
    { to: '/transactions/credit-grv', label: t('nav.creditGrv'), icon: CreditCardRoundedIcon },
    { to: '/transactions/fresh-bazaar', label: t('nav.freshBazaar'), icon: SpaRoundedIcon },
    { to: '/transactions/pos-adjustment', label: t('nav.posAdjustment'), icon: TrendingUpRoundedIcon },
    { to: '/transactions/disposal', label: t('nav.disposal'), icon: LocalFireDepartmentRoundedIcon },
    { to: '/transactions/neg-adjustment', label: t('nav.negAdjustment'), icon: TrendingDownRoundedIcon },
    { to: '/sales-import', label: t('nav.salesImport'), icon: CloudUploadRoundedIcon },
  ];

  const reportItems = [
    { to: '/reports/summary', label: t('nav.overviewSummary'), icon: AssessmentRoundedIcon },
    { to: '/reports/stock-balance', label: t('nav.stockBalance'), icon: ScaleRoundedIcon },
    { to: '/reports/inventory-count', label: t('nav.inventoryCount'), icon: FactCheckRoundedIcon },
    { to: '/reports/daily', label: t('nav.dailyReport'), icon: CalendarMonthRoundedIcon },
    { to: '/reports/cash-grv', label: t('nav.cashGrvReport'), icon: ShoppingBagRoundedIcon },
    { to: '/reports/credit-grv', label: t('nav.creditGrvReport'), icon: CreditCardRoundedIcon },
    { to: '/reports/fresh-bazaar', label: t('nav.freshBazaarReport'), icon: SpaRoundedIcon },
    { to: '/reports/pos-adjustment', label: t('nav.posAdjustment'), icon: TrendingUpRoundedIcon },
    { to: '/reports/disposal', label: t('nav.disposal'), icon: LocalFireDepartmentRoundedIcon },
    { to: '/reports/neg-adjustment', label: t('nav.negAdjustment'), icon: TrendingDownRoundedIcon },
    { to: '/reports/stock-levels', label: t('nav.stockLevelsReport'), icon: WidgetsRoundedIcon },
    { to: '/reports/purchases', label: t('nav.purchaseHistory'), icon: HistoryRoundedIcon },
  ];

  const subsystemItems = [
    canSeeNav('captainOrder') && { to: '/captain-order', label: t('nav.captainOrder'), icon: ReceiptLongRoundedIcon },
    canSeeNav('cashSales') && { to: '/cash-sales', label: t('nav.cashSales'), icon: PaidRoundedIcon },
    canSeeNav('pos') && { to: '/pos', label: t('nav.pos'), icon: PointOfSaleRoundedIcon },
    canSeeNav('digitalMenu') && { to: '/menu', label: t('nav.digitalMenu'), icon: MenuBookRoundedIcon },
  ].filter(Boolean);

  const userStation = (user?.assignedStation && user?.assignedStation !== 'all')
    ? user.assignedStation
    : String(user?.department || '').toLowerCase().includes('kitchen')
      ? 'kitchen'
      : String(user?.department || '').toLowerCase().includes('bar')
        ? 'bar'
        : user?.assignedStation || 'all';
  const isStationRestricted = userStation !== 'all' && !['admin', 'manager', 'operation_manager', 'dev'].includes(user?.role);

  const inventoryItems = [
    !isStationRestricted && canSeeNav('rawMaterials') && {
      to: '/materials',
      label: t('nav.rawMaterials'),
      icon: WidgetsRoundedIcon,
    },
    canSeeNav('mainStore') && (!isStationRestricted || userStation === 'main') && {
      to: '/materials?station=main',
      label: isAmharic ? '🏢 ዋና መጋዘን ዕቃዎች' : '🏢 Main Store Item',
      icon: StoreRoundedIcon,
    },
    canSeeNav('kitchenStore') && (!isStationRestricted || userStation === 'kitchen') && {
      to: '/materials?station=kitchen',
      label: isAmharic ? '🍳 ኩሽና ስቶር' : '🍳 Kitchen Store',
      icon: RestaurantMenuRoundedIcon,
    },
    canSeeNav('barStore') && (!isStationRestricted || userStation === 'bar') && {
      to: '/materials?station=bar',
      label: isAmharic ? '☕ ባር ስቶር' : '☕ Bar Store',
      icon: CoffeeRoundedIcon,
    },
    canSeeNav('production') && {
      to: '/production',
      label: isAmharic ? '🏭 የማምረቻ ስራ (ኩሽና/ባር)' : '🏭 Production (Kitchen & Bar)',
      icon: LayersRoundedIcon,
    },
    (canSeeNav('stationMapping') || (can && can('manageStationMapping'))) && {
      to: '/settings?tab=stations',
      label: isAmharic ? '⚙️ የስቶክ ጣቢያ ምደባ' : '⚙️ Station Mapping',
      icon: TuneRoundedIcon,
    },
    canSeeNav('products') && { to: '/products', label: t('nav.products'), icon: RestaurantMenuRoundedIcon },
    canSeeNav('suppliers') && { to: '/suppliers', label: t('nav.suppliers'), icon: LocalShippingRoundedIcon },
    canSeeNav('consumption') && { to: '/consumption', label: t('nav.consumption'), icon: CoffeeRoundedIcon },
  ].filter(Boolean);

  const financeItems = [
    canSeeNav('expenses') && { to: '/expenses', label: t('nav.expenses'), icon: ReceiptLongRoundedIcon },
    canSeeNav('analytics') && { to: '/analytics', label: t('nav.analytics'), icon: TrendingUpRoundedIcon },
  ].filter(Boolean);

  const staffItems = [
    { to: '/users', label: t('nav.staffAccounts'), icon: PeopleAltRoundedIcon },
    { to: '/employees', label: t('nav.employees'), icon: ManageAccountsRoundedIcon },
    (canSeeNav('activityLog') || ['admin', 'manager', 'operation_manager', 'finance', 'supervisor', 'dev'].includes(user?.role)) && {
      to: '/activity-log',
      label: isAmharic ? 'የእንቅስቃሴ መዝገብ' : 'Activity & Audit Log',
      icon: HistoryRoundedIcon,
    },
  ].filter(Boolean);

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Main Sidebar Element (Streamlined & Compact) */}
      <aside
        data-sidebar="true"
        className={`
          fixed z-50 flex h-full flex-col
          transition-all duration-300 ease-in-out
          lg:static lg:translate-x-0
          ${open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
          ${collapsed ? 'w-[68px]' : 'w-[258px]'}
        `}
        style={{
          background: theme.bg,
          borderRight: theme.border,
          boxShadow: theme.shadow,
        }}
      >
        {/* Ambient Subtle Highlights (Hidden on light themes for pristine contrast) */}
        {!theme.isLight && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-20"
              style={{ background: `radial-gradient(circle, ${theme.glowColor} 0%, transparent 70%)` }}
            />
            <div
              className="absolute top-1/2 -left-16 h-44 w-44 rounded-full opacity-15"
              style={{ background: `radial-gradient(circle, ${theme.glowColor} 0%, transparent 70%)` }}
            />
          </div>
        )}

        {/* ── TOP HEADER SECTION (COMPACT BRANDING & COLLAPSE EXPANDER) ── */}
        <div
          onClick={handleHeaderClick}
          title={collapsed ? "Baba Roti Café - Click to expand" : "Baba Roti Café"}
          role={collapsed ? "button" : undefined}
          tabIndex={collapsed ? 0 : undefined}
          onKeyDown={(e) => {
            if (collapsed && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              handleHeaderClick(e);
            }
          }}
          className={`relative pt-2.5 pb-2 px-2.5 ${theme.isLight ? 'border-b border-slate-200' : 'border-b border-white/[0.07]'
            } ${collapsed ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-default'} group transition-all duration-150 select-none`}
        >
          {/* Subtle Ambient Hover Highlight */}
          <div className="absolute inset-0 bg-blue-500/0 group-hover:bg-blue-500/[0.06] transition-colors pointer-events-none" />

          {/* Row 1: Logo */}
          <div className="relative flex items-center justify-between">
            <div
              className={`flex items-center transition-transform duration-150 group-hover:scale-[1.02] ${collapsed ? 'mx-auto' : ''
                }`}
            >
              <BabaRotiLogo
                collapsed={collapsed}
                size={collapsed ? 28 : 32}
                showSubtitle={false}
                isLight={theme.isLight}
                textColor={theme.headerText}
              />
            </div>
          </div>

          {/* Row 2: Dynamic Greeting Text */}
          {!collapsed && (
            <div className="relative mt-2">
              <h3 className={`text-[13px] font-bold tracking-tight flex items-center gap-1.5 transition-colors ${theme.headerText || 'text-white'
                }`}>
                {greeting.text} <span>{greeting.emoji}</span>
              </h3>
              <p className={`text-[11px] font-medium leading-tight mt-0.5 transition-colors ${theme.headerSubtext || 'text-blue-200/75'
                }`}>
                Manage your restaurant with ease
              </p>
            </div>
          )}
        </div>

        {/* ── NAVIGATION MENU (CLEAN, READABLE & COMFORTABLE PADDING) ── */}
        <nav className="relative flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-2 py-2.5 sidebar-scroll">
          {/* 1. Dashboard */}
          {canSeeNav('dashboard') && (
            <div
              onMouseEnter={(e) =>
                openFlyout(
                  {
                    title: t('nav.dashboard'),
                    icon: DashboardRoundedIcon,
                    items: [{ to: '/', label: t('nav.dashboard'), icon: DashboardRoundedIcon, end: true }],
                  },
                  e
                )
              }
              onMouseLeave={scheduleCloseFlyout}
            >
              <MenuLink
                to="/"
                label={t('nav.dashboard')}
                subtitle={isAmharic ? 'አጠቃላይ መረጃ' : 'Overview & metrics'}
                icon={DashboardRoundedIcon}
                iconGradient="linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)"
                end={true}
                collapsed={collapsed}
                onClick={() => {
                  if (collapsed && onExpand) onExpand();
                }}
              />
            </div>
          )}

          {/* 1.5 Information Portal */}
          {canSeeNav('informationPortal') && (
            <div
              onMouseEnter={(e) =>
                openFlyout(
                  {
                    title: isAmharic ? 'የመረጃ ማዕከል' : 'Information Portal',
                    icon: CampaignRoundedIcon,
                    items: [{ to: '/information-portal', label: isAmharic ? 'የመረጃ ማዕከል' : 'Information Portal', icon: CampaignRoundedIcon }],
                  },
                  e
                )
              }
              onMouseLeave={scheduleCloseFlyout}
            >
              <MenuLink
                to="/information-portal"
                label={isAmharic ? 'የመረጃ ማዕከል' : 'Information Portal'}
                subtitle={isAmharic ? 'ዕለታዊ ማስታወቂያዎች' : 'Daily notices & alerts'}
                icon={CampaignRoundedIcon}
                iconGradient="linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)"
                collapsed={collapsed}
                onClick={onClose}
              />
            </div>
          )}

          {/* Live Digital Menu Order Announcement (Takeaway & Dine-In) */}
          {!collapsed && canSeeNav('captainOrder') && (pendingQrSummary.takeaway > 0 || pendingQrSummary.dineIn > 0) && (
            <button
              type="button"
              onClick={() => {
                navigate('/captain-order');
                if (onClose) onClose();
              }}
              className="w-full text-left rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 mb-1.5 transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300">
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
                  New QR Orders
                </span>
                <span className="rounded-full bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-black leading-none">
                  {pendingQrSummary.takeaway + pendingQrSummary.dineIn}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold">
                {pendingQrSummary.takeaway > 0 && (
                  <span className="rounded-md bg-purple-500/25 border border-purple-400/40 text-purple-200 px-1.5 py-0.5">
                    🥡 Takeaway: {pendingQrSummary.takeaway}
                    {pendingQrSummary.latestTicket ? ` (${pendingQrSummary.latestTicket})` : ''}
                  </span>
                )}
                {pendingQrSummary.dineIn > 0 && (
                  <span className="rounded-md bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 px-1.5 py-0.5">
                    🍽️ Dine-In: {pendingQrSummary.dineIn}
                    {pendingQrSummary.latestTable ? ` (${pendingQrSummary.latestTable})` : ''}
                  </span>
                )}
              </div>
            </button>
          )}

          {/* 2. Subsystem (POS, Captain Order, Cash Sales) */}
          {canSeeNav('subsystem') && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.subsystems'),
                      icon: LayersRoundedIcon,
                      items: subsystemItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/pos"
                  label={t('nav.subsystems')}
                  icon={LayersRoundedIcon}
                  iconGradient="linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.subsystems')}
                subtitle={isAmharic ? 'ትዕዛዝ እና ሽያጭ' : 'POS, Orders & Sales'}
                icon={LayersRoundedIcon}
                iconGradient="linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)"
                isActive={onSubsystem}
                open={subsystemOpen}
                onToggle={() => setSubsystemOpen((o) => !o)}
                collapsed={collapsed}
              >
                {canSeeNav('captainOrder') && (
                  <SubLink
                    to="/captain-order"
                    label={
                      pendingQrSummary.takeaway + pendingQrSummary.dineIn > 0
                        ? `${t('nav.captainOrder')} (${pendingQrSummary.takeaway > 0 ? `🥡${pendingQrSummary.takeaway}` : ''}${pendingQrSummary.takeaway > 0 && pendingQrSummary.dineIn > 0 ? ' ' : ''}${pendingQrSummary.dineIn > 0 ? `🍽️${pendingQrSummary.dineIn}` : ''})`
                        : t('nav.captainOrder')
                    }
                    icon={ReceiptLongRoundedIcon}
                    onClick={onClose}
                  />
                )}
                {canSeeNav('cashSales') && (
                  <SubLink to="/cash-sales" label={t('nav.cashSales')} icon={PaidRoundedIcon} onClick={onClose} />
                )}
                {canSeeNav('pos') && (
                  <SubLink to="/pos" label={t('nav.pos')} icon={PointOfSaleRoundedIcon} onClick={onClose} />
                )}
                {canSeeNav('digitalMenu') && (
                  <SubLink
                    to="/menu"
                    label={t('nav.digitalMenu')}
                    icon={MenuBookRoundedIcon}
                    onClick={onClose}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                )}
              </CollapsibleNav>
            )
          )}

          {/* 3. Inventory & Items */}
          {(canSeeNav('rawMaterials') || canSeeNav('mainStore') || canSeeNav('kitchenStore') || canSeeNav('barStore') || canSeeNav('stationMapping') || canSeeNav('production') || canSeeNav('products') || canSeeNav('suppliers') || canSeeNav('consumption')) && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.inventory'),
                      icon: Inventory2RoundedIcon,
                      items: inventoryItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/materials"
                  label={t('nav.inventory')}
                  icon={Inventory2RoundedIcon}
                  iconGradient="linear-gradient(135deg, #059669 0%, #10b981 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.inventory')}
                subtitle={isAmharic ? 'ጥሬ ዕቃዎችና ምርቶች' : 'Stock & products'}
                icon={Inventory2RoundedIcon}
                iconGradient="linear-gradient(135deg, #059669 0%, #10b981 100%)"
                isActive={onInventory}
                open={inventoryOpen}
                onToggle={() => setInventoryOpen((o) => !o)}
                collapsed={collapsed}
              >
                {(canSeeNav('rawMaterials') || canSeeNav('mainStore') || canSeeNav('kitchenStore') || canSeeNav('barStore') || canSeeNav('production') || canSeeNav('stationMapping')) && (
                  <div className="space-y-1">
                    {canSeeNav('rawMaterials') && !isStationRestricted && (
                      <div className="flex items-center justify-between rounded-lg pr-1">
                        <div className="flex-1 min-w-0">
                          <SubLink
                            to="/materials"
                            label={t('nav.rawMaterials')}
                            icon={WidgetsRoundedIcon}
                            onClick={() => {
                              onClose && onClose();
                            }}
                            end={true}
                          />
                        </div>
                        {/* Toggle button on the right for collapsible selection box */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setRawMaterialsSubOpen((prev) => !prev);
                          }}
                          className={`flex h-6 w-6 items-center justify-center rounded-md transition-all duration-150 cursor-pointer ${theme.isLight
                            ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                            : 'text-white/50 hover:bg-white/15 hover:text-white'
                            }`}
                          title={rawMaterialsSubOpen ? (isAmharic ? 'ዝጋ' : 'Collapse stores') : (isAmharic ? 'ክፈት' : 'Expand stores')}
                        >
                          <ChevronRightRoundedIcon
                            sx={{
                              fontSize: 16,
                              transform: rawMaterialsSubOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                              transition: 'transform 0.2s ease-in-out',
                            }}
                          />
                        </button>
                      </div>
                    )}

                    {/* ── Selection Box: Main Store, Kitchen Store, Bar Store, Production ── */}
                    {(rawMaterialsSubOpen || isStationRestricted || !canSeeNav('rawMaterials')) && (canSeeNav('mainStore') || canSeeNav('kitchenStore') || canSeeNav('barStore') || canSeeNav('production')) && (
                      <div
                        className={`my-1 ml-2 mr-0.5 rounded-xl p-1.5 space-y-0.5 border transition-all ${theme.isLight
                          ? 'border-blue-200/90 bg-blue-50/60 shadow-2xs'
                          : 'border-white/15 bg-black/25 shadow-inner backdrop-blur-xs'
                          }`}
                      >
                        <div className={`px-2 py-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider border-b pb-1 mb-1 ${theme.isLight ? 'text-blue-900/80 border-slate-200' : 'text-white/75 border-white/15'}`}>
                          <span>
                            {isAmharic ? 'የስቶክ መጋዘኖች' : 'Stores & Production'}
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${theme.isLight ? 'bg-blue-100 text-blue-800' : 'bg-white/15 text-white/90'
                            }`}>
                            4
                          </span>
                        </div>

                        {canSeeNav('mainStore') && (!isStationRestricted || userStation === 'main') && (
                          <SubLink
                            to="/materials?station=main"
                            label={isAmharic ? '🏢 ዋና መጋዘን ዕቃዎች' : '🏢 Main Store Item'}
                            icon={StoreRoundedIcon}
                            onClick={onClose}
                            isItemActive={location.pathname === '/materials' && (location.search === '?station=main' || isStationRestricted)}
                            badge={stationCounts?.main}
                          />
                        )}
                        {canSeeNav('kitchenStore') && (!isStationRestricted || userStation === 'kitchen') && (
                          <SubLink
                            to="/materials?station=kitchen"
                            label={isAmharic ? '🍳 ኩሽና ስቶር' : '🍳 Kitchen Store'}
                            icon={RestaurantMenuRoundedIcon}
                            onClick={onClose}
                            isItemActive={location.pathname === '/materials' && (location.search === '?station=kitchen' || isStationRestricted)}
                            badge={stationCounts?.kitchen}
                          />
                        )}
                        {canSeeNav('barStore') && (!isStationRestricted || userStation === 'bar') && (
                          <SubLink
                            to="/materials?station=bar"
                            label={isAmharic ? '☕ ባር ስቶር' : '☕ Bar Store'}
                            icon={CoffeeRoundedIcon}
                            onClick={onClose}
                            isItemActive={location.pathname === '/materials' && (location.search === '?station=bar' || isStationRestricted)}
                            badge={stationCounts?.bar}
                          />
                        )}
                        {canSeeNav('production') && (
                          <SubLink
                            to="/production"
                            label={isAmharic ? '🏭 የማምረቻ ስራ (ኩሽና/ባር)' : '🏭 Kitchen & Bar Production'}
                            icon={LayersRoundedIcon}
                            onClick={onClose}
                            isItemActive={location.pathname === '/production'}
                          />
                        )}
                      </div>
                    )}

                    {(canSeeNav('stationMapping') || (can && can('manageStationMapping'))) && (
                      <SubLink
                        to="/settings?tab=stations"
                        label={isAmharic ? '⚙️ የስቶክ ጣቢያ ምደባ' : '⚙️ Station Mapping'}
                        icon={TuneRoundedIcon}
                        onClick={onClose}
                        isItemActive={location.pathname === '/settings' && location.search.includes('tab=stations')}
                      />
                    )}
                  </div>
                )}
                {canSeeNav('products') && (
                  <SubLink to="/products" label={t('nav.products')} icon={RestaurantMenuRoundedIcon} onClick={onClose} />
                )}
                {canSeeNav('suppliers') && (
                  <SubLink to="/suppliers" label={t('nav.suppliers')} icon={LocalShippingRoundedIcon} onClick={onClose} />
                )}
                {canSeeNav('consumption') && (
                  <SubLink to="/consumption" label={t('nav.consumption')} icon={CoffeeRoundedIcon} onClick={onClose} />
                )}
              </CollapsibleNav>
            )
          )}

          {/* ── SECTION: OPERATIONS ── */}
          {(canSeeNav('stockMovements') || canSeeNav('stockRequests') || canSeeNav('reports') || canSeeNav('expenses') || canSeeNav('analytics')) && (
            <SectionLabel collapsed={collapsed}>{t('nav.operations')}</SectionLabel>
          )}

          {/* 4. Stock Movements */}
          {canSeeNav('stockMovements') && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.stockMovements'),
                      icon: SwapHorizRoundedIcon,
                      items: stockItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/transactions"
                  label={t('nav.stockMovements')}
                  icon={SwapHorizRoundedIcon}
                  iconGradient="linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.stockMovements')}
                subtitle={isAmharic ? 'የዕቃ ግዢና ዝውውር' : 'Stock transfers'}
                icon={SwapHorizRoundedIcon}
                iconGradient="linear-gradient(135deg, #e11d48 0%, #f43f5e 100%)"
                isActive={onTransactions}
                open={stockOpen}
                onToggle={() => setStockOpen((o) => !o)}
                collapsed={collapsed}
              >
                {stockItems.map((item) => (
                  <SubLink key={item.to} {...item} onClick={onClose} />
                ))}
              </CollapsibleNav>
            )
          )}

          {/* 5. Stock Issue & Request */}
          {canSeeNav('stockRequests') && (
            <div
              onMouseEnter={(e) =>
                openFlyout(
                  {
                    title: t('nav.stockRequests'),
                    icon: MoveToInboxRoundedIcon,
                    items: [{ to: '/stock-requests', label: t('nav.stockRequests'), icon: MoveToInboxRoundedIcon }],
                  },
                  e
                )
              }
              onMouseLeave={scheduleCloseFlyout}
            >
              <MenuLink
                to="/stock-requests"
                label={t('nav.stockRequests')}
                subtitle={isAmharic ? 'የዕቃ ጥያቄና ወጪ' : 'Requisition & dispatch'}
                icon={MoveToInboxRoundedIcon}
                iconGradient="linear-gradient(135deg, #d97706 0%, #f59e0b 100%)"
                collapsed={collapsed}
                onClick={onClose}
              />
            </div>
          )}

          {/* 6. Reports */}
          {canSeeNav('reports') && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.reports'),
                      icon: AssessmentRoundedIcon,
                      items: reportItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/reports"
                  label={t('nav.reports')}
                  icon={AssessmentRoundedIcon}
                  iconGradient="linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.reports')}
                subtitle={isAmharic ? 'ትንተናና ሪፖርቶች' : 'Analytics & insights'}
                icon={AssessmentRoundedIcon}
                iconGradient="linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)"
                isActive={onReports}
                open={reportOpen}
                onToggle={() => setReportOpen((o) => !o)}
                collapsed={collapsed}
              >
                {reportItems.map((item) => (
                  <SubLink key={item.to} {...item} onClick={onClose} />
                ))}
              </CollapsibleNav>
            )
          )}

          {/* 7. Finance & Expenses */}
          {(canSeeNav('expenses') || canSeeNav('analytics')) && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.finance'),
                      icon: SavingsRoundedIcon,
                      items: financeItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/expenses"
                  label={t('nav.finance')}
                  icon={SavingsRoundedIcon}
                  iconGradient="linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.finance')}
                subtitle={isAmharic ? 'ወጪዎችና ትርፍ/ኪሳራ' : 'Expenses & P&L'}
                icon={SavingsRoundedIcon}
                iconGradient="linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)"
                isActive={onFinance}
                open={financeOpen}
                onToggle={() => setFinanceOpen((o) => !o)}
                collapsed={collapsed}
              >
                {canSeeNav('expenses') && (
                  <SubLink to="/expenses" label={t('nav.expenses')} icon={ReceiptLongRoundedIcon} onClick={onClose} />
                )}
                {canSeeNav('analytics') && (
                  <SubLink to="/analytics" label={t('nav.analytics')} icon={TrendingUpRoundedIcon} onClick={onClose} />
                )}
              </CollapsibleNav>
            )
          )}

          {/* ── SECTION: ADMIN / ACCOUNT ── */}
          <SectionLabel collapsed={collapsed}>
            {(canSeeNav('staffAccounts') || ['admin', 'manager', 'operation_manager', 'dev'].includes(user?.role))
              ? (isAmharic ? 'አስተዳደር' : 'Admin')
              : (isAmharic ? 'መለያ' : 'Account')}
          </SectionLabel>

          {/* 8. Staff & Employees */}
          {canSeeNav('staffAccounts') && (
            collapsed ? (
              <div
                onMouseEnter={(e) =>
                  openFlyout(
                    {
                      title: t('nav.staff'),
                      icon: PeopleAltRoundedIcon,
                      items: staffItems,
                    },
                    e
                  )
                }
                onMouseLeave={scheduleCloseFlyout}
              >
                <MenuLink
                  to="/users"
                  label={t('nav.staff')}
                  icon={PeopleAltRoundedIcon}
                  iconGradient="linear-gradient(135deg, #2563eb 0%, #38bdf8 100%)"
                  collapsed={true}
                  onClick={onClose}
                />
              </div>
            ) : (
              <CollapsibleNav
                label={t('nav.staff')}
                subtitle={isAmharic ? 'የሰራተኞች ማውጫ' : 'Staff directory'}
                icon={PeopleAltRoundedIcon}
                iconGradient="linear-gradient(135deg, #2563eb 0%, #38bdf8 100%)"
                isActive={onStaff}
                open={staffOpen}
                onToggle={() => setStaffOpen((o) => !o)}
                collapsed={collapsed}
              >
                <SubLink to="/users" label={t('nav.staffAccounts')} icon={PeopleAltRoundedIcon} onClick={onClose} />
                <SubLink to="/employees" label={t('nav.employees')} icon={ManageAccountsRoundedIcon} onClick={onClose} />
                {(canSeeNav('activityLog') || ['admin', 'manager', 'operation_manager', 'finance', 'supervisor', 'dev'].includes(user?.role)) && (
                  <SubLink
                    to="/activity-log"
                    label={isAmharic ? 'የእንቅስቃሴ መዝገብ' : 'Activity & Audit Log'}
                    icon={HistoryRoundedIcon}
                    onClick={onClose}
                  />
                )}
              </CollapsibleNav>
            )
          )}

          {/* 9. Settings */}
          <div
            onMouseEnter={(e) =>
              openFlyout(
                {
                  title: t('nav.settings'),
                  icon: SettingsRoundedIcon,
                  items: [{ to: '/settings', label: t('nav.settings'), icon: SettingsRoundedIcon }],
                },
                e
              )
            }
            onMouseLeave={scheduleCloseFlyout}
          >
            <MenuLink
              to="/settings"
              label={t('nav.settings')}
              subtitle={isAmharic ? 'የሲስተም ቅንብሮች' : 'Configurations'}
              icon={SettingsRoundedIcon}
              iconGradient="linear-gradient(135deg, #475569 0%, #64748b 100%)"
              collapsed={collapsed}
              onClick={onClose}
            />
          </div>

          {/* 10. Recycle Bin */}
          {(canSeeNav('staffAccounts') || user?.role === 'admin' || user?.role === 'manager' || user?.role === 'operation_manager') && (
            <div
              onMouseEnter={(e) =>
                openFlyout(
                  {
                    title: t('nav.recycleBin'),
                    icon: DeleteSweepRoundedIcon,
                    items: [{ to: '/recycle-bin', label: t('nav.recycleBin'), icon: DeleteSweepRoundedIcon }],
                  },
                  e
                )
              }
              onMouseLeave={scheduleCloseFlyout}
            >
              <MenuLink
                to="/recycle-bin"
                label={t('nav.recycleBin')}
                subtitle={isAmharic ? 'የተሰረዙ መዝገቦች' : 'Restore records'}
                icon={DeleteSweepRoundedIcon}
                iconGradient="linear-gradient(135deg, #dc2626 0%, #ef4444 100%)"
                collapsed={collapsed}
                onClick={onClose}
              />
            </div>
          )}
        </nav>

        {/* ── BOTTOM USER PROFILE CARD ── */}
        <div className={`p-2 ${theme.isLight ? 'border-t border-slate-200' : 'border-t border-white/[0.07]'}`}>
          <div
            onClick={() => navigate('/profile')}
            onMouseEnter={(e) =>
              openFlyout(
                {
                  title: user?.name || 'Hotel Admin',
                  subtitle: user?.role ? user.role.toUpperCase() : 'ADMIN',
                  icon: PeopleAltRoundedIcon,
                  items: [
                    { to: '/profile', label: 'My Profile', icon: PersonOutlineRoundedIcon },
                    { to: '/settings', label: 'System Settings', icon: SettingsRoundedIcon },
                  ],
                },
                e
              )
            }
            onMouseLeave={scheduleCloseFlyout}
            className={`group relative flex items-center gap-2.5 rounded-xl py-2 px-2.5 transition-all duration-150 cursor-pointer ${collapsed ? 'justify-center p-1.5' : ''
              } ${theme.userCardBg}`}
          >
            {/* Avatar with Circular Amber Accent & Green Online Indicator */}
            <div className="relative shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name}
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-white/20"
                />
              ) : (
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full font-bold text-white text-xs shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)' }}
                >
                  {user?.name?.[0]?.toUpperCase() || 'H'}
                </div>
              )}
              {/* Online Green Indicator */}
              <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 border ${theme.isLight ? 'border-white' : 'border-[#071233]'
                }`} />
            </div>

            {/* User Name & Pill Role Badge */}
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[12.5px] font-bold leading-tight ${theme.isLight ? 'text-slate-800' : 'text-white'
                    }`}>
                    {user?.name || 'Hotel Admin'}
                  </p>
                  <span className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold capitalize tracking-wide ${theme.userRoleBadge || 'bg-amber-400/20 border border-amber-400/30 text-amber-200'
                    }`}>
                    {user?.role || 'Admin'}
                  </span>
                </div>
                <span className={`group-hover:translate-x-0.5 transition-all ${theme.isLight ? 'text-slate-400 group-hover:text-slate-700' : 'text-white/50 group-hover:text-white'
                  }`}>
                  <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />
                </span>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* ── FLYOUT POPOUT MENU FOR COLLAPSED MODE ── */}
      {collapsed && flyout && (
        <div
          onMouseEnter={keepFlyout}
          onMouseLeave={closeFlyoutImmediately}
          style={{
            position: 'fixed',
            left: `${(flyout.rect?.right || 68) + 6}px`,
            top: `${Math.max(
              10,
              Math.min(
                window.innerHeight - Math.min((flyout.items?.length || 1) * 36 + 55, 420) - 10,
                (flyout.rect?.top || 0) - 4
              )
            )}px`,
            zIndex: 9999,
            minWidth: '220px',
            maxWidth: '280px',
            background: theme.flyoutBg,
            border: theme.flyoutBorder,
            borderRadius: '14px',
            boxShadow: '0 15px 40px rgba(0, 5, 30, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(20px)',
            color: '#fff',
            overflow: 'hidden',
          }}
        >
          {/* Flyout Header */}
          <div
            style={{
              padding: '8px 12px',
              borderBottom: theme.isLight ? '1px solid #e2e8f0' : '1px solid rgba(255, 255, 255, 0.08)',
              background: theme.isLight ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {flyout.icon && (
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    background: theme.isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(59, 130, 246, 0.25)',
                    color: theme.isLight ? '#2563eb' : '#93c5fd',
                  }}
                >
                  <flyout.icon sx={{ fontSize: 14 }} />
                </span>
              )}
              <span style={{ fontSize: '12px', fontWeight: 800, color: theme.flyoutText || (theme.isLight ? '#0f172a' : '#ffffff') }}>
                {flyout.title}
              </span>
            </div>
            {flyout.subtitle ? (
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 800,
                  color: theme.isLight ? '#2563eb' : '#93c5fd',
                  background: theme.isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(59, 130, 246, 0.25)',
                  padding: '1.5px 6px',
                  borderRadius: '10px',
                }}
              >
                {flyout.subtitle}
              </span>
            ) : flyout.items?.length > 1 ? (
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  color: theme.isLight ? '#2563eb' : '#93c5fd',
                  background: theme.isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(59, 130, 246, 0.25)',
                  padding: '1.5px 6px',
                  borderRadius: '8px',
                }}
              >
                {flyout.items.length}
              </span>
            ) : null}
          </div>

          {/* Sub-item Links */}
          <div
            style={{
              padding: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
              maxHeight: '340px',
              overflowY: 'auto',
            }}
            className="scrollbar-thin scrollbar-thumb-white/10"
          >
            {(flyout.items || []).map((sub) => {
              const SubIcon = sub.icon || CircleRoundedIcon;
              return (
                <NavLink
                  key={sub.to}
                  to={sub.to}
                  end={sub.end}
                  onClick={() => {
                    closeFlyoutImmediately();
                    onClose?.();
                  }}
                  className={({ isActive }) =>
                    `group flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-150 ${isActive
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : (theme.isLight ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950' : 'text-blue-100/80 hover:bg-white/10 hover:text-white')
                    }`
                  }
                >
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center transition-colors ${theme.isLight ? 'text-blue-600 group-hover:text-blue-700' : 'text-blue-300 group-hover:text-white'
                    }`}>
                    <SubIcon sx={{ fontSize: 13 }} />
                  </span>
                  <span className="flex-1 truncate text-[12.5px] font-medium">{sub.label}</span>
                  <ChevronRightRoundedIcon
                    sx={{ fontSize: 13 }}
                    className={`ml-auto transition-all ${theme.isLight ? 'text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5' : 'text-blue-300/40 group-hover:text-white group-hover:translate-x-0.5'
                      }`}
                  />
                </NavLink>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
