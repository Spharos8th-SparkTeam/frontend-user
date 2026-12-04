type PriceInputProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    prefix?: string;
};

export function PriceInput({
    id,
    value,
    onChange,
    placeholder,
    required = false,
    prefix = "$",
}: PriceInputProps) {
    return (
        <div className="flex items-center rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm focus-within:border-[#DCCBFF]">
            <span className="pl-4 text-sm text-[#6B678A]" aria-hidden="true">
                {prefix}
            </span>
            <input
                id={id}
                inputMode="decimal"
                value={value}
                placeholder={placeholder}
                required={required}
                onChange={(event) => onChange(event.target.value)}
                className="w-full bg-transparent py-3 pr-4 pl-2 text-sm text-[#29264B] outline-none placeholder:text-[#9A96B0]"
            />
        </div>
    );
}
