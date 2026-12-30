import { useState } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { Bones, Check, None, Right, Switch, Warn } from "@/components/staff/parts";
import { MAX_ACTIVE_QUIZ_CARDS, type QuizCard } from "@/data/quiz-cards";
import { CardFigure } from "./CardFigure";
import { useQuizCards } from "./quizCards";
import { QuizCardSheet } from "./QuizCardSheet";

const LANGS = ["en", "pt", "es", "fr"] as const;

/** What a customer would read in Italian although they chose another language. */
const missing = (card: QuizCard) => {
  const none = LANGS.filter((l) => !card[`text_${l}`]?.trim());
  return none.length === LANGS.length ? "Only in Italian" : none.length ? `Not in ${none.join(", ").toUpperCase()}` : "";
};

interface RowProps {
  card: QuizCard;
  /** its place in the quiz */
  number?: number;
  /** null = the list is read, not being arranged */
  selected: boolean | null;
  busy: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onToggle: () => void;
}

const CardRow = ({ card, number, selected, busy, onSelect, onOpen, onToggle }: RowProps) => {
  const arranging = selected !== null;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: card.id, disabled: !arranging });
  const gap = missing(card);
  return (
    <div ref={setNodeRef} data-card={card.id} className={`s-row s-question ${selected ? "is-on" : ""} ${isDragging ? "is-lifted" : ""}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      {arranging ? <Check on={selected} onChange={onSelect} label={`Select: ${card.text_it}`} /> : number && <span className="s-place" aria-hidden>{number}</span>}
      <button type="button" className="s-open" onClick={arranging ? onSelect : onOpen}>
        <CardFigure card={card} />
        <span className="s-main"><span className="s-strong">{card.text_it}</span><span className="s-sub"><span className="capitalize">{card.tag}</span>{gap && <><i>·</i>{gap}</>}</span></span>
      </button>
      {arranging
        ? <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className="s-icon s-grip" aria-label={`Move: ${card.text_it}`}><GripVertical aria-hidden /></button>
        : <><Switch on={card.active} disabled={busy} onChange={onToggle} label={`In the quiz: ${card.text_it}`} /><Right className="s-go" aria-hidden /></>}
    </div>
  );
};

/** /manager → Quiz questions: which ones the kiosks ask, in which order. */
export function QuizCardsTab() {
  const quiz = useQuizCards();
  const { cards, activeCount, loading, loadError } = quiz;
  const [open, setOpen] = useState<QuizCard | "new" | null>(null);
  /** null = not arranging */
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const pick = (id: number) => setSelected((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  const many = async (target: boolean) => { if (selected?.size && await quiz.toggleMany(selected, target)) setSelected(new Set()); };
  const drop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const at = (id: unknown) => cards.findIndex((c) => c.id === id);
    void quiz.reorder(arrayMove(cards, at(active.id), at(over.id)));
  };

  const list = (part: QuizCard[], numbered: boolean) => (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
      <SortableContext items={part.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div className="s-group">
          {part.map((card, i) => (
            <CardRow key={card.id} card={card} number={numbered ? i + 1 : undefined} selected={selected && selected.has(card.id)} busy={quiz.busyId === card.id}
              onSelect={() => pick(card.id)} onOpen={() => setOpen(card)} onToggle={() => void quiz.toggle(card)} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
  const inside = cards.filter((c) => c.active), outside = cards.filter((c) => !c.active);

  return (
    <>
      <div className="s-top">
        <div><h1 className="s-title">Quiz questions</h1><p className="s-sub">The same in every store. Customers answer the ones in the quiz, in this order.</p></div>
        {!selected && <div className="s-actions">
          {cards.length > 0 && <button type="button" className="s-btn" onClick={() => setSelected(new Set())}>Select or reorder</button>}
          <button type="button" className="s-btn is-main" onClick={() => setOpen("new")}>New question</button>
        </div>}
      </div>
      {loadError && <Warn title="The questions could not be read" action={<button type="button" className="s-btn is-quiet" onClick={quiz.refetch}>Try again</button>}>{loadError}</Warn>}
      {!loading && !loadError && activeCount === 0 && cards.length > 0 && <Warn wait title="No question is in the quiz">The kiosks ask the eight built-in ones instead.</Warn>}

      {loading ? <Bones rows={8} label="Loading questions" /> : cards.length === 0 ? !loadError && (
        <div className="s-group"><None art title="No questions yet">Until you write one, the kiosks ask the eight built-in ones.</None></div>
      ) : (
        <>
          {inside.length > 0 && <section aria-label="In the quiz"><div className="s-colhead"><h2>In the quiz<span>{inside.length} of {MAX_ACTIVE_QUIZ_CARDS}</span></h2></div>{list(inside, true)}</section>}
          {outside.length > 0 && <section aria-label="Not in the quiz" className={inside.length ? "s-block" : undefined}><div className="s-colhead"><h2>Not in the quiz{activeCount >= MAX_ACTIVE_QUIZ_CARDS && !selected && <span className="s-sub">Take one out above to make room</span>}</h2></div>{list(outside, false)}</section>}
          {!selected && <p className="mt-6"><button type="button" className="s-btn is-quiet -ml-2.5" onClick={quiz.refetch}>Refresh</button></p>}
        </>
      )}

      {selected && (
        <div className="s-savebar" role="region" aria-label="Selected questions"><div>
          <p className="s-strong">{selected.size === 0 ? "Drag to change the order" : `${selected.size} selected`}</p>
          <button type="button" className="s-btn is-quiet" onClick={() => setSelected(selected.size === cards.length ? new Set() : new Set(cards.map((c) => c.id)))}>{selected.size === cards.length ? "Select none" : "Select all"}</button>
          <span className="s-break" />
          <button type="button" className="s-btn" disabled={!selected.size || quiz.working} onClick={() => many(true)}>Put in the quiz</button>
          <button type="button" className="s-btn" disabled={!selected.size || quiz.working} onClick={() => many(false)}>Take out</button>
          <button type="button" className="s-btn is-main" onClick={() => setSelected(null)}>Done</button>
        </div></div>
      )}
      {open && <QuizCardSheet card={open === "new" ? null : open} cards={cards} onClose={() => setOpen(null)} onDone={async () => { await quiz.refetch(); setOpen(null); }} />}
    </>
  );
}
