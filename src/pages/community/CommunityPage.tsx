import { useAppBar } from '../../components/layout/AppBarContext';

/**
 * SocialSpace – Platzhalter.
 *
 * Zielbild (nur zur Orientierung, noch nicht umgesetzt): eine Art „WeChat für
 * Personal Optimization“ – Chats, Gruppen und ein Feed rund um Lernen, Gewohnheiten
 * und Selbstoptimierung, später verknüpft mit dem StudySpace (z. B. Decks teilen,
 * gemeinsame Lernziele, Fortschritt vergleichen).
 */
export function CommunityPage() {
  useAppBar(undefined);
  return (
    <div>
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">SocialSpace</h1>
    </div>
  );
}
