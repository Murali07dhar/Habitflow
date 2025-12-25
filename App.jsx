import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  updateDoc, 
  deleteDoc, 
  query, 
  addDoc, 
  onSnapshot 
} from 'firebase/firestore';
import { 
  Plus, Check, Trash2, LogOut, LayoutGrid, 
  BarChart3, Flame, TrendingUp, Target, 
  CheckCircle2, TrendingDown, LogIn 
} from 'lucide-react';

// --- 1. Your Specific Firebase Config ---
const firebaseConfig = {
  apiKey: "AIzaSyBAJYL5ETiVUbfBYQyzLEwvG5ACmPFZkjY",
  authDomain: "tracker-30102.firebaseapp.com",
  projectId: "tracker-30102",
  storageBucket: "tracker-30102.firebasestorage.app",
  messagingSenderId: "40621810998",
  appId: "1:40621810998:web:11c8918506f8e82887ff97"
};

// --- 2. Initialize Firebase Services ---
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// Constants
const appId = 'weekly-habit-tracker-v2'; // Collection path namespace
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const App = () => {
  const [user, setUser] = useState(null);
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newHabitName, setNewHabitName] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [selectedDay, setSelectedDay] = useState(new Date().getDay() === 0 ? 6 : new Date().getDay() - 1);
  const [activeTab, setActiveTab] = useState('schedule'); 

  // --- Auth Logic: Listen for User State ---
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setHabits([]); // Clear data on logout
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // --- Auth Actions ---
  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed:", error);
      alert("Login failed. Check console for details.");
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  // --- Firestore: Real-time Data Sync ---
  useEffect(() => {
    if (!user) return;

    setLoading(true);
    // Path: artifacts -> appId -> users -> UID -> habits
    const habitsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'habits');
    const q = query(habitsRef);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const habitsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setHabits(habitsData);
      setLoading(false);
    }, (error) => {
      console.error("Firestore Error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // --- Helper: Calculate Streak ---
  const calculateStreak = (checks) => {
    let streak = 0;
    if (!checks) return 0;
    for (let i = checks.length - 1; i >= 0; i--) {
      if (checks[i]) streak++;
      else break;
    }
    return streak;
  };

  // --- Analytics Memo ---
  const habitAnalytics = useMemo(() => {
    const data = habits.map(h => {
      const streak = calculateStreak(h.checks);
      const total = h.checks.length;
      const completed = h.checks.filter(c => c).length;
      const consistency = total > 0 ? Math.round((completed / total) * 100) : 0;
      return { ...h, streak, consistency, completed, total };
    });

    const weeklyProgress = DAYS.map(day => {
      const dayHabits = data.filter(h => h.day === day);
      const completed = dayHabits.reduce((acc, h) => acc + (h.checks[h.checks.length - 1] ? 1 : 0), 0);
      return { day, completed, total: dayHabits.length };
    });

    return {
      byConsistency: [...data].sort((a, b) => b.consistency - a.consistency),
      byStreak: [...data].sort((a, b) => b.streak - a.streak),
      lowestStreak: [...data].sort((a, b) => a.streak - b.streak),
      overallAverage: data.length > 0 
        ? Math.round(data.reduce((acc, curr) => acc + curr.consistency, 0) / data.length)
        : 0,
      weeklyProgress
    };
  }, [habits]);

  const currentDayHabits = useMemo(() => {
    return habits.filter(h => h.day === DAYS[selectedDay]);
  }, [habits, selectedDay]);

  // --- CRUD Actions ---
  const addHabit = async (e) => {
    if (e) e.preventDefault();
    if (!newHabitName.trim() || !user) return;

    try {
      const habitsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'habits');
      await addDoc(habitsRef, {
        name: newHabitName,
        day: DAYS[selectedDay],
        createdAt: Date.now(),
        checks: [false, false, false], 
      });
      setNewHabitName('');
      setIsAdding(false);
    } catch (error) {
      console.error("Error adding habit:", error);
    }
  };

  const toggleCheck = async (habitId, index) => {
    if (!user) return;
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    const newChecks = [...habit.checks];
    newChecks[index] = !newChecks[index];

    try {
      const habitDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'habits', habitId);
      await updateDoc(habitDoc, { checks: newChecks });
    } catch (error) {
      console.error("Error toggling check:", error);
    }
  };

  const addCheckSlot = async (habitId) => {
    if (!user) return;
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    try {
      const habitDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'habits', habitId);
      await updateDoc(habitDoc, { 
        checks: [...habit.checks, false] 
      });
    } catch (error) {
      console.error("Error adding slot:", error);
    }
  };

  const deleteHabit = async (habitId) => {
    if (!user) return;
    try {
      const habitDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'habits', habitId);
      await deleteDoc(habitDoc);
    } catch (error) {
      console.error("Error deleting habit:", error);
    }
  };

  // --- Render Loading State ---
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  // --- Render Login Screen (if not authenticated) ---
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center border border-slate-100">
          <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-6 text-indigo-600">
            <Target size={40} />
          </div>
          <h1 className="text-3xl font-bold text-slate-800 mb-2">Weekly Flow</h1>
          <p className="text-slate-500 mb-8">
            Track your habits, build consistency, and analyze your progress with data stored securely in the cloud.
          </p>
          <button 
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-3 bg-indigo-600 text-white py-4 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
          >
            <LogIn size={20} />
            Sign in with Google
          </button>
          <p className="text-xs text-slate-400 mt-6">
            Secure authentication powered by Firebase
          </p>
        </div>
      </div>
    );
  }

  // --- Render Main App (if authenticated) ---
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans p-4 md:p-8 pb-20">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-800">Weekly Flow</h1>
            <p className="text-slate-500 mt-1">Welcome back, {user.displayName?.split(' ')[0] || 'User'}</p>
          </div>
          
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex bg-white p-1 rounded-xl shadow-sm border border-slate-100">
              <button 
                onClick={() => setActiveTab('schedule')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all text-sm ${activeTab === 'schedule' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <LayoutGrid size={16} />
                Schedule
              </button>
              <button 
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all text-sm ${activeTab === 'analytics' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
              >
                <BarChart3 size={16} />
                Analytics
              </button>
            </div>
            
            <button 
              onClick={handleLogout}
              className="p-3 bg-white text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl shadow-sm border border-slate-100 transition-all"
              title="Sign Out"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {activeTab === 'schedule' ? (
          <>
            {/* Day Selector */}
            <div className="flex overflow-x-auto gap-2 pb-6 scrollbar-hide">
              {DAYS.map((day, idx) => {
                const dayProgress = habitAnalytics.weeklyProgress[idx];
                const isAllDone = dayProgress.total > 0 && dayProgress.completed === dayProgress.total;
                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(idx)}
                    className={`
                      flex-shrink-0 px-5 py-3 rounded-2xl font-bold transition-all border-2 relative
                      ${selectedDay === idx 
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100' 
                        : isAllDone ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-white border-white text-slate-500 hover:border-slate-200'}
                    `}
                  >
                    <span className="block text-[10px] uppercase tracking-widest opacity-70">
                      {day.substring(0, 3)}
                    </span>
                    {day}
                    {isAllDone && (
                      <div className="absolute -top-1 -right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                        <CheckCircle2 size={12} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Current Day Label */}
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-700 flex items-center gap-2">
                <div className="w-2 h-8 bg-indigo-500 rounded-full"></div>
                {DAYS[selectedDay]}'s Tasks
              </h2>
              <span className="text-sm text-slate-400 font-medium">
                {currentDayHabits.length} habits planned
              </span>
            </div>

            {/* Habit List */}
            <div className="space-y-4">
              {currentDayHabits.map((habit) => {
                const streak = calculateStreak(habit.checks);
                return (
                  <div 
                    key={habit.id}
                    className="group bg-white rounded-2xl p-5 shadow-sm border border-slate-100 transition-all hover:shadow-md"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h3 className="text-lg font-semibold text-slate-800 truncate">{habit.name}</h3>
                          
                          <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-sm font-bold transition-colors ${streak > 0 ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-slate-400'}`}>
                            <span>{streak > 0 ? '🔥' : '❄️'}</span>
                            <span>{streak}</span>
                          </div>

                          <button 
                            onClick={() => deleteHabit(habit.id)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide">
                        <div className="flex gap-2">
                          {habit.checks.map((checked, idx) => (
                            <button
                              key={idx}
                              onClick={() => toggleCheck(habit.id, idx)}
                              className={`
                                flex-shrink-0 w-10 h-10 rounded-xl border-2 transition-all flex items-center justify-center
                                ${checked 
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100' 
                                  : 'bg-white border-slate-200 text-transparent hover:border-indigo-300'}
                              `}
                            >
                              <Check size={20} className={checked ? 'scale-100' : 'scale-0'} />
                            </button>
                          ))}
                        </div>
                        
                        <button
                          onClick={() => addCheckSlot(habit.id)}
                          className="flex-shrink-0 w-10 h-10 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500 flex items-center justify-center transition-all"
                        >
                          <Plus size={20} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* New Habit Form */}
              {isAdding ? (
                <div className="bg-white rounded-2xl p-6 shadow-md border-2 border-indigo-500 animate-in fade-in slide-in-from-bottom-2">
                  <form onSubmit={addHabit} className="flex flex-col gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-600 mb-1">Task for {DAYS[selectedDay]}</label>
                      <input
                        autoFocus
                        type="text"
                        value={newHabitName}
                        onChange={(e) => setNewHabitName(e.target.value)}
                        placeholder="e.g. Morning Workout"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-lg"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100"
                      >
                        Save Task
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAdding(false)}
                        className="px-6 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <button
                  onClick={() => setIsAdding(true)}
                  className="w-full h-24 rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-indigo-300 hover:bg-white hover:text-indigo-500 transition-all group"
                >
                  <div className="p-2 bg-slate-100 rounded-full group-hover:bg-indigo-50 transition-colors">
                    <Plus size={24} />
                  </div>
                  <span className="font-medium">Add task to {DAYS[selectedDay]}</span>
                </button>
              )}
            </div>
          </>
        ) : (
          /* Analytics Tab Content */
          <div className="space-y-8 animate-in fade-in zoom-in-95">
            {/* Overview Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                <p className="text-slate-400 text-sm font-bold uppercase tracking-wider mb-2">Consistency</p>
                <p className="text-4xl font-black text-indigo-600">{habitAnalytics.overallAverage}%</p>
                <div className="mt-4 w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-indigo-500 h-full transition-all duration-1000" style={{ width: `${habitAnalytics.overallAverage}%` }}></div>
                </div>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                <p className="text-slate-400 text-sm font-bold uppercase tracking-wider mb-2">Top Streak</p>
                <p className="text-4xl font-black text-orange-500 flex items-center gap-2">
                  <Flame size={32} />
                  {habitAnalytics.byStreak[0]?.streak || 0}
                </p>
                <p className="text-slate-500 text-xs mt-2 truncate font-medium">
                  {habitAnalytics.byStreak[0]?.name || 'No habits yet'}
                </p>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                <p className="text-slate-400 text-sm font-bold uppercase tracking-wider mb-2">Active Days</p>
                <p className="text-4xl font-black text-emerald-500">
                  {new Set(habits.map(h => h.day)).size}
                  <span className="text-slate-300 text-xl font-normal ml-1">/ 7</span>
                </p>
              </div>
            </div>

            {/* Detailed Rankings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Consistency Ranking */}
              <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <TrendingUp className="text-emerald-500" size={20} />
                  Consistency Ranking
                </h3>
                <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-4">
                  {habitAnalytics.byConsistency.slice(0, 5).map((h, idx) => (
                    <div key={h.id} className="flex items-center gap-4">
                      <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center font-bold text-slate-400 text-sm">
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between mb-1">
                          <p className="font-bold text-slate-700 truncate">{h.name}</p>
                          <p className="text-emerald-600 font-black">{h.consistency}%</p>
                        </div>
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div 
                            className="bg-emerald-500 h-full transition-all duration-700" 
                            style={{ width: `${h.consistency}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {habits.length === 0 && <p className="text-center text-slate-400 py-4 italic">No data yet</p>}
                </div>
              </div>

              {/* Streak Ranking */}
              <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <Flame className="text-orange-500" size={20} />
                  Highest Streaks
                </h3>
                <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-4">
                  {habitAnalytics.byStreak.slice(0, 5).map((h, idx) => (
                    <div key={h.id} className="flex items-center gap-4">
                      <div className="w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center font-bold text-orange-400 text-sm">
                        {idx + 1}
                      </div>
                      <div className="flex-1 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-slate-700 truncate">{h.name}</p>
                          <p className="text-slate-400 text-xs">{h.day}</p>
                        </div>
                        <div className="flex items-center gap-1 text-orange-600 font-black text-xl">
                          <Flame size={16} />
                          {h.streak}
                        </div>
                      </div>
                    </div>
                  ))}
                  {habits.length === 0 && <p className="text-center text-slate-400 py-4 italic">No data yet</p>}
                </div>
              </div>
            </div>

            {/* Bottom Insight: Lowest Streak */}
            {habits.length > 0 && (
              <div className="bg-red-50/50 rounded-3xl p-6 border border-red-100">
                <h3 className="text-sm font-bold text-red-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <TrendingDown size={16} /> Needs Focus
                </h3>
                <div className="flex flex-wrap gap-3">
                  {habitAnalytics.lowestStreak.slice(0, 3).map(h => (
                    <div key={h.id} className="bg-white px-4 py-2 rounded-2xl shadow-sm border border-red-100 flex items-center gap-3">
                      <p className="font-bold text-slate-700">{h.name}</p>
                      <div className="w-px h-4 bg-slate-200"></div>
                      <p className="text-red-500 font-bold flex items-center gap-1">
                        {h.streak} 🔥
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty State global */}
        {!loading && habits.length === 0 && !isAdding && activeTab === 'schedule' && (
          <div className="mt-12 text-center py-12 px-4 bg-white rounded-3xl border border-slate-100 border-dashed">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-50 text-slate-300 mb-4">
              <Target size={32} />
            </div>
            <h3 className="text-lg font-bold text-slate-700">Rest day?</h3>
            <p className="text-slate-500 max-w-xs mx-auto mt-2 text-sm">
              You haven't scheduled any tasks for {DAYS[selectedDay]} yet.
            </p>
          </div>
        )}

        <footer className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-slate-100 py-4 px-8 md:relative md:bg-transparent md:border-none md:mt-20">
          <div className="max-w-4xl mx-auto flex justify-between items-center text-slate-400 text-xs md:text-sm">
            <p>© {new Date().getFullYear()} Weekly Flow • Cloud Sync Active</p>
            {user && <p className="font-mono opacity-50">UID: {user.uid.substring(0, 8)}...</p>}
          </div>
        </footer>
      </div>
    </div>
  );
};

export default App;
