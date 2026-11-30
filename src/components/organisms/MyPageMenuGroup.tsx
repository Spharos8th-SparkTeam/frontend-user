import { MenuLinkItem, type MenuLinkItemProps } from "@/components/molecules/MenuLinkItem";

export type MyPageMenuGroupProps = {
    title: string;
    items: MenuLinkItemProps[];
};

export function MyPageMenuGroup({ title, items }: MyPageMenuGroupProps) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="px-1 text-base font-semibold text-[#1C1917]">{title}</h2>
            <ul className="divide-y divide-[#E7DFD6] overflow-hidden rounded-[20px] bg-white shadow-[0_10px_30px_rgba(90,60,30,0.04)]">
                {items.map((item) => (
                    <li key={item.href}>
                        <MenuLinkItem {...item} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
