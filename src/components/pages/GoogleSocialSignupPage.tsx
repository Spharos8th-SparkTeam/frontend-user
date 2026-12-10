"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { withSearchParams } from "@/features/auth/model/MemberPath";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import type { SignupTerm } from "@/features/auth/api/SignUpApi";
import {
    confirmGoogleSocialSignupCode,
    finishGoogleSocialSignup,
    getGoogleSocialSignupState,
    sendGoogleSocialSignupCode,
} from "@/features/auth/api/GoogleSocialSignupActions";

type GoogleSocialSignupPageProps = {
    terms: SignupTerm[];
    termsMessage?: string;
};

const CODE_HINT = "인증번호는 6자리입니다.";
const CODE_TTL_MS = 10 * 60 * 1000;

function formatRemain(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");

    return `남은 시간 ${minutes}:${seconds}`;
}

export function GoogleSocialSignupPage({ terms, termsMessage }: GoogleSocialSignupPageProps) {
    const router = useRouter();
    const { loginWithProfile } = useMemberSession();
    const pending = useRef(false);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState<string>();
    const [email, setEmail] = useState("");
    const [emailReadOnly, setEmailReadOnly] = useState(false);
    const [emailVerificationRequired, setEmailVerificationRequired] = useState(false);
    const [hasSavedAgreements, setHasSavedAgreements] = useState(false);
    const [agreed, setAgreed] = useState<Record<string, boolean>>({});
    const [code, setCode] = useState("");
    const [verificationToken, setVerificationToken] = useState("");
    const [sentAt, setSentAt] = useState<number>();
    const [clockMs, setClockMs] = useState(0);
    const [codeHint, setCodeHint] = useState(CODE_HINT);

    useEffect(() => {
        void (async () => {
            const state = await getGoogleSocialSignupState();

            if (!state.ok) {
                setNotice(state.message);
                setLoading(false);
                router.replace(
                    withSearchParams("/signup", {
                        socialError: state.message,
                    }),
                );
                return;
            }

            setEmail(state.email ?? "");
            // emailInputRequired가 아니면 화면에서 이메일을 바꿀 수 없다.
            setEmailReadOnly(!state.emailInputRequired);
            setEmailVerificationRequired(state.emailVerificationRequired);
            setHasSavedAgreements(state.hasAgreements);
            setLoading(false);
        })();
    }, [router]);

    useEffect(() => {
        if (sentAt === undefined) {
            return;
        }

        const timer = window.setInterval(() => {
            setClockMs(Date.now());
        }, 1000);

        return () => window.clearInterval(timer);
    }, [sentAt]);

    const remainMs =
        sentAt === undefined ? 0 : Math.max(0, sentAt + CODE_TTL_MS - (clockMs || sentAt));

    const requiredTerms = useMemo(
        () => terms.filter((term) => term.required),
        [terms],
    );

    async function sendCode() {
        if (pending.current) {
            return;
        }

        pending.current = true;
        setNotice(undefined);

        try {
            const result = await sendGoogleSocialSignupCode(emailReadOnly ? "" : email);

            if (!result.ok) {
                setNotice(result.message);
                return;
            }

            setSentAt(Date.now());
            setClockMs(Date.now());
            setVerificationToken("");
            setCode("");
            setCodeHint(CODE_HINT);
            setNotice("인증번호를 보냈어요. 메일을 확인해 주세요.");
        } finally {
            pending.current = false;
        }
    }

    async function confirmCode() {
        if (pending.current) {
            return;
        }

        pending.current = true;
        setNotice(undefined);

        try {
            const result = await confirmGoogleSocialSignupCode({
                email: emailReadOnly ? "" : email,
                verificationCode: code.trim(),
            });

            if (!result.ok) {
                setCodeHint(result.message);
                setNotice(result.message);
                return;
            }

            setVerificationToken(result.verificationToken ?? "");
            setCodeHint("이메일 인증이 완료됐어요.");
            setNotice("이메일 인증이 완료됐어요. 약관에 동의하고 가입을 마쳐 주세요.");
        } finally {
            pending.current = false;
        }
    }

    async function submit() {
        if (termsMessage || terms.length === 0) {
            setNotice(termsMessage || "약관을 불러오지 못했어요.");
            return;
        }

        if (!hasSavedAgreements && requiredTerms.some((term) => agreed[term.termsId] !== true)) {
            setNotice("필수 약관에 동의해 주세요.");
            return;
        }

        if (emailVerificationRequired && verificationToken.trim() === "") {
            setNotice("이메일 인증을 완료해 주세요.");
            return;
        }

        if (pending.current) {
            return;
        }

        pending.current = true;
        setNotice(undefined);

        try {
            // emailReadOnly면 Google 이메일을 서버가 쿠키에서 고른다. 화면 값을 보내지 않는다.
            const result = await finishGoogleSocialSignup({
                email: emailReadOnly ? undefined : email,
                verificationToken: emailVerificationRequired ? verificationToken : undefined,
                agreements: hasSavedAgreements
                    ? []
                    : terms.map((term) => ({
                          termsId: term.termsId,
                          agreed: agreed[term.termsId] === true,
                      })),
            });

            if (result.ok) {
                loginWithProfile({
                    email: result.member.email,
                    name: result.member.name,
                    memberId: result.member.memberId,
                });
                router.replace(result.next);
                return;
            }

            if (result.signupCompleted) {
                router.replace(
                    withSearchParams("/login", {
                        googleSignupDone: "1",
                        socialError: result.message,
                    }),
                );
                return;
            }

            setNotice(result.message);
        } finally {
            pending.current = false;
        }
    }

    if (loading) {
        return (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3 pt-16 text-center">
                <p className="text-lg font-semibold text-[#2F2A44]">Google 회원가입</p>
                <p className="text-sm text-[#6B678A]">가입 정보를 확인하는 중이에요.</p>
            </div>
        );
    }

    return (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pt-10">
            <div className="flex flex-col gap-2">
                <p className="text-2xl font-semibold text-[#2F2A44]">Google 회원가입</p>
                <p className="text-sm text-[#6B678A]">
                    Google 계정 연결을 마치려면 약관 동의
                    {emailVerificationRequired ? "와 이메일 인증" : ""}이 필요해요.
                </p>
            </div>

            {(emailVerificationRequired || emailReadOnly || email !== "") && (
                <FormField id="google-social-email" label="이메일">
                    <Input
                        id="google-social-email"
                        type="email"
                        variant="field"
                        value={email}
                        readOnly={emailReadOnly}
                        onChange={(value) => {
                            setEmail(value);
                            setVerificationToken("");
                            setNotice(undefined);
                        }}
                        placeholder="name@example.com"
                    />
                </FormField>
            )}

            {emailVerificationRequired ? (
                <div className="flex flex-col gap-3">
                    <div className="flex gap-2">
                        <Button type="button" variant="secondary" onClick={() => void sendCode()}>
                            인증번호 받기
                        </Button>
                        {sentAt !== undefined ? (
                            <p className="self-center text-xs text-[#6B678A]">
                                {formatRemain(remainMs)}
                            </p>
                        ) : null}
                    </div>
                    <FormField id="google-social-code" label="인증번호" hint={codeHint}>
                        <div className="flex gap-2">
                            <Input
                                id="google-social-code"
                                variant="field"
                                value={code}
                                onChange={(value) => {
                                    setCode(value);
                                    setCodeHint(CODE_HINT);
                                }}
                                placeholder="6자리"
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => void confirmCode()}
                            >
                                확인
                            </Button>
                        </div>
                    </FormField>
                </div>
            ) : null}

            {!hasSavedAgreements ? (
                <div className="flex flex-col gap-3">
                    <p className="text-sm font-medium text-[#2F2A44]">약관 동의</p>
                    {termsMessage ? (
                        <p className="text-sm text-[#D14343]">{termsMessage}</p>
                    ) : (
                        terms.map((term) => (
                            <label
                                key={term.termsId}
                                className="flex items-start gap-2 text-sm text-[#2F2A44]"
                            >
                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    checked={agreed[term.termsId] === true}
                                    onChange={(event) =>
                                        setAgreed((current) => ({
                                            ...current,
                                            [term.termsId]: event.target.checked,
                                        }))
                                    }
                                />
                                <span>
                                    {term.required ? "[필수] " : "[선택] "}
                                    {term.title}
                                </span>
                            </label>
                        ))
                    )}
                </div>
            ) : (
                <p className="text-sm text-[#6B678A]">회원가입 화면에서 동의한 약관을 이어서 사용해요.</p>
            )}

            {notice ? <p className="text-sm text-[#D14343]">{notice}</p> : null}

            <Button type="button" onClick={() => void submit()}>
                Google 회원가입 완료
            </Button>
        </div>
    );
}
