"use client";

import { useState } from "react";
import Link from "@/components/atoms/AppLink";
import { useRouter } from "next/navigation";
import { Image } from "@/components/atoms/Image";
import { PriceStatus } from "@/components/molecules/PriceStatus";
import { ProductMeta } from "@/components/molecules/ProductMeta";
import { WishButton } from "@/components/molecules/WishButton";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import type { SaleBadgeStatus } from "@/components/atoms/Badge";

export type ProductCardProps = {
    href: string;
    imageSrc: string;
    imageAlt: string;
    category: string;
    country: string;
    title: string;
    price: string;
    status: SaleBadgeStatus;
    statusLabel: string;
    wished: boolean;
    wishCount: number;
    wishLabel: string;
    onToggleWish: () => void;
};

export function ProductCard({
    href,
    imageSrc,
    imageAlt,
    category,
    country,
    title,
    price,
    status,
    statusLabel,
    wished,
    wishCount,
    wishLabel,
    onToggleWish,
}: ProductCardProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const [loginOpen, setLoginOpen] = useState(false);

    function toggleWish() {
        if (!member) {
            setLoginOpen(true);
            return;
        }

        onToggleWish();
    }

    return (
        <article className="relative flex h-full min-w-0 flex-col">
            <Link href={href} className="flex h-full flex-col gap-3">
                <Image src={imageSrc} alt={imageAlt} />
                <ProductMeta category={category} country={country} />
                <p className="line-clamp-2 text-sm font-medium leading-5 text-foreground">{title}</p>
                <div className="mt-auto pt-1">
                    <PriceStatus price={price} status={status} statusLabel={statusLabel} />
                </div>
            </Link>
            <div className="absolute right-3 top-3">
                <WishButton
                    wished={wished}
                    count={wishCount}
                    label={wishLabel}
                    onToggle={toggleWish}
                />
            </div>
            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setLoginOpen(false)}
                    onConfirm={() => {
                        const next = `${window.location.pathname}${window.location.search}`;

                        router.push(`/login?next=${encodeURIComponent(next)}`);
                    }}
                />
            ) : null}
        </article>
    );
}
