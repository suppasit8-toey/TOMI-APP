'use client';

import { useState, useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { usePathname } from 'next/navigation';
import {
  SquaresFour,
  Briefcase,
  Scroll,
  Wallet,
  SignOut,
  Storefront,
  Tag,
  Calculator,
  Receipt,
  DotsThree,
  X,
  Globe,
  List,
  TextAa,
  ChartBar
} from '@phosphor-icons/react';
import Link from 'next/link';

const navItems = [
  { id: '/dashboard', label: 'ภาพรวมร้าน', icon: SquaresFour, group: 'main' },
  { id: '/projects', label: 'โปรเจกต์ติดตั้ง', icon: Briefcase, group: 'main' },
  { id: '/accounts', label: 'บัญชี & เคลียร์บิล', icon: Wallet, group: 'main' },
  { id: '/annual-report', label: 'รายงานประจำปี', icon: ChartBar, group: 'main' },
  { id: '/stock', label: 'สต็อกฟิล์ม', icon: Scroll, group: 'main' },
  { id: '/quotations', label: 'ใบเสนอราคา', icon: Receipt, group: 'tools' },
  { id: '/calculator', label: 'คำนวณตัดฟิล์ม', icon: Calculator, group: 'tools' },
  { id: '/brands', label: 'แบรนด์และรุ่นฟิล์ม', icon: Tag, group: 'tools' },
  { id: '/suppliers', label: 'ซัพพลายเออร์', icon: Storefront, group: 'tools' },
  { id: '/website-manager', label: 'จัดการเว็บไซต์', icon: Globe, group: 'tools' }
];

const fontOptions = [
  { id: 'ibm', label: 'IBM Plex' },
  { id: 'kanit', label: 'Kanit' },
  { id: 'anuphan', label: 'Anuphan' },
  { id: 'prompt', label: 'Prompt' }
];

// First 4 items show on mobile bottom bar
const mobileMainNav = navItems.slice(0, 4);
const mobileMoreNav = navItems.slice(4);

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  const isMoreActive = mobileMoreNav.some(item => pathname.startsWith(item.id));
  const mainGroup = navItems.filter(i => i.group === 'main');
  const toolsGroup = navItems.filter(i => i.group === 'tools');

  return (
    <div className="flex min-h-screen bg-[#f6f8fb] text-slate-800">
      {/* SIDEBAR (Desktop — 2027 Airy Floating Glass Style) */}
      <aside className="w-[268px] hidden md:flex flex-col z-50 p-3.5 no-print sticky top-0 h-screen shrink-0">
        <div className="flex-1 flex flex-col bg-white/90 backdrop-blur-xl rounded-[28px] border border-slate-200/80 shadow-[0_8px_30px_rgb(15,23,42,0.04)] p-4 overflow-hidden">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 px-2 py-2 mb-5">
            <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-500/20 shrink-0">
              <SquaresFour weight="fill" className="text-2xl" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-black text-lg tracking-tight text-slate-900 leading-none">TOMI FILM</span>
                <span className="text-[9px] font-extrabold bg-blue-50 text-blue-600 border border-blue-200/60 px-2 py-0.5 rounded-full whitespace-nowrap">
                  VER.2 2027
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">Smart Film Management</span>
            </div>
          </div>

          {/* Navigation Groups */}
          <nav className="flex-1 overflow-y-auto no-scrollbar space-y-5 px-1">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-2">
                ระบบงานหลัก
              </div>
              <div className="space-y-1">
                {mainGroup.map(item => {
                  const Icon = item.icon;
                  const isActive = pathname.startsWith(item.id);
                  return (
                    <Link
                      key={item.id}
                      href={item.id}
                      className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl transition-all duration-200 text-sm ${
                        isActive
                          ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-600/20'
                          : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        weight={isActive ? 'fill' : 'duotone'}
                        className={`text-xl shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-2">
                เครื่องมือ & ข้อมูล
              </div>
              <div className="space-y-1">
                {toolsGroup.map(item => {
                  const Icon = item.icon;
                  const isActive = pathname.startsWith(item.id);
                  return (
                    <Link
                      key={item.id}
                      href={item.id}
                      className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl transition-all duration-200 text-sm ${
                        isActive
                          ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-600/20'
                          : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        weight={isActive ? 'fill' : 'duotone'}
                        className={`text-xl shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </nav>

          {/* User Profile & Logout Footer */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-black text-slate-700 text-xs shrink-0">
                {user?.name ? user.name.substring(0, 2) : 'TF'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">{user?.name || 'ผู้ใช้งาน'}</div>
                <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ออนไลน์
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              title="ออกจากระบบ"
              className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
            >
              <SignOut weight="bold" className="text-lg" />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE SIDEBAR DRAWER */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-[70]">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute top-2 left-2 bottom-2 w-72 bg-white rounded-3xl text-slate-800 flex flex-col p-5 shadow-2xl border border-slate-200 animate-in slide-in-from-left duration-300">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm shrink-0">
                  <SquaresFour weight="fill" className="text-xl" />
                </div>
                <div>
                  <h1 className="font-black text-base text-slate-900 leading-none">TOMI FILM</h1>
                  <span className="text-[10px] font-bold text-blue-600">VER.2 2027</span>
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-2 rounded-xl transition"
              >
                <X weight="bold" className="text-lg" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                const isActive = pathname.startsWith(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.id}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3.5 px-3.5 py-3 rounded-2xl transition-all text-sm ${
                      isActive
                        ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-600/20'
                        : 'text-slate-600 font-medium hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      weight={isActive ? 'fill' : 'duotone'}
                      className={`text-xl ${isActive ? 'text-white' : 'text-slate-400'}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <button
              onClick={() => {
                setDrawerOpen(false);
                logout();
              }}
              className="mt-4 text-red-600 bg-red-50/70 hover:bg-red-100 flex items-center justify-center px-4 py-3 rounded-2xl transition w-full font-bold text-sm"
            >
              <SignOut weight="bold" className="mr-2 text-lg" /> ออกจากระบบ
            </button>
          </aside>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative p-3.5 pb-36 md:p-6 lg:p-8 md:pb-10 w-full max-w-full">
        {/* Mobile Top Glass Header */}
        <header className="md:hidden bg-white/90 backdrop-blur-md px-3.5 py-2.5 shadow-[0_4px_20px_rgb(15,23,42,0.04)] flex justify-between items-center sticky top-2 z-30 no-print mb-4 rounded-2xl border border-slate-200/80">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDrawerOpen(true)}
              className="text-slate-700 hover:bg-slate-100 active:bg-slate-200 p-2 rounded-xl transition cursor-pointer -ml-1"
            >
              <List weight="bold" className="text-xl" />
            </button>
            <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shrink-0">
              <SquaresFour weight="fill" className="text-base" />
            </div>
            <div>
              <h1 className="font-black text-sm tracking-tight text-slate-900 leading-none">TOMI FILM</h1>
              <span className="text-[10px] text-blue-600 font-bold block">VER.2 2027</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href="/calculator/new"
              className="bg-amber-50 text-amber-700 border border-amber-200/80 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
            >
              <Calculator weight="fill" className="text-sm text-amber-600" /> ตัดฟิล์ม
            </Link>
            <Link
              href="/quotations/create"
              className="bg-blue-50 text-blue-700 border border-blue-200/80 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
            >
              <Receipt weight="fill" className="text-sm text-blue-600" /> ใบเสนอราคา
            </Link>
          </div>
        </header>

        <div className="max-w-6xl mx-auto">{children}</div>

        {/* MOBILE "MORE" OVERLAY */}
        {moreOpen && (
          <div className="md:hidden fixed inset-0 z-[60] no-print" onClick={() => setMoreOpen(false)}>
            <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-xs" />
            <div
              className="absolute bottom-[calc(76px+env(safe-area-inset-bottom,0px))] right-3 left-3 bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 animate-in slide-in-from-bottom-2"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-3 px-1">
                <span className="font-bold text-slate-700 text-xs uppercase tracking-wider">เมนูเครื่องมือเพิ่มเติม</span>
                <button
                  onClick={() => setMoreOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full bg-slate-100"
                >
                  <X weight="bold" className="text-base" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {mobileMoreNav.map(item => {
                  const Icon = item.icon;
                  const isActive = pathname.startsWith(item.id);
                  return (
                    <Link
                      key={item.id}
                      href={item.id}
                      onClick={() => setMoreOpen(false)}
                      className={`flex flex-col items-center p-3 rounded-2xl transition-all active:scale-95 ${
                        isActive ? 'bg-blue-50 text-blue-600 font-bold border border-blue-200' : 'text-slate-600 hover:bg-slate-50 border border-slate-100'
                      }`}
                    >
                      <Icon weight={isActive ? 'fill' : 'duotone'} className="text-2xl mb-1.5" />
                      <span className="text-[11px] font-bold text-center leading-tight">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* MOBILE BOTTOM FLOATING NAV (iPhone Safe-Area Ready) */}
        <nav
          className="md:hidden fixed left-2.5 right-2.5 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl flex justify-around p-1.5 z-50 no-print shadow-[0_8px_30px_rgb(15,23,42,0.12)]"
          style={{ bottom: 'max(0.5rem, env(safe-area-inset-bottom, 0.5rem))' }}
        >
          {mobileMainNav.map(item => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.id);
            return (
              <Link
                key={item.id}
                href={item.id}
                onClick={() => setMoreOpen(false)}
                className={`flex-1 flex flex-col items-center py-2 px-1 rounded-xl cursor-pointer transition-all active:scale-95 ${
                  isActive ? 'text-blue-600 bg-blue-50/90 font-bold' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon weight={isActive ? 'fill' : 'duotone'} className="text-xl mb-0.5" />
                <span className="text-[10px] truncate max-w-[68px]">{item.label}</span>
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen(!moreOpen)}
            className={`flex-1 flex flex-col items-center py-2 px-1 rounded-xl cursor-pointer transition-all active:scale-95 ${
              moreOpen || isMoreActive ? 'text-blue-600 bg-blue-50/90 font-bold' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <DotsThree weight="bold" className="text-xl mb-0.5" />
            <span className="text-[10px]">เพิ่มเติม</span>
          </button>
        </nav>
      </main>
    </div>
  );
}
