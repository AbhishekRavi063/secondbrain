"use client";

import { useState } from "react";
import { Send, Image as ImageIcon, Mic } from "lucide-react";
import { motion } from "framer-motion";

interface CaptureInputProps {
  onCapture: (content: string) => void;
  placeholder?: string;
}

export default function CaptureInput({ onCapture, placeholder = "What's on your mind? Drop text, links, or ideas..." }: CaptureInputProps) {
  const [content, setContent] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (content.trim()) {
      onCapture(content);
      setContent("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <motion.form 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative w-full max-w-2xl mx-auto"
      onSubmit={handleSubmit}
    >
      <div className="relative flex items-center bg-zinc-900 border border-zinc-800 rounded-3xl p-2 shadow-2xl transition-all focus-within:ring-2 focus-within:ring-emerald-500/50 focus-within:border-emerald-500">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full bg-transparent text-zinc-100 placeholder:text-zinc-500 resize-none outline-none py-3 px-4 min-h-[56px] max-h-[200px]"
          rows={1}
          autoFocus
        />
        
        <div className="flex items-center gap-2 pr-2">
          <button type="button" className="p-2 text-zinc-400 hover:text-zinc-100 transition-colors rounded-full hover:bg-zinc-800">
            <ImageIcon size={20} />
          </button>
          <button type="button" className="p-2 text-zinc-400 hover:text-zinc-100 transition-colors rounded-full hover:bg-zinc-800">
            <Mic size={20} />
          </button>
          <button 
            type="submit" 
            disabled={!content.trim()}
            className="p-2 bg-emerald-600 text-white rounded-full hover:bg-emerald-500 disabled:opacity-50 disabled:hover:bg-emerald-600 transition-colors"
          >
            <Send size={20} className="ml-0.5" />
          </button>
        </div>
      </div>
    </motion.form>
  );
}
