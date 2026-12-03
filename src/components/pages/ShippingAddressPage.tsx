"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Pagination } from "@/components/molecules/Pagination";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { ShippingAddressCard } from "@/components/organisms/ShippingAddressCard";
import { ShippingAddressFormDialog } from "@/components/organisms/ShippingAddressFormDialog";
import { ShippingAddressTemplate } from "@/components/templates/ShippingAddressTemplate";
import {
    getShippingAddressMemberScope,
    saveShippingAddressList,
    useShippingAddressList,
} from "@/features/address/api/GetShippingAddressList";
import {
    SHIPPING_ADDRESS_LIMIT,
    SHIPPING_ADDRESS_PAGE_SIZE,
    createEmptyShippingAddressDraft,
    sortShippingAddresses,
    toShippingAddressDraft,
    withSingleDefaultAddress,
    type ShippingAddress,
    type ShippingAddressDraft,
} from "@/features/address/model/ShippingAddress";
import { useMemberSession } from "@/features/auth/model/MemberSession";

type FormState =
    | { mode: "create" }
    | { mode: "edit"; address: ShippingAddress }
    | null;

type Notice = {
    text: string;
    tone: "success" | "error";
};

function readMemberScope(member: { memberId?: string; email: string } | null): string {
    if (!member) {
        return "guest";
    }

    if (member.memberId && member.memberId.trim() !== "") {
        return member.memberId.trim();
    }

    return member.email.trim() || "guest";
}

export function ShippingAddressPage() {
    const { member } = useMemberSession();
    const memberScope = readMemberScope(member);
    const addresses = useShippingAddressList();
    const [page, setPage] = useState(1);
    const [formState, setFormState] = useState<FormState>(null);
    const [deleteTarget, setDeleteTarget] = useState<ShippingAddress | null>(null);
    const [defaultRequiredAlert, setDefaultRequiredAlert] = useState(false);
    const [shouldRestoreDefaultAddress, setShouldRestoreDefaultAddress] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);
    const formOwnerScopeRef = useRef<string | null>(null);
    const previousMemberScopeRef = useRef(memberScope);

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

    // 다른 탭·세션에서 회원이 바뀌면 작성 중이던 폼과 확인창을 닫는다.
    useEffect(() => {
        if (previousMemberScopeRef.current === memberScope) {
            return;
        }

        previousMemberScopeRef.current = memberScope;
        formOwnerScopeRef.current = null;
        setFormState(null);
        setDeleteTarget(null);
        setDefaultRequiredAlert(false);
        setShouldRestoreDefaultAddress(false);
        setSubmitting(false);
        setNotice(null);
    }, [memberScope]);

    const description = useMemo(
        () =>
            `이름, 전화번호, 주소, 상세주소, 우편번호, 기본 배송지는 모두 필수예요. ${addresses.length}/${SHIPPING_ADDRESS_LIMIT}개`,
        [addresses.length],
    );

    function clearFormOverlays() {
        formOwnerScopeRef.current = null;
        setFormState(null);
        setDefaultRequiredAlert(false);
        setShouldRestoreDefaultAddress(false);
    }

    function openCreateForm() {
        if (addresses.length >= SHIPPING_ADDRESS_LIMIT) {
            setNotice({
                text: `배송지는 최대 ${SHIPPING_ADDRESS_LIMIT}개까지 등록할 수 있어요.`,
                tone: "error",
            });
            return;
        }

        setNotice(null);
        setShouldRestoreDefaultAddress(false);
        formOwnerScopeRef.current = memberScope;
        setFormState({ mode: "create" });
    }

    function openEditForm(address: ShippingAddress) {
        setNotice(null);
        setShouldRestoreDefaultAddress(false);
        formOwnerScopeRef.current = memberScope;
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

    function commitAddresses(next: ShippingAddress[]) {
        const sorted = sortShippingAddresses(next);

        saveShippingAddressList(sorted);

        return sorted;
    }

    function assertFormOwner(): boolean {
        const currentScope = getShippingAddressMemberScope();

        if (formOwnerScopeRef.current && formOwnerScopeRef.current === currentScope) {
            return true;
        }

        clearFormOverlays();
        setDeleteTarget(null);
        setNotice({
            text: "회원 정보가 바뀌어 배송지를 저장하지 못했어요. 다시 시도해 주세요.",
            tone: "error",
        });

        return false;
    }

    function submitForm(draft: ShippingAddressDraft) {
        if (submitting || !formState) {
            return;
        }

        if (!assertFormOwner()) {
            return;
        }

        if (formState.mode === "edit") {
            const editingId = formState.address.id;

            // 기본 배송지 체크를 해제만 하면 기본이 비므로, 다른 주소를 기본으로 고르게 한다.
            if (formState.address.defaultAddress && !draft.defaultAddress) {
                setDefaultRequiredAlert(true);
                return;
            }

            setSubmitting(true);

            try {
                if (!assertFormOwner()) {
                    return;
                }

                const next = addresses.map((address) =>
                    address.id === editingId
                        ? {
                              ...address,
                              ...draft,
                          }
                        : address,
                );
                const preferredId = draft.defaultAddress
                    ? editingId
                    : next.find((address) => address.defaultAddress && address.id !== editingId)
                          ?.id;

                commitAddresses(withSingleDefaultAddress(next, preferredId));
                setNotice({ text: "배송지를 수정했어요.", tone: "success" });
                clearFormOverlays();
            } finally {
                setSubmitting(false);
            }

            return;
        }

        if (addresses.length >= SHIPPING_ADDRESS_LIMIT) {
            setNotice({
                text: `배송지는 최대 ${SHIPPING_ADDRESS_LIMIT}개까지 등록할 수 있어요.`,
                tone: "error",
            });
            clearFormOverlays();
            return;
        }

        setSubmitting(true);

        try {
            if (!assertFormOwner()) {
                return;
            }

            const created: ShippingAddress = {
                id: crypto.randomUUID(),
                ...draft,
                defaultAddress: draft.defaultAddress || addresses.length === 0,
            };
            const next = [...addresses, created];
            const preferredId = created.defaultAddress
                ? created.id
                : next.find((address) => address.defaultAddress)?.id;
            const sorted = commitAddresses(withSingleDefaultAddress(next, preferredId));

            setPage(Math.ceil(sorted.length / SHIPPING_ADDRESS_PAGE_SIZE));
            setNotice({ text: "배송지를 등록했어요.", tone: "success" });
            clearFormOverlays();
        } finally {
            setSubmitting(false);
        }
    }

    function confirmDelete() {
        if (!deleteTarget || submitting) {
            return;
        }

        if (getShippingAddressMemberScope() !== memberScope) {
            setDeleteTarget(null);
            setNotice({
                text: "회원 정보가 바뀌어 배송지를 삭제하지 못했어요. 다시 시도해 주세요.",
                tone: "error",
            });
            return;
        }

        if (deleteTarget.defaultAddress && addresses.length > 1) {
            setNotice({
                text: "기본 배송지는 다른 주소를 기본으로 바꾼 뒤에만 삭제할 수 있어요.",
                tone: "error",
            });
            setDeleteTarget(null);
            return;
        }

        setSubmitting(true);

        try {
            const next = addresses.filter((address) => address.id !== deleteTarget.id);

            commitAddresses(withSingleDefaultAddress(next));
            setNotice({
                text:
                    next.length === 0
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
                    <Button onClick={openCreateForm}>
                        <Icon name="plus" className="h-4 w-4" />
                        배송지 추가
                    </Button>
                }
                notice={
                    notice ? (
                        <p
                            className={
                                notice.tone === "error"
                                    ? "text-sm text-[#BA5847]"
                                    : "text-sm text-[#2F7D4A]"
                            }
                        >
                            {notice.text}
                        </p>
                    ) : null
                }
                footer={
                    pageCount > 1 ? (
                        <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
                    ) : null
                }
            >
                {addresses.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#E7DFD6] bg-white px-5 py-10 text-center text-sm text-[#8A8178]">
                        아직 등록된 배송지가 없어요. 배송지를 추가해 주세요.
                    </p>
                ) : (
                    pageItems.map((address) => (
                        <ShippingAddressCard
                            key={address.id}
                            address={address}
                            onEdit={openEditForm}
                            onDelete={(target) => {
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
                    onSubmit={submitForm}
                />
            ) : null}
            {deleteTarget ? (
                <ConfirmDialog
                    message={`${deleteTarget.recipientName} 배송지를 삭제할까요?`}
                    cancelLabel="닫기"
                    confirmLabel="삭제"
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={confirmDelete}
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
