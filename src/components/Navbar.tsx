"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Bell, Settings, LogOut, Boxes, Sun, Moon, LayoutDashboard, Wrench, Package, Layers, PackageCheck, CheckCircle2, ShieldCheck } from "lucide-react";
import { useTheme } from "@/app/providers";

const NAV_ITEMS = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Boshqaruv paneli", roles: ["admin", "dept_3d", "dept_mold", "dept_sales"] },
  { href: "/department/umarxon", icon: Wrench, label: "Modeller bo'limi", roles: ["admin"] },
  { href: "/department/3d", icon: Package, label: "3D bo'limi", roles: ["admin", "dept_3d"] },
  { href: "/department/mold", icon: Layers, label: "Qolip bo'limi", roles: ["admin", "dept_mold"] },
  { href: "/department/tayorlash", icon: PackageCheck, label: "Ishlab chiqarish bo'limi", roles: ["admin"] },
  { href: "/department/sales", icon: CheckCircle2, label: "Sotuv bo'limi", roles: ["admin", "dept_sales"] },
  { href: "/admin/models", icon: ShieldCheck, label: "Admin", roles: ["admin"] },
];

export function Navbar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { theme, toggleTheme } = useTheme();
  const role = session?.user?.role;

  const items = NAV_ITEMS.filter((item) => !role || item.roles.includes(role));
  const initials = session?.user?.name
    ? session.user.name
        .split(" ")
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "";

  return (
    <div className="sticky top-0 z-20 border-b border-line/30 bg-card/85 backdrop-blur-md">
      <nav className="mx-auto max-w-[1400px] px-2 sm:px-4 flex items-center gap-2 sm:gap-4 h-14 sm:h-16">
        <Link href="/dashboard" className="flex items-center gap-2 pl-1 pr-2 shrink-0">
          <span className="icon-tile h-8 w-8 sm:h-9 sm:w-9">
            <Boxes size={18} className="icon-glow" />
          </span>
          <span className="font-display font-bold text-sm sm:text-base text-ink hidden sm:inline">Arkon</span>
        </Link>

        <div className="flex-1 min-w-0 self-stretch flex overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex items-stretch gap-0.5 lg:mx-auto">
          {items.map((item) => {
            const active = pathname?.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap flex items-center gap-1.5 px-2 xl:px-2.5 text-xs sm:text-[13px] font-medium transition-colors ${
                  active ? "text-cyan" : "text-ink/80 hover:text-cyan"
                }`}
              >
                <Icon size={15} className={active ? "icon-glow" : ""} />
                {item.label}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-cyan shadow-[0_0_10px_rgb(var(--color-cyan))]" />
                )}
              </Link>
            );
          })}
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={toggleTheme}
            className="icon-btn"
            aria-label={theme === "dark" ? "Yorug' rejim" : "Qorong'i rejim"}
            title={theme === "dark" ? "Yorug' rejim" : "Qorong'i rejim"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button className="icon-btn hidden sm:inline-flex" aria-label="Bildirishnomalar">
            <Bell size={17} />
          </button>
          <button className="icon-btn hidden sm:inline-flex" aria-label="Sozlamalar">
            <Settings size={17} />
          </button>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="icon-btn"
            aria-label="Chiqish"
          >
            <LogOut size={17} />
          </button>
          {session?.user && (
            <span
              title={session.user.name ?? ""}
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-cyan/40 bg-cyan/10 text-cyan text-xs font-bold"
            >
              {initials}
            </span>
          )}
        </div>
      </nav>
    </div>
  );
}
