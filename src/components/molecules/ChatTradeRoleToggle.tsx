"use client";

import { CHAT_ROLE, type ChatRole } from "@/features/chat/model/Chat";

type ChatTradeRoleToggleProps = {
    value: ChatRole | null;
    fallbackRole?: ChatRole;
    onChange: (role: ChatRole) => void;
};

export function ChatTradeRoleToggle({
    value,
    fallbackRole = CHAT_ROLE.BUYER,
    onChange,
}: ChatTradeRoleToggleProps) {
    const selected = value ?? fallbackRole;

    return (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <div
                className="inline-flex rounded-full border border-clay-line bg-white/80 p-1"
                role="group"
                aria-label="채팅 역할 전환"
            >
                <RoleButton
                    label="구매자"
                    selected={selected === CHAT_ROLE.BUYER}
                    onClick={() => onChange(CHAT_ROLE.BUYER)}
                />
                <RoleButton
                    label="판매자"
                    selected={selected === CHAT_ROLE.SELLER}
                    onClick={() => onChange(CHAT_ROLE.SELLER)}
                />
            </div>
        </div>
    );
}

function RoleButton({
    label,
    selected,
    onClick,
}: {
    label: string;
    selected: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={selected}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selected
                    ? "bg-clay-navy text-white"
                    : "text-clay-muted hover:bg-clay-peach/40 hover:text-clay-navy"
            }`}
        >
            {label}
        </button>
    );
}
