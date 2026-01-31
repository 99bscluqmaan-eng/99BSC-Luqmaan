import React, { useState, useEffect, useRef } from 'react';
import { User } from '../types';
import { userService } from '../services/userService';
import { IconCheck, IconX, IconAlert, IconCpu, IconDatabase, IconDownload, IconUpload, IconTrash } from './Icons';

interface AdminDashboardProps {
  currentUser: User;
  onClose: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ currentUser, onClose }) => {
  const [users, setUsers] = useState<User[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = () => {
    setUsers(userService.getAllUsers());
  };

  const handleApprove = (email: string) => {
    userService.updateUserStatus(email, 'active');
    loadUsers();
  };

  const handleReject = (email: string) => {
    userService.updateUserStatus(email, 'rejected');
    loadUsers();
  };

  const handleDelete = (email: string) => {
    if (window.confirm(`Are you sure you want to delete user ${email}?`)) {
      userService.deleteUser(email);
      loadUsers();
    }
  };

  const handleBackup = () => {
    const json = userService.getDatabaseJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apex_users_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const result = userService.restoreDatabase(content);
      if (result.success) {
        alert(result.message);
        loadUsers();
      } else {
        alert('Error: ' + result.message);
      }
    };
    reader.readAsText(file);
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFactoryReset = () => {
    const confirm1 = window.confirm("WARNING: This will delete ALL registered users and reset the database to factory defaults.");
    if (confirm1) {
      const confirm2 = window.confirm("Are you absolutely sure? This action cannot be undone.");
      if (confirm2) {
        userService.factoryReset();
        loadUsers();
        alert("System Reset Complete.");
      }
    }
  };

  return (
    <div className="flex-1 bg-gray-950 p-6 overflow-y-auto">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between mb-8 border-b border-gray-800 pb-6">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-3">
              <IconCpu className="text-trade-accent" />
              SYSTEM ADMINISTRATION
            </h2>
            <p className="text-gray-400 mt-1 font-mono text-sm">User Access Control & Security Database</p>
          </div>
          <button 
            onClick={onClose}
            className="px-4 py-2 rounded border border-gray-700 hover:bg-gray-800 text-gray-300 transition-colors"
          >
            Return to Terminal
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gray-900/50 border border-gray-800 p-4 rounded-lg">
            <div className="text-xs text-gray-500 font-mono uppercase">Total Users</div>
            <div className="text-2xl font-bold text-white mt-1">{users.length}</div>
          </div>
          <div className="bg-gray-900/50 border border-gray-800 p-4 rounded-lg">
            <div className="text-xs text-gray-500 font-mono uppercase">Pending Approval</div>
            <div className="text-2xl font-bold text-yellow-400 mt-1">
              {users.filter(u => u.status === 'pending').length}
            </div>
          </div>
          <div className="bg-gray-900/50 border border-gray-800 p-4 rounded-lg">
            <div className="text-xs text-gray-500 font-mono uppercase">Active Operators</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {users.filter(u => u.status === 'active').length}
            </div>
          </div>
        </div>

        {/* Users Table */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden shadow-xl mb-8">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-800/50 border-b border-gray-800 text-xs font-mono text-gray-400 uppercase tracking-wider">
                  <th className="p-4">Operator</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Joined</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {users.map((user) => (
                  <tr key={user.email} className="hover:bg-gray-800/30 transition-colors">
                    <td className="p-4">
                      <div>
                        <div className="font-medium text-white">{user.name}</div>
                        <div className="text-sm text-gray-500 font-mono">{user.email}</div>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`text-xs px-2 py-1 rounded font-mono border ${
                        user.role === 'admin' 
                          ? 'border-purple-500/30 bg-purple-500/10 text-purple-400' 
                          : 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                      }`}>
                        {user.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-gray-400">
                      {new Date(user.joinedAt).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      <span className={`flex items-center gap-2 text-sm ${
                        user.status === 'active' ? 'text-emerald-400' :
                        user.status === 'pending' ? 'text-yellow-400' : 'text-red-400'
                      }`}>
                        <span className={`h-2 w-2 rounded-full ${
                          user.status === 'active' ? 'bg-emerald-500' :
                          user.status === 'pending' ? 'bg-yellow-500 animate-pulse' : 'bg-red-500'
                        }`}></span>
                        {user.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {user.role !== 'admin' && (
                        <div className="flex justify-end gap-2">
                          {user.status === 'pending' && (
                            <button 
                              onClick={() => handleApprove(user.email)}
                              className="p-1.5 rounded hover:bg-emerald-500/20 text-emerald-400 border border-transparent hover:border-emerald-500/30 transition-all"
                              title="Approve User"
                            >
                              <IconCheck className="w-4 h-4" />
                            </button>
                          )}
                          {user.status !== 'rejected' && (
                            <button 
                              onClick={() => handleReject(user.email)}
                              className="p-1.5 rounded hover:bg-red-500/20 text-red-400 border border-transparent hover:border-red-500/30 transition-all"
                              title="Block User"
                            >
                              <IconAlert className="w-4 h-4" />
                            </button>
                          )}
                          <button 
                            onClick={() => handleDelete(user.email)}
                            className="p-1.5 rounded hover:bg-gray-700 text-gray-400 hover:text-white border border-transparent hover:border-gray-600 transition-all"
                            title="Delete User"
                          >
                            <IconX className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Database Management */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
            <IconDatabase className="text-gray-400" />
            Database Operations
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            <button 
              onClick={handleBackup}
              className="flex items-center justify-center gap-2 p-4 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 transition-all"
            >
              <IconDownload className="w-5 h-5" />
              <div>
                <div className="font-bold text-sm">Backup Data</div>
                <div className="text-xs text-gray-500">Download .JSON</div>
              </div>
            </button>

            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 p-4 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 transition-all"
            >
              <IconUpload className="w-5 h-5" />
              <div>
                <div className="font-bold text-sm">Restore Data</div>
                <div className="text-xs text-gray-500">Upload .JSON</div>
              </div>
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleRestore} 
              accept=".json" 
              className="hidden" 
            />

            <button 
              onClick={handleFactoryReset}
              className="flex items-center justify-center gap-2 p-4 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:text-red-300 transition-all"
            >
              <IconTrash className="w-5 h-5" />
              <div>
                <div className="font-bold text-sm">Factory Reset</div>
                <div className="text-xs text-red-500/70">Wipe All Users</div>
              </div>
            </button>

          </div>
        </div>

      </div>
    </div>
  );
};