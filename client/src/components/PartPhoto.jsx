/** A photo of the kind of part. Decorative in lists: the name is always next to it. */
export default function PartPhoto({ name, alt = '', large = false }) {
  return <img className="photo" src={`/photos/${name}-${large ? 800 : 160}.webp`} alt={alt} width={large ? 800 : 160} height={large ? 800 : 160} loading={large ? undefined : 'lazy'} />;
}
