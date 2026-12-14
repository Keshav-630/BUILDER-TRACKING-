import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { login } from "@/app/actions/auth";
import { ActionForm } from "@/components/forms";

export default async function LoginPage() {
  const u = await getUser();
  if (u) redirect(u.role === "CLIENT" ? "/my" : "/");
  return (
    <main className="flex min-h-dvh flex-col bg-white">
      {/* Green band with a simple skyline — the building trade, drawn in line */}
      <div className="relative overflow-hidden bg-brand-800 px-6 pb-14 pt-16 text-white">
        <svg aria-hidden viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-28 w-full text-white/10" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M0 118h400M20 118V70h50v48M70 118V40h60v78M130 118V60h45v58M175 118V20h70v98M245 118V55h50v63M295 118V80h40v38M335 118V45h55v73M190 35h12M215 35h12M190 55h12M215 55h12M190 75h12M215 75h12M85 55h10M105 55h10M85 75h10M105 75h10M350 60h10M370 60h10M350 80h10M370 80h10" />
          <path d="M260 20V5h70M320 5v25M326 30h-12" />
        </svg>
        <div className="relative mx-auto max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-14 rounded-2xl bg-white p-1.5 shadow-lg" />
          <h1 className="display mt-5 text-[30px] font-bold leading-tight">BuildTrack</h1>
          <p className="mt-1 text-[15px] text-white/75">{process.env.COMPANY_NAME || "Sites, money and labour in one place"}</p>
        </div>
      </div>
      <div className="-mt-6 flex-1 rounded-t-3xl bg-white px-6 pt-8">
        <div className="mx-auto max-w-sm">
          <h2 className="display text-[20px] font-bold">Log in</h2>
          <p className="mb-5 mt-1 text-sm text-muted">Use the phone number the office registered for you.</p>
          <ActionForm action={login} submit="Log in" resetOnSuccess={false} className="space-y-4">
            <label className="block">
              <span className="label">Phone number</span>
              <input name="phone" type="tel" inputMode="numeric" autoComplete="username" className="input num" placeholder="10-digit mobile" required />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input name="password" type="password" autoComplete="current-password" className="input" required />
            </label>
          </ActionForm>
          <p className="mt-6 text-center text-[13px] text-muted">Forgot your password? Ask the office to reset it.</p>
        </div>
      </div>
    </main>
  );
}
