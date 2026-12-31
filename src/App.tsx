import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  Clock,
  Eye,
  FileBarChart2,
  GitCompareArrows,
  Handshake,
  LayoutDashboard,
  LineChart,
  LogIn,
  Megaphone,
  Menu,
  Moon,
  Package,
  Plus,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  Tag,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CurrencyCode, ModuleId } from './types';
import { CURRENCY_LIST } from './utils/tax';
import { AppProvider, useAppStore } from './store/useAppStore';
import { AuthProvider, useAuth } from './store/useAuth';
import { LicenseProvider, useLicense } from './store/useLicense';
import { AppTheme, ThemeProvider, useTheme } from './store/useTheme';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfirmModal, ToastStack } from './components/ui/Primitives';
import { AddSaleModal } from './components/AddSaleModal';
import { LoginModal, LoginMode } from './components/LoginModal';
import { UpgradeModal } from './components/UpgradeModal';
import { DashboardModule } from './modules/DashboardModule';
import { MarketTrendModule } from './modules/MarketTrendModule';
import { StoreDiagnosisModule } from './modules/StoreDiagnosisModule';
import { PricingCalculatorModule } from './modules/PricingCalculatorModule';
import { MarketplaceSimulatorModule } from './modules/MarketplaceSimulatorModule';
import { ProfitLossModule } from './modules/ProfitLossModule';
import { TaxCalculatorModule } from './modules/TaxCalculatorModule';
import { AdsSimulatorModule } from './modules/AdsSimulatorModule';
import { AffiliateCalculatorModule } from './modules/AffiliateCalculatorModule';
import { TargetSimulatorModule } from './modules/TargetSimulatorModule';
import { BepCalculatorModule } from './modules/BepCalculatorModule';
import { InventoryModule } from './modules/InventoryModule';
import { CashflowModule } from './modules/CashflowModule';
import { PromoSimulatorModule } from './modules/PromoSimulatorModule';
import { PayrollModule } from './modules/PayrollModule';
import { ProductRankingModule } from './modules/ProductRankingModule';
import { ReportsModule } from './modules/ReportsModule';
import { ScenarioModule } from './modules/ScenarioModule';
import { GuideModule } from './modules/GuideModule';
import { SettingsModule } from './modules/SettingsModule';

interface NavItem {
  id: ModuleId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard Utama', group: 'Ringkasan', icon: LayoutDashboard },
  { id: 'market-trend', label: 'Analisa Market & Tren', group: 'Ringkasan', icon: LineChart },
  { id: 'store-diagnosis', label: 'Diagnosa Kesehatan Toko', group: 'Ringkasan', icon: Activity },
  { id: 'pricing', label: 'Kalkulator Harga Jual', group: 'Kalkulator & Simulator', icon: Calculator },
  { id: 'marketplace', label: 'Biaya Marketplace', group: 'Kalkulator & Simulator', icon: Store },
  { id: 'pnl', label: 'Profit & Loss', group: 'Kalkulator & Simulator', icon: BarChart3 },
  { id: 'tax', label: 'Kalkulator Pajak', group: 'Kalkulator & Simulator', icon: Receipt },
  { id: 'ads', label: 'Simulator Iklan', group: 'Kalkulator & Simulator', icon: Megaphone },
  { id: 'affiliate', label: 'Kalkulator Affiliate', group: 'Kalkulator & Simulator', icon: Handshake },
  { id: 'target', label: 'Target Penjualan', group: 'Kalkulator & Simulator', icon: Target },
  { id: 'bep', label: 'Kalkulator BEP', group: 'Kalkulator & Simulator', icon: Scale },
  { id: 'promo', label: 'Diskon & Promo', group: 'Kalkulator & Simulator', icon: Tag },
  { id: 'payroll', label: 'Gaji & Karyawan', group: 'Kalkulator & Simulator', icon: Users },
  { id: 'inventory', label: 'Produk & Inventory', group: 'Operasional & Data', icon: Package },
  { id: 'cashflow', label: 'Simulator Cashflow', group: 'Operasional & Data', icon: Wallet },
  { id: 'ranking', label: 'Produk Menguntungkan', group: 'Operasional & Data', icon: Trophy },
  { id: 'scenario', label: 'Skenario What-If', group: 'Operasional & Data', icon: GitCompareArrows },
  { id: 'reports', label: 'Laporan Keuangan', group: 'Laporan & Sistem', icon: FileBarChart2 },
  { id: 'guide', label: 'Panduan Lengkap', group: 'Laporan & Sistem', icon: BookOpen },
  { id: 'settings', label: 'Pengaturan', group: 'Laporan & Sistem', icon: Settings },
];

const NAV_GROUPS = ['Ringkasan', 'Kalkulator & Simulator', 'Operasional & Data', 'Laporan & Sistem'];

function AppShell() {
  const { state, toasts, dismissToast, confirmState, closeConfirm, setCurrency } = useAppStore();
  const { user } = useAuth();
  const { isLifetime, isAdmin, isExpired, formattedRemaining, openUpgradeModal } = useLicense();
  const { theme, setTheme, cycleTheme } = useTheme();
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginMode, setLoginMode] = useState<LoginMode>('buyer');

  const openLoginPortal = (mode: LoginMode = 'buyer') => {
    setLoginMode(mode);
    setLoginModalOpen(true);
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeModule) || NAV_ITEMS[0];

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onOpenAddSale={() => setSaleModalOpen(true)} />;
      case 'market-trend':
        return <MarketTrendModule />;
      case 'store-diagnosis':
        return <StoreDiagnosisModule onNavigate={handleSelectModule} />;
      case 'pricing':
        return <PricingCalculatorModule />;
      case 'marketplace':
        return <MarketplaceSimulatorModule />;
      case 'pnl':
        return <ProfitLossModule />;
      case 'tax':
        return <TaxCalculatorModule />;
      case 'ads':
        return <AdsSimulatorModule />;
      case 'affiliate':
        return <AffiliateCalculatorModule />;
      case 'target':
        return <TargetSimulatorModule />;
      case 'bep':
        return <BepCalculatorModule />;
      case 'inventory':
        return <InventoryModule />;
      case 'cashflow':
        return <CashflowModule />;
      case 'promo':
        return <PromoSimulatorModule />;
      case 'payroll':
        return <PayrollModule />;
      case 'ranking':
        return <ProductRankingModule />;
      case 'reports':
        return <ReportsModule />;
      case 'scenario':
        return <ScenarioModule />;
      case 'guide':
        return (
          <GuideModule
            onNavigate={handleSelectModule}
            onOpenAddSale={() => setSaleModalOpen(true)}
          />
        );
      case 'settings':
        return <SettingsModule />;
      default:
        return <DashboardModule onOpenAddSale={() => setSaleModalOpen(true)} />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-900 text-slate-300 border-r border-slate-800 z-30">
        <div className="flex items-center gap-2.5 h-16 px-5 border-b border-slate-800 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0 overflow-hidden">
            {state.settings.logoDataUrl ? (
              <img src={state.settings.logoDataUrl} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <TrendingUp className="w-4 h-4 text-white" />
            )}
          </div>
          <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap truncate">
            SELLERPROFIT PRO
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">
                {group}
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectModule(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 opacity-90" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-5 py-3.5 border-t border-slate-800 text-[11px] text-slate-400 shrink-0 space-y-2">
          <div>
            <div className="font-medium text-slate-200 truncate">{state.settings.storeName}</div>
            <div className="truncate">{state.settings.businessName}</div>
          </div>
          {isLifetime ? (
            <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{isAdmin ? 'Admin · Permanen' : 'Lisensi Permanen'}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={openUpgradeModal}
              className="w-full flex items-center justify-between gap-2 text-amber-300 hover:text-amber-200 font-medium cursor-pointer text-left"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono tabular-nums">
                  {isExpired ? 'Trial habis' : formattedRemaining}
                </span>
              </span>
              <span className="underline text-[10px] shrink-0">Upgrade</span>
            </button>
          )}
          <div className="pt-2 border-t border-slate-800/80 text-[10px] leading-relaxed text-slate-500">
            © {new Date().getFullYear()} Witwitan Official Grup
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-300 flex flex-col h-full shadow-2xl">
            <div className="flex items-center justify-between h-14 px-4 border-b border-slate-800">
              <span className="text-sm font-bold text-white whitespace-nowrap">SELLERPROFIT PRO</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group}>
                  <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                      const Icon = item.icon;
                      const active = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleSelectModule(item.id)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                            active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="px-4 py-3 border-t border-slate-800 text-[10px] text-slate-400 shrink-0">
              © {new Date().getFullYear()} · Aplikasi ini dibuat oleh Witwitan Official Grup
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar Contract: clean single-row breadcrumb + 1 primary action */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden text-slate-600 hover:text-slate-900 p-1 -ml-1 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
              <span className="hidden sm:inline whitespace-nowrap">{activeNav.group}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Eye-Comfort Theme Switcher: Terang / Nyaman / Gelap */}
            <div
              className="hidden sm:inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 shrink-0"
              role="group"
              aria-label="Pilih tema warna layar"
            >
              {([
                { id: 'light', label: 'Mode Terang', icon: Sun },
                { id: 'comfort', label: 'Mode Nyaman (Mata Sehat)', icon: Eye },
                { id: 'dark', label: 'Mode Gelap', icon: Moon },
              ] as { id: AppTheme; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={active}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={cycleTheme}
              title={`Ganti mode warna (saat ini: ${theme === 'light' ? 'Terang' : theme === 'comfort' ? 'Nyaman' : 'Gelap'})`}
              aria-label="Ganti mode warna layar"
              className="sm:hidden inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              {theme === 'light' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : theme === 'comfort' ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            <select
              aria-label="Pilih mata uang tampilan"
              value={state.settings.currencyCode}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-medium text-slate-700 outline-none focus:border-slate-900 cursor-pointer"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
            <button
              onClick={() => openLoginPortal(isAdmin ? 'owner' : 'buyer')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              aria-label={user ? 'Buka menu akun' : 'Masuk Pembeli / Owner'}
            >
              {user ? (
                <>
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-slate-900 text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden md:inline max-w-[96px] truncate">
                    {isAdmin
                      ? 'Owner'
                      : isLifetime
                      ? 'Permanen'
                      : (user.displayName || user.email || 'Akun').split(' ')[0]}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Masuk</span>
                </>
              )}
            </button>
            <button
              onClick={() => setSaleModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Catat Penjualan</span>
              <span className="sm:hidden">Catat</span>
            </button>
          </div>
        </header>

        {!isLifetime && !isExpired && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="truncate">
                Masa Trial Gratis · Sisa{' '}
                <span className="font-mono font-semibold tabular-nums">{formattedRemaining}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={openUpgradeModal}
              className="rounded-md bg-slate-900 px-3 py-1 text-[11px] font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Beli Permanen Rp 79.000
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-8 max-w-[1440px] w-full mx-auto">
          {renderModule()}
        </main>

        <footer className="px-4 sm:px-6 lg:px-8 pt-4 pb-24 lg:pb-6 border-t border-slate-200 max-w-[1440px] w-full mx-auto text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} <span className="font-semibold text-slate-700">SELLERPROFIT PRO</span> · Aplikasi ini dibuat oleh{' '}
          <span className="font-semibold text-slate-700">Witwitan Official Grup</span>. Hak cipta dilindungi.
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white border-t border-slate-200 grid grid-cols-5 px-1">
        {([
          { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
          { id: 'pricing', label: 'Harga', icon: Calculator },
          { id: 'ads', label: 'Iklan', icon: Megaphone },
          { id: 'inventory', label: 'Stok', icon: Package },
        ] as { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleSelectModule(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Modals & Toasts */}
      <AddSaleModal open={saleModalOpen} onClose={() => setSaleModalOpen(false)} />
      <LoginModal
        open={loginModalOpen}
        initialMode={loginMode}
        onClose={() => setLoginModalOpen(false)}
        onOwnerAuthenticated={() => handleSelectModule('settings')}
      />
      <UpgradeModal
        locked={false}
        onOpenLogin={(mode) => openLoginPortal(mode)}
      />
      <UpgradeModal
        locked={true}
        onOpenLogin={(mode) => openLoginPortal(mode)}
      />
      <ConfirmModal options={confirmState} onClose={closeConfirm} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AppProvider>
          <AuthProvider>
            <LicenseProvider>
              <AppShell />
            </LicenseProvider>
          </AuthProvider>
        </AppProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
