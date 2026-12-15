import Image from "next/image";

/**
 * Portada 16:9. Es decorativa (el título está al lado), así que va con alt vacío.
 * Sin portada aprobada se muestra un marcador neutro con el identificador del recurso.
 */
export function ResourceCover({ id, src }: { id: string; src: string | null }) {
  return (
    <div className="resource-cover">
      {src ? (
        <Image src={src} alt="" width={1600} height={900} unoptimized />
      ) : (
        <span className="resource-cover-id" aria-hidden="true">
          {id}
        </span>
      )}
    </div>
  );
}
