import React, { useState, useRef, useEffect } from 'react';
import { VideoKnowledge } from '../types';
import { videoKnowledgeStore, extractKnowledgeFromVideo } from '../services/multiAgentService';
import { IconUpload, IconX, IconCpu } from './Icons';

interface VideoKnowledgeIngestorProps {
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
}

export const VideoKnowledgeIngestor: React.FC<VideoKnowledgeIngestorProps> = ({ onNotification }) => {
  const [videos, setVideos] = useState<VideoKnowledge[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingFile, setProcessingFile] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteName, setPasteName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVideos(videoKnowledgeStore.getAll());
  }, []);

  const processTranscript = async (text: string, fileName: string) => {
    if (!text.trim()) return;
    setIsProcessing(true);
    setProcessingFile(fileName);
    onNotification('info', 'Processing Script', `Extracting knowledge from "${fileName}"...`);

    try {
      const knowledge = await extractKnowledgeFromVideo(text, fileName);
      setVideos(videoKnowledgeStore.getAll());
      onNotification('success', 'Knowledge Extracted', `"${fileName}" — knowledge distributed to ${knowledge.applicableAgents.length} agents.`);
    } catch {
      onNotification('error', 'Extraction Failed', `Could not process "${fileName}".`);
    } finally {
      setIsProcessing(false);
      setProcessingFile('');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      processTranscript(text, file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePaste = async () => {
    if (!pasteText.trim()) return;
    const name = pasteName.trim() || `Script-${Date.now()}.txt`;
    await processTranscript(pasteText, name);
    setPasteText('');
    setPasteName('');
    setPasteMode(false);
  };

  const handleRemove = (id: string) => {
    videoKnowledgeStore.remove(id);
    setVideos(videoKnowledgeStore.getAll());
    onNotification('info', 'Knowledge Removed', 'Script removed from agent knowledge base.');
  };

  const handleClearAll = () => {
    videoKnowledgeStore.clearAll();
    setVideos([]);
    onNotification('info', 'Knowledge Cleared', 'All video/script knowledge removed from agents.');
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-gray-300 font-mono uppercase tracking-wider flex items-center gap-2">
            <span>🎬</span> Video & Script Knowledge
          </div>
          <div className="text-[10px] text-gray-500 mt-0.5">
            Upload video transcripts or scripts — agents extract and learn the knowledge
          </div>
        </div>
        {videos.length > 0 && (
          <button
            onClick={handleClearAll}
            className="text-[9px] text-red-400 font-mono border border-red-500/20 px-2 py-1 rounded hover:border-red-500/40 transition-colors"
          >
            CLEAR ALL
          </button>
        )}
      </div>

      {/* Processing indicator */}
      {isProcessing && (
        <div className="flex items-center gap-3 bg-trade-accent/10 border border-trade-accent/30 rounded-lg p-3">
          <div className="w-4 h-4 border-2 border-trade-accent/30 border-t-trade-accent rounded-full animate-spin flex-shrink-0" />
          <div>
            <div className="text-xs text-trade-accent font-mono">EXTRACTING KNOWLEDGE</div>
            <div className="text-[10px] text-gray-400">{processingFile}</div>
          </div>
        </div>
      )}

      {/* Upload buttons */}
      {!isProcessing && (
        <div className="flex gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-xs text-gray-300 hover:border-trade-accent/50 hover:text-trade-accent transition-all font-mono"
          >
            <IconUpload className="w-3.5 h-3.5" />
            UPLOAD FILE
          </button>
          <button
            onClick={() => setPasteMode(!pasteMode)}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 border rounded-lg text-xs transition-all font-mono ${
              pasteMode
                ? 'bg-trade-accent/20 border-trade-accent/50 text-trade-accent'
                : 'bg-gray-900 border-gray-700 text-gray-300 hover:border-trade-accent/50 hover:text-trade-accent'
            }`}
          >
            <IconCpu className="w-3.5 h-3.5" />
            PASTE SCRIPT
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.srt,.vtt,.json,.csv,.py,.js,.ts"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>
      )}

      {/* Paste mode */}
      {pasteMode && !isProcessing && (
        <div className="bg-gray-900/80 border border-gray-700 rounded-lg p-3 space-y-2">
          <input
            value={pasteName}
            onChange={(e) => setPasteName(e.target.value)}
            placeholder="Script name (optional)"
            className="w-full text-xs bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
          />
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste your video transcript, trading script, or any knowledge here..."
            className="w-full text-xs bg-gray-950 border border-gray-700 rounded px-2 py-2 text-gray-200 font-mono resize-none h-32 focus:outline-none focus:border-trade-accent/50 leading-relaxed"
          />
          <div className="flex gap-2">
            <button
              onClick={handlePaste}
              disabled={!pasteText.trim()}
              className="flex-1 text-xs font-mono py-1.5 bg-trade-accent/20 text-trade-accent border border-trade-accent/40 rounded hover:bg-trade-accent/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              EXTRACT KNOWLEDGE
            </button>
            <button
              onClick={() => { setPasteMode(false); setPasteText(''); setPasteName(''); }}
              className="px-3 text-xs text-gray-400 border border-gray-700 rounded hover:border-gray-600 transition-colors"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* Loaded videos */}
      {videos.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">
            {videos.length} script{videos.length !== 1 ? 's' : ''} loaded into agents
          </div>
          {videos.map((v) => (
            <div key={v.id} className="bg-gray-900/60 border border-emerald-500/20 rounded-lg overflow-hidden">
              <div
                className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-gray-800/30 transition-colors"
                onClick={() => setExpandedId(expandedId === v.id ? null : v.id)}
              >
                <span className="text-sm">🎬</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-gray-200 font-mono truncate">{v.fileName}</div>
                  <div className="text-[9px] text-gray-500">
                    {new Date(v.uploadedAt).toLocaleDateString()} · {v.applicableAgents.length} agents updated
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemove(v.id); }}
                    className="text-gray-500 hover:text-red-400 transition-colors p-0.5"
                  >
                    <IconX className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {expandedId === v.id && (
                <div className="border-t border-gray-800 px-3 py-2">
                  <div className="text-[10px] text-gray-500 font-mono uppercase mb-1">Extracted Knowledge</div>
                  <pre className="text-[10px] text-gray-400 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
                    {v.extractedKnowledge}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {videos.length === 0 && !isProcessing && !pasteMode && (
        <div className="text-center py-4 text-gray-600 text-xs font-mono">
          No scripts loaded. Upload a video transcript or paste a script above.
        </div>
      )}
    </div>
  );
};
