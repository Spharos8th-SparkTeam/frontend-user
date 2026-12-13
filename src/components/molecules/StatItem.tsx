export type StatItemProps = {
    label: string;
    // null이면 조회 전·실패라 숫자를 비운다. 0과 구분한다.
    value: number | null;
};

/* 마이페이지 찜, 구매, 판매 건수 */
export function StatItem({ label, value }: StatItemProps) {
    return (
        <div className="flex flex-col items-center gap-1">
            <dt className="text-xs text-[#6B678A]">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums text-[#29264B]">
                {value === null ? "—" : new Intl.NumberFormat("ko-KR").format(value)}
            </dd>
        </div>
    );
}
