'use client'

import { useState, useEffect, useRef } from 'react'
import { getWalletTransactions } from '@/actions/gamification'
import { fetchActiveRewards, redeemReward, createReward, deleteReward, updateReward, fetchAdminRedemptions, updateRedemptionStatus, fetchStudentRedemptions, searchStudents, grantCoins } from '@/actions/wallet'
import { Coins, ArrowUpRight, ArrowDownRight, History, Store, CreditCard, Shield, Gift, Loader2, Plus, Trash2, Check, X, Image as ImageIcon, Wallet, ArrowLeftRight, CalendarDays, Star, Users, FileText, Package, Upload, Bookmark, ShoppingBag, Pencil, Search, Send } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { isAdmin } from '@/lib/roles'
import { Modal } from '@/components/ui/modal'
import { useSessionProfile } from '@/providers/session-provider'

function formatCC(amount: number): string {
  if (amount >= 1000) {
    const formatted = (amount / 1000).toFixed(1);
    return formatted.endsWith('.0') ? `${Math.floor(amount / 1000)}k` : `${formatted}k`;
  }
  return amount.toString();
}

export default function WalletPage() {
  // The shell resolved this server-side, so the wallet picks its view on the
  // first paint instead of flashing a spinner through two round trips.
  const profile = useSessionProfile()
  const role = profile?.role ?? null

  if (isAdmin(role)) return <AdminWalletView />
  if (role === 'faculty') return <FacultyWalletView />
  return <StudentWalletView />
}

function FacultyWalletView() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="glass rounded-3xl p-10 text-center">
        <Shield className="w-16 h-16 text-[hsl(var(--muted-foreground))] mx-auto mb-4 opacity-50" />
        <h2 className="text-2xl font-bold mb-2">Wallet Access Restricted</h2>
        <p className="text-[hsl(var(--muted-foreground))]">The gamification system and Campus Wallet are reserved for students.</p>
      </div>
    </div>
  )
}

function AdminWalletView() {
  const [activeTab, setActiveTab] = useState<'rewards' | 'redemptions' | 'grant'>('rewards')
  const [descLength, setDescLength] = useState(0)
  const [isAddRewardOpen, setIsAddRewardOpen] = useState(false)
  const [editingReward, setEditingReward] = useState<any | null>(null)

  // Store state
  const [rewards, setRewards] = useState<any[]>([])
  const [creating, setCreating] = useState(false)
  const [fetchingStore, setFetchingStore] = useState(true)

  // Redemptions state
  const [redemptions, setRedemptions] = useState<any[]>([])
  const [fetchingRedemptions, setFetchingRedemptions] = useState(true)

  async function loadData() {
    setFetchingStore(true)
    setFetchingRedemptions(true)
    const [rewRes, redRes] = await Promise.all([
      fetchActiveRewards(),
      fetchAdminRedemptions()
    ])
    if (rewRes.rewards) setRewards(rewRes.rewards)
    if (redRes.redemptions) setRedemptions(redRes.redemptions)
    setFetchingStore(false)
    setFetchingRedemptions(false)
  }

  useEffect(() => {
    loadData()

    const supabase = createClient()
    const channel = supabase
      .channel('admin_rewards_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rewards' },
        () => { loadData() }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reward_redemptions' },
        () => { loadData() }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  async function handleCreateReward(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setCreating(true)
    const form = e.currentTarget
    const formData = new FormData(form)

    let res
    if (editingReward) {
      res = await updateReward(editingReward.id, formData)
    } else {
      res = await createReward(formData)
    }

    if (res.error) toast.error(res.error)
    else {
      toast.success(editingReward ? 'Reward updated!' : 'Reward added to store!')
      form.reset()
      setDescLength(0)
      setIsAddRewardOpen(false)
      setEditingReward(null)
      loadData()
    }
    setCreating(false)
  }

  async function handleDeleteReward(id: string) {
    if (!confirm('Remove this reward from the store?')) return
    const res = await deleteReward(id)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Reward removed')
      loadData()
    }
  }

  async function handleUpdateRedemption(id: string, status: 'fulfilled' | 'rejected') {
    if (status === 'rejected' && !confirm('Reject this redemption and refund the user?')) return
    const res = await updateRedemptionStatus(id, status)
    if (res.error) toast.error(res.error)
    else {
      toast.success(status === 'fulfilled' ? 'Marked as fulfilled!' : 'Redemption rejected & refunded')
      loadData()
    }
  }

  // Calculate total fulfilled redemptions
  const totalRedeemedCount = redemptions.filter(r => r.status === 'fulfilled').length

  const renderAddRewardForm = () => (
    <form onSubmit={handleCreateReward} key={editingReward?.id || 'new'} className="space-y-4">
      <div>
        <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1 block">Title</label>
        <div className="relative">
          <Gift className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
          <input required name="title" defaultValue={editingReward?.title || ''} className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition-colors" placeholder="e.g. Campus Hoodie" />
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1 block">Description</label>
        <div className="relative">
          <FileText className="absolute left-3.5 top-3.5 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
          <textarea required name="description" defaultValue={editingReward?.description || ''} maxLength={200} onChange={(e) => setDescLength(e.target.value.length)} className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-3 text-sm focus:outline-none focus:border-blue-500 transition-colors resize-none h-28" placeholder="Details about the item..." />
          <span className="absolute bottom-2.5 right-3.5 text-[10px] text-[hsl(var(--muted-foreground))]">{descLength} / 200</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1 block">Cost (CC)</label>
          <div className="relative">
            <Coins className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input required type="number" min="0" name="cost" defaultValue={editingReward?.cost || ''} className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition-colors" placeholder="500" />
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1 block">Stock Limit</label>
          <div className="relative">
            <Package className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input type="number" min="1" name="stock" defaultValue={editingReward?.stock === -1 ? '' : (editingReward?.stock ?? '')} className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition-colors" placeholder="e.g. 50" />
          </div>
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1 block">Image</label>
        {editingReward?.image_url && (
          <div className="flex items-center gap-2 mb-2 bg-[hsl(var(--muted)/0.5)] p-2 rounded-xl border border-[hsl(var(--border)/0.3)]">
            <img src={editingReward.image_url} alt="" className="w-10 h-10 object-cover rounded-lg" />
            <div>
              <p className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] leading-tight">Current Image</p>
              <p className="text-[9px] text-[hsl(var(--muted-foreground))]">Leave field empty to keep current image</p>
            </div>
          </div>
        )}
        <div className="border-2 border-dashed border-blue-500/20 rounded-2xl p-4 bg-blue-500/[0.02] hover:bg-blue-500/[0.04] transition-all flex flex-col items-center justify-center text-center">
          <Upload className="w-6 h-6 text-blue-500 mb-2" />
          <p className="text-xs font-bold text-[hsl(var(--foreground))]">Choose an image</p>
          <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5 mb-3">PNG, JPG up to 5MB</p>
          <input type="file" name="image" accept="image/*" className="w-full text-xs text-[hsl(var(--muted-foreground))] file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-[11px] file:font-bold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200 transition-all cursor-pointer" />
        </div>
      </div>

      <div className="flex gap-2 mt-2">
        {editingReward && (
          <button
            type="button"
            onClick={() => {
              setEditingReward(null)
              setDescLength(0)
              setIsAddRewardOpen(false)
            }}
            className="flex-1 bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] text-[hsl(var(--foreground))] rounded-xl py-3 text-sm font-bold transition-all shadow-sm"
          >
            Cancel
          </button>
        )}
        <button disabled={creating} className={cn("bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white rounded-xl py-3 text-sm font-bold transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 flex items-center justify-center gap-2", editingReward ? "flex-1" : "w-full")}>
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Store className="w-4 h-4" /> {editingReward ? 'Update Item' : 'Add to Store'}</>}
        </button>
      </div>
    </form>
  )

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in">
        <div className="w-full flex items-center justify-between md:justify-start md:w-auto gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500">
              <Store className="w-4.5 h-4.5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Admin Store Management</h1>
          </div>
          <button
            onClick={() => {
              setActiveTab('rewards')
              setIsAddRewardOpen(true)
            }}
            className="md:hidden p-2 text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/20 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-xl transition-colors border border-blue-500/20 flex items-center justify-center shadow-sm"
            title="Add New Reward"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Top-Right Metrics Cards */}
        <div className="hidden md:flex items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-3 bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] rounded-2xl p-3 shadow-sm min-w-[140px]">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 flex-shrink-0">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <p className="text-base font-black leading-none">{rewards.length}</p>
              <p className="text-[10px] text-[hsl(var(--muted-foreground))] font-bold mt-1 uppercase tracking-wider">Active Items</p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] rounded-2xl p-3 shadow-sm min-w-[140px]">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 flex-shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <p className="text-base font-black leading-none">{totalRedeemedCount}</p>
              <p className="text-[10px] text-[hsl(var(--muted-foreground))] font-bold mt-1 uppercase tracking-wider">Total Redeemed</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Selector Switcher */}
      <div className="flex justify-start animate-fade-in mb-6">
        <div className="flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1.5 shrink-0 w-full sm:w-auto border border-[hsl(var(--border)/0.3)] shadow-sm overflow-x-auto scrollbar-none flex-nowrap gap-1">
          <button
            onClick={() => setActiveTab('rewards')}
            className={cn(
              "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 whitespace-nowrap",
              activeTab === 'rewards'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            Manage Store
          </button>
          <button
            onClick={() => setActiveTab('redemptions')}
            className={cn(
              "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 whitespace-nowrap",
              activeTab === 'redemptions'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            Redemptions
          </button>
          <button
            onClick={() => setActiveTab('grant')}
            className={cn(
              "flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 whitespace-nowrap",
              activeTab === 'grant'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            Grant Coins
          </button>
        </div>
      </div>

      {activeTab === 'rewards' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in">
          {/* Add Reward Form (Left Side) - Desktop Only */}
          <div className="hidden md:block md:col-span-1">
            <div className="glass rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500 flex items-center justify-center text-white flex-shrink-0">
                  {editingReward ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-bold text-sm leading-none">{editingReward ? 'Edit Store Item' : 'Add New Reward'}</h3>
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">{editingReward ? 'Update details for this item' : 'Create a new item in the campus store'}</p>
                </div>
              </div>

              {renderAddRewardForm()}
            </div>
          </div>

          {/* Active Store List (Right Side) */}
          <div className="col-span-1 md:col-span-2">
            <div className="glass rounded-3xl p-6 h-full relative">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-bold text-lg text-[hsl(var(--foreground))]">Active Store Items</h3>
                <span className="bg-blue-500/10 text-blue-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {rewards.length} Items
                </span>
              </div>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mb-6">All rewards available for students to redeem</p>

              {/* Gift and Coin SVG decoration at the top-right */}
              <div className="absolute top-5 right-6 w-24 h-16 pointer-events-none select-none hidden sm:block">
                <svg className="w-full h-full" viewBox="0 0 100 60" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Sparkles */}
                  <path d="M90 10L92 14L96 15L92 16L90 20L88 16L84 15L88 14L90 10Z" fill="#60a5fa" className="animate-pulse" />
                  <path d="M10 35L11.5 38L14.5 38.5L11.5 39L10 42L8.5 39L5.5 38.5L8.5 38L10 35Z" fill="#60a5fa" className="animate-pulse delay-75" />

                  {/* Gift Box */}
                  <rect x="40" y="25" width="30" height="25" rx="4" fill="#2563eb" />
                  <rect x="37" y="20" width="36" height="7" rx="2" fill="#60a5fa" />
                  {/* Ribbon */}
                  <rect x="52" y="20" width="6" height="30" fill="#ffffff" />
                  <rect x="37" y="32" width="36" height="6" fill="#ffffff" />
                  {/* Bow */}
                  <path d="M48 20C44 14 50 10 52 16C54 10 60 14 56 20" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" fill="none" />

                  {/* Coin */}
                  <circle cx="76" cy="38" r="9" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />
                  <circle cx="76" cy="38" r="7" fill="#fbbf24" stroke="#ffffff" strokeWidth="0.8" strokeDasharray="2 1" />
                  <text x="75" y="41" fill="#ffffff" fontSize="8" fontWeight="950" fontStyle="italic" textAnchor="middle">cc</text>
                </svg>
              </div>

              {fetchingStore ? (
                <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-blue-500" /></div>
              ) : rewards.length === 0 ? (
                /* Empty state with 3D bag SVG and center CTA */
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="relative w-28 h-28 mb-4">
                    <svg className="w-full h-full" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
                      {/* Sparkles */}
                      <path d="M25 35L27 40L32 41L27 42L25 47L23 42L18 41L23 40L25 35Z" fill="#60a5fa" className="animate-pulse" />
                      <path d="M95 45L96.5 49L100.5 49.5L96.5 50L95 54L93.5 50L89.5 49.5L93.5 49L95 45Z" fill="#60a5fa" className="animate-pulse delay-100" />

                      {/* Glowing Background */}
                      <circle cx="60" cy="65" r="35" fill="#3b82f6" fillOpacity="0.08" />

                      {/* Bag Handle */}
                      <path d="M42 55C42 40 78 40 78 55" stroke="#2563eb" strokeWidth="4.5" strokeLinecap="round" fill="none" />

                      {/* Bag Body */}
                      <path d="M35 55H85L80 95H40L35 55Z" fill="#60a5fa" />
                      <path d="M35 55H85L82 65H38L35 55Z" fill="#3b82f6" />

                      {/* Inner Bag Fold Shadow */}
                      <path d="M50 55L60 95L70 55" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" opacity="0.15" />
                    </svg>
                  </div>

                  <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">No rewards in store.</h3>
                  <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1 mb-6">Add your first reward item to get started.</p>

                  <button
                    onClick={() => {
                      setIsAddRewardOpen(true)
                    }}
                    className="px-4 py-2 bg-white hover:bg-blue-50 text-blue-600 border border-blue-500/30 hover:border-blue-500 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add New Reward
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {rewards.map(r => (
                    <div key={r.id} className="bg-[hsl(var(--muted)/0.5)] rounded-2xl p-4 flex flex-col justify-between border border-[hsl(var(--border)/0.3)]">
                      <div>
                        <div className="w-full h-32 bg-[hsl(var(--muted))] rounded-xl mb-3 flex items-center justify-center overflow-hidden">
                          {r.image_url ? <img src={r.image_url} alt="" className="w-full h-full object-cover" /> : <Gift className="w-8 h-8 opacity-20" />}
                        </div>
                        <h4 className="font-bold">{r.title}</h4>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] line-clamp-2 mt-1">{r.description}</p>
                      </div>
                      <div className="flex items-center justify-between mt-4">
                        <div className="text-blue-500 font-bold flex items-center gap-1 text-sm">
                          {r.cost === 0 ? 'Free' : <><Coins className="w-3 h-3 text-blue-500" /> {r.cost}</>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-[hsl(var(--muted-foreground))] mr-1">{r.stock === -1 ? '∞' : `${r.stock} left`}</span>
                          <button
                            onClick={() => {
                              setEditingReward(r)
                              setDescLength(r.description?.length || 0)
                              if (window.innerWidth < 768) {
                                setIsAddRewardOpen(true)
                              } else {
                                const el = document.getElementsByName('title')[0]
                                if (el) {
                                  el.focus()
                                  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                }
                              }
                            }}
                            className="p-1.5 text-blue-500 hover:bg-blue-500/10 rounded-lg transition-colors"
                            title="Edit Item"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDeleteReward(r.id)} className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors" title="Delete Item"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'redemptions' && (
        <div className="glass rounded-3xl p-6 animate-fade-in">
          {fetchingRedemptions ? (
            <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-blue-500" /></div>
          ) : redemptions.length === 0 ? (
            <div className="text-center p-10 text-[hsl(var(--muted-foreground))]">No redemptions yet.</div>
          ) : (
            <>
              {/* Mobile view: list of cards */}
              <div className="md:hidden space-y-4">
                {redemptions.map(r => (
                  <div key={r.id} className="bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <img src={r.profiles?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${r.profiles?.full_name}`} className="w-8 h-8 rounded-full" alt="" />
                        <div>
                          <p className="font-bold text-sm leading-tight text-[hsl(var(--foreground))]">{r.profiles?.full_name}</p>
                          <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">{r.profiles?.roll_no}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-500">
                        {r.cost_at_redemption === 0 ? 'Free' : `${r.cost_at_redemption} CC`}
                      </span>
                    </div>

                    <div className="border-t border-[hsl(var(--border)/0.3)] pt-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] uppercase font-bold tracking-wider">Reward</p>
                        <p className="font-semibold text-sm mt-0.5 text-[hsl(var(--foreground))]">{r.rewards?.title || 'Unknown Reward'}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] uppercase font-bold tracking-wider">Date</p>
                        <p className="mt-0.5 text-[hsl(var(--muted-foreground))]">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                      </div>
                    </div>

                    <div className="border-t border-[hsl(var(--border)/0.3)] pt-3 flex justify-end gap-2">
                      {r.status === 'pending' ? (
                        <>
                          <button onClick={() => handleUpdateRedemption(r.id, 'fulfilled')} className="px-4 py-2 bg-blue-500 text-white text-xs font-bold rounded-xl hover:bg-blue-600 transition-colors shadow-sm">Fulfill</button>
                          <button onClick={() => handleUpdateRedemption(r.id, 'rejected')} className="px-4 py-2 bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] text-xs font-bold rounded-xl hover:bg-rose-500 hover:text-white transition-colors">Reject</button>
                        </>
                      ) : (
                        <span className={cn("px-2.5 py-1 rounded-full text-xs font-bold", r.status === 'fulfilled' ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500")}>
                          {r.status.toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop/Tablet view: table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="text-[hsl(var(--muted-foreground))] border-b border-[hsl(var(--border))]">
                    <tr>
                      <th className="font-semibold pb-3">Student</th>
                      <th className="font-semibold pb-3">Reward</th>
                      <th className="font-semibold pb-3">Cost</th>
                      <th className="font-semibold pb-3">Date</th>
                      <th className="font-semibold pb-3 text-right">Status / Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[hsl(var(--border))]">
                    {redemptions.map(r => (
                      <tr key={r.id} className="hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <img src={r.profiles?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${r.profiles?.full_name}`} className="w-8 h-8 rounded-full" />
                            <div>
                              <p className="font-medium">{r.profiles?.full_name}</p>
                              <p className="text-xs text-[hsl(var(--muted-foreground))]">{r.profiles?.roll_no}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 font-medium">{r.rewards?.title || 'Unknown Reward'}</td>
                        <td className="py-3 text-blue-500 font-bold">{r.cost_at_redemption === 0 ? 'Free' : `${r.cost_at_redemption} CC`}</td>
                        <td className="py-3 text-[hsl(var(--muted-foreground))]">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</td>
                        <td className="py-3 text-right">
                          {r.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <button onClick={() => handleUpdateRedemption(r.id, 'fulfilled')} className="px-3 py-1.5 bg-blue-500 text-white text-xs font-bold rounded-lg hover:bg-blue-600 transition-colors">Fulfill</button>
                              <button onClick={() => handleUpdateRedemption(r.id, 'rejected')} className="px-3 py-1.5 bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] text-xs font-bold rounded-lg hover:bg-rose-500 hover:text-white transition-colors">Reject</button>
                            </div>
                          ) : (
                            <span className={cn("px-2.5 py-1 rounded-full text-xs font-bold", r.status === 'fulfilled' ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500")}>
                              {r.status.toUpperCase()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Grant Coins Tab Content */}
      {activeTab === 'grant' && (
        <GrantCoinsPanel />
      )}

      {/* Mobile Modal for Add Reward */}
      <Modal
        isOpen={isAddRewardOpen}
        onClose={() => setIsAddRewardOpen(false)}
        title="Add New Reward"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))] -mt-2">Create a new item in the campus store</p>
          {renderAddRewardForm()}
        </div>
      </Modal>
    </div>
  )
}

function GrantCoinsPanel() {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [granting, setGranting] = useState(false)
  const searchTimeout = useRef<NodeJS.Timeout | null>(null)

  function handleSearchChange(value: string) {
    setSearchQuery(value)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (value.trim().length < 2) {
      setSearchResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    searchTimeout.current = setTimeout(async () => {
      const res = await searchStudents(value.trim())
      setSearchResults(res.students || [])
      setSearching(false)
    }, 400)
  }

  function selectStudent(student: any) {
    setSelectedStudent(student)
    setSearchQuery('')
    setSearchResults([])
  }

  async function handleGrant() {
    if (!selectedStudent || !amount || parseInt(amount) <= 0 || !reason.trim()) {
      toast.error('Please fill all fields correctly.')
      return
    }
    setGranting(true)
    const res = await grantCoins(selectedStudent.id, parseInt(amount), reason)
    if (res.error) toast.error(res.error)
    else {
      toast.success(`Successfully granted ${amount} CC to ${selectedStudent.full_name}!`)
      setSelectedStudent(null)
      setAmount('')
      setReason('')
    }
    setGranting(false)
  }

  return (
    <div className="max-w-lg mx-auto animate-fade-in">
      <div className="glass rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center text-white flex-shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base leading-none">Grant Campus Coins</h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Manually award CC to a student</p>
          </div>
        </div>

        {/* Student Search */}
        <div>
          <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1.5 block">Search Student</label>
          
          {selectedStudent ? (
            <div className="flex items-center justify-between bg-blue-500/5 border border-blue-500/20 rounded-2xl p-3">
              <div className="flex items-center gap-3">
                <img 
                  src={selectedStudent.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${selectedStudent.full_name}`} 
                  className="w-10 h-10 rounded-full border-2 border-blue-500/20" 
                  alt="" 
                />
                <div>
                  <p className="font-bold text-sm text-[hsl(var(--foreground))]">{selectedStudent.full_name}</p>
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))]">{selectedStudent.roll_no} · <span className="text-blue-500 font-bold">{formatCC(selectedStudent.campus_coins ?? 0)} CC</span></p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedStudent(null)} 
                className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input 
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition-colors" 
                placeholder="Search by name or roll number..." 
              />
              {searching && (
                <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-blue-500" />
              )}

              {/* Search Results Dropdown */}
              {searchResults.length > 0 && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1.5 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-xl overflow-hidden max-h-[250px] overflow-y-auto">
                  {searchResults.map(s => (
                    <button 
                      key={s.id}
                      onClick={() => selectStudent(s)}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[hsl(var(--muted)/0.5)] transition-colors text-left border-b border-[hsl(var(--border)/0.3)] last:border-0"
                    >
                      <img 
                        src={s.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${s.full_name}`} 
                        className="w-8 h-8 rounded-full flex-shrink-0" 
                        alt="" 
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[hsl(var(--foreground))] truncate">{s.full_name}</p>
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))]">{s.roll_no} · {formatCC(s.campus_coins ?? 0)} CC</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searchQuery.length >= 2 && !searching && searchResults.length === 0 && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1.5 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-xl p-4 text-center">
                  <p className="text-sm text-[hsl(var(--muted-foreground))]">No students found</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Amount */}
        <div>
          <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1.5 block">Amount (CC)</label>
          <div className="relative">
            <Coins className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input 
              type="number" 
              min="1" 
              value={amount} 
              onChange={(e) => setAmount(e.target.value)} 
              className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition-colors" 
              placeholder="e.g. 50" 
            />
          </div>
        </div>

        {/* Reason */}
        <div>
          <label className="text-xs font-semibold text-[hsl(var(--muted-foreground))] mb-1.5 block">Reason</label>
          <div className="relative">
            <FileText className="absolute left-3.5 top-3.5 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <textarea 
              value={reason} 
              onChange={(e) => setReason(e.target.value)} 
              maxLength={150}
              className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl pl-10 pr-3 py-3 text-sm focus:outline-none focus:border-blue-500 transition-colors resize-none h-20" 
              placeholder="e.g. Won hackathon, Event participation..." 
            />
            <span className="absolute bottom-2.5 right-3.5 text-[10px] text-[hsl(var(--muted-foreground))]">{reason.length} / 150</span>
          </div>
        </div>

        {/* Submit Button */}
        <button 
          disabled={granting || !selectedStudent || !amount || parseInt(amount) <= 0 || !reason.trim()}
          onClick={handleGrant}
          className={cn(
            "w-full py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg hover:-translate-y-0.5",
            granting || !selectedStudent || !amount || parseInt(amount) <= 0 || !reason.trim()
              ? "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] cursor-not-allowed shadow-none hover:translate-y-0"
              : "bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white"
          )}
        >
          {granting ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Send className="w-4 h-4" /> Grant Coins</>}
        </button>
      </div>
    </div>
  )
}

function StudentWalletView() {
  const [balance, setBalance] = useState(0)
  const [transactions, setTransactions] = useState<any[]>([])
  const [rewards, setRewards] = useState<any[]>([])
  const [redemptions, setRedemptions] = useState<any[]>([])
  const [fetchingRedemptions, setFetchingRedemptions] = useState(true)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'wallet' | 'store' | 'redemptions'>('wallet')
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [isWaysToEarnOpen, setIsWaysToEarnOpen] = useState(false)
  const [redeemingId, setRedeemingId] = useState<string | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null)

  const waysToEarn = [
    {
      title: 'Attend Events',
      description: 'Check in via QR at campus events',
      value: '+10 CC',
      icon: CalendarDays,
      iconColor: 'text-blue-500',
      bgColor: 'bg-blue-500/10 dark:bg-blue-500/20',
    },
    {
      title: 'Win Competitions',
      description: 'Place on the leaderboard podium',
      value: '+15 to +30 CC',
      icon: Star,
      iconColor: 'text-amber-500',
      bgColor: 'bg-amber-500/10 dark:bg-amber-500/20',
    },
    {
      title: 'Volunteer & Lead',
      description: 'Coordinate events or lead clubs',
      value: '+15 to +25 CC',
      icon: Shield,
      iconColor: 'text-purple-500',
      bgColor: 'bg-purple-500/10 dark:bg-purple-500/20',
    },
    {
      title: 'Join Student Clubs',
      description: 'Become an active club member',
      value: '+10 CC',
      icon: Users,
      iconColor: 'text-emerald-500',
      bgColor: 'bg-emerald-500/10 dark:bg-emerald-500/20',
    }
  ]

  const allEarningRules = [
    { action: '1st Prize in Competition', reward: '+30 CC', category: 'Achievement' },
    { action: 'Lead Event Organizer', reward: '+25 CC', category: 'Leadership' },
    { action: '2nd Prize in Competition', reward: '+25 CC', category: 'Achievement' },
    { action: 'Co-Organizer Role', reward: '+20 CC', category: 'Leadership' },
    { action: '3rd Prize in Competition', reward: '+20 CC', category: 'Achievement' },
    { action: 'Volunteer at Event', reward: '+15 CC', category: 'Volunteering' },
    { action: 'Participate in Competition', reward: '+15 CC', category: 'Participation' },
    { action: 'Social Media Promotion', reward: '+15 CC', category: 'Community' },
    { action: 'Attend Verified Event', reward: '+10 CC', category: 'Events' },
    { action: 'Join a Student Club', reward: '+10 CC', category: 'Clubs' },
    { action: 'Attend Club Meeting', reward: '+5 CC', category: 'Clubs' },
    { action: 'Submit Event Feedback', reward: '+5 CC', category: 'Feedback' },
    { action: '10x Volunteer Milestone', reward: '+40 CC Bonus', category: 'Milestone' },
    { action: '3x Lead Organizer Milestone', reward: '+30 CC Bonus', category: 'Milestone' },
  ]

  async function loadData() {
    setFetchingRedemptions(true)
    const [walletData, storeData, redData] = await Promise.all([
      getWalletTransactions(),
      fetchActiveRewards(),
      fetchStudentRedemptions()
    ])
    if (!walletData.error) {
      setBalance(walletData.balance || 0)
      setTransactions(walletData.transactions || [])
    }
    if (!storeData.error) {
      setRewards(storeData.rewards || [])
    }
    if (!redData.error) {
      setRedemptions(redData.redemptions || [])
    }
    setLoading(false)
    setFetchingRedemptions(false)
  }

  useEffect(() => {
    loadData()

    const supabase = createClient()
    const channel = supabase
      .channel('student_rewards_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rewards' },
        () => { loadData() }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reward_redemptions' },
        () => { loadData() }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  async function handleRedeem(rewardId: string, cost: number) {
    if (balance < cost) {
      toast.error('Not enough Campus Coins!')
      return
    }
    if (!confirm('Are you sure you want to redeem this reward?')) return
    setRedeemingId(rewardId)
    const res = await redeemReward(rewardId)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Reward redeemed! Check with administration for fulfillment.')
      await loadData()
    }
    setRedeemingId(null)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6 animate-fade-in">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-4 w-full">
        <div className="flex items-start gap-3">
          {activeTab === 'wallet' ? <Wallet className="w-8 h-8 text-blue-500 flex-shrink-0 mt-1" /> : activeTab === 'store' ? <Store className="w-8 h-8 text-blue-500 flex-shrink-0 mt-1" /> : <History className="w-8 h-8 text-blue-500 flex-shrink-0 mt-1" />}
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {activeTab === 'wallet' ? 'Campus Wallet' : activeTab === 'store' ? 'Campus Store' : 'My Redemptions'}
            </h1>
            <p className="text-[hsl(var(--muted-foreground))] text-sm mt-0.5">
              {activeTab === 'wallet' ? 'Manage your campus coins' : activeTab === 'store' ? 'Redeem items with coins' : 'View your reward history'}
            </p>
          </div>
        </div>

        {/* Desktop View: Tab Switcher & Coins Balance aligned on the right */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <div className="flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1 border border-[hsl(var(--border)/0.3)] shadow-sm shrink-0 gap-1 overflow-hidden">
            <button
              onClick={() => setActiveTab('wallet')}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap flex items-center gap-1.5",
                activeTab === 'wallet'
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              )}
            >
              <Wallet className="w-3.5 h-3.5" />
              Wallet
            </button>
            <button
              onClick={() => setActiveTab('store')}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap flex items-center gap-1.5",
                activeTab === 'store'
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              )}
            >
              <Store className="w-3.5 h-3.5" />
              Store
            </button>
            <button
              onClick={() => setActiveTab('redemptions')}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap flex items-center gap-1.5",
                activeTab === 'redemptions'
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              )}
            >
              <History className="w-3.5 h-3.5" />
              Redemptions
            </button>
          </div>

          {activeTab !== 'wallet' && (
            <div className="flex items-center gap-1.5 bg-blue-500/10 text-blue-500 border border-blue-500/20 px-3.5 py-2 rounded-2xl text-xs font-bold shadow-sm">
              <Coins className="w-4 h-4 text-blue-500 animate-pulse" />
              <span>{loading ? '...' : `${formatCC(balance)} CC`}</span>
            </div>
          )}
        </div>

        {/* Mobile View: Coins Balance (when on store / redemptions tab) */}
        {activeTab !== 'wallet' && (
          <div className="sm:hidden flex items-center gap-1.5 bg-blue-500/10 text-blue-500 border border-blue-500/20 px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm">
            <Coins className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
            <span>{loading ? '...' : `${formatCC(balance)} CC`}</span>
          </div>
        )}
      </div>

      {/* Mobile View Only: Tab Switcher Below Header */}
      <div className="sm:hidden flex justify-center w-full animate-fade-in">
        <div className="flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1.5 shrink-0 w-full border border-[hsl(var(--border)/0.3)] shadow-sm">
          <button
            onClick={() => setActiveTab('wallet')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200",
              activeTab === 'wallet'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            <Wallet className="w-4 h-4" />
            Wallet
          </button>
          <button
            onClick={() => setActiveTab('store')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200",
              activeTab === 'store'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            <Store className="w-4 h-4" />
            Store
          </button>
          <button
            onClick={() => setActiveTab('redemptions')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200",
              activeTab === 'redemptions'
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            <History className="w-4 h-4" />
            Redemptions
          </button>
        </div>
      </div>

      {/* Wallet Tab Content */}
      {activeTab === 'wallet' && (
        <div className="max-w-md mx-auto space-y-6 animate-fade-in w-full">
          {/* Balance Card */}
          <div className="p-6 relative text-white animate-fade-in">
            {/* Background Image - transparent container, letting the image render its own rounded card and shadow */}
            <img
              src="/wallet-card-bg.webp"
              alt=""
              className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none z-0"
            />

            {/* History Icon Trigger on Card */}
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="absolute top-6 right-6 text-white/70 hover:text-white transition-colors z-20"
              title="Transaction History"
            >
              <History className="w-5 h-5" />
            </button>

            {/* Left Header Info */}
            <div className="flex items-center gap-2 relative z-10">
              <Wallet className="w-4 h-4 text-white" />
              <span className="text-[11px] font-black tracking-wider uppercase text-white/90">Available Balance</span>
            </div>

            {loading ? (
              <div className="w-32 h-12 bg-white/20 animate-pulse rounded-2xl mt-4 relative z-10"></div>
            ) : (
              <h2 className="text-6xl font-black tracking-tight flex items-baseline mt-4 relative z-10">
                {formatCC(balance)}
                <span className="text-2xl font-bold text-white/80 ml-2 lowercase">cc</span>
              </h2>
            )}

            <div className="mt-8 relative z-10">
              <button
                onClick={() => setActiveTab('store')}
                className="w-full bg-transparent text-transparent py-4 rounded-2xl cursor-pointer select-none"
              >
                Spend Coins
              </button>
            </div>
          </div>

          {/* Ways to Earn Card */}
          <div className="glass rounded-3xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg text-[hsl(var(--foreground))]">Ways to Earn</h3>
              <button 
                onClick={() => setIsWaysToEarnOpen(true)}
                className="text-blue-500 hover:text-blue-600 text-sm font-semibold transition-colors cursor-pointer"
              >
                View All
              </button>
            </div>

            <div className="space-y-3">
              {waysToEarn.map((item, idx) => {
                const Icon = item.icon
                return (
                  <div key={idx} className="flex items-center justify-between p-3.5 rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] border border-[hsl(var(--border)/0.4)] transition-all duration-200 gap-3">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className={cn("w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm", item.bgColor)}>
                        <Icon className={cn("w-5 h-5", item.iconColor)} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-[hsl(var(--foreground))] leading-tight">
                          {item.title}
                        </h4>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-snug">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <div className="text-xs sm:text-sm font-black text-blue-500 dark:text-blue-400 whitespace-nowrap shrink-0 text-right bg-blue-500/10 px-2.5 py-1 rounded-xl">
                      {item.value}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Campus Store Tab Content */}
      {activeTab === 'store' && (
        <div className="animate-fade-in">
          {loading ? (
             <div className="flex justify-center p-10"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
          ) : rewards.length === 0 ? (
            <div className="glass rounded-3xl p-10 text-center">
              <Store className="w-16 h-16 text-[hsl(var(--muted-foreground))] mx-auto mb-4 opacity-50" />
              <h2 className="text-2xl font-bold mb-2">Store is Empty</h2>
              <p className="text-[hsl(var(--muted-foreground))]">Check back later for new rewards!</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-6">
              {rewards.map(r => (
                <div 
                  key={r.id} 
                  onClick={() => setSelectedProduct(r)}
                  className="glass rounded-2xl p-2.5 sm:p-5 flex flex-col justify-between group hover:border-[hsl(var(--ring)/0.5)] transition-all relative overflow-hidden cursor-pointer"
                >
                  <div>
                    {/* Image Container */}
                    <div className="w-full aspect-square bg-[hsl(var(--muted))] rounded-xl mb-3 flex items-center justify-center overflow-hidden relative">
                      {r.image_url ? (
                        <img src={r.image_url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <Gift className="w-8 h-8 opacity-20" />
                      )}
                    </div>

                    {/* Title & Cost info */}
                    <div className="space-y-1">
                      <div className="flex justify-between items-start gap-2">
                        <h3 className="font-extrabold text-xs sm:text-base leading-tight text-[hsl(var(--foreground))] line-clamp-2">
                          {r.title}
                        </h3>
                        <span className="shrink-0 bg-blue-500/10 text-blue-500 font-extrabold px-2 py-0.5 rounded-lg text-[10px] sm:text-sm flex items-center gap-1">
                          {r.cost === 0 ? 'Free' : <><Coins className="w-2.5 h-2.5 text-blue-500" /> {formatCC(r.cost)}</>}
                        </span>
                      </div>
                      
                      <p className="text-[10px] sm:text-xs text-[hsl(var(--muted-foreground))] line-clamp-1 mt-1">
                        {r.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Student Redemptions Tab Content */}
      {activeTab === 'redemptions' && (
        <div className="glass rounded-3xl p-6 animate-fade-in space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-lg text-[hsl(var(--foreground))]">My Redeemed Items</h3>
            <span className="bg-blue-500/10 text-blue-500 text-xs font-bold px-3 py-1 rounded-full">
              {redemptions.length} total
            </span>
          </div>

          {fetchingRedemptions ? (
            <div className="flex justify-center p-10"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
          ) : redemptions.length === 0 ? (
            <div className="text-center py-10">
              <History className="w-12 h-12 text-[hsl(var(--muted-foreground))] mx-auto mb-3 opacity-40" />
              <p className="font-bold text-sm">No redemptions yet</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Redeem rewards from the store tab to see them here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {redemptions.map(r => (
                <div key={r.id} className="bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-[hsl(var(--muted))] rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {r.rewards?.image_url ? (
                        <img src={r.rewards.image_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Gift className="w-6 h-6 opacity-30" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm leading-tight text-[hsl(var(--foreground))]">{r.rewards?.title || 'Unknown Reward'}</h4>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                        Redeemed {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded-md font-bold">
                          {r.cost_at_redemption === 0 ? 'Free' : `${formatCC(r.cost_at_redemption)} CC`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-0 border-[hsl(var(--border)/0.3)] pt-3 sm:pt-0">
                    <span className="text-[10px] text-[hsl(var(--muted-foreground))] uppercase font-bold tracking-wider sm:hidden">Status</span>
                    <span className={cn(
                      "px-3 py-1 rounded-full text-xs font-bold shadow-sm uppercase tracking-wider text-[10px]",
                      r.status === 'pending' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                      r.status === 'fulfilled' ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" :
                      "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                    )}>
                      {r.status === 'pending' ? 'Pending Fulfillment' : r.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Transaction History Modal */}
      <Modal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} title="Transaction History" maxWidth="max-w-lg">
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center justify-between p-3 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))]"></div>
                  <div className="space-y-2">
                    <div className="w-32 h-4 bg-[hsl(var(--muted))] rounded"></div>
                    <div className="w-20 h-3 bg-[hsl(var(--muted))] rounded"></div>
                  </div>
                </div>
                <div className="w-16 h-6 bg-[hsl(var(--muted))] rounded"></div>
              </div>
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="text-center py-10">
            <Coins className="w-12 h-12 text-[hsl(var(--muted-foreground))] mx-auto mb-3 opacity-50" />
            <p className="text-[hsl(var(--muted-foreground))]">No transactions yet.</p>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Attend events to earn Campus Coins!</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin">
            {transactions.map(tx => {
              const isEarn = tx.amount > 0
              return (
                <div key={tx.id} className="flex items-center justify-between p-3 rounded-2xl hover:bg-[hsl(var(--muted)/0.5)] transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${isEarn ? 'bg-blue-500/10 text-blue-500' : 'bg-rose-500/10 text-rose-500'}`}>
                      {isEarn ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[hsl(var(--foreground))]">{tx.reason}</p>
                      <p className="text-xs text-[hsl(var(--muted-foreground))]">
                        {formatDistanceToNow(new Date(tx.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                  <div className={`text-sm font-bold ${isEarn ? 'text-blue-500' : 'text-[hsl(var(--foreground))]'}`}>
                    {isEarn ? '+' : ''}{formatCC(tx.amount)} CC
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Modal>

      {/* Product Details Modal */}
      <Modal
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        title="Reward Details"
        maxWidth="max-w-md"
      >
        {selectedProduct && (
          <div className="space-y-4">
            <div className="w-full aspect-video bg-[hsl(var(--muted))] rounded-2xl overflow-hidden">
              {selectedProduct.image_url ? (
                <img src={selectedProduct.image_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Gift className="w-16 h-16 opacity-20" />
                </div>
              )}
            </div>
            <div>
              <div className="flex justify-between items-start gap-2">
                <h3 className="font-bold text-xl text-[hsl(var(--foreground))]">{selectedProduct.title}</h3>
                <span className="shrink-0 bg-blue-500/10 text-blue-500 font-bold px-2.5 py-1 rounded-xl text-sm flex items-center gap-1">
                  {selectedProduct.cost === 0 ? 'Free' : <><Coins className="w-3.5 h-3.5 text-blue-500" /> {formatCC(selectedProduct.cost)}</>}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", selectedProduct.stock === 0 ? "bg-rose-500/10 text-rose-500" : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]")}>
                  {selectedProduct.stock === -1 ? 'Unlimited Stock' : `${selectedProduct.stock} items left`}
                </span>
              </div>
            </div>
            <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed whitespace-pre-wrap">{selectedProduct.description}</p>
            <button
              disabled={balance < selectedProduct.cost || selectedProduct.stock === 0 || redeemingId === selectedProduct.id}
              onClick={async () => {
                const prod = selectedProduct
                setSelectedProduct(null)
                await handleRedeem(prod.id, prod.cost)
              }}
              className={cn(
                "w-full py-3.5 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-2 mt-2",
                balance < selectedProduct.cost ? "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] cursor-not-allowed" :
                selectedProduct.stock === 0 ? "bg-rose-500/10 text-rose-500 cursor-not-allowed" :
                "bg-blue-500 hover:bg-blue-600 text-white shadow-md hover:shadow-lg hover:-translate-y-0.5"
              )}
            >
              {selectedProduct.stock === 0 ? 'Out of Stock' : balance < selectedProduct.cost ? 'Insufficient Coins' : 'Redeem Now'}
            </button>
          </div>
        )}
      </Modal>

      {/* Ways to Earn Modal */}
      <Modal
        isOpen={isWaysToEarnOpen}
        onClose={() => setIsWaysToEarnOpen(false)}
        title="Ways to Earn Campus Coins"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            Campus Coins (CC) reward your active engagement in campus events, competitions, student clubs, and leadership initiatives.
          </p>

          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
            {allEarningRules.map((rule, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] border border-[hsl(var(--border)/0.4)] transition-colors"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[hsl(var(--foreground))]">{rule.action}</p>
                  <span className="text-[10px] font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">
                    {rule.category}
                  </span>
                </div>
                <span className="text-xs font-black text-blue-500 bg-blue-500/10 px-2.5 py-1 rounded-xl shrink-0">
                  {rule.reward}
                </span>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-blue-500/5 border border-blue-500/20 text-xs text-[hsl(var(--foreground))] flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-blue-500 shrink-0" />
            <p className="text-[11px] leading-relaxed text-[hsl(var(--muted-foreground))]">
              Coins are automatically credited to your wallet once attendance is scanned via QR or event organizers submit verified results.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
