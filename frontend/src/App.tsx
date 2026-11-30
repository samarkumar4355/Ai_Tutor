import { useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { api } from '@/lib/api';
import { Sidebar, type ActiveTab } from '@/components/Sidebar';
import { TutorPage } from '@/pages/TutorPage';
import { KnowledgePage } from '@/pages/KnowledgePage';
import { PracticePage } from '@/pages/PracticePage';
import { SettingsPage } from '@/pages/SettingsPage';
import type { AppSettings, Conversation, StudyDocument, Workspace } from '@/types';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('lumina-theme') as 'dark' | 'light') || 'dark';
  });

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('tutor');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    localStorage.setItem('lumina-theme', theme);
  }, [theme]);

  const bootstrap = async () => {
    try {
      const [wsList, cfg] = await Promise.all([api.listWorkspaces(), api.getSettings()]);
      setWorkspaces(wsList);
      setSettings(cfg);
      if (wsList.length > 0) {
        setActiveWorkspaceId((prev) => prev || wsList[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not connect to Lumina backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    bootstrap();
  }, []);

  const refreshWorkspaceData = async (wsId: string) => {
    if (!wsId) return;
    try {
      const [convs, docs, wsList] = await Promise.all([
        api.listConversations(wsId),
        api.listDocuments(wsId),
        api.listWorkspaces(),
      ]);
      setConversations(convs);
      setDocuments(docs);
      setWorkspaces(wsList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load workspace data');
    }
  };

  useEffect(() => {
    if (activeWorkspaceId) {
      setActiveConversationId(null);
      refreshWorkspaceData(activeWorkspaceId);
    }
  }, [activeWorkspaceId]);

  const handleCreateWorkspace = async (name: string) => {
    try {
      const created = await api.createWorkspace(name);
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(created.id);
      toast.success(`Created workspace "${created.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create workspace');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete session');
    }
  };

  if (loading || !settings) {
    return (
      <div className="h-screen flex items-center justify-center text-sm" style={{ background: 'var(--bg)', color: 'var(--muted)' }}>
        Loading Lumina AI Tutor...
      </div>
    );
  }

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;

  return (
    <div className="h-screen w-screen flex overflow-hidden" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <Toaster position="top-right" richColors theme={theme} />

      <Sidebar
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={setActiveWorkspaceId}
        onCreateWorkspace={handleCreateWorkspace}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setActiveTab('tutor');
        }}
        onNewChat={() => {
          setActiveConversationId(null);
          setActiveTab('tutor');
        }}
        onDeleteConversation={handleDeleteConversation}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        hasApiKey={settings.has_api_key}
      />

      <main className="flex-1 min-w-0 h-full overflow-hidden">
        {activeTab === 'tutor' && (
          <TutorPage
            workspaceId={activeWorkspaceId}
            conversation={activeConversation}
            documents={documents}
            hasApiKey={settings.has_api_key}
            defaultTutorMode={settings.default_tutor_mode}
            defaultKnowledgeScope={settings.default_knowledge_scope}
            onConversationCreated={(conv) => {
              setConversations((prev) => [conv, ...prev]);
              setActiveConversationId(conv.id);
            }}
            onConversationUpdated={() => refreshWorkspaceData(activeWorkspaceId)}
            onGoToSettings={() => setActiveTab('settings')}
            onGoToKnowledge={() => setActiveTab('knowledge')}
          />
        )}

        {activeTab === 'knowledge' && (
          <KnowledgePage
            workspaceId={activeWorkspaceId}
            documents={documents}
            onRefresh={() => refreshWorkspaceData(activeWorkspaceId)}
          />
        )}

        {activeTab === 'practice' && (
          <PracticePage
            workspaceId={activeWorkspaceId}
            documents={documents}
            hasApiKey={settings.has_api_key}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage settings={settings} onUpdated={(next) => setSettings(next)} />
        )}
      </main>
    </div>
  );
}
