import React, { useState, useRef, useEffect, useCallback } from 'react';
import { geminiService } from './services/geminiService';
import { Message, Notification, NotificationType } from './types';
import { IconSend, IconUpload, IconChart, IconX } from './components/Icons';
import { Loader } from './components/Loader';
import { MarketWidget } from './components/MarketWidget';
import { NotificationContainer } from './components/Notification';
import { MultiAgentPanel } from './components/MultiAgentPanel';
import { PriceAlertPanel } from './components/PriceAlertPanel';
import { ChartView } from './components/ChartView';
import { AutoAnalysis } from './components/AutoAnalysis';
import { TradeJournal } from './components/TradeJournal';
import { priceAlertService } from './services/priceAlertService';
import { TradeEntry } from './types';

const App = () => {
  const [view, setView] = useState<'auto' | 'chat' | 'agents' | 'alerts' | 'chart' | 'journal'>('auto');
  const [journalPrefill, setJournalPrefill] = useState<Partial<TradeEntry> | undefined>();
  const [alertCount, setAlertCount] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [currentSymbol, setCurrentSymbol] = useState('BTCUSDT');

  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [attachedFile, setAttachedFile] = useState<{name: string, content: string, type: 'text' | 'image', mime: string} | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addNotification = useCallback((type: NotificationType, title: string, message: string) => {
    const newNotification: Notification = {
      id: Date.now().toString() + Math.random().toString(),
      type,
      title,
      message
    };
    setNotifications(prev => [...prev, newNotification]);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  useEffect(() => {
    const refresh = () => {
      const triggered = priceAlertService.getAlerts().filter(a => a.triggered).length;
      setAlertCount(triggered);
    };
    refresh();
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, []);

  const handleAlertAutoLaunch = useCallback((symbol: string, alertLabel: string, price: number) => {
    setView('agents');
    addNotification('info', '🤖 Agent Pipeline Auto-Launched', `${alertLabel} alert on ${symbol} triggered 60-agent analysis at ${price}`);
  }, [addNotification]);

  const handleLogTrade = useCallback((prefill: Partial<TradeEntry>) => {
    setJournalPrefill(prefill);
    setView('journal');
    addNotification('success', '📓 Trade Pre-filled', 'Agent verdict loaded into journal. Review and log.');
  }, [addNotification]);

  const handleChartSendToAgents = useCallback((_symbol: string, context: string) => {
    setView('agents');
    addNotification('info', '📊 Chart Levels Sent to Agents', 'Switching to 60-agent analysis with your CRT levels pre-loaded.');
    sessionStorage.setItem('apex_chart_context', context);
  }, [addNotification]);

  useEffect(() => {
    if (view === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isProcessing, view]);

  const handleSendMessage = useCallback(async () => {
    if ((!inputValue.trim() && !attachedFile) || isProcessing) return;

    const currentFile = attachedFile;
    const currentText = inputValue;

    setInputValue('');
    setPreviewImage(null);
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    const newUserMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: currentText,
      image: currentFile?.type === 'image' ? currentFile.content : undefined,
      file: currentFile?.type === 'text' ? { name: currentFile.name, type: currentFile.mime } : undefined,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, newUserMsg]);
    setIsProcessing(true);

    try {
      let attachmentPayload = undefined;
      if (currentFile) {
        attachmentPayload = {
          type: currentFile.type,
          content: currentFile.content,
          mimeType: currentFile.mime,
          fileName: currentFile.name
        };
      }

      const responseText = await geminiService.sendMessage(currentText, attachmentPayload);

      const newModelMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, newModelMsg]);
    } catch (err) {
      console.error(err);
      addNotification('error', 'Analysis Failed', 'Connection to Apex Intelligence interrupted.');
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: "Error: Connection to Apex Intelligence interrupted. Please retry.",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsProcessing(false);
    }
  }, [inputValue, attachedFile, isProcessing, addNotification]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const processFile = (file: File) => {
    const reader = new FileReader();

    if (file.type.startsWith('image/')) {
      reader.onload = (e) => {
        const result = e.target?.result as string;
        setPreviewImage(result);
        setAttachedFile({ name: file.name, content: result, type: 'image', mime: file.type });
        addNotification('info', 'Image Attached', `${file.name} ready for analysis.`);
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = (e) => {
        const result = e.target?.result as string;
        setAttachedFile({ name: file.name, content: result, type: 'text', mime: file.type || 'text/plain' });
        addNotification('info', 'Document Attached', `${file.name} ready for processing.`);
      };
      reader.readAsText(file);
    }
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (view !== 'chat') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) processFile(blob);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [view]);

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100 font-sans selection:bg-trade-accent selection:text-white">

      <NotificationContainer notifications={notifications} onDismiss={dismissNotification} />

      {/* Sidebar */}
      <div className="hidden md:flex flex-col w-64 border-r border-gray-800 bg-gray-900/30 backdrop-blur-sm">
        <div className="p-6 border-b border-gray-800 flex items-center space-x-3">
          <div className="h-8 w-8 bg-gradient-to-tr from-trade-accent to-blue-600 rounded flex items-center justify-center shadow-lg shadow-trade-accent/20">
            <IconChart className="text-white h-5 w-5" />
          </div>
          <h1 className="font-bold text-lg tracking-wider text-gray-100">APEX<span className="text-trade-accent">.AI</span></h1>
        </div>

        <div className="p-4 flex-1 overflow-y-auto">
          <div className="mb-6">
            <div className="text-xs font-mono text-gray-500 mb-2 uppercase tracking-widest">Intelligence</div>
            <div className="space-y-1">
              <button
                onClick={() => setView('auto')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'auto'
                    ? 'bg-trade-accent/20 text-trade-accent border border-trade-accent/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">🚀</span>
                Auto Analysis
              </button>
              <button
                onClick={() => setView(view === 'chart' ? 'auto' : 'chart')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'chart'
                    ? 'bg-trade-accent/20 text-trade-accent border border-trade-accent/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">📊</span>
                {view === 'chart' ? 'Exit Chart' : 'Chart + CRT Levels'}
              </button>
              <button
                onClick={() => setView(view === 'agents' ? 'chat' : 'agents')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'agents'
                    ? 'bg-trade-accent/20 text-trade-accent border border-trade-accent/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">🤖</span>
                {view === 'agents' ? 'Exit Agent System' : '60-Agent Analysis'}
              </button>
              <button
                onClick={() => setView('chat')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'chat'
                    ? 'bg-trade-accent/20 text-trade-accent border border-trade-accent/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">💬</span>
                Apex Chat
              </button>
              <button
                onClick={() => setView('journal')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'journal'
                    ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">📓</span>
                Trade Journal
              </button>
              <button
                onClick={() => setView(view === 'alerts' ? 'auto' : 'alerts')}
                className={`w-full text-left px-3 py-2 rounded text-sm transition-colors flex items-center gap-2 ${
                  view === 'alerts'
                    ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <span className="text-base leading-none">🔔</span>
                <span className="flex-1">{view === 'alerts' ? 'Exit Alerts' : 'Price Alerts'}</span>
                {alertCount > 0 && (
                  <span className="text-[10px] bg-yellow-500 text-black font-bold px-1.5 py-0.5 rounded-full">
                    {alertCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="text-xs font-mono text-gray-500 mb-4 uppercase tracking-widest">System Status</div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm bg-gray-900/50 p-2 rounded border border-gray-800">
              <span className="flex items-center gap-2 text-emerald-400">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                Gemini API
              </span>
              <span className="text-xs text-gray-500 font-mono">ONLINE</span>
            </div>
            <div className="flex items-center justify-between text-sm bg-gray-900/50 p-2 rounded border border-gray-800">
              <span className="flex items-center gap-2 text-trade-accent">
                <div className="w-2 h-2 rounded-full bg-trade-accent animate-pulse"></div>
                60-Agent System
              </span>
              <span className="text-xs text-gray-500 font-mono">READY</span>
            </div>
            <div className="flex items-center justify-between text-sm bg-gray-900/50 p-2 rounded border border-gray-800">
              <span className="flex items-center gap-2 text-purple-400">
                <div className="w-2 h-2 rounded-full bg-purple-500 animate-pulse"></div>
                CRT Protocol
              </span>
              <span className="text-xs text-gray-500 font-mono">ACTIVE</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col relative bg-gradient-to-b from-gray-950 to-gray-900">

        {/* Mobile Header */}
        <div className="md:hidden p-4 border-b border-gray-800 flex items-center justify-between bg-gray-900/80 backdrop-blur">
          <div className="flex items-center gap-2">
            <IconChart className="text-trade-accent h-6 w-6" />
            <span className="font-bold">APEX.AI</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setView('auto')}
              className={`text-xs font-mono ${view === 'auto' ? 'text-trade-accent' : 'text-gray-400'}`}
            >
              🚀
            </button>
            <button
              onClick={() => setView(view === 'chart' ? 'chat' : 'chart')}
              className={`text-xs font-mono ${view === 'chart' ? 'text-trade-accent' : 'text-gray-400'}`}
            >
              📊
            </button>
            <button
              onClick={() => setView(view === 'agents' ? 'chat' : 'agents')}
              className={`text-xs font-mono ${view === 'agents' ? 'text-trade-accent' : 'text-gray-400'}`}
            >
              🤖
            </button>
            <button
              onClick={() => setView('journal')}
              className={`text-xs font-mono ${view === 'journal' ? 'text-purple-400' : 'text-gray-400'}`}
            >
              📓
            </button>
            <button
              onClick={() => setView(view === 'alerts' ? 'chat' : 'alerts')}
              className={`text-xs font-mono relative ${view === 'alerts' ? 'text-yellow-400' : 'text-gray-400'}`}
            >
              🔔
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[8px] bg-yellow-500 text-black font-bold w-3.5 h-3.5 rounded-full flex items-center justify-center">
                  {alertCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {view === 'auto' ? (
          <AutoAnalysis onNotification={addNotification} onLogTrade={handleLogTrade} />
        ) : view === 'agents' ? (
          <MultiAgentPanel onNotification={addNotification} />
        ) : view === 'alerts' ? (
          <PriceAlertPanel onNotification={addNotification} onAutoLaunchAgents={handleAlertAutoLaunch} />
        ) : view === 'journal' ? (
          <TradeJournal onNotification={addNotification} prefill={journalPrefill} />
        ) : view === 'chart' ? (
          <ChartView
            initialSymbol={currentSymbol.includes('USDT') ? currentSymbol : 'XAUUSD'}
            onNotification={addNotification}
            onSendToAgents={handleChartSendToAgents}
          />
        ) : (
          <>
            <MarketWidget
              onNotification={addNotification}
              onSymbolSelect={setCurrentSymbol}
              currentSymbol={currentSymbol}
            />

            <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center opacity-50 select-none">
                  <div className="text-5xl mb-4">💬</div>
                  <div className="text-lg font-bold text-gray-400">Apex Chat</div>
                  <div className="text-sm text-gray-600 mt-1">Ask anything about markets, CRT, or upload a chart image.</div>
                </div>
              )}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[85%] md:max-w-[75%] space-y-2 ${msg.role === 'user' ? 'items-end' : 'items-start'} flex flex-col`}>

                    {msg.image && (
                      <div className="rounded-lg overflow-hidden border border-gray-700 shadow-xl max-w-sm">
                        <img src={msg.image} alt="User Upload" className="w-full h-auto" />
                      </div>
                    )}

                    {msg.file && (
                      <div className="flex items-center space-x-2 bg-gray-800/50 border border-gray-700 rounded-lg p-3 max-w-xs">
                        <div className="p-2 bg-gray-700 rounded text-trade-accent">
                          <IconUpload className="w-5 h-5" />
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-sm text-gray-200 truncate font-mono">{msg.file.name}</p>
                          <p className="text-xs text-gray-500">File uploaded</p>
                        </div>
                      </div>
                    )}

                    {msg.text && (
                      <div
                        className={`
                          p-4 rounded-xl text-sm md:text-base leading-relaxed whitespace-pre-wrap shadow-lg
                          ${msg.role === 'user'
                            ? 'bg-blue-600 text-white rounded-br-none'
                            : 'bg-gray-800/80 border border-gray-700 text-gray-200 rounded-bl-none'}
                        `}
                      >
                        {msg.role === 'model' && (
                          <div className="flex items-center gap-2 mb-2 pb-2 border-b border-gray-700/50">
                            <span className="text-trade-accent text-xs">⚡</span>
                            <span className="text-xs font-mono text-trade-accent tracking-widest uppercase">Apex Intelligence</span>
                          </div>
                        )}
                        {msg.text}
                      </div>
                    )}
                    <span className="text-xs text-gray-500 font-mono">
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}

              {isProcessing && <Loader />}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 md:p-6 bg-gray-900/50 backdrop-blur-md border-t border-gray-800">
              <div className="max-w-4xl mx-auto">

                {(previewImage || attachedFile) && (
                  <div className="mb-4 relative inline-block">
                    <div className="relative rounded-lg overflow-hidden border border-trade-accent shadow-lg group bg-gray-900">
                      {previewImage ? (
                        <img src={previewImage} alt="Preview" className="h-24 w-auto object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                      ) : (
                        <div className="h-24 w-32 flex flex-col items-center justify-center p-2 text-center">
                          <IconUpload className="w-8 h-8 text-trade-accent mb-2" />
                          <span className="text-xs text-gray-300 truncate w-full">{attachedFile?.name}</span>
                        </div>
                      )}
                      <button
                        onClick={() => { setPreviewImage(null); setAttachedFile(null); }}
                        className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-1 hover:bg-red-500 transition-colors"
                      >
                        <IconX className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="text-xs text-trade-accent mt-1 font-mono">{previewImage ? 'Image' : 'File'} attached</div>
                  </div>
                )}

                <div className="flex items-end gap-3 bg-gray-950 p-2 rounded-xl border border-gray-800 shadow-inner focus-within:border-trade-accent/50 focus-within:ring-1 focus-within:ring-trade-accent/50 transition-all">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 text-gray-400 hover:text-trade-accent hover:bg-gray-900 rounded-lg transition-colors"
                    title="Upload Chart or Data File"
                  >
                    <IconUpload />
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    className="hidden"
                    accept="image/*,text/*,.csv,.json"
                  />

                  <textarea
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask Apex to analyze markets or uploaded data..."
                    className="flex-1 bg-transparent text-gray-100 placeholder-gray-500 focus:outline-none resize-none py-3 max-h-32 min-h-[48px]"
                    rows={1}
                    style={{ height: 'auto', minHeight: '48px' }}
                    onInput={(e) => {
                      const target = e.target as HTMLTextAreaElement;
                      target.style.height = 'auto';
                      target.style.height = `${Math.min(target.scrollHeight, 150)}px`;
                    }}
                  />

                  <button
                    onClick={handleSendMessage}
                    disabled={(!inputValue.trim() && !attachedFile) || isProcessing}
                    className={`
                      p-3 rounded-lg flex items-center justify-center transition-all duration-200
                      ${(!inputValue.trim() && !attachedFile) || isProcessing
                        ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
                        : 'bg-trade-accent text-gray-950 hover:bg-cyan-400 shadow-lg shadow-cyan-500/20'}
                    `}
                  >
                    <IconSend />
                  </button>
                </div>
                <p className="text-center text-xs text-gray-600 mt-2 font-mono">
                  Apex AI can make mistakes. Consider risks before trading.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default App;
