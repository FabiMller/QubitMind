import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './services/settings/cloudPrefs';
import { RepositoryProvider } from './services/repository/RepositoryProvider';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/flashcards/DashboardPage';
import { StudyOverviewPage } from './pages/flashcards/StudyOverviewPage';
import { DeckDetailPage } from './pages/flashcards/DeckDetailPage';
import { ImportPage } from './pages/flashcards/ImportPage';
import { StatsPage } from './pages/flashcards/StatsPage';
import { StudySessionPage } from './pages/flashcards/StudySessionPage';
import { StarredStudyPage } from './pages/flashcards/StarredStudyPage';
import { FolderPage } from './pages/flashcards/FolderPage';
import { LibraryPage } from './pages/flashcards/LibraryPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { AccountPage } from './pages/account/AccountPage';
import { CommunityPage } from './pages/community/CommunityPage';
import { TimeBoxPage } from './pages/timebox/TimeBoxPage';
import { TodoPage } from './pages/timebox/TodoPage';
import { TimerPage } from './pages/timebox/TimerPage';
import { InnerFeelingPage } from './pages/mindspace/InnerFeelingPage';
import { MoodStatsPage } from './pages/mindspace/MoodStatsPage';
import { JournalPage } from './pages/journal/JournalPage';
import { JournalEntryPage } from './pages/journal/JournalEntryPage';
import { JournalReadPage } from './pages/journal/JournalReadPage';
import { HabitPage } from './pages/habits/HabitPage';
import { LibraryActionsProvider } from './components/library/LibraryActions';
import { SignedOutPage } from './pages/account/SignedOutPage';
import { useSession } from './services/account/session';
import { SyncGate } from './services/sync/SyncGate';

export default function App() {
  const { status, userId } = useSession();
  // Gespeicherte Supabase-Sitzung wird noch geprüft → kurz nichts anzeigen statt Login aufblitzen zu lassen
  if (status === 'loading') return null;
  if (status === 'signed-out') return <SignedOutPage />;

  return (
    <SyncGate userId={userId}>
      <RepositoryProvider>
        <BrowserRouter>
          <LibraryActionsProvider>
          <Routes>
            {/* Fokus-Modus ohne Sidebar */}
            <Route path="/deck/:deckId/study" element={<StudySessionPage />} />
            <Route path="/study/starred" element={<StarredStudyPage />} />
            <Route element={<AppLayout />}>
              {/* StudySpace: Übersicht über alle Lern-Bereiche; Karteikarten als eigener Bereich */}
              <Route index element={<StudyOverviewPage />} />
              <Route path="/flashcards" element={<DashboardPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/account" element={<AccountPage />} />
              {/* Weitere Spaces (vorerst leer) */}
              <Route path="/community" element={<CommunityPage />} />
              <Route path="/timebox" element={<TimeBoxPage />} />
              <Route path="/timebox/todos" element={<TodoPage />} />
              <Route path="/timebox/timer" element={<TimerPage />} />
              <Route path="/mindspace" element={<Navigate to="/mindspace/inner-feeling" replace />} />
              <Route path="/mindspace/inner-feeling" element={<InnerFeelingPage />} />
              <Route path="/mindspace/verlauf" element={<MoodStatsPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/journal/new" element={<JournalEntryPage />} />
              <Route path="/journal/:entryId" element={<JournalReadPage />} />
              <Route path="/journal/:entryId/edit" element={<JournalEntryPage />} />
              <Route path="/habits" element={<HabitPage />} />
              <Route path="/folder/:folderId" element={<FolderPage />} />
              <Route path="/deck/:deckId" element={<DeckDetailPage />} />
              <Route path="/deck/:deckId/import" element={<ImportPage />} />
              <Route path="/folder/:folderId/import" element={<ImportPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          </LibraryActionsProvider>
        </BrowserRouter>
      </RepositoryProvider>
    </SyncGate>
  );
}
