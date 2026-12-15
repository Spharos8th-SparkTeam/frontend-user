type RadioProps = {
    name: string;
    value: string;
    checked: boolean;
    label: string;
    disabled?: boolean;
    onChange: (value: string) => void;
};

export function Radio({ name, value, checked, label, disabled = false, onChange }: RadioProps) {
    return (
        <label
            className={`flex flex-1 items-center gap-3 rounded-2xl border px-4 py-4 transition-colors ${
                disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
            } ${checked ? "border-[#8c4a32] bg-[#FFFFFF]" : "border-[#D9D0C7] bg-white"}`}
        >
            <input
                type="radio"
                name={name}
                value={value}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(value)}
                className="sr-only"
            />
            <span
                className={`relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    checked ? "border-[#8c4a32]" : "border-[#D9D0C7]"
                }`}
                aria-hidden="true"
            >
                {checked ? <span className="block h-2.5 w-2.5 rounded-full bg-[#8c4a32]" /> : null}
            </span>
            <span className="text-sm text-[#1c1917]">{label}</span>
        </label>
    );
}
