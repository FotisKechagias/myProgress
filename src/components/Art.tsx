import type { ArtName } from './artNames'

/**
 * A small 3D picture in place of a flat icon (public/art/*.webp, 160×160, shown at up to 80 points).
 * Decorative: the text next to it says what it is.
 */
export function Art({ name, size = 28, className }: { name: ArtName; size?: number; className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}art/${name}.webp`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={className ? `art ${className}` : 'art'}
      decoding="async"
      draggable={false}
    />
  )
}

/** A large title with its section's picture beside it. */
export function TitleWithArt({ title, art }: { title: string; art: ArtName }) {
  return (
    <div className="title-with-art">
      <h1 className="large-title">{title}</h1>
      <Art name={art} size={54} className="title-art" />
    </div>
  )
}
