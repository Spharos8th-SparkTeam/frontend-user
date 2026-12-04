"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Pagination } from "@/components/molecules/Pagination";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { ShippingAddressCard } from "@/components/organisms/ShippingAddressCard";
import { ShippingAddressFormDialog } from "@/components/organisms/ShippingAddressFormDialog";
import { ShippingAddressTemplate } from "@/components/templates/ShippingAddressTemplate";
import {
    createShippingAddress,
    deleteShippingAddress,
    listShippingAddresses,
    updateShippingAddress,
} from "@/features/address/api/ShippingAddressApi";
import {
    SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE,
    SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE,
    SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
    type ShippingAddressActionResult,
} from "@/features/address/api/ShippingAddressResult";
import {
    SHIPPING_ADDRESS_LIMIT,
    SHIPPING_ADDRESS_PAGE_SIZE,
    createEmptyShippingAddressDraft,
    toShippingAddressDraft,
    type ShippingAddress,
    type ShippingAddressDraft,
} from "@/features/address/model/ShippingAddress";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";

type FormState =
    | { mode: "create" }
    | { mode: "edit"; address: ShippingAddress }
    | null;

type Notice = {
    text: string;
    tone: "success" | "error";
};

const ADDRESSES_LOGIN_NEXT = "/mypage/addresses";
const MEMBER_CHANGED_MESSAGE = "회원 정보가 바뀌어 요청을 처리하지 못했어요. 다시 시도해 주세요.";
const LIST_LOAD_FAILED_MESSAGE = "배송지 목록을 불러오지 못했어요.";

function readMemberScope(member: { memberId?: string; email: string } | null): string {
    if (!member) {
        return "guest";
    }

    if (member.memberId && member.memberId.trim() !== "") {
        return member.memberId.trim();
    }

    return member.email.trim() || "guest";
}

function readMemberId(member: { memberId?: string } | null): string | undefined {
    const memberId = member?.memberId?.trim();

    return memberId && memberId !== "" ? memberId : undefined;
}

function isAuthFailure(
    result: Extract<ShippingAddressActionResult<unknown>, { ok: false }>,
): boolean {
    // 세션이 유효한 비즈니스 실패는 로그인으로 보내지 않는다.
    if (
        result.reason === "member_mismatch" ||
        result.reason === "limit_exceeded" ||
        result.reason === "result_unknown"
    ) {
        return false;
    }

    return (
        result.reason === "expired" ||
        result.reason === "unauthorized" ||
        result.message === AUTH_SESSION_EXPIRED_MESSAGE ||
        result.message === SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE
    );
}

function pageForAddressId(addresses: ShippingAddress[], addressId: string): number {
    const index = addresses.findIndex((address) => address.id === addressId);

    if (index < 0) {
        return 1;
    }

    return Math.floor(index / SHIPPING_ADDRESS_PAGE_SIZE) + 1;
}

export function ShippingAddressPage() {
    const router = useRouter();
    const { member, clearDisplayMember } = useMemberSession();
    const memberScope = readMemberScope(member);
    const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
    const [listReady, setListReady] = useState(false);
    const [listRefreshFailed, setListRefreshFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [formState, setFormState] = useState<FormState>(null);
    const [deleteTarget, setDeleteTarget] = useState<ShippingAddress | null>(null);
    const [defaultRequiredAlert, setDefaultRequiredAlert] = useState(false);
    const [shouldRestoreDefaultAddress, setShouldRestoreDefaultAddress] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);
    const formOwnerMemberIdRef = useRef<string | null>(null);
    const previousMemberScopeRef = useRef(memberScope);
    const memberScopeRef = useRef(memberScope);
    const memberIdRef = useRef(readMemberId(member));
    const listRequestIdRef = useRef(0);
    memberScopeRef.current = memberScope;
    memberIdRef.current = readMemberId(member);
    const canMutate = listReady && !listRefreshFailed;
    const showListRetry = (!listReady || listRefreshFailed) && !loading;

    const pageCount = Math.ceil(addresses.length / SHIPPING_ADDRESS_PAGE_SIZE);
    const currentPage = pageCount === 0 ? 1 : Math.min(page, pageCount);
    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * SHIPPING_ADDRESS_PAGE_SIZE;

        return addresses.slice(start, start + SHIPPING_ADDRESS_PAGE_SIZE);
    }, [addresses, currentPage]);

    useEffect(() => {
        if (pageCount > 0 && page > pageCount) {
            setPage(pageCount);
        }
    }, [page, pageCount]);

    function clearFormOverlays() {
        formOwnerMemberIdRef.current = null;
        setFormState(null);
        setDefaultRequiredAlert(false);
        setShouldRestoreDefaultAddress(false);
    }

    function redirectToLogin(message: string) {
        clearDisplayMember();
        clearFormOverlays();
        setDeleteTarget(null);
        setNotice({ text: message, tone: "error" });
        router.replace(`/login?next=${encodeURIComponent(ADDRESSES_LOGIN_NEXT)}`);
    }

    function handleActionFailure(
        result: Extract<ShippingAddressActionResult<unknown>, { ok: false }>,
    ): boolean {
        if (isAuthFailure(result)) {
            redirectToLogin(result.message);
            return true;
        }

        setNotice({ text: result.message, tone: "error" });
        return false;
    }

    function markListLoadFailed(message: string) {
        setAddresses([]);
        setListReady(false);
        setListRefreshFailed(false);
        setLoading(false);
        setNotice({ text: message, tone: "error" });
    }

    function markListRefreshFailed(message: string) {
        setListRefreshFailed(true);
        setListReady(false);
        setNotice({ text: message, tone: "error" });
    }

    async function reloadAddresses(options?: {
        silent?: boolean;
    }): Promise<ShippingAddress[] | undefined> {
        const requestId = ++listRequestIdRef.current;
        const scopeAtStart = memberScopeRef.current;
        // 화면이 보고 있는 회원과 서버 쿠키 회원이 같은지 목록 조회에서도 맞춘다.
        const expectedMemberId = memberIdRef.current;

        function isStaleRequest(): boolean {
            return (
                requestId !== listRequestIdRef.current ||
                memberScopeRef.current !== scopeAtStart
            );
        }

        if (!expectedMemberId) {
            if (!options?.silent) {
                setLoading(false);
            }

            redirectToLogin(SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE);
            return undefined;
        }

        if (!options?.silent) {
            setLoading(true);
        }

        try {
            const result = await listShippingAddresses(expectedMemberId);

            // 회원 전환·더 최신 재조회가 있으면 이전 응답의 성공·오류 처리를 모두 건너뛴다.
            if (isStaleRequest()) {
                return undefined;
            }

            if (!result.ok) {
                // 조용한 재조회 실패 때는 기존 목록을 유지하되, 변경은 막는다.
                if (!options?.silent) {
                    setAddresses([]);
                    setListReady(false);
                    setListRefreshFailed(false);
                }

                handleActionFailure(result);
                setLoading(false);
                return undefined;
            }

            setAddresses(result.data.addresses);
            setListReady(true);
            setListRefreshFailed(false);
            setLoading(false);

            return result.data.addresses;
        } catch (error) {
            if (isStaleRequest()) {
                return undefined;
            }

            const message =
                error instanceof Error ? error.message : LIST_LOAD_FAILED_MESSAGE;

            if (!options?.silent) {
                markListLoadFailed(message);
                return undefined;
            }

            setLoading(false);
            setNotice({ text: message, tone: "error" });
            return undefined;
        }
    }

    useEffect(() => {
        let cancelled = false;

        async function load() {
            if (!member) {
                setAddresses([]);
                setListReady(false);
                setListRefreshFailed(false);
                setLoading(false);
                setNotice({ text: "로그인이 필요합니다.", tone: "error" });
                router.replace(`/login?next=${encodeURIComponent(ADDRESSES_LOGIN_NEXT)}`);
                return;
            }

            const expectedMemberId = readMemberId(member);

            if (!expectedMemberId) {
                setAddresses([]);
                setListReady(false);
                setListRefreshFailed(false);
                setLoading(false);
                clearDisplayMember();
                setNotice({ text: SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE, tone: "error" });
                router.replace(`/login?next=${encodeURIComponent(ADDRESSES_LOGIN_NEXT)}`);
                return;
            }

            setLoading(true);
            setListReady(false);
            setListRefreshFailed(false);

            try {
                const result = await listShippingAddresses(expectedMemberId);

                if (cancelled) {
                    return;
                }

                if (!result.ok) {
                    setAddresses([]);
                    setListReady(false);
                    setLoading(false);

                    if (isAuthFailure(result)) {
                        clearDisplayMember();
                        setNotice({ text: result.message, tone: "error" });
                        router.replace(`/login?next=${encodeURIComponent(ADDRESSES_LOGIN_NEXT)}`);
                        return;
                    }

                    setNotice({ text: result.message, tone: "error" });
                    return;
                }

                setAddresses(result.data.addresses);
                setListReady(true);
                setListRefreshFailed(false);
                setLoading(false);
            } catch (error) {
                if (cancelled) {
                    return;
                }

                markListLoadFailed(
                    error instanceof Error ? error.message : LIST_LOAD_FAILED_MESSAGE,
                );
            }
        }

        void load();

        return () => {
            cancelled = true;
        };
    }, [member, memberScope, clearDisplayMember, router]);

    // 다른 탭·세션에서 회원이 바뀌면 이전 목록·요청을 폐기하고 작성 중 UI를 닫는다.
    useEffect(() => {
        if (previousMemberScopeRef.current === memberScope) {
            return;
        }

        previousMemberScopeRef.current = memberScope;
        listRequestIdRef.current += 1;
        formOwnerMemberIdRef.current = null;
        setAddresses([]);
        setFormState(null);
        setDeleteTarget(null);
        setDefaultRequiredAlert(false);
        setShouldRestoreDefaultAddress(false);
        setSubmitting(false);
        setListReady(false);
        setListRefreshFailed(false);
        setNotice(null);
    }, [memberScope]);

    const description = useMemo(
        () =>
            `이름, 전화번호, 주소, 상세주소, 우편번호, 기본 배송지는 모두 필수예요. ${addresses.length}/${SHIPPING_ADDRESS_LIMIT}개`,
        [addresses.length],
    );

    function openCreateForm() {
        if (!canMutate) {
            setNotice({
                text: listRefreshFailed
                    ? "목록을 다시 불러온 뒤에 추가할 수 있어요."
                    : "배송지 목록을 불러온 뒤에 추가할 수 있어요.",
                tone: "error",
            });
            return;
        }

        const memberId = readMemberId(member);

        if (!memberId) {
            redirectToLogin(SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE);
            return;
        }

        if (addresses.length >= SHIPPING_ADDRESS_LIMIT) {
            setNotice({
                text: SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
                tone: "error",
            });
            return;
        }

        setNotice(null);
        setShouldRestoreDefaultAddress(false);
        formOwnerMemberIdRef.current = memberId;
        setFormState({ mode: "create" });
    }

    function openEditForm(address: ShippingAddress) {
        if (!canMutate) {
            setNotice({
                text: listRefreshFailed
                    ? "목록을 다시 불러온 뒤에 수정할 수 있어요."
                    : "배송지 목록을 불러온 뒤에 수정할 수 있어요.",
                tone: "error",
            });
            return;
        }

        const memberId = readMemberId(member);

        if (!memberId) {
            redirectToLogin(SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE);
            return;
        }

        setNotice(null);
        setShouldRestoreDefaultAddress(false);
        formOwnerMemberIdRef.current = memberId;
        setFormState({ mode: "edit", address });
    }

    function closeForm() {
        if (submitting) {
            return;
        }

        clearFormOverlays();
    }

    function dismissDefaultRequiredAlert() {
        setDefaultRequiredAlert(false);
        setShouldRestoreDefaultAddress(true);
    }

    function assertFormOwner(): string | undefined {
        const ownerMemberId = formOwnerMemberIdRef.current?.trim();
        const currentMemberId = readMemberId(member);

        if (ownerMemberId && currentMemberId && ownerMemberId === currentMemberId) {
            return ownerMemberId;
        }

        clearFormOverlays();
        setDeleteTarget(null);
        setNotice({
            text: MEMBER_CHANGED_MESSAGE,
            tone: "error",
        });

        return undefined;
    }

    async function retryListLoad() {
        const wasRefreshFailure = listRefreshFailed;

        setNotice(null);
        const nextList = await reloadAddresses();

        if (!nextList) {
            return;
        }

        setNotice({
            text: wasRefreshFailure
                ? "배송지 목록을 다시 불러왔어요."
                : "배송지 목록을 불러왔어요.",
            tone: "success",
        });
    }

    async function submitForm(draft: ShippingAddressDraft) {
        if (submitting || !formState) {
            return;
        }

        const ownerMemberId = assertFormOwner();

        if (!ownerMemberId) {
            return;
        }

        if (!canMutate) {
            setNotice({
                text: listRefreshFailed
                    ? "목록을 다시 불러온 뒤에 저장할 수 있어요."
                    : "배송지 목록을 불러온 뒤에 저장할 수 있어요.",
                tone: "error",
            });
            return;
        }

        if (formState.mode === "edit") {
            // 기본 배송지 체크를 해제만 하면 서버가 거절하므로, 다른 주소를 기본으로 고르게 한다.
            if (formState.address.defaultAddress && !draft.defaultAddress) {
                setDefaultRequiredAlert(true);
                return;
            }

            setSubmitting(true);

            try {
                const latestOwnerMemberId = assertFormOwner();

                if (!latestOwnerMemberId) {
                    return;
                }

                const result = await updateShippingAddress(
                    formState.address.id,
                    draft,
                    latestOwnerMemberId,
                );

                if (!result.ok) {
                    handleActionFailure(result);
                    return;
                }

                const nextList = await reloadAddresses({ silent: true });

                if (memberIdRef.current !== latestOwnerMemberId) {
                    return;
                }

                if (!nextList) {
                    markListRefreshFailed("배송지는 수정했어요. 목록을 다시 불러오지 못했어요.");
                    clearFormOverlays();
                    return;
                }

                setPage(pageForAddressId(nextList, result.data.address.id));
                setNotice({ text: "배송지를 수정했어요.", tone: "success" });
                clearFormOverlays();
            } finally {
                setSubmitting(false);
            }

            return;
        }

        setSubmitting(true);

        try {
            const latestOwnerMemberId = assertFormOwner();

            if (!latestOwnerMemberId) {
                return;
            }

            // 등록 직전 목록을 다시 읽어 다른 탭에서 늘어난 개수를 반영한다.
            const latestList = await reloadAddresses({ silent: true });

            if (memberIdRef.current !== latestOwnerMemberId) {
                return;
            }

            if (!latestList) {
                markListRefreshFailed("목록을 다시 불러온 뒤에 등록할 수 있어요.");
                clearFormOverlays();
                return;
            }

            if (latestList.length >= SHIPPING_ADDRESS_LIMIT) {
                setNotice({
                    text: SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
                    tone: "error",
                });
                clearFormOverlays();
                return;
            }

            // 목록을 정상 조회한 뒤에만 첫 배송지를 기본으로 둔다.
            const payload: ShippingAddressDraft = {
                ...draft,
                defaultAddress: draft.defaultAddress || latestList.length === 0,
            };
            const result = await createShippingAddress(payload, latestOwnerMemberId);

            if (memberIdRef.current !== latestOwnerMemberId) {
                return;
            }

            if (!result.ok) {
                if (result.reason === "result_unknown") {
                    // 중복 등록을 막기 위해 폼을 닫고, 목록 재확인 전까지 변경을 막는다.
                    clearFormOverlays();
                    markListRefreshFailed(
                        result.message || SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE,
                    );
                    return;
                }

                if (result.reason === "limit_exceeded") {
                    clearFormOverlays();
                    setNotice({
                        text: result.message || SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
                        tone: "error",
                    });
                    return;
                }

                handleActionFailure(result);
                return;
            }

            // 중복 등록을 막기 위해 POST 성공 뒤에는 폼을 먼저 닫는다.
            clearFormOverlays();
            const nextList = await reloadAddresses({ silent: true });

            if (memberIdRef.current !== latestOwnerMemberId) {
                return;
            }

            if (!nextList) {
                markListRefreshFailed("배송지는 등록했어요. 목록을 다시 불러오지 못했어요.");
                return;
            }

            setPage(pageForAddressId(nextList, result.data.address.id));
            setNotice({ text: "배송지를 등록했어요.", tone: "success" });
        } finally {
            setSubmitting(false);
        }
    }

    async function confirmDelete() {
        if (!deleteTarget || submitting) {
            return;
        }

        if (!canMutate) {
            setDeleteTarget(null);
            setNotice({
                text: "목록을 다시 불러온 뒤에 삭제할 수 있어요.",
                tone: "error",
            });
            return;
        }

        const memberId = readMemberId(member);

        if (!memberId) {
            setDeleteTarget(null);
            redirectToLogin(SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE);
            return;
        }

        // 서버는 기본 배송지 삭제를 거절한다.
        if (deleteTarget.defaultAddress) {
            setNotice({
                text: "기본 배송지는 다른 주소를 기본으로 바꾼 뒤에만 삭제할 수 있어요.",
                tone: "error",
            });
            setDeleteTarget(null);
            return;
        }

        setSubmitting(true);

        try {
            const result = await deleteShippingAddress(deleteTarget.id, memberId);

            if (!result.ok) {
                handleActionFailure(result);
                setDeleteTarget(null);
                return;
            }

            const nextList = await reloadAddresses({ silent: true });

            if (memberIdRef.current !== memberId) {
                return;
            }

            if (!nextList) {
                markListRefreshFailed("배송지는 삭제했어요. 목록을 다시 불러오지 못했어요.");
                setDeleteTarget(null);
                return;
            }

            setNotice({
                text:
                    nextList.length === 0
                        ? "등록된 배송지가 없어요. 새 배송지를 추가해 주세요."
                        : "배송지를 삭제했어요.",
                tone: "success",
            });
            setDeleteTarget(null);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <>
            <ShippingAddressTemplate
                description={description}
                actions={
                    <Button
                        onClick={openCreateForm}
                        disabled={loading || submitting || !canMutate}
                    >
                        <Icon name="plus" className="h-4 w-4" />
                        배송지 추가
                    </Button>
                }
                notice={
                    notice || showListRetry ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            {notice ? (
                                <p
                                    className={
                                        notice.tone === "error"
                                            ? "text-sm text-[#8454E8]"
                                            : "text-sm text-[#2F7D4A]"
                                    }
                                >
                                    {notice.text}
                                </p>
                            ) : (
                                <span />
                            )}
                            {showListRetry ? (
                                <Button
                                    variant="secondary"
                                    disabled={loading || submitting}
                                    onClick={() => {
                                        void retryListLoad();
                                    }}
                                >
                                    목록 다시 불러오기
                                </Button>
                            ) : null}
                        </div>
                    ) : null
                }
                footer={
                    pageCount > 1 ? (
                        <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
                    ) : null
                }
            >
                {loading ? (
                    <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                        배송지를 불러오는 중이에요.
                    </p>
                ) : !listReady && addresses.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                        {listRefreshFailed
                            ? "목록을 다시 불러온 뒤에 배송지를 변경할 수 있어요."
                            : "배송지 목록을 불러오지 못했어요. 다시 불러와 주세요."}
                    </p>
                ) : addresses.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                        아직 등록된 배송지가 없어요. 배송지를 추가해 주세요.
                    </p>
                ) : (
                    pageItems.map((address) => (
                        <ShippingAddressCard
                            key={address.id}
                            address={address}
                            onEdit={openEditForm}
                            onDelete={(target) => {
                                if (!canMutate) {
                                    setNotice({
                                        text: "목록을 다시 불러온 뒤에 삭제할 수 있어요.",
                                        tone: "error",
                                    });
                                    return;
                                }

                                setNotice(null);
                                setDeleteTarget(target);
                            }}
                        />
                    ))
                )}
            </ShippingAddressTemplate>
            {formState ? (
                <ShippingAddressFormDialog
                    mode={formState.mode}
                    initialDraft={
                        formState.mode === "edit"
                            ? toShippingAddressDraft(formState.address)
                            : createEmptyShippingAddressDraft()
                    }
                    shouldRestoreDefaultAddress={shouldRestoreDefaultAddress}
                    onDefaultAddressRestored={() => setShouldRestoreDefaultAddress(false)}
                    blockEscape={defaultRequiredAlert}
                    submitting={submitting}
                    onClose={closeForm}
                    onSubmit={(draft) => {
                        void submitForm(draft);
                    }}
                />
            ) : null}
            {deleteTarget ? (
                <ConfirmDialog
                    message={`${deleteTarget.recipientName} 배송지를 삭제할까요?`}
                    cancelLabel="닫기"
                    confirmLabel="삭제"
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={() => {
                        void confirmDelete();
                    }}
                />
            ) : null}
            {defaultRequiredAlert ? (
                <ConfirmDialog
                    message="다른 배송지를 기본 배송지로 선택해주세요"
                    confirmLabel="확인"
                    onCancel={dismissDefaultRequiredAlert}
                    onConfirm={dismissDefaultRequiredAlert}
                />
            ) : null}
        </>
    );
}
