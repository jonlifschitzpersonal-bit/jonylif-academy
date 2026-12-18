import { Accordion } from "@/components/ui/Accordion";
import type { FaqItem } from "@/content/academy";
import { EditorialSection } from "./EditorialSection";

export function FaqSection({ id, eyebrow, title, items }: { id: string; eyebrow: string; title: string; items: FaqItem[] }) {
  return (
    <EditorialSection id={id} eyebrow={eyebrow} title={title}>
      <div className="prose-block">
        <Accordion items={items.map((q) => ({ id: q.id, title: q.question, content: <p>{q.answer}</p> }))} />
      </div>
    </EditorialSection>
  );
}
