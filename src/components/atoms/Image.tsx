import NextImage from "next/image";

type ImageProps = {
    src: string;
    alt: string;
};

export function Image({ src, alt }: ImageProps) {
    return (
        <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
            {src ? (
                <NextImage
                    src={src}
                    alt={alt}
                    fill
                    sizes="(min-width: 1024px) 18vw, (min-width: 640px) 30vw, 45vw"
                    className="object-cover"
                />
            ) : null}
        </div>
    );
}
