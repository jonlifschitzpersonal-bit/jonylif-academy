import { INSTRUCTOR } from "@/content/academy";
import { EditorialSection } from "./EditorialSection";

/**
 * Instructor. El retrato real está pendiente (gate Visual): se muestra el monograma provisional como
 * elemento decorativo, sin notas internas. El `id` es el ancla de «Sobre mí».
 */
export function InstructorSection({
  id,
  eyebrow,
  title,
  bio,
}: {
  id: string;
  eyebrow: string;
  title: string;
  bio: string;
}) {
  return (
    <EditorialSection id={id} eyebrow={eyebrow} title={title}>
      <div className="two">
        <div className="portrait" aria-hidden="true">
          <span className="portrait-initials">
            {INSTRUCTOR.initials}
            <span>.</span>
          </span>
        </div>
        <p>{bio}</p>
      </div>
    </EditorialSection>
  );
}
