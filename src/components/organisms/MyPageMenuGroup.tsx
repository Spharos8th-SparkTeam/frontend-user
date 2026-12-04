import { MenuLinkItem, type MenuLinkItemProps } from "@/components/molecules/MenuLinkItem";

export type MyPageMenuGroupProps = {
    title: string;
    items: MenuLinkItemProps[];
};

export function MyPageMenuGroup({ title, items }: MyPageMenuGroupProps) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="px-1 text-base font-semibold text-[#29264B]">{title}</h2>
            <ul className="divide-y divide-clay-line clay-panel overflow-hidden rounded-[20px]">
                {items.map((item) => (
                    <li key={item.href}>
                        <MenuLinkItem {...item} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
