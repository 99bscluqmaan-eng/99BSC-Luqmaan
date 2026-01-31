import { User } from '../types';

const DB_KEY = 'apex_users_db';

// Initial Seed Data
const SEED_ADMIN: User = {
  email: 'admin@apex.ai',
  name: 'System Administrator',
  role: 'admin',
  status: 'active',
  password: 'admin123', // In a real app, never store plain text passwords
  joinedAt: new Date().toISOString()
};

class UserService {
  private users: Record<string, User>;

  constructor() {
    const stored = localStorage.getItem(DB_KEY);
    if (stored) {
      this.users = JSON.parse(stored);
    } else {
      this.users = {};
      this.users[SEED_ADMIN.email] = SEED_ADMIN;
      this.save();
    }
  }

  private save() {
    localStorage.setItem(DB_KEY, JSON.stringify(this.users));
  }

  public getAllUsers(): User[] {
    return Object.values(this.users).sort((a, b) => 
      new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
    );
  }

  public register(email: string, name: string, password: string): { success: boolean; message: string; user?: User } {
    if (this.users[email]) {
      return { success: false, message: 'User already exists.' };
    }

    const newUser: User = {
      email,
      name,
      password,
      role: 'user',
      status: 'pending', // Default to pending for privacy/approval
      joinedAt: new Date().toISOString()
    };

    this.users[email] = newUser;
    this.save();

    return { success: true, message: 'Registration successful. Waiting for Admin approval.', user: newUser };
  }

  public login(email: string, password: string): { success: boolean; message: string; user?: User } {
    const user = this.users[email];
    
    if (!user || user.password !== password) {
      return { success: false, message: 'Invalid credentials.' };
    }

    if (user.status === 'pending') {
      return { success: false, message: 'Account is pending approval by Administrator.' };
    }

    if (user.status === 'rejected') {
      return { success: false, message: 'Account has been blocked or rejected.' };
    }

    return { success: true, message: 'Login successful.', user };
  }

  public updateUserStatus(email: string, status: 'active' | 'rejected'): void {
    if (this.users[email] && this.users[email].role !== 'admin') {
      this.users[email].status = status;
      this.save();
    }
  }

  public deleteUser(email: string): void {
    if (this.users[email] && this.users[email].role !== 'admin') {
      delete this.users[email];
      this.save();
    }
  }

  // Database Management Features

  public getDatabaseJSON(): string {
    return JSON.stringify(this.users, null, 2);
  }

  public restoreDatabase(jsonStr: string): { success: boolean; message: string } {
    try {
      const data = JSON.parse(jsonStr);
      // Validate structure integrity
      if (!data || typeof data !== 'object') {
        return { success: false, message: 'Invalid file format.' };
      }
      
      // Ensure admin exists to prevent lockout
      let hasAdmin = false;
      for (const key in data) {
         if (data[key].role === 'admin') hasAdmin = true;
      }

      if (!hasAdmin) {
        // Inject default admin if missing from backup
        data[SEED_ADMIN.email] = SEED_ADMIN;
      }

      this.users = data;
      this.save();
      return { success: true, message: 'Database restored successfully.' };
    } catch (e) {
      return { success: false, message: 'Failed to parse database file.' };
    }
  }

  public factoryReset(): void {
    localStorage.removeItem(DB_KEY);
    this.users = {};
    this.users[SEED_ADMIN.email] = SEED_ADMIN;
    this.save();
  }
}

export const userService = new UserService();