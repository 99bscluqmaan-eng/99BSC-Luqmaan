import React, { useState, useEffect } from 'react';
import { User } from '../types';
import { IconChart, IconCpu } from './Icons';
import { userService } from '../services/userService';

interface AuthFormProps {
  onLogin: (user: User) => void;
}

export const AuthForm: React.FC<AuthFormProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Background animation effect
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);

    // Simulate system processing delay for effect
    await new Promise(r => setTimeout(r, 800));

    if (!email || !password || (!isLogin && !name)) {
      setError('ACCESS DENIED: Missing required credentials.');
      setIsLoading(false);
      return;
    }

    if (password.length < 6) {
      setError('SECURITY ALERT: Password insufficient length.');
      setIsLoading(false);
      return;
    }

    if (isLogin) {
      const result = userService.login(email, password);
      if (result.success && result.user) {
        onLogin(result.user);
      } else {
        setError(`ACCESS DENIED: ${result.message}`);
      }
    } else {
      const result = userService.register(email, name, password);
      if (result.success) {
        setSuccessMsg('IDENTITY VERIFIED. Status: Pending Admin Approval.');
        setTimeout(() => setIsLogin(true), 2500);
      } else {
        setError(`REGISTRATION FAILED: ${result.message}`);
      }
    }
    setIsLoading(false);
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-black overflow-hidden font-sans">
      
      {/* Dynamic Background */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,_rgba(6,182,212,0.15),transparent_70%)]"></div>
        {/* Moving spotlight based on mouse */}
        <div 
          className="absolute w-[800px] h-[800px] bg-blue-900/20 rounded-full blur-[120px] pointer-events-none transition-transform duration-75 ease-out"
          style={{ 
            left: mousePos.x - 400, 
            top: mousePos.y - 400,
          }}
        />
        {/* Grid Pattern */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:50px_50px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,black_40%,transparent_100%)]"></div>
      </div>

      {/* Main Card */}
      <div className="relative z-10 w-full max-w-[480px] p-1">
        
        {/* Decorative borders */}
        <div className="absolute -top-10 -left-10 w-24 h-24 border-t-2 border-l-2 border-trade-accent/30 rounded-tl-3xl"></div>
        <div className="absolute -bottom-10 -right-10 w-24 h-24 border-b-2 border-r-2 border-trade-accent/30 rounded-br-3xl"></div>

        <div className="bg-gray-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl relative overflow-hidden group">
          
          {/* Scanning Line Animation */}
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-trade-accent to-transparent opacity-50 animate-[scan_3s_ease-in-out_infinite]"></div>

          {/* Header */}
          <div className="text-center mb-10">
            <div className="inline-flex items-center justify-center p-3 mb-4 rounded-xl bg-gradient-to-b from-gray-800 to-black border border-gray-700 shadow-lg shadow-trade-accent/10 relative">
              <div className="absolute inset-0 bg-trade-accent/20 blur-md rounded-xl animate-pulse"></div>
              <IconChart className="text-trade-accent h-8 w-8 relative z-10" />
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-white mb-1">
              APEX<span className="text-trade-accent">.AI</span>
            </h1>
            <p className="text-xs font-mono text-gray-400 tracking-[0.2em] uppercase">
              Advanced Market Intelligence
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6 relative">
            
            {!isLogin && (
              <div className="group">
                <label className="block text-[10px] font-mono text-trade-accent mb-1 uppercase tracking-wider ml-1">Operator Identity</label>
                <div className="relative">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-black/40 border border-gray-700 rounded-lg px-4 py-3 text-white placeholder-gray-600 focus:border-trade-accent focus:bg-black/60 focus:ring-1 focus:ring-trade-accent outline-none transition-all font-mono text-sm"
                    placeholder="ENTER FULL NAME"
                  />
                  <div className="absolute right-3 top-3.5 text-gray-600">
                    <IconCpu className="w-4 h-4" />
                  </div>
                </div>
              </div>
            )}

            <div className="group">
              <label className="block text-[10px] font-mono text-trade-accent mb-1 uppercase tracking-wider ml-1">Access ID</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-black/40 border border-gray-700 rounded-lg px-4 py-3 text-white placeholder-gray-600 focus:border-trade-accent focus:bg-black/60 focus:ring-1 focus:ring-trade-accent outline-none transition-all font-mono text-sm"
                placeholder="USER@APEX.AI"
              />
            </div>

            <div className="group">
              <label className="block text-[10px] font-mono text-trade-accent mb-1 uppercase tracking-wider ml-1">Security Key</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-black/40 border border-gray-700 rounded-lg px-4 py-3 text-white placeholder-gray-600 focus:border-trade-accent focus:bg-black/60 focus:ring-1 focus:ring-trade-accent outline-none transition-all font-mono text-sm"
                placeholder="••••••••••••"
              />
            </div>

            {/* Status Messages */}
            <div className="min-h-[24px]">
              {error && (
                <div className="text-red-400 text-xs font-mono bg-red-950/30 border border-red-500/30 p-2 rounded flex items-center gap-2 animate-shake">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping"></span>
                  {error}
                </div>
              )}
              {successMsg && (
                <div className="text-emerald-400 text-xs font-mono bg-emerald-950/30 border border-emerald-500/30 p-2 rounded flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                  {successMsg}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className={`
                w-full relative overflow-hidden group/btn bg-white text-black font-bold py-3.5 rounded-lg transition-all duration-300
                ${isLoading ? 'opacity-70 cursor-wait' : 'hover:scale-[1.01] hover:shadow-[0_0_20px_rgba(255,255,255,0.3)]'}
              `}
            >
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-gray-200 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-700 ease-in-out"></div>
              <span className="relative flex items-center justify-center gap-2 tracking-widest text-sm">
                {isLoading ? 'ESTABLISHING UPLINK...' : (isLogin ? 'INITIATE SEQUENCE' : 'REQUEST ACCESS')}
              </span>
            </button>
          </form>

          <div className="mt-8 flex justify-between items-center border-t border-gray-800 pt-4">
            <button
              onClick={() => { setIsLogin(!isLogin); setError(''); setSuccessMsg(''); }}
              className="text-xs text-gray-500 hover:text-trade-accent transition-colors font-mono"
            >
              {isLogin ? "[ CREATE NEW ID ]" : "[ RETURN TO LOGIN ]"}
            </button>
            <div className="text-[10px] text-gray-600 font-mono">
              V.3.0.1 STABLE
            </div>
          </div>
          
        </div>
      </div>
      
      <style>{`
        @keyframes scan {
          0% { top: 0%; opacity: 0; }
          10% { opacity: 0.5; }
          90% { opacity: 0.5; }
          100% { top: 100%; opacity: 0; }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-2px); }
          75% { transform: translateX(2px); }
        }
      `}</style>
    </div>
  );
};