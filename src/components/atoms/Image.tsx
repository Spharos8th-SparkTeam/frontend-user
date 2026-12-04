import NextImage from "next/image";

type ImageProps = {
    src: string;
    alt: string;
};

export function Image({ src, alt }: ImageProps) {
    return (
        <div className="relative aspect-square overflow-hidden rounded-[22px] bg-gradient-to-br from-clay-peach/40 to-clay-lavender/30">
            {src ? (
                <NextImage src={src} alt={alt} fill sizes="220px" className="object-cover" />
            ) : null}
        </div>
    );
}
