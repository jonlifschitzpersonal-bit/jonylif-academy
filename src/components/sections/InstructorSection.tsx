import Image from "next/image";
import { INSTRUCTOR } from "@/content/academy";
import { ProfileText } from "@/components/ui/ProfileText";
import { Stats } from "@/components/ui/Stats";
import { EditorialSection } from "./EditorialSection";

/**
 * Instructor (DEV-21): foto, rol, biografía y cifras del propietario. El `id` es el ancla de «Sobre mí».
 * `full` muestra la versión de la portada (biografía completa y cifras); el curso usa la corta.
 * En la biografía, cada mención de Udemy o YouTube enlaza al perfil del propietario en una pestaña nueva
 * (ProfileText). Las etiquetas de las cifras van sin enlace (pedido del propietario).
 */
export function InstructorSection({
  id,
  eyebrow,
  title,
  bio,
  full = false,
  fade = true,
  countStats = false,
}: {
  id: string;
  eyebrow: string;
  title: string;
  bio: readonly string[];
  full?: boolean;
  /** Aparecer al entrar con HomeScroll (`data-fade`). El prototipo de DEV-22 usa su propia entrada. */
  fade?: boolean;
  /** Cifras que suben una vez al entrar (DEV-22): las anima InstructorScene. */
  countStats?: boolean;
}) {
  const { photo } = INSTRUCTOR;
  return (
    <EditorialSection id={id} eyebrow={eyebrow} title={title}>
      <div className="two instructor">
        <figure className="portrait-photo" data-fade={fade ? "" : undefined}>
          {/* Sin optimizador en el servidor, como el resto del sitio: la foto ya va en WebP de 13 KB y sin metadatos. */}
          <Image src={photo.src} width={520} height={520} alt={photo.alt} unoptimized />
          <figcaption>
            <span className="portrait-name">{INSTRUCTOR.name}</span>
            <span className="portrait-role">{INSTRUCTOR.role}</span>
          </figcaption>
        </figure>
        <div className="stack">
          {bio.map((p) => (
            <p key={p}>
              <ProfileText text={p} />
            </p>
          ))}
          {full ? <Stats items={INSTRUCTOR.stats} label="Trayectoria como instructor" count={countStats} /> : null}
        </div>
      </div>
    </EditorialSection>
  );
}
