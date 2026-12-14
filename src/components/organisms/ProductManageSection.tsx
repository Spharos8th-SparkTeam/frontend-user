import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";

type ProductManageSectionProps = {
    title: string;
    description?: string;
    editHref: string;
    editLabel: string;
    deleteLabel: string;
    onDelete: () => void;
};

/* 내 상품 상세에서만 보이는 수정, 삭제 영역 */
export function ProductManageSection({
    title,
    description,
    editHref,
    editLabel,
    deleteLabel,
    onDelete,
}: ProductManageSectionProps) {
    return (
        <section
            aria-label={title}
            className="mt-6 rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-4"
        >
            <h2 className="text-base font-semibold text-[#29264B]">{title}</h2>
            {description ? (
                <Text variant="catalog" className="mt-1 font-normal normal-case tracking-normal">
                    {description}
                </Text>
            ) : null}
            <div className="mt-4 flex gap-2">
                <Button href={editHref} variant="secondary">
                    {editLabel}
                </Button>
                <Button variant="accent" onClick={onDelete}>
                    {deleteLabel}
                </Button>
            </div>
        </section>
    );
}
