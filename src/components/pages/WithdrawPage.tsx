"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { WithdrawForm } from "@/components/organisms/WithdrawForm";
import { WithdrawTemplate } from "@/components/templates/WithdrawTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    confirmMemberEmailCode,
    sendMemberEmailCode,
} from "@/features/mypage/api/MemberEmailVerification";
import { withdrawMember } from "@/features/mypage/api/WithdrawMemberApi";
import {
    MEMBER_ACCOUNT_ACTIONS_MOCK_NOTICE,
    MEMBER_ACCOUNT_ACTIONS_READY,
    type MemberAccountActionFailureReason,
} from "@/features/mypage/model/MemberAccountActions";
import {
    CODE_HINT,
    CODE_TTL_MS,
    formatCodeRemain,
    validateVerificationCode,
} from "@/features/mypage/model/PasswordForm";

const WITHDRAW_LOGIN_NEXT = "/mypage/withdraw";

export function WithdrawPage() {
    const router = useRouter();
    const { member, clearDisplayMember } = useMemberSession();
    const [code, setCode] = useState("");
    const [codeHint, setCodeHint] = useState(CODE_HINT);
    const [sentAt, setSentAt] = useState<number>();
    const [codeExpiresAtMs, setCodeExpiresAtMs] = useState<number>();
    const [proofExpiresAtMs, setProofExpiresAtMs] = useState<number>();
    const [clockMs, setClockMs] = useState(0);
    const [verificationToken, setVerificationToken] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    function resetEmailVerification(message = CODE_HINT) {
        setCode("");
        setCodeHint(message);
        setSentAt(undefined);
        setCodeExpiresAtMs(undefined);
        setProofExpiresAtMs(undefined);
        setVerificationToken("");
    }

    useEffect(() => {
        // 발송 대기·인증 완료(증표 유효) 동안 시계를 돌려 만료 시점을 반영한다.
        const watchingProof = verificationToken !== "" && proofExpiresAtMs !== undefined;

        if (sentAt === undefined && !watchingProof) {
            return;
        }

        const timer = window.setInterval(() => {
            setClockMs(Date.now());
        }, 1000);

        return () => window.clearInterval(timer);
    }, [proofExpiresAtMs, sentAt, verificationToken]);

    useEffect(() => {
        if (verificationToken === "" || proofExpiresAtMs === undefined) {
            return;
        }

        const now = clockMs || Date.now();

        if (now < proofExpiresAtMs) {
            return;
        }

        // 제출 전이라도 만료되면 ‘인증 완료’를 걷고 재발송을 안내한다.
        resetEmailVerification("이메일 인증이 만료되었습니다. 다시 발송해 주세요.");
    }, [clockMs, proofExpiresAtMs, verificationToken]);

    const codeDeadlineMs =
        sentAt === undefined
            ? undefined
            : (codeExpiresAtMs ?? sentAt + CODE_TTL_MS);
    const remainMs =
        codeDeadlineMs === undefined
            ? 0
            : Math.max(0, codeDeadlineMs - (clockMs || Date.now()));
    const codeVerified = verificationToken !== "";

    function redirectToLogin(message = "로그인이 필요합니다.") {
        clearDisplayMember();
        setError(message);
        router.replace(`/login?next=${encodeURIComponent(WITHDRAW_LOGIN_NEXT)}`);
    }

    function handleAuthFailure(
        reason: MemberAccountActionFailureReason | undefined,
        message: string,
    ) {
        if (reason === "expired" || reason === "member_mismatch") {
            redirectToLogin(
                reason === "expired" ? AUTH_SESSION_EXPIRED_MESSAGE : message,
            );
            return true;
        }

        return false;
    }

    async function sendCode() {
        if (!MEMBER_ACCOUNT_ACTIONS_READY) {
            return;
        }

        if (!member?.memberId) {
            redirectToLogin();
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setError("");
        setVerificationToken("");
        setProofExpiresAtMs(undefined);

        try {
            const result = await sendMemberEmailCode({
                expectedMemberId: member.memberId,
                purpose: "WITHDRAWAL",
            });

            if (!result.ok) {
                if (handleAuthFailure(result.reason, result.message)) {
                    return;
                }

                setSentAt(undefined);
                setCodeExpiresAtMs(undefined);
                setCodeHint(result.message);
                return;
            }

            const sentMs = Date.now();
            setSentAt(sentMs);
            setClockMs(sentMs);
            setCodeExpiresAtMs(result.expiresAtMs);
            setCode("");
            setCodeHint("인증번호를 확인해 주세요. 10분 안에 입력해야 해요.");
        } finally {
            setPending(false);
        }
    }

    async function confirmCode() {
        if (!MEMBER_ACCOUNT_ACTIONS_READY) {
            return;
        }

        if (!member?.memberId) {
            redirectToLogin();
            return;
        }

        if (sentAt === undefined) {
            setVerificationToken("");
            setCodeHint("인증번호를 먼저 발송해 주세요.");
            return;
        }

        if (remainMs === 0) {
            setVerificationToken("");
            setSentAt(undefined);
            setCodeExpiresAtMs(undefined);
            setCodeHint("인증번호가 만료되었습니다. 다시 발송해 주세요.");
            return;
        }

        const codeError = validateVerificationCode(code);

        if (codeError) {
            setVerificationToken("");
            setCodeHint(codeError);
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setError("");

        try {
            const result = await confirmMemberEmailCode({
                expectedMemberId: member.memberId,
                purpose: "WITHDRAWAL",
                verificationCode: code,
            });

            if (!result.ok || !result.verificationToken) {
                if (result.ok === false && handleAuthFailure(result.reason, result.message)) {
                    return;
                }

                setVerificationToken("");
                setCodeHint(
                    result.ok ? "이메일 인증 응답에 증표가 없습니다." : result.message,
                );
                return;
            }

            setVerificationToken(result.verificationToken);
            setProofExpiresAtMs(result.expiresAtMs);
            // 발송 타이머는 종료하고, 이후 만료는 서버 증표 expiresAt만 본다.
            setSentAt(undefined);
            setCodeExpiresAtMs(undefined);
            setCodeHint("인증 완료");
        } finally {
            setPending(false);
        }
    }

    function requestWithdraw() {
        if (!MEMBER_ACCOUNT_ACTIONS_READY) {
            return;
        }

        if (!member?.memberId) {
            redirectToLogin();
            return;
        }

        if (!codeVerified) {
            setError("이메일 인증을 완료해 주세요.");
            return;
        }

        if (proofExpiresAtMs !== undefined && Date.now() > proofExpiresAtMs) {
            resetEmailVerification("이메일 인증이 만료되었습니다. 다시 인증해 주세요.");
            setError("이메일 인증이 만료되었습니다. 다시 인증해 주세요.");
            return;
        }

        if (password === "") {
            setError("현재 비밀번호를 입력해 주세요.");
            return;
        }

        setError("");
        setConfirmOpen(true);
    }

    async function confirmWithdraw() {
        if (!MEMBER_ACCOUNT_ACTIONS_READY) {
            setConfirmOpen(false);
            return;
        }

        if (!member?.memberId) {
            setConfirmOpen(false);
            redirectToLogin();
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setError("");
        setConfirmOpen(false);

        try {
            const result = await withdrawMember({
                expectedMemberId: member.memberId,
                password,
                verificationToken,
            });

            if (!result.ok) {
                if (handleAuthFailure(result.reason, result.message)) {
                    return;
                }

                if (result.reason === "requires_reauth") {
                    resetEmailVerification("이메일 인증이 만료되었습니다. 다시 인증해 주세요.");
                }

                setError(result.message);
                return;
            }

            clearDisplayMember();
            router.replace("/");
        } finally {
            setPending(false);
        }
    }

    if (!member) {
        return null;
    }

    return (
        <>
            <WithdrawTemplate description="이메일 인증과 현재 비밀번호로 계정을 삭제해요. 탈퇴 뒤에는 되돌릴 수 없어요.">
                <WithdrawForm
                    email={member.email}
                    code={code}
                    codeHint={codeHint}
                    codeRemainLabel={sentAt === undefined ? undefined : formatCodeRemain(remainMs)}
                    codeVerified={codeVerified}
                    password={password}
                    error={error}
                    pending={pending}
                    actionsEnabled={MEMBER_ACCOUNT_ACTIONS_READY}
                    mockNotice={
                        MEMBER_ACCOUNT_ACTIONS_READY
                            ? undefined
                            : MEMBER_ACCOUNT_ACTIONS_MOCK_NOTICE
                    }
                    onSendCode={() => {
                        void sendCode();
                    }}
                    onCodeChange={(value) => {
                        setCode(value);
                        setVerificationToken("");
                        setCodeHint(CODE_HINT);
                        setError("");
                    }}
                    onConfirmCode={() => {
                        void confirmCode();
                    }}
                    onPasswordChange={(value) => {
                        setPassword(value);
                        setError("");
                    }}
                    onSubmit={requestWithdraw}
                />
            </WithdrawTemplate>
            {confirmOpen ? (
                <ConfirmDialog
                    message="정말 탈퇴할까요? 거래 기록이 있으면 이메일·계좌·주소는 5년 보관되고, 그 외 정보는 삭제돼요."
                    cancelLabel="닫기"
                    confirmLabel="탈퇴"
                    onCancel={() => setConfirmOpen(false)}
                    onConfirm={() => {
                        void confirmWithdraw();
                    }}
                />
            ) : null}
        </>
    );
}
