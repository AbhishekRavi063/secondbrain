"use client";

import { useState } from "react";
import { Moon } from "lucide-react";

type View = "home" | "writing" | "map";

type Phase = {
  id: number;
  title: string;
  description: string;
};

type Project = {
  id: string;
  title: string;
  tag: string;
  createdAt: Date;
  phases: Phase[];
};

export default function Home() {
  const [currentView, setCurrentView] = useState<View>("home");
  
  // App State
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phaseNum, setPhaseNum] = useState(1);

  // Helpers
  const activeProject = projects.find(p => p.id === activeProjectId);

  const startNewProject = () => {
    setActiveProjectId(null);
    setTitle("");
    setDescription("");
    setPhaseNum(1);
    setCurrentView("writing");
  };

  const openPhaseEditor = (projectId: string, pNum: number) => {
    setActiveProjectId(projectId);
    setPhaseNum(pNum);
    
    const project = projects.find(p => p.id === projectId);
    const existingPhase = project?.phases.find(ph => ph.id === pNum);
    
    if (existingPhase) {
      setTitle(existingPhase.title);
      setDescription(existingPhase.description);
    } else {
      setTitle("");
      setDescription("");
    }
    
    setCurrentView("writing");
  };

  const saveNote = () => {
    if (!title && !description) {
      setCurrentView(activeProjectId ? "map" : "home");
      return;
    }

    if (activeProjectId) {
      setProjects(projects.map(p => {
        if (p.id === activeProjectId) {
          const existingPhaseIndex = p.phases.findIndex(ph => ph.id === phaseNum);
          let newPhases = [...p.phases];
          if (existingPhaseIndex >= 0) {
            newPhases[existingPhaseIndex] = { id: phaseNum, title, description };
          } else {
            newPhases.push({ id: phaseNum, title, description });
          }
          return { ...p, phases: newPhases };
        }
        return p;
      }));
      setCurrentView("map");
    } else {
      const newProject: Project = {
        id: Math.random().toString(),
        title: title || "Untitled Note",
        tag: "Atomic Note",
        createdAt: new Date(),
        phases: [{ id: phaseNum, title, description }]
      };
      setProjects([...projects, newProject]);
      setCurrentView("home");
    }
  };

  const openProjectMap = (id: string) => {
    setActiveProjectId(id);
    setCurrentView("map");
  };

  const formatDate = (date?: Date) => {
    const d = date || new Date();
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + 
           d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  };

  // Folder SVG Component
  const FolderIcon = () => (
    <svg width="100" height="80" viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto drop-shadow-md">
      <path d="M0 10C0 4.47715 4.47715 0 10 0H35C38.6 0 41.8 1.9 43.6 5L48.4 13H90C95.5228 13 100 17.4772 100 23V70C100 75.5228 95.5228 80 90 80H10C4.47715 80 0 75.5228 0 70V10Z" fill="#2d2d2d"/>
      <path d="M0 25C0 22.2386 2.23858 20 5 20H95C97.7614 20 100 22.2386 100 25V70C100 75.5228 95.5228 80 90 80H10C4.47715 80 0 75.5228 0 70V25Z" fill="#1c1c1c"/>
      <path d="M20 28H80V32H20V28Z" fill="#fdfcf5" fillOpacity="0.8"/>
    </svg>
  );

  return (
    <main className="min-h-screen max-w-md mx-auto bg-[#fdfcf5] relative shadow-2xl overflow-hidden border border-gray-100 sm:rounded-[40px] sm:my-8 h-[100dvh]">
      {/* Fake Status Bar */}
      <div className="flex justify-between items-center px-6 pt-4 pb-2 text-xs text-gray-500 font-sans tracking-wide">
        <span>9:41</span>
        <div className="flex items-center gap-1">
          <span>100</span>
          <div className="w-5 h-3 border border-gray-400 rounded-[3px] p-[1px]">
            <div className="bg-green-400 h-full w-[90%] rounded-[1px]" />
          </div>
        </div>
      </div>

      {currentView === "home" && (
        <div className="px-8 pt-8 h-full flex flex-col pb-10 overflow-y-auto">
          <div 
            onClick={startNewProject}
            className="flex-shrink-0 flex items-center justify-center cursor-pointer py-12 transition-opacity hover:opacity-70"
          >
            <h1 className="text-4xl text-gray-500 opacity-70">
              Just Start writing...
            </h1>
          </div>

          <div className="flex-1 flex flex-col items-center gap-8 mt-4">
            {projects.map((project) => (
              <div 
                key={project.id} 
                onClick={() => openProjectMap(project.id)}
                className="w-48 relative cursor-pointer group transform transition-transform hover:scale-105"
              >
                <FolderIcon />
                <div className="absolute bottom-6 left-6 right-6 text-[#fdfcf5] font-sans">
                  <div className="font-bold text-sm truncate">{project.title}</div>
                  <div className="text-xs opacity-70">{project.phases.length} File{project.phases.length > 1 ? 's' : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {currentView === "writing" && (
        <div className="px-6 pt-4 h-full relative flex flex-col">
          <div className="text-xs text-gray-400 mb-6">{formatDate()}</div>

          <textarea
            placeholder="What is the one idea you learned?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="text-4xl text-gray-800 bg-transparent border-none outline-none placeholder:text-gray-400 mb-4 resize-none min-h-[120px]"
          />
          
          <div className="flex mb-8">
            <span className="px-3 py-1 bg-red-100 text-red-400 rounded-md text-sm">
              {activeProjectId ? `Phase ${phaseNum}` : "Atomic Note"}
            </span>
          </div>

          <textarea
            placeholder="Explain it in your own words..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1 text-xl text-gray-500 bg-transparent border-none outline-none placeholder:text-gray-400 resize-none pb-24"
          />

          <button
            onClick={saveNote}
            className={`absolute bottom-8 right-6 z-10 w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-colors border-2 border-gray-800 ${
              title || description ? 'bg-gray-800 text-white' : 'bg-transparent text-gray-800'
            }`}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </button>
        </div>
      )}

      {currentView === "map" && activeProject && (
        <div className="px-6 pt-4 h-full relative flex flex-col">
          <div className="flex justify-between items-start mb-6">
            <div className="text-xs text-gray-400 mt-2">{formatDate(activeProject.createdAt)}</div>
            <Moon className="w-6 h-6 text-gray-800 opacity-60" strokeWidth={1.5} />
          </div>

          <h2 className="text-4xl text-gray-800 mb-4">{activeProject.title}</h2>
          
          <div className="flex mb-12">
            <span className="px-3 py-1 bg-[#ffbfa8] text-[#c95932] rounded-md text-sm font-sans tracking-wide">
              {activeProject.tag}
            </span>
          </div>

          <div className="flex flex-col gap-y-10 items-start pl-8 overflow-y-auto pb-24">
            {[1, 2, 3, 4, 5, 6].map((pNum) => {
              const hasData = activeProject.phases.some(p => p.id === pNum);
              return (
                <div
                  key={pNum}
                  onClick={() => openPhaseEditor(activeProject.id, pNum)}
                  className="flex flex-col items-center group cursor-pointer"
                >
                  <div className={`w-14 h-12 rounded-[45%] border-[2px] flex items-center justify-center relative transition-transform hover:scale-110 ${
                    hasData ? "border-gray-800" : "border-gray-300 opacity-60"
                  }`}>
                    <div className={`absolute -right-2 -bottom-2 w-4 h-4 border-b-2 border-r-2 rounded-br-lg ${
                      hasData ? "border-gray-800" : "border-gray-300"
                    }`} style={{transform: "rotate(45deg)"}} />
                  </div>
                  <span className={`text-sm mt-2 ${hasData ? "text-gray-800" : "text-gray-400"}`}>
                    Phase {pNum}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Back button */}
          <button
            onClick={() => setCurrentView("home")}
            className="absolute bottom-8 right-6 z-10 w-14 h-14 bg-gray-200 text-gray-800 rounded-full flex items-center justify-center shadow-lg hover:bg-gray-300 transition-colors"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        </div>
      )}
    </main>
  );
}
