"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Circle, Clock, Sparkles, Plus, Loader2, GitCommit, GitBranch, MessageSquare, Send, UserPlus, Folder, Home as HomeIcon, X, FileText, AlertTriangle, Save, Edit2, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Project = { id: string; name: string };
type TeamMember = { id: string; name: string; color: string };
type Subtask = { id: string; title: string; status: string; assignee_id?: string };
type AgentWork = { id: string; content: string };
type ChatMessage = { id: string; role: string; content: string; created_at: string };
type Task = {
  id: string;
  project_id: string | null;
  title: string;
  type: string;
  deadline: string | null;
  status: string;
  assignee_id?: string;
  subtasks: Subtask[];
  agent_work?: AgentWork;
  chats: ChatMessage[];
};

const Avatar = ({ member }: { member: TeamMember | undefined }) => {
  if (!member) return null;
  return (
    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${member.color} shadow-sm`} title={member.name}>
      {member.name.substring(0, 2).toUpperCase()}
    </div>
  );
};

export default function Home() {
  const [isMounted, setIsMounted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  // Core Data
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  
  // Navigation & UI States
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeCanvasTask, setActiveCanvasTask] = useState<string | null>(null);
  const [canvasContent, setCanvasContent] = useState<string>("");
  const [isSavingCanvas, setIsSavingCanvas] = useState(false);
  const [overdueTask, setOverdueTask] = useState<Task | null>(null);
  
  // Form State
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newCommand, setNewCommand] = useState("");
  const [isRouting, setIsRouting] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<string | null>(null);
  const [clarificationQuestion, setClarificationQuestion] = useState<string | null>(null);
  
  const [processingTasks, setProcessingTasks] = useState<string[]>([]);
  const [expandedChats, setExpandedChats] = useState<string[]>([]);
  const [chatInputs, setChatInputs] = useState<{ [key: string]: string }>({});
  const [dismissedTasks, setDismissedTasks] = useState<string[]>([]);
  
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [addingSubtaskId, setAddingSubtaskId] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState("");
  
  const [notification, setNotification] = useState<{message: string, isVisible: boolean}>({message: "", isVisible: false});

  // Inbox State
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [inboxMessages, setInboxMessages] = useState<{ id: string, message: string, timestamp: Date, read: boolean }[]>([]);

  const addInboxMessage = (message: string) => {
    setInboxMessages(prev => [{ id: Math.random().toString(), message, timestamp: new Date(), read: false }, ...prev]);
  };

  const showNotification = (message: string) => {
    addInboxMessage(message);
    setNotification({ message, isVisible: true });
    setTimeout(() => setNotification({ message: "", isVisible: false }), 5000);
  };

  const fetchData = async () => {
    try {
      const [membersRes, projectsRes, tasksRes, subDataRes, agentDataRes, chatDataRes] = await Promise.all([
        supabase.from('team_members').select('*'),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*').order('created_at', { ascending: false }),
        supabase.from('subtasks').select('*'),
        supabase.from('agent_work').select('*'),
        supabase.from('task_chats').select('*').order('created_at', { ascending: true })
      ]);

      if (membersRes.data) setTeamMembers(membersRes.data);
      if (projectsRes.data) setProjects(projectsRes.data);

      if (tasksRes.data) {
        const assembledTasks = tasksRes.data.map(t => ({
          ...t,
          subtasks: subDataRes.data ? subDataRes.data.filter(s => s.task_id === t.id) : [],
          agent_work: agentDataRes.data ? agentDataRes.data.find(a => a.task_id === t.id) : undefined,
          chats: chatDataRes.data ? chatDataRes.data.filter(c => c.task_id === t.id) : []
        }));
        setTasks(assembledTasks);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    setIsMounted(true);
  }, []);

  // --- PROACTIVE AGENT HEARTBEAT ---
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      tasks.forEach(task => {
        if (task.status !== 'completed' && task.deadline) {
          const deadlineDate = new Date(task.deadline);
          
          // Overdue Check
          if (now > deadlineDate && !dismissedTasks.includes(task.id)) {
            setOverdueTask(task);
          }
          
          // Upcoming Check (within 24 hours)
          const hoursUntilDeadline = (deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60);
          if (hoursUntilDeadline > 0 && hoursUntilDeadline <= 24) {
            // Check if we haven't already nudged for this task today
            const nudgeKey = `nudge_${task.id}`;
            const hasNudged = inboxMessages.some(m => m.id === nudgeKey);
            if (!hasNudged) {
              setInboxMessages(prev => [{
                id: nudgeKey,
                message: `Upcoming Deadline: The Atom "${task.title}" is due in ${Math.round(hoursUntilDeadline)} hours. Do you want me to start working on the remaining Molecules?`,
                timestamp: new Date(),
                read: false
              }, ...prev]);
            }
          }
        }
      });
    }, 10000); // Check every 10s
    return () => clearInterval(interval);
  }, [tasks, dismissedTasks, inboxMessages]);

  const handleCreateProject = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newProjectName.trim()) {
      try {
        const { data, error } = await supabase.from('projects').insert([{ name: newProjectName.trim() }]).select().single();
        if (error) throw error;
        setProjects([data, ...projects]);
        setActiveProjectId(data.id);
        setIsCreatingProject(false);
        setNewProjectName("");
      } catch (error) {
        console.error("Error creating project:", error);
      }
    } else if (e.key === "Escape") {
      setIsCreatingProject(false);
      setNewProjectName("");
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommand.trim()) return;

    const currentInput = newCommand;
    setNewCommand("");
    setIsRouting(true);
    showNotification("Agent is analyzing and routing your command...");

    try {
      const res = await fetch('/api/agent/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          command: currentInput, 
          previousCommand: pendingCommand,
          localTime: new Date().toString(), 
          projectId: activeProjectId 
        })
      });
      const data = await res.json();
      setIsRouting(false);

      if (data.success) {
        if (data.needsClarification) {
          setPendingCommand(pendingCommand ? `${pendingCommand}. ${currentInput}` : currentInput);
          setClarificationQuestion(data.question);
          return;
        }

        // Clear conversational state if parsed successfully
        setPendingCommand(null);
        setClarificationQuestion(null);

        showNotification(`Task parsed successfully: "${data.task.title}"`);
        await fetchData();

        if (data.task.type === 'research') {
          showNotification("Agent deployed to begin drafting Document Canvas...");
          setProcessingTasks(prev => [...prev, data.task.id]);
          
          fetch('/api/agent/research', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ taskId: data.task.id, topic: data.task.title })
          }).then(res => res.json()).then(resData => {
            setProcessingTasks(prev => prev.filter(id => id !== data.task.id));
            if (resData.success) {
              showNotification(`Agent finished drafting document for: "${data.task.title}"`);
              
              // Force update the Canvas if the user is currently looking at this task!
              setCanvasContent(current => {
                 return resData.data.content;
              });
              
              fetchData(); 
            } else {
              showNotification(`Agent drafting failed: ${resData.error}`);
            }
          }).catch(err => {
            setProcessingTasks(prev => prev.filter(id => id !== data.task.id));
            showNotification(`Network error while drafting document.`);
          });
        }
      }
    } catch (err) {
      setIsRouting(false);
      console.error("Failed to route command", err);
    }
  };

  const handleSendMessage = async (e: React.FormEvent, taskId: string, headStart: string | undefined, history: ChatMessage[]) => {
    e.preventDefault();
    const msg = chatInputs[taskId];
    if (!msg?.trim()) return;

    setChatInputs(prev => ({ ...prev, [taskId]: "" }));
    
    const tempUserMsg = { id: `temp-${Date.now()}`, role: 'user', content: msg, created_at: new Date().toISOString() };
    setTasks(current => current.map(t => 
      t.id === taskId ? { ...t, chats: [...t.chats, tempUserMsg] } : t
    ));

    setProcessingTasks(prev => [...prev, taskId]);

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, message: msg, history, headStart })
      });
      const data = await res.json();
      
      if (data.newDraft) {
        setCanvasContent(data.newDraft);
        showNotification("Agent successfully updated your Document Canvas!");
      }

      await fetchData();
    } catch (e) {
      console.error("Chat error", e);
    } finally {
      setProcessingTasks(prev => prev.filter(id => id !== taskId));
    }
  };

  const toggleTaskStatus = async (taskId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'completed' ? 'pending' : 'completed';
    setTasks(tasks.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    await supabase.from('tasks').update({ status: newStatus }).eq('id', taskId);
  };

  const startEditingTask = (task: Task) => {
    setEditingTaskId(task.id);
    setEditingTaskTitle(task.title);
  };

  const saveTaskEdit = async (taskId: string) => {
    if (!editingTaskTitle.trim()) {
      setEditingTaskId(null);
      return;
    }
    setTasks(tasks.map(t => t.id === taskId ? { ...t, title: editingTaskTitle } : t));
    setEditingTaskId(null);
    await supabase.from('tasks').update({ title: editingTaskTitle }).eq('id', taskId);
    showNotification("Task updated successfully.");
  };

  const deleteTask = async (taskId: string) => {
    setTasks(tasks.filter(t => t.id !== taskId));
    if (activeCanvasTask === taskId) closeCanvas();
    await supabase.from('tasks').delete().eq('id', taskId);
    showNotification("Task deleted.");
  };

  const handleAddSubtask = async (taskId: string) => {
    if (!newSubtaskTitle.trim()) {
      setAddingSubtaskId(null);
      return;
    }
    const tempTitle = newSubtaskTitle;
    setAddingSubtaskId(null);
    setNewSubtaskTitle("");

    // Optimistic update
    const tempId = Math.random().toString();
    setTasks(tasks.map(t => {
      if (t.id === taskId) {
        return { ...t, subtasks: [...t.subtasks, { id: tempId, task_id: taskId, title: tempTitle, assignee_id: null, created_at: new Date().toISOString() }] };
      }
      return t;
    }));

    const { data, error } = await supabase.from('subtasks').insert([{ task_id: taskId, title: tempTitle }]).select().single();
    if (error) {
      console.error(error);
      return;
    }
    setTasks(current => current.map(t => {
      if (t.id === taskId) {
        return { ...t, subtasks: t.subtasks.map(s => s.id === tempId ? data : s) };
      }
      return t;
    }));

    // Trigger AI to rewrite the Canvas to include the new Molecule
    const task = tasks.find(t => t.id === taskId);
    if (task && task.type === 'research') {
      showNotification("Agent is updating the Canvas with your new Molecule...");
      setProcessingTasks(prev => [...prev, taskId]);
      
      fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, topic: task.title })
      }).then(res => res.json()).then(resData => {
        setProcessingTasks(prev => prev.filter(id => id !== taskId));
        if (resData.success) {
          showNotification(`Agent successfully updated Canvas for: "${task.title}"`);
          
          // Also push to Notification Inbox so the user sees a permanent record of the rewrite
          setInboxMessages(prev => [{
            id: Math.random().toString(),
            message: `Canvas Rewritten: The Agent has updated the Canvas document for "${task.title}" to include your newly added Molecule.`,
            timestamp: new Date().toISOString(),
            read: false
          }, ...prev]);

          if (activeCanvasTask === taskId) {
            setCanvasContent(resData.data.content);
          }
          fetchData();
        }
      }).catch(err => {
        setProcessingTasks(prev => prev.filter(id => id !== taskId));
      });
    }
  };

  const saveSubtaskEdit = async (taskId: string, subtaskId: string) => {
    if (!editingSubtaskTitle.trim()) {
      setEditingSubtaskId(null);
      return;
    }
    setTasks(tasks.map(t => {
      if (t.id === taskId) {
        return { ...t, subtasks: t.subtasks.map(s => s.id === subtaskId ? { ...s, title: editingSubtaskTitle } : s) };
      }
      return t;
    }));
    setEditingSubtaskId(null);
    await supabase.from('subtasks').update({ title: editingSubtaskTitle }).eq('id', subtaskId);
    
    // Trigger canvas update
    const task = tasks.find(t => t.id === taskId);
    if (task && task.type === 'research') {
      showNotification("Agent is updating the Canvas with your edited Molecule...");
      fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, topic: task.title })
      }).then(res => res.json()).then(resData => {
        if (resData.success) {
          if (activeCanvasTask === taskId) setCanvasContent(resData.data.content);
          fetchData();
        }
      });
    }
  };

  const deleteSubtask = async (taskId: string, subtaskId: string) => {
    setTasks(tasks.map(t => {
      if (t.id === taskId) {
        return { ...t, subtasks: t.subtasks.filter(s => s.id !== subtaskId) };
      }
      return t;
    }));
    await supabase.from('subtasks').delete().eq('id', subtaskId);
    
    // Trigger canvas update
    const task = tasks.find(t => t.id === taskId);
    if (task && task.type === 'research') {
      showNotification("Agent is updating the Canvas after deleting a Molecule...");
      fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, topic: task.title })
      }).then(res => res.json()).then(resData => {
        if (resData.success) {
          if (activeCanvasTask === taskId) setCanvasContent(resData.data.content);
          fetchData();
        }
      });
    }
  };

  const toggleChat = (taskId: string) => {
    setExpandedChats(prev => prev.includes(taskId) ? prev.filter(id => id !== taskId) : [...prev, taskId]);
  };

  const openCanvas = (task: Task) => {
    setActiveCanvasTask(task.id);
    setCanvasContent(task.agent_work?.content || "");
  };

  const closeCanvas = () => {
    setActiveCanvasTask(null);
  };

  const saveCanvas = async () => {
    if (!activeCanvasTask) return;
    setIsSavingCanvas(true);
    
    setTasks(tasks.map(t => t.id === activeCanvasTask ? { ...t, agent_work: { id: t.agent_work?.id || 'temp', content: canvasContent } } : t));
    
    const task = tasks.find(t => t.id === activeCanvasTask);
    if (task?.agent_work) {
      await supabase.from('agent_work').update({ content: canvasContent }).eq('task_id', activeCanvasTask);
    } else {
      await supabase.from('agent_work').insert([{ task_id: activeCanvasTask, content: canvasContent }]);
    }
    
    setIsSavingCanvas(false);
    showNotification("Canvas saved successfully.");
  };

  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending');
  const [viewMode, setViewMode] = useState<'all' | 'me'>('all');

  const currentUser = teamMembers.find(m => m.name === 'Alice');

  const filteredTasks = tasks.filter(t => {
    const matchesProject = activeProjectId === null ? true : t.project_id === activeProjectId;
    const matchesTab = t.status === activeTab;
    const matchesAssignee = viewMode === 'all' ? true : t.assignee_id === currentUser?.id;
    return matchesProject && matchesTab && matchesAssignee;
  });

  const activeProjectName = activeProjectId 
    ? projects.find(p => p.id === activeProjectId)?.name 
    : (viewMode === 'me' ? "My Tasks" : "Home (All Tasks)");
  const canvasTaskObject = tasks.find(t => t.id === activeCanvasTask);

  if (!isMounted) return null;

  return (
    <div className="flex min-h-screen bg-black text-zinc-100 selection:bg-emerald-500/30 overflow-hidden">
      
      {/* Standard Notification */}
      <AnimatePresence>
        {notification.isVisible && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-8 right-8 z-[100] bg-emerald-900/80 border border-emerald-500/50 backdrop-blur-md px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4"
          >
            <Sparkles className="text-emerald-400" size={24} />
            <div>
              <p className="text-sm font-semibold text-emerald-100">Agent Update</p>
              <p className="text-sm text-emerald-200/80">{notification.message}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* OVERDUE PROACTIVE NUDGE */}
      <AnimatePresence>
        {overdueTask && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] bg-orange-950/90 border border-orange-500/50 backdrop-blur-md px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 min-w-[400px]"
          >
            <AlertTriangle className="text-orange-400" size={24} />
            <div className="flex-1">
              <p className="text-sm font-semibold text-orange-100">Proactive Agent Reminder</p>
              <p className="text-sm text-orange-200/80">
                You asked me to remind you about <strong>"{overdueTask.title}"</strong>. The deadline has passed! Have you completed it?
              </p>
            </div>
            <button onClick={() => toggleTaskStatus(overdueTask.id, overdueTask.status)} className="p-2 bg-orange-500/20 hover:bg-orange-500/40 rounded-lg text-orange-300 transition-colors">
              <CheckCircle2 size={20} />
            </button>
            <button onClick={() => { setDismissedTasks(prev => [...prev, overdueTask.id]); setOverdueTask(null); }} className="p-2 text-zinc-500 hover:text-zinc-300">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-800/50 bg-zinc-950/50 hidden md:flex flex-col flex-shrink-0">
        <div className="p-4 flex items-center mb-4">
          <h1 className="text-lg font-medium tracking-tight text-zinc-100">Agentic Notion</h1>
        </div>
        
        <div className="px-3 space-y-1">
          <button 
            onClick={() => { setActiveProjectId(null); setViewMode('all'); setIsInboxOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sm ${activeProjectId === null && viewMode === 'all' && !isInboxOpen ? 'bg-zinc-800/50 text-white' : 'text-zinc-400 hover:bg-zinc-800/30 hover:text-zinc-200'}`}
          >
            <HomeIcon size={16} />
            Home (All Atoms)
          </button>
          <button 
            onClick={() => { setActiveProjectId(null); setViewMode('me'); setIsInboxOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sm ${activeProjectId === null && viewMode === 'me' && !isInboxOpen ? 'bg-zinc-800/50 text-white' : 'text-zinc-400 hover:bg-zinc-800/30 hover:text-zinc-200'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            My Atoms
          </button>
          
          <button 
            onClick={() => setIsInboxOpen(true)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors text-sm ${isInboxOpen ? 'bg-zinc-800/50 text-white' : 'text-zinc-400 hover:bg-zinc-800/30 hover:text-zinc-200'}`}
          >
            <div className="flex items-center gap-3">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
              Inbox
            </div>
            {inboxMessages.filter(m => !m.read).length > 0 && (
              <div className="bg-emerald-500 text-black text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                {inboxMessages.filter(m => !m.read).length}
              </div>
            )}
          </button>
        </div>

        <div className="mt-8 px-4 flex items-center justify-between group">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Projects</p>
          <button onClick={() => setIsCreatingProject(true)} className="text-zinc-500 hover:text-white transition-colors opacity-0 group-hover:opacity-100 p-1">
            <Plus size={14} />
          </button>
        </div>
        
        <div className="mt-2 px-3 space-y-1 flex-1 overflow-y-auto">
          {isCreatingProject && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 focus-within:border-emerald-500/50 transition-colors">
              <Folder size={14} className="text-zinc-500 flex-shrink-0" />
              <input 
                type="text" 
                value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} onKeyDown={handleCreateProject}
                placeholder="Name... (Enter)" autoFocus
                className="bg-transparent text-sm text-zinc-100 outline-none w-full placeholder:text-zinc-600"
              />
              <button onClick={() => { setIsCreatingProject(false); setNewProjectName(""); }} className="text-zinc-500 hover:text-white"><X size={14} /></button>
            </div>
          )}

          {projects.map((project) => (
            <button
              key={project.id}
              onClick={() => setActiveProjectId(project.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-sm ${activeProjectId === project.id ? 'bg-zinc-800/50 text-white' : 'text-zinc-400 hover:bg-zinc-800/30 hover:text-zinc-200'}`}
            >
              <Folder size={16} />
              <span className="truncate">{project.name}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        <main className={`flex-1 overflow-y-auto px-8 py-12 flex justify-center transition-all ${activeCanvasTask ? 'max-w-[50%]' : 'max-w-full'}`}>
          {isInboxOpen ? (
            <div className="w-full max-w-3xl space-y-8">
              <header>
                <h2 className="text-3xl font-medium tracking-tight text-emerald-400">Notification Inbox</h2>
                <p className="text-zinc-500 mt-2">Activity log of your Agent's background work.</p>
              </header>
              <div className="space-y-4">
                {inboxMessages.length === 0 ? (
                  <div className="text-center text-zinc-500 mt-20">No notifications yet.</div>
                ) : (
                  inboxMessages.map((msg, i) => (
                    <div key={msg.id} className={`p-4 rounded-xl border ${msg.read ? 'bg-zinc-900 border-zinc-800' : 'bg-emerald-950/20 border-emerald-500/30'}`}>
                      <p className="text-sm text-zinc-200">{msg.message}</p>
                      <p className="text-xs text-zinc-500 mt-2">{new Date(msg.timestamp).toLocaleString()}</p>
                      {!msg.read && (
                        <button 
                          onClick={() => setInboxMessages(prev => prev.map(m => m.id === msg.id ? { ...m, read: true } : m))}
                          className="mt-3 text-xs text-emerald-400 font-medium hover:text-emerald-300 transition-colors"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
          <div className="w-full max-w-3xl space-y-8">
            
            <header>
              <h2 className="text-3xl font-medium tracking-tight text-emerald-400">{activeProjectName}</h2>
              <p className="text-zinc-500 mt-2">Delegate tasks to your team, or let the AI map out the molecule for you.</p>
            </header>

            {/* Conversational Command Form */}
            <form onSubmit={handleCreateTask} className={`bg-zinc-900/50 border rounded-3xl p-2 transition-colors ${clarificationQuestion ? 'border-orange-500/50 shadow-[0_0_15px_rgba(249,115,22,0.1)]' : 'border-zinc-800 focus-within:border-emerald-500/50'}`}>
              <div className="flex items-center gap-2">
                <Sparkles size={18} className={`${clarificationQuestion ? 'text-orange-500' : 'text-emerald-500'} ml-3`} />
                <input
                  type="text"
                  value={clarificationQuestion ? pendingCommand || "" : newCommand}
                  onChange={(e) => clarificationQuestion ? setPendingCommand(e.target.value) : setNewCommand(e.target.value)}
                  placeholder={clarificationQuestion || "e.g., Ask Bob to research competitor pricing (creates an Atom & Sub-molecules)"}
                  disabled={isRouting}
                  className={`flex-1 bg-transparent text-zinc-100 placeholder:text-zinc-600 outline-none px-4 py-2 disabled:opacity-50`}
                />
                <button type="submit" disabled={!newCommand || isRouting} className={`p-3 rounded-full text-white transition-colors disabled:opacity-50 ${clarificationQuestion ? 'bg-orange-600 hover:bg-orange-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}>
                  {isRouting ? <Loader2 size={20} className="animate-spin" /> : <Plus size={20} />}
                </button>
              </div>
              
              <AnimatePresence>
                {clarificationQuestion && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="px-4 py-3 mt-2 border-t border-orange-500/20 bg-orange-500/5 rounded-b-2xl flex items-start gap-3">
                     <AlertTriangle size={16} className="text-orange-400 mt-0.5" />
                     <div className="flex-1">
                        <p className="text-sm font-medium text-orange-200">{clarificationQuestion}</p>
                        <p className="text-xs text-orange-500/60 mt-1 italic">Context: "{pendingCommand}"</p>
                     </div>
                     <button type="button" onClick={() => { setPendingCommand(null); setClarificationQuestion(null); }} className="text-orange-400/50 hover:text-orange-400"><X size={14} /></button>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>

            {/* Tabs */}
            <div className="flex items-center gap-6 mb-8 border-b border-zinc-800 pb-4">
              <button onClick={() => setActiveTab('pending')} className={`font-medium transition-colors ${activeTab === 'pending' ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>Pending</button>
              <button onClick={() => setActiveTab('completed')} className={`font-medium transition-colors ${activeTab === 'completed' ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>Completed</button>
            </div>

            {/* Task List */}
            <div className="space-y-6">
              {isLoading ? (
                <div className="flex justify-center p-12"><Loader2 className="animate-spin text-zinc-500" /></div>
              ) : filteredTasks.length === 0 ? (
                <p className="text-center text-zinc-600 p-12">No Atoms found in this view.</p>
              ) : (
                filteredTasks.map(task => {
                  const assignee = teamMembers.find(m => m.id === task.assignee_id);
                  const isCanvasOpen = activeCanvasTask === task.id;
                  
                  return (
                  <motion.div key={task.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative pl-4 border-l border-zinc-800">
                    
                    {/* Main Task Node */}
                    <div className="flex items-start gap-4 -ml-[25px] bg-black py-2 group/task">
                      <button onClick={() => toggleTaskStatus(task.id, task.status)} className="mt-1 text-zinc-400 hover:text-emerald-500 transition-colors bg-black z-10">
                        {task.status === 'completed' ? <CheckCircle2 size={24} className="text-emerald-500" /> : <Circle size={24} />}
                      </button>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1">
                            {editingTaskId === task.id ? (
                              <div className="flex items-center gap-2 flex-1 max-w-lg">
                                <input 
                                  autoFocus
                                  type="text" 
                                  value={editingTaskTitle} 
                                  onChange={(e) => setEditingTaskTitle(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') saveTaskEdit(task.id); if (e.key === 'Escape') setEditingTaskId(null); }}
                                  className="w-full bg-zinc-900 border border-emerald-500/50 rounded-lg px-3 py-1 text-zinc-100 outline-none"
                                />
                                <button onClick={() => saveTaskEdit(task.id)} className="text-emerald-500 hover:text-emerald-400 p-1"><Save size={16} /></button>
                                <button onClick={() => setEditingTaskId(null)} className="text-zinc-500 hover:text-zinc-400 p-1"><X size={16} /></button>
                              </div>
                            ) : (
                              <>
                                <h3 className={`text-xl font-medium ${task.status === 'completed' ? 'text-zinc-600 line-through' : 'text-zinc-100'}`}>
                                  {task.title}
                                </h3>
                                {assignee && <Avatar member={assignee} />}
                              </>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-2 opacity-0 group-hover/task:opacity-100 transition-opacity">
                            {editingTaskId !== task.id && (
                              <>
                                <button onClick={() => startEditingTask(task)} className="p-1.5 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-900 transition-colors">
                                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                                </button>
                                <button onClick={() => deleteTask(task.id)} className="p-1.5 text-zinc-500 hover:text-red-400 rounded-md hover:bg-red-500/10 transition-colors mr-2">
                                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
                                </button>
                              </>
                            )}
                            
                            {/* Open Canvas Button */}
                            <button 
                              onClick={() => isCanvasOpen ? closeCanvas() : openCanvas(task)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${isCanvasOpen ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                            >
                              <FileText size={14} />
                              {isCanvasOpen ? "Close Canvas" : "Open Canvas"}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 mt-1.5">
                          {task.deadline && (
                            <div className="flex items-center gap-1.5 text-xs text-orange-400/80">
                              <Clock size={12} />
                              <span>Deadline: {new Date(task.deadline).toLocaleString()}</span>
                            </div>
                          )}
                          {task.type === 'research' && (
                            <div className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs flex items-center gap-1.5">
                              <Sparkles size={12} />
                              AI Drafted Atom
                            </div>
                          )}
                          {processingTasks.includes(task.id) && (
                            <div className="flex items-center gap-1.5 text-xs text-emerald-400 animate-pulse">
                              <Loader2 size={12} className="animate-spin" />
                              <span>Agent Working...</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Subtasks (Molecules) */}
                    <div className="mt-4 ml-8 space-y-3">
                      {task.subtasks.map(subtask => {
                        const subAssignee = teamMembers.find(m => m.id === subtask.assignee_id);
                        return (
                          <div key={subtask.id} className="flex items-center gap-3 text-zinc-400 group/subtask">
                            <GitCommit size={16} className="text-zinc-700" />
                            {editingSubtaskId === subtask.id ? (
                              <div className="flex items-center gap-2 flex-1 max-w-sm">
                                <input 
                                  autoFocus
                                  type="text" 
                                  value={editingSubtaskTitle}
                                  onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') saveSubtaskEdit(task.id, subtask.id); if (e.key === 'Escape') setEditingSubtaskId(null); }}
                                  className="w-full bg-zinc-900 border border-emerald-500/50 rounded-lg px-3 py-1 text-xs text-zinc-100 outline-none"
                                />
                                <button onClick={() => saveSubtaskEdit(task.id, subtask.id)} className="text-emerald-500 hover:text-emerald-400 p-1"><Save size={14} /></button>
                                <button onClick={() => setEditingSubtaskId(null)} className="text-zinc-500 hover:text-zinc-400 p-1"><X size={14} /></button>
                              </div>
                            ) : (
                              <>
                                <span className="text-sm flex-1">{subtask.title}</span>
                                {subAssignee && <Avatar member={subAssignee} />}
                                <div className="flex items-center gap-1 opacity-0 group-hover/subtask:opacity-100 transition-opacity">
                                  <button onClick={() => { setEditingSubtaskId(subtask.id); setEditingSubtaskTitle(subtask.title); }} className="p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors"><Edit2 size={14} /></button>
                                  <button onClick={() => deleteSubtask(task.id, subtask.id)} className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                      {task.subtasks.length === 0 && processingTasks.includes(task.id) && (
                        <div className="flex items-center gap-3 text-zinc-600 animate-pulse">
                          <GitCommit size={16} className="text-zinc-800" />
                          <span className="text-sm italic">AI drafting molecules...</span>
                        </div>
                      )}
                      
                      {/* Manual Subtask Entry */}
                      <div className="flex items-center gap-3 mt-2">
                        <GitCommit size={16} className="text-zinc-800" />
                        {addingSubtaskId === task.id ? (
                          <div className="flex items-center gap-2 flex-1 max-w-sm">
                            <input 
                              autoFocus
                              type="text" 
                              value={newSubtaskTitle}
                              onChange={(e) => setNewSubtaskTitle(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleAddSubtask(task.id); if (e.key === 'Escape') setAddingSubtaskId(null); }}
                              placeholder="Add a molecule..."
                              className="w-full bg-zinc-900 border border-emerald-500/50 rounded-lg px-3 py-1 text-xs text-zinc-100 outline-none"
                            />
                            <button onClick={() => handleAddSubtask(task.id)} className="text-emerald-500 hover:text-emerald-400 p-1"><Plus size={14} /></button>
                            <button onClick={() => setAddingSubtaskId(null)} className="text-zinc-500 hover:text-zinc-400 p-1"><X size={14} /></button>
                          </div>
                        ) : (
                          <button onClick={() => setAddingSubtaskId(task.id)} className="text-sm text-zinc-500 hover:text-emerald-500 transition-colors flex items-center gap-1.5 opacity-0 group-hover/task:opacity-100">
                            <Plus size={14} /> Add Molecule
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Agent Block (No Chat here anymore) */}
                    <AnimatePresence>
                      {task.agent_work && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                          className="mt-6 ml-8 relative"
                        >
                          <div className="absolute -left-6 top-6 w-6 h-[1px] bg-emerald-500/30"></div>
                          <GitBranch size={16} className="absolute -left-8 top-5 text-emerald-500/50" />
                          
                          <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-5 backdrop-blur-sm relative overflow-hidden cursor-pointer hover:border-emerald-500/40 transition-colors" onClick={() => openCanvas(task)}>
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <FileText size={16} className="text-emerald-400" />
                                <h4 className="text-sm font-semibold text-emerald-300">Canvas Document Preview</h4>
                              </div>
                            </div>
                            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap line-clamp-2 italic">
                              "{task.agent_work.content.substring(0, 150)}..."
                            </p>
                            <span className="block mt-3 text-xs text-emerald-500 font-medium flex items-center gap-1">
                              <Sparkles size={12} />
                              Click to open Canvas & Chat
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )})
              )}
            </div>
          </div>
          )}
        </main>

        {/* RIGHT SIDEBAR: Document Canvas & Chat */}
        <AnimatePresence>
          {activeCanvasTask && canvasTaskObject && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: "50%", opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="border-l border-zinc-800 bg-zinc-950 flex flex-col h-screen sticky top-0 right-0 shadow-2xl z-40"
            >
              {/* Header */}
              <div className="h-16 border-b border-zinc-800 px-6 flex items-center justify-between shrink-0 bg-black/50 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <FileText className="text-emerald-500" size={20} />
                  <h3 className="font-medium text-zinc-100 truncate w-64">{canvasTaskObject.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={saveCanvas} disabled={isSavingCanvas} className="flex items-center gap-2 px-4 py-1.5 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 rounded-md text-sm font-medium transition-colors disabled:opacity-50">
                    {isSavingCanvas ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Save
                  </button>
                  <button onClick={closeCanvas} className="p-1.5 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-800 transition-colors">
                    <X size={20} />
                  </button>
                </div>
              </div>
              
              {/* Top Half: Editor */}
              <div className="h-[60%] overflow-y-auto p-8 border-b border-zinc-800">
                {processingTasks.includes(canvasTaskObject.id) ? (
                  <div className="flex flex-col items-center justify-center h-full text-zinc-500 space-y-4">
                    <Loader2 size={32} className="animate-spin text-emerald-500" />
                    <p>Agent is drafting the initial document...</p>
                  </div>
                ) : (
                  <textarea
                    value={canvasContent}
                    onChange={(e) => setCanvasContent(e.target.value)}
                    placeholder="Start typing or let the Agent draft the initial content..."
                    className="w-full h-full bg-transparent text-zinc-300 resize-none outline-none leading-relaxed prose prose-invert max-w-none"
                    style={{ minHeight: "100%" }}
                  />
                )}
              </div>

              {/* Bottom Half: Chat */}
              <div className="h-[40%] bg-black/50 flex flex-col p-6">
                 <div className="flex items-center gap-2 mb-4">
                    <MessageSquare size={16} className="text-emerald-400" />
                    <h4 className="text-sm font-semibold text-emerald-300">Agent Research Assistant</h4>
                 </div>
                 
                 <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
                    {canvasTaskObject.chats.length === 0 && (
                      <p className="text-xs text-center text-zinc-500 italic mt-10">Chat started. Ask the agent a follow-up question, and paste the answer into your document above.</p>
                    )}
                    {canvasTaskObject.chats.map(msg => (
                      <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`text-sm px-4 py-3 rounded-2xl max-w-[85%] ${msg.role === 'user' ? 'bg-zinc-800 text-zinc-100' : 'bg-emerald-900/20 border border-emerald-500/20 text-emerald-100 whitespace-pre-wrap'}`}>
                          {msg.content}
                        </div>
                      </div>
                    ))}
                 </div>
                 
                 <form onSubmit={(e) => handleSendMessage(e, canvasTaskObject.id, canvasTaskObject.agent_work?.content, canvasTaskObject.chats)} className="relative shrink-0">
                    <input 
                      type="text" value={chatInputs[canvasTaskObject.id] || ""} onChange={(e) => setChatInputs(prev => ({ ...prev, [canvasTaskObject.id]: e.target.value }))}
                      placeholder="Ask the agent to research something else..."
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-4 pr-12 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-emerald-500/50 transition-colors"
                    />
                    <button type="submit" disabled={!chatInputs[canvasTaskObject.id]?.trim() || processingTasks.includes(canvasTaskObject.id)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-emerald-500 hover:text-emerald-400 disabled:opacity-50 transition-colors">
                      {processingTasks.includes(canvasTaskObject.id) ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                 </form>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
