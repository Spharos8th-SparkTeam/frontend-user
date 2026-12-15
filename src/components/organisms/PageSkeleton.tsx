type PageSkeletonProps = {
    label?: string;
};

export function PageSkeleton({ label = "내용을 불러오는 중" }: PageSkeletonProps) {
    return (
        <div className="min-h-[70vh]" role="status" aria-live="polite">
            <p className="sr-only">{label}</p>
            <div className="h-7 w-40 rounded-md bg-muted" />
            <div className="mt-3 h-4 w-64 max-w-full rounded-md bg-muted" />
            <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 10 }, (_, index) => (
                    <li key={index} className="min-w-0 animate-pulse">
                        <div className="aspect-square rounded-lg bg-muted" />
                        <div className="mt-3 h-3 w-16 rounded bg-muted" />
                        <div className="mt-2 h-4 w-full rounded bg-muted" />
                        <div className="mt-2 h-4 w-1/2 rounded bg-muted" />
                    </li>
                ))}
            </ul>
        </div>
    );
}
