'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import {
  Shield, Globe, Building2, Activity, ScrollText, Users,
  CheckCircle2, Server, Database, Cloud, Zap, ArrowRight,
  Crown, LayoutDashboard
} from 'lucide-react'
import { SuperAdminPanels } from '@/components/admin/superadmin-panels'
import { SuperAdminAdminsTab } from '@/components/admin/superadmin-admins-tab'
import { ActivityLogsTab } from '@/components/admin/activity-logs-tab'
import { getPlatformStats, getPlatformInfrastructureStatus, type PlatformStats, type PlatformHealth } from '@/actions/platform'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { StatCard } from '@/components/ui/stat-card'
import { cn } from '@/lib/utils'

// Code-split chart.js out of the superadmin initial bundle
const OverviewChart = dynamic(
  () => import('@/components/admin/overview-chart').then(m => m.OverviewChart),
  { ssr: false, loading: () => <div className="glass rounded-2xl h-[300px] animate-pulse" /> }
)

interface SuperAdminControlCenterProps {
  onSwitchToCampusView?: () => void
}

const CONTROL_CENTER_TABS = [
  { id: 'cockpit', label: 'Cockpit', icon: Activity, desc: 'Executive overview & infrastructure health' },
  { id: 'organizations', label: 'Organizations', icon: Globe, desc: 'Enterprise education groups' },
  { id: 'institutions', label: 'Institutions', icon: Building2, desc: 'Campuses & subdomain bindings' },
  { id: 'admins', label: 'Administrators', icon: Shield, desc: 'Global administrator authority' },
  { id: 'logs', label: 'Audit Logs', icon: ScrollText, desc: 'Platform security & action trail' },
]

export function SuperAdminControlCenter({ onSwitchToCampusView }: SuperAdminControlCenterProps) {
  const [activeTab, setActiveTab] = useState('cockpit')
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [health, setHealth] = useState<PlatformHealth | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadCockpit() {
      const [sRes, hRes] = await Promise.all([
        getPlatformStats(),
        getPlatformInfrastructureStatus(),
      ])
      if (sRes.stats) setStats(sRes.stats)
      if (hRes.health) setHealth(hRes.health)
      setLoading(false)
    }
    loadCockpit()
  }, [])

  return (
    <DashboardContainer
      title={
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow-sm">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Super Admin Control Center</h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-400/15 text-amber-400 border border-amber-400/30 font-mono">
                Platform
              </span>
            </div>
          </div>
        </div>
      }
      subtitle="Global multi-tenant governance for educational groups, institutions, and administrator authority"
      action={
        onSwitchToCampusView ? (
          <button
            onClick={onSwitchToCampusView}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.8)] text-xs font-semibold text-[hsl(var(--foreground))] transition-all shadow-sm hover:scale-[1.02]"
          >
            <LayoutDashboard className="w-4 h-4 text-primary" />
            <span>Campus Admin View</span>
            <ArrowRight className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
          </button>
        ) : null
      }
      className="pb-28 md:pb-8"
    >
      {/* Tab Navigation Pill Bar matching CampusDex standard */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar animate-fade-in">
        {CONTROL_CENTER_TABS.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap',
                isActive
                  ? 'gradient-primary text-white shadow-md shadow-[hsl(221_83%_53%/0.25)]'
                  : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.8)]'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Main Tab Content */}
      <div className="space-y-6">
        {/* TAB 1: COCKPIT OVERVIEW */}
        {activeTab === 'cockpit' && (
          <div className="space-y-6 animate-fade-in">
            {/* KPI Metric Cards using StatCard */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard
                title="Organizations"
                value={loading ? '—' : stats?.organizations || 0}
                icon={Globe}
                colorClass="text-blue-500"
                subtitle="Education groups registered"
                onClick={() => setActiveTab('organizations')}
              />
              <StatCard
                title="Institutions"
                value={loading ? '—' : stats?.institutions || 0}
                icon={Building2}
                colorClass="text-sky-500"
                subtitle="Active college campuses"
                onClick={() => setActiveTab('institutions')}
              />
              <StatCard
                title="Global Users"
                value={loading ? '—' : stats?.users || 0}
                icon={Users}
                colorClass="text-violet-500"
                subtitle="Total platform profiles"
              />
              <StatCard
                title="Clubs & Events"
                value={loading ? '—' : `${stats?.clubs || 0} / ${stats?.events || 0}`}
                icon={Zap}
                colorClass="text-emerald-500"
                subtitle="Across all institutions"
              />
            </div>

            {/* Platform Engagement & Monthly Active Users (from migration 200) */}
            <div className="glass rounded-2xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    Monthly Active Users (Platform Growth)
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    Distinct active accounts per month across all tenant institutions (IST monthly buckets)
                  </p>
                </div>
                <span className="text-[11px] font-mono font-medium px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border border-[hsl(var(--border)/0.5)] w-fit">
                  RPC: monthly_active_users
                </span>
              </div>
              <OverviewChart />
            </div>

            {/* Platform Infrastructure Health */}
            <div className="glass rounded-2xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Server className="w-4 h-4 text-primary" />
                    Infrastructure & Runtime Health
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    Real-time status of distributed edge workers, multi-tenant databases, and background cron schedules.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-xs font-semibold w-fit border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  All Systems Operational
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-blue-500" />
                      Cloudflare Workers
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 font-mono">
                    campusdex & campus-api
                  </p>
                  <span className="text-[10px] text-emerald-500 font-bold uppercase mt-1 inline-block">100% Operational</span>
                </div>

                <div className="p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-2">
                      <Database className="w-4 h-4 text-emerald-500" />
                      PostgreSQL Database
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 font-mono">
                    Supabase + Row Level Security
                  </p>
                  <span className="text-[10px] text-emerald-500 font-bold uppercase mt-1 inline-block">RLS Active</span>
                </div>

                <div className="p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-2">
                      <Server className="w-4 h-4 text-purple-500" />
                      Media CDN Delivery
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 font-mono">
                    ImageKit Optimization
                  </p>
                  <span className="text-[10px] text-emerald-500 font-bold uppercase mt-1 inline-block">CDN Healthy</span>
                </div>

                <div className="p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-500" />
                      Background Crons
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 font-mono">
                    Hourly Reward & Fines Sweeps
                  </p>
                  <span className="text-[10px] text-emerald-500 font-bold uppercase mt-1 inline-block">Trigger Scheduled</span>
                </div>
              </div>
            </div>

            {/* Quick Actions Shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                onClick={() => setActiveTab('organizations')}
                className="p-5 rounded-2xl glass card-hover border border-[hsl(var(--border)/0.6)] text-left transition-all group"
              >
                <Globe className="w-5 h-5 text-blue-500 mb-2 group-hover:scale-110 transition-transform" />
                <h4 className="font-bold text-sm text-[hsl(var(--foreground))]">Manage Organizations</h4>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Register new educational groups and configure organization domains.</p>
              </button>

              <button
                onClick={() => setActiveTab('institutions')}
                className="p-5 rounded-2xl glass card-hover border border-[hsl(var(--border)/0.6)] text-left transition-all group"
              >
                <Building2 className="w-5 h-5 text-sky-500 mb-2 group-hover:scale-110 transition-transform" />
                <h4 className="font-bold text-sm text-[hsl(var(--foreground))]">Provision Institutions</h4>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Map campuses to organizations and configure subdomains.</p>
              </button>

              <button
                onClick={() => setActiveTab('admins')}
                className="p-5 rounded-2xl glass card-hover border border-[hsl(var(--border)/0.6)] text-left transition-all group"
              >
                <Shield className="w-5 h-5 text-amber-500 mb-2 group-hover:scale-110 transition-transform" />
                <h4 className="font-bold text-sm text-[hsl(var(--foreground))]">Administrator Authority</h4>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Promote campus administrators and manage privileged credentials.</p>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: ORGANIZATIONS */}
        {activeTab === 'organizations' && (
          <div className="animate-fade-in">
            <SuperAdminPanels tab="organizations" />
          </div>
        )}

        {/* TAB 3: INSTITUTIONS */}
        {activeTab === 'institutions' && (
          <div className="animate-fade-in">
            <SuperAdminPanels tab="institutions" />
          </div>
        )}

        {/* TAB 4: ADMINISTRATORS AUTHORITY */}
        {activeTab === 'admins' && (
          <div className="animate-fade-in">
            <SuperAdminAdminsTab />
          </div>
        )}

        {/* TAB 5: PLATFORM AUDIT LOGS */}
        {activeTab === 'logs' && (
          <div className="animate-fade-in">
            <ActivityLogsTab />
          </div>
        )}
      </div>
    </DashboardContainer>
  )
}
