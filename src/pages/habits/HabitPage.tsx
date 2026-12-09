import { useAppBar } from '../../components/layout/AppBarContext';

/** HabitSpace – Platzhalter (Gewohnheiten & Routinen). */
export function HabitPage() {
  useAppBar(undefined);
  return (
    <div>
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">HabitSpace</h1>
    </div>
  );
}
