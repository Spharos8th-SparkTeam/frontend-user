import { Icon } from "@/components/atoms/Icon";

export const SIGNUP_STEP_LIST = [
    { id: 1, label: "이메일 인증" },
    { id: 2, label: "인증번호 확인" },
    { id: 3, label: "비밀번호" },
    { id: 4, label: "약관 동의" },
] as const;

type SignUpStepperProps = {
    currentStep: 1 | 2 | 3 | 4;
};

export function SignUpStepper({ currentStep }: SignUpStepperProps) {
    return (
        <ol className="flex items-start justify-between gap-2">
            {SIGNUP_STEP_LIST.map((step, index) => {
                const done = step.id < currentStep;
                const active = step.id === currentStep;
                const connectorDone = step.id < currentStep;

                return (
                    <li key={step.id} className="flex min-w-0 flex-1 flex-col items-center">
                        <div className="flex w-full items-center">
                            {index > 0 ? (
                                <span
                                    className={`h-px flex-1 ${connectorDone ? "bg-[#8454E8]" : "bg-[#F0E4DA]"}`}
                                    aria-hidden="true"
                                />
                            ) : (
                                <span className="flex-1" aria-hidden="true" />
                            )}
                            <span
                                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                                    done || active
                                        ? "bg-[#8454E8] text-white"
                                        : "border border-clay-line bg-white/90 text-[#6B678A]"
                                }`}
                            >
                                {done ? <Icon name="check" className="h-4 w-4" /> : step.id}
                            </span>
                            {index < SIGNUP_STEP_LIST.length - 1 ? (
                                <span
                                    className={`h-px flex-1 ${step.id < currentStep ? "bg-[#8454E8]" : "bg-[#F0E4DA]"}`}
                                    aria-hidden="true"
                                />
                            ) : (
                                <span className="flex-1" aria-hidden="true" />
                            )}
                        </div>
                        <span
                            className={`mt-2 text-center text-[11px] leading-4 sm:text-xs ${
                                active ? "font-semibold text-[#8454E8]" : "text-[#6B678A]"
                            }`}
                        >
                            {step.label}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
