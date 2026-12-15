"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/atoms/AppLink";
import NextImage from "next/image";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    type CarouselApi,
} from "@/components/ui/carousel";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import type { HomeProduct } from "@/features/product/api/GetProductApi";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import { SALE_STATUS, formatUsd } from "@/features/product/model/Product";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import { translate, type LocaleId } from "@/shared/config/Locale";

type ProductBannerProps = {
    label: string;
    products: HomeProduct[];
    locale: LocaleId;
};

const IMAGE_FRAME = "min-h-[24rem] lg:min-h-[28rem]";

export function ProductBanner({ label, products, locale }: ProductBannerProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const wishedIds = useWishedIds();
    const [api, setApi] = useState<CarouselApi>();
    const [selected, setSelected] = useState(0);
    const [canPrev, setCanPrev] = useState(false);
    const [canNext, setCanNext] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const slides = products.slice(0, 8);
    const loop = slides.length > 1;

    function toggleWish(productId: string) {
        if (!member) {
            setLoginOpen(true);
            return;
        }

        toggleProductWish(productId);
    }

    useEffect(() => {
        if (!api) {
            return;
        }

        const sync = () => {
            setSelected(api.selectedScrollSnap());
            setCanPrev(api.canScrollPrev());
            setCanNext(api.canScrollNext());
        };

        sync();
        api.on("select", sync);
        api.on("reInit", sync);

        return () => {
            api.off("select", sync);
            api.off("reInit", sync);
        };
    }, [api]);

    if (slides.length === 0) {
        return null;
    }

    return (
        <section aria-label={label} className="product-banner w-full border-b border-[#e4e4e0] bg-white text-[#141413]">
            <style>{`
                .product-banner {
                    --banner-slide: calc(min(72rem, 100%) - 2rem);
                    --banner-snap: calc(min(72rem, 100%) - 1.5rem);
                }
                @media (min-width: 640px) {
                    .product-banner {
                        --banner-slide: calc(min(72rem, 100%) - 3rem);
                        --banner-snap: calc(min(72rem, 100%) - 2.5rem);
                    }
                }
            `}</style>
            <div className="relative w-full">
                <Carousel
                    opts={{
                        align: (viewSize: number, snapSize: number) =>
                            (viewSize - (snapSize - 8)) / 2,
                        loop,
                        containScroll: false,
                    }}
                    setApi={setApi}
                    className="w-full"
                >
                    <CarouselContent className="ml-0">
                        {slides.map((product, slideIndex) => (
                            <CarouselItem
                                key={product.id}
                                className="box-border pl-0 pr-2"
                                style={{ flexBasis: "var(--banner-snap)" }}
                            >
                                <BannerSlide
                                    product={product}
                                    locale={locale}
                                    priority={slideIndex < 3}
                                    active={slideIndex === selected}
                                    wished={wishedIds.has(product.id)}
                                    onActivate={() => api?.scrollTo(slideIndex)}
                                    onToggleWish={() => toggleWish(product.id)}
                                    onPurchase={() => router.push(`/products/${product.id}`)}
                                />
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
                {slides.length > 1 ? (
                    <div className="pointer-events-none absolute inset-0 z-20 flex justify-center">
                        <div className="relative h-full w-[var(--banner-slide)]">
                            <BannerControl
                                side="prev"
                                label="이전 상품"
                                disabled={!canPrev}
                                onClick={() => api?.scrollPrev()}
                            />
                            <BannerControl
                                side="next"
                                label="다음 상품"
                                disabled={!canNext}
                                onClick={() => api?.scrollNext()}
                            />
                        </div>
                    </div>
                ) : null}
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
        </section>
    );
}

function BannerSlide({
    product,
    locale,
    priority,
    active,
    wished,
    onActivate,
    onToggleWish,
    onPurchase,
}: {
    product: HomeProduct;
    locale: LocaleId;
    priority: boolean;
    active: boolean;
    wished: boolean;
    onActivate: () => void;
    onToggleWish: () => void;
    onPurchase: () => void;
}) {
    const sold = product.saleStatus === SALE_STATUS.SOLD;
    const href = `/products/${product.id}`;
    const category = product.category.trim();
    const likes = getVisibleLikeCount(product, wished);

    return (
        <article
            data-banner-slide={active ? "active" : "side"}
            className={`relative w-full overflow-hidden rounded-[15px] bg-[#141413] ${IMAGE_FRAME}`}
        >
            {active ? (
                <Link
                    href={href}
                    className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
                >
                    <BannerPhoto product={product} priority={priority} />
                </Link>
            ) : (
                <button
                    type="button"
                    onClick={onActivate}
                    aria-label={`${product.title} 슬라이드로 이동`}
                    className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
                >
                    <BannerPhoto product={product} priority={priority} />
                    <span className="absolute inset-0 bg-black/45" />
                </button>
            )}
            {active ? (
                <>
                    <div className="pointer-events-none absolute inset-0 bg-black/30" />
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.15)_62%,rgba(0,0,0,0.35)_100%)]" />
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center px-9 text-white">
                        <div data-banner-caption className="flex w-full min-w-0 flex-col gap-2 sm:gap-2.5">
                            {category ? (
                                <p className="truncate text-sm font-medium text-white/80">{category}</p>
                            ) : null}
                            <Link
                                href={href}
                                className="pointer-events-auto line-clamp-2 text-2xl font-semibold leading-tight tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-4xl"
                            >
                                {product.title}
                            </Link>
                            <p
                                className={
                                    sold
                                        ? "text-3xl font-semibold tabular-nums text-white line-through decoration-white/70 sm:text-4xl"
                                        : "text-3xl font-semibold tabular-nums text-white sm:text-4xl"
                                }
                            >
                                {formatUsd(product.price)}
                            </p>
                            <p className="truncate text-sm leading-6 text-white/90">
                                {productIntro(product, locale)}
                            </p>
                            <div className="flex items-center gap-3">
                                <span className="w-fit rounded-md border border-white/80 px-2.5 py-1 text-xs font-medium text-white">
                                    {statusLabel(locale, product.saleStatus)}
                                </span>
                                <span className="inline-flex items-center gap-1 text-sm font-medium text-white">
                                    <Heart className="size-4" aria-hidden />
                                    <span className="tabular-nums">{likes}</span>
                                </span>
                            </div>
                            <div className="pointer-events-auto flex flex-nowrap items-center gap-1.5 pt-1">
                                <Link
                                    href={href}
                                    className="inline-flex h-10 items-center justify-center rounded-lg border border-white bg-transparent px-4 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                >
                                    자세히 보기
                                </Link>
                                <button
                                    type="button"
                                    disabled={sold}
                                    onClick={onPurchase}
                                    className="inline-flex h-10 items-center justify-center rounded-lg bg-white px-4 text-sm font-medium text-[#141413] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    구매신청하기
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={wished}
                                    aria-label="좋아요"
                                    onClick={onToggleWish}
                                    className="inline-flex size-10 items-center justify-center rounded-lg border border-white bg-transparent text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                >
                                    <Heart
                                        className={`size-[22px] ${wished ? "fill-white" : ""}`}
                                        aria-hidden
                                    />
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            ) : null}
        </article>
    );
}

function BannerPhoto({ product, priority }: { product: HomeProduct; priority: boolean }) {
    if (!product.imageUrl) {
        return null;
    }

    return (
        <NextImage
            src={product.imageUrl}
            alt=""
            fill
            sizes="(min-width: 1280px) 69rem, 100vw"
            className="object-cover"
            priority={priority}
        />
    );
}

function productIntro(product: HomeProduct, locale: LocaleId): string {
    return [product.category.trim(), product.title.trim(), statusLabel(locale, product.saleStatus)]
        .filter((part) => part !== "")
        .join(" · ");
}

function statusLabel(locale: LocaleId, status: HomeProduct["saleStatus"]) {
    if (status === SALE_STATUS.RESERVED) {
        return translate(locale, "statusReserved");
    }

    if (status === SALE_STATUS.SOLD) {
        return translate(locale, "statusSold");
    }

    return translate(locale, "statusOnSale");
}

function BannerControl({
    side,
    label,
    disabled,
    onClick,
}: {
    side: "prev" | "next";
    label: string;
    disabled: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className={`pointer-events-auto absolute top-1/2 z-10 flex size-12 items-center justify-center rounded-full border border-[#e4e4e0] bg-white text-[#1a1a1a] hover:bg-[#f4f4f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1a1a] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-40 ${
                side === "prev" ? "left-0 -translate-x-1/2 -translate-y-1/2" : "right-0 translate-x-1/2 -translate-y-1/2"
            }`}
        >
            {side === "prev" ? (
                <ChevronLeft className="size-[22px]" />
            ) : (
                <ChevronRight className="size-[22px]" />
            )}
        </button>
    );
}
