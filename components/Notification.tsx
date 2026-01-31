import React, { useEffect } from 'react';
import { Notification as NotificationInterface, NotificationType } from '../types';
import { IconX, IconCheck, IconAlert, IconBell } from './Icons';

interface NotificationProps {
  notification: NotificationInterface;
  onDismiss: (id: string) => void;
}

const NotificationItem: React.FC<NotificationProps> = ({ notification, onDismiss }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(notification.id);
    }, 5000);

    return () => clearTimeout(timer);
  }, [notification.id, onDismiss]);

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case 'success': return <IconCheck className="text-emerald-400" />;
      case 'error': return <IconAlert className="text-red-400" />;
      case 'warning': return <IconAlert className="text-yellow-400" />;
      case 'market': return <IconBell className="text-trade-accent" />;
      default: return <IconBell className="text-blue-400" />;
    }
  };

  const getStyles = (type: NotificationType) => {
    switch (type) {
      case 'success': return 'border-emerald-500/20 bg-emerald-500/5';
      case 'error': return 'border-red-500/20 bg-red-500/5';
      case 'warning': return 'border-yellow-500/20 bg-yellow-500/5';
      case 'market': return 'border-trade-accent/20 bg-trade-accent/5';
      default: return 'border-blue-500/20 bg-blue-500/5';
    }
  };

  return (
    <div className={`
      flex items-start gap-3 p-4 rounded-lg border backdrop-blur-md shadow-xl transition-all duration-300 animate-[slideIn_0.3s_ease-out]
      ${getStyles(notification.type)}
      mb-3 w-80 pointer-events-auto
    `}>
      <div className="mt-0.5 shrink-0">
        {getIcon(notification.type)}
      </div>
      <div className="flex-1">
        <h4 className="text-sm font-medium text-gray-100">{notification.title}</h4>
        <p className="text-xs text-gray-400 mt-1 leading-relaxed">{notification.message}</p>
      </div>
      <button 
        onClick={() => onDismiss(notification.id)}
        className="text-gray-500 hover:text-white transition-colors"
      >
        <IconX className="w-4 h-4" />
      </button>
    </div>
  );
};

interface NotificationContainerProps {
  notifications: NotificationInterface[];
  onDismiss: (id: string) => void;
}

export const NotificationContainer: React.FC<NotificationContainerProps> = ({ notifications, onDismiss }) => {
  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col items-end pointer-events-none">
      {notifications.map(n => (
        <NotificationItem key={n.id} notification={n} onDismiss={onDismiss} />
      ))}
    </div>
  );
};