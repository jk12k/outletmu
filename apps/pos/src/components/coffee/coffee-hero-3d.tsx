import { Coffee } from "lucide-react";
import type { CSSProperties } from "react";

export function CoffeeHero3D({ outletName }: { outletName: string }) {
  return (
    <div className="relative mx-auto w-full max-w-[30rem] px-3 sm:px-6" aria-label={`Visual 3D ${outletName}`}>
      <style>{`
        @keyframes coffeeHeroFloat {
          0%, 100% { transform: rotateX(8deg) rotateY(-14deg) translate3d(0, 0, 0); }
          50% { transform: rotateX(10deg) rotateY(-8deg) translate3d(0, -14px, 18px); }
        }
        @keyframes coffeeBeanFloat {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--bean-rotation)); }
          50% { transform: translate3d(var(--bean-x), -16px, 28px) rotate(calc(var(--bean-rotation) + 22deg)); }
        }
        .coffee-hero-stage {
          animation: coffeeHeroFloat 7s ease-in-out infinite;
        }
        .coffee-bean {
          animation: coffeeBeanFloat 6s ease-in-out infinite;
          animation-delay: var(--bean-delay);
        }
        @media (prefers-reduced-motion: reduce) {
          .coffee-hero-stage,
          .coffee-bean {
            animation: none !important;
          }
        }
      `}</style>
      <div className="relative aspect-square [perspective:1200px]">
        <div className="absolute inset-0 rounded-full bg-[#f1d19a]/16 blur-3xl" />
        <div
          className="coffee-hero-stage relative h-full w-full rounded-[2rem]"
          style={{
            transformStyle: "preserve-3d",
            transform: "rotateX(8deg) rotateY(-14deg)"
          }}
        >
          <div
            className="absolute left-[10%] top-[10%] h-[72%] w-[66%] rounded-[2rem] border border-[#f1d19a]/28 bg-[linear-gradient(145deg,#3a2217,#120b08_62%,#77512a)] p-5 shadow-[0_34px_70px_rgba(0,0,0,0.42)]"
            style={{ transform: "translateZ(18px)" }}
          >
            <div className="flex h-full flex-col justify-between rounded-[1.25rem] border border-[#fff7e8]/12 bg-[linear-gradient(160deg,rgba(255,247,232,0.16),rgba(255,247,232,0.04))] p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f1d19a]">House Blend</p>
                <h3 className="mt-3 max-w-[12rem] text-3xl font-black leading-none tracking-normal text-[#fff7e8]">{outletName}</h3>
              </div>
              <div className="grid gap-2">
                <span className="h-2 w-24 rounded-full bg-[#f1d19a]/80" />
                <span className="h-2 w-16 rounded-full bg-[#fff7e8]/32" />
                <span className="h-2 w-28 rounded-full bg-[#8ea17d]/70" />
              </div>
            </div>
          </div>

          <div
            className="absolute bottom-[8%] right-[4%] h-[54%] w-[48%] rounded-b-[2.2rem] rounded-t-[1.1rem] border border-[#f1d19a]/25 bg-[linear-gradient(180deg,#fff7e8,#d7b985_56%,#7c4c25)] shadow-[0_32px_60px_rgba(0,0,0,0.38)]"
            style={{ transform: "translateZ(92px) rotateY(10deg)" }}
          >
            <div className="absolute -right-[18%] top-[24%] h-[32%] w-[28%] rounded-r-full border-[10px] border-l-0 border-[#d7b985]" />
            <div className="absolute left-[18%] right-[18%] top-[12%] h-5 rounded-full bg-[#3a2217]" />
            <div className="absolute inset-x-[20%] bottom-[16%] flex items-center justify-center rounded-2xl border border-[#3a2217]/15 bg-[#3a2217]/12 px-3 py-4 text-[#3a2217]">
              <Coffee className="size-8" />
            </div>
          </div>

          <div
            className="absolute left-[2%] top-[58%] w-44 rounded-2xl border border-[#fff7e8]/16 bg-[#fff7e8]/10 p-4 text-[#fff7e8] shadow-[0_20px_40px_rgba(0,0,0,0.26)] backdrop-blur"
            style={{ transform: "translateZ(130px) rotateY(-8deg)" }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f1d19a]">Fresh Batch</p>
            <p className="mt-2 text-sm leading-5 text-[#efe0c3]/82">Espresso, milk, and caramel warmth.</p>
          </div>
        </div>

        {[
          { top: "9%", left: "68%", delay: "-1.2s", x: "12px", rotation: "22deg" },
          { top: "30%", left: "4%", delay: "-2.6s", x: "-10px", rotation: "-18deg" },
          { top: "72%", left: "76%", delay: "-3.4s", x: "8px", rotation: "44deg" },
          { top: "82%", left: "18%", delay: "-4.1s", x: "-12px", rotation: "8deg" }
        ].map((bean) => (
          <span
            key={`${bean.top}-${bean.left}`}
            className="coffee-bean absolute h-5 w-3 rounded-full bg-[#b17739] shadow-[inset_-2px_-2px_0_rgba(42,26,18,0.35),0_12px_24px_rgba(0,0,0,0.28)]"
            style={
              {
                top: bean.top,
                left: bean.left,
                "--bean-delay": bean.delay,
                "--bean-x": bean.x,
                "--bean-rotation": bean.rotation
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
