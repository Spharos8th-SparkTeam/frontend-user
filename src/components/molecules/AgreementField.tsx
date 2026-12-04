import { Checkbox } from "@/components/atoms/Checkbox";

type AgreementFieldProps = {
    id: string;
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    viewLabel?: string;
    onView?: () => void;
};

export function AgreementField({
    id,
    label,
    checked,
    onChange,
    viewLabel,
    onView,
}: AgreementFieldProps) {
    return (
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
                <Checkbox id={id} checked={checked} onChange={onChange}>
                    {label}
                </Checkbox>
            </div>
            {viewLabel && onView ? (
                <button
                    type="button"
                    onClick={onView}
                    className="shrink-0 text-xs font-medium text-[#8454E8] hover:text-[#9565F5]"
                >
                    {viewLabel}
                </button>
            ) : null}
        </div>
    );
}
