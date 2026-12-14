import Image from "next/image";

export function AuthBrandPanel() {
    return (
        <aside className="flex h-full flex-col justify-between rounded-[32px] bg-[#EDE6DE] p-8 lg:p-10">
            <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-[#6B678A] uppercase">
                    Small things. Big love.
                </p>
                <h2 className="mt-4 text-3xl leading-tight font-bold text-[#29264B] lg:text-[2rem]">
                    취향이 닮은 우리,
                    <br />
                    새로운 설렘의 시작.
                </h2>
                <p className="mt-4 text-sm leading-6 text-[#6B678A]">
                    아끼던 굿즈를 발견하고, 같은 취향의 컬렉션을 나누는 곳. ReSpark에서 다음 이야기를
                    시작해 보세요.
                </p>
            </div>
            <div className="my-8 overflow-hidden rounded-[28px]">
                <Image
                    src="/auth/signup-brand.jpg"
                    alt="취향을 모은 피규어들"
                    width={900}
                    height={563}
                    className="h-auto w-full object-cover"
                    priority
                />
            </div>
            <div>
                <p className="text-lg font-semibold text-[#29264B]">A second life. A new spark.</p>
                <p className="mt-2 text-sm leading-6 text-[#6B678A]">
                    소중했던 취향이 또 다른 이야기로 이어지는 곳.
                </p>
            </div>
        </aside>
    );
}
