import { MyPageMenuGroup, type MyPageMenuGroupProps } from "@/components/organisms/MyPageMenuGroup";
import {
    MyPageProfileCard,
    type MyPageProfileCardProps,
} from "@/components/organisms/MyPageProfileCard";

type MyPageTemplateProps = {
    profile: MyPageProfileCardProps;
    groups: MyPageMenuGroupProps[];
};

export function MyPageTemplate({ profile, groups }: MyPageTemplateProps) {
    return (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pt-8">
            <MyPageProfileCard {...profile} />
            <div
                className={
                    groups.length > 1
                        ? "grid items-start gap-8 md:grid-cols-2"
                        : "grid items-start gap-8"
                }
            >
                {groups.map((group) => (
                    <MyPageMenuGroup key={group.title} {...group} />
                ))}
            </div>
        </div>
    );
}
