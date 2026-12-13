import { Avatar } from "@/components/atoms/Avatar";
import { Button } from "@/components/atoms/Button";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { EditIconLink } from "@/components/molecules/EditIconLink";
import { StatItem, type StatItemProps } from "@/components/molecules/StatItem";

export type MyPageProfileCardProps = {
    avatarInitial: string;
    avatarImageUrl?: string;
    avatarFallbackImageUrl?: string;
    eyebrow: string;
    title: string;
    description: string;
    stats: StatItemProps[];
    // 구매·판매 건수 조회 실패. 실제 0건과 구분한다.
    countError?: string;
    // 값이 있을 때만 닉네임 옆에 수정 연필을 보여 준다.
    editAction?: {
        href: string;
        label: string;
    };
    // 값이 있을 때만 로그인·회원가입 버튼을 보여 준다.
    guestActions?: {
        loginHref: string;
        loginLabel: string;
        signupHref: string;
        signupLabel: string;
    };
};

export function MyPageProfileCard({
    avatarInitial,
    avatarImageUrl,
    avatarFallbackImageUrl,
    eyebrow,
    title,
    description,
    stats,
    countError,
    editAction,
    guestActions,
}: MyPageProfileCardProps) {
    return (
        <section
            aria-label={title}
            className="clay-panel flex flex-col gap-6 rounded-clay p-5 sm:p-6"
        >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                    <Avatar
                        initial={avatarInitial}
                        size="lg"
                        imageUrl={avatarImageUrl}
                        fallbackImageUrl={avatarFallbackImageUrl}
                    />
                    <div className="min-w-0">
                        <Text variant="eyebrow">{eyebrow}</Text>
                        <div className="flex items-center gap-1">
                            <Heading level="h2">{title}</Heading>
                            {editAction ? (
                                <EditIconLink href={editAction.href} label={editAction.label} />
                            ) : null}
                        </div>
                        <Text
                            variant="catalog"
                            className="mt-1 font-normal normal-case tracking-normal"
                        >
                            {description}
                        </Text>
                    </div>
                </div>
                {guestActions ? (
                    <div className="flex gap-2">
                        <Button href={guestActions.loginHref} variant="primary">
                            {guestActions.loginLabel}
                        </Button>
                        <Button href={guestActions.signupHref} variant="secondary">
                            {guestActions.signupLabel}
                        </Button>
                    </div>
                ) : null}
            </div>
            <dl className="grid grid-cols-3 divide-x divide-clay-line border-t border-clay-line pt-5">
                {stats.map((stat) => (
                    <StatItem key={stat.label} {...stat} />
                ))}
            </dl>
            {countError ? (
                <Text variant="catalog" className="font-normal normal-case tracking-normal">
                    {countError}
                </Text>
            ) : null}
        </section>
    );
}
