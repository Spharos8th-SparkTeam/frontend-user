import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { InlineLink } from "@/components/molecules/InlineLink";
import { AgreementField } from "@/components/molecules/AgreementField";
import { CodeDigitInput } from "@/components/molecules/CodeDigitInput";
import {
    SocialAuthGroup,
    type SocialAuthOption,
    type SocialProvider,
} from "@/components/molecules/SocialAuthGroup";
import { SignUpStepper } from "@/components/organisms/SignUpStepper";
import { Checkbox } from "@/components/atoms/Checkbox";

export type SignUpAgreement = {
    id: string;
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    viewLabel?: string;
    onView?: () => void;
    content?: string;
    contentMessage?: string;
    contentUrl?: string;
};

export type SignUpStep = 1 | 2 | 3 | 4 | "done";

export type SignUpFormProps = {
    step: SignUpStep;
    emailLabel: string;
    email: string;
    emailPlaceholder?: string;
    emailHint?: string;
    sendCodeLabel: string;
    onEmailChange: (value: string) => void;
    onSendCode: () => void;
    codeLabel: string;
    code: string;
    codeHint?: string;
    codeRemainLabel?: string;
    confirmCodeLabel: string;
    onCodeChange: (value: string) => void;
    onConfirmCode: () => void;
    onResendCode: () => void;
    resendLabel: string;
    editEmailLabel: string;
    onEditEmail: () => void;
    passwordLabel: string;
    password: string;
    passwordPlaceholder?: string;
    passwordHint?: string;
    passwordVisible: boolean;
    onPasswordVisibleChange: (visible: boolean) => void;
    onPasswordChange: (value: string) => void;
    passwordConfirmLabel: string;
    passwordConfirm: string;
    passwordConfirmPlaceholder?: string;
    passwordConfirmHint?: string;
    passwordConfirmVisible: boolean;
    onPasswordConfirmVisibleChange: (visible: boolean) => void;
    onPasswordConfirmChange: (value: string) => void;
    onPasswordNext: () => void;
    passwordNextLabel: string;
    agreements: SignUpAgreement[];
    allAgreed: boolean;
    onAllAgreeChange: (checked: boolean) => void;
    allAgreeLabel: string;
    notice?: string;
    submitLabel: string;
    onSubmit: () => void;
    backLabel: string;
    onBack: () => void;
    accountLabel: string;
    loginHref: string;
    loginLabel: string;
    socialTitle: string;
    socialOptions: SocialAuthOption[];
    onSelectSocial: (id: SocialProvider) => void;
    doneTitle: string;
    doneDescription: string;
    doneEmailLabel: string;
    doneActionLabel: string;
    doneCaption: string;
    onDone: () => void;
};

export function SignUpForm({
    step,
    emailLabel,
    email,
    emailPlaceholder,
    emailHint,
    sendCodeLabel,
    onEmailChange,
    onSendCode,
    codeLabel,
    code,
    codeHint,
    codeRemainLabel,
    confirmCodeLabel,
    onCodeChange,
    onConfirmCode,
    onResendCode,
    resendLabel,
    editEmailLabel,
    onEditEmail,
    passwordLabel,
    password,
    passwordPlaceholder,
    passwordHint,
    passwordVisible,
    onPasswordVisibleChange,
    onPasswordChange,
    passwordConfirmLabel,
    passwordConfirm,
    passwordConfirmPlaceholder,
    passwordConfirmHint,
    passwordConfirmVisible,
    onPasswordConfirmVisibleChange,
    onPasswordConfirmChange,
    onPasswordNext,
    passwordNextLabel,
    agreements,
    allAgreed,
    onAllAgreeChange,
    allAgreeLabel,
    notice,
    submitLabel,
    onSubmit,
    backLabel,
    onBack,
    accountLabel,
    loginHref,
    loginLabel,
    socialTitle,
    socialOptions,
    onSelectSocial,
    doneTitle,
    doneDescription,
    doneEmailLabel,
    doneActionLabel,
    doneCaption,
    onDone,
}: SignUpFormProps) {
    if (step === "done") {
        return (
            <div className="flex flex-col items-start">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#BA5847] text-white">
                    <span className="text-2xl" aria-hidden="true">
                        ✓
                    </span>
                </span>
                <p className="mt-6 text-xs font-semibold tracking-[0.16em] text-[#BA5847] uppercase">
                    Welcome to the club
                </p>
                <h1 className="mt-3 text-3xl font-bold text-[#1C1917]">{doneTitle}</h1>
                <p className="mt-3 text-sm leading-6 text-[#6F675F]">{doneDescription}</p>
                <div className="mt-8 w-full rounded-2xl border border-[#E7DFD6] bg-[#FFFDF9] px-5 py-4">
                    <p className="text-xs text-[#8A7F74]">{doneEmailLabel}</p>
                    <p className="mt-1 text-sm font-semibold text-[#1C1917]">{email}</p>
                </div>
                <Button
                    variant="accent"
                    className="mt-8 !w-full !rounded-2xl py-3"
                    onClick={onDone}
                >
                    {doneActionLabel}
                </Button>
                <p className="mt-4 text-sm text-[#8A7F74]">{doneCaption}</p>
            </div>
        );
    }

    const stepMeta = {
        1: {
            title: "이메일로 시작해 볼까요?",
            description: "로그인과 인증에 사용할 이메일을 입력해 주세요.",
        },
        2: {
            title: "인증번호를 확인해 주세요",
            description: "아래 이메일로 보낸 6자리 번호를 입력해 주세요.",
        },
        3: {
            title: "비밀번호를 설정해 주세요",
            description: "안전한 거래를 위해 나만의 비밀번호를 만들어 주세요.",
        },
        4: {
            title: "마지막으로, 약관에 동의해 주세요",
            description: "필수 약관에 동의하면 회원가입이 완료돼요.",
        },
    } as const;

    return (
        <form
            className="flex flex-col"
            onSubmit={(event) => {
                event.preventDefault();

                if (step === 1) {
                    onSendCode();
                    return;
                }

                if (step === 2) {
                    onConfirmCode();
                    return;
                }

                if (step === 3) {
                    onPasswordNext();
                    return;
                }

                onSubmit();
            }}
        >
            <SignUpStepper currentStep={step} />
            <p className="mt-8 text-xs font-semibold tracking-[0.14em] text-[#BA5847]">
                STEP {String(step).padStart(2, "0")} / 04
            </p>
            <h1 className="mt-3 text-3xl font-bold text-[#1C1917]">{stepMeta[step].title}</h1>
            <p className="mt-3 text-sm leading-6 text-[#6F675F]">{stepMeta[step].description}</p>

            <div className="mt-8 space-y-6">
                {step === 1 ? (
                    <>
                        <FormField id="sign-up-email" label={emailLabel} hint={emailHint} required>
                            <Input
                                id="sign-up-email"
                                variant="field"
                                type="email"
                                value={email}
                                placeholder={emailPlaceholder}
                                required
                                onChange={onEmailChange}
                            />
                        </FormField>
                        <p className="-mt-3 text-xs text-[#8A7F74]">
                            자주 사용하는 이메일 주소를 입력해 주세요.
                        </p>
                        <Button
                            variant="accent"
                            type="submit"
                            className="!w-full !rounded-2xl py-3"
                        >
                            {sendCodeLabel}
                        </Button>
                        <div className="rounded-2xl border border-[#E7DFD6] bg-[#FFFDF9] px-4 py-3 text-sm leading-6 text-[#6F675F]">
                            <p className="font-medium text-[#1C1917]">이메일 인증 안내</p>
                            <p className="mt-1">입력한 이메일로 6자리 인증번호를 보내 드려요.</p>
                        </div>
                        <p className="text-center text-sm text-[#6F675F]">
                            {accountLabel} <InlineLink href={loginHref}>{loginLabel}</InlineLink>
                        </p>
                        <div className="border-t border-[#E7DFD6] pt-6">
                            <SocialAuthGroup
                                title={socialTitle}
                                options={socialOptions}
                                onSelect={onSelectSocial}
                            />
                        </div>
                    </>
                ) : null}

                {step === 2 ? (
                    <>
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7DFD6] bg-[#FFFDF9] px-4 py-3">
                            <p className="truncate text-sm font-semibold text-[#1C1917]">{email}</p>
                            <button
                                type="button"
                                onClick={onEditEmail}
                                className="shrink-0 text-sm font-medium text-[#BA5847] hover:text-[#D47B68]"
                            >
                                {editEmailLabel}
                            </button>
                        </div>
                        <div>
                            <div className="mb-2 flex items-center justify-between gap-3">
                                <label
                                    htmlFor="sign-up-code"
                                    className="text-sm font-medium text-[#1C1917]"
                                >
                                    {codeLabel}
                                </label>
                                {codeRemainLabel ? (
                                    <span className="text-xs font-medium text-[#BA5847]">
                                        {codeRemainLabel}
                                    </span>
                                ) : null}
                            </div>
                            <CodeDigitInput
                                id="sign-up-code"
                                value={code}
                                onChange={onCodeChange}
                            />
                            {codeHint ? (
                                <p className="mt-2 text-xs text-[#6F675F]">{codeHint}</p>
                            ) : null}
                        </div>
                        <Button
                            variant="accent"
                            type="submit"
                            className="!w-full !rounded-2xl py-3"
                        >
                            {confirmCodeLabel}
                        </Button>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-[#6F675F]">
                            <span>인증번호를 받지 못하셨나요?</span>
                            <button
                                type="button"
                                onClick={onResendCode}
                                className="font-medium text-[#BA5847] hover:text-[#D47B68]"
                            >
                                {resendLabel}
                            </button>
                        </div>
                        <p className="text-xs text-[#8A7F74]">
                            스팸함을 확인해 주세요. 인증번호는 10분 동안 유효해요.
                        </p>
                        <button
                            type="button"
                            onClick={onBack}
                            className="text-sm font-medium text-[#6F675F] hover:text-[#BA5847]"
                        >
                            {backLabel}
                        </button>
                    </>
                ) : null}

                {step === 3 ? (
                    <>
                        <div className="flex items-center gap-2 rounded-2xl border border-[#E7DFD6] bg-[#FFFDF9] px-4 py-3 text-sm text-[#1C1917]">
                            <span className="text-[#BA5847]" aria-hidden="true">
                                ✓
                            </span>
                            <span className="font-semibold">{email}</span>
                        </div>
                        <FormField
                            id="sign-up-password"
                            label={passwordLabel}
                            hint={passwordHint}
                            required
                        >
                            <div className="relative">
                                <Input
                                    id="sign-up-password"
                                    variant="field"
                                    type={passwordVisible ? "text" : "password"}
                                    value={password}
                                    placeholder={passwordPlaceholder}
                                    required
                                    onChange={onPasswordChange}
                                    className="pr-16"
                                />
                                <button
                                    type="button"
                                    className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6F675F]"
                                    onClick={() => onPasswordVisibleChange(!passwordVisible)}
                                >
                                    {passwordVisible ? "숨김" : "표시"}
                                </button>
                            </div>
                        </FormField>
                        <FormField
                            id="sign-up-password-confirm"
                            label={passwordConfirmLabel}
                            hint={passwordConfirmHint}
                            required
                        >
                            <div className="relative">
                                <Input
                                    id="sign-up-password-confirm"
                                    variant="field"
                                    type={passwordConfirmVisible ? "text" : "password"}
                                    value={passwordConfirm}
                                    placeholder={passwordConfirmPlaceholder}
                                    required
                                    onChange={onPasswordConfirmChange}
                                    className="pr-16"
                                />
                                <button
                                    type="button"
                                    className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6F675F]"
                                    onClick={() =>
                                        onPasswordConfirmVisibleChange(!passwordConfirmVisible)
                                    }
                                >
                                    {passwordConfirmVisible ? "숨김" : "표시"}
                                </button>
                            </div>
                        </FormField>
                        <Button
                            variant="accent"
                            type="submit"
                            className="!w-full !rounded-2xl py-3"
                        >
                            {passwordNextLabel}
                        </Button>
                        <button
                            type="button"
                            onClick={onBack}
                            className="text-sm font-medium text-[#6F675F] hover:text-[#BA5847]"
                        >
                            {backLabel}
                        </button>
                    </>
                ) : null}

                {step === 4 ? (
                    <>
                        <div className="rounded-2xl border border-[#E7DFD6] bg-[#FFFDF9] px-4 py-3">
                            <Checkbox
                                id="sign-up-all-agree"
                                checked={allAgreed}
                                onChange={onAllAgreeChange}
                            >
                                {allAgreeLabel}
                            </Checkbox>
                        </div>
                        <div className="space-y-3">
                            {agreements.map((agreement) => (
                                <div key={agreement.id} className="space-y-2">
                                    <AgreementField
                                        id={`sign-up-${agreement.id}`}
                                        label={agreement.label}
                                        checked={agreement.checked}
                                        viewLabel={agreement.viewLabel}
                                        onChange={agreement.onChange}
                                        onView={agreement.onView}
                                    />
                                    {agreement.content ? (
                                        <div className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-[#E7DFD6] bg-[#FFF9F4] px-4 py-3 text-sm leading-6 text-[#6F675F]">
                                            {agreement.content}
                                        </div>
                                    ) : agreement.contentMessage ? (
                                        <p className="text-xs leading-5 text-[#BA5847]">
                                            {agreement.contentMessage}
                                            {agreement.contentUrl
                                                ? ` ${agreement.contentUrl}`
                                                : ""}
                                        </p>
                                    ) : null}
                                </div>
                            ))}
                        </div>
                        {notice ? <p className="text-sm text-[#BA5847]">{notice}</p> : null}
                        <Button
                            variant="accent"
                            type="submit"
                            className="!w-full !rounded-2xl py-3"
                        >
                            {submitLabel}
                        </Button>
                        <button
                            type="button"
                            onClick={onBack}
                            className="text-sm font-medium text-[#6F675F] hover:text-[#BA5847]"
                        >
                            {backLabel}
                        </button>
                    </>
                ) : null}
            </div>
        </form>
    );
}
