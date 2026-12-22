import React, { useState, useEffect } from 'react';
import { 
  Users, Shield, Check, X, Search, Plus, 
  LayoutGrid, CreditCard, Lock, UserX, UserCheck,
  Save, AlertTriangle, RefreshCw, History
} from 'lucide-react';
import { Card, Button, Badge, AppTheme } from './UI';
import { User, Role, AdminConfig, Seat } from './types';
import { MockDb } from './services/mockDb';

interface AdminCabinManagerProps {
  theme: AppTheme;
  users: User[];
  seats: Seat[];
  onRefresh: () => void;
  currentUser: User;
}

const AdminCabinManager: React.FC<AdminCabinManagerProps> = ({ theme, users, seats, onRefresh, currentUser }) => {
  const [adminConfigs, setAdminConfigs] = useState<AdminConfig[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<AdminConfig | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Form State
  const [selectedCabins, setSelectedCabins] = useState<string[]>([]);
  const [upiId, setUpiId] = useState('');

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';

  const canManageAdmins = currentUser.role === Role.OWNER || currentUser.role === Role.MASTER;
  const canEditUpi = (targetUserId: string) => canManageAdmins || currentUser.id === targetUserId;

  useEffect(() => {
    loadConfigs();
  }, []);

  const loadConfigs = async () => {
    setIsLoading(true);
    const configs = MockDb.getAdminConfigs();
    
    // Sync with current users list to ensure all admins have a config entry
    const currentAdmins = users.filter(u => u.role === Role.ADMIN);
    
    for (const admin of currentAdmins) {
      if (!configs.find(c => c.userId === admin.id)) {
        // Create default config for new admin
        await MockDb.createAdminConfig({
          userId: admin.id,
          name: admin.name,
          phone: admin.phone,
          role: Role.ADMIN,
          assignedCabins: [],
          upiId: '',
          status: 'ACTIVE'
        });
      }
    }

    // Refresh configs after potential creations
    setAdminConfigs(MockDb.getAdminConfigs());
    setIsLoading(false);
  };

  const uniqueCabins = Array.from(new Set(seats.map(s => s?.cabinId))).sort();

  const handleSave = async () => {
    if (!selectedAdmin) return;
    setIsLoading(true);
    
    await MockDb.updateAdminConfig(selectedAdmin.id, {
      assignedCabins: selectedCabins,
      upiId: upiId
    });

    await onRefresh();
    loadConfigs();
    setIsEditing(false);
    setSelectedAdmin(null);
    setIsLoading(false);
  };

  const handleDeactivate = async (config: AdminConfig) => {
    if (confirm(`Are you sure you want to deactivate admin access for ${config.name}? This will lock their dashboard.`)) {
      setIsLoading(true);
      await MockDb.updateAdminConfig(config.id, {
        status: 'INACTIVE',
        removedAt: new Date().toISOString()
      });
      
      // Update actual User role to USER
      const user = users.find(u => u.id === config.userId);
      if (user) {
          const updatedUser = { ...user, role: Role.USER };
          await MockDb.syncRecord('USERS', updatedUser);
      }

      await onRefresh();
      loadConfigs();
      setIsLoading(false);
    }
  };

  const handleReactivate = async (config: AdminConfig) => {
    if (confirm(`Reactivate access for ${config.name}?`)) {
      setIsLoading(true);
      await MockDb.updateAdminConfig(config.id, {
        status: 'ACTIVE',
        removedAt: undefined
      });
      
      // Update actual User role back to ADMIN
      const user = users.find(u => u.id === config.userId);
      if (user) {
          const updatedUser = { ...user, role: Role.ADMIN };
          await MockDb.syncRecord('USERS', updatedUser);
      }

      await onRefresh();
      loadConfigs();
      setIsLoading(false);
    }
  };

  const filteredConfigs = adminConfigs.filter(c => 
    String(c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(c.phone || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className={`text-2xl font-black uppercase tracking-wider ${isRoyal ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
            Admin Operations
          </h2>
          <p className="text-xs font-bold opacity-50 uppercase tracking-widest mt-1">
            Cabin Assignment & Payment Gateways
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 opacity-40" />
            <input 
              type="text" 
              placeholder="Search Admins..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-sm font-bold outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <Button variant="outline" onClick={loadConfigs} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT: ADMIN LIST */}
        <div className="lg:col-span-1 space-y-4">
          {filteredConfigs.map(config => (
            <div 
              key={config.id}
              onClick={() => {
                setSelectedAdmin(config);
                setSelectedCabins(config.assignedCabins || []);
                setUpiId(config.upiId || '');
                setIsEditing(true);
              }}
              className={`p-4 rounded-2xl border-2 cursor-pointer transition-all hover:scale-[1.02] active:scale-95 ${
                selectedAdmin?.id === config.id 
                  ? (isRoyal ? 'bg-[#D4AF37]/10 border-[#D4AF37]' : 'bg-brand-50 border-brand-500')
                  : 'bg-white dark:bg-white/5 border-transparent hover:border-gray-200 dark:hover:border-white/10'
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg ${
                    config.status === 'ACTIVE' 
                      ? (isRoyal ? 'bg-[#D4AF37] text-[#001A4D]' : 'bg-brand-600 text-white')
                      : 'bg-gray-200 text-gray-500'
                  }`}>
                    {config.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-sm">{config.name}</h3>
                    <p className="text-[10px] font-mono opacity-60">{config.phone}</p>
                  </div>
                </div>
                <Badge status={config.status === 'ACTIVE' ? 'APPROVED' : 'EXPIRED'} />
              </div>
              
              <div className="mt-4 flex flex-wrap gap-2">
                {config.assignedCabins.length > 0 ? (
                  config.assignedCabins.map(c => (
                    <span key={c} className="px-2 py-1 rounded-md bg-black/5 dark:bg-white/10 text-[9px] font-black uppercase">
                      Cabin {c}
                    </span>
                  ))
                ) : (
                  <span className="text-[9px] font-bold opacity-40 italic">No Cabins Assigned</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* RIGHT: EDITOR */}
        <div className="lg:col-span-2">
          {selectedAdmin ? (
            <Card theme={theme} className="h-full">
              <div className="flex justify-between items-start mb-6 border-b border-gray-100 dark:border-white/10 pb-6">
                <div>
                  <h3 className="text-xl font-black uppercase tracking-wider">{selectedAdmin.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <Shield className="w-3 h-3 text-brand-500" />
                    <span className="text-xs font-bold opacity-60">Admin Configuration Panel</span>
                  </div>
                </div>
                {selectedAdmin.status === 'ACTIVE' && canManageAdmins && (
                  <Button variant="danger" size="sm" onClick={() => handleDeactivate(selectedAdmin)}>
                    <UserX className="w-4 h-4 mr-2" />
                    Deactivate Access
                  </Button>
                )}
              </div>

              <div className="space-y-8">
                {/* CABIN ASSIGNMENT */}
                <div className="space-y-3">
                  <label className="text-xs font-black uppercase tracking-widest opacity-60 flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4" />
                    Assigned Cabins (Parent ID Link)
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {uniqueCabins.map(cabinId => {
                      const isSelected = selectedCabins.includes(cabinId);
                      // Check if assigned to another active admin
                      const assignedToOther = adminConfigs.find(c => 
                        c.id !== selectedAdmin.id && 
                        c.status === 'ACTIVE' && 
                        c.assignedCabins.includes(cabinId)
                      );

                      const isLocked = !!assignedToOther && !isSelected;

                      return (
                        <button
                          key={cabinId}
                          onClick={() => {
                            if (isSelected) setSelectedCabins(prev => prev.filter(c => c !== cabinId));
                            else setSelectedCabins(prev => [...prev, cabinId]);
                          }}
                          disabled={selectedAdmin.status === 'INACTIVE' || isLocked || !canManageAdmins}
                          className={`relative p-3 rounded-xl border-2 transition-all ${
                            isSelected 
                              ? 'bg-brand-600 border-brand-600 text-white'
                              : (isLocked || !canManageAdmins)
                                ? 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/5 text-gray-400 cursor-not-allowed'
                                : 'bg-transparent border-gray-200 dark:border-white/10 hover:border-brand-300'
                          }`}
                        >
                          <span className="text-sm font-black flex items-center justify-center gap-2">
                            {isLocked && <Lock className="w-3 h-3" />}
                            Cabin {cabinId}
                          </span>
                          {assignedToOther && !isSelected && (
                            <div className="absolute -top-2 -right-2 px-2 py-0.5 rounded-md bg-gray-600 text-white text-[8px] font-bold shadow-sm z-10 whitespace-nowrap">
                              {assignedToOther.name}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] opacity-50 mt-2">
                    * Assigning a cabin will automatically link all current members in that cabin to this Admin as their Parent.
                  </p>
                </div>

                {/* UPI CONFIG */}
                <div className="space-y-3">
                  <label className="text-xs font-black uppercase tracking-widest opacity-60 flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    Payment Gateway (UPI ID)
                  </label>
                  <div className="relative">
                    <input 
                      type="text" 
                      value={upiId}
                      onChange={e => setUpiId(e.target.value)}
                      placeholder="e.g. admin@upi"
                      disabled={selectedAdmin.status === 'INACTIVE' || !canEditUpi(selectedAdmin.userId)}
                      className="w-full pl-4 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 font-mono text-sm font-bold outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                  <p className="text-[10px] opacity-50">
                    * This UPI ID will be shown to members during extension requests if they are in an assigned cabin.
                  </p>
                </div>

                {/* HISTORY LOG (For Inactive) */}
                {selectedAdmin.status === 'INACTIVE' && (
                  <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 flex items-start gap-3">
                    <Lock className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-black text-red-600 uppercase">Access Locked</h4>
                      <p className="text-xs opacity-70 mt-1">
                        This admin was removed on {new Date(selectedAdmin.removedAt!).toLocaleDateString()}. 
                        Their historical data is preserved for audit purposes.
                      </p>
                    </div>
                  </div>
                )}

                {/* ACTIONS */}
                <div className="pt-6 border-t border-gray-100 dark:border-white/10 flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setSelectedAdmin(null)}>Cancel</Button>
                  {selectedAdmin.status === 'ACTIVE' ? (
                    <Button variant="primary" onClick={handleSave} disabled={isLoading || (!canManageAdmins && !canEditUpi(selectedAdmin.userId))}>
                      {isLoading ? 'Saving...' : 'Save Configuration'}
                    </Button>
                  ) : (
                    canManageAdmins && (
                      <Button variant="primary" onClick={() => handleReactivate(selectedAdmin)} disabled={isLoading} className="bg-emerald-600 hover:bg-emerald-700">
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Reactivate Access
                      </Button>
                    )
                  )}
                </div>
              </div>
            </Card>
          ) : (
            <div className="h-full flex flex-col items-center justify-center opacity-30 border-2 border-dashed border-gray-300 dark:border-white/10 rounded-3xl p-12">
              <Users className="w-16 h-16 mb-4" />
              <p className="text-sm font-black uppercase tracking-widest">Select an Admin to Configure</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminCabinManager;
