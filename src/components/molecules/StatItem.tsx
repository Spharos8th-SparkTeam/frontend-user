export type StatItemProps = {
    label: string;
    value: number;
};

/* 마이페이지 찜, 구매, 판매 건수 */
export function StatItem({ label, value }: StatItemProps) {
    return (
        <div className="flex flex-col items-center gap-1">
            <dt className="text-xs text-[#8A8178]">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums text-[#49382F]">
                {new Intl.NumberFormat("ko-KR").format(value)}
            </dd>
        </div>
    );
}