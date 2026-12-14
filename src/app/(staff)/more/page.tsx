import Link from "next/link";
import {
  BarChart3,
  Camera,
  ChevronRight,
  Download,
  HardHat,
  History,
  IdCard,
  IndianRupee,
  KeyRound,
  LogOut,
  ReceiptIndianRupee,
  Store,
  Trash2,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { requireUser, STAFF } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { PageHeader, Page, Section, IconTile, Avatar, type IconTone } from "@/components/ui";

type Item = { href: string; icon: LucideIcon; tone: IconTone; label: string; sub: string; roles?: string[] };

const ITEMS: { title: string; items: Item[] }[] = [
  {
    title: "Daily work",
    items: [
      { href: "/expense/new", icon: ReceiptIndianRupee, tone: "brand", label: "Add expense", sub: "Every rupee to a site" },
      { href: "/attendance", icon: HardHat, tone: "blue", label: "Attendance", sub: "Mark labour present or absent" },
      { href: "/updates/new", icon: Camera, tone: "orange", label: "Photo update", sub: "Daily progress photos" },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/dues", icon: IndianRupee, tone: "brand", label: "Collect money", sub: "Stage payments due from owners", roles: ["ADMIN", "ACCOUNTANT"] },
      { href: "/vendors", icon: Store, tone: "amber", label: "Vendors & suppliers", sub: "Purchases and what you owe" },
      { href: "/petty-cash", icon: Wallet, tone: "violet", label: "Petty cash", sub: "Cash with engineers" },
      { href: "/export", icon: Download, tone: "brand", label: "Export expenses", sub: "Excel or PDF for a site and dates" },
      { href: "/reports", icon: BarChart3, tone: "blue", label: "Reports & Excel export", sub: "Profit per site, download data", roles: ["ADMIN", "ACCOUNTANT"] },
    ],
  },
  {
    title: "Teams",
    items: [
      { href: "/labour", icon: UsersRound, tone: "orange", label: "Labour teams", sub: "Workers, wages, which site" },
      { href: "/people", icon: IdCard, tone: "violet", label: "People & logins", sub: "Engineers, accountant, owners", roles: ["ADMIN"] },
    ],
  },
  {
    title: "Safety",
    items: [
      { href: "/bin", icon: Trash2, tone: "gray", label: "Recycle bin", sub: "Restore deleted items", roles: ["ADMIN"] },
      { href: "/audit", icon: History, tone: "gray", label: "Change history", sub: "Who changed what, when", roles: ["ADMIN"] },
      { href: "/account", icon: KeyRound, tone: "gray", label: "My password", sub: "Change your password" },
    ],
  },
];

const ROLE_NAME: Record<string, string> = { ADMIN: "Admin", ENGINEER: "Site engineer", ACCOUNTANT: "Accountant" };

export default async function MorePage() {
  const u = await requireUser(STAFF);
  return (
    <>
      <PageHeader title="More" />
      <Page>
        <div className="card flex items-center gap-3.5 p-4">
          <Avatar name={u.name} size={56} />
          <div className="min-w-0 flex-1">
            <div className="display truncate text-[19px] font-bold">{u.name}</div>
            <div className="num text-[13px] text-muted">
              {ROLE_NAME[u.role] ?? u.role} · {u.phone}
            </div>
          </div>
        </div>
        {ITEMS.map((g) => {
          const items = g.items.filter((i) => !i.roles || i.roles.includes(u.role));
          if (!items.length) return null;
          return (
            <Section key={g.title} title={g.title}>
              <div className="card divide-y divide-line overflow-hidden">
                {items.map((i) => (
                  <Link key={i.href} href={i.href} className="flex items-center gap-3.5 px-4 py-3 active:bg-gray-50">
                    <IconTile icon={i.icon} tone={i.tone} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">{i.label}</span>
                      <span className="block truncate text-[13px] text-muted">{i.sub}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-[#b6c2be]" />
                  </Link>
                ))}
              </div>
            </Section>
          );
        })}
        <form action={logout}>
          <button className="btn-danger w-full">
            <LogOut className="size-5" />
            Log out
          </button>
        </form>
        <p className="px-4 text-center text-xs text-muted">Tip: in your phone browser menu choose “Add to Home screen” to use BuildTrack like an app.</p>
      </Page>
    </>
  );
}
