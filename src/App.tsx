import React, { useState, useEffect, useMemo } from 'react';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged,
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from './firebase';
import { searchLeads, LeadResult } from './services/gemini';
import { 
  Search, 
  Users, 
  LogOut, 
  Plus, 
  Mail, 
  Phone, 
  MapPin, 
  ExternalLink, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  TrendingUp,
  Filter,
  Download,
  FileDown,
  Trash2,
  Save,
  Loader2
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-100 p-4">
          <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-red-100">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <AlertCircle size={32} />
              <h1 className="text-2xl font-bold">Something went wrong</h1>
            </div>
            <p className="text-stone-600 mb-6">
              An unexpected error occurred. Please try refreshing the page.
            </p>
            <pre className="bg-stone-50 p-4 rounded-lg text-xs overflow-auto mb-6 max-h-40">
              {this.state.error?.message || JSON.stringify(this.state.error)}
            </pre>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-stone-900 text-white rounded-xl font-medium hover:bg-stone-800 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface Lead extends LeadResult {
  id: string;
  status: 'New' | 'Contacted' | 'Interested' | 'Not Interested' | 'Closed';
  notes: string;
  createdAt: any;
  updatedAt: any;
  userId: string;
}

const STATUS_COLORS = {
  'New': 'bg-blue-100 text-blue-700 border-blue-200',
  'Contacted': 'bg-amber-100 text-amber-700 border-amber-200',
  'Interested': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Not Interested': 'bg-stone-100 text-stone-700 border-stone-200',
  'Closed': 'bg-purple-100 text-purple-700 border-purple-200',
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'search' | 'leads' | 'stats'>('search');
  
  // Search State
  const [niche, setNiche] = useState('');
  const [location, setLocation] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<LeadResult[]>([]);
  
  // Leads State
  const [leads, setLeads] = useState<Lead[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('All');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'leads'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const leadsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Lead[];
      setLeads(leadsData.sort((a, b) => b.createdAt?.seconds - a.createdAt?.seconds));
    }, (error) => {
      console.error("Firestore Error:", error);
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed:", error);
    }
  };

  const handleLogout = () => signOut(auth);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!niche || !location) return;
    
    setIsSearching(true);
    setSearchResults([]);
    try {
      const results = await searchLeads(niche, location);
      setSearchResults(results);
    } catch (error) {
      console.error("Search failed:", error);
    } finally {
      setIsSearching(false);
    }
  };

  const saveLead = async (lead: LeadResult) => {
    if (!user) return;
    
    const leadId = crypto.randomUUID();
    const newLead = {
      ...lead,
      userId: user.uid,
      status: 'New',
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'leads', leadId), newLead);
      // Remove from search results to show it's saved
      setSearchResults(prev => prev.filter(l => l.name !== lead.name));
    } catch (error) {
      console.error("Failed to save lead:", error);
    }
  };

  const updateLeadStatus = async (id: string, status: Lead['status']) => {
    try {
      await updateDoc(doc(db, 'leads', id), { 
        status,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Update failed:", error);
    }
  };

  const deleteLead = async (id: string) => {
    if (!confirm("Are you sure you want to remove this lead?")) return;
    try {
      await deleteDoc(doc(db, 'leads', id));
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  const filteredLeads = useMemo(() => {
    if (filterStatus === 'All') return leads;
    return leads.filter(l => l.status === filterStatus);
  }, [leads, filterStatus]);

  const downloadCSV = (data: any[], filename: string) => {
    if (data.length === 0) return;
    
    const headers = ['Name', 'Email', 'Phone', 'Niche', 'Location', 'Website', 'Reason/Notes'];
    const csvRows = [
      headers.join(','),
      ...data.map(row => [
        `"${(row.name || '').replace(/"/g, '""')}"`,
        `"${(row.email || '').replace(/"/g, '""')}"`,
        `"${(row.phone || '').replace(/"/g, '""')}"`,
        `"${(row.niche || '').replace(/"/g, '""')}"`,
        `"${(row.location || '').replace(/"/g, '""')}"`,
        `"${(row.website || '').replace(/"/g, '""')}"`,
        `"${((row.reason || row.notes) || '').replace(/"/g, '""')}"`
      ].join(','))
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <Loader2 className="animate-spin text-stone-400" size={40} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-stone-900 text-white rounded-2xl mb-6 shadow-lg">
              <TrendingUp size={32} />
            </div>
            <h1 className="text-4xl font-bold text-stone-900 mb-3 tracking-tight italic font-serif">LeadGen Pro</h1>
            <p className="text-stone-500">The ultimate lead generation tool for marketing & media agencies.</p>
          </div>
          
          <div className="bg-white p-8 rounded-3xl shadow-xl border border-stone-200">
            <h2 className="text-xl font-semibold mb-6 text-center">Welcome Back</h2>
            <button 
              onClick={handleLogin}
              className="w-full flex items-center justify-center gap-3 py-4 bg-white border-2 border-stone-200 rounded-2xl font-medium hover:bg-stone-50 transition-all active:scale-[0.98]"
            >
              <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
              Continue with Google
            </button>
            <p className="mt-6 text-xs text-center text-stone-400 uppercase tracking-widest font-mono">
              Secure Agency Access Only
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0]">
        {/* Sidebar / Navigation */}
        <nav className="fixed left-0 top-0 h-full w-20 md:w-64 bg-[#141414] text-[#E4E3E0] flex flex-col z-50">
          <div className="p-6 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white text-black rounded-lg flex items-center justify-center">
                <TrendingUp size={24} />
              </div>
              <span className="hidden md:block text-xl font-bold italic font-serif">LeadGen Pro</span>
            </div>
          </div>

          <div className="flex-1 px-4 space-y-2">
            <button 
              onClick={() => setActiveTab('search')}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-xl transition-all",
                activeTab === 'search' ? "bg-white/10 text-white" : "text-stone-500 hover:text-stone-300"
              )}
            >
              <Search size={24} />
              <span className="hidden md:block font-medium">Find Leads</span>
            </button>
            <button 
              onClick={() => setActiveTab('leads')}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-xl transition-all",
                activeTab === 'leads' ? "bg-white/10 text-white" : "text-stone-500 hover:text-stone-300"
              )}
            >
              <Users size={24} />
              <span className="hidden md:block font-medium">My Pipeline</span>
            </button>
            <button 
              onClick={() => setActiveTab('stats')}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-xl transition-all",
                activeTab === 'stats' ? "bg-white/10 text-white" : "text-stone-500 hover:text-stone-300"
              )}
            >
              <TrendingUp size={24} />
              <span className="hidden md:block font-medium">Analytics</span>
            </button>
          </div>

          <div className="p-4 border-t border-white/10">
            <div className="flex items-center gap-3 p-3 mb-4">
              <img src={user.photoURL} alt={user.displayName} className="w-10 h-10 rounded-full border border-white/20" />
              <div className="hidden md:block overflow-hidden">
                <p className="text-sm font-medium truncate">{user.displayName}</p>
                <p className="text-xs text-stone-500 truncate">{user.email}</p>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="w-full flex items-center gap-4 p-4 text-red-400 hover:bg-red-400/10 rounded-xl transition-all"
            >
              <LogOut size={24} />
              <span className="hidden md:block font-medium">Sign Out</span>
            </button>
          </div>
        </nav>

        {/* Main Content */}
        <main className="ml-20 md:ml-64 p-4 md:p-10 min-h-screen">
          <div className="max-w-6xl mx-auto">
            
            {activeTab === 'search' && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <header>
                  <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-stone-500 mb-2">Lead Discovery Engine</h2>
                  <h1 className="text-4xl font-bold italic font-serif">Find Your Next Client</h1>
                </header>

                <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-6 rounded-3xl shadow-sm border border-stone-200">
                  <div className="space-y-2">
                    <label className="text-[10px] font-mono uppercase text-stone-400 ml-1">Industry / Niche</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Real Estate, Restaurants" 
                      value={niche}
                      onChange={(e) => setNiche(e.target.value)}
                      className="w-full p-4 bg-stone-50 border border-stone-200 rounded-2xl focus:ring-2 focus:ring-black outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-mono uppercase text-stone-400 ml-1">Location</label>
                    <input 
                      type="text" 
                      placeholder="e.g. New York, London" 
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full p-4 bg-stone-50 border border-stone-200 rounded-2xl focus:ring-2 focus:ring-black outline-none transition-all"
                    />
                  </div>
                  <div className="flex items-end">
                    <button 
                      disabled={isSearching}
                      className="w-full h-[58px] bg-[#141414] text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-stone-800 transition-all disabled:opacity-50"
                    >
                      {isSearching ? <Loader2 className="animate-spin" /> : <Search size={20} />}
                      {isSearching ? 'Analyzing Market...' : 'Generate Leads'}
                    </button>
                  </div>
                </form>

                {searchResults.length > 0 && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-stone-200">
                      <p className="text-sm font-medium text-stone-500">Found {searchResults.length} potential leads</p>
                      <button 
                        onClick={() => downloadCSV(searchResults, `leads_search_${niche}_${location}`)}
                        className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-900 rounded-xl hover:bg-stone-200 transition-all text-sm font-bold"
                      >
                        <FileDown size={18} />
                        Export to CSV
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {searchResults.map((result, idx) => (
                      <div key={idx} className="bg-white p-8 rounded-3xl shadow-sm border border-stone-200 hover:shadow-md transition-all group">
                        <div className="flex justify-between items-start mb-6">
                          <div>
                            <h3 className="text-2xl font-bold mb-1 italic font-serif">{result.name}</h3>
                            <div className="flex items-center gap-2 text-stone-400 text-sm font-mono">
                              <MapPin size={14} />
                              {result.location}
                            </div>
                          </div>
                          <button 
                            onClick={() => saveLead(result)}
                            className="p-3 bg-stone-100 text-stone-900 rounded-xl hover:bg-stone-900 hover:text-white transition-all"
                          >
                            <Plus size={20} />
                          </button>
                        </div>

                        <div className="space-y-3 mb-6">
                          {result.email && (
                            <div className="flex items-center gap-3 text-stone-600">
                              <Mail size={18} className="text-stone-400" />
                              <span className="text-sm">{result.email}</span>
                            </div>
                          )}
                          {result.phone && (
                            <div className="flex items-center gap-3 text-stone-600">
                              <Phone size={18} className="text-stone-400" />
                              <span className="text-sm">{result.phone}</span>
                            </div>
                          )}
                          {result.website && (
                            <a 
                              href={result.website.startsWith('http') ? result.website : `https://${result.website}`} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center gap-3 text-stone-600 hover:text-black transition-colors"
                            >
                              <ExternalLink size={18} className="text-stone-400" />
                              <span className="text-sm truncate">{result.website}</span>
                            </a>
                          )}
                        </div>

                        <div className="p-4 bg-stone-50 rounded-2xl border border-stone-100">
                          <p className="text-xs text-stone-500 leading-relaxed italic">
                            {(result as any).reason || "Potential client for marketing services."}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

                {!isSearching && searchResults.length === 0 && (
                  <div className="text-center py-20 border-2 border-dashed border-stone-300 rounded-3xl">
                    <div className="w-16 h-16 bg-stone-200 text-stone-400 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Search size={32} />
                    </div>
                    <p className="text-stone-400 font-medium">Enter niche and location to start discovery</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'leads' && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-stone-500 mb-2">Agency Pipeline</h2>
                    <h1 className="text-4xl font-bold italic font-serif">Managed Leads</h1>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-2">
                    <button 
                      onClick={() => downloadCSV(filteredLeads, 'my_agency_pipeline')}
                      className="flex items-center gap-2 px-4 py-2 bg-white text-stone-900 rounded-xl border border-stone-200 hover:bg-stone-50 transition-all text-xs font-bold mr-2"
                    >
                      <FileDown size={16} />
                      Export Pipeline
                    </button>
                    <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-stone-200">
                    {['All', 'New', 'Contacted', 'Interested', 'Closed'].map((status) => (
                      <button
                        key={status}
                        onClick={() => setFilterStatus(status)}
                        className={cn(
                          "px-4 py-2 rounded-lg text-xs font-medium transition-all",
                          filterStatus === status ? "bg-[#141414] text-white shadow-lg" : "text-stone-500 hover:bg-stone-50"
                        )}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </header>

                <div className="bg-white rounded-3xl shadow-sm border border-stone-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-bottom border-stone-100 bg-stone-50/50">
                          <th className="p-6 text-[10px] font-mono uppercase text-stone-400 tracking-widest">Lead Details</th>
                          <th className="p-6 text-[10px] font-mono uppercase text-stone-400 tracking-widest">Contact Info</th>
                          <th className="p-6 text-[10px] font-mono uppercase text-stone-400 tracking-widest">Status</th>
                          <th className="p-6 text-[10px] font-mono uppercase text-stone-400 tracking-widest text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {filteredLeads.map((lead) => (
                          <tr key={lead.id} className="group hover:bg-stone-50/50 transition-colors">
                            <td className="p-6">
                              <div className="font-bold text-lg italic font-serif">{lead.name}</div>
                              <div className="text-xs text-stone-400 font-mono mt-1">{lead.niche} • {lead.location}</div>
                            </td>
                            <td className="p-6">
                              <div className="space-y-1">
                                {lead.email && (
                                  <div className="flex items-center gap-2 text-sm text-stone-600">
                                    <Mail size={14} className="text-stone-300" />
                                    {lead.email}
                                  </div>
                                )}
                                {lead.phone && (
                                  <div className="flex items-center gap-2 text-sm text-stone-600">
                                    <Phone size={14} className="text-stone-300" />
                                    {lead.phone}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="p-6">
                              <select 
                                value={lead.status}
                                onChange={(e) => updateLeadStatus(lead.id, e.target.value as Lead['status'])}
                                className={cn(
                                  "px-3 py-1.5 rounded-full text-xs font-bold border outline-none cursor-pointer transition-all",
                                  STATUS_COLORS[lead.status]
                                )}
                              >
                                {Object.keys(STATUS_COLORS).map(s => (
                                  <option key={s} value={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                            <td className="p-6 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button 
                                  onClick={() => deleteLead(lead.id)}
                                  className="p-2 text-stone-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredLeads.length === 0 && (
                    <div className="p-20 text-center text-stone-400 italic">
                      No leads found in this category.
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'stats' && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <header>
                  <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-stone-500 mb-2">Performance Overview</h2>
                  <h1 className="text-4xl font-bold italic font-serif">Agency Analytics</h1>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-stone-200">
                    <p className="text-[10px] font-mono uppercase text-stone-400 mb-2">Total Leads</p>
                    <p className="text-5xl font-bold italic font-serif">{leads.length}</p>
                  </div>
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-stone-200">
                    <p className="text-[10px] font-mono uppercase text-stone-400 mb-2">Interested</p>
                    <p className="text-5xl font-bold italic font-serif text-emerald-600">
                      {leads.filter(l => l.status === 'Interested').length}
                    </p>
                  </div>
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-stone-200">
                    <p className="text-[10px] font-mono uppercase text-stone-400 mb-2">Conversion Rate</p>
                    <p className="text-5xl font-bold italic font-serif">
                      {leads.length > 0 ? Math.round((leads.filter(l => l.status === 'Closed').length / leads.length) * 100) : 0}%
                    </p>
                  </div>
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-stone-200">
                    <p className="text-[10px] font-mono uppercase text-stone-400 mb-2">Pending Contact</p>
                    <p className="text-5xl font-bold italic font-serif text-blue-600">
                      {leads.filter(l => l.status === 'New').length}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-10 rounded-3xl shadow-sm border border-stone-200">
                  <h3 className="text-xl font-bold mb-8 italic font-serif">Pipeline Distribution</h3>
                  <div className="space-y-6">
                    {Object.keys(STATUS_COLORS).map((status) => {
                      const count = leads.filter(l => l.status === status).length;
                      const percentage = leads.length > 0 ? (count / leads.length) * 100 : 0;
                      return (
                        <div key={status} className="space-y-2">
                          <div className="flex justify-between text-xs font-mono uppercase tracking-wider">
                            <span>{status}</span>
                            <span className="text-stone-400">{count} Leads ({Math.round(percentage)}%)</span>
                          </div>
                          <div className="h-3 bg-stone-100 rounded-full overflow-hidden">
                            <div 
                              className={cn("h-full transition-all duration-1000", STATUS_COLORS[status as keyof typeof STATUS_COLORS].split(' ')[0].replace('bg-', 'bg-'))}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}
