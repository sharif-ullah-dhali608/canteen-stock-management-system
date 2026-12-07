import { Boxes, ClipboardCheck, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

const FEATURES = [
  {
    icon: <Boxes className="h-5 w-5" />,
    title: 'Inventory at a glance',
    description: 'Keep product levels easy to follow.',
  },
  {
    icon: <ClipboardCheck className="h-5 w-5" />,
    title: 'Confident stock counts',
    description: 'Track adjustments and movement clearly.',
  },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950 p-0 sm:p-4 lg:p-8">
      <div className="mx-auto grid min-h-screen w-full max-w-6xl overflow-hidden bg-white shadow-2xl sm:min-h-[calc(100vh-2rem)] sm:rounded-3xl lg:min-h-[680px] lg:grid-cols-[1.04fr_.96fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-800 via-teal-900 to-slate-950 p-10 text-white lg:flex xl:p-14">
          <div
            aria-hidden="true"
            className="absolute -right-32 -top-28 h-96 w-96 rounded-full bg-emerald-300/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-teal-300/10 blur-3xl"
          />

          <div className="relative">
            <div className="flex items-center gap-3">
              <img
                src="/csm-app-icon.png"
                alt=""
                className="h-12 w-12 rounded-2xl shadow-lg ring-1 ring-white/20"
              />
              <div>
                <p className="font-semibold tracking-wide">Canteen Stock</p>
                <p className="text-xs uppercase tracking-[0.2em] text-emerald-100/70">
                  Inventory system
                </p>
              </div>
            </div>

            <div className="mt-20 max-w-lg">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-emerald-100">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
                Canteen operations, made clear
              </p>
              <h1 className="mt-6 text-4xl font-bold leading-[1.12] tracking-tight xl:text-5xl">
                Know your stock.
                <span className="mt-2 block text-emerald-300">Serve with confidence.</span>
              </h1>
              <p className="mt-5 max-w-md text-base leading-7 text-emerald-50/75">
                One calm workspace for products, purchases, stock movement, and daily counts.
              </p>
            </div>
          </div>

          <div className="relative space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm"
                >
                  <div className="mb-3 inline-flex rounded-xl bg-emerald-300/15 p-2 text-emerald-200">
                    {feature.icon}
                  </div>
                  <p className="text-sm font-semibold">{feature.title}</p>
                  <p className="mt-1 text-xs leading-5 text-emerald-50/65">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-50/65">
              <ShieldCheck className="h-4 w-4 text-emerald-200" />
              Secure access for your canteen team
            </div>
          </div>
        </aside>

        <section className="flex min-h-screen flex-col bg-white sm:min-h-[calc(100vh-2rem)] lg:min-h-0">
          <div className="flex items-center gap-3 px-6 pt-6 lg:hidden">
            <img src="/csm-app-icon.png" alt="" className="h-10 w-10 rounded-xl" />
            <div>
              <p className="font-semibold text-slate-900">Canteen Stock</p>
              <p className="text-xs text-slate-500">Inventory system</p>
            </div>
          </div>
          <div className="flex flex-1 items-center px-6 py-10 sm:px-12 lg:px-14">
            <div className="mx-auto w-full max-w-md">{children}</div>
          </div>
          <footer className="px-6 pb-6 text-center text-xs text-slate-400">
            CSM · Canteen Stock Management
          </footer>
        </section>
      </div>
    </div>
  );
}
