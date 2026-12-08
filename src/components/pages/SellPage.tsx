"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SellMediaItem } from "@/components/organisms/MediaUploader";
import { SellTemplate } from "@/components/templates/SellTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { uploadSellMediaFile } from "@/features/media/api/UploadSellMediaFile";
import { createProduct, type ProductCreateStatus } from "@/features/product/api/CreateProductApi";
import type { ProductDetail } from "@/features/product/api/GetProductDetail";
import { resolveSellCountryCategoryUuid } from "@/features/product/model/SellCountryCategory";
import { CATEGORY_LIST, SALE_STATUS, formatUsd } from "@/features/product/model/Product";

const MEDIA_LIMIT = 10;
const MAX_PRICE = 1_000_000;
const SHIPPING_INCLUDED = "included";
const SHIPPING_SEPARATE = "separate";
const COUNTRY_LIST = ["일본", "중국", "대만", "미국", "덴마크", "체코", "독일"] as const;
const STATUS_LIST = [SALE_STATUS.ON_SALE, SALE_STATUS.RESERVED, SALE_STATUS.SOLD] as const;

const SALE_STATUS_TO_API: Record<string, ProductCreateStatus> = {
    [SALE_STATUS.ON_SALE]: "ON_SALE",
    [SALE_STATUS.RESERVED]: "RESERVED",
    [SALE_STATUS.SOLD]: "SOLD",
};
const KEYWORD_RULES = [
    { pattern: /포켓몬|pokemon|피카|리자몽|tcg|card|카드|psa|bgs/i, keyword: "TCG", price: "128" },
    { pattern: /레고|lego|brick/i, keyword: "레고", price: "97" },
    { pattern: /산리오|sanrio|키티|쿠로미|인형|doll|plush|누이/i, keyword: "인형", price: "38" },
    { pattern: /스퀴시|피젯|fidget|squish/i, keyword: "스퀴시", price: "16" },
    { pattern: /아트토이|arttoy|sofubi|소프비/i, keyword: "아트토이", price: "73" },
    { pattern: /프라모델|건담|gunpla/i, keyword: "프라모델", price: "54" },
    { pattern: /피규|넨도|nendo|figure|scale|하이큐|블리치/i, keyword: "피규어", price: "86" },
] as const;

function isVideoFile(file: File): boolean {
    return file.type.startsWith("video/") || /\.(mp4|mov)$/i.test(file.name);
}

function isAllowedFile(file: File): boolean {
    return isVideoFile(file) || file.type.startsWith("image/") || /\.(png|jpe?g)$/i.test(file.name);
}

type SellPageProps = {
    // 값이 있으면 수정 모드로 열고, 등록해 둔 내용을 폼에 그대로 채운다.
    editing?: ProductDetail;
};

export function SellPage({ editing }: SellPageProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const [media, setMedia] = useState<SellMediaItem[]>(() =>
        editing
            ? editing.images.map((src, index) => ({
                  id: `${editing.product.id}-image-${index}`,
                  src,
                  alt: editing.product.title,
                  uploadStatus: "uploaded" as const,
              }))
            : [],
    );
    const [name, setName] = useState(editing?.product.title ?? "");
    const [category, setCategory] = useState(editing?.product.category ?? "");
    const [country, setCountry] = useState(editing?.product.country ?? "");
    const [status, setStatus] = useState<string>(
        editing?.product.saleStatus ?? SALE_STATUS.ON_SALE,
    );
    const [price, setPrice] = useState(editing ? String(editing.product.price) : "");
    const [description, setDescription] = useState(editing?.product.description ?? "");
    const [shipping, setShipping] = useState(
        editing && editing.shippingFee > 0 ? SHIPPING_SEPARATE : SHIPPING_INCLUDED,
    );
    const [notice, setNotice] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [, setRegistered] = useState(false);
    const mediaRef = useRef(media);

    useEffect(() => {
        mediaRef.current = media;
    }, [media]);

    useEffect(
        () => () => {
            mediaRef.current.forEach((item) => URL.revokeObjectURL(item.src));
        },
        [],
    );

    const representative = media.find((item) => !item.video);
    const amount = Number(price);
    const previewPrice = price !== "" && !Number.isNaN(amount) ? formatUsd(amount) : formatUsd(0);

    function markDraft() {
        setRegistered(false);
    }

    async function selectFile(file: File) {
        if (editing) {
            // 수정 API·미디어 교체가 열리기 전에는 S3/TEMP에 고아 파일을 만들지 않는다.
            setNotice("상품 수정에서는 아직 미디어를 추가할 수 없어요.");
            return;
        }

        if (!isAllowedFile(file)) {
            setNotice("png, jpg, jpeg, mp4, mov 파일만 올릴 수 있어요.");
            return;
        }

        if (!member) {
            setNotice("미디어를 올리려면 로그인해 주세요.");
            return;
        }

        if (mediaRef.current.length >= MEDIA_LIMIT) {
            setNotice(`미디어는 최대 ${MEDIA_LIMIT}개까지예요.`);
            return;
        }

        markDraft();
        setNotice("");

        const localId = crypto.randomUUID();
        const previewUrl = URL.createObjectURL(file);

        setMedia((current) => [
            ...current,
            {
                id: localId,
                src: previewUrl,
                alt: file.name,
                video: isVideoFile(file),
                uploadStatus: "uploading",
            },
        ]);

        const uploaded = await uploadSellMediaFile(file);

        if (!uploaded.ok) {
            setMedia((current) =>
                current.map((item) =>
                    item.id === localId
                        ? {
                              ...item,
                              uploadStatus: "failed",
                              uploadError: uploaded.message,
                          }
                        : item,
                ),
            );
            setNotice(uploaded.message);
            return;
        }

        setMedia((current) =>
            current.map((item) =>
                item.id === localId
                    ? {
                          ...item,
                          // 미리보기는 로컬 URL을 유지하고, 등록용으로 TEMP 메타를 붙인다.
                          mediaUuid: uploaded.temp.mediaUuid,
                          mediaUrl: uploaded.temp.mediaUrl,
                          objectKey: uploaded.objectKey,
                          uploadStatus: "uploaded",
                          uploadError: undefined,
                      }
                    : item,
            ),
        );
    }

    function moveMedia(fromIndex: number, toIndex: number) {
        if (fromIndex === toIndex) {
            return;
        }

        markDraft();
        setMedia((current) => {
            const moving = current[fromIndex];

            if (!moving || moving.video) {
                return current;
            }

            const next = [...current];
            const [item] = next.splice(fromIndex, 1);

            next.splice(toIndex, 0, item);

            return next;
        });
    }

    function changePrice(value: string) {
        if (value !== "" && !/^\d*\.?\d{0,2}$/.test(value)) {
            return;
        }

        const nextAmount = Number(value);

        if (value !== "" && value !== "." && !Number.isNaN(nextAmount) && nextAmount > MAX_PRICE) {
            return;
        }

        markDraft();
        setPrice(value);
    }

    function analyzePrice() {
        if (!representative) {
            return;
        }

        const matched = KEYWORD_RULES.find((rule) => rule.pattern.test(representative.alt));
        const stem = representative.alt.replace(/\.[^.]+$/, "");

        markDraft();
        setName(matched?.keyword ?? stem);
        setPrice(matched?.price ?? "48");
    }

    async function registerListing() {
        if (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) > MAX_PRICE || !category) {
            setNotice("가격과 카테고리를 확인해 주세요.");
            return;
        }

        if (description.trim().length < 10) {
            setNotice("상품 설명은 10자 이상 작성해 주세요.");
            return;
        }

        if (editing) {
            // TODO: 상품 수정 API가 열리면 PUT /api/v1/products/{productUuid} 호출로 교체
            setRegistered(true);
            router.push(`/products/${editing.product.id}`);
            return;
        }

        if (!member) {
            setNotice("상품을 등록하려면 로그인해 주세요.");
            return;
        }

        if (media.length === 0) {
            setNotice("사진은 최소 1개 올려 주세요.");
            return;
        }

        if (media.every((item) => item.video)) {
            setNotice("사진은 최소 1개 올려 주세요.");
            return;
        }

        if (media.some((item) => item.uploadStatus === "uploading")) {
            setNotice("미디어 업로드가 끝날 때까지 기다려 주세요.");
            return;
        }

        if (media.some((item) => item.uploadStatus === "failed" || !item.mediaUuid)) {
            setNotice("업로드에 실패한 미디어가 있어요. 다시 올려 주세요.");
            return;
        }

        if (!country) {
            setNotice("국가를 선택해 주세요.");
            return;
        }

        const categoryUuid = resolveSellCountryCategoryUuid(category, country);

        if (!categoryUuid) {
            setNotice("카테고리·국가 조합을 확인해 주세요.");
            return;
        }

        // BE: mediaUuids[0]이 대표(thumbnailed). 동영상만 앞에 있으면 사진을 맨 앞으로 올린다.
        const orderedMedia = [...media];
        const firstImageIndex = orderedMedia.findIndex((item) => !item.video && item.mediaUuid);

        if (firstImageIndex < 0) {
            setNotice("사진은 최소 1개 올려 주세요.");
            return;
        }

        if (firstImageIndex > 0) {
            const [imageItem] = orderedMedia.splice(firstImageIndex, 1);
            orderedMedia.unshift(imageItem);
        }

        const mediaUuids = orderedMedia
            .map((item) => item.mediaUuid?.trim() ?? "")
            .filter((item) => item !== "");

        if (mediaUuids.length === 0) {
            setNotice("등록할 미디어가 없어요.");
            return;
        }

        setSubmitting(true);
        setNotice("");

        const created = await createProduct({
            title: name.trim(),
            description: description.trim(),
            price: Number(price),
            categoryUuid,
            status: SALE_STATUS_TO_API[status] ?? "ON_SALE",
            mediaUuids,
        });

        setSubmitting(false);

        if (!created.ok) {
            setNotice(created.message);
            return;
        }

        setRegistered(true);
        router.push(`/products/${created.productUuid}`);
    }

    return (
        <SellTemplate
            intro={{
                title: editing ? "상품 수정" : "상품 등록",
                description: editing
                    ? "등록해 둔 내용을 고쳐서 저장하세요. 판매 상태도 여기서 바꿀 수 있어요."
                    : "사진첩에서 미디어를 올리고 판매 상태를 고르세요. 기본값은 판매중입니다.",
            }}
            form={{
                mediaLabel: "사진 / 동영상",
                mediaHint: editing
                    ? "수정 화면에서는 미디어 추가가 비활성화되어 있어요. 수정 API 연동 후 열립니다."
                    : "사진첩에서만 선택 · 최소 1개, 최대 10개 · 사진(png, jpg, jpeg), 동영상(mp4, mov)",
                mediaNote: editing
                    ? "등록된 미디어는 수정 API가 준비되면 바꿀 수 있어요."
                    : "사진을 드래그 해서 대표 이미지로 변경해보세요.",
                mediaActionLabel: "사진첩에서 선택",
                representativeBadge: "대표",
                prohibitedHref: "/legal/prohibited",
                prohibitedLabel: "판매 금지 품목",
                media,
                mediaLimit: MEDIA_LIMIT,
                mediaAddDisabled: Boolean(editing),
                onSelectFile: selectFile,
                onMoveMedia: moveMedia,
                aiTitle: "가격이 고민되시나요?",
                aiDescription: "대표 이미지를 분석해 추천 판매가를 알려드립니다.",
                aiActionLabel: "AI 분석 조회",
                onAnalyze: analyzePrice,
                nameLabel: "상품제목",
                name,
                namePlaceholder: "상품제목을 입력해 주세요",
                onNameChange: (value) => {
                    markDraft();
                    setName(value);
                },
                categoryLabel: "카테고리",
                category,
                categoryOptions: [
                    { value: "", label: "선택해 주세요" },
                    ...CATEGORY_LIST.map((item) => ({ value: item.label, label: item.label })),
                ],
                onCategoryChange: (value) => {
                    markDraft();
                    setCategory(value);
                },
                countryLabel: "국가",
                country,
                countryOptions: [
                    { value: "", label: "선택해 주세요" },
                    ...COUNTRY_LIST.map((item) => ({ value: item, label: item })),
                ],
                onCountryChange: (value) => {
                    markDraft();
                    setCountry(value);
                },
                statusLabel: "판매 상태",
                status,
                statusOptions: STATUS_LIST.map((item) => ({ value: item, label: item })),
                statusHint: "판매중, 예약중, 판매완료를 언제든 다시 고를 수 있어요.",
                onStatusChange: (value) => {
                    markDraft();
                    setStatus(value);
                },
                priceLabel: "가격 (USD)",
                price,
                pricePlaceholder: "0–1,000,000",
                onPriceChange: changePrice,
                descriptionLabel: "상품 설명",
                description,
                descriptionPlaceholder: "상품 상태, 구성품, 사용 여부 등을 10자 이상 작성해주세요",
                descriptionHint: "",
                onDescriptionChange: (value) => {
                    markDraft();
                    setDescription(value);
                },
                shippingLabel: "배송비",
                shipping,
                shippingOptions: [
                    { value: SHIPPING_INCLUDED, label: "배송비 포함" },
                    { value: SHIPPING_SEPARATE, label: "배송비 별도" },
                ],
                shippingHint:
                    "현재 상품 생성 API는 배송비 포함 여부를 받지 않아, 서버에는 배송비 포함(false 고정)으로 저장돼요. 선택값은 화면 미리보기용입니다.",
                onShippingChange: (value) => {
                    markDraft();
                    setShipping(value);
                },
                submitLabel: submitting ? "등록 중..." : editing ? "수정 완료" : "매물 등록",
                onSubmit: () => {
                    void registerListing();
                },
            }}
            aside={{
                previewTitle: "미리보기",
                previewHint: "입력하면 카드에 바로 반영돼요.",
                imageSrc: representative?.src,
                imageAlt: representative?.alt ?? "상품 사진",
                category,
                country,
                title: name,
                titlePlaceholder: "상품명을 입력해 주세요",
                price: previewPrice,
                statusLabel: status,
                noticeTitle: "등록 전에 확인해 주세요",
                noticeItems: [
                    "사진은 최소 1개, 최대 10개까지 올릴 수 있어요.",
                    "첫 사진이 대표 이미지가 돼요.",
                    "동영상은 대표 이미지가 될 수 없어요.",
                    "판매 금지 품목은 등록할 수 없어요.",
                    "가격은 USD로 적어 주세요. 배송비 포함 여부는 API 지원 전까지 서버에 반영되지 않아요.",
                    ...(editing
                        ? ["수정 화면에서는 미디어를 추가·교체할 수 없어요."]
                        : []),
                    ...(notice !== "" ? [notice] : []),
                ],
                guideHref: "/legal/prohibited",
                guideLabel: "판매 금지 품목 안내",
            }}
        />
    );
}
