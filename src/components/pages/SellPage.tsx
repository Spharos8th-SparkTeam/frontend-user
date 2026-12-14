"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SellMediaItem } from "@/components/organisms/MediaUploader";
import { SellTemplate } from "@/components/templates/SellTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    requestProductMediaTempBulkDelete,
    requestProductMediaTempDelete,
} from "@/features/media/api/RequestProductMediaTempDelete";
import { reuseProductMediasAsTemp } from "@/features/media/api/ReuseProductMediaAsTemp";
import { uploadSellMediaFile } from "@/features/media/api/UploadSellMediaFile";
import { createProduct, type ProductCreateStatus } from "@/features/product/api/CreateProductApi";
import type { ProductDetail } from "@/features/product/api/GetProductDetail";
import { updateProduct } from "@/features/product/api/UpdateProductApi";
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

function revokePreviewUrl(src: string) {
    if (src.startsWith("blob:")) {
        URL.revokeObjectURL(src);
    }
}

type SellPageProps = {
    // 값이 있으면 수정 모드로 열고, 등록해 둔 내용을 폼에 그대로 채운다.
    editing?: ProductDetail;
    // 수정 페이지 서버에서 발급한 재사용 grant. 기존 사진 TEMP 복사 때 필요하다.
    mediaReuseGrant?: string;
};

function buildEditingMediaItems(editing: ProductDetail): SellMediaItem[] {
    const sourceMedias =
        editing.medias.length > 0
            ? editing.medias
            : editing.images.map((src) => ({
                  src,
                  fileName: "",
                  fileSize: 0,
                  fileType: "IMAGE" as const,
              }));

    return sourceMedias.map((item, index) => ({
        id: `${editing.product.id}-media-${index}`,
        src: item.src,
        alt: editing.product.title,
        video: item.fileType === "VIDEO",
        objectKey: item.fileName !== "" ? item.fileName : undefined,
        // 확정 미디어는 저장 때 S3 복사 + TEMP 재호출이 필요하다.
        confirmedSourceFileName: item.fileName !== "" ? item.fileName : undefined,
        uploadStatus: "uploaded" as const,
    }));
}

function readEditingMediaSignature(editing: ProductDetail): string {
    if (editing.medias.length > 0) {
        return editing.medias.map((item) => item.fileName).join("|");
    }

    return editing.images.join("|");
}

function readCurrentMediaSignature(items: SellMediaItem[]): string {
    return items
        .map(
            (item) =>
                item.confirmedSourceFileName?.trim() ||
                item.objectKey?.trim() ||
                item.mediaUuid?.trim() ||
                item.src,
        )
        .join("|");
}

function isMediaListUnchanged(editing: ProductDetail, items: SellMediaItem[]): boolean {
    return readEditingMediaSignature(editing) === readCurrentMediaSignature(items);
}

export function SellPage({ editing, mediaReuseGrant }: SellPageProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const [media, setMedia] = useState<SellMediaItem[]>(() =>
        editing ? buildEditingMediaItems(editing) : [],
    );
    const [name, setName] = useState(editing?.product.title ?? "");
    const [category, setCategory] = useState(editing?.product.category ?? "");
    const [country, setCountry] = useState(editing?.product.country ?? "");
    const [status, setStatus] = useState<string>(
        editing?.product.saleStatus ?? SALE_STATUS.ON_SALE,
    );
    const [price, setPrice] = useState(editing ? String(editing.product.price) : "");
    const [description, setDescription] = useState(editing?.product.description ?? "");
    // 상품 생성 API는 deliveryFeeIncluded=false(배송비 별도)로 고정 저장한다.
    const [shipping, setShipping] = useState(SHIPPING_SEPARATE);
    const [notice, setNotice] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [, setRegistered] = useState(false);
    const mediaRef = useRef(media);
    const submittingRef = useRef(false);
    const mediaBootstrapGenerationRef = useRef(0);
    // 같은 수정/등록 세션에서 일괄 TEMP 삭제가 다시 돌면, 방금 올린 TEMP UUID가 서버와 어긋난다.
    const mediaBootstrappedKeyRef = useRef<string | null>(null);
    const memberId = member?.memberId;
    const editingProductId = editing?.product.id;
    const editingMediaSignature = editing ? readEditingMediaSignature(editing) : "";
    const syncedEditingSignatureRef = useRef(editingMediaSignature);

    useEffect(() => {
        mediaRef.current = media;
    }, [media]);

    useEffect(
        () => () => {
            mediaRef.current.forEach((item) => revokePreviewUrl(item.src));
        },
        [],
    );

    // 등록·수정 진입 시 이전 TEMP를 비운다. member/editing 참조가 바뀌어도 세션당 한 번만 수행한다.
    useEffect(() => {
        if (!memberId) {
            return;
        }

        const bootstrapKey = `${memberId}:${editingProductId ?? "create"}:${editingMediaSignature}`;

        if (mediaBootstrappedKeyRef.current === bootstrapKey) {
            return;
        }

        const generation = mediaBootstrapGenerationRef.current + 1;
        mediaBootstrapGenerationRef.current = generation;
        let cancelled = false;

        void (async () => {
            const cleared = await requestProductMediaTempBulkDelete();

            if (cancelled || generation !== mediaBootstrapGenerationRef.current) {
                return;
            }

            if (!cleared.ok) {
                setNotice(cleared.message);
                return;
            }

            mediaBootstrappedKeyRef.current = bootstrapKey;
        })();

        return () => {
            cancelled = true;
        };
    }, [editingMediaSignature, editingProductId, memberId]);

    // 수정 저장 후 같은 /sell/[id]로 돌아오면 클라이언트 state가 옛 S3 키를 들고 있을 수 있다.
    useEffect(() => {
        if (!editing) {
            syncedEditingSignatureRef.current = "";
            return;
        }

        if (syncedEditingSignatureRef.current === editingMediaSignature) {
            return;
        }

        syncedEditingSignatureRef.current = editingMediaSignature;
        mediaRef.current.forEach((item) => revokePreviewUrl(item.src));
        setMedia(buildEditingMediaItems(editing));
        setName(editing.product.title);
        setCategory(editing.product.category);
        setCountry(editing.product.country);
        setStatus(editing.product.saleStatus);
        setPrice(String(editing.product.price));
        setDescription(editing.product.description);
        setNotice("");
    }, [editing, editingMediaSignature]);

    const representative = media.find((item) => !item.video);
    const amount = Number(price);
    const previewPrice = price !== "" && !Number.isNaN(amount) ? formatUsd(amount) : formatUsd(0);

    function markDraft() {
        setRegistered(false);
    }

    async function uploadMediaIntoSlot(params: {
        itemId: string;
        file: File;
        replaceExisting: boolean;
    }) {
        const previewUrl = URL.createObjectURL(params.file);

        setMedia((current) => {
            if (params.replaceExisting) {
                return current.map((item) => {
                    if (item.id !== params.itemId) {
                        return item;
                    }

                    revokePreviewUrl(item.src);

                    return {
                        id: params.itemId,
                        src: previewUrl,
                        alt: params.file.name,
                        video: isVideoFile(params.file),
                        uploadStatus: "uploading",
                        uploadError: undefined,
                        mediaUuid: undefined,
                        mediaUrl: undefined,
                        objectKey: undefined,
                        confirmedSourceFileName: undefined,
                    };
                });
            }

            return [
                ...current,
                {
                    id: params.itemId,
                    src: previewUrl,
                    alt: params.file.name,
                    video: isVideoFile(params.file),
                    uploadStatus: "uploading" as const,
                },
            ];
        });

        const uploaded = await uploadSellMediaFile(params.file);

        if (!uploaded.ok) {
            setMedia((current) =>
                current.map((item) =>
                    item.id === params.itemId
                        ? {
                              ...item,
                              uploadStatus: "failed",
                              uploadError: uploaded.message,
                              mediaUuid: undefined,
                              mediaUrl: undefined,
                              objectKey: undefined,
                          }
                        : item,
                ),
            );
            setNotice(uploaded.message);
            return;
        }

        setMedia((current) =>
            current.map((item) =>
                item.id === params.itemId
                    ? {
                          ...item,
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

    // 판매완료를 유지하는 동안·제출 중에는 미디어 조작을 막는다.
    const soldMediaLocked =
        Boolean(editing) &&
        editing?.product.saleStatus === SALE_STATUS.SOLD &&
        status !== SALE_STATUS.ON_SALE;
    const mediaEditLocked = submitting || soldMediaLocked;

    async function selectFile(file: File) {
        if (submittingRef.current || mediaEditLocked) {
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

        await uploadMediaIntoSlot({
            itemId: crypto.randomUUID(),
            file,
            replaceExisting: false,
        });
    }

    async function retryFailedMedia(itemId: string, file: File) {
        if (submittingRef.current || mediaEditLocked) {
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

        const target = mediaRef.current.find((item) => item.id === itemId);

        if (!target || target.uploadStatus !== "failed") {
            return;
        }

        markDraft();
        setNotice("");

        await uploadMediaIntoSlot({
            itemId,
            file,
            replaceExisting: true,
        });
    }

    async function removeMedia(itemId: string) {
        // 저장 중이거나 판매완료 잠금이면 삭제를 막는다.
        if (submittingRef.current || mediaEditLocked) {
            return;
        }

        const target = mediaRef.current.find((item) => item.id === itemId);

        if (!target) {
            return;
        }

        const mediaUuid = target.mediaUuid?.trim() ?? "";

        // TEMP 저장까지 끝난 항목만 서버 단건 삭제를 호출한다.
        if (mediaUuid !== "") {
            const deleted = await requestProductMediaTempDelete(mediaUuid);

            // 이미 없는 TEMP(404)는 로컬만 정리한다.
            if (!deleted.ok && deleted.status !== 404) {
                setNotice(deleted.message);
                return;
            }
        }

        markDraft();
        setMedia((current) => {
            const nextTarget = current.find((item) => item.id === itemId);

            if (nextTarget) {
                revokePreviewUrl(nextTarget.src);
            }

            return current.filter((item) => item.id !== itemId);
        });
        setNotice("");
    }

    function moveMedia(fromIndex: number, toIndex: number) {
        if (submittingRef.current || mediaEditLocked || fromIndex === toIndex) {
            return;
        }

        markDraft();
        setMedia((current) => {
            const moving = current[fromIndex];

            if (!moving || moving.video || moving.uploadStatus === "failed") {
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
        if (submittingRef.current) {
            return;
        }

        if (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) > MAX_PRICE || !category) {
            setNotice("가격과 카테고리를 확인해 주세요.");
            return;
        }

        if (description.trim().length < 10) {
            setNotice("상품 설명은 10자 이상 작성해 주세요.");
            return;
        }

        if (!member) {
            setNotice(
                editing
                    ? "상품을 수정하려면 로그인해 주세요."
                    : "상품을 등록하려면 로그인해 주세요.",
            );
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

        const apiStatus = SALE_STATUS_TO_API[status] ?? "ON_SALE";
        // BE: 판매완료 유지(ON_SALE 복귀 제외)면 mediaUuids 없이 상태만 변경 가능.
        const soldStatusOnlyUpdate =
            Boolean(editing) &&
            editing?.product.saleStatus === SALE_STATUS.SOLD &&
            status !== SALE_STATUS.ON_SALE;

        if (soldStatusOnlyUpdate && editing) {
            const titleUnchanged = name.trim() === editing.product.title.trim();
            const descriptionUnchanged =
                description.trim() === editing.product.description.trim();
            const priceUnchanged = Number(price) === editing.product.price;
            const categoryUnchanged =
                category === editing.product.category && country === editing.product.country;
            // mediaUuid가 없는 확정 사진도 개수·순서·원본 키 변경을 감지한다.
            const mediaUnchanged = isMediaListUnchanged(editing, media);

            if (
                !titleUnchanged ||
                !descriptionUnchanged ||
                !priceUnchanged ||
                !categoryUnchanged ||
                !mediaUnchanged
            ) {
                setNotice(
                    "판매완료 상품은 상태를 바꿀 때만 수정할 수 있어요. 내용을 바꾸려면 판매중으로 되돌린 뒤 미디어를 다시 올려 주세요.",
                );
                return;
            }

            submittingRef.current = true;
            setSubmitting(true);
            setNotice("");

            try {
                const updated = await updateProduct({
                    productUuid: editing.product.id,
                    title: name.trim(),
                    description: description.trim(),
                    price: Number(price),
                    categoryUuid,
                    status: apiStatus,
                });

                if (!updated.ok) {
                    setNotice(updated.message);
                    return;
                }

                setRegistered(true);
                router.push(`/products/${updated.productUuid}`);
            } catch (error) {
                setNotice(
                    error instanceof Error && error.message.trim() !== ""
                        ? error.message.trim()
                        : "상품 수정에 실패했어요. 잠시 후 다시 시도해 주세요.",
                );
            } finally {
                submittingRef.current = false;
                setSubmitting(false);
            }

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

        if (media.some((item) => item.uploadStatus === "failed")) {
            setNotice("업로드에 실패한 미디어가 있어요. 다시 올리거나 삭제해 주세요.");
            return;
        }

        if (
            !editing &&
            media.some((item) => !item.mediaUuid)
        ) {
            setNotice("업로드에 실패한 미디어가 있어요. 다시 올리거나 삭제해 주세요.");
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        setNotice("");

        try {
            let workingMedia = [...media];

            // 수정: 남은 확정 사진(일부 삭제 후 유지분)은 S3 복사 → POST /media/temp → 새 TEMP UUID.
            // 이미 mediaUuid가 있어도 직전 제출에서 CONFIRMED가 된 UUID일 수 있어, confirmedSource는 항상 재TEMP한다.
            // 상세 GET은 조회수를 올리므로, 판매자 UUID·수정 화면 medias·S3 소유로 한 번에 확인한다.
            if (editing) {
                if (editing.medias.length === 0) {
                    setNotice(
                        "상품 미디어 메타(fileType·fileSize)가 없어요. 상세 medias와 PUT mediaUuids 교체를 지원하는 backend-product(feature/45-productUpdateMediaConfirm 또는 feature/47-productMediaTempDelete 이상)를 배포한 뒤 다시 열어 주세요.",
                    );
                    return;
                }

                setNotice("기존 사진을 TEMP로 준비하는 중이에요...");

                const confirmedItems = workingMedia.filter(
                    (item) => (item.confirmedSourceFileName?.trim() ?? "") !== "",
                );
                const freshTempItems = workingMedia.filter(
                    (item) =>
                        (item.confirmedSourceFileName?.trim() ?? "") === "" &&
                        Boolean(item.mediaUuid?.trim()),
                );
                const incomplete = workingMedia.some(
                    (item) =>
                        (item.confirmedSourceFileName?.trim() ?? "") === "" &&
                        !item.mediaUuid?.trim(),
                );

                if (incomplete) {
                    setNotice(
                        "미디어 정보가 부족해요. 사진을 지우고 사진첩에서 다시 올려 주세요.",
                    );
                    return;
                }

                const mediaMetaByFileName = new Map(
                    editing.medias.map((item) => [item.fileName, item] as const),
                );
                if (confirmedItems.length > 0 && !mediaReuseGrant?.trim()) {
                    setNotice(
                        "미디어 재사용 권한이 없어요. 수정 페이지를 새로고침한 뒤 다시 저장해 주세요.",
                    );
                    return;
                }

                const reused =
                    confirmedItems.length === 0
                        ? { ok: true as const, items: [] }
                        : await reuseProductMediasAsTemp({
                              productUuid: editing.product.id,
                              mediaReuseGrant: mediaReuseGrant!.trim(),
                              sources: confirmedItems.map((item) => {
                                  const sourceFileName = item.confirmedSourceFileName!.trim();
                                  const known = mediaMetaByFileName.get(sourceFileName);

                                  return {
                                      sourceFileName,
                                      fileSize: known?.fileSize,
                                      fileType: known?.fileType,
                                  };
                              }),
                          });

                if (!reused.ok) {
                    setNotice(reused.message);
                    return;
                }

                if (reused.items.length !== confirmedItems.length) {
                    setNotice("기존 사진을 TEMP로 준비하지 못했어요. 다시 시도해 주세요.");
                    return;
                }

                const ensured: SellMediaItem[] = [
                    ...confirmedItems.map((item, index) => {
                        const temp = reused.items[index]!;
                        const sourceFileName = item.confirmedSourceFileName!.trim();

                        return {
                            ...item,
                            mediaUuid: temp.mediaUuid,
                            mediaUrl: temp.mediaUrl,
                            objectKey: temp.fileName,
                            // TEMP 재등록이 끝났어도 원본 확정 키는 유지해, 재시도 때도 다시 TEMP를 만든다.
                            confirmedSourceFileName: sourceFileName,
                            uploadStatus: "uploaded" as const,
                            uploadError: undefined,
                        };
                    }),
                    ...freshTempItems,
                ];

                // 제출 시작 시점 목록 순서를 유지한다(삭제·추가 혼합).
                const ensuredById = new Map(ensured.map((item) => [item.id, item] as const));
                workingMedia = workingMedia.map((item) => ensuredById.get(item.id) ?? item);
                setMedia(workingMedia);
                setNotice("");
            }

            // BE: mediaUuids[0]이 대표(thumbnailed). 동영상만 앞에 있으면 사진을 맨 앞으로 올린다.
            const orderedMedia = [...workingMedia];
            const firstImageIndex = orderedMedia.findIndex(
                (item) => !item.video && item.mediaUuid,
            );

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
                setNotice(editing ? "수정할 미디어가 없어요." : "등록할 미디어가 없어요.");
                return;
            }

            if (editing) {
                const updated = await updateProduct({
                    productUuid: editing.product.id,
                    title: name.trim(),
                    description: description.trim(),
                    price: Number(price),
                    categoryUuid,
                    status: apiStatus,
                    mediaUuids,
                });

                if (!updated.ok) {
                    setNotice(updated.message);
                    return;
                }

                setRegistered(true);
                router.push(`/products/${updated.productUuid}`);
                return;
            }

            const created = await createProduct({
                title: name.trim(),
                description: description.trim(),
                price: Number(price),
                categoryUuid,
                status: apiStatus,
                mediaUuids,
            });

            if (!created.ok) {
                setNotice(created.message);
                return;
            }

            setRegistered(true);
            router.push(`/products/${created.productUuid}`);
        } catch (error) {
            setNotice(
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : editing
                      ? "상품 수정에 실패했어요. 잠시 후 다시 시도해 주세요."
                      : "상품 등록에 실패했어요. 잠시 후 다시 시도해 주세요.",
            );
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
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
                    ? soldMediaLocked
                        ? "판매완료 유지 중에는 사진을 바꿀 수 없어요. 판매중으로 바꾼 뒤 수정해 주세요."
                        : "일부만 ×로 지우고 나머지를 유지할 수 있어요. 저장 시 남은 확정 사진은 S3 복사 후 TEMP로 다시 올려 확정합니다. 새 사진은 사진첩에서 추가하세요."
                    : "사진첩에서만 선택 · 최소 1개, 최대 10개 · 사진(png, jpg, jpeg), 동영상(mp4, mov) · 슬롯 오른쪽 위 ×로 개별 삭제 · 실패 항목은 다시 선택하거나 삭제",
                mediaNote: editing
                    ? soldMediaLocked
                        ? "판매중으로 전환하기 전에는 상태만 저장할 수 있어요."
                        : "수정 완료 시 유지한 사진은 TEMP 재호출 → 재확정돼요. 삭제한 장은 빠집니다."
                    : "사진을 드래그 해서 대표 이미지로 변경하세요. 원하지 않는 장은 ×로 지울 수 있어요.",
                mediaActionLabel: "사진첩에서 선택",
                representativeBadge: "대표",
                prohibitedHref: "/legal/prohibited",
                prohibitedLabel: "판매 금지 품목",
                media,
                mediaLimit: MEDIA_LIMIT,
                mediaAddDisabled: mediaEditLocked,
                mediaEditDisabled: mediaEditLocked,
                onSelectFile: selectFile,
                onRetryFile: retryFailedMedia,
                // 저장 중·판매완료 잠금이면 ×를 숨긴다. 그 외에는 단건 TEMP 삭제를 호출한다.
                onRemoveMedia: mediaEditLocked ? undefined : removeMedia,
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
                    "현재 서버는 deliveryFeeIncluded=false(배송비 별도)로 저장해요. API가 선택값을 받기 전까지 변경할 수 없어요.",
                shippingDisabled: true,
                onShippingChange: (value) => {
                    if (value === SHIPPING_INCLUDED || value === SHIPPING_SEPARATE) {
                        markDraft();
                        setShipping(value);
                    }
                },
                submitLabel: submitting
                    ? editing
                        ? "수정 중..."
                        : "등록 중..."
                    : editing
                      ? "수정 완료"
                      : "매물 등록",
                submitDisabled: submitting,
                submitError: notice,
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
                    "사진 오른쪽 위 ×로 원하는 장만 삭제할 수 있어요.",
                    "판매 금지 품목은 등록할 수 없어요.",
                    "가격은 USD로 적어 주세요. 배송비는 현재 서버 정책상 별도로 저장돼요.",
                    ...(editing
                        ? [
                              "일부 사진만 지워도 돼요. 남은 확정 사진은 저장 때 TEMP로 다시 올린 뒤 확정해요.",
                              "판매완료 상품은 판매중으로 돌리기 전에는 상태만 바꿀 수 있어요.",
                          ]
                        : []),
                    ...(notice !== "" ? [notice] : []),
                ],
                guideHref: "/legal/prohibited",
                guideLabel: "판매 금지 품목 안내",
            }}
        />
    );
}
