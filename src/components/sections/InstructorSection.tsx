import Image from "next/image";
import { INSTRUCTOR } from "@/content/academy";
import { ProfileText } from "@/components/ui/ProfileText";
import { Stats } from "@/components/ui/Stats";
import { EditorialSection } from "./EditorialSection";

/**
 * Instructor (DEV-21): foto, rol, biografía y cifras del propietario. El `id` es el ancla de «Sobre mí».
 * `full` muestra la versión de la portada (biografía completa y cifras); el curso usa la corta.
 * Cada mención de Udemy o YouTube enlaza al perfil del propietario en una pestaña nueva (ProfileText).
 */
export function InstructorSection({
  id,
  eyebrow,
  title,
  bio,
  full = false,
}: {
  id: string;
  eyebrow: string;
  title: string;
  bio: readonly string[];
  full?: boolean;
}) {
  const { photo } = INSTRUCTOR;
  return (
    <EditorialSection id={id} eyebrow={eyebrow} title={title}>
      <div className="two instructor">
        <figure className="portrait-photo" data-fade="">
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
          {full ? <Stats
              items={INSTRUCTOR.stats.map((st) => ({ value: st.value, label: <ProfileText text={st.label} /> }))}
              label="Trayectoria como instructor"
            /> : null}
        </div>
      </div>
    </EditorialSection>
  );
}
